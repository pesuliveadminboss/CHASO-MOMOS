window.CHASO_ORDER_FLOW = (function () {
  const DEFAULT_CANCEL_MINUTES = 5;
  let activeCountdownInterval = null;

  function getCancelWindowMinutes() {
    const cfg = window.CHASO_CONFIG || {};
    return Number(cfg.cancelWindowMinutes || DEFAULT_CANCEL_MINUTES);
  }

  function getRemainingSeconds(order) {
    if (!order || !order.createdAt) return 0;
    const windowMs = getCancelWindowMinutes() * 60000;
    const elapsedMs = Date.now() - Number(order.createdAt);
    return Math.max(0, Math.ceil((windowMs - elapsedMs) / 1000));
  }

  function formatMMSS(totalSeconds) {
    const s = Math.max(0, Math.floor(totalSeconds));
    const mins = Math.floor(s / 60);
    const secs = s % 60;
    return `${String(mins).padStart(2, "0")}:${String(secs).padStart(2, "0")}`;
  }

  function isCancelLocked(order) {
    if (!order) return true;
    const lockedStatuses = ["ConfirmedBySeller", "Preparing", "PickedUp", "Delivered", "Cancelled"];
    if (lockedStatuses.includes(order.status)) return true;
    return getRemainingSeconds(order) <= 0;
  }

  function getHandoverCode(order) {
    if (!order || !order.id) return "0000";
    if (order.handoverCode) return String(order.handoverCode);
    const digits = String(order.id).replace(/\D/g, "");
    return digits.slice(-4).padStart(4, "0");
  }

  function haversineKm(a, b) {
    if (!a || !b || a.lat == null || a.lng == null || b.lat == null || b.lng == null) return null;
    const R = 6371;
    const dLat = (Number(b.lat) - Number(a.lat)) * Math.PI / 180;
    const dLng = (Number(b.lng) - Number(a.lng)) * Math.PI / 180;
    const x =
      Math.sin(dLat / 2) ** 2 +
      Math.cos(Number(a.lat) * Math.PI / 180) *
      Math.cos(Number(b.lat) * Math.PI / 180) *
      Math.sin(dLng / 2) ** 2;
    return R * 2 * Math.atan2(Math.sqrt(x), Math.sqrt(1 - x));
  }

  function estimateEtaMinutes(fromCoords, toCoords, avgSpeedKmph = 22) {
    const km = haversineKm(fromCoords, toCoords);
    if (km === null) return null;
    if (km <= 0.15) return 1;
    return Math.max(1, Math.round((km / avgSpeedKmph) * 60));
  }

  function startReverseCountdown(order, onTick, onExpire) {
    stopReverseCountdown();
    const tick = () => {
      const rem = getRemainingSeconds(order);
      if (typeof onTick === "function") onTick(rem, formatMMSS(rem));
      if (rem <= 0) {
        stopReverseCountdown();
        if (typeof onExpire === "function") onExpire();
      }
    };
    tick();
    activeCountdownInterval = setInterval(tick, 1000);
  }

  function stopReverseCountdown() {
    if (activeCountdownInterval) {
      clearInterval(activeCountdownInterval);
      activeCountdownInterval = null;
    }
  }

  function getStatusMeta(status) {
    switch (status) {
      case "Confirmed":
        return { step: 1, label: "Order Placed", color: "#92400e", bg: "#fef3c7" };
      case "ConfirmedBySeller":
      case "Preparing":
        return { step: 2, label: "Preparing Order", color: "#9a3412", bg: "#ffedd5" };
      case "PickedUp":
        return { step: 3, label: "Rider Coming Soon", color: "#1e40af", bg: "#dbeafe" };
      case "Delivered":
        return { step: 4, label: "Delivered", color: "#166534", bg: "#dcfce7" };
      case "Cancelled":
        return { step: 0, label: "✕ Cancelled", color: "#991b1b", bg: "#fee2e2" };
      default:
        return { step: 1, label: status || "Confirmed", color: "#5e0c0c", bg: "#fef3c7" };
    }
  }

  return {
    getCancelWindowMinutes,
    getRemainingSeconds,
    formatMMSS,
    isCancelLocked,
    getHandoverCode,
    haversineKm,
    estimateEtaMinutes,
    startReverseCountdown,
    stopReverseCountdown,
    getStatusMeta
  };
})();

