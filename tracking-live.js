(function (global) {
  const DEFAULT_SHOP = {
    name: "CHASO MOMOS",
    stallLabel: "Chaso Momos Stall (Padiyur)",
    riderLabel: "Chaso Rider",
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
  let customerLiveMarker = null;
  let riderAnimTimer = null;
  let autoRefreshTimer = null;
  let autoRefreshSec = 30; // 10 or 30 seconds
  let customerLiveGpsEnabled = false;
  let customerLiveCoords = null;
  let animProgress = 0.15;
  let activeOrderRef = null;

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
      prepMinutes: 45,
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

  function formatTimeShort(ts) {
    const d = new Date(ts || Date.now());
    if (!Number.isFinite(d.getTime())) return "--:--";
    return d.toLocaleTimeString([], { hour: "2-digit", minute: "2-digit", hour12: true });
  }

  function computeReverseCancelState(order, nowMs) {
    const rules = getRules();
    const windowMs = Math.max(1, Number(rules.cancelWindowMinutes) || 3) * 60 * 1000;
    const status = String((order && order.status) || "PLACED").toUpperCase();
    const createdMs = Date.parse((order && order.createdAt) || "") || nowMs;
    const elapsedMs = Math.max(0, nowMs - createdMs);
    const remainingMs = Math.max(0, windowMs - elapsedMs);

    const terminalOrLocked = ["CANCELLED", "DELIVERED", "CONFIRMED", "DELIVERY_CONFIRMED", "PICKED_UP"].includes(status);
    const active = !terminalOrLocked && remainingMs > 0;
    const totalSec = Math.ceil(remainingMs / 1000);
    const mins = String(Math.floor(totalSec / 60)).padStart(2, "0");
    const secs = String(totalSec % 60).padStart(2, "0");

    return {
      active,
      remainingMs,
      countdownText: `${mins}:${secs} left`,
      expiredText: terminalOrLocked ? "" : "Expired"
    };
  }

  function computeEtaInfo(order, distanceKm, nowMs) {
    const now = nowMs || Date.now();
    const status = String((order && order.status) || "PLACED").toUpperCase();
    const rules = getRules();
    const prepMin = Math.max(10, Number(order && order.prepMinutes) || Number(rules.prepMinutes) || 45);
    const km = Number.isFinite(Number(distanceKm)) ? Number(distanceKm) : 2.5;
    const travelMin = Math.max(5, Math.round(km * 3.5));
    const createdMs = Date.parse((order && order.createdAt) || "") || now;
    const elapsedMin = Math.max(0, Math.floor((now - createdMs) / 60000));

    if (["DELIVERED", "CONFIRMED", "DELIVERY_CONFIRMED"].includes(status)) {
      return { heading: "Delivered", etaText: "Completed", remainingMin: 0, etaClock: formatTimeShort(now) };
    }
    if (status === "PICKED_UP") {
      const rem = Math.max(1, travelMin);
      return {
        heading: "Out for Delivery",
        etaText: `${rem} mins left • ETA ${formatTimeShort(now + rem * 60000)}`,
        remainingMin: rem,
        etaClock: formatTimeShort(now + rem * 60000)
      };
    }
    if (status === "PREPARING" || status === "CONFIRMED") {
      const targetTotal = Math.max(prepMin, 20 + travelMin);
      const rem = Math.max(1, targetTotal - elapsedMin);
      return {
        heading: "Preparing Fresh Momos",
        etaText: `${rem} mins left • ETA ${formatTimeShort(now + rem * 60000)}`,
        remainingMin: rem,
        etaClock: formatTimeShort(now + rem * 60000)
      };
    }
    const rem = Math.max(1, prepMin - elapsedMin);
    return {
      heading: "Order Confirmed",
      etaText: `${rem} mins left • ETA ${formatTimeShort(now + rem * 60000)}`,
      remainingMin: rem,
      etaClock: formatTimeShort(now + rem * 60000)
    };
  }

  function syncMapLayering() {
    const el = document.getElementById("map");
    if (!el) return;
    const drawer = document.getElementById("sideDrawer");
    const drawerOpen = drawer && drawer.style.display !== "none" && getComputedStyle(drawer).display !== "none";
    el.style.position = "relative";
    el.style.isolation = "isolate";
    el.style.zIndex = drawerOpen ? "0" : "1";
  }

  function ensureMap(shop, dest) {
    const el = document.getElementById("map");
    if (!el || typeof global.L === "undefined") return;
    syncMapLayering();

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

    if (customerLiveCoords && trackMap) {
      if (customerLiveMarker) trackMap.removeLayer(customerLiveMarker);
      customerLiveMarker = global.L.circleMarker([customerLiveCoords.lat, customerLiveCoords.lng], {
        radius: 8,
        color: "#ffffff",
        weight: 2,
        fillColor: "#2563eb",
        fillOpacity: 1
      })
        .addTo(trackMap)
        .bindPopup("Customer Live GPS");
    }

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
    const isDelivered = ["DELIVERED", "CONFIRMED", "DELIVERY_CONFIRMED"].includes(status);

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

  function scheduleAutoRefresh(order) {
    if (autoRefreshTimer) {
      clearInterval(autoRefreshTimer);
      autoRefreshTimer = null;
    }
    if (!order) return;
    const status = String(order.status || "").toUpperCase();
    if (["DELIVERED", "CONFIRMED", "DELIVERY_CONFIRMED", "CANCELLED"].includes(status)) return;

    autoRefreshTimer = setInterval(() => {
      refreshLiveMap(true);
    }, autoRefreshSec * 1000);
  }

  function setAutoRefreshInterval(sec) {
    autoRefreshSec = sec === 10 ? 10 : 30;
    scheduleAutoRefresh(activeOrderRef);
    if (typeof global.renderTrack === "function") {
      global.renderTrack();
    } else if (activeOrderRef) {
      renderTrackingPanel(activeOrderRef, Date.now());
    }
  }

  function toggleShareLiveGps() {
    if (customerLiveGpsEnabled) {
      customerLiveGpsEnabled = false;
      customerLiveCoords = null;
      if (customerLiveMarker && trackMap) {
        trackMap.removeLayer(customerLiveMarker);
        customerLiveMarker = null;
      }
      refreshLiveMap(false);
      return;
    }

    if (!navigator.geolocation) {
      alert("Live GPS is not supported on this device.");
      return;
    }

    navigator.geolocation.getCurrentPosition(
      (pos) => {
        customerLiveGpsEnabled = true;
        customerLiveCoords = {
          lat: Number(pos.coords.latitude.toFixed(6)),
          lng: Number(pos.coords.longitude.toFixed(6))
        };
        refreshLiveMap(false);
      },
      () => alert("Unable to fetch live GPS location."),
      { enableHighAccuracy: true, timeout: 12000, maximumAge: 0 }
    );
  }

  function refreshLiveMap(silent) {
    const order = (typeof global.getActiveOrder === "function" && global.getActiveOrder()) || activeOrderRef;
    if (!order) return;
    const shop = getShopCoords();
    const addr = (order && order.address) || shop;
    const dest = {
      lat: Number.isFinite(Number(addr.lat)) ? Number(addr.lat) : shop.lat + 0.01,
      lng: Number.isFinite(Number(addr.lng)) ? Number(addr.lng) : shop.lng + 0.01
    };
    ensureMap(shop, dest);
    startRiderAnimation(order, shop, dest);
    if (trackMap) trackMap.invalidateSize();
    if (!silent && typeof global.renderTrack === "function") {
      global.renderTrack();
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

  function renderHorizontalStepper(order, nowMs) {
    const status = String((order && order.status) || "PLACED").toUpperCase();
    const createdTs = Date.parse((order && order.createdAt) || "") || nowMs;
    const isConfirmed = ["CONFIRMED", "PREPARING", "PICKED_UP", "DELIVERED", "DELIVERY_CONFIRMED"].includes(status);
    const isPreparing = ["PREPARING", "PICKED_UP", "DELIVERED", "DELIVERY_CONFIRMED"].includes(status);
    const isOut = ["PICKED_UP", "DELIVERED", "DELIVERY_CONFIRMED"].includes(status);
    const isDelivered = ["DELIVERED", "DELIVERY_CONFIRMED"].includes(status);

    const steps = [
      { label: "Order Confirmed", sub: formatTimeShort(createdTs), done: isConfirmed || status === "PLACED", active: status === "PLACED" || status === "CONFIRMED" },
      { label: "Preparing Fresh Momos", sub: isPreparing ? "Steaming" : "Queued", done: isOut, active: status === "PREPARING" },
      { label: "Out for Delivery", sub: isOut ? "Live Rider" : "Pending", done: isDelivered, active: status === "PICKED_UP" },
      { label: "Delivered", sub: isDelivered ? "Completed" : "Final", done: isDelivered, active: isDelivered }
    ];

    const cells = steps.map((s) => {
      const bg = s.done ? "#16a34a" : s.active ? "#ea580c" : "#e5e7eb";
      const fg = s.done || s.active ? "#ffffff" : "#6b7280";
      const mark = s.done ? "✓" : "•";
      return `
        <div style="flex:1;min-width:0;text-align:center">
          <div style="width:30px;height:30px;margin:0 auto 4px;border-radius:50%;background:${bg};color:${fg};display:flex;align-items:center;justify-content:center;font-weight:900;font-size:13px">${mark}</div>
          <div style="font-size:10.5px;font-weight:800;line-height:1.2">${s.label}</div>
          <div style="font-size:9.5px;color:var(--muted);margin-top:2px">${s.sub}</div>
        </div>
      `;
    }).join("");

    return `
      <div class="card" style="padding:12px">
        <div style="display:flex;justify-content:space-between;align-items:flex-start;gap:4px">${cells}</div>
      </div>
    `;
  }

  function renderTrackingPanel(order, nowMs) {
    const host = document.getElementById("liveTrackingPanel");
    if (!host || !order) return;

    activeOrderRef = order;
    const now = nowMs || Date.now();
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

    const eta = computeEtaInfo(order, distKm, now);
    const cancel = computeReverseCancelState(order, now);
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

    const upiPayHref = eng
      ? eng.buildUpiPayUrl(totalAmt, `Order #${order.id}`)
      : `upi://pay?pa=${encodeURIComponent(DEFAULT_SHOP.upi)}&pn=${encodeURIComponent(DEFAULT_SHOP.name)}&am=${totalAmt}&cu=INR`;

    const switchToUpiButtonHtml = !isPaid
      ? `
        <div class="card" style="padding:10px;margin-top:8px">
          <a class="btn btn-primary" style="margin:0;display:block;text-align:center" href="${upiPayHref}" onclick="window.CHASO_TRACKING_LIVE.switchCodToPaid('${order.id}')">⚡ Switch to UPI Payment (Pay ₹${totalAmt})</a>
        </div>
      `
      : `<div class="locked-box" style="margin-top:8px;color:#166534;font-weight:800">✅ Payment Confirmed: Paid (UPI)</div>`;

    const cancelBannerHtml = cancel.active
      ? `
        <div class="banner" style="display:flex;justify-content:space-between;align-items:center;gap:8px;margin-top:8px">
          <div>
            <strong>Cancel Order Window: ${cancel.countdownText}</strong>
            <div style="font-size:11px">Cancel available before timer ends.</div>
          </div>
          <button type="button" class="btn btn-outline btn-sm" onclick="if(typeof customerCancelOrder==='function')customerCancelOrder('${order.id}')">Cancel Order</button>
        </div>
      `
      : cancel.expiredText
        ? `<div class="locked-box" style="margin-top:8px;font-size:12px;color:var(--muted)">Cancel Order Window: ${cancel.expiredText}</div>`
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

    const mapControlsHtml = `
      <div style="display:flex;justify-content:space-between;align-items:center;gap:6px;flex-wrap:wrap;margin-bottom:8px">
        <div style="display:flex;gap:6px;align-items:center;flex-wrap:wrap">
          <button type="button" class="btn btn-outline btn-sm" style="margin:0" onclick="window.CHASO_TRACKING_LIVE.refreshLiveMap(false)">↻ Refresh</button>
          <button type="button" class="btn btn-outline btn-sm" style="margin:0;${autoRefreshSec === 10 ? "border-color:#ea580c;color:#c2410c;font-weight:800" : ""}" onclick="window.CHASO_TRACKING_LIVE.setAutoRefreshInterval(10)">10s</button>
          <button type="button" class="btn btn-outline btn-sm" style="margin:0;${autoRefreshSec === 30 ? "border-color:#ea580c;color:#c2410c;font-weight:800" : ""}" onclick="window.CHASO_TRACKING_LIVE.setAutoRefreshInterval(30)">30s</button>
        </div>
        <button type="button" class="btn btn-outline btn-sm" style="margin:0;${customerLiveGpsEnabled ? "border-color:#2563eb;color:#1d4ed8;font-weight:800" : ""}" onclick="window.CHASO_TRACKING_LIVE.toggleShareLiveGps()">${customerLiveGpsEnabled ? "📍 Live GPS On" : "📍 Share My Live GPS"}</button>
      </div>
    `;

    host.innerHTML = `
      <div class="card" style="padding:10px">
        <div style="display:flex;justify-content:space-between;align-items:center;gap:8px;flex-wrap:wrap">
          <div>
            <div style="font-size:11px;color:var(--muted)">Delivery Partner</div>
            <strong style="font-size:14px">${DEFAULT_SHOP.riderLabel}</strong>
          </div>
          <div style="display:flex;gap:6px">
            <a class="btn btn-outline btn-sm" href="tel:${contact.phone}">Call Rider</a>
            <a class="btn btn-green btn-sm" href="${buildRiderChatUrl(order)}" target="_blank" rel="noopener">WhatsApp Chat</a>
          </div>
        </div>
      </div>

      ${renderHorizontalStepper(order, now)}

      <div class="card">
        <div style="display:flex;justify-content:space-between;align-items:center;gap:8px;flex-wrap:wrap">
          <div>
            <strong style="font-size:15px">${eta.heading}</strong>
            <div style="font-size:12px;color:var(--muted)">${eta.etaText} • ${distKm.toFixed(1)} km</div>
          </div>
          <span class="pill">${payLabel}</span>
        </div>
        ${cancelBannerHtml}
        <div style="margin-top:10px">
          ${mapControlsHtml}
        </div>
        <div class="locked-box" style="margin-top:8px">
          <div style="margin-top:2px;display:flex;gap:6px;flex-wrap:wrap;align-items:center">
            <span style="font-size:11px;font-weight:800">Tip ${DEFAULT_SHOP.riderLabel} (UPI):</span>
            ${tipButtonsHtml}
            ${rules.allowCustomTip !== false ? `<a class="btn btn-outline btn-sm" href="${customTipHref}">+ Custom Tip</a>` : ""}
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
        ${switchToUpiButtonHtml}
        <div style="display:flex;gap:6px;flex-wrap:wrap;margin-top:10px">
          <a class="btn btn-outline btn-sm" style="flex:1;text-align:center" href="tel:${contact.phone}">Call Rider</a>
          <a class="btn btn-green btn-sm" style="flex:1;text-align:center" href="${buildRiderChatUrl(order)}" target="_blank" rel="noopener">WhatsApp Rider</a>
          <a class="btn btn-outline btn-sm" style="flex:1;text-align:center" href="${buildWhatsAppSupportUrl(order)}" target="_blank" rel="noopener">Support Chat</a>
        </div>
      </div>
    `;

    ensureMap(shop, dest);
    startRiderAnimation(order, shop, dest);
    scheduleAutoRefresh(order);
  }

  global.CHASO_TRACKING_LIVE = {
    DEFAULT_SHOP,
    computeReverseCancelState,
    computeEtaInfo,
    buildWhatsAppSupportUrl,
    buildRiderChatUrl,
    switchCodToPaid,
    refreshLiveMap,
    setAutoRefreshInterval,
    toggleShareLiveGps,
    syncMapLayering,
    renderTrackingPanel
  };
})(window);
