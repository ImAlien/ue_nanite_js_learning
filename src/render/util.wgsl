// 工具 kernel:清空 visbuffer;从可见计数写光栅 indirect dispatch 参数。
// (common.wgsl 已拼接在前)

// --- 清空深度/payload ---
@group(0) @binding(0) var<uniform> frame : Frame;
@group(0) @binding(1) var<storage, read_write> depthBuf   : array<u32>;
@group(0) @binding(2) var<storage, read_write> payloadBuf : array<u32>;

@compute @workgroup_size(256)
fn cs_clear(@builtin(global_invocation_id) gid : vec3<u32>) {
  let n = u32(frame.screen.x) * u32(frame.screen.y);
  let i = gid.x;
  if (i >= n) { return; }
  depthBuf[i] = 0x3f800000u;   // bitcast(1.0) —— 最远
  payloadBuf[i] = 0xffffffffu; // 空
}

// --- 由可见簇数写 raster 的 indirect 参数(2D 展开以突破 65535 上限)---
@group(0) @binding(3) var<storage, read>       counter      : array<u32>; // [0]=visible
@group(0) @binding(4) var<storage, read_write> indirectArgs : array<u32>; // x,y,z

@compute @workgroup_size(1)
fn cs_finalize() {
  let v = counter[0];
  indirectArgs[0] = min(v, 65535u);
  indirectArgs[1] = max(1u, (v + 65534u) / 65535u);
  indirectArgs[2] = 1u;
}
