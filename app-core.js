// Chaso Momos - Core Auth, Duplicate Guard, Security & Session Module
// Version: v108-unified

(function (global) {
  "use strict";

  const STORAGE_KEYS = {
    users: "chaso_users_v108",
    legacyUsers: "chaso_users_v1",
    customerSession: "chaso_customer_session_v108",
    legacySession: "chaso_session_v1",
    sellerSession: "chaso_seller_session_v108",
    legacySellerUnlock: "chaso_seller_unlocked_v1",
    sellerProfile: "chaso_seller_profile_v108",
    attemptTracker: "chaso_auth_attempts_v108"
  };

  const MAX_FAILED_ATTEMPTS = 5;
  const LOCK_DURATION_MS = 2 * 60 * 1000;

  let memorySellerAuth = false;

  function normalizePhone(phone) {
    const digits = String(phone || "").replace(/\D/g, "");
    if (digits.length > 10 && digits.startsWith("91")) return digits.slice(-10);
    return digits.slice(-10);
  }

  function normalizeText(val) {
    return String(val || "").trim().toLowerCase();
  }

  function simpleHash(input) {
    const str = String(input || "");
    let hash = 2166136261;
    for (let i = 0; i < str.length; i++) {
      hash ^= str.charCodeAt(i);
      hash = Math.imul(hash, 16777619);
    }
    return (hash >>> 0).toString(16);
  }

  function readArray(key) {
    try {
      const raw = localStorage.getItem(key);
      const parsed = raw ? JSON.parse(raw) : [];
      return Array.isArray(parsed) ? parsed : [];
    } catch (_) {
      return [];
    }
  }

  function loadUsers() {
    const v108Users = readArray(STORAGE_KEYS.users);
    const v1Users = readArray(STORAGE_KEYS.legacyUsers);
    const mergedMap = new Map();

    v1Users.forEach(function (u) {
      const p = normalizePhone(u && u.phone);
      if (p.length === 10) {
        mergedMap.set(p, Object.assign({ phone: p }, u));
      }
    });

    v108Users.forEach(function (u) {
      const p = normalizePhone(u && u.phone);
      if (p.length === 10) {
        const prev = mergedMap.get(p) || {};
        mergedMap.set(p, Object.assign({}, prev, u, { phone: p }));
      }
    });

    return Array.from(mergedMap.values());
  }

  function saveUsers(users) {
    const list = Array.isArray(users) ? users : [];
    try {
      localStorage.setItem(STORAGE_KEYS.users, JSON.stringify(list));
    } catch (_) {}
    try {
      const existingV1 = readArray(STORAGE_KEYS.legacyUsers);
      const byPhone = new Map();
      existingV1.forEach(function (u) {
        const p = normalizePhone(u && u.phone);
        if (p.length === 10) byPhone.set(p, u);
      });
      list.forEach(function (u) {
        const p = normalizePhone(u && u.phone);
        if (p.length === 10) {
          const prev = byPhone.get(p) || {};
          const merged = Object.assign({}, prev, u, { phone: p });
          if (u && Object.prototype.hasOwnProperty.call(u, "pin")) {
            merged.pin = u.pin;
          }
          byPhone.set(p, merged);
        }
      });
      localStorage.setItem(STORAGE_KEYS.legacyUsers, JSON.stringify(Array.from(byPhone.values())));
    } catch (_) {}
  }

  function getFirestoreDb() {
    if (global.CHASO_DB && typeof global.CHASO_DB.collection === "function") {
      return global.CHASO_DB;
    }
    if (global.firebase && typeof global.firebase.firestore === "function") {
      try {
        return global.firebase.firestore();
      } catch (_) {
        return null;
      }
    }
    return null;
  }

  async function findUserInCloud(phone) {
    const normalized = normalizePhone(phone);
    if (normalized.length !== 10) return null;

    if (typeof global.fetchUserFromCloud === "function") {
      try {
        const u = await global.fetchUserFromCloud(normalized);
        if (u && u.phone) return Object.assign({ phone: normalized }, u);
      } catch (_) {}
    }

    const db = getFirestoreDb();
    if (!db) return null;
    try {
      const docRef = db.collection("users").doc(normalized);
      const snap = await docRef.get();
      if (snap && snap.exists) {
        return Object.assign({ phone: normalized }, snap.data() || {});
      }
    } catch (_) {}
    return null;
  }

  async function syncUserToCloud(userRecord) {
    const normalized = normalizePhone(userRecord && userRecord.phone);
    if (normalized.length !== 10) return false;

    if (typeof global.syncUserToCloud === "function") {
      try {
        await global.syncUserToCloud(Object.assign({}, userRecord, { phone: normalized }));
      } catch (_) {}
    }

    const db = getFirestoreDb();
    if (!db) return false;
    try {
      await db.collection("users").doc(normalized).set(userRecord, { merge: true });
      return true;
    } catch (_) {
      return false;
    }
  }

  function findLocalUser(phone) {
    const normalized = normalizePhone(phone);
    if (normalized.length !== 10) return null;
    const users = loadUsers();
    return users.find(function (u) {
      return normalizePhone(u.phone) === normalized;
    }) || null;
  }

  function hasSecurityQuestion(user) {
    if (!user) return false;
    return typeof user.securityQuestionIndex === "number" &&
      user.securityQuestionIndex >= 0 &&
      Boolean(user.securityAnswerHash);
  }

  function getAttemptState(key) {
    const bucket = "attempt_" + String(key || "global");
    try {
      const raw = localStorage.getItem(STORAGE_KEYS.attemptTracker);
      const map = raw ? JSON.parse(raw) : {};
      const entry = map[bucket] || { count: 0, lockedUntil: 0 };
      if (entry.lockedUntil && Date.now() >= entry.lockedUntil) {
        entry.count = 0;
        entry.lockedUntil = 0;
      }
      return entry;
    } catch (_) {
      return { count: 0, lockedUntil: 0 };
    }
  }

  function recordFailedAttempt(key) {
    const bucket = "attempt_" + String(key || "global");
    try {
      const raw = localStorage.getItem(STORAGE_KEYS.attemptTracker);
      const map = raw ? JSON.parse(raw) : {};
      const cur = map[bucket] || { count: 0, lockedUntil: 0 };
      if (cur.lockedUntil && Date.now() >= cur.lockedUntil) {
        cur.count = 0;
        cur.lockedUntil = 0;
      }
      cur.count += 1;
      if (cur.count >= MAX_FAILED_ATTEMPTS) {
        cur.lockedUntil = Date.now() + LOCK_DURATION_MS;
      }
      map[bucket] = cur;
      localStorage.setItem(STORAGE_KEYS.attemptTracker, JSON.stringify(map));
      return cur;
    } catch (_) {
      return { count: 1, lockedUntil: 0 };
    }
  }

  function clearAttemptState(key) {
    const bucket = "attempt_" + String(key || "global");
    try {
      const raw = localStorage.getItem(STORAGE_KEYS.attemptTracker);
      const map = raw ? JSON.parse(raw) : {};
      delete map[bucket];
      localStorage.setItem(STORAGE_KEYS.attemptTracker, JSON.stringify(map));
    } catch (_) {}
  }

  function isLocked(key) {
    const state = getAttemptState(key);
    if (state.lockedUntil && Date.now() < state.lockedUntil) {
      return {
        locked: true,
        remainingSeconds: Math.ceil((state.lockedUntil - Date.now()) / 1000)
      };
    }
    return { locked: false, remainingSeconds: 0 };
  }

  async function inspectRegistrationPhone(phone) {
    const normalized = normalizePhone(phone);
    if (normalized.length !== 10) {
      return { status: "invalid", user: null, missingSecurityQuestion: false };
    }
    const localUser = findLocalUser(normalized);
    const cloudUser = await findUserInCloud(normalized);
    const existing = cloudUser || localUser;
    if (!existing) return { status: "new", user: null, missingSecurityQuestion: false };
    if (!hasSecurityQuestion(existing)) {
      return { status: "missing_security_question", user: existing, missingSecurityQuestion: true };
    }
    return { status: "already_exists", user: existing, missingSecurityQuestion: false };
  }

  async function registerCustomer(payload) {
    const data = payload || {};
    const phone = normalizePhone(data.phone);
    if (phone.length !== 10) {
      return { ok: false, code: "INVALID_PHONE", message: "Please enter a valid 10-digit phone number." };
    }

    const inspection = await inspectRegistrationPhone(phone);

    if (inspection.status === "missing_security_question") {
      const qIdx = Number(data.securityQuestionIndex);
      const ans = normalizeText(data.securityAnswer);
      if (!Number.isInteger(qIdx) || qIdx < 0 || qIdx > 4 || !ans) {
        return {
          ok: false,
          code: "MISSING_QUESTION_INPUT",
          mode: "missing_security_question",
          message: "Please select a security question and enter your answer to lock it."
        };
      }
      const users = loadUsers();
      const idx = users.findIndex(function (u) { return normalizePhone(u.phone) === phone; });
      const updatedUser = Object.assign({}, inspection.user || { phone: phone }, {
        phone: phone,
        securityQuestionIndex: qIdx,
        securityAnswerHash: simpleHash(phone + ":" + qIdx + ":" + ans),
        securityLockedAt: Date.now()
      });
      if (idx >= 0) users[idx] = updatedUser;
      else users.push(updatedUser);
      saveUsers(users);
      await syncUserToCloud(updatedUser);
      setCustomerSession(updatedUser);
      return { ok: true, code: "SECURITY_QUESTION_LOCKED", user: updatedUser };
    }

    if (inspection.status === "already_exists") {
      return {
        ok: false,
        code: "ALREADY_EXISTS",
        message: global.ChasoI18n
          ? global.ChasoI18n.t("alreadyExistsMsg")
          : "Already Exists / Already a User. Please go to the Login Page."
      };
    }

    const name = String(data.name || "").trim();
    const doorNo = String(data.doorNo || "").trim();
    const street = String(data.street || "").trim();
    const area = String(data.area || "").trim();
    const district = String(data.district || "").trim();
    const pincode = String(data.pincode || "").replace(/\D/g, "");
    const pin = String(data.pin || "").replace(/\D/g, "");
    const confirmPin = String(data.confirmPin || "").replace(/\D/g, "");
    const qIdx = Number(data.securityQuestionIndex);
    const ans = normalizeText(data.securityAnswer);

    if (!name || !doorNo || !street || !area || !district || pincode.length !== 6) {
      return { ok: false, code: "INVALID_ADDRESS", message: "Please complete all address fields including 6-digit pincode." };
    }
    if (pin.length < 4 || pin !== confirmPin) {
      return { ok: false, code: "INVALID_PIN", message: "Please enter and confirm a matching 4-digit PIN." };
    }
    if (!Number.isInteger(qIdx) || qIdx < 0 || qIdx > 4 || !ans) {
      return { ok: false, code: "INVALID_SECURITY", message: "Please select a security question and provide an answer." };
    }

    const legacyAddr = {
      type: "Home",
      house: doorNo,
      street: street,
      area: area,
      district: district,
      pincode: pincode
    };

    const newUser = {
      phone: phone,
      name: name,
      pin: pin,
      address: { doorNo: doorNo, street: street, area: area, district: district, pincode: pincode },
      addresses: [legacyAddr],
      pinHash: simpleHash(phone + ":pin:" + pin),
      securityQuestionIndex: qIdx,
      securityAnswerHash: simpleHash(phone + ":" + qIdx + ":" + ans),
      securityLockedAt: Date.now(),
      createdAt: Date.now()
    };

    const users = loadUsers();
    users.push(newUser);
    saveUsers(users);
    await syncUserToCloud(newUser);
    setCustomerSession(newUser);
    return { ok: true, code: "REGISTERED", user: newUser };
  }

  function loginCustomer(phone, pin) {
    const normalized = normalizePhone(phone);
    const cleanPin = String(pin || "").replace(/\D/g, "");
    if (normalized.length !== 10 || cleanPin.length < 4) {
      return { ok: false, code: "INVALID_INPUT", message: "Enter valid 10-digit phone and 4-digit PIN." };
    }
    const lockInfo = isLocked("cust_login_" + normalized);
    if (lockInfo.locked) {
      return { ok: false, code: "LOCKED", message: "Too many failed attempts. Try again in " + lockInfo.remainingSeconds + "s." };
    }
    const user = findLocalUser(normalized);
    if (!user) {
      recordFailedAttempt("cust_login_" + normalized);
      return { ok: false, code: "NOT_REGISTERED", message: "Number Not Registered." };
    }
    const hashMatches = Boolean(user.pinHash) && user.pinHash === simpleHash(normalized + ":pin:" + cleanPin);
    const legacyMatches = !user.pinHash && String(user.pin || "") === cleanPin;
    if (!hashMatches && !legacyMatches) {
      recordFailedAttempt("cust_login_" + normalized);
      return { ok: false, code: "WRONG_PIN", message: "Wrong PIN." };
    }
    clearAttemptState("cust_login_" + normalized);
    setCustomerSession(user);
    return { ok: true, user: user };
  }

  async function verifyCustomerForReset(phone) {
    const normalized = normalizePhone(phone);
    if (normalized.length !== 10) {
      return { found: false, code: "INVALID_PHONE", message: "Enter a valid 10-digit phone number." };
    }
    const cloudUser = await findUserInCloud(normalized);
    const user = cloudUser || findLocalUser(normalized);
    if (!user) {
      return {
        found: false,
        code: "NOT_REGISTERED",
        message: global.ChasoI18n ? global.ChasoI18n.t("numberNotRegisteredError") : "Number Not Registered"
      };
    }
    return {
      found: true,
      phone: normalized,
      name: user.name || "Customer",
      hasSecurityQuestion: hasSecurityQuestion(user),
      securityQuestionIndex: typeof user.securityQuestionIndex === "number" ? user.securityQuestionIndex : 0,
      user: user
    };
  }

  function verifyResetChallenge(phone, mode, value) {
    const normalized = normalizePhone(phone);
    const lockInfo = isLocked("reset_" + normalized);
    if (lockInfo.locked) {
      return { ok: false, code: "LOCKED", message: "Too many failed attempts. Try again in " + lockInfo.remainingSeconds + "s." };
    }
    const user = findLocalUser(normalized);
    if (!user) return { ok: false, code: "NOT_REGISTERED", message: "Number Not Registered" };

    if (mode === "question") {
      const qIdx = Number(user.securityQuestionIndex);
      const givenHash = simpleHash(normalized + ":" + qIdx + ":" + normalizeText(value));
      if (user.securityAnswerHash && givenHash === user.securityAnswerHash) {
        clearAttemptState("reset_" + normalized);
        return { ok: true, code: "QUESTION_OK" };
      }
      recordFailedAttempt("reset_" + normalized);
      return { ok: false, code: "WRONG_ANSWER", message: "Wrong Answer" };
    }

    if (mode === "old_pin") {
      const cleanOld = String(value || "").replace(/\D/g, "");
      const givenHash = simpleHash(normalized + ":pin:" + cleanOld);
      const okHash = Boolean(user.pinHash) && givenHash === user.pinHash;
      const okLegacy = !user.pinHash && String(user.pin || "") === cleanOld;
      if (okHash || okLegacy) {
        clearAttemptState("reset_" + normalized);
        return { ok: true, code: "OLD_PIN_OK" };
      }
      recordFailedAttempt("reset_" + normalized);
      return { ok: false, code: "WRONG_PIN", message: "Wrong PIN" };
    }

    return { ok: false, code: "INVALID_MODE", message: "Invalid verification mode." };
  }

  async function applyNewCustomerPin(phone, newPin, confirmPin) {
    const normalized = normalizePhone(phone);
    const pin = String(newPin || "").replace(/\D/g, "");
    const confirm = String(confirmPin || "").replace(/\D/g, "");
    if (pin.length < 4 || pin !== confirm) {
      return { ok: false, code: "PIN_MISMATCH", message: "New PIN and Confirm New PIN must match (4 digits)." };
    }
    const users = loadUsers();
    const idx = users.findIndex(function (u) { return normalizePhone(u.phone) === normalized; });
    if (idx < 0) return { ok: false, code: "NOT_REGISTERED", message: "Number Not Registered" };

    users[idx].pin = pin;
    users[idx].pinHash = simpleHash(normalized + ":pin:" + pin);
    users[idx].pinUpdatedAt = Date.now();
    clearAttemptState("cust_login_" + normalized);
    saveUsers(users);
    await syncUserToCloud(users[idx]);
    return { ok: true, code: "PIN_UPDATED", message: "PIN updated successfully." };
  }

  function setCustomerSession(user) {
    const normalized = normalizePhone(user && user.phone);
    try {
      sessionStorage.setItem(
        STORAGE_KEYS.customerSession,
        JSON.stringify({ phone: normalized, name: (user && user.name) || "Customer", loggedInAt: Date.now() })
      );
    } catch (_) {}
    try {
      localStorage.setItem(STORAGE_KEYS.legacySession, normalized);
    } catch (_) {}
  }

  function getCustomerSession() {
    try {
      const raw = sessionStorage.getItem(STORAGE_KEYS.customerSession);
      if (raw) return JSON.parse(raw);
    } catch (_) {}
    try {
      const legacy = normalizePhone(localStorage.getItem(STORAGE_KEYS.legacySession));
      if (legacy) return { phone: legacy, name: "Customer", loggedInAt: 0 };
    } catch (_) {}
    return null;
  }

  function clearCustomerSession() {
    try {
      sessionStorage.removeItem(STORAGE_KEYS.customerSession);
    } catch (_) {}
    try {
      localStorage.removeItem(STORAGE_KEYS.legacySession);
    } catch (_) {}
  }

  function getSellerProfile() {
    try {
      const raw = localStorage.getItem(STORAGE_KEYS.sellerProfile);
      if (raw) return JSON.parse(raw);
    } catch (_) {}
    const cfgPin = (global.CHASO_CONFIG && global.CHASO_CONFIG.sellerPin) || "7237";
    return {
      name: "Chaso Momos Seller",
      phone: "6381528154",
      alternateNumbers: [],
      avatarUrl: "",
      passwordHash: simpleHash("seller:" + cfgPin),
      securityQuestionIndex: 0,
      securityAnswerHash: ""
    };
  }

  function saveSellerProfile(profile) {
    try {
      localStorage.setItem(STORAGE_KEYS.sellerProfile, JSON.stringify(profile));
    } catch (_) {}
  }

  function writeSellerAuthFlag(authed) {
    memorySellerAuth = Boolean(authed);
    const payload = authed
      ? JSON.stringify({ authenticated: true, loggedInAt: Date.now() })
      : "";
    try {
      if (authed) sessionStorage.setItem(STORAGE_KEYS.sellerSession, payload);
      else sessionStorage.removeItem(STORAGE_KEYS.sellerSession);
    } catch (_) {}
    try {
      if (authed) localStorage.setItem(STORAGE_KEYS.sellerSession, payload);
      else localStorage.removeItem(STORAGE_KEYS.sellerSession);
    } catch (_) {}
    try {
      if (authed) localStorage.setItem(STORAGE_KEYS.legacySellerUnlock, "1");
      else localStorage.removeItem(STORAGE_KEYS.legacySellerUnlock);
    } catch (_) {}
  }

  function verifySellerPassword(password) {
    const lockInfo = isLocked("seller_login");
    if (lockInfo.locked) {
      return {
        ok: false,
        code: "LOCKED",
        message: "Too many failed attempts. Try again in " + lockInfo.remainingSeconds + "s."
      };
    }
    const profile = getSellerProfile();
    const entered = String(password || "").trim();
    const cfgPin = String((global.CHASO_CONFIG && global.CHASO_CONFIG.sellerPin) || "7237");
    const givenHash = simpleHash("seller:" + entered);
    const expectedHash = profile.passwordHash || simpleHash("seller:" + cfgPin);
    if (givenHash === expectedHash || entered === cfgPin) {
      clearAttemptState("seller_login");
      writeSellerAuthFlag(true);
      return { ok: true };
    }
    recordFailedAttempt("seller_login");
    return { ok: false, code: "WRONG_PASSWORD", message: "Wrong password." };
  }

  function isSellerAuthenticated() {
    if (memorySellerAuth) return true;
    try {
      const rawSession = sessionStorage.getItem(STORAGE_KEYS.sellerSession);
      if (rawSession && JSON.parse(rawSession).authenticated) return true;
    } catch (_) {}
    try {
      const rawLocal = localStorage.getItem(STORAGE_KEYS.sellerSession);
      if (rawLocal && JSON.parse(rawLocal).authenticated) return true;
    } catch (_) {}
    try {
      if (localStorage.getItem(STORAGE_KEYS.legacySellerUnlock) === "1") return true;
    } catch (_) {}
    return false;
  }

  function logoutSeller() {
    writeSellerAuthFlag(false);
  }

  global.ChasoCore = {
    version: "v108-unified",
    normalizePhone: normalizePhone,
    simpleHash: simpleHash,
    loadUsers: loadUsers,
    saveUsers: saveUsers,
    inspectRegistrationPhone: inspectRegistrationPhone,
    registerCustomer: registerCustomer,
    loginCustomer: loginCustomer,
    verifyCustomerForReset: verifyCustomerForReset,
    verifyResetChallenge: verifyResetChallenge,
    applyNewCustomerPin: applyNewCustomerPin,
    setCustomerSession: setCustomerSession,
    getCustomerSession: getCustomerSession,
    clearCustomerSession: clearCustomerSession,
    getSellerProfile: getSellerProfile,
    saveSellerProfile: saveSellerProfile,
    verifySellerPassword: verifySellerPassword,
    isSellerAuthenticated: isSellerAuthenticated,
    logoutSeller: logoutSeller,
    isLocked: isLocked
  };
})(window);
