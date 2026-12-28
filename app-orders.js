function isOrderCompletedOrClosed(status) {
  const s = String(status || "").toUpperCase();
  return ["DELIVERED", "CONFIRMED", "DELIVERY_CONFIRMED", "CANCELLED"].includes(s);
}

function getActiveOrder() {
  const orders = readJ(K.orders, []);
  const phoneNorm = currentUser ? normalizePhone(currentUser.phone) : normalizePhone(localStorage.getItem(K.session));
  const mine = phoneNorm
    ? orders.filter((o) => normalizePhone(o.customerPhone) === phoneNorm)
    : orders;

  if (activeOrderId) {
    const found = mine.find((o) => o.id === activeOrderId);
    if (found && !isOrderCompletedOrClosed(found.status)) {
      return found;
    }
  }

  const active = mine.find((o) => !isOrderCompletedOrClosed(o.status));
  return active || null;
}

function getDynamicRatingSummary(itemId) {
  const reviews = readJ(K.reviews, []);
  const baseRating = 4.8;
  const matched = itemId
    ? reviews.filter((r) => Array.isArray(r.itemIds) && r.itemIds.includes(itemId))
    : reviews;

  if (!matched.length) {
    return { rating: baseRating.toFixed(1), count: 0, isDefault: true };
  }

  const sum = matched.reduce((acc, r) => acc + (Number(r.rating) || baseRating), 0);
  const avg = sum / matched.length;
  const finalVal = avg >= baseRating ? avg : Math.max(baseRating, (baseRating * 3 + avg) / 4);
  return {
    rating: Math.min(5, finalVal).toFixed(1),
    count: matched.length,
    isDefault: false
  };
}

function refreshDynamicRatingBadges() {
  const summary = getDynamicRatingSummary();
  const badge = document.getElementById("storeRatingBadge");
  if (badge) {
    badge.textContent = summary.count > 0 ? `★ ${summary.rating} (${summary.count})` : `★ ${summary.rating}`;
  }
}

function renderTrackRiderAndTip(order, upiId) {
  const slot = document.getElementById("trackRiderTipSlot");
  if (!slot) return;
  const riderPhone = (window.CHASO_CONFIG && window.CHASO_CONFIG.riderPhone) || SHOP.phone;
  const waNum = (window.CHASO_CONFIG && window.CHASO_CONFIG.ownerWhatsApp) || `91${SHOP.phone}`;
  const currentTip = Number(order.deliveryTip || 0);
  const presets = [10, 20, 30, 50];
  const tipHref = `upi://pay?pa=${encodeURIComponent(upiId)}&pn=${encodeURIComponent(SHOP.name + " Delivery Tip")}&am=${Math.max(10, currentTip || 20)}&cu=INR`;

  slot.innerHTML = `
    <div class="card">
      <div style="display:flex;justify-content:space-between;align-items:center;gap:8px;flex-wrap:wrap">
        <div>
          <strong style="font-size:14px">Chaso Momos Rider</strong>
          <div style="font-size:11px;color:var(--muted)">Direct support & UPI tip</div>
        </div>
        <div style="display:flex;gap:8px">
          <a class="btn btn-outline btn-sm" href="tel:${riderPhone}">Call</a>
          <a class="btn btn-green btn-sm" target="_blank" rel="noopener" href="https://wa.me/${waNum}?text=${encodeURIComponent("Hi Chaso Momos Rider, regarding Order #" + order.id)}">WhatsApp Chat</a>
        </div>
      </div>
      <div style="margin-top:10px;border-top:1px solid #eee;padding-top:10px">
        <div style="display:flex;justify-content:space-between;align-items:center">
          <strong style="font-size:12px">Tip Your Delivery Partner (UPI)</strong>
          <span class="pill" id="trackTipBadge">₹${currentTip}</span>
        </div>
        <div class="tip-pills" style="margin-top:6px">
          ${presets.map((amt) => `<button type="button" class="tip-chip ${currentTip === amt ? "active" : ""}" onclick="setTrackOrderTip('${order.id}', ${amt})">₹${amt}</button>`).join("")}
          <button type="button" class="tip-chip ${currentTip > 0 && !presets.includes(currentTip) ? "active" : ""}" onclick="toggleTrackCustomTip('${order.id}')">+ Add More</button>
        </div>
        <div id="trackCustomTipBox" style="display:none;margin-top:8px">
          <input id="trackCustomTipInput" type="number" min="1" placeholder="Enter tip amount (₹)" onchange="setTrackOrderTip('${order.id}', this.value)" />
        </div>
        <div style="margin-top:8px;display:flex;justify-content:space-between;align-items:center;gap:8px;flex-wrap:wrap">
          <small style="color:var(--muted);font-size:11px">Direct UPI transfer via GPay / PhonePe</small>
          <a class="btn btn-outline btn-sm" id="trackTipUpiLink" href="${tipHref}">Pay Tip via UPI</a>
        </div>
      </div>
    </div>
  `;
}

