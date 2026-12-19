import i18n from "i18next";
import { initReactI18next } from "react-i18next";

const en = {
  common: {
    brand: "GramSetu",
    tag: "Sold before it leaves the village.",
    language: "Language",
    org: "Organization",
    orgId: "Organization ID",
    userId: "Account ID",
    role: "Role",
    coordinator: "Coordinator",
    buyer: "Buyer",
    admin: "Restricted administrator",
    online: "Browser online",
    offline: "Browser offline",
    cancel: "Cancel",
    close: "Close",
    retry: "Try again",
    next: "Next",
    previous: "Previous",
    page: "Page {{n}}",
    loading: "Loading…",
    back: "Back to overview",
    continue: "Continue",
    orgSelect: "Active membership",
  },
  auth: {
    title: "Sign in",
    lead: "Access your organization’s workspace.",
    email: "Email",
    account: "Demo account",
    password: "Password",
    out: "Sign out",
    required: "This field is required.",
    invalidEmail: "Enter a valid email address.",
    invalid: "Check your account and password.",
    expired: "Your session has expired. Sign in again.",
    busy: "Signing in…",
    unconfigured: "Sign-in is unavailable. Contact your coordinator.",
  },
  navigation: {
    workspace: "Workspace",
    overview: "Overview",
    farmers: "Farmer registry",
    settings: "Account settings",
    more: "More",
    account: "Account",
    main: "Main navigation",
    mobile: "Mobile navigation",
    skip: "Skip to content",
    breadcrumb: "Breadcrumb",
  },
  dashboard: {
    coordinator: "Coordinator workspace",
    buyer: "Buyer workspace",
    admin: "Administrator workspace",
    identity: "Organization membership",
    access: "Workspace access",
    registryText: "View members registered with your organization.",
    open: "Open registry",
    preferences: "Manage your language and view account details.",
    procurement: "Procurement",
    upcoming: "Procurement tools are not available yet.",
    restricted: "Your administrator access is limited to this organization.",
    details: "Account details",
  },
  farmers: {
    title: "Farmer registry",
    intro: "Members registered with your organization.",
    name: "Farmer name",
    id: "Farmer ID",
    search: "Search this page",
    empty: "No farmers registered.",
    noMatch: "No matching farmers on this page.",
    clear: "Clear search",
    list: "Registered farmers",
    shown: "{{n}} shown on this page",
  },
  errors: {
    failure: "Unable to load this information.",
    network: "Check your connection and try again.",
    forbidden: "Access restricted",
    denied: "Your membership does not grant access to this page.",
    missing: "Page not found",
    unknown: "This address does not match an available page.",
  },
  accessibility: {
    dismiss: "Dismiss",
    status: "Connection status",
    openMenu: "Open account menu",
    navigation: "Open navigation",
    restoring: "Restoring your session…",
  },
};
const hi: typeof en = {
  common: {
    brand: "GramSetu",
    tag: "गाँव से निकलने से पहले ही बिक्री।",
    language: "भाषा",
    org: "संगठन",
    orgId: "संगठन आईडी",
    userId: "खाता आईडी",
    role: "भूमिका",
    coordinator: "समन्वयक",
    buyer: "खरीदार",
    admin: "सीमित अधिकार वाला प्रशासक",
    online: "ब्राउज़र ऑनलाइन",
    offline: "ब्राउज़र ऑफ़लाइन",
    cancel: "रद्द करें",
    close: "बंद करें",
    retry: "फिर कोशिश करें",
    next: "अगला",
    previous: "पिछला",
    page: "पृष्ठ {{n}}",
    loading: "लोड हो रहा है…",
    back: "अवलोकन पर वापस जाएँ",
    continue: "जारी रखें",
    orgSelect: "सक्रिय सदस्यता",
  },
  auth: {
    title: "साइन इन करें",
    lead: "अपने संगठन के कार्यक्षेत्र में प्रवेश करें।",
    email: "ईमेल",
    account: "डेमो खाता",
    password: "पासवर्ड",
    out: "साइन आउट करें",
    required: "यह जानकारी आवश्यक है।",
    invalidEmail: "मान्य ईमेल पता दर्ज करें।",
    invalid: "अपना खाता और पासवर्ड जाँचें।",
    expired: "आपका सत्र समाप्त हो गया है। फिर साइन इन करें।",
    busy: "साइन इन हो रहा है…",
    unconfigured: "साइन इन उपलब्ध नहीं है। अपने समन्वयक से संपर्क करें।",
  },
  navigation: {
    workspace: "कार्यक्षेत्र",
    overview: "अवलोकन",
    farmers: "किसान रजिस्टर",
    settings: "खाता सेटिंग",
    more: "अन्य",
    account: "खाता",
    main: "मुख्य नेविगेशन",
    mobile: "मोबाइल नेविगेशन",
    skip: "सीधे सामग्री पर जाएँ",
    breadcrumb: "पृष्ठ का स्थान",
  },
  dashboard: {
    coordinator: "समन्वयक कार्यक्षेत्र",
    buyer: "खरीदार कार्यक्षेत्र",
    admin: "प्रशासक कार्यक्षेत्र",
    identity: "संगठन की सदस्यता",
    access: "उपलब्ध सुविधाएँ",
    registryText: "अपने संगठन में पंजीकृत सदस्यों को देखें।",
    open: "रजिस्टर खोलें",
    preferences: "भाषा चुनें और खाते का विवरण देखें।",
    procurement: "खरीद",
    upcoming: "खरीद की सुविधाएँ अभी उपलब्ध नहीं हैं।",
    restricted: "आपके प्रशासनिक अधिकार इसी संगठन तक सीमित हैं।",
    details: "खाते का विवरण",
  },
  farmers: {
    title: "किसान रजिस्टर",
    intro: "आपके संगठन में पंजीकृत सदस्य।",
    name: "किसान का नाम",
    id: "किसान आईडी",
    search: "इस पृष्ठ पर खोजें",
    empty: "कोई किसान पंजीकृत नहीं है।",
    noMatch: "इस पृष्ठ पर कोई किसान नहीं मिला।",
    clear: "खोज हटाएँ",
    list: "पंजीकृत किसान",
    shown: "इस पृष्ठ पर {{n}} दिखाए गए",
  },
  errors: {
    failure: "जानकारी लोड नहीं हो सकी।",
    network: "कनेक्शन जाँचें और फिर कोशिश करें।",
    forbidden: "पहुँच प्रतिबंधित है",
    denied: "आपकी सदस्यता इस पृष्ठ तक पहुँच की अनुमति नहीं देती।",
    missing: "पृष्ठ नहीं मिला",
    unknown: "इस पते पर कोई पृष्ठ उपलब्ध नहीं है।",
  },
  accessibility: {
    dismiss: "हटाएँ",
    status: "कनेक्शन की स्थिति",
    openMenu: "खाता मेन्यू खोलें",
    navigation: "नेविगेशन खोलें",
    restoring: "सत्र बहाल हो रहा है…",
  },
};
export const resources = { en, hi };
let preference = "en";
try {
  preference = localStorage.getItem("gramsetu.language") === "hi" ? "hi" : "en";
} catch {
  /* storage optional */
}
void i18n
  .use(initReactI18next)
  .init({
    resources,
    lng: preference,
    fallbackLng: "en",
    defaultNS: "common",
    interpolation: { escapeValue: false },
    initImmediate: false,
  });
function apply(lng: string) {
  if (typeof document !== "undefined") document.documentElement.lang = lng;
  try {
    localStorage.setItem("gramsetu.language", lng);
  } catch {
    /* private browsing */
  }
}
apply(preference);
i18n.on("languageChanged", apply);
export const formatNumber = (n: number) =>
  new Intl.NumberFormat(i18n.language + "-IN").format(n);
export const formatINR = (paise: number) =>
  new Intl.NumberFormat(i18n.language + "-IN", {
    style: "currency",
    currency: "INR",
  }).format(paise / 100);
export const formatDate = (d: Date) =>
  new Intl.DateTimeFormat(i18n.language + "-IN", {
    dateStyle: "medium",
    timeZone: "Asia/Kolkata",
  }).format(d);
export default i18n;
