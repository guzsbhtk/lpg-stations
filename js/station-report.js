// שורת הסטטוס של התחנה (פתוח / סגור / דווח סגור) וגיליון הדיווח "אני בתחנה".
// הדיווח עצמו נשלח בטופס Google: כל שורה בגיליון נפתחת בטופס קצר שכבר מולא מראש.

const STATUS_CLASS = {
  unknown: 'status-unknown',
  open: 'status-open',
  closingSoon: 'status-soon',
  closed: 'status-closed',
  reportedClosed: 'status-reported'
};

const HOURS_ROWS = [
  { key: 'sunThu', label: 'א׳-ה׳', kind: 'weekday' },
  { key: 'friday', label: 'שישי וערב חג', kind: 'friday' },
  { key: 'saturday', label: 'שבת וחג', kind: 'saturday' }
];

function reportEl(tag, className, text) {
  const node = document.createElement(tag);
  if (className) node.className = className;
  if (text !== undefined && text !== null) node.textContent = text;
  return node;
}

function stationRowCodeToday(st) {
  return `${st.rowCode}${CONFIG.SECURITY.DAY_SUFFIX_PREFIX}${new Date().getDate() * CONFIG.SECURITY.DAY_SUFFIX_MULTIPLIER}`;
}

function stationShowsEstimatedPrice(st) {
  const isCurrentMonth = st.date && isUpdatedThisMonth(st.date);
  return !isCurrentMonth && !!st.estimatedPrice && typeof st.estimatedPrice === 'number';
}

// מי שנמצא עד קילומטר מהתחנה יכול לדווח עליה
function canReportOnStation(st) {
  return !!st.rowCode && st.distance !== undefined && st.distance <= CONFIG.UPDATE_DISTANCE_THRESHOLD;
}

function hoursVerifiedLabel(st) {
  if (!st.hoursVerifiedAt) return 'לא אומת בתחנה';
  const d = new Date(st.hoursVerifiedAt);
  return `אומת ${String(d.getMonth() + 1).padStart(2, '0')}.${String(d.getFullYear()).slice(2)}`;
}

// טבלת השעות המלאה, עם הדגשה של השורה שחלה היום
function buildHoursTable(st) {
  const hours = OpeningHours.parse(OpeningHours.stationHours(st));
  const todayKind = OpeningHours.kindOf(new Date());
  const table = reportEl('table', 'hours-table');
  HOURS_ROWS.forEach((row) => {
    const tr = reportEl('tr', row.kind === todayKind ? 'today' : '');
    tr.appendChild(reportEl('th', '', row.label));
    tr.appendChild(reportEl('td', '', OpeningHours.displayText(hours[row.key])));
    table.appendChild(tr);
  });
  return table;
}

// שורת הסטטוס בכרטיס. לחיצה פותחת את השעות המלאות מתחתיה.
function buildStationStatus(st) {
  const status = OpeningHours.stationStatus(st);
  const hours = OpeningHours.parse(OpeningHours.stationHours(st));
  const wrap = reportEl('div', 'station-status-wrap');

  const button = reportEl('button', `station-status ${STATUS_CLASS[status.state]}`);
  button.type = 'button';
  button.setAttribute('aria-expanded', 'false');
  button.appendChild(reportEl('span', 'status-dot'));
  button.appendChild(reportEl('span', 'status-label', status.label));
  if (status.note) button.appendChild(reportEl('span', 'status-note', ` · ${status.note}`));
  button.appendChild(reportEl('span', 'status-chevron', '▾'));

  const panel = reportEl('div', 'station-hours');
  panel.hidden = true;
  if (OpeningHours.hasAny(hours)) {
    panel.appendChild(buildHoursTable(st));
    panel.appendChild(reportEl('p', 'hours-note', `${hoursVerifiedLabel(st)} · השעות הן של עמדת הגפ"מ, לא של התחנה כולה.`));
  } else {
    panel.appendChild(reportEl('p', 'hours-note', 'אין לנו עדיין שעות לתחנה הזאת. מי שנמצא בתחנה יכול להוסיף אותן דרך "אני בתחנה".'));
  }

  button.addEventListener('click', () => {
    panel.hidden = !panel.hidden;
    button.setAttribute('aria-expanded', String(!panel.hidden));
  });

  wrap.appendChild(button);
  wrap.appendChild(panel);
  return { element: wrap, status };
}

// שורת הסטטוס כ-HTML, לבועה של המפה
function stationStatusHTML(st) {
  const status = OpeningHours.stationStatus(st);
  const note = status.note ? ` · ${escapeHTML(status.note)}` : '';
  return `<p class="station-status ${STATUS_CLASS[status.state]}"><span class="status-dot"></span>${escapeHTML(status.label)}${note}</p>`;
}

