const CFG = window.CHASO_CONFIG || {
  brandName: "CHASO MOMOS",
  ownerName: "CHANDRAN",
  ownerPhone: "6381528154",
  ownerWhatsApp: "916381528154",
  sellerPin: "7237",
  stallCoords: { lat: 11.08515, lng: 77.47680 },
  prices: { veg: 70, chk5: 70, chk10: 140 },
  prepMinutes: 60,
  cancelWindowMinutes: 5
};

const SELLER_CANCEL_REASONS = (window.CHASO_CANCEL_REASONS && window.CHASO_CANCEL_REASONS.seller) || [
  "Shop closed",
  "Out of stock",
  "Weather problem",
  "Maintenance reason",
  "Other reason"
];

const CANCEL_LOCK_MINUTES = Number(CFG.cancelWindowMinutes || 5);

let orders = JSON.parse(localStorage.getItem("chaso_history") || "[]");
let users = JSON.parse(localStorage.getItem("chaso_users") || "{}");
let shopStatus = JSON.parse(localStorage.getItem("chaso_shop_control") || localStorage.getItem("chaso_shop_status") || "null") || {
  mode: "OPEN",
  openTime: "16:00",
  closeTime: "19:00",
  message: "Open daily 4:00 PM – 7:00 PM.",
  updatedAt: ""
};
let menuOverride = JSON.parse(localStorage.getItem("chaso_menu_override") || "null") || {
  veg: CFG.prices.veg,
  chk5: CFG.prices.chk5,
  chk10: CFG.prices.chk10,
  prepMinutes: CFG.prepMinutes
};
let stallSetup = JSON.parse(localStorage.getItem("chaso_stall_setup") || "null") || {
  addr: "Padiyur, Kangayam Road, Tiruppur",
  lat: CFG.stallCoords.lat,
  lng: CFG.stallCoords.lng
};
let expandedOrders = {};
let cancelPickerOrderIdx = null;
let orderFilterMode = "ALL";
let orderFilterDate = "";

function escHtml(val) {
  return String(val ?? "")
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#39;");
}

function fmt12(hhmm) {
  if (window.CHASO_SELLER_OPS) return window.CHASO_SELLER_OPS.format12Hour(hhmm);
  return String(hhmm || "");
}

function toggleOrderDetails(orderId) {
  const key = String(orderId || "");
  expandedOrders[key] = !expandedOrders[key];
  renderSummaryAndOrders();
}

function buildOrderLines(o) {
  const q = o.qty || {};
  const vegQty = Number(q.veg || 0);
  const chk5Qty = Number(q.chk5 || 0);
  const chk10Qty = Number(q.chk10 || 0);
  const pVeg = Number(menuOverride.veg || CFG.prices.veg);
  const pChk5 = Number(menuOverride.chk5 || CFG.prices.chk5);
  const pChk10 = Number(menuOverride.chk10 || CFG.prices.chk10);
  const lines = [];
  if (vegQty > 0) lines.push(`Veg Momos (10 pcs): ${vegQty} plate × ₹${pVeg} = ₹${vegQty * pVeg}`);
  if (chk5Qty > 0) lines.push(`Chicken Momos (5 pcs): ${chk5Qty} plate × ₹${pChk5} = ₹${chk5Qty * pChk5}`);
  if (chk10Qty > 0) lines.push(`Chicken Momos (10 pcs): ${chk10Qty} plate × ₹${pChk10} = ₹${chk10Qty * pChk10}`);
  if (Array.isArray(o.customItems)) {
    o.customItems.forEach(ci => {
      lines.push(`${ci.name} (${ci.pieces || 10} pcs): ${ci.qty || 1} × ₹${ci.price || 0}`);
    });
  }
  return lines.length ? lines : ["Item details not recorded"];
}

