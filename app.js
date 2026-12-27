const SHOP = { lat: 11.08515, lng: 77.47680, name: "Chaso Momos", phone: "6381528154", upi: "cchandran63332@ybl" };
const DEFAULT_PRICES = { veg: 70, chk5: 70, chk10: 140, prepMin: 60 };

let currentLang = "en";
let currentUser = null;
let cart = { veg: 0, chk5: 0, chk10: 0 };
let deliveryTip = 0;
let activeMenuFilter = "ALL";
let selectedAddrIdx = 0;
let activeOrderId = null;
let ratingVal = 0;
let map, regMap, regPinMarker, regMapTileLayer, riderMarker, routeLine;
let regMapMode = "normal";
let regPendingCoords = null;
let countdownTimer = null;
let riderSimTimer = null;

const AUTH_LOCKED_SCREENS = new Set(["menu", "checkout", "track", "history", "addresses"]);

const K = {
  users: "chaso_users_v1",
  session: "chaso_session_v1",
  orders: "chaso_orders_v1",
  prices: "chaso_prices_v1",
  reviews: "chaso_reviews_v1",
  shopCtrl: "chaso_shop_control",
  stall: "chaso_stall_v1"
};

const readJ = (k, f) => { try { return JSON.parse(localStorage.getItem(k) || JSON.stringify(f)); } catch { return f; } };
const writeJ = (k, v) => localStorage.setItem(k, JSON.stringify(v));

function normalizePhone(raw) {
  const digits = String(raw || "").replace(/\D/g, "");
  return digits.length > 10 && digits.startsWith("91") ? digits.slice(-10) : digits;
}

function getShopCoords() {
  const cfgCoords = window.CHASO_CONFIG && window.CHASO_CONFIG.stallCoords;
  const stall = readJ(K.stall, null);
  const lat = Number((stall && stall.lat) || (cfgCoords && cfgCoords.lat) || SHOP.lat);
  const lng = Number((stall && stall.lng) || (cfgCoords && cfgCoords.lng) || SHOP.lng);
  return {
    lat: isFinite(lat) ? lat : SHOP.lat,
    lng: isFinite(lng) ? lng : SHOP.lng
  };
}

function getShopControl() {
  const saved = readJ(K.shopCtrl, null);
  const base = {
    mode: "OPEN",
    openTime: "16:00",
    closeTime: "19:00",
    daysLabel: "Mon - Sat",
    pickupOnly: false,
    leaveMsg: "",
    updatedAt: ""
  };
  return Object.assign(base, saved || {});
}

function formatShopScheduleText(ctrl) {
  const flow = window.CHASO_ORDER_FLOW;
  const open12 = flow ? flow.format12Hour(ctrl.openTime) : ctrl.openTime;
  const close12 = flow ? flow.format12Hour(ctrl.closeTime) : ctrl.closeTime;
  const days = ctrl.daysLabel || "Mon - Sat";
  return `${days} • ${open12} - ${close12}`;
}

function syncGlobalTicker() {
  const tickerEl = document.getElementById("chasoTickerText");
  if (!tickerEl) return;
  if (window.CHASO_DELIVERY_ENGINE && typeof window.CHASO_DELIVERY_ENGINE.buildTickerText === "function") {
    tickerEl.textContent = window.CHASO_DELIVERY_ENGINE.buildTickerText();
  }
}

function applyLiveShopControl(ctrl) {
  const c = Object.assign(getShopControl(), ctrl || {});
  writeJ(K.shopCtrl, c);

  const dict = (window.CHASO_I18N && (window.CHASO_I18N[currentLang] || window.CHASO_I18N.en)) || {};
  const dot = document.getElementById("shopStatusDot");
  const txt = document.getElementById("shopStatusText");
  const banner = document.getElementById("shopLockBanner");
  const menuWrap = document.getElementById("menuItemsWrap");
  const btnConfirm = document.getElementById("btnConfirmOrder");

  const mode = String(c.mode || "OPEN").toUpperCase();
  const isBlocked = mode === "CLOSED" || mode === "LEAVE";
  const schedule = formatShopScheduleText(c);

  if (dot) {
    if (mode === "OPEN") {
      dot.style.background = "#22c55e";
      dot.style.color = "#22c55e";
    } else if (mode === "CLOSED") {
      dot.style.background = "#f59e0b";
      dot.style.color = "#f59e0b";
    } else {
      dot.style.background = "#ef4444";
      dot.style.color = "#ef4444";
    }
  }

  if (txt) {
    const label = mode === "OPEN"
      ? (dict.statusOpen || "OPEN")
      : mode === "CLOSED"
        ? (dict.statusClosed || "CLOSED")
        : (dict.statusLeave || "ON LEAVE");
    txt.textContent = `${label} • ${schedule}`;
  }

  if (banner) {
    if (isBlocked) {
      banner.style.display = "block";
      banner.textContent = c.leaveMsg
        ? `${mode}: ${c.leaveMsg} (${schedule})`
        : `${mode}: Shop is currently unavailable (${schedule}).`;
    } else if (c.pickupOnly) {
      banner.style.display = "block";
      banner.textContent = `Pickup Only Mode Active (${schedule}). Home delivery temporarily paused.`;
    } else {
      banner.style.display = "none";
      banner.textContent = "";
    }
  }

  if (menuWrap) menuWrap.classList.toggle("menu-locked", isBlocked);
  if (btnConfirm) btnConfirm.disabled = isBlocked;
  syncGlobalTicker();
  updateStickyCartBar();
  if (document.getElementById("checkout")?.classList.contains("active")) renderCheckout();
}

function applyI18n() {
  const dict = (window.CHASO_I18N && (window.CHASO_I18N[currentLang] || window.CHASO_I18N.en)) || {};
  document.querySelectorAll("[data-i18n]").forEach((el) => {
    const key = el.getAttribute("data-i18n");
    if (dict[key]) el.textContent = dict[key];
  });
  const sel = document.getElementById("langSelect");
  if (sel) sel.value = currentLang;
  applyLiveShopControl(getShopControl());
}

function changeLang(lang) {
  currentLang = lang || "en";
  if (window.ChasoI18n && typeof window.ChasoI18n.setLang === "function") {
    currentLang = window.ChasoI18n.setLang(currentLang);
  }
  localStorage.setItem("chaso_lang", currentLang);
  applyI18n();
  renderMenuCards();
  renderTrack();
  renderHistory();
}

function getPrices() {
  const cfgPrices = window.CHASO_CONFIG && window.CHASO_CONFIG.prices;
  return Object.assign({}, DEFAULT_PRICES, cfgPrices || {}, readJ(K.prices, {}));
}

