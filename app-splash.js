// Chaso Momos - Festival Splash / Intro Screen Module
// Version: v107

(function (global) {
  "use strict";

  const STORAGE_KEYS = {
    dismissed: "chaso_splash_dismissed_v107",
    imageUrl: "chaso_splash_image_v107"
  };

  const DEFAULT_SPLASH_IMAGE = "splash.png";

  function getSplashImageUrl() {
    try {
      const override = global.CHASO_SPLASH_IMAGE_URL || localStorage.getItem(STORAGE_KEYS.imageUrl);
      if (override && typeof override === "string" && override.trim()) {
        return override.trim();
      }
    } catch (_) {}
    return DEFAULT_SPLASH_IMAGE;
  }

  function setSplashImageUrl(url) {
    if (!url || typeof url !== "string") return;
    try {
      localStorage.setItem(STORAGE_KEYS.imageUrl, url.trim());
    } catch (_) {}
    const img = document.getElementById("chaso-splash-img");
    if (img) img.src = url.trim();
  }

  function isDismissed() {
    try {
      return sessionStorage.getItem(STORAGE_KEYS.dismissed) === "1";
    } catch (_) {
      return false;
    }
  }

  function markDismissed() {
    try {
      sessionStorage.setItem(STORAGE_KEYS.dismissed, "1");
    } catch (_) {}
  }

  function resetDismissed() {
    try {
      sessionStorage.removeItem(STORAGE_KEYS.dismissed);
    } catch (_) {}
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
    if (document.getElementById("chaso-splash-styles-v107")) return;
    const style = document.createElement("style");
    style.id = "chaso-splash-styles-v107";
    style.textContent = `
      #chaso-splash-overlay {
        position: fixed;
        inset: 0;
        z-index: 99999;
        display: flex;
        flex-direction: column;
        align-items: center;
        justify-content: flex-end;
        background: radial-gradient(circle at 50% 25%, #5c120d 0%, #240605 70%, #120202 100%);
        overflow: hidden;
        transition: opacity 0.35s ease, visibility 0.35s ease;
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
        object-fit: cover;
        object-position: center;
      }
      .chaso-splash-scrim {
        position: relative;
        z-index: 2;
        width: 100%;
        padding: 28px 20px 36px;
        background: linear-gradient(to top, rgba(18, 2, 2, 0.92) 0%, rgba(18, 2, 2, 0.55) 60%, transparent 100%);
        display: flex;
        flex-direction: column;
        align-items: center;
        gap: 12px;
      }
      .chaso-splash-cta {
        width: min(360px, 90vw);
        height: 54px;
        border: none;
        border-radius: 999px;
        background: linear-gradient(90deg, #ff8c00 0%, #ffb300 50%, #ff6f00 100%);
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
        color: rgba(255, 240, 220, 0.85);
        font-size: 12px;
        letter-spacing: 2px;
        text-transform: uppercase;
        user-select: none;
      }
    `;
    document.head.appendChild(style);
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
      img.src = getSplashImageUrl();
      img.onerror = function () {
        if (img.dataset.fallbackApplied) return;
        img.dataset.fallbackApplied = "1";
        img.style.display = "none";
      };

      const scrim = document.createElement("div");
      scrim.className = "chaso-splash-scrim";

      const btn = document.createElement("button");
      btn.id = "chaso-splash-get-started";
      btn.type = "button";
      btn.className = "chaso-splash-cta";

      const sub = document.createElement("div");
      sub.id = "chaso-splash-tagline";
      sub.className = "chaso-splash-sub";

      scrim.appendChild(btn);
      scrim.appendChild(sub);
      overlay.appendChild(img);
      overlay.appendChild(scrim);
      document.body.appendChild(overlay);
    }

    const labels = getLabels();
    const btnEl = document.getElementById("chaso-splash-get-started");
    const subEl = document.getElementById("chaso-splash-tagline");
    if (btnEl) btnEl.textContent = labels.cta;
    if (subEl) subEl.textContent = labels.tagline;

    if (btnEl) {
      btnEl.onclick = function () {
        markDismissed();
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
    return overlay;
  }

  function hideSplash() {
    const overlay = document.getElementById("chaso-splash-overlay");
    if (overlay) {
      overlay.classList.add("chaso-splash-hidden");
    }
  }

  function initSplash(options) {
    const opts = options || {};
    const forceShow = Boolean(opts.forceShow);
    if (!forceShow && isDismissed()) {
      hideSplash();
      return;
    }
    showSplash(opts);
  }

  global.ChasoSplash = {
    version: "v107",
    init: initSplash,
    show: showSplash,
    hide: hideSplash,
    reset: resetDismissed,
    setImageUrl: setSplashImageUrl,
    getImageUrl: getSplashImageUrl
  };
})(window);

