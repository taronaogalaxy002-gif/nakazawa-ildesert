/*
 * メニューの画面と操作。データは ILDES.resolve() の結果を使う。
 * 起動の順: 読み込み → タイトル → 傾き設定 (起動のたび) → 名前の入力 (初回だけ) → モード選択
 * 画面の寸法は menu-screen.js、保存する設定は menu-store.js、カードの絵は menu-cardart.js
 * 3D の部品 (vendor-three.js と scene-*.js) は読み込み画面の間に読み込む。
 * 読めない時は、同じ場所の画像 (bg-*.jpg, car-*.png) に切り替えて、その旨を画面に出す。
 */
(function () {
  'use strict';
  var data = ILDES.resolve();
  var art = ILDES.art;
  var $ = function (id) { return document.getElementById(id); };
  var stage = $('stage');
  ILDES.skin.mount(stage);     // 筐体の質感 (menu-skin.js)

  var S = ILDES.screen;

  /* ---------------- 保存する設定 ---------------- */
  var storage = null;
  try { storage = window.localStorage; } catch (e) { /* 保存できない環境でも動く */ }
  var loaded = ILDES.store.load(storage);
  var settings = loaded.data;
  function save() { return ILDES.store.save(storage, settings); }

  var tilt = ILDES.tilt.create(settings);
  var scene = null;

  /* ---------------- 名前 ---------------- */
  var profile = ILDES.profile.load(storage);
  var session = { tilt: false };       // この起動で傾き設定を済ませたか
  function displayName() { return profile.name || 'ドライバー'; }

  /* ---------------- 音と振動 ---------------- */
  var audio = null;
  function unlock() {
    var AC = window.AudioContext || window.webkitAudioContext;
    if (!AC) return;
    if (!audio) audio = new AC();
    if (audio.state === 'suspended') audio.resume().catch(function () {});
  }
  function tone(freq, at, len, type, gain) {
    var o = audio.createOscillator(), g = audio.createGain(), t = audio.currentTime + at;
    o.type = type || 'square';
    o.frequency.setValueAtTime(freq, t);
    g.gain.setValueAtTime(gain || 0.05, t);
    g.gain.exponentialRampToValueAtTime(0.001, t + len);
    o.connect(g).connect(audio.destination);
    o.start(t);
    o.stop(t + len);
  }
  var SOUNDS = {
    move: [[1250, 0, 0.035, 'square', 0.035]],
    ok: [[660, 0, 0.09], [990, 0.07, 0.16], [1320, 0.14, 0.22, 'triangle', 0.08]],
    back: [[520, 0, 0.07], [350, 0.05, 0.1]],
    cal: [[880, 0, 0.07, 'sine', 0.12], [1175, 0.08, 0.07, 'sine', 0.12], [1760, 0.16, 0.18, 'sine', 0.12]],
    no: [[180, 0, 0.16, 'sawtooth', 0.06]],
    tick: [[880, 0, 0.05]]
  };
  var BUZZ = { move: 8, ok: [25, 30, 45], cal: [15, 40, 15], no: [40] };
  function fx(name) {
    if (settings.sfx && audio && audio.state === 'running') {
      (SOUNDS[name] || []).forEach(function (s) { tone(s[0], s[1], s[2], s[3], s[4]); });
    }
    if (settings.vib && BUZZ[name] && navigator.vibrate && navigator.userActivation && navigator.userActivation.hasBeenActive) {
      try { navigator.vibrate(BUZZ[name]); } catch (e) { /* 使えない環境 */ }
    }
  }
  document.addEventListener('pointerdown', unlock, true);
  document.addEventListener('keydown', unlock, true);

  /* ---------------- 画面の拡大縮小 (縦持ちは90度回して横画面) ---------------- */
  var view = { k: 1, portrait: false, dir: settings.flip, W: 852, bx: 0, by: 0, cx: 0, cy: 0 };
  var base = { k: 1, portrait: false, W: 852, bx: 0, by: 0 };     // 入力していない時の大きさ
  var manualFlip = false, fitted = false, resizeTimer = null, hinted = false;
  function typing() { return !!document.activeElement && document.activeElement.tagName === 'INPUT'; }
  function fit() {
    var f = $('frame'), w = f.clientWidth, h = f.clientHeight, r = f.getBoundingClientRect();
    if (!w || !h) return;
    view.cx = r.left + w / 2;
    if (typing()) {
      // キーボードで下半分が隠れるので、向きは起こして上に寄せる。横幅の区分は変えない
      view.portrait = false;
      view.W = base.W;
      view.k = base.portrait ? w / base.W : Math.min(w / base.W, base.k);
      view.cy = r.top + 196.5 * view.k;
      stage.style.top = '0';
      stage.style.transform = 'translate(-50%,' + (-196.5 * (1 - view.k)).toFixed(1) + 'px) scale(' + view.k + ')';
      return;
    }
    var L = S.fit(w, h);
    var turned = fitted && L.portrait !== base.portrait;
    view.portrait = base.portrait = L.portrait;
    view.k = base.k = L.k;
    view.W = base.W = L.W;
    view.cy = r.top + h / 2;
    stage.style.top = '';
    stage.style.width = L.W + 'px';
    bleed(L, w, h, r);
    stage.classList.toggle('rot', L.portrait);
    stage.style.transform = 'translate(-50%,-50%) ' + (L.portrait ? 'rotate(' + 90 * view.dir + 'deg) ' : '') + 'scale(' + L.k + ')';
    $('flip').hidden = !L.portrait;
    if (L.portrait && !hinted) {
      hinted = true;
      $('rotateHint').classList.add('on');
      setTimeout(function () { $('rotateHint').classList.remove('on'); }, 4000);
    } else if (!L.portrait) $('rotateHint').classList.remove('on');
    if (turned) tilt.hold(500);            // 向きが変わった直後は受けず、持ち方を取り直す
    fitted = true;
    if (cards) cards.resize(L.W, view.bx);
    clearTimeout(resizeTimer);
    resizeTimer = setTimeout(applySize, 150);   // 3D の作り直しは、大きさが落ち着いてから
  }
  /* 舞台の外 (セーフエリアや余白) まで背景を描くための、はみ出し幅 (舞台の単位) */
  function bleed(L, w, h, r) {
    var vw = window.innerWidth, vh = window.innerHeight;
    var ox = Math.abs(r.left + w / 2 - vw / 2), oy = Math.abs(r.top + h / 2 - vh / 2);
    var wide = (L.portrait ? vh : vw) / L.k, tall = (L.portrait ? vw : vh) / L.k;
    var offX = (L.portrait ? oy : ox) / L.k, offY = (L.portrait ? ox : oy) / L.k;
    var extra = function (v) { return Math.min(600, Math.max(0, Math.ceil(v))); };
    view.bx = base.bx = extra((wide - L.W) / 2 + offX);
    view.by = base.by = extra((tall - 393) / 2 + offY);
    stage.style.setProperty('--bx', base.bx + 'px');
    stage.style.setProperty('--by', base.by + 'px');
    ILDES.skin.layout(base.W, base.bx, base.by);
    if ($('stage').hasAttribute('data-skin')) paintName();     // 幅が変わったら名前の字も合わせ直す
  }
  function sizeScene(target) {
    target.setView(base.W + 2 * base.bx, 393 + 2 * base.by, base.bx, base.by);
  }
  function applySize() {
    if (!scene) { applyScene(); return; }
    sizeScene(scene);
    scene.resize(base.k);
    applyScene();
  }
  function stagePoint(e) { return S.toStage(e.clientX - view.cx, e.clientY - view.cy, view); }
  window.addEventListener('resize', fit);
  if (window.visualViewport) window.visualViewport.addEventListener('resize', fit);
  if (window.screen.orientation && window.screen.orientation.addEventListener) {
    window.screen.orientation.addEventListener('change', function () { tilt.hold(500); setTimeout(fit, 60); });
  }
  function screenAngle() { return window.screen.orientation ? window.screen.orientation.angle : 0; }
  /* 縦持ちの回転表示: 端末の横向きが逆なら、少し待ってから上下を入れ替える */
  var posture = { dir: 0, since: 0 };
  function watchPosture(now) {
    if (!view.portrait || manualFlip || typing()) return;
    var d = S.holding(tilt.gravityNow(), screenAngle());
    if (!d || d === view.dir) { posture.since = 0; return; }
    if (posture.dir !== d || !posture.since) { posture.dir = d; posture.since = now; return; }
    if (now - posture.since > 800) {
      posture.since = 0;
      view.dir = d;
      tilt.hold(500);
      fit();
    }
  }

  /* ---------------- 部品 ---------------- */
  function el(tag, cls, html) {
    var e = document.createElement(tag);
    if (cls) e.className = cls;
    if (html !== undefined) e.innerHTML = html;
    if (tag === 'button') e.type = 'button';
    return e;
  }
  function esc(s) { return String(s).replace(/[&<>"]/g, function (c) { return '&#' + c.charCodeAt(0) + ';'; }); }
  function shortName(n) { return n.replace(/^仮・/, ''); }
  /* 左の情報ゾーンの中身 (箱は作らず、暗部の上に直接置く) */
  function side(html) { return el('div', 'side slide', html); }
  function kv(label, value) { return '<div class="kv">' + esc(label) + '<b class="num">' + esc(value) + '</b></div>'; }
  function record(r) { return '<div class="record">' + esc(r[0]) + '<b class="num">' + esc(r[1]) + '</b></div>'; }
  /* 長い名前は字を小さくして収める */
  function fitText(node, max, min) {
    var size = max;
    node.style.fontSize = size + 'px';
    while (size > min && node.scrollWidth > node.clientWidth) node.style.fontSize = (--size) + 'px';
  }
  function paintName(text) {
    var who = $('who'), b = who.firstElementChild;
    b.textContent = text || displayName();
    who.classList.remove('two');
    b.style.fontSize = '';
    // 質感版は字が大きいので、折り返す前に 13px まで縮める
    if ($('stage').hasAttribute('data-skin')) {
      fitText(b, parseFloat(getComputedStyle(b).fontSize), 13);
      if (b.scrollWidth > b.clientWidth) b.style.fontSize = '';
    }
    if (b.scrollWidth > b.clientWidth) who.classList.add('two');     // 長い名前は2段
  }
  var toastTimer = null;
  function toast(text) {
    var t = $('toast');
    t.textContent = text;
    t.classList.add('on');
    clearTimeout(toastTimer);
    toastTimer = setTimeout(function () { t.classList.remove('on'); }, 2000);
  }

  /* ---------------- ゲームの状態 ---------------- */
  var AURAS = [['なし', null], ['青', '#1f8fff'], ['赤', '#ff2a20'], ['緑', '#20e07a'], ['金', '#ffb320']];
  var WHEELS = [['銀', '#c9ced8'], ['黒', '#2a2d34'], ['金', '#c9a44c'], ['白', '#f2f3f5'], ['赤', '#b3201a']];
  var METERS = [['青', '#2ea6ff'], ['橙', '#ff9a2e'], ['緑', '#35e08a'], ['赤', '#ff4438'], ['白', '#eef3ff']];
  var state = { screen: 'title', online: false, car: 1, color: [0, 2, 3, 5], wheel: 0, aura: 0, meter: 0,
    course: 0, up: false, time: 0, weather: 0, trans: 0, mode: 0, custom: 0, row: 0, back: 'mode' };
  var TIMES = ['昼', '夕', '夜'], WEATHER = ['晴', '雨', '雪'], TRANS = ['AT', 'MT'];

  function carAt(i) { return data.cars[i]; }
  function carColor(i) { return carAt(i).colors[state.color[i] % carAt(i).colors.length]; }
  function sceneCar(i) { return { spec: carAt(i), color: carColor(i).hex, wheel: WHEELS[state.wheel][1], aura: i === state.car ? AURAS[state.aura][1] : null }; }

  /* 車の絵。3D が使える時は今の色で描き、使えない時は用意した画像 */
  var picCache = {};
  function carPic(i) {
    if (!scene) return 'car-' + carAt(i).id + '.png';
    var key = i + carColor(i).hex + state.wheel;
    return picCache[key] || (picCache[key] = ILDES.scene3d.carImage(carAt(i), carColor(i).hex,
      { wheel: WHEELS[state.wheel][1], side: true, fit: true, width: 522, height: 150 }));
  }

  var MODES = [
    { id: 'race', jp: 'レース', place: 'pass', time: 0, rec: [['勝利数', '0'], ['出走数', '0']] },
    { id: 'time', jp: 'タイムアタック', place: 'highway', time: 1, rec: [['自己ベスト', "--'--.---"], ['ゴースト', 'なし']] },
    { id: 'online', jp: 'オンライン対戦', place: 'port', time: 0, rec: [['戦績', '0勝0敗'], ['連勝', '0']] },
    { id: 'free', jp: 'フリー走行', place: 'beach', time: 0, rec: [['走行距離', '0.0 km']] },
    { id: 'daily', jp: 'デイリー', place: 'cape', time: 0, lock: 'タイムアタックを1回完走すると開きます', rec: [['連続日数', '0日']] },
    { id: 'story', jp: 'ケントの指南', place: 'onsen', time: 1, rec: [] },
    { id: 'garage', jp: 'ガレージ', place: 'garage', time: 0, rec: [['所持車', '1台']] },
    { id: 'settings', jp: '設定', place: 'garage', time: 0, rec: [] }
  ];
  var COURSES = [
    { c: 'd-island', r: 'town', jp: 'C1 港町', place: 'port' },
    { c: 'd-island', r: 'full', jp: 'C1 島一周', place: 'cape' },
    { c: 'd-touge', r: 'down', jp: 'C2 峠', place: 'pass' },
    { c: 'd-highway', r: 'round', jp: 'C3 高速', place: 'highway' },
    { c: 'd-beach', r: 'lap', jp: 'C4 砂浜', place: 'beach' },
    { c: 'd-lake', r: 'lap', jp: 'C5 温泉街の湖畔', place: 'onsen' }
  ];
  function courseInfo(entry) {
    var course = data.courses.filter(function (c) { return c.id === entry.c; })[0];
    var rid = entry.c === 'd-touge' && state.up ? 'up' : entry.r;
    var route = course.routes.filter(function (r) { return r.id === rid; })[0] || course.routes[0];
    var paths = {};
    course.paths.forEach(function (p) { paths[p.id] = ILDES.geometry.buildPath(p.points, p.closed); });
    var built = ILDES.geometry.buildRoute(route, paths);
    var len = built.length * (route.loop ? route.laps : 1);
    return { built: built, loop: route.loop, km: (len / 1000).toFixed(1), laps: route.loop ? route.laps + '周' : '片道' };
  }
  /* コースの形を小さな地図にする */
  function miniMap(info) {
    var c = document.createElement('canvas');
    c.id = 'mini';
    c.width = 316;
    c.height = 176;
    var g = c.getContext('2d'), pts = [], n = 240, i;
    for (i = 0; i <= n; i++) pts.push(info.built.pointAt(info.built.length * Math.min(0.9999, i / n)));
    var xs = pts.map(function (p) { return p.x; }), zs = pts.map(function (p) { return p.z; });
    var minX = Math.min.apply(null, xs), maxX = Math.max.apply(null, xs), minZ = Math.min.apply(null, zs), maxZ = Math.max.apply(null, zs);
    var turn = (maxZ - minZ) > (maxX - minX) * 1.2;     // 縦長の道は横に寝かせる
    var w = turn ? maxZ - minZ : maxX - minX, h = turn ? maxX - minX : maxZ - minZ;
    var k = Math.min(284 / Math.max(1, w), 144 / Math.max(1, h));
    var map = function (p) {
      var u = turn ? p.z - minZ : p.x - minX, v = turn ? p.x - minX : p.z - minZ;
      return [(316 - w * k) / 2 + u * k, (176 - h * k) / 2 + v * k];
    };
    g.lineJoin = g.lineCap = 'round';
    [['#000', 16], ['#ffd400', 8]].forEach(function (s) {
      g.strokeStyle = s[0];
      g.lineWidth = s[1];
      g.beginPath();
      pts.forEach(function (p, i) { var q = map(p); if (i) g.lineTo(q[0], q[1]); else g.moveTo(q[0], q[1]); });
      g.stroke();
    });
    var dot = function (p, color) {
      var q = map(p);
      g.fillStyle = color;
      g.strokeStyle = '#17191d';
      g.lineWidth = 4;
      g.beginPath();
      g.arc(q[0], q[1], 10, 0, 7);
      g.fill();
      g.stroke();
    };
    if (!info.loop) dot(pts[pts.length - 1], '#ffffff');
    dot(pts[0], '#e23b2e');
    return c;
  }

  /* ---------------- カード ---------------- */
  function artInputs(item) {
    var c = carAt(state.car);
    return { car: carPic(item.car !== undefined ? item.car : state.car), other: carPic((state.car + 1) % data.cars.length),
      kent: art.kent(60), colors: c.colors.slice(0, 4).map(function (k) { return k.hex; }), color: item.color };
  }
  /* item = { jp, sub, lock, tag, art: 絵の種類, car: 車の番号, bg: 背景の絵 } */
  function makeCard(item, i, kind) {
    var b = el('button', 'card' + (kind === 'compact' ? ' btn' : '') + (item.lock ? ' is-locked' : ''));
    var pic = '';
    if (kind !== 'compact') {
      var inner = item.art ? ILDES.cardart.pic(item.art, artInputs(item)) :
        item.car !== undefined ? ILDES.cardart.pic('car', artInputs(item)) : ILDES.cardart.pic('place', { place: item.bg });
      pic = '<span class="pic"><span class="in">' + inner + '</span></span>';
    }
    var sub = item.lock ? '' : item.sub;
    b.innerHTML = '<span class="halo"></span><span class="body">' + pic + '<span class="label"><span><b data-t="' + esc(item.jp) + '">' + esc(item.jp) + '</b>' +
      (sub ? '<small class="num">' + esc(sub) + '</small>' : '') + '</span></span></span>' +
      (item.lock ? '<span class="lockband"><span>未解放</span></span>' : '') + (item.tag ? '<span class="tag">' + esc(item.tag) + '</span>' : '');
    return b;
  }

  var cards = ILDES.carousel.create({
    host: $('cards'), width: 852,
    render: makeCard,
    direct: function () { return !!current.direct; },
    size: function (kind) { return ILDES.skin.cardSize(kind); },
    onChange: function (i) { fx('move'); if (current.change) current.change(i); },
    onConfirm: function (i) { confirm(i); },
    onArrow: function (d) { mute(); cards.move(d); }
  });
  var current = {};       // 今の画面の { title, cards, index, change(i), confirm(i), back }

  /* ---------------- 場面の切り替え ---------------- */
  var sceneTimer = null, shot = null;
  /* 舞台の座標で決めた枠と中心を、はみ出し分を足して「描く大きさ」の座標にする */
  function placeShot(o) {
    if (o.frame) {
      var b = S.box(o.frame, base.W);     // 横幅に合わせて、車を収める枠を決め直す
      o.box = { x0: b.x0 + base.bx, y0: b.y0 + base.by, x1: b.x1 + base.bx, y1: b.y1 + base.by };
    }
    if (o.view0) o.view = { cx: o.view0.cx + base.bx, cy: o.view0.cy + base.by };
  }
  function applyScene() {
    if (!shot) return;
    placeShot(shot);
    if (scene) scene.show(shot);
    else drawFallback(shot);
    focusSkin();
  }
  /* 周りを落とす中心を、車の位置へ */
  function focusSkin() {
    var r = scene && scene.carRect();
    ILDES.skin.focus(r || (shot && shot.frame ? S.box(shot.frame, base.W) : null));
  }
  function drawFallback(o) {
    var back = $('backdrop'), car = $('backcar');
    var src = 'bg-' + o.place + '.jpg';
    if (back.getAttribute('src') !== src) back.src = src;
    var first = o.cars[0];
    car.hidden = !first;
    if (!first) return;
    var b = S.box(o.frame || 'mode', base.W);
    var w = Math.min(b.x1 - b.x0, (b.y1 - b.y0) * 522 / 150) * 0.96;
    car.src = 'car-' + first.spec.id + '.png';
    car.style.width = w + 'px';
    car.style.left = ((b.x0 + b.x1) / 2 - w / 2) + 'px';
    car.style.top = (b.y1 - w * 150 / 522) + 'px';
  }
  /** o = { place, time, weather, cars, frame: 車を収める枠の名前, dist: 距離の目安 } */
  function setScene(o, instant) {
    clearTimeout(sceneTimer);
    function apply() {
      shot = o;
      applyScene();
    }
    if (instant) { apply(); return; }
    // カードが流れている間は切り替えない (止まりかけてから)
    sceneTimer = setTimeout(apply, 220);
  }

  /* ---------------- 3D の部品 ---------------- */
  var SCENE_FILES = [['vendor-three.js', 8], ['scene-kit.js', 1], ['scene-car.js', 1], ['scene-places.js', 2], ['scene-stage.js', 1]];
  var load3D = { failed: null };
  function fail3D(why) {
    if (load3D.failed) return;
    load3D.failed = why;
    scene = null;
    if (state.screen !== 'loading') { notify3D(); applyScene(); }
  }
  function notify3D() {
    var n = $('notice');
    n.textContent = '';
    n.appendChild(el('span', '', '3Dを表示できないので、画像で表示しています。（' + esc(load3D.failed) + '）'));
    var again = el('button', '', '読み直す');
    again.addEventListener('click', function () { location.reload(); });
    n.appendChild(again);
    n.hidden = false;
    setTimeout(function () { n.hidden = true; }, 9000);
  }
  function start3D() {
    try {
      var s = ILDES.scene3d.createStage($('gl'));
      sizeScene(s);
      s.resize(base.k);
      s.setQuality(settings.quality);
      scene = s;
      $('backcar').hidden = true;
    } catch (err) {
      console.warn(err);
      fail3D('この端末で3Dが使えません');
    }
  }

  /* ---------------- 起動の読み込み ---------------- */
  var TIPS = ['右に傾ければ次、左なら前だ。ハンドルみたいに動かせ。',
    '真っ直ぐがずれたら、右のハンドルを一度叩け。',
    '峠は下りと上りがある。コースを選ぶ時に切り替えられる。',
    '時間と天気は選べる。夜の雨は景色がまるで違うぞ。'];
  function loadScript(file) {
    return new Promise(function (ok, ng) {
      var s = document.createElement('script');
      s.src = file;
      s.onload = ok;
      s.onerror = function () { ng(new Error(file + ' を読み込めません')); };
      document.body.appendChild(s);
    });
  }
  function loadImage(src) {
    return new Promise(function (ok) {
      var img = new Image();
      img.onload = function () { ok(img); };
      img.onerror = function () { ok(null); };     // 画像がなくても起動は続ける
      img.src = src;
    });
  }
  /* 場面は先に一度描いておく (切り替えた時に止まらないように) */
  function prepareScene(o) {
    if (!scene) return;
    try {
      placeShot(o);
      scene.show(o);
      scene.update(0.016, { x: 0, y: 0 }, false);
      scene.render();
    } catch (err) {
      console.warn(err);
      fail3D('場面を組み立てられませんでした');
    }
  }
  function loadSteps() {
    var steps = [{ label: 'ロゴを読み込み中', weight: 2, run: function () {
      return loadImage('logo.webp').then(function (img) {
        var host = $('loadLogo');
        if (img) { img.alt = 'ナカザワ イルデゼルト'; host.appendChild(img); }
        else ILDES.logo.mount(host, { width: 420 });
      });
    } }];
    ['highway', 'pass', 'port', 'beach', 'onsen', 'cape', 'garage'].forEach(function (name, i) {
      steps.push({ label: '背景の絵を読み込み中', weight: 1, run: function () {
        return loadImage('bg-' + name + '.jpg').then(function (img) {
          if (img && i === 0) { $('loadBg').src = img.src; $('loadBg').hidden = false; }
        });
      } });
    });
    SCENE_FILES.forEach(function (f) {
      steps.push({ label: '3Dの部品を読み込み中', weight: f[1], run: function () { if (!load3D.failed) return loadScript(f[0]); } });
    });
    steps.push({ label: '舞台を準備中', weight: 2, run: function () {
      if (load3D.failed) return;
      if (ILDES.scene3d) start3D();
      else fail3D('3Dの部品が足りません');
    } });
    steps.push({ label: '夕方の橋を組み立て中', weight: 4, run: function () { prepareScene(titleShot()); } });
    steps.push({ label: '峠を組み立て中', weight: 4, run: function () {
      prepareScene({ place: 'pass', time: 0, cars: [sceneCar(state.car)], frame: 'mode', dist: 10 });
    } });
    steps.push({ label: 'ガレージを組み立て中', weight: 3, run: function () {
      prepareScene({ place: 'garage', time: 0, cars: [sceneCar(state.car)], frame: 'car', dist: 7.4 });
    } });
    data.cars.forEach(function (car, i) {
      steps.push({ label: '車の絵を準備中', weight: 1.5, run: function () {
        if (scene) carPic(i);
        else return loadImage('car-' + car.id + '.png');
      } });
    });
    steps.push({ label: '画質を確かめています', weight: 3, run: measureQuality });
    return steps;
  }

  /* ---------------- 画質: 初回だけ、描画の速さを測って決める ---------------- */
  var QUALITY_NAME = { high: '高', mid: '中', low: '低' };
  function qualityFor(ms) { return ms <= 16.75 ? 'high' : ms <= 33.4 ? 'mid' : 'low'; }   // 垂直同期の丸め分だけ広げる
  function measureQuality() {
    if (!scene || settings.quality) return;           // 保存した画質があれば、測り直さない
    prepareScene(titleShot());
    return new Promise(function (ok) {
      var times = [], prev = 0, start = performance.now(), finished = false;
      function end() {
        if (finished) return;
        finished = true;
        times.sort(function (a, b) { return a - b; });
        var use = times.slice(0, Math.max(1, Math.ceil(times.length * 0.85)));   // 一時的な引っ掛かりは除く
        var ms = times.length ? use.reduce(function (a, b) { return a + b; }, 0) / use.length : 0;
        settings.frameMs = ms ? Math.round(ms * 10) / 10 : null;
        settings.quality = ms ? qualityFor(ms) : 'mid';
        settings.qualityBy = 'auto';
        if (scene) scene.setQuality(settings.quality);
        save();
        ok();
      }
      function tick(now) {
        if (finished) return;
        if (prev) times.push(now - prev);
        prev = now;
        if (times.length >= 45 || (times.length >= 8 && now - start > 2000)) return end();
        scene.update(0.016, { x: 0, y: 0 }, false);
        scene.render();
        requestAnimationFrame(tick);
      }
      requestAnimationFrame(tick);
      setTimeout(end, 8000);
    });
  }
  /* 使っている間も重い状態が続いたら、固まる前に画質を一段下げる (手で選んだ画質は変えない) */
  var slow = { sum: 0, n: 0, bad: 0 };
  function watchLoad(ms) {
    if (!scene || settings.qualityBy === 'manual' || settings.quality === 'low' || document.hidden || ms > 800) return;
    slow.sum += ms;
    slow.n++;
    if (slow.sum < 3000) return;
    var mean = slow.sum / slow.n;
    slow.sum = slow.n = 0;
    slow.bad = mean > 40 ? slow.bad + 1 : 0;
    if (slow.bad < 2) return;
    slow.bad = 0;
    settings.quality = settings.quality === 'mid' ? 'low' : 'mid';
    settings.qualityBy = 'auto';
    scene.setQuality(settings.quality);
    save();
    toast('動きが重いので、画質を「' + QUALITY_NAME[settings.quality] + '」にしました');
  }

  function boot(next) {
    state.screen = 'loading';
    ['top', 'cards', 'wallet', 'ops', 'shade'].forEach(function (id) { $(id).hidden = true; });
    $('loadTip').firstElementChild.innerHTML = art.kent(52);
    var retry = setTimeout(function () { $('loadRetry').hidden = false; }, 15000);   // 通信が遅い時
    ILDES.loading.run({ bar: $('revs'), percent: $('loadPct'), label: $('loadLabel'), tip: $('loadTip').lastElementChild }, {
      steps: loadSteps(), tips: TIPS, minMs: 1800, timeoutMs: 30000,
      onFail: function (step, err) { console.warn(step.label, err); fail3D(err.message); }
    }).then(function () {
      clearTimeout(retry);
      $('loadRetry').hidden = true;
      moving = true;
      wipe();
      setTimeout(function () {
        moving = false;
        $('loading').hidden = true;
        build(next);
        if (load3D.failed) notify3D();
      }, 160);
    });
  }

  $('loadRetry').addEventListener('click', function () { location.reload(); });

  /* ---------------- タイマー (オンラインの時だけ。0 で自動的に次へ) ---------------- */
  var LIMITS = { car: 45, course: 30, ready: 20 };
  var deadline = {};
  var timer = ILDES.onlineTimer.create({
    mount: $('timerBox'),
    onSecond: function (s) { if (s <= 5) fx('tick'); },
    onExpire: function (key) { timeUp(key); }
  });
  function startTimer(name) {
    var key = name === 'custom' ? 'car' : name;      // カスタマイズは車選びと同じ持ち時間
    timer.setOnline(state.online);
    if (!state.online || !LIMITS[key]) { timer.stop(); return; }
    var until = timer.start(key, { seconds: LIMITS[key], deadline: name === 'custom' ? deadline.car : null });
    deadline[key] = until;
  }
  function timeUp(key) {
    if (moving) { setTimeout(function () { timeUp(key); }, 200); return; }
    fx('ok');
    if (key === 'car') { toast('時間切れ。次へ進みます'); go('course'); }
    else if (key === 'course') { toast('時間切れ。次へ進みます'); go('ready'); }
    else toast('時間切れ。走行画面はこれから作ります');
  }

  /* ---------------- 各画面 ---------------- */
  var screens = {};
  function yen(v) { return v.toLocaleString('ja-JP'); }
  screens.mode = function () {
    var box = $('screen');
    state.online = false;
    function show(i) {
      var m = MODES[i];
      state.mode = i;
      box.textContent = '';
      if (m.rec.length) box.appendChild(side(m.rec.map(record).join('')));
      if (m.lock) box.appendChild(el('div', 'lockNote pop', '<b>未解放</b>' + esc(m.lock)));
    }
    function sceneFor(m, instant) {
      setScene({ place: m.place, time: m.time, cars: [sceneCar(state.car)], frame: m.lock ? 'modeLocked' : 'mode', dist: m.place === 'garage' ? 8.8 : 10 }, instant);
    }
    show(state.mode);
    sceneFor(MODES[state.mode], true);
    var items = MODES.map(function (m) {
      return { jp: m.jp, art: m.id, lock: m.lock };
    });
    return {
      title: 'モード選択', back: 'title', cards: items, index: state.mode, kind: 'row',
      redraw: function () { show(cards.index()); },
      change: function (i) { show(i); sceneFor(MODES[i]); },
      confirm: function (i) {
        var m = MODES[i];
        if (m.lock) { fx('no'); toast(m.lock); return false; }
        if (m.id === 'story') { story(); return true; }
        if (m.id === 'garage') { state.back = 'mode'; go('custom'); }
        else if (m.id === 'settings') go('settings');
        else if (m.id === 'online') { state.online = true; go('room'); }
        else go('car');
        return true;
      }
    };
  };

  /* 性能は数値が主役。棒の右端の値を「/」の後に出して、基準が分かるようにする */
  function stats(car) {
    var p = car.perf;
    return '<div class="stats">' + [['最高速', p.topSpeedKmh / 260, p.topSpeedKmh + 'km/h', '260'], ['馬力', p.powerKW / 220, p.powerKW + 'kW', '220'],
      ['軽さ', (1700 - car.massKg) / 900, car.massKg + 'kg', '800'], ['曲がり', p.lateralG / 1.2, p.lateralG.toFixed(2) + 'G', '1.2'],
      ['止まり', p.brakeG / 1.25, p.brakeG.toFixed(2) + 'G', '1.25']].map(function (s) {
      return '<div class="stat"><span>' + s[0] + '</span><i><em style="width:' + Math.round(Math.min(1, s[1]) * 100) + '%"></em></i><b class="num">' + s[2] +
        '</b><small class="num">/' + s[3] + '</small></div>';
    }).join('') + '</div>';
  }

  screens.car = function () {
    var box = $('screen');
    var online = state.online;
    var equipped = state.car;        // この画面に来た時に乗っている車
    var items = data.cars.map(function (c, i) {
      return { jp: shortName(c.name), sub: c.drive + ' ' + yen(c.price) + '円', car: i, tag: i === equipped ? '装着中' : '' };
    });
    items.push({ jp: 'カスタマイズ', art: 'paint' });
    var index = state.car;
    function sceneFor(instant) {
      setScene({ place: 'garage', time: 0, cars: [sceneCar(state.car)], frame: online ? 'carOnline' : 'car', dist: 7.4 }, instant);
    }
    function show(i) {
      if (i >= data.cars.length) return;
      state.car = i;
      var c = carAt(i);
      box.textContent = '';
      var price = '<div class="price num">' + yen(c.price) + '<i>円</i></div>' + kv('駆動', c.drive);
      // オンラインは制限時間があるので、情報は値段と駆動だけにする
      box.appendChild(side(online ? price : price + kv('チューニング', '0段') + stats(c)));
      if (!online) {
        var b = S.box('car', view.W), hint = el('div', 'turn', 'ドラッグで回せます');
        hint.style.left = (b.x0 + b.x1) / 2 + 'px';
        box.appendChild(hint);
      }
    }
    show(index);
    sceneFor(true);
    return {
      title: online ? '車選択・対戦準備' : '車選択', back: 'mode', cards: items, index: index, kind: 'row',
      redraw: function () { show(state.car); },
      change: function (i) { if (i < data.cars.length) { show(i); sceneFor(); } },
      confirm: function (i) {
        if (i >= data.cars.length) { state.back = 'car'; go('custom'); }
        else go('course');
        return true;
      }
    };
  };

  var CUSTOM = [
    { id: 'color', jp: 'ボディの色' },
    { id: 'wheel', jp: 'ホイール' },
    { id: 'aura', jp: '足元の光' },
    { id: 'meter', jp: 'メーター' },
    { id: 'interior', jp: '車内の飾り', lock: 'B級ライセンスを取ると開きます' }
  ];
  var DRIVE_JP = { FF: '前輪', FR: '後輪', '4WD': '四駆', MR: 'ミッド' };
  function dots(colors, on) {
    return '<div class="dots">' + colors.map(function (c, k) { return '<i class="' + (k === on ? 'on' : '') + '" style="background:' + (c || 'repeating-linear-gradient(45deg,#d8d5cc 0 4px,#8d897f 4px 8px)') + '"></i>'; }).join('') + '</div>';
  }
  screens.custom = function () {
    var box = $('screen');
    function draw() {
      box.textContent = '';
      var list = el('div', 'list slide');
      data.cars.forEach(function (car, i) {
        var b = el('button', '', '<img alt="" src="' + carPic(i) + '"><span class="nm"><b>' + esc(shortName(car.name)) + '</b><span class="specs">' +
          '<em data-d="' + esc(car.drive) + '">' + (DRIVE_JP[car.drive] || esc(car.drive)) + '</em><em class="pw num">' + esc(car.perf.powerKW) + 'kW</em></span></span>' +
          (i === state.car ? '<i>使用中</i>' : ''));
        b.style.top = (i * 37) + 'px';
        b.style.left = (32 - i * Math.round(37 * S.TAN)) + 'px';     // 斜めの軸に沿って下の段ほど左へ
        b.setAttribute('aria-pressed', String(i === state.car));
        b.addEventListener('click', function () { fx('move'); state.car = i; cards.set(items(), state.custom, 'row'); draw(); refresh(true); });
        list.appendChild(b);
      });
      box.appendChild(list);
      var id = CUSTOM[state.custom].id, value = '未解放', extra = '';
      if (id === 'color') {
        value = carColor(state.car).name;
        extra = dots(carAt(state.car).colors.map(function (c) { return c.hex; }), state.color[state.car] % carAt(state.car).colors.length);
      } else if (id === 'wheel') {
        value = WHEELS[state.wheel][0];
        extra = dots(WHEELS.map(function (w) { return w[1]; }), state.wheel);
      } else if (id === 'aura') {
        value = AURAS[state.aura][0];
        extra = dots(AURAS.map(function (a) { return a[1]; }), state.aura);
      } else if (id === 'meter') {
        value = METERS[state.meter][0];
        extra = ILDES.cardart.meter(METERS[state.meter][1]).replace('width="100" height="56"', 'class="dial"');
      }
      box.appendChild(el('div', 'choice slide', '<h2>' + CUSTOM[state.custom].jp + '</h2><output>' + value + '</output>' + extra));
      var hint = el('div', 'turn', 'ドラッグで回せます');
      hint.style.left = (view.W - 188) + 'px';     // 選択中カードの光と重ならない、右寄りの空きに置く
      box.appendChild(hint);
    }
    function refresh(instant) {
      ILDES.skin.car(carAt(state.car).id);
      setScene({ place: 'garage', time: 2, cars: [sceneCar(state.car)], frame: 'custom', dist: 8, cam: ILDES.skin.cameras.garage }, instant);
    }
    function items() {
      var paint = { color: 'car', wheel: 'wheel', aura: 'aura', meter: 'meter', interior: 'interior' };
      return CUSTOM.map(function (c) {
        return { jp: c.jp, lock: c.lock, art: paint[c.id],
          color: c.id === 'wheel' ? WHEELS[state.wheel][1] : c.id === 'aura' ? AURAS[state.aura][1] : c.id === 'meter' ? METERS[state.meter][1] : null };
      });
    }
    draw();
    refresh(true);
    return {
      title: 'カスタマイズ', back: state.back, cards: items(), index: state.custom, kind: 'row',
      redraw: draw,
      change: function (i) { state.custom = i; draw(); refresh(); },
      confirm: function (i) {
        if (CUSTOM[i].lock) { fx('no'); toast(CUSTOM[i].lock); return false; }
        if (i === 0) state.color[state.car] = (state.color[state.car] + 1) % carAt(state.car).colors.length;
        if (i === 1) state.wheel = (state.wheel + 1) % WHEELS.length;
        if (i === 2) state.aura = (state.aura + 1) % AURAS.length;
        if (i === 3) state.meter = (state.meter + 1) % METERS.length;
        cards.set(items(), i, 'row');     // カードの絵も今の状態にする
        draw();
        refresh(true);
        return true;
      }
    };
  };

  screens.course = function () {
    var box = $('screen');
    var items = COURSES.map(function (c) { return { jp: c.jp, bg: c.place }; });
    function place(instant) {
      setScene({ place: COURSES[state.course].place, time: state.time, weather: state.weather, cars: [sceneCar(state.car)], frame: 'course', dist: 10.2 }, instant);
    }
    function show(i) {
      state.course = i;
      var entry = COURSES[i], info = courseInfo(entry);
      box.textContent = '';
      var p = side('');
      p.appendChild(miniMap(info));
      p.insertAdjacentHTML('beforeend', kv(info.laps, info.km + ' km') + kv('ベスト', "--'--.---") + kv('ゴースト', 'なし'));
      var knobs = el('div', 'knobs');
      function knob(label, names, get, set) {
        var b = el('button', 'knob');
        function paint() {
          b.innerHTML = '<small>' + label + '</small><b>' + names[get()] + '</b>';
          b.setAttribute('aria-label', label + ' ' + names[get()] + '。押すと切り替え');
        }
        b.addEventListener('click', function () { fx('move'); set((get() + 1) % names.length); paint(); });
        paint();
        knobs.appendChild(b);
      }
      if (entry.c === 'd-touge') knob('向き', ['下り', '上り'], function () { return state.up ? 1 : 0; }, function (k) { state.up = k === 1; show(state.course); });
      knob('時間', TIMES, function () { return state.time; }, function (k) { state.time = k; place(true); });
      knob('天気', WEATHER, function () { return state.weather; }, function (k) { state.weather = k; place(true); });
      knob('変速', TRANS, function () { return state.trans; }, function (k) { state.trans = k; });
      box.appendChild(p);
      box.appendChild(knobs);
    }
    show(state.course);
    place(true);
    return {
      title: state.online ? 'コース選択・対戦準備' : 'コース選択', back: 'car', cards: items, index: state.course, kind: 'row',
      change: function (i) { show(i); place(); },
      confirm: function () { go('ready'); return true; }
    };
  };

  screens.ready = function () {
    var box = $('screen');
    var c = carAt(state.car), entry = COURSES[state.course], info = courseInfo(entry);
    box.appendChild(side(kv('コース', entry.jp) + kv('車', shortName(c.name)) + kv('距離', info.km + ' km') +
      kv('時間と天気', TIMES[state.time] + '・' + WEATHER[state.weather]) + kv('変速', TRANS[state.trans]) +
      (state.online ? kv('ゲスト', '準備OK') : '')));
    setScene({ place: entry.place, time: state.time, weather: state.weather, cars: [sceneCar(state.car)], frame: 'ready', dist: 8.6 }, true);
    var items = [{ jp: state.online ? '準備OK' : 'スタート' }];
    if (!state.online) items.push({ jp: '選び直す' });
    return {
      title: '出走前の確認', back: 'course', cards: items, index: 0, kind: 'compact',
      confirm: function (i) {
        if (i === 1) { go('course'); return true; }
        toast('走行画面はこれから作ります');
        return true;
      }
    };
  };

  /* 参加している人の車だけを並べる (募集中の枠には車を置かない) */
  var GUEST = { name: 'ゲスト', rank: 'B3', car: 2 };
  screens.room = function () {
    var box = $('screen');
    box.appendChild(el('div', 'roomno num', '<small>部屋番号</small><b>4821</b>'));
    var list = el('div', 'players slide');
    box.appendChild(list);
    function plate(name, rank, car, cls) {
      list.appendChild(el('div', 'player ' + cls, '<b><span class="nm">' + esc(name) + '</span><em class="num">' + esc(rank) + '</em></b>' +
        '<span><u>' + esc(shortName(carAt(car).name)) + '</u><i>接続中</i></span>'));
    }
    plate(displayName(), $('rank').textContent, state.car, 'me');
    fitText(box.querySelector('.player .nm'), 15, 11);
    plate(GUEST.name, GUEST.rank, GUEST.car, '');
    list.appendChild(el('div', 'player empty', '募集中'));
    list.appendChild(el('div', 'player empty', '募集中'));
    setScene({ place: 'port', time: 0, cars: [sceneCar(state.car), sceneCar(GUEST.car)], frame: 'room', dist: 12 }, true);
    return {
      title: 'オンライン部屋', back: 'mode', index: 0, kind: 'compact',
      cards: [{ jp: 'この人数で始める' }, { jp: '退室する' }],
      confirm: function (i) {
        if (i === 0) { deadline = {}; go('car'); }
        else { state.online = false; go('mode'); }
        return true;
      }
    };
  };

  var ROWS = [
    ['画質', 'quality', ['high', 'mid', 'low'], ['高', '中', '低']],
    ['傾きの感度', 'sens', [0, 1, 2, 3, 4, 5], ['1', '2', '3', '4', '5', '6']],
    ['最大角度', 'maxDeg', [0, 1, 2, 3, 4, 5], ILDES.tilt.MAX_DEG.map(function (d) { return d + '度'; })],
    ['遊び', 'dead', [0, 1, 2, 3, 4, 5], ILDES.tilt.DEAD_DEG.map(function (d) { return d + '度'; })],
    ['効果音', 'sfx', [true, false], ['あり', 'なし']],
    ['振動', 'vib', [true, false], ['あり', 'なし']]
  ];
  function changeValue(r, dir) {
    var row = ROWS[r], values = row[2];
    var i = (values.indexOf(settings[row[1]]) + dir + values.length) % values.length;
    settings[row[1]] = values[i];
    if (row[1] === 'quality') {
      settings.qualityBy = 'manual';
      if (scene) scene.setQuality(settings.quality);
    }
    save();
    fx('move');
  }
  function rowValue(row) {
    var text = row[3][row[2].indexOf(settings[row[1]])];
    if (row[1] === 'quality' && settings.qualityBy === 'auto') text = (text || '') + '<small>自動</small>';
    return text;
  }
  function resetSettings() {
    var keep = { frameMs: settings.frameMs, flip: settings.flip };
    Object.assign(settings, ILDES.store.DEFAULTS, keep);
    settings.quality = keep.frameMs ? qualityFor(keep.frameMs) : 'high';
    settings.qualityBy = 'auto';
    save();
    if (scene) scene.setQuality(settings.quality);
  }
  function retrySensor() {
    tilt.start().then(function (allowed) {
      setTimeout(function () {
        if (tilt.hasSensor()) { tilt.hold(300); toast('傾きセンサーを使えます'); }
        else toast(allowed ? 'センサーが反応しません。指かキーで操作できます' : 'センサーは許可されていません。指かキーで操作できます');
      }, 700);
    });
  }
  /** 設定の1行。◀ 値 ▶ */
  function rowNode(def, on, value, change, pick) {
    var d = el('div', 'row' + (on ? ' on' : ''), '<span>' + def[0] + '</span>');
    var out = el('output', 'num', value);
    var dec = el('button', '', '◀'), inc = el('button', '', '▶');
    dec.setAttribute('aria-label', def[0] + 'を前の値へ');
    inc.setAttribute('aria-label', def[0] + 'を次の値へ');
    dec.addEventListener('click', function () { change(-1); });
    inc.addEventListener('click', function () { change(1); });
    if (pick) d.addEventListener('click', function (e) { if (e.target.tagName !== 'BUTTON') pick(); });
    d.appendChild(dec);
    d.appendChild(out);
    d.appendChild(inc);
    return d;
  }
  screens.settings = function () {
    var box = $('screen');
    function draw() {
      box.textContent = '';
      var list = el('div', 'rows');
      var first = Math.max(0, Math.min(ROWS.length - 4, state.row - 1));
      ROWS.slice(first, first + 4).forEach(function (row, k) {
        var r = first + k;
        list.appendChild(rowNode(row, r === state.row, rowValue(row),
          function (dir) { state.row = r; changeValue(r, dir); draw(); },
          function () { state.row = r; draw(); }));
      });
      box.appendChild(list);
      // 4行に入りきらない項目があることを示し、指でも送れるようにする
      var below = first < ROWS.length - 4;
      var more = el('button', 'more', below ? '▼<br>下へ' : '▲<br>上へ');
      more.setAttribute('aria-label', below ? '下の項目を表示' : '上の項目を表示');
      more.addEventListener('click', function () { fx('move'); state.row = below ? ROWS.length - 1 : 0; draw(); });
      box.appendChild(more);
    }
    draw();
    setScene({ place: 'garage', time: 0, cars: [sceneCar(state.car)], frame: 'settings', dist: 7.6 }, true);
    return {
      title: '設定', back: 'mode', index: 0, kind: 'static',
      cards: [{ jp: '真っ直ぐ登録', art: 'level' }, { jp: 'センサー許可', art: 'gyro' },
        { jp: '名前を変える', art: 'nameplate' }, { jp: '初期値に戻す', art: 'defaults' }],
      rows: function (dir) { state.row = (state.row + dir + ROWS.length) % ROWS.length; fx('move'); draw(); },
      value: function (dir) { changeValue(state.row, dir); draw(); },
      confirm: function (i) {
        if (i === 0) calibrate();
        else if (i === 1) retrySensor();
        else if (i === 3) { resetSettings(); draw(); toast('初期値に戻しました'); }
        else {
          var until = ILDES.profile.lockedUntil(profile, Date.now());
          if (until) { fx('no'); toast('次に名前を変えられるのは ' + when(until) + ' からです'); return false; }
          state.nameFrom = 'settings';
          go('name');
        }
        return true;
      }
    };
  };

  function when(t) {
    var d = new Date(t);
    return (d.getMonth() + 1) + '月' + d.getDate() + '日 ' + d.getHours() + ':' + ('0' + d.getMinutes()).slice(-2);
  }

  /* ---------------- 傾き設定 (起動のたび) ---------------- */
  screens.tilt = function () {
    var box = $('screen');
    var rows = ROWS.map(function (r, i) { return i; }).filter(function (i) { return ['sens', 'maxDeg', 'dead'].indexOf(ROWS[i][1]) >= 0; });
    var row = 0;
    var list = el('div', 'rows tune slide');
    var host = el('div');
    host.id = 'bigWheel';
    host.setAttribute('role', 'button');
    host.tabIndex = 0;
    host.setAttribute('aria-label', '今の向きを真っ直ぐに登録');
    var info = el('div', 'angleBox slide', '<small>今の角度</small><b class="angle num"></b><div class="scale num"></div><p class="sensor"></p><p class="how"></p>');
    box.appendChild(list);
    box.appendChild(host);
    box.appendChild(info);
    var gauge = ILDES.handle.create(host);
    host.addEventListener('pointerdown', grab);
    var angle = info.querySelector('.angle'), sensor = info.querySelector('.sensor'), how = info.querySelector('.how');
    var scale = info.querySelector('.scale'), pin = null, drawnScale = '';

    function draw() {
      list.textContent = '';
      rows.forEach(function (r, k) {
        var def = ROWS[r];
        list.appendChild(rowNode(def, k === row, def[3][def[2].indexOf(settings[def[1]])],
          function (dir) { row = k; changeValue(r, dir); draw(); },
          function () { row = k; draw(); }));
      });
    }
    /* 目盛り: カードが1枚進む角度ごとに線を引き、両端が最大角度 */
    function drawScale(max, step) {
      var key = max + ',' + step;
      if (key === drawnScale) return;
      drawnScale = key;
      var html = '';
      var tick = function (deg, cls) { html += '<i class="' + cls + '" style="left:' + (50 + deg / max * 50).toFixed(2) + '%"></i>'; };
      for (var d = step; d < max - 0.5; d += step) { tick(d, ''); tick(-d, ''); }
      tick(0, 'zero');
      tick(-max, 'end');
      tick(max, 'end');
      html += '<span style="left:0">左' + max + '°</span><span style="left:50%">0</span><span style="left:100%">右' + max + '°</span><u></u>';
      scale.innerHTML = html;
      pin = scale.querySelector('u');
    }
    function put(node, text) { if (node.textContent !== text) node.textContent = text; }
    draw();
    // 看板が文字の後ろに来ないように、場面を上へずらして写す
    setScene({ place: 'highway', time: 1, cars: [], dist: 10, view0: { cx: view.W / 2, cy: 70 } }, true);
    return {
      title: 'ハンドル設定', back: 'title', index: 0, direct: true, still: true, kind: 'compact',
      cards: [{ jp: '真っ直ぐを登録' }, { jp: 'これで決定' }],
      rows: function (dir) { row = (row + dir + rows.length) % rows.length; fx('move'); draw(); },
      value: function (dir) { changeValue(rows[row], dir); draw(); },
      frame: function (v) {
        var max = tilt.maxDeg();
        var over = gauge.update(v.roll, max, ILDES.tilt.DEAD_DEG[settings.dead]);
        var deg = Math.round(v.roll);
        put(angle, (deg > 0 ? '右 ' : deg < 0 ? '左 ' : '') + Math.abs(deg) + '°');
        angle.classList.toggle('over', over);
        drawScale(max, tilt.stepDeg());
        pin.style.left = (50 + Math.max(-max, Math.min(max, v.roll)) / max * 50).toFixed(1) + '%';
        var has = tilt.hasSensor();
        put(sensor, has ? '傾きセンサー 使えます' : '傾きセンサー 反応なし');
        put(how, (has ? '構えて「真っ直ぐを登録」。' : 'ハンドルを指で横に引くと試せます。') + '真っ直ぐの位置は保存しません。');
      },
      confirm: function (i) {
        if (i === 0) { calibrate(); return false; }
        session.tilt = true;
        state.nameFrom = '';
        go(profile.name ? 'mode' : 'name');
        return true;
      }
    };
  };

  /* ---------------- 名前の入力 (初回と、7日に1回の変更) ---------------- */
  screens.name = function () {
    var box = $('screen');
    var change = state.nameFrom === 'settings';
    var field = el('div', 'namebox slide',
      '<input type="text" enterkeyhint="done" autocomplete="off" autocorrect="off" autocapitalize="off" spellcheck="false" aria-label="ドライバーの名前" placeholder="ここを押して名前を入力">' +
      '<span class="count num"></span>');
    var note = el('div', 'namenote', '<b aria-live="polite"></b>1〜' + ILDES.profile.MAX + '文字。あとから変えられるのは7日に1回です。');
    var input = field.querySelector('input'), count = field.querySelector('.count'), error = note.querySelector('b');
    input.value = change ? profile.name : '';
    function preview() {
      var r = ILDES.profile.check(input.value);
      count.textContent = r.length + '/' + ILDES.profile.MAX;
      count.classList.toggle('over', r.length > ILDES.profile.MAX);
      paintName(r.name);
    }
    input.addEventListener('input', function () { error.textContent = ''; preview(); });
    input.addEventListener('focus', function () { setTimeout(fit, 0); });
    input.addEventListener('blur', function () { setTimeout(fit, 250); });   // すぐ戻すと、押した先がずれる
    box.appendChild(field);
    box.appendChild(note);
    setScene({ place: 'garage', time: 0, cars: [sceneCar(state.car)], frame: 'name', dist: 10.6 }, true);
    preview();
    return {
      title: change ? '名前の変更' : 'ドライバー名', back: change ? 'settings' : 'tilt', index: 0, direct: true, still: true, kind: 'compact',
      cards: [{ jp: 'この名前で決定' }],
      ready: preview,
      confirm: function () {
        var res = ILDES.profile.rename(profile, input.value, Date.now(), storage);
        if (!res.ok) {
          error.textContent = res.reason;
          fx('no');
          field.animate([{ translate: '-10px' }, { translate: '10px' }, { translate: '0' }], { duration: 220 });
          return false;
        }
        var renamed = res.profile.name !== profile.name;
        profile = res.profile;
        input.blur();
        if (!res.saved) toast('この端末には保存できません。次の起動でもう一度入力します');
        else if (renamed) toast(change ? '名前を「' + profile.name + '」にしました' : 'よろしく、' + profile.name);
        go(change ? 'settings' : 'mode');
        return true;
      }
    };
  };

  /* ---------------- 画面の移動 ---------------- */
  var moving = false;
  function wipe() {
    $('wipe').animate([{ transform: 'translateX(-1220px)' }, { transform: 'translateX(' + (base.W + 20) + 'px)' }], { duration: 320, easing: 'cubic-bezier(.45,.05,.55,.95)' });
  }
  function build(name) {
    state.screen = name;
    $('screen').textContent = '';
    $('dialog').hidden = true;
    var title = name === 'title', setup = name === 'tilt' || name === 'name';
    if (typing()) document.activeElement.blur();
    $('titleScreen').hidden = !title;
    ['top', 'cards', 'ops', 'shade'].forEach(function (id) { $(id).hidden = title; });
    $('wallet').hidden = title || name === 'name';
    // 真っ直ぐの登録は、カードを傾けて選ぶ画面に置く (ハンドル設定と設定には専用の操作がある)
    $('wheel').hidden = setup || name === 'settings' || name === 'room';
    stage.dataset.screen = name;
    stage.dataset.online = state.online ? '1' : '0';
    ILDES.skin.apply(name);
    if (title) { current = {}; state.online = false; timer.stop(); titleEnter(); return; }
    paintName();
    current = {};
    var def = screens[name]();
    Object.assign(current, def);
    $('heading').firstElementChild.textContent = def.title;
    $('heading').firstElementChild.setAttribute('data-t', def.title);
    $('onlineTag').hidden = !(state.online && name !== 'room');
    $('heading').classList.remove('slide');
    void $('heading').offsetWidth;
    $('heading').classList.add('slide');
    cards.resize(base.W, base.bx);
    cards.set(def.cards, def.index, def.kind);
    $('opBack').textContent = state.online && name !== 'custom' ? '退室' : '戻る';
    if (current.ready) current.ready();
    startTimer(name);
  }
  /** 斜めの幕が横切る間に画面を入れ替える */
  function go(name, instant) {
    if (instant) { build(name); return; }
    if (moving) return;
    moving = true;
    wipe();
    setTimeout(function () { moving = false; build(name); }, 160);
  }
  function confirm(i) {
    if (moving || !current.confirm) return;
    var node = cards.node(i);
    if (current.confirm(i) !== false) {
      fx('ok');
      if (node) node.animate([{ filter: 'brightness(2.4)' }, { filter: 'brightness(1)' }], { duration: 300 });
      $('flash').animate([{ opacity: 0.35 }, { opacity: 0 }], { duration: 220 });
    }
  }
  function back() {
    if (!$('dialog').hidden) { $('dialog').hidden = true; fx('back'); return; }
    if (!current.back) return;
    fx('back');
    var to = current.back;
    if (state.online && state.screen !== 'custom') { to = 'mode'; state.online = false; }   // オンライン中の「戻る」は退室
    go(to);
  }

  /* ---------------- ケントの指南 ---------------- */
  var LINES = ['よう。ここではメニューもハンドルで動かす。', '右に傾ければ次、左なら前だ。倒し続ければ流れるぞ。',
    '真っ直ぐがずれたら、右のハンドルを一度叩け。', '走りの指南は、コースに出られるようになってからだ。'];
  function story() {
    var d = $('dialog'), n = 0, say = d.querySelector('.say');
    d.querySelector('.big').innerHTML = art.kent(190);
    function line() {
      var text = n === 0 && profile.name ? 'よう、' + profile.name + '。' + LINES[0].replace('よう。', '') : LINES[n];
      say.innerHTML = '<b>ケント</b>' + esc(text) + '<small>タップで次へ</small>';
    }
    line();
    d.hidden = false;
    d.onclick = function () {
      n++;
      fx('move');
      if (n >= LINES.length) d.hidden = true;
      else line();
    };
  }

  /* ---------------- タイトル ---------------- */
  var demo = { idle: 0, step: 0 };
  var DEMO = [['highway', 1], ['pass', 0], ['beach', 0], ['onsen', 1]];
  function titleShot() {
    var d = DEMO[demo.step];
    return { place: d[0], time: d[1], cars: [sceneCar(state.car), sceneCar(2)], frame: 'title', dist: 12.5 };
  }
  function titleScene(instant) { setScene(titleShot(), instant); }
  function titleEnter() {
    demo.idle = demo.step = 0;
    titleScene(true);
    var logo = $('titleLogo');
    logo.textContent = '';
    var img = new Image();
    img.alt = 'ナカザワ イルデゼルト';
    img.onerror = function () { ILDES.logo.mount(logo, { width: 460 }); };
    img.src = 'logo.webp';
    logo.appendChild(img);
  }
  function startGame() {
    unlock();
    tilt.start();
    tilt.hold(300);                 // タップした時の持ち方を基準にする
    guard();
    var root = document.documentElement;
    if (root.requestFullscreen && navigator.maxTouchPoints > 0) {
      root.requestFullscreen().then(function () {
        if (screen.orientation && screen.orientation.lock) screen.orientation.lock('landscape').catch(function () {});
      }).catch(function () {});
    }
    fx('ok');
    state.nameFrom = '';
    go(!session.tilt ? 'tilt' : !profile.name ? 'name' : 'mode');
  }
  $('titleScreen').addEventListener('click', startGame);

  /* ---------------- ハンドル ---------------- */
  var wheelDrag = null, over = false;
  function calibrate() {
    var r = tilt.calibrate();
    if (r === 'ok') { fx('cal'); toast('真っ直ぐを登録しました'); $('flash').animate([{ opacity: 0.25 }, { opacity: 0 }], { duration: 260 }); }
    else if (r === 'flat') { fx('no'); toast('端末を少し立ててから押してください'); }
    else toast('傾きセンサーがありません。ハンドルを横に引くと試せます');
    if (state.screen === 'tilt' && r !== 'flat') cards.goTo(1);      // 次の「決定」で進める
  }
  function grab(e) {
    e.preventDefault();
    wheelDrag = { x: stagePoint(e).x, moved: false };
  }
  $('wheel').addEventListener('pointerdown', grab);
  $('wheel').addEventListener('keydown', function (e) { if (e.key === 'Enter') { e.stopPropagation(); calibrate(); } });
  function drawWheel(roll) {
    var max = tilt.maxDeg();
    var shown = Math.max(-max, Math.min(max, roll));
    $('wheelRot').setAttribute('transform', 'rotate(' + shown.toFixed(1) + ' 32 32)');
    if (!over && Math.abs(roll) >= max) over = true;
    else if (over && Math.abs(roll) < max - 1) over = false;
    $('wheel').classList.toggle('over', over);
    var label = tilt.hasSensor() ? '真っ直ぐ' : '引いて試す';
    var span = $('wheel').lastElementChild;
    if (span.textContent !== label) span.textContent = label;
  }

  /* ---------------- 指、マウス、キー ---------------- */
  var muteUntil = 0, sceneDrag = null;
  function mute() { muteUntil = performance.now() + 600; cards.centerFirst(); }
  stage.addEventListener('pointerdown', function (e) {
    if (e.target.closest('#wheel, #bigWheel, input, .namebox, #flip') || state.screen === 'title' || state.screen === 'loading') return;
    if (e.target.closest('#cards, #ops, .knobs, .list, .rows, .more')) mute();   // タップ直後は傾きを止める
    if (e.target.closest('.arrow')) return;
    var p = stagePoint(e);
    if (p.y >= 222 && p.y < 336 && !e.target.closest('#ops, .more')) cards.dragStart(p.x);
    else if (p.y > 60 && p.y < 222 && !e.target.closest('button, .side, .rows, .choice, .angleBox, .namenote')) sceneDrag = p.x;
  });
  window.addEventListener('pointermove', function (e) {
    var p = stagePoint(e);
    if (wheelDrag) {
      var dx = p.x - wheelDrag.x;
      if (Math.abs(dx) > 6) wheelDrag.moved = true;
      if (wheelDrag.moved) tilt.setVirtual(Math.max(-90, Math.min(90, dx * 0.6)));
    }
    cards.dragMove(p.x);
    if (sceneDrag !== null && scene) { scene.drag(p.x - sceneDrag); sceneDrag = p.x; }
    if (e.pointerType === 'mouse' && !e.buttons) tilt.setHover((p.x - view.W / 2) / (view.W / 2) * 24, (p.y - 196) / 196 * 12);
  });
  function release(cancelled) {
    if (wheelDrag) {
      if (!wheelDrag.moved && !cancelled) calibrate();
      tilt.setVirtual(null);
      wheelDrag = null;
    }
    cards.dragEnd();
    sceneDrag = null;
  }
  window.addEventListener('pointerup', function () { release(false); });
  window.addEventListener('pointercancel', function () { release(true); });
  stage.addEventListener('wheel', function (e) {
    if (state.screen === 'title' || state.screen === 'loading') return;
    var d = Math.sign(e.deltaY || e.deltaX);
    if (current.rows) current.rows(d);
    else cards.move(d);
  }, { passive: true });
  function step(d) {
    mute();
    if (current.value) current.value(d);
    else cards.move(d);
  }
  $('opOk').addEventListener('click', function () { confirm(cards.index()); });
  $('opBack').addEventListener('click', back);
  var KEYS = { a: 'ArrowLeft', d: 'ArrowRight', w: 'ArrowUp', s: 'ArrowDown', ' ': 'Enter', Backspace: 'Escape' };
  document.addEventListener('keydown', function (e) {
    if (state.screen === 'loading') return;                 // 読み込み中は受け付けない
    if (e.target && e.target.tagName === 'INPUT') {         // 文字の入力中は、決定と中断だけ
      if (e.key === 'Enter' && !e.isComposing && e.keyCode !== 229) { e.preventDefault(); confirm(0); }
      else if (e.key === 'Escape' && !e.isComposing) e.target.blur();
      return;
    }
    if (e.ctrlKey || e.metaKey || e.altKey) return;         // ブラウザの操作 (拡大など) は妨げない
    var raw = e.key.length === 1 ? e.key.toLowerCase() : e.key;
    var key = KEYS[raw] || raw;
    // Tab で移動してボタンに合わせている時は、そのボタンを押す
    if (key === 'Enter' && e.target && e.target.tagName === 'BUTTON' && e.target.matches(':focus-visible')) return;
    if (state.screen === 'title') { if (key === 'Enter') { e.preventDefault(); startGame(); } return; }
    if (key === 'ArrowLeft') { e.preventDefault(); step(-1); }
    else if (key === 'ArrowRight') { e.preventDefault(); step(1); }
    else if (key === 'ArrowUp' && current.rows) { e.preventDefault(); current.rows(-1); }
    else if (key === 'ArrowDown' && current.rows) { e.preventDefault(); current.rows(1); }
    else if (key === 'Enter') { e.preventDefault(); if (!$('dialog').hidden) $('dialog').click(); else confirm(cards.index()); }
    else if (key === 'Escape') { e.preventDefault(); back(); }
    else if (key === 'c') calibrate();
  });
  /* 指やマウスで押した後は、ボタンに残った選択を外す (次の Enter が別の操作にならないように) */
  document.addEventListener('click', function (e) {
    var b = e.target.closest && e.target.closest('button');
    if (b && e.detail > 0) b.blur();
  });

  /* ---------------- 上下の反転、誤操作の防止、戻る、復帰 ---------------- */
  $('flip').addEventListener('click', function (e) {
    e.stopPropagation();
    manualFlip = true;
    view.dir = -view.dir;
    settings.flip = view.dir;
    save();
    tilt.hold(500);
    fit();
  });
  document.addEventListener('contextmenu', function (e) { if (e.target.tagName !== 'INPUT') e.preventDefault(); });
  ['gesturestart', 'dblclick', 'touchmove'].forEach(function (name) {
    document.addEventListener(name, function (e) { e.preventDefault(); }, { passive: false });
  });
  /* ブラウザの「戻る」は、ゲームの中の「戻る」として扱う。タイトルではそのまま戻れる */
  function guard() {
    try { if (!history.state || !history.state.ildes) history.pushState({ ildes: 1 }, ''); } catch (e) { /* 使えない環境 */ }
  }
  document.addEventListener('click', function () { if (state.screen !== 'title' && state.screen !== 'loading') guard(); });
  window.addEventListener('popstate', function () {
    if (state.screen === 'title' || state.screen === 'loading') return;
    var toTitle = $('dialog').hidden && current.back === 'title';
    back();
    if (!toTitle) guard();
  });
  document.addEventListener('visibilitychange', function () {
    if (document.hidden) return;
    if (audio && audio.state === 'suspended') audio.resume().catch(function () {});
    last = performance.now();
    slow.sum = slow.n = slow.bad = 0;
  });

  /* ランクアップの演出 (見本では名前の板を押すと確認できる) */
  var rank = 1;
  $('plate').addEventListener('click', function () {
    if (state.screen === 'tilt' || state.screen === 'name') return;
    rank = rank % 9 + 1;
    $('rank').textContent = 'C' + rank;
    fx('cal');
    var p = $('plate');
    p.classList.remove('up');
    void p.offsetWidth;
    p.classList.add('up');
  });

  /* ---------------- 毎フレーム ---------------- */
  var last = performance.now(), frameNo = 0;
  var rowStep = { engaged: false };
  function frame(now) {
    var dt = Math.max(0, Math.min(0.05, (now - last) / 1000));
    var elapsed = now - last;
    last = now;
    frameNo++;
    var v = tilt.update(dt);
    if (state.screen === 'loading') { requestAnimationFrame(frame); return; }
    watchPosture(now);
    watchLoad(elapsed);
    var lean = tilt.lean();
    var muted = now < muteUntil || !$('dialog').hidden || moving;
    var angle = muted ? 0 : v.roll;
    if (current.still) {
      // 傾き設定と名前の入力: 傾けてもカードは動かさない
      cards.update(dt, 0, tilt.stepDeg(), tilt.maxDeg(), lean);
      if (current.frame) current.frame(v);
    } else if (state.screen !== 'title') {
      if (current.rows) {
        // 設定画面: 傾きは行の移動に使う
        if (!rowStep.engaged && Math.abs(angle) >= tilt.stepDeg()) { rowStep.engaged = true; current.rows(Math.sign(angle)); }
        else if (rowStep.engaged && Math.abs(angle) < tilt.stepDeg() * 0.6) rowStep.engaged = false;
        cards.update(dt, 0, tilt.stepDeg(), tilt.maxDeg(), lean);
      } else {
        cards.update(dt, angle, tilt.stepDeg(), tilt.maxDeg(), lean);
      }
      drawWheel(v.roll);
      var mini = $('mini');
      if (mini) mini.style.transform = 'perspective(600px) rotateY(' + (lean.x * 12).toFixed(2) + 'deg) rotateX(' + (-lean.y * 6).toFixed(2) + 'deg)';
    } else {
      $('titleLogo').style.transform = 'perspective(800px) rotateY(' + (lean.x * 12).toFixed(2) + 'deg) rotateX(' + (-lean.y * 6).toFixed(2) + 'deg) translateX(' + (lean.x * -10).toFixed(1) + 'px)';
      demo.idle += dt;
      if (demo.idle > 12) {        // 放置すると場面が順に流れる
        demo.idle = 6;
        demo.step = (demo.step + 1) % DEMO.length;
        titleScene();
      }
    }
    if (scene && !(settings.quality === 'low' && frameNo % 2)) {
      scene.update(settings.quality === 'low' ? dt * 2 : dt, lean, false);
      scene.render();
    }
    requestAnimationFrame(frame);
  }

  /* ---------------- 始動 ---------------- */
  $('face').innerHTML = art.kent(36);
  $('money').innerHTML = data.economy.startMoney.toLocaleString('ja-JP') + '<i>円</i>';
  tilt.listen();          // 許可がいらない端末では、縦持ちの向きの判断に使える
  fit();

  var hot = window.claude && window.claude.hot;
  function start(saved) {
    if (saved && saved.screen) Object.assign(state, saved);
    // 作り直しの途中で画面が残っていれば、読み込みの後でそこへ戻る
    var resume = screens[state.screen] && state.screen !== 'tilt' && state.screen !== 'name' ? state.screen : null;
    if (resume) session.tilt = true;
    boot(resume || 'title');
    requestAnimationFrame(frame);
  }
  if (hot && hot.snapshot) hot.snapshot(function () { return state; });
  if (hot && hot.ready) hot.ready(start); else start((hot && hot.data) || {});

  // 確認用: 画面の状態を読めるようにする
  ILDES.menu = { state: state, settings: settings, store: loaded.status, view: view, tilt: tilt, cards: cards, timer: timer, go: function (n) { go(n, true); }, scene: function () { return scene; },
    profile: function () { return profile; } };
})();
