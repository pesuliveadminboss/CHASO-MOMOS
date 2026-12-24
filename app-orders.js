function getActiveOrder() {
  const orders = readJ(K.orders, []);
  const phoneNorm = currentUser ? normalizePhone(currentUser.phone) : normalizePhone(localStorage.getItem(K.session));
  const mine = phoneNorm
    ? orders.filter((o) => normalizePhone(o.customerPhone) === phoneNorm)
    : orders;

  if (activeOrderId) {
    const found = mine.find((o) => o.id === activeOrderId);
    if (found && !["DELIVERED", "CANCELLED"].includes(String(found.status || "").toUpperCase())) {
      return found;
    }
  }

  const active = mine.find((o) => !["DELIVERED", "CANCELLED"].includes(String(o.status || "").toUpperCase()));
  return active || null;
}

function renderTrack() {
  const order = getActiveOrder();
  const idEl = document.getElementById("trackOrderId");
  const stEl = document.getElementById("trackStatus");
  const tmEl = document.getElementById("trackTimer");
  const cancelArea = document.getElementById("cancelArea");
  const billEl = document.getElementById("billText");
  const panel = document.getElementById("liveTrackingPanel");
  const mapEl = document.getElementById("map");
  const trackSection = document.getElementById("track");
  const rateCard = trackSection ? trackSection.querySelector(".card:last-of-type") : null;
  const billCard = billEl ? billEl.closest(".card") : null;
  const topCard = idEl ? idEl.closest(".card") : null;

  if (typeof syncTrackDrawerVisibility === "function") {
    syncTrackDrawerVisibility();
  }

  if (!order) {
    if (idEl) idEl.textContent = "No Active Order";
    if (stEl) stEl.textContent = "Idle";
    if (tmEl) tmEl.textContent = "";
    if (cancelArea) cancelArea.innerHTML = "";
    if (billEl) billEl.textContent = "";
    if (panel) panel.innerHTML = "";
    if (mapEl) mapEl.innerHTML = "";
    if (map) {
      map.remove();
      map = null;
      riderMarker = null;
      routeLine = null;
    }
    if (topCard) topCard.style.display = "none";
    if (panel) panel.style.display = "none";
    if (billCard) billCard.style.display = "none";
    if (cancelArea) cancelArea.style.display = "none";
    if (rateCard) rateCard.style.display = "none";
    return;
  }

  if (topCard) topCard.style.display = "block";
  if (panel) panel.style.display = "block";
  if (billCard) billCard.style.display = "block";
  if (cancelArea) cancelArea.style.display = "block";
  if (rateCard) rateCard.style.display = "block";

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

  if (billEl) {
    const itemLines = (order.items || []).map((x) => `${x.name} x${x.qty} = ₹${x.subtotal}`).join("\n");
    const tipLine = Number(order.deliveryTip || 0) > 0 ? `Delivery Tip (UPI): ₹${order.deliveryTip}\n` : "";
    const noteLine = order.cookingInstruction ? `Cooking Note: ${order.cookingInstruction}\n` : "";
    const paidTag = String(order.paymentStatus || "").toUpperCase() === "PAID" ? "PAID (UPI)" : (order.payMode || "COD");
    billEl.textContent = `Order #${order.id}\n${itemLines}\n${noteLine}Delivery: ${order.deliveryFee ? `₹${order.deliveryFee}` : "FREE"}\nPackaging: ₹0\n${tipLine}Total: ₹${order.total || 0}\nPayment: ${paidTag}\nStatus: ${info.statusText}`;
  }

  if (cancelArea) {
    const upiId = (window.CHASO_CONFIG && window.CHASO_CONFIG.upiId) || SHOP.upi;
    const tipAmt = Number(order.deliveryTip || 0);
    const totalAmt = Number(order.total || 0);
    const isPaid = String(order.paymentStatus || "").toUpperCase() === "PAID";
    let html = `<div class="locked-box" style="margin-top:8px"><strong>4-Digit Delivery Code:</strong> <span style="font-size:16px;font-weight:900;color:var(--red)">${info.deliveryCode}</span></div>`;

    if (totalAmt > 0 && !isPaid) {
      const payHref = `upi://pay?pa=${encodeURIComponent(upiId)}&pn=${encodeURIComponent(SHOP.name)}&am=${totalAmt}&cu=INR`;
      html += `<div class="card" style="margin-top:10px"><a class="btn btn-green" style="margin:0" href="${payHref}" onclick="markTrackOrderPaid('${order.id}')">Pay ₹${totalAmt} via UPI (Switch COD to Paid)</a></div>`;
    }

    if (tipAmt > 0) {
      const tipHref = `upi://pay?pa=${encodeURIComponent(upiId)}&pn=${encodeURIComponent(SHOP.name + " Delivery Tip")}&am=${tipAmt}&cu=INR`;
      html += `<div class="locked-box" style="margin-top:8px;display:flex;justify-content:space-between;align-items:center;gap:8px"><span>🛵 Delivery Tip: <strong>₹${tipAmt}</strong></span><a class="btn btn-outline btn-sm" href="${tipHref}">Pay Tip via UPI</a></div>`;
    }

    if (info.canCancel) {
      const dict = (window.CHASO_I18N && (window.CHASO_I18N[currentLang] || window.CHASO_I18N.en)) || {};
      const reasons = dict.cancelReasons || ["Changed my mind"];
      html += `
        <div class="card" style="margin-top:10px">
          <select id="custCancelReason">${reasons.map((r) => `<option value="${r}">${r}</option>`).join("")}</select>
          <button type="button" class="btn btn-outline" onclick="customerCancelOrder('${order.id}')">Cancel Order</button>
        </div>
      `;
    }
    cancelArea.innerHTML = html;
  }

  if (window.CHASO_TRACKING_LIVE && typeof window.CHASO_TRACKING_LIVE.renderTrackingPanel === "function") {
    window.CHASO_TRACKING_LIVE.renderTrackingPanel(order, Date.now());
  } else {
    initTrackMap(order, info.showLiveMap);
  }
}

