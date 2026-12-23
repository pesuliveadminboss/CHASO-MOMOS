window.CHASO_SELLER_OPS = (function () {
  const TARGET_KEY = "chaso_daily_target";
  const MENU_ITEMS_KEY = "chaso_dynamic_menu";
  const PICKUP_ONLY_KEY = "chaso_pickup_only";

  const DEFAULT_MENU_ITEMS = [
    { id: "veg", name: "Veg Momos", pieces: 10, price: 70, spice: "Mild", allergen: "Wheat, Soy", lockedBase: true },
    { id: "chk5", name: "Chicken Momos", pieces: 5, price: 70, spice: "Medium", allergen: "Wheat, Soy", lockedBase: true },
    { id: "chk10", name: "Chicken Momos", pieces: 10, price: 140, spice: "Medium", allergen: "Wheat, Soy", lockedBase: true }
  ];

  function format12Hour(hhmm) {
    if (!hhmm || !String(hhmm).includes(":")) return String(hhmm || "");
    const parts = String(hhmm).split(":").map(Number);
    const h24 = Number.isFinite(parts[0]) ? parts[0] : 0;
    const min = Number.isFinite(parts[1]) ? parts[1] : 0;
    const period = h24 >= 12 ? "PM" : "AM";
    const h12 = h24 % 12 === 0 ? 12 : h24 % 12;
    return `${h12}:${String(min).padStart(2, "0")} ${period}`;
  }

  function getDailyTarget() {
    const raw = Number(localStorage.getItem(TARGET_KEY) || "200");
    return Number.isFinite(raw) && raw > 0 ? raw : 200;
  }

  function setDailyTarget(val) {
    const n = Math.max(1, parseInt(val, 10) || 200);
    localStorage.setItem(TARGET_KEY, String(n));
    return n;
  }

  function getPickupOnlyMode() {
    return localStorage.getItem(PICKUP_ONLY_KEY) === "1";
  }

  function setPickupOnlyMode(enabled) {
    localStorage.setItem(PICKUP_ONLY_KEY, enabled ? "1" : "0");
    return !!enabled;
  }

  function getMenuItems(fallbackPrices) {
    try {
      const saved = JSON.parse(localStorage.getItem(MENU_ITEMS_KEY) || "null");
      if (Array.isArray(saved) && saved.length) return saved;
    } catch {}
    const p = fallbackPrices || {};
    return DEFAULT_MENU_ITEMS.map(item => ({
      ...item,
      price: item.id === "veg" ? (p.veg || 70) : item.id === "chk5" ? (p.chk5 || 70) : (p.chk10 || 140)
    }));
  }

  function saveMenuItems(items) {
    const clean = Array.isArray(items) ? items : DEFAULT_MENU_ITEMS;
    localStorage.setItem(MENU_ITEMS_KEY, JSON.stringify(clean));
    return clean;
  }

  function isSameDay(ts, refDate) {
    if (!ts) return false;
    const d = new Date(ts);
    return (
      d.getFullYear() === refDate.getFullYear() &&
      d.getMonth() === refDate.getMonth() &&
      d.getDate() === refDate.getDate()
    );
  }

  function filterOrders(orders, opts) {
    const list = Array.isArray(orders) ? orders : [];
    const filter = (opts && opts.filter) || "ALL";
    const dateStr = opts && opts.dateStr ? String(opts.dateStr) : "";
    const now = new Date();
    const yesterday = new Date(now.getFullYear(), now.getMonth(), now.getDate() - 1);

    return list.filter(o => {
      if (!o) return false;
      if (dateStr) {
        const d = o.createdAt ? new Date(o.createdAt) : null;
        if (!d || Number.isNaN(d.getTime())) return false;
        const iso = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
        if (iso !== dateStr) return false;
      }
      if (filter === "TODAY") return isSameDay(o.createdAt, now);
      if (filter === "YESTERDAY") return isSameDay(o.createdAt, yesterday);
      if (filter === "CONFIRMED_DELIVERED") return ["ConfirmedBySeller", "Preparing", "PickedUp", "Delivered"].includes(o.status);
      if (filter === "CANCELLED") return o.status === "Cancelled";
      return true;
    });
  }

  function computeSummary(orders, targetOverride) {
    const list = Array.isArray(orders) ? orders : [];
    const now = new Date();
    const thirtyDaysAgo = Date.now() - 30 * 24 * 60 * 60 * 1000;

    const todayOrders = list.filter(o => isSameDay(o.createdAt, now));
    const validToday = todayOrders.filter(o => o.status !== "Cancelled");
    const cancelToday = todayOrders.filter(o => o.status === "Cancelled");
    const confirmedToday = todayOrders.filter(o => ["ConfirmedBySeller", "Preparing", "PickedUp", "Delivered"].includes(o.status));

    const monthOrders = list.filter(o => Number(o.createdAt || 0) >= thirtyDaysAgo && o.status !== "Cancelled");
    const monthSales = monthOrders.reduce((sum, o) => sum + Number(o.total || 0), 0);

    const phoneCounts = {};
    list.forEach(o => {
      const k = String(o.phone || o.name || "").trim();
      if (k) phoneCounts[k] = (phoneCounts[k] || 0) + 1;
    });
    const todayKeys = new Set(todayOrders.map(o => String(o.phone || o.name || "").trim()).filter(Boolean));
    let newCustomers = 0;
    todayKeys.forEach(k => { if ((phoneCounts[k] || 0) <= 1) newCustomers++; });

    let vegPlates = 0, chk5Plates = 0, chk10Plates = 0, totalPiecesSold = 0;
    validToday.forEach(o => {
      const q = o.qty || {};
      const v = Number(q.veg || 0);
      const c5 = Number(q.chk5 || 0);
      const c10 = Number(q.chk10 || 0);
      vegPlates += v;
      chk5Plates += c5;
      chk10Plates += c10;
      totalPiecesSold += v * 10 + c5 * 5 + c10 * 10;
    });

    const target = Number(targetOverride || getDailyTarget());
    const remainingPieces = Math.max(0, target - totalPiecesSold);

    return {
      todayOrdersCount: todayOrders.length,
      todaySales: validToday.reduce((a, b) => a + Number(b.total || 0), 0),
      todayCancelledCount: cancelToday.length,
      todayConfirmedCount: confirmedToday.length,
      todayPlates: validToday.reduce((a, b) => a + Number(b.plates || 0), 0),
      newCustomers,
      vegPlates,
      chk5Plates,
      chk10Plates,
      totalPiecesSold,
      target,
      remainingPieces,
      monthSales,
      monthOrdersCount: monthOrders.length
    };
  }

  function getSpamFlags(orders) {
    const stats = {};
    (orders || []).forEach(o => {
      const phone = String(o.phone || "").replace(/\D/g, "");
      if (!phone) return;
      if (!stats[phone]) stats[phone] = { total: 0, cancelled: 0 };
      stats[phone].total++;
      if (o.status === "Cancelled") stats[phone].cancelled++;
    });
    const flagged = {};
    Object.keys(stats).forEach(phone => {
      if (stats[phone].cancelled >= 3) flagged[phone] = stats[phone];
    });
    return flagged;
  }

  function buildCsvExport(orders) {
    const headers = ["id", "createdAt", "name", "phone", "orderType", "payMode", "plates", "total", "status", "cancelReason"];
    const esc = v => `"${String(v ?? "").replace(/"/g, '""')}"`;
    const rows = (orders || []).map(o => [
      o.id,
      o.createdAt ? new Date(o.createdAt).toISOString() : "",
      o.name,
      o.phone,
      o.orderType,
      o.payMode,
      o.plates,
      o.total,
      o.status,
      o.cancelReason || ""
    ].map(esc).join(","));
    return [headers.join(","), ...rows].join("\n");
  }

  return {
    DEFAULT_MENU_ITEMS,
    format12Hour,
    getDailyTarget,
    setDailyTarget,
    getPickupOnlyMode,
    setPickupOnlyMode,
    getMenuItems,
    saveMenuItems,
    filterOrders,
    computeSummary,
    getSpamFlags,
    buildCsvExport
  };
})();
