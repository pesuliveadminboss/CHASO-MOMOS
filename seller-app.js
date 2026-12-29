const SELLER_AUTH = Object.freeze({ phone: "6381528154", pin: "7237", name: "CHANDRAN" });
const SK = Object.freeze({
  orders: "chaso_orders_v1",
  shopCtrl: "chaso_shop_control",
  stall: "chaso_stall_v1",
  prices: "chaso_prices_v1",
  unlocked: "chaso_seller_unlocked_v1",
  filterMode: "chaso_seller_filter_mode",
  filterDate: "chaso_seller_filter_date",
  periodMode: "chaso_seller_period_mode",
  editingMenuId: "chaso_editing_menu_id"
});

let selectedStatusMode = "OPEN";
let expandedOrderId = null;
let sellerTickTimer = null;
let sellerAudioUnlocked = false;
const alertedOrderIds = new Set();
const alertedCancelledIds = new Set();

const sRead = (k, f) => { try { return JSON.parse(localStorage.getItem(k) || JSON.stringify(f)); } catch { return f; } };
const sWrite = (k, v) => localStorage.setItem(k, JSON.stringify(v));

function getOrders() { return sRead(SK.orders, []); }
function saveOrders(list) { sWrite(SK.orders, list); }

function getShopCtrl() {
  return Object.assign({
    mode: "OPEN",
    openTime: "16:00",
    closeTime: "19:00",
    daysLabel: "Mon - Sat",
    pickupOnly: false,
    leaveMsg: "",
    updatedAt: ""
  }, sRead(SK.shopCtrl, {}));
}

function getSyncedCancelWindowMinutes() {
  const rules = (window.CHASO_DELIVERY_ENGINE && typeof window.CHASO_DELIVERY_ENGINE.getDeliveryRules === "function")
    ? window.CHASO_DELIVERY_ENGINE.getDeliveryRules()
    : null;
  const raw = rules ? Number(rules.cancelWindowMinutes) : 3;
  return Number.isFinite(raw) && raw > 0 ? raw : 3;
}

function getOrderCancelRemainingMs(order, nowMs) {
  const now = nowMs || Date.now();
  const windowMs = getSyncedCancelWindowMinutes() * 60 * 1000;
  const createdMs = Date.parse((order && order.createdAt) || "") || now;
  return Math.max(0, windowMs - Math.max(0, now - createdMs));
}

function formatSellerCountdown(ms) {
  const totalSec = Math.ceil(Math.max(0, Number(ms) || 0) / 1000);
  const mins = String(Math.floor(totalSec / 60)).padStart(2, "0");
  const secs = String(totalSec % 60).padStart(2, "0");
  return `${mins}:${secs}`;
}

function unlockSellerAudioContext() {
  sellerAudioUnlocked = true;
  try {
    const AudioCtx = window.AudioContext || window.webkitAudioContext;
    if (AudioCtx && !window.__chasoSellerAudioCtx) {
      window.__chasoSellerAudioCtx = new AudioCtx();
    }
    if (window.__chasoSellerAudioCtx && window.__chasoSellerAudioCtx.state === "suspended") {
      window.__chasoSellerAudioCtx.resume().catch(() => {});
    }
  } catch (_) {}
}

function playSellerBellTone() {
  try {
    const AudioCtx = window.AudioContext || window.webkitAudioContext;
    if (!AudioCtx) return;
    const ctx = window.__chasoSellerAudioCtx || new AudioCtx();
    window.__chasoSellerAudioCtx = ctx;
    if (ctx.state === "suspended") ctx.resume().catch(() => {});
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = "sine";
    osc.frequency.value = 1046.5;
    gain.gain.setValueAtTime(0.25, ctx.currentTime);
    gain.gain.exponentialRampToValueAtTime(0.001, ctx.currentTime + 0.45);
    osc.connect(gain);
    gain.connect(ctx.destination);
    osc.start();
    osc.stop(ctx.currentTime + 0.46);
  } catch (_) {}
}

function speakSellerAlert(message) {
  const text = String(message || "").trim();
  if (!text) return;
  playSellerBellTone();
  try {
    if ("speechSynthesis" in window) {
      window.speechSynthesis.cancel();
      const u = new SpeechSynthesisUtterance(text);
      u.lang = "en-US";
      u.rate = 1.0;
      u.volume = 1.0;
      window.speechSynthesis.speak(u);
    }
  } catch (_) {}
}