function markTrackOrderPaid(orderId) {
  const orders = readJ(K.orders, []);
  const idx = orders.findIndex((o) => o.id === orderId);
  if (idx < 0) return;
  orders[idx].paymentStatus = "PAID";
  orders[idx].payMode = "UPI";
  writeJ(K.orders, orders);
  if (window.syncOrderToCloud) window.syncOrderToCloud(orders[idx]).catch(() => {});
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
  if (typeof syncTrackDrawerVisibility === "function") syncTrackDrawerVisibility();
  showScreen("history");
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
  riderMarker = L.marker(riderPos).addTo(map).bindPopup(showLiveRider ? "Chaso Momos Rider" : "Chaso Momos Stall (Padiyur)");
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
    const payTag = String(o.paymentStatus || "").toUpperCase() === "PAID" ? "PAID (UPI)" : (o.payMode || "COD");
    return `
      <div class="card" onclick="showHistoryDetail('${o.id}')" style="cursor:pointer">
        <div style="display:flex;justify-content:space-between"><strong>#${o.id}</strong><span class="pill">${st}</span></div>
        <div style="font-size:12px;color:var(--muted);margin-top:4px">₹${o.total || 0} • ${payTag}</div>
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
  if (typeof syncTrackDrawerVisibility === "function") syncTrackDrawerVisibility();
  renderTrack();
  renderHistory();
};

window.addEventListener("storage", (e) => {
  if (e.key === "chaso_menu_items_v1") renderMenuCards();
  if (e.key === "chaso_shop_control" || e.key === "chaso_shop_status") {
    applyLiveShopControl(getShopControl());
  }
  if (e.key === "chaso_orders_v1") {
    if (typeof syncTrackDrawerVisibility === "function") syncTrackDrawerVisibility();
    if (document.getElementById("track")?.classList.contains("active")) renderTrack();
  }
});

window.addEventListener("chaso:menu-updated", () => renderMenuCards());

document.addEventListener("DOMContentLoaded", () => {
  currentLang = "en";
  localStorage.setItem("chaso_lang", "en");
  activeMenuFilter = "ALL";
  applyI18n();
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

  if (typeof syncTrackDrawerVisibility === "function") syncTrackDrawerVisibility();

  if (countdownTimer) clearInterval(countdownTimer);
  countdownTimer = setInterval(() => {
    if (typeof syncTrackDrawerVisibility === "function") syncTrackDrawerVisibility();
    if (document.getElementById("track")?.classList.contains("active")) {
      renderTrack();
    }
  }, 1000);
});
