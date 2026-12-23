window.onerror = function (msg, src, line) {
  alert("ERR: " + msg + " @ " + line);
};

const CFG = window.CHASO_CONFIG || {
  brandName: "CHASO MOMOS",
  ownerWhatsApp: "916381528154",
  supportPhone: "6381528154",
  upiId: "cchandran63332@ybl",
  stallCoords: { lat: 11.08515, lng: 77.47680 },
  prices: { veg: 70, chk5: 70, chk10: 140 },
  prepMinutes: 60,
  cancelWindowMinutes: 5,
  delivery: {
    freeRadiusKm: 5,
    comfortMaxKm: 10,
    maxRadiusKm: 20,
    singlePlateFeeKm5To10: 25,
    freePlatesThreshold: 2,
    doubleFeeMultiplierAbove10Km: 2
  }
};

const MENU = JSON.parse(localStorage.getItem("chaso_menu_override") || "null") || CFG.prices;
const PREP_MIN = MENU.prepMinutes || CFG.prepMinutes;
const CANCEL_WINDOW_MIN = Number(CFG.cancelWindowMinutes || 5);

const FALLBACK_I18N = {
  en: {
    tabMenu: "Menu", tabCheckout: "Checkout", tabTrack: "Track", tabHistory: "History", tabAddresses: "Address", tabLogout: "Logout",
    loginTitle: "Customer Login", btnRegister: "Register", btnBackLogin: "Login", regTitle: "New Customer Register",
    lblNameOrPhone: "Name or Phone Number", lblFullName: "Full Name", lblPhone: "Phone Number", lblPin: "PIN", lblConfirmPin: "Confirm PIN",
    btnLoginContinue: "Login / Continue", btnContinue: "Continue", btnSaveWa: "Save Link to WhatsApp", btnCallSeller: "Call Seller (CHANDRAN)",
    btnLiveGpsFill: "Use Live GPS & Auto-Fill Address", lblHouseNo: "House / Building No.", lblStreet: "Street / Road",
    lblArea: "Area / Landmark", lblDistrict: "District", lblPincode: "Pincode",
    menuBanner: "Freshly steamed handmade momos. 0–5 km Free; 5–10 km: 1 plate ₹25, 2+ Free; 10–20 km: Double fee.",
    btnNextCheckout: "Next: Checkout →", savedAddrTitle: "Saved Delivery Addresses", addAddrTitle: "Add New Address",
    btnSaveAddr: "Save Address", btnBackMenu: "← Back / Edit Menu", lblSelectAddr: "Delivery Address", btnManageAddr: "Change",
    lblOrderType: "Order Type", lblReadyTime: "Ready Time", lblPayMode: "Payment Mode",
    lblPlates: "Plates", lblItemsTotal: "Items Total", lblDeliveryFee: "Delivery Charge", lblGrandTotal: "Grand Total",
    btnConfirmOrder: "Confirm Order & Send to WhatsApp", billTitle: "Order Bill / Receipt", rateTitle: "Rate Chaso Momos",
    btnSubmitRating: "Submit Rating", selectCancelReason: "Select Cancel Reason:", keepOrder: "Keep Order",
    orderCancelledTitle: "✕ ORDER CANCELLED", cancelReasonLbl: "Reason:", whatsappSupport: "WhatsApp Support",
    statusCancelled: "✕ Cancelled", noOrdersYet: "No orders yet.", tapToView: "Tap any order above to view details.",
    preparingNote: "Preparing your order — cancellation is locked.",
    pickedUpNote: "Rider coming soon! Order is on the way.",
    deliveredNote: "Order delivered! Thank you for choosing Chaso Momos.",
    cancelClosedNote: "Cancel window closed — Call seller for help.",
    logoutConfirmTitle: "Are you sure you want to logout?", btnYes: "Yes, Logout", btnNo: "No, Stay"
  }
};

const CUSTOMER_CANCEL_REASONS = (window.CHASO_CANCEL_REASONS && window.CHASO_CANCEL_REASONS.customer) || [
  "Changed mind",
  "Ordered by mistake",
  "Delay / Wait time too long",
  "Found food elsewhere",
  "Other reason"
];

const qty = { veg: 0, chk5: 0, chk10: 0 };
let activePhone = "";
let activeScreenId = "menu";
let users = JSON.parse(localStorage.getItem("chaso_users") || "{}");
let historyOrders = JSON.parse(localStorage.getItem("chaso_history") || "[]");
let currentOrder = JSON.parse(localStorage.getItem("chaso_active") || "null");
let selectedAddrIdx = 0, ratingVal = 0, map, stallMarker, custMarker, routeLine, riderMarker, regMap, regMarker;
let liveShop = JSON.parse(localStorage.getItem("chaso_shop_control") || "null") || { mode: "OPEN", openTime: "16:00", closeTime: "19:00", message: "" };