function syncOrderVoiceAlerts(orders, initialSeed) {
  const list = Array.isArray(orders) ? orders : [];
  for (const o of list) {
    if (!o || !o.id) continue;
    const idStr = String(o.id);
    const st = String(o.status || "").toUpperCase();
    if (initialSeed) {
      alertedOrderIds.add(idStr);
      if (st === "CANCELLED") alertedCancelledIds.add(idStr);
      continue;
    }
    if (!alertedOrderIds.has(idStr)) {
      alertedOrderIds.add(idStr);
      if (st === "CANCELLED") {
        alertedCancelledIds.add(idStr);
        speakSellerAlert("Cancel your order");
      } else {
        speakSellerAlert("Your order is coming");
      }
      continue;
    }
    if (st === "CANCELLED" && !alertedCancelledIds.add(idStr) === false) {
      // handled below
    }
    if (st === "CANCELLED" && !alertedCancelledIds.has(idStr)) {
      alertedCancelledIds.add(idStr);
      speakSellerAlert("Cancel your order");
    }
  }
}

function to24Hour(hour12, minStr, ampm) {
  let h = parseInt(hour12, 10) || 12;
  const m = String(minStr || "00").padStart(2, "0");
  const period = String(ampm || "PM").toUpperCase();
  if (period === "AM") {
    if (h === 12) h = 0;
  } else {
    if (h !== 12) h += 12;
  }
  return `${String(h).padStart(2, "0")}:${m}`;
}

function from24HourTo12(hhmm) {
  const parts = String(hhmm || "16:00").split(":");
  let h = parseInt(parts[0], 10);
  if (isNaN(h)) h = 16;
  const rawMin = parseInt(parts[1], 10) || 0;
  const snaps = [0, 15, 30, 45];
  const min = snaps.reduce((prev, curr) => (Math.abs(curr - rawMin) < Math.abs(prev - rawMin) ? curr : prev), 0);
  const ampm = h >= 12 ? "PM" : "AM";
  let h12 = h % 12;
  if (h12 === 0) h12 = 12;
  return { hour12: String(h12), min12: String(min).padStart(2, "0"), ampm };
}

function apply24HrTo12HrPickers(open24, close24) {
  const o = from24HourTo12(open24);
  const c = from24HourTo12(close24);
  const setVal = (id, v) => { const el = document.getElementById(id); if (el) el.value = v; };
  setVal("openHour12", o.hour12);
  setVal("openMin12", o.min12);
  setVal("openAmPm", o.ampm);
  setVal("closeHour12", c.hour12);
  setVal("closeMin12", c.min12);
  setVal("closeAmPm", c.ampm);
  setVal("openTime", open24 || "16:00");
  setVal("closeTime", close24 || "19:00");
}

function syncTimeFrom12Hr() {
  const open24 = to24Hour(
    document.getElementById("openHour12")?.value || "4",
    document.getElementById("openMin12")?.value || "00",
    document.getElementById("openAmPm")?.value || "PM"
  );
  const close24 = to24Hour(
    document.getElementById("closeHour12")?.value || "7",
    document.getElementById("closeMin12")?.value || "00",
    document.getElementById("closeAmPm")?.value || "PM"
  );
  const openEl = document.getElementById("openTime");
  const closeEl = document.getElementById("closeTime");
  if (openEl) openEl.value = open24;
  if (closeEl) closeEl.value = close24;
  calcHours();
}

function unlockSeller() {
  unlockSellerAudioContext();
  const phone = (document.getElementById("sellerPhoneInput")?.value || "").trim();
  const pin = (document.getElementById("sellerPinInput")?.value || "").trim();
  if (phone !== SELLER_AUTH.phone || pin !== SELLER_AUTH.pin) {
    alert("Invalid Seller Phone or PIN.");
    return;
  }
  localStorage.setItem(SK.unlocked, "1");
  showDashboard();
}

function logoutSeller() {
  localStorage.removeItem(SK.unlocked);
  document.getElementById("dash").style.display = "none";
  document.getElementById("lockBox").style.display = "block";
  document.getElementById("lockBtn").style.display = "none";
  document.getElementById("sellerSub").textContent = "CHANDRAN • Locked";
}

function showDashboard() {
  document.getElementById("lockBox").style.display = "none";
  document.getElementById("dash").style.display = "block";
  document.getElementById("lockBtn").style.display = "inline-block";
  document.getElementById("sellerSub").textContent = "CHANDRAN • Unlocked";
  hydrateControls();
  syncOrderVoiceAlerts(getOrders(), true);
  renderAllSeller();
}