function toggleTrackCustomTip() {
  const box = document.getElementById("trackCustomTipBox");
  if (!box) return;
  box.style.display = box.style.display === "none" ? "block" : "none";
  document.getElementById("trackCustomTipInput")?.focus();
}

function setTrackOrderTip(orderId, amount) {
  const val = Math.max(0, parseInt(amount, 10) || 0);
  const orders = readJ(K.orders, []);
  const idx = orders.findIndex((o) => o.id === orderId);
  if (idx < 0) return;
  const oldTip = Number(orders[idx].deliveryTip || 0);
  const baseTotal = Math.max(0, (Number(orders[idx].itemsTotal) || 0) + (Number(orders[idx].deliveryFee) || 0));
  orders[idx].deliveryTip = oldTip === val && val > 0 ? 0 : val;
  orders[idx].total = baseTotal + Number(orders[idx].deliveryTip || 0);
  writeJ(K.orders, orders);
  if (window.syncOrderToCloud) window.syncOrderToCloud(orders[idx]).catch(() => {});
  renderTrack();
}

function renderTrack() {
  const order = getActiveOrder();
  const idEl = document.getElementById("trackOrderId");
  const stEl = document.getElementById("trackStatus");
  const tmEl = document.getElementById("trackTimer");
  const cancelArea = document.getElementById("cancelArea");
  const billEl = document.getElementById("billText");
  const panel = document.getElementById("liveTrackingPanel");
  const riderSlot = document.getElementById("trackRiderTipSlot");
  const codeSlot = document.getElementById("trackVerifyCodeSlot");
  const mapEl = document.getElementById("map");
  const billCard = document.getElementById("trackBillCard");
  const topCard = document.getElementById("trackTopCard");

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
    if (riderSlot) riderSlot.innerHTML = "";
    if (codeSlot) codeSlot.innerHTML = "";
    if (mapEl) mapEl.innerHTML = "";
    if (map) {
      map.remove();
      map = null;
      riderMarker = null;
      routeLine = null;
    }
    if (topCard) topCard.style.display = "none";
    if (panel) panel.style.display = "none";
    if (riderSlot) riderSlot.style.display = "none";
    if (codeSlot) codeSlot.style.display = "none";
    if (billCard) billCard.style.display = "none";
    if (cancelArea) cancelArea.style.display = "none";
    return;
  }

  const hasLivePanel = Boolean(window.CHASO_TRACKING_LIVE && typeof window.CHASO_TRACKING_LIVE.renderTrackingPanel === "function");

  if (hasLivePanel) {
    if (topCard) {
      topCard.style.display = "block";
      Array.from(topCard.children).forEach((child) => {
        child.style.display = child.id === "map" ? "block" : "none";
      });
    }
    if (panel) panel.style.display = "block";
    if (riderSlot) {
      riderSlot.innerHTML = "";
      riderSlot.style.display = "none";
    }
    if (codeSlot) {
      codeSlot.innerHTML = "";
      codeSlot.style.display = "none";
    }
    if (billCard) billCard.style.display = "none";
    if (cancelArea) {
      cancelArea.innerHTML = "";
      cancelArea.style.display = "none";
    }
    window.CHASO_TRACKING_LIVE.renderTrackingPanel(order, Date.now());
    return;
  }

  if (topCard) {
    topCard.style.display = "block";
    Array.from(topCard.children).forEach((child) => {
      child.style.display = "";
    });
  }
  if (panel) panel.style.display = "block";
  if (riderSlot) riderSlot.style.display = "block";
  if (codeSlot) codeSlot.style.display = "block";
  if (billCard) billCard.style.display = "block";
  if (cancelArea) cancelArea.style.display = "block";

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

  const upiId = (window.CHASO_CONFIG && window.CHASO_CONFIG.upiId) || SHOP.upi;
  renderTrackRiderAndTip(order, upiId);

  if (codeSlot) {
    codeSlot.innerHTML = `
      <div class="card" style="text-align:center;background:#fff8f7;border:1px solid #f0c9c9">
        <div style="font-size:11px;font-weight:800;letter-spacing:.6px;color:var(--red)">VERIFY DELIVERY CODE</div>
        <div style="font-size:28px;font-weight:900;color:var(--red);margin:4px 0">${info.deliveryCode}</div>
        <div style="font-size:11px;color:var(--muted)">Share with Chaso Momos Rider at delivery</div>
      </div>
    `;
  }

  if (billEl) {
    const itemLines = (order.items || []).map((x) => `${x.name} x${x.qty} = ₹${x.subtotal}`).join("\n");
    const tipLine = Number(order.deliveryTip || 0) > 0 ? `Delivery Tip (UPI): ₹${order.deliveryTip}\n` : "";
    const noteLine = order.cookingInstruction ? `Cooking Note: ${order.cookingInstruction}\n` : "";
    const paidTag = String(order.paymentStatus || "").toUpperCase() === "PAID" ? "PAID (UPI)" : (order.payMode || "COD");
    billEl.textContent = `Order #${order.id}\n${itemLines}\n${noteLine}Delivery: ${order.deliveryFee ? `₹${order.deliveryFee}` : "FREE"}\nPackaging: ₹0\n${tipLine}Total: ₹${order.total || 0}\nPayment: ${paidTag}\nStatus: ${info.statusText}`;
  }

  if (cancelArea) {
    const totalAmt = Number(order.total || 0);
    const isPaid = String(order.paymentStatus || "").toUpperCase() === "PAID";
    let html = "";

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

    if (totalAmt > 0 && !isPaid) {
      const payHref = `upi://pay?pa=${encodeURIComponent(upiId)}&pn=${encodeURIComponent(SHOP.name)}&am=${totalAmt}&cu=INR`;
      html += `<div class="card" style="margin-top:10px"><a class="btn btn-green" style="margin:0" href="${payHref}" onclick="markTrackOrderPaid('${order.id}')">Pay ₹${totalAmt} via UPI (Switch COD to Paid)</a></div>`;
    }

    cancelArea.innerHTML = html;
  }

  initTrackMap(order, info.showLiveMap);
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