document.getElementById("upiDisplay").textContent = CFG.upiId;
document.getElementById("callSupportBtn").href = `tel:${CFG.supportPhone}`;
document.getElementById("priceVegLbl").textContent = `₹${MENU.veg} / plate`;
document.getElementById("priceChk5Lbl").textContent = `₹${MENU.chk5} / plate`;
document.getElementById("priceChk10Lbl").textContent = `₹${MENU.chk10} / plate`;

function getLangDict() {
  const lang = localStorage.getItem("chaso_lang") || "en";
  const src = window.CHASO_I18N || FALLBACK_I18N;
  return { ...(src.en || FALLBACK_I18N.en), ...(src[lang] || {}) };
}

function persistSession(phone, screenId) {
  if (phone) {
    sessionStorage.setItem("chaso_active_phone", phone);
    localStorage.setItem("chaso_last_phone", phone);
  }
  if (screenId) {
    sessionStorage.setItem("chaso_active_screen", screenId);
  }
}

window.applyLiveShopControl = function (d) {
  liveShop = d || liveShop;
  const banner = document.getElementById("shopLockBanner");
  const wrap = document.getElementById("menuItemsWrap");
  const nextBtn = document.getElementById("btnNextCheckout");
  const confirmBtn = document.getElementById("btnConfirmOrder");
  const dict = getLangDict();
  const isClosed = liveShop.mode && liveShop.mode !== "OPEN";
  const dot = document.getElementById("shopStatusDot");
  const txt = document.getElementById("shopStatusText");
  if (dot && txt) {
    if (isClosed) {
      dot.style.background = "#ef4444";
      txt.textContent = liveShop.mode === "LEAVE" ? (dict.shopLeave || "ON LEAVE") : (dict.shopClosed || "CLOSED");
    } else {
      dot.style.background = "#22c55e";
      txt.textContent = dict.shopOpen || "OPEN";
    }
  }
  if (isClosed) {
    if (banner) {
      banner.style.display = "block";
      banner.textContent = `SHOP ${liveShop.mode} (${liveShop.openTime || ""}–${liveShop.closeTime || ""}) — ${liveShop.message || "Ordering temporarily paused."}`;
    }
    if (wrap) wrap.classList.add("menu-locked");
    if (nextBtn) nextBtn.disabled = true;
    if (confirmBtn) confirmBtn.disabled = true;
  } else {
    if (banner) banner.style.display = "none";
    if (wrap) wrap.classList.remove("menu-locked");
    if (nextBtn) nextBtn.disabled = false;
    if (confirmBtn) confirmBtn.disabled = false;
  }
};
window.applyLiveShopControl(liveShop);

function changeLang(lang) {
  const chosen = lang || "en";
  localStorage.setItem("chaso_lang", chosen);
  const dict = getLangDict();
  document.querySelectorAll("[data-i18n]").forEach(el => {
    const k = el.getAttribute("data-i18n");
    el.textContent = dict[k] || FALLBACK_I18N.en[k] || el.textContent;
  });
  window.applyLiveShopControl(liveShop);
  if (document.getElementById("track")?.classList.contains("active")) renderTrack();
  if (document.getElementById("history")?.classList.contains("active")) renderHistory();
}

function hashPin(pin) {
  let h = 0;
  for (let i = 0; i < pin.length; i++) h = (h * 31 + pin.charCodeAt(i)) | 0;
  return String(h);
}

function openLogin() {
  if (window.CHASO_ORDER_FLOW) window.CHASO_ORDER_FLOW.stopReverseCountdown();
  document.getElementById("appTabs").style.display = "none";
  document.querySelectorAll(".screen").forEach(s => s.classList.remove("active"));
  document.getElementById("login").classList.add("active");
  activeScreenId = "login";
}

function openRegister() {
  document.getElementById("appTabs").style.display = "none";
  document.querySelectorAll(".screen").forEach(s => s.classList.remove("active"));
  document.getElementById("register").classList.add("active");
  activeScreenId = "register";
  setTimeout(initRegMap, 150);
}

function initRegMap() {
  if (typeof L === "undefined") return;
  if (!regMap) {
    regMap = L.map("regMap").setView([CFG.stallCoords.lat, CFG.stallCoords.lng], 13);
    L.tileLayer("https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png", { maxZoom: 19 }).addTo(regMap);
    regMarker = L.marker([CFG.stallCoords.lat, CFG.stallCoords.lng]).addTo(regMap);
  }
  regMap.invalidateSize();
}

async function reverseGeocode(lat, lng) {
  try {
    const res = await fetch(`https://nominatim.openstreetmap.org/reverse?format=json&lat=${lat}&lon=${lng}`);
    const data = await res.json();
    const a = data.address || {};
    return {
      house: a.house_number || a.building || "",
      street: a.road || a.pedestrian || "",
      area: a.suburb || a.neighbourhood || a.village || a.town || "",
      district: a.county || a.state_district || a.city || "",
      pincode: a.postcode || ""
    };
  } catch { return null; }
}

