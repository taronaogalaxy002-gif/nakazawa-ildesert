/*
 * 下段カード列
 *  - 傾き: しきい値を超えると1枚進む。倒し続けると角度に応じた速さで流れ、戻すと一番近いカードに吸い付く
 *  - 指のドラッグ、ホイール、矢印キー、タップにも対応
 *  - 5枚以上は輪になって流れる。4枚以下は端で止まる (同じカードを繰り返し見せない)
 */
(function (root) {
  'use strict';
  var ILDES = root.ILDES || (root.ILDES = {});

  var CFG = {
    cardW: 208, cardH: 68, gap: -6,
    omega: 30,              // 吸い付きのばねの強さ (1/秒)。大きいほど速い
    holdMs: 380,            // 倒し続けてから流れ始めるまで
    speedMin: 2, speedMax: 7, // 流れる速さ (枚/秒)
    releaseRatio: 0.6,      // しきい値のこの割合まで戻すと「止めた」とみなす
    selectedScale: 1.15
  };

  function mod(a, n) { return ((a % n) + n) % n; }

  function create(opts) {
    var host = opts.host, centerX = opts.centerX;
    var items = [], nodes = [], n = 0, wrapMode = false;
    var pos = 0, vel = 0, target = 0, index = 0;
    var step = CFG.cardW + CFG.gap;
    var tilt = { engaged: false, dir: 0, held: 0, flowing: false, needCenter: false };
    var drag = null;

    function clampTarget(t) { return wrapMode ? t : Math.max(0, Math.min(n - 1, t)); }

    function layout(lean) {
      for (var i = 0; i < nodes.length; i++) {
        var d = i - pos;
        if (wrapMode) d = mod(d + n / 2, n) - n / 2;
        var near = Math.max(0, 1 - Math.abs(d));
        var scale = 1 + (CFG.selectedScale - 1) * near;
        var x = centerX + d * step + Math.sign(d) * Math.min(1, Math.abs(d)) * 16 - CFG.cardW / 2;
        var el = nodes[i];
        var t = 'translate3d(' + x.toFixed(1) + 'px,0,0) scale(' + scale.toFixed(3) + ')';
        var on = Math.abs(d) < 0.5;
        if (on && lean) {
          t += ' perspective(520px) rotateY(' + (lean.x * 12).toFixed(2) + 'deg) rotateX(' + (-lean.y * 6).toFixed(2) + 'deg)';
          el.style.setProperty('--glare', (50 - lean.x * 70).toFixed(1) + '%');
          el.style.setProperty('--glow', (0.6 + Math.abs(lean.x) * 0.4).toFixed(2));
        }
        el.style.transform = t;
        el.style.zIndex = String(100 - Math.round(Math.abs(d) * 10));
        el.classList.toggle('is-on', on);
      }
    }

    function sync(source) {
      var next = mod(Math.round(pos), n);
      if (!wrapMode) next = Math.max(0, Math.min(n - 1, Math.round(pos)));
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

    var api = {
      CFG: CFG,
      set: function (list, startIndex) {
        items = list;
        n = list.length;
        wrapMode = n >= 5;
        host.textContent = '';
        nodes = list.map(function (item, i) {
          var el = opts.render(item, i);
          el.addEventListener('click', function () {
            if (drag && drag.moved) return;
            if (i === index) opts.onConfirm(index);
            else goTo(i);
          });
          host.appendChild(el);
          return el;
        });
        pos = target = index = Math.max(0, Math.min(n - 1, startIndex || 0));
        vel = 0;
        tilt.engaged = tilt.flowing = false;
        tilt.needCenter = true;     // 倒したまま画面が変わっても流れ出さない
        layout(null);
      },
      index: function () { return index; },
      count: function () { return n; },
      node: function (i) { return nodes[i]; },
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
        drag.v = -(x - drag.last) / step / Math.max(0.008, (now - drag.time) / 1000);
        drag.last = x;
        drag.time = now;
        pos = drag.start - dx / step;
        if (!wrapMode) pos = Math.max(-0.3, Math.min(n - 0.7, pos));
        target = clampTarget(Math.round(pos));
        sync('drag');
      },
      dragEnd: function () {
        if (!drag) return;
        if (drag.moved) target = clampTarget(Math.round(pos + Math.max(-2, Math.min(2, drag.v * 0.12))));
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
            var k = Math.max(0, Math.min(1, (a - stepDeg) / Math.max(1, maxDeg - stepDeg)));
            vel = tilt.dir * (CFG.speedMin + (CFG.speedMax - CFG.speedMin) * k);
          }
        } else if (tilt.engaged) {
          if (tilt.flowing) target = clampTarget(Math.round(pos));
          tilt.engaged = tilt.flowing = false;
        }

        if (tilt.flowing) {
          pos += vel * dt;
          if (!wrapMode) pos = Math.max(0, Math.min(n - 1, pos));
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
