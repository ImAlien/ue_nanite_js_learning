// 构建 Nanite 式 LOD DAG:
//   LOD0 = 原始网格切簇 → 反复[分组→合并→锁边界→QEM简化→再切簇] 直到根。
// 每个簇记录自身误差/bounds 与父层误差/bounds,供 GPU 端做无裂缝、视相关的 DAG "切面"选择。
import { Mesh, computeNormals, triangleCount } from "./mesh";
import {
  ClusterDesc, ClusterGeom,
  partitionTriangles, extractGeom, computeBounds,
} from "./cluster";
import { simplify } from "./simplify";

export interface NaniteMesh {
  vertices: Float32Array; // 6 floats/顶点: px,py,pz,nx,ny,nz(全局)
  triangles: Uint32Array; // 3 局部索引/三角形(相对所属簇的 vertexOffset)
  clusters: ClusterDesc[];
  center: [number, number, number];
  radius: number;
  lodLevels: number;
  totalTrisAllLods: number;
}

const GROUP_SIZE = 4;      // 每组簇数(Nanite 约 8~32,这里取小值降低耗时)
const SIMPLIFY_RATIO = 0.5; // 每级目标三角数比例

// 把若干簇几何合并成一个网格,并按量化位置焊接重复顶点(恢复跨簇共享边)。
function mergeAndWeld(geoms: ClusterGeom[]): Mesh {
  const posOut: number[] = [];
  const map = new Map<string, number>();
  const idxOut: number[] = [];
  const q = (v: number) => Math.round(v * 1e4); // 量化到 1e-4
  for (const g of geoms) {
    const local2global: number[] = [];
    for (let i = 0; i < g.positions.length / 3; i++) {
      const x = g.positions[i * 3], y = g.positions[i * 3 + 1], z = g.positions[i * 3 + 2];
      const key = `${q(x)},${q(y)},${q(z)}`;
      let gi = map.get(key);
      if (gi === undefined) { gi = posOut.length / 3; map.set(key, gi); posOut.push(x, y, z); }
      local2global.push(gi);
    }
    for (let k = 0; k < g.indices.length; k++) idxOut.push(local2global[g.indices[k]]);
  }
  const positions = new Float32Array(posOut);
  const indices = new Uint32Array(idxOut);
  return { positions, normals: computeNormals(positions, indices), indices };
}

// 找网格的开边界顶点(只被一个三角形使用的边的两端点)。用于锁定组外壳。
function boundaryVertices(mesh: Mesh): Set<number> {
  const count = new Map<number, number>();
  const V = mesh.positions.length / 3;
  const key = (a: number, b: number) => (a < b ? a * V + b : b * V + a);
  for (let t = 0; t < mesh.indices.length; t += 3) {
    const i0 = mesh.indices[t], i1 = mesh.indices[t + 1], i2 = mesh.indices[t + 2];
    for (const [a, b] of [[i0, i1], [i1, i2], [i2, i0]]) {
      const k = key(a, b); count.set(k, (count.get(k) ?? 0) + 1);
    }
  }
  const locked = new Set<number>();
  for (let t = 0; t < mesh.indices.length; t += 3) {
    const i0 = mesh.indices[t], i1 = mesh.indices[t + 1], i2 = mesh.indices[t + 2];
    for (const [a, b] of [[i0, i1], [i1, i2], [i2, i0]]) {
      if (count.get(key(a, b)) === 1) { locked.add(a); locked.add(b); }
    }
  }
  return locked;
}

// 按簇中心邻近度贪心分组(每组约 GROUP_SIZE 个)。
function groupClusters(centers: [number, number, number][]): number[][] {
  const n = centers.length;
  const used = new Uint8Array(n);
  const groups: number[][] = [];
  for (let i = 0; i < n; i++) {
    if (used[i]) continue;
    const group = [i]; used[i] = 1;
    // 找最近的未用簇填满一组
    while (group.length < GROUP_SIZE) {
      let best = -1, bestD = Infinity;
      const ci = centers[group[0]];
      for (let j = 0; j < n; j++) {
        if (used[j]) continue;
        const cj = centers[j];
        const d = (ci[0] - cj[0]) ** 2 + (ci[1] - cj[1]) ** 2 + (ci[2] - cj[2]) ** 2;
        if (d < bestD) { bestD = d; best = j; }
      }
      if (best < 0) break;
      used[best] = 1; group.push(best);
    }
    groups.push(group);
  }
  return groups;
}

function boundsSphere(g: ClusterGeom): [number, number, number, number] {
  const b = computeBounds(g);
  return [b.center[0], b.center[1], b.center[2], b.radius];
}
function meshBoundsSphere(m: Mesh): [number, number, number, number] {
  return boundsSphere({ positions: m.positions, normals: m.normals, indices: m.indices });
}

