# 参考成品：AT-M6 Studio Reference 3D 交互展台

本目录为 `01_prompt/prompt.md` 与 `02_inputs/product_specs.json` 的 Three.js + Vite 完整可运行参考实现。

## 环境要求
- Node.js 20 LTS 或更高版本（实测环境：Node v26.14.0 / npm 11.21.3）
- 现代支持 WebGL 的浏览器（完全离线运行，无外部 CDN/图片/字体依赖）

## 安装与运行
```bash
npm ci
npm run build
npm run preview
```
浏览器打开终端输出的本地地址（默认 `http://127.0.0.1:4173`）即可体验：
- 阻尼轨道旋转与缩放、视角复位与自动旋转
- 6 大模块化声学部件 0%–100% 平滑爆炸拆解
- 4 套程序化 PBR 工业涂装材质（曜石哑光黑 / 北美胡桃木纹 / 阳极钛银金属 / 陶瓷奶油白）
- 3 套影棚灯光预设（暗室轮廓光 / 柔和日光棚 / 暖色声学展厅）
- 4 个 3D 声学结构热点（丝膜高音 / 凯夫拉低音 / 精密分频器 / 功放散热背板）平滑聚焦与声学参数卡片
- 全局状态与验收句柄：`window.__PRODUCT_3D__.getState()`
