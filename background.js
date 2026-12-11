"use strict";

// Resimleri sırayla indirilenler klasörüne kaydeder.

const DOWNLOAD_DELAY_MS = 150;

function sleep(ms) {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

function sanitize(value) {
  return String(value)
    .replace(/[\\/:*?"<>|]+/g, "_")
    .replace(/[\u0000-\u001f]/g, "")
    .replace(/\s+/g, " ")
    .trim();
}

function buildFolder(query) {
  const date = new Date();
  const pad = (num) => String(num).padStart(2, "0");
  const stamp =
    date.getFullYear() +
    "-" +
    pad(date.getMonth() + 1) +
    "-" +
    pad(date.getDate()) +
    "_" +
    pad(date.getHours()) +
    "-" +
    pad(date.getMinutes());

  const name = sanitize(query || "gorseller").slice(0, 40) || "gorseller";
  return "GoogleGorseller/" + name + "_" + stamp;
}

function buildFilename(url, index) {
  let base = "";
  try {
    const parsed = new URL(url);
    base = parsed.pathname.split("/").pop() || "";
    base = decodeURIComponent(base);
  } catch (e) {
    base = "";
  }

  let ext = ".jpg";
  const extMatch = base.match(/\.(jpe?g|png|gif|webp|bmp|avif)$/i);
  if (extMatch) {
    ext = extMatch[0].toLowerCase();
    base = base.slice(0, -extMatch[0].length);
  }

  base = sanitize(base).replace(/\.+$/, "").slice(0, 60) || "resim";
  return String(index + 1).padStart(4, "0") + "-" + base + ext;
}

function notifyProgress(done, total) {
  browser.runtime.sendMessage({ type: "progress", done: done, total: total }).catch(() => {});
}

async function downloadAll(urls, query) {
  const folder = buildFolder(query);
  const total = urls.length;
  let ok = 0;
  let fail = 0;

  for (let i = 0; i < total; i++) {
    try {
      await browser.downloads.download({
        url: urls[i],
        filename: folder + "/" + buildFilename(urls[i], i),
        conflictAction: "uniquify",
        saveAs: false
      });
      ok++;
    } catch (e) {
      fail++;
    }
    notifyProgress(i + 1, total);
    await sleep(DOWNLOAD_DELAY_MS);
  }

  return { ok: ok, fail: fail, total: total, folder: folder };
}

browser.runtime.onMessage.addListener((message) => {
  if (!message || message.type !== "download" || !Array.isArray(message.urls)) {
    return undefined;
  }
  return downloadAll(message.urls, message.query);
});