function mergeOrdersList(incomingList) {
  if (!Array.isArray(incomingList)) return;
  const map = new Map(orders.map(o => [o.id, o]));
  incomingList.forEach(o => {
    if (o && o.id) {
      const prev = map.get(o.id) || {};
      map.set(o.id, { ...prev, ...o });
    }
  });
  orders = Array.from(map.values()).sort((a, b) => (b.createdAt || 0) - (a.createdAt || 0));
  localStorage.setItem("chaso_history", JSON.stringify(orders));
  if (sessionStorage.getItem("chaso_seller_auth") === "1") {
    renderSummaryAndOrders();
  }
}

window.onCloudOrdersUpdate = function (cloudOrders) {
  mergeOrdersList(cloudOrders);
};

window.onCloudShopStatusUpdate = function (d) {
  if (!d) return;
  shopStatus = { ...shopStatus, ...d };
  localStorage.setItem("chaso_shop_control", JSON.stringify(shopStatus));
  localStorage.setItem("chaso_shop_status", JSON.stringify(shopStatus));
  if (sessionStorage.getItem("chaso_seller_auth") === "1") {
    document.getElementById("openTime").value = shopStatus.openTime || "16:00";
    document.getElementById("closeTime").value = shopStatus.closeTime || "19:00";
    document.getElementById("leaveMsgInput").value = shopStatus.message || "";
    paintStatusMode();
    calcHours();
  }
};

function unlockSeller() {
  const phone = document.getElementById("sellerPhoneInput").value.replace(/\D/g, "");
  const pin = document.getElementById("sellerPinInput").value.trim();
  if (phone !== CFG.ownerPhone || pin !== CFG.sellerPin) return alert("Invalid Seller Phone or PIN.");
  sessionStorage.setItem("chaso_seller_auth", "1");
  showDash();
}

function logoutSeller() {
  sessionStorage.removeItem("chaso_seller_auth");
  document.getElementById("dash").style.display = "none";
  document.getElementById("lockBtn").style.display = "none";
  document.getElementById("lockBox").style.display = "block";
  document.getElementById("sellerSub").textContent = "CHANDRAN • Locked";
}

function showDash() {
  document.getElementById("lockBox").style.display = "none";
  document.getElementById("dash").style.display = "block";
  document.getElementById("lockBtn").style.display = "inline-block";
  document.getElementById("sellerSub").textContent = `${CFG.ownerName} • ${CFG.ownerPhone}`;
  document.getElementById("openTime").value = shopStatus.openTime || "16:00";
  document.getElementById("closeTime").value = shopStatus.closeTime || "19:00";
  document.getElementById("leaveMsgInput").value = shopStatus.message || "";
  document.getElementById("pVeg").value = menuOverride.veg;
  document.getElementById("pChk5").value = menuOverride.chk5;
  document.getElementById("pChk10").value = menuOverride.chk10;
  document.getElementById("pPrep").value = menuOverride.prepMinutes;
  document.getElementById("stallAddrInput").value = stallSetup.addr || "";
  document.getElementById("stallLatInput").value = stallSetup.lat || "";
  document.getElementById("stallLngInput").value = stallSetup.lng || "";

  const targetEl = document.getElementById("dailyTargetInput");
  if (targetEl && window.CHASO_SELLER_OPS) {
    targetEl.value = window.CHASO_SELLER_OPS.getDailyTarget();
  }
  const pickupEl = document.getElementById("pickupOnlyToggle");
  if (pickupEl && window.CHASO_SELLER_OPS) {
    pickupEl.checked = window.CHASO_SELLER_OPS.getPickupOnlyMode();
  }
  renderDynamicMenuList();
  paintStatusMode();
  calcHours();
  renderSummaryAndOrders();
}

function selectStatusMode(mode) {
  shopStatus.mode = mode;
  paintStatusMode();
}

