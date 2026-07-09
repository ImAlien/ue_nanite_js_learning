// 程序化高模生成:细分二十面体球、噪声地形、程序化岩石。
import { Mesh, computeNormals } from "./mesh";
import { fbm } from "./noise";

// ---- 细分二十面体(icosphere) ----
export function icosphere(subdivisions: number, radius = 1): Mesh {
  const t = (1 + Math.sqrt(5)) / 2;
  let verts: number[][] = [
    [-1, t, 0], [1, t, 0], [-1, -t, 0], [1, -t, 0],
    [0, -1, t], [0, 1, t], [0, -1, -t], [0, 1, -t],
    [t, 0, -1], [t, 0, 1], [-t, 0, -1], [-t, 0, 1],
  ].map((p) => normalizeArr(p));
  let faces: number[][] = [
    [0, 11, 5], [0, 5, 1], [0, 1, 7], [0, 7, 10], [0, 10, 11],
    [1, 5, 9], [5, 11, 4], [11, 10, 2], [10, 7, 6], [7, 1, 8],
    [3, 9, 4], [3, 4, 2], [3, 2, 6], [3, 6, 8], [3, 8, 9],
    [4, 9, 5], [2, 4, 11], [6, 2, 10], [8, 6, 7], [9, 8, 1],
  ];

  for (let s = 0; s < subdivisions; s++) {
    const mid = new Map<string, number>();
    const nf: number[][] = [];
    const getMid = (a: number, b: number) => {
      const key = a < b ? `${a}_${b}` : `${b}_${a}`;
      let m = mid.get(key);
      if (m === undefined) {
        const va = verts[a], vb = verts[b];
        m = verts.push(normalizeArr([
          (va[0] + vb[0]) / 2, (va[1] + vb[1]) / 2, (va[2] + vb[2]) / 2,
        ])) - 1;
        mid.set(key, m);
      }
      return m;
    };
    for (const [a, b, c] of faces) {
      const ab = getMid(a, b), bc = getMid(b, c), ca = getMid(c, a);
      nf.push([a, ab, ca], [b, bc, ab], [c, ca, bc], [ab, bc, ca]);
    }
    faces = nf;
  }

  const positions = new Float32Array(verts.length * 3);
  for (let i = 0; i < verts.length; i++) {
    positions[i * 3] = verts[i][0] * radius;
    positions[i * 3 + 1] = verts[i][1] * radius;
    positions[i * 3 + 2] = verts[i][2] * radius;
  }
  const indices = new Uint32Array(faces.length * 3);
  faces.forEach((f, i) => { indices[i * 3] = f[0]; indices[i * 3 + 1] = f[1]; indices[i * 3 + 2] = f[2]; });
  return { positions, normals: computeNormals(positions, indices), indices };
}

function normalizeArr(p: number[]): number[] {
  const l = Math.hypot(p[0], p[1], p[2]);
  return [p[0] / l, p[1] / l, p[2] / l];
}

// ---- 程序化岩石:对 icosphere 做 fbm 位移 ----
export function rock(subdivisions = 5, radius = 1, seed = 0): Mesh {
  const m = icosphere(subdivisions, radius);
  const p = m.positions;
  for (let i = 0; i < p.length; i += 3) {
    const x = p[i], y = p[i + 1], z = p[i + 2];
    const nl = Math.hypot(x, y, z) || 1;
    const nx = x / nl, ny = y / nl, nz = z / nl;
    const d = 1 + 0.35 * fbm(nx * 2.5 + seed, ny * 2.5 + seed * 3, nz * 2.5 - seed);
    p[i] = nx * radius * d;
    p[i + 1] = ny * radius * d * 0.85; // 略扁
    p[i + 2] = nz * radius * d;
  }
  m.normals = computeNormals(p, m.indices);
  return m;
}

// ---- 噪声地形网格(grid,单位大小 size,分辨率 res*res) ----
export function terrain(res: number, size: number, height: number, seed = 0): Mesh {
  const positions = new Float32Array(res * res * 3);
  for (let z = 0; z < res; z++) {
    for (let x = 0; x < res; x++) {
      const i = (z * res + x) * 3;
      const fx = (x / (res - 1) - 0.5) * size;
      const fz = (z / (res - 1) - 0.5) * size;
      const h = fbm(fx * 0.03 + seed, seed * 7, fz * 0.03 - seed, 6) * height;
      positions[i] = fx; positions[i + 1] = h; positions[i + 2] = fz;
    }
  }
  const indices = new Uint32Array((res - 1) * (res - 1) * 6);
  let k = 0;
  for (let z = 0; z < res - 1; z++) {
    for (let x = 0; x < res - 1; x++) {
      const a = z * res + x, b = a + 1, c = a + res, d = c + 1;
      indices[k++] = a; indices[k++] = c; indices[k++] = b;
      indices[k++] = b; indices[k++] = c; indices[k++] = d;
    }
  }
  return { positions, normals: computeNormals(positions, indices), indices };
}
