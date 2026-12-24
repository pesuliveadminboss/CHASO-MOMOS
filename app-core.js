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
let map, regMap, riderMarker, routeLine;
let countdownTimer = null;
let riderSimTimer = null;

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
  if (window.CHASO_DELIVERY_ENGINE && typeof window.CHASO_DELIVERY_ENGINE.getShopCoords === "function") {
    return window.CHASO_DELIVERY_ENGINE.getShopCoords();
  }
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

  if (typeof refreshDynamicRatingBadges === "function") {
    refreshDynamicRatingBadges();
  }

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
    const dishRating = typeof getDynamicRatingSummary === "function"
      ? getDynamicRatingSummary(it.id)
      : { rating: "4.8", count: 0 };
    const ratingText = dishRating.count > 0 ? `★ ${dishRating.rating} (${dishRating.count})` : `★ ${dishRating.rating}`;

    return `
      <div class="card menu-row">
        <div class="menu-left">
          <div class="menu-tags-row">${symbolHtml}${bestHtml}<span class="menu-badge" style="background:#fef3c7;color:#92400e">${ratingText}</span></div>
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

function showScreen(id, tabBtn) {
  if (id === "track" && typeof hasActiveTrackOrder === "function" && !hasActiveTrackOrder()) {
    id = "menu";
  }

  document.querySelectorAll(".screen").forEach((s) => s.classList.remove("active"));
  const target = document.getElementById(id);
  if (target) target.classList.add("active");

  const tabs = document.getElementById("appTabs");
  const drawerBtn = document.getElementById("drawerBtn");
  const profileBtn = document.getElementById("headerProfileBtn");
  const loggedIn = !!currentUser;
  if (tabs) tabs.style.display = "none";
  if (drawerBtn) drawerBtn.style.display = loggedIn ? "grid" : "none";
  if (profileBtn) profileBtn.style.display = loggedIn ? "grid" : "none";

  document.querySelectorAll(".drawer-nav-btn[data-nav]").forEach((btn) => {
    btn.classList.toggle("active", btn.getAttribute("data-nav") === id);
  });

  document.querySelectorAll("#appTabs button").forEach((b) => b.classList.remove("active"));
  if (tabBtn) tabBtn.classList.add("active");

  if (typeof syncProfileHeaderAndDrawer === "function") syncProfileHeaderAndDrawer();
  updateStickyCartBar();
  if (id === "checkout") renderCheckout();
  if (id === "track") renderTrack();
  if (id === "history") renderHistory();
  if (id === "addresses") renderAddresses();
}

function openRegister() { showScreen("register"); initRegMap(); }
function openLogin() { showScreen("login"); }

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
  showScreen("menu");
}

function registerUser() {
  const name = (document.getElementById("regName")?.value || "").trim();
  const phone = normalizePhone(document.getElementById("regPhone")?.value || "");
  const house = (document.getElementById("regHouse")?.value || "").trim();
  const street = (document.getElementById("regStreet")?.value || "").trim();
  const area = (document.getElementById("regArea")?.value || "").trim();
  const district = (document.getElementById("regDistrict")?.value || "").trim();
  const pincode = (document.getElementById("regPincode")?.value || "").trim();
  const secQuestion = (document.getElementById("regSecQuestion")?.value || "q1").trim();
  const secAnswer = (document.getElementById("regSecAnswer")?.value || "").trim();
  const pin = (document.getElementById("regPin")?.value || "").trim();
  const pin2 = (document.getElementById("regPin2")?.value || "").trim();

  if (!name || phone.length < 10) {
    alert("Enter your Name and 10-digit Phone Number.");
    return;
  }
  if (!house || !street || !area || !district || !/^\d{6}$/.test(pincode)) {
    alert("Please fill Door/House No., Street, Area, District, and 6-digit Pincode.");
    return;
  }
  if (!secAnswer) {
    alert("Please answer your security question for PIN recovery.");
    return;
  }
  if (!/^\d{4}$/.test(pin) || pin !== pin2) {
    alert("Enter matching 4-digit PIN and Confirm PIN.");
    return;
  }

  const shopCoords = getShopCoords();
  const latRaw = parseFloat(document.getElementById("regLat")?.value);
  const lngRaw = parseFloat(document.getElementById("regLng")?.value);
  const hasGps = isFinite(latRaw) && isFinite(lngRaw) && !(Math.abs(latRaw - 11.0168) < 0.0005 && Math.abs(lngRaw - 76.9558) < 0.0005);

  const addr = {
    type: "Home",
    house,
    street,
    area,
    district,
    pincode,
    lat: hasGps ? latRaw : shopCoords.lat,
    lng: hasGps ? lngRaw : shopCoords.lng,
    gpsVerified: hasGps
  };

  const users = readJ(K.users, []);
  const existingIdx = users.findIndex((u) => normalizePhone(u.phone) === phone);
  const existing = existingIdx >= 0 ? users[existingIdx] : {};
  const userObj = {
    name,
    phone,
    altPhone: existing.altPhone || "",
    email: existing.email || "",
    profilePhoto: existing.profilePhoto || "",
    securityQuestion: secQuestion,
    securityAnswer: secAnswer.toLowerCase(),
    pin,
    addresses: existingIdx >= 0 ? existing.addresses : [addr],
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
  showScreen("menu");
}

function logoutUser() {
  currentUser = null;
  window.currentUser = null;
  localStorage.removeItem(K.session);
  showScreen("login");
}

window.updateChasoProfile = function (newName, newPhone, extra) {
  if (!currentUser) return false;
  const oldPhone = normalizePhone(currentUser.phone);
  const cleanPhone = normalizePhone(newPhone || currentUser.phone) || currentUser.phone;
  const users = readJ(K.users, []);
  const idx = users.findIndex((u) => normalizePhone(u.phone) === oldPhone);
  currentUser.name = String(newName || currentUser.name).trim();
  currentUser.phone = cleanPhone;
  if (extra && typeof extra === "object") {
    if (extra.altPhone !== undefined) currentUser.altPhone = normalizePhone(extra.altPhone);
    if (extra.email !== undefined) currentUser.email = String(extra.email || "").trim();
    if (extra.profilePhoto !== undefined) currentUser.profilePhoto = String(extra.profilePhoto || "");
  }
  currentUser.updatedAt = new Date().toISOString();
  window.currentUser = currentUser;
  if (idx >= 0) users[idx] = currentUser;
  else users.push(currentUser);
  writeJ(K.users, users);
  if (typeof window.syncUserToCloud === "function") {
    window.syncUserToCloud(currentUser).catch(() => {});
  }
  saveSession(currentUser.phone);
  if (document.getElementById("checkout")?.classList.contains("active")) renderCheckout();
  return true;
};

function saveLinkToWhatsApp() {
  const url = location.href.split("?")[0];
  window.open(`https://wa.me/?text=${encodeURIComponent("Chaso Momos Order App: " + url)}`, "_blank");
}

