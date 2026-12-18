/* قناديل الضاد – نواة المنصة
 * ملف مركزي تستدعيه كل الصفحات. فيه:
 *  1) QD.catalog : فهرس الصفوف والاختبارات والمذكرات (مصدر واحد للمحتوى).
 *  2) QD.uid     : معرّف مجهول ثابت للجهاز، يُربط لاحقًا بحساب الطالب عند إطلاق الاشتراكات.
 *  3) QD.track() : تسجيل الأحداث بأسماء ثابتة. يُرسلها اليوم إلى GoatCounter (بلا بيانات شخصية)،
 *                  وعند تفعيل خادم المنصة يكفي ضبط QD.endpoint لتُرسل إليه أيضًا مع المعرّف.
 *
 * أسماء الأحداث (ثابتة، لا تُغيَّر):
 *   quiz_start     بدء درس في اختبار         {quiz, lesson}
 *   quiz_complete  إنهاء كل أسئلة درس        {quiz, lesson, grade}
 *   cert_download  تحميل شهادة تقدير         {quiz, scope}
 *   memo_download  فتح/تنزيل مذكرة PDF       {label}
 *   whatsapp       نقر زر واتساب              {label}
 *   register       تسجيل طالب جديد            {grade, gov}
 *
 * السجلات التفصيلية (التسجيل ونتيجة كل درس مع QD.uid) تذهب عبر QD.send إلى جدول Google Sheets.
 */
(function () {
  const QD = (window.QD = window.QD || {});
  QD.version = 1;
  QD.endpoint = null; // مستقبلًا: رابط خادم المنصة لاستقبال الأحداث
  // رابط Web App من Google Apps Script (docs/apps-script.gs) يكتب التسجيل والنتائج في جدول «طلاب قناديل الضاد»
  QD.sheet = 'https://script.google.com/macros/s/AKfycbwhP0VBuKL-V84ehk3Q1UpPOA28JXaCEJlUTXhe0hT4vEgbBc2HeYct9pF676XgFwEX/exec';

  QD.catalog = [
    { id: '9', name: 'الصف التاسع', cert: 'شهادة التعليم الأساسي',
      quizzes: [['qawaid', 'القواعد والصرف والإملاء', 279], ['tadhawwuq', 'التذوّق الجماليّ', 169]],
      memo: { file: 'memos/grade9-qawaid-tadhawwuq.pdf', title: 'مذكّرة القواعد والتذوّق الجماليّ', pages: 246, cover: 'm9.jpg' } },
    { id: '12', name: 'الثالث الثانوي الأدبي', cert: 'الشهادة الثانوية · الفرع الأدبي',
      quizzes: [['qawaid', 'القواعد', 271], ['fanni', 'المستوى الفنّيّ', 172]],
      memo: { file: 'memos/grade12-qawaid-fanni.pdf', title: 'مذكّرة القواعد والمستوى الفنّيّ', pages: 128, cover: 'm12.jpg' } },
    { id: '12-sci', name: 'الثالث الثانوي العلمي', cert: 'الشهادة الثانوية · الفرع العلمي',
      quizzes: [['qawaid', 'القواعد', 263], ['fanni', 'المستوى الفنّيّ', 119]],
      memo: { file: 'memos/grade12-sci-qawaid-fanni.pdf', title: 'مذكّرة القواعد والمستوى الفنّيّ', pages: 97, cover: 'm12s.jpg' } }
  ];

  let uid = 'anon';
  try {
    uid = localStorage.getItem('qd_uid');
    if (!uid) {
      uid = crypto.randomUUID ? crypto.randomUUID() : Date.now().toString(36) + Math.random().toString(36).slice(2);
      localStorage.setItem('qd_uid', uid);
    }
  } catch (e) { uid = 'anon'; }
  QD.uid = uid;

  // معرّف الاختبار من مسار الصفحة، مثل 9/qawaid
  QD.page = location.pathname.split('/').filter(x => x && x !== 'index.html').slice(-2).join('/');

  function gc(path, title, tries) {
    const g = window.goatcounter;
    if (g && g.count) { try { g.count({ path, title, event: true }); } catch (e) {} return; }
    if ((tries || 0) < 5) setTimeout(() => gc(path, title, (tries || 0) + 1), 1200);
  }

  QD.track = function (name, data) {
    data = data || {};
    const vals = Object.values(data).filter(v => v !== '' && v != null).map(String);
    gc([name].concat(vals).join(' | '), name);
    if (QD.endpoint) {
      try {
        navigator.sendBeacon(QD.endpoint, JSON.stringify({ name, data, uid, page: location.pathname, t: Date.now() }));
      } catch (e) {}
    }
  };

  // إرسال سجلّ إلى الجدول: type = register | result
  QD.send = function (type, data) {
    if (!QD.sheet) return Promise.resolve(false);
    return fetch(QD.sheet, { method: 'POST', mode: 'no-cors', keepalive: true,
      headers: { 'Content-Type': 'text/plain;charset=utf-8' },
      body: JSON.stringify({ type, uid, data: data || {} }) }).then(() => true, () => false);
  };

  // ملف الطالب على جهازه (يُملأ عند التسجيل)
  QD.profile = function (v) {
    try {
      if (v) localStorage.setItem('qd_profile', JSON.stringify(v));
      return JSON.parse(localStorage.getItem('qd_profile') || 'null') || {};
    } catch (e) { return v || {}; }
  };

  // أي رابط عليه data-qd يُسجَّل تلقائيًا عند النقر
  document.addEventListener('click', ev => {
    const a = ev.target.closest && ev.target.closest('[data-qd]');
    if (a) QD.track(a.dataset.qd, { label: a.dataset.qdLabel || a.textContent.trim().replace(/\s+/g, ' ').slice(0, 60) });
  }, true);
})();
