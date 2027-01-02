/*
 * 起動の読み込み画面
 *  - 手順を1つずつ実行し、終わった分だけ回転計の形の棒が伸びる (実際の進み具合より先へは行かない)
 *  - 手順の合間に画面を描き直すので、固まって見えない
 *  - 1つの手順が失敗しても、時間がかかりすぎても、先へ進む (呼び出し側が代わりを用意する)
 *  - 飛ばす操作はない
 */
(function (root) {
  'use strict';
  var ILDES = root.ILDES || (root.ILDES = {});

  var SEGMENTS = 32;
  var RED_FROM = 26;        // ここから先は赤い回転域
  var TIP_MS = 2600;

  function wait(ms) { return new Promise(function (done) { setTimeout(done, ms); }); }
  /** 画面を一度描かせる。裏に回っていて描画が止まる時も先へ進む */
  function paint() {
    return new Promise(function (done) {
      var finished = false;
      function end() { if (!finished) { finished = true; done(); } }
      requestAnimationFrame(function () { setTimeout(end, 0); });
      setTimeout(end, 120);
    });
  }

  /**
   * ui = { bar, percent, label, tip }  (画面の部品)
   * o = { steps:[{ label, weight, run() }], tips:[文], minMs, timeoutMs, onFail(step, error) }
   */
  function run(ui, o) {
    var i, seg;
    ui.bar.textContent = '';
    for (i = 0; i < SEGMENTS; i++) {
      seg = document.createElement('i');
      if (i >= RED_FROM) seg.className = 'red';
      seg.style.height = Math.round(20 + 36 * Math.pow(i / (SEGMENTS - 1), 1.6)) + 'px';
      ui.bar.appendChild(seg);
    }
    var total = o.steps.reduce(function (s, st) { return s + st.weight; }, 0);
    var real = 0, shown = 0, lit = -1, finished = false;
    var started = performance.now(), last = started;
    var tip = Math.floor(Math.random() * o.tips.length), tipAt = started;
    ui.tip.textContent = o.tips[tip];

    function draw(now) {
      var dt = Math.min(0.1, (now - last) / 1000);
      last = now;
      shown = Math.min(real, shown + dt * Math.max(0.45, (real - shown) * 5));
      var n = Math.round(shown * SEGMENTS);
      if (n !== lit) {
        lit = n;
        for (var k = 0; k < SEGMENTS; k++) ui.bar.children[k].classList.toggle('on', k < n);
      }
      ui.percent.textContent = Math.floor(shown * 100 + 0.001) + '%';
      if (now - tipAt > TIP_MS) {
        tipAt = now;
        tip = (tip + 1) % o.tips.length;
        ui.tip.textContent = o.tips[tip];
      }
      if (!finished) requestAnimationFrame(draw);
    }
    requestAnimationFrame(draw);

    function one(step) {
      ui.label.textContent = step.label;
      return paint().then(function () {
        var limit = new Promise(function (ok, ng) { setTimeout(function () { ng(new Error('時間切れ')); }, o.timeoutMs || 30000); });
        return Promise.race([Promise.resolve().then(step.run), limit]);
      }).catch(function (err) {
        if (o.onFail) o.onFail(step, err);
      }).then(function () { real += step.weight / total; });
    }

    return o.steps.reduce(function (chain, step) { return chain.then(function () { return one(step); }); }, Promise.resolve())
      .then(function () {
        real = 1;
        // 棒が最後まで届くのと、最短の表示時間を待つ
        function settle() {
          if (shown >= 0.999) ui.label.textContent = '準備できました';
          if (shown >= 0.999 && performance.now() - started >= (o.minMs || 0)) return wait(280);
          return wait(60).then(settle);
        }
        return settle();
      })
      .then(function () { finished = true; });
  }

  ILDES.loading = { run: run, SEGMENTS: SEGMENTS };
})(typeof globalThis !== 'undefined' ? globalThis : this);
