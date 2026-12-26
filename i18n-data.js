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
    ],
    hi: [
      "आपकी पसंदीदा मोमोज़ फिलिंग कौन सी है?",
      "आपका बचपन का उपनाम क्या है?",
      "आपके पहले स्कूल का नाम क्या है?",
      "आपकी माँ का मायके का नाम क्या है?",
      "आपका पसंदीदा त्योहार कौन सा है?"
    ],
    ml: [
      "നിങ്ങൾക്ക് ഇഷ്ടപ്പെട്ട മോമോസ് ഫില്ലിംഗ് ഏതാണ്?",
      "നിങ്ങളുടെ കുട്ടിക്കാലത്തെ വിളിപ്പേര് എന്താണ്?",
      "നിങ്ങൾ പഠിച്ച ആദ്യ സ്കൂളിന്റെ പേര് എന്താണ്?",
      "അമ്മയുടെ കുടുംബപ്പേര് എന്താണ്?",
      "നിങ്ങൾക്ക് ഇഷ്ടപ്പെട്ട ഉത്സവം ഏതാണ്?"
    ],
    te: [
      "మీకు ఇష్టమైన మోమోస్ ఫిల్లింగ్ ఏది?",
      "మీ చిన్ననాటి ముద్దుపేరు ఏమిటి?",
      "మీరు చదివిన మొదటి పాఠశాల పేరు ఏమిటి?",
      "మీ అమ్మగారి పుట్టింటి పేరు ఏమిటి?",
      "మీకు ఇష్టమైన పండుగ ఏది?"
    ],
    kn: [
      "ನಿಮಗೆ ಇಷ್ಟವಾದ ಮೊಮೋಸ್ ಫಿಲ್ಲಿಂಗ್ ಯಾವುದು?",
      "ನಿಮ್ಮ ಬಾಲ್ಯದ ಅಡ್ಡಹೆಸರು ಏನು?",
      "ನೀವು ಕಲಿತ ಮೊದಲ ಶಾಲೆಯ ಹೆಸರೇನು?",
      "ನಿಮ್ಮ ತಾಯಿಯ ತವರು ಮನೆಯ ಹೆಸರೇನು?",
      "ನಿಮಗೆ ಇಷ್ಟವಾದ ಹಬ್ಬ ಯಾವುದು?"
    ],
    bn: [
      "আপনার প্রিয় মোমো ফিলিং কী?",
      "আপনার ছোটবেলার ডাকনাম কী?",
      "আপনার প্রথম স্কুলের নাম কী?",
      "আপনার মায়ের বাপের বাড়ির নাম কী?",
      "আপনার প্রিয় উৎসব কী?"
    ],
    mr: [
      "तुमची आवडती मोमोज फिलिंग कोणती आहे?",
      "तुमचे लहानपणीचे टोपणनाव काय आहे?",
      "तुमच्या पहिल्या शाळेचे नाव काय आहे?",
      "तुमच्या आईचे माहेरचे नाव काय आहे?",
      "तुमचा आवडता सण कोणता आहे?"
    ],
    gu: [
      "તમારી મનપસંદ મોમોઝ ફિલિંગ કઈ છે?",
      "તમારું બાળપણનું હુલામણું નામ શું છે?",
      "તમારી પહેલી શાળાનું નામ શું છે?",
      "તમારી માતાનું પિયરનું નામ શું છે?",
      "તમારો મનપસંદ તહેવાર કયો છે?"
    ],
    pa: [
      "ਤੁਹਾਡੀ ਮਨਪਸੰਦ ਮੋਮੋਜ਼ ਫਿਲਿੰਗ ਕਿਹੜੀ ਹੈ?",
      "ਤੁਹਾਡਾ ਬਚਪਨ ਦਾ ਨਾਮ ਕੀ ਹੈ?",
      "ਤੁਹਾਡੇ ਪਹਿਲੇ ਸਕੂਲ ਦਾ ਨਾਮ ਕੀ ਹੈ?",
      "ਤੁਹਾਡੀ ਮਾਤਾ ਦਾ ਪੇਕੇ ਨਾਮ ਕੀ ਹੈ?",
      "ਤੁਹਾਡਾ ਮਨਪਸੰਦ ਤਿਉਹਾਰ ਕਿਹੜਾ ਹੈ?"
    ],
    or: [
      "ଆପଣଙ୍କ ପସନ୍ଦର ମୋମୋସ୍ ଫିଲିଂ କ’ଣ?",
      "ଆପଣଙ୍କ ପିଲାଦିନର ଡାକନାମ କ’ଣ?",
      "ଆପଣଙ୍କ ପ୍ରଥମ ସ୍କୁଲର ନାମ କ’ଣ?",
      "ଆପଣଙ୍କ ମାଆଙ୍କ ବାପଘର ନାମ କ’ଣ?",
      "ଆପଣଙ୍କ ପସନ୍ଦର ପର୍ବ କ’ଣ?"
    ],
    as: [
      "আপোনাৰ প্ৰিয় ম'ম'জ ফিলিং কি?",
      "আপোনাৰ সৰুবেলাৰ ডাকনাম কি?",
      "আপোনাৰ প্ৰথম স্কুলৰ নাম কি?",
      "আপোনাৰ মাকৰ বাপেকৰ ঘৰৰ নাম কি?",
      "আপোনাৰ প্ৰিয় উৎসৱ কি?"
    ]
  };

  function buildLocalizedDict(base, overrides) {
    return Object.assign({}, base, overrides, {
      sellerAlert: Object.assign({}, base.sellerAlert, (overrides && overrides.sellerAlert) || {}),
      sellerRows: Object.assign({}, base.sellerRows, (overrides && overrides.sellerRows) || {}),
      supportInbox: Object.assign({}, base.supportInbox, (overrides && overrides.supportInbox) || {})
    });
  }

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
    }
  };

  DICTIONARY.ta = buildLocalizedDict(DICTIONARY.en, {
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
    btnLoginContinue: "லாகின் / தொடரவும்",
    btnSaveWa: "WhatsApp-ல் லிங்க் சேமிக்கவும்",
    btnCallSeller: "செல்லரை அழைக்கவும் (CHASO MOMOS)",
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
    cancelReasons: ["மனம் மாறிவிட்டது", "தவறுதலாக ஆர்டர் செய்துவிட்டேன்", "டெலிவரி தாமதமாகிறது", "பொருட்களை மாற்ற வேண்டும்"],
    sellerCancelReasons: ["ஸ்டாக் இல்லை", "கிச்சன் மூடப்பட்டுள்ளது", "ரைடர் இல்லை", "எல்லைக்கு வெளியே முகவரி"],
    supportInbox: {
      autoReplyMsg: "சாசா மோமோஸ் சப்போர்ட்டை தொடர்பு கொண்டதற்கு நன்றி. கீழே உள்ள விருப்பத்தைத் தேர்ந்தெடுக்கவும்.",
      yesBtn: "ஆம்",
      noBtn: "இல்லை"
    }
  });

  DICTIONARY.hi = buildLocalizedDict(DICTIONARY.en, {
    brandName: "चासो मोमोज़",
    splashGetStarted: "शुरू करें",
    numberNotRegisteredError: "नंबर पंजीकृत नहीं है",
    registeredCustomerBadge: "पंजीकृत ग्राहक",
    wrongCaptchaError: "गलत कैप्चा",
    resetSuccessMsg: "PIN सफलतापूर्वक बदल गया।",
    loginTitle: "ग्राहक लॉगिन",
    btnRegister: "रजिस्टर करें",
    lblNameOrPhone: "नाम या फ़ोन नंबर",
    btnLoginContinue: "लॉगिन / जारी रखें",
    btnSaveWa: "WhatsApp पर लिंक सेव करें",
    btnCallSeller: "सेलर को कॉल करें (CHASO MOMOS)",
    regTitle: "नया ग्राहक रजिस्टर",
    btnBackLogin: "लॉगिन",
    lblFullName: "पूरा नाम",
    lblPhone: "फ़ोन नंबर",
    btnLiveGpsFill: "लाइव GPS और पता भरें",
    lblHouseNo: "मकान / बिल्डिंग नं.",
    lblStreet: "गली / सड़क",
    lblArea: "क्षेत्र / लैंडमार्क",
    lblDistrict: "ज़िला",
    lblPincode: "पिनकोड",
    lblConfirmPin: "PIN की पुष्टि करें",
    btnContinue: "जारी रखें",
    tabMenu: "मेनू",
    tabCheckout: "चेकआउट",
    tabTrack: "ऑर्डर ट्रैक",
    tabHistory: "इतिहास",
    tabAddresses: "पता",
    tabLogout: "लॉगआउट",
    drawerHistory: "ऑर्डर इतिहास",
    drawerAddresses: "सेव किए गए पते",
    drawerProfile: "प्रोफ़ाइल और एडिट",
    drawerLogout: "लॉगआउट",
    menuBanner: "ताज़ा भाप से बने मोमोज़। 0-5 km फ्री; 5-10 km ₹10/km; 10-20 km ₹15/km; अधिकतम 20 km।",
    savedAddrTitle: "सेव किए गए डिलीवरी पते",
    addAddrTitle: "नया पता जोड़ें",
    btnSaveAddr: "पता सेव करें",
    btnManageAddr: "बदलें",
    lblPlates: "प्लेट्स",
    lblItemsTotal: "आइटम कुल",
    lblDeliveryFee: "डिलीवरी शुल्क",
    lblGrandTotal: "कुल राशि",
    btnConfirmOrder: "ऑर्डर कन्फर्म करें और WHATSAPP भेजें",
    btnBackMenu: "← मेनू पर वापस",
    billTitle: "ऑर्डर बिल / रसीद",
    rateTitle: "चासो मोमोज़ को रेट करें",
    btnSubmitRating: "रेटिंग भेजें",
    statusOpen: "खुला है",
    statusClosed: "बंद है",
    statusLeave: "छुट्टी पर",
    preparingLoading: "ऑर्डर तैयार हो रहा है...",
    deliveredUpiPaid: "डिलीवर हुआ (UPI Paid)",
    deliveredCashPaid: "डिलीवर हुआ (Cash Paid)"
  });

  DICTIONARY.ml = buildLocalizedDict(DICTIONARY.en, {
    splashGetStarted: "ആരംഭിക്കുക",
    loginTitle: "കസ്റ്റമർ ലോഗിൻ",
    btnRegister: "രജിസ്റ്റർ",
    lblNameOrPhone: "പേര് അല്ലെങ്കിൽ ഫോൺ നമ്പർ",
    btnLoginContinue: "ലോഗിൻ / തുടരുക",
    regTitle: "പുതിയ രജിസ്ട്രേഷൻ",
    lblFullName: "പൂർണ്ണ നാമം",
    lblPhone: "ഫോൺ നമ്പർ",
    btnLiveGpsFill: "ലൈവ് GPS & വിലാസം പൂരിപ്പിക്കുക",
    lblPincode: "പിൻകോഡ്",
    tabMenu: "മെനു",
    tabCheckout: "ചെക്ക്ഔട്ട്",
    tabTrack: "ട്രാക്ക്",
    tabHistory: "ചരിത്രം",
    tabAddresses: "വിലാസം",
    tabLogout: "ലോഗ്ഔട്ട്",
    btnConfirmOrder: "ഓർഡർ ഉറപ്പാക്കുക & WHATSAPP അയക്കുക",
    statusOpen: "തുറന്നിരിക്കുന്നു",
    statusClosed: "അടച്ചു",
    statusLeave: "അവധിയിൽ",
    preparingLoading: "ഓർഡർ തയ്യാറാകുന്നു..."
  });

  DICTIONARY.te = buildLocalizedDict(DICTIONARY.en, {
    splashGetStarted: "ప్రారంభించండి",
    loginTitle: "కస్టమర్ లాగిన్",
    btnRegister: "నమోదు చేయండి",
    lblNameOrPhone: "పేరు లేదా ఫోన్ నంబర్",
    btnLoginContinue: "లాగిన్ / కొనసాగండి",
    regTitle: "కొత్త కస్టమర్ రిజిస్టర్",
    lblFullName: "పూర్తి పేరు",
    lblPhone: "ఫోన్ నంబర్",
    btnLiveGpsFill: "లైవ్ GPS & చిరునామా నింపండి",
    lblPincode: "పిన్‌కోడ్",
    tabMenu: "మెనూ",
    tabCheckout: "చెక్అవుట్",
    tabTrack: "ట్రాక్",
    tabHistory: "చరిత్ర",
    tabAddresses: "చిరునామా",
    tabLogout: "లాగ్అవుట్",
    btnConfirmOrder: "ఆర్డర్ నిర్ధారించండి & WHATSAPP పంపండి",
    statusOpen: "తెరిచి ఉంది",
    statusClosed: "మూసివేయబడింది",
    statusLeave: "సెలవులో",
    preparingLoading: "ఆర్డర్ సిద్ధమవుతోంది..."
  });

  DICTIONARY.kn = buildLocalizedDict(DICTIONARY.en, {
    splashGetStarted: "ಪ್ರಾರಂಭಿಸಿ",
    loginTitle: "ಗ್ರಾಹಕ ಲಾಗಿನ್",
    btnRegister: "ನೋಂದಣಿ",
    lblNameOrPhone: "ಹೆಸರು ಅಥವಾ ಫೋನ್ ಸಂಖ್ಯೆ",
    btnLoginContinue: "ಲಾಗಿನ್ / ಮುಂದುವರಿಸಿ",
    regTitle: "ಹೊಸ ಗ್ರಾಹಕ ನೋಂದಣಿ",
    lblFullName: "ಪೂರ್ಣ ಹೆಸರು",
    lblPhone: "ಫೋನ್ ಸಂಖ್ಯೆ",
    btnLiveGpsFill: "ಲೈವ್ GPS & ವಿಳಾಸ ಭರ್ತಿ ಮಾಡಿ",
    lblPincode: "ಪಿನ್‌ಕೋಡ್",
    tabMenu: "ಮೆನು",
    tabCheckout: "ಚೆಕ್‌ಔಟ್",
    tabTrack: "ಟ್ರ್ಯಾಕ್",
    tabHistory: "ಇತಿಹಾಸ",
    tabAddresses: "ವಿಳಾಸ",
    tabLogout: "ಲಾಗ್‌ಔಟ್",
    btnConfirmOrder: "ಆರ್ಡರ್ ದೃಢೀಕರಿಸಿ & WHATSAPP ಕಳುಹಿಸಿ",
    statusOpen: "ತೆರೆದಿದೆ",
    statusClosed: "ಮುಚ್ಚಲಾಗಿದೆ",
    statusLeave: "ರಜೆಯಲ್ಲಿದೆ",
    preparingLoading: "ಆರ್ಡರ್ ಸಿದ್ಧವಾಗುತ್ತಿದೆ..."
  });

  DICTIONARY.bn = buildLocalizedDict(DICTIONARY.en, {
    splashGetStarted: "শুরু করুন",
    loginTitle: "কাস্টমার লগইন",
    btnRegister: "রেজিস্টার",
    lblNameOrPhone: "নাম বা ফোন নম্বর",
    btnLoginContinue: "লগইন / চালিয়ে যান",
    regTitle: "নতুন কাস্টমার রেজিস্টার",
    lblFullName: "পুরো নাম",
    lblPhone: "ফোন নম্বর",
    btnLiveGpsFill: "লাইভ GPS ও ঠিকানা পূরণ করুন",
    lblPincode: "পিনকোড",
    tabMenu: "মেনু",
    tabCheckout: "চেকআউট",
    tabTrack: "ট্র্যাক",
    tabHistory: "ইতিহাস",
    tabAddresses: "ঠিকানা",
    tabLogout: "লগআউট",
    btnConfirmOrder: "অর্ডার নিশ্চিত করুন ও WHATSAPP পাঠান",
    statusOpen: "খোলা",
    statusClosed: "বন্ধ",
    statusLeave: "ছুটিতে",
    preparingLoading: "অর্ডার তৈরি হচ্ছে..."
  });

  DICTIONARY.mr = buildLocalizedDict(DICTIONARY.en, {
    splashGetStarted: "सुरू करा",
    loginTitle: "ग्राहक लॉगिन",
    btnRegister: "नोंदणी करा",
    lblNameOrPhone: "नाव किंवा फोन नंबर",
    btnLoginContinue: "लॉगिन / पुढे जा",
    regTitle: "नवीन ग्राहक नोंदणी",
    lblFullName: "पूर्ण नाव",
    lblPhone: "फोन नंबर",
    btnLiveGpsFill: "लाइव्ह GPS आणि पत्ता भरा",
    lblPincode: "पिनकोड",
    tabMenu: "मेनू",
    tabCheckout: "चेकआउट",
    tabTrack: "ट्रॅक",
    tabHistory: "इतिहास",
    tabAddresses: "पत्ता",
    tabLogout: "लॉगआउट",
    btnConfirmOrder: "ऑर्डर निश्चित करा आणि WHATSAPP पाठवा",
    statusOpen: "सुरू",
    statusClosed: "बंद",
    statusLeave: "सुट्टीवर",
    preparingLoading: "ऑर्डर तयार होत आहे..."
  });

  DICTIONARY.gu = buildLocalizedDict(DICTIONARY.en, {
    splashGetStarted: "શરૂ કરો",
    loginTitle: "ગ્રાહક લોગિન",
    btnRegister: "નોંધણી કરો",
    lblNameOrPhone: "નામ અથવા ફોન નંબર",
    btnLoginContinue: "લોગિન / ચાલુ રાખો",
    regTitle: "નવો ગ્રાહક રજીસ્ટર",
    lblFullName: "પૂરું નામ",
    lblPhone: "ફોન નંબર",
    btnLiveGpsFill: "લાઇવ GPS અને સરનામું ભરો",
    lblPincode: "પિનકોડ",
    tabMenu: "મેનુ",
    tabCheckout: "ચેકઆઉટ",
    tabTrack: "ટ્રેક",
    tabHistory: "ઇતિહાસ",
    tabAddresses: "સરનામું",
    tabLogout: "લોગઆઉટ",
    btnConfirmOrder: "ઓર્ડર કન્ફર્મ કરો અને WHATSAPP મોકલો",
    statusOpen: "ખુલ્લું",
    statusClosed: "બંધ",
    statusLeave: "રજા પર",
    preparingLoading: "ઓર્ડર તૈયાર થઈ રહ્યો છે..."
  });

  DICTIONARY.pa = buildLocalizedDict(DICTIONARY.en, {
    splashGetStarted: "ਸ਼ੁਰੂ ਕਰੋ",
    loginTitle: "ਗਾਹਕ ਲੌਗਇਨ",
    btnRegister: "ਰਜਿਸਟਰ",
    lblNameOrPhone: "ਨਾਮ ਜਾਂ ਫ਼ੋਨ ਨੰਬਰ",
    btnLoginContinue: "ਲੌਗਇਨ / ਜਾਰੀ ਰੱਖੋ",
    regTitle: "ਨਵਾਂ ਗਾਹਕ ਰਜਿਸਟਰ",
    lblFullName: "ਪੂਰਾ ਨਾਮ",
    lblPhone: "ਫ਼ੋਨ ਨੰਬਰ",
    btnLiveGpsFill: "ਲਾਈਵ GPS ਅਤੇ ਪਤਾ ਭਰੋ",
    lblPincode: "ਪਿੰਨਕੋਡ",
    tabMenu: "ਮੀਨੂ",
    tabCheckout: "ਚੈੱਕਆਉਟ",
    tabTrack: "ਟਰੈਕ",
    tabHistory: "ਇਤਿਹਾਸ",
    tabAddresses: "ਪਤਾ",
    tabLogout: "ਲੌਗਆਉਟ",
    btnConfirmOrder: "ਆਰਡਰ ਪੱਕਾ ਕਰੋ ਅਤੇ WHATSAPP ਭੇਜੋ",
    statusOpen: "ਖੁੱਲ੍ਹਾ",
    statusClosed: "ਬੰਦ",
    statusLeave: "ਛੁੱਟੀ 'ਤੇ",
    preparingLoading: "ਆਰਡਰ ਤਿਆਰ ਹੋ ਰਿਹਾ ਹੈ..."
  });

  DICTIONARY.or = buildLocalizedDict(DICTIONARY.en, {
    splashGetStarted: "ଆରମ୍ଭ କରନ୍ତୁ",
    loginTitle: "ଗ୍ରାହକ ଲଗଇନ୍",
    btnRegister: "ରେଜିଷ୍ଟର",
    lblNameOrPhone: "ନାମ କିମ୍ବା ଫୋନ୍ ନମ୍ବର",
    btnLoginContinue: "ଲଗଇନ୍ / ଜାରି ରଖନ୍ତୁ",
    regTitle: "ନୂଆ ଗ୍ରାହକ ରେଜିଷ୍ଟର",
    lblFullName: "ପୂର୍ଣ୍ଣ ନାମ",
    lblPhone: "ଫୋନ୍ ନମ୍ବର",
    btnLiveGpsFill: "ଲାଇଭ୍ GPS ଓ ଠିକଣା ପୂରଣ କରନ୍ତୁ",
    lblPincode: "ପିନ୍‌କୋଡ୍",
    tabMenu: "ମେନୁ",
    tabCheckout: "ଚେକ୍‌ଆଉଟ୍",
    tabTrack: "ଟ୍ରାକ୍",
    tabHistory: "ଇତିହାସ",
    tabAddresses: "ଠିକଣା",
    tabLogout: "ଲଗଆଉଟ୍",
    btnConfirmOrder: "ଅର୍ଡର ନିଶ୍ଚିତ କରନ୍ତୁ ଓ WHATSAPP ପଠାନ୍ତୁ",
    statusOpen: "ଖୋଲା",
    statusClosed: "ବନ୍ଦ",
    statusLeave: "ଛୁଟିରେ",
    preparingLoading: "ଅର୍ଡର ପ୍ରସ୍ତୁତ ହେଉଛି..."
  });

  DICTIONARY.as = buildLocalizedDict(DICTIONARY.en, {
    splashGetStarted: "আৰম্ভ কৰক",
    loginTitle: "গ্ৰাহক লগইন",
    btnRegister: "পঞ্জীয়ন",
    lblNameOrPhone: "নাম বা ফোন নম্বৰ",
    btnLoginContinue: "লগইন / আগবাঢ়ক",
    regTitle: "নতুন গ্ৰাহক পঞ্জীয়ন",
    lblFullName: "সম্পূৰ্ণ নাম",
    lblPhone: "ফোন নম্বৰ",
    btnLiveGpsFill: "লাইভ GPS আৰু ঠিকনা পূৰণ কৰক",
    lblPincode: "পিনকোড",
    tabMenu: "মেনু",
    tabCheckout: "চেকআউট",
    tabTrack: "ট্ৰেক",
    tabHistory: "ইতিহাস",
    tabAddresses: "ঠিকনা",
    tabLogout: "লগআউট",
    btnConfirmOrder: "অৰ্ডাৰ নিশ্চিত কৰক আৰু WHATSAPP পঠিয়াওক",
    statusOpen: "খোলা",
    statusClosed: "বন্ধ",
    statusLeave: "ছুটীত",
    preparingLoading: "অৰ্ডাৰ প্ৰস্তুত হৈ আছে..."
  });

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
