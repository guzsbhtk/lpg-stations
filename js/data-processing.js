// עיבוד נתונים וחיפוש

// פונקציה בטוחה לפיענוח תגובת GViz
function parseGVizResponse(text) {
  try {
    if (!text || typeof text !== 'string') {
      throw new Error('תגובה ריקה או לא תקינה מהשרת');
    }

    // שימוש ב-Regex לחילוץ הג'ייסון בצורה בטוחה יותר
    const jsonMatch = text.match(/google\.visualization\.Query\.setResponse\(([\s\S]*)\);/);
    let jsonStr;
    if (!jsonMatch || !jsonMatch[1]) {
      // Fallback למקרה שה-Regex לא עבד (למשל פורמט שונה)
      const start = text.indexOf('{"');
      const end = text.lastIndexOf('}');
      if (start === -1 || end === -1) {
        throw new Error('פורמט תגובה לא תקין מהשרת');
      }
      jsonStr = text.substring(start, end + 1);
    } else {
      jsonStr = jsonMatch[1];
    }

    const parsed = JSON.parse(jsonStr);

    // בדיקה שהתגובה מכילה את הנתונים הנדרשים
    if (!parsed.table || !parsed.table.cols || !parsed.table.rows) {
      throw new Error('נתונים חסרים בתגובת השרת');
    }

    return parsed;
  } catch (err) {
    console.error('Failed to parse GViz response:', err);
    if (err.name === 'SyntaxError') {
      throw new Error('שגיאה בפיענוח הנתונים מהשרת');
    }
    throw new Error(err.message || 'לא ניתן לפענח את תגובת השרת');
  }
}

