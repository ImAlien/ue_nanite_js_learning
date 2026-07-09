// Nanite 渲染编排:把 剔除→LOD选择→(清屏)→软件光栅化→着色→HZB 串成一帧。
import { GPUContext } from "../gpu/device";
import { createBuffer, emptyBuffer, readback } from "../gpu/buffers";
import { Camera } from "../math/camera";
import { PackedScene } from "../scene/scene";

import commonWGSL from "./common.wgsl?raw";
import cullWGSL from "./cull.wgsl?raw";
import rasterWGSL from "./raster.wgsl?raw";
import shadeWGSL from "./shade.wgsl?raw";
import hzbWGSL from "./hzb.wgsl?raw";
import utilWGSL from "./util.wgsl?raw";

export interface RenderOptions {
  viewMode: number;
  lodError: number;
  freezeCull: boolean;
  coneCull: boolean;
  occlusion: boolean;
  nanite: boolean; // false = 暴力基线(全 LOD0、无逐簇 LOD/剔除)
}

export interface RenderStats {
  visibleClusters: number;
  rasterTriangles: number;
}

const U32 = 4;

export class NaniteRenderer {
  private device: GPUDevice;
  private frameBuf: GPUBuffer;
  private frameData = new Float32Array(56);
  private frameU32 = new Uint32Array(this.frameData.buffer);

  // 持久场景缓冲
  private vertexBuf: GPUBuffer;
  private triangleBuf: GPUBuffer;
  private clusterBuf: GPUBuffer;
  private instanceBuf: GPUBuffer;
  private visibleBuf: GPUBuffer;
  private counterBuf: GPUBuffer;
  private indirectBuf: GPUBuffer;

  // 尺寸相关
  private width = 0;
  private height = 0;
  private depthBuf!: GPUBuffer;
  private payloadBuf!: GPUBuffer;
  private hzbTex!: GPUTexture;
  private hzbMips = 0;

  // 管线
  private cullPipe: GPUComputePipeline;
  private clearPipe: GPUComputePipeline;
  private finalizePipe: GPUComputePipeline;
  private rasterDepthPipe: GPUComputePipeline;
  private rasterPayloadPipe: GPUComputePipeline;
  private hzbCopyPipe: GPUComputePipeline;
  private hzbDownPipe: GPUComputePipeline;
  private shadePipe: GPURenderPipeline;

  // 绑定组
  private cullBG!: GPUBindGroup;
  private clearBG!: GPUBindGroup;
  private finalizeBG: GPUBindGroup;
  private rasterDepthBG!: GPUBindGroup;
  private rasterPayloadBG!: GPUBindGroup;
  private shadeBG!: GPUBindGroup;
  private hzbCopyBG!: GPUBindGroup;
  private hzbDownBGs: GPUBindGroup[] = [];

  private frameIndex = 0;
  private lastStats: RenderStats = { visibleClusters: 0, rasterTriangles: 0 };
  private statsBusy = false;

