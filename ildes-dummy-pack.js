/*
 * 仮データ一式（コース5・車4・地面・一般車・チューニング・お金）。
 * 値はすべて開発用の仮置きで、実在の車や道路の数値ではない。
 * ildes-contract.js の後に読み込む。
 */
(function () {
  'use strict';
  var ILDES = globalThis.ILDES;
  var G = ILDES.geometry;
  var round = function (v) { return Math.round(v * 100) / 100; };

  /* ---------------------------------------------------------- 道を作る道具 */

  // 「直進」と「左右の曲がり」を並べて中心線の点列を作る。角度は左が正。
  function turtle(commands, width, start) {
    var x = start.x, y = start.y, z = start.z, psi = start.psi, pts = [];
    var half = width / 2;
    function push() { pts.push([round(x), round(y), round(z), half, half]); }
    push();
    commands.forEach(function (c) {
      var i, n, step;
      if (c[0] === 'go') {            // ['go', 距離, 高低差]
        n = Math.max(1, Math.ceil(c[1] / 15)); step = c[1] / n;
        for (i = 0; i < n; i++) {
          x += Math.sin(psi) * step; z += Math.cos(psi) * step; y += (c[2] || 0) / n; push();
        }
      } else {                        // ['turn', 半径, 角度[度], 高低差]
        var ang = c[2] * Math.PI / 180, arc = Math.abs(ang) * c[1];
        n = Math.max(2, Math.ceil(arc / 6)); step = arc / n;
        for (i = 0; i < n; i++) {
          var da = ang / n;
          x += Math.sin(psi + da / 2) * step; z += Math.cos(psi + da / 2) * step;
          psi += da; y += (c[3] || 0) / n; push();
        }
      }
    });
    return pts;
  }

  // 極座標の式で閉じた周回路を作る。
  function ring(count, radius, height, width) {
    var pts = [];
    for (var i = 0; i < count; i++) {
      var t = i / count * Math.PI * 2, r = radius(t);
      pts.push([round(Math.sin(t) * r), round(height(t)), round(Math.cos(t) * r), width / 2, width / 2]);
    }
    return pts;
  }

  function twoWay(laneWidth) {
    return [{ d: laneWidth / 2, width: laneWidth, dir: 1 }, { d: -laneWidth / 2, width: laneWidth, dir: -1 }];
  }

  function makeGrid(startType, d) {
    if (startType === 'side_by_side') {
      return [{ back: 4, d: d }, { back: 4, d: -d }, { back: 14, d: d }, { back: 14, d: -d }];
    }
    return [{ back: 6, d: d }, { back: 14, d: -d }, { back: 22, d: d }, { back: 30, d: -d }];
  }

  function makeRoute(paths, opt) {
    var built = {};
    paths.forEach(function (p) { built[p.id] = G.buildPath(p.points, p.closed); });
    var L = G.buildRoute(opt, built).length;
    var cps = [], i;
    for (i = 1; i < 8; i++) cps.push(Math.round(L * i / 8));
    var r = {
      id: opt.id, name: opt.name, segments: opt.segments, loop: opt.loop, laps: opt.laps,
      startType: opt.startType,
      startLine: opt.loop ? 0 : 45,
      finishLine: opt.loop ? undefined : Math.floor(L - 30),
      grid: makeGrid(opt.startType, opt.gridD),
      checkpoints: cps,
      sectors: [Math.round(L / 3), Math.round(L * 2 / 3)]
    };
    return r;
  }

  /* ---------------------------------------------------------------- コース */

  // 1: 島の周回（全周版と、町を抜ける近道版）
  var islandPts = ring(220, function (t) { return 700 + 90 * Math.sin(3 * t) + 50 * Math.sin(5 * t + 1); },
    function (t) { return 9 + 6 * Math.sin(2 * t); }, 6.5);
  var islandMain = { id: 'main', kind: 'main', roadClass: 'general', closed: true, surface: 'asphalt',
    shoulderSurface: 'grass', shoulderWidth: 0.75, lanes: twoWay(3.25), points: islandPts };

  function townRoad() {
    var P = G.buildPath(islandPts, true);
    var sIn = P.length * 0.60, sOut = P.length * 0.90;
    var a = P.pointAt(sIn), b = P.pointAt(sOut), k = 300;
    var c1 = [a.x + Math.sin(a.heading) * k, a.y, a.z + Math.cos(a.heading) * k];
    var c2 = [b.x - Math.sin(b.heading) * k, b.y, b.z - Math.cos(b.heading) * k];
    var pts = [], N = 70;
    for (var i = 0; i <= N; i++) {
      var u = i / N, v = 1 - u, q = [0, 0, 0];
      var p0 = [a.x, a.y, a.z], p3 = [b.x, b.y, b.z];
      for (var j = 0; j < 3; j++) {
        q[j] = v * v * v * p0[j] + 3 * v * v * u * c1[j] + 3 * v * u * u * c2[j] + u * u * u * p3[j];
      }
      pts.push([round(q[0]), round(q[1]), round(q[2]), 3.0, 3.0]);
    }
    return { sIn: sIn, sOut: sOut, length: P.length,
      path: { id: 'town', kind: 'branch', roadClass: 'general', closed: false, surface: 'asphalt',
        shoulderSurface: 'cobble', shoulderWidth: 0.75, lanes: twoWay(3.0), points: pts } };
  }
  var town = townRoad();
  var islandPaths = [islandMain, town.path];

  var course1 = {
    id: 'd-island', name: '仮・カザワケン一周道路',
    description: '海沿いを回る周回路。町を抜ける近道版もある。',
    character: { profile: 'drift', drift: 0.7, highSpeed: 0.5, offroad: 0 },
    paths: islandPaths,
    routes: [
      makeRoute(islandPaths, { id: 'full', name: '全周', loop: true, laps: 2, startType: 'side_by_side', gridD: 1.5,
        segments: [{ path: 'main' }] }),
      // 町版: 本線を sIn まで走り、町の道を抜けて sOut で本線へ戻る
      makeRoute(islandPaths, { id: 'town', name: '町版', loop: true, laps: 3, startType: 'side_by_side', gridD: 1.5,
        segments: [{ path: 'main', from: town.sOut, to: town.length }, { path: 'main', from: 0, to: town.sIn },
          { path: 'town' }] })
    ],
    environment: [{ path: 'town', from: 0, to: G.buildPath(town.path.points, false).length - 1, type: 'town' }],
    patches: [],
    junctions: [{ type: 'branch', path: 'main', s: town.sIn, branch: 'town', side: 'R' },
      { type: 'merge', path: 'main', s: town.sOut, branch: 'town', side: 'R' }],
    roadblocks: [{ path: 'town', s: 5 }]
  };

  // 2: 峠（上り・下り）
  var tougeCmd = [['go', 220, 10], ['turn', 60, 35, 3], ['turn', 60, -35, 3], ['go', 120, 6]];
  [1, -1, 1, -1, 1].forEach(function (dir) {
    tougeCmd.push(['turn', 17, 180 * dir, 2], ['go', 90, 6], ['turn', 45, -25 * dir, 2],
      ['turn', 45, 25 * dir, 2], ['go', 90, 6]);
  });
  var tougePaths = [{ id: 'main', kind: 'main', roadClass: 'touge', closed: false, surface: 'asphalt',
    shoulderSurface: 'shoulder', shoulderWidth: 0.5, lanes: twoWay(2.75),
    points: turtle(tougeCmd, 5.5, { x: 0, y: 40, z: 0, psi: Math.PI / 2 }) }];
  var course2 = {
    id: 'd-touge', name: '仮・九十九折峠',
    description: 'ヘアピンが続く山道。上りと下りを選ぶ。',
    character: { profile: 'drift', drift: 1.0, highSpeed: 0.2, offroad: 0 },
    paths: tougePaths,
    routes: [
      makeRoute(tougePaths, { id: 'down', name: '下り', loop: false, laps: 1, startType: 'side_by_side', gridD: 1.35,
        segments: [{ path: 'main', from: 'end', to: 0 }] }),
      makeRoute(tougePaths, { id: 'up', name: '上り', loop: false, laps: 1, startType: 'side_by_side', gridD: 1.35,
        segments: [{ path: 'main' }] })
    ],
    environment: [], patches: [], junctions: [], roadblocks: []
  };

  // 3: 橋と海底トンネル（細長い周回で往復を表す。同じ命令を2回並べると必ず閉じる）
  var half = [['go', 300, 0], ['turn', 500, 12], ['turn', 500, -12], ['go', 300, 25], ['go', 500, 0],
    ['go', 300, -25], ['go', 200, 0], ['turn', 120, 180]];
  var half2 = [['go', 300, 0], ['turn', 500, 12], ['turn', 500, -12], ['go', 300, -28], ['go', 500, 0],
    ['go', 300, 28], ['go', 200, 0], ['turn', 120, 180]];
  var hwPts = turtle(half.concat(half2), 7.0, { x: 1500, y: 4, z: 0, psi: 0 });
  hwPts.pop(); // 終点は始点と同じ位置なので除く
  var hwPaths = [{ id: 'main', kind: 'main', roadClass: 'highway', closed: true, surface: 'asphalt',
    shoulderSurface: 'shoulder', shoulderWidth: 1.75,
    lanes: [{ d: 1.75, width: 3.5, dir: 1 }, { d: -1.75, width: 3.5, dir: 1 }], points: hwPts }];
  var hwLen = G.buildPath(hwPts, true).length;
  var course3 = {
    id: 'd-highway', name: '仮・潮見大橋ライン',
    description: '大橋で渡り、海底トンネルで戻る高速路。',
    character: { profile: 'stable', drift: 0.2, highSpeed: 1.0, offroad: 0 },
    paths: hwPaths,
    routes: [makeRoute(hwPaths, { id: 'round', name: '往復', loop: true, laps: 2, startType: 'rolling', gridD: 1.75,
      segments: [{ path: 'main' }] })],
    environment: [{ path: 'main', from: hwLen * 0.11, to: hwLen * 0.36, type: 'bridge' },
      { path: 'main', from: hwLen * 0.61, to: hwLen * 0.86, type: 'tunnel' }],
    patches: [], junctions: [], roadblocks: []
  };

  // 4: 砂浜オフロード
  var beachPaths = [{ id: 'main', kind: 'main', roadClass: 'dirt', closed: true, surface: 'sand',
    shoulderSurface: 'sand', shoulderWidth: 2.0, lanes: [],
    points: ring(120, function (t) { return 260 + 60 * Math.sin(2 * t) + 25 * Math.sin(5 * t); },
      function (t) { return 1.6 + 0.6 * Math.sin(7 * t); }, 8.0) }];
  var bLen = G.buildPath(beachPaths[0].points, true).length;
  var course4 = {
    id: 'd-beach', name: '仮・白砂ダート',
    description: '滑りやすい砂と土の周回路。波打ち際は失速する。',
    character: { profile: 'offroad', drift: 0.6, highSpeed: 0.2, offroad: 1.0 },
    paths: beachPaths,
    routes: [makeRoute(beachPaths, { id: 'lap', name: '周回', loop: true, laps: 3, startType: 'signal', gridD: 2.0,
      segments: [{ path: 'main' }] })],
    environment: [],
    patches: [{ path: 'main', from: bLen * 0.20, to: bLen * 0.30, dFrom: -4, dTo: -2, surface: 'water' },
      { path: 'main', from: bLen * 0.55, to: bLen * 0.75, dFrom: -4, dTo: 4, surface: 'dirt' }],
    junctions: [], roadblocks: []
  };

  // 5: 湖畔と温泉街
  var lakePaths = [{ id: 'main', kind: 'main', roadClass: 'general', closed: true, surface: 'asphalt',
    shoulderSurface: 'shoulder', shoulderWidth: 0.75, lanes: twoWay(3.0),
    points: ring(150, function (t) { return 430 + 35 * Math.sin(4 * t) + 20 * Math.sin(7 * t); },
      function (t) { return 320 + 4 * Math.sin(3 * t); }, 6.0) }];
  var lLen = G.buildPath(lakePaths[0].points, true).length;
  var course5 = {
    id: 'd-lake', name: '仮・鏡ヶ池いでゆ道路',
    description: '中腹の湖を一周。石畳の温泉街を通る。',
    character: { profile: 'mixed', drift: 0.5, highSpeed: 0.4, offroad: 0.1 },
    paths: lakePaths,
    routes: [makeRoute(lakePaths, { id: 'lap', name: '一周', loop: true, laps: 2, startType: 'signal', gridD: 1.4,
      segments: [{ path: 'main' }] })],
    environment: [{ path: 'main', from: 0, to: lLen * 0.18, type: 'town' }],
    patches: [{ path: 'main', from: lLen * 0.04, to: lLen * 0.14, dFrom: -3, dTo: 3, surface: 'cobble' }],
    junctions: [], roadblocks: []
  };

  /* ------------------------------------------------------------------ 地面 */

  function surf(name, grip, rr, decel, disturbance, vibration, rain, snow) {
    return { name: name, grip: grip, rollingResistance: rr, decel: decel, disturbance: disturbance,
      vibration: vibration, weather: { rain: rain, snow: snow } };
  }
  var surfaces = {
    asphalt: surf('アスファルト', 1.00, 0.012, 0, 0, 0, 0.75, 0.40),
    curb: surf('縁石', 0.92, 0.015, 0, 0.1, 0.5, 0.65, 0.40),
    shoulder: surf('路肩', 0.85, 0.020, 0.3, 0.2, 0.15, 0.80, 0.45),
    cobble: surf('石畳', 0.90, 0.020, 0, 0.15, 0.35, 0.70, 0.45),
    sand: surf('砂浜', 0.55, 0.120, 2.0, 0.6, 0.3, 1.05, 0.80),
    grass: surf('草地', 0.60, 0.070, 1.5, 0.4, 0.3, 0.75, 0.55),
    dirt: surf('土', 0.65, 0.040, 0.5, 0.35, 0.3, 0.80, 0.60),
    rock: surf('岩場', 0.70, 0.060, 1.0, 0.8, 0.8, 0.80, 0.55),
    water: surf('水際', 0.60, 0.150, 3.5, 0.5, 0.25, 1.00, 1.00),
    snow: surf('雪', 0.35, 0.050, 0.4, 0.3, 0.2, 1.00, 1.00),
    ice: surf('氷', 0.15, 0.008, 0, 0.1, 0, 0.90, 1.00)
  };

  /* -------------------------------------------------------------------- 車 */

  var COLORS = [{ id: 'white', name: '白', hex: '#e8e8e4' }, { id: 'black', name: '黒', hex: '#17181a' },
    { id: 'red', name: '赤', hex: '#c22b26' }, { id: 'blue', name: '青', hex: '#1f5fa8' },
    { id: 'yellow', name: '黄', hex: '#e0a800' }, { id: 'silver', name: '銀', hex: '#9aa0a6' }];

  function visualOptions() {
    var make = function (list) {
      return list.map(function (n, i) { return { id: 'v' + i, name: n, price: i * 40000 }; });
    };
    return { wheels: make(['標準', '5本スポーク', 'メッシュ']), spoiler: make(['なし', '小型', '大型']),
      aero: make(['標準', 'リップ', 'フルエアロ']), mirror: make(['標準', '小型']),
      muffler: make(['標準', '太め', '2本出し']), sticker: make(['なし', 'ライン', '番号']) };
  }

  function car(o) {
    var right = o.handedness !== 'left';
    return {
      id: o.id, name: o.name, 'class': o.cls, price: o.price, licenseRank: o.rank,
      dims: { length: o.dims[0], width: o.dims[1], height: o.dims[2], wheelbase: o.dims[3],
        track: o.dims[4], wheelRadius: o.dims[5] },
      massKg: o.mass, drive: o.drive,
      perf: { powerKW: o.perf[0], torqueNm: o.perf[1], topSpeedKmh: o.perf[2], brakeG: o.perf[3],
        lateralG: o.perf[4], driftiness: o.perf[5], offroad: o.perf[6] },
      engine: { cylinders: o.engine[0], layout: o.engine[1], aspiration: o.engine[2],
        idleRpm: o.engine[3], redlineRpm: o.engine[4], maxRpm: o.engine[5] },
      gearbox: { ratios: o.ratios, final: o.final, reverse: 3.2 },
      horn: { freqs: o.horn },
      colors: COLORS, visualOptions: visualOptions(),
      cockpit: { handedness: right ? 'right' : 'left',
        eye: [right ? -0.35 : 0.35, o.dims[2] * 0.80, -0.20],
        wheelCenter: [right ? -0.35 : 0.35, o.dims[2] * 0.62, 0.25],
        wheelRadius: 0.18, meter: 'analog' }
    };
  }

  var cars = [
    car({ id: 'd-komadori', name: '仮・こまどり660', cls: 'kei', price: 900000, rank: 0,
      dims: [3.395, 1.475, 1.53, 2.50, 1.30, 0.28], mass: 850, drive: 'FF',
      perf: [47, 95, 140, 0.90, 0.85, 0.25, 0.45], engine: [3, 'inline', 'turbo', 900, 7000, 7500],
      ratios: [3.5, 2.0, 1.35, 1.0, 0.8], final: 4.9, horn: [520, 660] }),
    car({ id: 'd-hayate', name: '仮・はやてクーペ', cls: 'compact', price: 2400000, rank: 0,
      dims: [4.30, 1.695, 1.31, 2.55, 1.46, 0.30], mass: 1150, drive: 'FR',
      perf: [130, 210, 220, 1.05, 1.02, 0.80, 0.25], engine: [4, 'inline', 'na', 900, 7800, 8200],
      ratios: [3.6, 2.2, 1.55, 1.2, 1.0, 0.83], final: 4.1, horn: [440, 550] }),
    car({ id: 'd-iwao', name: '仮・いわおGT-4', cls: 'sedan', price: 4200000, rank: 1,
      dims: [4.60, 1.695, 1.43, 2.65, 1.48, 0.32], mass: 1420, drive: '4WD',
      perf: [206, 390, 250, 1.15, 1.08, 0.45, 0.70], engine: [4, 'flat', 'turbo', 850, 7500, 8000],
      ratios: [3.5, 2.25, 1.62, 1.23, 0.97, 0.78], final: 4.0, horn: [370, 470] }),
    car({ id: 'd-aosagi', name: '仮・あおさぎミッド', cls: 'compact', price: 3100000, rank: 1,
      dims: [3.98, 1.695, 1.24, 2.45, 1.47, 0.30], mass: 1050, drive: 'MR',
      perf: [120, 180, 225, 1.10, 1.10, 0.65, 0.15], engine: [4, 'inline', 'na', 950, 7600, 8000],
      ratios: [3.2, 2.05, 1.48, 1.15, 0.92], final: 4.0, horn: [600, 750], handedness: 'left' })
  ];

  /* ---------------------------------------------------------------- 一般車 */

  function tr(id, name, l, w, h, wb, mass, weight, speedMul) {
    return { id: id, name: name, dims: { length: l, width: w, height: h, wheelbase: wb },
      massKg: mass, spawnWeight: weight, speedMul: speedMul };
  }
  var traffic = [
    tr('kei', '軽自動車', 3.395, 1.475, 1.75, 2.50, 900, 25, 0.95),
    tr('sedan', '普通車', 4.60, 1.69, 1.45, 2.65, 1400, 25, 1.00),
    tr('wagon', 'ワゴン', 4.69, 1.69, 1.85, 2.85, 1700, 15, 0.95),
    tr('suv', 'SUV', 4.60, 1.85, 1.69, 2.69, 1650, 15, 1.00),
    tr('truck', 'トラック', 8.50, 2.49, 3.20, 4.90, 8000, 12, 0.85),
    tr('bus', 'バス', 10.50, 2.49, 3.10, 5.30, 11000, 6, 0.80),
    tr('police', 'パトカー', 4.69, 1.80, 1.50, 2.85, 1700, 2, 1.00)
  ];

  /* ------------------------------------------------ チューニングと設定項目 */

  function stages(list) {
    return list.map(function (s, i) { return { level: i + 1, price: s[0], mods: s[1] }; });
  }
  var mul = function (stat, value) { return { stat: stat, op: 'mul', value: value }; };

  function range(id, name, group, unit, min, max, step, def, effects) {
    return { id: id, name: name, group: group, unit: unit, min: min, max: max, step: step,
      'default': def, effects: effects };
  }
  var fx = function (stat, curve, op) { return { stat: stat, op: op || 'mul', curve: curve }; };

  var tuning = {
    tracks: [
      { id: 'power', name: 'パワー系', stages: stages([
        [200000, [mul('power', 1.08)]], [450000, [mul('power', 1.08), mul('mass', 0.98)]],
        [900000, [mul('power', 1.10), mul('mass', 0.97)]]]) },
      { id: 'handling', name: 'ハンドリング系', stages: stages([
        [150000, [mul('gripF', 1.03), mul('gripR', 1.03)]], [350000, [mul('brakeForce', 1.08), mul('dampF', 1.05)]],
        [700000, [mul('gripF', 1.04), mul('gripR', 1.04), mul('steerResponse', 1.08)]]]) }
    ],
    settings: [
      range('rideHeightF', '車高（前）', '足回り', 'mm', -40, 20, 5, 0,
        [fx('cgHeight', [[-40, 0.93], [0, 1], [20, 1.04]]), fx('offroad', [[-40, 0.7], [0, 1], [20, 1.1]])]),
      range('rideHeightR', '車高（後）', '足回り', 'mm', -40, 20, 5, 0,
        [fx('cgHeight', [[-40, 0.93], [0, 1], [20, 1.04]])]),
      range('arbF', 'アンチロールバー（前）', '足回り', '段', 1, 7, 1, 4,
        [fx('rollStiffF', [[1, 0.7], [4, 1], [7, 1.35]])]),
      range('arbR', 'アンチロールバー（後）', '足回り', '段', 1, 7, 1, 4,
        [fx('rollStiffR', [[1, 0.7], [4, 1], [7, 1.35]])]),
      range('dampingF', '減衰比（前）', '足回り', '', 0.3, 0.9, 0.05, 0.6,
        [fx('dampF', [[0.3, 0.75], [0.6, 1], [0.9, 1.2]])]),
      range('dampingR', '減衰比（後）', '足回り', '', 0.3, 0.9, 0.05, 0.6,
        [fx('dampR', [[0.3, 0.75], [0.6, 1], [0.9, 1.2]])]),
      range('freqF', '固有振動数（前）', '足回り', 'Hz', 1.2, 3.0, 0.1, 1.9,
        [fx('springF', [[1.2, 0.7], [1.9, 1], [3.0, 1.45]])]),
      range('freqR', '固有振動数（後）', '足回り', 'Hz', 1.2, 3.0, 0.1, 2.0,
        [fx('springR', [[1.2, 0.7], [2.0, 1], [3.0, 1.4]])]),
      range('camberF', 'キャンバー（前）', 'タイヤ角度', '度', -4, 0, 0.1, -1.5,
        [fx('gripF', [[-4, 0.95], [-2, 1.03], [-1.5, 1], [0, 0.95]])]),
      range('camberR', 'キャンバー（後）', 'タイヤ角度', '度', -4, 0, 0.1, -1.0,
        [fx('gripR', [[-4, 0.95], [-1.5, 1.02], [-1.0, 1], [0, 0.96]])]),
      range('toeF', 'トー（前）', 'タイヤ角度', '度', -0.5, 0.5, 0.05, 0,
        [fx('steerResponse', [[-0.5, 1.08], [0, 1], [0.5, 0.92]])]),
      range('toeR', 'トー（後）', 'タイヤ角度', '度', -0.2, 0.6, 0.05, 0.1,
        [fx('stability', [[-0.2, 0.85], [0.1, 1], [0.6, 1.15]])]),
      range('lsdAccel', 'LSD（加速）', '駆動', '%', 0, 100, 5, 40,
        [fx('lsdAccel', [[0, 0], [100, 1]], 'add')]),
      range('lsdDecel', 'LSD（減速）', '駆動', '%', 0, 100, 5, 20,
        [fx('lsdDecel', [[0, 0], [100, 1]], 'add')]),
      range('downforceF', 'ダウンフォース（前）', '空力', '段', 0, 10, 1, 2,
        [fx('downforceF', [[0, 0], [10, 1]], 'add'), fx('drag', [[0, 0.98], [10, 1.06]])]),
      range('downforceR', 'ダウンフォース（後）', '空力', '段', 0, 10, 1, 3,
        [fx('downforceR', [[0, 0], [10, 1]], 'add'), fx('drag', [[0, 0.97], [10, 1.09]])]),
      range('finalRatio', 'ファイナル', '駆動', '倍', 0.85, 1.15, 0.01, 1.0,
        [fx('finalRatio', [[0.85, 0.85], [1.15, 1.15]])]),
      range('brakeBias', 'ブレーキバランス（前）', 'ブレーキ', '%', 50, 75, 1, 62,
        [fx('brakeBias', [[50, 0.50], [75, 0.75]], 'add')]),
      range('ballastKg', 'バラスト', '重量', 'kg', 0, 100, 5, 0,
        [fx('mass', [[0, 0], [100, 100]], 'add')]),
      range('ballastPos', 'バラスト位置', '重量', '', -50, 50, 5, 0,
        [fx('weightFront', [[-50, -0.02], [50, 0.02]], 'add')]),
      { id: 'tire', name: 'タイヤ', group: 'タイヤ', type: 'choice', 'default': 'sport', options: [
        { id: 'sport', name: 'スポーツ', price: 0, mods: [] },
        { id: 'high', name: 'ハイグリップ', price: 180000, mods: [mul('gripF', 1.07), mul('gripR', 1.07), mul('driftEase', 0.9)] },
        { id: 'gravel', name: 'ダート用', price: 160000, mods: [mul('offroad', 1.3), mul('gripF', 0.95), mul('gripR', 0.95)] }
      ] }
    ]
  };
  for (var gearNo = 1; gearNo <= 8; gearNo++) {
    tuning.settings.push(range('gear' + gearNo, gearNo + '速のギア比', 'ギア', '倍', 0.9, 1.1, 0.01, 1.0,
      [fx('gear' + gearNo, [[0.9, 0.9], [1.1, 1.1]])]));
  }

  /* ---------------------------------------------------------------- お金 */

  var courses = [course1, course2, course3, course4, course5];
  var trophies = [], routeBase = {};
  courses.forEach(function (c) {
    c.routes.forEach(function (r) {
      var key = c.id + '/' + r.id;
      routeBase[key] = 120000;
      trophies.push({ id: 'finish-' + c.id + '-' + r.id, name: r.name + ' 完走', tier: 'bronze',
        condition: { type: 'finish', route: key } });
      trophies.push({ id: 'win-' + c.id + '-' + r.id, name: r.name + ' 1位', tier: 'gold',
        condition: { type: 'win', route: key } });
    });
  });
  trophies.push({ id: 'clean-1', name: '接触なしで完走', tier: 'silver', condition: { type: 'cleanRace' } });
  trophies.push({ id: 'drift-1', name: 'ドリフト名人', tier: 'gold', condition: { type: 'driftScoreOver', value: 30000 } });
  trophies.push({ id: 'daily-7', name: '7日連続', tier: 'gold', condition: { type: 'dailyStreak', value: 7 } });

  var economy = {
    startMoney: 3000000, sellRate: 0.5,
    rewards: { defaultBase: 100000, routes: routeBase, positionMul: [1.0, 0.65, 0.45, 0.3],
      cleanBonusRate: 0.2, firstClearBonus: 150000, driftPerPoint: 2, dailyMul: 1.5 },
    trophies: trophies,
    licenses: [{ id: 'c', name: 'C級', gold: 0 }, { id: 'b', name: 'B級', gold: 2 },
      { id: 'a', name: 'A級', gold: 4 }, { id: 's', name: 'S級', gold: 7 }]
  };

  ILDES.registerPack({
    contract: '1.0',
    meta: { id: 'dummy-base', version: '0.1.0', dummy: true, author: '本体担当' },
    surfaces: surfaces, courses: courses, cars: cars, traffic: traffic,
    tuning: tuning, economy: economy
  });
})();
