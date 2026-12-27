// Chaso Momos - Shell, Reset PIN Flow, Seller Drawer, Pages, Inbox & Alerts
// Version: v115-unified

(function (global) {
  "use strict";

  const STORAGE_KEYS = {
    shopState: "chaso_shop_state_v107",
    legacyShopCtrl: "chaso_shop_control",
    supportThreads: "chaso_support_threads_v107",
    alertConfig: "chaso_seller_alert_v107",
    salesTarget: "chaso_sales_target_v107",
    legacyOrders: "chaso_orders_v1",
    v107Orders: "chaso_orders_v107",
    users: "chaso_users_v1",
    session: "chaso_session_v1"
  };

  const IDLE_LOCK_MS = 5 * 60 * 1000; // 5 minutes idle auto-lock

  const PUBLIC_SCREENS = ["splash", "login", "register", "resetPin", "customerApp", "sellerLogin", "sellerApp"];

  const SELLER_ROW_ORDER = [
    { key: "shopTiming", labelKey: "sellerRows.shopTiming", fallback: "Shop Timing & Control" },
    { key: "ordersTrack", labelKey: "sellerRows.ordersTrack", fallback: "Orders & Track" },
    { key: "menuEdit", labelKey: "sellerRows.menuEdit", fallback: "Menu Items Edit" },
    { key: "deliveryRules", labelKey: "sellerRows.deliveryRules", fallback: "Delivery Rules" },
    { key: "incomeSummary", labelKey: "sellerRows.incomeSummary", fallback: "Income Summary" },
    { key: "orderHistory", labelKey: "sellerRows.orderHistory", fallback: "Order History" },
    { key: "supportInbox", labelKey: "sellerRows.supportInbox", fallback: "Support Inbox" },
    { key: "profileEdit", labelKey: "sellerRows.profileEdit", fallback: "Profile & Security Edit" },
    { key: "logout", labelKey: "sellerRows.logout", fallback: "Logout" }
  ];

  const state = {
    currentScreen: "splash",
    sellerPage: "shopTiming",
    resetVerifiedPhone: "",
    resetChallengeMode: null,
    resetChallengePassed: false,
    captchaCode: "",
    activeThreadId: "thread_default",
    idleTimerId: null,
    lastActivityAt: Date.now()
  };

  function tr(key, fallback) {
    try {
      if (global.ChasoI18n && typeof global.ChasoI18n.t === "function") {
        const val = global.ChasoI18n.t(key);
        if (typeof val === "string" && val.trim() && val !== key) return val;
      }
    } catch (_) {}
    return fallback || key;
  }

  function syncCustomerTrackVisibility() {
    const btn = document.getElementById("drawerTrackBtn");
    if (!btn) return;
    let hasActive = false;
    try {
      if (typeof global.getActiveOrder === "function") {
        hasActive = Boolean(global.getActiveOrder());
      } else {
        const raw = localStorage.getItem(STORAGE_KEYS.legacyOrders) || "[]";
        const orders = JSON.parse(raw);
        if (Array.isArray(orders)) {
          hasActive = orders.some(function (o) {
            const st = String((o && o.status) || "").toUpperCase();
            return o && st && ["DELIVERED", "CONFIRMED", "DELIVERY_CONFIRMED", "CANCELLED"].indexOf(st) === -1;
          });
        }
      }
    } catch (_) {
      hasActive = false;
    }
    if (hasActive) {
      btn.classList.add("order-active");
      btn.style.setProperty("display", "flex", "important");
    } else {
      btn.classList.remove("order-active");
      btn.style.setProperty("display", "none", "important");
    }
  }

  function clearLoginInputsAndOverlays() {
    const loginId = document.getElementById("loginId");
    const loginPin = document.getElementById("loginPin");
    if (loginId) loginId.value = "";
    if (loginPin) {
      loginPin.value = "";
      loginPin.type = "password";
    }
    const eyeBtn = document.getElementById("loginPinEyeBtn");
    if (eyeBtn) eyeBtn.textContent = "👁";

    const drawer = document.getElementById("sideDrawer");
    const backdrop = document.getElementById("drawerBackdrop");
    if (drawer) drawer.style.display = "none";
    if (backdrop) backdrop.style.display = "none";

    syncCustomerTrackVisibility();

    document.querySelectorAll(".modal-backdrop.open").forEach(function (m) {
      m.classList.remove("open");
    });
  }

  function hasActiveCustomerSession() {
    try {
      const sess = String(localStorage.getItem(STORAGE_KEYS.session) || "").trim();
      return Boolean(sess || global.currentUser);
    } catch (_) {
      return Boolean(global.currentUser);
    }
  }

  function triggerIdleAutoLock() {
    if (!hasActiveCustomerSession()) return;
    if (state.idleTimerId) {
      clearTimeout(state.idleTimerId);
      state.idleTimerId = null;
    }
    try {
      localStorage.removeItem(STORAGE_KEYS.session);
      localStorage.setItem("chaso_logged_out_v117", "1");
      sessionStorage.setItem("chaso_splash_seen_v115", "1");
    } catch (_) {}
    global.currentUser = null;
    if (global.ChasoSplash && typeof global.ChasoSplash.markSeen === "function") {
      global.ChasoSplash.markSeen();
    }
    if (global.ChasoSplash && typeof global.ChasoSplash.hide === "function") {
      global.ChasoSplash.hide();
    }
    const staticSplash = document.getElementById("chasoSplashOverlay");
    if (staticSplash) staticSplash.classList.add("hidden");

    clearLoginInputsAndOverlays();
    if (typeof global.showScreen === "function") {
      global.showScreen("login");
    } else {
      showScreen("login");
    }
    const loginSec = document.getElementById("login");
    if (loginSec) {
      document.querySelectorAll(".screen").forEach(function (s) { s.classList.remove("active"); });
      loginSec.classList.add("active");
    }
    if (document.body) {
      document.body.classList.add("login-active");
      document.body.classList.remove("register-active");
    }
    const drawerBtn = document.getElementById("drawerBtn");
    if (drawerBtn) drawerBtn.style.display = "none";
  }

  function resetIdleTimer() {
    state.lastActivityAt = Date.now();
    if (state.idleTimerId) {
      clearTimeout(state.idleTimerId);
      state.idleTimerId = null;
    }
    if (!hasActiveCustomerSession()) return;
    state.idleTimerId = setTimeout(function () {
      if (hasActiveCustomerSession() && Date.now() - state.lastActivityAt >= IDLE_LOCK_MS) {
        triggerIdleAutoLock();
      }
    }, IDLE_LOCK_MS);
  }

  function bindIdleActivityListeners() {
    if (state._idleBound) return;
    state._idleBound = true;
    ["pointerdown", "touchstart", "keydown", "scroll", "wheel", "mousemove"].forEach(function (evt) {
      document.addEventListener(evt, resetIdleTimer, { passive: true });
    });
    document.addEventListener("visibilitychange", function () {
      if (!document.hidden && hasActiveCustomerSession() && Date.now() - state.lastActivityAt >= IDLE_LOCK_MS) {
        triggerIdleAutoLock();
      } else {
        resetIdleTimer();
      }
    });
  }

  function generateCaptcha() {
    const chars = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789";
    let out = "";
    for (let i = 0; i < 4; i++) {
      out += chars.charAt(Math.floor(Math.random() * chars.length));
    }
    state.captchaCode = out;
    const el = document.getElementById("reset-captcha-code");
    if (el) el.textContent = out;
    return out;
  }

  function getShopState() {
    try {
      const raw = localStorage.getItem(STORAGE_KEYS.shopState);
      if (raw) return JSON.parse(raw);
    } catch (_) {}
    try {
      const legacyRaw = localStorage.getItem(STORAGE_KEYS.legacyShopCtrl);
      if (legacyRaw) {
        const c = JSON.parse(legacyRaw);
        return {
          isOpen: String(c.mode || "OPEN").toUpperCase() === "OPEN",
          openTime: c.openTime || "16:00",
          closeTime: c.closeTime || "19:00",
          pauseReason: c.leaveMsg || ""
        };
      }
    } catch (_) {}
    return { isOpen: true, openTime: "16:00", closeTime: "19:00", pauseReason: "" };
  }

  function saveShopState(nextState) {
    const merged = Object.assign({}, getShopState(), nextState || {});
    try { localStorage.setItem(STORAGE_KEYS.shopState, JSON.stringify(merged)); } catch (_) {}
    return merged;
  }

  function getSalesTarget() {
    try {
      const num = Number(localStorage.getItem(STORAGE_KEYS.salesTarget));
      return Number.isFinite(num) && num > 0 ? num : 5000;
    } catch (_) { return 5000; }
  }

  function setSalesTarget(val) {
    const num = Math.max(0, Number(val) || 0);
    try { localStorage.setItem(STORAGE_KEYS.salesTarget, String(num)); } catch (_) {}
    return num;
  }

  function getAlertConfig() {
    try {
      const raw = localStorage.getItem(STORAGE_KEYS.alertConfig);
      if (raw) return Object.assign({ enabled: true }, JSON.parse(raw));
    } catch (_) {}
    return { enabled: true };
  }

  function setAlertConfig(enabled) {
    const cfg = { enabled: Boolean(enabled) };
    try { localStorage.setItem(STORAGE_KEYS.alertConfig, JSON.stringify(cfg)); } catch (_) {}
    return cfg;
  }

  function playDingSound() {
    try {
      const AudioCtx = global.AudioContext || global.webkitAudioContext;
      if (!AudioCtx) return Promise.resolve();
      const ctx = new AudioCtx();
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = "sine";
      osc.frequency.setValueAtTime(1046.5, ctx.currentTime);
      gain.gain.setValueAtTime(0.001, ctx.currentTime);
      gain.gain.exponentialRampToValueAtTime(0.25, ctx.currentTime + 0.02);
      gain.gain.exponentialRampToValueAtTime(0.0001, ctx.currentTime + 0.65);
      osc.connect(gain);
      gain.connect(ctx.destination);
      osc.start();
      osc.stop(ctx.currentTime + 0.7);
      return new Promise(function (resolve) {
        setTimeout(function () { try { ctx.close(); } catch (_) {} resolve(); }, 720);
      });
    } catch (_) { return Promise.resolve(); }
  }

  function speakOrderVoice(text) {
    const phrase = String(text || tr("sellerAlert.voiceText", "You have a new order coming"));
    try {
      if (!("speechSynthesis" in global)) return Promise.resolve();
      global.speechSynthesis.cancel();
      const utter = new SpeechSynthesisUtterance(phrase);
      utter.lang = "en-US";
      return new Promise(function (resolve) {
        let done = false;
        const finish = function () { if (done) return; done = true; resolve(); };
        utter.onend = finish;
        utter.onerror = finish;
        global.speechSynthesis.speak(utter);
        setTimeout(finish, 3500);
      });
    } catch (_) { return Promise.resolve(); }
  }

  async function triggerNewOrderAlert() {
    const cfg = getAlertConfig();
    if (!cfg.enabled) return;
    await playDingSound();
    await speakOrderVoice(tr("sellerAlert.voiceText", "You have a new order coming"));
  }

  function loadSupportThreads() {
    try {
      const raw = localStorage.getItem(STORAGE_KEYS.supportThreads);
      if (raw) {
        const parsed = JSON.parse(raw);
        if (Array.isArray(parsed) && parsed.length) return parsed;
      }
    } catch (_) {}
    return [{
      id: "thread_default",
      customerLabel: "Customer Support",
      unread: 1,
      messages: [
        { sender: "customer", text: "Hello, need help with my momo order.", ts: Date.now() - 60000 },
        { sender: "auto", text: tr("supportInbox.autoReplyMsg", "Thanks for contacting Chaso Momos support."), ts: Date.now() - 59000 }
      ]
    }];
  }

  function saveSupportThreads(threads) {
    try { localStorage.setItem(STORAGE_KEYS.supportThreads, JSON.stringify(threads)); } catch (_) {}
  }

  function getUnreadInboxCount() {
    return loadSupportThreads().reduce(function (sum, tItem) { return sum + (Number(tItem.unread) || 0); }, 0);
  }

  function appendCustomerMessage(text, threadId) {
    const id = threadId || state.activeThreadId || "thread_default";
    const threads = loadSupportThreads();
    let thread = threads.find(function (item) { return item.id === id; });
    if (!thread) {
      thread = { id: id, customerLabel: "Customer Support", unread: 0, messages: [] };
      threads.unshift(thread);
    }
    thread.messages.push({ sender: "customer", text: String(text || ""), ts: Date.now() });
    thread.unread = (Number(thread.unread) || 0) + 1;
    thread.messages.push({ sender: "auto", text: tr("supportInbox.autoReplyMsg", "Thanks for contacting Chaso Momos support."), ts: Date.now() + 10 });
    saveSupportThreads(threads);
    renderSupportInbox();
    updateInboxBadge();
  }

  function appendSellerReply(text, threadId) {
    const clean = String(text || "").trim();
    if (!clean) return;
    const id = threadId || state.activeThreadId || "thread_default";
    const threads = loadSupportThreads();
    const thread = threads.find(function (item) { return item.id === id; });
    if (!thread) return;
    thread.messages.push({ sender: "seller", text: clean, ts: Date.now() });
    thread.unread = 0;
    saveSupportThreads(threads);
    renderSupportInbox();
    updateInboxBadge();
  }

  function answerQuickQuestion(questionText, yesNo) {
    const id = state.activeThreadId || "thread_default";
    const threads = loadSupportThreads();
    const thread = threads.find(function (item) { return item.id === id; });
    if (!thread) return;
    thread.messages.push({ sender: "auto", text: questionText + " -> " + yesNo, ts: Date.now() });
    saveSupportThreads(threads);
    renderSupportInbox();
  }

  function updateInboxBadge() {
    const badge = document.getElementById("seller-inbox-badge");
    if (badge) badge.textContent = "₹ " + getUnreadInboxCount();
  }

  function showScreen(screenName) {
    const target = PUBLIC_SCREENS.indexOf(screenName) >= 0 ? screenName : "login";
    if (target === "sellerApp" && (!global.ChasoCore || !global.ChasoCore.isSellerAuthenticated())) {
      state.currentScreen = "sellerLogin";
    } else {
      state.currentScreen = target;
    }

    document.querySelectorAll("[data-screen]").forEach(function (sec) {
      sec.style.display = sec.getAttribute("data-screen") === state.currentScreen ? "block" : "none";
    });

    if (state.currentScreen === "resetPin") {
      resetPinFlowState();
      generateCaptcha();
    }
    if (state.currentScreen === "sellerApp") {
      setSellerPage(state.sellerPage || "shopTiming");
      updateInboxBadge();
    }
    syncCustomerTrackVisibility();
    if (hasActiveCustomerSession()) resetIdleTimer();
  }

  function resetPinFlowState() {
    state.resetVerifiedPhone = "";
    state.resetChallengeMode = null;
    state.resetChallengePassed = false;

    const statusEl = document.getElementById("reset-phone-status");
    const nameEl = document.getElementById("reset-customer-name");
    const qWrap = document.getElementById("reset-question-text");
    const errEl = document.getElementById("reset-challenge-error");
    const qBox = document.getElementById("reset-question-box");
    const pinBox = document.getElementById("reset-oldpin-box");
    const qAns = document.getElementById("reset-question-answer");
    const oldPin = document.getElementById("reset-old-pin");
    const capInp = document.getElementById("reset-captcha-input");
    const newPin = document.getElementById("reset-new-pin");
    const confirmPin = document.getElementById("reset-confirm-new-pin");
    const newPinBtn = document.getElementById("reset-save-new-pin-btn");

    if (statusEl) statusEl.textContent = "";
    if (nameEl) nameEl.textContent = "";
    if (qWrap) qWrap.textContent = "";
    if (errEl) { errEl.textContent = ""; errEl.style.display = "none"; }
    if (qBox) qBox.classList.remove("disabled-mode");
    if (pinBox) pinBox.classList.remove("disabled-mode");
    if (capInp) capInp.value = "";
    if (qAns) { qAns.value = ""; qAns.disabled = false; }
    if (oldPin) { oldPin.value = ""; oldPin.disabled = false; }
    if (newPin) { newPin.value = ""; newPin.disabled = true; }
    if (confirmPin) { confirmPin.value = ""; confirmPin.disabled = true; }
    if (newPinBtn) newPinBtn.disabled = true;
  }

  function setResetMode(mode) {
    if (mode !== "question" && mode !== "old_pin") return;
    state.resetChallengeMode = mode;
    const qBox = document.getElementById("reset-question-box");
    const pinBox = document.getElementById("reset-oldpin-box");
    const qAns = document.getElementById("reset-question-answer");
    const oldPin = document.getElementById("reset-old-pin");

    if (mode === "question") {
      if (qBox) qBox.classList.remove("disabled-mode");
      if (pinBox) pinBox.classList.add("disabled-mode");
      if (qAns) qAns.disabled = false;
      if (oldPin) { oldPin.value = ""; oldPin.disabled = true; }
    } else {
      if (pinBox) pinBox.classList.remove("disabled-mode");
      if (qBox) qBox.classList.add("disabled-mode");
      if (oldPin) oldPin.disabled = false;
      if (qAns) { qAns.value = ""; qAns.disabled = true; }
    }
  }

  function cancelResetMode() { resetPinFlowState(); }

  function showResetError(message) {
    const errEl = document.getElementById("reset-challenge-error");
    if (!errEl) return;
    errEl.textContent = message;
    errEl.style.color = "#dc2626";
    errEl.style.display = "block";
  }

  async function handleResetVerifyPhone() {
    const input = document.getElementById("reset-phone-input");
    const badge = document.getElementById("reset-phone-status");
    const nameEl = document.getElementById("reset-customer-name");
    const qText = document.getElementById("reset-question-text");
    if (!global.ChasoCore || typeof global.ChasoCore.verifyCustomerForReset !== "function") {
      showResetError("Auth module not ready.");
      return;
    }
    const res = await global.ChasoCore.verifyCustomerForReset(input ? input.value : "");
    if (!res.found) {
      state.resetVerifiedPhone = "";
      if (badge) { badge.textContent = res.message || tr("numberNotRegisteredError", "Number Not Registered"); badge.style.color = "#dc2626"; }
      if (nameEl) nameEl.textContent = "";
      return;
    }
    state.resetVerifiedPhone = res.phone;
    if (badge) { badge.textContent = tr("registeredCustomerBadge", "Registered Customer"); badge.style.color = "#16a34a"; }
    if (nameEl) nameEl.textContent = res.name;
    const questions = global.ChasoI18n ? global.ChasoI18n.getSecurityQuestions() : [];
    if (qText) qText.textContent = questions[res.securityQuestionIndex] || questions[0] || "Security Question";
    if (!state.captchaCode) generateCaptcha();
  }

  function handleResetConfirmChallenge(mode) {
    const captchaInput = document.getElementById("reset-captcha-input");
    const enteredCaptcha = String(captchaInput ? captchaInput.value : "").trim().toUpperCase();
    if (!state.captchaCode) generateCaptcha();
    if (!enteredCaptcha || enteredCaptcha !== state.captchaCode) {
      showResetError(tr("wrongCaptchaError", "Wrong Captcha"));
      return;
    }
    if (!state.resetVerifiedPhone) {
      showResetError(tr("numberNotRegisteredError", "Number Not Registered"));
      return;
    }
    setResetMode(mode);
    const valEl = mode === "question"
      ? document.getElementById("reset-question-answer")
      : document.getElementById("reset-old-pin");
    const check = global.ChasoCore.verifyResetChallenge(state.resetVerifiedPhone, mode, valEl ? valEl.value : "");
    if (!check.ok) {
      state.resetChallengePassed = false;
      showResetError(check.message || (mode === "question" ? "Wrong Answer" : "Wrong PIN"));
      return;
    }
    state.resetChallengePassed = true;
    const errEl = document.getElementById("reset-challenge-error");
    if (errEl) { errEl.textContent = ""; errEl.style.display = "none"; }
    const newPin = document.getElementById("reset-new-pin");
    const confirmPin = document.getElementById("reset-confirm-new-pin");
    const newPinBtn = document.getElementById("reset-save-new-pin-btn");
    if (newPin) newPin.disabled = false;
    if (confirmPin) confirmPin.disabled = false;
    if (newPinBtn) newPinBtn.disabled = false;
  }

  function syncUpdatedCustomerPinLocal(phone, newPinValue) {
    const cleanPhone = String(phone || "").replace(/\D/g, "").slice(-10);
    if (!cleanPhone || !newPinValue) return;
    try {
      const users = JSON.parse(localStorage.getItem(STORAGE_KEYS.users) || "[]");
      if (Array.isArray(users)) {
        const idx = users.findIndex(function (u) {
          return String((u && u.phone) || "").replace(/\D/g, "").slice(-10) === cleanPhone;
        });
        if (idx >= 0) {
          users[idx].pin = String(newPinValue);
          users[idx].updatedAt = new Date().toISOString();
          localStorage.setItem(STORAGE_KEYS.users, JSON.stringify(users));
          if (typeof global.syncUserToCloud === "function") global.syncUserToCloud(users[idx]).catch(function () {});
        }
      }
    } catch (_) {}
  }

  async function handleSaveNewPin() {
    if (!state.resetChallengePassed || !state.resetVerifiedPhone) {
      showResetError("Please verify your challenge before setting a new PIN.");
      return false;
    }
    const newPin = document.getElementById("reset-new-pin");
    const confirmPin = document.getElementById("reset-confirm-new-pin");
    const rawNewPin = String(newPin ? newPin.value : "").trim();
    const rawConfirmPin = String(confirmPin ? confirmPin.value : "").trim();
    const res = await global.ChasoCore.applyNewCustomerPin(state.resetVerifiedPhone, rawNewPin, rawConfirmPin);
    if (!res.ok) {
      showResetError(res.message);
      return false;
    }
    syncUpdatedCustomerPinLocal(state.resetVerifiedPhone, rawNewPin);
    clearLoginInputsAndOverlays();
    alert(res.message || tr("resetSuccessMsg", "PIN updated successfully."));
    showScreen("login");
    return true;
  }

  function openSellerDrawer(open) {
    const drawer = document.getElementById("seller-side-drawer");
    const backdrop = document.getElementById("seller-drawer-backdrop");
    const shouldOpen = open !== false;
    if (shouldOpen && (!global.ChasoCore || !global.ChasoCore.isSellerAuthenticated())) {
      showScreen("sellerLogin");
      return;
    }
    if (shouldOpen) renderSellerRowList();
    if (drawer) drawer.classList.toggle("open", shouldOpen);
    if (backdrop) backdrop.style.display = shouldOpen ? "block" : "none";
  }

  function setSellerPage(pageKey) {
    if (pageKey === "logout") { handleSellerLogout(); return; }
    state.sellerPage = pageKey;
    openSellerDrawer(false);
    document.querySelectorAll("[data-seller-page]").forEach(function (panel) {
      panel.style.display = panel.getAttribute("data-seller-page") === pageKey ? "block" : "none";
    });
    document.querySelectorAll("[data-seller-row]").forEach(function (row) {
      row.classList.toggle("active", row.getAttribute("data-seller-row") === pageKey);
    });
    const activeRow = SELLER_ROW_ORDER.find(function (r) { return r.key === pageKey; });
    const titleEl = document.getElementById("seller-active-page-title");
    if (titleEl && activeRow) titleEl.textContent = tr(activeRow.labelKey, activeRow.fallback);
    if (pageKey === "incomeSummary") renderIncomeSummary();
    if (pageKey === "supportInbox") renderSupportInbox();
    if (pageKey === "profileEdit") renderSellerProfileForm();
  }

  function handleSellerLogout() {
    if (global.ChasoCore && typeof global.ChasoCore.logoutSeller === "function") global.ChasoCore.logoutSeller();
    openSellerDrawer(false);
    showScreen("sellerLogin");
  }

  function getMergedTodayOrders() {
    const startOfDay = new Date();
    startOfDay.setHours(0, 0, 0, 0);
    const startMs = startOfDay.getTime();
    const map = new Map();
    [STORAGE_KEYS.legacyOrders, STORAGE_KEYS.v107Orders].forEach(function (key) {
      try {
        const list = JSON.parse(localStorage.getItem(key) || "[]");
        if (Array.isArray(list)) {
          list.forEach(function (o) {
            if (!o || !o.id) return;
            const ts = typeof o.createdAt === "number" ? o.createdAt : Date.parse(o.createdAt || "") || 0;
            if (ts >= startMs && String(o.status || "").toUpperCase() !== "CANCELLED") {
              map.set(String(o.id), Object.assign({}, map.get(String(o.id)) || {}, o, { _ts: ts }));
            }
          });
        }
      } catch (_) {}
    });
    return Array.from(map.values());
  }

  function renderIncomeSummary() {
    let summary = { todayOrders: 0, totalSales: 0 };
    if (global.ChasoCheckout && typeof global.ChasoCheckout.getTodaySummary === "function") {
      summary = global.ChasoCheckout.getTodaySummary();
    }
    const merged = getMergedTodayOrders();
    if (merged.length > 0) {
      summary = {
        todayOrders: merged.length,
        totalSales: merged.reduce(function (s, o) { return s + (Number(o.total) || 0); }, 0)
      };
    }
    const target = getSalesTarget();
    const remaining = Math.max(0, target - summary.totalSales);
    const ordersEl = document.getElementById("income-today-orders");
    const targetEl = document.getElementById("income-target-sales");
    const totalEl = document.getElementById("income-total-sales");
    const remEl = document.getElementById("income-remaining-target");
    if (ordersEl) ordersEl.textContent = String(summary.todayOrders);
    if (targetEl) targetEl.textContent = "₹" + target;
    if (totalEl) totalEl.textContent = "₹" + summary.totalSales;
    if (remEl) remEl.textContent = "₹" + remaining;
  }

  function renderSupportInbox() {
    const container = document.getElementById("seller-inbox-messages");
    if (!container) return;
    const threads = loadSupportThreads();
    const thread = threads.find(function (tItem) { return tItem.id === state.activeThreadId; }) || threads[0];
    if (!thread) return;
    container.innerHTML = "";
    thread.messages.forEach(function (msg) {
      const bubble = document.createElement("div");
      bubble.className = "inbox-msg inbox-msg-" + msg.sender;
      bubble.textContent = "[" + msg.sender.toUpperCase() + "] " + msg.text;
      container.appendChild(bubble);
    });
  }

  function renderSellerProfileForm() {
    const profile = global.ChasoCore.getSellerProfile();
    const nameEl = document.getElementById("seller-profile-name");
    const phoneEl = document.getElementById("seller-profile-phone");
    const altEl = document.getElementById("seller-profile-alt-phone");
    const extraList = document.getElementById("seller-extra-numbers-list");
    const qSelect = document.getElementById("seller-security-question");
    if (nameEl) nameEl.value = profile.name || "";
    if (phoneEl) phoneEl.value = profile.phone || "";
    if (altEl) altEl.value = (profile.alternateNumbers && profile.alternateNumbers[0]) || "";
    if (qSelect && global.ChasoI18n) {
      const questions = global.ChasoI18n.getSecurityQuestions();
      qSelect.innerHTML = "";
      questions.forEach(function (q, idx) {
        const opt = document.createElement("option");
        opt.value = String(idx);
        opt.textContent = q;
        if (idx === Number(profile.securityQuestionIndex || 0)) opt.selected = true;
        qSelect.appendChild(opt);
      });
    }
    if (extraList) {
      extraList.innerHTML = "";
      (profile.alternateNumbers || []).slice(1).forEach(function (num) {
        const row = document.createElement("div");
        row.className = "extra-number-chip";
        row.textContent = num;
        extraList.appendChild(row);
      });
    }
  }

  function addSellerExtraNumber() {
    const list = document.getElementById("seller-extra-numbers-list");
    if (!list) return;
    const input = document.createElement("input");
    input.type = "tel";
    input.placeholder = "Extra phone number";
    input.className = "seller-extra-number-input";
    list.appendChild(input);
  }

  function saveSellerProfileAndSecurity() {
    const profile = global.ChasoCore.getSellerProfile();
    const nameEl = document.getElementById("seller-profile-name");
    const phoneEl = document.getElementById("seller-profile-phone");
    const altEl = document.getElementById("seller-profile-alt-phone");
    const qSelect = document.getElementById("seller-security-question");
    const ansInput = document.getElementById("seller-security-answer");
    const newPassInput = document.getElementById("seller-new-password");
    const confirmPassInput = document.getElementById("seller-confirm-password");
    const ans = String(ansInput ? ansInput.value : "").trim().toLowerCase();
    const newPass = String(newPassInput ? newPassInput.value : "");
    const confirmPass = String(confirmPassInput ? confirmPassInput.value : "");
    if (!ans) { alert("Please select a security question and provide an answer."); return; }
    if (newPass || confirmPass) {
      if (newPass.length < 4 || newPass !== confirmPass) {
        alert("New Password and Confirm Password must match (minimum 4 characters).");
        return;
      }
      profile.passwordHash = global.ChasoCore.simpleHash("seller:" + newPass);
    }
    const nums = [];
    const primaryAlt = String(altEl ? altEl.value : "").trim();
    if (primaryAlt) nums.push(primaryAlt);
    document.querySelectorAll(".seller-extra-number-input").forEach(function (inp) {
      const v = String(inp.value || "").trim();
      if (v) nums.push(v);
    });
    document.querySelectorAll("#seller-extra-numbers-list .extra-number-chip").forEach(function (chip) {
      const v = String(chip.textContent || "").trim();
      if (v && nums.indexOf(v) < 0) nums.push(v);
    });
    profile.name = String(nameEl ? nameEl.value : profile.name || "").trim();
    profile.phone = global.ChasoCore.normalizePhone(phoneEl ? phoneEl.value : profile.phone || "");
    profile.alternateNumbers = nums;
    profile.securityQuestionIndex = Number(qSelect ? qSelect.value : 0);
    profile.securityAnswerHash = global.ChasoCore.simpleHash("seller_sec:" + profile.securityQuestionIndex + ":" + ans);
    global.ChasoCore.saveSellerProfile(profile);
    alert("Seller profile & security updated.");
    renderSellerProfileForm();
  }

  function renderSellerRowList() {
    const container = document.getElementById("seller-drawer-rows");
    if (!container) return;
    container.innerHTML = "";
    SELLER_ROW_ORDER.forEach(function (item) {
      const btn = document.createElement("button");
      btn.type = "button";
      btn.className = "seller-drawer-row";
      btn.setAttribute("data-seller-row", item.key);
      if (state.sellerPage === item.key) btn.classList.add("active");
      btn.textContent = tr(item.labelKey, item.fallback);
      btn.onclick = function () { setSellerPage(item.key); };
      container.appendChild(btn);
    });
  }

  function initShell() {
    bindIdleActivityListeners();
    syncCustomerTrackVisibility();
    renderSellerRowList();
    updateInboxBadge();
    renderIncomeSummary();
    renderSupportInbox();
    const isSellerPage = Boolean(document.querySelector('[data-screen="sellerLogin"]'));
    if (global.ChasoSplash && typeof global.ChasoSplash.init === "function") {
      global.ChasoSplash.init({
        onGetStarted: function () {
          if (isSellerPage) {
            if (global.ChasoCore && global.ChasoCore.isSellerAuthenticated()) {
              showScreen("sellerApp");
              setSellerPage("shopTiming");
            } else {
              showScreen("sellerLogin");
            }
          } else {
            showScreen("login");
          }
        }
      });
    }
    if (hasActiveCustomerSession()) resetIdleTimer();
  }

  global.ChasoShell = {
    version: "v115-unified",
    idleLockMs: IDLE_LOCK_MS,
    init: initShell,
    showScreen: showScreen,
    resetPinFlowState: resetPinFlowState,
    resetIdleTimer: resetIdleTimer,
    triggerIdleAutoLock: triggerIdleAutoLock,
    clearLoginInputsAndOverlays: clearLoginInputsAndOverlays,
    syncCustomerTrackVisibility: syncCustomerTrackVisibility,
    generateCaptcha: generateCaptcha,
    setResetMode: setResetMode,
    cancelResetMode: cancelResetMode,
    handleResetVerifyPhone: handleResetVerifyPhone,
    handleResetConfirmChallenge: handleResetConfirmChallenge,
    handleSaveNewPin: handleSaveNewPin,
    openSellerDrawer: openSellerDrawer,
    setSellerPage: setSellerPage,
    handleSellerLogout: handleSellerLogout,
    getShopState: getShopState,
    saveShopState: saveShopState,
    getSalesTarget: getSalesTarget,
    setSalesTarget: setSalesTarget,
    getAlertConfig: getAlertConfig,
    setAlertConfig: setAlertConfig,
    playDingSound: playDingSound,
    speakOrderVoice: speakOrderVoice,
    triggerNewOrderAlert: triggerNewOrderAlert,
    appendCustomerMessage: appendCustomerMessage,
    appendSellerReply: appendSellerReply,
    answerQuickQuestion: answerQuickQuestion,
    addSellerExtraNumber: addSellerExtraNumber,
    saveSellerProfileAndSecurity: saveSellerProfileAndSecurity
  };
})(window);
