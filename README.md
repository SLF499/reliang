# 热量账本 · 网页版 App（PWA）

纯静态网页 App：不用小程序、不用审核、不用服务器接口。手机浏览器打开就能用，还可以「添加到主屏幕」，像 App 一样全屏启动、离线可用。

和小程序版共用同一套食物数据和业务逻辑（98 种常见食物、按克数估算热量、按天记录、每日目标、建议热量计算、自定义食物）。

## 本地跑起来

```bash
node scripts/serve-web.js 5173
```

然后浏览器打开 <http://127.0.0.1:5173>。

**手机上打开**（电脑和手机连同一个 WiFi）：

```bash
node scripts/serve-web.js 5173
# 终端会打印：同一 WiFi 的手机访问：http://192.168.x.x:5173
```

手机浏览器输入那个地址即可。第一次可能弹 Windows 防火墙提示，选「允许」；没弹就手动放行 Node.js 的专用网络访问。

> 局域网 HTTP 访问时没有 Service Worker（不是安全上下文），所以**不能安装、不能离线**，但功能都正常。正式用建议按下面的方式部署到 HTTPS。

## 装到手机桌面

- **iPhone**：Safari 打开 → 底部「分享」→「添加到主屏幕」→ 命名「热量账本」
- **Android**：Chrome 打开 → 右上角菜单 →「安装应用」或「添加到主屏幕」

安装后从桌面图标启动，是全屏的（没有浏览器地址栏），断网也能打开之前加载过的版本。

## 部署上线（免费，5 分钟）

网页版没有任何后端，把 `webapp/` 整个文件夹传上去就行：

| 平台 | 做法 |
| --- | --- |
| **Vercel** | <https://vercel.com/new> 导入仓库，或 `npx vercel --prod`，Root Directory 选 `webapp` |
| **Netlify** | <https://app.netlify.com/drop>，直接把 `webapp` 文件夹拖进去 |
| **Cloudflare Pages** | 连接仓库，构建命令留空，输出目录填 `webapp` |
| **GitHub Pages** | 把 `webapp` 推到 `gh-pages` 分支 |

部署完会给你一个 `https://xxx.vercel.app` 之类的网址，HTTPS 自动开启，PWA 就能安装和离线了。

> 国内访问国外托管会慢一些，也可能不稳定。要稳定的话用国内云（需要域名 + ICP 备案），或微信云开发的静态托管（要小程序账号）。只是自己和朋友用，Vercel/Netlify 足够。

## 更新代码之后

改了页面或逻辑，记得把 `sw.js` 里的

```js
var CACHE = 'yyk-v1';
```

改成 `yyk-v2`（每次加一），否则老用户可能还在看缓存里的旧版本。

## 打包成安卓 APK（可选）

网页版可以直接用 [PWABuilder](https://www.pwabuilder.com/) 打包：填上线后的网址 → 生成签名 APK / AAB，下载后装到安卓手机上，就能像普通 App 一样安装、分享安装包。

想更彻底（上架应用商店、用原生能力），再用 Capacitor / React Native 套壳，需要 Android Studio；iOS 上架还需要 Apple 开发者账号（$99/年）和 Mac。一般先用「添加到主屏幕」最省事。

## 数据

记录保存在浏览器的 `localStorage`，三个 key 和小程序版一致：

| key | 内容 |
| --- | --- |
| `yyk_settings_v1` | 每日目标、性别、年龄、身高、体重、活动量、目标 |
| `yyk_logs_v1` | `{ "2026-12-12": [{ name, grams, kcal, kcalPer100, emoji, unit, time }] }` |
| `yyk_custom_foods_v1` | 自定义食物数组 |

注意：数据只在这台设备的这个浏览器里，换设备/清浏览器数据会丢；Safari 的「清除历史记录」也会清掉。

## 自测

```bash
node scripts/test-web-core.js     # 核心逻辑：存储、汇总、删除、最近吃过、日期、热量公式、数据一致性
node scripts/shoot-web.js         # 无头浏览器走一遍流程并截图（需要先起 serve-web 和 Edge 调试端口）
node scripts/build-web-data.js    # 从小程序食物库重新生成 webapp/js/foods.js
```

界面预览图在 [`preview-web/`](../preview-web) 目录。

## 文件说明

```
webapp/
├── index.html              # 三个视图：记录 / 我的 / 添加
├── css/app.css
├── js/core.js              # 存储、日期、热量计算（无框架，可在 Node 里直接测）
├── js/app.js               # 页面渲染与交互
├── js/foods.js             # 食物数据（由 scripts/build-web-data.js 生成，勿手改）
├── manifest.json            # PWA 配置（名称、图标、主题色）
├── sw.js                   # 离线缓存
└── icons/                  # 192 / 512 / maskable / apple-touch
```
