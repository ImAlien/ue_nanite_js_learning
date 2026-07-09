// 无头运行页面验证 WGSL 运行时。日志写入 scripts/smoke.log,带硬超时防挂起。
import { createServer } from "node:http";
import { readFile, writeFile } from "node:fs/promises";
import { existsSync } from "node:fs";
import { extname, join } from "node:path";
import puppeteer from "puppeteer-core";

const log = [];
const L = (...a) => { const s = a.join(" "); log.push(s); console.log(s); };
const flush = async () => { await writeFile("scripts/smoke.log", log.join("\n")); };

// 硬超时:无论如何 45s 后强退。
const hardTimer = setTimeout(async () => { L("!! 硬超时,强制退出"); await flush(); process.exit(3); }, 45000);

const CHROME = [
  "C:/Program Files/Google/Chrome/Application/chrome.exe",
  "C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe",
].find((p) => existsSync(p));
if (!CHROME) { L("找不到 Chrome/Edge"); await flush(); process.exit(2); }
L("浏览器:", CHROME);

const MIME = { ".html": "text/html", ".js": "text/javascript", ".css": "text/css", ".png": "image/png", ".wgsl": "text/plain" };
const ROOT = join(process.cwd(), "dist");
const PORT = 4319;
const server = createServer(async (req, res) => {
  try {
    let p = decodeURIComponent(req.url.split("?")[0]);
    if (p === "/") p = "/index.html";
    const buf = await readFile(join(ROOT, p));
    res.writeHead(200, { "content-type": MIME[extname(p)] || "application/octet-stream" });
    res.end(buf);
  } catch { res.writeHead(404); res.end("404"); }
});
await new Promise((r) => server.listen(PORT, r));
L("静态服务器 http://localhost:" + PORT);

let failed = false;
let browser;
try {
  browser = await puppeteer.launch({
    executablePath: CHROME,
    headless: "new",
    args: ["--enable-unsafe-webgpu", "--enable-features=Vulkan", "--no-sandbox", "--window-size=1280,720"],
  });
  const page = await browser.newPage();
  await page.setViewport({ width: 1280, height: 720 });
  page.on("console", (m) => L("[page]", m.type(), m.text()));
  page.on("pageerror", (e) => { L("[pageerror]", e.message); failed = true; });

  await page.goto(`http://localhost:${PORT}/`, { waitUntil: "load", timeout: 20000 });

  const adapterInfo = await page.evaluate(async () => {
    if (!navigator.gpu) return "no navigator.gpu";
    try { const a = await navigator.gpu.requestAdapter(); return a ? "adapter ok" : "no adapter"; }
    catch (e) { return "requestAdapter threw: " + e.message; }
  });
  L("=== ADAPTER ===", adapterInfo);

  await new Promise((r) => setTimeout(r, 12000)); // 资产构建 + 若干帧

  const errText = await page.$eval("#error", (el) => (getComputedStyle(el).display !== "none" ? el.textContent : "")).catch(() => "");
  const statsText = await page.$eval("#stats", (el) => el.textContent).catch(() => "");
  L("=== STATS PANEL ===\n" + statsText);
  if (errText) { L("=== FATAL OVERLAY ===\n" + errText); failed = true; }

  await page.screenshot({ path: "scripts/smoketest.png" });
  L("截图 scripts/smoketest.png");
} catch (e) {
  L("测试异常:", e.stack || e.message);
  failed = true;
} finally {
  if (browser) await browser.close().catch(() => {});
  server.close();
  clearTimeout(hardTimer);
  await flush();
  process.exit(failed ? 1 : 0);
}