function hydrateControls() {
  const ctrl = getShopCtrl();
  selectStatusMode(ctrl.mode || "OPEN");
  const daysEl = document.getElementById("shopDaysInput");
  const pickupEl = document.getElementById("pickupOnlyToggle");
  const leaveEl = document.getElementById("leaveMsgInput");
  if (daysEl) daysEl.value = ctrl.daysLabel || "Mon - Sat";
  if (pickupEl) pickupEl.checked = !!ctrl.pickupOnly;
  if (leaveEl) leaveEl.value = ctrl.leaveMsg || "";
  apply24HrTo12HrPickers(ctrl.openTime || "16:00", ctrl.closeTime || "19:00");
  calcHours();

  const stall = sRead(SK.stall, { address: "Padiyur, Kangayam Road, Tiruppur", lat: 11.08515, lng: 77.47680 });
  const addrEl = document.getElementById("stallAddrInput");
  const latEl = document.getElementById("stallLatInput");
  const lngEl = document.getElementById("stallLngInput");
  if (addrEl) addrEl.value = stall.address || "";
  if (latEl) latEl.value = stall.lat || "";
  if (lngEl) lngEl.value = stall.lng || "";

  if (window.CHASO_SELLER_OPS) {
    const targetEl = document.getElementById("dailyTargetInput");
    const rateEl = document.getElementById("perPieceRateInput");
    if (targetEl) targetEl.value = String(window.CHASO_SELLER_OPS.getDailyTargetMomos());
    if (rateEl) rateEl.value = String(window.CHASO_SELLER_OPS.getPerPieceRate());
  }

  const refDate = getActiveDateKey();
  if (window.CHASO_SELLER_OPS) {
    const exp = window.CHASO_SELLER_OPS.getDailyExpense(refDate);
    const matEl = document.getElementById("expenseMaterialsInput");
    const fuelEl = document.getElementById("expenseFuelInput");
    if (matEl) matEl.value = String(exp.materials);
    if (fuelEl) fuelEl.value = String(exp.fuel);
  }
}

function selectStatusMode(mode) {
  selectedStatusMode = String(mode || "OPEN").toUpperCase();
  ["OPEN", "CLOSED", "LEAVE"].forEach((m) => {
    const el = document.getElementById(`opt-${m}`);
    if (!el) return;
    el.className = "status-opt";
    if (m === selectedStatusMode) {
      el.classList.add(m === "OPEN" ? "active-open" : m === "CLOSED" ? "active-closed" : "active-leave");
    }
  });
  const pill = document.getElementById("liveStatusPill");
  if (pill) pill.textContent = selectedStatusMode;
}

function calcHours() {
  const openVal = document.getElementById("openTime")?.value || "16:00";
  const closeVal = document.getElementById("closeTime")?.value || "19:00";
  const daysVal = (document.getElementById("shopDaysInput")?.value || "Mon - Sat").trim();
  const flow = window.CHASO_ORDER_FLOW;
  const open12 = flow ? flow.format12Hour(openVal) : openVal;
  const close12 = flow ? flow.format12Hour(closeVal) : closeVal;

  const [oh, om] = openVal.split(":").map(Number);
  const [ch, cm] = closeVal.split(":").map(Number);
  let diffHrs = ((ch * 60 + cm) - (oh * 60 + om)) / 60;
  if (isNaN(diffHrs)) diffHrs = 0;
  if (diffHrs < 0) diffHrs += 24;

  const note = document.getElementById("hoursText");
  if (note) note.textContent = `${daysVal} • ${open12} - ${close12} (${diffHrs.toFixed(1)} hrs)`;
}

function saveShopStatus() {
  syncTimeFrom12Hr();
  const ctrl = {
    mode: selectedStatusMode,
    openTime: document.getElementById("openTime")?.value || "16:00",
    closeTime: document.getElementById("closeTime")?.value || "19:00",
    daysLabel: (document.getElementById("shopDaysInput")?.value || "Mon - Sat").trim(),
    pickupOnly: !!document.getElementById("pickupOnlyToggle")?.checked,
    leaveMsg: (document.getElementById("leaveMsgInput")?.value || "").trim(),
    updatedAt: new Date().toISOString()
  };
  sWrite(SK.shopCtrl, ctrl);
  localStorage.setItem("chaso_shop_status", JSON.stringify(ctrl));
  const note = document.getElementById("statusSavedNote");
  if (note) note.textContent = `Updated at ${new Date().toLocaleTimeString([], { hour: "2-digit", minute: "2-digit", hour12: true })}`;
  if (window.syncShopStatusToCloud) {
    window.syncShopStatusToCloud(ctrl).catch(() => {});
  }
}

function saveDailyTarget() {
  if (!window.CHASO_SELLER_OPS) return;
  const t = document.getElementById("dailyTargetInput")?.value;
  const r = document.getElementById("perPieceRateInput")?.value;
  window.CHASO_SELLER_OPS.setDailyTargetMomos(t);
  if (typeof r !== "undefined" && r !== "") {
    window.CHASO_SELLER_OPS.setPerPieceRate(r);
  }
  renderSummaryAndOrders();
}