// ---------------------------------------------------------------- גיליון הדיווח

let reportSheetReturnFocus = null;

function closeReportSheet() {
  const overlay = document.getElementById('report-overlay');
  if (!overlay) return;
  overlay.remove();
  document.body.classList.remove('report-open');
  document.removeEventListener('keydown', reportSheetKeyHandler);
  if (reportSheetReturnFocus && document.body.contains(reportSheetReturnFocus)) reportSheetReturnFocus.focus();
  reportSheetReturnFocus = null;
}

function reportSheetKeyHandler(e) {
  if (e.key === 'Escape') closeReportSheet();
}

function reportSection(title, tag, highlight) {
  const section = reportEl('section', `report-section${highlight ? ' report-highlight' : ''}`);
  const head = reportEl('div', 'report-section-head');
  head.appendChild(reportEl('h3', '', title));
  if (tag) head.appendChild(reportEl('span', 'report-tag', tag));
  section.appendChild(head);
  return section;
}

function formLink(className, text) {
  const a = reportEl('a', className, text);
  a.target = '_blank';
  a.rel = 'noopener noreferrer';
  return a;
}

function buildPriceSection(st) {
  const estimated = stationShowsEstimatedPrice(st);
  const initial = Number(estimated ? st.estimatedPrice : st.price);
  const initialText = isFinite(initial) && initial > 0 ? initial.toFixed(2) : '';
  const tag = estimated ? 'משוער, עוד לא אושר החודש' : (st.date ? `עודכן ${st.date}` : '');
  const section = reportSection('מחיר לליטר', tag, estimated);

  const row = reportEl('div', 'price-stepper');
  const minus = reportEl('button', 'step', '−');
  minus.type = 'button';
  minus.setAttribute('aria-label', 'אגורה פחות');
  const plus = reportEl('button', 'step', '+');
  plus.type = 'button';
  plus.setAttribute('aria-label', 'אגורה יותר');
  const input = reportEl('input', 'price-input');
  input.type = 'number';
  input.inputMode = 'decimal';
  input.step = '0.01';
  input.min = '0.01';
  input.max = '20';
  input.value = initialText;
  input.setAttribute('aria-label', 'מחיר לליטר בשקלים');
  const shekel = reportEl('span', 'price-shekel', '₪');
  row.appendChild(minus);
  row.appendChild(shekel);
  row.appendChild(input);
  row.appendChild(plus);
  section.appendChild(row);

  const link = formLink('report-primary', '');
  section.appendChild(link);

  function refresh() {
    const price = parseFloat(input.value);
    const valid = isFinite(price) && price > 0 && price <= 20;
    if (!valid) {
      link.textContent = 'הזן מחיר';
      link.removeAttribute('href');
      link.setAttribute('aria-disabled', 'true');
      return;
    }
    const text = price.toFixed(2);
    link.textContent = initialText && text === initialText ? `אשר ₪${text}` : `עדכן ל-₪${text}`;
    link.href = `${CONFIG.URLS.UPDATE_FORM_BASE}${stationRowCodeToday(st)}&entry.${CONFIG.FORM_ENTRIES.PRICE}=${text}`;
    link.removeAttribute('aria-disabled');
  }

  function nudge(delta) {
    const current = parseFloat(input.value);
    const base = isFinite(current) ? current : (isFinite(initial) ? initial : 0);
    const next = Math.round((base + delta) * 100) / 100;
    if (next <= 0 || next > 20) return;
    input.value = next.toFixed(2);
    refresh();
  }

  minus.addEventListener('click', () => nudge(-0.01));
  plus.addEventListener('click', () => nudge(0.01));
  input.addEventListener('input', refresh);
  refresh();
  return section;
}

function buildGasSection(st) {
  const section = reportSection('גז', '', false);
  const row = reportEl('div', 'report-row');
  const base = `${CONFIG.URLS.GAS_STATUS_FORM_BASE}${stationRowCodeToday(st)}&entry.${CONFIG.FORM_ENTRIES.GAS_STATUS}=`;
  const yes = formLink('report-choice gas-yes', '✓ יש גז');
  yes.href = `${base}V`;
  const no = formLink('report-choice gas-no', '✗ אין גז');
  no.href = `${base}X`;
  row.appendChild(yes);
  row.appendChild(no);
  section.appendChild(row);
  return section;
}

