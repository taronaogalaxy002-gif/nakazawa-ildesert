/*
 * 傾き入力
 *  - 端末の向きから「重力の向き」を作り、画面の法線まわりの回転角(ハンドル角)を求める
 *  - 右回し(時計回り)が正。キャリブレーションで「今の向き」を 0 度にする
 *  - 1ユーロフィルタ: 止めている時はなめらか、速く動かした時は遅れが小さい
 *  - センサーが無い時は、ハンドルのドラッグ(setVirtual)とマウス位置(setHover)で代わりにする
 */
(function (root) {
  'use strict';
  var ILDES = root.ILDES || (root.ILDES = {});

  // 感度 1〜6: カードが1枚進む角度 / 3D・視差の応答カーブ
  var STEP_DEG = [16, 13.5, 11, 9, 7, 5.5];
  var CURVE = [2.2, 1.8, 1.5, 1.25, 1.0, 0.8];
  var MAX_DEG = [20, 30, 40, 50, 60, 75];
  var DEAD_DEG = [0, 1, 2, 3, 4, 6];
  var FILTER = { minCutoff: 1.5, beta: 0.06, dCutoff: 1.0 };   // Hz, Hz/(度/秒), Hz

  function clamp(v, a, b) { return v < a ? a : v > b ? b : v; }
  function wrap(d) { return ((d + 540) % 360) - 180; }

  /** DeviceOrientation の β,γ から端末座標系の重力方向を作る */
  function gravity(beta, gamma) {
    var b = beta * Math.PI / 180, g = gamma * Math.PI / 180;
    return [Math.sin(g) * Math.cos(b), -Math.sin(b), -Math.cos(g) * Math.cos(b)];
  }
  function anglesFromGravity(v) {
    var flat = Math.hypot(v[0], v[1]);
    return {
      roll: Math.atan2(v[0], -v[1]) * 180 / Math.PI,
      pitch: Math.atan2(v[2], flat) * 180 / Math.PI,
      flat: flat
    };
  }

  function oneEuro() {
    var x = null, dx = 0;
    function alpha(cutoff, dt) { return 1 / (1 + 1 / (2 * Math.PI * cutoff * dt)); }
    return {
      reset: function () { x = null; dx = 0; },
      push: function (value, dt) {
        if (x === null || dt <= 0) { x = value; return x; }
        var d = (value - x) / dt;
        dx += alpha(FILTER.dCutoff, dt) * (d - dx);
        x += alpha(FILTER.minCutoff + FILTER.beta * Math.abs(dx), dt) * (value - x);
        return x;
      }
    };
  }

  function create(settings) {
    var sensor = { active: false, roll: 0, pitch: 0, flat: 1 };
    var neutral = { roll: 0, pitch: 0 };
    var history = [];
    var virtual = null;           // ハンドルをドラッグしている間の角度
    var hover = { roll: 0, pitch: 0 };
    var fr = oneEuro(), fp = oneEuro();
    var value = { roll: 0, pitch: 0 };
    var holdUntil = 0, renew = false, listening = false;

    function onOrientation(e) {
      if (e.beta === null || e.gamma === null) return;
      var g = gravity(e.beta, e.gamma), a = anglesFromGravity(g);
      var first = !sensor.active;
      sensor.g = g;
      sensor.active = true;
      sensor.roll = a.roll;
      sensor.pitch = a.pitch;
      sensor.flat = a.flat;
      var t = performance.now();
      history.push({ t: t, roll: a.roll, pitch: a.pitch, flat: a.flat });
      while (history.length && t - history[0].t > 500) history.shift();
      if (first) { neutral.roll = a.roll; neutral.pitch = a.pitch; }
      if (renew && t >= holdUntil) {      // 向きが変わった後は、今の持ち方を真っ直ぐにし直す
        renew = false;
        neutral.roll = a.roll;
        neutral.pitch = a.pitch;
        history = [];
        fr.reset();
        fp.reset();
      }
    }
    function listen() {
      if (listening || !root.DeviceOrientationEvent) return;
      listening = true;
      root.addEventListener('deviceorientation', onOrientation);
    }

    return {
      /**
       * 最初のタップの中で呼ぶ。許可がなければ値が来ないだけなので、先に受け取りを始める。
       * (Chrome 151 以降にも requestPermission がある。'granted' を待って受け取ると、動かない端末が出る)
       */
      start: function () {
        var D = root.DeviceOrientationEvent;
        if (!D) return Promise.resolve(false);
        listen();
        if (typeof D.requestPermission !== 'function') return Promise.resolve(true);
        return D.requestPermission().then(function (r) { return r !== 'denied'; }).catch(function () { return false; });
      },
      /** 許可を求めずに受け取りだけ始める (縦持ちの向きの判断用) */
      listen: listen,
      hasSensor: function () { return sensor.active; },
      gravityNow: function () { return sensor.g || null; },
      /** ms の間は傾きを受けず、その後の持ち方を真っ直ぐにし直す */
      hold: function (ms) { holdUntil = performance.now() + ms; renew = true; },
      /** 今の向きを真っ直ぐにする。戻り値: 'ok' | 'flat' | 'nosensor' */
      calibrate: function () {
        if (!sensor.active) return 'nosensor';
        var t = performance.now();
        // ボタンを押した瞬間の揺れを避けて、少し前の値を平均する
        var use = history.filter(function (h) { return t - h.t >= 50 && t - h.t <= 250; });
        if (!use.length) use = [{ roll: sensor.roll, pitch: sensor.pitch, flat: sensor.flat }];
        var base = use[0].roll, r = 0, p = 0, f = 0;
        use.forEach(function (h) { r += wrap(h.roll - base); p += h.pitch; f += h.flat; });
        if (f / use.length < 0.35) return 'flat';
        neutral.roll = wrap(base + r / use.length);
        neutral.pitch = p / use.length;
        fr.reset();
        fp.reset();
        return 'ok';
      },
      setVirtual: function (deg) { virtual = deg; },
      setHover: function (roll, pitch) { hover.roll = roll; hover.pitch = pitch; },
      /** 毎フレーム呼ぶ */
      update: function (dt) {
        var roll, pitch;
        if (virtual !== null) { roll = virtual; pitch = 0; }
        else if (performance.now() < holdUntil) { roll = 0; pitch = 0; }
        else if (sensor.active) { roll = wrap(sensor.roll - neutral.roll); pitch = sensor.pitch - neutral.pitch; }
        else { roll = 0; pitch = 0; }
        value.roll = fr.push(roll, dt);
        value.pitch = fp.push(pitch, dt);
        return value;
      },
      /** カード送りに使う角度 (マウス位置は含めない) */
      stepAngle: function () { return value.roll; },
      /** 3D と視差に使う -1〜1 の値 (感度カーブと遊びを反映) */
      lean: function () {
        var max = MAX_DEG[settings.maxDeg], dead = DEAD_DEG[settings.dead];
        var roll = value.roll, pitch = value.pitch;
        if (!sensor.active && virtual === null) { roll = hover.roll; pitch = hover.pitch; }
        var n = clamp((Math.abs(roll) - dead) / Math.max(1, max - dead), 0, 1);
        return {
          x: Math.sign(roll) * Math.pow(n, CURVE[settings.sens]),
          y: clamp(pitch / 20, -1, 1)
        };
      },
      stepDeg: function () { return STEP_DEG[settings.sens]; },
      maxDeg: function () { return MAX_DEG[settings.maxDeg]; }
    };
  }

  ILDES.tilt = {
    create: create, gravity: gravity, anglesFromGravity: anglesFromGravity,
    STEP_DEG: STEP_DEG, CURVE: CURVE, MAX_DEG: MAX_DEG, DEAD_DEG: DEAD_DEG, FILTER: FILTER
  };
})(typeof globalThis !== 'undefined' ? globalThis : this);
