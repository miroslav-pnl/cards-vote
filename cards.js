// מחולל הכרטיסים: SVG וקטורי במילימטרים, כך שההדפסה חדה בכל מדפסת.
(function () {
  var OY = window.OY, C = OY.CARD;
  var SVGNS = 'http://www.w3.org/2000/svg';

  function el(name, attrs, parent) {
    var e = document.createElementNS(SVGNS, name);
    for (var k in attrs) e.setAttribute(k, attrs[k]);
    if (parent) parent.appendChild(e);
    return e;
  }

  function cardSVG(setName, cardNo) {
    var svg = el('svg', { viewBox: '0 0 ' + C.width + ' ' + C.height, width: C.width + 'mm', height: C.height + 'mm' });
    el('rect', { x: 0, y: 0, width: C.width, height: C.height, fill: '#fff' }, svg);

    // הסמן: מסגרת שחורה + תאי הקוד. רצף אחד של path כדי שלא יהיו "תפרים" לבנים בין תאים.
    var bits = OY.cardBits(setName, cardNo), n = bits.length;
    var M = C.marker, mod = M / (n + 2), x0 = (C.width - M) / 2, y0 = (C.height - M) / 2;
    el('rect', { x: x0, y: y0, width: M, height: M, fill: '#000' }, svg);
    var d = '';
    for (var i = 0; i < n; i++) for (var j = 0; j < n; j++) {
      if (bits[i][j]) d += 'M' + (x0 + (j + 1) * mod) + ' ' + (y0 + (i + 1) * mod) + 'h' + mod + 'v' + mod + 'h-' + mod + 'z';
    }
    el('path', { d: d, fill: '#fff' }, svg);

    // אות בכל צד. האות שלמעלה היא התשובה.
    var slots = C.letterSlots();
    OY.LETTERS.forEach(function (L) {
      var s = slots[L];
      var t = el('text', {
        x: 0, y: 0, transform: 'translate(' + s[0] + ' ' + s[1] + ') rotate(' + s[2] + ')',
        'text-anchor': 'middle', 'dominant-baseline': 'central',
        'font-family': 'Arial, Helvetica, sans-serif', 'font-weight': '700',
        'font-size': C.letterSize * 1.3, fill: C.letterGray
      }, svg);
      t.textContent = L;
    });

    // מספר כרטיס קטן בפינה (רק לסדר ולספירה. לא מקושר לתלמיד)
    var num = el('text', {
      x: 4, y: 4 + C.numberSize, 'font-family': 'Arial, sans-serif', 'font-size': C.numberSize, fill: '#b0b0b0'
    }, svg);
    num.textContent = String(cardNo);
    return svg;
  }

  // גודל הדף להדפסה נקבע לפי גודל הכרטיס (A5: שניים בדף לרוחב, A4: אחד בדף לאורך)
  var pageStyle = document.createElement('style');
  document.head.appendChild(pageStyle);

  function render() {
    OY.setCardSize(document.getElementById('size').value);
    var per = C.perSheet;
    pageStyle.textContent = '@page { size: A4 ' + (per === 2 ? 'landscape' : 'portrait') + '; margin: 0; }';
    document.getElementById('sizeNote').textContent = per === 2
      ? 'כל דף A4 מודפס לרוחב ומכיל שני כרטיסים בגודל A5. גוזרים לאורך הקו המקווקו באמצע.'
      : 'כל דף A4 מודפס לאורך ומכיל כרטיס אחד, בלי גזירה. הסמן גדול יותר (17 ס"מ), ולכן נקלט ממרחק גדול יותר.';
    var count = Math.max(1, Math.min(40, parseInt(document.getElementById('count').value, 10) || 40));
    var setName = OY.ACTIVE_SET;
    var root = document.getElementById('sheets');
    root.innerHTML = '';
    var sheet;
    for (var k = 1; k <= count; k++) {
      if ((k - 1) % per === 0) { sheet = document.createElement('div'); sheet.className = 'sheet' + (per === 1 ? ' portrait' : ''); root.appendChild(sheet); }
      var card = document.createElement('div');
      card.className = 'card';
      card.appendChild(cardSVG(setName, k));
      sheet.appendChild(card);
    }
    document.getElementById('setinfo').textContent =
      'סוג סמן: ' + OY.CARD_SETS[setName].label + ' · גודל סמן ' + C.marker + ' מ"מ. הסורק חייב להיות מוגדר לאותו סוג.';
  }

  document.getElementById('count').addEventListener('change', render);
  document.getElementById('size').addEventListener('change', render);
  document.getElementById('print').addEventListener('click', function () { window.print(); });
  render();
})();
