/* CHASO MOMOS — Seller In-App Customer DP Helper
 * Shows customer profile photo & alternate phone strictly inside Seller Dashboard cards.
 * Never alters WhatsApp text-only messages.
 */
(function () {
  function getOrdersList() {
    try {
      return JSON.parse(localStorage.getItem("chaso_orders_v1") || "[]");
    } catch {
      return [];
    }
  }

  function findOrderForCard(cardEl, orders) {
    const text = (cardEl && cardEl.textContent) || "";
    const match = text.match(/CS-\d+/i);
    if (!match) return null;
    const id = match[0].toUpperCase();
    return orders.find((o) => String(o.id || "").toUpperCase() === id) || null;
  }

  function injectCustomerDpIntoOrders() {
    const listEl = document.getElementById("ordersList");
    if (!listEl) return;
    const orders = getOrdersList();
    if (!orders.length) return;

    const cards = listEl.querySelectorAll(".card");
    cards.forEach((card) => {
      if (card.querySelector(".order-customer-row")) return;
      const order = findOrderForCard(card, orders);
      if (!order) return;

      const name = (order.customerName || "Customer").trim();
      const phone = order.customerPhone || "";
      const altPhone = order.customerAltPhone || "";
      const email = order.customerEmail || "";
      const photo = order.customerPhoto || "";
      const initial = (name[0] || "C").toUpperCase();

      const row = document.createElement("div");
      row.className = "order-customer-row";

      if (photo && String(photo).startsWith("data:image")) {
        const img = document.createElement("img");
        img.className = "seller-customer-dp";
        img.src = photo;
        img.alt = name;
        row.appendChild(img);
      } else {
        const badge = document.createElement("div");
        badge.className = "seller-customer-initial";
        badge.textContent = initial;
        row.appendChild(badge);
      }

      const meta = document.createElement("div");
      meta.style.minWidth = "0";
      meta.style.flex = "1";

      const title = document.createElement("strong");
      title.style.fontSize = "13px";
      title.style.display = "block";
      title.textContent = name;
      meta.appendChild(title);

      const subParts = [];
      if (phone) subParts.push(phone);
      if (altPhone) subParts.push(`Alt: ${altPhone}`);
      if (email) subParts.push(email);

      if (subParts.length) {
        const sub = document.createElement("div");
        sub.style.fontSize = "11px";
        sub.style.color = "var(--muted)";
        sub.style.wordBreak = "break-word";
        sub.textContent = subParts.join(" • ");
        meta.appendChild(sub);
      }

      row.appendChild(meta);
      card.insertBefore(row, card.firstChild);
    });
  }

  function startObserver() {
    const listEl = document.getElementById("ordersList");
    if (!listEl) return;
    injectCustomerDpIntoOrders();
    const obs = new MutationObserver(() => {
      injectCustomerDpIntoOrders();
    });
    obs.observe(listEl, { childList: true, subtree: false });
  }

  window.CHASO_SELLER_DP = {
    refresh: injectCustomerDpIntoOrders
  };

  if (document.readyState === "loading") {
    document.addEventListener("DOMContentLoaded", startObserver);
  } else {
    startObserver();
  }
})();

