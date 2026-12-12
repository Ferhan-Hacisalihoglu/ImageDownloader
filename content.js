"use strict";

// Collects image URLs from image search pages.
// Supported search engines: Google, Bing, Yandex, and DuckDuckGo.

const MAX_URLS = 3000;
const IMAGE_EXT_RE = /\.(jpe?g|png|gif|webp|bmp|avif)(?=[?#]|$)/i;

// Match "more results" buttons by selector and text.
const MORE_SELECTORS = [
  ".mye4qd",
  "#smb",
  "#more-results",
  ".b_moreLink",
  ".more-progress",
  ".serp-item_more",
  "button",
  "a",
  "[role='button']",
  "input[type='button']"
];

const MORE_TEXTS = [
  /more results/i,
  /show more/i,
  /see more/i,
  /load more/i,
  /показать ещё/i,
  /ещё/i
];

function sleep(ms) {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

function hostIs(host, domain) {
  return host === domain || host.endsWith("." + domain);
}

function isGoogleHost(host) {
  return /(^|\.)google\.[a-z.]+$/.test(host);
}

function isYandexHost(host) {
  return /(^|\.)yandex\.[a-z.]+$/.test(host);
}

function detectEngine() {
  const host = location.hostname.toLowerCase();
  const params = new URLSearchParams(location.search);
  const path = location.pathname.toLowerCase();

  if (isGoogleHost(host)) {
    if (host.startsWith("images.")) return "google";
    if (params.get("tbm") === "isch" || params.get("udm") === "2") return "google";
    return "";
  }

  if (hostIs(host, "bing.com")) {
    if (path.indexOf("/images") === 0 || params.get("view") === "Image") return "bing";
    return "";
  }

  if (isYandexHost(host)) {
    if (path.indexOf("/images") === 0) return "yandex";
    return "";
  }

  if (hostIs(host, "duckduckgo.com")) {
    if (params.get("ia") === "images" || params.get("iax") === "images" || params.get("iar") === "images") {
      return "duckduckgo";
    }
    return "";
  }

  return "";
}

function stripUrlTail(raw, stripPunct) {
  if (stripPunct === false) return raw;
  return raw.replace(/[&;,.)\]}]+$/g, "");
}