// "התחנה סגורה עכשיו", ועל תחנה שכבר דווחה סגורה: "התחנה פתוחה עכשיו".
// אותו טופס כמו תיקון השעות, עם סוג הדיווח ממולא מראש.
function buildClosedSection(st) {
  const status = OpeningHours.stationStatus(st);
  const reportedClosed = status.state === 'reportedClosed';
  const section = reportSection('התחנה', reportedClosed ? status.label : '', false);
  const type = reportedClosed ? 'פתוחה עכשיו' : 'סגורה עכשיו';
  const link = formLink(reportedClosed ? 'report-secondary' : 'report-secondary report-closed', `התחנה ${type}`);
  link.href = `${CONFIG.URLS.HOURS_FORM_BASE}${stationRowCodeToday(st)}&entry.${CONFIG.FORM_ENTRIES.REPORT_TYPE}=${encodeURIComponent(type)}`;
  section.appendChild(link);
  section.appendChild(reportEl('p', 'report-tag report-note', reportedClosed
    ? 'אחרי השליחה ההודעה "דווח סגור" יורדת מהתחנה.'
    : 'כולם יראו "דווח סגור" על התחנה עד הפתיחה הבאה, לכל היותר יממה.'));
  return section;
}

// טיוטה של שורה אחת בעורך השעות, מתוך מה שכתוב היום בגיליון
function hoursDraft(raw) {
  const parsed = OpeningHours.parseDay(raw);
  const draft = { mode: 'unknown', from: '06:00', to: '22:00', kept: null };
  if (parsed.type === 'allDay') draft.mode = 'allDay';
  else if (parsed.type === 'closed') draft.mode = 'closed';
  else if (parsed.type === 'ranges' && parsed.ranges.length === 1) {
    draft.mode = 'hours';
    draft.from = OpeningHours.formatMinutes(parsed.ranges[0].start);
    draft.to = OpeningHours.formatMinutes(parsed.ranges[0].end);
  } else if (parsed.type !== 'unknown') {
    // שתי משמרות או "מוצ"ש": העורך לא יודע להציג, אז לא נוגעים אלא אם המשתמש בוחר אחרת
    draft.kept = OpeningHours.displayText(parsed);
  }
  return draft;
}

function draftValue(draft) {
  if (draft.mode === 'allDay') return '24 שעות';
  if (draft.mode === 'closed') return 'סגור';
  if (draft.mode === 'hours') return `${draft.from}-${draft.to}`;
  return '';
}

function buildHoursSection(st) {
  const hours = OpeningHours.parse(OpeningHours.stationHours(st));
  const hasAny = OpeningHours.hasAny(hours);
  const section = reportSection('שעות פתיחה', hasAny ? hoursVerifiedLabel(st) : '', !hasAny);

  const view = reportEl('div', 'hours-view');
  if (hasAny) view.appendChild(buildHoursTable(st));
  else view.appendChild(reportEl('p', 'report-text', 'אין לנו עדיין שעות לתחנה הזאת. אתה כאן, אז אתה יודע.'));
  const editButton = reportEl('button', 'report-secondary', hasAny ? 'תקן שעות' : 'הוסף שעות');
  editButton.type = 'button';
  view.appendChild(editButton);
  section.appendChild(view);

  const editor = reportEl('div', 'hours-editor');
  editor.hidden = true;
  editor.appendChild(reportEl('p', 'report-tag', 'השעות של עמדת הגפ"מ, לא של התחנה כולה'));

  const drafts = [hoursDraft(st.hoursSunThu), hoursDraft(st.hoursFriday), hoursDraft(st.hoursSaturday)];
  const modes = [['hours', 'שעות'], ['allDay', '24 שעות'], ['closed', 'סגור'], ['unknown', 'לא יודע']];
  const error = reportEl('p', 'report-error');
  error.setAttribute('role', 'alert');
  const send = formLink('report-primary', 'המשך לשליחה');

  function refreshLink() {
    error.textContent = '';
    const bad = drafts.some((d) => d.mode === 'hours' && (!d.from || !d.to || d.from === d.to));
    const values = drafts.map(draftValue);
    const empty = values.every((v) => !v);
    if (bad || empty) {
      send.removeAttribute('href');
      send.setAttribute('aria-disabled', 'true');
      if (bad) error.textContent = 'שעת הפתיחה ושעת הסגירה זהות או חסרות.';
      return;
    }
    const e = CONFIG.FORM_ENTRIES;
    const params = [[e.HOURS_SUN_THU, values[0]], [e.HOURS_FRIDAY, values[1]], [e.HOURS_SATURDAY, values[2]]]
      .filter((pair) => pair[1])
      .map((pair) => `&entry.${pair[0]}=${encodeURIComponent(pair[1])}`)
      .join('');
    send.href = `${CONFIG.URLS.HOURS_FORM_BASE}${stationRowCodeToday(st)}${params}`;
    send.removeAttribute('aria-disabled');
  }

  HOURS_ROWS.forEach((row, i) => {
    const draft = drafts[i];
    const group = reportEl('fieldset', 'hours-day');
    group.appendChild(reportEl('legend', '', row.label));

    const chips = reportEl('div', 'hours-modes');
    const times = reportEl('div', 'hours-times');
    const kept = reportEl('p', 'report-tag', draft.kept ? `כרגע: ${draft.kept}. לא ישתנה.` : '');

    const from = reportEl('input');
    from.type = 'time';
    from.step = '900';
    from.value = draft.from;
    from.setAttribute('aria-label', `${row.label}: שעת פתיחה`);
    const to = reportEl('input');
    to.type = 'time';
    to.step = '900';
    to.value = draft.to;
    to.setAttribute('aria-label', `${row.label}: שעת סגירה`);
    times.appendChild(reportEl('span', '', 'מ-'));
    times.appendChild(from);
    times.appendChild(reportEl('span', '', 'עד'));
    times.appendChild(to);
    from.addEventListener('input', () => { draft.from = from.value; refreshLink(); });
    to.addEventListener('input', () => { draft.to = to.value; refreshLink(); });

    function showMode() {
      times.hidden = draft.mode !== 'hours';
      kept.hidden = !(draft.mode === 'unknown' && draft.kept);
      chips.querySelectorAll('button').forEach((b) => {
        const on = b.dataset.mode === draft.mode;
        b.classList.toggle('selected', on);
        b.setAttribute('aria-pressed', String(on));
      });
    }

    modes.forEach(([mode, text]) => {
      const chip = reportEl('button', 'hours-mode', text);
      chip.type = 'button';
      chip.dataset.mode = mode;
      chip.addEventListener('click', () => { draft.mode = mode; showMode(); refreshLink(); });
      chips.appendChild(chip);
    });

    group.appendChild(chips);
    group.appendChild(times);
    group.appendChild(kept);
    editor.appendChild(group);
    showMode();
  });

  editor.appendChild(error);
  const actions = reportEl('div', 'report-row');
  const back = reportEl('button', 'report-secondary', 'חזרה');
  back.type = 'button';
  actions.appendChild(back);
  actions.appendChild(send);
  editor.appendChild(actions);
  editor.appendChild(reportEl('p', 'report-tag', hasAny
    ? 'שינוי של שעות קיימות ייכנס אחרי אישור. שעות חדשות נכנסות מיד.'
    : 'השעות ייכנסו מיד אחרי השליחה.'));
  section.appendChild(editor);

  editButton.addEventListener('click', () => { view.hidden = true; editor.hidden = false; refreshLink(); });
  back.addEventListener('click', () => { editor.hidden = true; view.hidden = false; });
  refreshLink();
  return section;
}

