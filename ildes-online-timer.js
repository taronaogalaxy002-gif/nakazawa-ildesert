/*
 * オンライン時だけの制限時間表示 (アーケード風の大きな秒数)
 *  - オフラインでは表示もしないし (DOM にも置かない)、時間切れも起きない
 *  - 残り時間は「締め切り時刻」から毎回計算する (画面を裏に回してもずれない)
 *  - 通信対戦では、ホストが決めた締め切りと時計の差 (offsetMs) を渡せば全員同じ秒数になる
 *  - holdAtZero を true にすると、0 で止まって点滅するだけ (画面は勝手に進めない)
 */
(function (root) {
  'use strict';
  var ILDES = root.ILDES || (root.ILDES = {});

  // 画面ごとの持ち時間 (秒)。ここを変えれば全画面に反映される。
  var LIMITS = { car: 45, course: 30, ready: 20, result: 30 };
  var WARN_SECONDS = 10;

  var CSS = [
    '.ildes-timer{display:flex;align-items:flex-end;gap:8px;color:#f4f5f7;line-height:1}',
    '.ildes-timer[hidden]{display:none}',
    '.ildes-timer__label{font-size:13px;color:#9aa0ab;padding-bottom:8px}',
    '.ildes-timer__box{display:flex;flex-direction:column;gap:4px;min-width:80px}',
    '.ildes-timer__digits{font:900 52px/1 "Roboto Condensed","Arial Narrow",system-ui,sans-serif;',
    'font-variant-numeric:tabular-nums;text-align:right;padding-right:8px}',
    '.ildes-timer__bar{height:4px;background:#2a2e38}',
    '.ildes-timer__fill{height:4px;background:#f4f5f7;transform-origin:right center}',
    '.ildes-timer.is-warn .ildes-timer__digits{color:#ff3b30}',
    '.ildes-timer.is-warn .ildes-timer__fill{background:#ff3b30}',
    '.ildes-timer.is-tick .ildes-timer__digits{animation:ildes-tick .3s ease-out}',
    '.ildes-timer.is-expired .ildes-timer__digits{animation:ildes-blink .8s steps(2,start) infinite}',
    '@keyframes ildes-blink{to{opacity:.25}}',
    '@keyframes ildes-tick{from{transform:scale(1.25)}to{transform:scale(1)}}',
    '@media (prefers-reduced-motion:reduce){.ildes-timer.is-tick .ildes-timer__digits{animation:none}}'
  ].join('');

  function injectCss() {
    if (document.getElementById('ildes-timer-css')) return;
    var style = document.createElement('style');
    style.id = 'ildes-timer-css';
    style.textContent = CSS;
    document.head.appendChild(style);
  }

  /**
   * opts = { mount, onExpire(key), onSecond(secondsLeft, key), offsetMs }
   */
  function create(opts) {
    injectCss();
    var el = document.createElement('div');
    el.className = 'ildes-timer';
    el.hidden = true;
    el.setAttribute('role', 'timer');
    el.innerHTML = '<span class="ildes-timer__label">残り</span><span class="ildes-timer__box">' +
      '<span class="ildes-timer__digits">0</span><span class="ildes-timer__bar">' +
      '<div class="ildes-timer__fill"></div></span></span>';
    var digits = el.querySelector('.ildes-timer__digits');
    var fill = el.querySelector('.ildes-timer__fill');

    var online = false;
    var offset = opts.offsetMs || 0;
    var state = null;      // { key, deadline, totalMs, lastSecond }
    var interval = null;

    function now() { return Date.now() + offset; }

    function stop() {
      if (interval !== null) clearInterval(interval);
      interval = null;
      state = null;
      el.hidden = true;
      el.remove();                 // オフラインの画面には DOM にも残さない
      el.classList.remove('is-warn', 'is-tick', 'is-expired');
    }

    function update() {
      if (!state) return;
      var left = Math.max(0, state.deadline - now());
      var sec = Math.ceil(left / 1000);
      fill.style.transform = 'scaleX(' + Math.min(1, left / state.totalMs) + ')';
      if (sec !== state.lastSecond) {
        state.lastSecond = sec;
        digits.textContent = String(sec);
        el.classList.toggle('is-warn', sec <= WARN_SECONDS);
        el.classList.remove('is-tick');
        if (sec <= WARN_SECONDS && sec > 0) {
          void el.offsetWidth;          // アニメーションを毎秒やり直す
          el.classList.add('is-tick');
        }
        if (opts.onSecond && sec > 0) opts.onSecond(sec, state.key);
      }
      if (left <= 0 && !state.expired) {
        var key = state.key;
        if (opts.holdAtZero) {
          state.expired = true;
          clearInterval(interval);
          interval = null;
          el.classList.remove('is-tick');
          el.classList.add('is-expired');
        } else {
          stop();
        }
        if (opts.onExpire) opts.onExpire(key);
      }
    }

    function start(key, options) {
      options = options || {};
      stop();
      if (!online) return null;
      var seconds = options.seconds || LIMITS[key];
      if (!seconds && !options.deadline) return null;   // 持ち時間の無い画面
      var deadline = options.deadline || now() + seconds * 1000;
      state = { key: key, deadline: deadline, totalMs: (seconds || LIMITS[key]) * 1000, lastSecond: null };
      el.hidden = false;
      if (!el.parentNode) opts.mount.appendChild(el);
      update();
      if (state && !state.expired) interval = setInterval(update, 100);
      return deadline;
    }

    document.addEventListener('visibilitychange', update);

    return {
      setOnline: function (value) { online = !!value; if (!online) stop(); },
      isOnline: function () { return online; },
      setOffset: function (ms) { offset = ms; update(); },
      start: start,
      stop: stop,
      /** 残りを短くする (見本・テスト用) */
      shorten: function (seconds) {
        if (!state) return;
        state.deadline = Math.min(state.deadline, now() + seconds * 1000);
        update();
      },
      remainingMs: function () { return state ? Math.max(0, state.deadline - now()) : null; },
      current: function () { return state ? { key: state.key, deadline: state.deadline } : null; },
      destroy: function () {
        stop();
        document.removeEventListener('visibilitychange', update);
        el.remove();
      }
    };
  }

  ILDES.onlineTimer = { create: create, LIMITS: LIMITS, WARN_SECONDS: WARN_SECONDS };
})(typeof globalThis !== 'undefined' ? globalThis : this);