function saveDailyExpenses() {
  if (!window.CHASO_SELLER_OPS) return;
  const mat = document.getElementById("expenseMaterialsInput")?.value || 0;
  const fuel = document.getElementById("expenseFuelInput")?.value || 0;
  window.CHASO_SELLER_OPS.saveDailyExpense(getActiveDateKey(), mat, fuel);
  renderSummaryAndOrders();
  alert("Investment & expenses confirmed!");
}

function saveTipPresetsFromSeller(presetsCsv) {
  if (!window.CHASO_DELIVERY_ENGINE) return null;
  const list = String(presetsCsv || "")
    .split(",")
    .map((x) => Math.max(1, parseInt(x.trim(), 10) || 0))
    .filter(Boolean);
  return window.CHASO_DELIVERY_ENGINE.updateTipPresets(list.length ? list : [10, 20, 30, 50]);
}

function addTipPresetFromSeller(amount) {
  if (!window.CHASO_DELIVERY_ENGINE) return null;
  return window.CHASO_DELIVERY_ENGINE.addCustomTipPreset(amount);
}

function handleMenuPhotoUpload(input) {
  const file = input && input.files && input.files[0];
  if (!file) return;
  const reader = new FileReader();
  reader.onload = function (e) {
    const photoEl = document.getElementById("newMenuPhoto");
    if (photoEl && e.target && e.target.result) {
      photoEl.value = e.target.result;
    }
  };
  reader.readAsDataURL(file);
}

function autoFillMenuPhotoPreview() {
  if (!window.CHASO_SELLER_OPS) return;
  const name = (document.getElementById("newMenuName")?.value || "").trim();
  const type = (document.getElementById("newMenuType")?.value || "VEG").toUpperCase();
  const photoEl = document.getElementById("newMenuPhoto");
  if (!photoEl) return;
  const cur = (photoEl.value || "").trim();
  if (!cur || cur.startsWith("./momos-")) {
    photoEl.value = window.CHASO_SELLER_OPS.resolveAutoPhotoByName(name, type, 0);
  }
}

function addOrUpdateMenuItem() {
  if (!window.CHASO_SELLER_OPS) return;
  const editId = localStorage.getItem(SK.editingMenuId) || "";
  const name = (document.getElementById("newMenuName")?.value || "").trim();
  const type = (document.getElementById("newMenuType")?.value || "VEG").toUpperCase();
  const bestseller = !!document.getElementById("newMenuBestseller")?.checked;
  const pieces = Math.max(1, parseInt(document.getElementById("newMenuPieces")?.value || "10", 10) || 10);
  const price = Number(document.getElementById("newMenuPrice")?.value || 0);
  const photo = (document.getElementById("newMenuPhoto")?.value || "").trim();
  if (!name) return alert("Enter item name.");

  window.CHASO_SELLER_OPS.upsertMenuItem({
    id: editId || undefined,
    name,
    type,
    bestseller,
    pieces,
    price,
    photo
  });
  localStorage.removeItem(SK.editingMenuId);
  document.getElementById("newMenuName").value = "";
  const typeEl = document.getElementById("newMenuType");
  if (typeEl) typeEl.value = "VEG";
  const bestEl = document.getElementById("newMenuBestseller");
  if (bestEl) bestEl.checked = false;
  const pcsEl = document.getElementById("newMenuPieces");
  if (pcsEl) pcsEl.value = "10";
  const fileEl = document.getElementById("newMenuPhotoFile");
  if (fileEl) fileEl.value = "";
  const photoEl = document.getElementById("newMenuPhoto");
  if (photoEl) photoEl.value = "./momos-1.png";
  const saveBtn = document.getElementById("menuSaveBtn");
  if (saveBtn) saveBtn.textContent = "Add / Save Menu Item";
  renderEditableMenuList();
}

function startEditMenuItem(id) {
  if (!window.CHASO_SELLER_OPS) return;
  const item = window.CHASO_SELLER_OPS.getMenuItems().find((x) => x.id === id);
  if (!item) return;
  localStorage.setItem(SK.editingMenuId, id);
  document.getElementById("newMenuName").value = item.name;
  const typeEl = document.getElementById("newMenuType");
  if (typeEl) typeEl.value = item.type === "COMBO" ? "COMBO" : item.type === "NON_VEG" ? "NON_VEG" : "VEG";
  const bestEl = document.getElementById("newMenuBestseller");
  if (bestEl) bestEl.checked = !!item.bestseller;
  document.getElementById("newMenuPieces").value = String(item.pieces);
  document.getElementById("newMenuPrice").value = String(item.price);
  const photoEl = document.getElementById("newMenuPhoto");
  if (photoEl) photoEl.value = item.photo || "./momos-1.png";
  const saveBtn = document.getElementById("menuSaveBtn");
  if (saveBtn) saveBtn.textContent = "Update Item";
}