const historyDraftRatings = {};

function setHistoryRating(orderId, stars) {
  historyDraftRatings[orderId] = stars;
  renderHistory();
}

function submitHistoryOrderRating(orderId) {
  const orders = readJ(K.orders, []);
  const order = orders.find((o) => String(o.id) === String(orderId));
  if (!order) return;
  const st = String(order.status || "").toUpperCase();
  if (!isOrderCompletedOrClosed(st)) return;

  const selectedStars = Number(historyDraftRatings[orderId] || 5);
  const commentEl = document.getElementById(`histReviewComment_${orderId}`);
  const comment = (commentEl ? commentEl.value : "").trim();
  const reviews = readJ(K.reviews, []);
  const itemIds = (order.items || []).map((x) => x.id).filter(Boolean);

  const filtered = reviews.filter((r) => String(r.orderId) !== String(orderId));
  filtered.unshift({
    orderId: String(orderId),
    status: st,
    itemIds,
    rating: selectedStars,
    comment,
    at: new Date().toISOString()
  });
  writeJ(K.reviews, filtered);
  refreshDynamicRatingBadges();
  renderHistory();
  alert("Thank you for your rating!");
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
  refreshDynamicRatingBadges();
  alert("Thank you for your rating!");
}

function renderHistory() {
  const listEl = document.getElementById("historyList");
  const countEl = document.getElementById("historyCountText");
  if (!listEl) return;
  const orders = readJ(K.orders, []).filter((o) => !currentUser || normalizePhone(o.customerPhone) === normalizePhone(currentUser.phone));
  if (countEl) countEl.textContent = `${orders.length} ${orders.length === 1 ? "Order" : "Orders"}`;

  const reviews = readJ(K.reviews, []);
  const flow = window.CHASO_ORDER_FLOW;

  listEl.innerHTML = orders.map((o) => {
    const upperStatus = String(o.status || "PLACED").toUpperCase();
    const isConfirmedDelivered = ["DELIVERED", "CONFIRMED", "DELIVERY_CONFIRMED"].includes(upperStatus);
    const st = isConfirmedDelivered
      ? (flow ? flow.getDeliveredLabel(o, currentLang) : "Confirmed")
      : upperStatus;
    const payTag = String(o.paymentStatus || "").toUpperCase() === "PAID" ? "PAID via UPI" : (o.payMode || "COD");
    const itemsSummary = (o.items || []).map((x) => `${x.name} x${x.qty}`).join(" • ");
    const canRate = isOrderCompletedOrClosed(upperStatus);
    const existingReview = reviews.find((r) => String(r.orderId) === String(o.id));
    const draftStar = Number(historyDraftRatings[o.id] || (existingReview && existingReview.rating) || 0);
    const createdLabel = o.createdAt ? new Date(o.createdAt).toLocaleString([], { day: "2-digit", month: "short", hour: "2-digit", minute: "2-digit" }) : "";

    let ratingBlock = "";
    if (canRate && existingReview) {
      ratingBlock = `
        <div style="margin-top:10px;padding:8px 10px;border-radius:10px;background:#fef9e7;display:flex;justify-content:space-between;align-items:center;font-size:12px">
          <strong style="color:#b45309">★ You rated: ${Number(existingReview.rating).toFixed(1)}</strong>
          <span style="color:var(--muted);font-size:11px">${existingReview.comment || "Submitted"}</span>
        </div>
      `;
    } else if (canRate) {
      const titleText = upperStatus === "CANCELLED" ? "Rate your experience" : "Rate this order";
      const starsHtml = [1, 2, 3, 4, 5].map((n) => {
        const active = n <= draftStar;
        return `<button type="button" onclick="event.stopPropagation();setHistoryRating('${o.id}',${n})" style="border:0;background:transparent;font-size:20px;cursor:pointer;color:${active ? "#f59e0b" : "#cbd5e1"}">★</button>`;
      }).join("");
      ratingBlock = `
        <div onclick="event.stopPropagation()" style="margin-top:10px;border-top:1px solid #f1f5f9;padding-top:10px">
          <div style="display:flex;justify-content:space-between;align-items:center;gap:8px">
            <strong style="font-size:12px">${titleText}</strong>
            <div>${starsHtml}</div>
          </div>
          <input id="histReviewComment_${o.id}" placeholder="Write feedback..." style="margin-top:6px;padding:8px;font-size:12px" />
          <div style="display:flex;justify-content:flex-end;margin-top:6px">
            <button type="button" class="btn btn-primary btn-sm" style="width:auto;margin:0" onclick="submitHistoryOrderRating('${o.id}')">Submit Rating</button>
          </div>
        </div>
      `;
    }

    return `
      <div class="card" onclick="showHistoryDetail('${o.id}')" style="cursor:pointer">
        <div style="display:flex;justify-content:space-between;align-items:center">
          <strong>Order #${o.id}</strong>
          <span class="pill">${st}</span>
        </div>
        <div style="font-size:11px;color:var(--muted);margin-top:2px">${createdLabel} • ${o.orderType || "Delivery"}</div>
        <div style="font-size:12px;margin-top:5px">${itemsSummary}</div>
        ${o.cancelReason ? `<div style="font-size:11px;color:#b91c1c;margin-top:4px">Cancelled: ${o.cancelReason}</div>` : ""}
        <div style="font-size:12px;font-weight:800;margin-top:6px">Total: ₹${o.total || 0} • ${payTag}</div>
        ${ratingBlock}
      </div>
    `;
  }).join("") || '<div class="card"><small style="color:var(--muted)">No orders yet.</small></div>';
}

