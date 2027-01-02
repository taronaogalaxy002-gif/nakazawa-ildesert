/*
 * カードの絵の部分。絵があるものは「その場面の絵 + 車」だけで見せ、記号のアイコンは重ねない。
 * 絵が無い項目だけ、このゲーム用の太い図案か、大きな短い文字を使う。
 * 戻り値は HTML (カードの絵の枠の中に入れる)。車の画像は 522 x 150 の横向き。
 */
(function (root) {
  'use strict';
  var ILDES = root.ILDES || (root.ILDES = {});

  var BLUE = '#2b95d6', INK = '#121316';

  function bg(place) { return '<img class="bg" alt="" src="bg-' + place + '.jpg">'; }
  /** left, width は % 、bottom は px */
  function car(src, left, bottom, width, flip) {
    return '<img class="cv" alt="" src="' + src + '" style="left:' + left + '%;bottom:' + bottom + 'px;width:' + width + '%' +
      (flip ? ';transform:scaleX(-1)' : '') + '">';
  }
  function svg(w, h, inner) { return '<svg viewBox="0 0 ' + w + ' ' + h + '" width="' + w + '" height="' + h + '" aria-hidden="true">' + inner + '</svg>'; }

  /** 回転計の形の目盛り板 */
  function meter(color) {
    var ticks = '';
    for (var i = 0; i <= 8; i++) {
      var a = Math.PI * (1 + i / 8);
      ticks += 'M' + (50 + Math.cos(a) * 33).toFixed(1) + ' ' + (48 + Math.sin(a) * 33).toFixed(1) +
        'L' + (50 + Math.cos(a) * 41).toFixed(1) + ' ' + (48 + Math.sin(a) * 41).toFixed(1);
    }
    return svg(100, 56, '<path d="M4 54V48a46 46 0 0192 0v6z" fill="' + INK + '"/><path d="M11 48a39 39 0 0178 0" fill="none" stroke="' + color + '" stroke-width="7"/>' +
      '<path d="' + ticks + '" stroke="#fff" stroke-width="3"/><path d="M50 48L27 24" stroke="#f5c518" stroke-width="5"/><circle cx="50" cy="48" r="6" fill="#fff"/>');
  }
  /** 正面から見たホイール (タイヤ + 5本の太いスポーク) */
  function wheel(color) {
    var spokes = '';
    for (var i = 0; i < 5; i++) spokes += '<path d="M28 28l-4.5 -19h9z" fill="' + color + '" transform="rotate(' + i * 72 + ' 28 28)"/>';
    return svg(56, 56, '<circle cx="28" cy="28" r="27" fill="#0b0c0f"/><circle cx="28" cy="28" r="21" fill="#30343d"/>' +
      '<circle cx="28" cy="28" r="20" fill="none" stroke="' + color + '" stroke-width="3.5"/>' + spokes +
      '<circle cx="28" cy="28" r="6" fill="' + color + '" stroke="#0b0c0f" stroke-width="2"/>');
  }
  /** 運転席を後ろから見た形 (座席2つとハンドル) */
  function cockpit() {
    return svg(84, 54, '<g fill="' + BLUE + '"><path d="M8 52V26q0-12 11-12t11 12v26zM54 52V26q0-12 11-12t11 12v26z"/>' +
      '<rect x="12" y="2" width="14" height="10" rx="4"/><rect x="58" y="2" width="14" height="10" rx="4"/>' +
      '<path d="M33 52V42h18v10z"/></g><path d="M31 27a11 11 0 1022 0a11 11 0 10-22 0zM42 27v11M31 27h22" fill="none" stroke="#fff" stroke-width="4"/>');
  }
  /** 整備用の目盛り板 (設定の入口) */
  function panelArt() {
    var t = '';
    for (var i = 0; i <= 10; i++) {
      var a = Math.PI * (0.8 + i * 0.14);
      t += 'M' + (30 + Math.cos(a) * 20).toFixed(1) + ' ' + (32 + Math.sin(a) * 20).toFixed(1) +
        'L' + (30 + Math.cos(a) * 27).toFixed(1) + ' ' + (32 + Math.sin(a) * 27).toFixed(1);
    }
    return svg(108, 58, '<path d="' + t + '" stroke="' + BLUE + '" stroke-width="4"/><path d="M30 32L43 18" stroke="#fff" stroke-width="5"/><circle cx="30" cy="32" r="6" fill="' + BLUE + '"/>' +
      '<g fill="' + BLUE + '"><rect x="66" y="12" width="36" height="6"/><rect x="66" y="29" width="36" height="6"/><rect x="66" y="46" width="36" height="6"/></g>' +
      '<g fill="#fff"><rect x="88" y="8" width="7" height="14"/><rect x="72" y="25" width="7" height="14"/><rect x="92" y="42" width="7" height="14"/></g>');
  }

  /** 水準器: 真ん中の泡と、左右の目印 */
  function level() {
    return svg(108, 46, '<rect x="4" y="13" width="100" height="20" rx="10" fill="' + BLUE + '"/><circle cx="54" cy="23" r="8" fill="#fff"/>' +
      '<path d="M41 13v20M67 13v20" stroke="' + INK + '" stroke-width="3"/><path d="M54 2l6 8H48zM54 44l6-8H48z" fill="#fff"/>');
  }
  /** ジャイロ: 重なった3つの輪 */
  function gyro() {
    return svg(72, 52, '<g fill="none" stroke="' + BLUE + '" stroke-width="5"><circle cx="36" cy="26" r="22"/><ellipse cx="36" cy="26" rx="22" ry="8" transform="rotate(-24 36 26)"/></g>' +
      '<ellipse cx="36" cy="26" rx="8" ry="22" transform="rotate(-24 36 26)" fill="none" stroke="#fff" stroke-width="3"/><circle cx="36" cy="26" r="6" fill="#fff"/>');
  }
  /** この画面の左上にある名札の形 */
  function nameplate() {
    return svg(108, 44, '<path d="M4 6h100l-9 32H4z" fill="' + BLUE + '"/><rect x="11" y="12" width="20" height="20" fill="#fff"/>' +
      '<path d="M39 16h40v6H39zM39 26h28v4H39z" fill="' + INK + '"/>');
  }
  /** 4本のつまみが全部、真ん中にそろった形 */
  function defaults() {
    var s = '';
    for (var i = 0; i < 4; i++) s += '<rect x="' + (13 + i * 22) + '" y="2" width="4" height="44" fill="' + BLUE + '"/><rect x="' + (7 + i * 22) + '" y="19" width="16" height="10" fill="#fff"/>';
    return svg(96, 48, s);
  }

  var ART = {
    race: function (o) { return bg('pass') + car(o.other, 46, 17, 50) + car(o.car, 9, 1, 62); },
    time: function (o) { return bg('highway') + car(o.car, 13, 3, 74); },
    online: function (o) { return bg('port') + car(o.car, 6, 5, 44, true) + car(o.other, 50, 5, 44); },
    free: function (o) { return bg('beach') + car(o.car, 15, 3, 70); },
    daily: function (o) { return bg('cape') + car(o.car, 15, 3, 70); },
    story: function (o) { return bg('onsen') + '<span class="cv" style="bottom:-3px">' + o.kent + '</span>'; },
    garage: function (o) { return bg('garage') + car(o.car, 15, 2, 70); },
    settings: function () { return panelArt(); },
    car: function (o) { return car(o.car, 11, 5, 78); },
    paint: function (o) {
      return car(o.car, 14, 14, 72) + o.colors.map(function (c, k) {
        return '<i class="swatch" style="background:' + c + ';left:calc(50% + ' + ((k - o.colors.length / 2) * 19 + 2) + 'px)"></i>';
      }).join('');
    },
    aura: function (o) {
      return (o.color ? '<i class="glow" style="background:radial-gradient(closest-side,' + o.color + ',transparent)"></i>' : '') + car(o.car, 14, 7, 72);
    },
    place: function (o) { return bg(o.place); },
    wheel: function (o) { return wheel(o.color); },
    meter: function (o) { return meter(o.color); },
    interior: function () { return cockpit(); },
    level: level, gyro: gyro, nameplate: nameplate, defaults: defaults
  };

  ILDES.cardart = {
    kinds: Object.keys(ART),
    pic: function (kind, o) { return ART[kind](o || {}); },
    meter: meter
  };
})(typeof globalThis !== 'undefined' ? globalThis : this);