function paintStatusMode() {
  ["OPEN", "CLOSED", "LEAVE"].forEach(m => {
    const el = document.getElementById("opt-" + m);
    if (!el) return;
    el.className = "status-opt";
    if (shopStatus.mode === m) {
      if (m === "OPEN") el.classList.add("active-open");
      if (m === "CLOSED") el.classList.add("active-closed");
      if (m === "LEAVE") el.classList.add("active-leave");
    }
  });
  document.getElementById("liveStatusPill").textContent = shopStatus.mode;
  const noteEl = document.getElementById("statusSavedNote");
  const range12 = `${fmt12(shopStatus.openTime || "16:00")} – ${fmt12(shopStatus.closeTime || "19:00")}`;
  if (noteEl) {
    noteEl.textContent = `12-hr window: ${range12}` + (shopStatus.updatedAt ? ` • Last updated: ${shopStatus.updatedAt}` : "");
  }
}

function calcHours() {
  const openVal = document.getElementById("openTime").value || "16:00";
  const closeVal = document.getElementById("closeTime").value || "19:00";
  const [oh, om] = openVal.split(":").map(Number);
  const [ch, cm] = closeVal.split(":").map(Number);
  let diff = (ch * 60 + cm) - (oh * 60 + om);
  if (diff < 0) diff += 1440;
  document.getElementById("hoursText").textContent =
    `Today duration: ${(diff / 60).toFixed(1)} hrs (${fmt12(openVal)} – ${fmt12(closeVal)})`;
}

async function saveShopStatus() {
  shopStatus.openTime = document.getElementById("openTime").value || "16:00";
  shopStatus.closeTime = document.getElementById("closeTime").value || "19:00";
  shopStatus.message = document.getElementById("leaveMsgInput").value.trim();
  shopStatus.updatedAt = new Date().toLocaleString();
  if (window.CHASO_SELLER_OPS) {
    shopStatus.pickupOnly = window.CHASO_SELLER_OPS.setPickupOnlyMode(!!document.getElementById("pickupOnlyToggle")?.checked);
  }
  localStorage.setItem("chaso_shop_control", JSON.stringify(shopStatus));
  localStorage.setItem("chaso_shop_status", JSON.stringify(shopStatus));
  paintStatusMode();
  if (window.syncShopStatusToCloud) {
    try {
      await window.syncShopStatusToCloud(shopStatus);
      document.getElementById("statusSavedNote").textContent = `Live synced to Firestore: ${shopStatus.mode} (${shopStatus.updatedAt})`;
    } catch (e) {
      document.getElementById("statusSavedNote").textContent = `Saved locally; Firestore sync failed: ${e.message}`;
    }
  }
  alert(`Shop status updated to ${shopStatus.mode}!`);
}

function saveMenuPrices() {
  menuOverride = {
    veg: parseInt(document.getElementById("pVeg").value, 10) || CFG.prices.veg,
    chk5: parseInt(document.getElementById("pChk5").value, 10) || CFG.prices.chk5,
    chk10: parseInt(document.getElementById("pChk10").value, 10) || CFG.prices.chk10,
    prepMinutes: parseInt(document.getElementById("pPrep").value, 10) || CFG.prepMinutes
  };
  localStorage.setItem("chaso_menu_override", JSON.stringify(menuOverride));
  if (window.CHASO_SELLER_OPS) {
    const items = window.CHASO_SELLER_OPS.getMenuItems(menuOverride).map(it => {
      if (it.id === "veg") return { ...it, price: menuOverride.veg };
      if (it.id === "chk5") return { ...it, price: menuOverride.chk5 };
      if (it.id === "chk10") return { ...it, price: menuOverride.chk10 };
      return it;
    });
    window.CHASO_SELLER_OPS.saveMenuItems(items);
    renderDynamicMenuList();
  }
  alert("Menu prices saved!");
}

