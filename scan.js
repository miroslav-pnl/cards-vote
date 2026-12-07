// סורק: מצלמה → פריים בזיכרון → Worker → כרטיסים → מעקב יציבות → ספירה.
// נשמר רק: ספירות לכל שאלה (sessionStorage, נמחק כשסוגרים את הלשונית). בלי תמונות, בלי מזהים.
(function () {
  'use strict';
  var OY = window.OY;
  var $ = function (id) { return document.getElementById(id); };
  var DEBUG = /[?&]debug=1/.test(location.search);
  var LETTERS = OY.LETTERS;

  var state = {
    n: 30, q: 1, running: false, busy: false,
    tracker: new OY.Tracker({ framesNeeded: 3 }),
    adj: { A: 0, B: 0, C: 0, D: 0 },
    last: [], lastW: 0, lastH: 0,
    stream: null, source: null, // video או תמונה סטטית
    ms: 0, frames: 0, t0: 0, wakeLock: null
  };
  var HISTORY_KEY = 'oy-scan-history-v1';
  var history = [];
  try { history = JSON.parse(sessionStorage.getItem(HISTORY_KEY) || '[]'); } catch (e) { history = []; }

  // ---------- Workers ----------
  // שני Workers במקביל (בטלפון עם 4 ליבות ומעלה): בזמן שאחד מעבד פריים, השני כבר מעבד את הבא.
  // התוצאות מוחלות לפי סדר הפריימים (seq), כדי ש"3 פריימים רצופים" יישאר נכון.
  var NW = (navigator.hardwareConcurrency || 2) >= 4 ? 2 : 1;
  var workers = [];
  var seqOut = 0, seqApply = 0, pending = {};

  function applyResult(m) {
    state.ms = state.ms * 0.8 + m.ms * 0.2;
    state.frames++;
    state.last = m.markers; state.lastW = m.width; state.lastH = m.height;
    state.tracker.update(m.markers);
    renderCounts();
    drawOverlay();
  }

  function onWorkerMessage(w, e) {
    var m = e.data;
    if (m.type === 'ready') { w.ready = true; return; }
    if (m.type === 'error') { console.error(m.message); return; }
    if (m.type === 'result') {
      w.busy = false; // הפריים כבר לא מוחזק בשום מקום ונאסף ע"י הדפדפן
      pending[m.seq] = state.running ? m : { skip: true };
      while (pending[seqApply]) {
        var r = pending[seqApply];
        delete pending[seqApply];
        seqApply++;
        if (!r.skip && state.running) applyResult(r);
      }
    }
  }

  for (var wi = 0; wi < NW; wi++) {
    (function () {
      var w = { ready: false, busy: false, worker: new Worker('scan-worker.js') };
      w.worker.onmessage = function (e) { onWorkerMessage(w, e); };
      w.worker.onerror = function (e) { showSetupError('טעינת רכיב הזיהוי נכשלה. צריך חיבור לאינטרנט בפתיחה הראשונה. (' + (e.message || '') + ')'); };
      w.worker.postMessage({ type: 'init', set: OY.ACTIVE_SET });
      workers.push(w);
    })();
  }
  function freeWorker() {
    for (var i = 0; i < workers.length; i++) if (workers[i].ready && !workers[i].busy) return workers[i];
    return null;
  }

  // ---------- מסכים ----------
  function show(id) {
    ['setup', 'scan', 'summary'].forEach(function (s) { $(s).hidden = s !== id; });
  }
  function showSetupError(text) { var el = $('setupError'); el.textContent = text; el.hidden = false; show('setup'); }

  // ---------- מצלמה ----------
  function cameraConstraints(q) {
    var v = { facingMode: { ideal: 'environment' } };
    if (q === 'max') { v.width = { ideal: 4096 }; v.height = { ideal: 2160 }; }
    else { v.width = { ideal: 1920 }; v.height = { ideal: 1080 }; }
    return { audio: false, video: v };
  }

  async function startCamera() {
    if (!navigator.mediaDevices || !navigator.mediaDevices.getUserMedia) {
      showSetupError('הדפדפן לא מאפשר גישה למצלמה. צריך לפתוח את הדף בכתובת https (למשל GitHub Pages), ב-Chrome או ב-Safari.');
      return;
    }
    try {
      var stream = await navigator.mediaDevices.getUserMedia(cameraConstraints($('quality').value));
      state.stream = stream;
      var video = $('video');
      video.srcObject = stream;
      await video.play();
      state.source = video;
      beginScanning();
    } catch (err) {
      var msg = err && err.name === 'NotAllowedError' ? 'לא ניתנה הרשאה למצלמה. אפשר לאשר בהגדרות הדפדפן ולנסות שוב.' : 'פתיחת המצלמה נכשלה: ' + (err && err.message || err);
      showSetupError(msg);
    }
  }

  function stopCamera() {
    if (state.stream) state.stream.getTracks().forEach(function (t) { t.stop(); });
    state.stream = null;
  }

  async function startImage(file) {
    var bmp = await createImageBitmap(file);
    state.source = bmp;
    $('video').hidden = true;
    beginScanning();
  }

  async function requestWakeLock() {
    try { if (navigator.wakeLock) state.wakeLock = await navigator.wakeLock.request('screen'); } catch (e) { /* לא קריטי */ }
  }

  // ---------- לולאת עיבוד ----------
  var grab = $('grab');
  var gctx = grab.getContext('2d', { willReadFrequently: true });

  function sourceSize() {
    var s = state.source;
    if (!s) return [0, 0];
    return s.videoWidth !== undefined ? [s.videoWidth, s.videoHeight] : [s.width, s.height];
  }

  var lastVideoTime = -1;
  function tick() {
    if (!state.running) return;
    requestAnimationFrame(tick);
    var wk = freeWorker();
    if (!wk) return;
    var s = state.source;
    if (s.readyState !== undefined) {
      if (s.readyState < 2) return;
      // לא שולחים את אותו פריים וידאו פעמיים (אחרת "3 רצופים" היה נספר על פריים אחד)
      if (s.currentTime === lastVideoTime) return;
      lastVideoTime = s.currentTime;
    }
    var wh = sourceSize(), w = wh[0], h = wh[1];
    if (!w || !h) return;
    if (grab.width !== w || grab.height !== h) { grab.width = w; grab.height = h; }
    gctx.drawImage(s, 0, 0, w, h);
    var img = gctx.getImageData(0, 0, w, h);
    wk.busy = true;
    // מעבירים את הבאפר ל-Worker בלי העתקה ובלי לשמור עותק.
    wk.worker.postMessage({ type: 'frame', seq: seqOut++, expected: state.n, width: w, height: h, buffer: img.data.buffer }, [img.data.buffer]);
  }

  function beginScanning() {
    state.n = Math.max(1, parseInt($('nStudents').value, 10) || 30);
    show('scan');
    state.running = true;
    state.t0 = performance.now(); state.frames = 0;
    requestWakeLock();
    sizeOverlay();
    renderCounts();
    requestAnimationFrame(tick);
  }

  // ---------- שכבת חיווי ----------
  var overlay = $('overlay'), octx = overlay.getContext('2d');
  function sizeOverlay() {
    var r = overlay.getBoundingClientRect(), dpr = window.devicePixelRatio || 1;
    overlay.width = Math.round(r.width * dpr); overlay.height = Math.round(r.height * dpr);
  }
  window.addEventListener('resize', function () { sizeOverlay(); drawOverlay(); });

  function drawOverlay() {
    var W = overlay.width, H = overlay.height;
    octx.clearRect(0, 0, W, H);
    if (!state.lastW) return;
    var s = Math.min(W / state.lastW, H / state.lastH);
    var ox = (W - state.lastW * s) / 2, oy = (H - state.lastH * s) / 2;
    if (state.source && state.source.videoWidth === undefined) octx.drawImage(state.source, ox, oy, state.lastW * s, state.lastH * s);
    var dpr = window.devicePixelRatio || 1;
    state.last.forEach(function (m) {
      var ok = state.tracker.isCommitted(m.card);
      octx.lineWidth = (ok ? 4 : 2) * dpr;
      octx.strokeStyle = ok ? '#2ee26b' : (m.letter ? '#ffd54a' : '#ff6b6b');
      octx.beginPath();
      m.corners.forEach(function (p, i) {
        var x = ox + p.x * s, y = oy + p.y * s;
        if (i) octx.lineTo(x, y); else octx.moveTo(x, y);
      });
      octx.closePath(); octx.stroke();
      if (DEBUG) {
        var c = m.corners.reduce(function (a, p) { return [a[0] + p.x / 4, a[1] + p.y / 4]; }, [0, 0]);
        octx.fillStyle = '#fff'; octx.font = (14 * dpr) + 'px sans-serif';
        octx.fillText('#' + m.card + ' ' + (m.letter || '?') + ' ' + Math.round(m.angle) + '°', ox + c[0] * s, oy + c[1] * s);
      }
    });
  }

  // ---------- ספירה ----------
  function counts() {
    var c = state.tracker.counts(), out = {};
    LETTERS.forEach(function (L) { out[L] = Math.max(0, c[L] + state.adj[L]); });
    return out;
  }
  function total(c) { return LETTERS.reduce(function (a, L) { return a + c[L]; }, 0); }

  function buildTallies() {
    var root = $('tallies');
    root.innerHTML = '';
    LETTERS.forEach(function (L) {
      var d = document.createElement('div');
      d.className = 'tally';
      d.innerHTML = '<div class="letter">' + L + '</div><div class="num" id="n' + L + '">0</div><div class="adj" id="a' + L + '"></div>' +
        '<div class="btns"><button type="button" data-l="' + L + '" data-d="1" aria-label="הוספה ל-' + L + '">+</button>' +
        '<button type="button" data-l="' + L + '" data-d="-1" aria-label="הורדה מ-' + L + '">−</button></div>';
      root.appendChild(d);
    });
    root.addEventListener('click', function (e) {
      var b = e.target.closest('button[data-l]');
      if (!b) return;
      var L = b.getAttribute('data-l'), d = +b.getAttribute('data-d');
      var c = counts();
      if (d < 0 && c[L] === 0) return;
      state.adj[L] += d;
      renderCounts();
    });
  }

  function renderCounts() {
    var c = counts(), t = total(c);
    LETTERS.forEach(function (L) {
      $('n' + L).textContent = c[L];
      $('a' + L).textContent = state.adj[L] ? ('ידני ' + (state.adj[L] > 0 ? '+' : '') + state.adj[L]) : '';
    });
    var cap = $('captured');
    cap.textContent = 'נקלטו ' + t + ' מתוך ' + state.n;
    cap.classList.toggle('over', t > state.n);
    $('qLabel').textContent = 'שאלה ' + state.q;
    var wh = sourceSize();
    var fps = state.frames / Math.max(0.001, (performance.now() - state.t0) / 1000);
    $('perf').textContent = state.frames ? (wh[0] + '×' + wh[1] + ' · ' + Math.round(state.ms) + 'ms · ' + fps.toFixed(1) + ' fps · ×' + NW) : '';
  }

  // ---------- סיום שאלה / היסטוריה ----------
  function finishQuestion() {
    state.running = false;
    var c = counts(), t = total(c);
    $('sumTitle').textContent = 'שאלה ' + state.q + ': סיכום';
    $('sumTallies').innerHTML = LETTERS.map(function (L) { return '<div><small>' + L + '</small>' + c[L] + '</div>'; }).join('');
    $('sumTotal').textContent = 'סה"כ ' + t + ' מתוך ' + state.n + ' תלמידים';
    renderHistory();
    show('summary');
  }

  function saveCurrent() {
    var c = counts();
    var rec = { q: state.q, A: c.A, B: c.B, C: c.C, D: c.D, total: total(c), n: state.n };
    history = history.filter(function (h) { return h.q !== state.q; }).concat([rec]);
    try { sessionStorage.setItem(HISTORY_KEY, JSON.stringify(history)); } catch (e) { /* פרטי/מלא */ }
  }

  function renderHistory() {
    $('history').innerHTML = history.map(function (h) {
      return '<li>שאלה ' + h.q + ': A ' + h.A + ' · B ' + h.B + ' · C ' + h.C + ' · D ' + h.D + ' (' + h.total + '/' + h.n + ')</li>';
    }).join('') || '<li>אין עדיין</li>';
  }

  function nextQuestion() {
    saveCurrent();
    state.q = (history.reduce(function (a, h) { return Math.max(a, h.q); }, 0)) + 1;
    state.tracker.reset();
    state.adj = { A: 0, B: 0, C: 0, D: 0 };
    state.last = [];
    resume();
  }

  function resume() {
    show('scan');
    state.running = true;
    sizeOverlay(); drawOverlay(); renderCounts();
    requestAnimationFrame(tick);
  }

  // ---------- חיבור כפתורים ----------
  buildTallies();
  if (history.length) state.q = history.reduce(function (a, h) { return Math.max(a, h.q); }, 0) + 1;
  $('start').addEventListener('click', startCamera);
  $('imageFile').addEventListener('change', function (e) { if (e.target.files[0]) startImage(e.target.files[0]); });
  $('finish').addEventListener('click', finishQuestion);
  $('next').addEventListener('click', nextQuestion);
  $('resume').addEventListener('click', resume);
  $('clearHistory').addEventListener('click', function () {
    history = []; sessionStorage.removeItem(HISTORY_KEY); renderHistory();
  });
  document.addEventListener('visibilitychange', function () {
    if (document.visibilityState === 'visible' && state.running) requestWakeLock();
  });
  window.addEventListener('pagehide', stopCamera);
  if (DEBUG) {
    // לבדיקות אוטומטיות בלבד: הפעלה על תמונה קיימת (img/canvas/Blob) בלי בחירת קובץ
    window.__oyStartImage = async function (src) { state.source = await createImageBitmap(src); $('video').hidden = true; beginScanning(); };
    window.__oyState = state;
  }
})();