function removeMenuItem(id) {
  if (!window.CHASO_SELLER_OPS) return;
  window.CHASO_SELLER_OPS.deleteMenuItem(id);
  renderEditableMenuList();
}

function renderEditableMenuList() {
  const box = document.getElementById("dynamicMenuList");
  if (!box || !window.CHASO_SELLER_OPS) return;
  const items = window.CHASO_SELLER_OPS.getMenuItems();
  box.innerHTML = items.map((it) => {
    const typeTag = it.type === "COMBO" ? "Veg + Non-Veg Combo" : it.type === "NON_VEG" ? "Non-Veg" : "Veg";
    const bestTag = it.bestseller ? " • Best Seller" : "";
    return `
      <div class="stat" style="margin-top:8px;display:flex;justify-content:space-between;align-items:center;gap:8px">
        <div>
          <strong>${it.name}</strong>
          <div class="note" style="margin:2px 0 0">${typeTag}${bestTag} • ${it.pieces} pcs • ₹${it.price}</div>
        </div>
        <div style="display:flex;gap:6px">
          <button type="button" class="btn btn-outline" onclick="startEditMenuItem('${it.id}')">Edit</button>
          <button type="button" class="btn btn-red" onclick="removeMenuItem('${it.id}')">Delete</button>
        </div>
      </div>
    `;
  }).join("");
}

function fetchStallGPS() {
  if (!navigator.geolocation) return alert("GPS not supported");
  navigator.geolocation.getCurrentPosition((pos) => {
    document.getElementById("stallLatInput").value = pos.coords.latitude.toFixed(6);
    document.getElementById("stallLngInput").value = pos.coords.longitude.toFixed(6);
  }, () => alert("Allow GPS permission"));
}

function saveStallSetup() {
  const stall = {
    address: (document.getElementById("stallAddrInput")?.value || "").trim(),
    lat: parseFloat(document.getElementById("stallLatInput")?.value) || 11.08515,
    lng: parseFloat(document.getElementById("stallLngInput")?.value) || 77.47680
  };
  sWrite(SK.stall, stall);
  alert("Stall saved!");
}

function getActiveDateKey() {
  const mode = localStorage.getItem(SK.filterMode) || "TODAY";
  const picked = localStorage.getItem(SK.filterDate) || "";
  if (picked) return picked;
  if (!window.CHASO_SELLER_OPS) return new Date().toISOString().slice(0, 10);
  if (mode === "YESTERDAY") return window.CHASO_SELLER_OPS.dateKeyFromOffset(-1);
  if (mode === "TOMORROW") return window.CHASO_SELLER_OPS.dateKeyFromOffset(1);
  return window.CHASO_SELLER_OPS.dateKeyFromOffset(0);
}

function setOrderFilterMode(mode) {
  localStorage.setItem(SK.filterMode, mode);
  localStorage.removeItem(SK.filterDate);
  hydrateControls();
  renderSummaryAndOrders();
}

function setOrderFilterDate(val) {
  if (val) localStorage.setItem(SK.filterDate, val);
  else localStorage.removeItem(SK.filterDate);
  hydrateControls();
  renderSummaryAndOrders();
}

function setPeriodMode(mode) {
  localStorage.setItem(SK.periodMode, mode);
  renderSummaryAndOrders();
}

