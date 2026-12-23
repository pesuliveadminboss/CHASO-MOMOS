(function () {
  const CANCEL_WINDOW_MS = 3 * 60 * 1000;

  function pad2(n) {
    return String(n).padStart(2, "0");
  }

  function format12Hour(time24) {
    if (!time24 || typeof time24 !== "string" || !time24.includes(":")) {
      return time24 || "";
    }
    const parts = time24.split(":");
    let h = parseInt(parts[0], 10);
    const m = parseInt(parts[1], 10) || 0;
    if (isNaN(h)) return time24;
    const ampm = h >= 12 ? "PM" : "AM";
    h = h % 12;
    if (h === 0) h = 12;
    return `${pad2(h)}:${pad2(m)} ${ampm}`;
  }

  function generateDeliveryCode(orderId) {
    const seed = String(orderId || Date.now());
    let hash = 0;
    for (let i = 0; i < seed.length; i++) {
      hash = (hash * 31 + seed.charCodeAt(i)) % 9000;
    }
    return String(1000 + hash);
  }

  function getCancelRemainingMs(order, nowMs) {
    if (!order || !order.createdAt) return 0;
    const created = new Date(order.createdAt).getTime();
    if (isNaN(created)) return 0;
    const now = typeof nowMs === "number" ? nowMs : Date.now();
    return Math.max(0, CANCEL_WINDOW_MS - (now - created));
  }

  function formatCountdown(ms) {
    const totalSec = Math.max(0, Math.ceil(ms / 1000));
    const min = Math.floor(totalSec / 60);
    const sec = totalSec % 60;
    return `${pad2(min)}:${pad2(sec)}`;
  }

  function isCustomerCancelAllowed(order, nowMs) {
    if (!order) return false;
    const st = String(order.status || "").toUpperCase();
    if (st === "CANCELLED" || st === "DELIVERED" || st === "PREPARING" || st === "PICKED_UP") {
      return false;
    }
    return getCancelRemainingMs(order, nowMs) > 0;
  }

  function canSellerConfirmOrder(order, nowMs) {
    if (!order) return false;
    const st = String(order.status || "").toUpperCase();
    if (st === "CANCELLED" || st === "DELIVERED" || st === "CONFIRMED" || st === "PREPARING" || st === "PICKED_UP") {
      return false;
    }
    return getCancelRemainingMs(order, nowMs) <= 0;
  }

  function canSellerPickupOrder(order) {
    if (!order) return false;
    const st = String(order.status || "").toUpperCase();
    return st === "CONFIRMED" || st === "PREPARING";
  }

  function canSellerDeliverOrder(order) {
    if (!order) return false;
    const st = String(order.status || "").toUpperCase();
    return st === "PICKED_UP";
  }

  function canSellerCancelOrder(order) {
    if (!order) return false;
    const st = String(order.status || "").toUpperCase();
    return st !== "DELIVERED" && st !== "CANCELLED";
  }

  function verifyOrOverrideDeliveryCode(order, enteredCode) {
    const expected = String(order?.deliveryCode || generateDeliveryCode(order?.id));
    const cleaned = String(enteredCode || "").trim();
    if (!cleaned) {
      return { ok: true, mode: "OVERRIDE_EMPTY", code: expected };
    }
    if (cleaned === expected) {
      return { ok: true, mode: "MATCHED", code: expected };
    }
    return { ok: true, mode: "SELLER_OVERRIDE", code: expected };
  }

  function getDeliveredLabel(order, lang) {
    const dict = (window.CHASO_I18N && (window.CHASO_I18N[lang] || window.CHASO_I18N.en)) || {};
    const mode = String(order?.payMode || "COD").toUpperCase();
    if (mode === "UPI") {
      return dict.deliveredUpiPaid || "Delivered (UPI Paid)";
    }
    return dict.deliveredCashPaid || "Delivered (Cash Paid)";
  }

  function getCustomerStageDisplay(order, lang, nowMs) {
    const dict = (window.CHASO_I18N && (window.CHASO_I18N[lang] || window.CHASO_I18N.en)) || {};
    const st = String(order?.status || "PLACED").toUpperCase();
    const rem = getCancelRemainingMs(order, nowMs);
    const code = order?.deliveryCode || generateDeliveryCode(order?.id);

    if (st === "CANCELLED") {
      return {
        statusText: "CANCELLED",
        canCancel: false,
        showPreparingLoading: false,
        showLiveMap: false,
        deliveryCode: code,
        timerText: order?.cancelReason ? `Cancelled: ${order.cancelReason}` : "Order Cancelled"
      };
    }

    if (st === "DELIVERED") {
      return {
        statusText: getDeliveredLabel(order, lang),
        canCancel: false,
        showPreparingLoading: false,
        showLiveMap: false,
        deliveryCode: code,
        timerText: "Order completed"
      };
    }

    if (st === "PICKED_UP") {
      return {
        statusText: "OUT FOR DELIVERY",
        canCancel: false,
        showPreparingLoading: false,
        showLiveMap: true,
        deliveryCode: code,
        timerText: `${dict.deliveryCodeLabel || "4-Digit Delivery Code"}: ${code}`
      };
    }

    if (st === "CONFIRMED" || st === "PREPARING") {
      return {
        statusText: dict.preparingLoading || "Preparing Order...",
        canCancel: false,
        showPreparingLoading: true,
        showLiveMap: false,
        deliveryCode: code,
        timerText: `${dict.cancelExpiredText || "Cancel window expired - Order locked"} • ${dict.deliveryCodeLabel || "4-Digit Delivery Code"}: ${code}`
      };
    }

    if (rem > 0) {
      return {
        statusText: "PLACED",
        canCancel: true,
        showPreparingLoading: false,
        showLiveMap: false,
        deliveryCode: code,
        timerText: `${dict.cancelWindowText || "Cancel available for 3 minutes"}: ${formatCountdown(rem)}`
      };
    }

    return {
      statusText: "WAITING FOR CONFIRMATION",
      canCancel: false,
      showPreparingLoading: false,
      showLiveMap: false,
      deliveryCode: code,
      timerText: `${dict.cancelExpiredText || "Cancel window expired - Order locked"} • ${dict.deliveryCodeLabel || "4-Digit Delivery Code"}: ${code}`
    };
  }

  window.CHASO_ORDER_FLOW = {
    CANCEL_WINDOW_MS,
    format12Hour,
    generateDeliveryCode,
    getCancelRemainingMs,
    formatCountdown,
    isCustomerCancelAllowed,
    canSellerConfirmOrder,
    canSellerPickupOrder,
    canSellerDeliverOrder,
    canSellerCancelOrder,
    verifyOrOverrideDeliveryCode,
    getDeliveredLabel,
    getCustomerStageDisplay
  };
})();