function fetchRegGPSAndAddress() {
  if (!navigator.geolocation) return alert("GPS not supported.");
  navigator.geolocation.getCurrentPosition(async p => {
    const lat = p.coords.latitude.toFixed(5), lng = p.coords.longitude.toFixed(5);
    document.getElementById("regLat").value = lat;
    document.getElementById("regLng").value = lng;
    initRegMap();
    if (regMap && regMarker) { regMap.setView([lat, lng], 16); regMarker.setLatLng([lat, lng]); }
    const addr = await reverseGeocode(lat, lng);
    if (addr) {
      if (addr.house) document.getElementById("regHouse").value = addr.house;
      if (addr.street) document.getElementById("regStreet").value = addr.street;
      if (addr.area) document.getElementById("regArea").value = addr.area;
      if (addr.district) document.getElementById("regDistrict").value = addr.district;
      if (addr.pincode) document.getElementById("regPincode").value = addr.pincode;
    }
  }, () => alert("Allow location permission."));
}

function fetchAddrTabGPS() {
  if (!navigator.geolocation) return alert("GPS not supported.");
  navigator.geolocation.getCurrentPosition(async p => {
    const lat = p.coords.latitude.toFixed(5), lng = p.coords.longitude.toFixed(5);
    document.getElementById("addrLat").value = lat;
    document.getElementById("addrLng").value = lng;
    const addr = await reverseGeocode(lat, lng);
    if (addr) {
      if (addr.house) document.getElementById("addrHouse").value = addr.house;
      if (addr.street) document.getElementById("addrStreet").value = addr.street;
      if (addr.area) document.getElementById("addrArea").value = addr.area;
      if (addr.district) document.getElementById("addrDistrict").value = addr.district;
      if (addr.pincode) document.getElementById("addrPincode").value = addr.pincode;
    }
  }, () => alert("Allow location permission."));
}

function registerUser() {
  const name = document.getElementById("regName").value.trim();
  const phone = document.getElementById("regPhone").value.replace(/\D/g, "");
  const house = document.getElementById("regHouse").value.trim();
  const street = document.getElementById("regStreet").value.trim();
  const area = document.getElementById("regArea").value.trim();
  const district = document.getElementById("regDistrict").value.trim();
  const pincode = document.getElementById("regPincode").value.trim();
  const lat = parseFloat(document.getElementById("regLat").value) || null;
  const lng = parseFloat(document.getElementById("regLng").value) || null;
  const pin = document.getElementById("regPin").value.trim();
  const pin2 = document.getElementById("regPin2").value.trim();

  if (!name || phone.length < 10) return alert("Enter Name & 10-digit Phone.");
  if (!house || !street || !district) return alert("Enter complete address.");
  if (pin.length < 4 || pin !== pin2) return alert("PIN must be 4+ digits & match.");

  users[phone] = {
    name, phone, pinHash: hashPin(pin),
    addresses: [{ type: "Home", house, street, area, district, pincode, lat, lng }]
  };
  localStorage.setItem("chaso_users", JSON.stringify(users));
  activePhone = phone;
  selectedAddrIdx = 0;
  persistSession(phone, "menu");
  enterApp(users[phone]);
}

function loginUser() {
  const idVal = document.getElementById("loginId").value.trim();
  const pin = document.getElementById("loginPin").value.trim();
  if (!idVal || !pin) return alert("Enter Name/Phone & PIN.");
  const digits = idVal.replace(/\D/g, "");
  let user = null;
  if (digits.length >= 10 && users[digits]) user = users[digits];
  else user = Object.values(users).find(u => u.name.toLowerCase() === idVal.toLowerCase());
  if (!user || user.pinHash !== hashPin(pin)) return alert("Invalid login or PIN.");
  activePhone = user.phone;
  selectedAddrIdx = 0;
  persistSession(user.phone, "menu");
  enterApp(user);
}

function enterApp(u, targetScreen = "menu") {
  document.getElementById("appTabs").style.display = "flex";
  renderAddresses();
  const btns = document.querySelectorAll("#appTabs button");
  const idxMap = { menu: 0, checkout: 1, track: 2, history: 3, addresses: 4 };
  const btn = btns[idxMap[targetScreen] ?? 0];
  showScreen(targetScreen, btn, true);
}

function logoutUser() {
  const dict = getLangDict();
  const ok = confirm(dict.logoutConfirmTitle || "Are you sure you want to logout?");
  if (!ok) return;
  activePhone = "";
  sessionStorage.removeItem("chaso_active_phone");
  sessionStorage.removeItem("chaso_active_screen");
  localStorage.removeItem("chaso_last_phone");
  document.getElementById("loginId").value = "";
  document.getElementById("loginPin").value = "";
  openLogin();
}

function updateUserProfile(newName, newPhone) {
  if (!activePhone || !users[activePhone]) return false;
  const u = users[activePhone];
  if (newName) u.name = String(newName).trim();
  const cleanNew = String(newPhone || "").replace(/\D/g, "");
  if (cleanNew.length >= 10 && cleanNew !== activePhone) {
    users[cleanNew] = { ...u, phone: cleanNew };
    delete users[activePhone];
    activePhone = cleanNew;
  } else {
    users[activePhone] = u;
  }
  localStorage.setItem("chaso_users", JSON.stringify(users));
  persistSession(activePhone, activeScreenId);
  calcSummary();
  return true;
}
window.updateChasoProfile = updateUserProfile;