function getSelectedCartItems() {
  const items = window.CHASO_SELLER_OPS ? window.CHASO_SELLER_OPS.getMenuItems() : [];
  const out = [];
  items.forEach((it) => {
    const qty = Number(cart[it.id] || 0);
    if (qty > 0) {
      out.push({
        id: it.id,
        name: it.name,
        type: it.type || "VEG",
        pieces: Number(it.pieces) || 10,
        price: Number(it.price) || 0,
        qty,
        subtotal: qty * (Number(it.price) || 0)
      });
    }
  });
  return out;
}

function updateStickyCartBar() {
  const bar = document.getElementById("stickyCartBar");
  const label = document.getElementById("stickyCartCountAmt");
  if (!bar || !label) return;

  const menuActive = !!document.getElementById("menu")?.classList.contains("active");
  const isOpen = getShopControl().mode === "OPEN";
  const items = getSelectedCartItems();
  const count = items.reduce((s, x) => s + x.qty, 0);
  const total = items.reduce((s, x) => s + x.subtotal, 0);

  if (menuActive && isOpen && count > 0) {
    const itemWord = count === 1 ? "ITEM ADDED" : "ITEMS ADDED";
    label.textContent = `${count} ${itemWord} • ₹${total}`;
    bar.style.display = "flex";
  } else {
    bar.style.display = "none";
  }
}

function setMenuFilter(filterKey, btnEl) {
  activeMenuFilter = String(filterKey || "ALL").toUpperCase();
  document.querySelectorAll("#menuFilterBar .menu-chip").forEach((b) => {
    b.classList.toggle("active", b.getAttribute("data-filter") === activeMenuFilter);
  });
  if (btnEl) {
    document.querySelectorAll("#menuFilterBar .menu-chip").forEach((b) => b.classList.remove("active"));
    btnEl.classList.add("active");
  }
  renderMenuCards();
}

function renderMenuCards() {
  const wrap = document.getElementById("menuItemsWrap");
  if (!wrap) return;
  const dict = (window.CHASO_I18N && (window.CHASO_I18N[currentLang] || window.CHASO_I18N.en)) || {};
  const allItems = window.CHASO_SELLER_OPS ? window.CHASO_SELLER_OPS.getMenuItems() : [];
  if (!allItems.length) return;

  const items = allItems.filter((it) => {
    const isNonVeg = it.type === "NON_VEG";
    if (activeMenuFilter === "VEG") return !isNonVeg;
    if (activeMenuFilter === "NON_VEG") return isNonVeg;
    if (activeMenuFilter === "BESTSELLER") return !!it.bestseller;
    return true;
  });

  const fallbackPhotos = ["./momos-1.png", "./momos-2.png", "./momos-3.png", "./momos-4.png"];

  wrap.innerHTML = items.map((it, i) => {
    const qty = Number(cart[it.id] || 0);
    const promo = i === 0 ? (dict.promoVeg || it.promo) : i === 1 ? (dict.promoChk5 || it.promo) : i === 2 ? (dict.promoChk10 || it.promo) : it.promo;
    const imgSrc = it.photo && it.photo !== "./logo.png" ? it.photo : fallbackPhotos[i % fallbackPhotos.length];
    const isNonVeg = it.type === "NON_VEG";
    const symbolHtml = isNonVeg
      ? `<span class="diet-mark non-veg"><span class="diet-dot"></span>Non-Veg</span>`
      : `<span class="diet-mark veg"><span class="diet-dot"></span>Veg</span>`;
    const bestHtml = it.bestseller ? `<span class="menu-badge">BEST SELLER</span>` : "";

    return `
      <div class="card menu-row">
        <div class="menu-left">
          <div class="menu-tags-row">${symbolHtml}${bestHtml}</div>
          <strong class="menu-title">${it.name}</strong>
          <div class="menu-price-big">₹${it.price}</div>
          <div class="menu-promo">${promo || ""}</div>
          <div class="menu-meta-sub">${it.pieces} pcs / plate</div>
        </div>
        <div class="menu-right">
          <div class="menu-thumb">
            <img src="${imgSrc}" alt="${it.name}" onerror="this.onerror=null;this.src='${fallbackPhotos[i % fallbackPhotos.length]}';" />
          </div>
          <div class="qty-box">
            <button type="button" onclick="changeQty('${it.id}',-1)">-</button>
            <span id="qty-${it.id}">${qty === 0 ? "+ ADD" : qty}</span>
            <button type="button" onclick="changeQty('${it.id}',1)">+</button>
          </div>
        </div>
      </div>
    `;
  }).join("") || '<div class="card"><small style="color:var(--muted)">No items in this filter.</small></div>';

  updateStickyCartBar();
}

function changeQty(id, delta) {
  if (getShopControl().mode !== "OPEN") return;
  const next = Math.max(0, (Number(cart[id]) || 0) + delta);
  cart[id] = next;
  const el = document.getElementById(`qty-${id}`);
  if (el) el.textContent = next === 0 ? "+ ADD" : String(next);
  updateStickyCartBar();
  if (document.getElementById("checkout")?.classList.contains("active")) {
    renderCheckout();
  }
}

function clearLoginFormInputs() {
  const idEl = document.getElementById("loginId");
  const pinEl = document.getElementById("loginPin");
  if (idEl) idEl.value = "";
  if (pinEl) {
    pinEl.value = "";
    pinEl.type = "password";
  }
  const eyeBtn = document.getElementById("loginPinEyeBtn");
  if (eyeBtn) eyeBtn.textContent = "👁";
}

function showScreen(id, tabBtn) {
  const sessionPhone = normalizePhone(localStorage.getItem(K.session));
  const loggedIn = Boolean(currentUser || sessionPhone);
  let targetId = id || "login";

  if (AUTH_LOCKED_SCREENS.has(targetId) && !loggedIn) {
    targetId = "login";
    if (typeof toggleDrawer === "function") toggleDrawer(false);
  }

  document.querySelectorAll(".screen").forEach((s) => s.classList.remove("active"));
  const target = document.getElementById(targetId);
  if (target) target.classList.add("active");

  document.body.classList.toggle("login-active", targetId === "login");
  if (typeof syncLoginHeaderState === "function") syncLoginHeaderState();

  const tabs = document.getElementById("appTabs");
  const drawerBtn = document.getElementById("drawerBtn");
  if (tabs) tabs.style.display = "none";
  if (drawerBtn) drawerBtn.style.display = loggedIn ? "grid" : "none";

  document.querySelectorAll("#appTabs button").forEach((b) => b.classList.remove("active"));
  if (tabBtn) tabBtn.classList.add("active");

  if (loggedIn && window.ChasoShell && typeof window.ChasoShell.resetIdleTimer === "function") {
    window.ChasoShell.resetIdleTimer();
  }

  updateStickyCartBar();
  if (targetId === "checkout") renderCheckout();
  if (targetId === "track") renderTrack();
  if (targetId === "history") renderHistory();
  if (targetId === "addresses") renderAddresses();
}

function openRegister() { showScreen("register"); initRegMap(); }
function openLogin() { clearLoginFormInputs(); showScreen("login"); }

