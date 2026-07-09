// 簇(Cluster)构建:三角形邻接 → 贪心区域生长划分为 ~128 三角形/簇,
// 并计算每簇包围球、法线锥。这些是 Nanite GPU 剔除与 LOD 选择的基本单位。
import { Mesh } from "./mesh";

export const CLUSTER_MAX_TRIS = 128;

// 单个簇的几何:自包含的局部顶点(pos+normal)与局部索引(0 基)。
export interface ClusterGeom {
  positions: Float32Array; // 3 * localVerts
  normals: Float32Array;   // 3 * localVerts
  indices: Uint32Array;    // 3 * triCount(局部)
}

// 簇的运行时描述(bounds / 法线锥 / LOD 误差)。几何单独存储。
export interface ClusterDesc {
  // 全局几何范围(填充见 pack.ts)
  vertexOffset: number;
  vertexCount: number;
  triOffset: number;
  triCount: number;
  // 包围球(局部空间)
  center: [number, number, number];
  radius: number;
  // 法线锥:轴 + cos(半角)。coneCos = -1 表示无法背面剔除。
  coneAxis: [number, number, number];
  coneCos: number;
  // LOD DAG:本簇自身误差/bounds 与父层误差/bounds(dag.ts 填充)
  lodLevel: number;
  clusterError: number;
  clusterBounds: [number, number, number, number]; // xyz + radius
  parentError: number;
  parentBounds: [number, number, number, number];
}

// 构建三角形邻接:共享一条边的三角形互为邻居。
function buildTriAdjacency(indices: Uint32Array): number[][] {
  const triCount = indices.length / 3;
  const edgeMap = new Map<number, number[]>(); // edgeKey -> [triList]
  const key = (a: number, b: number) => (a < b ? a * 2654435761 + b : b * 2654435761 + a) >>> 0;
  for (let t = 0; t < triCount; t++) {
    const i0 = indices[t * 3], i1 = indices[t * 3 + 1], i2 = indices[t * 3 + 2];
    for (const [a, b] of [[i0, i1], [i1, i2], [i2, i0]]) {
      const k = key(a, b);
      let arr = edgeMap.get(k);
      if (!arr) edgeMap.set(k, (arr = []));
      arr.push(t);
    }
  }
  const adj: number[][] = Array.from({ length: triCount }, () => []);
  for (const tris of edgeMap.values()) {
    for (let i = 0; i < tris.length; i++)
      for (let j = i + 1; j < tris.length; j++) {
        adj[tris[i]].push(tris[j]);
        adj[tris[j]].push(tris[i]);
      }
  }
  return adj;
}

// 贪心区域生长:从未分配三角形出发,BFS 吸收邻居直到达 CLUSTER_MAX_TRIS。
// 简化版的 METIS 图划分——追求空间局部性以获得紧致 bounds。
export function partitionTriangles(indices: Uint32Array, maxTris = CLUSTER_MAX_TRIS): number[][] {
  const triCount = indices.length / 3;
  const adj = buildTriAdjacency(indices);
  const assigned = new Uint8Array(triCount);
  const clusters: number[][] = [];

  for (let seed = 0; seed < triCount; seed++) {
    if (assigned[seed]) continue;
    const cluster: number[] = [];
    const queue: number[] = [seed];
    assigned[seed] = 1;
    while (queue.length && cluster.length < maxTris) {
      const t = queue.shift()!;
      cluster.push(t);
      for (const nb of adj[t]) {
        if (!assigned[nb] && cluster.length + queue.length < maxTris) {
          assigned[nb] = 1;
          queue.push(nb);
        }
      }
    }
    clusters.push(cluster);
  }
  return clusters;
}

// 从三角形集合抽取自包含几何(去重顶点,重映射为局部 0 基索引)。
export function extractGeom(mesh: Mesh, tris: number[]): ClusterGeom {
  const remap = new Map<number, number>();
  const pos: number[] = [];
  const nrm: number[] = [];
  const idx: number[] = [];
  for (const t of tris) {
    for (let e = 0; e < 3; e++) {
      const gi = mesh.indices[t * 3 + e];
      let li = remap.get(gi);
      if (li === undefined) {
        li = pos.length / 3;
        remap.set(gi, li);
        pos.push(mesh.positions[gi * 3], mesh.positions[gi * 3 + 1], mesh.positions[gi * 3 + 2]);
        nrm.push(mesh.normals[gi * 3], mesh.normals[gi * 3 + 1], mesh.normals[gi * 3 + 2]);
      }
      idx.push(li);
    }
  }
  return {
    positions: new Float32Array(pos),
    normals: new Float32Array(nrm),
    indices: new Uint32Array(idx),
  };
}

// 计算簇包围球(近似:AABB 中心 + 最远点半径)与法线锥。
export function computeBounds(g: ClusterGeom): {
  center: [number, number, number]; radius: number;
  coneAxis: [number, number, number]; coneCos: number;
} {
  const p = g.positions;
  let minX = Infinity, minY = Infinity, minZ = Infinity;
  let maxX = -Infinity, maxY = -Infinity, maxZ = -Infinity;
  for (let i = 0; i < p.length; i += 3) {
    minX = Math.min(minX, p[i]); maxX = Math.max(maxX, p[i]);
    minY = Math.min(minY, p[i + 1]); maxY = Math.max(maxY, p[i + 1]);
    minZ = Math.min(minZ, p[i + 2]); maxZ = Math.max(maxZ, p[i + 2]);
  }
  const center: [number, number, number] = [(minX + maxX) / 2, (minY + maxY) / 2, (minZ + maxZ) / 2];
  let radius = 0;
  for (let i = 0; i < p.length; i += 3)
    radius = Math.max(radius, Math.hypot(p[i] - center[0], p[i + 1] - center[1], p[i + 2] - center[2]));

  // 法线锥:平均三角面法线为轴,最小点积为 cutoff。
  let ax = 0, ay = 0, az = 0;
  const faceN: number[] = [];
  for (let t = 0; t < g.indices.length / 3; t++) {
    const a = g.indices[t * 3] * 3, b = g.indices[t * 3 + 1] * 3, c = g.indices[t * 3 + 2] * 3;
    const ux = p[b] - p[a], uy = p[b + 1] - p[a + 1], uz = p[b + 2] - p[a + 2];
    const vx = p[c] - p[a], vy = p[c + 1] - p[a + 1], vz = p[c + 2] - p[a + 2];
    let nx = uy * vz - uz * vy, ny = uz * vx - ux * vz, nz = ux * vy - uy * vx;
    const l = Math.hypot(nx, ny, nz) || 1;
    nx /= l; ny /= l; nz /= l;
    faceN.push(nx, ny, nz);
    ax += nx; ay += ny; az += nz;
  }
  const al = Math.hypot(ax, ay, az) || 1;
  const coneAxis: [number, number, number] = [ax / al, ay / al, az / al];
  let coneCos = 1;
  for (let i = 0; i < faceN.length; i += 3) {
    const d = faceN[i] * coneAxis[0] + faceN[i + 1] * coneAxis[1] + faceN[i + 2] * coneAxis[2];
    coneCos = Math.min(coneCos, d);
  }
  return { center, radius, coneAxis, coneCos };
}
