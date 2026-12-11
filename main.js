const { app, BrowserWindow, Tray, Menu, nativeImage, clipboard, ipcMain } = require("electron");
const path = require("node:path");
const crypto = require("node:crypto");

let win = null;
let tray = null;
let monitor = null;
let lastClipboardSignature = "";
let isWritingClipboard = false;
let enabled = true;
let cleaningCount = 0;
let lastCleanedAt = null;

const POLL_INTERVAL_MS = 350;

function hash(value) {
  return crypto.createHash("sha256").update(value).digest("hex");
}

function decodeHtmlEntities(value) {
  const named = {
    amp: "&", lt: "<", gt: ">", quot: '"', apos: "'", nbsp: " ",
    ndash: "–", mdash: "—", hellip: "…", copy: "©", reg: "®"
  };
  return value
    .replace(/&#(\d+);?/g, (_, n) => {
      const code = Number(n);
      return Number.isFinite(code) && code >= 0 && code <= 0x10ffff
        ? String.fromCodePoint(code) : "";
    })
    .replace(/&#x([0-9a-f]+);?/gi, (_, n) => {
      const code = parseInt(n, 16);
      return Number.isFinite(code) && code >= 0 && code <= 0x10ffff
        ? String.fromCodePoint(code) : "";
    })
    .replace(/&([a-z]+);/gi, (match, name) => named[name.toLowerCase()] ?? match);
}

function htmlToText(html) {
  // A conservative fallback for clipboard sources that provide HTML but no text.
  return decodeHtmlEntities(
    String(html || "")
      .replace(/<!--[\s\S]*?-->/g, "")
      .replace(/<(script|style|head)\b[^>]*>[\s\S]*?<\/\1\s*>/gi, "")
      .replace(/<\s*br\s*\/?>/gi, "\n")
      .replace(/<\/\s*(p|div|li|tr|h[1-6]|blockquote)\s*>/gi, "\n")
      .replace(/<\s*li\b[^>]*>/gi, "• ")
      .replace(/<[^>]*>/g, "")
  );
}

function normalizeText(text) {
  return String(text ?? "")
    .replace(/\u0000/g, "")
    .replace(/\r\n?/g, "\n")
    .replace(/[\u200B-\u200D\uFEFF]/g, "");
}