function addUrl(set, raw, stripPunct) {
  if (!raw || set.size >= MAX_URLS) return;
  let url = String(raw).trim();
  if (url.indexOf("//") === 0) url = location.protocol + url;
  if (!/^https?:\/\//i.test(url)) return;
  set.add(stripUrlTail(url, stripPunct));
}

function isJunkHost(raw) {
  let host;
  try {
    host = new URL(raw).hostname.toLowerCase();
  } catch (e) {
    return true;
  }
  // Google services, site icons, and schema URLs are not image results.
  if (/(^|\.)(gstatic\.com|googleusercontent\.com|schema\.org|w3\.org)$/.test(host)) return true;
  if (isGoogleHost(host)) return true;
  return false;
}

function isImageUrl(raw) {
  return IMAGE_EXT_RE.test(raw);
}

function parseJson(raw) {
  if (!raw) return null;
  try {
    return JSON.parse(raw);
  } catch (e) {
    return null;
  }
}

function imageSources(img) {
  return [img.currentSrc, img.getAttribute("src"), img.getAttribute("data-src")];
}

// Google

// Full-size image URLs are stored in embedded page data.
function collectGoogleOriginals(into) {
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

// Collect loaded thumbnails (Google's gstatic tbn URLs).
function collectGoogleThumbs(into) {
  for (const img of document.querySelectorAll("img")) {
    for (const value of imageSources(img)) {
      if (!value || !/q=tbn/i.test(value)) continue;
      addUrl(into, value);
      break;
    }
  }
}

// Bing

function collectBing(originals, thumbs) {
  for (const el of document.querySelectorAll("a.iusc, a[m], div.iusc")) {
    const data = parseJson(el.getAttribute("m"));
    if (data) {
      if (data.murl) addUrl(originals, data.murl, false);
      if (data.turl) addUrl(originals, data.turl, false);
      if (data.purl) addUrl(originals, data.purl, false);
    }
    const img = el.querySelector("img");
    if (img) {
      for (const value of imageSources(img)) {
        if (!value) continue;
        addUrl(thumbs, value);
        break;
      }
    }
  }

  for (const img of document.querySelectorAll("img.mimg, .imgpt img")) {
    for (const value of imageSources(img)) {
      if (!value) continue;
      addUrl(thumbs, value);
      break;
    }
  }
}

// Yandex

function collectYandex(originals, thumbs) {
  for (const el of document.querySelectorAll(".serp-item")) {
    const data = parseJson(el.getAttribute("data-bem"));
    const item = data && data["serp-item"];
    if (item) {
      if (item.origUrl) addUrl(originals, item.origUrl, false);
      const preview = item.preview;
      if (Array.isArray(preview)) {
        for (const entry of preview) {
          if (entry && entry.url) addUrl(originals, entry.url, false);
        }
      } else if (preview && preview.url) {
        addUrl(originals, preview.url, false);
      }
    }
    const img = el.querySelector("img");
    if (img) {
      for (const value of imageSources(img)) {
        if (!value) continue;
        addUrl(thumbs, value);
        break;
      }
    }
  }
}

// DuckDuckGo

function collectDuckDuckGo(originals, thumbs) {
  for (const img of document.querySelectorAll(".tile--img img, img.tile--img__img, img[src*='external-content']")) {
    const value = img.currentSrc || img.getAttribute("src");
    if (!value) continue;

    if (/external-content\.duckduckgo\.com/i.test(value)) {
      try {
        const target = new URL(value, location.href).searchParams.get("u");
        if (target) addUrl(originals, target, false);
      } catch (e) {
        // Ignore URLs that cannot be parsed.
      }
    }

    const full = img.getAttribute("data-src") || img.getAttribute("data-original");
    if (full) addUrl(originals, full, false);

    addUrl(thumbs, value);
  }
}

const COLLECTORS = {
  google: function (originals, thumbs) {
    collectGoogleOriginals(originals);
    collectGoogleThumbs(thumbs);
  },
  bing: collectBing,
  yandex: collectYandex,
  duckduckgo: collectDuckDuckGo
};

// Click "more results" buttons on the page.
function clickMore() {
  let clicked = 0;
  const nodes = document.querySelectorAll(MORE_SELECTORS.join(","));

  for (const el of nodes) {
    if (clicked >= 2) break;
    if (el.disabled) continue;
    const text = (el.textContent || el.value || "").replace(/\s+/g, " ").trim();
    if (!text || text.length > 60) continue;
    if (!MORE_TEXTS.some((re) => re.test(text))) continue;
    try {
      el.click();
      clicked++;
    } catch (e) {
      // Ignore buttons that cannot be clicked.
    }
  }

  return clicked;
}

// Scroll the page, click "more" buttons, and collect URLs at each step.
async function autoScroll(collector, originals, thumbs, durationMs) {
  const startY = window.scrollY;
  const startTime = Date.now();
  let lastHeight = document.documentElement.scrollHeight;
  let stillSteps = 0;
  let lastClick = 0;

  while (Date.now() - startTime < durationMs) {
    window.scrollBy(0, Math.max(300, Math.round(window.innerHeight * 0.85)));
    collector(originals, thumbs);

    if (Date.now() - lastClick > 1200) {
      lastClick = Date.now();
      clickMore();
    }

    await sleep(250);
    collector(originals, thumbs);

    const height = document.documentElement.scrollHeight;
    if (height === lastHeight) {
      stillSteps++;
    } else {
      stillSteps = 0;
    }
    lastHeight = height;
    if (stillSteps >= 12) break;
  }

  window.scrollTo(0, startY);
}

async function collect(message) {
  const engine = detectEngine();
  if (!engine) {
    return { error: "not-image-search" };
  }

  const collector = COLLECTORS[engine];
  const mode = message.mode === "thumb" || message.mode === "both" ? message.mode : "original";
  const originals = new Set();
  const thumbs = new Set();

  collector(originals, thumbs);

  if (message.scroll) {
    await autoScroll(collector, originals, thumbs, 7000);
  } else {
    clickMore();
    await sleep(1200);
    collector(originals, thumbs);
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

  const params = new URLSearchParams(location.search);
  const query = params.get("q") || params.get("text") || "images";

  return {
    urls: Array.from(list),
    originalCount: originals.size,
    thumbCount: thumbs.size,
    fellBack,
    query: query,
    engine: engine
  };
}

browser.runtime.onMessage.addListener((message) => {
  if (!message || message.type !== "collect") return undefined;
  return collect(message);
});
