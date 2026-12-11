"use strict";

// Google Images sayfasından resim adreslerini toplar.

const IMAGE_EXT_RE = /\.(jpe?g|png|gif|webp|bmp|avif)(?=[?#]|$)/i;
const MAX_URLS = 3000;

function sleep(ms) {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

function isImageSearchPage() {
  if (!/(^|\.)google\.[a-z.]+$/i.test(location.hostname)) return false;
  if (location.hostname.toLowerCase().startsWith("images.")) return true;
  const params = new URLSearchParams(location.search);
  return params.get("tbm") === "isch" || params.get("udm") === "2";
}

function stripUrlTail(raw) {
  return raw.replace(/[&;,.)\]}]+$/g, "");
}

function isJunkHost(raw) {
  let host;
  try {
    host = new URL(raw).hostname.toLowerCase();
  } catch (e) {
    return true;
  }
  // Google servisleri, site simgeleri ve şema adresleri resim sonucu değildir.
  if (/(^|\.)(gstatic\.com|googleusercontent\.com|schema\.org|w3\.org)$/.test(host)) return true;
  if (/(^|\.)google\.[a-z.]+$/.test(host)) return true;
  return false;
}

function isImageUrl(raw) {
  return IMAGE_EXT_RE.test(raw);
}

// Tam boy resim adresleri sayfadaki gömülü veri bloklarında durur.
function collectOriginals(into) {
  const scripts = document.querySelectorAll("script");
  for (const el of scripts) {
    const text = el.textContent;
    if (!text || text.length < 80 || text.indexOf("http") === -1) continue;
    const cleaned = text.replace(/\\\//g, "/").replace(/\\u002[fF]/g, "/");
    const re = /https?:\/\/[^\s"'`\\<>()\[\]{}]+/g;
    let match;
    while ((match = re.exec(cleaned)) !== null) {
      if (into.size >= MAX_URLS) return;
      const url = stripUrlTail(match[0]);
      if (!isImageUrl(url) || isJunkHost(url)) continue;
      into.add(url);
    }
  }
}

// Sayfada yüklenmiş küçük resimler (gstatic tbn adresleri).
function collectThumbs(into) {
  if (into.size >= MAX_URLS) return;
  const images = document.querySelectorAll("img");
  for (const img of images) {
    const values = [img.currentSrc, img.getAttribute("src"), img.getAttribute("data-src")];
    for (const value of values) {
      if (!value || !/^https?:\/\//i.test(value)) continue;
      if (!/q=tbn/i.test(value)) continue;
      into.add(stripUrlTail(value));
      break;
    }
  }
}

// Sayfayı aşağı kaydırıp daha çok sonuç yükler; her adımda adresleri toplar.
async function autoScroll(thumbs, originals, durationMs) {
  const startY = window.scrollY;
  const startTime = Date.now();
  let lastHeight = document.documentElement.scrollHeight;
  let stillSteps = 0;

  while (Date.now() - startTime < durationMs) {
    window.scrollBy(0, Math.max(300, Math.round(window.innerHeight * 0.85)));
    collectThumbs(thumbs);
    collectOriginals(originals);
    await sleep(200);
    const height = document.documentElement.scrollHeight;
    if (height === lastHeight) {
      stillSteps++;
    } else {
      stillSteps = 0;
    }
    lastHeight = height;
    if (stillSteps >= 10) break;
  }

  window.scrollTo(0, startY);
}

async function collect(message) {
  if (!isImageSearchPage()) {
    return { error: "not-image-search" };
  }

  const mode = message.mode === "thumb" || message.mode === "both" ? message.mode : "original";
  const originals = new Set();
  const thumbs = new Set();

  collectOriginals(originals);
  collectThumbs(thumbs);

  if (message.scroll) {
    await autoScroll(thumbs, originals, 6000);
  }

  const list = new Set();
  if (mode === "thumb") {
    for (const url of thumbs) list.add(url);
  } else if (mode === "both") {
    for (const url of originals) list.add(url);
    for (const url of thumbs) list.add(url);
  } else {
    for (const url of originals) list.add(url);
  }

  let fellBack = false;
  if (list.size === 0 && mode === "original") {
    for (const url of thumbs) list.add(url);
    fellBack = list.size > 0;
  }

  const query = new URLSearchParams(location.search).get("q") || "gorseller";

  return {
    urls: Array.from(list),
    originalCount: originals.size,
    thumbCount: thumbs.size,
    fellBack,
    query
  };
}

browser.runtime.onMessage.addListener((message) => {
  if (!message || message.type !== "collect") return undefined;
  return collect(message);
});