function getUserAddresses() {
  if (!activePhone || !users[activePhone]) return [];
  if (!Array.isArray(users[activePhone].addresses)) users[activePhone].addresses = [];
  return users[activePhone].addresses;
}

function saveNewAddress() {
  const type = document.getElementById("addrType").value;
  const house = document.getElementById("addrHouse").value.trim();
  const street = document.getElementById("addrStreet").value.trim();
  const area = document.getElementById("addrArea").value.trim();
  const district = document.getElementById("addrDistrict").value.trim();
  const pincode = document.getElementById("addrPincode").value.trim();
  const lat = parseFloat(document.getElementById("addrLat").value) || null;
  const lng = parseFloat(document.getElementById("addrLng").value) || null;
  if (!house || !street || !district) return alert("Fill House, Street & District.");
  const addrs = getUserAddresses();
  addrs.push({ type, house, street, area, district, pincode, lat, lng });
  users[activePhone].addresses = addrs;
  selectedAddrIdx = addrs.length - 1;
  localStorage.setItem("chaso_users", JSON.stringify(users));
  renderAddresses();
  alert("Address saved!");
}
function renderAddresses() {
  const addrs = getUserAddresses();
  const listEl = document.getElementById("savedAddrList");
  const selEl = document.getElementById("addrSelect");
  if (!addrs.length) {
    listEl.innerHTML = `<small style="color:var(--muted)">No saved addresses.</small>`;
    selEl.innerHTML = `<option value="">No saved address</option>`;
    return;
  }
  listEl.innerHTML = addrs.map((a, i) => `
    <div class="addr-card ${i === selectedAddrIdx ? 'selected' : ''}" onclick="selectedAddrIdx=${i};renderAddresses();calcSummary();">
      <strong>${a.type}</strong> — ${a.house}, ${a.street}${a.area ? ', ' + a.area : ''}, ${a.district} ${a.pincode || ''}
    </div>
  `).join("");
  selEl.innerHTML = addrs.map((a, i) => `<option value="${i}" ${i === selectedAddrIdx ? 'selected' : ''}>${a.type}: ${a.house}, ${a.street}, ${a.district} ${a.pincode || ''}</option>`).join("");
}

function onSelectAddress() {
  const v = document.getElementById("addrSelect").value;
  if (v !== "") selectedAddrIdx = parseInt(v, 10);
  calcSummary();
}

function saveLinkToWhatsApp() {
  const txt = encodeURIComponent(`CHASO MOMOS Order Link: ${location.href}`);
  window.open(`https://wa.me/?text=${txt}`, "_blank");
}

function showScreen(id, btn, skipPush = false) {
  if (!activePhone && !["login", "register"].includes(id)) return openLogin();
  document.querySelectorAll(".screen").forEach(s => s.classList.remove("active"));
  document.getElementById(id).classList.add("active");
  activeScreenId = id;
  persistSession(activePhone, id);
  if (!skipPush && history && history.pushState) {
    try { history.pushState({ chasoScreen: id }, "", `#${id}`); } catch {}
  }
  if (btn) {
    document.querySelectorAll("#appTabs button").forEach(b => b.classList.remove("active"));
    btn.classList.add("active");
  }
  if (id === "checkout") { renderAddresses(); calcSummary(); toggleUpiBox(); }
  if (id === "track") { renderTrack(); setTimeout(initMap, 150); }
  if (id === "history") renderHistory();
  if (id === "addresses") renderAddresses();
}

window.addEventListener("popstate", function (ev) {
  if (!activePhone) return;
  const target = (ev.state && ev.state.chasoScreen) || "menu";
  const btns = document.querySelectorAll("#appTabs button");
  const idxMap = { menu: 0, checkout: 1, track: 2, history: 3, addresses: 4 };
  showScreen(target, btns[idxMap[target] ?? 0], true);
});

function toggleUpiBox() {
  const isUpi = document.getElementById("payMode").value === "UPI";
  document.getElementById("upiBox").style.display = isUpi ? "block" : "none";
  if (isUpi) {
    const s = calcSummary();
    const amt = s.items + (s.d.allowed ? s.d.fee : 0);
    document.getElementById("upiPayBtn").href = `upi://pay?pa=${encodeURIComponent(CFG.upiId)}&pn=${encodeURIComponent(CFG.brandName)}&am=${amt}&cu=INR`;
  }
}
function changeQty(k, d) { qty[k] = Math.max(0, qty[k] + d); document.getElementById("qty-" + k).textContent = qty[k]; calcSummary(); }
function totalPlates() { return qty.veg + qty.chk5 + qty.chk10; }
function itemsTotal() { return qty.veg * MENU.veg + qty.chk5 * MENU.chk5 + qty.chk10 * MENU.chk10; }
function haversineKm(a, b) {
  if (window.CHASO_ORDER_FLOW) return window.CHASO_ORDER_FLOW.haversineKm(a, b);
  const R = 6371, dLat = (b.lat - a.lat) * Math.PI / 180, dLng = (b.lng - a.lng) * Math.PI / 180;
  const x = Math.sin(dLat / 2) ** 2 + Math.cos(a.lat * Math.PI / 180) * Math.cos(b.lat * Math.PI / 180) * Math.sin(dLng / 2) ** 2;
  return R * 2 * Math.atan2(Math.sqrt(x), Math.sqrt(1 - x));
}

