(function () {
  const KEYS = {
    menu: "chaso_menu_items_v1",
    target: "chaso_momos_target_v1",
    rate: "chaso_momos_piece_rate_v1",
    expenses: "chaso_daily_expenses_v1",
    shopCtrl: "chaso_shop_control",
    sellerPhone: "chaso_seller_phone"
  };

  function resolveAutoPhotoByName(name, type, fallbackIndex) {
    const n = String(name || "").toLowerCase();
    const t = String(type || "").toUpperCase();
    const pool = ["./momos-1.png", "./momos-2.png", "./momos-3.png", "./momos-4.png"];
    if (n.includes("basket") || n.includes("platter") || n.includes("steam") && n.includes("15")) {
      return "./momos-4.png";
    }
    if (t === "NON_VEG" || n.includes("chicken") || n.includes("non-veg") || n.includes("non veg")) {
      if (n.includes("10") || n.includes("platter")) return "./momos-3.png";
      return "./momos-2.png";
    }
    if (t === "VEG" || n.includes("veg")) {
      return "./momos-1.png";
    }
    return pool[(Number(fallbackIndex) || 0) % pool.length];
  }

  function defaultMenuItems() {
    return [
      {
        id: "veg-10",
        name: "Veg Momos (10 pcs)",
        type: "VEG",
        bestseller: true,
        pieces: 10,
        price: 70,
        spice: "Mild",
        promo: "Handmade fresh veggies, soft steamed wrapper, mild spice.",
        photo: "./momos-1.png"
      },
      {
        id: "chk-5",
        name: "Chicken Momos (5 pcs)",
        type: "NON_VEG",
        bestseller: false,
        pieces: 5,
        price: 70,
        spice: "Medium",
        promo: "Juicy handmade chicken filling, served hot with spicy chutney.",
        photo: "./momos-2.png"
      },
      {
        id: "chk-10",
        name: "Chicken Momos (10 pcs)",
        type: "NON_VEG",
        bestseller: true,
        pieces: 10,
        price: 140,
        spice: "Spicy",
        promo: "Full 10 pcs chicken platter - ideal for sharing.",
        photo: "./momos-3.png"
      },
      {
        id: "steam-platter",
        name: "Steamed Momos Basket",
        type: "VEG",
        bestseller: false,
        pieces: 10,
        price: 120,
        spice: "Medium",
        promo: "Freshly steamed momos in bamboo basket with spicy chutney.",
        photo: "./momos-4.png"
      }
    ];
  }

  function normalizeItemType(rawType, name) {
    const t = String(rawType || "").toUpperCase();
    if (t === "NON_VEG" || t === "CHICKEN" || t === "NON-VEG") return "NON_VEG";
    if (t === "VEG") return "VEG";
    const n = String(name || "").toLowerCase();
    return (n.includes("chicken") || n.includes("non-veg") || n.includes("non veg")) ? "NON_VEG" : "VEG";
  }

  function getMenuItems() {
    try {
      const raw = localStorage.getItem(KEYS.menu);
      if (!raw) {
        const items = defaultMenuItems();
        localStorage.setItem(KEYS.menu, JSON.stringify(items));
        return items;
      }
      const parsed = JSON.parse(raw);
      if (!Array.isArray(parsed)) return defaultMenuItems();
      return parsed.map((it, idx) => {
        const type = normalizeItemType(it.type, it.name);
        const photo = it.photo && String(it.photo).trim() && String(it.photo).trim() !== "./logo.png"
          ? String(it.photo).trim()
          : resolveAutoPhotoByName(it.name, type, idx);
        return Object.assign({}, it, {
          type,
          bestseller: Boolean(it.bestseller),
          photo
        });
      });
    } catch (e) {
      return defaultMenuItems();
    }
  }

  function saveMenuItems(items) {
    const normalized = Array.isArray(items) ? items : [];
    localStorage.setItem(KEYS.menu, JSON.stringify(normalized));
    if (typeof window.syncMenuToCloud === "function") {
      window.syncMenuToCloud(normalized).catch(() => {});
    }
    window.dispatchEvent(new CustomEvent("chaso:menu-updated", { detail: normalized }));
  }

  function upsertMenuItem(item) {
    const items = getMenuItems();
    const id = item.id || `item-${Date.now()}`;
    const idx = items.findIndex((x) => x.id === id);
    const name = String(item.name || "Momos").trim();
    const type = normalizeItemType(item.type, name);
    const rawPhoto = String(item.photo || "").trim();
    const photo = (!rawPhoto || rawPhoto === "./logo.png")
      ? resolveAutoPhotoByName(name, type, idx >= 0 ? idx : items.length)
      : rawPhoto;

    const normalized = {
      id,
      name,
      type,
      bestseller: Boolean(item.bestseller),
      pieces: Math.max(1, parseInt(item.pieces, 10) || 10),
      price: Math.max(0, Number(item.price) || 0),
      spice: String(item.spice || "Medium").trim(),
      promo: String(item.promo || (type === "VEG" ? "Freshly steamed veg handmade momos." : "Freshly steamed non-veg handmade momos.")).trim(),
      photo
    };
    if (idx >= 0) items[idx] = normalized;
    else items.push(normalized);
    saveMenuItems(items);
    return items;
  }

  function deleteMenuItem(id) {
    const items = getMenuItems().filter((x) => x.id !== id);
    saveMenuItems(items);
    return items;
  }

  function getDailyTargetMomos() {
    const v = parseInt(localStorage.getItem(KEYS.target) || "250", 10);
    return isNaN(v) || v < 1 ? 250 : v;
  }

  function setDailyTargetMomos(val) {
    const n = Math.max(1, parseInt(val, 10) || 250);
    localStorage.setItem(KEYS.target, String(n));
    return n;
  }

  function getPerPieceRate() {
    const v = Number(localStorage.getItem(KEYS.rate) || "14");
    return isNaN(v) || v < 0 ? 14 : v;
  }

  function setPerPieceRate(val) {
    const n = Math.max(0, Number(val) || 0);
    localStorage.setItem(KEYS.rate, String(n));
    return n;
  }

  function dateKeyFromOffset(offsetDays) {
    const d = new Date();
    d.setDate(d.getDate() + (offsetDays || 0));
    return d.toISOString().slice(0, 10);
  }

  function normalizeDateKey(input) {
    if (!input) return dateKeyFromOffset(0);
    if (typeof input === "string" && /^\d{4}-\d{2}-\d{2}$/.test(input)) return input;
    const d = new Date(input);
    if (isNaN(d.getTime())) return dateKeyFromOffset(0);
    return d.toISOString().slice(0, 10);
  }

  function getExpensesMap() {
    try {
      return JSON.parse(localStorage.getItem(KEYS.expenses) || "{}");
    } catch (e) {
      return {};
    }
  }

  function getDailyExpense(dateKey) {
    const key = normalizeDateKey(dateKey);
    const map = getExpensesMap();
    const entry = map[key] || {};
    const materials = Math.max(0, Number(entry.materials) || 0);
    const fuel = Math.max(0, Number(entry.fuel) || 0);
    return { materials, fuel, total: materials + fuel };
  }

  function saveDailyExpense(dateKey, materials, fuel) {
    const key = normalizeDateKey(dateKey);
    const map = getExpensesMap();
    const m = Math.max(0, Number(materials) || 0);
    const f = Math.max(0, Number(fuel) || 0);
    map[key] = { materials: m, fuel: f, updatedAt: new Date().toISOString() };
    localStorage.setItem(KEYS.expenses, JSON.stringify(map));
    return { materials: m, fuel: f, total: m + f };
  }

  function orderMomosCount(order) {
    if (!order) return 0;
    if (Array.isArray(order.items) && order.items.length) {
      return order.items.reduce((sum, it) => {
        const qty = Number(it.qty) || 0;
        const pcs = Number(it.pieces) || (String(it.id || "").includes("5") ? 5 : 10);
        return sum + qty * pcs;
      }, 0);
    }
    const q = order.qty || {};
    return (Number(q.veg) || 0) * 10 + (Number(q.chk5) || 0) * 5 + (Number(q.chk10) || 0) * 10;
  }

  function normalizeOrderStatus(status) {
    return String(status || "PLACED").toUpperCase().replace(/\s+/g, "_");
  }

  function isCancelledOrderStatus(status) {
    return normalizeOrderStatus(status) === "CANCELLED";
  }

  function isConfirmedDeliveryOrderStatus(status) {
    return ["DELIVERED", "CONFIRMED", "DELIVERY_CONFIRMED"].includes(normalizeOrderStatus(status));
  }

  function buildShiftLogLabel(status) {
    if (isCancelledOrderStatus(status)) return "Cancel";
    if (isConfirmedDeliveryOrderStatus(status)) return "Delivery";
    return normalizeOrderStatus(status);
  }

  function buildDailySummary(orders, dateKey) {
    const targetDate = normalizeDateKey(dateKey);
    const list = Array.isArray(orders) ? orders : [];
    const dayOrders = list.filter((o) => normalizeDateKey(o.createdAt) === targetDate);
    const cancelledOrdersList = dayOrders.filter((o) => isCancelledOrderStatus(o.status));
    const confirmedDeliveryList = dayOrders.filter((o) => isConfirmedDeliveryOrderStatus(o.status));
    const activeOrders = dayOrders.filter((o) => !isCancelledOrderStatus(o.status));

    let grossIncome = 0;
    let deliveryFees = 0;
    let cashCollected = 0;
    let upiCollected = 0;
    let totalMomos = 0;
    const itemBreakdown = {};

    activeOrders.forEach((o) => {
      const total = Number(o.total) || 0;
      const fee = Number(o.deliveryFee) || 0;
      const pcs = orderMomosCount(o);
      grossIncome += total;
      deliveryFees += fee;
      totalMomos += pcs;

      const pay = String(o.payMode || "COD").toUpperCase();
      if (pay === "UPI") upiCollected += total;
      else cashCollected += total;

      if (Array.isArray(o.items) && o.items.length) {
        o.items.forEach((it) => {
          const k = it.name || it.id || "Momos";
          if (!itemBreakdown[k]) itemBreakdown[k] = { name: k, qty: 0, momos: 0, amount: 0 };
          const q = Number(it.qty) || 0;
          const p = Number(it.pieces) || 10;
          itemBreakdown[k].qty += q;
          itemBreakdown[k].momos += q * p;
          itemBreakdown[k].amount += Number(it.subtotal) || q * (Number(it.price) || 0);
        });
      }
    });

    const targetMomos = getDailyTargetMomos();
    const pieceRate = getPerPieceRate();
    const expenses = getDailyExpense(targetDate);
    const remainingNetProfit = grossIncome - expenses.total;
    const rateCalculatedSales = totalMomos * pieceRate;
    const targetPct = Math.min(100, Math.round((totalMomos / Math.max(1, targetMomos)) * 100));

    return {
      dateKey: targetDate,
      totalOrders: dayOrders.length,
      confirmedOrders: activeOrders.length,
      confirmedDeliveryCount: confirmedDeliveryList.length,
      cancelledOrders: cancelledOrdersList.length,
      grossIncome,
      deliveryFees,
      cashCollected,
      upiCollected,
      totalMomos,
      targetMomos,
      targetPct,
      pieceRate,
      rateCalculatedSales,
      expenses,
      remainingNetProfit,
      itemBreakdown: Object.values(itemBreakdown),
      shiftLog: dayOrders.map((o) => {
        const pcs = orderMomosCount(o);
        const stNorm = normalizeOrderStatus(o.status);
        const label = buildShiftLogLabel(stNorm);
        return {
          id: o.id,
          time: o.createdAt ? new Date(o.createdAt).toLocaleTimeString([], { hour: "2-digit", minute: "2-digit", hour12: true }) : "-",
          momos: pcs,
          piecesLabel: `${pcs} pcs`,
          type: o.orderType || "Delivery",
          name: label,
          label,
          fee: Number(o.deliveryFee) || 0,
          amount: Number(o.total) || 0,
          status: stNorm,
          payMode: o.payMode || "COD"
        };
      })
    };
  }

  function buildPeriodSummary(orders, mode, refDateKey) {
    const ref = new Date(normalizeDateKey(refDateKey) + "T00:00:00");
    const list = Array.isArray(orders) ? orders : [];
    const days = [];

    if (mode === "WEEKLY") {
      const start = new Date(ref);
      start.setDate(ref.getDate() - ref.getDay());
      for (let i = 0; i < 7; i++) {
        const d = new Date(start);
        d.setDate(start.getDate() + i);
        const key = d.toISOString().slice(0, 10);
        const sum = buildDailySummary(list, key);
        days.push({ label: d.toLocaleDateString("en-US", { weekday: "short" }), dateKey: key, income: sum.grossIncome });
      }
    } else {
      const year = ref.getFullYear();
      const month = ref.getMonth();
      const lastDay = new Date(year, month + 1, 0).getDate();
      for (let day = 1; day <= lastDay; day++) {
        const key = `${year}-${String(month + 1).padStart(2, "0")}-${String(day).padStart(2, "0")}`;
        const sum = buildDailySummary(list, key);
        if (sum.grossIncome > 0 || key === normalizeDateKey(refDateKey)) {
          days.push({ label: String(day), dateKey: key, income: sum.grossIncome });
        }
      }
    }

    const totalIncome = days.reduce((s, x) => s + x.income, 0);
    return { mode, totalIncome, days };
  }

  function exportSummaryCsv(summary) {
    const rows = [
      ["Date", "Gross Income", "Total Momos", "Confirmed Deliveries", "Cancelled Orders", "Bike Delivery Fees", "Materials", "Fuel", "Expenses", "Remaining Net Profit", "Cash Collected", "UPI Collected"],
      [
        summary.dateKey,
        summary.grossIncome,
        summary.totalMomos,
        summary.confirmedDeliveryCount,
        summary.cancelledOrders,
        summary.deliveryFees,
        summary.expenses.materials,
        summary.expenses.fuel,
        summary.expenses.total,
        summary.remainingNetProfit,
        summary.cashCollected,
        summary.upiCollected
      ]
    ];
    const csv = rows.map((r) => r.map((v) => `"${String(v).replace(/"/g, '""')}"`).join(",")).join("\n");
    const blob = new Blob([csv], { type: "text/csv;charset=utf-8;" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `chaso-momos-summary-${summary.dateKey}.csv`;
    a.click();
    URL.revokeObjectURL(url);
  }

  function downloadDailyPdfReport(summary) {
    const lines = [
      "CHASO MOMOS - DAILY SELLER REPORT",
      `Date: ${summary.dateKey}`,
      `Your Income (Gross Sales): Rs ${summary.grossIncome}`,
      `Confirmed Deliveries: ${summary.confirmedDeliveryCount} | Cancelled Orders: ${summary.cancelledOrders}`,
      `Total Momos Sold: ${summary.totalMomos} / ${summary.targetMomos} (${summary.targetPct}%)`,
      `Per-Piece Rate: Rs ${summary.pieceRate} (Calc: Rs ${summary.rateCalculatedSales})`,
      `Bike Delivery Fees: Rs ${summary.deliveryFees}`,
      `Materials: Rs ${summary.expenses.materials} | Fuel: Rs ${summary.expenses.fuel} | Total Expense: Rs ${summary.expenses.total}`,
      `Remaining Net Profit: Rs ${summary.remainingNetProfit}`,
      `Cash Collected: Rs ${summary.cashCollected} | UPI Collected: Rs ${summary.upiCollected}`
    ].join("\n");
    const blob = new Blob([lines], { type: "application/pdf" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `chaso-momos-report-${summary.dateKey}.pdf`;
    a.click();
    URL.revokeObjectURL(url);
  }

  function buildWhatsAppSummaryText(summary) {
    return [
      `*CHASO MOMOS Summary (${summary.dateKey})*`,
      `Your Income: ₹${summary.grossIncome}`,
      `Delivered: ${summary.confirmedDeliveryCount} | Cancelled: ${summary.cancelledOrders}`,
      `Total Momos Sold: ${summary.totalMomos} / ${summary.targetMomos}`,
      `Bike Delivery Fees: ₹${summary.deliveryFees}`,
      `Investment (Mat ₹${summary.expenses.materials} + Fuel ₹${summary.expenses.fuel}): ₹${summary.expenses.total}`,
      `Remaining Net Profit: ₹${summary.remainingNetProfit}`,
      `Cash: ₹${summary.cashCollected} | UPI: ₹${summary.upiCollected}`
    ].join("\n");
  }

  window.CHASO_SELLER_OPS = {
    KEYS,
    defaultMenuItems,
    resolveAutoPhotoByName,
    getMenuItems,
    saveMenuItems,
    upsertMenuItem,
    deleteMenuItem,
    getDailyTargetMomos,
    setDailyTargetMomos,
    getPerPieceRate,
    setPerPieceRate,
    dateKeyFromOffset,
    normalizeDateKey,
    getDailyExpense,
    saveDailyExpense,
    orderMomosCount,
    normalizeOrderStatus,
    isCancelledOrderStatus,
    isConfirmedDeliveryOrderStatus,
    buildShiftLogLabel,
    buildDailySummary,
    buildPeriodSummary,
    exportSummaryCsv,
    downloadDailyPdfReport,
    buildWhatsAppSummaryText
  };
})();

