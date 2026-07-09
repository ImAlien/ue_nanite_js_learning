// 对比 Nanite 开/关 的光栅三角数与 FPS,并各截一张图。
import { createServer } from "node:http";
import { readFile } from "node:fs/promises";
import { existsSync } from "node:fs";
import { extname, join } from "node:path";
import puppeteer from "puppeteer-core";
const hard = setTimeout(() => process.exit(3), 60000);
const CHROME = ["C:/Program Files/Google/Chrome/Application/chrome.exe",
  "C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe"].find((p) => existsSync(p));
const MIME = { ".html": "text/html", ".js": "text/javascript", ".png": "image/png" };
const ROOT = join(process.cwd(), "dist");
const server = createServer(async (req, res) => {
  try { let p = decodeURIComponent(req.url.split("?")[0]); if (p === "/") p = "/index.html";
    const b = await readFile(join(ROOT, p)); res.writeHead(200, { "content-type": MIME[extname(p)] || "application/octet-stream" }); res.end(b);
  } catch { res.writeHead(404); res.end("404"); }
});
await new Promise((r) => server.listen(4322, r));
const br = await puppeteer.launch({ executablePath: CHROME, headless: "new",
  args: ["--enable-unsafe-webgpu", "--enable-features=Vulkan", "--no-sandbox", "--window-size=1280,720"] });
const page = await br.newPage();
await page.setViewport({ width: 1280, height: 720 });
page.on("pageerror", (e) => console.log("[pageerror]", e.message));
await page.goto("http://localhost:4322/", { waitUntil: "load", timeout: 20000 });
await new Promise((r) => setTimeout(r, 9000));
const read = () => page.$eval("#stats", (el) => el.textContent);
const pick = (t, k) => (t.match(new RegExp(k + "\\s+([^\\n]+)")) || [])[1]?.trim();

await new Promise((r) => setTimeout(r, 2000));
const on = await read();
await page.screenshot({ path: "scripts/cmp_nanite_on.png" });

await page.$eval("#nanite", (el) => { el.checked = false; el.dispatchEvent(new Event("change")); });
await new Promise((r) => setTimeout(r, 3000));
const off = await read();
await page.screenshot({ path: "scripts/cmp_nanite_off.png" });

console.log("Nanite ON  → FPS", pick(on, "FPS"), "| 光栅三角", pick(on, "光栅三角"), "| 可见簇", pick(on, "可见簇"));
console.log("Nanite OFF → FPS", pick(off, "FPS"), "| 光栅三角", pick(off, "光栅三角"), "| 可见簇", pick(off, "可见簇"));
await br.close(); server.close(); clearTimeout(hard); process.exit(0);
