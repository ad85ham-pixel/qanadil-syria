/**
 * قناديل الضاد – مستقبِل البيانات (Google Apps Script)
 * يستقبل من الموقع: التسجيل (register) ونتائج الدروس (result)
 * ويكتبها في جدول «طلاب قناديل الضاد».
 * النشر: Deploy > New deployment > Web app > Execute as: Me > Who has access: Anyone
 */
const SHEET_ID = '1hOHro8xrLoK-hWFiwk6ek-q3AZ56dUYy5AwMnCxOC00';

const TABS = {
  register: { name: 'التسجيل', head: ['التاريخ', 'رقم الجهاز', 'الاسم', 'الصف', 'المحافظة', 'رقم واتساب', 'صاحب الرقم', 'الموافقة'] },
  result:   { name: 'النتائج', head: ['التاريخ', 'رقم الجهاز', 'الاسم', 'الاختبار', 'الدرس', 'الدرجة', 'من', 'النسبة', 'التقدير'] }
};

function doPost(e) {
  const lock = LockService.getScriptLock();
  lock.waitLock(10000);
  try {
    const d = JSON.parse(e.postData.contents);
    const tab = TABS[d.type];
    if (!tab) return out_({ ok: false });
    const sh = sheet_(tab);
    const p = d.data || {};
    const row = d.type === 'register'
      ? [new Date(), d.uid, p.name, p.grade, p.gov, p.phone, p.owner, p.consent ? 'نعم' : 'لا']
      : [new Date(), d.uid, p.name, p.quiz, p.lesson, +p.g || 0, +p.n || 0, p.n ? Math.round(p.g / p.n * 100) + '%' : '', p.grade];
    sh.appendRow(row.map(clean_));
    return out_({ ok: true });
  } finally {
    lock.releaseLock();
  }
}

function doGet() { return out_({ ok: true, service: 'qanadil' }); }

function sheet_(tab) {
  const ss = SpreadsheetApp.openById(SHEET_ID);
  let sh = ss.getSheetByName(tab.name);
  if (!sh) {
    const first = ss.getSheets()[0];
    if (tab.name === TABS.register.name && first.getRange(1, 1).getValue() === 'التاريخ' && !ss.getSheetByName(TABS.register.name)) {
      sh = first.setName(tab.name);
    } else {
      sh = ss.insertSheet(tab.name);
      sh.appendRow(tab.head);
    }
    sh.setFrozenRows(1);
    sh.setRightToLeft(true);
    sh.getRange(1, 1, 1, tab.head.length).setFontWeight('bold').setBackground('#0e1b2e').setFontColor('#f5d27a');
  }
  return sh;
}

// نصوص قصيرة فقط، ومنع تحويلها إلى معادلات
function clean_(v) {
  if (typeof v !== 'string') return v == null ? '' : v;
  v = v.slice(0, 120);
  return /^[=+\-@]/.test(v) ? "'" + v : v;
}

function out_(o) {
  return ContentService.createTextOutput(JSON.stringify(o)).setMimeType(ContentService.MimeType.JSON);
}
