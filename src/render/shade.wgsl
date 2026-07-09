// 材质/着色 pass:解算 Visibility Buffer。
// 每像素读 payload → 反查(实例,簇,三角)→ 重算屏幕重心 → 插值法线 → 着色/调试。
// (common.wgsl 已拼接在前)

@group(0) @binding(0) var<uniform> frame : Frame;
@group(0) @binding(1) var<storage, read> clusters  : array<Cluster>;
@group(0) @binding(2) var<storage, read> instances : array<Instance>;
@group(0) @binding(3) var<storage, read> verts     : array<f32>;
@group(0) @binding(4) var<storage, read> tris      : array<u32>;
@group(0) @binding(5) var<storage, read> visibleIn : array<VisibleCluster>;
@group(0) @binding(6) var<storage, read> depthBuf   : array<u32>;
@group(0) @binding(7) var<storage, read> payloadBuf : array<u32>;

@vertex
fn vs(@builtin(vertex_index) vi : u32) -> @builtin(position) vec4<f32> {
  var p = array<vec2<f32>, 3>(vec2<f32>(-1.0, -1.0), vec2<f32>(3.0, -1.0), vec2<f32>(-1.0, 3.0));
  return vec4<f32>(p[vi], 0.0, 1.0);
}

fn vtxPos(vi: u32) -> vec3<f32> {
  let o = vi * 6u;
  return vec3<f32>(verts[o], verts[o + 1u], verts[o + 2u]);
}
fn vtxNrm(vi: u32) -> vec3<f32> {
  let o = vi * 6u;
  return vec3<f32>(verts[o + 3u], verts[o + 4u], verts[o + 5u]);
}

fn edge(a: vec2<f32>, b: vec2<f32>, c: vec2<f32>) -> f32 {
  return (b.x - a.x) * (c.y - a.y) - (b.y - a.y) * (c.x - a.x);
}

fn hashColor(i: u32) -> vec3<f32> {
  var h = i * 2654435761u;
  h = h ^ (h >> 15u); h = h * 2246822519u; h = h ^ (h >> 13u);
  let r = f32((h) & 255u) / 255.0;
  let g = f32((h >> 8u) & 255u) / 255.0;
  let b = f32((h >> 16u) & 255u) / 255.0;
  return vec3<f32>(0.25 + 0.75 * r, 0.25 + 0.75 * g, 0.25 + 0.75 * b);
}

fn heat(t: f32) -> vec3<f32> {
  let x = clamp(t, 0.0, 1.0);
  return clamp(vec3<f32>(x * 3.0 - 0.5, 1.0 - abs(x - 0.5) * 2.0, 1.5 - x * 3.0), vec3<f32>(0.0), vec3<f32>(1.0));
}

fn sky(fragY: f32) -> vec3<f32> {
  let t = clamp(fragY / frame.screen.y, 0.0, 1.0);
  return mix(vec3<f32>(0.55, 0.68, 0.92), vec3<f32>(0.08, 0.10, 0.18), t);
}

@fragment
fn fs(@builtin(position) fc : vec4<f32>) -> @location(0) vec4<f32> {
  let W = i32(frame.screen.x);
  let px = i32(fc.x);
  let py = i32(fc.y);
  let pix = u32(py * W + px);
  let payload = payloadBuf[pix];
  let viewMode = frame.params.y;

  if (payload == 0xffffffffu) {
    return vec4<f32>(sky(fc.y), 1.0);
  }

  let vci = payload / 128u;
  let localTri = payload % 128u;
  let vc = visibleIn[vci];
  let inst = instances[vc.instanceIdx];
  let cl = clusters[vc.clusterIdx];

  let triBase = (cl.a.y + localTri) * 3u;
  let vBase = cl.a.x;
  let i0 = tris[triBase] + vBase;
  let i1 = tris[triBase + 1u] + vBase;
  let i2 = tris[triBase + 2u] + vBase;

  let wp0 = instWorldPos(inst, vtxPos(i0));
  let wp1 = instWorldPos(inst, vtxPos(i1));
  let wp2 = instWorldPos(inst, vtxPos(i2));
  let wn0 = instWorldDir(inst, vtxNrm(i0));
  let wn1 = instWorldDir(inst, vtxNrm(i1));
  let wn2 = instWorldDir(inst, vtxNrm(i2));

  let c0 = frame.viewProj * vec4<f32>(wp0, 1.0);
  let c1 = frame.viewProj * vec4<f32>(wp1, 1.0);
  let c2 = frame.viewProj * vec4<f32>(wp2, 1.0);
  let Wd = frame.screen.x; let Hd = frame.screen.y;
  let s0 = vec2<f32>((c0.x / c0.w * 0.5 + 0.5) * Wd, (1.0 - (c0.y / c0.w * 0.5 + 0.5)) * Hd);
  let s1 = vec2<f32>((c1.x / c1.w * 0.5 + 0.5) * Wd, (1.0 - (c1.y / c1.w * 0.5 + 0.5)) * Hd);
  let s2 = vec2<f32>((c2.x / c2.w * 0.5 + 0.5) * Wd, (1.0 - (c2.y / c2.w * 0.5 + 0.5)) * Hd);
  let area = edge(s0, s1, s2);
  let inv = select(1.0 / area, 0.0, abs(area) < 1e-7);
  let s = vec2<f32>(fc.x, fc.y);
  let b0 = edge(s1, s2, s) * inv;
  let b1 = edge(s2, s0, s) * inv;
  let b2 = edge(s0, s1, s) * inv;

  let N = normalize(b0 * wn0 + b1 * wn1 + b2 * wn2);

  // 调试视图
  if (viewMode == 1u) { return vec4<f32>(hashColor(vc.clusterIdx), 1.0); }
  if (viewMode == 2u) {
    let lod = cl.a.w;
    var cols = array<vec3<f32>, 8>(
      vec3<f32>(0.15, 0.9, 0.3), vec3<f32>(0.3, 0.8, 0.9), vec3<f32>(0.2, 0.4, 1.0),
      vec3<f32>(0.7, 0.3, 1.0), vec3<f32>(1.0, 0.3, 0.7), vec3<f32>(1.0, 0.5, 0.2),
      vec3<f32>(1.0, 0.85, 0.2), vec3<f32>(0.9, 0.9, 0.9));
    return vec4<f32>(cols[min(lod, 7u)], 1.0);
  }
  if (viewMode == 3u) {
    let triArea = abs(area) * 0.5; // 屏幕像素面积
    let h = 1.0 - clamp(triArea / 64.0, 0.0, 1.0); // 越小越热(接近像素级)
    return vec4<f32>(heat(h), 1.0);
  }
  if (viewMode == 4u) { return vec4<f32>(N * 0.5 + 0.5, 1.0); }
  if (viewMode == 5u) {
    let d = bitcast<f32>(depthBuf[pix]);
    let lin = pow(d, 40.0); // 拉伸近处对比
    return vec4<f32>(vec3<f32>(1.0 - lin), 1.0);
  }

  // 默认着色:方向光 + 半球环境
  let L = normalize(vec3<f32>(0.5, 0.8, 0.35));
  let ndl = max(dot(N, L), 0.0);
  let hemi = 0.35 + 0.35 * (N.y * 0.5 + 0.5);
  let albedo = vec3<f32>(0.62, 0.64, 0.70);
  let color = albedo * (hemi + ndl * 0.9);
  return vec4<f32>(pow(color, vec3<f32>(0.4545)), 1.0);
}
