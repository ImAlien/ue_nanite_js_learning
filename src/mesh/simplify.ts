// QEM(二次误差度量)边折叠网格简化。
// 支持"锁定顶点":锁定的顶点不移动、不被折叠掉——用于锁定簇组边界,
// 保证相邻 LOD 在边界处严丝合缝(Nanite 无裂缝 LOD 的关键)。
import { Mesh, computeNormals } from "./mesh";

// 对称 4x4 二次型,存 10 个上三角元素:
// [q0 q1 q2 q3]
// [   q4 q5 q6]
// [      q7 q8]
// [         q9]
type Quadric = Float64Array; // length 10

function quadricFromPlane(a: number, b: number, c: number, d: number): Quadric {
  const q = new Float64Array(10);
  q[0] = a * a; q[1] = a * b; q[2] = a * c; q[3] = a * d;
  q[4] = b * b; q[5] = b * c; q[6] = b * d;
  q[7] = c * c; q[8] = c * d;
  q[9] = d * d;
  return q;
}
function quadricAdd(dst: Quadric, src: Quadric) {
  for (let i = 0; i < 10; i++) dst[i] += src[i];
}
// vᵀ Q v,v = (x,y,z,1)
function quadricEval(q: Quadric, x: number, y: number, z: number): number {
  return (
    q[0] * x * x + 2 * q[1] * x * y + 2 * q[2] * x * z + 2 * q[3] * x +
    q[4] * y * y + 2 * q[5] * y * z + 2 * q[6] * y +
    q[7] * z * z + 2 * q[8] * z +
    q[9]
  );
}

interface HeapItem { cost: number; v0: number; v1: number; ver0: number; ver1: number; x: number; y: number; z: number; }

// 极简二叉最小堆。
class MinHeap {
  private a: HeapItem[] = [];
  get size() { return this.a.length; }
  push(it: HeapItem) {
    const a = this.a; a.push(it);
    let i = a.length - 1;
    while (i > 0) { const p = (i - 1) >> 1; if (a[p].cost <= a[i].cost) break; [a[p], a[i]] = [a[i], a[p]]; i = p; }
  }
  pop(): HeapItem | undefined {
    const a = this.a; if (!a.length) return undefined;
    const top = a[0], last = a.pop()!;
    if (a.length) { a[0] = last; let i = 0;
      for (;;) { const l = 2 * i + 1, r = l + 1; let m = i;
        if (l < a.length && a[l].cost < a[m].cost) m = l;
        if (r < a.length && a[r].cost < a[m].cost) m = r;
        if (m === i) break; [a[m], a[i]] = [a[i], a[m]]; i = m;
      }
    }
    return top;
  }
}

