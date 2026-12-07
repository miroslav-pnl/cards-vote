/*
 * מסך מקרן (שלב 2, בלי סנכרון): מציג שאלה ואפשרויות, המדריך מקליד את הספירה מהסורק, ואז "חשוף".
 * נשמרות רק ספירות, ב-sessionStorage של הלפטופ (נמחקות כשסוגרים את הלשונית).
 *
 * כללי הצגה (מהאפיון):
 *   - בכיתה של פחות מ-15 תלמידים: מספרים ("7 מתוך 11"). אחרת: אחוזים.
 *   - תשובה שבחר בה תלמיד אחד בלבד: "כמעט אף אחד" במקום מספר.
 *     תשובה שבחרו בה כולם חוץ מאחד: "כמעט כולם".
 *   - שאלה עם hidden: true מוצגת לכיתה, אבל התוצאות שלה לא נחשפות.
 */
(function () {
  'use strict';

  var LETTERS = ['A', 'B', 'C', 'D'];
  var STORE = 'oy-screen-v1';
  var $ = function (id) { return document.getElementById(id); };

  var lesson = null;
  var state = { n: 30, idx: 0, results: {} }; // results[idx] = { counts: [..], revealed: bool }

  // ---------- טעינת קובץ השאלות ----------

  function validateLesson(obj) {
    if (!obj || !Array.isArray(obj.questions) || !obj.questions.length) throw new Error('בקובץ אין רשימת questions');
    obj.questions.forEach(function (q, i) {
      var n = i + 1;
      if (!q || typeof q.text !== 'string' || !q.text.trim()) throw new Error('בשאלה ' + n + ' חסר text');
      if (!Array.isArray(q.options) || q.options.length < 2 || q.options.length > 4) throw new Error('בשאלה ' + n + ' צריכות להיות 2–4 אפשרויות');
      q.options.forEach(function (o) { if (typeof o !== 'string' || !o.trim()) throw new Error('בשאלה ' + n + ' יש אפשרות ריקה'); });
      q.hidden = q.hidden === true;
    });
    obj.title = typeof obj.title === 'string' ? obj.title : '';
    return obj;
  }

  function setLesson(obj, source) {
    try {
      lesson = validateLesson(obj);
    } catch (err) {
      showSetupError('קובץ השאלות לא תקין: ' + err.message);
      return;
    }
    var hidden = lesson.questions.filter(function (q) { return q.hidden; }).length;
    $('lessonInfo').textContent = (lesson.title ? '«' + lesson.title + '». ' : '') +
      lesson.questions.length + ' שאלות' + (hidden ? ', מתוכן ' + hidden + ' אישיות (בלי חשיפה)' : '') +
      '. מקור: ' + source + '.';
    $('setupError').hidden = true;
    $('start').disabled = false;
  }

  function showSetupError(msg) {
    var e = $('setupError');
    e.textContent = msg;
    e.hidden = false;
  }

  function loadDefaultLesson() {
    fetch('lesson.json', { cache: 'no-cache' })
      .then(function (r) { if (!r.ok) throw new Error('HTTP ' + r.status); return r.json(); })
      .then(function (obj) { setLesson(obj, 'lesson.json'); })
      .catch(function () {
        $('lessonInfo').textContent = 'לא הצלחתי לטעון את lesson.json. אפשר לבחור קובץ שאלות מהמחשב (למטה).';
      });
  }

  $('lessonFile').addEventListener('change', function () {
    var f = this.files && this.files[0];
    if (!f) return;
    f.text().then(function (txt) {
      var obj;
      try { obj = JSON.parse(txt); } catch (err) { showSetupError('הקובץ הוא לא JSON תקין: ' + err.message); return; }
      state.results = {};
      state.idx = 0;
      setLesson(obj, f.name);
    });
  });

  // ---------- שמירה ----------

  function save() {
    try { sessionStorage.setItem(STORE, JSON.stringify({ title: lesson.title, state: state })); } catch (e) { /* מצב פרטי */ }
  }

  function restore() {
    try {
      var s = JSON.parse(sessionStorage.getItem(STORE) || 'null');
      if (s && s.state && s.title === lesson.title) state = s.state;
    } catch (e) { /* מתעלמים */ }
  }

  // ---------- חישוב התוויות ----------

  // אחוזים שמסתכמים ל-100 (שיטת השארית הגדולה ביותר)
  function percents(counts, sum) {
    var raw = counts.map(function (c) { return sum ? c * 100 / sum : 0; });
    var fl = raw.map(Math.floor);
    var left = 100 - fl.reduce(function (a, b) { return a + b; }, 0);
    if (!sum) return fl;
    raw.map(function (r, i) { return { i: i, rem: r - fl[i] }; })
      .sort(function (a, b) { return b.rem - a.rem; })
      .slice(0, left)
      .forEach(function (o) { fl[o.i]++; });
    return fl;
  }

  // מחזיר את הטקסט שמוצג ליד כל תשובה
  function labels(counts, classSize) {
    var sum = counts.reduce(function (a, b) { return a + b; }, 0);
    var pct = percents(counts, sum);
    var useNumbers = classSize < 15;
    return counts.map(function (c, i) {
      if (c === 0) return 'אף אחד';
      if (sum >= 2 && c === sum) return 'כולם';
      if (c === 1) return 'כמעט אף אחד';
      if (sum >= 3 && c === sum - 1) return 'כמעט כולם';
      return useNumbers ? c + ' מתוך ' + sum : pct[i] + '%';
    });
  }

  // ---------- תצוגה ----------

  function current() { return lesson.questions[state.idx]; }

  function result() {
    var r = state.results[state.idx];
    if (!r) r = state.results[state.idx] = { counts: current().options.map(function () { return 0; }), revealed: false, entered: false };
    return r;
  }

  function render() {
    var q = current(), r = result();
    var total = lesson.questions.length;
    $('qNum').textContent = 'שאלה ' + (state.idx + 1) + ' מתוך ' + total;
    $('qBadge').hidden = !q.hidden;
    $('qText').textContent = q.text;

    var sum = r.counts.reduce(function (a, b) { return a + b; }, 0);
    var show = r.revealed && !q.hidden && sum > 0;
    var labs = show ? labels(r.counts, state.n) : null;
    var max = Math.max.apply(null, r.counts.concat([1]));

    var ol = $('options');
    ol.textContent = '';
    ol.className = 'options' + (show ? ' revealed' : '');
    q.options.forEach(function (text, i) {
      var li = document.createElement('li');
      var letter = document.createElement('span');
      letter.className = 'letter';
      letter.dir = 'ltr';
      letter.textContent = LETTERS[i];
      var body = document.createElement('div');
      body.className = 'obody';
      var t = document.createElement('div');
      t.className = 'otext';
      t.textContent = text;
      body.appendChild(t);
      if (show) {
        var barWrap = document.createElement('div');
        barWrap.className = 'barwrap';
        var bar = document.createElement('div');
        bar.className = 'bar';
        // רוחב יחסי לתשובה הגדולה ביותר, כדי שגם הבדלים קטנים ייראו מהשורה האחורית
        bar.style.width = (r.counts[i] ? Math.max(3, r.counts[i] * 100 / max) : 0) + '%';
        var lab = document.createElement('span');
        lab.className = 'blabel';
        lab.textContent = labs[i];
        barWrap.appendChild(bar);
        barWrap.appendChild(lab);
        body.appendChild(barWrap);
      }
      li.appendChild(letter);
      li.appendChild(body);
      ol.appendChild(li);
    });

    var note = '';
    if (q.hidden) note = r.entered ? 'הספירה נשמרה. התשובות לשאלה הזו לא מוצגות לכיתה.' : 'התשובות לשאלה הזו נשמרות ולא מוצגות לכיתה.';
    else if (r.revealed && sum === 0) note = 'עוד לא הוזנה ספירה לשאלה הזו.';
    else if (!r.revealed && r.entered) note = 'הספירה הוזנה. אפשר לחשוף.';
    $('note').textContent = note;

    var rv = $('reveal');
    rv.disabled = q.hidden;
    rv.textContent = r.revealed && !q.hidden ? 'הסתרה (R)' : 'חשוף (R)';
    $('prev').disabled = state.idx === 0;
    $('next').disabled = state.idx === total - 1;
  }

  function go(delta) {
    var i = state.idx + delta;
    if (i < 0 || i >= lesson.questions.length) return;
    state.idx = i;
    save();
    render();
  }

  function toggleReveal() {
    if (current().hidden) return;
    var r = result();
    r.revealed = !r.revealed;
    save();
    render();
  }

  // ---------- הזנת ספירה ----------

  function openEntry() {
    if ($('entry').open) return;
    var q = current(), r = result();
    var box = $('entryFields');
    box.textContent = '';
    q.options.forEach(function (text, i) {
      var lab = document.createElement('label');
      var l = document.createElement('span');
      l.className = 'letter small';
      l.dir = 'ltr';
      l.textContent = LETTERS[i];
      var inp = document.createElement('input');
      // type=password: הספרות מוצגות כנקודות, כי המסך של הלפטופ מוקרן לכיתה
      inp.type = 'password';
      inp.inputMode = 'numeric';
      inp.autocomplete = 'off';
      inp.setAttribute('data-lpignore', 'true');
      inp.pattern = '[0-9]*';
      inp.maxLength = 2;
      inp.value = r.entered ? String(r.counts[i]) : '';
      inp.addEventListener('input', updateEntrySum);
      var t = document.createElement('span');
      t.className = 'etext';
      t.textContent = text;
      lab.appendChild(l);
      lab.appendChild(inp);
      lab.appendChild(t);
      box.appendChild(lab);
    });
    updateEntrySum();
    $('entry').showModal();
    var first = box.querySelector('input');
    if (first) first.focus();
  }

  function readEntry() {
    return Array.prototype.map.call($('entryFields').querySelectorAll('input'), function (inp) {
      var v = parseInt(inp.value.replace(/\D/g, ''), 10);
      return isNaN(v) ? 0 : Math.min(v, 99);
    });
  }

  function updateEntrySum() {
    var counts = readEntry();
    var sum = counts.reduce(function (a, b) { return a + b; }, 0);
    var bad = Array.prototype.some.call($('entryFields').querySelectorAll('input'), function (inp) { return /\D/.test(inp.value); });
    var msg = 'סה"כ ' + sum + ' מתוך ' + state.n + ' תלמידים';
    if (bad) msg = 'אפשר להקליד רק ספרות. ' + msg;
    else if (sum > state.n) msg += '. יותר ממספר התלמידים: כדאי לבדוק.';
    $('entrySum').textContent = msg;
  }

  $('entry').addEventListener('close', function () {
    if ($('entry').returnValue !== 'save') return;
    var r = result();
    r.counts = readEntry();
    r.entered = true;
    save();
    render();
  });

  // ---------- כפתורים ומקשים ----------

  $('start').addEventListener('click', function () {
    var n = parseInt($('nStudents').value, 10);
    if (!(n >= 1 && n <= 40)) { showSetupError('מספר התלמידים צריך להיות בין 1 ל-40.'); return; }
    var prevTitle = null;
    try { prevTitle = (JSON.parse(sessionStorage.getItem(STORE) || 'null') || {}).title; } catch (e) { /* */ }
    if (prevTitle === lesson.title) restore();
    state.n = n;
    if (state.idx >= lesson.questions.length) state.idx = 0;
    save();
    $('setup').hidden = true;
    $('show').hidden = false;
    render();
  });

  $('prev').addEventListener('click', function () { go(-1); });
  $('next').addEventListener('click', function () { go(1); });
  $('reveal').addEventListener('click', toggleReveal);
  $('enter').addEventListener('click', openEntry);
  $('full').addEventListener('click', toggleFull);
  $('toSetup').addEventListener('click', function () {
    $('show').hidden = true;
    $('setup').hidden = false;
    $('nStudents').value = state.n;
  });

  function toggleFull() {
    if (document.fullscreenElement) document.exitFullscreen();
    else if (document.documentElement.requestFullscreen) document.documentElement.requestFullscreen().catch(function () {});
  }

  document.addEventListener('keydown', function (e) {
    if ($('show').hidden || $('entry').open || e.ctrlKey || e.metaKey || e.altKey) return;
    var k = e.key;
    if (k === 'ArrowLeft' || k === 'PageDown' || k === ' ') { go(1); e.preventDefault(); }
    else if (k === 'ArrowRight' || k === 'PageUp') { go(-1); e.preventDefault(); }
    else if (k === 'r' || k === 'R' || k === 'ר') toggleReveal();
    else if (k === 'e' || k === 'E' || k === 'ק') { openEntry(); e.preventDefault(); }
    else if (k === 'f' || k === 'F' || k === 'כ') toggleFull();
  });

  // לבדיקות בלבד
  window.__oyScreen = { labels: labels, percents: percents, get state() { return state; } };

  loadDefaultLesson();
})();
