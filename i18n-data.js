// Chaso Momos - Internationalization & Copy Module (English Default + Multi-Language Bridge)
// Version: v108-unified

(function (global) {
  "use strict";

  const STORAGE_KEY_V108 = "chaso_lang_v108";
  const STORAGE_KEY_V1 = "chaso_lang";

  const SUPPORTED_LANGS = ["en", "ta", "hi", "ml", "te", "kn", "as", "bn", "or", "mr", "pa", "gu"];

  const SECURITY_QUESTIONS = {
    en: [
      "What is your favorite momo filling?",
      "What is your childhood nickname?",
      "What is your first school name?",
      "What is your mother's maiden name?",
      "What is your favorite festival?"
    ],
    ta: [
      "உங்களுக்குப் பிடித்த மோமோஸ் ஃபில்லிங் எது?",
      "உங்கள் சிறு வயது செல்லப் பெயர் என்ன?",
      "நீங்கள் படித்த முதல் பள்ளியின் பெயர் என்ன?",
      "உங்கள் தாயின் பிறந்த வீட்டுப் பெயர் என்ன?",
      "உங்களுக்குப் பிடித்த பண்டிகை எது?"
    ]
  };

  const DICTIONARY = {
    en: {
      brandName: "Chaso Momos",
      splashTagline: "FOOD • DELIVERY • DELICIOUS",
      splashGetStarted: "GET STARTED",
      alreadyExistsMsg: "Already Exists / Already a User. Please go to the Login Page.",
      missingQuestionNotice: "Security question is missing for this account. Select a question and answer to lock it.",
      numberNotRegisteredError: "Number Not Registered",
      registeredCustomerBadge: "Registered Customer",
      wrongCaptchaError: "Wrong Captcha",
      resetSuccessMsg: "PIN updated successfully.",
      loginTitle: "Customer Login",
      btnRegister: "Register",
      lblNameOrPhone: "Name or Phone Number",
      lblPin: "PIN",
      btnLoginContinue: "Login / Continue",
      btnSaveWa: "Save Link to WhatsApp",
      btnCallSeller: "Call Seller (CHASO MOMOS)",
      loginHeroBadge: "Fresh Handmade Daily • 100% Steamed",
      loginSyncedFooter: "Directly synced with CHASO MOMOS • Fast Delivery",
      tickerDefault: "0-5 km FREE • 5-10 km ₹10/km • 10-20 km ₹15/km • Max 20 km",
      regTitle: "New Customer Register",
      btnBackLogin: "Login",
      lblFullName: "Full Name",
      lblPhone: "Phone Number",
      btnLiveGpsFill: "Use Live GPS & Auto-Fill Address",
      lblHouseNo: "House / Building No.",
      lblStreet: "Street / Road",
      lblArea: "Area / Landmark",
      lblDistrict: "District",
      lblPincode: "Pincode",
      lblConfirmPin: "Confirm PIN",
      btnContinue: "Continue",
      tabMenu: "Menu",
      tabCheckout: "Checkout",
      tabTrack: "Track Order",
      tabHistory: "History",
      tabAddresses: "Address",
      tabLogout: "Logout",
      drawerHistory: "Order History",
      drawerAddresses: "Saved Addresses",
      drawerProfile: "Profile & Edit",
      drawerLogout: "Logout",
      menuBanner: "Freshly steamed handmade momos. 0-5 km Free; 5-10 km ₹10/km; 10-20 km ₹15/km; Max 20 km radius.",
      savedAddrTitle: "Saved Delivery Addresses",
      addAddrTitle: "Add New Address",
      btnSaveAddr: "Save Address",
      btnManageAddr: "Edit / Change",
      lblSelectAddr: "Delivery Address",
      lblOrderType: "Order Type",
      lblReadyTime: "Ready Time (+60 min)",
      lblPayMode: "Payment Mode",
      lblPlates: "Plates",
      lblItemsTotal: "Item Total",
      lblDeliveryFee: "Delivery Fee",
      lblGrandTotal: "Grand Total",
      btnConfirmOrder: "CONFIRM ORDER & SEND TO WHATSAPP",
      btnBackMenu: "← Back to Menu",
      billTitle: "Order Bill / Receipt",
      rateTitle: "Rate Chaso Momos",
      btnSubmitRating: "Submit Rating",
      statusOpen: "OPEN",
      statusClosed: "CLOSED",
      statusLeave: "ON LEAVE",
      promoVeg: "Handmade fresh veggies, soft steamed wrapper, mild spice.",
      promoChk5: "Juicy handmade chicken filling, served hot with spicy chutney.",
      promoChk10: "Full 10 pcs chicken platter - ideal for sharing.",
      cancelWindowText: "Cancel available for 3 minutes",
      cancelExpiredText: "Cancel window expired - Order locked",
      preparingLoading: "Preparing Order...",
      deliveryCodeLabel: "4-Digit Delivery Code",
      deliveredUpiPaid: "Delivered (UPI Paid)",
      deliveredCashPaid: "Delivered (Cash Paid)",
      cancelReasons: [
        "Changed my mind",
        "Ordered by mistake",
        "Delivery taking too long",
        "Want to change items"
      ],
      sellerCancelReasons: [
        "Out of stock",
        "Kitchen closed",
        "Rider unavailable",
        "Address outside radius"
      ],
      sellerAlert: {
        voiceText: "You have a new order coming"
      },
      sellerRows: {
        shopTiming: "Shop Timing & Control",
        ordersTrack: "Orders & Track",
        menuEdit: "Menu Items Edit",
        deliveryRules: "Delivery Rules",
        incomeSummary: "Income Summary",
        orderHistory: "Order History",
        supportInbox: "Support Inbox",
        profileEdit: "Profile & Security Edit",
        logout: "Logout"
      },
      supportInbox: {
        autoReplyMsg: "Thanks for contacting Chaso Momos support. Please choose an option below.",
        yesBtn: "Yes",
        noBtn: "No",
        quickQuestions: [
          "Did you receive hot momos?",
          "Is the delivery address correct?",
          "Do you need extra chutney?",
          "Did the rider reach on time?",
          "Do you want to reschedule delivery?",
          "Is your issue resolved?"
        ]
      }
    },
    ta: {
      brandName: "சாசா மோமோஸ்",
      splashTagline: "உணவு • டெலிவரி • சுவையானது",
      splashGetStarted: "தொடங்கவும்",
      alreadyExistsMsg: "ஏற்கனவே பதிவு செய்யப்பட்டுள்ளது. தயவுசெய்து லாகின் பக்கத்திற்குச் செல்லவும்.",
      missingQuestionNotice: "இந்தக் கணக்கிற்கு பாதுகாப்புக் கேள்வி இல்லை. ஒரு கேள்வியைத் தேர்ந்தெடுத்து பதிலை லாக் செய்யவும்.",
      numberNotRegisteredError: "எண் பதிவு செய்யப்படவில்லை",
      registeredCustomerBadge: "பதிவு செய்யப்பட்ட வாடிக்கையாளர்",
      wrongCaptchaError: "தவறான கேப்ட்சா",
      resetSuccessMsg: "PIN வெற்றிகரமாக மாற்றப்பட்டது.",
      loginTitle: "வாடிக்கையாளர் லாகின்",
      btnRegister: "பதிவு செய்க",
      lblNameOrPhone: "பெயர் அல்லது மொபைல் எண்",
      lblPin: "PIN",
      btnLoginContinue: "லாகின் / தொடரவும்",
      btnSaveWa: "WhatsApp-ல் லிங்க் சேமிக்கவும்",
      btnCallSeller: "செல்லரை அழைக்கவும் (CHASO MOMOS)",
      loginHeroBadge: "Fresh Handmade Daily • 100% Steamed",
      loginSyncedFooter: "Directly synced with CHASO MOMOS • Fast Delivery",
      tickerDefault: "0-5 km FREE • 5-10 km ₹10/km • 10-20 km ₹15/km • Max 20 km",
      regTitle: "புதிய வாடிக்கையாளர் பதிவு",
      btnBackLogin: "லாகின்",
      lblFullName: "முழுப் பெயர்",
      lblPhone: "மொபைல் எண்",
      btnLiveGpsFill: "லைவ் GPS & முகவரி நிரப்பு",
      lblHouseNo: "வீடு / கட்டிட எண்",
      lblStreet: "தெரு / சாலை",
      lblArea: "பகுதி / அடையாளம்",
      lblDistrict: "மாவட்டம்",
      lblPincode: "பின்கோட்",
      lblConfirmPin: "PIN உறுதி செய்க",
      btnContinue: "தொடரவும்",
      tabMenu: "மெனு",
      tabCheckout: "செக் அவுட்",
      tabTrack: "ஆர்டர் டிராக்",
      tabHistory: "வரலாறு",
      tabAddresses: "முகவரி",
      tabLogout: "வெளியேறு",
      drawerHistory: "ஆர்டர் வரலாறு",
      drawerAddresses: "சேமித்த முகவரிகள்",
      drawerProfile: "புரொபைல் & எடிட்",
      drawerLogout: "வெளியேறு",
      menuBanner: "புதிதாக ஆவியில் வேகவைத்த மோமோஸ். 0-5 km இலவசம்; அதிகபட்சம் 20 km வரம்பு.",
      savedAddrTitle: "சேமித்த டெலிவரி முகவரிகள்",
      addAddrTitle: "புதிய முகவரி சேர்க்க",
      btnSaveAddr: "முகவரி சேமி",
      btnManageAddr: "மாற்று",
      lblSelectAddr: "டெலிவரி முகவரி",
      lblOrderType: "ஆர்டர் வகை",
      lblReadyTime: "தயாராகும் நேரம் (+60 நிமிடம்)",
      lblPayMode: "பணம் செலுத்தும் முறை",
      lblPlates: "பிளேட்கள்",
      lblItemsTotal: "பொருட்கள் தொகை",
      lblDeliveryFee: "டெலிவரி கட்டணம்",
      lblGrandTotal: "மொத்தத் தொகை",
      btnConfirmOrder: "ஆர்டர் உறுதி & WHATSAPP அனுப்பு",
      btnBackMenu: "← மெனுவுக்குச் செல்ல",
      billTitle: "ஆர்டர் பில் / ரசீது",
      rateTitle: "சாசா மோமோஸை மதிப்பிடுங்கள்",
      btnSubmitRating: "மதிப்பீடு அனுப்பு",
      statusOpen: "திறந்துள்ளது",
      statusClosed: "மூடப்பட்டுள்ளது",
      statusLeave: "விடுமுறை",
      promoVeg: "புதிய காய்கறிகள், மென்மையான மாவு, மிதமான காரம்.",
      promoChk5: "சுவையான சிக்கன் ஃபில்லிங், கார சட்னியுடன்.",
      promoChk10: "10 பீஸ் சிக்கன் பிளாட்டர் - பகிர்ந்து உண்ண ஏற்றது.",
      cancelWindowText: "3 நிமிடங்களுக்குள் ரத்து செய்யலாம்",
      cancelExpiredText: "ரத்து செய்யும் நேரம் முடிந்தது - ஆர்டர் லாக் செய்யப்பட்டது",
      preparingLoading: "ஆர்டர் தயாராகிறது...",
      deliveryCodeLabel: "4-இலக்க டெலிவரி கோட்",
      deliveredUpiPaid: "டெலிவரி செய்யப்பட்டது (UPI Paid)",
      deliveredCashPaid: "டெலிவரி செய்யப்பட்டது (Cash Paid)",
      cancelReasons: [
        "மனம் மாறிவிட்டது",
        "தவறுதலாக ஆர்டர் செய்துவிட்டேன்",
        "டெலிவரி தாமதமாகிறது",
        "பொருட்களை மாற்ற வேண்டும்"
      ],
      sellerCancelReasons: [
        "ஸ்டாக் இல்லை",
        "கிச்சன் மூடப்பட்டுள்ளது",
        "ரைடர் இல்லை",
        "எல்லைக்கு வெளியே முகவரி"
      ],
      sellerAlert: {
        voiceText: "You have a new order coming"
      },
      sellerRows: {
        shopTiming: "Shop Timing & Control",
        ordersTrack: "Orders & Track",
        menuEdit: "Menu Items Edit",
        deliveryRules: "Delivery Rules",
        incomeSummary: "Income Summary",
        orderHistory: "Order History",
        supportInbox: "Support Inbox",
        profileEdit: "Profile & Security Edit",
        logout: "Logout"
      },
      supportInbox: {
        autoReplyMsg: "சாசா மோமோஸ் சப்போர்ட்டை தொடர்பு கொண்டதற்கு நன்றி. கீழே உள்ள விருப்பத்தைத் தேர்ந்தெடுக்கவும்.",
        yesBtn: "ஆம்",
        noBtn: "இல்லை",
        quickQuestions: [
          "சூடான மோமோஸ் கிடைத்ததா?",
          "டெலிவரி முகவரி சரியாக உள்ளதா?",
          "கூடுதல் சட்னி வேண்டுமா?",
          "டெலிவரி சரியான நேரத்தில் வந்ததா?",
          "டெலிவரி நேரத்தை மாற்ற வேண்டுமா?",
          "உங்கள் பிரச்சனை தீர்க்கப்பட்டதா?"
        ]
      }
    }
  };

  let currentLang = "en";

  function loadLang() {
    try {
      const savedV108 = localStorage.getItem(STORAGE_KEY_V108);
      if (savedV108 && SUPPORTED_LANGS.indexOf(savedV108) >= 0) {
        currentLang = savedV108;
        return currentLang;
      }
      const savedV1 = localStorage.getItem(STORAGE_KEY_V1);
      if (savedV1 && SUPPORTED_LANGS.indexOf(savedV1) >= 0) {
        currentLang = savedV1;
        return currentLang;
      }
    } catch (_) {}
    currentLang = "en";
    return currentLang;
  }

  function setLang(lang) {
    currentLang = SUPPORTED_LANGS.indexOf(lang) >= 0 ? lang : "en";
    try {
      localStorage.setItem(STORAGE_KEY_V108, currentLang);
      localStorage.setItem(STORAGE_KEY_V1, currentLang);
    } catch (_) {}
    if (document.documentElement) {
      document.documentElement.lang = currentLang;
    }
    return currentLang;
  }

  function getLang() {
    return currentLang;
  }

  function getByPath(obj, path) {
    if (!obj || !path) return undefined;
    return path.split(".").reduce(function (acc, part) {
      return acc && acc[part] !== undefined ? acc[part] : undefined;
    }, obj);
  }

  function t(key) {
    const primary = getByPath(DICTIONARY[currentLang], key);
    if (primary !== undefined) return primary;
    const fallback = getByPath(DICTIONARY.en, key);
    if (fallback !== undefined) return fallback;
    return key;
  }

  function getSecurityQuestions() {
    return SECURITY_QUESTIONS[currentLang] || SECURITY_QUESTIONS.en;
  }

  loadLang();

  global.ChasoI18n = {
    version: "v108-unified",
    supportedLangs: SUPPORTED_LANGS.slice(),
    setLang: setLang,
    getLang: getLang,
    t: t,
    getSecurityQuestions: getSecurityQuestions
  };

  global.CHASO_I18N = DICTIONARY;
})(window);
