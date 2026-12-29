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
  let baseTileLayer = null;
  let mapLayerMode = "normal"; // "normal" | "satellite"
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
  let lastMapSignature = "";
  let lastRefreshLabel = "Live";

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

  function normalizeStatus(order) {
    return String((order && order.status) || "PLACED").toUpperCase().replace(/\s+/g, "_");
  }

  function isPickedUpOrOut(status) {
    return ["PICKED_UP", "OUT_FOR_DELIVERY", "RIDER_PICKED_UP"].includes(status);
  }

  function isDeliveredStatus(status) {
    return ["DELIVERED", "CONFIRMED", "DELIVERY_CONFIRMED"].includes(status);
  }

  function extractRiderLiveCoords(order) {
    if (!order) return null;
    const loc = order.riderLocation || order.riderCoords || null;
    if (loc && Number.isFinite(Number(loc.lat)) && Number.isFinite(Number(loc.lng))) {
      return { lat: Number(loc.lat), lng: Number(loc.lng) };
    }
    if (Number.isFinite(Number(order.riderLat)) && Number.isFinite(Number(order.riderLng))) {
      return { lat: Number(order.riderLat), lng: Number(order.riderLng) };
    }
    return null;
  }

  function computeReverseCancelState(order, nowMs) {
    const rules = getRules();
    const windowMs = Math.max(1, Number(rules.cancelWindowMinutes) || 3) * 60 * 1000;
    const status = normalizeStatus(order);
    const createdMs = Date.parse((order && order.createdAt) || "") || nowMs;
    const elapsedMs = Math.max(0, nowMs - createdMs);
    const remainingMs = Math.max(0, windowMs - elapsedMs);

    const terminalOrLocked = ["CANCELLED", "DELIVERED", "CONFIRMED", "DELIVERY_CONFIRMED", "PICKED_UP", "OUT_FOR_DELIVERY"].includes(status);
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
    const status = normalizeStatus(order);
    const rules = getRules();
    const prepMin = Math.max(10, Number(order && order.prepMinutes) || Number(rules.prepMinutes) || 45);
    const km = Number.isFinite(Number(distanceKm)) ? Number(distanceKm) : 2.5;
    const travelMin = Math.max(5, Math.round(km * 3.5));
    const createdMs = Date.parse((order && order.createdAt) || "") || now;
    const elapsedMin = Math.max(0, Math.floor((now - createdMs) / 60000));

    if (isDeliveredStatus(status)) {
      return { heading: "Delivered", etaText: "Completed", remainingMin: 0, etaClock: formatTimeShort(now) };
    }
    if (isPickedUpOrOut(status)) {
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

  function applyBaseTileLayer() {
    if (!trackMap || typeof global.L === "undefined") return;
    if (baseTileLayer) {
      trackMap.removeLayer(baseTileLayer);
      baseTileLayer = null;
    }
    if (mapLayerMode === "satellite") {
      baseTileLayer = global.L.tileLayer(
        "https://server.arcgisonline.com/ArcGIS/rest/services/World_Imagery/MapServer/tile/{z}/{y}/{x}",
        { maxZoom: 19 }
      );
    } else {
      baseTileLayer = global.L.tileLayer("https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png", {
        maxZoom: 19
      });
    }
    baseTileLayer.addTo(trackMap);
  }

  function toggleMapLayerMode() {
    mapLayerMode = mapLayerMode === "satellite" ? "normal" : "satellite";
    if (trackMap) {
      applyBaseTileLayer();
      if (routeLayer && routeLayer.bringToFront) routeLayer.bringToFront();
    }
    if (typeof global.renderTrack === "function") {
      global.renderTrack();
    } else if (activeOrderRef) {
      renderTrackingPanel(activeOrderRef, Date.now());
    }
  }

  function ensureMap(order, shop, dest, forceFit) {
    const el = document.getElementById("map");
    if (!el || typeof global.L === "undefined") return;
    syncMapLayering();

    const mountHost = document.getElementById("chasoTrackMapMount");
    const movedParent = mountHost && el.parentElement !== mountHost;
    if (movedParent) {
      mountHost.appendChild(el);
    }
    el.style.height = "215px";
    el.style.width = "100%";
    el.style.margin = "0";
    el.style.borderRadius = "12px";

    if (!trackMap) {
      trackMap = global.L.map("map", {
        zoomControl: true,
        scrollWheelZoom: true,
        doubleClickZoom: true,
        touchZoom: true
      }).setView([shop.lat, shop.lng], 13);

      applyBaseTileLayer();
    }

    const sig = `${order && order.id}|${shop.lat},${shop.lng}|${dest.lat},${dest.lng}`;
    if (sig !== lastMapSignature) {
      lastMapSignature = sig;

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
        { color: "#ea580c", weight: 4 }
      ).addTo(trackMap);

      forceFit = true;
    }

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
    } else if (customerLiveMarker && trackMap) {
      trackMap.removeLayer(customerLiveMarker);
      customerLiveMarker = null;
    }

    if (forceFit || movedParent) {
      const points = [
        [shop.lat, shop.lng],
        [dest.lat, dest.lng]
      ];
      if (customerLiveCoords) {
        points.push([customerLiveCoords.lat, customerLiveCoords.lng]);
      }
      const liveRider = extractRiderLiveCoords(order);
      if (liveRider) {
        points.push([liveRider.lat, liveRider.lng]);
      }
      trackMap.fitBounds(global.L.latLngBounds(points), { padding: [24, 24] });
    }

    requestAnimationFrame(() => {
      if (trackMap) trackMap.invalidateSize();
    });
  }

  function startRiderAnimation(order, shop, dest) {
    if (riderAnimTimer) {
      clearInterval(riderAnimTimer);
      riderAnimTimer = null;
    }
    if (!trackMap || typeof global.L === "undefined") return;

    const status = normalizeStatus(order);
    const isMoving = isPickedUpOrOut(status);
    const isDelivered = isDeliveredStatus(status);
    const liveRider = extractRiderLiveCoords(order);

    function placeRiderAt(lat, lng, label) {
      if (!trackMap) return;
      if (!riderMarker) {
        riderMarker = global.L.circleMarker([lat, lng], {
          radius: 9,
          color: "#ffffff",
          weight: 2,
          fillColor: "#ea580c",
          fillOpacity: 1
        }).addTo(trackMap);
      } else {
        riderMarker.setLatLng([lat, lng]);
      }
      riderMarker.bindPopup(label);
    }

    if (liveRider) {
      const label = isDelivered
        ? "Delivered"
        : isMoving
          ? `${DEFAULT_SHOP.riderLabel} (Live GPS)`
          : DEFAULT_SHOP.stallLabel;
      placeRiderAt(liveRider.lat, liveRider.lng, label);
      return;
    }

    if (isDelivered) {
      animProgress = 1;
    } else if (!isMoving) {
      animProgress = 0.08;
    }

    function placeByProgress(t) {
      const lat = shop.lat + (dest.lat - shop.lat) * t;
      const lng = shop.lng + (dest.lng - shop.lng) * t;
      const label = isDelivered
        ? "Delivered"
        : isMoving
          ? `${DEFAULT_SHOP.riderLabel} (Out for Delivery)`
          : DEFAULT_SHOP.stallLabel;
      placeRiderAt(lat, lng, label);
    }

    placeByProgress(animProgress);

    if (isMoving) {
      riderAnimTimer = setInterval(() => {
        animProgress = animProgress >= 0.96 ? 0.25 : animProgress + 0.04;
        placeByProgress(animProgress);
      }, 1500);
    }
  }

  function scheduleAutoRefresh(order) {
    if (autoRefreshTimer) {
      clearInterval(autoRefreshTimer);
      autoRefreshTimer = null;
    }
    if (!order) return;
    const status = normalizeStatus(order);
    if (isDeliveredStatus(status) || status === "CANCELLED") return;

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
    lastRefreshLabel = `Updated ${formatTimeShort(Date.now())}`;
    const shop = getShopCoords();
    const addr = (order && order.address) || shop;
    const dest = {
      lat: Number.isFinite(Number(addr.lat)) ? Number(addr.lat) : shop.lat + 0.01,
      lng: Number.isFinite(Number(addr.lng)) ? Number(addr.lng) : shop.lng + 0.01
    };
    if (trackMap && baseTileLayer) {
      baseTileLayer.redraw();
    }
    ensureMap(order, shop, dest, true);
    startRiderAnimation(order, shop, dest);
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
    const status = normalizeStatus(order);
    const createdTs = Date.parse((order && order.createdAt) || "") || nowMs;
    const isConfirmed = ["CONFIRMED", "PREPARING", "PICKED_UP", "OUT_FOR_DELIVERY", "DELIVERED", "DELIVERY_CONFIRMED"].includes(status);
    const isPreparing = ["PREPARING", "PICKED_UP", "OUT_FOR_DELIVERY", "DELIVERED", "DELIVERY_CONFIRMED"].includes(status);
    const isOut = isPickedUpOrOut(status) || isDeliveredStatus(status);
    const isDelivered = isDeliveredStatus(status);

    const steps = [
      { label: "Order Confirmed", sub: formatTimeShort(createdTs), done: isConfirmed || status === "PLACED", active: status === "PLACED" || status === "CONFIRMED" },
      { label: "Preparing Fresh Momos", sub: isPreparing ? "Steaming" : "Queued", done: isOut, active: status === "PREPARING" },
      { label: "Out for Delivery", sub: isOut ? "Live Rider" : "Pending", done: isDelivered, active: isPickedUpOrOut(status) },
      { label: "Delivered", sub: isDelivered ? "Completed" : "Final", done: isDelivered, active: isDelivered }
    ];

    const cells = steps.map((s) => {
      const bg = s.done ? "#16a34a" : s.active ? "#ea580c" : "#e5e7eb";
      const fg = s.done || s.active ? "#ffffff" : "#6b7280";
      const mark = s.done ? "✓" : "•";
      return `
        <div style="flex:1;min-width:0;text-align:center">
          <div style="width:32px;height:32px;margin:0 auto 4px;border-radius:50%;background:${bg};color:${fg};display:flex;align-items:center;justify-content:center;font-weight:900;font-size:13px;box-shadow:${s.active ? "0 0 0 4px rgba(234,88,12,.18)" : "none"}">${mark}</div>
          <div style="font-size:10px;font-weight:800;line-height:1.2">${s.label}</div>
          <div style="font-size:9px;color:var(--muted);margin-top:2px">${s.sub}</div>
        </div>
      `;
    }).join("");

    return `
      <div class="card" style="padding:12px;border-radius:14px">
        <div style="display:flex;justify-content:space-between;align-items:flex-start;gap:4px">${cells}</div>
      </div>
    `;
  }

  function renderOrderBillCard(order, payLabel) {
    const items = Array.isArray(order.items) ? order.items : [];
    const itemsHtml = items.length
      ? items.map((x) => `
          <div style="display:flex;justify-content:space-between;gap:8px;font-size:12px;padding:3px 0">
            <span>${x.name} × ${x.qty}</span>
            <strong>₹${x.subtotal || (Number(x.price || 0) * Number(x.qty || 0))}</strong>
          </div>
        `).join("")
      : `<div style="font-size:12px;color:var(--muted)">Momos Order</div>`;

    const itemsTotal = Number(order.itemsTotal || 0);
    const deliveryFee = Number(order.deliveryFee || 0);
    const packagingFee = Number(order.packagingFee || 0);
    const tipAmt = Number(order.deliveryTip || 0);
    const totalAmt = Number(order.total || (itemsTotal + deliveryFee + packagingFee + tipAmt));
    const noteHtml = order.cookingInstruction
      ? `<div style="font-size:11px;color:var(--muted);margin-top:6px">Note: ${order.cookingInstruction}</div>`
      : "";

    return `
      <div class="card" style="padding:12px;border-radius:14px">
        <strong style="font-size:13px">Order Bill &amp; Details</strong>
        <div style="margin-top:8px;border-top:1px dashed var(--border);padding-top:8px">
          ${itemsHtml}
        </div>
        ${noteHtml}
        <div style="margin-top:8px;border-top:1px solid var(--border);padding-top:8px;font-size:12px">
          <div style="display:flex;justify-content:space-between;padding:2px 0"><span>Item Total</span><strong>₹${itemsTotal}</strong></div>
          <div style="display:flex;justify-content:space-between;padding:2px 0"><span>Delivery Fee</span><strong>${deliveryFee === 0 ? "FREE" : `₹${deliveryFee}`}</strong></div>
          <div style="display:flex;justify-content:space-between;padding:2px 0"><span>Packaging Fee</span><strong>₹${packagingFee}</strong></div>
          ${tipAmt > 0 ? `<div style="display:flex;justify-content:space-between;padding:2px 0"><span>Delivery Tip (UPI)</span><strong>₹${tipAmt}</strong></div>` : ""}
          <div style="display:flex;justify-content:space-between;padding:6px 0 0;border-top:1px dashed var(--border);font-size:13.5px;font-weight:900">
            <span>Grand Total (${payLabel})</span>
            <span>₹${totalAmt}</span>
          </div>
        </div>
      </div>
    `;
  }

  function renderTrackingPanel(order, nowMs) {
    const host = document.getElementById("liveTrackingPanel");
    if (!host || !order) return;

    const prevOrderId = activeOrderRef && activeOrderRef.id;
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

    const status = normalizeStatus(order);
    const liveRider = extractRiderLiveCoords(order);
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
    const code = order.deliveryCode || "1234";

    const tipButtonsHtml = tipPresets
      .map((amt) => {
        const href = eng ? eng.buildUpiPayUrl(amt, "Delivery Tip") : "#";
        return `<a class="btn btn-outline btn-sm" style="border-radius:9px" href="${href}">₹${amt}</a>`;
      })
      .join("");

    const customTipHref = eng
      ? eng.buildUpiPayUrl(Math.max(50, currentTip || 50), "Delivery Tip")
      : "#";

    const upiPayHref = eng
      ? eng.buildUpiPayUrl(totalAmt, `Order #${order.id}`)
      : `upi://pay?pa=${encodeURIComponent(DEFAULT_SHOP.upi)}&pn=${encodeURIComponent(DEFAULT_SHOP.name)}&am=${totalAmt}&cu=INR`;

    const switchToUpiButtonHtml = !isPaid
      ? `<a class="btn btn-primary" style="margin:8px 0 0;border-radius:12px;background:linear-gradient(90deg,#ea580c,#c2410c)" href="${upiPayHref}" onclick="window.CHASO_TRACKING_LIVE.switchCodToPaid('${order.id}')">⚡ Switch to UPI Payment (Pay ₹${totalAmt})</a>`
      : `<div class="locked-box" style="margin-top:8px;color:#166534;font-weight:800">✅ Payment Confirmed: Paid (UPI)</div>`;

    const cancelRowHtml = cancel.active
      ? `
        <div style="display:flex;justify-content:space-between;align-items:center;gap:8px;margin-top:10px;padding-top:10px;border-top:1px dashed var(--border)">
          <div style="font-size:12px;font-weight:800;color:#991b1b">Cancel Order Window: ${cancel.countdownText}</div>
          <button type="button" class="btn btn-outline btn-sm" onclick="if(typeof openCancelOrderModal==='function')openCancelOrderModal('${order.id}');else if(typeof customerCancelOrder==='function')customerCancelOrder('${order.id}')">Cancel Order</button>
        </div>
      `
      : cancel.expiredText
        ? `<div style="display:flex;justify-content:space-between;align-items:center;gap:8px;margin-top:10px;padding-top:10px;border-top:1px dashed var(--border);font-size:12px;color:var(--muted)"><span>Cancel Order Window</span><strong>${cancel.expiredText}</strong></div>`
        : "";

    const codeBoxHtml = rules.requireDeliveryCode !== false
      ? `
        <div class="card" style="padding:12px;border-radius:14px;display:flex;justify-content:space-between;align-items:center;gap:8px">
          <div>
            <div style="font-size:12px;font-weight:800">Delivery Verification Code</div>
            <div style="font-size:11px;color:var(--muted)">Share with ${DEFAULT_SHOP.riderLabel} at doorstep</div>
          </div>
          <span class="pill" style="background:#dc2626;color:#fff;font-size:15px;padding:5px 12px">${code}</span>
        </div>
      `
      : "";

    const riderStatusBadge = isPickedUpOrOut(status)
      ? (liveRider ? "Rider Live GPS Moving" : "Rider Out for Delivery")
      : `Rider ${distKm.toFixed(1)} km away`;

    const mapEl = document.getElementById("map");
    if (mapEl && mapEl.parentElement && mapEl.parentElement.id === "chasoTrackMapMount") {
      document.body.appendChild(mapEl);
    }

    host.innerHTML = `
      <div class="card" style="padding:12px;border-radius:14px;background:linear-gradient(90deg,#8e1616,#5e0c0c);color:#fff;border:0">
        <div style="display:flex;justify-content:space-between;align-items:center;gap:8px">
          <div>
            <div style="font-size:15px;font-weight:900">Track Order — #${order.id}</div>
            <div style="font-size:11px;color:#fef3c7">Chaso Momos • Padiyur, Kangayam Rd</div>
          </div>
          <button type="button" class="btn btn-outline btn-sm" style="background:#fff;color:#8e1616;border:0" onclick="if(typeof showScreen==='function')showScreen('menu')">← Menu</button>
        </div>
      </div>

      ${renderHorizontalStepper(order, now)}

      <div class="card" style="padding:12px;border-radius:14px;background:#fff7ed;border-color:#fed7aa;text-align:center">
        <div style="font-size:13px;font-weight:900;color:#9a3412">Estimated Arrival: ${eta.heading}</div>
        <div style="margin-top:6px"><span class="pill" style="background:#ea580c;color:#fff;font-size:11.5px;padding:5px 12px">${eta.etaText} • ${distKm.toFixed(1)} km</span></div>
      </div>

      <div class="card" style="padding:10px;border-radius:14px">
        <div style="display:flex;justify-content:space-between;align-items:center;gap:6px;flex-wrap:wrap;margin-bottom:8px">
          <span class="pill" style="background:#fff7ed;color:#c2410c">${riderStatusBadge} • ${lastRefreshLabel}</span>
          <div style="display:flex;gap:5px;align-items:center;flex-wrap:wrap">
            <button type="button" class="btn btn-outline btn-sm" onclick="window.CHASO_TRACKING_LIVE.toggleMapLayerMode()">${mapLayerMode === "satellite" ? "🗺 Normal" : "🛰 Satellite"}</button>
            <button type="button" class="btn btn-outline btn-sm" onclick="window.CHASO_TRACKING_LIVE.refreshLiveMap(false)">↻ Refresh</button>
            <button type="button" class="btn btn-outline btn-sm" style="${autoRefreshSec === 10 ? "background:#ea580c;color:#fff;border-color:#ea580c" : ""}" onclick="window.CHASO_TRACKING_LIVE.setAutoRefreshInterval(10)">10s</button>
            <button type="button" class="btn btn-outline btn-sm" style="${autoRefreshSec === 30 ? "background:#ea580c;color:#fff;border-color:#ea580c" : ""}" onclick="window.CHASO_TRACKING_LIVE.setAutoRefreshInterval(30)">30s</button>
          </div>
        </div>
        <div id="chasoTrackMapMount"></div>
        <div style="display:flex;justify-content:flex-end;margin-top:8px">
          <button type="button" class="btn btn-outline btn-sm" style="${customerLiveGpsEnabled ? "background:#2563eb;color:#fff;border-color:#2563eb" : ""}" onclick="window.CHASO_TRACKING_LIVE.toggleShareLiveGps()">${customerLiveGpsEnabled ? "📍 Live GPS On" : "📍 Share My Live GPS"}</button>
        </div>
      </div>

      <div class="card" style="padding:12px;border-radius:14px">
        <div style="display:flex;justify-content:space-between;align-items:center">
          <strong style="font-size:13px">Payment: ${payLabel}</strong>
          <strong style="font-size:13px">₹${totalAmt}</strong>
        </div>
        ${cancelRowHtml}
        ${switchToUpiButtonHtml}
      </div>

      <div class="card" style="padding:12px;border-radius:14px">
        <strong style="font-size:12.5px">Tip Your ${DEFAULT_SHOP.riderLabel} (UPI)</strong>
        <div style="margin-top:8px;display:flex;gap:6px;flex-wrap:wrap;align-items:center">
          ${tipButtonsHtml}
          ${rules.allowCustomTip !== false ? `<a class="btn btn-outline btn-sm" style="border-radius:9px" href="${customTipHref}">+ Custom Tip</a>` : ""}
        </div>
      </div>

      ${codeBoxHtml}

      ${renderOrderBillCard(order, payLabel)}

      <div style="display:flex;gap:6px;margin-top:6px">
        <a class="btn btn-outline btn-sm" style="flex:1;padding:10px" href="tel:${contact.phone}">Call Rider</a>
        <a class="btn btn-green btn-sm" style="flex:1;padding:10px" href="${buildRiderChatUrl(order)}" target="_blank" rel="noopener">WhatsApp Rider</a>
        <a class="btn btn-outline btn-sm" style="flex:1;padding:10px" href="${buildWhatsAppSupportUrl(order)}" target="_blank" rel="noopener">Support Chat</a>
      </div>
    `;

    ensureMap(order, shop, dest, prevOrderId !== order.id);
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
    toggleMapLayerMode,
    refreshLiveMap,
    setAutoRefreshInterval,
    toggleShareLiveGps,
    syncMapLayering,
    renderTrackingPanel
  };
})(window);