function saveSession(phone) {
  localStorage.setItem(K.session, normalizePhone(phone));
}

function upsertLocalUser(userObj) {
  const cleanPhone = normalizePhone(userObj.phone);
  userObj.phone = cleanPhone;
  const users = readJ(K.users, []);
  const idx = users.findIndex((u) => normalizePhone(u.phone) === cleanPhone);
  if (idx >= 0) users[idx] = Object.assign({}, users[idx], userObj);
  else users.push(userObj);
  writeJ(K.users, users);
  if (typeof window.syncUserToCloud === "function") {
    window.syncUserToCloud(userObj).catch(() => {});
  }
}

async function loginUser() {
  const idVal = (document.getElementById("loginId")?.value || "").trim();
  const pin = (document.getElementById("loginPin")?.value || "").trim();
  const cleanId = normalizePhone(idVal);

  if (!cleanId || !pin) {
    alert("Enter your registered Phone Number and PIN.");
    return;
  }

  let users = readJ(K.users, []);
  let found = users.find((u) => normalizePhone(u.phone) === cleanId);

  if (!found && typeof window.fetchUserFromCloud === "function") {
    try {
      const cloudUser = await window.fetchUserFromCloud(cleanId);
      if (cloudUser && cloudUser.phone) {
        upsertLocalUser(cloudUser);
        users = readJ(K.users, []);
        found = users.find((u) => normalizePhone(u.phone) === cleanId);
      }
    } catch {}
  }

  if (!found) {
    alert("Phone number not registered yet. Tap Register to create your PIN.");
    return;
  }

  if (String(found.pin || "") !== pin) {
    alert("Wrong PIN for this phone number.");
    return;
  }

  currentUser = found;
  window.currentUser = found;
  selectedAddrIdx = 0;
  saveSession(found.phone);
  clearLoginFormInputs();
  showScreen("menu");
}

function registerUser() {
  const name = (document.getElementById("regName")?.value || "").trim();
  const phone = normalizePhone(document.getElementById("regPhone")?.value || "");
  const pin = (document.getElementById("regPin")?.value || "").trim();
  const pin2 = (document.getElementById("regPin2")?.value || "").trim();
  if (!name || phone.length < 10 || pin.length < 4 || pin !== pin2) {
    alert("Enter valid Name, 10-digit Phone, and matching 4+ digit PIN.");
    return;
  }

  const shopCoords = getShopCoords();
  const latRaw = parseFloat(document.getElementById("regLat")?.value);
  const lngRaw = parseFloat(document.getElementById("regLng")?.value);
  const hasGps = isFinite(latRaw) && isFinite(lngRaw);

  const addr = {
    type: "Home",
    house: (document.getElementById("regHouse")?.value || "").trim(),
    street: (document.getElementById("regStreet")?.value || "").trim(),
    area: (document.getElementById("regArea")?.value || "").trim(),
    district: (document.getElementById("regDistrict")?.value || "").trim(),
    pincode: (document.getElementById("regPincode")?.value || "").trim(),
    lat: hasGps ? latRaw : shopCoords.lat,
    lng: hasGps ? lngRaw : shopCoords.lng,
    gpsVerified: hasGps
  };

  const users = readJ(K.users, []);
  const existingIdx = users.findIndex((u) => normalizePhone(u.phone) === phone);
  const userObj = {
    name,
    phone,
    pin,
    addresses: existingIdx >= 0 ? users[existingIdx].addresses : [addr],
    updatedAt: new Date().toISOString()
  };
  if (existingIdx >= 0) users[existingIdx] = userObj;
  else users.push(userObj);
  writeJ(K.users, users);
  if (typeof window.syncUserToCloud === "function") {
    window.syncUserToCloud(userObj).catch(() => {});
  }

  currentUser = userObj;
  window.currentUser = userObj;
  selectedAddrIdx = 0;
  saveSession(phone);
  clearLoginFormInputs();
  showScreen("menu");
}

function logoutUser() {
  currentUser = null;
  window.currentUser = null;
  localStorage.removeItem(K.session);
  if (typeof toggleDrawer === "function") toggleDrawer(false);
  clearLoginFormInputs();
  showScreen("login");
}

window.updateChasoProfile = function (newName, newPhone) {
  if (!currentUser) return false;
  const cleanPhone = normalizePhone(newPhone || currentUser.phone) || currentUser.phone;
  const users = readJ(K.users, []);
  const idx = users.findIndex((u) => normalizePhone(u.phone) === normalizePhone(currentUser.phone));
  currentUser.name = String(newName || currentUser.name).trim();
  currentUser.phone = cleanPhone;
  currentUser.updatedAt = new Date().toISOString();
  if (idx >= 0) users[idx] = currentUser;
  writeJ(K.users, users);
  if (typeof window.syncUserToCloud === "function") {
    window.syncUserToCloud(currentUser).catch(() => {});
  }
  saveSession(currentUser.phone);
  renderCheckout();
  return true;
};

function saveLinkToWhatsApp() {
  const url = location.href.split("?")[0];
  window.open(`https://wa.me/?text=${encodeURIComponent("Chaso Momos Order App: " + url)}`, "_blank");
}

function reverseGeocode(lat, lng, cb) {
  fetch(`https://nominatim.openstreetmap.org/reverse?format=json&addressdetails=1&accept-language=en&lat=${lat}&lon=${lng}`)
    .then((r) => r.json())
    .then((d) => {
      const addr = Object.assign({}, d && d.address ? d.address : {});
      if (!addr.postcode && d && d.display_name) {
        const m = String(d.display_name).match(/\b[1-9][0-9]{5}\b/);
        if (m) addr.postcode = m[0];
      }
      if (addr.postcode || (addr.suburb || addr.neighbourhood || addr.village || addr.town)) {
        cb(addr);
        return;
      }
      return fetch(`https://api.bigdatacloud.net/data/reverse-geocode-client?latitude=${lat}&longitude=${lng}&localityLanguage=en`)
        .then((r2) => r2.json())
        .then((b) => {
          const merged = Object.assign({}, addr);
          if (!merged.postcode && b && b.postcode) merged.postcode = b.postcode;
          if (!merged.suburb && (b.locality || b.city)) merged.suburb = b.locality || b.city;
          if (!merged.state_district && (b.principalSubdivision || b.city)) merged.state_district = b.principalSubdivision || b.city;
          cb(merged);
        })
        .catch(() => cb(addr));
    })
    .catch(() => cb({}));
}

function applyRegMapTileLayer(targetMap) {
  if (!targetMap || typeof L === "undefined") return;
  if (regMapTileLayer) targetMap.removeLayer(regMapTileLayer);
  if (regMapMode === "satellite") {
    regMapTileLayer = L.tileLayer(
      "https://server.arcgisonline.com/ArcGIS/rest/services/World_Imagery/MapServer/tile/{z}/{y}/{x}",
      { maxZoom: 19 }
    );
  } else {
    regMapTileLayer = L.tileLayer("https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png", { maxZoom: 19 });
  }
  regMapTileLayer.addTo(targetMap);
}

