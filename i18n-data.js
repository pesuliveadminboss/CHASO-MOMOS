// Chaso Momos - Internationalization & Copy Module (English Default + Tamil)
// Version: v108

(function (global) {
  "use strict";

  const STORAGE_KEY = "chaso_lang_v108";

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
      const saved = localStorage.getItem(STORAGE_KEY);
      if (saved === "ta" || saved === "en") {
        currentLang = saved;
      }
    } catch (_) {}
    return currentLang;
  }

  function setLang(lang) {
    currentLang = lang === "ta" ? "ta" : "en";
    try {
      localStorage.setItem(STORAGE_KEY, currentLang);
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
    version: "v108",
    setLang: setLang,
    getLang: getLang,
    t: t,
    getSecurityQuestions: getSecurityQuestions
  };
})(window);
