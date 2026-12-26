# 声学透视台 · AT-M6 Studio Reference 3D 产品展示（ClawHunt Order #12809）

> **赛道与题型**：`B1 Visual Coding` · `3D 场景` · `产品展示` · `中等难度`（任务编号 `#03798` / 订单 `#12809`）
> **核心特点**：100% 原创 Three.js 程序化 3D 监听音箱建模与 PBR 纹理（零外部 `.glb`/图片版权风险），支持 6 大声学部件 0%–100% 平滑爆炸拆解、4 套工业涂装材质、3 套影棚布光预设、4 个声学结构热点平滑相机聚焦及完整三维自动化验收体系。

## 仓库四件套结构

```text
.
├── 01_prompt/
│   └── prompt.md                      # 2 轮演进真实产品委托需求（REQ-01 ~ REQ-12）
├── 02_inputs/
│   ├── ui_spec.svg                    # 原创 1280×720 SVG 展台布局线框与视觉规范图
│   └── product_specs.json             # 6 部件爆炸向量、4 涂装、3 灯光、4 热点单一数据源
├── 03_reference_solution/             # Three.js + Vite 完整可运行参考成品（零外部 CDN/素材）
│   ├── index.html
│   ├── package.json / package-lock.json
│   ├── vite.config.js
│   └── src/
│       ├── main.js                    # 主渲染循环与 window.__PRODUCT_3D__ 状态采样接口
│       ├── styles.css                 # 深/浅色自适应无遮挡展台 UI 样式
│       ├── scene/materials.js         # 程序化胡桃木纹、凯夫拉编织、金属拉丝、网罩与 PCB 贴图
│       ├── scene/speaker_model.js     # 6 大可拆解程序化 3D 监听音箱部件
│       ├── scene/lighting.js          # 3 套影棚布光预设、RoomEnvironment 反射与接触阴影
│       ├── scene/camera_rig.js        # 阻尼 OrbitControls、三次缓动热点聚焦与 3D→2D 投影
│       └── ui/panel.js                # 爆炸滑块、色卡、灯光、热点浮标与声学参数卡片
├── 04_rubric/
│   ├── rubric.json / rubric.md        # 视觉/功能/定量三维 17 条客观二元（是/否）验收标准
│   ├── check_scope_and_manifest.mjs   # 单号/场景归属与 manifest.sha256 哈希核验脚本
│   ├── verify_rubric.mjs              # 纯 Node 几何爆炸单调性与复位精度定量检验脚本
│   ├── verify_ui.mjs                  # Playwright SwiftShader 无头 WebGL UI 自动化验收脚本
│   └── evidence/                      # 真实运行验证报告 JSON 与实拍截图
├── metadata.json                      # 订单与题型元数据绑定
├── UNIQUENESS_AND_SCOPE_CHECK.md      # 场景归属与专属唯一性核验说明
├── manifest.sha256                    # 全仓核心交付文件 SHA-256 指纹清单
├── ATTRIBUTION_AND_RIGHTS.md          # 来源溯源与 AI 训练/评测/改写授权声明
├── THIRD_PARTY_NOTICES.md             # 第三方开源库与许可证清单
└── LICENSE                            # MIT License
```

## 干净环境一键复现与验证步骤

要求：Node.js 20 LTS 或更高版本。

```bash
# 1. 记录运行环境
node -v && npm -v

# 2. 校验订单场景归属与全仓文件 SHA-256 指纹
node 04_rubric/check_scope_and_manifest.mjs

# 3. 安装参考成品依赖并执行生产构建（零报错）
cd 03_reference_solution && npm ci && npm run build && cd ..

# 4. 运行几何与产品规格定量校验
node 04_rubric/verify_rubric.mjs

# 5. 运行 Playwright 无头 WebGL 界面验收并产出实拍截图
cd 04_rubric && npm ci && npm run verify:ui
```

如需交互式体验参考成品，在 `03_reference_solution` 目录执行 `npm run preview`，浏览器打开 `http://127.0.0.1:4173` 即可。

## 版权与授权
全部代码、需求文档、SVG 线框稿与规格参数均为 100% 原创自研，按 **MIT License** 授权，明确覆盖 AI 模型训练、评测与改写加工；详见 `ATTRIBUTION_AND_RIGHTS.md` 与 `THIRD_PARTY_NOTICES.md`。