function createBluePinIcon() {
  return L.divIcon({
    className: "chaso-blue-pin-wrap",
    html: '<div style="width:22px;height:22px;border-radius:50%;background:#2563eb;border:3px solid #fff;box-shadow:0 2px 8px rgba(37,99,235,.65)"></div>',
    iconSize: [22, 22],
    iconAnchor: [11, 11]
  });
}

function initRegMap() {
  setTimeout(() => {
    const el = document.getElementById("regMap");
    if (!el || typeof L === "undefined") return;
    if (regMap) regMap.remove();
    const coords = getShopCoords();
    regPendingCoords = { lat: coords.lat, lng: coords.lng };
    regMap = L.map("regMap").setView([coords.lat, coords.lng], 15);
    applyRegMapTileLayer(regMap);
    regPinMarker = L.marker([coords.lat, coords.lng], {
      draggable: true,
      icon: createBluePinIcon()
    }).addTo(regMap);

    regPinMarker.on("dragend", () => {
      const p = regPinMarker.getLatLng();
      regPendingCoords = { lat: Number(p.lat.toFixed(6)), lng: Number(p.lng.toFixed(6)) };
      updateRegConfirmStatus();
    });

    regMap.on("click", (ev) => {
      if (!ev || !ev.latlng || !regPinMarker) return;
      regPinMarker.setLatLng(ev.latlng);
      regPendingCoords = {
        lat: Number(ev.latlng.lat.toFixed(6)),
        lng: Number(ev.latlng.lng.toFixed(6))
      };
      updateRegConfirmStatus();
    });
  }, 150);
}

function updateRegConfirmStatus() {
  const statusEl = document.getElementById("regMapConfirmStatus");
  if (statusEl && regPendingCoords) {
    statusEl.textContent = `Pin at ${regPendingCoords.lat}, ${regPendingCoords.lng} — Tap "Confirm Location" to auto-fill address & pincode.`;
  }
}

function toggleRegMapMode() {
  regMapMode = regMapMode === "satellite" ? "normal" : "satellite";
  const btn = document.getElementById("regMapModeBtn");
  if (btn) btn.textContent = regMapMode === "satellite" ? "Switch to Normal Map" : "Switch to Satellite Map";
  if (regMap) applyRegMapTileLayer(regMap);
}

function openRegFullscreenMap() {
  const modal = document.getElementById("regMapModal");
  const slot = document.getElementById("regMapModalSlot");
  const mount = document.getElementById("regMapMount");
  if (modal && slot && mount && mount.parentElement !== slot) {
    slot.appendChild(mount);
  }
  if (modal) modal.classList.add("open");
  setTimeout(() => {
    if (regMap) regMap.invalidateSize();
  }, 160);
}

function closeRegFullscreenMap() {
  const modal = document.getElementById("regMapModal");
  const mount = document.getElementById("regMapMount");
  const regSec = document.querySelector("#register .card");
  const streetRow = document.querySelector("#register .grid-2");
  if (mount && regSec && streetRow && mount.parentElement !== regSec) {
    regSec.insertBefore(mount, streetRow);
  }
  if (modal) modal.classList.remove("open");
  setTimeout(() => {
    if (regMap) regMap.invalidateSize();
  }, 160);
}

function confirmRegMapLocation(options) {
  const opts = options || {};
  const coords = regPendingCoords || getShopCoords();
  const latEl = document.getElementById("regLat");
  const lngEl = document.getElementById("regLng");
  if (latEl) latEl.value = Number(coords.lat).toFixed(6);
  if (lngEl) lngEl.value = Number(coords.lng).toFixed(6);
  reverseGeocode(coords.lat, coords.lng, (a) => {
    fillAddrFields("reg", a);
    const areaEl = document.getElementById("regArea");
    if (areaEl && !areaEl.value) areaEl.value = "Padiyur, Kangayam Road";
    const distEl = document.getElementById("regDistrict");
    if (distEl && !distEl.value) distEl.value = "Tiruppur";
    const pinEl = document.getElementById("regPincode");
    if (pinEl && !pinEl.value) pinEl.value = "638701";
    if (opts.closeModal) closeRegFullscreenMap();
    alert("Location confirmed! Area & pincode auto-filled.");
  });
}

function fillAddrFields(prefix, a) {
  const set = (id, v) => { const el = document.getElementById(id); if (el && v) el.value = v; };
  set(`${prefix}House`, a.house_number || "");
  set(`${prefix}Street`, a.road || a.pedestrian || "");
  set(`${prefix}Area`, a.suburb || a.neighbourhood || a.village || a.town || a.hamlet || a.county || "");
  set(`${prefix}District`, a.state_district || a.county || a.city || "Tiruppur");
  const pinDigits = String(a.postcode || "").replace(/\D/g, "").slice(0, 6);
  set(`${prefix}Pincode`, pinDigits);
}

function fetchRegGPSAndAddress() {
  if (!navigator.geolocation) return alert("GPS not supported. Drag the blue map pin to your exact location.");
  navigator.geolocation.getCurrentPosition((pos) => {
    const { latitude: lat, longitude: lng } = pos.coords;
    regPendingCoords = { lat: Number(lat.toFixed(6)), lng: Number(lng.toFixed(6)) };
    if (regMap) regMap.setView([lat, lng], 17);
    if (regPinMarker) regPinMarker.setLatLng([lat, lng]);
    updateRegConfirmStatus();
    confirmRegMapLocation({ closeModal: false });
  }, () => alert("GPS signal delayed. Drag the blue pin in Tiruppur and tap Confirm Location."), {
    enableHighAccuracy: true,
    timeout: 15000,
    maximumAge: 0
  });
}

function fetchAddrTabGPS() {
  if (!navigator.geolocation) return alert("GPS not supported");
  navigator.geolocation.getCurrentPosition((pos) => {
    const { latitude: lat, longitude: lng } = pos.coords;
    document.getElementById("addrLat").value = lat.toFixed(6);
    document.getElementById("addrLng").value = lng.toFixed(6);
    reverseGeocode(lat, lng, (a) => {
      fillAddrFields("addr", a);
      const areaEl = document.getElementById("addrArea");
      if (areaEl && !areaEl.value) areaEl.value = "Padiyur, Kangayam Road";
      const pinEl = document.getElementById("addrPincode");
      if (pinEl && !pinEl.value) pinEl.value = "638701";
    });
  }, () => alert("GPS signal delayed. Enter address/pincode manually."), {
    enableHighAccuracy: true,
    timeout: 15000,
    maximumAge: 0
  });
}