function reverseGeocode(lat, lng, cb) {
  fetch(`https://nominatim.openstreetmap.org/reverse?format=json&accept-language=en&lat=${lat}&lon=${lng}`)
    .then((r) => r.json())
    .then((d) => cb(d.address || {}))
    .catch(() => cb({}));
}

function initRegMap() {
  setTimeout(() => {
    const el = document.getElementById("regMap");
    if (!el || typeof L === "undefined") return;
    if (regMap) regMap.remove();
    const coords = getShopCoords();
    regMap = L.map("regMap").setView([coords.lat, coords.lng], 13);
    L.tileLayer("https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png").addTo(regMap);
    const marker = L.marker([coords.lat, coords.lng], { draggable: true }).addTo(regMap);
    marker.on("dragend", () => {
      const p = marker.getLatLng();
      document.getElementById("regLat").value = p.lat.toFixed(6);
      document.getElementById("regLng").value = p.lng.toFixed(6);
      reverseGeocode(p.lat, p.lng, (a) => fillAddrFields("reg", a));
    });
  }, 150);
}

function fillAddrFields(prefix, a) {
  const set = (id, v) => { const el = document.getElementById(id); if (el && v) el.value = v; };
  set(`${prefix}House`, a.house_number || "");
  set(`${prefix}Street`, a.road || a.pedestrian || "");
  set(`${prefix}Area`, a.suburb || a.neighbourhood || a.village || a.town || "");
  set(`${prefix}District`, a.state_district || a.county || a.city || "");
  set(`${prefix}Pincode`, a.postcode || "");
}

