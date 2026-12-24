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
