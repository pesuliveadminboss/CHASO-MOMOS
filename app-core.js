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
  if (document.getElementById("checkout")?.classList.contains("active") && typeof renderCheckout === "function") {
    renderCheckout();
  }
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
  if (typeof renderTrack === "function") renderTrack();
  if (typeof renderHistory === "function") renderHistory();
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
  if (document.getElementById("checkout")?.classList.contains("active") && typeof renderCheckout === "function") {
    renderCheckout();
  }
}

function showScreen(id, tabBtn) {
  const publicScreens = ["login", "register", "resetPin"];
  if (!currentUser && !publicScreens.includes(id)) {
    id = "login";
  }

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
  if (id === "checkout" && typeof renderCheckout === "function") renderCheckout();
  if (id === "track" && typeof renderTrack === "function") renderTrack();
  if (id === "history" && typeof renderHistory === "function") renderHistory();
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
  else users.push(userObj);
  writeJ(K.users, users);
  if (typeof window.syncUserToCloud === "function") {
    window.syncUserToCloud(currentUser).catch(() => {});
  }
  saveSession(currentUser.phone);
  if (document.getElementById("checkout")?.classList.contains("active") && typeof renderCheckout === "function") {
    renderCheckout();
  }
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
  if (typeof renderCheckout === "function") renderCheckout();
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
  
