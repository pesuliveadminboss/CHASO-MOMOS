// Chaso Momos - Unified Runtime Configuration
// Version: v108-unified

window.CHASO_CONFIG = {
  brandName: "CHASO MOMOS",
  ownerName: "CHANDRAN",
  ownerPhone: "6381528154",
  ownerWhatsApp: "916381528154",
  supportPhone: "6381528154",
  riderName: "Chaso Momos Rider",
  riderPhone: "6381528154",
  riderWhatsApp: "916381528154",
  sellerPin: "7237",
  upiId: "cchandran63332@ybl",
  stallCoords: { lat: 11.08515, lng: 77.47680 },
  prices: { veg: 70, chk5: 70, chk10: 140 },
  prepMinutes: 60,
  cancelWindowMinutes: 3,
  delivery: {
    freeRadiusKm: 5,
    comfortMaxKm: 10,
    maxRadiusKm: 20,
    singlePlateFeeKm5To10: 25,
    freePlatesThreshold: 2,
    doubleFeeMultiplierAbove10Km: 2
  },
  storageKeys: {
    users: "chaso_users_v1",
    session: "chaso_session_v1",
    orders: "chaso_orders_v1",
    menu: "chaso_menu_items_v1",
    shopCtrl: "chaso_shop_control",
    stall: "chaso_stall_v1",
    reviews: "chaso_reviews_v1",
    prices: "chaso_prices_v1"
  },
  firebase: {
    apiKey: "AIzaSyBSdfRA5AprGzHk1k36GlnP91WiAD_MJA0",
    authDomain: "chaso-momos.firebaseapp.com",
    projectId: "chaso-momos",
    storageBucket: "chaso-momos.firebasestorage.app",
    messagingSenderId: "1082505833771",
    appId: "1:1082505833771:web:67757933379acf58b3296e",
    measurementId: "G-BC5794FGKM"
  }
};