function renderDynamicMenuList() {
  const host = document.getElementById("dynamicMenuList");
  if (!host || !window.CHASO_SELLER_OPS) return;
  const items = window.CHASO_SELLER_OPS.getMenuItems(menuOverride);
  host.innerHTML = items.map((it, idx) => `
    <div class="detail-box" style="margin-top:6px;display:flex;justify-content:space-between;align-items:center;gap:8px">
      <div>
        <strong>${escHtml(it.name)}</strong> (${Number(it.pieces || 10)} pcs) • ₹${Number(it.price || 0)}
        <div class="note" style="margin:2px 0 0">${escHtml(it.spice || "Mild")} • Allergen: ${escHtml(it.allergen || "Wheat, Soy")}</div>
      </div>
      ${it.lockedBase ? `<span class="pill">Base</span>` : `<button type="button" class="btn btn-outline" onclick="removeDynamicMenuItem(${idx})">Remove</button>`}
    </div>
  `).join("");
}

function addDynamicMenuItem() {
  if (!window.CHASO_SELLER_OPS) return;
  const name = (document.getElementById("newMenuName")?.value || "").trim();
  const pieces = parseInt(document.getElementById("newMenuPieces")?.value, 10) || 10;
  const price = parseInt(document.getElementById("newMenuPrice")?.value, 10) || 80;
  const spice = (document.getElementById("newMenuSpice")?.value || "Medium").trim();
  if (!name) return alert("Enter item name.");
  const items = window.CHASO_SELLER_OPS.getMenuItems(menuOverride);
  items.push({ id: "custom_" + Date.now(), name, pieces, price, spice, allergen: "Wheat, Soy", lockedBase: false });
  window.CHASO_SELLER_OPS.saveMenuItems(items);
  document.getElementById("newMenuName").value = "";
  renderDynamicMenuList();
}

function removeDynamicMenuItem(idx) {
  if (!window.CHASO_SELLER_OPS) return;
  const items = window.CHASO_SELLER_OPS.getMenuItems(menuOverride).filter((_, i) => i !== idx);
  window.CHASO_SELLER_OPS.saveMenuItems(items);
  renderDynamicMenuList();
}

function saveDailyTarget() {
  if (!window.CHASO_SELLER_OPS) return;
  const val = document.getElementById("dailyTargetInput")?.value;
  window.CHASO_SELLER_OPS.setDailyTarget(val);
  renderSummaryAndOrders();
  alert("Daily target updated!");
}

function setOrderFilterMode(mode) {
  orderFilterMode = mode;
  renderSummaryAndOrders();
}

function setOrderFilterDate(val) {
  orderFilterDate = val || "";
  renderSummaryAndOrders();
}

function fetchStallGPS() {
  if (!navigator.geolocation) return alert("GPS not supported.");
  navigator.geolocation.getCurrentPosition(p => {
    document.getElementById("stallLatInput").value = p.coords.latitude.toFixed(5);
    document.getElementById("stallLngInput").value = p.coords.longitude.toFixed(5);
  }, () => alert("Allow GPS permission."));
}

function saveStallSetup() {
  stallSetup = {
    addr: document.getElementById("stallAddrInput").value.trim(),
    lat: parseFloat(document.getElementById("stallLatInput").value) || CFG.stallCoords.lat,
    lng: parseFloat(document.getElementById("stallLngInput").value) || CFG.stallCoords.lng
  };
  localStorage.setItem("chaso_stall_setup", JSON.stringify(stallSetup));
  alert("Stall setup saved!");
}

function isCustomerCancelWindowActive(order) {
  if (!order || !order.createdAt) return false;
  if (["ConfirmedBySeller", "Preparing", "PickedUp", "Delivered", "Cancelled"].includes(order.status)) return false;
  const elapsedMin = (Date.now() - Number(order.createdAt)) / 60000;
  return elapsedMin < CANCEL_LOCK_MINUTES;
}

