/*
 * מידות הכרטיס במילימטרים. משותף למחולל הכרטיסים (cards.html) ולבדיקות הסינתטיות,
 * כדי שהבדיקות יבדקו בדיוק את מה שמודפס.
 * הסורק לא תלוי בגודל: אותו סמן מזוהה בכל גודל הדפסה.
 */
(function (root) {
  var OY = root.OY = root.OY || {};

  OY.CARD_SIZES = {
    // A5: שני כרטיסים בדף A4 לרוחב. קל להחזיק ולסובב.
    A5: { label: 'A5 (שני כרטיסים בדף)', perSheet: 2, width: 148, height: 210, marker: 120, letterSize: 8, letterInset: 4, numberSize: 5 },
    // A4: כרטיס אחד בדף A4 לאורך. סמן גדול פי 1.4, ולכן טווח ארוך יותר.
    A4: { label: 'A4 (כרטיס אחד בדף)', perSheet: 1, width: 210, height: 297, marker: 170, letterSize: 10, letterInset: 5, numberSize: 7 }
  };

  OY.CARD = {
    size: 'A5',
    letterGray: '#8a8a8a',
    // אות בכל צד: [x, y, סיבוב במעלות] ביחס לכרטיס כשהאות A למעלה
    letterSlots: function () {
      var c = OY.CARD, w = c.width, h = c.height, i = c.letterInset;
      return {
        A: [w / 2, i + c.letterSize / 2, 0],
        B: [i + c.letterSize / 2, h / 2, -90],   // משמאל; קריאה ישרה אחרי סיבוב 90° עם השעון
        C: [w / 2, h - i - c.letterSize / 2, 180],
        D: [w - i - c.letterSize / 2, h / 2, 90]
      };
    }
  };

  OY.setCardSize = function (name) {
    var s = OY.CARD_SIZES[name] || OY.CARD_SIZES.A5;
    for (var k in s) OY.CARD[k] = s[k];
    OY.CARD.size = OY.CARD_SIZES[name] ? name : 'A5';
  };

  OY.setCardSize('A5');
})(typeof self !== 'undefined' ? self : this);