function showHistoryDetail(id) {
  const o = readJ(K.orders, []).find((x) => x.id === id);
  const box = document.getElementById("historyDetail");
  if (!o || !box) return;
  box.style.display = "block";
  const lines = (o.items || []).map((x) => `${x.name} x${x.qty} = ₹${x.subtotal}`).join("\n");
  const tipLine = Number(o.deliveryTip || 0) > 0 ? `Delivery Tip (UPI): ₹${o.deliveryTip}\n` : "";
  const noteLine = o.cookingInstruction ? `Cooking Note: ${o.cookingInstruction}\n` : "";
  box.innerHTML = `<pre style="white-space:pre-wrap;font-size:12px;margin:0">Order #${o.id}\n${lines}\n${noteLine}Delivery: ${o.deliveryFee ? `₹${o.deliveryFee}` : "FREE"}\nPackaging: ₹0\n${tipLine}Total: ₹${o.total || 0}\nStatus: ${o.status}</pre>`;
}

window.onCloudOrderStatusUpdate = function (cloudOrder) {
  if (!cloudOrder || !cloudOrder.id) return;
  const orders = readJ(K.orders, []);
  const idx = orders.findIndex((o) => String(o.id) === String(cloudOrder.id));
  const prevStatus = idx >= 0 ? String(orders[idx].status || "").toUpperCase() : "";
  const nextStatus = String(cloudOrder.status || "").toUpperCase();

  if (idx >= 0) orders[idx] = Object.assign({}, orders[idx], cloudOrder);
  else orders.unshift(cloudOrder);
  writeJ(K.orders, orders);

  if (typeof syncTrackDrawerVisibility === "function") syncTrackDrawerVisibility();

  const myPhone = currentUser ? normalizePhone(currentUser.phone) : normalizePhone(localStorage.getItem(K.session));
  const isMyOrder = !myPhone || normalizePhone(cloudOrder.customerPhone) === myPhone;
  const justConfirmed = isMyOrder && !isOrderCompletedOrClosed(prevStatus) && ["DELIVERED", "CONFIRMED", "DELIVERY_CONFIRMED"].includes(nextStatus);

  if (justConfirmed) {
    activeOrderId = null;
    if (typeof syncTrackDrawerVisibility === "function") syncTrackDrawerVisibility();
    if (typeof showScreen === "function") showScreen("history");
  }

  renderTrack();
  renderHistory();
};