function renderActionButtons(o, i) {
  const cleanPhone = escHtml(String(o.phone || "").replace(/\D/g, ""));
  const callBtn = cleanPhone ? `<a class="btn btn-outline" href="tel:${cleanPhone}">Call</a>` : "";

  if (o.status === "Delivered" || o.status === "Cancelled") {
    return `<div style="display:flex;gap:6px;flex-wrap:wrap;margin-top:8px">${callBtn}</div>`;
  }

  const inCancelWindow = isCustomerCancelWindowActive(o);
  const remMin = Math.max(0, Math.ceil(CANCEL_LOCK_MINUTES - ((Date.now() - Number(o.createdAt || Date.now())) / 60000)));

  if (o.status === "Confirmed" && inCancelWindow) {
    return `
      <div class="note" style="color:#92400e">Customer cancel window active (${remMin}m left). Confirm unlocks after 5m.</div>
      <div style="display:flex;gap:6px;flex-wrap:wrap;margin-top:6px">
        ${callBtn}
        <button class="btn btn-red" onclick="cancelOrderWithReason(${i})">Cancel Order</button>
      </div>
    `;
  }

  if (o.status === "Confirmed" || o.status === "ConfirmedBySeller") {
    return `
      <div style="display:flex;gap:6px;flex-wrap:wrap;margin-top:8px">
        ${callBtn}
        <button class="btn btn-green" onclick="setStatus(${i},'Preparing')">Confirm Order (Preparing)</button>
        <button class="btn btn-red" onclick="cancelOrderWithReason(${i})">Cancel Order</button>
      </div>
    `;
  }

  if (o.status === "Preparing") {
    return `
      <div style="display:flex;gap:6px;flex-wrap:wrap;margin-top:8px">
        ${callBtn}
        <button class="btn btn-green" onclick="setStatus(${i},'PickedUp')">Pick up Order (Rider Starts)</button>
        <button class="btn btn-red" onclick="cancelOrderWithReason(${i})">Cancel Order</button>
      </div>
    `;
  }

  if (o.status === "PickedUp") {
    return `
      <div style="display:flex;gap:6px;flex-wrap:wrap;margin-top:8px">
        ${callBtn}
        <button class="btn btn-green" onclick="setStatus(${i},'Delivered')">Mark as Delivered</button>
      </div>
    `;
  }

  return `
    <div style="display:flex;gap:6px;flex-wrap:wrap;margin-top:8px">
      ${callBtn}
      <button class="btn btn-green" onclick="setStatus(${i},'Preparing')">Confirm Order</button>
      <button class="btn btn-red" onclick="cancelOrderWithReason(${i})">Cancel Order</button>
    </div>
  `;
}

