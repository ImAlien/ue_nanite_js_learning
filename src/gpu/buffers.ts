// Buffer/纹理创建辅助。
import { GPUContext } from "./device";

export function createBuffer(
  device: GPUDevice,
  data: Float32Array | Uint32Array | Int32Array,
  usage: GPUBufferUsageFlags,
  label?: string
): GPUBuffer {
  const buf = device.createBuffer({
    label,
    size: Math.max(4, align4(data.byteLength)),
    usage,
    mappedAtCreation: true,
  });
  const Ctor = data.constructor as new (b: ArrayBuffer) => typeof data;
  new Ctor(buf.getMappedRange()).set(data);
  buf.unmap();
  return buf;
}

export function emptyBuffer(
  device: GPUDevice,
  byteSize: number,
  usage: GPUBufferUsageFlags,
  label?: string
): GPUBuffer {
  return device.createBuffer({ label, size: align4(Math.max(4, byteSize)), usage });
}

export const align4 = (n: number) => (n + 3) & ~3;

export function createDepthTexture(ctx: GPUContext, w: number, h: number): GPUTexture {
  return ctx.device.createTexture({
    label: "depth",
    size: [w, h],
    format: "depth32float",
    usage: GPUTextureUsage.RENDER_ATTACHMENT | GPUTextureUsage.TEXTURE_BINDING,
  });
}

// 读回一个 buffer(调试用,慢)。
export async function readback(
  device: GPUDevice,
  src: GPUBuffer,
  byteSize: number
): Promise<ArrayBuffer> {
  const dst = device.createBuffer({
    size: align4(byteSize),
    usage: GPUBufferUsage.COPY_DST | GPUBufferUsage.MAP_READ,
  });
  const enc = device.createCommandEncoder();
  enc.copyBufferToBuffer(src, 0, dst, 0, align4(byteSize));
  device.queue.submit([enc.finish()]);
  await dst.mapAsync(GPUMapMode.READ);
  const copy = dst.getMappedRange().slice(0);
  dst.unmap();
  dst.destroy();
  return copy;
}