// נרמול טקסט עברי לחיפוש - התעלמות מהבדלים קטנים
function normalizeHebrewText(text) {
  if (!text) return '';
  return text
    .toLowerCase()
    // החלפת אותיות כפולות לבודדות
    .replace(/יי/g, 'י')     // יו"ד כפולה -> בודדת
    .replace(/וו/g, 'ו')     // ו' כפולה -> בודדת
    // החלפת אותיות דומות
    .replace(/[יִי]/g, 'י')  // יו"ד ויו"ד עם נקודות
    .replace(/[וו]/g, 'ו')   // ו' רגיל וו' עם נקודות
    .replace(/[בב]/g, 'ב')   // ב' רגיל וב' עם נקודות
    .replace(/[כך]/g, 'כ')   // כ' רגיל וכ' סופית
    .replace(/[מם]/g, 'מ')   // מ' רגיל ומ' סופית
    .replace(/[נן]/g, 'ן')   // נ' רגיל ונ' סופית
    .replace(/[פף]/g, 'פ')   // פ' רגיל ופ' סופית
    .replace(/[צץ]/g, 'צ')   // צ' רגיל וצ' סופית
    // הסרת רווחים מיותרים ונקודות
    .replace(/\s+/g, ' ')
    .replace(/[.,\-_'"״]/g, '')
    .trim();
}

// חיפוש מתקדם עם דמיון טקסט - מחזיר ציון דיוק
function getTextMatchScore(searchTerm, targetText) {
  const normalizedSearch = normalizeHebrewText(searchTerm);
  const normalizedTarget = normalizeHebrewText(targetText);

  // חיפוש מדויק - מכיל את המחרוזת בדיוק
  if (normalizedTarget.includes(normalizedSearch)) {
    // אם זה מתחיל בדיוק עם החיפוש - ציון גבוה יותר
    if (normalizedTarget.startsWith(normalizedSearch)) {
      return 100; // ציון מקסימלי
    }
    return 90; // ציון גבוה
  }

  // חיפוש בתחילת מילים - לדוגמה "קרית ש" ימצא "קריית שמונה"
  const targetWords = normalizedTarget.split(' ');
  const searchWords = normalizedSearch.split(' ');

  // בדיקה אם כל מילות החיפוש מופיעות בתחילת מילים ברצף (בכל מקום בטקסט)
  for (let i = 0; i <= targetWords.length - searchWords.length; i++) {
    let allMatch = true;
    for (let j = 0; j < searchWords.length; j++) {
      const targetWord = targetWords[i + j];
      const searchWord = searchWords[j];

      // בדיקה אם המילה מתחילה עם מילת החיפוש
      if (!targetWord.startsWith(searchWord)) {
        allMatch = false;
        break;
      }
    }
    if (allMatch) {
      return 80; // ציון גבוה לחיפוש בתחילת מילים
    }
  }

  // חיפוש חלקי - בדיקה אם מילות החיפוש מופיעות בכל מקום בטקסט
  const searchWordsFound = searchWords.every(searchWord =>
    targetWords.some(targetWord => targetWord.startsWith(searchWord))
  );
  if (searchWordsFound) {
    return 70; // ציון בינוני לחיפוש חלקי
  }

  // חיפוש עם סובלנות לשגיאות (Levenshtein distance)
  if (normalizedSearch.length >= CONFIG.SEARCH.MIN_LENGTH_FOR_FUZZY) {
    const fullDistance = levenshteinDistance(normalizedSearch, normalizedTarget);
    const wordDistances = normalizedTarget.split(' ').map(word =>
      levenshteinDistance(normalizedSearch, word)
    );
    const minWordDistance = Math.min(...wordDistances);

    // אם יש התאמה עם סובלנות לשגיאות
    if (fullDistance <= CONFIG.SEARCH.MAX_LEVENSHTEIN_DISTANCE ||
      minWordDistance <= CONFIG.SEARCH.MAX_LEVENSHTEIN_DISTANCE) {

      // חישוב ציון על בסיס המרחק - ככל שהמרחק קטן יותר, הציון גבוה יותר
      const bestDistance = Math.min(fullDistance, minWordDistance);
      const maxDistance = CONFIG.SEARCH.MAX_LEVENSHTEIN_DISTANCE;
      const score = Math.max(0, 70 - (bestDistance * 20)); // ציון בין 50-70
      return score;
    }
  }

  return 0; // אין התאמה
}

// פונקציה קיימת לתאימות לאחור
function isTextMatch(searchTerm, targetText) {
  return getTextMatchScore(searchTerm, targetText) > 0;
}

// פונקציה לבדיקת חיפוש (לניפוי באגים)
function debugTextMatch(searchTerm, targetText) {
  const normalizedSearch = normalizeHebrewText(searchTerm);
  const normalizedTarget = normalizeHebrewText(targetText);

  console.log('🔍 Debug Text Match:');
  console.log('Search term:', searchTerm);
  console.log('Target text:', targetText);
  console.log('Normalized search:', normalizedSearch);
  console.log('Normalized target:', normalizedTarget);

  const score = getTextMatchScore(searchTerm, targetText);
  console.log('Match score:', score);

  return score;
}

// חישוב מרחק לוונשטיין (Levenshtein distance) - מספר שינויים מינימלי
function levenshteinDistance(str1, str2) {
  const matrix = [];

  for (let i = 0; i <= str2.length; i++) {
    matrix[i] = [i];
  }

  for (let j = 0; j <= str1.length; j++) {
    matrix[0][j] = j;
  }

  for (let i = 1; i <= str2.length; i++) {
    for (let j = 1; j <= str1.length; j++) {
      if (str2.charAt(i - 1) === str1.charAt(j - 1)) {
        matrix[i][j] = matrix[i - 1][j - 1];
      } else {
        matrix[i][j] = Math.min(
          matrix[i - 1][j - 1] + 1, // substitution
          matrix[i][j - 1] + 1,     // insertion
          matrix[i - 1][j] + 1      // deletion
        );
      }
    }
  }

  return matrix[str2.length][str1.length];
}

// בדיקת תקינות נתוני תחנה
function validateStation(station) {
  if (!station.name || !station.price || !station.lat || !station.lng) {
    return false;
  }
  if (typeof station.price !== 'number' || station.price <= 0 || station.price > 20) {
    console.warn('Suspicious price for station:', station.name, station.price);
  }
  if (typeof station.lat !== 'number' || typeof station.lng !== 'number' ||
    Math.abs(station.lat) > 90 || Math.abs(station.lng) > 180) {
    return false;
  }
  return true;
}

// פונקציה להבאת הנתונים מהגיליון
async function fetchSheetData() {
  try {
    // בדיקה אם יש חיבור לאינטרנט
    if (!navigator.onLine) {
      throw new Error('אין חיבור לאינטרנט - נדרש חיבור לטעינת נתונים');
    }

    const controller = new AbortController();
    const timeoutId = setTimeout(() => controller.abort(), CONFIG.FETCH_TIMEOUT);

    const res = await fetch(CONFIG.URLS.SHEET, {
      signal: controller.signal,
      headers: {
        'Cache-Control': 'no-cache',
        'Pragma': 'no-cache'
      }
    });

    clearTimeout(timeoutId);

    if (!res.ok) {
      throw new Error(`שגיאת שרת: ${res.status} - ${res.statusText}`);
    }

    const text = await res.text();
    const data = parseGVizResponse(text);
    return data;
  } catch (err) {
    console.error("שגיאה בשליפת נתונים", err);

    // טיפול מיוחד בשגיאות רשת
    if (err.name === 'AbortError') {
      throw new Error('הבקשה חרגה ממגבלת הזמן - נסה שוב');
    } else if (err.message.includes('Failed to fetch')) {
      throw new Error('בעיית חיבור לאינטרנט - בדוק את החיבור ונסה שוב');
    }

    throw err;
  }
}

// פענוח הנתונים לג'ייסון של תחנות
function parseStations(table) {
  const cols = table.cols.map((c) => c.label || "");

  const findIdx = (keywords) =>
    cols.findIndex((l) => keywords.some((k) => l.includes(k)));

  const idxName = findIdx(["שם", "תחנה"]);
  const idxPrice = findIdx(["מחיר"]);
  const idxDate = findIdx(["תאריך", "מעודכן"]);
  const idxEstimatedPrice = findIdx(["משוער", "מחיר משוער"]);
  const idxCityCandidates = ["ישוב", "יישוב", "עיר"];
  let idxCity = findIdx(idxCityCandidates);
  if (idxCity === -1 && cols.length > 1) {
    // ברירת מחדל – העמודה השנייה בגיליון מכילה לרוב את שם היישוב
    idxCity = 1;
  }
  const idxCoords = findIdx(["coords", "Latitude"]);

  // עמודות השעות (N עד R) מזוהות לפי כותרת מדויקת, כי "שעות" מופיע בכמה מהן
  const findExact = (label) => cols.findIndex((l) => l.trim() === label);
  const idxHoursSunThu = findExact("שעות א-ה");
  const idxHoursFriday = findExact("שעות שישי וערב חג");
  const idxHoursSaturday = findExact("שעות שבת וחג");
  const idxHoursVerified = findExact("שעות אומתו");
  const idxClosedReported = findExact("דווח סגור");

  // עמודות מצב גז (L ו-M)
  const idxGasStatus = 11; // עמודה L (אינדקס 11)
  const idxGasDate = 12; // עמודה M (אינדקס 12)

  if (idxName === -1 || idxPrice === -1 || idxCoords === -1) {
    throw new Error("לא נמצאו כל העמודות הנדרשות בגיליון");
  }

  function formatDateCell(cell) {
    if (!cell) return "";
    const raw = cell.f || cell.v;

    let month, year;

    const gvizMatch =
      typeof raw === "string" && raw.match(/Date\((\d+),(\d+),(\d+)/);
    if (gvizMatch) {
      year = parseInt(gvizMatch[1]);
      month = parseInt(gvizMatch[2]) + 1; // gviz חודש 0-based
    } else if (typeof raw === "string") {
      // נסה לפרק מחרוזת תאריך סטנדרטית dd/mm/yyyy
      const parts = raw.match(/(\d{1,2})[\/\.\-](\d{1,2})[\/\.\-](\d{2,4})/);
      if (parts) {
        month = parseInt(parts[2]);
        year = parseInt(parts[3]);
      }
    }

    if (!month || !year) {
      // fallback דרך Date()
      const d = new Date(raw);
      if (!isNaN(d)) {
        month = d.getMonth() + 1;
        year = d.getFullYear();
      }
    }

    if (!month || !year) return "";

    const monthStr = String(month).padStart(2, "0");
    const yearStr = String(year).slice(2);
    return `${monthStr}.${yearStr}`;
  }

  // תאריך (עם או בלי שעה) מתא בגיליון, באלפיות שנייה. null כשהתא ריק או לא מובן.
  function parseSheetDateMs(cell) {
    if (!cell) return null;
    for (const raw of [cell.v, cell.f]) {
      if (typeof raw !== "string" || !raw) continue;
      const g = raw.match(/Date\((\d+),(\d+),(\d+)(?:,(\d+),(\d+),(\d+))?\)/);
      if (g) {
        return new Date(+g[1], +g[2], +g[3], +(g[4] || 0), +(g[5] || 0), +(g[6] || 0)).getTime();
      }
      const m = raw.match(/(\d{1,2})[\/.\-](\d{1,2})[\/.\-](\d{2,4})(?:\s+(\d{1,2}):(\d{2})(?::(\d{2}))?)?/);
      if (m) {
        const year = +m[3] < 100 ? +m[3] + 2000 : +m[3];
        return new Date(year, +m[2] - 1, +m[1], +(m[4] || 0), +(m[5] || 0), +(m[6] || 0)).getTime();
      }
    }
    return null;
  }

  const textCell = (cells, i) => {
    if (i === -1 || i >= cells.length) return "";
    const v = cells[i]?.v;
    return typeof v === "string" ? v.trim() : "";
  };
  const dateCell = (cells, i) => (i === -1 || i >= cells.length ? null : parseSheetDateMs(cells[i]));

  // פונקציה לחישוב שעות מאז עדכון מצב הגז
  function parseGasUpdateDate(cell) {
    if (!cell) return null;
    const raw = cell.f || cell.v;
    if (!raw) return null;

    let date = null;

    // נסה לפרק תאריך מ-GViz format עם שעה
    const gvizMatch = typeof raw === "string" && raw.match(/Date\((\d+),(\d+),(\d+),(\d+),(\d+),(\d+)\)/);
    if (gvizMatch) {
      const year = parseInt(gvizMatch[1]);
      const month = parseInt(gvizMatch[2]); // gviz חודש 0-based
      const day = parseInt(gvizMatch[3]);
      const hours = parseInt(gvizMatch[4]);
      const minutes = parseInt(gvizMatch[5]);
      const seconds = parseInt(gvizMatch[6]);
      date = new Date(year, month, day, hours, minutes, seconds);
    } else if (typeof raw === "string") {
      // נסה לפרק dd/mm/yyyy HH:MM:SS
      const fullMatch = raw.match(/(\d{1,2})[\/\.\-](\d{1,2})[\/\.\-](\d{2,4})\s+(\d{1,2}):(\d{1,2}):(\d{1,2})/);
      if (fullMatch) {
        const day = parseInt(fullMatch[1]);
        const month = parseInt(fullMatch[2]) - 1; // JavaScript חודש 0-based
        let year = parseInt(fullMatch[3]);
        if (year < 100) year += 2000; // המר שנה דו-ספרתית
        const hours = parseInt(fullMatch[4]);
        const minutes = parseInt(fullMatch[5]);
        const seconds = parseInt(fullMatch[6]);
        date = new Date(year, month, day, hours, minutes, seconds);
      } else {
        // נסה לפרק רק תאריך dd/mm/yyyy (ללא שעה)
        const dateMatch = raw.match(/(\d{1,2})[\/\.\-](\d{1,2})[\/\.\-](\d{2,4})/);
        if (dateMatch) {
          const day = parseInt(dateMatch[1]);
          const month = parseInt(dateMatch[2]) - 1; // JavaScript חודש 0-based
          let year = parseInt(dateMatch[3]);
          if (year < 100) year += 2000; // המר שנה דו-ספרתית
          date = new Date(year, month, day);
        }
      }
    }

    // fallback - נסה ישירות דרך Date constructor
    if (!date || isNaN(date)) {
      date = new Date(raw);
    }

    if (!date || isNaN(date)) return null;

    // חשב הפרש שעות
    const now = new Date();
    const diffMs = now - date;
    const diffHours = Math.floor(diffMs / (1000 * 60 * 60));

    return diffHours >= 0 ? diffHours : null;
  }

  return table.rows
    .map((row, idx) => {
      const cells = row.c;
      const name = cells[idxName]?.v;
      const price = cells[idxPrice]?.v;
      const city = idxCity !== -1 ? cells[idxCity]?.v : "";
      const coordsStr = cells[idxCoords]?.v;
      const date = idxDate !== -1 ? formatDateCell(cells[idxDate]) : "";
      const estimatedPrice = idxEstimatedPrice !== -1 ? cells[idxEstimatedPrice]?.v : null;

      // חילוץ נתוני מצב גז
      let gasAvailable = null;
      let gasUpdateHours = null;

      if (idxGasStatus < cells.length && idxGasDate < cells.length) {
        const gasStatusRaw = cells[idxGasStatus]?.v;
        const gasUpdateCell = cells[idxGasDate];

        // חשב שעות מאז עדכון
        gasUpdateHours = parseGasUpdateDate(gasUpdateCell);

        // רק אם העדכון בתוך 48 שעות - שמור את הנתונים
        if (gasUpdateHours !== null && gasUpdateHours <= 48) {
          // המר X/V לבוליאני
          if (gasStatusRaw === "V" || gasStatusRaw === "v") {
            gasAvailable = true;
          } else if (gasStatusRaw === "X" || gasStatusRaw === "x") {
            gasAvailable = false;
          }
        }
      }

      if (!name || !price || !coordsStr) return null;
      const [lat, lng] = coordsStr.split(/,\s*/).map(Number);
      if (isNaN(lat) || isNaN(lng)) return null;
      const rowNumber = idx + 2; // שורה בפועל בגיליון (כולל כותרת)
      const rowCode = `${rowNumber}${rowNumber * rowNumber}`; // שרשור n ו-n^2
      // דיווח חיובי (מחיר חדש, או "יש גז") שמגיע אחרי דיווח "סגורה" מבטל אותו
      const gasRaw = idxGasStatus < cells.length ? cells[idxGasStatus]?.v : null;
      const gasIsAvailableAt = gasRaw === "V" || gasRaw === "v" ? dateCell(cells, idxGasDate) : null;

      const station = {
        name, city, price, date, lat, lng, rowNumber, rowCode, estimatedPrice,
        gasAvailable, gasUpdateHours,
        hoursSunThu: textCell(cells, idxHoursSunThu),
        hoursFriday: textCell(cells, idxHoursFriday),
        hoursSaturday: textCell(cells, idxHoursSaturday),
        hoursVerifiedAt: dateCell(cells, idxHoursVerified),
        closedReportedAt: dateCell(cells, idxClosedReported),
        priceUpdatedAt: dateCell(cells, idxDate),
        gasIsAvailableAt
      };
      return validateStation(station) ? station : null;
    })
    .filter(Boolean);
}

// ניהול מטמון (Cache)
const CACHE_KEY = 'lpg_stations_data';
const CACHE_TIMESTAMP_KEY = 'lpg_stations_timestamp';
const CACHE_VALIDITY_MS = 1000 * 60 * 60 * 24; // 24 שעות

function saveStationsToCache(stations) {
  try {
    localStorage.setItem(CACHE_KEY, JSON.stringify(stations));
    localStorage.setItem(CACHE_TIMESTAMP_KEY, Date.now().toString());
    console.log('💾 Stations saved to cache');
  } catch (e) {
    console.warn('Failed to save to cache:', e);
  }
}

function getStationsFromCache() {
  try {
    const json = localStorage.getItem(CACHE_KEY);
    const timestamp = localStorage.getItem(CACHE_TIMESTAMP_KEY);

    if (!json || !timestamp) return null;

    // בדיקת תוקף (אופציונלי - כרגע נשתמש תמיד במידע ישן אם אין אינטרנט)
    // const age = Date.now() - parseInt(timestamp);
    // if (age > CACHE_VALIDITY_MS) console.log('Cache is old but using it anyway');

    return JSON.parse(json);
  } catch (e) {
    console.warn('Failed to read from cache:', e);
    return null;
  }
}