  constructor(ctx: GPUContext, private scene: PackedScene) {
    this.device = ctx.device;
    const d = this.device;

    this.frameBuf = emptyBuffer(d, this.frameData.byteLength, GPUBufferUsage.UNIFORM | GPUBufferUsage.COPY_DST, "frame");
    this.vertexBuf = createBuffer(d, scene.vertices, GPUBufferUsage.STORAGE, "verts");
    this.triangleBuf = createBuffer(d, scene.triangles, GPUBufferUsage.STORAGE, "tris");
    this.clusterBuf = d.createBuffer({ label: "clusters", size: scene.clusters.byteLength, usage: GPUBufferUsage.STORAGE, mappedAtCreation: true });
    new Uint8Array(this.clusterBuf.getMappedRange()).set(new Uint8Array(scene.clusters)); this.clusterBuf.unmap();
    this.instanceBuf = d.createBuffer({ label: "instances", size: scene.instances.byteLength, usage: GPUBufferUsage.STORAGE, mappedAtCreation: true });
    new Uint8Array(this.instanceBuf.getMappedRange()).set(new Uint8Array(scene.instances)); this.instanceBuf.unmap();

    this.visibleBuf = emptyBuffer(d, Math.max(1, scene.totalClusterInstances) * 2 * U32, GPUBufferUsage.STORAGE, "visible");
    this.counterBuf = emptyBuffer(d, 4 * U32, GPUBufferUsage.STORAGE | GPUBufferUsage.COPY_DST | GPUBufferUsage.COPY_SRC, "counter");
    this.indirectBuf = emptyBuffer(d, 3 * U32, GPUBufferUsage.STORAGE | GPUBufferUsage.INDIRECT | GPUBufferUsage.COPY_DST, "indirect");

    const mod = (label: string, src: string) =>
      d.createShaderModule({ label, code: commonWGSL + "\n" + src });
    const cMod = mod("cull", cullWGSL);
    const rMod = mod("raster", rasterWGSL);
    const sMod = mod("shade", shadeWGSL);
    const hMod = mod("hzb", hzbWGSL);
    const uMod = mod("util", utilWGSL);
    const cp = (m: GPUShaderModule, entry: string, label: string) =>
      d.createComputePipeline({ label, layout: "auto", compute: { module: m, entryPoint: entry } });

    this.cullPipe = cp(cMod, "cs_cull", "cull");
    this.clearPipe = cp(uMod, "cs_clear", "clear");
    this.finalizePipe = cp(uMod, "cs_finalize", "finalize");
    this.rasterDepthPipe = cp(rMod, "cs_depth", "rasterDepth");
    this.rasterPayloadPipe = cp(rMod, "cs_payload", "rasterPayload");
    this.hzbCopyPipe = cp(hMod, "cs_copy", "hzbCopy");
    this.hzbDownPipe = cp(hMod, "cs_down", "hzbDown");
    this.shadePipe = d.createRenderPipeline({
      label: "shade", layout: "auto",
      vertex: { module: sMod, entryPoint: "vs" },
      fragment: { module: sMod, entryPoint: "fs", targets: [{ format: ctx.format }] },
      primitive: { topology: "triangle-list" },
    });

    this.finalizeBG = d.createBindGroup({
      layout: this.finalizePipe.getBindGroupLayout(0),
      entries: [
        { binding: 3, resource: { buffer: this.counterBuf } },
        { binding: 4, resource: { buffer: this.indirectBuf } },
      ],
    });
  }

