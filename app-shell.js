let draftProfilePhoto = "";
let verifiedResetUser = null;

function openHelpModal() {
  document.getElementById("helpModalBackdrop")?.classList.add("open");
}

function closeHelpModal(ev) {
  if (ev && ev.target && ev.target.id !== "helpModalBackdrop") return;
  document.getElementById("helpModalBackdrop")?.classList.remove("open");
}

function refreshResetCaptcha() {
  const code = String(Math.floor(1000 + Math.random() * 9000));
  const el = document.getElementById("resetCaptchaCode");
  if (el) el.textContent = code;
  const inp = document.getElementById("resetCaptchaInput");
  if (inp) inp.value = "";
  checkResetUnlock();
}

function openResetPinScreen() {
  closeHelpModal();
  verifiedResetUser = null;
  const st = document.getElementById("resetPhoneStatus");
  if (st) st.textContent = "";
  const secBox = document.getElementById("resetSecBox");
  if (secBox) secBox.style.display = "none";
  const ans = document.getElementById("resetSecAnswer");
  if (ans) ans.value = "";
  const fields = document.getElementById("resetPinFields");
  if (fields) {
    fields.style.opacity = "0.55";
    fields.style.pointerEvents = "none";
  }
  refreshResetCaptcha();

  document.querySelectorAll(".screen").forEach((s) => s.classList.remove("active"));
  document.getElementById("resetPin")?.classList.add("active");

  const drawerBtn = document.getElementById("drawerBtn");
  const profileBtn = document.getElementById("headerProfileBtn");
  if (drawerBtn) drawerBtn.style.display = "none";
  if (profileBtn) profileBtn.style.display = "none";
}

function verifyResetCustomer() {
  const dict = (window.CHASO_I18N && (window.CHASO_I18N[currentLang] || window.CHASO_I18N.en)) || {};
  const phone = normalizePhone(document.getElementById("resetPhone")?.value || "");
  const statusEl = document.getElementById("resetPhoneStatus");
  const secBox = document.getElementById("resetSecBox");
  const qText = document.getElementById("resetSecQuestionText");
  const users = readJ(K.users, []);
  const found = users.find((u) => normalizePhone(u.phone) === phone);

  if (!found) {
    verifiedResetUser = null;
    if (statusEl) {
      statusEl.style.color = "#b91c1c";
      statusEl.textContent = dict.invalidCustomer || "Number Not Registered";
    }
    if (secBox) secBox.style.display = "none";
    checkResetUnlock();
    return;
  }

  verifiedResetUser = found;
  if (statusEl) {
    statusEl.style.color = "#15803d";
    statusEl.textContent = `${dict.verifiedCustomer || "Registered Customer"}: ${found.name}`;
  }
  const qKey = found.securityQuestion || "q1";
  if (qText) qText.textContent = dict[qKey] || dict.q1 || "What is your favorite food?";
  if (secBox) secBox.style.display = "block";
  checkResetUnlock();
}

function checkResetUnlock() {
  const fields = document.getElementById("resetPinFields");
  if (!fields) return;
  const capExpected = (document.getElementById("resetCaptchaCode")?.textContent || "").trim();
  const capEntered = (document.getElementById("resetCaptchaInput")?.value || "").trim();
  const ansEntered = (document.getElementById("resetSecAnswer")?.value || "").trim().toLowerCase();
  const expectedAns = String(verifiedResetUser?.securityAnswer || "").trim().toLowerCase();
  const unlocked = !!verifiedResetUser && capEntered === capExpected && expectedAns.length > 0 && ansEntered === expectedAns;

  fields.style.opacity = unlocked ? "1" : "0.55";
  fields.style.pointerEvents = unlocked ? "auto" : "none";
}

function submitResetPin() {
  const dict = (window.CHASO_I18N && (window.CHASO_I18N[currentLang] || window.CHASO_I18N.en)) || {};
  if (!verifiedResetUser) return;
  const newPin = (document.getElementById("resetNewPin")?.value || "").trim();
  const confirmPin = (document.getElementById("resetConfirmPin")?.value || "").trim();
  if (!/^\d{4}$/.test(newPin)) {
    alert(dict.pinLengthError || "PIN must be exactly 4 digits!");
    return;
  }
  if (newPin !== confirmPin) {
    alert(dict.pinMismatch || "New PIN and Confirm PIN do not match!");
    return;
  }
  verifiedResetUser.pin = newPin;
  verifiedResetUser.updatedAt = new Date().toISOString();
  upsertLocalUser(verifiedResetUser);
  alert(dict.resetSuccess || "PIN reset successfully! You can login now.");
  openLogin();
}

function refreshChasoTicker() {
  const eng = window.CHASO_DELIVERY_ENGINE;
  const bar = document.getElementById("chasoDeliveryTicker");
  const txt = document.getElementById("chasoDeliveryTickerText");
  if (!eng || !bar || !txt) return;
  const rules = eng.getDeliveryRules();
  bar.style.display = rules.showTickerBanner === false ? "none" : "block";
  txt.textContent = eng.buildTickerText();
}

window.addEventListener("DOMContentLoaded", refreshChasoTicker);
window.addEventListener("chaso:rules-updated", refreshChasoTicker);

function hasActiveTrackOrder() {
  try {
    const orders = JSON.parse(localStorage.getItem("chaso_orders_v1") || "[]");
    if (!Array.isArray(orders) || !orders.length) return false;
    const phoneRaw = localStorage.getItem("chaso_session_v1") || "";
    const norm = (p) => {
      const d = String(p || "").replace(/\D/g, "");
      return d.length > 10 && d.startsWith("91") ? d.slice(-10) : d;
    };
    const sessionPhone = norm(phoneRaw);
    const mine = sessionPhone ? orders.filter((o) => norm(o.customerPhone) === sessionPhone) : orders;
    const latest = mine[0];
    if (!latest) return false;
    const st = String(latest.status || "").toUpperCase();
    return st !== "DELIVERED" && st !== "CANCELLED";
  } catch {
    return false;
  }
}

