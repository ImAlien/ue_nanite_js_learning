# WebGPU Nanite 复现

教学级 **UE5 Nanite 虚拟化几何体渲染器** 复现,用 TypeScript + WebGPU 从零实现。
程序化生成一个包含上亿三角形的大场景,并用 Nanite 式管线渲染——**渲染开销与几何总量脱钩,只与屏幕像素相关**。

![预览](scripts/smoketest.png)

在默认场景(**10000 个实例、约 2.05 亿 LOD0 三角形**)下,每帧实际只光栅化约 640 万三角形,
**加速比约 32×**,无头 Chrome 下 60 FPS(vsync 封顶)。

---

## 复现的四大核心特性

| 特性 | 实现位置 | 说明 |
|------|---------|------|
| **Cluster + DAG 层级 LOD** | `src/mesh/cluster.ts`, `dag.ts`, `simplify.ts` | 网格切成 ~128 三角形/簇;自底向上 [分组→合并→QEM简化→再切簇] 构建 LOD DAG;记录单调误差,GPU 端按屏幕空间误差选出无裂缝的 DAG "切面" |
| **GPU 驱动剔除** | `src/render/cull.wgsl` | 实例级 + 簇级:视锥剔除 + 法线锥背面剔除 + 基于 HZB 的两轮遮挡剔除,全部在 compute shader 里完成 |
| **软件光栅化 + Visibility Buffer** | `src/render/raster.wgsl` | compute 光栅化像素级小三角形,写 visibility buffer;材质阶段(`shade.wgsl`)再解算 |
| **海量实例大场景** | `src/scene/scene.ts` | 数千实例引用程序化高模资产,场景总量达上亿三角形 |

---

## 运行

需要支持 WebGPU 的浏览器(Chrome / Edge 113+)。

```bash
npm install
npm run dev      # 打开 http://localhost:5173
```

生产构建:`npm run build` → `npm run preview`。

无头冒烟测试(用本机 Chrome 跑一帧并截图,验证 WGSL 能编译运行):

```bash
npm run build
node scripts/smoketest.mjs   # 输出 scripts/smoke.log 与 scripts/smoketest.png
node scripts/views.mjs       # 抓取各调试视图截图
```

### 操作
- **WASD** 移动,**鼠标拖拽** 转向,**Shift** 加速,**Q/E** 升降。
- 右上角面板:**启用 Nanite 开关**、切换可视化(着色 / 簇ID / LOD层级 / 三角密度 / 法线 / 深度)、调 LOD 误差阈值、冻结剔除、开关 HZB 遮挡剔除与法线锥剔除。

### Nanite 开关(直观对比)
关闭"启用 Nanite"即切到**暴力基线**(强制全部 LOD0、无逐簇 LOD/剔除,仅保留实例级剔除以免卡死),
画面几乎一模一样,但代价天差地别。默认场景实测:

| 模式 | 光栅化三角 | 可见簇 | FPS |
|------|-----------|--------|-----|
| Nanite ON | 6.37M | 84.6K | 60(流畅) |
| 暴力基线 | **74.38M(11.7×)** | 1.03M | 31.9(近乎腰斩) |

三角形数量差异即 Nanite 的核心收益;把 `GRID_N`/`SUBDIV` 调更大,帧率差距会进一步拉开。

### 关键验证点
- **LOD 层级** 视图:近处细(青/绿)、远处粗(蓝/紫),随相机距离平滑分带,接缝处无裂缝 → DAG LOD + 边界锁定生效。
- **簇 ID** 视图:每个物体被切成紧致的彩色簇块 → 簇构建生效。
- **冻结剔除** 后飞离:可见列表定格,能看到被剔除的部分 → GPU 剔除生效。
- Stats 面板 **加速比 = 场景三角(LOD0全量) / 实际光栅化三角**,直观体现"开销与几何总量脱钩"。

---

## 架构 / 每帧管线

```
构建期(CPU, 一次):
  程序化网格 → 切簇(LOD0) → 反复[分组→合并→锁边界→QEM简化→再切簇] → LOD DAG
  → 打包进统一 GPU 缓冲(顶点/三角/簇/实例)

运行期(GPU, 每帧):
  clear visbuffer
  → cull.wgsl   (实例/簇 剔除 + DAG LOD 选择 → 压实的可见簇列表 + indirect 参数)
  → raster.wgsl (两遍软件光栅化:PassA 原子深度 / PassB 写 payload)
  → shade.wgsl  (全屏解算 visbuffer:反查三角→重算重心→插值法线→着色/调试)
  → hzb.wgsl    (由本帧深度构建 HZB mip 链,供下一帧遮挡剔除)
```

源码目录:
```
src/
  math/      向量/矩阵/相机(视锥平面提取)
  mesh/      程序化网格、噪声、簇构建、QEM简化、LOD DAG
  scene/     资产打包 + 海量实例散布
  gpu/       WebGPU 初始化与缓冲辅助
  render/    编排器 nanite.ts + 各 pass 的 .wgsl
  ui/        统计叠层
```

---

## 关键技术决策

- **WebGPU 无 64 位原子**:真实 Nanite 用 64 位 `atomicMax`(深度高位 + payload 低位)。
  本项目改用**两遍法**:Pass A 用 `atomicMin` 写完整 32 位深度;Pass B 在深度相等处非原子写 payload
  (`payload = 可见簇索引*128 + 局部三角`)。既保留完整深度精度,又不受 payload 位宽限制,
  冲突仅在两三角深度按位完全相同时发生,概率极低。见 `raster.wgsl`。
- **无裂缝 LOD**:QEM 简化时**锁定簇组外壳边界顶点**(`simplify.ts` 的 `locked` 集合),
  相邻组共享边界不移动 → 相邻 LOD 严丝合缝。DAG 误差强制单调,保证 GPU 切面全局一致。
- **DAG 切面选择规则**:某簇被绘制当且仅当 `父层误差投影 > 阈值` 且 `本层误差投影 ≤ 阈值`。
  叶簇误差=0、根簇父误差=∞,自然覆盖两端。见 `cull.wgsl` 的 `processCluster`。
- **HZB 遮挡剔除**:本帧深度 → max 降采样 mip 链;下一帧按包围球屏幕范围选 mip 采样,
  比较球最近深度与遮挡体最远深度。首帧禁用(HZB 未就绪)。

---

## 已知限制

- 仅不透明材质;无半透明 / 蒙皮动画(与早期 UE5 Nanite 一致)。
- 软件光栅化按 32 位原子两遍法实现(WebGPU 无 64 位原子);大三角形未走硬件光栅化路径,
  依赖 LOD 使屏幕三角保持像素级来控制单三角开销。
- 簇划分用**贪心区域生长**而非 METIS;简化用 QEM,质量弱于 Nanite 生产实现。
- 无磁盘流送(数据全驻显存);场景规模受显存约束。分辨率上限 1600 宽以控制软件光栅化开销。
- LOD DAG 在 JS 中于**加载时**构建(默认约 0.6s);更大的资产会更慢。

## 可调参数(`src/main.ts` 顶部)

- `SUBDIV`:资产细分级别(单体精度)。
- `GRID_N` / `SPACING`:实例网格边长与间距(场景规模)。
- `MAX_RENDER_W`:渲染分辨率上限。