  resize(width: number, height: number) {
    if (width === this.width && height === this.height) return;
    this.width = width; this.height = height;
    const d = this.device;
    this.depthBuf?.destroy();
    this.payloadBuf?.destroy();
    this.hzbTex?.destroy();

    const pixels = width * height;
    this.depthBuf = emptyBuffer(d, pixels * U32, GPUBufferUsage.STORAGE, "depth");
    this.payloadBuf = emptyBuffer(d, pixels * U32, GPUBufferUsage.STORAGE, "payload");

    this.hzbMips = Math.floor(Math.log2(Math.max(width, height))) + 1;
    this.hzbTex = d.createTexture({
      label: "hzb", size: [width, height], mipLevelCount: this.hzbMips, format: "r32float",
      usage: GPUTextureUsage.STORAGE_BINDING | GPUTextureUsage.TEXTURE_BINDING,
    });

    const fullHzbView = this.hzbTex.createView(); // 含所有 mip,供 textureLoad(mip)
    const mipView = (level: number) =>
      this.hzbTex.createView({ baseMipLevel: level, mipLevelCount: 1, dimension: "2d" });

    // cull BG(引用 hzb 采样视图)
    this.cullBG = d.createBindGroup({
      layout: this.cullPipe.getBindGroupLayout(0),
      entries: [
        { binding: 0, resource: { buffer: this.frameBuf } },
        { binding: 1, resource: { buffer: this.clusterBuf } },
        { binding: 2, resource: { buffer: this.instanceBuf } },
        { binding: 3, resource: { buffer: this.visibleBuf } },
        { binding: 4, resource: { buffer: this.counterBuf } },
        { binding: 5, resource: fullHzbView },
      ],
    });

    this.clearBG = d.createBindGroup({
      layout: this.clearPipe.getBindGroupLayout(0),
      entries: [
        { binding: 0, resource: { buffer: this.frameBuf } },
        { binding: 1, resource: { buffer: this.depthBuf } },
        { binding: 2, resource: { buffer: this.payloadBuf } },
      ],
    });

    const rasterEntries = () => [
      { binding: 0, resource: { buffer: this.frameBuf } },
      { binding: 1, resource: { buffer: this.clusterBuf } },
      { binding: 2, resource: { buffer: this.instanceBuf } },
      { binding: 3, resource: { buffer: this.vertexBuf } },
      { binding: 4, resource: { buffer: this.triangleBuf } },
      { binding: 5, resource: { buffer: this.visibleBuf } },
      { binding: 6, resource: { buffer: this.depthBuf } },
      { binding: 7, resource: { buffer: this.payloadBuf } },
      { binding: 8, resource: { buffer: this.counterBuf } },
    ];
    this.rasterDepthBG = d.createBindGroup({ layout: this.rasterDepthPipe.getBindGroupLayout(0), entries: rasterEntries() });
    this.rasterPayloadBG = d.createBindGroup({ layout: this.rasterPayloadPipe.getBindGroupLayout(0), entries: rasterEntries() });

    this.shadeBG = d.createBindGroup({
      layout: this.shadePipe.getBindGroupLayout(0),
      entries: [
        { binding: 0, resource: { buffer: this.frameBuf } },
        { binding: 1, resource: { buffer: this.clusterBuf } },
        { binding: 2, resource: { buffer: this.instanceBuf } },
        { binding: 3, resource: { buffer: this.vertexBuf } },
        { binding: 4, resource: { buffer: this.triangleBuf } },
        { binding: 5, resource: { buffer: this.visibleBuf } },
        { binding: 6, resource: { buffer: this.depthBuf } },
        { binding: 7, resource: { buffer: this.payloadBuf } },
      ],
    });

    this.hzbCopyBG = d.createBindGroup({
      layout: this.hzbCopyPipe.getBindGroupLayout(0),
      entries: [
        { binding: 0, resource: { buffer: this.frameBuf } },
        { binding: 1, resource: { buffer: this.depthBuf } },
        { binding: 2, resource: mipView(0) },
      ],
    });
    this.hzbDownBGs = [];
    for (let i = 1; i < this.hzbMips; i++) {
      this.hzbDownBGs.push(d.createBindGroup({
        layout: this.hzbDownPipe.getBindGroupLayout(0),
        entries: [
          { binding: 3, resource: mipView(i - 1) },
          { binding: 4, resource: mipView(i) },
        ],
      }));
    }
  }

  private updateFrame(cam: Camera, opts: RenderOptions) {
    const f = this.frameData, u = this.frameU32;
    f.set(cam.viewProj, 0);
    f[16] = cam.position[0]; f[17] = cam.position[1]; f[18] = cam.position[2]; f[19] = 0;
    f.set(cam.frustum().planes, 20);
    const projScale = this.height / (2 * Math.tan(cam.fovy / 2));
    f[44] = this.width; f[45] = this.height; f[46] = opts.lodError; f[47] = projScale;
    u[48] = this.scene.instanceCount;
    u[49] = opts.viewMode;
    u[50] = (opts.freezeCull ? 1 : 0) | (opts.coneCull ? 2 : 0) | (opts.nanite ? 0 : 4);
    u[51] = 0;
    f[52] = this.width; f[53] = this.height; f[54] = this.hzbMips;
    // 首帧禁用遮挡(HZB 未就绪);冻结剔除时也禁用(避免用错帧的 HZB);受 UI 开关控制
    f[55] = (this.frameIndex > 0 && opts.occlusion && !opts.freezeCull) ? 1 : 0;
    this.device.queue.writeBuffer(this.frameBuf, 0, this.frameData);
  }

