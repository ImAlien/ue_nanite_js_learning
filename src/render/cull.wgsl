// GPU 驱动剔除 + LOD 选择。每个 workgroup 处理一个实例:
//   1) 实例级视锥 + HZB 遮挡剔除(整体早退)
//   2) 遍历该实例的簇,按 DAG 误差选出"切面",再做视锥/法线锥/遮挡剔除
//   3) 通过者原子写入可见簇列表
// (common.wgsl 已拼接在前)

struct Counter {
  visible    : atomic<u32>,
  rasterTris : atomic<u32>,
  pad0 : u32, pad1 : u32,
};

@group(0) @binding(0) var<uniform> frame : Frame;
@group(0) @binding(1) var<storage, read>       clusters  : array<Cluster>;
@group(0) @binding(2) var<storage, read>       instances : array<Instance>;
@group(0) @binding(3) var<storage, read_write> visibleOut: array<VisibleCluster>;
@group(0) @binding(4) var<storage, read_write> counter   : Counter;
@group(0) @binding(5) var hzb : texture_2d<f32>;

// HZB 遮挡:世界包围球是否完全被更近的深度遮挡。
fn occluded(worldCenter: vec3<f32>, worldRadius: f32) -> bool {
  if (frame.hzbInfo.w < 0.5) { return false; }
  let dist = length(frame.cameraPos.xyz - worldCenter);
  if (dist < worldRadius) { return false; } // 相机在球内
  let clip = frame.viewProj * vec4<f32>(worldCenter, 1.0);
  if (clip.w <= 0.0) { return false; }
  let ndc = clip.xyz / clip.w;
  let W = frame.screen.x; let H = frame.screen.y;
  let pr = worldRadius * frame.screen.w / max(0.001, dist);
  let cx = (ndc.x * 0.5 + 0.5) * W;
  let cy = (1.0 - (ndc.y * 0.5 + 0.5)) * H;
  var minx = cx - pr; var maxx = cx + pr;
  var miny = cy - pr; var maxy = cy + pr;
  minx = clamp(minx, 0.0, W - 1.0); maxx = clamp(maxx, 0.0, W - 1.0);
  miny = clamp(miny, 0.0, H - 1.0); maxy = clamp(maxy, 0.0, H - 1.0);

  // 最近点 NDC 深度
  let nearest = worldCenter + normalize(frame.cameraPos.xyz - worldCenter) * worldRadius;
  let nclip = frame.viewProj * vec4<f32>(nearest, 1.0);
  if (nclip.w <= 0.0) { return false; }
  let sphereMinDepth = nclip.z / nclip.w;

  let extent = max(maxx - minx, maxy - miny);
  let mip = clamp(ceil(log2(max(1.0, extent))), 0.0, frame.hzbInfo.z - 1.0);
  let mi = i32(mip);
  let sc = exp2(mip);
  let mw = max(1, i32(frame.hzbInfo.x / sc));
  let mh = max(1, i32(frame.hzbInfo.y / sc));
  let x0 = clamp(i32(floor(minx / sc)), 0, mw - 1);
  let y0 = clamp(i32(floor(miny / sc)), 0, mh - 1);
  let x1 = clamp(i32(floor(maxx / sc)), 0, mw - 1);
  let y1 = clamp(i32(floor(maxy / sc)), 0, mh - 1);
  var maxD = 0.0;
  for (var yy = y0; yy <= y1; yy = yy + 1) {
    for (var xx = x0; xx <= x1; xx = xx + 1) {
      maxD = max(maxD, textureLoad(hzb, vec2<i32>(xx, yy), mi).r);
    }
  }
  return sphereMinDepth > maxD;
}

fn emit(instIdx: u32, clIdx: u32, triCount: u32) {
  let slot = atomicAdd(&counter.visible, 1u);
  visibleOut[slot] = VisibleCluster(instIdx, clIdx);
  atomicAdd(&counter.rasterTris, triCount);
}

fn processCluster(instance: Instance, cl: Cluster, instIdx: u32, clIdx: u32) {
  // 暴力基线:关闭 Nanite → 只画最精细的 LOD0,且不做逐簇 LOD/剔除。
  // (实例级视锥+遮挡剔除仍在 cs_cull 里生效,避免整场景软件光栅化卡死)
  if ((frame.params.z & FLAG_NANITE_OFF) != 0u) {
    if (cl.a.w == 0u) { emit(instIdx, clIdx, cl.a.z); }
    return;
  }

  let scale = instance.xform.w;

  // DAG 误差投影(用各自 bounds)
  let cbW = instWorldPos(instance, cl.clusterBounds.xyz);
  let cbR = cl.clusterBounds.w * scale;
  let pbW = instWorldPos(instance, cl.parentBounds.xyz);
  let pbR = cl.parentBounds.w * scale;
  let clusterErrPx = projectError(frame, cbW, cbR, cl.errs.x * scale);
  let parentErrPx  = projectError(frame, pbW, pbR, cl.errs.y * scale);
  let thr = frame.screen.z;
  // DAG 切面:父层太粗(需要更细) 且 本层已足够细
  if (!((parentErrPx > thr) && (clusterErrPx <= thr))) { return; }

  // 整簇包围球用于视锥/遮挡/法线锥
  let cW = instWorldPos(instance, cl.centerRadius.xyz);
  let cR = cl.centerRadius.w * scale;
  if (!sphereInFrustum(frame, cW, cR)) { return; }

  if ((frame.params.z & FLAG_CONECULL) != 0u && cl.cone.w > -0.9) {
    let axisW = normalize(instWorldDir(instance, cl.cone.xyz));
    let dirFromCam = normalize(cW - frame.cameraPos.xyz);
    let sinHalf = sqrt(max(0.0, 1.0 - cl.cone.w * cl.cone.w));
    if (dot(axisW, dirFromCam) - sinHalf > 0.0) { return; } // 整簇背面
  }

  if (occluded(cW, cR)) { return; }

  emit(instIdx, clIdx, cl.a.z);
}

var<workgroup> instVisible : u32;

@compute @workgroup_size(64)
fn cs_cull(@builtin(workgroup_id) wg : vec3<u32>, @builtin(local_invocation_id) lid : vec3<u32>) {
  let inst = wg.x + wg.y * 65535u;
  if (inst >= frame.params.x) { return; }
  let instance = instances[inst];

  if (lid.x == 0u) {
    let ic = instance.xform.xyz;               // 资产中心≈原点,世界中心≈实例位置
    let ir = bitcast<f32>(instance.misc.w);    // 已含 scale 的世界半径
    var vis = 1u;
    if (!sphereInFrustum(frame, ic, ir)) { vis = 0u; }
    else if (occluded(ic, ir)) { vis = 0u; }
    instVisible = vis;
  }
  workgroupBarrier();
  if (instVisible == 0u) { return; }

  let clusterOffset = instance.misc.x;
  let clusterCount  = instance.misc.y;
  for (var c = lid.x; c < clusterCount; c = c + 64u) {
    let clIdx = clusterOffset + c;
    processCluster(instance, clusters[clIdx], inst, clIdx);
  }
}
