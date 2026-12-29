(function (global) {
  const STORAGE_KEYS = {
    orders: "chaso_orders_v1",
    shopCtrl: "chaso_shop_control",
    stall: "chaso_stall_v1",
    deliveryRules: "chaso_delivery_rules_v1",
    orderSeq: "chaso_order_seq_v1"
  };

  const DEFAULT_RULES = {
    maxRadiusKm: 20,
    freeRadiusKm: 5,
    midRadiusKm: 10,
    roadFactor: 1.28,
    blockOutsideMaxRadius: true,
    midRatePerKm: 10,
    farRatePerKm: 15,
    largeOrderThreshold: 200,
    largeOrderMinPlates: 2,
    largeOrderRatePerKm: 5,
    prepMinutes: 60,
    cancelWindowMinutes: 3,
    riderName: "Chaso Momos Rider",
    riderPhone: "6381528154",
    riderWhatsApp: "916381528154",
    tipPresets: [10, 20, 30, 50],
    customTipAmount: 0,
    allowCustomTip: true,
    requireDeliveryCode: true,
    showTickerBanner: true
  };

  const DEFAULT_SHOP = {
    lat: 11.08515,
    lng: 77.47680,
    name: "CHASO MOMOS",
    upi: "cchandran63332@ybl"
  };

  const RADIUS_OUTSIDE_ALERT = "Neenga delivery radius ah thaandi irukkeenga";
  const ORDER_RADIUS_BLOCK_ALERT = "Delivery 20 km radius kulla iruntha thaan order confirmation panna mudiyum";

  function readJson(key, fallback) {
    try {
      return JSON.parse(localStorage.getItem(key) || JSON.stringify(fallback));
    } catch {
      return fallback;
    }
  }

  function writeJson(key, value) {
    localStorage.setItem(key, JSON.stringify(value));
  }

  function getShopCoords() {
    const cfgCoords = global.CHASO_CONFIG && global.CHASO_CONFIG.stallCoords;
    const stall = readJson(STORAGE_KEYS.stall, null);
    const lat = Number((stall && stall.lat) || (cfgCoords && cfgCoords.lat) || DEFAULT_SHOP.lat);
    const lng = Number((stall && stall.lng) || (cfgCoords && cfgCoords.lng) || DEFAULT_SHOP.lng);
    return {
      lat: Number.isFinite(lat) ? lat : DEFAULT_SHOP.lat,
      lng: Number.isFinite(lng) ? lng : DEFAULT_SHOP.lng
    };
  }

  function getDeliveryRules() {
    const cfg = global.CHASO_CONFIG || {};
    const cfgDel = cfg.delivery || {};
    const saved = readJson(STORAGE_KEYS.deliveryRules, {});
    return Object.assign({}, DEFAULT_RULES, {
      maxRadiusKm: Number(cfgDel.maxRadiusKm) || DEFAULT_RULES.maxRadiusKm,
      freeRadiusKm: Number(cfgDel.freeRadiusKm) || DEFAULT_RULES.freeRadiusKm,
      midRadiusKm: Number(cfgDel.comfortMaxKm) || DEFAULT_RULES.midRadiusKm,
      roadFactor: Number(cfgDel.roadFactor) || DEFAULT_RULES.roadFactor,
      prepMinutes: Number(cfg.prepMinutes) || DEFAULT_RULES.prepMinutes
    }, saved || {});
  }

  function saveDeliveryRules(partialRules) {
    const next = Object.assign({}, getDeliveryRules(), partialRules || {});
    if (Array.isArray(next.tipPresets)) {
      next.tipPresets = next.tipPresets
        .map((n) => Math.max(1, parseInt(n, 10) || 0))
        .filter(Boolean);
    }
    writeJson(STORAGE_KEYS.deliveryRules, next);
    global.dispatchEvent(new CustomEvent("chaso:rules-updated", { detail: next }));
    return next;
  }

  function updateTipPresets(presets) {
    const clean = (Array.isArray(presets) ? presets : [])
      .map((n) => Math.max(1, parseInt(n, 10) || 0))
      .filter(Boolean);
    return saveDeliveryRules({ tipPresets: clean.length ? clean : [10, 20, 30, 50] });
  }

  function addCustomTipPreset(amount) {
    const amt = Math.max(1, parseInt(amount, 10) || 0);
    const rules = getDeliveryRules();
    const list = Array.isArray(rules.tipPresets) ? rules.tipPresets.slice() : [10, 20, 30, 50];
    if (!list.includes(amt)) list.push(amt);
    list.sort((a, b) => a - b);
    return saveDeliveryRules({ tipPresets: list, customTipAmount: amt });
  }

  function setCustomTipAmount(amount) {
    const amt = Math.max(0, parseInt(amount, 10) || 0);
    return saveDeliveryRules({ customTipAmount: amt });
  }

  function haversineKm(lat1, lon1, lat2, lon2) {
    const R = 6371;
    const dLat = ((lat2 - lat1) * Math.PI) / 180;
    const dLon = ((lon2 - lon1) * Math.PI) / 180;
    const a =
      Math.sin(dLat / 2) ** 2 +
      Math.cos((lat1 * Math.PI) / 180) *
        Math.cos((lat2 * Math.PI) / 180) *
        Math.sin(dLon / 2) ** 2;
    return R * 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
  }

  function calculateDeliveryQuote(params) {
    const rules = getDeliveryRules();
    const maxKm = Math.max(1, Number(rules.maxRadiusKm) || 20);
    const roadFactor = Math.max(1, Number(rules.roadFactor) || 1.28);
    const shop = getShopCoords();
    const addr = (params && params.address) || shop;
    const plates = Math.max(0, Number(params && params.plates) || 0);
    const itemsTotal = Math.max(0, Number(params && params.itemsTotal) || 0);
    const orderType = (params && params.orderType) || "Delivery";

    const destLat = Number.isFinite(Number(addr.lat)) ? Number(addr.lat) : shop.lat;
    const destLng = Number.isFinite(Number(addr.lng)) ? Number(addr.lng) : shop.lng;
    const straightKm = haversineKm(shop.lat, shop.lng, destLat, destLng);
    const distanceKm = Number((straightKm * roadFactor).toFixed(2));

    const outsideRadius =
      orderType === "Delivery" &&
      distanceKm > maxKm;

    let fee = 0;
    let tierLabel = "FREE";
    const isLargeOrder =
      itemsTotal >= rules.largeOrderThreshold || plates >= rules.largeOrderMinPlates;

    if (orderType === "Pickup" || plates <= 0 || distanceKm <= rules.freeRadiusKm) {
      fee = 0;
      tierLabel = orderType === "Pickup" ? "Pickup (FREE)" : `FREE (0-${rules.freeRadiusKm} km)`;
    } else if (outsideRadius) {
      fee = 0;
      tierLabel = `Outside ${maxKm} km`;
    } else if (distanceKm <= rules.midRadiusKm) {
      const extraKm = Math.max(1, Math.ceil(distanceKm - rules.freeRadiusKm));
      const rate = isLargeOrder ? rules.largeOrderRatePerKm : rules.midRatePerKm;
      fee = extraKm * rate;
      tierLabel = isLargeOrder
        ? `${extraKm} km × ₹${rate} (200+ offer)`
        : `${extraKm} km × ₹${rate}`;
    } else {
      const extraKm = Math.max(1, Math.ceil(distanceKm - rules.freeRadiusKm));
      const rate = isLargeOrder ? rules.largeOrderRatePerKm : rules.farRatePerKm;
      fee = extraKm * rate;
      tierLabel = isLargeOrder
        ? `${extraKm} km × ₹${rate} (200+ offer)`
        : `${extraKm} km × ₹${rate}`;
    }

    return {
      straightKm,
      distanceKm,
      fee,
      tierLabel,
      outsideRadius,
      shopClosedLike: outsideRadius,
      hideDeliveryMenu: outsideRadius,
      isLargeOrder,
      maxRadiusKm: maxKm,
      menuLockLabel: outsideRadius ? "Mangala" : "",
      alertMessage: outsideRadius ? RADIUS_OUTSIDE_ALERT : "",
      blockMessage: outsideRadius ? ORDER_RADIUS_BLOCK_ALERT : ""
    };
  }

  function validateDeliveryRadius(params, opts) {
    const options = opts || {};
    const quote = calculateDeliveryQuote(params);
    if (!quote.outsideRadius) {
      return { allowed: true, quote, message: "" };
    }
    const msg = options.forOrderConfirm ? ORDER_RADIUS_BLOCK_ALERT : RADIUS_OUTSIDE_ALERT;
    if (options.showAlert !== false && typeof global.alert === "function") {
      global.alert(msg);
    }
    return { allowed: false, quote, message: msg };
  }

  function nextSequentialOrderId() {
    const orders = readJson(STORAGE_KEYS.orders, []);
    let maxSeq = 10000;

    orders.forEach((o) => {
      const match = String((o && o.id) || "").match(/(\d{4,})$/);
      if (match) {
        const n = parseInt(match[1], 10);
        if (Number.isFinite(n) && n > maxSeq) maxSeq = n;
      }
    });

    const savedSeq = parseInt(localStorage.getItem(STORAGE_KEYS.orderSeq) || "10000", 10);
    if (Number.isFinite(savedSeq) && savedSeq > maxSeq) maxSeq = savedSeq;

    const next = maxSeq + 1;
    localStorage.setItem(STORAGE_KEYS.orderSeq, String(next));
    return `CS-${next}`;
  }

  function buildUpiPayUrl(amount, noteLabel) {
    const cfg = global.CHASO_CONFIG || {};
    const upiId = cfg.upiId || DEFAULT_SHOP.upi;
    const brand = cfg.brandName || DEFAULT_SHOP.name;
    const amt = Math.max(0, Number(amount) || 0);
    const label = noteLabel ? `${brand} - ${noteLabel}` : brand;
    return `upi://pay?pa=${encodeURIComponent(upiId)}&pn=${encodeURIComponent(label)}&am=${amt}&cu=INR`;
  }

  function buildTickerText() {
    const r = getDeliveryRules();
    return `0-${r.freeRadiusKm} km FREE • ${r.freeRadiusKm}-${r.midRadiusKm} km ₹${r.midRatePerKm}/km • ${r.midRadiusKm}-${r.maxRadiusKm} km ₹${r.farRatePerKm}/km • Max ${r.maxRadiusKm} km`;
  }

  global.CHASO_DELIVERY_ENGINE = {
    STORAGE_KEYS,
    DEFAULT_RULES,
    RADIUS_OUTSIDE_ALERT,
    ORDER_RADIUS_BLOCK_ALERT,
    getShopCoords,
    getDeliveryRules,
    saveDeliveryRules,
    updateTipPresets,
    addCustomTipPreset,
    setCustomTipAmount,
    haversineKm,
    calculateDeliveryQuote,
    validateDeliveryRadius,
    nextSequentialOrderId,
    buildUpiPayUrl,
    buildTickerText
  };
})(window);