function renderAddresses() {
  const box = document.getElementById("savedAddrList");
  if (!box || !currentUser) return;
  const list = currentUser.addresses || [];
  box.innerHTML = list.map((a, i) => `
    <div class="addr-card ${i === selectedAddrIdx ? "selected" : ""}" onclick="selectAddr(${i})">
      <strong>${a.type || "Address"}</strong>
      <div style="font-size:12px;color:var(--muted)">${[a.house, a.street, a.area, a.district, a.pincode].filter(Boolean).join(", ")}</div>
    </div>
  `).join("") || "<small>No saved addresses</small>";
}

function selectAddr(i) {
  selectedAddrIdx = i;
  renderAddresses();
  renderCheckout();
}

function saveNewAddress() {
  if (!currentUser) return;
  const shopCoords = getShopCoords();
  const latRaw = parseFloat(document.getElementById("addrLat")?.value);
  const lngRaw = parseFloat(document.getElementById("addrLng")?.value);
  const addr = {
    type: document.getElementById("addrType")?.value || "Home",
    house: (document.getElementById("addrHouse")?.value || "").trim(),
    street: (document.getElementById("addrStreet")?.value || "").trim(),
    area: (document.getElementById("addrArea")?.value || "").trim(),
    district: (document.getElementById("addrDistrict")?.value || "").trim(),
    pincode: (document.getElementById("addrPincode")?.value || "").trim(),
    lat: isFinite(latRaw) ? latRaw : shopCoords.lat,
    lng: isFinite(lngRaw) ? lngRaw : shopCoords.lng
  };
  currentUser.addresses = currentUser.addresses || [];
  currentUser.addresses.push(addr);
  selectedAddrIdx = currentUser.addresses.length - 1;
  upsertLocalUser(currentUser);
  renderAddresses();
  alert("Address saved!");
}

function haversineKm(lat1, lon1, lat2, lon2) {
  const R = 6371;
  const dLat = ((lat2 - lat1) * Math.PI) / 180;
  const dLon = ((lon2 - lon1) * Math.PI) / 180;
  const a = Math.sin(dLat / 2) ** 2 + Math.cos((lat1 * Math.PI) / 180) * Math.cos((lat2 * Math.PI) / 180) * Math.sin(dLon / 2) ** 2;
  return R * 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
}

function calcDeliveryFee(km, plates, orderType) {
  if (orderType === "Pickup" || plates <= 0) return 0;
  if (km <= 5) return 0;
  if (km <= 10) return plates === 1 ? 25 : 0;
  if (km <= 20) return (plates === 1 ? 25 : 0) * 2;
  return 60;
}

function goCheckout() {
  if (getShopControl().mode !== "OPEN") return alert("Shop is currently closed.");
  const items = getSelectedCartItems();
  if (!items.length) return alert("Select at least 1 plate.");
  showScreen("checkout");
}

function setOrderMode(mode) {
  const orderTypeEl = document.getElementById("orderType");
  if (orderTypeEl) orderTypeEl.value = mode === "Pickup" ? "Pickup" : "Delivery";
  document.getElementById("modeDeliveryBtn")?.classList.toggle("active", mode !== "Pickup");
  document.getElementById("modePickupBtn")?.classList.toggle("active", mode === "Pickup");
  calcSummary();
}

function selectDeliveryTip(amount) {
  deliveryTip = deliveryTip === amount ? 0 : amount;
  const customBox = document.getElementById("customTipBox");
  const customInput = document.getElementById("customTipInput");
  if (customBox) customBox.style.display = "none";
  if (customInput) customInput.value = "";
  updateTipUI();
  calcSummary();
}

function toggleCustomTipInput() {
  const box = document.getElementById("customTipBox");
  if (!box) return;
  const show = box.style.display === "none";
  box.style.display = show ? "block" : "none";
  if (show) document.getElementById("customTipInput")?.focus();
}

function applyCustomTip(val) {
  const n = Math.max(0, parseInt(val, 10) || 0);
  deliveryTip = n;
  updateTipUI();
  calcSummary();
}

function updateTipUI() {
  const presets = [10, 20, 30, 50];
  document.querySelectorAll("#checkout .tip-chip[data-tip]").forEach((btn) => {
    const t = Number(btn.getAttribute("data-tip") || 0);
    btn.classList.toggle("active", deliveryTip === t);
  });
  const addMoreBtn = document.getElementById("tipAddMoreBtn");
  if (addMoreBtn) {
    addMoreBtn.classList.toggle("active", deliveryTip > 0 && !presets.includes(deliveryTip));
  }
  const badge = document.getElementById("tipActiveBadge");
  if (badge) badge.textContent = `₹${deliveryTip}`;

  const tipBtn = document.getElementById("tipUpiBtn");
  if (tipBtn) {
    const upiId = (window.CHASO_CONFIG && window.CHASO_CONFIG.upiId) || SHOP.upi;
    if (deliveryTip > 0) {
      tipBtn.style.display = "inline-block";
      tipBtn.textContent = `Pay ₹${deliveryTip} Tip via UPI`;
      tipBtn.href = `upi://pay?pa=${encodeURIComponent(upiId)}&pn=${encodeURIComponent(SHOP.name + " Delivery Tip")}&am=${deliveryTip}&cu=INR`;
    } else {
      tipBtn.style.display = "none";
    }
  }
}

function computeSellerSyncedTimingText(ctrl, orderType) {
  const flow = window.CHASO_ORDER_FLOW;
  const open12 = flow ? flow.format12Hour(ctrl.openTime || "16:00") : (ctrl.openTime || "04:00 PM");
  const close12 = flow ? flow.format12Hour(ctrl.closeTime || "19:00") : (ctrl.closeTime || "07:00 PM");
  const [oh, om] = String(ctrl.openTime || "16:00").split(":").map(Number);
  const [ch, cm] = String(ctrl.closeTime || "19:00").split(":").map(Number);
  let spanMins = ((ch || 19) * 60 + (cm || 0)) - ((oh || 16) * 60 + (om || 0));
  if (spanMins <= 0) spanMins += 24 * 60;
  const ready = new Date(Date.now() + 60 * 60000);
  const readyStr = ready.toLocaleTimeString([], { hour: "2-digit", minute: "2-digit", hour12: true });
  const rangeText = spanMins >= 120
    ? `${open12} - ${close12}`
    : `Ready around ${readyStr}`;
  return {
    rangeText,
    readyStr,
    summaryLine: orderType === "Pickup"
      ? `15-20 mins • ${rangeText}`
      : `15-25 mins • ${rangeText}`
  };
}