function rtfToText(rtf) {
  // Basic RTF text extraction fallback. Most Windows apps also publish Unicode text.
  return String(rtf || "")
    .replace(/\\'([0-9a-f]{2})/gi, (_, hex) => String.fromCharCode(parseInt(hex, 16)))
    .replace(/\\u(-?\d+)\??/g, (_, n) => {
      const code = Number(n);
      return String.fromCharCode(code < 0 ? code + 65536 : code);
    })
    .replace(/\\(par|line)\b ?/gi, "\n")
    .replace(/\\tab\b ?/gi, "\t")
    .replace(/\\[a-z]+-?\d* ?/gi, "")
    .replace(/\\[^a-z]/gi, "")
    .replace(/[{}]/g, "")
    .replace(/\n{3,}/g, "\n\n");
}

function readClipboardSnapshot() {
  const formats = clipboard.availableFormats("clipboard").slice().sort();
  let text = clipboard.readText("clipboard");
  let html = "";
  let rtf = "";

  try { html = clipboard.readHTML("clipboard"); } catch {}
  try { rtf = clipboard.readRTF("clipboard"); } catch {}

  if (!text && html) text = htmlToText(html);
  if (!text && rtf) text = rtfToText(rtf);
  const normalized = normalizeText(text);
  const signature = hash(JSON.stringify({
    formats,
    text: normalized,
    html: html || "",
    rtf: rtf || ""
  }));

  const rich = formats.some(format =>
    /html|rtf|rich|format|word|rtf/i.test(format)
  ) || Boolean(html || rtf);

  return { formats, text: normalized, signature, rich };
}

function publishStatus() {
  if (win && !win.isDestroyed()) {
    win.webContents.send("plainify:status", {
      enabled, cleaningCount, lastCleanedAt
    });
  }
  if (tray) {
    tray.setToolTip(`Plainify — ${enabled ? "Automatic cleaning ON" : "Paused"}`);
  }
}

function monitorClipboard() {
  if (monitor) clearInterval(monitor);
  monitor = setInterval(() => {
    if (!enabled || isWritingClipboard || app.isQuitting) return;

    try {
      const snapshot = readClipboardSnapshot();

      if (snapshot.signature === lastClipboardSignature) return;
      lastClipboardSignature = snapshot.signature;

      // Only rewrite clipboard data when a rich-text format is actually present.
      // Ordinary plain-text copies are left untouched.
      if (!snapshot.rich || !snapshot.text.trim()) return;

      isWritingClipboard = true;
      const clean = snapshot.text;
      clipboard.clear("clipboard");
      clipboard.writeText(clean, "clipboard");

      // Record the post-clean clipboard state so our own write is not reprocessed.
      lastClipboardSignature = readClipboardSnapshot().signature;
      cleaningCount += 1;
      lastCleanedAt = new Date().toLocaleTimeString();
      publishStatus();

      setTimeout(() => { isWritingClipboard = false; }, 120);
    } catch (error) {
      console.error("Clipboard monitor error:", error);
      isWritingClipboard = false;
    }
  }, POLL_INTERVAL_MS);
}

function showWindow() {
  if (!win || win.isDestroyed()) createWindow();
  win.show();
  win.focus();
}

function createWindow() {
  win = new BrowserWindow({
    width: 880,
    height: 650,
    minWidth: 700,
    minHeight: 520,
    title: "Plainify",
    backgroundColor: "#101114",
    autoHideMenuBar: true,
    show: true,
    webPreferences: {
      preload: path.join(__dirname, "preload.js"),
      contextIsolation: true,
      nodeIntegration: false,
      sandbox: true
    }
  });
  win.loadFile(path.join(__dirname, "index.html"));
  win.on("close", event => {
    if (!app.isQuitting) {
      event.preventDefault();
      win.hide();
    }
  });
  win.on("closed", () => { win = null; });
}

function createTray() {
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="64" height="64" viewBox="0 0 64 64"><rect x="2" y="2" width="60" height="60" rx="17" fill="#c5f36b"/><path d="M20 48V16h14c10 0 16 5 16 14s-6 14-16 14h-5v4zm9-13h5c4 0 7-1 7-5s-3-5-7-5h-5z" fill="#15190d"/></svg>`;
  tray = new Tray(nativeImage.createFromDataURL(
    "data:image/svg+xml;base64," + Buffer.from(svg).toString("base64")
  ));
  tray.setToolTip("Plainify — Automatic cleaning ON");
  tray.setContextMenu(Menu.buildFromTemplate([
    { label: "Open Plainify", click: showWindow },
    { label: "Automatic cleaning", type: "checkbox", checked: enabled, click: item => {
      enabled = item.checked;
      if (enabled) lastClipboardSignature = readClipboardSnapshot().signature;
      publishStatus();
    }},
    { type: "separator" },
    { label: "Exit Plainify", click: () => {
      app.isQuitting = true;
      app.quit();
    }}
  ]));
  tray.on("double-click", showWindow);
}

ipcMain.handle("plainify:get-status", () => ({
  enabled, cleaningCount, lastCleanedAt
}));
ipcMain.handle("plainify:set-enabled", (_event, value) => {
  enabled = Boolean(value);
  lastClipboardSignature = readClipboardSnapshot().signature;
  publishStatus();
  return { enabled };
});
ipcMain.handle("plainify:clean-now", () => {
  const snapshot = readClipboardSnapshot();
  const clean = snapshot.text;
  if (!clean) return { ok: false, message: "Clipboard does not contain text." };
  isWritingClipboard = true;
  clipboard.clear("clipboard");
  clipboard.writeText(clean, "clipboard");
  lastClipboardSignature = readClipboardSnapshot().signature;
  cleaningCount += 1;
  lastCleanedAt = new Date().toLocaleTimeString();
  publishStatus();
  setTimeout(() => { isWritingClipboard = false; }, 120);
  return { ok: true, text: clean };
});

app.whenReady().then(() => {
  app.isQuitting = false;
  createWindow();
  createTray();
  // Do not rewrite the clipboard contents that existed before the app started.
  lastClipboardSignature = readClipboardSnapshot().signature;
  monitorClipboard();

  app.on("activate", () => {
    if (BrowserWindow.getAllWindows().length === 0) createWindow();
    else showWindow();
  });
  // Start with Windows when installed; user can disable this in Windows Startup Apps.
  if (app.isPackaged) {
    app.setLoginItemSettings({ openAtLogin: true, path: process.execPath });
  }
});

app.on("before-quit", () => {
  app.isQuitting = true;
  if (monitor) clearInterval(monitor);
});
app.on("window-all-closed", event => {
  // Keep the background clipboard monitor and tray alive on Windows.
  if (process.platform === "darwin") app.quit();
});