function renderSummaryAndOrders() {
  if (!window.CHASO_SELLER_OPS) return;
  const orders = getOrders();
  const dateKey = getActiveDateKey();
  const sum = window.CHASO_SELLER_OPS.buildDailySummary(orders, dateKey);
  const periodMode = localStorage.getItem(SK.periodMode) || "MONTHLY";
  const period = window.CHASO_SELLER_OPS.buildPeriodSummary(orders, periodMode, dateKey);

  const balanceMomos = Math.max(0, Number(sum.targetMomos || 0) - Number(sum.totalMomos || 0));
  const soldAmount = Number(sum.rateCalculatedSales || 0);

  const setText = (id, v) => { const el = document.getElementById(id); if (el) el.textContent = v; };
  setText("activeDateBadge", dateKey);
  setText("sellerInboxBadge", `₹ ${sum.grossIncome}`);
  setText("periodIncomeVal", `₹${period.totalIncome}`);
  setText("periodDaysList", period.days.map((d) => `${d.label}: ₹${d.income}`).join(" | ") || "No data");
  setText("yourIncomeVal", `₹${sum.grossIncome}`);
  setText("totalMomosSoldVal", `${sum.totalMomos} Momos`);
  setText("confirmedDeliveriesVal", String(sum.confirmedDeliveryCount));
  setText("cancelledOrdersVal", String(sum.cancelledOrders));
  setText("bikeDeliveryFeeVal", `₹${sum.deliveryFees}`);
  setText("totalExpensesVal", `₹${sum.expenses.total}`);
  setText("remainingNetProfitVal", `₹${sum.remainingNetProfit}`);
  setText("todayTargetText", `Target: ${sum.targetMomos} • Sold: ${sum.totalMomos} • Balance: ${balanceMomos} • Sales: ₹${soldAmount}`);
  setText("rateCalcText", `₹${sum.pieceRate} / pc`);
  setText("cashCollectedVal", `₹${sum.cashCollected}`);
  setText("upiCollectedVal", `₹${sum.upiCollected}`);

  const bar = document.getElementById("targetProgressBar");
  if (bar) bar.style.width = `${sum.targetPct}%`;

  const breakdownBox = document.getElementById("itemBreakdownList");
  if (breakdownBox) {
    breakdownBox.innerHTML = sum.itemBreakdown.map((b) => `
      <div class="summary-line"><span>${b.name} (${b.momos} pcs)</span><strong>₹${b.amount}</strong></div>
    `).join("") || '<div class="note">No delivered/active items for selected date.</div>';
  }

  const logBox = document.getElementById("shiftLogBox");
  if (logBox) {
    logBox.innerHTML = sum.shiftLog.map((row) => `
      <div class="summary-line" style="font-size:12px">
        <span>${row.time} • #${row.id} • ${row.momos} pcs • <strong>${row.name || row.label}</strong></span>
        <strong>₹${row.amount}</strong>
      </div>
    `).join("") || '<div class="note">No orders in shift log.</div>';
  }

  renderOrdersList(orders);
}

function renderOrdersList(orders) {
  const wrap = document.getElementById("ordersList");
  if (!wrap) return;
  const mode = localStorage.getItem(SK.filterMode) || "ALL";
  const pickedDate = localStorage.getItem(SK.filterDate) || "";
  const flow = window.CHASO_ORDER_FLOW;
  const dict = (window.CHASO_I18N && window.CHASO_I18N.en) || {};
  const reasons = dict.sellerCancelReasons || ["Out of stock"];
  const cancelMins = getSyncedCancelWindowMinutes();

  const filtered = orders.filter((o) => {
    const st = String(o.status || "").toUpperCase();
    if (pickedDate && String(o.createdAt || "").slice(0, 10) !== pickedDate) return false;
    if (mode === "TODAY") return String(o.createdAt || "").slice(0, 10) === window.CHASO_SELLER_OPS.dateKeyFromOffset(0);
    if (mode === "YESTERDAY") return String(o.createdAt || "").slice(0, 10) === window.CHASO_SELLER_OPS.dateKeyFromOffset(-1);
    if (mode === "CONFIRMED_DELIVERED") return st === "CONFIRMED" || st === "PREPARING" || st === "PICKED_UP" || st === "DELIVERED";
    if (mode === "CANCELLED") return st === "CANCELLED";
    return true;
  });

  wrap.innerHTML = filtered.map((o) => {
    const st = String(o.status || "PLACED").toUpperCase();
    const isDelivered = st === "DELIVERED";
    const isCancelled = st === "CANCELLED";
    const remMs = getOrderCancelRemainingMs(o, Date.now());
    const cancelExpired = remMs <= 0;
    const remText = cancelExpired ? "Expired" : formatSellerCountdown(remMs);
    const canConfirm = !isDelivered && !isCancelled && st === "PLACED" && cancelExpired;
    const canPickup = !isDelivered && !isCancelled && (st === "PREPARING" || st === "CONFIRMED");
    const canDeliver = !isDelivered && !isCancelled && (st === "PICKED_UP" || st === "OUT_FOR_DELIVERY");
    const canCancel = !isDelivered && !isCancelled;
    const code = o.deliveryCode || (flow ? flow.generateDeliveryCode(o.id) : "1234");
    const isOpen = expandedOrderId === o.id;
    const tipLine = Number(o.deliveryTip || 0) > 0 ? `<div>🛵 Delivery Tip (UPI): <strong>₹${o.deliveryTip}</strong></div>` : "";
    const noteLine = o.cookingInstruction ? `<div>🍽️ Cooking Instruction: <strong>${o.cookingInstruction}</strong></div>` : "";

    return `
      <div class="card">
        <div class="order-head" onclick="toggleOrderExpand('${o.id}')">
          <div>
            <strong>#${o.id} • ${o.customerName || "Customer"}</strong>
            <div class="note" style="margin:2px 0 0">₹${o.total || 0} • ${o.payMode || "COD"} • Code: <strong>${code}</strong></div>
          </div>
          <span class="pill">${st}</span>
        </div>
        <div class="order-detail" style="display:${isOpen ? "block" : "none"}">
          <div class="detail-box">
            <div>Phone: ${o.customerPhone || "-"}</div>
            <div>Timer left (${cancelMins}m): ${remText}</div>
            ${noteLine}
            ${tipLine}
            <div class="item-lines">${(o.items || []).map((x) => `${x.name} x${x.qty} = ₹${x.subtotal}`).join("<br/>")}</div>
          </div>
          <label>Delivery Code (Verify or Seller Override)</label>
          <input id="codeInput-${o.id}" value="${code}" ${isDelivered ? "disabled" : ""} />
          <div class="filter-row" style="margin-top:8px">
            ${!isDelivered ? `<a class="btn btn-outline" href="tel:${o.customerPhone || SELLER_AUTH.phone}">Call</a>` : ""}
            <button type="button" class="btn btn-red" ${canConfirm ? "" : "disabled"} onclick="sellerConfirmOrder('${o.id}')">Confirm Order</button>
            <button type="button" class="btn btn-outline" ${canPickup ? "" : "disabled"} onclick="sellerPickupOrder('${o.id}')">Pick up Order</button>
            <button type="button" class="btn btn-green" ${canDeliver ? "" : "disabled"} onclick="sellerDeliverOrder('${o.id}')">Delivered</button>
            ${!isDelivered ? `
              <select id="sCancel-${o.id}" style="width:auto">${reasons.map((r) => `<option value="${r}">${r}</option>`).join("")}</select>
              <button type="button" class="btn btn-outline" ${canCancel ? "" : "disabled"} onclick="sellerCancelOrder('${o.id}')">Cancel Order</button>
            ` : ""}
          </div>
        </div>
      </div>
    `;
  }).join("") || '<div class="card"><small class="note">No orders match filter.</small></div>';
}

