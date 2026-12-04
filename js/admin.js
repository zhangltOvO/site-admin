/* ============================================================
   站点后台（独立子域名）
   - 密码校验：PBKDF2-SHA256 比对 auth.json 中的哈希
   - 令牌保护：GitHub 访问令牌用密码派生密钥 AES-GCM 加密后只存本机
   - 全部配置写入主站仓库的 config.json；图标/文档文件写入 files/
   - 纯静态站点：密码锁的是界面，真实写权限来自令牌
   ============================================================ */
(function () {
  "use strict";

  var API = "https://api.github.com";
  var OWNER = "zhangltOvO";
  var REPO_MAIN = "site-hrgc";
  var REPO_ADMIN = "site-admin";
  var REPOS_REDIRECT = ["site-hurong", "site-cogreen"];
  var BRANCH = "main";
  var SEALED_KEY = "hrgc_admin_sealed_v1";
  var REDIRECT_KEY = "hrgc_redirect_target";
  var CFG_KEY = "hrgc_admin_cfg_v1";      // 已发布配置（本机缓存）
  var DRAFT_KEY = "hrgc_admin_draft_v1";  // 未发布草稿，刷新不丢
  var SITE_URL = "https://hrgc.cc.cd/";

  /* 与主站 config.json 完全一致的默认配置，用于「恢复默认」 */
  var DEFAULT = {
    version: 1, revision: 1, enabled: true,
    site: {
      title: "郑州上街中铝产业园绿色改造方案",
      subtitle: "2026 年全国青少年科学研究探究建模能力大赛 · 项目资料站",
      brand: "中铝产业园绿色改造 · 项目资料站",
      team: "互通首创",
      members: "靳桐（总体梳理与完善报告）｜李武燊（实地调研与日志整理）｜张乐天（项目思路与方案组织）",
      school: "郑州市第二高级中学 · 高中组 · 科学与工程创新实践",
      foot_domain: "hrgc.cc.cd", foot_note: ""
    },
    labels: {
      title_suffix: " · 项目资料站", nav_docs: "文档资料", nav_modules: "计算工具",
      sec_docs: "文档资料", sec_docs_hint: "点击卡片查看文件内容",
      sec_modules: "工具模块", sec_modules_hint: "预留扩展入口",
      meta_team: "团队：", card_updated: "更新 ", card_view: "查看 →",
      card_view_new: "打开文件 ↗",
      badge_ready: "已上线", badge_pending: "开发中 · 预留入口", module_open: "打开工具",
      foot_team_suffix: " 项目组", doc_pdf: "PDF 文档", doc_image: "图片",
      viewer_open_file: "打开 / 下载文件",
      viewer_no_preview: "此类型文件无法在网页内预览，请点上方按钮打开或下载。",
      viewer_pdf_loading: "正在载入文档，请稍候…", viewer_pdf_page: "页",
      viewer_pdf_prev: "上一页", viewer_pdf_next: "下一页",
      viewer_pdf_failed: "在线预览加载失败，请点「打开 / 下载文件」查看原件。",
      viewer_use_pdfjs: "用网页预览", viewer_use_native: "用系统预览",
      viewer_office_hint: "正在通过在线预览服务打开。若长时间空白，请点「打开 / 下载文件」。",
      viewer_zoom_hint: "双指可缩放，点击图片可放大查看",
      viewer_sheet_loading: "正在本地解析表格…",
      viewer_sheet_failed: "表格解析失败，请点「打开 / 下载文件」用表格软件查看。",
      viewer_sheet_hint: "表格在网页内本地解析，不会上传到任何外部服务。",
      viewer_text_loading: "正在读取文件内容…",
      viewer_text_failed: "文件读取失败，请点「打开 / 下载文件」。",
      viewer_ppt_hint: "演示文稿 / Word 文档无法在网页内还原排版，请点「打开 / 下载文件」用 Office 或 WPS 查看。",
      viewer_brand: "← 项目资料站", viewer_back: "← 返回主界面",
      viewer_open_pdf: "在新标签页打开 PDF", viewer_not_found: "未找到对应文档",
      viewer_not_found_desc: "请从主界面选择要查看的文件。",
      viewer_date: "更新日期 ", viewer_file: "文件 ",
      loading: "正在加载…", config_error: "配置读取失败，已显示默认设置。"
    },
    theme: {
      accent: "#0a6640", accent_text: "#ffffff",
      bg: "#f5f5f7", surface: "#ffffff",
      text: "#1d1d1f", text2: "#6e6e73", text3: "#aeaeb2", line: "#e2e2e7",
      radius_page: 20, radius_card: 16, radius_ctrl: 10, radius_chip: 6
    },
    icon: { mode: "text", text: "铝", color: "", url: "" },
    maintenance: { title: "站点暂时关闭", note: "页面正在维护，请稍后再访问。", contact: "" },
    preload: {
      mode: "smart", on_idle: true, on_hover: true,
      prefetch_viewer: true, prefetch_previews: true, hover_delay_ms: 250
    },
    preview: {
      mobile_auto: true, pdf_engine: "pdfjs", office_online: false,
      desktop_pdfjs: true, local_office: true, max_dpr: 2,
      open_new_tab: false            /* 开启后点击文档卡片直接用新标签页打开原文件 */
    },
    subpages: { back_link: true, label: "← 返回主界面" },
    /* 上传时把水印真正写进文件内部（PDF 每页嵌入图片水印、图片叠加平铺水印）。
       配置只影响「之后上传 / 重新生成」的文件，绝不覆盖已有用户设置。 */
    watermark: {
      enabled: true,
      text: "互融共创 · 项目资料",
      sub: "",
      color: "#1f1f22",
      opacity: 0.16,
      size: 30,
      rotate: -30,
      mode: "tile",                 /* tile = 满页平铺；center = 中央一条 */
      on_html: false,               /* HTML 子页是否也写入可见水印层 */
      keep_source: true             /* 保留 files/_source/ 原件，供改水印后重新生成 */
    },
    docTypes: [
      { id: "pdf", label: "", ext: "pdf" },
      { id: "image", label: "", ext: "png,jpg,jpeg,gif,webp,svg,bmp" },
      { id: "ppt", label: "PPT 演示", ext: "ppt,pptx,pps,pot,ppsx,pptm" },
      { id: "html", label: "HTML 网页", ext: "html,htm" },
      { id: "excel", label: "Excel 表格", ext: "xls,xlsx,xlsm,xlsb,csv" }
    ],
    docs: [
      { id: "shenbao", title: "大赛申报书", file: "files/shenbao.pdf", type: "pdf", date: "2026-11-06", desc: "2026 年全国青少年科学研究探究建模能力大赛申报书", summary: "项目基本信息、研究背景与选题依据、研究方案与预期成果的正式申报材料。" },
      { id: "report", title: "研究报告", file: "files/report.pdf", type: "pdf", date: "2026-11-06", desc: "郑州上街中铝产业园绿色改造方案 · 研究报告", summary: "围绕废水梯级利用与集中回用、熔炼余热回收与园区热网、铝灰及固废集中资源化三大循环系统，构建产业循环共生链，并给出投资与回收期测算。" },
      { id: "log", title: "科学探究日志", file: "files/log.pdf", type: "pdf", date: "2026-11-06", desc: "郑州上街中铝产业园绿色改造方案 · 科学探究日志", summary: "记录实地调研、访谈、建模与方案迭代全过程的探究日志。" },
      { id: "zhanban", title: "项目展板", file: "files/zhanban.jpg", type: "image", date: "2026-11-06", desc: "项目展板（一图速览）", summary: "核心创新点、三大循环系统流程、园区循环共生链与预期指标总览。" }
    ],
    modules: [
      { id: "calc", name: "项目数据计算工具", status: "pending", entry: "", note: "预留模块：用于后续接入项目数据计算工具。接入后此卡片将自动变为可点击入口。" }
    ]
  };

  var CFG = null, SAVED = "", TOKEN = "", PASSWORD = "", AUTH = null;
  var replaceIndex = -1;

  function $(id) { return document.getElementById(id); }
  function esc(s) {
    return String(s == null ? "" : s).replace(/&/g, "&amp;").replace(/</g, "&lt;")
      .replace(/>/g, "&gt;").replace(/"/g, "&quot;").replace(/'/g, "&#39;");
  }
  function clone(o) { return JSON.parse(JSON.stringify(o)); }
  function status(id, msg, cls) {
    var n = $(id); if (!n) return;
    n.textContent = msg; n.className = "status" + (cls ? " " + cls : "");
  }
  var toastTimer = null;
  function toast(msg) {
    var n = $("toast"); if (!n) return;
    n.textContent = msg; n.hidden = false;
    clearTimeout(toastTimer);
    toastTimer = setTimeout(function () { n.hidden = true; }, 3600);
  }

  /* ---------- 路径读写 ---------- */
  function getPath(o, p) {
    var parts = p.split("."), cur = o;
    for (var i = 0; i < parts.length; i++) {
      if (cur == null) return undefined;
      cur = cur[parts[i]];
    }
    return cur;
  }
  function setPath(o, p, v) {
    var parts = p.split("."), cur = o;
    for (var i = 0; i < parts.length - 1; i++) {
      var k = parts[i];
      if (cur[k] == null) cur[k] = /^\d+$/.test(parts[i + 1]) ? [] : {};
      cur = cur[k];
    }
    cur[parts[parts.length - 1]] = v;
  }
  /* 关键：旧的 normalize 只放行 6 个固定对象 + docs/modules，
     任何新增顶层设置（docTypes、revision、模块 kind 等）刷新后都会被吞掉，
     表现就是「改了没保存 / 又变回初始值」。这里改为保留全部顶层字段。 */
  function normalize(j) {
    var c = clone(DEFAULT);
    if (!j || typeof j !== "object") return ensureShape(c);
    Object.keys(j).forEach(function (k) {
      var v = j[k];
      if (["site", "labels", "theme", "icon", "maintenance", "preload"].indexOf(k) >= 0) {
        if (v && typeof v === "object") {
          c[k] = c[k] || {};
          Object.keys(v).forEach(function (kk) { c[k][kk] = v[kk]; });
        }
      } else {
        /* 深拷贝：避免 CFG 与传入的配置对象共享同一引用，
           后续原地修改（如改水印文字）不会污染来源数据 */
        c[k] = (v && typeof v === "object") ? clone(v) : v;
      }
    });
    return ensureShape(c);
  }
  /* 只补缺失键，绝不覆盖用户已保存的值（用于配置结构升级） */
  function fillMissing(obj, tpl) {
    Object.keys(tpl).forEach(function (k) {
      if (obj[k] === undefined) obj[k] = clone(tpl[k]);
    });
    return obj;
  }
  function ensureShape(c) {
    if (!Array.isArray(c.docTypes) || !c.docTypes.length) c.docTypes = clone(DEFAULT.docTypes);
    c.docTypes = c.docTypes.filter(function (t) { return t && t.id; });
    if (!Array.isArray(c.docs)) c.docs = clone(DEFAULT.docs);
    if (!Array.isArray(c.modules)) c.modules = clone(DEFAULT.modules);
    if (!c.preview || typeof c.preview !== "object") c.preview = clone(DEFAULT.preview);
    else fillMissing(c.preview, DEFAULT.preview);
    if (!c.subpages || typeof c.subpages !== "object") c.subpages = clone(DEFAULT.subpages);
    if (!c.watermark || typeof c.watermark !== "object") c.watermark = clone(DEFAULT.watermark);
    else fillMissing(c.watermark, DEFAULT.watermark);
    c.revision = Number(c.revision) || 1;
    return c;
  }

  /* ---------- 编解码 ---------- */
  function bytesHex(b) {
    return Array.prototype.map.call(b, function (x) { return ("0" + x.toString(16)).slice(-2); }).join("");
  }
  function hexBytes(h) {
    var out = new Uint8Array(h.length / 2);
    for (var i = 0; i < out.length; i++) out[i] = parseInt(h.substr(i * 2, 2), 16);
    return out;
  }
  function randomHex(n) {
    var b = crypto.getRandomValues(new Uint8Array(n));
    return bytesHex(b);
  }
  function b64FromText(s) {
    var bytes = new TextEncoder().encode(s), bin = "";
    for (var i = 0; i < bytes.length; i++) bin += String.fromCharCode(bytes[i]);
    return btoa(bin);
  }
  function textFromB64(b64) {
    var bin = atob(String(b64).replace(/\s/g, ""));
    var bytes = new Uint8Array(bin.length);
    for (var i = 0; i < bin.length; i++) bytes[i] = bin.charCodeAt(i);
    return new TextDecoder().decode(bytes);
  }

  /* ---------- 密码与令牌 ---------- */
  async function derive(pw, saltHex, iterations) {
    var key = await crypto.subtle.importKey("raw", new TextEncoder().encode(pw), "PBKDF2", false, ["deriveBits"]);
    var bits = await crypto.subtle.deriveBits(
      { name: "PBKDF2", salt: hexBytes(saltHex), iterations: iterations, hash: "SHA-256" }, key, 256);
    return bytesHex(new Uint8Array(bits));
  }
  async function verifyPassword(pw) {
    if (!AUTH) return false;
    var h = await derive(pw, AUTH.salt, AUTH.iterations);
    return h === AUTH.hash;
  }
  async function sealToken(pw, token) {
    var salt = randomHex(16), it = 60000;
    var keymat = hexBytes(await derive(pw, salt, it));
    var key = await crypto.subtle.importKey("raw", keymat, { name: "AES-GCM" }, false, ["encrypt", "decrypt"]);
    var iv = crypto.getRandomValues(new Uint8Array(12));
    var ct = await crypto.subtle.encrypt({ name: "AES-GCM", iv: iv }, key, new TextEncoder().encode(token));
    localStorage.setItem(SEALED_KEY, JSON.stringify({
      salt: salt, iterations: it, iv: bytesHex(iv), ct: bytesHex(new Uint8Array(ct))
    }));
  }
  async function unsealToken(pw) {
    var raw = localStorage.getItem(SEALED_KEY);
    if (!raw) return "";
    try {
      var o = JSON.parse(raw);
      var keymat = hexBytes(await derive(pw, o.salt, o.iterations));
      var key = await crypto.subtle.importKey("raw", keymat, { name: "AES-GCM" }, false, ["encrypt", "decrypt"]);
      var plain = await crypto.subtle.decrypt({ name: "AES-GCM", iv: hexBytes(o.iv) }, key, hexBytes(o.ct));
      return new TextDecoder().decode(plain);
    } catch (e) { return ""; }
  }
  function authHeaders(extra) {
    return Object.assign({
      "Accept": "application/vnd.github+json",
      "Authorization": "Bearer " + TOKEN,
      "User-Agent": "hrgc-admin"
    }, extra || {});
  }
  function encPath(p) { return p.split("/").map(encodeURIComponent).join("/"); }
  async function ghUser() {
    return fetch(API + "/user", { headers: authHeaders() });
  }
  async function ghGet(repo, path) {
    return fetch(API + "/repos/" + OWNER + "/" + repo + path, { headers: authHeaders() });
  }
  async function readFile(repo, path) {
    var r = await ghGet(repo, "/contents/" + encPath(path) + "?ref=" + BRANCH);
    if (!r.ok) return null;
    var j = await r.json();
    return { sha: j.sha, text: j.content ? textFromB64(j.content) : "" };
  }
  async function putFile(repo, path, content, message) {
    /* content 为字符串时按 UTF-8 文本编码；传 {b64:"…"} 时视为已编码的二进制 */
    var b64 = (content && typeof content === "object" && content.b64)
      ? content.b64 : b64FromText(String(content));
    var old = await readFile(repo, path);
    var body = { message: message || ("后台更新 " + path), content: b64, branch: BRANCH };
    if (old && old.sha) body.sha = old.sha;
    var r = await fetch(API + "/repos/" + OWNER + "/" + repo + "/contents/" + encPath(path), {
      method: "PUT",
      headers: authHeaders({ "Content-Type": "application/json" }),
      body: JSON.stringify(body)
    });
    if (r.ok) return { ok: true };
    var j = {}; try { j = await r.json(); } catch (e) {}
    return { ok: false, status: r.status, message: j.message || r.status };
  }
  async function deleteFile(repo, path, message) {
    var old = await readFile(repo, path);
    if (!old) return { ok: true };
    var r = await fetch(API + "/repos/" + OWNER + "/" + repo + "/contents/" + encPath(path), {
      method: "DELETE",
      headers: authHeaders({ "Content-Type": "application/json" }),
      body: JSON.stringify({ message: message || ("后台删除 " + path), sha: old.sha, branch: BRANCH })
    });
    if (r.ok) return { ok: true };
    var j = {}; try { j = await r.json(); } catch (e) {}
    return { ok: false, message: j.message || r.status };
  }
  /* ---------- 子页面左上角返回键 ----------
     与 deploy_safe.py 的 inject_back 完全一致，保证后台上传与批量修复结果相同。
     幂等：检测到 hrgc-back 标记就不再注入；只插入一段自包含 HTML，
     不改动上传文件原有的结构、样式与脚本。 */
  var BACK_MARK = "hrgc-back";
  var BACK_STYLE =
    '<style>' +
    '.hrgc-back{position:fixed;top:12px;left:12px;z-index:2147483647;' +
    'display:inline-flex;align-items:center;gap:6px;' +
    'font:14px/1.2 -apple-system,BlinkMacSystemFont,"Segoe UI","Microsoft YaHei",sans-serif;' +
    'color:#111;background:rgba(255,255,255,.94);border:1px solid #ccc;border-radius:2px;' +
    'padding:8px 12px;text-decoration:none;box-shadow:0 1px 4px rgba(0,0,0,.12);opacity:.92}' +
    '.hrgc-back:hover{background:#111;color:#fff;border-color:#111;opacity:1}' +
    '@media (max-width:640px){.hrgc-back{top:8px;left:8px;font-size:13px;padding:7px 10px}}' +
    '</style>';
  function backBlock(label) {
    return "<!-- HRGC:BACKLINK -->\n" + BACK_STYLE +
      '<a class="hrgc-back" href="/index.html" title="返回项目资料站主页">' +
      esc(label || "← 返回主界面") + '</a>\n';
  }
  function injectBackLink(html, label) {
    html = String(html || "");
    if (html.indexOf(BACK_MARK) >= 0) return { text: html, changed: false };
    var block = backBlock(label);
    var m = /(<body\b[^>]*>)/i.exec(html);
    if (m) {
      var at = m.index + m[1].length;
      return { text: html.slice(0, at) + "\n" + block + html.slice(at), changed: true };
    }
    m = /(<\/head\s*>)/i.exec(html);
    if (m) return { text: html.slice(0, m.index) + block + html.slice(m.index), changed: true };
    return { text: block + html, changed: true };
  }
  function subpageLabel() {
    return ((CFG && CFG.subpages) || {}).label || "← 返回主界面";
  }
  function subpageBackOn() {
    return !CFG || !CFG.subpages || CFG.subpages.back_link !== false;
  }

  function fileToText(file) {
    return new Promise(function (resolve, reject) {
      var r = new FileReader();
      r.onload = function () { resolve(String(r.result)); };
      r.onerror = reject;
      r.readAsText(file, "UTF-8");
    });
  }
  function fileToB64(file) {
    return new Promise(function (resolve, reject) {
      var r = new FileReader();
      r.onload = function () { resolve(String(r.result).split(",")[1]); };
      r.onerror = reject;
      r.readAsDataURL(file);
    });
  }

  /* ============================================================
     内嵌水印引擎 —— 上传时把水印真正写进文件内部（不是网页叠加层）
     - 中文水印先用 Canvas 画成透明底的水印图（tile），绕开 pdf-lib 不支持中文字体的限制
     - PDF：pdf-lib 逐页把 tile 平铺成图片水印，写进 PDF 内容流，下载/另存/新标签打开都带着
     - JPG / PNG / WEBP：Canvas 叠加平铺水印后按原格式导出
     - HTML 子页（可选）：把可见水印层写进 HTML 源码本身，幂等可重写
     - PPT / Word / Excel / TXT 等：无法在浏览器内可靠还原排版并嵌入水印，原样上传并明确提示
     - files/_source/ 保存上传时的无水印原件，供改水印后「重新生成」，绝不会二次叠加
     ============================================================ */
  var WM_IMG_EXT = /^(jpg|jpeg|png|webp)$/i;
  var WM_DOC_EXT = /^(pdf|jpg|jpeg|png|webp)$/i;
  var WM_MARK = "HRGC:WATERMARK";
  var wmPdfLibPromise = null;

  function safeFileName(name) { return String(name || "file").replace(/[^\w.\-]/g, "_"); }
  function extOfName(name) {
    return String(name || "").split(/[?#]/)[0].split(".").pop().toLowerCase();
  }
  function bytesToB64(u8) {
    var bin = "", CH = 0x8000;
    for (var i = 0; i < u8.length; i += CH) {
      bin += String.fromCharCode.apply(null, u8.subarray(i, i + CH));
    }
    return btoa(bin);
  }
  function b64ToBytes(b64) {
    var bin = atob(String(b64 || "").replace(/\s/g, ""));
    var u8 = new Uint8Array(bin.length);
    for (var i = 0; i < bin.length; i++) u8[i] = bin.charCodeAt(i);
    return u8;
  }
  function numberOr(v, def, lo, hi) {
    var n = Number(v);
    if (!isFinite(n)) n = def;
    return Math.max(lo, Math.min(hi, n));
  }
  /* 统一读取水印配置，缺字段用 DEFAULT 兜底，数值做范围夹紧 */
  function wmSettings() {
    var d = DEFAULT.watermark, w = (CFG && CFG.watermark) || {}, o = {};
    Object.keys(d).forEach(function (k) { o[k] = w[k] === undefined ? d[k] : w[k]; });
    o.text = String(o.text == null ? "" : o.text).slice(0, 60);
    o.sub = String(o.sub == null ? "" : o.sub).slice(0, 60);
    o.color = /^#[0-9a-fA-F]{6}$/.test(o.color) ? o.color : d.color;
    o.opacity = numberOr(o.opacity, d.opacity, 0.02, 0.8);
    o.size = numberOr(o.size, d.size, 10, 120);
    o.rotate = numberOr(o.rotate, d.rotate, -80, 80);
    o.mode = o.mode === "center" ? "center" : "tile";
    o.enabled = o.enabled !== false;
    o.on_html = !!o.on_html;
    o.keep_source = o.keep_source !== false;
    return o;
  }

  /* 生成一张透明底、含水印文字的 PNG tile。
     文字本身不透明，透明度由使用方显式控制（PDF 的 opacity / Canvas globalAlpha / CSS opacity），
     这样不依赖 PNG alpha 在 PDF 里的处理，效果在所有浏览器一致。 */
  function wmTile(wm) {
    try {
      if (typeof document === "undefined" || !document.createElement) return null;
      var c = document.createElement("canvas");
      if (!c.getContext) return null;
      var text = String(wm.text || "").trim();
      if (!text) return null;
      var sub = String(wm.sub || "").trim();
      var fs = wm.size;
      var fam = '"AlibabaPuHuiTi","PingFang SC","Microsoft YaHei",sans-serif';
      var mainFont = "600 " + fs + "px " + fam;
      var subFont = "500 " + Math.round(fs * 0.7) + "px " + fam;
      var m = c.getContext("2d");
      if (!m || !m.measureText) return null;
      m.font = mainFont;
      var w1 = m.measureText(text).width;
      m.font = subFont;
      var w2 = sub ? m.measureText(sub).width : 0;
      var textW = Math.max(w1, w2, fs * 2);
      var lineH = fs * (sub ? 2.2 : 1.3);
      var rot = wm.rotate * Math.PI / 180;
      var cs = Math.abs(Math.cos(rot)), sn = Math.abs(Math.sin(rot));
      /* tile 要能容纳旋转后的文字包围盒，再加留白形成平铺间距 */
      var bw = textW * cs + lineH * sn;
      var bh = textW * sn + lineH * cs;
      var W = Math.ceil(bw + fs * 2.4), H = Math.ceil(bh + fs * 2.4);
      c.width = W; c.height = H;
      var ctx = c.getContext("2d");
      ctx.clearRect(0, 0, W, H);
      ctx.translate(W / 2, H / 2);
      ctx.rotate(rot);
      ctx.fillStyle = wm.color;
      ctx.textAlign = "center";
      ctx.textBaseline = "middle";
      ctx.font = mainFont;
      ctx.fillText(text, 0, sub ? -fs * 0.55 : 0);
      if (sub) { ctx.font = subFont; ctx.fillText(sub, 0, fs * 0.72); }
      var dataUrl = "";
      try { dataUrl = c.toDataURL("image/png"); } catch (e) {}
      return {
        canvas: c, w: W, h: H, dataUrl: dataUrl,
        bytes: dataUrl ? b64ToBytes(String(dataUrl).split(",")[1] || "") : null
      };
    } catch (e) { return null; }
  }

  /* pdf-lib 只在真正处理 PDF 时按需加载，不影响后台首屏 */
  function loadWmPdfLib() {
    if (wmPdfLibPromise) return wmPdfLibPromise;
    wmPdfLibPromise = new Promise(function (resolve, reject) {
      if (typeof PDFLib !== "undefined" && PDFLib.PDFDocument) { resolve(PDFLib); return; }
      var sc = document.createElement("script");
      sc.src = "vendor/pdf-lib/pdf-lib.min.js";
      sc.async = true;
      sc.onload = function () {
        if (typeof PDFLib === "undefined" || !PDFLib.PDFDocument) { reject(new Error("pdf-lib 未就绪")); return; }
        resolve(PDFLib);
      };
      sc.onerror = function () { reject(new Error("pdf-lib 加载失败")); };
      (document.head || document.body).appendChild(sc);
    });
    return wmPdfLibPromise;
  }

  async function wmPdf(bytes, wm, tile) {
    var lib = await loadWmPdfLib();
    var doc = await lib.PDFDocument.load(bytes, { ignoreEncryption: true });
    var img = await doc.embedPng(tile.bytes);
    var pages = doc.getPages(), op = wm.opacity;
    for (var i = 0; i < pages.length; i++) {
      var page = pages[i], size = page.getSize(), pw = size.width, ph = size.height;
      if (wm.mode === "center") {
        var w = pw * 0.82, h = w * tile.h / tile.w;
        if (h > ph * 0.82) { h = ph * 0.82; w = h * tile.w / tile.h; }
        page.drawImage(img, { x: (pw - w) / 2, y: (ph - h) / 2, width: w, height: h, opacity: op });
      } else {
        var tw = Math.max(60, tile.w), th = Math.max(40, tile.h);
        for (var y = -th; y < ph + th; y += th) {
          for (var x = -tw; x < pw + tw; x += tw) {
            page.drawImage(img, { x: x, y: y, width: tw, height: th, opacity: op });
          }
        }
      }
    }
    return await doc.save();   /* Uint8Array：水印已写进 PDF 内容流 */
  }

  function wmImage(bytes, ext, wm, tile) {
    return new Promise(function (resolve, reject) {
      var mime = ext === "png" ? "image/png" : ext === "webp" ? "image/webp" : "image/jpeg";
      var url = "";
      try {
        var blob = new Blob([bytes], { type: mime });
        url = URL.createObjectURL(blob);
        var img = new Image();
        img.onload = function () {
          try {
            var c = document.createElement("canvas");
            c.width = img.naturalWidth || img.width;
            c.height = img.naturalHeight || img.height;
            var ctx = c.getContext("2d");
            ctx.drawImage(img, 0, 0, c.width, c.height);
            ctx.globalAlpha = wm.opacity;
            if (wm.mode === "center") {
              ctx.drawImage(tile.canvas, (c.width - tile.w * 2) / 2, (c.height - tile.h * 2) / 2, tile.w * 2, tile.h * 2);
            } else {
              ctx.fillStyle = ctx.createPattern(tile.canvas, "repeat");
              ctx.fillRect(0, 0, c.width, c.height);
            }
            ctx.globalAlpha = 1;
            c.toBlob(function (out) {
              try { if (url) URL.revokeObjectURL(url); } catch (e) {}
              if (!out) { reject(new Error("图片导出失败")); return; }
              fileToB64(out).then(resolve, reject);
            }, mime, 0.92);
          } catch (e) {
            try { if (url) URL.revokeObjectURL(url); } catch (e2) {}
            reject(e);
          }
        };
        img.onerror = function () {
          try { if (url) URL.revokeObjectURL(url); } catch (e) {}
          reject(new Error("图片解码失败"));
        };
        img.src = url;
      } catch (e) { reject(e); }
    });
  }

  /* HTML 水印直接写进文件源码：一段自包含的固定水印层，pointer-events:none 不挡操作。
     用独立标记 + 索引定位实现幂等重写，与返回键（HRGC:BACKLINK）互不干扰。 */
  function wmHtmlBlock(wm, tile) {
    if (!tile || !tile.dataUrl) return "";
    var bg = wm.mode === "center"
      ? "center center / 70% auto no-repeat"
      : "0 0 / " + tile.w + "px " + tile.h + "px repeat";
    return "<!-- " + WM_MARK + " -->\n" +
      '<div class="hrgc-wm" aria-hidden="true" style="position:fixed;inset:0;z-index:2147483646;' +
      'pointer-events:none;opacity:' + wm.opacity + ';background:' + bg +
      " url('" + tile.dataUrl + "');\"></div>\n";
  }
  function stripWmHtml(html) {
    var s = String(html || "");
    var i = s.indexOf("<!-- " + WM_MARK + " -->");
    if (i < 0) return s;
    var j = s.indexOf("</div>", i);
    if (j < 0) return s;
    return s.slice(0, i) + s.slice(j + 6).replace(/^[ \t]*\r?\n/, "");
  }
  function wmHtmlText(text, wm, inject) {
    var clean = stripWmHtml(String(text || ""));
    if (!inject) return clean;
    var tile = wmTile(wm), block = wmHtmlBlock(wm, tile);
    if (!block) return clean;
    var m = /(<body\b[^>]*>)/i.exec(clean);
    if (m) { var at = m.index + m[1].length; return clean.slice(0, at) + "\n" + block + clean.slice(at); }
    m = /(<\/head\s*>)/i.exec(clean);
    if (m) return clean.slice(0, m.index) + block + clean.slice(m.index);
    return block + clean;
  }

  /* 统一入口：输入原始字节，输出处理后的字节与状态 */
  async function applyWatermark(bytes, ext, wm) {
    if (!wm.enabled) return { bytes: bytes, applied: false, state: "off" };
    var kind = ext === "pdf" ? "pdf"
      : WM_IMG_EXT.test(ext) ? "image"
      : (ext === "html" || ext === "htm") ? "html" : "";
    if (!kind) return { bytes: bytes, applied: false, state: "unsupported" };
    if (kind === "html" && !wm.on_html) return { bytes: bytes, applied: false, state: "html-off" };
    var tile = wmTile(wm);
    if (!tile || !tile.bytes) return { bytes: bytes, applied: false, state: "no-canvas" };
    try {
      if (kind === "pdf") {
        return { bytes: await wmPdf(bytes, wm, tile), applied: true, state: "pdf" };
      }
      if (kind === "image") {
        return { bytes: b64ToBytes(await wmImage(bytes, ext, wm, tile)), applied: true, state: "image" };
      }
      var text = new TextDecoder().decode(bytes);
      var out = wmHtmlText(text, wm, true);
      if (out === text) return { bytes: bytes, applied: false, state: "html-noop" };
      return { bytes: new TextEncoder().encode(out), applied: true, state: "html" };
    } catch (e) {
      return { bytes: bytes, applied: false, state: "error", error: String((e && e.message) || e) };
    }
  }
  function wmStateNote(state, name) {
    if (state === "unsupported") return name + "（该类型不支持内嵌水印，已按原样上传）";
    if (state === "error") return name + "（水印处理失败，已按原样上传）";
    if (state === "no-canvas") return name + "（浏览器不支持画布，已按原样上传）";
    return "";
  }

  /* 读取仓库里的原始二进制。GitHub Contents API 对 >1MB 文件不返回 content，
     必须回退到 Git Blobs API 才能拿到完整内容（申报书 PDF 约 4.8MB）。 */
  async function readFileRaw(repo, path) {
    var r = await ghGet(repo, "/contents/" + encPath(path) + "?ref=" + BRANCH);
    if (!r.ok) return null;
    var j = await r.json();
    var b64 = j.content ? String(j.content).replace(/\s/g, "") : "";
    if (!b64 && j.sha) {
      var b = await ghGet(repo, "/git/blobs/" + j.sha);
      if (b.ok) {
        var bj = await b.json();
        b64 = String(bj.content || "").replace(/\s/g, "");
      }
    }
    if (!b64) return null;
    return { sha: j.sha, b64: b64 };
  }

  /* 按当前水印设置重新生成所有已上传文件。
     源优先取 files/_source/<name>（上传时保存的无水印原件）；
     历史文件没有副本时，把 files/<name> 视为干净原件并顺手补一份副本。
     这样改水印文字后点一次即可全站生效，且永远不会二次叠加。 */
  async function reprocessWatermarks() {
    if (!TOKEN) { toast("请先登录。"); return; }
    var wm = wmSettings();
    var docs = (CFG.docs || []).filter(function (d) {
      return d && /^files\//.test(String(d.file || "")) && WM_DOC_EXT.test(extOfName(d.file));
    });
    var mods = htmlModules().filter(function (o) { return o.m && o.m.file; });
    if (!docs.length && !mods.length) { status("wm-status", "没有可重新生成的文件。", "err"); return; }
    if (!confirm("将按当前水印设置重新生成 " + docs.length + " 个文档" +
      (mods.length ? " 与 " + mods.length + " 个 HTML 子页" : "") +
      "。\n\n" + (wm.enabled ? "当前水印：开启" : "当前水印：关闭（将恢复为无水印原件）") +
      "\n\n此操作会覆盖线上文件，确定继续？")) return;

    status("wm-status", "正在重新生成，请勿关闭页面…");
    var done = 0, restored = 0, errs = [];
    for (var i = 0; i < docs.length; i++) {
      var d = docs[i], path = d.file, name = String(path).split("/").pop();
      var srcPath = "files/_source/" + name;
      var src = await readFileRaw(REPO_MAIN, srcPath);
      if (!src) {
        src = await readFileRaw(REPO_MAIN, path);
        if (src && wm.keep_source) {
          await putFile(REPO_MAIN, srcPath, { b64: src.b64 }, "补存无水印原件 " + name);
        }
      }
      if (!src) { errs.push(name + "（读取失败）"); continue; }
      var res = await applyWatermark(b64ToBytes(src.b64), extOfName(name), wm);
      var r = await putFile(REPO_MAIN, path, { b64: bytesToB64(res.bytes) },
        wm.enabled ? "重新生成内嵌水印 " + name : "恢复无水印原件 " + name);
      if (!r.ok) errs.push(name + "（" + r.message + "）");
      else { done++; if (!wm.enabled) restored++; }
      status("wm-status", "已处理 " + (i + 1) + " / " + docs.length + " 个文档…");
    }
    for (var k = 0; k < mods.length; k++) {
      var m = mods[k].m;
      var f = await readFile(REPO_MAIN, m.file);
      if (!f || f.text == null) { errs.push(m.name + "（读取失败）"); continue; }
      var out = wmHtmlText(f.text, wm, wm.enabled && wm.on_html);
      if (out === f.text) continue;
      var hr = await putFile(REPO_MAIN, m.file, out,
        wm.enabled ? "重新生成子页水印 " + m.name : "移除子页水印 " + m.name);
      if (!hr.ok) errs.push(m.name + "（" + hr.message + "）");
    }
    status("wm-status",
      "已重新生成 " + done + " 个文档" +
      (restored ? "（已恢复无水印原件 " + restored + " 个）" : "") +
      (mods.length ? "，并处理 " + mods.length + " 个 HTML 子页" : "") +
      "。" + (errs.length ? " 失败：" + errs.join("；") : " 1–2 分钟内生效。"),
      errs.length ? "err" : "ok");
  }

  /* ---------- 登录 ---------- */
  async function login() {
    var pw = $("login-pw").value;
    if (!pw) { status("login-status", "请输入管理密码。", "err"); return; }
    status("login-status", "正在验证…");
    var ok = false;
    try { ok = await verifyPassword(pw); } catch (e) { ok = false; }
    if (!ok) { status("login-status", "密码不正确。", "err"); return; }

    var sealed = localStorage.getItem(SEALED_KEY);
    var tk = "";
    if (sealed) {
      tk = await unsealToken(pw);
      if (!tk) {
        $("token-field").hidden = false;
        status("login-status", "本机凭据无法解密，请重新填写 GitHub 访问令牌。", "err");
        return;
      }
    } else {
      tk = $("login-token").value.trim();
      if (!tk) { $("token-field").hidden = false; status("login-status", "首次进入需要填写 GitHub 访问令牌。", "err"); return; }
    }

    PASSWORD = pw; TOKEN = tk;
    var r;
    try { r = await ghUser(); } catch (e) {
      status("login-status", "网络错误：" + e.message, "err"); return;
    }
    if (!r.ok) {
      localStorage.removeItem(SEALED_KEY);
      $("token-field").hidden = false;
      status("login-status", "令牌无效或已过期（HTTP " + r.status + "），请重新填写。", "err");
      return;
    }
    if (!sealed) await sealToken(pw, tk);
    var u = await r.json();
    status("login-status", "验证成功：" + u.login, "ok");
    $("login-view").hidden = true;
    $("app-view").hidden = false;
    await loadConfig();
  }

  function logout() {
    TOKEN = ""; PASSWORD = "";
    $("app-view").hidden = true;
    $("login-view").hidden = false;
    $("login-pw").value = "";
    $("token-field").hidden = !!localStorage.getItem(SEALED_KEY);
    status("login-status", "已退出。", "ok");
  }

  /* ---------- 配置读取 / 统一保存 ---------- */
  function cacheRead(key) {
    try { var raw = localStorage.getItem(key); return raw ? JSON.parse(raw) : null; } catch (e) { return null; }
  }
  function cacheWrite(key, val) {
    try { localStorage.setItem(key, JSON.stringify(val)); } catch (e) {}
  }
  async function loadConfig(quiet) {
    /* 先用本机「已发布配置」渲染，避免刷新瞬间回到初始值 */
    var cached = cacheRead(CFG_KEY);
    if (cached) { CFG = normalize(cached); SAVED = JSON.stringify(CFG); renderAll(); }

    var j = null, from = "";
    try {
      var f = await readFile(REPO_MAIN, "config.json");
      if (f && f.text) { j = JSON.parse(f.text); from = "线上"; }
    } catch (e) {}
    if (!j && cached) { j = cached; from = "本机缓存"; }
    if (!j) {
      try {
        var r = await fetch("config.json?t=" + Date.now(), { cache: "no-store" });
        if (r.ok) { j = await r.json(); from = "后台配置副本"; }
      } catch (e2) {}
    }
    CFG = normalize(j);
    SAVED = JSON.stringify(CFG);
    cacheWrite(CFG_KEY, CFG);

    /* 恢复未发布草稿：刷新页面不再丢失已改未保存的内容 */
    var draft = cacheRead(DRAFT_KEY), restored = false;
    if (draft && JSON.stringify(normalize(draft)) !== SAVED) {
      CFG = normalize(draft); restored = true;
    }
    renderAll();
    loadCommits();
    if (!quiet) toast(restored ? "已恢复上次未发布的修改，请点「保存本页设置」写入配置库。" : "已读取" + from + "配置。");
    status("save-status", restored ? "检测到未发布的修改，已恢复草稿。" : "配置已与配置库同步。", restored ? "err" : "ok");
  }

  /* 统一保存：收集全部表单 -> 覆盖写入主站与后台两个 config.json -> 同步本机缓存。
     所有设置界面（含各面板的「保存本页设置」）都走这一个出口。 */
  var saving = false;
  async function publish() {
    if (saving) return false;
    if (!TOKEN) { toast("请先登录。"); return false; }
    saving = true;
    collectAll();
    /* 兼容保护：旧版后台页面（带 preview.office_online 开关）保存时会把
       desktop_pdfjs 写回 false、office_online 写回 true，等于把「电脑端
       改用站内本地预览」撤销。微软在线预览服务已移除，此处统一纠正，
       用户其它设置（含预载模式、文字、颜色、模块）一律不受影响。 */
    if (CFG.preview && CFG.preview.office_online === true) {
      CFG.preview.office_online = false;
      CFG.preview.desktop_pdfjs = true;
    }
    CFG.revision = (Number(CFG.revision) || 0) + 1;
    CFG.updated_at = new Date().toISOString();
    var text = JSON.stringify(CFG, null, 2) + "\n";
    status("save-status", "正在保存并同步配置库…", "");

    var r = await putFile(REPO_MAIN, "config.json", text,
      "后台保存设置（revision " + CFG.revision + "）");
    if (!r.ok) {
      saving = false;
      cacheWrite(DRAFT_KEY, CFG);
      status("save-status", "保存失败：" + r.message + "；修改已保留为本机草稿，刷新不会丢失。", "err");
      toast("保存失败，修改已暂存本机。");
      updateDirty();
      return false;
    }
    /* 同步后台站点自己的配置副本：令牌失效时也不会退回初始快照 */
    var r2 = await putFile(REPO_ADMIN, "config.json", text,
      "后台同步配置副本（revision " + CFG.revision + "）");
    SAVED = JSON.stringify(CFG);
    cacheWrite(CFG_KEY, CFG);
    localStorage.removeItem(DRAFT_KEY);
    updateDirty();
    loadCommits();
    saving = false;
    status("save-status", "设置已覆盖写入主站配置库（revision " + CFG.revision + "）" +
      (r2.ok ? "，后台副本已同步。" : "；后台副本同步失败：" + r2.message + "（不影响主站）。"),
      r2.ok ? "ok" : "err");
    toast(r2.ok ? "设置已保存并同步，1–2 分钟内生效。" : "主站已保存，后台副本同步失败。");
    return true;
  }

  function touch() { cacheWrite(DRAFT_KEY, CFG); updateDirty(); }
  function updateDirty() {
    var dirty = CFG && JSON.stringify(CFG) !== SAVED;
    $("dirty-bar").hidden = !dirty;
  }

  /* ---------- 主题与图标预览（与主站一致） ---------- */
  function parseHex(h) {
    h = String(h || "").trim().replace(/^#/, "");
    if (h.length === 3) h = h[0] + h[0] + h[1] + h[1] + h[2] + h[2];
    if (!/^[0-9a-fA-F]{6}$/.test(h)) return null;
    return [parseInt(h.slice(0, 2), 16), parseInt(h.slice(2, 4), 16), parseInt(h.slice(4, 6), 16)];
  }
  function mix(a, b, w) {
    var x = parseHex(a), y = parseHex(b);
    if (!x || !y) return a;
    return "#" + x.map(function (v, i) {
      return ("0" + Math.round(v * (1 - w) + y[i] * w).toString(16)).slice(-2);
    }).join("");
  }
  function applyThemeToRoot() {
    var t = CFG.theme, r = document.documentElement.style;
    r.setProperty("--accent", t.accent);
    r.setProperty("--accent-text", t.accent_text);
    r.setProperty("--accent-weak", mix(t.accent, t.surface || "#ffffff", 0.90));
    r.setProperty("--bg", t.bg); r.setProperty("--surface", t.surface);
    r.setProperty("--text", t.text); r.setProperty("--text-2", t.text2);
    r.setProperty("--text-3", t.text3); r.setProperty("--line", t.line);
    r.setProperty("--r-page", t.radius_page + "px");
    r.setProperty("--r-card", t.radius_card + "px");
    r.setProperty("--r-ctrl", t.radius_ctrl + "px");
    r.setProperty("--r-chip", t.radius_chip + "px");
  }
  function iconHref() {
    var ic = CFG.icon || {};
    if (ic.mode === "file" && ic.url) return ic.url;
    var ch = String(ic.text || "铝").slice(0, 2);
    var color = ic.color || (CFG.theme && CFG.theme.accent) || "#0a6640";
    var fs = ch.length > 1 ? 34 : 52;
    var svg = "<svg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 100 100'>" +
      "<rect width='100' height='100' rx='22' fill='" + esc(color) + "'/>" +
      "<text x='50' y='68' font-size='" + fs + "' text-anchor='middle' fill='#ffffff' " +
      "font-family='sans-serif'>" + esc(ch) + "</text></svg>";
    return "data:image/svg+xml," + encodeURIComponent(svg);
  }
  function applyIconPreview() {
    var href = iconHref();
    var img = $("icon-img"); if (img) img.src = href;
    var code = $("icon-code"); if (code) code.textContent = (CFG.icon.mode === "file" && CFG.icon.url) ? CFG.icon.url : "自动生成 SVG 图标";
    var link = document.querySelector('link[rel="icon"]');
    if (link) link.href = href;
  }

  /* ---------- 文字分组定义 ---------- */
  var TEXT_GROUPS = [
    { title: "站点信息", fields: [
      ["site.title", "页面主标题"], ["site.subtitle", "副标题 / 顶部小字"],
      ["site.brand", "顶栏品牌名"], ["site.team", "团队名"],
      ["site.members", "成员分工", 1], ["site.school", "学校与组别", 1],
      ["site.foot_domain", "页脚域名"], ["site.foot_note", "页脚补充说明（可留空）"]
    ]},
    { title: "导航与区块标题", fields: [
      ["labels.nav_docs", "顶部导航 · 文档"], ["labels.nav_modules", "顶部导航 · 工具"],
      ["labels.sec_docs", "文档区块标题"], ["labels.sec_docs_hint", "文档区块提示"],
      ["labels.sec_modules", "工具区块标题"], ["labels.sec_modules_hint", "工具区块提示"],
      ["labels.title_suffix", "浏览器标题后缀"],
      ["labels.loading", "加载提示"], ["labels.config_error", "配置读取失败提示"]
    ]},
    { title: "卡片、按钮与徽章", fields: [
      ["labels.meta_team", "团队标签前缀"], ["labels.card_updated", "更新日期前缀"],
      ["labels.card_view", "卡片查看按钮"], ["labels.badge_ready", "模块「已上线」"],
      ["labels.badge_pending", "模块「开发中」"], ["labels.module_open", "打开工具按钮"],
      ["labels.doc_pdf", "PDF 类型标签"], ["labels.doc_image", "图片类型标签"]
    ]},
    { title: "页脚与查看页", fields: [
      ["labels.foot_team_suffix", "页脚团队后缀"], ["labels.viewer_brand", "查看页返回顶栏文字"],
      ["labels.viewer_back", "返回主界面按钮"], ["labels.viewer_open_pdf", "新标签打开 PDF 按钮"],
      ["labels.viewer_open_file", "打开 / 下载文件按钮"], ["labels.viewer_no_preview", "无法内嵌预览提示"],
      ["labels.viewer_not_found", "文档不存在标题"], ["labels.viewer_not_found_desc", "文档不存在说明"],
      ["labels.viewer_date", "更新日期前缀"], ["labels.viewer_file", "文件名前缀"],
      ["labels.viewer_pdf_loading", "PDF 载入提示"], ["labels.viewer_pdf_page", "页码单位"],
      ["labels.viewer_pdf_prev", "上一页按钮"], ["labels.viewer_pdf_next", "下一页按钮"],
      ["labels.viewer_pdf_failed", "预览失败提示"],
      ["labels.viewer_use_pdfjs", "切换为网页预览按钮"], ["labels.viewer_use_native", "切换为系统预览按钮"],
      ["labels.viewer_office_hint", "Office 在线预览提示"], ["labels.viewer_zoom_hint", "图片缩放提示"],
      ["labels.viewer_sheet_loading", "表格解析中提示"], ["labels.viewer_sheet_failed", "表格解析失败提示"],
      ["labels.viewer_sheet_hint", "本地表格预览说明"], ["labels.viewer_text_loading", "文本读取中提示"],
      ["labels.viewer_text_failed", "文本读取失败提示"], ["labels.viewer_ppt_hint", "PPT / Word 打开提示"]
    ]}
  ];

  function fieldHtml(path, name, long) {
    var v = getPath(CFG, path);
    var ctrl = long
      ? '<textarea data-bind="' + path + '" rows="2">' + esc(v) + '</textarea>'
      : '<input type="text" data-bind="' + path + '" value="' + esc(v) + '">';
    return '<div class="field"><label>' + esc(name) + '</label>' + ctrl + '</div>';
  }
  function colorFieldHtml(label, path, allowEmpty) {
    var v = getPath(CFG, path) || "";
    return '<div class="field"><label>' + esc(label) + '</label><div class="color-input">' +
      '<input type="color" data-bind="' + path + '" value="' + esc(/^#[0-9a-fA-F]{6}$/.test(v) ? v : "#0a6640") + '">' +
      '<input type="text" data-color-hex="' + path + '" value="' + esc(v) + '"' +
      (allowEmpty ? ' placeholder="留空跟随主色"' : '') + ' spellcheck="false"></div></div>';
  }

  /* ---------- 各面板渲染 ---------- */
  function renderOverview() {
    var on = CFG.enabled !== false;
    var wmo = wmSettings();
    var direct = !!(CFG && CFG.preview && CFG.preview.open_new_tab);
    var items = [
      ["站点状态", on ? "已开启" : "已关闭", on ? "on" : "off"],
      ["文档数量", String((CFG.docs || []).length), ""],
      ["模块数量", String((CFG.modules || []).length), ""],
      ["文件水印", wmo.enabled ? "已开启" : "已关闭", wmo.enabled ? "on" : "off"],
      ["打开方式", direct ? "新标签页直开" : "站内预览", ""],
      ["配置版本", "v" + (CFG.version || 1), ""],
      ["主站域名", "hrgc.cc.cd", ""],
      ["后台入口", "admin.hrgc.cc.cd", ""]
    ];
    $("stat-grid").innerHTML = items.map(function (o) {
      return '<div class="stat"><div class="k">' + esc(o[0]) + '</div><div class="v ' + o[2] + '">' + esc(o[1]) + '</div></div>';
    }).join("");
  }

  function renderPower() {
    $("cfg-enabled").checked = CFG.enabled !== false;
    updateEnabledLabel();
    $("mnt-title").value = CFG.maintenance.title || "";
    $("mnt-note").value = CFG.maintenance.note || "";
    $("mnt-contact").value = CFG.maintenance.contact || "";
  }
  function updateEnabledLabel() {
    $("enabled-label").textContent = (CFG.enabled !== false) ? "站点已开启" : "站点已关闭 · 访客将看到维护页";
  }

  function renderText() {
    $("text-groups").innerHTML = TEXT_GROUPS.map(function (g) {
      return '<div class="text-group"><h3>' + esc(g.title) + '</h3><div class="text-grid">' +
        g.fields.map(function (f) { return fieldHtml(f[0], f[1], f[2]); }).join("") +
        '</div></div>';
    }).join("");
  }

  var PRESETS = ["#0a6640", "#1d4e89", "#7a3b2e", "#4a4a52", "#2f6f5e", "#8a5a1f", "#5b3a78", "#1f1f22"];
  function renderTheme() {
    var a = CFG.theme.accent, at = CFG.theme.accent_text;
    $("c-accent").value = a; $("c-accent-hex").value = a;
    $("c-accent-text").value = /^#[0-9a-fA-F]{6}$/.test(at) ? at : "#ffffff";
    $("c-accent-text-hex").value = at;
    $("preset-row").innerHTML = PRESETS.map(function (c) {
      return '<span class="swatch' + (c.toLowerCase() === String(a).toLowerCase() ? " sel" : "") +
        '" data-act="preset" data-color="' + c + '" style="background:' + c + '" title="' + c + '"></span>';
    }).join("");
    var adv = [
      ["页面背景", "theme.bg"], ["卡片背景", "theme.surface"],
      ["主文字", "theme.text"], ["次要文字", "theme.text2"],
      ["辅助文字", "theme.text3"], ["分隔线", "theme.line"]
    ];
    $("color-grid").innerHTML = adv.map(function (o) { return colorFieldHtml(o[0], o[1], false); }).join("");
    var radii = [
      ["页面级圆角", "theme.radius_page"], ["卡片圆角", "theme.radius_card"],
      ["控件圆角", "theme.radius_ctrl"], ["徽标圆角", "theme.radius_chip"]
    ];
    $("radius-grid").innerHTML = radii.map(function (o) {
      return '<div class="field"><label>' + esc(o[0]) + '（px）</label>' +
        '<input type="number" min="0" max="40" data-bind="' + o[1] + '" value="' + esc(getPath(CFG, o[1])) + '"></div>';
    }).join("");
  }

  function renderIcon() {
    document.querySelectorAll("#icon-mode button").forEach(function (b) {
      b.classList.toggle("active", b.getAttribute("data-mode") === CFG.icon.mode);
    });
    $("icon-text-box").hidden = CFG.icon.mode !== "text";
    $("icon-file-box").hidden = CFG.icon.mode !== "file";
    $("icon-text").value = CFG.icon.text || "";
    $("icon-color").value = /^#[0-9a-fA-F]{6}$/.test(CFG.icon.color || "") ? CFG.icon.color : (CFG.theme.accent || "#0a6640");
    $("icon-color-hex").value = CFG.icon.color || "";
    applyIconPreview();
  }

  function docRow(d, i) {
    var tn = '<input type="text" data-bind="docs.' + i + '.title" value="' + esc(d.title) + '">';
    var fn = '<input type="text" data-bind="docs.' + i + '.file" value="' + esc(d.file) + '">' +
      '<span class="doc-id">ID: ' + esc(d.id) + '</span>';
    var ty = '<select data-bind="docs.' + i + '.type">' + typeOptions(d.type) + '</select>';
    var dt = '<input type="text" data-bind="docs.' + i + '.date" value="' + esc(d.date) + '">';
    var ds = '<input type="text" data-bind="docs.' + i + '.desc" value="' + esc(d.desc) + '">';
    var sm = '<textarea data-bind="docs.' + i + '.summary" rows="2">' + esc(d.summary) + '</textarea>';
    var show = '<input type="checkbox" data-bind="docs.' + i + '.hidden" data-neg="1"' + (d.hidden ? "" : " checked") + '> 显示';
    var ops = '<button class="mini-btn" data-act="doc-up" data-i="' + i + '">上移</button>' +
      '<button class="mini-btn" data-act="doc-down" data-i="' + i + '">下移</button>' +
      '<button class="mini-btn" data-act="doc-replace" data-i="' + i + '">替换文件</button>' +
      '<button class="mini-btn danger" data-act="doc-del" data-i="' + i + '">删除</button>';
    return "<tr><td>" + tn + "</td><td>" + fn + "</td><td>" + ty + "</td><td>" + dt +
      "</td><td>" + ds + "</td><td>" + sm + "</td><td>" + show + "</td><td>" + ops + "</td></tr>";
  }
  function renderDocs() {
    var head = "<tr><th>标题</th><th>文件路径</th><th>类型</th><th>日期</th><th>描述</th><th>摘要</th><th>显示</th><th>操作</th></tr>";
    $("docs-table-box").innerHTML = '<table class="edit-table">' + head +
      (CFG.docs || []).map(docRow).join("") + '</table>';
  }

  function moduleRow(m, i) {
    return "<tr>" +
      '<td><input type="text" data-bind="modules.' + i + '.name" value="' + esc(m.name) + '">' +
        (m.kind === "html" ? '<span class="type-lock">HTML 子页</span>' : '') + '</td>' +
      '<td><select data-bind="modules.' + i + '.status">' +
        '<option value="pending"' + (m.status === "pending" ? " selected" : "") + '>开发中</option>' +
        '<option value="ready"' + (m.status === "ready" ? " selected" : "") + '>已上线</option></select></td>' +
      '<td><input type="text" data-bind="modules.' + i + '.entry" value="' + esc(m.entry) + '" placeholder="https://…"></td>' +
      '<td><textarea data-bind="modules.' + i + '.note" rows="2">' + esc(m.note) + '</textarea></td>' +
      '<td><button class="mini-btn danger" data-act="mod-del" data-i="' + i + '">删除</button></td>' +
      "</tr>";
  }
  function renderModules() {
    var head = "<tr><th>名称</th><th>状态</th><th>入口链接</th><th>说明</th><th>操作</th></tr>";
    $("modules-table-box").innerHTML = '<div class="table-scroll"><table class="edit-table">' + head +
      (CFG.modules || []).map(moduleRow).join("") + '</table></div>';
  }

  function renderTools() {
    $("redirect-target").value = localStorage.getItem(REDIRECT_KEY) || SITE_URL;
  }

  function renderPreload() {
    var p = CFG.preload || {};
    var mode = ["off", "smart", "all"].indexOf(p.mode) >= 0 ? p.mode : "smart";
    $("preload-mode").value = mode;
    $("preload-idle").checked = p.on_idle !== false;
    $("preload-hover").checked = p.on_hover !== false;
    $("preload-viewer").checked = p.prefetch_viewer !== false;
    $("preload-previews").checked = p.prefetch_previews !== false;
    $("preload-delay").value = (p.hover_delay_ms == null || p.hover_delay_ms === "") ? 250 : p.hover_delay_ms;
    var notes = {
      off: "已关闭：网页不会在后台下载任何文档，只有访客点击时才开始加载。",
      smart: "推荐：空闲时预热查看页骨架与展板预览图；鼠标停在卡片上约 0.25 秒后，只预取那一份文档。几乎不占带宽。",
      all: "注意：会串行预载全部可内嵌预览的文档（PDF / 图片 / HTML）。PPT、Excel 等无法内嵌预览的类型不会自动下载，避免占满慢速线路。"
    };
    $("preload-mode-note").textContent = notes[mode];
    $("preload-mode-note").className = "panel-note" + (mode === "all" ? " warn" : "");
  }

  /* ---------- 文件类型管理 ---------- */
  function typeOptions(cur) {
    var list = CFG.docTypes || [], seen = {}, html = "";
    list.forEach(function (t) {
      if (!t || !t.id || seen[t.id]) return;
      seen[t.id] = 1;
      var label = t.label || (t.id === "pdf" ? "PDF 文档" : t.id === "image" ? "图片" : t.id.toUpperCase());
      html += '<option value="' + esc(t.id) + '"' + (cur === t.id ? " selected" : "") + '>' + esc(label) + '</option>';
    });
    if (cur && !seen[cur]) {
      html = '<option value="' + esc(cur) + '" selected>' + esc(cur) + '（类型已移除）</option>' + html;
    }
    return html;
  }
  function renderTypes() {
    var head = "<tr><th>类型 ID</th><th>显示名称</th><th>关联扩展名</th><th>操作</th></tr>";
    var builtinIds = ["pdf", "image", "ppt", "html", "excel"];
    var rows = (CFG.docTypes || []).map(function (t, i) {
      var builtin = builtinIds.indexOf(t.id) >= 0;
      var used = (CFG.docs || []).filter(function (d) { return d && d.type === t.id; }).length;
      return "<tr>" +
        '<td><span class="type-id">' + esc(t.id) + '</span>' + (builtin ? '<span class="type-lock">内置</span>' : '') + '</td>' +
        '<td><input type="text" data-bind="docTypes.' + i + '.label" value="' + esc(t.label || "") + '" placeholder="留空显示 ID"></td>' +
        '<td><input type="text" data-bind="docTypes.' + i + '.ext" value="' + esc(t.ext || "") + '" placeholder="doc,docx"></td>' +
        '<td><button class="mini-btn danger" data-act="type-del" data-i="' + i + '"' +
          (used ? ' disabled title="有 ' + used + ' 个文档正在使用"' : '') + '>删除</button>' +
          (used ? '<span class="type-lock">使用中 ×' + used + '</span>' : '') + '</td></tr>';
    }).join("");
    var box = $("types-box");
    if (box) box.innerHTML = '<table class="edit-table type-table">' + head + rows + '</table>';
  }
  function newDocType() {
    var id = String($("new-type-id").value || "").trim().toLowerCase();
    var label = String($("new-type-label").value || "").trim();
    var ext = String($("new-type-ext").value || "").trim().toLowerCase().replace(/\s+/g, "");
    if (!/^[a-z0-9_-]{1,24}$/.test(id)) { status("types-status", "类型 ID 只能用小写字母、数字、- 或 _，长度 1–24。", "err"); return; }
    if ((CFG.docTypes || []).some(function (t) { return t.id === id; })) { status("types-status", "该类型 ID 已存在。", "err"); return; }
    if (!label) { status("types-status", "请填写显示名称。", "err"); return; }
    CFG.docTypes = CFG.docTypes || [];
    CFG.docTypes.push({ id: id, label: label, ext: ext });
    $("new-type-id").value = ""; $("new-type-label").value = ""; $("new-type-ext").value = "";
    renderTypes(); renderDocs(); touch();
    status("types-status", "已新增类型「" + label + "」，点「保存本页设置」写入配置库。", "ok");
  }
  function deleteDocType(i) {
    var t = (CFG.docTypes || [])[i];
    if (!t) return;
    var used = (CFG.docs || []).filter(function (d) { return d && d.type === t.id; }).length;
    if (used) { status("types-status", "有 " + used + " 个文档正在使用此类型，请先改它们的类型。", "err"); return; }
    if (!confirm("确定删除类型「" + (t.label || t.id) + "」？")) return;
    CFG.docTypes.splice(i, 1);
    renderTypes(); renderDocs(); touch();
    status("types-status", "已删除，点「保存本页设置」生效。", "ok");
  }
  /* 按后台类型表里配置的扩展名自动识别上传文件 */
  function detectType(name) {
    var ext = String(name).split(".").pop().toLowerCase(), list = CFG.docTypes || [];
    for (var i = 0; i < list.length; i++) {
      var exts = String(list[i].ext || "").toLowerCase().split(/[,;\s]+/).filter(Boolean)
        .map(function (x) { return x.replace(/^\./, ""); });
      if (exts.indexOf(ext) >= 0) return list[i].id;
    }
    return "";
  }

  /* ---------- HTML 模块：上传即生成可访问子页与入口 ---------- */
  function htmlModules() {
    var out = [];
    (CFG.modules || []).forEach(function (m, i) { if (m && m.kind === "html") out.push({ m: m, i: i }); });
    return out;
  }
  function renderHtml() {
    var box = $("html-modules-box");
    if (!box) return;
    var list = htmlModules();
    if (!list.length) {
      box.innerHTML = '<div class="html-empty">还没有上传 HTML 模块。上传后会自动出现在这里，并在首页生成入口卡片。</div>';
      return;
    }
    box.innerHTML = '<div class="html-list">' + list.map(function (o) {
      var m = o.m;
      return '<div class="html-item">' +
        '<div><input class="h-name" type="text" data-bind="modules.' + o.i + '.name" value="' + esc(m.name) + '" aria-label="模块名称"></div>' +
        '<div><div class="h-path">' + esc(m.entry || "") + '</div>' +
        '<div class="h-path">' + esc(SITE_URL + (m.entry || "")) + '</div></div>' +
        '<div class="h-ops">' +
        '<button class="mini-btn" data-act="html-open" data-i="' + o.i + '">打开</button>' +
        '<button class="mini-btn danger" data-act="html-del" data-i="' + o.i + '">删除</button>' +
        '</div></div>';
    }).join("") + '</div>';
  }
  async function uploadHtmlModules(files) {
    if (!files || !files.length) return;
    if (!TOKEN) { toast("请先登录。"); return; }
    status("html-status", "正在上传并挂载 " + files.length + " 个 HTML 文件…");
    var errs = [], added = 0;
    for (var i = 0; i < files.length; i++) {
      var f = files[i];
      if (!/\.html?$/i.test(f.name)) { errs.push(f.name + "（仅支持 .html / .htm）"); continue; }
      var base = f.name.replace(/\.html?$/i, "");
      var slug = base.toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-+|-+$/g, "").slice(0, 36) || "page";
      slug += "-" + Date.now().toString(36) + "-" + i;
      var path = "modules/" + slug + ".html";
      var text = "";
      try { text = await fileToText(f); } catch (e) { errs.push(f.name + "（读取失败）"); continue; }
      var tm = /<title[^>]*>([\s\S]*?)<\/title>/i.exec(text), title = "";
      if (tm) title = tm[1].replace(/<[^>]+>/g, "").replace(/&nbsp;/g, " ").trim().slice(0, 60);
      /* 上传即自动加左上角返回键，无需访客或管理员再手动配置 */
      if (subpageBackOn()) text = injectBackLink(text, subpageLabel()).text;
      /* 水印直接写进 HTML 源码本身；关闭水印时移除旧水印块（幂等重写） */
      var hmWm = wmSettings();
      text = wmHtmlText(text, hmWm, hmWm.enabled && hmWm.on_html);
      var r = await putFile(REPO_MAIN, path, text, "后台挂载 HTML 模块 " + f.name);
      if (!r.ok) { errs.push(f.name + "（" + r.message + "）"); continue; }
      CFG.modules = CFG.modules || [];
      var item = {
        id: "html-" + slug, name: title || base, status: "ready", entry: path,
        note: "HTML 子网页 · 上传自动生成入口", kind: "html", file: path,
        date: new Date().toISOString().slice(0, 10)
      };
      var exist = -1;
      for (var k = 0; k < CFG.modules.length; k++) {
        if (CFG.modules[k] && CFG.modules[k].file === path) exist = k;
      }
      if (exist >= 0) CFG.modules[exist] = item; else CFG.modules.push(item);
      added++;
    }
    renderModules(); renderHtml(); renderOverview();
    if (!added) { status("html-status", "挂载失败：" + errs.join("；"), "err"); return; }
    /* 无需手动配置：上传成功后立刻把入口写进配置库 */
    var saved = await publish();
    var tail = errs.length ? "；部分失败：" + errs.join("；") : "";
    status("html-status", saved
      ? "已挂载 " + added + " 个子网页并生成首页入口" + tail + "。"
      : "文件已上传，但配置保存失败；请点「保存本页设置」重试" + tail + "。",
      saved && !errs.length ? "ok" : "err");
  }
  async function deleteHtmlModule(i) {
    var m = (CFG.modules || [])[i];
    if (!m) return;
    if (!confirm("确定删除子网页「" + m.name + "」？仓库文件与首页入口都会移除。")) return;
    var r = m.file ? await deleteFile(REPO_MAIN, m.file, "后台删除 HTML 模块 " + m.name) : { ok: true };
    CFG.modules.splice(i, 1);
    renderModules(); renderHtml(); renderOverview();
    var saved = await publish();
    status("html-status", saved
      ? (r.ok ? "已删除子网页与入口。" : "入口已删除；仓库文件删除失败：" + r.message)
      : "入口已移除，但配置保存失败，请点「保存本页设置」重试。",
      saved && r.ok ? "ok" : "err");
  }

  function renderPreview() {
    var p = CFG.preview || {};
    var set = function (id, key, def) {
      var el = $(id); if (!el) return;
      el.checked = p[key] === undefined ? def : !!p[key];
    };
    set("pv-mobile", "mobile_auto", true);
    set("pv-local", "local_office", true);
    set("pv-desktop", "desktop_pdfjs", true);
    var en = $("pv-engine"); if (en) en.value = p.pdf_engine === "native" ? "native" : "pdfjs";
    var dp = $("pv-dpr"); if (dp) dp.value = (p.max_dpr == null || p.max_dpr === "") ? 2 : p.max_dpr;
    var sub = CFG.subpages || {};
    var bk = $("pv-back"); if (bk) bk.checked = sub.back_link !== false;
    var bl = $("pv-back-label"); if (bl) bl.value = sub.label || "← 返回主界面";
  }

  async function fixSubpageBackLinks() {
    if (!TOKEN) { toast("请先登录。"); return; }
    var list = htmlModules();
    if (!list.length) { status("subpage-status", "暂无已挂载的子网页。", "err"); return; }
    status("subpage-status", "正在检查 " + list.length + " 个子网页…");
    var done = 0, skipped = 0, errs = [];
    for (var i = 0; i < list.length; i++) {
      var m = list[i].m;
      if (!m || !m.file) continue;
      var f = await readFile(REPO_MAIN, m.file);
      if (!f || !f.text) { errs.push(m.name + "（读取失败）"); continue; }
      var inj = injectBackLink(f.text, subpageLabel());
      if (!inj.changed) { skipped++; continue; }
      var r = await putFile(REPO_MAIN, m.file, inj.text, "为子页补充返回键 " + m.name);
      if (!r.ok) { errs.push(m.name + "（" + r.message + "）"); continue; }
      done++;
    }
    status("subpage-status",
      "已为 " + done + " 个子页补上返回键；" + skipped + " 个已有，无需改动。" +
      (errs.length ? " 失败：" + errs.join("；") : ""),
      errs.length ? "err" : "ok");
  }

  /* ---------- 水印 / 打开方式 ---------- */
  function renderWatermark() {
    var wm = wmSettings();
    var set = function (id, v) { var n = $(id); if (n) n.value = v; };
    var chk = function (id, v) { var n = $(id); if (n) n.checked = !!v; };
    chk("wm-enabled", wm.enabled);
    set("wm-text", wm.text);
    set("wm-sub", wm.sub);
    var col = $("wm-color"); if (col) col.value = wm.color;
    set("wm-color-hex", wm.color);
    set("wm-opacity", wm.opacity);
    set("wm-size", wm.size);
    set("wm-rotate", wm.rotate);
    set("wm-mode", wm.mode);
    chk("wm-html", wm.on_html);
    chk("wm-keep", wm.keep_source);
    var ot = $("cfg-open-new");
    if (ot) ot.checked = !!(CFG && CFG.preview && CFG.preview.open_new_tab);
    updateWmPreview();
  }
  function updateWmPreview() {
    var layer = $("wm-preview-layer");
    if (!layer || !layer.style) return;
    var wm = wmSettings(), tile = wmTile(wm);
    var off = $("wm-preview-off");
    if (off) off.hidden = wm.enabled;
    if (!tile || !tile.dataUrl) { layer.style.backgroundImage = "none"; return; }
    layer.style.backgroundImage = 'url("' + tile.dataUrl + '")';
    layer.style.opacity = String(wm.opacity);
    if (wm.mode === "center") {
      layer.style.backgroundRepeat = "no-repeat";
      layer.style.backgroundPosition = "center center";
      layer.style.backgroundSize = "70% auto";
    } else {
      layer.style.backgroundRepeat = "repeat";
      layer.style.backgroundPosition = "0 0";
      layer.style.backgroundSize = tile.w + "px " + tile.h + "px";
    }
  }

  function renderAll() {
    applyThemeToRoot();
    renderOverview(); renderPower(); renderText(); renderTheme();
    renderIcon(); renderDocs(); renderTypes(); renderModules(); renderHtml(); renderTools(); renderPreload(); renderPreview();
    renderWatermark();
    updateDirty();
  }

  /* ---------- 表单委托 ---------- */
  /* 单个控件 -> CFG。quiet=true 时只写数据、不改动其它控件，
     供保存前统一收集使用，避免重绘把用户正在输入的内容冲掉。 */
  function applyControl(t, quiet) {
    if (!CFG || !t || !t.getAttribute) return false;
    var bind = t.getAttribute("data-bind");
    var hexFor = t.getAttribute("data-color-hex");
    if (!bind && !hexFor) return false;

    if (t.type === "color" && bind) {
      var wrap = t.parentNode, hexInput = wrap ? wrap.querySelector('input[type="text"]') : null;
      if (hexInput && !quiet) hexInput.value = t.value;
      setPath(CFG, bind, t.value);
    } else if (hexFor) {
      var val = String(t.value).trim();
      if (val === "" && hexFor === "icon.color") {
        setPath(CFG, hexFor, "");
      } else if (/^#[0-9a-fA-F]{6}$/.test(val)) {
        var ci = t.parentNode ? t.parentNode.querySelector('input[type="color"]') : null;
        if (ci && !quiet) ci.value = val;
        setPath(CFG, hexFor, val);
      } else { return false; }
    } else {
      var v = (t.type === "checkbox") ? t.checked : t.value;
      if (t.getAttribute("data-neg")) v = !v;
      if (t.type === "number") v = Number(v);
      setPath(CFG, bind, v);
    }
    return true;
  }
  function onField(e) {
    if (!CFG) return;
    if (!applyControl(e.target, false)) return;
    var t = e.target, bind = t.getAttribute("data-bind");
    if (bind === "enabled") updateEnabledLabel();
    if (bind === "preload.mode") renderPreload();
    if (bind && bind.indexOf("theme.") === 0) applyThemeToRoot();
    if (bind && bind.indexOf("icon.") === 0) applyIconPreview();
    if (bind && bind.indexOf("watermark.") === 0) updateWmPreview();
    if (bind === "preview.open_new_tab") renderOverview();
    if (t.getAttribute("data-color-hex")) { applyThemeToRoot(); applyIconPreview(); updateWmPreview(); }
    renderOverview();
    touch();
  }
  /* 保存前把页面上所有绑定控件重新收一遍，确保写入的是数据层而不是表层 */
  function collectAll() {
    if (!CFG) return;
    var nodes = document.querySelectorAll("[data-bind], [data-color-hex]");
    for (var i = 0; i < nodes.length; i++) applyControl(nodes[i], true);
    var map = { "mnt-title": "title", "mnt-note": "note", "mnt-contact": "contact" };
    Object.keys(map).forEach(function (id) {
      var n = $(id); if (n && n.value != null) CFG.maintenance[map[id]] = n.value;
    });
    var en = $("cfg-enabled"); if (en) CFG.enabled = en.checked;
  }

  /* ---------- 动作 ---------- */
  async function uploadIcon() {
    var f = $("icon-file").files[0];
    if (!f) { status("icon-status", "请先选择图片。", "err"); return; }
    var ext = (f.name.split(".").pop() || "png").toLowerCase();
    if (["svg", "png", "ico", "jpg", "jpeg"].indexOf(ext) < 0) {
      status("icon-status", "仅支持 SVG / PNG / ICO / JPG。", "err"); return;
    }
    status("icon-status", "正在上传…");
    var b64 = await fileToB64(f);
    var path = "files/favicon." + ext;
    var r = await putFile(REPO_MAIN, path, { b64: b64 }, "后台更新网页图标");
    if (!r.ok) { status("icon-status", "上传失败：" + r.message, "err"); return; }
    CFG.icon.mode = "file";
    CFG.icon.url = path + "?v=" + Date.now();
    renderIcon(); touch();
    status("icon-status", "图标已上传并应用，请点击「发布到站点」保存配置。", "ok");
  }

  function newDoc() {
    var n = (CFG.docs || []).length + 1;
    CFG.docs = CFG.docs || [];
    CFG.docs.push({
      id: "doc" + Date.now().toString(36), title: "新文档 " + n,
      file: "files/new" + n + ".pdf", type: "pdf",
      date: new Date().toISOString().slice(0, 10), desc: "", summary: ""
    });
    renderDocs(); renderOverview(); touch();
  }
  function newModule() {
    CFG.modules = CFG.modules || [];
    CFG.modules.push({ id: "m" + Date.now().toString(36), name: "新模块", status: "pending", entry: "", note: "" });
    renderModules(); renderOverview(); touch();
  }
  async function uploadDocFiles(files, targetIndex) {
    if (!files.length) return;
    if (!TOKEN) { status("docs-status", "请先登录。", "err"); return; }
    status("docs-status", "正在处理并上传 " + files.length + " 个文件…");
    var wm = wmSettings();
    var errs = [], unknown = [], wmDone = 0, wmNotes = [];
    for (var i = 0; i < files.length; i++) {
      var f = files[i];
      var name = safeFileName(f.name);
      var path = "files/" + name;
      var srcPath = "files/_source/" + name;
      var ext = extOfName(f.name);
      var origB64 = await fileToB64(f);
      /* 水印在浏览器内写进文件字节，上传的就是带水印的成品 */
      var res = await applyWatermark(b64ToBytes(origB64), ext, wm);
      if (res.applied) wmDone++;
      else { var note = wmStateNote(res.state, f.name); if (note) wmNotes.push(note); }

      /* 另存一份无水印原件，供以后改水印文字时一键重新生成（不会二次叠加） */
      if (wm.keep_source && WM_DOC_EXT.test(ext)) {
        var sr = await putFile(REPO_MAIN, srcPath, { b64: origB64 }, "保存无水印原件 " + f.name);
        if (!sr.ok) wmNotes.push(f.name + "（原件备份失败：" + sr.message + "）");
      }
      var r = await putFile(REPO_MAIN, path, { b64: bytesToB64(res.bytes) },
        "后台上传 " + f.name + (res.applied ? "（已内嵌水印）" : ""));
      if (!r.ok) errs.push(f.name + "（" + r.message + "）");
      else if (targetIndex >= 0 && i === 0) {
        CFG.docs[targetIndex].file = path;
        var dt = detectType(f.name);
        if (dt) CFG.docs[targetIndex].type = dt;
        else unknown.push(f.name);
      }
      status("docs-status", "已处理 " + (i + 1) + " / " + files.length + "…");
    }
    if (targetIndex >= 0) { renderDocs(); renderTypes(); touch(); }
    var parts = [];
    if (wmDone) parts.push("已为 " + wmDone + " 个文件把水印写进文件内部");
    if (!wm.enabled) parts.push("水印已关闭，文件按原样上传");
    if (wmNotes.length) parts.push(wmNotes.join("；"));
    var tail = unknown.length ? "；未识别类型（请在类型下拉中手动选择）：" + unknown.join("、") : "";
    status("docs-status",
      (errs.length ? "部分失败：" + errs.join("；") : "上传完成：" + files.length + " 个文件。") +
      (parts.length ? " " + parts.join("；") + "。" : "") + tail,
      errs.length ? "err" : "ok");
  }

  function safeUrl(u) {
    u = String(u || "").trim();
    return /^https?:\/\/[^\s"'<>\\]+$/.test(u) ? u : null;
  }
  function redirectHtml(target) {
    return '<!DOCTYPE html>\n<html lang="zh-CN">\n<head>\n<meta charset="UTF-8">\n' +
      '<meta name="viewport" content="width=device-width, initial-scale=1.0">\n' +
      '<meta http-equiv="refresh" content="0;url=' + esc(target) + '">\n' +
      '<link rel="canonical" href="' + esc(target) + '">\n<title>正在跳转…</title>\n' +
      '<style>body{font-family:"AlibabaPuHuiTi",-apple-system,"PingFang SC","Microsoft YaHei",sans-serif;' +
      'background:#f5f5f7;color:#1d1d1f;text-align:center;padding:90px 24px;line-height:1.8}' +
      'a{color:#0a6640;text-decoration:none}a:hover{text-decoration:underline}' +
      '.box{display:inline-block;background:#fff;border:1px solid #e2e2e7;border-radius:20px;padding:36px 40px}</style>\n' +
      '</head>\n<body>\n<div class="box">\n<p>本站已迁移，正在跳转到主站…</p>\n' +
      '<p><a href="' + esc(target) + '">如未自动跳转，请点击进入</a></p>\n</div>\n' +
      '<script>location.replace("' + target + '");</script>\n</body>\n</html>\n';
  }
  async function saveRedirect() {
    var target = safeUrl($("redirect-target").value);
    if (!target) { status("redirect-status", "请填写合法的 http/https 地址。", "err"); return; }
    var html = redirectHtml(target), errs = [];
    for (var i = 0; i < REPOS_REDIRECT.length; i++) {
      var repo = REPOS_REDIRECT[i];
      for (var k = 0; k < 2; k++) {
        var p = k === 0 ? "index.html" : "404.html";
        var r = await putFile(repo, p, html, "后台更新跳转目标");
        if (!r.ok) errs.push(repo + "/" + p);
      }
    }
    localStorage.setItem(REDIRECT_KEY, target);
    status("redirect-status", errs.length ? "部分失败：" + errs.join("、") : "两个跳转站已更新为 " + target, errs.length ? "err" : "ok");
  }

  function exportConfig() {
    var blob = new Blob([JSON.stringify(CFG, null, 2)], { type: "application/json" });
    var a = document.createElement("a");
    a.href = URL.createObjectURL(blob);
    a.download = "hrgc-config-" + new Date().toISOString().slice(0, 10) + ".json";
    a.click();
    setTimeout(function () { URL.revokeObjectURL(a.href); }, 1000);
    status("tools-status", "配置已导出。", "ok");
  }
  function importConfig(file) {
    var r = new FileReader();
    r.onload = function () {
      try {
        CFG = normalize(JSON.parse(String(r.result)));
        renderAll(); touch();
        status("tools-status", "已导入配置，请点击「发布到站点」。", "ok");
      } catch (e) { status("tools-status", "导入失败：不是合法的配置文件。", "err"); }
    };
    r.readAsText(file);
  }
  function resetConfig() {
    if (!confirm("确定恢复默认配置？当前所有文字、颜色、文档清单修改都会丢失（发布前可放弃修改）。")) return;
    CFG = clone(DEFAULT); renderAll(); touch();
    status("tools-status", "已恢复默认配置，请点击「发布到站点」。", "ok");
  }
  function clearLocal() {
    if (!confirm("确定清除本机保存的加密令牌？下次进入需要重新填写 GitHub 访问令牌。")) return;
    localStorage.removeItem(SEALED_KEY);
    status("tools-status", "已清除，请重新登录。", "ok");
    setTimeout(logout, 800);
  }
  async function changePassword() {
    var old = $("pw-old").value, nw = $("pw-new").value, nw2 = $("pw-new2").value;
    if (!old || !nw) { status("pw-status", "请填写完整。", "err"); return; }
    if (nw !== nw2) { status("pw-status", "两次输入的新密码不一致。", "err"); return; }
    if (nw.length < 6) { status("pw-status", "新密码至少 6 位。", "err"); return; }
    var ok = false;
    try { ok = await verifyPassword(old); } catch (e) {}
    if (!ok) { status("pw-status", "当前密码不正确。", "err"); return; }

    var salt = randomHex(16), it = 120000;
    var hash = await derive(nw, salt, it);
    var obj = { salt: salt, iterations: it, hash: hash,
      hint: "密码已由管理员修改，请妥善保管。" };
    var r = await putFile(REPO_ADMIN, "auth.json", JSON.stringify(obj, null, 2) + "\n", "更新管理密码");
    if (!r.ok) { status("pw-status", "写入失败：" + r.message, "err"); return; }
    AUTH = obj;
    PASSWORD = nw;
    await sealToken(nw, TOKEN);
    $("pw-old").value = ""; $("pw-new").value = ""; $("pw-new2").value = "";
    status("pw-status", "密码已更新，本机凭据已用新密码重新加密。", "ok");
  }

  async function checkPages() {
    status("overview-status", "正在查询站点状态…");
    var lines = [];
    var repos = [REPO_MAIN, "site-admin"].concat(REPOS_REDIRECT);
    for (var i = 0; i < repos.length; i++) {
      var repo = repos[i];
      var r = await ghGet(repo, "/pages");
      if (!r.ok) { lines.push(repo + "：查询失败（HTTP " + r.status + "）"); continue; }
      var j = await r.json();
      var cert = j.https_certificate && j.https_certificate.state ? j.https_certificate.state : "签发中/未申请";
      lines.push(repo + "：构建=" + (j.status || "?") + "｜域名=" + (j.cname || "未绑定") +
        "｜强制HTTPS=" + (j.https_enforced ? "开" : "关") + "｜证书=" + cert);
    }
    status("overview-status", lines.join("　｜　"), "ok");
    toast("站点状态已更新。");
  }
  async function loadCommits() {
    var r = await ghGet(REPO_MAIN, "/commits?per_page=5");
    if (!r.ok) return;
    var list = await r.json();
    $("commits-box").innerHTML = "<h3 style='font-size:14px;margin:16px 0 6px'>最近发布记录</h3>" +
      list.map(function (c) {
        var msg = (c.commit && c.commit.message ? c.commit.message : "").split("\n")[0];
        var d = (c.commit && c.commit.author && c.commit.author.date || "").slice(0, 16).replace("T", " ");
        return '<div class="commit-line"><span class="t">' + esc(d) + '</span><span>' + esc(msg) + '</span></div>';
      }).join("");
  }

  var ACTIONS = {
    "btn-publish": publish,
    "btn-discard": function () { localStorage.removeItem(DRAFT_KEY); loadConfig(true); toast("已放弃未发布的修改。"); },
    "btn-reload": function () { localStorage.removeItem(DRAFT_KEY); loadConfig(); },
    "btn-check-pages": checkPages,
    "btn-preview-mnt": function () {
      var box = $("mnt-preview");
      box.hidden = false;
      box.innerHTML = "<h3>" + esc(CFG.maintenance.title) + "</h3><p>" + esc(CFG.maintenance.note) + "</p>" +
        (CFG.maintenance.contact ? "<p>" + esc(CFG.maintenance.contact) + "</p>" : "");
    },
    "btn-reset-theme": function () {
      CFG.theme = clone(DEFAULT.theme);
      renderTheme(); applyThemeToRoot(); touch();
      toast("已恢复默认配色。");
    },
    "btn-upload-icon": uploadIcon,
    "btn-add-doc": newDoc,
    "btn-add-module": newModule,
    "btn-add-type": newDocType,
    "btn-upload-html": function () { $("html-file-input").click(); },
    "btn-fix-subpages": fixSubpageBackLinks,
    "btn-wm-reprocess": reprocessWatermarks,
    "btn-upload-doc": function () { $("doc-file-input").click(); },
    "btn-open-site": function () { window.open(SITE_URL, "_blank", "noopener"); },
    "btn-force-refresh": function () { window.open(SITE_URL + "?t=" + Date.now(), "_blank", "noopener"); },
    "btn-export": exportConfig,
    "btn-import": function () { $("import-file").click(); },
    "btn-reset-cfg": resetConfig,
    "btn-clear-local": clearLocal,
    "btn-save-redirect": saveRedirect,
    "btn-change-pw": changePassword
  };

  function onClick(e) {
    var nav = e.target.closest && e.target.closest(".side-nav button");
    if (nav) {
      var p = nav.getAttribute("data-p");
      document.querySelectorAll(".side-nav button").forEach(function (b) { b.classList.remove("active"); });
      nav.classList.add("active");
      document.querySelectorAll(".pane").forEach(function (s) { s.hidden = s.getAttribute("data-pane") !== p; });
      return;
    }
    var saveBtn = e.target.closest && e.target.closest("[data-save]");
    if (saveBtn) { publish(); return; }
    var seg = e.target.closest && e.target.closest("#icon-mode button");
    if (seg) {
      CFG.icon.mode = seg.getAttribute("data-mode");
      renderIcon(); touch(); return;
    }
    var act = e.target.closest && e.target.closest("[data-act]");
    if (act) {
      var a = act.getAttribute("data-act"), i = parseInt(act.getAttribute("data-i"), 10);
      if (a === "preset") {
        CFG.theme.accent = act.getAttribute("data-color");
        renderTheme(); applyThemeToRoot(); touch();
      } else if (a === "doc-up" && i > 0) {
        var t0 = CFG.docs[i - 1]; CFG.docs[i - 1] = CFG.docs[i]; CFG.docs[i] = t0;
        renderDocs(); touch();
      } else if (a === "doc-down" && i < CFG.docs.length - 1) {
        var t1 = CFG.docs[i + 1]; CFG.docs[i + 1] = CFG.docs[i]; CFG.docs[i] = t1;
        renderDocs(); touch();
      } else if (a === "doc-del") {
        CFG.docs.splice(i, 1); renderDocs(); renderTypes(); renderOverview(); touch();
      } else if (a === "doc-replace") {
        replaceIndex = i; $("doc-file-input").click();
      } else if (a === "mod-del") {
        CFG.modules.splice(i, 1); renderModules(); renderHtml(); renderOverview(); touch();
      } else if (a === "type-del") {
        deleteDocType(i);
      } else if (a === "html-open") {
        var hm = (CFG.modules || [])[i];
        if (hm && hm.entry) window.open(SITE_URL + hm.entry, "_blank", "noopener");
      } else if (a === "html-del") {
        deleteHtmlModule(i);
      }
      return;
    }
    var id = e.target.id || (e.target.closest && e.target.closest("button") && e.target.closest("button").id);
    if (id && ACTIONS[id]) { ACTIONS[id](); }
  }

  /* ---------- 初始化 ---------- */
  function init() {
    $("auth-hint").textContent = "";
    fetch("auth.json?t=" + Date.now(), { cache: "no-store" })
      .then(function (r) { if (!r.ok) throw new Error("auth"); return r.json(); })
      .then(function (j) {
        AUTH = j;
        $("auth-hint").textContent = j.hint || "";
        $("token-field").hidden = !!localStorage.getItem(SEALED_KEY);
      })
      .catch(function () { $("auth-hint").textContent = "验证信息读取失败，请刷新页面重试。"; });

    $("login-pw").addEventListener("keydown", function (e) { if (e.key === "Enter") login(); });
    $("btn-login").addEventListener("click", login);
    $("link-logout").addEventListener("click", function (e) { e.preventDefault(); logout(); });

    document.addEventListener("input", onField);
    document.addEventListener("change", onField);
    document.addEventListener("click", onClick);

    $("mnt-title").addEventListener("input", function () { CFG.maintenance.title = this.value; touch(); });
    $("mnt-note").addEventListener("input", function () { CFG.maintenance.note = this.value; touch(); });
    $("mnt-contact").addEventListener("input", function () { CFG.maintenance.contact = this.value; touch(); });
    $("cfg-enabled").addEventListener("change", function () {
      CFG.enabled = this.checked; updateEnabledLabel(); renderOverview(); touch();
    });

    $("html-file-input").addEventListener("change", function () {
      var files = Array.prototype.slice.call(this.files || []);
      uploadHtmlModules(files);   /* 选完即上传，无需再点任何配置按钮 */
      this.value = "";
    });
    $("doc-file-input").addEventListener("change", function () {
      var files = Array.prototype.slice.call(this.files || []);
      uploadDocFiles(files, replaceIndex);
      replaceIndex = -1; this.value = "";
    });
    $("import-file").addEventListener("change", function () {
      if (this.files && this.files[0]) importConfig(this.files[0]);
      this.value = "";
    });
  }

  if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", init);
  else init();
})();
