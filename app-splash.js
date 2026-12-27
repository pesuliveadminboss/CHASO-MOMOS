// Chaso Momos - Festival Splash / Intro Screen Module
// Version: v117-unified

(function (global) {
  "use strict";

  const STORAGE_KEYS = {
    imageUrl: "chaso_splash_image_v108",
    splashSeenSession: "chaso_splash_seen_v115"
  };

  const IMAGE_CANDIDATES = [
    "./splash-intro.png?v=117"
  ];

  function hasSeenSplashThisSession() {
    try {
      return sessionStorage.getItem(STORAGE_KEYS.splashSeenSession) === "1";
    } catch (_) {
      return false;
    }
  }

  function markSplashSeenThisSession() {
    try {
      sessionStorage.setItem(STORAGE_KEYS.splashSeenSession, "1");
    } catch (_) {}
  }

  function getSplashImageUrl() {
    try {
      const override = global.CHASO_SPLASH_IMAGE_URL;
      if (override && typeof override === "string" && override.trim()) {
        return override.trim();
      }
    } catch (_) {}
    return IMAGE_CANDIDATES[0];
  }

  function setSplashImageUrl(url) {
    if (!url || typeof url !== "string") return;
    try {
      localStorage.setItem(STORAGE_KEYS.imageUrl, url.trim());
    } catch (_) {}
    const img = document.getElementById("chaso-splash-img");
    if (img) {
      img.dataset.candidateIdx = "0";
      img.style.display = "block";
      img.src = url.trim();
    }
  }

  function getLabels() {
    const i18n = global.ChasoI18n;
    return {
      brandName: i18n ? i18n.t("brandName") : "Chaso Momos",
      tagline: i18n ? i18n.t("splashTagline") : "FOOD • DELIVERY • DELICIOUS",
      cta: i18n ? i18n.t("splashGetStarted") : "GET STARTED"
    };
  }

  function ensureStyles() {
    if (document.getElementById("chaso-splash-styles-v108")) return;
    const style = document.createElement("style");
    style.id = "chaso-splash-styles-v108";
    style.textContent = `
      #chaso-splash-overlay {
        position: fixed;
        inset: 0;
        z-index: 99999;
        display: flex;
        flex-direction: column;
        align-items: center;
        justify-content: flex-end;
        background: #0f2417;
        overflow: hidden;
        transition: opacity 0.25s ease, visibility 0.25s ease;
      }
      #chaso-splash-overlay.chaso-splash-hidden {
        opacity: 0;
        visibility: hidden;
        pointer-events: none;
      }
      #chaso-splash-img {
        position: absolute;
        inset: 0;
        width: 100%;
        height: 100%;
        object-fit: contain;
        object-position: center top;
        background: #0f2417;
      }
      .chaso-splash-scrim {
        position: relative;
        z-index: 2;
        width: 100%;
        padding: 32px 20px 36px;
        background: linear-gradient(to top, rgba(15, 36, 23, 0.96) 0%, rgba(15, 36, 23, 0.55) 55%, transparent 100%);
        display: flex;
        flex-direction: column;
        align-items: center;
        gap: 12px;
        text-align: center;
      }
      .chaso-splash-brand {
        color: #f5b82e;
        font-size: 26px;
        font-weight: 900;
        letter-spacing: 1px;
        text-shadow: 0 2px 10px rgba(0, 0, 0, 0.6);
      }
      .chaso-splash-cta {
        width: min(360px, 90vw);
        height: 54px;
        border: none;
        border-radius: 999px;
        background: linear-gradient(90deg, #ff6f00 0%, #ff9800 50%, #ffb300 100%);
        color: #ffffff;
        font-size: 18px;
        font-weight: 800;
        letter-spacing: 1.2px;
        text-transform: uppercase;
        box-shadow: 0 0 24px rgba(255, 152, 0, 0.65), 0 8px 20px rgba(0, 0, 0, 0.45);
        cursor: pointer;
      }
      .chaso-splash-cta:active {
        transform: scale(0.98);
      }
      .chaso-splash-sub {
        color: rgba(255, 240, 220, 0.9);
        font-size: 12px;
        letter-spacing: 2px;
        text-transform: uppercase;
        user-select: none;
      }
    `;
    document.head.appendChild(style);
  }

  function advanceImageCandidate(img) {
    const startIdx = Number(img.dataset.candidateIdx || "0");
    const nextIdx = startIdx + 1;
    if (nextIdx < IMAGE_CANDIDATES.length) {
      img.dataset.candidateIdx = String(nextIdx);
      img.src = IMAGE_CANDIDATES[nextIdx];
      return;
    }
    img.style.display = "none";
  }

  function buildOverlay(onGetStarted) {
    ensureStyles();
    let overlay = document.getElementById("chaso-splash-overlay");
    if (!overlay) {
      overlay = document.createElement("div");
      overlay.id = "chaso-splash-overlay";
      overlay.setAttribute("role", "dialog");
      overlay.setAttribute("aria-modal", "true");

      const img = document.createElement("img");
      img.id = "chaso-splash-img";
      img.alt = "Chaso Momos Festival Splash";
      img.dataset.candidateIdx = "0";
      img.onerror = function () {
        advanceImageCandidate(img);
      };
      img.src = getSplashImageUrl();

      const scrim = document.createElement("div");
      scrim.className = "chaso-splash-scrim";

      const brand = document.createElement("div");
      brand.id = "chaso-splash-brand";
      brand.className = "chaso-splash-brand";

      const btn = document.createElement("button");
      btn.id = "chaso-splash-get-started";
      btn.type = "button";
      btn.className = "chaso-splash-cta";

      const sub = document.createElement("div");
      sub.id = "chaso-splash-tagline";
      sub.className = "chaso-splash-sub";

      scrim.appendChild(brand);
      scrim.appendChild(btn);
      scrim.appendChild(sub);
      overlay.appendChild(img);
      overlay.appendChild(scrim);
      document.body.appendChild(overlay);
    } else {
      const img = document.getElementById("chaso-splash-img");
      if (img) {
        img.dataset.candidateIdx = "0";
        img.style.display = "block";
        img.onerror = function () {
          advanceImageCandidate(img);
        };
        img.src = getSplashImageUrl();
      }
    }

    const labels = getLabels();
    const brandEl = document.getElementById("chaso-splash-brand");
    const btnEl = document.getElementById("chaso-splash-get-started");
    const subEl = document.getElementById("chaso-splash-tagline");
    if (brandEl) brandEl.textContent = labels.brandName;
    if (btnEl) btnEl.textContent = labels.cta;
    if (subEl) subEl.textContent = labels.tagline;

    if (btnEl) {
      btnEl.onclick = function () {
        markSplashSeenThisSession();
        hideSplash();
        if (typeof onGetStarted === "function") {
          onGetStarted();
        } else if (global.ChasoCore && typeof global.ChasoCore.onSplashGetStarted === "function") {
          global.ChasoCore.onSplashGetStarted();
        }
      };
    }

    return overlay;
  }

  function showSplash(options) {
    const opts = options || {};
    const overlay = buildOverlay(opts.onGetStarted);
    overlay.classList.remove("chaso-splash-hidden");
    overlay.style.display = "flex";
    return overlay;
  }

  function hideSplash() {
    const overlay = document.getElementById("chaso-splash-overlay");
    if (overlay) {
      overlay.classList.add("chaso-splash-hidden");
      overlay.style.display = "none";
    }
    const staticOverlay = document.getElementById("chasoSplashOverlay");
    if (staticOverlay) {
      staticOverlay.classList.add("hidden");
      staticOverlay.style.display = "none";
    }
  }

  function initSplash(options) {
    const opts = options || {};
    const hasSavedPage = (function () {
      try {
        const s = String(localStorage.getItem("chaso_active_screen_v1") || "").trim().toLowerCase();
        return ["menu", "checkout", "track", "history", "addresses"].indexOf(s) !== -1;
      } catch (_) {
        return false;
      }
    })();

    if ((hasSeenSplashThisSession() || hasSavedPage) && !opts.force) {
      markSplashSeenThisSession();
      hideSplash();
      return null;
    }
    return showSplash(opts);
  }

  global.ChasoSplash = {
    version: "v117-unified",
    init: initSplash,
    show: showSplash,
    hide: hideSplash,
    markSeen: markSplashSeenThisSession,
    hasSeen: hasSeenSplashThisSession,
    setImageUrl: setSplashImageUrl,
    getImageUrl: getSplashImageUrl
  };
})(window);

