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
    setStatus("İndiriliyor… " + message.done + " / " + message.total, "work");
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

    setStatus("Sayfa taranıyor…", "work");

    const tabs = await browser.tabs.query({ active: true, currentWindow: true });
    const tab = tabs && tabs[0];
    if (!tab || tab.id === undefined) {
      throw new Error("Aktif sekme bulunamadı.");
    }

    let result;
    try {
      result = await browser.tabs.sendMessage(tab.id, { type: "collect", mode: mode, scroll: scroll });
    } catch (e) {
      throw new Error("Bu sayfada çalışamıyorum. Google Görseller sekmesini yenileyip tekrar deneyin.");
    }

    if (!result) {
      throw new Error("Sayfadan yanıt gelmedi. Sekmeyi yenileyin.");
    }
    if (result.error === "not-image-search") {
      throw new Error("Bu sayfa Google Görseller araması değil. Görseller sekmesine geçin.");
    }
    if (!result.urls || result.urls.length === 0) {
      throw new Error("Resim bulunamadı. Sayfayı biraz kaydırıp tekrar deneyin.");
    }

    let info =
      result.urls.length +
      " resim bulundu (orijinal: " +
      result.originalCount +
      ", küçük: " +
      result.thumbCount +
      ").";
    if (result.fellBack) {
      info += " Orijinal bulunamadı, küçük resimler indirilecek.";
    }
    setStatus(info + " İndirme başlıyor…", "work");

    const out = await browser.runtime.sendMessage({
      type: "download",
      urls: result.urls,
      query: result.query
    });

    if (!out) {
      throw new Error("İndirme başlatılamadı. Eklentiyi yeniden yükleyin.");
    }

    let done = "Bitti: " + out.ok + " resim indirildi";
    if (out.fail > 0) done += ", " + out.fail + " resim indirilemedi";
    done += ". Klasör: İndirilenler/" + out.folder;
    setStatus(done, out.fail > 0 ? "error" : "work");
  } catch (e) {
    setStatus(e && e.message ? e.message : String(e), "error");
  } finally {
    busy = false;
    $("start").disabled = false;
  }
}

$("start").addEventListener("click", start);