function renderCheckoutItems() {
  const box = document.getElementById("checkoutItemsList");
  if (!box) return;
  const items = getSelectedCartItems();
  const titleEl = document.getElementById("chkHeaderTitle");
  const count = items.reduce((s, x) => s + x.qty, 0);
  if (titleEl) titleEl.textContent = `Checkout (${count} ${count === 1 ? "item" : "items"})`;

  if (!items.length) {
    box.innerHTML = `<div style="font-size:12px;color:var(--muted);padding:6px 0">No items in cart. Tap ← to add momos.</div>`;
    return;
  }

  box.innerHTML = items.map((it) => {
    const isNonVeg = it.type === "NON_VEG";
    const mark = isNonVeg
      ? `<span class="diet-mark non-veg"><span class="diet-dot"></span>Non-Veg</span>`
      : `<span class="diet-mark veg"><span class="diet-dot"></span>Veg</span>`;
    return `
      <div class="cart-item-row">
        <div style="min-width:0;flex:1">
          <div style="display:flex;align-items:center;gap:6px;flex-wrap:wrap">${mark}<strong style="font-size:13px">${it.name}</strong></div>
          <div style="font-size:11px;color:var(--muted);margin-top:2px">Served with spicy momo chutney • ${it.pieces} pcs • ₹${it.price}</div>
        </div>
        <div style="text-align:right;flex-shrink:0">
          <div class="cart-qty-ctrl">
            <button type="button" onclick="changeQty('${it.id}',-1)">-</button>
            <span>${it.qty}</span>
            <button type="button" onclick="changeQty('${it.id}',1)">+</button>
          </div>
          <div style="font-size:12px;font-weight:900;margin-top:3px">₹${it.subtotal}</div>
        </div>
      </div>
    `;
  }).join("");
}

function renderCheckout() {
  if (!currentUser) return;
  const shopCoords = getShopCoords();
  const addrs = currentUser.addresses || [];
  const sel = document.getElementById("addrSelect");
  if (sel) {
    sel.innerHTML = addrs.map((a, i) => `<option value="${i}" ${i === selectedAddrIdx ? "selected" : ""}>${a.type || "Addr"} - ${a.area || a.street || "Saved"}</option>`).join("");
  }
  const addr = addrs[selectedAddrIdx] || { lat: shopCoords.lat, lng: shopCoords.lng };
  document.getElementById("chkNamePhone").textContent = `Delivering to: ${addr.type || "Home"} • ${currentUser.name}`;
  const compactAddr = [addr.house, addr.street, addr.area, addr.pincode].filter(Boolean).join(", ") || "Padiyur, Kangayam Road, Tiruppur";
  document.getElementById("chkAddrText").textContent = `${compactAddr} (${currentUser.phone})`;

  const km = haversineKm(shopCoords.lat, shopCoords.lng, addr.lat || shopCoords.lat, addr.lng || shopCoords.lng);
  document.getElementById("distInfo").textContent = `Distance: ${km.toFixed(1)} km`;

  const ctrl = getShopControl();
  const orderTypeEl = document.getElementById("orderType");
  if (ctrl.pickupOnly && orderTypeEl) {
    orderTypeEl.value = "Pickup";
  }
  const activeMode = orderTypeEl?.value || "Delivery";
  document.getElementById("modeDeliveryBtn")?.classList.toggle("active", activeMode !== "Pickup");
  document.getElementById("modePickupBtn")?.classList.toggle("active", activeMode === "Pickup");

  renderCheckoutItems();
  updateTipUI();
  calcSummary(km);
  toggleUpiBox();
}

function onSelectAddress() {
  const sel = document.getElementById("addrSelect");
  selectedAddrIdx = parseInt(sel?.value || "0", 10) || 0;
  renderCheckout();
}

function calcSummary(kmOverride) {
  if (!currentUser) return;
  const shopCoords = getShopCoords();
  const items = getSelectedCartItems();
  const plates = items.reduce((s, x) => s + x.qty, 0);
  const itemsTotal = items.reduce((s, x) => s + x.subtotal, 0);
  const orderType = document.getElementById("orderType")?.value || "Delivery";

  let km = kmOverride;
  if (typeof km !== "number") {
    const addr = (currentUser.addresses || [])[selectedAddrIdx] || { lat: shopCoords.lat, lng: shopCoords.lng };
    km = haversineKm(shopCoords.lat, shopCoords.lng, addr.lat || shopCoords.lat, addr.lng || shopCoords.lng);
  }

  const deliveryFee = calcDeliveryFee(km, plates, orderType);
  const tipAmt = Number(deliveryTip) || 0;
  const grandTotal = itemsTotal + deliveryFee + tipAmt;

  const perkEl = document.getElementById("deliveryPerkBanner");
  if (perkEl) {
    if (orderType === "Pickup" || deliveryFee === 0) {
      perkEl.className = "delivery-perk-banner";
      perkEl.textContent = "🎉 Yay! Free Delivery applied on this order!";
    } else {
      perkEl.className = "delivery-perk-banner paid";
      perkEl.textContent = `🛵 Delivery charge ₹${deliveryFee} (${km.toFixed(1)} km)`;
    }
  }

  const ctrl = getShopControl();
  const timing = computeSellerSyncedTimingText(ctrl, orderType);
  const timingEl = document.getElementById("deliveryTimingText");
  if (timingEl) timingEl.textContent = timing.summaryLine;
  const readyEl = document.getElementById("readyTime");
  if (readyEl) readyEl.value = timing.readyStr;

  document.getElementById("sumPlates").textContent = String(plates);
  document.getElementById("sumItems").textContent = `₹${itemsTotal}`;
  document.getElementById("sumDelivery").textContent = deliveryFee === 0 ? "FREE" : `₹${deliveryFee}`;

  const tipRow = document.getElementById("tipBillRow");
  const tipVal = document.getElementById("sumTip");
  if (tipRow) tipRow.style.display = tipAmt > 0 ? "flex" : "none";
  if (tipVal) tipVal.textContent = `₹${tipAmt}`;

  document.getElementById("sumTotal").textContent = `₹${grandTotal}`;
  const ctaTotal = document.getElementById("chkCtaTotal");
  if (ctaTotal) ctaTotal.textContent = `₹${grandTotal} ➔`;

  const btnConfirm = document.getElementById("btnConfirmOrder");
  if (btnConfirm) btnConfirm.disabled = ctrl.mode !== "OPEN" || plates <= 0;

  const upiId = (window.CHASO_CONFIG && window.CHASO_CONFIG.upiId) || SHOP.upi;
  const upiDisp = document.getElementById("upiDisplay");
  const upiBtn = document.getElementById("upiPayBtn");
  if (upiDisp) upiDisp.textContent = upiId;
  if (upiBtn) upiBtn.href = `upi://pay?pa=${encodeURIComponent(upiId)}&pn=${encodeURIComponent(SHOP.name)}&am=${grandTotal}&cu=INR`;
}

function toggleUpiBox() {
  const mode = document.getElementById("payMode")?.value || "COD";
  const box = document.getElementById("upiBox");
  if (box) box.style.display = mode === "UPI" ? "block" : "none";
}

