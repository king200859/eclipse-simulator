# 日月食模拟器

一个用于讲解日食和月食形成过程的交互式 Web 模拟器。界面通过 Three.js 展示自转的太阳、地球与月球，并用光线、本影和半影帮助理解三者的空间关系。

## 功能

- 日食与月食模式切换
- 食过程时间轴、播放、暂停和重置
- 轨道倾角调节与对齐状态展示
- 天体、光线、本影和半影教学标注
- 视图缩放和真实天体纹理
- 适用于桌面与移动设备的响应式界面

## 技术栈

- React 19、Next.js 16 与 TypeScript
- Three.js 三维天体渲染
- vinext、Vite 与 Cloudflare Workers 构建链路

## 本地运行

需要 Node.js `>=22.13.0`。

```bash
npm install
npm run dev
```

## 验证

```bash
npm run lint
npm test
```

## 说明

模拟器用于交互式科普演示，时间与比例为教学呈现，不应用于天文观测或食象预报。

天体纹理来自 [Solar System Scope](https://www.solarsystemscope.com/textures/)，采用 CC BY 4.0 许可。