  render(cam: Camera, opts: RenderOptions, targetView: GPUTextureView) {
    const d = this.device;
    this.updateFrame(cam, opts);
    if (!opts.freezeCull) d.queue.writeBuffer(this.counterBuf, 0, new Uint32Array([0, 0, 0, 0]));

    const enc = d.createCommandEncoder();

    // 清空 visbuffer
    {
      const p = enc.beginComputePass();
      p.setPipeline(this.clearPipe); p.setBindGroup(0, this.clearBG);
      p.dispatchWorkgroups(Math.ceil((this.width * this.height) / 256));
      p.end();
    }
    // 剔除 + LOD 选择(冻结时跳过,复用上帧可见列表)
    if (!opts.freezeCull) {
      const p = enc.beginComputePass();
      p.setPipeline(this.cullPipe); p.setBindGroup(0, this.cullBG);
      const n = this.scene.instanceCount;
      p.dispatchWorkgroups(Math.min(n, 65535), Math.ceil(n / 65535), 1);
      p.end();
    }
    // 写 indirect 参数
    {
      const p = enc.beginComputePass();
      p.setPipeline(this.finalizePipe); p.setBindGroup(0, this.finalizeBG);
      p.dispatchWorkgroups(1); p.end();
    }
    // 软件光栅化:深度 → payload(两遍)
    {
      const p = enc.beginComputePass();
      p.setPipeline(this.rasterDepthPipe); p.setBindGroup(0, this.rasterDepthBG);
      p.dispatchWorkgroupsIndirect(this.indirectBuf, 0);
      p.setPipeline(this.rasterPayloadPipe); p.setBindGroup(0, this.rasterPayloadBG);
      p.dispatchWorkgroupsIndirect(this.indirectBuf, 0);
      p.end();
    }
    // 着色到画布
    {
      const p = enc.beginRenderPass({
        colorAttachments: [{ view: targetView, loadOp: "clear", storeOp: "store", clearValue: { r: 0, g: 0, b: 0, a: 1 } }],
      });
      p.setPipeline(this.shadePipe); p.setBindGroup(0, this.shadeBG);
      p.draw(3); p.end();
    }
    // 构建 HZB(供下一帧遮挡剔除)
    {
      const p = enc.beginComputePass();
      p.setPipeline(this.hzbCopyPipe); p.setBindGroup(0, this.hzbCopyBG);
      p.dispatchWorkgroups(Math.ceil(this.width / 8), Math.ceil(this.height / 8));
      p.setPipeline(this.hzbDownPipe);
      let w = this.width, h = this.height;
      for (let i = 0; i < this.hzbDownBGs.length; i++) {
        w = Math.max(1, w >> 1); h = Math.max(1, h >> 1);
        p.setBindGroup(0, this.hzbDownBGs[i]);
        p.dispatchWorkgroups(Math.ceil(w / 8), Math.ceil(h / 8));
      }
      p.end();
    }

    d.queue.submit([enc.finish()]);
    this.frameIndex++;
    this.pollStats();
  }

  private async pollStats() {
    if (this.statsBusy || this.frameIndex % 10 !== 0) return;
    this.statsBusy = true;
    try {
      const buf = await readback(this.device, this.counterBuf, 4 * U32);
      const a = new Uint32Array(buf);
      this.lastStats = { visibleClusters: a[0], rasterTriangles: a[1] };
    } catch { /* ignore */ }
    this.statsBusy = false;
  }

  stats(): RenderStats { return this.lastStats; }
}
