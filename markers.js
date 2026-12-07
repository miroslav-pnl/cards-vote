/*
 * ערכות הסמנים של הכרטיסים. כרטיס מספר k (1..40) = הקוד ה-k-1 ברשימה.
 * כל ערכה נרשמת כמילון מותאם ב-js-aruco2, כך שהגלאי מכיר רק את 40 הכרטיסים שלנו
 * (פחות זיהויים שגויים ופחות עבודה).
 *
 * minDistance = מרחק Hamming מינימלי בין כל שני קודים, כולל כל ארבעת הסיבובים.
 * tau = הגלאי מקבל קוד רק אם המרחק שלו < tau (כלומר מתקן עד tau-1 ביטים שגויים).
 *
 * 5x5: תת-קבוצה של ARUCO_5X5_1000 (OpenCV, רישיון BSD) שנבחרה ע"י tests/select-codes.mjs
 * 4x4: תת-קבוצה של ARUCO_4X4_1000 (OpenCV, רישיון BSD)
 * 36h12: 40 הקודים הראשונים של ARUCO_MIP_36h12 (Rafael Muñoz Salinas, רישיון BSD)
 */
(function (root) {
  var OY = root.OY = root.OY || {};

  OY.CARD_SETS = {
    '5x5': {
      label: 'ArUco 5x5 (40 קודים, מרחק 8)',
      nBits: 25, minDistance: 8, tau: 4,
      codes: [0x145b2bc, 0x1c06e6, 0x1af0edd, 0x10395f7, 0x1aeb524, 0x1d4082d, 0xd3d7ec, 0xe2146b, 0x10d6132, 0x1313fa5,
        0x13cee03, 0x1a2dac0, 0x1e62b11, 0x5e7166, 0x1fcfca8, 0x51e37f, 0x97a758, 0xbea26f, 0xf64dc4, 0x1061de8,
        0x12dda75, 0x150e440, 0x16b0ca1, 0xba12de, 0x19cd023, 0x1a59972, 0x1c3ce8b, 0x3b9672, 0x24223b, 0x27376e,
        0x368873, 0x40d0ce, 0x4aaac8, 0x4643ba, 0x7a6fea, 0x998aac, 0x9aad1d, 0x863c72, 0xad2825, 0xa52f9e]
    },
    '4x4': {
      label: 'ArUco 4x4 (40 קודים, מרחק 4)',
      nBits: 16, minDistance: 4, tau: 2,
      codes: [0xb532, 0xf9a, 0x332d, 0x9946, 0x549e, 0x79cd, 0x9e2e, 0xc4f2, 0xcf56, 0xf991,
        0x11a7, 0xeb7, 0x2a0f, 0x24b1, 0x263e, 0x4665, 0x6c5e, 0x76af, 0x868b, 0xb02b,
        0xccd5, 0xdd82, 0xfe47, 0x9471, 0xace4, 0xa554, 0x2123, 0x346f, 0x4415, 0x57b2,
        0x9ecf, 0xf0cb, 0x8ae, 0x929, 0x1875, 0x4ff, 0xdf6, 0x1c5a, 0x1718, 0x2a28]
    },
    '36h12': {
      label: 'ARUCO_MIP_36h12 (40 קודים, מרחק 12)',
      nBits: 36, minDistance: 12, tau: 6,
      codes: [0xd2b63a09d, 0x6001134e5, 0x1206fbe72, 0xff8ad6cb4, 0x85da9bc49, 0xb461afe9c, 0x6db51fe13, 0x5248c541f, 0x8f34503, 0x8ea462ece,
        0xeac2be76d, 0x1af615c44, 0xb48a49f27, 0x2e4e1283b, 0x78b1f2fa8, 0x27d34f57e, 0x89222fff1, 0x4c1669406, 0xbf49b3511, 0xdc191cd5d,
        0x11d7c3f85, 0x16a130e35, 0xe29f27eff, 0x428d8ae0c, 0x90d548477, 0x2319cbc93, 0xc3b0c3dfc, 0x424bccc9, 0x2a081d630, 0x762743d96,
        0xd0645bf19, 0xf38d7fd60, 0xc6cbf9a10, 0x3c1be7c65, 0x276f75e63, 0x4490a3f63, 0xda60acd52, 0x3cc68df59, 0xab46f9dae, 0x88d533d78]
    }
  };

  // הערכה שבשימוש. כרטיסים מודפסים בערכה אחת לא ייקלטו בסורק שמוגדר לערכה אחרת.
  // 4x4 נבחרה לפי הבדיקות הסינתטיות: תאים גדולים יותר = טווח ארוך יותר (ראו tests/RESULTS.md)
  OY.ACTIVE_SET = '4x4';

  OY.LETTERS = ['A', 'B', 'C', 'D'];

  // מחזיר מטריצת ביטים n×n (1 = לבן) של כרטיס מספר cardNo (1..40)
  OY.cardBits = function (setName, cardNo) {
    var set = OY.CARD_SETS[setName];
    var n = Math.sqrt(set.nBits);
    var s = set.codes[cardNo - 1].toString(2);
    while (s.length < set.nBits) s = '0' + s;
    var rows = [];
    for (var i = 0; i < n; i++) rows.push(s.slice(i * n, i * n + n).split('').map(Number));
    return rows;
  };

  // רושם את הערכה כמילון ב-js-aruco2 ומחזיר את שם המילון
  OY.registerDictionary = function (AR, setName) {
    var set = OY.CARD_SETS[setName];
    var name = 'OY_' + setName;
    if (!AR.DICTIONARIES[name]) {
      AR.DICTIONARIES[name] = { nBits: set.nBits, tau: set.tau, codeList: set.codes.slice() };
    }
    return name;
  };
})(typeof self !== 'undefined' ? self : this);