function calcDelivery(dist, plates, type) {
  if (type === "Pickup") return { fee: 0, allowed: true, note: "Self Pickup (Free)" };
  if (dist === null) return { fee: 0, allowed: true, note: "GPS pending (confirm on WhatsApp)" };
  if (dist <= CFG.delivery.freeRadiusKm) return { fee: 0, allowed: true, note: `${dist.toFixed(1)} km — Free Delivery` };
  if (dist <= CFG.delivery.comfortMaxKm) {
    const fee = plates >= CFG.delivery.freePlatesThreshold ? 0 : CFG.delivery.singlePlateFeeKm5To10;
    return { fee, allowed: true, note: `${dist.toFixed(1)} km — ${fee === 0 ? "2+ plates Free" : "1 plate ₹" + fee + " extra"}` };
  }
  if (dist <= CFG.delivery.maxRadiusKm) {
    const base = plates >= CFG.delivery.freePlatesThreshold ? 0 : CFG.delivery.singlePlateFeeKm5To10;
    const fee = (base || CFG.delivery.singlePlateFeeKm5To10) * CFG.delivery.doubleFeeMultiplierAbove10Km;
    return { fee, allowed: true, note: `${dist.toFixed(1)} km — 10–20 km Double fee (₹${fee})` };
  }
  return { fee: 0, allowed: false, note: `${dist.toFixed(1)} km — >${CFG.delivery.maxRadiusKm} km no delivery` };
}

function calcSummary() {
  const u = users[activePhone] || {};
  const addrs = getUserAddresses();
  const selAddr = addrs[selectedAddrIdx] || null;
  const addrText = selAddr ? `${selAddr.type}: ${selAddr.house}, ${selAddr.street}${selAddr.area ? ', ' + selAddr.area : ''}, ${selAddr.district} ${selAddr.pincode || ''}` : "No address saved";
  document.getElementById("chkNamePhone").textContent = `${u.name || ""} • ${u.phone || ""}`;
  document.getElementById("chkAddrText").textContent = addrText;

  const plates = totalPlates(), items = itemsTotal(), type = document.getElementById("orderType").value;
  const dist = (selAddr && selAddr.lat && selAddr.lng) ? haversineKm(CFG.stallCoords, { lat: selAddr.lat, lng: selAddr.lng }) : null;
  const d = calcDelivery(dist, plates, type);
  document.getElementById("distInfo").textContent = d.note;
  document.getElementById("sumPlates").textContent = plates;
  document.getElementById("sumItems").textContent = `₹${items}`;
  document.getElementById("sumDelivery").textContent = d.allowed ? `₹${d.fee}` : "N/A";
  const total = items + (d.allowed ? d.fee : 0);
  document.getElementById("sumTotal").textContent = `₹${total}`;
  const ready = new Date(Date.now() + PREP_MIN * 60000);
  document.getElementById("readyTime").value = ready.toLocaleTimeString([], { hour: "2-digit", minute: "2-digit", hour12: true });
  const upiBtn = document.getElementById("upiPayBtn");
  if (upiBtn) upiBtn.href = `upi://pay?pa=${encodeURIComponent(CFG.upiId)}&pn=${encodeURIComponent(CFG.brandName)}&am=${total}&cu=INR`;
  return { plates, items, d, selAddr, addrText, u, readyTime: document.getElementById("readyTime").value };
}

function goCheckout() {
  if (liveShop.mode && liveShop.mode !== "OPEN") return alert(`Shop is ${liveShop.mode}.`);
  showScreen("checkout", document.querySelectorAll("#appTabs button")[1]);
}

