// 抓取不同调试视图模式的截图,验证 簇ID / LOD层级 / 三角密度 / 法线 可视化正确。
import { createServer } from "node:http";
import { readFile } from "node:fs/promises";
import { existsSync } from "node:fs";
import { extname, join } from "node:path";
import puppeteer from "puppeteer-core";

const hardTimer = setTimeout(() => process.exit(3), 60000);
const CHROME = ["C:/Program Files/Google/Chrome/Application/chrome.exe",
  "C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe"].find((p) => existsSync(p));
const MIME = { ".html": "text/html", ".js": "text/javascript", ".css": "text/css", ".png": "image/png" };
const ROOT = join(process.cwd(), "dist");
const PORT = 4320;
const server = createServer(async (req, res) => {
  try { let p = decodeURIComponent(req.url.split("?")[0]); if (p === "/") p = "/index.html";
    const buf = await readFile(join(ROOT, p));
    res.writeHead(200, { "content-type": MIME[extname(p)] || "application/octet-stream" }); res.end(buf);
  } catch { res.writeHead(404); res.end("404"); }
});
await new Promise((r) => server.listen(PORT, r));

const browser = await puppeteer.launch({ executablePath: CHROME, headless: "new",
  args: ["--enable-unsafe-webgpu", "--enable-features=Vulkan", "--no-sandbox", "--window-size=1280,720"] });
const page = await browser.newPage();
await page.setViewport({ width: 1280, height: 720 });
page.on("pageerror", (e) => console.log("[pageerror]", e.message));
await page.goto(`http://localhost:${PORT}/`, { waitUntil: "load", timeout: 20000 });
await new Promise((r) => setTimeout(r, 8000)); // 构建完成

const modes = [["1", "cluster"], ["2", "lod"], ["3", "density"], ["4", "normal"]];
for (const [val, name] of modes) {
  await page.select("#viewMode", val);
  await new Promise((r) => setTimeout(r, 1200));
  await page.screenshot({ path: `scripts/view_${name}.png` });
  console.log("captured", name);
}
await browser.close();
server.close();
clearTimeout(hardTimer);
process.exit(0);
