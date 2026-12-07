/*
 * מידות הכרטיס במילימטרים. משותף למחולל הכרטיסים (cards.html) ולבדיקות הסינתטיות,
 * כדי שהבדיקות יבדקו בדיוק את מה שמודפס.
 */
(function (root) {
  var OY = root.OY = root.OY || {};

  OY.CARD = {
    width: 148,          // A5 לאורך
    height: 210,
    marker: 120,         // צלע הסמן כולל המסגרת השחורה
    letterSize: 8,       // גובה האות (מ"מ). קטנה בכוונה: שהשכנים לא יקראו בקלות
    letterInset: 4,      // מרווח בין שפת הכרטיס לאות
    letterGray: '#8a8a8a',
    numberSize: 5,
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
})(typeof self !== 'undefined' ? self : this);