function toggleOrderExpand(id) {
  expandedOrderId = expandedOrderId === id ? null : id;
  renderSummaryAndOrders();
}

function updateSellerOrder(id, patch) {
  const orders = getOrders();
  const idx = orders.findIndex((o) => String(o.id) === String(id));
  if (idx < 0) return;
  orders[idx] = Object.assign({}, orders[idx], patch);
  saveOrders(orders);
  if (String(patch.status || "").toUpperCase() === "CANCELLED") {
    alertedCancelledIds.add(String(id));
    speakSellerAlert("Cancel your order");
  }
  if (window.syncOrderStatusToCloud) {
    window.syncOrderStatusToCloud(orders[idx]).catch(() => {});
  }
  renderSummaryAndOrders();
}

function sellerConfirmOrder(id) {
  const orders = getOrders();
  const o = orders.find((x) => String(x.id) === String(id));
  if (!o) return;
  if (getOrderCancelRemainingMs(o, Date.now()) > 0) {
    return alert("Cancel timer is still running. Confirm unlocks after timer expires.");
  }
  updateSellerOrder(id, { status: "PREPARING", confirmedAt: new Date().toISOString() });
}

function sellerPickupOrder(id) {
  updateSellerOrder(id, { status: "PICKED_UP", pickedUpAt: new Date().toISOString() });
}

function sellerDeliverOrder(id) {
  const orders = getOrders();
  const o = orders.find((x) => String(x.id) === String(id));
  const entered = document.getElementById(`codeInput-${id}`)?.value || "";
  if (window.CHASO_ORDER_FLOW) {
    window.CHASO_ORDER_FLOW.verifyOrOverrideDeliveryCode(o, entered);
  }
  updateSellerOrder(id, { status: "DELIVERED", deliveredAt: new Date().toISOString() });
}

function sellerCancelOrder(id) {
  const reason = document.getElementById(`sCancel-${id}`)?.value || "Cancelled by seller";
  updateSellerOrder(id, { status: "CANCELLED", cancelReason: reason });
}

function exportOrders() {
  const box = document.getElementById("jsonBox");
  if (box) box.value = JSON.stringify(getOrders(), null, 2);
}

function exportCsvOrders() {
  if (!window.CHASO_SELLER_OPS) return;
  const sum = window.CHASO_SELLER_OPS.buildDailySummary(getOrders(), getActiveDateKey());
  window.CHASO_SELLER_OPS.exportSummaryCsv(sum);
}

