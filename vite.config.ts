import { defineConfig } from "vite";

// WGSL 着色器以 ?raw 文本方式导入,这里无需额外插件。
export default defineConfig({
  server: { port: 5173, open: true },
  build: { target: "esnext" },
});