function renderSummaryAndOrders() {
  const ops = window.CHASO_SELLER_OPS;
  const targetVal = Number(document.getElementById("dailyTargetInput")?.value || (ops ? ops.getDailyTarget() : 200));
  const summary = ops ? ops.computeSummary(orders, targetVal) : null;
  const spamFlags = ops ? ops.getSpamFlags(orders) : {};

  if (summary) {
    document.getElementById("sTodayOrders").textContent = summary.todayOrdersCount;
    document.getElementById("sTodaySales").textContent = "₹" + summary.todaySales;
    document.getElementById("sTodayCancel").textContent = summary.todayCancelledCount;
    document.getElementById("sTodayPlates").textContent = summary.todayPlates;
    document.getElementById("sNewCust").textContent = summary.newCustomers;
    const confirmedEl = document.getElementById("sConfirmedOrders");
    if (confirmedEl) confirmedEl.textContent = summary.todayConfirmedCount;
    const breakdownEl = document.getElementById("sPlatesBreakdown");
    if (breakdownEl) {
      breakdownEl.textContent =
        `Veg(10p): ${summary.vegPlates} • Chk(5p): ${summary.chk5Plates} • Chk(10p): ${summary.chk10Plates} • Total pcs: ${summary.totalPiecesSold} • Remaining to target: ${summary.remainingPieces}`;
    }
    const monthEl = document.getElementById("sMonthSales");
    if (monthEl) monthEl.textContent = `30-day Sales: ₹${summary.monthSales} (${summary.monthOrdersCount} orders)`;
  }

  const visibleOrders = ops
    ? ops.filterOrders(orders, { filter: orderFilterMode, dateStr: orderFilterDate })
    : orders;

  document.getElementById("ordersList").innerHTML = visibleOrders.map((o) => {
    const i = orders.findIndex(x => x.id === o.id);
    const key = String(o.id || i);
    const isOpen = !!expandedOrders[key];
    const showPicker = cancelPickerOrderIdx === i;
    const itemLines = buildOrderLines(o).map(line => `<div>• ${escHtml(line)}</div>`).join("");
    const hasMap = o.lat != null && o.lng != null && o.lat !== "" && o.lng !== "";
    const mapUrl = hasMap ? `https://maps.google.com/?q=${encodeURIComponent(o.lat)},${encodeURIComponent(o.lng)}` : "";
    const cleanPhone = escHtml(String(o.phone || "").replace(/\D/g, ""));
    const isSpam = !!(cleanPhone && spamFlags[cleanPhone]);
    const statusLabel = o.status === "Cancelled" ? "✕ Cancelled" : escHtml(o.status);

    const reasonButtons = SELLER_CANCEL_REASONS.map(r =>
      `<button type="button" class="btn btn-outline" style="width:100%;text-align:left;margin-top:5px" onclick="confirmCancelWithPreset(${i}, '${escHtml(r)}')">${escHtml(r)}</button>`
    ).join("");

    return `
      <div class="card">
        <div class="order-head" onclick="toggleOrderDetails('${escHtml(key)}')">
          <div>
            <strong>#${escHtml(o.id)} — ${escHtml(o.name)}</strong>
            ${isSpam ? `<span class="pill" style="background:#fee2e2;color:#991b1b;margin-left:4px">⚠ Repeat Cancel</span>` : ""}
            <div style="font-size:12px;color:var(--muted);margin-top:2px">${Number(o.plates || 0)} plates • ₹${Number(o.total || 0)} (${escHtml(o.payMode || "COD")}) • Tap to ${isOpen ? "hide" : "open"}</div>
          </div>
          <span class="pill" style="${o.status === "Cancelled" ? "background:#fee2e2;color:#991b1b" : ""}">${statusLabel}</span>
        </div>

        <div class="order-detail" style="display:${isOpen ? "block" : "none"}">
          <div class="detail-box">
            <div><strong>Phone:</strong> ${cleanPhone || "-"}</div>
            <div><strong>Order Type:</strong> ${escHtml(o.orderType || "Delivery")}</div>
            <div><strong>Address:</strong> ${escHtml(o.addr || "-")}</div>
            <div><strong>Distance:</strong> ${escHtml(o.distNote || "Not shared")}</div>
            <div><strong>Ready Time:</strong> ${escHtml(o.readyTime || "-")}</div>
            <div><strong>Handover Code:</strong> ${escHtml(o.handoverCode || String(o.id || "").slice(-4))}</div>
            <div style="margin-top:6px"><strong>Items:</strong></div>
            <div class="item-lines">${itemLines}</div>
            <div style="margin-top:6px"><strong>Items Total:</strong> ₹${Number(o.itemsTotal || 0)} | <strong>Delivery:</strong> ₹${Number(o.deliveryFee || 0)}</div>
            <div><strong>Grand Total:</strong> ₹${Number(o.total || 0)} (${escHtml(o.payMode || "COD")})</div>
            ${o.cancelReason ? `<div style="margin-top:6px;color:#991b1b"><strong>✕ Cancel Reason:</strong> ${escHtml(o.cancelReason)}</div>` : ""}
            ${hasMap ? `<div style="margin-top:6px"><a class="map-link" href="${mapUrl}" target="_blank" rel="noopener">📍 Open Customer Location in Google Maps</a></div>` : `<div class="note">Location link not shared</div>`}
          </div>
        </div>

        ${renderActionButtons(o, i)}

        ${showPicker ? `
          <div class="detail-box" style="margin-top:8px;background:#fef2f2;border-color:#fca5a5">
            <strong style="color:#991b1b">Seller Cancel Reason (#${escHtml(o.id)}):</strong>
            ${reasonButtons}
            <input id="customCancelInput_${i}" placeholder="Type custom reason (if Other reason)" style="margin-top:6px" />
            <div style="display:flex;gap:6px;margin-top:6px">
              <button type="button" class="btn btn-red" onclick="confirmCustomCancel(${i})">Cancel & Notify</button>
              <button type="button" class="btn btn-outline" onclick="cancelPickerOrderIdx=null;renderSummaryAndOrders()">Close</button>
            </div>
          </div>
        ` : ""}
      </div>
    `;
  }).join("") || `<div class="card">No orders match this filter.</div>`;
}

function cancelOrderWithReason(i) {
  cancelPickerOrderIdx = cancelPickerOrderIdx === i ? null : i;
  renderSummaryAndOrders();
}

async function confirmCancelWithPreset(i, reason) {
  const target = orders[i];
  if (!target) return;
  cancelPickerOrderIdx = null;
  target.cancelReason = reason;
  await setStatus(i, "Cancelled", true);
}

async function confirmCustomCancel(i) {
  const target = orders[i];
  if (!target) return;
  const input = document.getElementById(`customCancelInput_${i}`);
  const custom = (input?.value || "").trim();
  cancelPickerOrderIdx = null;
  target.cancelReason = custom || "Other reason";
  await setStatus(i, "Cancelled", true);
}

function buildCustomerCancelWhatsAppUrl(order) {
  const digits = String(order.phone || "").replace(/\D/g, "");
  const targetPhone = digits.length === 10 ? `91${digits}` : (digits || CFG.ownerWhatsApp);
  const itemsText = buildOrderLines(order).join("\n");
  const msg =
`✕ ORDER CANCELLED - ${CFG.brandName} (#${order.id})
Customer: ${order.name}
Reason: ${order.cancelReason || "Cancelled by seller"}
Items:
${itemsText}
Total: ₹${order.total} (${order.payMode || "COD"})
Support: ${CFG.ownerPhone}`;
  return `https://wa.me/${targetPhone}?text=${encodeURIComponent(msg)}`;
}

async function setStatus(i, status, notifyCustomerWa = false) {
  const target = orders[i];
  if (!target) return;
  target.status = status;
  if (status === "PickedUp") target.pickedUpAt = Date.now();
  if (status === "Delivered") target.deliveredAt = Date.now();
  localStorage.setItem("chaso_history", JSON.stringify(orders));
  if (window.syncOrderStatusToCloud) {
    try { await window.syncOrderStatusToCloud(target); } catch (e) { console.warn("Order status sync:", e.message); }
  }
  if (status === "Cancelled") {
    if (notifyCustomerWa) {
      window.open(buildCustomerCancelWhatsAppUrl(target), "_blank");
    } else {
      const msg = `✕ SELLER CANCELLED - ${CFG.brandName} (${target.id})\nCustomer: ${target.name}\nTotal: ₹${target.total}`;
      window.open(`https://wa.me/${CFG.ownerWhatsApp}?text=${encodeURIComponent(msg)}`, "_blank");
    }
  }
  renderSummaryAndOrders();
}

function exportOrders() { document.getElementById("jsonBox").value = JSON.stringify(orders); }
function exportCsvOrders() {
  if (!window.CHASO_SELLER_OPS) return;
  document.getElementById("jsonBox").value = window.CHASO_SELLER_OPS.buildCsvExport(orders);
}
function importOrders() {
  try {
    const incoming = JSON.parse(document.getElementById("jsonBox").value);
    if (!Array.isArray(incoming)) return alert("Invalid JSON");
    mergeOrdersList(incoming);
  } catch { alert("JSON parse error"); }
}

if (sessionStorage.getItem("chaso_seller_auth") === "1") showDash();