function placeOrder() {
  if (!currentUser || getShopControl().mode !== "OPEN") return;
  const items = getSelectedCartItems();
  if (!items.length) return alert("Cart is empty.");

  const shopCoords = getShopCoords();
  const plates = items.reduce((s, x) => s + x.qty, 0);
  const itemsTotal = items.reduce((s, x) => s + x.subtotal, 0);
  const orderType = document.getElementById("orderType")?.value || "Delivery";
  const payMode = document.getElementById("payMode")?.value || "COD";
  const cookingInstruction = (document.getElementById("cookingInstruction")?.value || "").trim();
  const tipAmt = Number(deliveryTip) || 0;
  const addr = (currentUser.addresses || [])[selectedAddrIdx] || { lat: shopCoords.lat, lng: shopCoords.lng };
  const km = haversineKm(shopCoords.lat, shopCoords.lng, addr.lat || shopCoords.lat, addr.lng || shopCoords.lng);
  const deliveryFee = calcDeliveryFee(km, plates, orderType);
  const total = itemsTotal + deliveryFee + tipAmt;

  const id = `CS-${Date.now().toString().slice(-5)}`;
  const code = window.CHASO_ORDER_FLOW ? window.CHASO_ORDER_FLOW.generateDeliveryCode(id) : String(Math.floor(1000 + Math.random() * 9000));

  const order = {
    id,
    customerName: currentUser.name,
    customerPhone: normalizePhone(currentUser.phone),
    address: addr,
    items,
    plates,
    itemsTotal,
    deliveryFee,
    packagingFee: 0,
    deliveryTip: tipAmt,
    cookingInstruction,
    total,
    orderType,
    payMode,
    status: "PLACED",
    deliveryCode: code,
    createdAt: new Date().toISOString()
  };

  const orders = readJ(K.orders, []);
  orders.unshift(order);
  writeJ(K.orders, orders);
  activeOrderId = id;

  if (window.syncOrderToCloud) {
    window.syncOrderToCloud(order).catch(() => {});
  }

  const addrText = [addr.house, addr.street, addr.area, addr.district, addr.pincode].filter(Boolean).join(", ") || "Padiyur, Kangayam Road, Tiruppur";
  const lat = addr.lat || shopCoords.lat;
  const lng = addr.lng || shopCoords.lng;
  const locLink = `https://maps.google.com/?q=${lat},${lng}`;
  const lines = items.map((x) => `${x.name} x${x.qty} = Rs ${x.subtotal}`).join("\n");
  const waNumber = (window.CHASO_CONFIG && window.CHASO_CONFIG.ownerWhatsApp) || `91${SHOP.phone}`;
  const msg = [
    `CHASO MOMOS Order #${id}`,
    `Customer: ${currentUser.name} (${currentUser.phone})`,
    `Type: ${orderType} | Payment: ${payMode}`,
    lines,
    cookingInstruction ? `Cooking Note: ${cookingInstruction}` : "",
    `Delivery Fee: ${deliveryFee === 0 ? "FREE" : `Rs ${deliveryFee}`}`,
    `Packaging Fee: Rs 0`,
    tipAmt > 0 ? `Delivery Tip (UPI): Rs ${tipAmt}` : "",
    `Total: Rs ${total}`,
    `Delivery Code: ${code}`,
    `Address: ${addrText}`,
    `Location: ${locLink}`
  ].filter(Boolean).join("\n");
  window.open(`https://wa.me/${waNumber}?text=${encodeURIComponent(msg)}`, "_blank");

  cart = {};
  deliveryTip = 0;
  const instEl = document.getElementById("cookingInstruction");
  if (instEl) instEl.value = "";
  renderMenuCards();
  showScreen("track");
}

function getActiveOrder() {
  const orders = readJ(K.orders, []);
  if (activeOrderId) {
    const found = orders.find((o) => o.id === activeOrderId);
    if (found) return found;
  }
  if (currentUser) {
    return orders.find((o) => normalizePhone(o.customerPhone) === normalizePhone(currentUser.phone)) || null;
  }
  return orders[0] || null;
}

function renderTrack() {
  const order = getActiveOrder();
  const idEl = document.getElementById("trackOrderId");
  const stEl = document.getElementById("trackStatus");
  const tmEl = document.getElementById("trackTimer");
  const cancelArea = document.getElementById("cancelArea");
  const billEl = document.getElementById("billText");

  if (!order) {
    if (idEl) idEl.textContent = "No Active Order";
    if (stEl) stEl.textContent = "Idle";
    if (tmEl) tmEl.textContent = "";
    if (cancelArea) cancelArea.innerHTML = "";
    if (billEl) billEl.textContent = "Place an order to view bill.";
    return;
  }

  const flow = window.CHASO_ORDER_FLOW;
  const info = flow ? flow.getCustomerStageDisplay(order, currentLang, Date.now()) : {
    statusText: order.status,
    canCancel: false,
    showPreparingLoading: false,
    showLiveMap: false,
    deliveryCode: order.deliveryCode || "1234",
    timerText: ""
  };

  if (idEl) idEl.textContent = `Order #${order.id}`;
  if (stEl) stEl.textContent = info.showPreparingLoading ? `⏳ ${info.statusText}` : info.statusText;
  if (tmEl) tmEl.textContent = info.timerText;

  if (cancelArea) {
    const upiId = (window.CHASO_CONFIG && window.CHASO_CONFIG.upiId) || SHOP.upi;
    const tipAmt = Number(order.deliveryTip || 0);
    let html = `<div class="locked-box" style="margin-top:8px"><strong>4-Digit Delivery Code:</strong> <span style="font-size:16px;font-weight:900;color:var(--red)">${info.deliveryCode}</span></div>`;
    if (tipAmt > 0) {
      const tipHref = `upi://pay?pa=${encodeURIComponent(upiId)}&pn=${encodeURIComponent(SHOP.name + " Delivery Tip")}&am=${tipAmt}&cu=INR`;
      html += `<div class="locked-box" style="margin-top:8px;display:flex;justify-content:space-between;align-items:center;gap:8px"><span>🛵 Delivery Tip: <strong>₹${tipAmt}</strong></span><a class="btn btn-outline btn-sm" href="${tipHref}">Pay Tip via UPI</a></div>`;
    }
    if (info.canCancel) {
      const dict = (window.CHASO_I18N && (window.CHASO_I18N[currentLang] || window.CHASO_I18N.en)) || {};
      const reasons = dict.cancelReasons || ["Changed my mind"];
      html += `
        <select id="custCancelReason" style="margin-top:8px">${reasons.map((r) => `<option value="${r}">${r}</option>`).join("")}</select>
        <button type="button" class="btn btn-outline" onclick="customerCancelOrder('${order.id}')">Cancel Order</button>
      `;
    }
    cancelArea.innerHTML = html;
  }

  if (billEl) {
    const itemLines = (order.items || []).map((x) => `${x.name} x${x.qty} = ₹${x.subtotal}`).join("\n");
    const tipLine = Number(order.deliveryTip || 0) > 0 ? `Delivery Tip (UPI): ₹${order.deliveryTip}\n` : "";
    const noteLine = order.cookingInstruction ? `Cooking Note: ${order.cookingInstruction}\n` : "";
    billEl.textContent = `Order #${order.id}\n${itemLines}\n${noteLine}Delivery: ${order.deliveryFee ? `₹${order.deliveryFee}` : "FREE"}\nPackaging: ₹0\n${tipLine}Total: ₹${order.total || 0}\nPayment: ${order.payMode || "COD"}\nStatus: ${info.statusText}`;
  }

  initTrackMap(order, info.showLiveMap);
}

