(function (global) {
  const DEFAULT_SHOP_CTRL = {
    mode: "OPEN",
    openTime: "16:00",
    closeTime: "19:00",
    daysLabel: "Mon - Sat",
    pickupOnly: false,
    leaveMsg: "",
    noticeType: "DELIVERY_OFFERS",
    showTickerBanner: true,
    updatedAt: ""
  };

  function getEngine() {
    return global.CHASO_DELIVERY_ENGINE || null;
  }

  function readShopCtrl() {
    try {
      const raw = JSON.parse(localStorage.getItem("chaso_shop_control") || "{}");
      return Object.assign({}, DEFAULT_SHOP_CTRL, raw || {});
    } catch {
      return Object.assign({}, DEFAULT_SHOP_CTRL);
    }
  }

  function writeShopCtrl(nextCtrl) {
    localStorage.setItem("chaso_shop_control", JSON.stringify(nextCtrl));
    localStorage.setItem("chaso_shop_status", JSON.stringify(nextCtrl));
  }

  function readTipPresetsFromDom() {
    const ids = [
      ["tipPreset10", 10],
      ["tipPreset20", 20],
      ["tipPreset30", 30],
      ["tipPreset50", 50]
    ];
    const presets = [];
    ids.forEach(([id, amt]) => {
      const el = document.getElementById(id);
      if (!el || el.checked) presets.push(amt);
    });
    return presets.length ? presets : [10, 20, 30, 50];
  }

  function numFromInput(id, fallback) {
    const el = document.getElementById(id);
    if (!el) return fallback;
    const n = Number(el.value);
    return Number.isFinite(n) ? n : fallback;
  }

  function boolFromInput(id, fallback) {
    const el = document.getElementById(id);
    return el ? !!el.checked : fallback;
  }

  function hydrateLiveConfigPanel() {
    const eng = getEngine();
    const rules = eng ? eng.getDeliveryRules() : {};
    const ctrl = readShopCtrl();

    const setVal = (id, v) => {
      const el = document.getElementById(id);
      if (el !== null && el !== undefined) el.value = String(v);
    };
    const setChecked = (id, v) => {
      const el = document.getElementById(id);
      if (el) el.checked = !!v;
    };

    setVal("cfgNoticeType", ctrl.noticeType || "DELIVERY_OFFERS");
    setChecked("cfgShowTicker", ctrl.showTickerBanner !== false);
    setVal("cfgLeaveMsg", ctrl.leaveMsg || "");

    setVal("cfgMaxRadiusKm", rules.maxRadiusKm ?? 20);
    setVal("cfgFreeRadiusKm", rules.freeRadiusKm ?? 5);
    setVal("cfgMidRatePerKm", rules.midRatePerKm ?? 10);
    setVal("cfgFarRatePerKm", rules.farRatePerKm ?? 15);
    setVal("cfgLargeOrderThreshold", rules.largeOrderThreshold ?? 200);
    setVal("cfgLargeOrderRatePerKm", rules.largeOrderRatePerKm ?? 5);
    setChecked("cfgBlockOutsideRadius", rules.blockOutsideMaxRadius !== false);

    setVal("cfgPrepMinutes", rules.prepMinutes ?? 60);
    setVal("cfgCancelWindowMin", rules.cancelWindowMinutes ?? 3);
    setVal("cfgRiderName", rules.riderName || "Chaso Momos Rider");
    setVal("cfgRiderPhone", rules.riderPhone || "6381528154");

    const presets = Array.isArray(rules.tipPresets) ? rules.tipPresets : [10, 20, 30, 50];
    setChecked("tipPreset10", presets.includes(10));
    setChecked("tipPreset20", presets.includes(20));
    setChecked("tipPreset30", presets.includes(30));
    setChecked("tipPreset50", presets.includes(50));
    setChecked("cfgAllowCustomTip", rules.allowCustomTip !== false);
    setChecked("cfgRequireDeliveryCode", rules.requireDeliveryCode !== false);

    const shop = eng ? eng.getShopCoords() : { lat: 11.08515, lng: 77.47680 };
    setVal("cfgStallCoords", `${shop.lat}, ${shop.lng}`);
  }

  function saveAndSyncLiveConfig() {
    const eng = getEngine();
    const prevRules = eng ? eng.getDeliveryRules() : {};

    const nextRules = {
      maxRadiusKm: Math.max(1, numFromInput("cfgMaxRadiusKm", prevRules.maxRadiusKm ?? 20)),
      freeRadiusKm: Math.max(0, numFromInput("cfgFreeRadiusKm", prevRules.freeRadiusKm ?? 5)),
      midRatePerKm: Math.max(0, numFromInput("cfgMidRatePerKm", prevRules.midRatePerKm ?? 10)),
      farRatePerKm: Math.max(0, numFromInput("cfgFarRatePerKm", prevRules.farRatePerKm ?? 15)),
      largeOrderThreshold: Math.max(0, numFromInput("cfgLargeOrderThreshold", prevRules.largeOrderThreshold ?? 200)),
      largeOrderRatePerKm: Math.max(0, numFromInput("cfgLargeOrderRatePerKm", prevRules.largeOrderRatePerKm ?? 5)),
      blockOutsideMaxRadius: boolFromInput("cfgBlockOutsideRadius", true),
      prepMinutes: Math.max(5, numFromInput("cfgPrepMinutes", prevRules.prepMinutes ?? 60)),
      cancelWindowMinutes: Math.max(1, numFromInput("cfgCancelWindowMin", prevRules.cancelWindowMinutes ?? 3)),
      riderName: (document.getElementById("cfgRiderName")?.value || "Chaso Momos Rider").trim(),
      riderPhone: (document.getElementById("cfgRiderPhone")?.value || "6381528154").trim(),
      tipPresets: readTipPresetsFromDom(),
      allowCustomTip: boolFromInput("cfgAllowCustomTip", true),
      requireDeliveryCode: boolFromInput("cfgRequireDeliveryCode", true),
      showTickerBanner: boolFromInput("cfgShowTicker", true)
    };

    if (eng && typeof eng.saveDeliveryRules === "function") {
      eng.saveDeliveryRules(nextRules);
    }

    const prevCtrl = readShopCtrl();
    const nextCtrl = Object.assign({}, prevCtrl, {
      noticeType: document.getElementById("cfgNoticeType")?.value || "DELIVERY_OFFERS",
      showTickerBanner: nextRules.showTickerBanner,
      leaveMsg: (document.getElementById("cfgLeaveMsg")?.value || prevCtrl.leaveMsg || "").trim(),
      updatedAt: new Date().toISOString()
    });
    writeShopCtrl(nextCtrl);

    const coordsRaw = (document.getElementById("cfgStallCoords")?.value || "").trim();
    const parts = coordsRaw.split(",").map((s) => parseFloat(s.trim()));
    if (parts.length === 2 && Number.isFinite(parts[0]) && Number.isFinite(parts[1])) {
      localStorage.setItem(
        "chaso_stall_v1",
        JSON.stringify({
          address: "Padiyur, Kangayam Road, Tiruppur",
          lat: parts[0],
          lng: parts[1]
        })
      );
    }

    if (typeof global.syncShopStatusToCloud === "function") {
      global.syncShopStatusToCloud(Object.assign({}, nextCtrl, { deliveryRules: nextRules })).catch(() => {});
    }

    const note = document.getElementById("liveConfigSavedNote");
    if (note) {
      note.textContent = `Synced at ${new Date().toLocaleTimeString([], { hour: "2-digit", minute: "2-digit", hour12: true })}`;
    }
    return { rules: nextRules, ctrl: nextCtrl };
  }

  function renderLiveConfigCard(containerId) {
    const host = document.getElementById(containerId || "sellerLiveConfigPanel");
    if (!host) return;

    host.innerHTML = `
      <div class="card">
        <strong>1. Customer App Notice & Ticker</strong>
        <label>Notice Banner Type</label>
        <select id="cfgNoticeType">
          <option value="DELIVERY_OFFERS">Special Delivery Offers Notice</option>
          <option value="FRESH_BATCH">Freshly Steamed Batch Notice</option>
          <option value="RADIUS_INFO">20 km Radius Delivery Info</option>
        </select>
        <label style="display:flex;align-items:center;gap:8px;margin-top:8px">
          <input type="checkbox" id="cfgShowTicker" style="width:auto" />
          <span>Show Live Ticker on Customer App</span>
        </label>
        <label>Shop Status / Leave Message</label>
        <input id="cfgLeaveMsg" placeholder="Fresh momos prepared daily!" />
      </div>

      <div class="card">
        <strong>2. Delivery Distance & Radius Boxes</strong>
        <div class="grid-2">
          <div><label>Max Radius (km)</label><input id="cfgMaxRadiusKm" type="number" min="1" step="1" /></div>
          <div><label>Free Limit (km)</label><input id="cfgFreeRadiusKm" type="number" min="0" step="1" /></div>
          <div><label>5–10 km Rate (₹/km)</label><input id="cfgMidRatePerKm" type="number" min="0" step="1" /></div>
          <div><label>10–20 km Rate (₹/km)</label><input id="cfgFarRatePerKm" type="number" min="0" step="1" /></div>
          <div><label>Large Order (₹)</label><input id="cfgLargeOrderThreshold" type="number" min="0" step="10" /></div>
          <div><label>Large Order Rate (₹/km)</label><input id="cfgLargeOrderRatePerKm" type="number" min="0" step="1" /></div>
        </div>
        <label style="display:flex;align-items:center;gap:8px;margin-top:8px">
          <input type="checkbox" id="cfgBlockOutsideRadius" style="width:auto" />
          <span>Block Orders Outside Max Radius</span>
        </label>
      </div>

      <div class="card">
        <strong>3. Live Tracking & Verification Boxes</strong>
        <div class="grid-2">
          <div><label>Prep Time (mins)</label><input id="cfgPrepMinutes" type="number" min="5" step="5" /></div>
          <div><label>Cancel Window (mins)</label><input id="cfgCancelWindowMin" type="number" min="1" step="1" /></div>
          <div><label>Rider Display Name</label><input id="cfgRiderName" /></div>
          <div><label>Rider Phone / WhatsApp</label><input id="cfgRiderPhone" /></div>
        </div>
        <div style="display:flex;gap:10px;flex-wrap:wrap;margin-top:8px;font-size:12px;font-weight:700">
          <label style="display:flex;align-items:center;gap:4px;margin:0"><input type="checkbox" id="tipPreset10" style="width:auto" />₹10</label>
          <label style="display:flex;align-items:center;gap:4px;margin:0"><input type="checkbox" id="tipPreset20" style="width:auto" />₹20</label>
          <label style="display:flex;align-items:center;gap:4px;margin:0"><input type="checkbox" id="tipPreset30" style="width:auto" />₹30</label>
          <label style="display:flex;align-items:center;gap:4px;margin:0"><input type="checkbox" id="tipPreset50" style="width:auto" />₹50</label>
          <label style="display:flex;align-items:center;gap:4px;margin:0"><input type="checkbox" id="cfgAllowCustomTip" style="width:auto" />+ Custom</label>
        </div>
        <label style="display:flex;align-items:center;gap:8px;margin-top:8px">
          <input type="checkbox" id="cfgRequireDeliveryCode" style="width:auto" />
          <span>Require 4-Digit Delivery Code</span>
        </label>
        <label>Stall Coordinates (Lat, Lng)</label>
        <input id="cfgStallCoords" />
      </div>

      <button type="button" class="btn btn-green" onclick="window.CHASO_SELLER_LIVE_CONFIG.saveAndSyncLiveConfig()">Save & Sync to Customer App Live</button>
      <div class="note" id="liveConfigSavedNote" style="margin-top:6px"></div>
    `;

    hydrateLiveConfigPanel();
  }

  global.CHASO_SELLER_LIVE_CONFIG = {
    hydrateLiveConfigPanel,
    saveAndSyncLiveConfig,
    renderLiveConfigCard
  };
})(window);

