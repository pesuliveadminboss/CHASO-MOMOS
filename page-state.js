(function (global) {
  const STORAGE_KEY = "chaso_active_screen_v1";
  const SPLASH_SESSION_KEY = "chaso_splash_seen_v115";
  const VALID_SCREENS = new Set([
    "login",
    "register",
    "menu",
    "addresses",
    "checkout",
    "track",
    "history"
  ]);
  const AUTH_LOCKED_SCREENS = new Set([
    "menu",
    "addresses",
    "checkout",
    "track",
    "history"
  ]);

  let isApplyingPopState = false;

  function normalizeScreenId(raw) {
    const clean = String(raw || "")
      .replace(/^#/, "")
      .trim()
      .toLowerCase();
    return VALID_SCREENS.has(clean) ? clean : "";
  }

  function suppressSplashForReload() {
    try {
      sessionStorage.setItem(SPLASH_SESSION_KEY, "1");
    } catch {}
    const staticSplash = document.getElementById("chasoSplashOverlay");
    if (staticSplash) staticSplash.classList.add("hidden");
    if (global.ChasoSplash && typeof global.ChasoSplash.hide === "function") {
      global.ChasoSplash.hide();
    }
  }

  function getSavedScreen() {
    const fromHash = normalizeScreenId(global.location.hash);
    if (fromHash) return fromHash;
    try {
      const fromStorage = normalizeScreenId(localStorage.getItem(STORAGE_KEY));
      if (fromStorage) return fromStorage;
    } catch {}
    return "menu";
  }

  function persistScreen(screenId, pushHistory) {
    const target = normalizeScreenId(screenId);
    if (!target) return;

    try {
      localStorage.setItem(STORAGE_KEY, target);
    } catch {}

    const desiredHash = `#${target}`;
    if (global.location.hash !== desiredHash) {
      if (pushHistory && global.history && typeof global.history.pushState === "function") {
        global.history.pushState({ screen: target }, "", desiredHash);
      } else if (global.history && typeof global.history.replaceState === "function") {
        global.history.replaceState({ screen: target }, "", desiredHash);
      } else {
        global.location.hash = desiredHash;
      }
    }
  }

  function wrapShowScreen() {
    const original = global.showScreen;
    if (typeof original !== "function" || original.__chasoPageStateWrapped) return;

    const wrapped = function (id, tabBtn) {
      const normalized = normalizeScreenId(id) || "menu";
      original.call(this, normalized, tabBtn);
      if (!isApplyingPopState) {
        persistScreen(normalized, true);
      }
    };
    wrapped.__chasoPageStateWrapped = true;
    global.showScreen = wrapped;
  }

  function restoreAfterAuthCheck(isLoggedIn) {
    suppressSplashForReload();
    const saved = getSavedScreen();
    if (!isLoggedIn) {
      const target = saved === "register" ? "register" : "login";
      if (typeof global.showScreen === "function") {
        isApplyingPopState = true;
        global.showScreen(target);
        isApplyingPopState = false;
      }
      persistScreen(target, false);
      return;
    }

    const target = AUTH_LOCKED_SCREENS.has(saved) ? saved : "menu";
    if (typeof global.showScreen === "function") {
      isApplyingPopState = true;
      global.showScreen(target);
      isApplyingPopState = false;
    }
    persistScreen(target, false);
  }

  global.addEventListener("popstate", (event) => {
    const stateScreen = event && event.state && normalizeScreenId(event.state.screen);
    const target = stateScreen || getSavedScreen() || "menu";
    if (typeof global.showScreen === "function") {
      isApplyingPopState = true;
      global.showScreen(target);
      isApplyingPopState = false;
    }
  });

  global.addEventListener("hashchange", () => {
    const target = normalizeScreenId(global.location.hash);
    if (!target || typeof global.showScreen !== "function") return;
    isApplyingPopState = true;
    global.showScreen(target);
    isApplyingPopState = false;
  });

  global.addEventListener("DOMContentLoaded", () => {
    wrapShowScreen();
    const hasSession = !!String(localStorage.getItem("chaso_session_v1") || "").trim();
    setTimeout(() => restoreAfterAuthCheck(hasSession), 60);
  });

  global.CHASO_PAGE_STATE = {
    STORAGE_KEY,
    getSavedScreen,
    persistScreen,
    wrapShowScreen,
    restoreAfterAuthCheck
  };
})(window);

