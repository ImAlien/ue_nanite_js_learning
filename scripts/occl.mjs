// 对比 HZB 遮挡剔除 开/关 的可见簇数,验证遮挡剔除确实在剔除。
import { createServer } from "node:http";
import { readFile } from "node:fs/promises";
import { existsSync } from "node:fs";
import { extname, join } from "node:path";
import puppeteer from "puppeteer-core";
const hard = setTimeout(() => process.exit(3), 50000);
const CHROME = ["C:/Program Files/Google/Chrome/Application/chrome.exe",
  "C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe"].find((p) => existsSync(p));
const MIME = { ".html": "text/html", ".js": "text/javascript", ".png": "image/png" };
const ROOT = join(process.cwd(), "dist");
const server = createServer(async (req, res) => {
  try { let p = decodeURIComponent(req.url.split("?")[0]); if (p === "/") p = "/index.html";
    const b = await readFile(join(ROOT, p)); res.writeHead(200, { "content-type": MIME[extname(p)] || "application/octet-stream" }); res.end(b);
  } catch { res.writeHead(404); res.end("404"); }
});
await new Promise((r) => server.listen(4321, r));
const br = await puppeteer.launch({ executablePath: CHROME, headless: "new",
  args: ["--enable-unsafe-webgpu", "--enable-features=Vulkan", "--no-sandbox", "--window-size=1280,720"] });
const page = await br.newPage();
await page.setViewport({ width: 1280, height: 720 });
await page.goto("http://localhost:4321/", { waitUntil: "load", timeout: 20000 });
await new Promise((r) => setTimeout(r, 8000));
const read = () => page.$eval("#stats", (el) => el.textContent);
// 遮挡 ON(默认)
await new Promise((r) => setTimeout(r, 1500));
const on = await read();
// 关闭遮挡
await page.$eval("#occlusion", (el) => { el.checked = false; el.dispatchEvent(new Event("change")); });
await new Promise((r) => setTimeout(r, 1500));
const off = await read();
const grab = (t) => (t.match(/可见簇\s+([\d.]+K?M?)/) || [])[1];
console.log("遮挡 ON  可见簇:", grab(on));
console.log("遮挡 OFF 可见簇:", grab(off));
await br.close(); server.close(); clearTimeout(hard); process.exit(0);