function fetchRegGPSAndAddress() {
  if (!navigator.geolocation) return alert("GPS not supported. Drag the map pin to your exact location.");
  navigator.geolocation.getCurrentPosition((pos) => {
    const { latitude: lat, longitude: lng } = pos.coords;
    document.getElementById("regLat").value = lat.toFixed(6);
    document.getElementById("regLng").value = lng.toFixed(6);
    if (regMap) regMap.setView([lat, lng], 16);
    reverseGeocode(lat, lng, (a) => fillAddrFields("reg", a));
  }, () => alert("GPS signal delayed. Please enter address/pincode and drag the map pin in Tiruppur."), {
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
    reverseGeocode(lat, lng, (a) => fillAddrFields("addr", a));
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
  if (window.CHASO_DELIVERY_ENGINE && typeof window.CHASO_DELIVERY_ENGINE.haversineKm === "function") {
    return window.CHASO_DELIVERY_ENGINE.haversineKm(lat1, lon1, lat2, lon2);
  }
  const R = 6371;
  const dLat = ((lat2 - lat1) * Math.PI) / 180;
  const dLon = ((lon2 - lon1) * Math.PI) / 180;
  const a = Math.sin(dLat / 2) ** 2 + Math.cos((lat1 * Math.PI) / 180) * Math.cos((lat2 * Math.PI) / 180) * Math.sin(dLon / 2) ** 2;
  return R * 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
}

function calcDeliveryFee(km, plates, orderType, addr, itemsTotal) {
  if (window.CHASO_DELIVERY_ENGINE && typeof window.CHASO_DELIVERY_ENGINE.calculateDeliveryQuote === "function") {
    const q = window.CHASO_DELIVERY_ENGINE.calculateDeliveryQuote({
      address: addr || getShopCoords(),
      plates,
      itemsTotal: itemsTotal || 0,
      orderType
    });
    return q.fee;
  }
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
  const addr = (currentUser.addresses || [])[selectedAddrIdx] || { lat: shopCoords.lat, lng: shopCoords.lng };

  let km = kmOverride;
  if (typeof km !== "number") {
    km = haversineKm(shopCoords.lat, shopCoords.lng, addr.lat || shopCoords.lat, addr.lng || shopCoords.lng);
  }

  const quote = window.CHASO_DELIVERY_ENGINE?.calculateDeliveryQuote
    ? window.CHASO_DELIVERY_ENGINE.calculateDeliveryQuote({ address: addr, plates, itemsTotal, orderType })
    : { fee: calcDeliveryFee(km, plates, orderType), outsideRadius: false, blockMessage: "" };

  const deliveryFee = quote.fee;
  const tipAmt = Number(deliveryTip) || 0;
  const grandTotal = itemsTotal + deliveryFee + tipAmt;

  const perkEl = document.getElementById("deliveryPerkBanner");
  if (perkEl) {
    if (quote.outsideRadius) {
      perkEl.className = "delivery-perk-banner paid";
      perkEl.textContent = `❌ ${quote.blockMessage}`;
    } else if (orderType === "Pickup" || deliveryFee === 0) {
      perkEl.className = "delivery-perk-banner";
      perkEl.textContent = "Yay! Free Delivery applied on this order!";
    } else {
      perkEl.className = "delivery-perk-banner paid";
      perkEl.textContent = `Delivery charge ₹${deliveryFee} (${km.toFixed(1)} km)`;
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
  document.getElementById("sumDelivery").textContent = quote.outsideRadius ? "BLOCKED" : (deliveryFee === 0 ? "FREE" : `₹${deliveryFee}`);

  const tipRow = document.getElementById("tipBillRow");
  const tipVal = document.getElementById("sumTip");
  if (tipRow) tipRow.style.display = tipAmt > 0 ? "flex" : "none";
  if (tipVal) tipVal.textContent = `₹${tipAmt}`;

  document.getElementById("sumTotal").textContent = `₹${grandTotal}`;
  const ctaTotal = document.getElementById("chkCtaTotal");
  if (ctaTotal) ctaTotal.textContent = `₹${grandTotal} ➔`;

  const btnConfirm = document.getElementById("btnConfirmOrder");
  if (btnConfirm) btnConfirm.disabled = ctrl.mode !== "OPEN" || plates <= 0 || !!quote.outsideRadius;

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

  const quote = window.CHASO_DELIVERY_ENGINE?.calculateDeliveryQuote
    ? window.CHASO_DELIVERY_ENGINE.calculateDeliveryQuote({ address: addr, plates, itemsTotal, orderType })
    : { fee: calcDeliveryFee(haversineKm(shopCoords.lat, shopCoords.lng, addr.lat || shopCoords.lat, addr.lng || shopCoords.lng), plates, orderType), outsideRadius: false, blockMessage: "" };

  if (quote.outsideRadius) {
    alert(quote.blockMessage || "Delivery available only within 20 km radius. Please change your location.");
    return;
  }

  const deliveryFee = quote.fee;
  const total = itemsTotal + deliveryFee + tipAmt;

  const id = window.CHASO_DELIVERY_ENGINE?.nextSequentialOrderId
    ? window.CHASO_DELIVERY_ENGINE.nextSequentialOrderId()
    : `CS-${Date.now().toString().slice(-5)}`;
  const code = window.CHASO_ORDER_FLOW ? window.CHASO_ORDER_FLOW.generateDeliveryCode(id) : String(Math.floor(1000 + Math.random() * 9000));

  const order = {
    id,
    customerName: currentUser.name,
    customerPhone: normalizePhone(currentUser.phone),
    customerAltPhone: currentUser.altPhone || "",
    customerEmail: currentUser.email || "",
    customerPhoto: currentUser.profilePhoto || "",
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
    paymentStatus: payMode === "UPI" ? "PENDING_UPI" : "COD",
    status: "PLACED",
    deliveryCode: code,
    createdAt: new Date().toISOString()
  };

  const orders = readJ(K.orders, []);
  orders.unshift(order);
  writeJ(K.orders, orders);
  activeOrderId = id;
  if (typeof syncTrackDrawerVisibility === "function") syncTrackDrawerVisibility();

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
    currentUser.altPhone ? `Alt Phone: ${currentUser.altPhone}` : "",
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
