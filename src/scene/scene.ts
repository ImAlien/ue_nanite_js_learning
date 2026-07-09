// 场景装配:把一个或多个 NaniteMesh 资产打包进统一 GPU 缓冲,
// 并散布海量实例(每个实例 = 变换 + 引用某资产的簇范围)。
import { NaniteMesh } from "../mesh/dag";
import { fbm } from "../mesh/noise";

// 与 WGSL 结构一一对应的常量。
export const CLUSTER_F32_STRIDE = 24; // 6 * vec4 = 24 floats = 96 bytes
export const INSTANCE_F32_STRIDE = 8; // 2 * vec4 = 8 floats = 32 bytes

export interface PackedScene {
  vertices: Float32Array;     // 6 f32/顶点
  triangles: Uint32Array;     // 3 局部索引/三角形
  clusters: ArrayBuffer;      // CLUSTER_F32_STRIDE*4 字节/簇
  clusterCount: number;
  instances: ArrayBuffer;     // INSTANCE_F32_STRIDE*4 字节/实例
  instanceCount: number;
  totalClusterInstances: number; // Σ 每实例的簇数(剔除工作项上界)
  totalTrianglesInScene: number; // 场景总三角(所有 LOD 之和 × 实例)——用于"数十亿"统计
  maxLodTrianglesInScene: number; // 仅 LOD0 全绘制时的三角数(更直观的"几何总量")
}

interface Asset {
  mesh: NaniteMesh;
  clusterOffset: number; // 在合并簇数组中的起点
}

// 把多个资产合并到统一缓冲。
function mergeAssets(meshes: NaniteMesh[]): {
  vertices: Float32Array; triangles: Uint32Array;
  clusters: ArrayBuffer; assets: Asset[]; clusterCount: number;
} {
  let totalVerts = 0, totalTris = 0, totalClusters = 0;
  for (const m of meshes) {
    totalVerts += m.vertices.length;
    totalTris += m.triangles.length;
    totalClusters += m.clusters.length;
  }
  const vertices = new Float32Array(totalVerts);
  const triangles = new Uint32Array(totalTris);
  const clusters = new ArrayBuffer(totalClusters * CLUSTER_F32_STRIDE * 4);
  const cf = new Float32Array(clusters);
  const cu = new Uint32Array(clusters);

  const assets: Asset[] = [];
  let vBase = 0, tBase = 0, cBase = 0; // 以“顶点/三角形/簇”为单位的累计
  for (const m of meshes) {
    assets.push({ mesh: m, clusterOffset: cBase });
    const vOffVerts = vBase / 6;
    const tOffTris = tBase / 3;
    for (let i = 0; i < m.clusters.length; i++) {
      const c = m.clusters[i];
      const o = (cBase + i) * CLUSTER_F32_STRIDE;
      // a: vec4<u32> = (vertexOffset, triOffset, triCount, lodLevel)
      cu[o + 0] = c.vertexOffset + vOffVerts;
      cu[o + 1] = c.triOffset + tOffTris;
      cu[o + 2] = c.triCount;
      cu[o + 3] = c.lodLevel;
      // center_radius
      cf[o + 4] = c.center[0]; cf[o + 5] = c.center[1]; cf[o + 6] = c.center[2]; cf[o + 7] = c.radius;
      // cone
      cf[o + 8] = c.coneAxis[0]; cf[o + 9] = c.coneAxis[1]; cf[o + 10] = c.coneAxis[2]; cf[o + 11] = c.coneCos;
      // clusterBounds
      cf[o + 12] = c.clusterBounds[0]; cf[o + 13] = c.clusterBounds[1]; cf[o + 14] = c.clusterBounds[2]; cf[o + 15] = c.clusterBounds[3];
      // parentBounds
      cf[o + 16] = c.parentBounds[0]; cf[o + 17] = c.parentBounds[1]; cf[o + 18] = c.parentBounds[2]; cf[o + 19] = c.parentBounds[3];
      // errs_vcount: clusterError, parentError, vertexCount(u32), pad
      cf[o + 20] = c.clusterError;
      cf[o + 21] = isFinite(c.parentError) ? c.parentError : 1e30;
      cu[o + 22] = c.vertexCount;
      cf[o + 23] = 0;
    }
    // 拷贝几何
    vertices.set(m.vertices, vBase);
    triangles.set(m.triangles, tBase);
    vBase += m.vertices.length;
    tBase += m.triangles.length;
    cBase += m.clusters.length;
  }
  return { vertices, triangles, clusters, assets, clusterCount: totalClusters };
}

export interface InstanceSpec { x: number; y: number; z: number; scale: number; yaw: number; assetId: number; }

export function buildScene(meshes: NaniteMesh[], specs: InstanceSpec[]): PackedScene {
  const merged = mergeAssets(meshes);
  const instances = new ArrayBuffer(specs.length * INSTANCE_F32_STRIDE * 4);
  const inf = new Float32Array(instances);
  const inu = new Uint32Array(instances);

  let totalClusterInstances = 0;
  let totalTrianglesInScene = 0;
  let maxLodTrianglesInScene = 0;

  specs.forEach((s, i) => {
    const asset = merged.assets[s.assetId];
    const cCount = asset.mesh.clusters.length;
    const o = i * INSTANCE_F32_STRIDE;
    // xform: vec4<f32> = (px,py,pz,scale)
    inf[o + 0] = s.x; inf[o + 1] = s.y; inf[o + 2] = s.z; inf[o + 3] = s.scale;
    // misc: vec4<u32> = (clusterOffset, clusterCount, bitcast(yaw), bitcast(assetRadius))
    inu[o + 4] = asset.clusterOffset;
    inu[o + 5] = cCount;
    inf[o + 6] = s.yaw;
    inf[o + 7] = asset.mesh.radius * s.scale; // 世界空间实例包围半径(资产中心≈原点)

    totalClusterInstances += cCount;
    totalTrianglesInScene += asset.mesh.totalTrisAllLods;
    // LOD0 三角数
    let lod0 = 0;
    for (const c of asset.mesh.clusters) if (c.lodLevel === 0) lod0 += c.triCount;
    maxLodTrianglesInScene += lod0;
  });

  return {
    vertices: merged.vertices,
    triangles: merged.triangles,
    clusters: merged.clusters,
    clusterCount: merged.clusterCount,
    instances,
    instanceCount: specs.length,
    totalClusterInstances,
    totalTrianglesInScene,
    maxLodTrianglesInScene,
  };
}

// 生成一个大场景的实例布局:网格式散布岩石/球,叠加噪声起伏。
export function scatterInstances(assetCount: number, gridN: number, spacing: number): InstanceSpec[] {
  const specs: InstanceSpec[] = [];
  const half = (gridN - 1) / 2;
  for (let z = 0; z < gridN; z++) {
    for (let x = 0; x < gridN; x++) {
      const fx = (x - half) * spacing;
      const fz = (z - half) * spacing;
      const jitterX = fbm(fx * 0.1, 11, fz * 0.1) * spacing * 0.35;
      const jitterZ = fbm(fx * 0.1, 27, fz * 0.1) * spacing * 0.35;
      const h = fbm(fx * 0.02, 3, fz * 0.02) * 8;
      const scale = 1.2 + (fbm(fx * 0.05, 99, fz * 0.05) * 0.5 + 0.5) * 2.5;
      const yaw = fbm(fx * 0.3, 7, fz * 0.3) * Math.PI * 2;
      const assetId = (x * 928371 + z * 12345) % assetCount;
      specs.push({ x: fx + jitterX, y: h, z: fz + jitterZ, scale, yaw, assetId });
    }
  }
  return specs;
}
