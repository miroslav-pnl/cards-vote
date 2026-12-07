/*
 * מעקב יציבות: תשובה נרשמת רק אחרי שאותו כרטיס נראה באותה אות ב-framesNeeded פריימים רצופים.
 * אם תלמיד מסובב את הכרטיס, האות החדשה מחליפה את הקודמת (אחרי אותו מספר פריימים).
 * נשמר רק: מספר כרטיס → אות. שום דבר אחר.
 *
 * maxGap: כמה פריימים מעובדים אפשר לפספס כרטיס בלי לאפס את הרצף.
 *   0 = "רצופים" במובן המחמיר (ברירת מחדל, לפי האפיון).
 */
(function (root) {
  var OY = root.OY = root.OY || {};

  OY.Tracker = function (opts) {
    opts = opts || {};
    this.framesNeeded = opts.framesNeeded || 3;
    this.maxGap = opts.maxGap || 0;
    this.reset();
  };

  OY.Tracker.prototype.reset = function () {
    this.state = {};      // card → {cand, count, gap}
    this.committed = {};  // card → letter
  };

  // detections: [{card, letter}] מפריים אחד. מחזיר רשימת כרטיסים שהתשובה שלהם נקבעה/השתנתה.
  OY.Tracker.prototype.update = function (detections) {
    var seen = {}, changed = [];
    for (var i = 0; i < detections.length; i++) {
      var d = detections[i];
      seen[d.card] = true;
      var st = this.state[d.card] || (this.state[d.card] = { cand: null, count: 0, gap: 0 });
      st.gap = 0;
      if (!d.letter) { st.cand = null; st.count = 0; continue; }
      if (d.letter === st.cand) st.count++;
      else { st.cand = d.letter; st.count = 1; }
      if (st.count >= this.framesNeeded && this.committed[d.card] !== st.cand) {
        this.committed[d.card] = st.cand;
        changed.push(d.card);
      }
    }
    for (var card in this.state) {
      if (seen[card]) continue;
      var s = this.state[card];
      if (++s.gap > this.maxGap) { s.cand = null; s.count = 0; }
    }
    return changed;
  };

  OY.Tracker.prototype.counts = function () {
    var c = { A: 0, B: 0, C: 0, D: 0 };
    for (var card in this.committed) c[this.committed[card]]++;
    return c;
  };

  OY.Tracker.prototype.total = function () {
    return Object.keys(this.committed).length;
  };

  OY.Tracker.prototype.isCommitted = function (card) {
    return this.committed[card] != null;
  };
})(typeof self !== 'undefined' ? self : this);
