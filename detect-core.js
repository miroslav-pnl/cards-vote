/*
 * ליבת הזיהוי: עוטפת את js-aruco2, מסננת לכרטיסים שלנו בלבד, ומתרגמת זווית לאות.
 * רץ גם ב-Web Worker (scan-worker.js) וגם בבדיקות ב-Node. לא שומר שום תמונה.
 *
 * מוסכמת הזווית: נמדדת על המסך (ציר y כלפי מטה), כך שסיבוב הכרטיס עם כיוון השעון = זווית חיובית.
 *   0°  → A (A למעלה)
 *   90° → B (הכרטיס סובב רבע סיבוב עם כיוון השעון; הצד שהיה משמאל עכשיו למעלה)
 *   180°→ C
 *   270°→ D
 * כרטיס שהזווית שלו רחוקה יותר מ-30° מאחד מהכיוונים האלה מוחזר עם letter=null ולא נספר.
 */
(function (root) {
  var OY = root.OY = root.OY || {};

  OY.ANGLE_TOLERANCE = 30;

  OY.angleToLetter = function (angle) {
    var a = ((angle % 360) + 360) % 360;
    var k = Math.round(a / 90) % 4;
    var dev = Math.abs(a - k * 90);
    if (dev > 180) dev = 360 - dev;
    return dev <= OY.ANGLE_TOLERANCE ? OY.LETTERS[k] : null;
  };

  // זווית הכרטיס מתוך ארבע הפינות (פינה 0 = שמאל-למעלה של הסמן במצבו הקנוני)
  OY.cornersToAngle = function (c) {
    var lx = (c[0].x + c[3].x) / 2, ly = (c[0].y + c[3].y) / 2;
    var rx = (c[1].x + c[2].x) / 2, ry = (c[1].y + c[2].y) / 2;
    var a = Math.atan2(ry - ly, rx - lx) * 180 / Math.PI;
    return (a + 360) % 360;
  };

  /*
   * מעברי סף (threshold). js-aruco2 מריץ מעבר אחד בלבד (חלון 5 פיקסלים, סף 7), שנשבר ברעש
   * ובניגודיות נמוכה. כאן מריצים כמה מעברים ומאחדים את התוצאות לפי מספר כרטיס.
   *   smooth: החלקה קלה של התמונה לפני הסף (מוריד רעש חיישן)
   *   k: רדיוס החלון של הסף המקומי (1..15), t: כמה כהה מהסביבה פיקסל צריך להיות
   */
  // המעבר המקורי של הספרייה ({smooth:0,k:2,t:7}) הוסר: בבדיקה הוא אף פעם לא מצא כרטיס
  // שהמעברים האחרים פספסו ב-6 מטר, ועלה כשליש מזמן העיבוד (tests/profile.mjs).
  OY.DEFAULT_PASSES = [
    { smooth: 1, k: 4, t: 9 },
    { smooth: 1, k: 10, t: 12 }
  ];

  OY.createDetector = function (AR, CV, setName, passes) {
    var dictName = OY.registerDictionary(AR, setName);
    var det = new AR.Detector({ dictionaryName: dictName });
    passes = passes || OY.DEFAULT_PASSES;
    var w = 0, h = 0, greyS;

    function ensureBuffers(width, height) {
      if (width === w && height === h) return;
      w = width; h = height;
      // מערכים טיפוסיים מוקצים מראש במקום מערכי JS שגדלים בכל פריים
      det.grey = new CV.Image(w, h, new Uint8ClampedArray(w * h));
      greyS = new CV.Image(w, h, new Uint8ClampedArray(w * h));
      det.thres = new CV.Image(w, h, new Uint8ClampedArray(w * h));
      det.homography = new CV.Image(49, 49, new Uint8ClampedArray(49 * 49));
    }

    // expected: כמה כרטיסים צפויים (מספר התלמידים). אם כבר נמצאו כולם, מדלגים על שאר המעברים.
    function detectRaw(image, expected) {
      CV.grayscale(image, det.grey);
      var smoothed = false, out = [], seen = {}, nSeen = 0;
      for (var p = 0; p < passes.length; p++) {
        if (expected && nSeen >= expected) break;
        var ps = passes[p], src = det.grey;
        if (ps.smooth) {
          if (!smoothed) { CV.stackBoxBlur(det.grey, greyS, 1); greyS.width = w; greyS.height = h; smoothed = true; }
          src = greyS;
        }
        CV.adaptiveThreshold(src, det.thres, ps.k, ps.t);
        var contours = CV.findContours(det.thres, det.binary);
        var cands = det.findCandidates(contours, image.width * 0.01, 0.05, 10);
        cands = det.clockwiseCorners(cands);
        cands = det.notTooNear(cands, 10);
        var found = det.findMarkers(det.grey, cands, 49);
        for (var f = 0; f < found.length; f++) if (!seen[found[f].id]) { seen[found[f].id] = true; nSeen++; }
        out = out.concat(found);
      }
      return out;
    }

    return {
      setName: setName,
      // image = {width, height, data: RGBA}; expected (לא חובה) = מספר התלמידים
      detect: function (image, expected) {
        ensureBuffers(image.width, image.height);
        var raw = detectRaw(image, expected);
        var byCard = {};
        for (var i = 0; i < raw.length; i++) {
          var m = raw[i];
          var card = m.id + 1;
          var prev = byCard[card];
          if (prev && prev.hamming <= m.hammingDistance) continue;
          var angle = OY.cornersToAngle(m.corners);
          byCard[card] = {
            card: card,
            angle: Math.round(angle * 10) / 10,
            letter: OY.angleToLetter(angle),
            hamming: m.hammingDistance,
            corners: m.corners.map(function (p) { return { x: p.x, y: p.y }; })
          };
        }
        return Object.keys(byCard).map(function (k) { return byCard[k]; });
      }
    };
  };
})(typeof self !== 'undefined' ? self : this);