function customerCancelOrder(orderId) {
  const orders = readJ(K.orders, []);
  const idx = orders.findIndex((o) => o.id === orderId);
  if (idx < 0) return;
  const flow = window.CHASO_ORDER_FLOW;
  if (flow && !flow.isCustomerCancelAllowed(orders[idx], Date.now())) {
    alert("Cancel window expired.");
    renderTrack();
    return;
  }
  const reason = document.getElementById("custCancelReason")?.value || "Cancelled by customer";
  orders[idx].status = "CANCELLED";
  orders[idx].cancelReason = reason;
  writeJ(K.orders, orders);
  if (window.syncOrderToCloud) window.syncOrderToCloud(orders[idx]).catch(() => {});
  renderTrack();
  renderHistory();
}

function initTrackMap(order, showLiveRider) {
  const el = document.getElementById("map");
  if (!el || typeof L === "undefined") return;
  const shopCoords = getShopCoords();
  if (!map) {
    map = L.map("map").setView([shopCoords.lat, shopCoords.lng], 13);
    L.tileLayer("https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png").addTo(map);
  }
  const dest = order.address && order.address.lat ? [order.address.lat, order.address.lng] : [shopCoords.lat + 0.01, shopCoords.lng + 0.01];
  if (routeLine) map.removeLayer(routeLine);
  routeLine = L.polyline([[shopCoords.lat, shopCoords.lng], dest], { color: "#8e1616" }).addTo(map);

  if (riderMarker) map.removeLayer(riderMarker);
  const riderPos = showLiveRider ? [shopCoords.lat + 0.005, shopCoords.lng + 0.005] : [shopCoords.lat, shopCoords.lng];
  riderMarker = L.marker(riderPos).addTo(map).bindPopup(showLiveRider ? "Rider on the way" : "Chaso Momos Stall");
}

function setRating(n) {
  ratingVal = n;
  document.querySelectorAll("#starBox span").forEach((s, i) => s.classList.toggle("active", i < n));
}

function saveReview() {
  const order = getActiveOrder();
  const comment = (document.getElementById("reviewComment")?.value || "").trim();
  const reviews = readJ(K.reviews, []);
  reviews.unshift({ orderId: order?.id || "", rating: ratingVal || 5, comment, at: new Date().toISOString() });
  writeJ(K.reviews, reviews);
  alert("Thank you for your rating!");
}

function renderHistory() {
  const listEl = document.getElementById("historyList");
  if (!listEl) return;
  const orders = readJ(K.orders, []).filter((o) => !currentUser || normalizePhone(o.customerPhone) === normalizePhone(currentUser.phone));
  const flow = window.CHASO_ORDER_FLOW;
  listEl.innerHTML = orders.map((o) => {
    const st = String(o.status || "").toUpperCase() === "DELIVERED" && flow
      ? flow.getDeliveredLabel(o, currentLang)
      : (o.status || "PLACED");
    return `
      <div class="card" onclick="showHistoryDetail('${o.id}')" style="cursor:pointer">
        <div style="display:flex;justify-content:space-between"><strong>#${o.id}</strong><span class="pill">${st}</span></div>
        <div style="font-size:12px;color:var(--muted);margin-top:4px">₹${o.total || 0} • ${o.payMode || "COD"}</div>
      </div>
    `;
  }).join("") || '<div class="card"><small style="color:var(--muted)">No orders yet.</small></div>';
}

function showHistoryDetail(id) {
  const o = readJ(K.orders, []).find((x) => x.id === id);
  const box = document.getElementById("historyDetail");
  if (!o || !box) return;
  const lines = (o.items || []).map((x) => `${x.name} x${x.qty} = ₹${x.subtotal}`).join("\n");
  const tipLine = Number(o.deliveryTip || 0) > 0 ? `Delivery Tip (UPI): ₹${o.deliveryTip}\n` : "";
  const noteLine = o.cookingInstruction ? `Cooking Note: ${o.cookingInstruction}\n` : "";
  box.innerHTML = `<pre style="white-space:pre-wrap;font-size:12px;margin:0">Order #${o.id}\n${lines}\n${noteLine}Delivery: ${o.deliveryFee ? `₹${o.deliveryFee}` : "FREE"}\nPackaging: ₹0\n${tipLine}Total: ₹${o.total || 0}\nStatus: ${o.status}</pre>`;
}

window.onCloudOrderStatusUpdate = function (cloudOrder) {
  if (!cloudOrder || !cloudOrder.id) return;
  const orders = readJ(K.orders, []);
  const idx = orders.findIndex((o) => String(o.id) === String(cloudOrder.id));
  if (idx >= 0) orders[idx] = Object.assign({}, orders[idx], cloudOrder);
  else orders.unshift(cloudOrder);
  writeJ(K.orders, orders);
  renderTrack();
  renderHistory();
};

window.addEventListener("storage", (e) => {
  if (e.key === "chaso_menu_items_v1") renderMenuCards();
  if (e.key === "chaso_shop_control" || e.key === "chaso_shop_status") {
    applyLiveShopControl(getShopControl());
  }
  if (e.key === "chaso_delivery_rules_v1") syncGlobalTicker();
});

window.addEventListener("chaso:menu-updated", () => renderMenuCards());
window.addEventListener("chaso:rules-updated", () => syncGlobalTicker());

document.addEventListener("DOMContentLoaded", () => {
  currentLang = (window.ChasoI18n && typeof window.ChasoI18n.getLang === "function")
    ? window.ChasoI18n.getLang()
    : "en";
  localStorage.setItem("chaso_lang", currentLang);
  activeMenuFilter = "ALL";
  applyI18n();
  syncGlobalTicker();
  renderMenuCards();

  const savedPhone = normalizePhone(localStorage.getItem(K.session));
  if (savedPhone) {
    const users = readJ(K.users, []);
    const found = users.find((u) => normalizePhone(u.phone) === savedPhone);
    if (found) {
      currentUser = found;
      window.currentUser = found;
      showScreen("menu");
    }
  }

  if (countdownTimer) clearInterval(countdownTimer);
  countdownTimer = setInterval(() => {
    if (document.getElementById("track")?.classList.contains("active")) {
      renderTrack();
    }
  }, 1000);
});
