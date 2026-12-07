# URL 链接转二维码 · URL to QR Code Generator

把网址或文字变成静态二维码，在设备上生成 PNG、SVG、JPG 或 PDF。无需登录，也不需要后端。

Create a static QR code for a URL or text and export PNG, SVG, JPG or PDF. Runs entirely in your browser with no backend.

[在线试用](https://niege9292.github.io/tools/url-to-qr/) · [Live demo in English](https://niege9292.github.io/en/tools/url-to-qr/)

## 本地运行 · Run locally

克隆仓库后，进入目录启动一个静态服务。

From the cloned repository, start a static file server.

```sh
python3 -m http.server 8000
```

中文入口为 `http://localhost:8000/`，英文入口为 `http://localhost:8000/en/`。
可用现代浏览器直接打开，不需要安装依赖或设置 API 密钥。

Open `http://localhost:8000/` for Chinese or `http://localhost:8000/en/` for English.
No dependencies to install or API keys to configure. A modern browser is required.

## 代码与许可证 · Source and license

页面入口在 `index.html` 与 `en/index.html`，浏览器逻辑在 `assets/qr-tool.js`。项目代码使用 MIT 许可证。

The entry pages are `index.html` and `en/index.html`. The browser code is in `assets/qr-tool.js`. The project code is MIT-licensed.

二维码编码使用 MIT 授权的 qrcode-generator 1.4.4，许可文本位于 assets/vendor/。

The bundled qrcode-generator 1.4.4 is distributed under its own MIT license in assets/vendor/.
