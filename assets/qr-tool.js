(() => {
  "use strict";
  const editor = document.getElementById("qr-studio");
  if (!editor) return;
  const $ = id => document.getElementById("qr-" + id);
  const t = (zh, en) => editor.dataset.lang === "zh" ? zh : en;
  const svgNS = "http://www.w3.org/2000/svg";
  const source = $("source");
  const download = $("export");
  const copy = $("copy");
  copy.hidden = !(navigator.clipboard && window.ClipboardItem);
  const inputMode = () => editor.querySelector('[name="qr-mode"]:checked').value;
  const utf8 = new TextEncoder();
  let current = null;
  let logo = "";
  let logoRevision = 0;
  let logoLoading = false;
  let exporting = false;
  let scheduled;
  let cached = {};
  let draft = {url: source.value, text: ""};
  let previousMode = inputMode();
  const status = message => { $("status").textContent = message; };

  function getPayload() {
    const text = source.value;
    if (!text.trim()) throw new Error(t("请输入网址或文本。", "Enter a URL or text."));
    if (inputMode() === "text") return text;
    const raw = text.trim();
    let url;
    try {
      if (/\s/.test(raw)) throw new Error();
      const hasScheme = /^[a-z][a-z0-9+.-]*:/i.test(raw);
      if (!hasScheme && !/^[^/]+\.[^/]+/.test(raw)) throw new Error();
      url = new URL(hasScheme ? raw : "https://" + raw);
      if (!["https:", "http:"].includes(url.protocol) || !url.hostname || url.username || url.password) throw new Error();
    } catch {
      throw new Error(t("请输入完整的网址，例如 https://example.com。", "Enter a web address such as https://example.com."));
    }
    return url.href;
  }

  function luminance(hex) {
    const rgb = [1,3,5].map(i => parseInt(hex.slice(i,i+2),16) / 255)
      .map(v => v <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4);
    return 0.2126 * rgb[0] + 0.7152 * rgb[1] + 0.0722 * rgb[2];
  }

  function svgNode(tag, attributes) {
    const el = document.createElementNS(svgNS, tag);
    for (const [name,value] of Object.entries(attributes)) el.setAttribute(name, value);
    return el;
  }

  function getMatrix(payload) {
    const level = logo ? "H" : $("correction").value;
    if (cached.payload === payload && cached.level === level) return cached.qr;
    const bytes = utf8.encode(payload);
    if (!window.qrcode) throw new Error(t("编码器未加载，请刷新页面重试。","The encoder did not load. Reload this page to retry."));
    const qr = window.qrcode(0, level);
    try {
      if (bytes.length > {M:2331,Q:1663,H:1273}[level]) throw new Error();
      qr.addData(String.fromCharCode(...bytes), "Byte");
      qr.make();
    } catch {
      throw new Error(t("内容太长，请缩短网址或文本，或移除标志以增加容量。", "Shorten the URL or text, or remove the logo to fit more content."));
    }
    cached = {payload, level, qr};
    return qr;
  }

  function makeSvg(payload) {
    const ink = $("ink").value;
    const paper = $("paper").value;
    if ((luminance(paper) + 0.05) / (luminance(ink) + 0.05) < 4.5) {
      throw new Error(t("颜色对比不足。请加深码点颜色或调亮背景。", "Increase contrast by darkening the ink or lightening the background."));
    }
    const qr = getMatrix(payload);
    const n = qr.getModuleCount();
    const margin = 4;
    const side = n + 2 * margin;
    const pixels = Number($("size").value);
    if (pixels < 3 * side) throw new Error(t("请增大导出尺寸，让每个码点有足够像素。","Increase the export size to give each module enough pixels."));
    const svg = svgNode("svg", {viewBox:"0 0 " + side + " " + side, width:pixels, height:pixels, role:"img",
      "aria-label":t("当前内容的二维码预览", "QR preview of the current content")});
    svg.append(svgNode("rect", {width:side, height:side, fill:paper}));
    let path = "";
    for (let y = 0; y < n; y++) {
      for (let x = 0; x < n; ) {
        if (!qr.isDark(y,x)) { x++; continue; }
        const start = x;
        while (x < n && qr.isDark(y,x)) x++;
        const width = x - start;
        path += 'M' + (start+margin) + ' ' + (y+margin) + 'h' + width + 'v1h-' + width + 'z';
      }
    }
    svg.append(svgNode("path", {d:path, fill:ink, "shape-rendering":"crispEdges"}));
    if (logo) {
      const box = Math.max(3, Math.floor(n * .16) | 1);
      const start = (side - box) / 2;
      svg.append(svgNode("rect",{x:start-0.5,y:start-0.5,width:box+1,height:box+1,fill:paper}));
      svg.append(svgNode("image",{href:logo,x:start,y:start,width:box,height:box,preserveAspectRatio:"xMidYMid meet"}));
    }
    return svg;
  }

  function update() {
    clearTimeout(scheduled);
    const drawing = $("drawing");
    current = null;
    let message = "";
    try {
      if (logoLoading) throw new Error(t("正在读取标志…", "Reading logo…"));
      const payload = getPayload();
      const svg = makeSvg(payload);
      drawing.replaceChildren(svg);
      $("destination").textContent = payload.length > 128 ? payload.slice(0,125) + "…" : payload;
      $("dim").textContent = $("size").value + " × " + $("size").value;
      current = svg;
    } catch (error) {
      message = error.message;
      drawing.replaceChildren();
      $("destination").textContent = "";
      $("dim").textContent = "";
    }
    $("placeholder").hidden = !!current;
    status(message);
    $("correction").disabled = !!logo;
    if (logo) $("correction").value = "H";
    download.disabled = !current || exporting;
    copy.disabled = !current;
    download.textContent = t("下载 ", "Download ") + $("format").value;
  }

  function scheduleUpdate() {
    current = null;
    download.disabled = true;
    copy.disabled = true;
    clearTimeout(scheduled);
    scheduled = setTimeout(update, 90);
  }

  function decodeImage(url) {
    return new Promise((resolve, reject) => {
      const img = new Image();
      img.onload = () => resolve(img);
      img.onerror = reject;
      img.src = url;
    });
  }

  $("logo").addEventListener("change", async () => {
    const version = ++logoRevision;
    const file = $("logo").files[0];
    logo = "";
    logoLoading = !!file;
    $("clear-logo").hidden = !file;
    update();
    if (!file) return;
    const url = URL.createObjectURL(file);
    let failure = "";
    try {
      if (!["image/png","image/jpeg","image/webp"].includes(file.type) || file.size > 4 * 1024 * 1024) throw new Error();
      const img = await decodeImage(url);
      if (version !== logoRevision) return;
      const canvas = document.createElement("canvas");
      const scale = Math.min(1, 256 / Math.max(img.naturalWidth, img.naturalHeight));
      canvas.width = Math.max(1, Math.round(img.naturalWidth * scale));
      canvas.height = Math.max(1, Math.round(img.naturalHeight * scale));
      canvas.getContext("2d").drawImage(img, 0, 0, canvas.width, canvas.height);
      logo = canvas.toDataURL("image/png");
    } catch {
      failure = t("无法读取标志。请选择 4 MB 以内的 PNG、JPEG 或 WebP 图片。","Choose a PNG, JPEG or WebP logo up to 4 MB.");
    } finally {
      URL.revokeObjectURL(url);
      if (version === logoRevision) {
        logoLoading = false;
        if (failure) {
          $("logo").value = "";
          $("clear-logo").hidden = true;
        }
        update();
        if (failure) status(failure);
      }
    }
  });
  $("clear-logo").addEventListener("click", () => {
    ++logoRevision;
    logo = "";
    logoLoading = false;
    $("logo").value = "";
    $("clear-logo").hidden = true;
    update();
  });
  for (const radio of editor.querySelectorAll('[name="qr-mode"]')) {
    radio.addEventListener("change", () => {
      const mode = inputMode();
      draft[previousMode] = source.value;
      previousMode = mode;
      source.value = draft[mode];
      $("source-label").textContent = mode === "url" ? t("要打开的网址","Destination URL") : t("扫码后显示的文本", "Text shown after scanning");
      source.inputMode = mode === "url" ? "url" : "text";
      update();
      source.focus();
    });
  }
  source.addEventListener("input",scheduleUpdate);
  for (const key of ["paper","ink","size","correction","format"]) $(key).addEventListener("input",update);

  // One printable page containing the rendered JPEG, with byte-accurate cross references.
  // Embedding the image also keeps a custom center logo identical to the preview.
  async function asPdf(jpeg, pixels) {
    const bytes = new Uint8Array(await jpeg.arrayBuffer());
    const chunks = [];
    const offsets = [0];
    let length = 0;
    function append(value) {
      const chunk = typeof value === "string" ? utf8.encode(value) : value;
      chunks.push(chunk);
      length += chunk.length;
    }
    function object(number, contents) {
      offsets[number] = length;
      append(number + " 0 obj\n");
      for (const part of contents) append(part);
      append("\nendobj\n");
    }
    append("%PDF-1.4\n");
    object(1,["<< /Type /Catalog /Pages 2 0 R >>"]);
    object(2,["<< /Type /Pages /Kids [3 0 R] /Count 1 >>"]);
    object(3,["<< /Type /Page /Parent 2 0 R /MediaBox [0 0 300 300] /Resources << /XObject << /QR 4 0 R >> >> /Contents 5 0 R >>"]);
    object(4,["<< /Type /XObject /Subtype /Image /ColorSpace /DeviceRGB /BitsPerComponent 8 /Width " + pixels + " /Height " + pixels + " /Filter /DCTDecode /Length " + bytes.length + " >>\nstream\n",bytes,"\nendstream"]);
    const draw = "q 300 0 0 300 0 0 cm /QR Do Q";
    object(5,["<< /Length " + draw.length + " >>\nstream\n",draw,"\nendstream"]);
    const xref = length;
    append("xref\n0 6\n0000000000 65535 f \n");
    for (const offset of offsets.slice(1)) append(String(offset).padStart(10,"0") + " 00000 n \n");
    append("trailer\n<< /Size 6 /Root 1 0 R >>\nstartxref\n" + xref + "\n%%EOF\n");
    return new Blob(chunks, {type:"application/pdf"});
  }

  async function encodeFile(svg, format, side) {
    const vector = new Blob([new XMLSerializer().serializeToString(svg)],{type:"image/svg+xml;charset=utf-8"});
    if (format === "SVG") return vector;
    const url = URL.createObjectURL(vector);
    try {
      const img = await decodeImage(url);
      const canvas = document.createElement("canvas");
      canvas.width = side;
      canvas.height = side;
      canvas.getContext("2d").drawImage(img,0,0,side,side);
      const blob = await new Promise(resolve => canvas.toBlob(resolve,format === "PNG" ? "image/png" : "image/jpeg",.98));
      if (!blob) throw new Error();
      return format === "PDF" ? await asPdf(blob,side) : blob;
    } finally {
      URL.revokeObjectURL(url);
    }
  }

  copy.addEventListener("click", async () => {
    update();
    if (!current) return;
    try {
      const image = encodeFile(current, "PNG", Number($("size").value));
      await navigator.clipboard.write([new ClipboardItem({"image/png":image})]);
      status(t("已复制二维码图片。", "QR image copied."));
    } catch {
      status(t("浏览器未允许复制图片，可以下载 PNG。", "Clipboard unavailable. Download the PNG instead."));
    }
  });

  download.addEventListener("click", async () => {
    if (exporting) return;
    update();
    if (!current) return;
    exporting = true;
    download.disabled = true;
    const format = $("format").value;
    const pixels = Number($("size").value);
    try {
      const blob = await encodeFile(current,format,pixels);
      const url = URL.createObjectURL(blob);
      const anchor = document.createElement("a");
      anchor.href = url;
      anchor.download = "qr-" + pixels + "." + format.toLowerCase();
      document.body.append(anchor);
      anchor.click();
      anchor.remove();
      setTimeout(() => URL.revokeObjectURL(url),60000);
      status(t("已生成 ", "File ready: ") + anchor.download);
    } catch {
      status(t("文件生成失败，请重新下载或选择 SVG。", "Export failed. Retry or choose SVG."));
    } finally {
      exporting = false;
      download.disabled = !current;
    }
  });

  update();
})();
