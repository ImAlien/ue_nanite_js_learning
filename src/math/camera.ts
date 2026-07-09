// 飞行相机:WASD 平移、鼠标拖拽转向、Shift 加速、QE 升降。
// 同时提供视锥 6 平面(世界空间)供 CPU/GPU 剔除使用。
import { Mat4, lookAt, multiply, perspective } from "./mat4";
import { Vec3 } from "./vec";

export interface Frustum {
  // 每个平面 (a,b,c,d):a*x+b*y+c*z+d >= 0 表示在内侧
  planes: Float32Array; // 6 * 4
}

export class Camera {
  position: Vec3 = [0, 8, 24];
  yaw = -Math.PI / 2; // 朝向 -Z
  pitch = -0.15;
  fovy = (60 * Math.PI) / 180;
  near = 0.1;
  far = 2000;

  private keys = new Set<string>();
  private dragging = false;

  view: Mat4 = new Float32Array(16);
  proj: Mat4 = new Float32Array(16);
  viewProj: Mat4 = new Float32Array(16);

  constructor(private canvas: HTMLCanvasElement) {
    this.bind();
  }

  private bind() {
    window.addEventListener("keydown", (e) => this.keys.add(e.code));
    window.addEventListener("keyup", (e) => this.keys.delete(e.code));
    this.canvas.addEventListener("mousedown", () => (this.dragging = true));
    window.addEventListener("mouseup", () => (this.dragging = false));
    window.addEventListener("mousemove", (e) => {
      if (!this.dragging) return;
      this.yaw += e.movementX * 0.0025;
      this.pitch -= e.movementY * 0.0025;
      const lim = Math.PI / 2 - 0.01;
      this.pitch = Math.max(-lim, Math.min(lim, this.pitch));
    });
  }

  forward(): Vec3 {
    const cp = Math.cos(this.pitch);
    return [Math.cos(this.yaw) * cp, Math.sin(this.pitch), Math.sin(this.yaw) * cp];
  }

  update(dt: number, aspect: number) {
    const fwd = this.forward();
    const right: Vec3 = [Math.cos(this.yaw + Math.PI / 2), 0, Math.sin(this.yaw + Math.PI / 2)];
    const speed = (this.keys.has("ShiftLeft") ? 80 : 20) * dt;
    const p = this.position;
    const step = (d: Vec3, s: number) => { p[0] += d[0] * s; p[1] += d[1] * s; p[2] += d[2] * s; };
    if (this.keys.has("KeyW")) step(fwd, speed);
    if (this.keys.has("KeyS")) step(fwd, -speed);
    if (this.keys.has("KeyD")) step(right, speed);
    if (this.keys.has("KeyA")) step(right, -speed);
    if (this.keys.has("KeyE")) p[1] += speed;
    if (this.keys.has("KeyQ")) p[1] -= speed;

    const center: Vec3 = [p[0] + fwd[0], p[1] + fwd[1], p[2] + fwd[2]];
    this.view = lookAt(p, center, [0, 1, 0]);
    this.proj = perspective(this.fovy, aspect, this.near, this.far);
    multiply(this.proj, this.view, this.viewProj);
  }

  // 从 viewProj 提取世界空间视锥平面(Gribb-Hartmann),已归一化。
  frustum(): Frustum {
    const m = this.viewProj;
    const planes = new Float32Array(24);
    const set = (i: number, a: number, b: number, c: number, d: number) => {
      const inv = 1 / Math.hypot(a, b, c);
      planes[i * 4] = a * inv; planes[i * 4 + 1] = b * inv;
      planes[i * 4 + 2] = c * inv; planes[i * 4 + 3] = d * inv;
    };
    // 列主序:m[col*4+row]
    const r = (row: number) => [m[row], m[4 + row], m[8 + row], m[12 + row]];
    const [x0, x1, x2, x3] = r(0);
    const [y0, y1, y2, y3] = r(1);
    const [z0, z1, z2, z3] = r(2);
    const [w0, w1, w2, w3] = r(3);
    set(0, w0 + x0, w1 + x1, w2 + x2, w3 + x3); // left
    set(1, w0 - x0, w1 - x1, w2 - x2, w3 - x3); // right
    set(2, w0 + y0, w1 + y1, w2 + y2, w3 + y3); // bottom
    set(3, w0 - y0, w1 - y1, w2 - y2, w3 - y3); // top
    set(4, z0, z1, z2, z3);                     // near (WebGPU z in [0,1])
    set(5, w0 - z0, w1 - z1, w2 - z2, w3 - z3); // far
    return { planes };
  }
}
