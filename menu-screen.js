/*
 * 画面の寸法
 *  - 高さ 393 を基準に拡大縮小する。横幅は 699 (16:9) 〜 932 (21:9) の間で伸び縮みする
 *  - それより横長なら左右に、縦長に近ければ上下に地模様の余白ができる
 *  - 縦持ちの時は 90 度回して横画面にする。向きは重力から判断し、手でも反転できる
 *  - 端末の名前やブラウザの種類は見ない (大きさと、使える機能だけで決める)
 */
(function (root) {
  'use strict';
  var ILDES = root.ILDES || (root.ILDES = {});

  var H = 393, MIN_W = 699, MAX_W = 932;
  var SLANT = 14;                                   // 斜めの切り取りの角度 (全画面で共通)
  var TAN = Math.tan(SLANT * Math.PI / 180);

  /** frameW, frameH: セーフエリアの内側の大きさ */
  function fit(frameW, frameH) {
    var portrait = frameH > frameW;
    var long = portrait ? frameH : frameW, short = portrait ? frameW : frameH;
    var k = short / H, w = long / k;
    if (w < MIN_W) { w = MIN_W; k = long / MIN_W; }
    return { W: Math.min(MAX_W, Math.floor(w + 0.01)), k: k, portrait: portrait };
  }

  function panelWidth(W) { return Math.min(236, Math.floor(W * 0.28)); }

  /**
   * 縦持ち表示のまま端末を横にした時、どちら向きに回すか。
   * g: 端末座標の重力, angle: screen.orientation.angle。戻り値: 1 (時計回りに90度), -1, 0 (判断しない)
   */
  function holding(g, angle) {
    if (!g) return 0;
    var a = (angle || 0) * Math.PI / 180;
    var sx = g[0] * Math.cos(a) - g[1] * Math.sin(a);
    var sy = g[0] * Math.sin(a) + g[1] * Math.cos(a);
    if (Math.abs(sx) > 0.7 && Math.abs(sx) > Math.abs(sy) * 1.5) return sx < 0 ? 1 : -1;
    return 0;
  }

  /** 画面上の点 (中心からの差) を、回転を考えて舞台の座標へ */
  function toStage(dx, dy, v) {
    var x, y;
    if (!v.portrait) { x = dx / v.k; y = dy / v.k; }
    else if (v.dir > 0) { x = dy / v.k; y = -dx / v.k; }
    else { x = -dy / v.k; y = dx / v.k; }
    return { x: x + v.W / 2, y: y + H / 2 };
  }

  /* 画面ごとの、車を収める枠 [左, 上, 右, 下]。左は暗い情報ゾーン、下はカード列を避ける */
  var FRAMES = {
    mode: function (W) { return [172, 58, W - 44, 220]; },
    modeLocked: function (W) { return [172, 84, W - 44, 220]; },
    car: function (W) { return [206, 54, W - 48, 198]; },
    carOnline: function (W) { return [128, 56, W - 40, 214]; },
    course: function (W) { return [208, 56, W - 90, 218]; },
    ready: function (W) { return [240, 56, W - 40, 238]; },
    custom: function (W) { return [240, 94, W - 128, 214]; },
    room: function (W) { return [90, 128, W - 90, 254]; },
    settings: function (W) { return [10, 62, W - 344, 234]; },
    title: function (W) { return [W / 2 - 300, 178, W / 2 + 300, 328]; },
    name: function (W) { return [W / 2 - 200, 186, W / 2 + 200, 252]; }
  };
  function box(key, W) {
    var f = FRAMES[key];
    if (!f) return null;
    var b = f(W);
    return { x0: b[0], y0: b[1], x1: b[2], y1: b[3] };
  }

  ILDES.screen = { H: H, MIN_W: MIN_W, MAX_W: MAX_W, SLANT: SLANT, TAN: TAN,
    fit: fit, panelWidth: panelWidth, holding: holding, toStage: toStage, box: box };
})(typeof globalThis !== 'undefined' ? globalThis : this);
