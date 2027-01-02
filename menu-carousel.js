/*
 * 下段カード列
 *  - 傾き: しきい値を超えると1枚進む。倒し続けると角度に応じた速さで流れ、戻すと一番近いカードに吸い付く
 *  - 指のドラッグ、ホイール、矢印キー、タップにも対応
 *  - 並べ方は3種類:
 *      row     … 輪になって流れる。両端のカードは画面の外へ切れる。選択中の左右に矢印
 *      static  … 少ない枚数を中央に並べる (設定の4つ)
 *      compact … 操作ボタン (2〜3個以下の画面)
 *  - カードの間の見た目の隙間はどこも同じ
 */
(function (root) {
  'use strict';
  var ILDES = root.ILDES || (root.ILDES = {});

  var CFG = {
    omega: 30,              // 吸い付きのばねの強さ (1/秒)。大きいほど速い
    holdMs: 380,            // 倒し続けてから流れ始めるまで
    speedMin: 2, speedMax: 7, // 流れる速さ (枚/秒)
    releaseRatio: 0.6,      // しきい値のこの割合まで戻すと「止めた」とみなす
    kinds: {
      row: { cardW: 148, cardH: 92, gap: 5, selectedScale: 1.2 },
      static: { cardW: 132, cardH: 80, gap: 6, selectedScale: 1.1 },
      compact: { cardW: 176, cardH: 46, gap: 10, selectedScale: 1.06 }
    }
  };
  var G = CFG.kinds.row;    // 今の並べ方の寸法
  var ARROW = '<svg viewBox="0 0 22 30" aria-hidden="true"><path d="M19 3L3 15l16 12z"/></svg>';

  function mod(a, n) { return ((a % n) + n) % n; }
  function clamp(v, a, b) { return v < a ? a : v > b ? b : v; }

  /** 斜めの辺が横にずれる量 */
  function cut() { return G.cardH * (ILDES.screen ? ILDES.screen.TAN : Math.tan(14 * Math.PI / 180)); }
  /** 大きさ a (左) と b (右) のカードを、隙間をそろえて並べる時の中心の間隔 */
  function spacing(a, b) { return G.gap + G.cardW * (a + b) / 2 - a * cut(); }

  /** 輪になる時の、選んでいるカードから k 枚目の中心 */
  function slot(k) {
    var s = G.selectedScale;
    if (k === 0) return 0;
    if (k > 0) return spacing(s, 1) + (k - 1) * spacing(1, 1);
    return -(spacing(1, s) + (-k - 1) * spacing(1, 1));
  }

  function create(opts) {
    var host = opts.host, stageW = opts.width || 852, bleed = 0;
    var items = [], nodes = [], arrows = [], n = 0, m = 0, wrapMode = false;
    var pos = 0, vel = 0, target = 0, index = 0;
    var tilt = { engaged: false, dir: 0, held: 0, flowing: false, needCenter: false };
    var drag = null;

    function step() { return spacing(1, 1); }
    function clampTarget(t) { return wrapMode ? t : clamp(t, 0, n - 1); }

    function place(i, x, scale, shown, d, lean) {
      var el = nodes[i];
      var t = 'translate3d(' + (x - G.cardW / 2).toFixed(2) + 'px,0,0) scale(' + scale.toFixed(3) + ')';
      var on = Math.abs(d) < 0.5;
      if (on && lean) t += ' perspective(520px) rotateY(' + (lean.x * 12).toFixed(2) + 'deg) rotateX(' + (-lean.y * 6).toFixed(2) + 'deg)';
      el.style.transform = t;
      el.style.visibility = shown ? '' : 'hidden';
      el.style.zIndex = String(100 - Math.round(Math.abs(d) * 10));
      el.classList.toggle('is-on', on);
    }

    function scaleAt(d) { return 1 + (G.selectedScale - 1) * Math.max(0, 1 - Math.abs(d)); }

    function layout(lean) {
      var i, d, centerX = stageW / 2;
      if (wrapMode) {
        var reach = stageW / 2 + bleed + G.cardW / 2 + 4;     // 画面の外に出たカードは描かない
        for (i = 0; i < nodes.length; i++) {
          d = mod(i - pos + m / 2, m) - m / 2;
          var lo = Math.floor(d), f = d - lo;
          var c = slot(lo) + (slot(lo + 1) - slot(lo)) * f;
          place(i, centerX + c, scaleAt(d), Math.abs(c) < reach, d, lean);
        }
        var half = G.cardW * G.selectedScale / 2;
        arrows[0].style.left = (centerX - half + 2) + 'px';
        arrows[1].style.left = (centerX + half - 2) + 'px';
        return;
      }
      var centers = [], scales = [];
      for (i = 0; i < nodes.length; i++) {
        scales.push(scaleAt(i - pos));
        centers.push(i ? centers[i - 1] + spacing(scales[i - 1], scales[i]) : 0);
      }
      var left = centers[0] - G.cardW * scales[0] / 2;
      var right = centers[n - 1] + G.cardW * scales[n - 1] / 2;
      for (i = 0; i < nodes.length; i++) place(i, centerX + centers[i] - (left + right) / 2, scales[i], true, i - pos, lean);
    }

    function sync(source) {
      var next = mod(Math.round(pos), n);
      if (!wrapMode) next = clamp(Math.round(pos), 0, n - 1);
      if (next !== index) {
        index = next;
        opts.onChange(index, source);
      }
    }

    function goTo(i) {
      var cur = Math.round(pos);
      if (wrapMode) {
        var d = mod(i - cur + Math.floor(n / 2), n) - Math.floor(n / 2);
        target = cur + d;
      } else target = clampTarget(i);
    }

    function tap(k) {
      if (drag && drag.moved) return;
      var i = k % n;
      if (wrapMode) {
        var cur = Math.round(pos), d = mod(k - cur + Math.floor(m / 2), m) - Math.floor(m / 2);
        if (d === 0) opts.onConfirm(index);
        else target = cur + d;
        return;
      }
      if (i === index) { opts.onConfirm(index); return; }
      goTo(i);
      if (opts.direct && opts.direct()) opts.onConfirm(i);   // 設定の画面は1回の操作で実行する
    }

    var api = {
      CFG: CFG,
      set: function (list, startIndex, kind) {
        items = list;
        n = list.length;
        kind = kind || (n >= 5 ? 'row' : 'static');
        G = (opts.size && opts.size(kind)) || CFG.kinds[kind];     // 質感を付けた画面は寸法を変えられる
        wrapMode = kind === 'row';
        // 輪の時は同じ並びを繰り返して、画面の端まで必ず次のカードがあるようにする
        m = wrapMode ? n * Math.ceil(11 / n) : n;
        host.textContent = '';
        host.setAttribute('data-kind', kind);
        nodes = [];
        for (var k = 0; k < m; k++) (function (k) {
          var el = opts.render(items[k % n], k % n, kind);
          el.addEventListener('click', function () { tap(k); });
          if (k >= n) { el.setAttribute('aria-hidden', 'true'); el.tabIndex = -1; }
          nodes.push(el);
          host.appendChild(el);
        })(k);
        arrows = !wrapMode ? [] : [-1, 1].map(function (dir) {
          var b = document.createElement('button');
          b.type = 'button';
          b.className = 'arrow';
          b.setAttribute('aria-label', dir < 0 ? '前へ' : '次へ');
          b.innerHTML = ARROW;
          if (dir > 0) b.firstElementChild.style.transform = 'scaleX(-1)';
          b.addEventListener('click', function () { opts.onArrow(dir); });
          host.appendChild(b);
          return b;
        });
        pos = target = index = clamp(startIndex || 0, 0, n - 1);
        vel = 0;
        tilt.engaged = tilt.flowing = false;
        tilt.needCenter = true;     // 倒したまま画面が変わっても流れ出さない
        layout(null);
      },
      /** 舞台の横幅と、舞台の外にはみ出して描く幅が変わった時 */
      resize: function (width, extra) { stageW = width; bleed = extra || 0; if (n) layout(null); },
      index: function () { return index; },
      count: function () { return n; },
      node: function (i) { var k = mod(Math.round(pos), m); return k % n === i ? nodes[k] : nodes[i]; },
      move: function (dir) { target = clampTarget(Math.round(target) + dir); },
      goTo: goTo,
      settled: function () { return !drag && !tilt.flowing && Math.abs(pos - target) < 0.02 && Math.abs(vel) < 0.2; },
      /** タップ直後などに傾きを一時停止する */
      centerFirst: function () { tilt.engaged = tilt.flowing = false; tilt.needCenter = true; target = clampTarget(Math.round(pos)); },

      dragStart: function (x) { drag = { x: x, start: pos, last: x, time: performance.now(), v: 0, moved: false }; },
      dragMove: function (x) {
        if (!drag) return;
        var now = performance.now();
        var dx = x - drag.x;
        if (Math.abs(dx) > 8) drag.moved = true;
        if (!drag.moved) return;
        drag.v = -(x - drag.last) / step() / Math.max(0.008, (now - drag.time) / 1000);
        drag.last = x;
        drag.time = now;
        pos = drag.start - dx / step();
        if (!wrapMode) pos = clamp(pos, -0.3, n - 0.7);
        target = clampTarget(Math.round(pos));
        sync('drag');
      },
      dragEnd: function () {
        if (!drag) return;
        if (drag.moved) target = clampTarget(Math.round(pos + clamp(drag.v * 0.12, -2, 2)));
        var d = drag;
        setTimeout(function () { if (drag === d) drag = null; }, 0);
        d.done = true;
      },

      /** 毎フレーム。angle: 傾き角(度)。stepDeg/maxDeg: 感度と最大角度 */
      update: function (dt, angle, stepDeg, maxDeg, lean) {
        if (!n) return;
        var a = Math.abs(angle), dir = Math.sign(angle);
        if (tilt.needCenter) {
          if (a < stepDeg * CFG.releaseRatio) tilt.needCenter = false;
        } else if (!tilt.engaged && a >= stepDeg) {
          tilt.engaged = true;
          tilt.dir = dir;
          tilt.held = 0;
          target = clampTarget(Math.round(target) + dir);
        } else if (tilt.engaged && a >= stepDeg * CFG.releaseRatio && dir === tilt.dir) {
          tilt.held += dt * 1000;
          if (tilt.held > CFG.holdMs) {
            tilt.flowing = true;
            var k = clamp((a - stepDeg) / Math.max(1, maxDeg - stepDeg), 0, 1);
            vel = tilt.dir * (CFG.speedMin + (CFG.speedMax - CFG.speedMin) * k);
          }
        } else if (tilt.engaged) {
          if (tilt.flowing) target = clampTarget(Math.round(pos));
          tilt.engaged = tilt.flowing = false;
        }

        if (tilt.flowing) {
          pos += vel * dt;
          if (!wrapMode) pos = clamp(pos, 0, n - 1);
          target = Math.round(pos);
          sync('tilt');
        } else if (!drag || drag.done) {
          // 臨界減衰のばね (行き過ぎて戻る動きをしない)
          var steps = Math.ceil(dt / 0.008), h = dt / steps;
          for (var s = 0; s < steps; s++) {
            vel += (CFG.omega * CFG.omega * (target - pos) - 2 * CFG.omega * vel) * h;
            pos += vel * h;
          }
          if (Math.abs(target - pos) < 0.001 && Math.abs(vel) < 0.01) { pos = target; vel = 0; }
          sync('snap');
        }
        layout(lean);
      }
    };
    return api;
  }

  ILDES.carousel = { create: create, CFG: CFG };
})(typeof globalThis !== 'undefined' ? globalThis : this);
