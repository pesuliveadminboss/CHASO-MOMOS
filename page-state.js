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
  let hasRestoredInitialScreen = false;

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

  function wasLoggedOut() {
    try {
      return localStorage.getItem(LOGGED_OUT_KEY) === "1";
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

  function hasActiveOrderForTrack() {
    try {
      if (typeof global.getActiveOrder === "function") {
        return !!global.getActiveOrder();
      }
      const raw = localStorage.getItem("chaso_orders_v1");
      if (!raw) return false;
      const orders = JSON.parse(raw);
      if (!Array.isArray(orders)) return false;
      return orders.some((o) => {
        const st = String((o && o.status) || "").toUpperCase();
        return o && !["DELIVERED", "CONFIRMED", "DELIVERY_CONFIRMED", "CANCELLED"].includes(st);
      });
    } catch {
      return false;
    }
  }

  function suppressSplashForReload() {
    try {
      sessionStorage.setItem(SPLASH_SESSION_KEY, "1");
    } catch {}
    const staticSplash = document.getElementById("chasoSplashOverlay");
    if (staticSplash) {
      staticSplash.classList.add("hidden");
      staticSplash.style.display = "none";
    }
    if (global.ChasoSplash && typeof global.ChasoSplash.hide === "function") {
      global.ChasoSplash.hide();
    }
  }

  function markLoggedOutState() {
    try {
      localStorage.setItem(LOGGED_OUT_KEY, "1");
      sessionStorage.removeItem(SPLASH_SESSION_KEY);
    } catch {}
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
    return "login";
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

  function applyScreenWithoutGlitch(target, tabBtn) {
    const original = global.showScreen && global.showScreen.__rawShowScreen;
    isApplyingPopState = true;
    try {
      if (typeof original === "function") {
        original.call(global, target, tabBtn);
      } else if (typeof global.showScreen === "function") {
        global.showScreen(target, tabBtn);
      }
    } finally {
      isApplyingPopState = false;
    }
    persistScreen(target, false);
  }

  function wrapShowScreen() {
    const original = global.showScreen;
    if (typeof original !== "function" || original.__chasoPageStateWrapped) return;

    const wrapped = function (id, tabBtn) {
      let normalized = normalizeScreenId(id) || "login";
      const loggedIn = hasSession();

      if (AUTH_LOCKED_SCREENS.has(normalized) && !loggedIn) {
        normalized = "login";
      }
      if (normalized === "track" && !hasActiveOrderForTrack()) {
        normalized = "menu";
      }

      original.call(this, normalized, tabBtn);
      if (!isApplyingPopState) {
        persistScreen(normalized, true);
      }
    };
    wrapped.__chasoPageStateWrapped = true;
    wrapped.__rawShowScreen = original;
    global.showScreen = wrapped;
  }

  function wrapLogoutUser() {
    const originalLogout = global.logoutUser;
    if (typeof originalLogout !== "function" || originalLogout.__chasoPageStateWrapped) return;

    const wrappedLogout = function () {
      markLoggedOutState();
      const result = originalLogout.apply(this, arguments);
      applyScreenWithoutGlitch("login");
      return result;
    };
    wrappedLogout.__chasoPageStateWrapped = true;
    global.logoutUser = wrappedLogout;
  }

  function restoreAfterAuthCheck() {
    if (hasRestoredInitialScreen) return;
    hasRestoredInitialScreen = true;

    const loggedIn = hasSession();
    const loggedOut = wasLoggedOut();
    const splashSeen = hasSeenSplashThisSession();
    const saved = getSavedScreen();

    // If splash has not been dismissed yet in this session, keep Login ready behind Get Started
    if (!splashSeen) {
      const target = !loggedOut && loggedIn && AUTH_LOCKED_SCREENS.has(saved)
        ? (saved === "track" && !hasActiveOrderForTrack() ? "menu" : saved)
        : "login";
      applyScreenWithoutGlitch(target);
      return;
    }

    // After Get Started: if not logged in or logged out, stay on Login or Register
    if (!loggedIn || loggedOut) {
      suppressSplashForReload();
      const target = !loggedOut && saved === "register" ? "register" : "login";
      applyScreenWithoutGlitch(target);
      return;
    }

    // Logged in reload: stay on exact same page without splash
    suppressSplashForReload();
    let target = AUTH_LOCKED_SCREENS.has(saved) ? saved : "menu";
    if (target === "track" && !hasActiveOrderForTrack()) {
      target = "menu";
    }
    applyScreenWithoutGlitch(target);
  }

  global.addEventListener("popstate", (event) => {
    const stateScreen = event && event.state && normalizeScreenId(event.state.screen);
    let target = stateScreen || getSavedScreen() || "login";
    if (!hasSession() && AUTH_LOCKED_SCREENS.has(target)) {
      target = "login";
    }
    if (target === "track" && !hasActiveOrderForTrack()) {
      target = "menu";
    }
    applyScreenWithoutGlitch(target);
  });

  global.addEventListener("hashchange", () => {
    let target = normalizeScreenId(global.location.hash);
    if (!target) return;
    if (!hasSession() && AUTH_LOCKED_SCREENS.has(target)) {
      target = "login";
    }
    if (target === "track" && !hasActiveOrderForTrack()) {
      target = "menu";
    }
    applyScreenWithoutGlitch(target);
  });

  global.addEventListener("DOMContentLoaded", () => {
    wrapShowScreen();
    wrapLogoutUser();
    restoreAfterAuthCheck();
    setTimeout(() => {
      hasRestoredInitialScreen = false;
      restoreAfterAuthCheck();
    }, 80);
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

