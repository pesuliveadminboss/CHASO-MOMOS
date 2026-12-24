// Chaso Momos - Internationalization & Security/App Copy Data (Default: English)
// Version: v107

(function (global) {
  "use strict";

  const SECURITY_QUESTIONS = {
    en: [
      "What is your favorite food?",
      "What is your birth place / hometown?",
      "What was the name of your school?",
      "What is your childhood nickname?",
      "What is your favorite color?"
    ],
    ta: [
      "உங்களுக்கு மிகவும் பிடித்த உணவு எது?",
      "உங்கள் சொந்த ஊர் / பிறந்த இடம் எது?",
      "நீங்கள் படித்த பள்ளியின் பெயர் என்ன?",
      "உங்கள் குழந்தைப் பருவ செல்லப்பெயர் என்ன?",
      "உங்களுக்கு மிகவும் பிடித்த நிறம் எது?"
    ]
  };

  const I18N_DATA = {
    en: {
      brandName: "Chaso Momos",
      langLabel: "Language",
      splashGetStarted: "GET STARTED",
      splashTagline: "FOOD • DELIVERY • DELICIOUS",

      // Auth & Registration
      loginTitle: "Welcome Back!",
      loginBtn: "LOGIN / CONTINUE",
      forgotPinBtn: "Forgot / Reset PIN?",
      needHelpBtn: "Need Help? Contact Us",
      registerBtn: "Register",
      registerContinueBtn: "REGISTER & CONTINUE",
      saveMissingQuestionBtn: "Continue / Save",
      alreadyExistsTitle: "Already Exists / Already a User",
      alreadyExistsMsg: "This phone number or security detail is already registered. Please go to the Login Page.",
      goToLoginBtn: "Go to Login Page",
      missingQuestionNotice: "Your account is missing a security question. Only the security question section is enabled so you can save and lock it.",

      // Address & GPS
      useLiveGpsBtn: "Use Live GPS & Auto-Fill Address",
      doorNoLabel: "Door / House No.",
      streetLabel: "Street / Road",
      areaLabel: "Area / Landmark",
      districtLabel: "District",
      pincodeLabel: "Pincode",
      securityQuestionLabel: "Security Question",
      securityAnswerLabel: "Security Answer",
      pinLabel: "4-Digit PIN",
      confirmPinLabel: "Confirm 4-Digit PIN",

      // Reset PIN Flow
      resetPinTitle: "Reset Your PIN",
      verifyPhoneBtn: "Verify",
      registeredCustomerBadge: "Registered Customer",
      numberNotRegisteredError: "Number Not Registered",
      captchaLabel: "Captcha Verification",
      refreshCaptchaBtn: "Refresh",
      verifyByQuestionTitle: "Verify with Security Question",
      verifyByOldPinTitle: "Verify with Old PIN",
      confirmBtn: "Confirm",
      cancelBtn: "Cancel",
      wrongAnswerError: "Wrong Answer",
      wrongPinError: "Wrong PIN",
      wrongCaptchaError: "Wrong Captcha",
      newPinLabel: "New PIN",
      confirmNewPinLabel: "Confirm New PIN",
      resetSuccessMsg: "PIN updated successfully.",
      attemptLockedError: "Too many failed attempts. Please wait before trying again.",

      // Seller App Navigation & Pages
      sellerLoginTitle: "Seller Direct Login",
      sellerPasswordLabel: "Seller Password",
      sellerLoginBtn: "LOGIN",
      sellerDrawerTitle: "Seller Menu",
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
      incomeSummary: {
        title: "Income Summary",
        todayOrders: "Orders Today",
        targetSales: "Sales Target",
        totalSales: "Total Sales",
        remainingTarget: "Remaining to Target"
      },
      sellerProfile: {
        nameLabel: "Name",
        phoneLabel: "Phone Number",
        alternateNumberLabel: "Alternate Number",
        addNumberBtn: "+ Add Number",
        newPasswordLabel: "New Password",
        confirmPasswordLabel: "Confirm Password",
        saveProfileBtn: "Save Profile & Security"
      },
      supportInbox: {
        title: "Support Inbox",
        replyPlaceholder: "Type your reply...",
        sendBtn: "Send",
        btnHelp: "Help",
        btnContact: "Contact Us",
        btnChatUs: "Chat Us",
        autoReplyMsg: "Thanks for contacting Chaso Momos support. Please choose an option below.",
        quickQuestions: [
          "Is my order being prepared?",
          "Do you need extra chutney?",
          "Is payment confirmed?",
          "Can I change delivery instructions?",
          "Is the shop open right now?",
          "Do you want a callback?"
        ],
        yesBtn: "Yes",
        noBtn: "No"
      },
      sellerAlert: {
        voiceText: "You have a new order coming",
        toggleLabel: "New Order Voice & Ding Alert",
        testBtn: "Test Alert"
      }
    },

    ta: {
      brandName: "Chaso Momos",
      langLabel: "மொழி",
      splashGetStarted: "GET STARTED",
      splashTagline: "FOOD • DELIVERY • DELICIOUS",

      loginTitle: "மீண்டும் வருக!",
      loginBtn: "LOGIN / CONTINUE",
      forgotPinBtn: "Forgot / Reset PIN?",
      needHelpBtn: "Need Help? Contact Us",
      registerBtn: "Register",
      registerContinueBtn: "REGISTER & CONTINUE",
      saveMissingQuestionBtn: "Continue / Save",
      alreadyExistsTitle: "Already Exists / Already a User",
      alreadyExistsMsg: "இந்த எண் அல்லது விவரம் ஏற்கனவே பதிவு செய்யப்பட்டுள்ளது. Login Page-க்கு செல்லவும்.",
      goToLoginBtn: "Go to Login Page",
      missingQuestionNotice: "உங்கள் கணக்கில் பாதுகாப்பு கேள்வி இல்லை. அதை மட்டும் பூர்த்தி செய்து சேமிக்கவும்.",

      useLiveGpsBtn: "Use Live GPS & Auto-Fill Address",
      doorNoLabel: "Door / House No.",
      streetLabel: "Street / Road",
      areaLabel: "Area / Landmark",
      districtLabel: "District",
      pincodeLabel: "Pincode",
      securityQuestionLabel: "Security Question",
      securityAnswerLabel: "Security Answer",
      pinLabel: "4-Digit PIN",
      confirmPinLabel: "Confirm 4-Digit PIN",

      resetPinTitle: "Reset Your PIN",
      verifyPhoneBtn: "Verify",
      registeredCustomerBadge: "Registered Customer",
      numberNotRegisteredError: "Number Not Registered",
      captchaLabel: "Captcha Verification",
      refreshCaptchaBtn: "Refresh",
      verifyByQuestionTitle: "Verify with Security Question",
      verifyByOldPinTitle: "Verify with Old PIN",
      confirmBtn: "Confirm",
      cancelBtn: "Cancel",
      wrongAnswerError: "Wrong Answer",
      wrongPinError: "Wrong PIN",
      wrongCaptchaError: "Wrong Captcha",
      newPinLabel: "New PIN",
      confirmNewPinLabel: "Confirm New PIN",
      resetSuccessMsg: "PIN வெற்றிகரமாக மாற்றப்பட்டது.",
      attemptLockedError: "அதிக தவறான முயற்சிகள். சற்று கழித்து முயற்சிக்கவும்.",

      sellerLoginTitle: "Seller Direct Login",
      sellerPasswordLabel: "Seller Password",
      sellerLoginBtn: "LOGIN",
      sellerDrawerTitle: "Seller Menu",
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
      incomeSummary: {
        title: "Income Summary",
        todayOrders: "Orders Today",
        targetSales: "Sales Target",
        totalSales: "Total Sales",
        remainingTarget: "Remaining to Target"
      },
      sellerProfile: {
        nameLabel: "Name",
        phoneLabel: "Phone Number",
        alternateNumberLabel: "Alternate Number",
        addNumberBtn: "+ Add Number",
        newPasswordLabel: "New Password",
        confirmPasswordLabel: "Confirm Password",
        saveProfileBtn: "Save Profile & Security"
      },
      supportInbox: {
        title: "Support Inbox",
        replyPlaceholder: "பதில் எழுதவும்...",
        sendBtn: "Send",
        btnHelp: "Help",
        btnContact: "Contact Us",
        btnChatUs: "Chat Us",
        autoReplyMsg: "Chaso Momos ஆதரவுக்கு நன்றி. கீழே உள்ள கேள்வியைத் தேர்ந்தெடுக்கவும்.",
        quickQuestions: [
          "Is my order being prepared?",
          "Do you need extra chutney?",
          "Is payment confirmed?",
          "Can I change delivery instructions?",
          "Is the shop open right now?",
          "Do you want a callback?"
        ],
        yesBtn: "Yes",
        noBtn: "No"
      },
      sellerAlert: {
        voiceText: "You have a new order coming",
        toggleLabel: "New Order Voice & Ding Alert",
        testBtn: "Test Alert"
      }
    }
  };

  function getLang() {
    try {
      const saved = localStorage.getItem("chaso_lang");
      return saved === "ta" ? "ta" : "en";
    } catch (_) {
      return "en";
    }
  }

  function setLang(lang) {
    const normalized = lang === "ta" ? "ta" : "en";
    try {
      localStorage.setItem("chaso_lang", normalized);
    } catch (_) {}
    return normalized;
  }

  function t(path, langOverride) {
    const lang = langOverride === "ta" || langOverride === "en" ? langOverride : getLang();
    const parts = String(path || "").split(".");
    let cur = I18N_DATA[lang] || I18N_DATA.en;
    for (let i = 0; i < parts.length; i++) {
      if (!cur || typeof cur !== "object" || !(parts[i] in cur)) {
        cur = null;
        break;
      }
      cur = cur[parts[i]];
    }
    if (cur !== null && cur !== undefined) return cur;

    let fallback = I18N_DATA.en;
    for (let i = 0; i < parts.length; i++) {
      if (!fallback || typeof fallback !== "object" || !(parts[i] in fallback)) {
        return path;
      }
      fallback = fallback[parts[i]];
    }
    return fallback;
  }

  function getSecurityQuestions(langOverride) {
    const lang = langOverride === "ta" || langOverride === "en" ? langOverride : getLang();
    return (SECURITY_QUESTIONS[lang] || SECURITY_QUESTIONS.en).slice();
  }

  global.ChasoI18n = {
    version: "v107",
    defaultLang: "en",
    data: I18N_DATA,
    securityQuestions: SECURITY_QUESTIONS,
    getLang: getLang,
    setLang: setLang,
    t: t,
    getSecurityQuestions: getSecurityQuestions
  };
})(window);
