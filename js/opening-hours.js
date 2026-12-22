// שעות הפתיחה של עמדת הגפ"מ ומצב "פתוח / סגור / דווח סגור".
// אותה לוגיקה בדיוק כמו באפליקציה (lib/utils/opening_hours.dart). שינוי כאן צריך להיעשות גם שם.
//
// כל השעות הן שעון ישראל, ומניחים ששעון המכשיר הוא שעון ישראל.
// הפורמט בגיליון (עמודות N עד P): "06:00-22:00", "06:00-13:00, 16:00-22:00",
// "24 שעות", "סגור", "מוצש-23:00" (רק בשבת), או תא ריק כשלא ידוע.

const OpeningHours = (() => {
  // ראש השנה (יומיים), סוכות, שמיני עצרת, פסח, שביעי של פסח ושבועות. מהלוח העברי, עד 2035.
  const HOLIDAYS = new Set([
    20260402, 20260408, 20260522, 20260912, 20260913, 20260926, 20261003,
    20270422, 20270428, 20270611, 20271002, 20271003, 20271016, 20271023,
    20280411, 20280417, 20280531, 20280921, 20280922, 20281005, 20281012,
    20290331, 20290406, 20290520, 20290910, 20290911, 20290924, 20291001,
    20300418, 20300424, 20300607, 20300928, 20300929, 20301012, 20301019,
    20310408, 20310414, 20310528, 20310918, 20310919, 20311002, 20311009,
    20320327, 20320402, 20320516, 20320906, 20320907, 20320920, 20320927,
    20330414, 20330420, 20330603, 20330924, 20330925, 20331008, 20331015,
    20340404, 20340410, 20340524, 20340914, 20340915, 20340928, 20341005,
    20350424, 20350430, 20350613, 20351004, 20351005, 20351018, 20351025
  ]);
  const YOM_KIPPUR = new Set([
    20260921, 20271011, 20280930, 20290919, 20301007,
    20310927, 20320915, 20331003, 20340923, 20351013
  ]);

  const key = (d) => d.getFullYear() * 10000 + (d.getMonth() + 1) * 100 + d.getDate();
  const dayOf = (d, add = 0) => new Date(d.getFullYear(), d.getMonth(), d.getDate() + add);
  const at = (day, minutes) => new Date(day.getFullYear(), day.getMonth(), day.getDate(), 0, minutes);
  const pad = (n) => String(n).padStart(2, '0');
  const formatMinutes = (minutes) => {
    const m = minutes % 1440;
    return `${pad(Math.floor(m / 60))}:${pad(m % 60)}`;
  };

  // ערב חג מתנהג כמו שישי, חג כמו שבת, יום כיפור סגור לכולם
  function kindOf(d) {
    if (YOM_KIPPUR.has(key(d))) return 'yomKippur';
    if (HOLIDAYS.has(key(d)) || d.getDay() === 6) return 'saturday';
    const tomorrow = dayOf(d, 1);
    if (d.getDay() === 5 || HOLIDAYS.has(key(tomorrow)) || YOM_KIPPUR.has(key(tomorrow))) return 'friday';
    return 'weekday';
  }

  function lastSunday(year, monthIndex) {
    const last = new Date(year, monthIndex + 1, 0);
    return new Date(year, monthIndex, last.getDate() - last.getDay());
  }

  // שעון קיץ: מיום שישי שלפני יום ראשון האחרון של מרץ, עד יום ראשון האחרון של אוקטובר
  function isDst(d) {
    const day = dayOf(d);
    const sunday = lastSunday(d.getFullYear(), 2);
    const start = new Date(sunday.getFullYear(), sunday.getMonth(), sunday.getDate() - 2);
    const end = lastSunday(d.getFullYear(), 9);
    return day >= start && day < end;
  }

  // צאת השבת בשעון חורף לפי חודש, בדקות מחצות, בדיוק של רבע שעה
  const SHABBAT_END = [1065, 1095, 1110, 1125, 1155, 1170, 1170, 1140, 1095, 1065, 1050, 1050];
  const shabbatEndMinutes = (d) => SHABBAT_END[d.getMonth()] + (isDst(d) ? 60 : 0);

  function clock(h, m) {
    const hh = Number(h), mm = Number(m);
    if (!(hh >= 0 && hh <= 23) || !(mm >= 0 && mm <= 59)) return null;
    return hh * 60 + mm;
  }

  const UNKNOWN = { type: 'unknown' };
  const CLOSED = { type: 'closed' };
  const ALL_DAY = { type: 'allDay' };

  // טקסט שלא מתאים לפורמט נחשב "לא ידוע", כדי שתא משובש לא יציג שעות שגויות
  function parseDay(raw) {
    const s = String(raw === null || raw === undefined ? '' : raw)
      .replace(/[\u2013\u2014\u05BE\u2212]/g, '-')
      .replace(/[\u200E\u200F\u202A-\u202E]/g, '')
      .replace(/\s+/g, ' ').trim();
    if (!s) return UNKNOWN;
    if (s === 'סגור') return CLOSED;
    if (s === '24 שעות' || s === '24' || s === '24/7') return ALL_DAY;

    const shabbat = /^מוצ["״']?ש ?- ?(\d{1,2}):(\d{2})$/.exec(s);
    if (shabbat) {
      const until = clock(shabbat[1], shabbat[2]);
      return until === null ? UNKNOWN : { type: 'afterShabbat', until };
    }

    const ranges = [];
    for (const part of s.split(',')) {
      const m = /^(\d{1,2}):(\d{2}) ?- ?(\d{1,2}):(\d{2})$/.exec(part.trim());
      if (!m) return UNKNOWN;
      const start = clock(m[1], m[2]);
      const rawEnd = m[3] === '24' && m[4] === '00' ? 0 : clock(m[3], m[4]);
      if (start === null || rawEnd === null || start === rawEnd) return UNKNOWN;
      ranges.push({ start, end: rawEnd > start ? rawEnd : rawEnd + 1440 });
    }
    ranges.sort((a, b) => a.start - b.start);
    return { type: 'ranges', ranges };
  }

  const isKnown = (day) => day.type !== 'unknown';

  function rangesOn(day, date) {
    switch (day.type) {
      case 'allDay': return [{ start: 0, end: 1440 }];
      case 'ranges': return day.ranges;
      case 'afterShabbat': {
        const start = shabbatEndMinutes(date);
        return [{ start, end: day.until > start ? day.until : day.until + 1440 }];
      }
      default: return [];
    }
  }

  function displayText(day) {
    switch (day.type) {
      case 'unknown': return 'לא ידוע';
      case 'closed': return 'סגור';
      case 'allDay': return '24 שעות';
      case 'afterShabbat': return `מצאת השבת עד ${formatMinutes(day.until)}`;
      default: return day.ranges.map((r) => `${formatMinutes(r.start)}-${formatMinutes(r.end)}`).join(', ');
    }
  }

  // hours: { sunThu, friday, saturday, verifiedAt } (טקסט גולמי מהגיליון; verifiedAt באלפיות שנייה או null)
  function parse(hours) {
    const h = hours || {};
    return {
      sunThu: parseDay(h.sunThu),
      friday: parseDay(h.friday),
      saturday: parseDay(h.saturday),
      verifiedAt: h.verifiedAt || null
    };
  }

  const hasAny = (h) => isKnown(h.sunThu) || isKnown(h.friday) || isKnown(h.saturday);

  function forDate(h, date) {
    switch (kindOf(date)) {
      case 'yomKippur': return CLOSED;
      case 'saturday': return h.saturday;
      case 'friday': return h.friday;
      default: return h.sunThu;
    }
  }

  // הטווח שפתוח ברגע t, כולל משמרת של אתמול שנמשכת אחרי חצות
  function openRangeAt(h, t) {
    const today = dayOf(t);
    const minutes = t.getHours() * 60 + t.getMinutes();
    const yesterday = dayOf(t, -1);
    for (const r of rangesOn(forDate(h, yesterday), yesterday)) {
      if (r.end > 1440 && minutes < r.end - 1440) return { day: yesterday, range: r };
    }
    for (const r of rangesOn(forDate(h, today), today)) {
      if (r.start <= minutes && minutes < r.end) return { day: today, range: r };
    }
    return null;
  }

  // טווח שנגמר בדיוק בחצות ממשיך אם למחרת פותחים מ-00:00. null = 24 שעות או לא ידוע.
  function closeTime(h, day, range) {
    let currentDay = day;
    let end = range.end;
    for (let i = 0; i < 8; i++) {
      if (end !== 1440) return at(currentDay, end);
      const next = dayOf(currentDay, 1);
      const nextHours = forDate(h, next);
      if (!isKnown(nextHours)) return null;
      const nextRanges = rangesOn(nextHours, next);
      if (nextRanges.length === 0 || nextRanges[0].start !== 0) return at(next, 0);
      currentDay = next;
      end = nextRanges[0].end;
    }
    return null;
  }

  const endsAtMidnight = (h, day) => rangesOn(forDate(h, day), day).some((r) => r.end >= 1440);

  // הפתיחה הבאה אחרי from. null כשאין (24 שעות) או כשנתקלים ביום שהשעות שלו לא ידועות.
  function nextOpeningAfter(h, from) {
    for (let i = 0; i < 8; i++) {
      const day = dayOf(from, i);
      const hours = forDate(h, day);
      if (!isKnown(hours)) return null;
      for (const r of rangesOn(hours, day)) {
        const start = at(day, r.start);
        if (start <= from) continue;
        // 00:00 אחרי יום שנגמר בחצות הוא המשך, לא פתיחה
        if (r.start === 0 && endsAtMidnight(h, dayOf(day, -1))) continue;
        return start;
      }
    }
    return null;
  }

  // דיווח "סגורה עכשיו" מחזיק עד הפתיחה הבאה; בלי שעות או ב-24 שעות, עד 06:00 שאחרי;
  // לא יותר מ-24 שעות; דיווח חיובי מאוחר יותר מבטל. מחזיר null כשלא בתוקף.
  function closedReportExpiry(h, reportedAt, now, positiveReports) {
    if (!reportedAt) return null;
    const reported = new Date(reportedAt);
    if (reported.getTime() > now.getTime() + 5 * 60000) return null;
    for (const p of positiveReports || []) {
      if (p && p > reported.getTime()) return null;
    }
    const cap = new Date(reported.getTime() + 24 * 3600000);
    let until = nextOpeningAfter(h, reported);
    let fromSchedule = until !== null && until < cap;
    if (until === null) {
      until = new Date(reported.getFullYear(), reported.getMonth(), reported.getDate(), 6);
      if (until <= reported) until = new Date(reported.getFullYear(), reported.getMonth(), reported.getDate() + 1, 6);
    }
    if (until > cap) { until = cap; fromSchedule = false; }
    if (now >= until) return null;
    return { until, fromSchedule };
  }

  const DAY_NAMES = ['ראשון', 'שני', 'שלישי', 'רביעי', 'חמישי', 'שישי', 'שבת'];

  function when(t, now) {
    const midnight = t.getHours() === 0 && t.getMinutes() === 0;
    const clockText = midnight ? 'בחצות' : `ב-${pad(t.getHours())}:${pad(t.getMinutes())}`;
    const dayDiff = Math.round((dayOf(t) - dayOf(now)) / 86400000);
    if (dayDiff === 0) return clockText;
    if (dayDiff === 1) return `מחר ${clockText}`;
    if (dayDiff === -1) return `אתמול ${clockText}`;
    return `ביום ${DAY_NAMES[t.getDay()]} ${clockText}`;
  }

  const clockOf = (t) => (t.getHours() === 0 && t.getMinutes() === 0 ? 'חצות' : `${pad(t.getHours())}:${pad(t.getMinutes())}`);

  function label(status) {
    switch (status.state) {
      case 'unknown': return 'שעות פתיחה לא ידועות';
      case 'open': return status.closesAt ? `פתוח · עד ${clockOf(status.closesAt)}` : 'פתוח 24 שעות';
      case 'closingSoon': return `נסגר בקרוב · ב-${clockOf(status.closesAt)}`;
      case 'closed': return status.opensAt ? `סגור · נפתח ${when(status.opensAt, status.now)}` : 'סגור עכשיו';
      default: {
        const reported = `דווח סגור ${when(status.reportedAt, status.now)}`;
        return status.opensAt ? `${reported} · אמור להיפתח ${when(status.opensAt, status.now)}` : reported;
      }
    }
  }

  // h: תוצאה של parse. options: { closedReportedAt, positiveReports } באלפיות שנייה.
  function statusAt(h, now, options) {
    const o = options || {};
    const unverified = !h.verifiedAt;
    const expected = closedReportExpiry(h, o.closedReportedAt, now, o.positiveReports);
    let status;
    if (expected) {
      status = {
        state: 'reportedClosed', now,
        reportedAt: new Date(o.closedReportedAt),
        opensAt: expected.fromSchedule ? expected.until : null,
        closesAt: null, unverified: false
      };
    } else {
      const open = openRangeAt(h, now);
      if (open) {
        const closesAt = closeTime(h, open.day, open.range);
        const soon = closesAt !== null && closesAt - now <= 60 * 60000;
        status = { state: soon ? 'closingSoon' : 'open', now, closesAt, opensAt: null, reportedAt: null, unverified };
      } else if (!isKnown(forDate(h, dayOf(now)))) {
        status = { state: 'unknown', now, closesAt: null, opensAt: null, reportedAt: null, unverified: false };
      } else {
        status = { state: 'closed', now, opensAt: nextOpeningAfter(h, now), closesAt: null, reportedAt: null, unverified };
      }
    }
    status.label = label(status);
    status.note = status.unverified && status.state !== 'unknown' ? 'לא אומת בתחנה' : null;
    status.isClosed = status.state === 'closed' || status.state === 'reportedClosed';
    return status;
  }

  // האם לפי השעות התחנה אמורה להיות פתוחה עכשיו, ועד מתי
  function scheduledOpenAt(h, now) {
    const open = openRangeAt(h, now);
    if (!open) return { open: false, closesAt: null };
    return { open: true, closesAt: closeTime(h, open.day, open.range) };
  }

  // מצב התחנה כפי שהיא שמורה באתר (ראה parseStations)
  function stationStatus(st, now) {
    return statusAt(parse(stationHours(st)), now || new Date(), {
      closedReportedAt: st.closedReportedAt,
      positiveReports: [st.gasIsAvailableAt, st.priceUpdatedAt]
    });
  }

  const stationHours = (st) => ({
    sunThu: st.hoursSunThu, friday: st.hoursFriday, saturday: st.hoursSaturday, verifiedAt: st.hoursVerifiedAt
  });

  return {
    kindOf, isDst, shabbatEndMinutes, parseDay, parse, hasAny, displayText, formatMinutes,
    statusAt, scheduledOpenAt, nextOpeningAfter, stationStatus, stationHours
  };
})();

// מאפשר להריץ את הבדיקות ב-Node
if (typeof module !== 'undefined') {
  module.exports = OpeningHours;
}
