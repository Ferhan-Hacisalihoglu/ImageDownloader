"use strict";

const $ = (id) => document.getElementById(id);

let busy = false;

function setStatus(text, kind) {
  const el = $("status");
  el.textContent = text;
  el.className = kind || "";
}

browser.runtime.onMessage.addListener((message) => {
  if (message && message.type === "progress") {
    setStatus("Downloading… " + message.done + " / " + message.total, "work");
  }
});

async function start() {
  if (busy) return;
  busy = true;
  $("start").disabled = true;

  try {
    const modeInput = document.querySelector('input[name="mode"]:checked');
    const mode = modeInput ? modeInput.value : "original";
    const scroll = $("scroll").checked;

    setStatus("Scanning page…", "work");

    const tabs = await browser.tabs.query({ active: true, currentWindow: true });
    const tab = tabs && tabs[0];
    if (!tab || tab.id === undefined) {
      throw new Error("No active tab was found.");
    }

    let result;
    try {
      result = await browser.tabs.sendMessage(tab.id, { type: "collect", mode: mode, scroll: scroll });
    } catch (e) {
      throw new Error("Cannot access this page. Reload it and try again.");
    }

    if (!result) {
      throw new Error("No response from the page. Reload the tab and try again.");
    }
    if (result.error === "not-image-search") {
      throw new Error("This is not an image search page. Open the Images section on Google, Bing, Yandex, or DuckDuckGo.");
    }
    if (!result.urls || result.urls.length === 0) {
      throw new Error("No images were found. Scroll the page a little and try again.");
    }

    let info =
      result.urls.length +
      " images found (original: " +
      result.originalCount +
      ", thumbnails: " +
      result.thumbCount +
      ").";
    if (result.fellBack) {
      info += " No original images found; downloading thumbnails instead.";
    }
    setStatus(info + " Starting download…", "work");

    const out = await browser.runtime.sendMessage({
      type: "download",
      urls: result.urls,
      query: result.query
    });

    if (!out) {
      throw new Error("Could not start the download. Reload the extension and try again.");
    }

    let done = "Done: " + out.ok + " images downloaded";
    if (out.fail > 0) done += ", " + out.fail + " images failed";
    done += ". Folder: Downloads/" + out.folder;
    setStatus(done, out.fail > 0 ? "error" : "work");
  } catch (e) {
    setStatus(e && e.message ? e.message : String(e), "error");
  } finally {
    busy = false;
    $("start").disabled = false;
  }
}

$("start").addEventListener("click", start);
