// === 公共前导:结构体与辅助函数,会被拼接到各 pass 着色器前 ===

struct Frame {
  viewProj  : mat4x4<f32>,
  cameraPos : vec4<f32>,               // xyz + pad
  planes    : array<vec4<f32>, 6>,     // 视锥 6 平面(世界空间,已归一化)
  screen    : vec4<f32>,               // width, height, lodThresholdPx, projScale
  params    : vec4<u32>,               // instanceCount, viewMode, flags, pad
  hzbInfo   : vec4<f32>,               // hzbW, hzbH, mipCount, enableOcclusion
};

// flags 位:bit0 = 冻结剔除, bit1 = 法线锥剔除, bit2 = 关闭 Nanite(暴力基线)
const FLAG_FREEZE : u32 = 1u;
const FLAG_CONECULL : u32 = 2u;
const FLAG_NANITE_OFF : u32 = 4u;

struct Cluster {
  a            : vec4<u32>,   // vertexOffset, triOffset, triCount, lodLevel
  centerRadius : vec4<f32>,   // 局部包围球
  cone         : vec4<f32>,   // 法线锥轴 xyz + cos(半角)
  clusterBounds: vec4<f32>,   // LOD 自身 bounds(局部)
  parentBounds : vec4<f32>,   // LOD 父层 bounds(局部)
  errs         : vec4<f32>,   // clusterError, parentError, bitcast(vertexCount), pad
};

struct Instance {
  xform : vec4<f32>,  // px,py,pz,uniformScale
  misc  : vec4<u32>,  // clusterOffset, clusterCount, bitcast(yaw), pad
};

struct VisibleCluster { instanceIdx : u32, clusterIdx : u32 };

// 注:顶点访问辅助 vtxPos/vtxNrm 定义在 raster.wgsl / shade.wgsl 内,
// 直接引用各自模块的 `verts` 绑定(WGSL 默认不允许 storage 地址空间的指针函数参数)。

fn rotY(p: vec3<f32>, yaw: f32) -> vec3<f32> {
  let c = cos(yaw); let s = sin(yaw);
  return vec3<f32>(c * p.x + s * p.z, p.y, -s * p.x + c * p.z);
}

fn instWorldPos(inst: Instance, p: vec3<f32>) -> vec3<f32> {
  let yaw = bitcast<f32>(inst.misc.z);
  return rotY(p, yaw) * inst.xform.w + inst.xform.xyz;
}
fn instWorldDir(inst: Instance, d: vec3<f32>) -> vec3<f32> {
  let yaw = bitcast<f32>(inst.misc.z);
  return rotY(d, yaw);
}

// 视锥剔除:世界空间包围球是否在视锥内。
fn sphereInFrustum(fr: Frame, c: vec3<f32>, r: f32) -> bool {
  for (var i = 0u; i < 6u; i = i + 1u) {
    let pl = fr.planes[i];
    if (dot(pl.xyz, c) + pl.w < -r) { return false; }
  }
  return true;
}

// 把世界空间几何误差投影为屏幕像素:errPx = errWorld * projScale / dist。
// screen = (width, height, lodThresholdPx, projScale);projScale = height/(2*tan(fovy/2))。
fn projectError(fr: Frame, worldCenter: vec3<f32>, worldRadius: f32, worldError: f32) -> f32 {
  let d = max(0.001, distance(fr.cameraPos.xyz, worldCenter) - worldRadius);
  return worldError * fr.screen.w / d;
}