function openReportSheet(st, opener) {
  closeReportSheet();
  reportSheetReturnFocus = opener || document.activeElement;

  const overlay = reportEl('div', 'report-overlay');
  overlay.id = 'report-overlay';
  const sheet = reportEl('div', 'report-sheet');
  sheet.setAttribute('role', 'dialog');
  sheet.setAttribute('aria-modal', 'true');
  sheet.setAttribute('aria-labelledby', 'report-title');

  const head = reportEl('div', 'report-head');
  const title = reportEl('h2', '', st.city ? `${st.name} ${st.city}` : st.name);
  title.id = 'report-title';
  const close = reportEl('button', 'report-close', '✖');
  close.type = 'button';
  close.setAttribute('aria-label', 'סגור');
  close.addEventListener('click', closeReportSheet);
  head.appendChild(title);
  head.appendChild(close);
  sheet.appendChild(head);
  sheet.appendChild(reportEl('p', 'report-sub', 'מה המצב בתחנה עכשיו? כל שורה נפתחת בטופס קצר שכבר מולא, ונשאר רק לשלוח.'));

  const hours = OpeningHours.parse(OpeningHours.stationHours(st));
  const hoursFirst = !OpeningHours.hasAny(hours);
  if (hoursFirst) sheet.appendChild(buildHoursSection(st));
  sheet.appendChild(buildPriceSection(st));
  sheet.appendChild(buildGasSection(st));
  sheet.appendChild(buildClosedSection(st));
  if (!hoursFirst) sheet.appendChild(buildHoursSection(st));

  overlay.appendChild(sheet);
  overlay.addEventListener('click', (e) => { if (e.target === overlay) closeReportSheet(); });
  document.body.appendChild(overlay);
  document.body.classList.add('report-open');
  document.addEventListener('keydown', reportSheetKeyHandler);
  close.focus();
}

// הכפתור היחיד שמופיע בכרטיס למי שנמצא בתחנה
function buildReportButton(st) {
  const button = reportEl('button', 'report-open-btn', 'אני בתחנה · דווח מה המצב');
  button.type = 'button';
  button.addEventListener('click', () => openReportSheet(st, button));
  return button;
}