function downloadSellerPdfReport() {
  if (!window.CHASO_SELLER_OPS) return;
  const sum = window.CHASO_SELLER_OPS.buildDailySummary(getOrders(), getActiveDateKey());
  window.CHASO_SELLER_OPS.downloadDailyPdfReport(sum);
}

function sendSummaryToChandranWhatsApp() {
  if (!window.CHASO_SELLER_OPS) return;
  const sum = window.CHASO_SELLER_OPS.buildDailySummary(getOrders(), getActiveDateKey());
  const text = window.CHASO_SELLER_OPS.buildWhatsAppSummaryText(sum);
  window.open(`https://wa.me/91${SELLER_AUTH.phone}?text=${encodeURIComponent(text)}`, "_blank");
}

function importOrders() {
  const raw = document.getElementById("jsonBox")?.value || "";
  try {
    const incoming = JSON.parse(raw);
    if (!Array.isArray(incoming)) return alert("JSON must be an array.");
    const map = new Map();
    getOrders().forEach((o) => map.set(String(o.id), o));
    incoming.forEach((o) => map.set(String(o.id), Object.assign({}, map.get(String(o.id)) || {}, o)));
    saveOrders(Array.from(map.values()));
    syncOrderVoiceAlerts(getOrders(), false);
    renderSummaryAndOrders();
    alert("Merged!");
  } catch {
    alert("Invalid JSON.");
  }
}

window.onCloudShopStatusUpdate = function (d) {
  if (!d) return;
  sWrite(SK.shopCtrl, Object.assign(getShopCtrl(), d));
  hydrateControls();
};

window.onCloudOrdersUpdate = function (cloudList) {
  if (!Array.isArray(cloudList)) return;
  const map = new Map();
  getOrders().forEach((o) => map.set(String(o.id), o));
  cloudList.forEach((o) => {
    if (o && o.id) map.set(String(o.id), Object.assign({}, map.get(String(o.id)) || {}, o));
  });
  const merged = Array.from(map.values());
  saveOrders(merged);
  syncOrderVoiceAlerts(merged, false);
  renderSummaryAndOrders();
};

window.addEventListener("storage", (e) => {
  if (e.key === SK.orders) {
    const orders = getOrders();
    syncOrderVoiceAlerts(orders, false);
    if (document.getElementById("dash")?.style.display === "block") {
      renderSummaryAndOrders();
    }
  }
  if (e.key === "chaso_delivery_rules_v1" && document.getElementById("dash")?.style.display === "block") {
    renderSummaryAndOrders();
  }
});

window.addEventListener("chaso:rules-updated", () => {
  if (document.getElementById("dash")?.style.display === "block") {
    renderSummaryAndOrders();
  }
});

window.addEventListener("chaso:new-order", (ev) => {
  const ord = ev && ev.detail;
  if (ord && ord.id) alertedOrderIds.add(String(ord.id));
  speakSellerAlert("Your order is coming");
  renderSummaryAndOrders();
});

window.addEventListener("chaso:order-cancelled", (ev) => {
  const ord = ev && ev.detail;
  if (ord && ord.id) alertedCancelledIds.add(String(ord.id));
  speakSellerAlert("Cancel your order");
  renderSummaryAndOrders();
});

function verifySellerWiringIntegrity() {
  const requiredFns = [
    "unlockSeller",
    "saveShopStatus",
    "renderOrdersList",
    "sellerConfirmOrder",
    "sellerPickupOrder",
    "sellerDeliverOrder",
    "sellerCancelOrder",
    "syncOrderVoiceAlerts"
  ];
  const missing = requiredFns.filter((fn) => typeof window[fn] !== "function");
  const valid = missing.length === 0 && SK.orders === "chaso_orders_v1" && SELLER_AUTH.pin === "7237";
  return { valid, missing };
}

window.CHASO_SELLER_WIRING_LOCK = Object.freeze({
  version: "strict-v1",
  ordersKey: SK.orders,
  rulesKey: "chaso_delivery_rules_v1",
  verify: verifySellerWiringIntegrity
});

function renderAllSeller() {
  renderEditableMenuList();
  renderSummaryAndOrders();
}

document.addEventListener("DOMContentLoaded", () => {
  document.addEventListener("pointerdown", unlockSellerAudioContext, { once: true });
  verifySellerWiringIntegrity();
  if (localStorage.getItem(SK.unlocked) === "1") {
    showDashboard();
  }
  if (sellerTickTimer) clearInterval(sellerTickTimer);
  sellerTickTimer = setInterval(() => {
    if (document.getElementById("dash")?.style.display === "block") {
      syncOrderVoiceAlerts(getOrders(), false);
      renderSummaryAndOrders();
    }
  }, 1000);
});
