// WebGPU 初始化与能力检测。
export interface GPUContext {
  adapter: GPUAdapter;
  device: GPUDevice;
  canvas: HTMLCanvasElement;
  context: GPUCanvasContext;
  format: GPUTextureFormat;
  hasTimestamp: boolean;
}

export async function initWebGPU(canvas: HTMLCanvasElement): Promise<GPUContext> {
  if (!navigator.gpu) {
    throw new Error(
      "此浏览器不支持 WebGPU。\n请使用 Chrome/Edge 113+ 或已启用 WebGPU 的浏览器。"
    );
  }
  const adapter = await navigator.gpu.requestAdapter({ powerPreference: "high-performance" });
  if (!adapter) throw new Error("无法获取 GPU 适配器 (requestAdapter 返回 null)。");

  const hasTimestamp = adapter.features.has("timestamp-query");
  const requiredFeatures: GPUFeatureName[] = [];
  if (hasTimestamp) requiredFeatures.push("timestamp-query");

  // 抬高 storage buffer 上限,大场景需要大缓冲。
  const lim = adapter.limits;
  const device = await adapter.requestDevice({
    requiredFeatures,
    requiredLimits: {
      maxStorageBufferBindingSize: lim.maxStorageBufferBindingSize,
      maxBufferSize: lim.maxBufferSize,
      maxComputeWorkgroupStorageSize: lim.maxComputeWorkgroupStorageSize,
      maxComputeInvocationsPerWorkgroup: lim.maxComputeInvocationsPerWorkgroup,
    },
  });

  device.addEventListener("uncapturederror", (e) => {
    console.error("[WebGPU uncaptured error]", (e as GPUUncapturedErrorEvent).error);
  });

  const context = canvas.getContext("webgpu");
  if (!context) throw new Error("无法获取 webgpu canvas context。");
  const format = navigator.gpu.getPreferredCanvasFormat();
  context.configure({ device, format, alphaMode: "opaque" });

  return { adapter, device, canvas, context, format, hasTimestamp };
}
