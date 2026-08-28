/* 工具函数与全局常量 */
const GW = 960; // 画布逻辑宽度
const GH = 540; // 画布逻辑高度

const U = {
  rand: (a, b) => a + Math.random() * (b - a),
  randInt: (a, b) => Math.floor(U.rand(a, b + 1)),
  pick: (arr) => arr[Math.floor(Math.random() * arr.length)],
  clamp: (v, a, b) => (v < a ? a : v > b ? b : v),
  lerp: (a, b, t) => a + (b - a) * t,
  dist: (x1, y1, x2, y2) => Math.hypot(x2 - x1, y2 - y1),
  TAU: Math.PI * 2,
  // 颜色明暗：amt 负数变暗、正数变亮
  shade(hex, amt) {
    let c = (hex || '#ffffff').replace('#', '');
    if (c.length === 3) c = c[0] + c[0] + c[1] + c[1] + c[2] + c[2];
    const r0 = parseInt(c.substr(0, 2), 16);
    const g0 = parseInt(c.substr(2, 2), 16);
    const b0 = parseInt(c.substr(4, 2), 16);
    let r, g, b;
    if (amt < 0) {
      const k = (100 + amt) / 100;
      r = Math.round(r0 * k); g = Math.round(g0 * k); b = Math.round(b0 * k);
    } else {
      r = Math.round(r0 + (255 - r0) * amt / 100);
      g = Math.round(g0 + (255 - g0) * amt / 100);
      b = Math.round(b0 + (255 - b0) * amt / 100);
    }
    return 'rgb(' + r + ',' + g + ',' + b + ')';
  },
};

/* localStorage 封装 */
const Store = {
  get(k, def) {
    try {
      const v = localStorage.getItem(k);
      return v === null ? def : JSON.parse(v);
    } catch (e) { return def; }
  },
  set(k, v) {
    try { localStorage.setItem(k, JSON.stringify(v)); } catch (e) {}
  },
};
