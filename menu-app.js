/*
 * メニューの画面と操作。データは ILDES.resolve() の結果を使う。
 * 3D の部品 (vendor-three.js と scene-*.js) は後から読み込む。
 * 読めない時は、同じ場所の画像 (bg-*.jpg, car-*.png) に切り替えて、その旨を画面に出す。
 */
(function () {
  'use strict';
  var data = ILDES.resolve();
  var art = ILDES.art;
  var $ = function (id) { return document.getElementById(id); };
  var stage = $('stage');

  /* ---------------- 保存する設定 ---------------- */
  var DEFAULTS = { sens: 3, maxDeg: 2, dead: 2, quality: 'high', vib: true, sfx: true };
  var settings = Object.assign({}, DEFAULTS);
  try { Object.assign(settings, JSON.parse(localStorage.getItem('ildes:menu:settings') || '{}')); } catch (e) { /* 保存できない環境でも動く */ }
  function save() {
    try { localStorage.setItem('ildes:menu:settings', JSON.stringify(settings)); } catch (e) { /* 無視 */ }
  }

  var tilt = ILDES.tilt.create(settings);
  var scene = null;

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
  var view = { k: 1, portrait: false, cx: 0, cy: 0 };
  function fit() {
    var f = $('frame'), w = f.clientWidth, h = f.clientHeight, r = f.getBoundingClientRect();
    view.portrait = h > w;
    view.k = view.portrait ? Math.min(h / 852, w / 393) : Math.min(w / 852, h / 393);
    view.cx = r.left + w / 2;
    view.cy = r.top + h / 2;
    stage.style.transform = 'translate(-50%,-50%) ' + (view.portrait ? 'rotate(90deg) ' : '') + 'scale(' + view.k + ')';
    if (scene) scene.resize(view.k);
  }
  function stagePoint(e) {
    var dx = e.clientX - view.cx, dy = e.clientY - view.cy;
    var x = view.portrait ? dy / view.k : dx / view.k;
    var y = view.portrait ? -dx / view.k : dy / view.k;
    return { x: x + 426, y: y + 196.5 };
  }
  window.addEventListener('resize', fit);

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
  function panel(top, html) {
    var e = el('div', 'abs panel slide', html);
    e.style.top = top + 'px';
    return e;
  }
  function rec(label, value) { return '<div class="rec">' + esc(label) + '<b class="num">' + esc(value) + '</b></div>'; }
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
  var ACCENT = { port: '#007c83', pass: '#c2440f', highway: '#07794a', beach: '#0071ad', onsen: '#b12c25', cape: '#1f5aa6', garage: '#9a5b0c' };

  function carAt(i) { return data.cars[i]; }
  function carColor(i) { return carAt(i).colors[state.color[i] % carAt(i).colors.length]; }
  function sceneCar(i) { return { spec: carAt(i), color: carColor(i).hex, wheel: WHEELS[state.wheel][1], aura: i === state.car ? AURAS[state.aura][1] : null }; }

  /* 車の絵。3D が使える時は今の色で描き、使えない時は用意した画像 */
  var picCache = {};
  function carPic(i) {
    if (!scene) return 'car-' + carAt(i).id + '.png';
    var key = i + carColor(i).hex + state.wheel;
    return picCache[key] || (picCache[key] = ILDES.scene3d.carImage(carAt(i), carColor(i).hex, { wheel: WHEELS[state.wheel][1] }));
  }

  var MODES = [
    { id: 'race', jp: 'レース', place: 'pass', time: 0, rec: [['勝利数', '0'], ['出走数', '0']] },
    { id: 'time', jp: 'タイムアタック', place: 'highway', time: 1, rec: [['自己ベスト', "--'--.---"], ['ゴースト', 'なし']] },
    { id: 'online', jp: 'オンライン対戦', place: 'port', time: 0, rec: [['戦績', '0勝0敗'], ['連勝', '0']] },
    { id: 'free', jp: 'フリー走行', place: 'beach', time: 0, rec: [['走行距離', '0.0 km']] },
    { id: 'daily', jp: 'デイリー', place: 'cape', time: 0, lock: 'タイムアタックを1回完走すると開きます', rec: [['連続日数', '0日']] },
    { id: 'story', jp: 'ケントの指南', place: 'onsen', time: 1, rec: [] },
    { id: 'garage', jp: 'ガレージ', place: 'garage', time: 0, rec: [['所持車', '1台']] },
    { id: 'settings', jp: '設定', place: 'garage', time: 0, rec: [], icon: 'settings' }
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
    [['#17191d', 15], [getComputedStyle(stage).getPropertyValue('--accent').trim(), 8]].forEach(function (s) {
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
    dot(pts[0], '#ffc400');
    return c;
  }

  /* ---------------- カード ---------------- */
  function makeCard(item) {
    var b = el('button', 'card' + (item.lock ? ' is-locked' : ''));
    var html = '';
    if (item.bg) html += '<img class="bg" alt="" src="bg-' + item.bg + '.jpg">';
    if (item.car !== undefined) html += '<img class="carpic" alt="" src="' + carPic(item.car) + '">';
    if (item.lock) html += '<span class="mark">' + art.icon('lock', 26) + '<b>未解放</b></span>';
    else if (item.mark) html += '<span class="mark">' + item.mark + '</span>';
    b.innerHTML = '<span class="halo"></span><span class="face">' + html + '<span class="glare"></span>' +
      '<span class="label">' + esc(item.jp) + '</span></span>';
    return b;
  }

  var cards = ILDES.carousel.create({
    host: $('cards'), centerX: 426,
    render: makeCard,
    onChange: function (i) { fx('move'); if (current.change) current.change(i); },
    onConfirm: function (i) { confirm(i); }
  });
  var current = {};       // 今の画面の { title, cards, index, change(i), confirm(i), back }

  /* ---------------- 場面の切り替え ---------------- */
  var sceneTimer = null, shot = null;
  function applyScene() {
    if (!shot) return;
    if (scene) scene.show(shot);
    else drawFallback(shot);
  }
  function drawFallback(o) {
    var back = $('backdrop'), car = $('backcar');
    var src = 'bg-' + o.place + '.jpg';
    if (back.getAttribute('src') !== src) back.src = src;
    var first = o.cars[0];
    car.hidden = !first;
    if (!first) return;
    var w = Math.round(3200 / (o.dist || 10));
    car.src = 'car-' + first.spec.id + '.png';
    car.style.width = w + 'px';
    car.style.left = ((o.view ? o.view.cx : 426) - w / 2) + 'px';
    car.style.top = ((o.view ? o.view.cy : 196) - w * 0.27) + 'px';
  }
  /** o = { place, time, weather, cars, view:{cx,cy}, dist } */
  function setScene(o, instant) {
    clearTimeout(sceneTimer);
    function apply() {
      shot = o;
      stage.style.setProperty('--accent', ACCENT[o.place]);
      applyScene();
    }
    if (instant) { apply(); return; }
    // カードが流れている間は切り替えない (止まりかけてから)
    sceneTimer = setTimeout(function () {
      $('streak').animate([{ transform: 'translateX(-160px)' }, { transform: 'translateX(900px)' }], { duration: 260, easing: 'ease-in-out' });
      sceneTimer = setTimeout(apply, 110);
    }, 110);
  }

  /* ---------------- 3D の部品を後から読み込む ---------------- */
  var SCENE_FILES = ['vendor-three.js', 'scene-kit.js', 'scene-car.js', 'scene-places.js', 'scene-stage.js'];
  var load3D = { failed: null };
  function fail3D(why) {
    if (load3D.failed) return;
    load3D.failed = why;
    var n = $('notice');
    n.textContent = '3Dを表示できないので、画像で表示しています。（' + why + '）';
    n.hidden = false;
    setTimeout(function () { n.hidden = true; }, 7000);
    applyScene();
  }
  function start3D() {
    try {
      var s = ILDES.scene3d.createStage($('gl'));
      s.resize(view.k);
      s.setQuality(settings.quality);
      scene = s;
    } catch (err) {
      console.warn(err);
      fail3D('この端末で3Dが使えません');
      return;
    }
    try {
      $('backcar').hidden = true;
      applyScene();
      if (current.cards) { cards.set(current.cards, cards.index()); if (current.redraw) current.redraw(); }
    } catch (err) {
      console.warn(err);
      scene = null;
      fail3D('場面を組み立てられませんでした');
    }
  }
  function loadScripts() {
    SCENE_FILES.forEach(function (file, i) {
      var s = document.createElement('script');
      s.src = file;
      s.async = false;          // 並びの順に実行する
      s.onerror = function () { fail3D(file + ' を読み込めません'); };
      if (i === SCENE_FILES.length - 1) s.onload = function () {
        if (load3D.failed) return;
        if (ILDES.scene3d) start3D();
        else fail3D('3Dの部品が足りません');
      };
      document.body.appendChild(s);
    });
  }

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
  var VIEW = { mode: { cx: 500, cy: 196 }, car: { cx: 470, cy: 188 }, custom: { cx: 420, cy: 184 }, course: { cx: 505, cy: 208 },
    ready: { cx: 480, cy: 200 }, room: { cx: 404, cy: 208 }, settings: { cx: 215, cy: 196 }, title: { cx: 426, cy: 286 } };

  screens.mode = function () {
    var box = $('screen');
    state.online = false;
    function show(i) {
      var m = MODES[i];
      state.mode = i;
      box.textContent = '';
      if (m.rec.length) box.appendChild(panel(62, m.rec.map(function (r) { return rec(r[0], r[1]); }).join('')));
      if (m.lock) box.appendChild(el('div', 'abs locked-sign pop', art.icon('lock', 34) + '<span><b>未解放</b>' + esc(m.lock) + '</span>'));
    }
    function sceneFor(m, instant) {
      setScene({ place: m.place, time: m.time, cars: [sceneCar(state.car)], view: VIEW.mode, dist: m.place === 'garage' ? 8.8 : 10 }, instant);
    }
    show(state.mode);
    sceneFor(MODES[state.mode], true);
    var items = MODES.map(function (m) {
      return { jp: m.jp, bg: m.place, lock: m.lock, car: m.id === 'garage' ? state.car : undefined, mark: m.icon ? art.icon(m.icon, 32) : '' };
    });
    return {
      title: 'MODE SELECT', back: 'title', cards: items, index: state.mode,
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

  function stats(car) {
    var p = car.perf;
    return [['最高速', p.topSpeedKmh / 260, p.topSpeedKmh + 'km/h'], ['馬力', p.powerKW / 220, p.powerKW + 'kW'],
      ['軽さ', (1700 - car.massKg) / 900, car.massKg + 'kg'], ['曲がり', p.lateralG / 1.2, p.lateralG.toFixed(2) + 'G'],
      ['止まり', p.brakeG / 1.25, p.brakeG.toFixed(2) + 'G']].map(function (s) {
      return '<div class="stat">' + s[0] + '<i><em style="width:' + Math.round(Math.min(1, s[1]) * 100) + '%"></em></i><b class="num">' + s[2] + '</b></div>';
    }).join('');
  }

  screens.car = function () {
    var box = $('screen');
    var items = data.cars.map(function (c, i) { return { jp: shortName(c.name), bg: 'garage', car: i }; });
    items.push({ jp: 'カスタマイズ', bg: 'garage', mark: art.icon('paint', 30) });
    var index = state.car;
    function sceneFor(instant) {
      setScene({ place: 'garage', time: 0, cars: [sceneCar(state.car)], view: VIEW.car, dist: 7.6 }, instant);
    }
    function show(i) {
      if (i >= data.cars.length) return;
      state.car = i;
      var c = carAt(i);
      box.textContent = '';
      box.appendChild(panel(62, '<div class="price num">' + c.price.toLocaleString('ja-JP') + '<i>円</i></div>' +
        rec('駆動', c.drive) + stats(c) + rec('チューニング', '0段')));
    }
    show(index);
    sceneFor(true);
    return {
      title: 'CAR SELECT', back: 'mode', cards: items, index: index,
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
  function gauge(color) {
    var ticks = '';
    for (var i = 0; i <= 8; i++) {
      var a = Math.PI * (1 + i / 8);
      ticks += '<path d="M' + (50 + Math.cos(a) * 30) + ' ' + (38 + Math.sin(a) * 30) + 'L' + (50 + Math.cos(a) * 37) + ' ' + (38 + Math.sin(a) * 37) + '" stroke="#fff" stroke-width="2"/>';
    }
    return '<svg class="gauge" width="100" height="44" viewBox="0 0 100 44"><rect width="100" height="44" fill="#17191d"/><path d="M11 38a39 39 0 0178 0" fill="none" stroke="' + color + '" stroke-width="5"/>' +
      ticks + '<path d="M50 38L28 17" stroke="' + color + '" stroke-width="3.5"/></svg>';
  }
  function dots(colors, on) {
    return '<div class="dots">' + colors.map(function (c, k) { return '<i class="' + (k === on ? 'on' : '') + '" style="background:' + (c || 'repeating-linear-gradient(45deg,#fff 0 4px,#ccd2d6 4px 8px)') + '"></i>'; }).join('') + '</div>';
  }
  function customMark(id) {
    if (id === 'color') return '';
    if (id === 'meter') return gauge(METERS[state.meter][1]);
    return art.icon(id, 34);
  }
  screens.custom = function () {
    var box = $('screen');
    function side() {
      box.textContent = '';
      var list = el('div', 'abs list slide');
      data.cars.forEach(function (car, i) {
        var b = el('button', '', '<img alt="" src="' + carPic(i) + '"><b>' + esc(shortName(car.name)) + '</b>');
        b.setAttribute('aria-pressed', String(i === state.car));
        b.addEventListener('click', function () { fx('move'); state.car = i; cards.set(items(), state.custom); side(); refresh(true); });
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
        extra = '<div class="dots">' + gauge(METERS[state.meter][1]) + '</div>';
      }
      box.appendChild(el('div', 'abs choice slide', '<h2>' + CUSTOM[state.custom].jp + '</h2><output>' + value + '</output>' + extra));
    }
    function refresh(instant) {
      setScene({ place: 'garage', time: 0, cars: [sceneCar(state.car)], view: VIEW.custom, dist: state.custom === 1 ? 6.8 : 8 }, instant);
    }
    function items() {
      return CUSTOM.map(function (c) { return { jp: c.jp, lock: c.lock, bg: 'garage', car: c.id === 'color' ? state.car : undefined, mark: customMark(c.id) }; });
    }
    side();
    refresh(true);
    return {
      title: 'CAR CUSTOMIZE', back: state.back, cards: items(), index: state.custom,
      redraw: side,
      change: function (i) { state.custom = i; side(); refresh(); },
      confirm: function (i) {
        if (CUSTOM[i].lock) { fx('no'); toast(CUSTOM[i].lock); return false; }
        if (i === 0) state.color[state.car] = (state.color[state.car] + 1) % carAt(state.car).colors.length;
        if (i === 1) state.wheel = (state.wheel + 1) % WHEELS.length;
        if (i === 2) state.aura = (state.aura + 1) % AURAS.length;
        if (i === 3) state.meter = (state.meter + 1) % METERS.length;
        if (i === 0 || i === 3) cards.set(items(), i);    // カードの絵も今の色にする
        side();
        refresh(true);
        return true;
      }
    };
  };

  screens.course = function () {
    var box = $('screen');
    var items = COURSES.map(function (c) { return { jp: c.jp, bg: c.place }; });
    function place(instant) {
      setScene({ place: COURSES[state.course].place, time: state.time, weather: state.weather, cars: [sceneCar(state.car)], view: VIEW.course, dist: 10.2 }, instant);
    }
    function show(i) {
      state.course = i;
      var entry = COURSES[i], info = courseInfo(entry);
      stage.style.setProperty('--accent', ACCENT[entry.place]);
      box.textContent = '';
      var p = panel(58, '');
      p.style.paddingTop = '5px';
      p.style.paddingBottom = '7px';
      p.appendChild(miniMap(info));
      p.insertAdjacentHTML('beforeend', rec(info.laps, info.km + ' km') + rec('ベスト', "--'--.---") + rec('ゴースト', 'なし'));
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
      p.appendChild(knobs);
      box.appendChild(p);
    }
    show(state.course);
    place(true);
    return {
      title: 'COURSE SELECT', back: 'car', cards: items, index: state.course,
      change: function (i) { show(i); place(); },
      confirm: function () { go('ready'); return true; }
    };
  };

  screens.ready = function () {
    var box = $('screen');
    var c = carAt(state.car), entry = COURSES[state.course], info = courseInfo(entry);
    box.appendChild(panel(62, rec('コース', entry.jp) + rec('車', shortName(c.name)) + rec('距離', info.km + ' km') +
      rec('時間と天気', TIMES[state.time] + '・' + WEATHER[state.weather]) + rec('変速', TRANS[state.trans]) +
      (state.online ? rec('ゲスト', '準備OK') : '')));
    setScene({ place: entry.place, time: state.time, weather: state.weather, cars: [sceneCar(state.car)], view: VIEW.ready, dist: 8.6 }, true);
    var items = [{ jp: state.online ? '準備OK' : 'スタート', bg: entry.place, mark: art.icon('start', 30) }];
    if (!state.online) items.push({ jp: '選び直す', bg: 'garage', mark: art.icon('back', 30) });
    return {
      title: 'READY', back: 'course', cards: items, index: 0,
      confirm: function (i) {
        if (i === 1) { go('course'); return true; }
        toast('走行画面はこれから作ります');
        return true;
      }
    };
  };

  screens.room = function () {
    var box = $('screen');
    box.appendChild(el('div', 'abs roomno num', '<small>部屋番号</small><b>4821</b>'));
    function plate(x, html, cls) {
      var p = el('div', 'abs player slide ' + (cls || ''), html);
      p.style.left = x + 'px';
      p.style.top = '64px';
      box.appendChild(p);
    }
    plate(8, '<b>ドライバー<em>C1</em></b><span>' + esc(shortName(carAt(state.car).name)) + '</span>', 'me');
    plate(220, '<b>ゲスト<em>B3</em></b><span>' + esc(shortName(carAt(2).name)) + '</span>');
    plate(432, '募集中', 'empty');
    plate(644, '募集中', 'empty');
    setScene({ place: 'port', time: 0, cars: [sceneCar(state.car), sceneCar(2), sceneCar(0), sceneCar(3)], view: VIEW.room, dist: 15.5 }, true);
    return {
      title: 'ONLINE ROOM', back: 'mode', index: 0,
      cards: [{ jp: 'この人数で始める', bg: 'port', mark: art.icon('start', 30) }, { jp: '退室する', bg: 'garage', mark: art.icon('back', 30) }],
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
    save();
    fx('move');
    if (row[1] === 'quality' && scene) scene.setQuality(settings.quality);
  }
  screens.settings = function () {
    var box = $('screen');
    function draw() {
      box.textContent = '';
      var list = el('div', 'abs rows');
      var first = Math.max(0, Math.min(ROWS.length - 5, state.row - 2));
      ROWS.slice(first, first + 5).forEach(function (row, k) {
        var r = first + k;
        var d = el('div', 'row' + (r === state.row ? ' on' : ''), '<span>' + row[0] + '</span>');
        var out = el('output', 'num', row[3][row[2].indexOf(settings[row[1]])]);
        var dec = el('button', '', '◀'), inc = el('button', '', '▶');
        dec.setAttribute('aria-label', row[0] + 'を前の値へ');
        inc.setAttribute('aria-label', row[0] + 'を次の値へ');
        dec.addEventListener('click', function () { state.row = r; changeValue(r, -1); draw(); });
        inc.addEventListener('click', function () { state.row = r; changeValue(r, 1); draw(); });
        d.addEventListener('click', function (e) { if (e.target.tagName !== 'BUTTON') { state.row = r; draw(); } });
        d.appendChild(dec);
        d.appendChild(out);
        d.appendChild(inc);
        list.appendChild(d);
      });
      box.appendChild(list);
    }
    draw();
    setScene({ place: 'garage', time: 0, cars: [sceneCar(state.car)], view: VIEW.settings, dist: 10 }, true);
    return {
      title: 'SETTINGS', back: 'mode', index: 0,
      cards: [{ jp: '真っ直ぐを登録', bg: 'garage', mark: art.icon('wheel', 34) }, { jp: '初期値に戻す', bg: 'garage', mark: art.icon('back', 32) }],
      rows: function (dir) { state.row = (state.row + dir + ROWS.length) % ROWS.length; fx('move'); draw(); },
      value: function (dir) { changeValue(state.row, dir); draw(); },
      confirm: function (i) {
        if (i === 0) calibrate();
        else { Object.assign(settings, DEFAULTS); save(); if (scene) scene.setQuality(settings.quality); draw(); toast('初期値に戻しました'); }
        return true;
      }
    };
  };

  /* ---------------- 画面の移動 ---------------- */
  var moving = false;
  function build(name) {
    state.screen = name;
    $('screen').textContent = '';
    $('dialog').hidden = true;
    var title = name === 'title';
    $('titleScreen').hidden = !title;
    ['top', 'cards', 'bar'].forEach(function (id) { $(id).hidden = title; });
    $('wheel').hidden = title;
    if (title) { current = {}; state.online = false; timer.stop(); titleEnter(); return; }
    current = {};
    var def = screens[name]();
    Object.assign(current, def);
    $('heading').firstElementChild.textContent = def.title;
    $('heading').classList.remove('slide');
    void $('heading').offsetWidth;
    $('heading').classList.add('slide');
    cards.set(def.cards, def.index);
    $('backText').textContent = state.online && name !== 'custom' ? '退室' : '戻る';
    startTimer(name);
  }
  /** 斜めの幕が横切る間に画面を入れ替える */
  function go(name, instant) {
    if (instant) { build(name); return; }
    if (moving) return;
    moving = true;
    $('wipe').animate([{ transform: 'translateX(-1150px)' }, { transform: 'translateX(900px)' }], { duration: 320, easing: 'cubic-bezier(.45,.05,.55,.95)' });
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
    function line() { say.innerHTML = '<b>ケント</b>' + esc(LINES[n]) + '<small>タップで次へ</small>'; }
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
  function titleScene(instant) {
    var d = DEMO[demo.step];
    setScene({ place: d[0], time: d[1], cars: [sceneCar(state.car), sceneCar(2)], view: VIEW.title, dist: 12.5 }, instant);
  }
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
    var root = document.documentElement;
    if (root.requestFullscreen && navigator.maxTouchPoints > 0) {
      root.requestFullscreen().then(function () {
        if (screen.orientation && screen.orientation.lock) screen.orientation.lock('landscape').catch(function () {});
      }).catch(function () {});
    }
    fx('ok');
    go('mode');
  }
  $('titleScreen').addEventListener('click', startGame);

  /* ---------------- ハンドル ---------------- */
  var wheelDrag = null, over = false;
  function calibrate() {
    var r = tilt.calibrate();
    if (r === 'ok') { fx('cal'); toast('真っ直ぐを登録しました'); $('flash').animate([{ opacity: 0.25 }, { opacity: 0 }], { duration: 260 }); }
    else if (r === 'flat') { fx('no'); toast('端末を少し立ててから押してください'); }
    else toast('傾きセンサーがありません。ハンドルを横に引くと試せます');
  }
  $('wheel').addEventListener('pointerdown', function (e) {
    e.preventDefault();
    wheelDrag = { x: stagePoint(e).x, moved: false };
  });
  $('wheel').addEventListener('keydown', function (e) { if (e.key === 'Enter') { e.stopPropagation(); calibrate(); } });
  function drawWheel(roll) {
    var max = tilt.maxDeg();
    var shown = Math.max(-max, Math.min(max, roll));
    $('wheelRot').setAttribute('transform', 'rotate(' + shown.toFixed(1) + ' 32 32)');
    if (!over && Math.abs(roll) >= max) over = true;
    else if (over && Math.abs(roll) < max - 1) over = false;
    $('wheel').classList.toggle('over', over);
    var label = tilt.hasSensor() ? '真っ直ぐ' : '回して試す';
    var span = $('wheel').lastElementChild;
    if (span.textContent !== label) span.textContent = label;
  }

  /* ---------------- 指、マウス、キー ---------------- */
  var muteUntil = 0, sceneDrag = null;
  function mute() { muteUntil = performance.now() + 600; cards.centerFirst(); }
  stage.addEventListener('pointerdown', function (e) {
    if (e.target.closest('#wheel') || state.screen === 'title') return;
    if (e.target.closest('#cards, #bar, .knobs, .list, .rows')) mute();   // タップ直後は傾きを止める
    var p = stagePoint(e);
    if (p.y >= 270 && p.y < 347) cards.dragStart(p.x);
    else if (p.y > 56 && p.y < 270 && !e.target.closest('button, .panel, .rows, .choice')) sceneDrag = p.x;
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
    if (e.pointerType === 'mouse' && !e.buttons) tilt.setHover((p.x - 426) / 426 * 24, (p.y - 196) / 196 * 12);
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
    if (state.screen === 'title') return;
    var d = Math.sign(e.deltaY || e.deltaX);
    if (current.rows) current.rows(d);
    else cards.move(d);
  }, { passive: true });
  function step(d) {
    mute();
    if (current.value) current.value(d);
    else cards.move(d);
  }
  $('opPrev').addEventListener('click', function () { step(-1); });
  $('opNext').addEventListener('click', function () { step(1); });
  $('opOk').addEventListener('click', function () { confirm(cards.index()); });
  $('opBack').addEventListener('click', back);
  document.addEventListener('keydown', function (e) {
    if (state.screen === 'title') { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); startGame(); } return; }
    if (e.key === 'ArrowLeft') { e.preventDefault(); step(-1); }
    else if (e.key === 'ArrowRight') { e.preventDefault(); step(1); }
    else if (e.key === 'ArrowUp' && current.rows) { e.preventDefault(); current.rows(-1); }
    else if (e.key === 'ArrowDown' && current.rows) { e.preventDefault(); current.rows(1); }
    else if (e.key === 'Enter') { e.preventDefault(); if (!$('dialog').hidden) $('dialog').click(); else confirm(cards.index()); }
    else if (e.key === 'Escape') back();
    else if (e.key === 'c') calibrate();
  });

  /* ランクアップの演出 (見本では名前の板を押すと確認できる) */
  var rank = 1;
  $('plate').addEventListener('click', function () {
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
    last = now;
    frameNo++;
    var v = tilt.update(dt);
    var lean = tilt.lean();
    var muted = now < muteUntil || !$('dialog').hidden || moving;
    var angle = muted ? 0 : v.roll;
    if (state.screen !== 'title') {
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
  $('face').innerHTML = art.kent(44);
  $('money').innerHTML = data.economy.startMoney.toLocaleString('ja-JP') + '<i>円</i>';
  fit();

  var hot = window.claude && window.claude.hot;
  function start(saved) {
    if (saved && saved.screen) Object.assign(state, saved);
    build(screens[state.screen] ? state.screen : 'title');
    requestAnimationFrame(frame);
    loadScripts();
  }
  if (hot && hot.snapshot) hot.snapshot(function () { return state; });
  if (hot && hot.ready) hot.ready(start); else start((hot && hot.data) || {});

  // 確認用: 画面の状態を読めるようにする
  ILDES.menu = { state: state, settings: settings, tilt: tilt, cards: cards, timer: timer, go: function (n) { go(n, true); }, scene: function () { return scene; } };
})();
