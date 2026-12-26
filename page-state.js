(function (global) {
  const STORAGE_KEY = "chaso_active_screen_v1";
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

  function getSavedScreen() {
    const fromHash = normalizeScreenId(global.location.hash);
    if (fromHash) return fromHash;
    try {
      const fromStorage = normalizeScreenId(localStorage.getItem(STORAGE_KEY));
      if (fromStorage) return fromStorage;
    } catch {}
    return "menu";
  }

  function syncUiState(screenId) {
    const isLogin = screenId === "login";
    if (global.document && global.document.body) {
      global.document.body.classList.toggle("login-active", isLogin);
    }
    if (typeof global.syncLoginHeaderState === "function") {
      global.syncLoginHeaderState();
    }
    if (typeof global.syncGlobalTicker === "function") {
      global.syncGlobalTicker();
    }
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
    syncUiState(target);
  }

  function wrapShowScreen() {
    const original = global.showScreen;
    if (typeof original !== "function" || original.__chasoPageStateWrapped) return;

    const wrapped = function (id, tabBtn) {
      const normalized = normalizeScreenId(id) || "menu";
      original.call(this, normalized, tabBtn);
      if (!isApplyingPopState) {
        persistScreen(normalized, true);
      } else {
        syncUiState(normalized);
      }
    };
    wrapped.__chasoPageStateWrapped = true;
    global.showScreen = wrapped;
  }

  function restoreAfterAuthCheck(isLoggedIn) {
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
    syncUiState(target);
  });

  global.addEventListener("hashchange", () => {
    const target = normalizeScreenId(global.location.hash);
    if (!target || typeof global.showScreen !== "function") return;
    isApplyingPopState = true;
    global.showScreen(target);
    isApplyingPopState = false;
    syncUiState(target);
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

