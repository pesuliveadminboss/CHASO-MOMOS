// Chaso Momos - Checkout, Delivery Rules & Order Calculation Module
// Version: v107

(function (global) {
  "use strict";

  const STORAGE_KEYS = {
    deliveryRules: "chaso_delivery_rules_v107",
    orders: "chaso_orders_v107",
    cart: "chaso_cart_v107"
  };

  const DEFAULT_DELIVERY_RULES = {
    freeRadiusKm: 5,
    midRadiusKm: 10,
    maxRadiusKm: 20,
    midRatePerKm: 10,   // 5 - 10 km: ₹10/km
    farRatePerKm: 15,   // 10 - 20 km: ₹15/km
    tickerText: "FREE Delivery 0-5 km | 5-10 km: ₹10/km | 10-20 km: ₹15/km | Max 20 km"
  };

  function getDeliveryRules() {
    try {
      const raw = localStorage.getItem(STORAGE_KEYS.deliveryRules);
      if (raw) {
        return Object.assign({}, DEFAULT_DELIVERY_RULES, JSON.parse(raw));
      }
    } catch (_) {}
    return Object.assign({}, DEFAULT_DELIVERY_RULES);
  }

  function saveDeliveryRules(rules) {
    const merged = Object.assign({}, DEFAULT_DELIVERY_RULES, rules || {});
    try {
      localStorage.setItem(STORAGE_KEYS.deliveryRules, JSON.stringify(merged));
    } catch (_) {}
    return merged;
  }

  function calculateDeliveryFee(distanceKm) {
    const rules = getDeliveryRules();
    const d = Number(distanceKm);
    if (!Number.isFinite(d) || d < 0) {
      return { allowed: false, fee: 0, label: "Invalid distance" };
    }
    if (d > rules.maxRadiusKm) {
      return {
        allowed: false,
        fee: 0,
        label: "Outside delivery radius (Max " + rules.maxRadiusKm + " km)"
      };
    }
    if (d <= rules.freeRadiusKm) {
      return { allowed: true, fee: 0, label: "FREE Delivery (0-" + rules.freeRadiusKm + " km)" };
    }
    if (d <= rules.midRadiusKm) {
      const extraKm = Math.ceil(d - rules.freeRadiusKm);
      const fee = extraKm * rules.midRatePerKm;
      return {
        allowed: true,
        fee: fee,
        label: "₹" + rules.midRatePerKm + "/km beyond " + rules.freeRadiusKm + " km"
      };
    }
    const midKm = rules.midRadiusKm - rules.freeRadiusKm;
    const farKm = Math.ceil(d - rules.midRadiusKm);
    const fee = (midKm * rules.midRatePerKm) + (farKm * rules.farRatePerKm);
    return {
      allowed: true,
      fee: fee,
      label: "₹" + rules.midRatePerKm + "/km (5-10 km) + ₹" + rules.farRatePerKm + "/km (10-20 km)"
    };
  }

  function loadCart() {
    try {
      const raw = localStorage.getItem(STORAGE_KEYS.cart);
      const parsed = raw ? JSON.parse(raw) : [];
      return Array.isArray(parsed) ? parsed : [];
    } catch (_) {
      return [];
    }
  }

  function saveCart(items) {
    try {
      localStorage.setItem(STORAGE_KEYS.cart, JSON.stringify(Array.isArray(items) ? items : []));
    } catch (_) {}
  }

  function calculateCartTotals(items, distanceKm) {
    const list = Array.isArray(items) ? items : loadCart();
    let subtotal = 0;
    let totalQty = 0;

    list.forEach(function (item) {
      const price = Number(item.price) || 0;
      const qty = Number(item.qty) || 0;
      subtotal += price * qty;
      totalQty += qty;
    });

    const delivery = calculateDeliveryFee(distanceKm);
    return {
      itemCount: totalQty,
      subtotal: subtotal,
      deliveryFee: delivery.allowed ? delivery.fee : 0,
      deliveryAllowed: delivery.allowed,
      deliveryLabel: delivery.label,
      total: subtotal + (delivery.allowed ? delivery.fee : 0)
    };
  }

  function loadOrders() {
    try {
      const raw = localStorage.getItem(STORAGE_KEYS.orders);
      const parsed = raw ? JSON.parse(raw) : [];
      return Array.isArray(parsed) ? parsed : [];
    } catch (_) {
      return [];
    }
  }

  function saveOrders(orders) {
    try {
      localStorage.setItem(STORAGE_KEYS.orders, JSON.stringify(Array.isArray(orders) ? orders : []));
    } catch (_) {}
  }

  function createOrder(orderPayload) {
    const data = orderPayload || {};
    const orders = loadOrders();
    const orderId = "CM-" + Date.now().toString().slice(-6);
    const record = {
      id: orderId,
      customerName: String(data.customerName || "Customer").trim(),
      customerPhone: String(data.customerPhone || "").replace(/\D/g, "").slice(-10),
      address: data.address || {},
      items: Array.isArray(data.items) ? data.items : [],
      subtotal: Number(data.subtotal) || 0,
      deliveryFee: Number(data.deliveryFee) || 0,
      total: Number(data.total) || 0,
      distanceKm: Number(data.distanceKm) || 0,
      status: "NEW",
      createdAt: Date.now()
    };

    orders.unshift(record);
    saveOrders(orders);
    saveCart([]);

    if (global.ChasoShell && typeof global.ChasoShell.triggerNewOrderAlert === "function") {
      global.ChasoShell.triggerNewOrderAlert(record);
    }
    return record;
  }

  function getTodaySummary() {
    const orders = loadOrders();
    const startOfDay = new Date();
    startOfDay.setHours(0, 0, 0, 0);
    const startMs = startOfDay.getTime();

    let todayOrders = 0;
    let totalSales = 0;

    orders.forEach(function (o) {
      if ((Number(o.createdAt) || 0) >= startMs && o.status !== "CANCELLED") {
        todayOrders += 1;
        totalSales += Number(o.total) || 0;
      }
    });

    return {
      todayOrders: todayOrders,
      totalSales: totalSales
    };
  }

  global.ChasoCheckout = {
    version: "v107",
    getDeliveryRules: getDeliveryRules,
    saveDeliveryRules: saveDeliveryRules,
    calculateDeliveryFee: calculateDeliveryFee,
    loadCart: loadCart,
    saveCart: saveCart,
    calculateCartTotals: calculateCartTotals,
    loadOrders: loadOrders,
    saveOrders: saveOrders,
    createOrder: createOrder,
    getTodaySummary: getTodaySummary
  };
})(window);