function placeOrder() {
  if (liveShop.mode && liveShop.mode !== "OPEN") return alert(`Shop is ${liveShop.mode}.`);
  const s = calcSummary();
  if (s.plates === 0) return alert("Select at least 1 plate.");
  if (document.getElementById("orderType").value === "Delivery" && !s.selAddr) return alert("Add a delivery address first.");
  if (!s.d.allowed) return alert(`>${CFG.delivery.maxRadiusKm} km no delivery. Call: ${CFG.supportPhone}`);

  const payMode = document.getElementById("payMode").value, orderType = document.getElementById("orderType").value;
  const orderId = "CS-" + Math.floor(1000 + Math.random() * 9000);
  const handoverCode = window.CHASO_ORDER_FLOW ? window.CHASO_ORDER_FLOW.getHandoverCode({ id: orderId }) : orderId.slice(-4);
  const order = {
    id: orderId, handoverCode, createdAt: Date.now(), readyTime: s.readyTime,
    name: s.u.name, phone: s.u.phone, addr: s.addrText, lat: s.selAddr?.lat || null, lng: s.selAddr?.lng || null,
    orderType, payMode, qty: { ...qty }, plates: s.plates, itemsTotal: s.items, deliveryFee: s.d.fee,
    total: s.items + s.d.fee, distNote: s.d.note, status: "Confirmed", cancelReason: ""
  };
  currentOrder = order; localStorage.setItem("chaso_active", JSON.stringify(order));
  historyOrders.unshift(order); localStorage.setItem("chaso_history", JSON.stringify(historyOrders));
  if (window.syncOrderToCloud) window.syncOrderToCloud(order).catch(() => {});
  if (window.watchOrderStatusInCloud) window.watchOrderStatusInCloud(order.id);
  const payLine = payMode === "UPI" ? `UPI (${CFG.upiId})` : "COD";
  const msg = `New Order - ${CFG.brandName} (${order.id})\nName: ${order.name}\nPhone: ${order.phone}\nAddress: ${order.addr}\nType: ${order.orderType}\nItems: Veg(${qty.veg}), Chk5(${qty.chk5}), Chk10(${qty.chk10})\nDistance: ${order.distNote}\nDelivery Fee: ₹${order.deliveryFee}\nTotal: ₹${order.total}\nPayment: ${payLine}\nReady By: ${order.readyTime}\nMap: ${order.lat && order.lng ? `https://maps.google.com/?q=${order.lat},${order.lng}` : "Not shared"}`;
  window.open(`https://wa.me/${CFG.ownerWhatsApp}?text=${encodeURIComponent(msg)}`, "_blank");
  showScreen("track", document.querySelectorAll("#appTabs button")[2]);
}

function renderCustomerCancelBannerHtml(o) {
  if (!o || o.status !== "Cancelled") return "";
  const dict = getLangDict();
  const reason = o.cancelReason || "Cancelled";
  const waHref = `https://wa.me/91${CFG.supportPhone}?text=${encodeURIComponent(`✕ Order #${o.id} shows CANCELLED. Reason: ${reason}`)}`;
  return `
    <div style="background:#fef2f2;border:1.5px solid #dc2626;color:#991b1b;border-radius:10px;padding:10px;margin-top:8px">
      <strong>${dict.orderCancelledTitle}</strong>
      <div style="font-size:12px;margin-top:4px">${dict.cancelReasonLbl} ${reason}</div>
      <a href="${waHref}" target="_blank" rel="noopener" style="display:inline-block;margin-top:6px;font-size:12px;font-weight:700;color:#dc2626">${dict.whatsappSupport}</a>
    </div>
  `;
}

function formatStatusBadge(status) {
  const dict = getLangDict();
  if (status === "Cancelled") return dict.statusCancelled || "✕ Cancelled";
  if (status === "Preparing" || status === "ConfirmedBySeller") return dict.statusPreparing || "Preparing Order";
  if (status === "PickedUp") return dict.statusPickedUp || "Rider Picked Up";
  if (status === "Delivered") return dict.statusDelivered || "Delivered";
  return status || "Confirmed";
}

function renderTrack() {
  if (!currentOrder) return;
  const o = currentOrder;
  const dict = getLangDict();
  const flow = window.CHASO_ORDER_FLOW;
  const eta = flow && o.lat && o.lng ? flow.estimateEtaMinutes(CFG.stallCoords, { lat: o.lat, lng: o.lng }) : null;
  const code = flow ? flow.getHandoverCode(o) : String(o.id).slice(-4);

  document.getElementById("trackOrderId").textContent = `Order #${o.id}`;
  document.getElementById("trackStatus").textContent = formatStatusBadge(o.status);
  document.getElementById("trackTimer").textContent =
    `Ready by ${o.readyTime} (${PREP_MIN}m prep) • Code: ${code}` + (o.status === "PickedUp" && eta ? ` • ETA ~${eta} min` : "");

  const area = document.getElementById("cancelArea");
  if (flow) flow.stopReverseCountdown();

  if (o.status === "Cancelled") {
    area.innerHTML = renderCustomerCancelBannerHtml(o);
  } else if (o.status === "Delivered") {
    area.innerHTML = `<div class="banner" style="background:#f0fdf4;border-color:#86efac;color:#166534">${dict.deliveredNote}</div>`;
  } else if (o.status === "PickedUp") {
    area.innerHTML = `<div class="banner" style="background:#eff6ff;border-color:#93c5fd;color:#1e40af">${dict.pickedUpNote}${eta ? ` (~${eta} min)` : ""}</div>`;
  } else if (o.status === "Preparing" || o.status === "ConfirmedBySeller") {
    area.innerHTML = `<div class="banner">${dict.preparingNote}</div>`;
  } else if (flow && flow.startReverseCountdown) {
    flow.startReverseCountdown(
      o,
      (rem, mmss) => {
        if (rem > 0) {
          area.innerHTML = `<button type="button" class="btn btn-outline" onclick="cancelOrder()">Cancel Order (${mmss} left)</button>`;
        }
      },
      () => {
        area.innerHTML = `<div class="banner">${dict.cancelClosedNote} — Call: <a href="tel:${CFG.supportPhone}">${CFG.supportPhone}</a></div>`;
      }
    );
  } else {
    const mins = (Date.now() - Number(o.createdAt || Date.now())) / 60000;
    if (mins <= CANCEL_WINDOW_MIN) {
      area.innerHTML = `<button type="button" class="btn btn-outline" onclick="cancelOrder()">Cancel Order (${Math.ceil(CANCEL_WINDOW_MIN - mins)}m left)</button>`;
    } else {
      area.innerHTML = `<div class="banner">${dict.cancelClosedNote} — Call: <a href="tel:${CFG.supportPhone}">${CFG.supportPhone}</a></div>`;
    }
  }

  document.getElementById("billText").textContent =
    `${CFG.brandName} BILL (#${o.id})\nCustomer: ${o.name} (${o.phone || "-"})\nAddress: ${o.addr}\nVeg 10pcs: ${o.qty.veg} | Chk 5pcs: ${o.qty.chk5} | Chk 10pcs: ${o.qty.chk10}\nItems: ₹${o.itemsTotal} | Delivery: ₹${o.deliveryFee} (${o.distNote})\nTotal: ₹${o.total} | Pay: ${o.payMode}\nStatus: ${formatStatusBadge(o.status)}${o.cancelReason ? `\nCancel Reason: ${o.cancelReason}` : ""}`;
  initMap();
}