window.addEventListener("storage", (e) => {
  if (e.key === "chaso_menu_items_v1") renderMenuCards();
  if (e.key === "chaso_shop_control" || e.key === "chaso_shop_status") {
    applyLiveShopControl(getShopControl());
  }
  if (e.key === "chaso_delivery_rules_v1" && typeof syncGlobalTicker === "function") {
    syncGlobalTicker();
  }
  if (e.key === "chaso_orders_v1") {
    if (typeof syncTrackDrawerVisibility === "function") syncTrackDrawerVisibility();
    const active = getActiveOrder();
    if (!active && document.getElementById("track")?.classList.contains("active")) {
      showScreen("history");
    }
    if (document.getElementById("track")?.classList.contains("active")) renderTrack();
    if (document.getElementById("history")?.classList.contains("active")) renderHistory();
  }
  if (e.key === K.reviews) refreshDynamicRatingBadges();
});

window.addEventListener("chaso:menu-updated", () => renderMenuCards());
window.addEventListener("chaso:rules-updated", () => {
  if (typeof syncGlobalTicker === "function") syncGlobalTicker();
});

document.addEventListener("DOMContentLoaded", () => {
  currentLang = (window.ChasoI18n && typeof window.ChasoI18n.getLang === "function")
    ? window.ChasoI18n.getLang()
    : "en";
  localStorage.setItem("chaso_lang", currentLang);
  activeMenuFilter = "ALL";
  applyI18n();
  if (typeof syncGlobalTicker === "function") syncGlobalTicker();
  refreshDynamicRatingBadges();
  renderMenuCards();

  const savedPhone = normalizePhone(localStorage.getItem(K.session));
  const splashSeen = (function () {
    try { return sessionStorage.getItem("chaso_splash_seen_v115") === "1"; } catch (_) { return false; }
  })();
  const loggedOut = localStorage.getItem("chaso_logged_out_v117") === "1";

  if (savedPhone) {
    const users = readJ(K.users, []);
    const found = users.find((u) => normalizePhone(u.phone) === savedPhone);
    if (found) {
      currentUser = found;
      window.currentUser = found;
      if (splashSeen && !loggedOut && typeof showScreen === "function") {
        const activeScreen = document.querySelector(".screen.active")?.id;
        if (!activeScreen || activeScreen === "login") {
          showScreen("menu");
        }
      }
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
