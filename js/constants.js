// קבועים ותצורה
const CONFIG = {
  GEOLOCATION_TIMEOUT: 60000, // (תיקון) ה-L תוקנה ל-l קטנה
  MAX_STATIONS_DISPLAY: 10,
  UPDATE_DISTANCE_THRESHOLD: 1,
  EARTH_RADIUS_KM: 6371,
  GEOLOCATION_MAX_AGE_HIGH: 30000,
  GEOLOCATION_MAX_AGE_LOW: 600000,
  GEOLOCATION_REFRESH_MS: 60000,

  // Timeouts
  FETCH_TIMEOUT: 15000,
  GEOLOCATION_RETRY_DELAY: 1000,
  UI_DEBUG_DELAY: 100,

  // Search & Filtering (חיפוש וסינון)
  SEARCH: {
    MIN_LENGTH_FOR_FUZZY: 3, // אורך מינימלי לחיפוש עם סובלנות לשגיאות
    MAX_LEVENSHTEIN_DISTANCE: 3, // מספר שגיאות מקסימלי בחיפוש (גמישות)
  },

  // Security (אבטחה)
  SECURITY: {
    // חישוב row code: rowNumber + (rowNumber * rowNumber)
    DAY_SUFFIX_MULTIPLIER: 2,
    DAY_SUFFIX_PREFIX: '.' // נקודה לפני
  },

  // DOM selectors
  SELECTORS: {
    STATUS: "#status",
    STATIONS_CONTAINER: "#stations",
    SEARCH_INPUT: "#search",
    DISTANCE_RANGE: "#distanceRange",
    DISTANCE_VALUE: "#distanceValue",
    SORT_SELECT: "#sortBy",
    IOS_BUTTON: "#ios-add-to-home",
    ANDROID_BUTTON: "#android-install",
    PWA_BUTTON: "#pwa-install",
    OVERLAY: "#overlay",
    INSTRUCTIONS: "#add-to-home-instructions",

    // סלקטורים למפת האוברליי
    MAP_OVERLAY: "#map-overlay",
    MAP_CONTAINER: "#map",
    OPEN_MAP_BUTTON: "#open-map-btn",
    CLOSE_MAP_BUTTON: "#close-map-btn"
  },

  // Map Configuration
  MAP: {
    DEFAULT_ZOOM: 8,
    STATION_ZOOM: 13,
    DEFAULT_CENTER: [31.7, 35.0], // מרכז ישראל
    TILE_URL: "https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png",
    TILE_ATTRIBUTION: '© <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a> contributors'
  },

  // URLs
  URLS: {
    SHEET: "https://docs.google.com/spreadsheets/d/1FDx3CdFpCLxQAKFRqQ1DpiF8l6k46L6M6hWoahuGB30/gviz/tq?tqx=out:json",
    UPDATE_FORM_BASE: "https://docs.google.com/forms/d/e/1FAIpQLSdVxdEhqTyuI9wytoStlha4twnct3misgfuzZj04Fx6W9bvaQ/viewform?usp=pp_url&entry.1345625893=",
    GAS_STATUS_FORM_BASE: "https://docs.google.com/forms/d/e/1FAIpQLSfsaEPFIpBkwCpBtQIurIHkcnjYswLliICcbFiHgKmou7tunw/viewform?usp=pp_url&entry.1792335987=",
    // טופס "דיווח על תחנת גפ"מ": תיקון שעות, וגם "סגורה עכשיו" / "פתוחה עכשיו" (שדה REPORT_TYPE).
    // מזהה התחנה הוא השדה הראשון, כמו בשני הטפסים האחרים.
    HOURS_FORM_BASE: "https://docs.google.com/forms/d/e/1FAIpQLSeSbxgEPq6gLHERFSQjgYdtG_5TlO93OjJIvAnB-VeLxo9weA/viewform?usp=pp_url&entry.110132543=",
    PLAY_STORE: "https://play.google.com/store/apps/details?id=io.github.guzsbhtk.twa"
  },

  // Form Entry IDs (מזהי שדות בטופס Google Forms)
  FORM_ENTRIES: {
    STATION_ID: "1345625893",  // שדה מזהה התחנה (rowCode) בטופס עדכון מחיר
    PRICE: "386668135",  // שדה המחיר בטופס עדכון מחיר
    GAS_STATION_ID: "1792335987",  // שדה מזהה התחנה בטופס מצב גז
    GAS_STATUS: "259604209",  // שדה מצב הגז (V/X)
    HOURS_SUN_THU: "58365673",  // שעות א-ה בטופס תיקון שעות
    HOURS_FRIDAY: "1583329589",  // שעות שישי וערב חג
    HOURS_SATURDAY: "423500003",  // שעות שבת וחג
    REPORT_TYPE: "1121007618"  // סוג הדיווח באותו טופס: "סגורה עכשיו" / "פתוחה עכשיו". ריק = תיקון שעות
  },

  // Messages
  MESSAGES: {
    NO_STATIONS: "אין תחנות להצגה",
    NO_SEARCH_RESULTS: "לא נמצאו תחנות התואמות לחיפוש",
    LOADING: '📡 טוען נתוני תחנות<span class="loading-dots"></span>',
    LOADING_LOCATION: "מציג תחנות... מבקש נתוני מיקום לחישוב מרחקים",
    SEARCHING_LOCATION: '📍 מאתר את המיקום שלך<span class="loading-dots"></span>',
    NO_STATIONS_FOUND: "לא נמצאו תחנות בגיליון",
    GEOLOCATION_NOT_SUPPORTED: "הדפדפן לא תומך במיקום – מציג רשימה ללא סינון"
  }
};

// קבועי שגיאות Geolocation
const GEOLOCATION_ERRORS = {
  1: 'PERMISSION_DENIED - המשתמש דחה את הבקשה למיקום',
  2: 'POSITION_UNAVAILABLE - לא ניתן לקבל מיקום (אין GPS/WiFi/סלולר)',
  3: 'TIMEOUT - הבקשה חרגה ממגבלת הזמן'
};

// קבועי הודעות שגיאה למשתמש
const USER_ERROR_MESSAGES = {
  1: "לא אושרה גישה למיקום",
  2: "לא התקבלו נתוני מיקום",
  3: "הבקשה לקבלת מיקום חרגה ממגבלת הזמן"
};