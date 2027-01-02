/*
 * 筐体の質感 (ポスター面、舞台の暗さ、ロゴの透かし、黒い外枠)。見た目は menu-skin.css。
 * SCREENS に「画面名: 系統」を足すと、その画面にだけ質感が付く。
 * 今は実験場のカスタマイズ画面だけ。
 * レース中の画面でも、grade と focus(車の位置) はそのまま使える。
 */
(function (root) {
  'use strict';
  var ILDES = root.ILDES || (root.ILDES = {});
  var S = ILDES.screen;

  var SCREENS = { custom: 'garage' };
  var stage, els = {}, xc = 230, size = { W: 852, bx: 0, by: 0 };

  function make(tag, id, html) {
    var n = document.createElement(tag);
    n.id = id;
    n.setAttribute('aria-hidden', 'true');
    if (html) n.innerHTML = html;
    return n;
  }
  /** 左の面の奥に描く、大きなホイールの線画 */
  function wheelArt() {
    var s = '<circle cx="120" cy="120" r="116"/><circle cx="120" cy="120" r="104"/><circle cx="120" cy="120" r="82"/><circle cx="120" cy="120" r="74"/><circle cx="120" cy="120" r="20"/><circle cx="120" cy="120" r="9"/>';
    for (var i = 0; i < 5; i++) s += '<path d="M109 103L96 48h48l-13 55" transform="rotate(' + i * 72 + ' 120 120)"/>';
    for (var k = 0; k < 44; k++) s += '<path d="M120 6l5 10" transform="rotate(' + (k * 360 / 44) + ' 120 120)"/>';
    return '<svg class="bigwheel" viewBox="0 0 240 240" aria-hidden="true">' + s + '</svg>';
  }

  function mount(host) {
    stage = host;
    var before = stage.querySelector('#screen');
    els.grade = make('div', 'grade');
    els.wm = make('img', 'wm');     // ゲームのロゴは画面の下
    els.wm.alt = '';
    els.wm.src = 'logo.webp';
    els.wm.onerror = function () { els.wm.style.display = 'none'; };
    els.poster = make('div', 'poster', '<i class="tone"></i>' + wheelArt() + '<img class="line" alt=""><i class="streak"></i>');
    els.edge = make('div', 'edge');
    els.side = make('div', 'side2', '<i class="tone"></i>');     // 右の紙の面 (奥の景色を斜めの窓にする)
    els.edge2 = make('div', 'edge2');
    els.rim = make('div', 'rim', '<i></i><i></i><i></i><i></i>');
    [els.grade, els.poster, els.edge, els.side, els.edge2, els.wm].forEach(function (n) { stage.insertBefore(n, before); });
    stage.insertBefore(els.rim, stage.querySelector('#flash'));
    els.line = els.poster.querySelector('.line');
  }

  /** 舞台の大きさが変わるたびに、斜めの面の形を作り直す */
  function layout(W, bx, by) {
    size = { W: W, bx: bx, by: by };
    if (!stage) return;
    xc = Math.round(Math.min(236, W * 0.27));       // 面の幅: 舞台の高さの中央で、横幅の 27%
    var mid = 196.5 + by;                           // はみ出しを含む面の中で、舞台の中央の高さ
    var h = 393 + 2 * by;
    var top = xc + bx + mid * S.TAN, bottom = xc + bx - (h - mid) * S.TAN;
    els.poster.style.width = Math.ceil(top) + 'px';
    els.poster.style.clipPath = 'polygon(0 0,' + top.toFixed(1) + 'px 0,' + bottom.toFixed(1) + 'px 100%,0 100%)';
    els.edge.style.left = (xc - 8) + 'px';
    // 右の面: 上は 18px、下へ行くほど斜めに広がる
    var topW = 18, botW = topW + h * S.TAN, sw = Math.ceil(botW + bx);
    els.side.style.width = sw + 'px';
    els.side.style.clipPath = 'polygon(' + (sw - topW - bx).toFixed(1) + 'px 0,100% 0,100% 100%,' + (sw - botW - bx).toFixed(1) + 'px 100%)';
    els.edge2.style.left = (W - topW - (196.5 + by) * S.TAN - 6).toFixed(1) + 'px';
    stage.style.setProperty('--xp', xc + 'px');
  }

  // 質感の強さ。'120' = 試作中の濃い版、'' = うるさい所を引いた版 (最後の版で使う)
  var AMP = '120';
  function apply(name) {
    var family = SCREENS[name];
    if (family) { stage.dataset.skin = 'a'; stage.dataset.family = family; }
    else { delete stage.dataset.skin; delete stage.dataset.family; }
    if (family && AMP) stage.dataset.amp = AMP; else delete stage.dataset.amp;
  }
  function car(id) {
    var src = 'skin-line-' + id + '.png';
    if (els.line.getAttribute('src') !== src) els.line.src = src;
  }
  /** 周辺を落とす中心を、車の位置に合わせる (舞台の座標の四角) */
  function focus(r) {
    if (!r || !stage) return;
    stage.style.setProperty('--vx', Math.round((r.x0 + r.x1) / 2) + 'px');
    stage.style.setProperty('--vy', Math.round((r.y0 + r.y1) / 2) + 'px');
  }
  /** 質感を付けた画面のカードは少し低くして、下にロゴの場所を作る */
  function cardSize(kind) {
    return kind === 'row' && stage && stage.dataset.skin ? { cardW: 134, cardH: 80, gap: 5, selectedScale: 1.2 } : null;
  }
  /** 系統ごとのカメラ: 低い目線と広い画角で、天井の梁と吊り灯まで入れる */
  var CAMERAS = { garage: { pos: [0, 1.5, 10], look: [0, 1.15, 0], fov: 52 } };
  /** 確認用: 面の境界の x (舞台の座標) */
  function boundary() { return { top: xc + 196.5 * S.TAN, mid: xc, bottom: xc - 196.5 * S.TAN }; }

  ILDES.skin = { screens: SCREENS, mount: mount, layout: layout, apply: apply, car: car, focus: focus, cardSize: cardSize, cameras: CAMERAS, boundary: boundary };
})(typeof globalThis !== 'undefined' ? globalThis : this);
