(function (global) {
  const STORAGE_KEY = "chaso_active_screen_v1";
  const SPLASH_SESSION_KEY = "chaso_splash_seen_v115";
  const LOGGED_OUT_KEY = "chaso_logged_out_v117";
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

  function hasSession() {
    try {
      return !!String(localStorage.getItem("chaso_session_v1") || "").trim();
    } catch {
      return false;
    }
  }

  function hasSeenSplashThisSession() {
    try {
      return sessionStorage.getItem(SPLASH_SESSION_KEY) === "1";
    } catch {
      return false;
    }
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

  function markLoggedOutState() {
    try {
      localStorage.setItem(LOGGED_OUT_KEY, "1");
      sessionStorage.setItem(SPLASH_SESSION_KEY, "1");
    } catch {}
    suppressSplashForReload();
  }

  function clearLoggedOutState() {
    try {
      localStorage.removeItem(LOGGED_OUT_KEY);
    } catch {}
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
      if (AUTH_LOCKED_SCREENS.has(target)) {
        localStorage.removeItem(LOGGED_OUT_KEY);
      }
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

  function wrapLogoutUser() {
    const originalLogout = global.logoutUser;
    if (typeof originalLogout !== "function" || originalLogout.__chasoPageStateWrapped) return;

    const wrappedLogout = function () {
      markLoggedOutState();
      const result = originalLogout.apply(this, arguments);
      persistScreen("login", false);
      return result;
    };
    wrappedLogout.__chasoPageStateWrapped = true;
    global.logoutUser = wrappedLogout;
  }

  function restoreAfterAuthCheck(isLoggedIn) {
    const wasExplicitlyLoggedOut = (function () {
      try {
        return localStorage.getItem(LOGGED_OUT_KEY) === "1";
      } catch {
        return false;
      }
    })();

    // Fresh open / app close-and-reopen: let Get Started splash stay visible
    if (!hasSeenSplashThisSession()) {
      const target = isLoggedIn ? (AUTH_LOCKED_SCREENS.has(getSavedScreen()) ? getSavedScreen() : "menu") : "login";
      persistScreen(target, false);
      return;
    }

    if (isLoggedIn) {
      clearLoggedOutState();
    }

    // Reload / Pull-to-refresh inside same session: keep current page, hide splash
    suppressSplashForReload();
    const saved = getSavedScreen();
    if (!isLoggedIn) {
      const target = !wasExplicitlyLoggedOut && saved === "register" ? "register" : "login";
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
    let target = stateScreen || getSavedScreen() || "menu";
    if (!hasSession() && AUTH_LOCKED_SCREENS.has(target)) {
      target = "login";
    }
    if (typeof global.showScreen === "function") {
      isApplyingPopState = true;
      global.showScreen(target);
      isApplyingPopState = false;
    }
  });

  global.addEventListener("hashchange", () => {
    let target = normalizeScreenId(global.location.hash);
    if (!target || typeof global.showScreen !== "function") return;
    if (!hasSession() && AUTH_LOCKED_SCREENS.has(target)) {
      target = "login";
    }
    isApplyingPopState = true;
    global.showScreen(target);
    isApplyingPopState = false;
  });

  global.addEventListener("DOMContentLoaded", () => {
    wrapShowScreen();
    wrapLogoutUser();
    const loggedIn = hasSession();
    setTimeout(() => restoreAfterAuthCheck(loggedIn), 60);
  });

  global.CHASO_PAGE_STATE = {
    STORAGE_KEY,
    LOGGED_OUT_KEY,
    hasSeenSplashThisSession,
    getSavedScreen,
    persistScreen,
    wrapShowScreen,
    wrapLogoutUser,
    markLoggedOutState,
    clearLoggedOutState,
    restoreAfterAuthCheck
  };
})(window);
