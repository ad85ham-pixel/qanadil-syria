/**
 * قناديل الضاد – مستقبِل البيانات (Google Apps Script)
 * يستقبل من الموقع: التسجيل (register) ونتائج الدروس (result)
 * ويكتبها في جدول «طلاب قناديل الضاد».
 * النشر: Deploy > New deployment > Web app > Execute as: Me > Who has access: Anyone
 *
 * الحماية:
 *  - يقبل نوعين فقط من السجلات، ويرفض أي حقل خارج القوائم المسموحة.
 *  - يفحص كل قيمة (الاسم، الرقم، الصف، المحافظة، الاختبار، الدرجات) قبل الكتابة.
 *  - حدّ للطلبات: عام في الدقيقة، ولكل جهاز، وتسجيل واحد لكل جهاز في اليوم.
 *  - يمنع تحويل النصوص إلى معادلات في الجدول.
 *  - لا يُرجع إلا {ok:true} أو {ok:false} دون تفاصيل الخطأ.
 */
const SHEET_ID = '1hOHro8xrLoK-hWFiwk6ek-q3AZ56dUYy5AwMnCxOC00';

const TABS = {
  register: { name: 'التسجيل', head: ['التاريخ', 'رقم الجهاز', 'الاسم', 'الصف', 'المحافظة', 'رقم واتساب', 'صاحب الرقم', 'الموافقة'] },
  result:   { name: 'النتائج', head: ['التاريخ', 'رقم الجهاز', 'الاسم', 'الاختبار', 'الدرس', 'الدرجة', 'من', 'النسبة', 'التقدير'] }
};

const GRADES = ['الصف التاسع', 'الثالث الثانوي الأدبي', 'الثالث الثانوي العلمي', 'صف آخر'];
const GOVS = ['دمشق', 'ريف دمشق', 'حلب', 'حمص', 'حماة', 'اللاذقية', 'طرطوس', 'إدلب', 'درعا', 'السويداء', 'القنيطرة', 'دير الزور', 'الرقة', 'الحسكة', 'خارج سوريا'];
const OWNERS = ['ولي الأمر', 'الطالب'];
const RATES = ['ممتاز', 'جيد جدًا', 'جيد', 'مقبول', 'مشاركة'];
const QUIZ_RE = /^(9|12|12-sci)\/(qawaid|tadhawwuq|fanni)$/;
const UID_RE = /^[A-Za-z0-9-]{8,40}$/;
const NAME_RE = /^[\p{L}\p{M}\s.'\-]{2,60}$/u;
const PHONE_RE = /^\+?\d{9,15}$/;

const LIMITS = { perMinute: 60, perDevice10min: 30, maxBody: 3000 };

function doPost(e) {
  try {
    if (!e || !e.postData || !e.postData.contents || e.postData.contents.length > LIMITS.maxBody) return out_(false);
    const d = JSON.parse(e.postData.contents);
    if (!d || typeof d !== 'object' || !TABS[d.type] || !UID_RE.test(String(d.uid || ''))) return out_(false);

    const row = d.type === 'register' ? register_(d.data) : result_(d.data);
    if (!row) return out_(false);
    if (!allow_(d.uid, d.type)) return out_(false);

    const lock = LockService.getScriptLock();
    lock.waitLock(10000);
    try {
      sheet_(TABS[d.type]).appendRow([new Date(), d.uid].concat(row).map(clean_));
    } finally {
      lock.releaseLock();
    }
    return out_(true);
  } catch (err) {
    console.error(err); // يظهر في سجل التنفيذ لصاحب المشروع فقط
    return out_(false);
  }
}

function doGet() { return out_(true); }

// ===== فحص المدخلات =====
function str_(v, max) { return typeof v === 'string' ? v.trim().replace(/\s+/g, ' ').slice(0, max) : ''; }

function register_(p) {
  if (!p || typeof p !== 'object') return null;
  const name = str_(p.name, 60), phone = str_(p.phone, 20).replace(/[^+\d]/g, '');
  if (!NAME_RE.test(name) || name.split(' ').length < 2) return null;
  if (!PHONE_RE.test(phone)) return null;
  if (GRADES.indexOf(p.grade) < 0 || GOVS.indexOf(p.gov) < 0 || OWNERS.indexOf(p.owner) < 0) return null;
  if (p.consent !== true) return null;
  return [name, p.grade, p.gov, phone, p.owner, 'نعم'];
}

function result_(p) {
  if (!p || typeof p !== 'object') return null;
  const quiz = str_(p.quiz, 20), lesson = str_(p.lesson, 80), g = Number(p.g), n = Number(p.n);
  if (!QUIZ_RE.test(quiz) || !lesson) return null;
  if (!Number.isInteger(g) || !Number.isInteger(n) || n < 1 || n > 1000 || g < 0 || g > n) return null;
  if (RATES.indexOf(p.grade) < 0) return null;
  let name = str_(p.name, 60);
  if (name && !NAME_RE.test(name)) name = '';
  return [name, quiz, lesson, g, n, Math.round(g / n * 100) + '%', p.grade];
}

// ===== حدّ الطلبات =====
function allow_(uid, type) {
  const c = CacheService.getScriptCache();
  const minute = 'm' + Math.floor(Date.now() / 60000);
  const dev = 'd' + uid + Math.floor(Date.now() / 600000);
  const reg = 'r' + uid;
  if (type === 'register' && c.get(reg)) return false; // تسجيل واحد لكل جهاز يوميًا
  const m = Number(c.get(minute) || 0), dv = Number(c.get(dev) || 0);
  if (m >= LIMITS.perMinute || dv >= LIMITS.perDevice10min) return false;
  c.put(minute, String(m + 1), 120);
  c.put(dev, String(dv + 1), 900);
  if (type === 'register') c.put(reg, '1', 21600);
  return true;
}

// ===== الجدول =====
function sheet_(tab) {
  const ss = SpreadsheetApp.openById(SHEET_ID);
  let sh = ss.getSheetByName(tab.name);
  if (!sh) {
    const first = ss.getSheets()[0];
    if (tab.name === TABS.register.name && first.getRange(1, 1).getValue() === 'التاريخ') {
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
  return /^[=+\-@\t\r]/.test(v) ? "'" + v : v;
}

function out_(ok) {
  return ContentService.createTextOutput(JSON.stringify({ ok: ok })).setMimeType(ContentService.MimeType.JSON);
}

// ===== نسخ احتياطي (اختياري) =====
// شغّل setupBackup مرة واحدة من المحرر لتفعيل نسخة أسبوعية من الجدول في Drive.
function backup() {
  const f = DriveApp.getFileById(SHEET_ID);
  const stamp = Utilities.formatDate(new Date(), 'Asia/Damascus', 'yyyy-MM-dd');
  f.makeCopy('نسخة احتياطية – طلاب قناديل الضاد – ' + stamp);
}
function setupBackup() {
  ScriptApp.getProjectTriggers().filter(t => t.getHandlerFunction() === 'backup').forEach(t => ScriptApp.deleteTrigger(t));
  ScriptApp.newTrigger('backup').timeBased().everyWeeks(1).onWeekDay(ScriptApp.WeekDay.FRIDAY).atHour(3).create();
}