function syncTrackDrawerVisibility() {
  const btn = document.getElementById("drawerTrackBtn");
  if (!btn) return;
  btn.style.display = hasActiveTrackOrder() ? "flex" : "none";
}

function syncProfileHeaderAndDrawer() {
  const u = (typeof currentUser !== "undefined" && currentUser) || {};
  const name = u.name || "Customer";
  const photo = u.profilePhoto || "";
  const initial = (name.trim()[0] || "C").toUpperCase();

  const info = document.getElementById("drawerUserInfo");
  const chk = document.getElementById("chkNamePhone");
  if (info) info.textContent = (chk && chk.textContent && chk.textContent !== "Delivering to: Home") ? chk.textContent : name;

  const drawerAv = document.getElementById("drawerAvatarBox");
  if (drawerAv) {
    drawerAv.innerHTML = photo ? `<img src="${photo}" alt="${name}" />` : initial;
  }
  const hdrBtn = document.getElementById("headerProfileBtn");
  if (hdrBtn) {
    hdrBtn.innerHTML = photo ? `<img src="${photo}" alt="${name}" />` : "👤";
  }
  syncTrackDrawerVisibility();
}

function toggleDrawer(open) {
  const backdrop = document.getElementById("drawerBackdrop");
  const drawer = document.getElementById("sideDrawer");
  const display = open ? "flex" : "none";
  if (backdrop) backdrop.style.display = open ? "block" : "none";
  if (drawer) drawer.style.display = display;
  if (open) syncProfileHeaderAndDrawer();
}

function openProfileModal() {
  const u = (typeof currentUser !== "undefined" && currentUser) || {};
  draftProfilePhoto = u.profilePhoto || "";
  const nameEl = document.getElementById("profileNameInput");
  const phoneEl = document.getElementById("profilePhoneInput");
  const altEl = document.getElementById("profileAltPhoneInput");
  const emailEl = document.getElementById("profileEmailInput");
  if (nameEl) nameEl.value = u.name || "";
  if (phoneEl) phoneEl.value = u.phone || "";
  if (altEl) altEl.value = u.altPhone || "";
  if (emailEl) emailEl.value = u.email || "";
  renderProfileDpPreview(draftProfilePhoto, u.name || "Customer");
  const fileEl = document.getElementById("profilePhotoFile");
  if (fileEl) fileEl.value = "";
  document.getElementById("profileModalBackdrop")?.classList.add("open");
}

function closeProfileModal(ev) {
  if (ev && ev.target && ev.target.id !== "profileModalBackdrop") return;
  document.getElementById("profileModalBackdrop")?.classList.remove("open");
}

function renderProfileDpPreview(photo, name) {
  const box = document.getElementById("profileDpPreview");
  if (!box) return;
  const initial = ((name || "C").trim()[0] || "C").toUpperCase();
  box.innerHTML = photo ? `<img src="${photo}" alt="${name}" />` : initial;
}

function handleProfilePhotoChange(input) {
  const file = input && input.files && input.files[0];
  if (!file) return;
  const reader = new FileReader();
  reader.onload = () => {
    const img = new Image();
    img.onload = () => {
      const canvas = document.createElement("canvas");
      const size = 180;
      canvas.width = size;
      canvas.height = size;
      const ctx = canvas.getContext("2d");
      const minSide = Math.min(img.width, img.height);
      const sx = (img.width - minSide) / 2;
      const sy = (img.height - minSide) / 2;
      ctx.drawImage(img, sx, sy, minSide, minSide, 0, 0, size, size);
      draftProfilePhoto = canvas.toDataURL("image/jpeg", 0.72);
      renderProfileDpPreview(draftProfilePhoto, document.getElementById("profileNameInput")?.value || "Customer");
    };
    img.src = String(reader.result || "");
  };
  reader.readAsDataURL(file);
}

function clearProfilePhoto() {
  draftProfilePhoto = "";
  const fileEl = document.getElementById("profilePhotoFile");
  if (fileEl) fileEl.value = "";
  renderProfileDpPreview("", document.getElementById("profileNameInput")?.value || "Customer");
}

function saveProfileModal() {
  const name = (document.getElementById("profileNameInput")?.value || "").trim();
  const phone = (document.getElementById("profilePhoneInput")?.value || "").trim();
  const altPhone = (document.getElementById("profileAltPhoneInput")?.value || "").trim();
  const email = (document.getElementById("profileEmailInput")?.value || "").trim();
  if (window.updateChasoProfile && window.updateChasoProfile(name, phone, { altPhone, email, profilePhoto: draftProfilePhoto })) {
    syncProfileHeaderAndDrawer();
    document.getElementById("profileModalBackdrop")?.classList.remove("open");
    alert("Profile updated!");
  }
}

function openLogoutConfirmModal() {
  toggleDrawer(false);
  document.getElementById("logoutModalBackdrop")?.classList.add("open");
}

function closeLogoutModal(ev) {
  if (ev && ev.target && ev.target.id !== "logoutModalBackdrop") return;
  document.getElementById("logoutModalBackdrop")?.classList.remove("open");
}

function confirmLogoutYes() {
  document.getElementById("logoutModalBackdrop")?.classList.remove("open");
  if (typeof logoutUser === "function") logoutUser();
}

function editProfilePrompt() {
  toggleDrawer(false);
  openProfileModal();
}

window.addEventListener("DOMContentLoaded", syncTrackDrawerVisibility);
window.addEventListener("storage", syncTrackDrawerVisibility);