export function buildNaniteMesh(mesh: Mesh): NaniteMesh {
  const gVerts: number[] = [];
  const gTris: number[] = [];
  const clusters: ClusterDesc[] = [];
  let totalTris = 0;

  const addCluster = (
    g: ClusterGeom, lod: number, clusterError: number,
    clusterBounds: [number, number, number, number]
  ): number => {
    const b = computeBounds(g);
    const vOff = gVerts.length / 6;
    const vCount = g.positions.length / 3;
    for (let i = 0; i < vCount; i++) {
      gVerts.push(
        g.positions[i * 3], g.positions[i * 3 + 1], g.positions[i * 3 + 2],
        g.normals[i * 3], g.normals[i * 3 + 1], g.normals[i * 3 + 2]
      );
    }
    const tOff = gTris.length / 3;
    const tCount = g.indices.length / 3;
    for (let k = 0; k < g.indices.length; k++) gTris.push(g.indices[k]); // 局部索引
    totalTris += tCount;
    clusters.push({
      vertexOffset: vOff, vertexCount: vCount, triOffset: tOff, triCount: tCount,
      center: b.center, radius: b.radius, coneAxis: b.coneAxis, coneCos: b.coneCos,
      lodLevel: lod, clusterError, clusterBounds,
      parentError: Infinity, parentBounds: clusterBounds,
    });
    return clusters.length - 1;
  };

  // ---- LOD 0 ----
  let curGeoms: ClusterGeom[] = partitionTriangles(mesh.indices).map((tris) => extractGeom(mesh, tris));
  let curIdx: number[] = curGeoms.map((g) => addCluster(g, 0, 0, boundsSphere(g)));
  let lod = 0;

  // ---- 逐级向上 ----
  while (curGeoms.length > 1 && lod < 24) {
    lod++;
    const centers = curGeoms.map((g) => computeBounds(g).center);
    const groups = groupClusters(centers);
    const nextGeoms: ClusterGeom[] = [];
    const nextIdx: number[] = [];

    for (const group of groups) {
      const merged = mergeAndWeld(group.map((i) => curGeoms[i]));
      if (triangleCount(merged) === 0) continue;
      const locked = boundaryVertices(merged);
      const target = Math.max(1, Math.floor(triangleCount(merged) * SIMPLIFY_RATIO));
      const { mesh: simp, error } = simplify(merged, target, locked);
      const gBounds = meshBoundsSphere(merged);

      // 单调误差:父误差 >= 组内子簇误差最大值。
      let groupError = error;
      for (const i of group) groupError = Math.max(groupError, clusters[curIdx[i]].clusterError);

      // 回填子簇父指针。
      for (const i of group) {
        clusters[curIdx[i]].parentError = groupError;
        clusters[curIdx[i]].parentBounds = gBounds;
      }

      // 简化后再切簇 → 下一级。
      if (triangleCount(simp) === 0) continue;
      const subTriSets = partitionTriangles(simp.indices);
      for (const tris of subTriSets) {
        const sg = extractGeom(simp, tris);
        nextGeoms.push(sg);
        nextIdx.push(addCluster(sg, lod, groupError, gBounds));
      }
    }

    // 若无法继续减少(每组只产 1 簇但总数不降),退出以防死循环。
    if (nextGeoms.length >= curGeoms.length) {
      // 仍然把已建立的父指针指向本级 root(取全体 bounds)
      curGeoms = nextGeoms; curIdx = nextIdx;
      break;
    }
    curGeoms = nextGeoms; curIdx = nextIdx;
  }

  // 整体 bounds。
  const verts = new Float32Array(gVerts);
  let minX = Infinity, minY = Infinity, minZ = Infinity, maxX = -Infinity, maxY = -Infinity, maxZ = -Infinity;
  for (let i = 0; i < verts.length; i += 6) {
    minX = Math.min(minX, verts[i]); maxX = Math.max(maxX, verts[i]);
    minY = Math.min(minY, verts[i + 1]); maxY = Math.max(maxY, verts[i + 1]);
    minZ = Math.min(minZ, verts[i + 2]); maxZ = Math.max(maxZ, verts[i + 2]);
  }
  const center: [number, number, number] = [(minX + maxX) / 2, (minY + maxY) / 2, (minZ + maxZ) / 2];
  const radius = Math.hypot(maxX - center[0], maxY - center[1], maxZ - center[2]);

  return {
    vertices: verts,
    triangles: new Uint32Array(gTris),
    clusters,
    center, radius,
    lodLevels: lod + 1,
    totalTrisAllLods: totalTris,
  };
}