function cancelOrder(presetReason) {
  if (!currentOrder) return;
  const locked = window.CHASO_ORDER_FLOW
    ? window.CHASO_ORDER_FLOW.isCancelLocked(currentOrder)
    : ((Date.now() - Number(currentOrder.createdAt || Date.now())) / 60000) > CANCEL_WINDOW_MIN;
  if (locked) return renderTrack();

  if (!presetReason) {
    const area = document.getElementById("cancelArea");
    if (!area) return;
    const dict = getLangDict();
    area.innerHTML = `
      <div style="background:#fef2f2;border:1.5px solid #dc2626;border-radius:10px;padding:10px;margin-top:8px">
        <strong style="color:#991b1b">${dict.selectCancelReason}</strong>
        ${CUSTOMER_CANCEL_REASONS.map(r =>
          `<button type="button" class="btn btn-outline" style="margin-top:6px;text-align:left" onclick="handleCustomerCancelReason('${r.replace(/'/g, "\\'")}')">${r}</button>`
        ).join("")}
        <button type="button" class="btn btn-outline" style="margin-top:6px" onclick="renderTrack()">${dict.keepOrder}</button>
      </div>
    `;
    return;
  }
  currentOrder.status = "Cancelled";
  currentOrder.cancelReason = presetReason;
  localStorage.setItem("chaso_active", JSON.stringify(currentOrder));
  historyOrders = historyOrders.map(x => x.id === currentOrder.id ? currentOrder : x);
  localStorage.setItem("chaso_history", JSON.stringify(historyOrders));
  if (window.syncOrderToCloud) window.syncOrderToCloud(currentOrder).catch(() => {});
  const msg = `✕ ORDER CANCELLED - ${CFG.brandName} (${currentOrder.id})\nCustomer: ${currentOrder.name} (${currentOrder.phone || "-"})\nReason: ${currentOrder.cancelReason}\nItems: Veg(${currentOrder.qty.veg}), Chk5(${currentOrder.qty.chk5}), Chk10(${currentOrder.qty.chk10})\nTotal: ₹${currentOrder.total}`;
  window.open(`https://wa.me/${CFG.ownerWhatsApp}?text=${encodeURIComponent(msg)}`, "_blank");
  renderTrack();
}

function handleCustomerCancelReason(reason) {
  if (reason === "Other reason") {
    const area = document.getElementById("cancelArea");
    if (!area) return;
    area.innerHTML = `
      <div style="background:#fef2f2;border:1.5px solid #dc2626;border-radius:10px;padding:10px;margin-top:8px">
        <strong style="color:#991b1b">Type your reason:</strong>
        <input id="customCustCancelInput" placeholder="Enter reason" style="margin-top:6px" />
        <div style="display:flex;gap:6px;margin-top:6px">
          <button type="button" class="btn btn-primary" style="margin:0" onclick="submitCustomCustomerCancel()">Confirm Cancel</button>
          <button type="button" class="btn btn-outline" style="margin:0" onclick="renderTrack()">Back</button>
        </div>
      </div>
    `;
    return;
  }
  cancelOrder(reason);
}

function submitCustomCustomerCancel() {
  const val = (document.getElementById("customCustCancelInput")?.value || "").trim();
  cancelOrder(val || "Other reason");
}

