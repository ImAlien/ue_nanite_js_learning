// HZB(Hierarchical-Z Buffer)构建:mip0 从深度缓冲拷贝,逐级 max 降采样。
// 供下一帧遮挡剔除采样(存储每区域最远深度)。
// (common.wgsl 已拼接在前)

// --- mip0:从 32 位深度缓冲还原 f32 写入 hzb mip0 ---
@group(0) @binding(0) var<uniform> frame : Frame;
@group(0) @binding(1) var<storage, read> depthBuf : array<u32>;
@group(0) @binding(2) var dst0 : texture_storage_2d<r32float, write>;

@compute @workgroup_size(8, 8)
fn cs_copy(@builtin(global_invocation_id) gid : vec3<u32>) {
  let dims = textureDimensions(dst0);
  if (gid.x >= dims.x || gid.y >= dims.y) { return; }
  let W = i32(frame.screen.x);
  let d = bitcast<f32>(depthBuf[i32(gid.y) * W + i32(gid.x)]);
  textureStore(dst0, vec2<i32>(i32(gid.x), i32(gid.y)), vec4<f32>(d, 0.0, 0.0, 0.0));
}

// --- 降采样:dst = max(2x2 src)。binding 号与 copy 区分,避免同模块重复声明。---
@group(0) @binding(3) var src : texture_2d<f32>;
@group(0) @binding(4) var dst : texture_storage_2d<r32float, write>;

@compute @workgroup_size(8, 8)
fn cs_down(@builtin(global_invocation_id) gid : vec3<u32>) {
  let dims = textureDimensions(dst);
  if (gid.x >= dims.x || gid.y >= dims.y) { return; }
  let sc = vec2<i32>(i32(gid.x) * 2, i32(gid.y) * 2);
  let d0 = textureLoad(src, sc, 0).r;
  let d1 = textureLoad(src, sc + vec2<i32>(1, 0), 0).r;
  let d2 = textureLoad(src, sc + vec2<i32>(0, 1), 0).r;
  let d3 = textureLoad(src, sc + vec2<i32>(1, 1), 0).r;
  textureStore(dst, vec2<i32>(i32(gid.x), i32(gid.y)), vec4<f32>(max(max(d0, d1), max(d2, d3)), 0.0, 0.0, 0.0));
}
