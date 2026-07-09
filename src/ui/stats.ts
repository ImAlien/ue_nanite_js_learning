// 帧率/统计叠层。GPU 计时通过 timestamp-query(若可用)。
export class Stats {
  private el = document.getElementById("stats")!;
  private frames = 0;
  private acc = 0;
  private fps = 0;
  fields: Record<string, string> = {};

  tick(dt: number) {
    this.frames++;
    this.acc += dt;
    if (this.acc >= 0.5) {
      this.fps = this.frames / this.acc;
      this.frames = 0;
      this.acc = 0;
      this.render();
    }
  }

  set(key: string, value: string) {
    this.fields[key] = value;
  }

  private render() {
    const lines = [`FPS        ${this.fps.toFixed(1)}`];
    for (const [k, v] of Object.entries(this.fields)) {
      lines.push(`${k.padEnd(10)} ${v}`);
    }
    this.el.textContent = lines.join("\n");
  }
}

export function fmtCount(n: number): string {
  if (n >= 1e9) return (n / 1e9).toFixed(2) + "B";
  if (n >= 1e6) return (n / 1e6).toFixed(2) + "M";
  if (n >= 1e3) return (n / 1e3).toFixed(1) + "K";
  return String(n);
}
