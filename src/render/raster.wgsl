// 软件光栅化 → Visibility Buffer(两遍法)。
//   Pass A(cs_depth):  atomicMin 写 32 位深度(完整精度)。
//   Pass B(cs_payload):深度相等处写 payload = vci*128 + localTri(非原子,冲突概率极低)。
// 规避 WebGPU 缺少 64 位原子的限制,同时保留完整深度精度与完整 payload 位宽。
// (common.wgsl 已拼接在前)

@group(0) @binding(0) var<uniform> frame : Frame;
@group(0) @binding(1) var<storage, read> clusters  : array<Cluster>;
@group(0) @binding(2) var<storage, read> instances : array<Instance>;
@group(0) @binding(3) var<storage, read> verts     : array<f32>;
@group(0) @binding(4) var<storage, read> tris      : array<u32>;
@group(0) @binding(5) var<storage, read> visibleIn : array<VisibleCluster>;
@group(0) @binding(6) var<storage, read_write> depthBuf   : array<atomic<u32>>;
@group(0) @binding(7) var<storage, read_write> payloadBuf : array<u32>;
@group(0) @binding(8) var<storage, read> visCount : array<u32>; // [0]=visible

fn vtxPos(vi: u32) -> vec3<f32> {
  let o = vi * 6u;
  return vec3<f32>(verts[o], verts[o + 1u], verts[o + 2u]);
}

fn edge(a: vec2<f32>, b: vec2<f32>, c: vec2<f32>) -> f32 {
  return (b.x - a.x) * (c.y - a.y) - (b.y - a.y) * (c.x - a.x);
}

fn rasterTri(vci: u32, localTri: u32, writePayload: bool) {
  let vc = visibleIn[vci];
  let inst = instances[vc.instanceIdx];
  let cl = clusters[vc.clusterIdx];
  if (localTri >= cl.a.z) { return; }

  let triBase = (cl.a.y + localTri) * 3u;
  let vBase = cl.a.x;
  let i0 = tris[triBase] + vBase;
  let i1 = tris[triBase + 1u] + vBase;
  let i2 = tris[triBase + 2u] + vBase;

  let c0 = frame.viewProj * vec4<f32>(instWorldPos(inst, vtxPos(i0)), 1.0);
  let c1 = frame.viewProj * vec4<f32>(instWorldPos(inst, vtxPos(i1)), 1.0);
  let c2 = frame.viewProj * vec4<f32>(instWorldPos(inst, vtxPos(i2)), 1.0);
  if (c0.w <= 0.0 || c1.w <= 0.0 || c2.w <= 0.0) { return; } // 简化:近裁剪外丢弃

  let W = frame.screen.x; let H = frame.screen.y;
  let n0 = c0.xyz / c0.w; let n1 = c1.xyz / c1.w; let n2 = c2.xyz / c2.w;
  let s0 = vec2<f32>((n0.x * 0.5 + 0.5) * W, (1.0 - (n0.y * 0.5 + 0.5)) * H);
  let s1 = vec2<f32>((n1.x * 0.5 + 0.5) * W, (1.0 - (n1.y * 0.5 + 0.5)) * H);
  let s2 = vec2<f32>((n2.x * 0.5 + 0.5) * W, (1.0 - (n2.y * 0.5 + 0.5)) * H);

  let area = edge(s0, s1, s2);
  if (abs(area) < 1e-7) { return; }
  let inv = 1.0 / area;

  var minX = i32(floor(min(s0.x, min(s1.x, s2.x))));
  var maxX = i32(ceil(max(s0.x, max(s1.x, s2.x))));
  var minY = i32(floor(min(s0.y, min(s1.y, s2.y))));
  var maxY = i32(ceil(max(s0.y, max(s1.y, s2.y))));
  minX = max(minX, 0); minY = max(minY, 0);
  maxX = min(maxX, i32(W) - 1); maxY = min(maxY, i32(H) - 1);
  if (minX > maxX || minY > maxY) { return; }

  let iW = i32(W);
  let payloadId = vci * 128u + localTri;

  for (var py = minY; py <= maxY; py = py + 1) {
    for (var px = minX; px <= maxX; px = px + 1) {
      let s = vec2<f32>(f32(px) + 0.5, f32(py) + 0.5);
      var w0 = edge(s1, s2, s) * inv;
      var w1 = edge(s2, s0, s) * inv;
      var w2 = edge(s0, s1, s) * inv;
      if (w0 < 0.0 || w1 < 0.0 || w2 < 0.0) { continue; }
      var d = w0 * n0.z + w1 * n1.z + w2 * n2.z;
      d = clamp(d, 0.0, 1.0);
      let du = bitcast<u32>(d);
      let pix = u32(py * iW + px);
      if (!writePayload) {
        atomicMin(&depthBuf[pix], du);
      } else {
        if (du == atomicLoad(&depthBuf[pix])) {
          payloadBuf[pix] = payloadId;
        }
      }
    }
  }
}

@compute @workgroup_size(128)
fn cs_depth(@builtin(workgroup_id) wg : vec3<u32>, @builtin(local_invocation_id) lid : vec3<u32>) {
  let vci = wg.x + wg.y * 65535u;
  if (vci >= visCount[0]) { return; }
  rasterTri(vci, lid.x, false);
}

@compute @workgroup_size(128)
fn cs_payload(@builtin(workgroup_id) wg : vec3<u32>, @builtin(local_invocation_id) lid : vec3<u32>) {
  let vci = wg.x + wg.y * 65535u;
  if (vci >= visCount[0]) { return; }
  rasterTri(vci, lid.x, true);
}