// 折叠到目标三角数。locked 为锁定顶点索引集合(相对输入 mesh)。
export function simplify(mesh: Mesh, targetTris: number, locked: Set<number>): { mesh: Mesh; error: number } {
  const V = mesh.positions.length / 3;
  const pos = Float64Array.from(mesh.positions);
  const tris: number[] = Array.from(mesh.indices); // 可变
  const alive = new Uint8Array(V).fill(1);
  const version = new Int32Array(V);
  const isLocked = new Uint8Array(V);
  for (const v of locked) if (v < V) isLocked[v] = 1;

  // 顶点二次型 = 相邻面平面二次型之和。
  const Q: Quadric[] = Array.from({ length: V }, () => new Float64Array(10));
  const addFace = (a: number, b: number, c: number) => {
    const ax = pos[a * 3], ay = pos[a * 3 + 1], az = pos[a * 3 + 2];
    const ux = pos[b * 3] - ax, uy = pos[b * 3 + 1] - ay, uz = pos[b * 3 + 2] - az;
    const vx = pos[c * 3] - ax, vy = pos[c * 3 + 1] - ay, vz = pos[c * 3 + 2] - az;
    let nx = uy * vz - uz * vy, ny = uz * vx - ux * vz, nz = ux * vy - uy * vx;
    const l = Math.hypot(nx, ny, nz); if (l < 1e-12) return;
    nx /= l; ny /= l; nz /= l;
    const d = -(nx * ax + ny * ay + nz * az);
    const q = quadricFromPlane(nx, ny, nz, d);
    quadricAdd(Q[a], q); quadricAdd(Q[b], q); quadricAdd(Q[c], q);
  };
  for (let t = 0; t < tris.length; t += 3) addFace(tris[t], tris[t + 1], tris[t + 2]);

  // 顶点 -> 关联三角形(存三角形起始下标 t)。
  const vtris: Set<number>[] = Array.from({ length: V }, () => new Set());
  for (let t = 0; t < tris.length; t += 3) { vtris[tris[t]].add(t); vtris[tris[t + 1]].add(t); vtris[tris[t + 2]].add(t); }

  const heap = new MinHeap();
  const evalEdge = (v0: number, v1: number): HeapItem => {
    const q = Float64Array.from(Q[v0]); quadricAdd(q, Q[v1]);
    // 目标位置:锁定端优先;否则取两端点与中点里误差最小者(稳健,避免解病态线性系统)。
    const cands: [number, number, number][] = [];
    if (isLocked[v0]) cands.push([pos[v0 * 3], pos[v0 * 3 + 1], pos[v0 * 3 + 2]]);
    else if (isLocked[v1]) cands.push([pos[v1 * 3], pos[v1 * 3 + 1], pos[v1 * 3 + 2]]);
    else {
      cands.push([pos[v0 * 3], pos[v0 * 3 + 1], pos[v0 * 3 + 2]]);
      cands.push([pos[v1 * 3], pos[v1 * 3 + 1], pos[v1 * 3 + 2]]);
      cands.push([(pos[v0 * 3] + pos[v1 * 3]) / 2, (pos[v0 * 3 + 1] + pos[v1 * 3 + 1]) / 2, (pos[v0 * 3 + 2] + pos[v1 * 3 + 2]) / 2]);
    }
    let best = cands[0], bestC = Infinity;
    for (const c of cands) { const e = quadricEval(q, c[0], c[1], c[2]); if (e < bestC) { bestC = e; best = c; } }
    return { cost: Math.max(0, bestC), v0, v1, ver0: version[v0], ver1: version[v1], x: best[0], y: best[1], z: best[2] };
  };

  const pushEdge = (a: number, b: number) => {
    if (a === b) return;
    if (isLocked[a] && isLocked[b]) return; // 两端都锁定:不可折叠
    heap.push(evalEdge(a, b));
  };
  // 初始化边(去重靠 heap 惰性校验,直接从每个三角形推 3 边)。
  const seen = new Set<number>();
  for (let t = 0; t < tris.length; t += 3) {
    for (const [a, b] of [[tris[t], tris[t + 1]], [tris[t + 1], tris[t + 2]], [tris[t + 2], tris[t]]]) {
      const k = a < b ? a * V + b : b * V + a;
      if (seen.has(k)) continue; seen.add(k); pushEdge(a, b);
    }
  }

  let triCount = tris.length / 3;
  let maxError = 0;

  while (triCount > targetTris && heap.size) {
    const it = heap.pop()!;
    const { v0, v1 } = it;
    if (!alive[v0] || !alive[v1]) continue;
    if (it.ver0 !== version[v0] || it.ver1 !== version[v1]) continue; // 过期
    if (isLocked[v0] && isLocked[v1]) continue;

    // 把 v1 折叠进 v0(若 v0 锁定则保 v0;若 v1 锁定则交换)。
    let keep = v0, drop = v1;
    if (isLocked[drop] && !isLocked[keep]) { keep = v1; drop = v0; }

    // 移动保留点到目标位置(锁定点不动)。
    if (!isLocked[keep]) { pos[keep * 3] = it.x; pos[keep * 3 + 1] = it.y; pos[keep * 3 + 2] = it.z; }
    quadricAdd(Q[keep], Q[drop]);
    maxError = Math.max(maxError, it.cost);

    // 重连 drop 的三角形到 keep,删除退化三角形。
    for (const t of vtris[drop]) {
      if (tris[t] === drop) tris[t] = keep;
      if (tris[t + 1] === drop) tris[t + 1] = keep;
      if (tris[t + 2] === drop) tris[t + 2] = keep;
      const a = tris[t], b = tris[t + 1], c = tris[t + 2];
      if (a === b || b === c || a === c) {
        // 退化:移除
        if (tris[t] >= 0) { triCount--; tris[t] = tris[t + 1] = tris[t + 2] = -1; }
      } else {
        vtris[keep].add(t);
      }
    }
    alive[drop] = 0;
    version[keep]++; version[drop]++;

    // 重新入堆 keep 的邻边。
    const nbrs = new Set<number>();
    for (const t of vtris[keep]) {
      if (tris[t] < 0) continue;
      for (const vv of [tris[t], tris[t + 1], tris[t + 2]]) if (vv !== keep && alive[vv]) nbrs.add(vv);
    }
    for (const nb of nbrs) pushEdge(keep, nb);
  }

  // 输出:压缩存活顶点与三角形。
  const remap = new Int32Array(V).fill(-1);
  const outPos: number[] = [];
  const outIdx: number[] = [];
  for (let t = 0; t < tris.length; t += 3) {
    if (tris[t] < 0) continue;
    for (let e = 0; e < 3; e++) {
      const v = tris[t + e];
      if (remap[v] < 0) { remap[v] = outPos.length / 3; outPos.push(pos[v * 3], pos[v * 3 + 1], pos[v * 3 + 2]); }
      outIdx.push(remap[v]);
    }
  }
  const positions = new Float32Array(outPos);
  const indices = new Uint32Array(outIdx);
  return {
    mesh: { positions, normals: computeNormals(positions, indices), indices },
    error: Math.sqrt(maxError), // QEM 是平方距离,取 sqrt 近似为世界空间几何误差
  };
}
