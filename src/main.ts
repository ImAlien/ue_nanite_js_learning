// 入口:构建程序化资产 → LOD DAG → 大场景实例化 → Nanite 渲染主循环。
import { initWebGPU } from "./gpu/device";
import { Camera } from "./math/camera";
import { icosphere, rock } from "./mesh/procedural";
import { buildNaniteMesh } from "./mesh/dag";
import { buildScene, scatterInstances } from "./scene/scene";
import { NaniteRenderer, RenderOptions } from "./render/nanite";
import { Stats, fmtCount } from "./ui/stats";

// 场景规模(可调):细分级别越高单体越精细;gridN 越大实例越多。
const SUBDIV = 5;      // icosphere/rock 细分级别(sub5 ≈ 20480 三角/资产)
const GRID_N = 100;    // 实例网格边长(100² = 10000 个实例)
const SPACING = 14;    // 实例间距
const MAX_RENDER_W = 1600; // 软件光栅化开销随像素增长,限制分辨率

const errorEl = document.getElementById("error")!;
function fatal(msg: string) {
  errorEl.style.display = "grid";
  errorEl.textContent = msg;
  console.error(msg);
}

async function main() {
  const canvas = document.getElementById("gpu-canvas") as HTMLCanvasElement;
  const statsEl = document.getElementById("stats")!;

  let ctx;
  try {
    ctx = await initWebGPU(canvas);
  } catch (e) {
    fatal("WebGPU 初始化失败:\n\n" + (e as Error).message);
    return;
  }

  statsEl.textContent = "构建程序化资产与 LOD DAG…\n(QEM 简化,首次可能需几秒)";
  await new Promise((r) => setTimeout(r, 30)); // 让加载文本先绘制

  const t0 = performance.now();
  const assets = [
    buildNaniteMesh(icosphere(SUBDIV, 5)),
    buildNaniteMesh(rock(SUBDIV, 5, 1)),
    buildNaniteMesh(rock(SUBDIV, 5, 2)),
  ];
  const buildMs = performance.now() - t0;

  const specs = scatterInstances(assets.length, GRID_N, SPACING);
  const scene = buildScene(assets, specs);

  console.log(
    `[Nanite] assets=${assets.length} instances=${scene.instanceCount} ` +
    `clusters=${scene.clusterCount} clusterInstances=${fmtCount(scene.totalClusterInstances)} ` +
    `build=${buildMs.toFixed(0)}ms lodLevels=${assets.map((a) => a.lodLevels).join("/")}`
  );

  let renderer: NaniteRenderer;
  try {
    renderer = new NaniteRenderer(ctx, scene);
  } catch (e) {
    fatal("渲染器创建失败:\n\n" + (e as Error).message);
    return;
  }

  const cam = new Camera(canvas);
  cam.position = [0, 40, 120];
  const stats = new Stats();

  // UI 绑定
  const opts: RenderOptions = { viewMode: 0, lodError: 2, freezeCull: false, coneCull: true, occlusion: true, nanite: true };
  const $ = (id: string) => document.getElementById(id) as HTMLInputElement;
  $("nanite").addEventListener("change", (e) => (opts.nanite = (e.target as HTMLInputElement).checked));
  $("viewMode").addEventListener("change", (e) => (opts.viewMode = +(e.target as HTMLSelectElement).value));
  $("lodError").addEventListener("input", (e) => (opts.lodError = +(e.target as HTMLInputElement).value));
  $("freezeCull").addEventListener("change", (e) => (opts.freezeCull = (e.target as HTMLInputElement).checked));
  $("occlusion").addEventListener("change", (e) => (opts.occlusion = (e.target as HTMLInputElement).checked));
  $("coneCull").addEventListener("change", (e) => (opts.coneCull = (e.target as HTMLInputElement).checked));

  function resize() {
    const dpr = Math.min(window.devicePixelRatio || 1, 1.5);
    let w = Math.floor(canvas.clientWidth * dpr);
    let h = Math.floor(canvas.clientHeight * dpr);
    if (w > MAX_RENDER_W) { const s = MAX_RENDER_W / w; w = MAX_RENDER_W; h = Math.floor(h * s); }
    w = Math.max(1, w); h = Math.max(1, h);
    canvas.width = w; canvas.height = h;
    renderer.resize(w, h);
  }
  window.addEventListener("resize", resize);
  resize();

  const sceneLod0 = scene.maxLodTrianglesInScene;
  let last = performance.now();
  function frame() {
    const now = performance.now();
    const dt = Math.min(0.05, (now - last) / 1000);
    last = now;

    cam.update(dt, canvas.width / canvas.height);
    try {
      renderer.render(cam, opts, ctx!.context.getCurrentTexture().createView());
    } catch (e) {
      fatal("渲染出错:\n\n" + (e as Error).message);
      return;
    }

    const s = renderer.stats();
    stats.tick(dt);
    stats.set("模式", opts.nanite ? "Nanite" : "暴力基线");
    stats.set("实例", fmtCount(scene.instanceCount));
    stats.set("场景三角", fmtCount(sceneLod0) + " (LOD0全量)");
    stats.set("可见簇", fmtCount(s.visibleClusters));
    stats.set("光栅三角", fmtCount(s.rasterTriangles));
    const speedup = s.rasterTriangles > 0 ? sceneLod0 / s.rasterTriangles : 0;
    stats.set("加速比", speedup > 0 ? `${speedup.toFixed(0)}×` : "—");
    stats.set("分辨率", `${canvas.width}×${canvas.height}`);
    stats.set("构建", `${buildMs.toFixed(0)}ms`);

    requestAnimationFrame(frame);
  }
  requestAnimationFrame(frame);
}

main();