function initMap() {
  if (typeof L === "undefined") return;
  if (!map) {
    map = L.map("map").setView([CFG.stallCoords.lat, CFG.stallCoords.lng], 13);
    L.tileLayer("https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png", { maxZoom: 19 }).addTo(map);
    const pinIcon = L.divIcon({ className: "", html: `<div class="shop-pin">🥟 ${CFG.brandName}</div>`, iconSize: [110, 28], iconAnchor: [55, 14] });
    stallMarker = L.marker([CFG.stallCoords.lat, CFG.stallCoords.lng], { icon: pinIcon }).addTo(map);
  }
  map.invalidateSize();
  if (currentOrder?.lat && currentOrder?.lng) {
    if (custMarker) map.removeLayer(custMarker);
    custMarker = L.marker([currentOrder.lat, currentOrder.lng]).addTo(map).bindPopup("Customer");

    const points = [[CFG.stallCoords.lat, CFG.stallCoords.lng], [currentOrder.lat, currentOrder.lng]];
    if (routeLine) map.removeLayer(routeLine);
    routeLine = L.polyline(points, { color: "#8e1616", weight: 4, dashArray: "6,6" }).addTo(map);

    if (riderMarker) map.removeLayer(riderMarker);
    const progress = currentOrder.status === "Delivered" ? 1 : (currentOrder.status === "PickedUp" ? 0.65 : 0);
    const riderLat = CFG.stallCoords.lat + (currentOrder.lat - CFG.stallCoords.lat) * progress;
    const riderLng = CFG.stallCoords.lng + (currentOrder.lng - CFG.stallCoords.lng) * progress;
    const riderIcon = L.divIcon({ className: "", html: `<div class="shop-pin" style="background:#16a34a;color:#fff">🛵 Rider</div>`, iconSize: [74, 26], iconAnchor: [37, 13] });
    riderMarker = L.marker([riderLat, riderLng], { icon: riderIcon }).addTo(map);

    map.fitBounds(points, { padding: [30, 30] });
  }
}
function setRating(n) { ratingVal = n; document.querySelectorAll("#starBox span").forEach((s, i) => s.classList.toggle("active", i < n)); }
function saveReview() {
  const c = document.getElementById("reviewComment").value.trim();
  if (!ratingVal) return alert("Select stars");
  const r = JSON.parse(localStorage.getItem("chaso_reviews") || "[]");
  r.unshift({ orderId: currentOrder?.id || "N/A", rating: ratingVal, comment: c, at: new Date().toLocaleString() });
  localStorage.setItem("chaso_reviews", JSON.stringify(r));
  alert("Thanks for rating!");
}

function renderHistory() {
  const b = document.getElementById("historyList");
  const dict = getLangDict();
  b.innerHTML = historyOrders.length
    ? historyOrders.map((o, idx) => `<div class="card" onclick="showHistoryDetail(${idx})" style="cursor:pointer"><div style="display:flex;justify-content:space-between"><strong>#${o.id}</strong><span class="pill" style="${o.status === "Cancelled" ? "background:#fee2e2;color:#991b1b" : ""}">${formatStatusBadge(o.status)}</span></div><div style="font-size:12px;color:var(--muted);margin-top:4px">${o.name} • ${o.plates} plates • ₹${o.total} (${o.payMode})</div>${renderCustomerCancelBannerHtml(o)}</div>`).join("")
    : `<div class="card">${dict.noOrdersYet}</div>`;
}

function showHistoryDetail(idx) {
  const o = historyOrders[idx]; if (!o) return;
  document.getElementById("historyDetail").innerHTML = `<strong>#${o.id} — ${formatStatusBadge(o.status)}</strong><pre style="white-space:pre-wrap;font-size:12px;margin:6px 0 0">Address: ${o.addr}\nItems: Veg(${o.qty.veg}), Chk5(${o.qty.chk5}), Chk10(${o.qty.chk10})\nDelivery: ₹${o.deliveryFee} (${o.distNote})\nTotal: ₹${o.total} | Pay: ${o.payMode}${o.cancelReason ? `\nCancel Reason: ${o.cancelReason}` : ""}</pre>${renderCustomerCancelBannerHtml(o)}`;
}

window.onCloudOrderStatusUpdate = function (cloudOrder) {
  if (!cloudOrder || !cloudOrder.id) return;
  if (currentOrder && currentOrder.id === cloudOrder.id) {
    currentOrder = { ...currentOrder, ...cloudOrder };
    localStorage.setItem("chaso_active", JSON.stringify(currentOrder));
    if (document.getElementById("track")?.classList.contains("active")) renderTrack();
  }
  historyOrders = historyOrders.map(o => o.id === cloudOrder.id ? { ...o, ...cloudOrder } : o);
  localStorage.setItem("chaso_history", JSON.stringify(historyOrders));
  if (document.getElementById("history")?.classList.contains("active")) renderHistory();
};

const savedLang = localStorage.getItem("chaso_lang") || "en";
document.getElementById("langSelect").value = savedLang;
changeLang(savedLang);

const restoredPhone = sessionStorage.getItem("chaso_active_phone") || localStorage.getItem("chaso_last_phone") || "";
const restoredScreen = sessionStorage.getItem("chaso_active_screen") || "menu";
if (restoredPhone && users[restoredPhone]) {
  activePhone = restoredPhone;
  enterApp(users[restoredPhone], restoredScreen);
} else {
  openLogin();
}
