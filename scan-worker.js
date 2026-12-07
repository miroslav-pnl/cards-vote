// Web Worker: מקבל פריים (פיקסלים בזיכרון), מחזיר רשימת כרטיסים, ומחזיר את הזיכרון לדף.
// הפריים לא נשמר ולא נשלח לשום מקום. ל-worker הזה אין שום קריאת רשת חוץ מטעינת הספרייה.
var LIB = 'https://cdn.jsdelivr.net/npm/js-aruco2@2.0.0/src/';
importScripts(LIB + 'cv.js', LIB + 'aruco.js', 'markers.js', 'card-layout.js', 'detect-core.js');

var detector = null;

self.onmessage = function (e) {
  var msg = e.data;
  if (msg.type === 'init') {
    detector = self.OY.createDetector(self.AR, self.CV, msg.set || self.OY.ACTIVE_SET);
    self.postMessage({ type: 'ready', set: detector.setName });
    return;
  }
  if (msg.type === 'frame') {
    var t0 = performance.now();
    var markers = [];
    try {
      markers = detector.detect({ width: msg.width, height: msg.height, data: new Uint8ClampedArray(msg.buffer) }, msg.expected);
    } catch (err) {
      self.postMessage({ type: 'error', message: String(err) });
    }
    // לא שומרים שום הפניה לפיקסלים. אחרי השורה הזו הפריים משתחרר מהזיכרון.
    self.postMessage({ type: 'result', seq: msg.seq, markers: markers, ms: performance.now() - t0, width: msg.width, height: msg.height });
  }
};
