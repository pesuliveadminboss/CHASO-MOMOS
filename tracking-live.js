(function (global) {
  const DEFAULT_SHOP = {
    name: "CHASO MOMOS",
    stallLabel: "Chaso Momos Stall (Padiyur)",
    riderLabel: "Chaso Momos Rider",
    phone: "6381528154",
    whatsapp: "916381528154",
    upi: "cchandran63332@ybl",
    lat: 11.08515,
    lng: 77.47680
  };

  let trackMap = null;
  let routeLayer = null;
  let riderMarker = null;
  let stallMarker = null;
  let destMarker = null;
  let riderAnimTimer = null;
  let animProgress = 0.15;

  function getEngine() {
    return global.CHASO_DELIVERY_ENGINE || null;
  }

  function getShopCoords() {
    const eng = getEngine();
    if (eng && typeof eng.getShopCoords === "function") {
      return eng.getShopCoords();
    }
    return { lat: DEFAULT_SHOP.lat, lng: DEFAULT_SHOP.lng };
  }

  function getRules() {
    const eng = getEngine();
    if (eng && typeof eng.getDeliveryRules === "function") {
      return eng.getDeliveryRules();
    }
    return {
      cancelWindowMinutes: 3,
      riderName: DEFAULT_SHOP.riderLabel,
      riderPhone: DEFAULT_SHOP.phone,
      riderWhatsApp: DEFAULT_SHOP.whatsapp,
      tipPresets: [10, 20, 30, 50],
      allowCustomTip: true,
      requireDeliveryCode: true
    };
  }

  function getWhatsAppContact() {
    const cfg = global.CHASO_CONFIG || {};
    const rules = getRules();
    const wa = cfg.ownerWhatsApp || rules.riderWhatsApp || DEFAULT_SHOP.whatsapp;
    const phone = cfg.supportPhone || rules.riderPhone || DEFAULT_SHOP.phone;
    return { wa, phone };
  }

  function buildWhatsAppSupportUrl(order) {
    const { wa } = getWhatsAppContact();
    const orderPart = order && order.id ? `Order #${order.id}` : "Order Support";
    const text = `Hello ${DEFAULT_SHOP.name} Support, I need help with ${orderPart}.`;
    return `https://wa.me/${wa}?text=${encodeURIComponent(text)}`;
  }

  function buildRiderChatUrl(order) {
    const { wa } = getWhatsAppContact();
    const orderPart = order && order.id ? `Order #${order.id}` : "my order";
    const text = `Hi ${DEFAULT_SHOP.riderLabel}, checking live status for ${orderPart}.`;
    return `https://wa.me/${wa}?text=${encodeURIComponent(text)}`;
  }

  function computeReverseCancelState(order, nowMs) {
    const rules = getRules();
    const windowMs = Math.max(1, Number(rules.cancelWindowMinutes) || 3) * 60 * 1000;
    const status = String((order && order.status) || "PLACED").toUpperCase();
    const createdMs = Date.parse((order && order.createdAt) || "") || nowMs;
    const elapsedMs = Math.max(0, nowMs - createdMs);
    const remainingMs = Math.max(0, windowMs - elapsedMs);

    const terminalOrLocked = ["CANCELLED", "DELIVERED", "PICKED_UP"].includes(status);
    const active = !terminalOrLocked && remainingMs > 0;
    const totalSec = Math.ceil(remainingMs / 1000);
    const mins = String(Math.floor(totalSec / 60)).padStart(2, "0");
    const secs = String(totalSec % 60).padStart(2, "0");

    return {
      active,
      remainingMs,
      countdownText: `${mins}:${secs} left`,
      expiredText: terminalOrLocked ? "" : "Cancellation window expired"
    };
  }

  function computeEtaInfo(order, distanceKm) {
    const status = String((order && order.status) || "PLACED").toUpperCase();
    const rules = getRules();
    const prepMin = Math.max(10, Number(rules.prepMinutes) || 60);
    const km = Number.isFinite(Number(distanceKm)) ? Number(distanceKm) : 2.5;
    const travelMin = Math.max(5, Math.round(km * 3.5));

    if (status === "DELIVERED") {
      return { heading: "Delivered", etaText: "Completed" };
    }
    if (status === "PICKED_UP") {
      return {
        heading: "Out for Delivery",
        etaText: `Arriving in ${travelMin} mins`
      };
    }
    if (status === "PREPARING" || status === "CONFIRMED") {
      return {
        heading: "Preparing your momos",
        etaText: `Arriving in ${Math.min(prepMin, 25 + travelMin)} mins`
      };
    }
    return {
      heading: "Order Placed",
      etaText: `Estimated ${Math.min(prepMin, 30 + travelMin)} mins`
    };
  }

  function ensureMap(shop, dest) {
    const el = document.getElementById("map");
    if (!el || typeof global.L === "undefined") return;

    if (!trackMap) {
      trackMap = global.L.map("map", {
        zoomControl: true,
        scrollWheelZoom: true,
        doubleClickZoom: true,
        touchZoom: true
      }).setView([shop.lat, shop.lng], 13);

      global.L.tileLayer("https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png", {
        maxZoom: 19
      }).addTo(trackMap);
    }

    if (stallMarker) trackMap.removeLayer(stallMarker);
    if (destMarker) trackMap.removeLayer(destMarker);
    if (routeLayer) trackMap.removeLayer(routeLayer);

    stallMarker = global.L.marker([shop.lat, shop.lng])
      .addTo(trackMap)
      .bindPopup(DEFAULT_SHOP.stallLabel);

    destMarker = global.L.marker([dest.lat, dest.lng])
      .addTo(trackMap)
      .bindPopup("Delivery Address");

    routeLayer = global.L.polyline(
      [
        [shop.lat, shop.lng],
        [dest.lat, dest.lng]
      ],
      { color: "#8e1616", weight: 4 }
    ).addTo(trackMap);

    const bounds = global.L.latLngBounds([
      [shop.lat, shop.lng],
      [dest.lat, dest.lng]
    ]);
    trackMap.fitBounds(bounds, { padding: [24, 24] });
  }

  function startRiderAnimation(order, shop, dest) {
    if (riderAnimTimer) {
      clearInterval(riderAnimTimer);
      riderAnimTimer = null;
    }
    if (!trackMap || typeof global.L === "undefined") return;

    const status = String((order && order.status) || "PLACED").toUpperCase();
    const isMoving = status === "PICKED_UP";
    const isDelivered = status === "DELIVERED";

    if (isDelivered) {
      animProgress = 1;
    } else if (!isMoving) {
      animProgress = 0.08;
    }

    function placeRider(t) {
      const lat = shop.lat + (dest.lat - shop.lat) * t;
      const lng = shop.lng + (dest.lng - shop.lng) * t;
      if (riderMarker) trackMap.removeLayer(riderMarker);
      const label = isDelivered
        ? "Delivered"
        : isMoving
          ? `${DEFAULT_SHOP.riderLabel} (Live)`
          : DEFAULT_SHOP.stallLabel;
      riderMarker = global.L.circleMarker([lat, lng], {
        radius: 9,
        color: "#ffffff",
        weight: 2,
        fillColor: "#ea580c",
        fillOpacity: 1
      })
        .addTo(trackMap)
        .bindPopup(label);
    }

    placeRider(animProgress);

    if (isMoving) {
      riderAnimTimer = setInterval(() => {
        animProgress = animProgress >= 0.96 ? 0.25 : animProgress + 0.04;
        placeRider(animProgress);
      }, 1500);
    }
  }

  function switchCodToPaid(orderId) {
    if (typeof global.markOrderPaidViaUpi === "function") {
      global.markOrderPaidViaUpi(orderId);
      return;
    }
    const raw = localStorage.getItem("chaso_orders_v1");
    let orders = [];
    try { orders = JSON.parse(raw || "[]"); } catch { orders = []; }
    const idx = orders.findIndex((o) => String(o.id) === String(orderId));
    if (idx < 0) return;
    orders[idx].payMode = "UPI";
    orders[idx].paymentStatus = "PAID";
    orders[idx].paidAt = new Date().toISOString();
    localStorage.setItem("chaso_orders_v1", JSON.stringify(orders));
    if (typeof global.syncOrderToCloud === "function") {
      global.syncOrderToCloud(orders[idx]).catch(() => {});
    }
    if (typeof global.renderTrack === "function") global.renderTrack();
    if (typeof global.renderHistory === "function") global.renderHistory();
  }

  function renderTrackingPanel(order, nowMs) {
    const host = document.getElementById("liveTrackingPanel");
    if (!host || !order) return;

    const shop = getShopCoords();
    const addr = (order && order.address) || shop;
    const dest = {
      lat: Number.isFinite(Number(addr.lat)) ? Number(addr.lat) : shop.lat + 0.01,
      lng: Number.isFinite(Number(addr.lng)) ? Number(addr.lng) : shop.lng + 0.01
    };

    const eng = getEngine();
    const distKm = eng && typeof eng.haversineKm === "function"
      ? eng.haversineKm(shop.lat, shop.lng, dest.lat, dest.lng)
      : 2.5;

    const eta = computeEtaInfo(order, distKm);
    const cancel = computeReverseCancelState(order, nowMs || Date.now());
    const rules = getRules();
    const contact = getWhatsAppContact();
    const isPaid =
      String(order.paymentStatus || "").toUpperCase() === "PAID" ||
      String(order.payMode || "").toUpperCase() === "UPI_PAID";
    const payLabel = isPaid
      ? "Paid (UPI)"
      : String(order.payMode || "COD").toUpperCase() === "UPI"
        ? "UPI"
        : "Cash on Delivery (COD)";

    const tipPresets = Array.isArray(rules.tipPresets) && rules.tipPresets.length
      ? rules.tipPresets
      : [10, 20, 30, 50];
    const currentTip = Number(order.deliveryTip || 0);
    const totalAmt = Number(order.total || 0);
    const itemsTotal = Number(order.itemsTotal || 0);
    const plates = Number(order.plates || (order.items || []).reduce((s, x) => s + (Number(x.qty) || 0), 0));
    const delFee = Number(order.deliveryFee || 0);
    const code = order.deliveryCode || "1234";

    const tipButtonsHtml = tipPresets
      .map((amt) => {
        const href = eng ? eng.buildUpiPayUrl(amt, "Delivery Tip") : "#";
        return `<a class="btn btn-outline btn-sm" href="${href}">₹${amt}</a>`;
      })
      .join("");

    const customTipHref = eng
      ? eng.buildUpiPayUrl(Math.max(50, currentTip || 50), "Delivery Tip")
      : "#";

    const itemRowsHtml = (order.items || [])
      .map(
        (x) =>
          `<div class="summary-line"><span>${x.name} x${x.qty}</span><strong>₹${x.subtotal}</strong></div>`
      )
      .join("");

    const noteRowHtml = order.cookingInstruction
      ? `<div class="summary-line"><span>Cooking Note</span><strong>${order.cookingInstruction}</strong></div>`
      : "";

    const paySwitchHtml = !isPaid
      ? `<button type="button" class="btn btn-green" onclick="window.CHASO_TRACKING_LIVE.switchCodToPaid('${order.id}')">Pay ₹${totalAmt} via UPI (Switch COD to Paid)</button>`
      : `<div class="locked-box" style="margin-top:8px;color:#166534;font-weight:800">✅ Payment Confirmed: Paid</div>`;

    const cancelBannerHtml = cancel.active
      ? `
        <div class="banner" style="display:flex;justify-content:space-between;align-items:center;gap:8px">
          <div>
            <strong>${rules.cancelWindowMinutes || 3}:00 Cancel Window: ${cancel.countdownText}</strong>
            <div style="font-size:11px">Cancel available before timer ends.</div>
          </div>
          <button type="button" class="btn btn-outline btn-sm" onclick="if(typeof customerCancelOrder==='function')customerCancelOrder('${order.id}')">Cancel</button>
        </div>
      `
      : cancel.expiredText
        ? `<div class="locked-box" style="margin-top:8px;font-size:12px;color:var(--muted)">${cancel.expiredText}</div>`
        : "";

    const codeBoxHtml = rules.requireDeliveryCode !== false
      ? `
        <div class="locked-box" style="margin-top:10px;text-align:center;border:2px solid var(--red);background:#fff7ed">
          <div style="font-size:11px;font-weight:800;color:var(--muted)">VERIFY DELIVERY CODE</div>
          <div style="font-size:26px;font-weight:900;letter-spacing:4px;color:var(--red)">${code}</div>
          <div style="font-size:11px;color:var(--muted)">Share with ${DEFAULT_SHOP.riderLabel} at delivery</div>
        </div>
      `
      : "";

    host.innerHTML = `
      <div class="card">
        <div style="display:flex;justify-content:space-between;align-items:center;gap:8px;flex-wrap:wrap">
          <div>
            <strong style="font-size:15px">${eta.heading}</strong>
            <div style="font-size:12px;color:var(--muted)">${eta.etaText} • ${distKm.toFixed(1)} km</div>
          </div>
          <a class="btn btn-green btn-sm" href="${buildWhatsAppSupportUrl(order)}" target="_blank" rel="noopener">WhatsApp Support</a>
        </div>
        ${cancelBannerHtml}
        <div class="locked-box" style="margin-top:8px">
          <div style="display:flex;justify-content:space-between;align-items:center;gap:8px;flex-wrap:wrap">
            <strong>${DEFAULT_SHOP.riderLabel}</strong>
            <div style="display:flex;gap:6px">
              <a class="btn btn-outline btn-sm" href="tel:${contact.phone}">Call</a>
              <a class="btn btn-green btn-sm" href="${buildRiderChatUrl(order)}" target="_blank" rel="noopener">WhatsApp Chat</a>
            </div>
          </div>
          <div style="margin-top:8px;display:flex;gap:6px;flex-wrap:wrap;align-items:center">
            <span style="font-size:11px;font-weight:800">Tip (UPI):</span>
            ${tipButtonsHtml}
            ${rules.allowCustomTip !== false ? `<a class="btn btn-outline btn-sm" href="${customTipHref}">+ Add More</a>` : ""}
          </div>
        </div>
      </div>

      <div class="card">
        <strong style="font-size:13px">Order Summary</strong>
        <div style="margin-top:6px">
          ${itemRowsHtml}
          ${noteRowHtml}
          <div class="summary-line"><span>Item Subtotal (${plates} Plates)</span><strong>₹${itemsTotal}</strong></div>
          <div class="summary-line"><span>Delivery Charge</span><strong>${delFee === 0 ? "FREE" : `₹${delFee}`}</strong></div>
          <div class="summary-line"><span>Restaurant Packaging Fee</span><strong>₹0</strong></div>
          <div class="summary-line"><span>Delivery Tip (UPI)</span><strong>₹${currentTip}</strong></div>
          <div class="summary-line total-line"><span>Grand Total</span><strong>₹${totalAmt}</strong></div>
          <div class="summary-line"><span>Payment Mode</span><strong>${payLabel}</strong></div>
        </div>
        ${codeBoxHtml}
        ${paySwitchHtml}
      </div>
    `;

    ensureMap(shop, dest);
    startRiderAnimation(order, shop, dest);
  }

  global.CHASO_TRACKING_LIVE = {
    DEFAULT_SHOP,
    computeReverseCancelState,
    computeEtaInfo,
    buildWhatsAppSupportUrl,
    buildRiderChatUrl,
    switchCodToPaid,
    renderTrackingPanel
  };
})(window);
