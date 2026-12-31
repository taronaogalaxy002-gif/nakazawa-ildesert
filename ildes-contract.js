/*
 * ナカザワ イルデゼルト  データ契約 1.0
 *   ・データの登録口（ILDES.registerPack）
 *   ・差し替えの規則（ILDES.resolve）
 *   ・検証（ILDES.validatePack）
 *   ・中心線の補間（ILDES.geometry）… エンジン本体も同じものを使う
 *
 * ブラウザ: <script src="ildes-contract.js"></script> の後にデータの <script> を読む
 * Node    : node ildes-contract.js データ.js [データ2.js ...]
 *
 * 通常の <script> として書く（ES Modules は file:// で読めないため使わない）。
 */
(function (root) {
  'use strict';

  var CONTRACT_VERSION = '1.0';
  var THREE_REVISION = '188';

  var REQUIRED_SURFACES = ['asphalt', 'curb', 'shoulder', 'cobble', 'sand', 'grass',
    'dirt', 'rock', 'water', 'snow', 'ice'];

  var TRAFFIC_TYPES = ['kei', 'sedan', 'wagon', 'suv', 'truck', 'bus', 'police'];

  // チューニングとセッティングが書き換えてよい性能値の名前。これ以外は物理に届かない。
  var STATS = ['power', 'mass', 'gripF', 'gripR', 'brakeForce', 'brakeBias',
    'rollStiffF', 'rollStiffR', 'dampF', 'dampR', 'springF', 'springR', 'cgHeight',
    'weightFront', 'downforceF', 'downforceR', 'drag', 'finalRatio',
    'gear1', 'gear2', 'gear3', 'gear4', 'gear5', 'gear6', 'gear7', 'gear8',
    'lsdAccel', 'lsdDecel', 'steerResponse', 'stability', 'driftEase', 'offroad'];

  var REQUIRED_SETTINGS = ['rideHeightF', 'rideHeightR', 'arbF', 'arbR', 'dampingF', 'dampingR',
    'freqF', 'freqR', 'camberF', 'camberR', 'toeF', 'toeR', 'lsdAccel', 'lsdDecel',
    'downforceF', 'downforceR', 'finalRatio', 'brakeBias', 'ballastKg', 'ballastPos', 'tire'];

  var TROPHY_TYPES = ['finish', 'win', 'lapTimeUnder', 'cleanRace', 'driftScoreOver',
    'dailyStreak', 'distanceKmOver'];

  var START_TYPES = ['side_by_side', 'rolling', 'signal'];
  var PROFILES = ['drift', 'stable', 'offroad', 'mixed'];
  var ROAD_CLASSES = ['touge', 'general', 'highway', 'dirt'];

  var packs = [];

  /* ------------------------------------------------------------------ 幾何 */

  // 制御点 [x, y, z, wL, wR, bank] を向心 Catmull-Rom で結び、約 step[m] 間隔に切り直す。
  function buildPath(points, closed, step) {
    step = step || 1;
    var n = points.length;
    var raw = [];
    var segCount = closed ? n : n - 1;

    function at(i) {
      if (closed) return points[((i % n) + n) % n];
      if (i < 0) return mirror(points[0], points[1]);
      if (i >= n) return mirror(points[n - 1], points[n - 2]);
      return points[i];
    }
    function mirror(a, b) {
      return [2 * a[0] - b[0], 2 * a[1] - b[1], 2 * a[2] - b[2], a[3], a[4], a[5] || 0];
    }
    function knot(t, a, b) {
      var d = Math.hypot(b[0] - a[0], b[1] - a[1], b[2] - a[2]);
      return t + Math.sqrt(Math.max(d, 1e-6));
    }
    function lerp(a, b, ta, tb, t) {
      var k = (t - ta) / (tb - ta);
      return [a[0] + (b[0] - a[0]) * k, a[1] + (b[1] - a[1]) * k, a[2] + (b[2] - a[2]) * k];
    }

    for (var i = 0; i < segCount; i++) {
      var p0 = at(i - 1), p1 = at(i), p2 = at(i + 1), p3 = at(i + 2);
      var t0 = 0, t1 = knot(t0, p0, p1), t2 = knot(t1, p1, p2), t3 = knot(t2, p2, p3);
      var chord = Math.hypot(p2[0] - p1[0], p2[1] - p1[1], p2[2] - p1[2]);
      var div = Math.max(2, Math.ceil(chord / (step * 0.5)));
      for (var j = 0; j < div; j++) {
        var u = j / div, t = t1 + (t2 - t1) * u;
        var a1 = lerp(p0, p1, t0, t1, t), a2 = lerp(p1, p2, t1, t2, t), a3 = lerp(p2, p3, t2, t3, t);
        var b1 = lerp(a1, a2, t0, t2, t), b2 = lerp(a2, a3, t1, t3, t);
        var c = lerp(b1, b2, t1, t2, t);
        raw.push([c[0], c[1], c[2],
          p1[3] + (p2[3] - p1[3]) * u,
          p1[4] + (p2[4] - p1[4]) * u,
          (p1[5] || 0) + ((p2[5] || 0) - (p1[5] || 0)) * u]);
      }
    }
    var last = closed ? points[0] : points[n - 1];
    raw.push([last[0], last[1], last[2], last[3], last[4], last[5] || 0]);

    var cum = [0];
    for (var k = 1; k < raw.length; k++) {
      cum.push(cum[k - 1] + Math.hypot(raw[k][0] - raw[k - 1][0], raw[k][1] - raw[k - 1][1],
        raw[k][2] - raw[k - 1][2]));
    }
    var length = cum[cum.length - 1];

    // 弧長 s [m] の位置。閉じた道は一周で折り返す。
    function pointAt(s) {
      if (closed) s = ((s % length) + length) % length;
      else s = Math.max(0, Math.min(length, s));
      var lo = 0, hi = cum.length - 1;
      while (hi - lo > 1) {
        var mid = (lo + hi) >> 1;
        if (cum[mid] <= s) lo = mid; else hi = mid;
      }
      var span = cum[hi] - cum[lo], f = span > 0 ? (s - cum[lo]) / span : 0;
      var A = raw[lo], B = raw[hi];
      var dx = B[0] - A[0], dy = B[1] - A[1], dz = B[2] - A[2];
      var flat = Math.hypot(dx, dz) || 1e-9;
      return {
        x: A[0] + dx * f, y: A[1] + dy * f, z: A[2] + dz * f,
        wL: A[3] + (B[3] - A[3]) * f, wR: A[4] + (B[4] - A[4]) * f,
        bank: A[5] + (B[5] - A[5]) * f,
        heading: Math.atan2(dx, dz), grade: dy / flat
      };
    }

    return { length: length, closed: closed, pointAt: pointAt };
  }

  // 水平面での最小半径[m]と最大勾配（前後 gap[m] の3点で測る）。
  function measurePath(path, gap) {
    gap = gap || 4;
    var minR = Infinity, minRs = 0, maxGrade = 0, maxGradeS = 0;
    var from = path.closed ? 0 : gap, to = path.closed ? path.length : path.length - gap;
    for (var s = from; s < to; s += 2) {
      var a = path.pointAt(s - gap), b = path.pointAt(s), c = path.pointAt(s + gap);
      var ab = Math.hypot(b.x - a.x, b.z - a.z), bc = Math.hypot(c.x - b.x, c.z - b.z);
      var ca = Math.hypot(a.x - c.x, a.z - c.z);
      var cross = Math.abs((b.x - a.x) * (c.z - a.z) - (b.z - a.z) * (c.x - a.x));
      if (cross > 1e-6) {
        var r = ab * bc * ca / (2 * cross);
        if (r < minR) { minR = r; minRs = s; }
      }
      var g = Math.abs(c.y - a.y) / (ab + bc || 1);
      if (g > maxGrade) { maxGrade = g; maxGradeS = s; }
    }
    return { minRadius: minR, minRadiusAt: minRs, maxGrade: maxGrade, maxGradeAt: maxGradeS };
  }

  // ルート（道の区間の並び）を1本の道のりにする。
  function buildRoute(route, pathsById) {
    var legs = [], total = 0, gaps = [];
    route.segments.forEach(function (seg) {
      var p = pathsById[seg.path];
      var from = seg.from === 'end' ? p.length : (seg.from === undefined ? 0 : seg.from);
      var to = seg.to === 'end' || seg.to === undefined ? p.length : seg.to;
      legs.push({ path: p, from: from, to: to, start: total, len: Math.abs(to - from) });
      total += Math.abs(to - from);
    });
    function pointAt(s) {
      if (route.loop) s = ((s % total) + total) % total;
      else s = Math.max(0, Math.min(total, s));
      var i = legs.length - 1;
      while (i > 0 && legs[i].start > s) i--;
      var leg = legs[i], dir = leg.to >= leg.from ? 1 : -1;
      var q = leg.path.pointAt(leg.from + dir * (s - leg.start));
      if (leg.path.closed && s - leg.start >= leg.len - 1e-6 && leg.len >= leg.path.length - 1e-6) {
        q = leg.path.pointAt(leg.to);
      }
      if (dir < 0) { // 逆走区間は左右と向きが入れ替わる
        var w = q.wL; q.wL = q.wR; q.wR = w;
        q.heading += Math.PI; q.grade = -q.grade; q.bank = -q.bank;
      }
      return q;
    }
    for (var i = 0; i < legs.length; i++) {
      var next = i + 1 < legs.length ? i + 1 : (route.loop ? 0 : -1);
      if (next < 0) continue;
      var a = legs[i], b = legs[next];
      var pa = a.path.pointAt(a.to), pb = b.path.pointAt(b.from);
      gaps.push({ after: i, gap: Math.hypot(pa.x - pb.x, pa.y - pb.y, pa.z - pb.z) });
    }
    return { length: total, pointAt: pointAt, gaps: gaps };
  }

  /* ------------------------------------------------------------------ 検証 */

  function validatePack(pack) {
    var errors = [], warnings = [], info = [];
    function err(where, msg) { errors.push(where + ': ' + msg); }
    function warn(where, msg) { warnings.push(where + ': ' + msg); }
    function num(v) { return typeof v === 'number' && isFinite(v); }
    function needNum(obj, key, where, min, max) {
      var v = obj ? obj[key] : undefined;
      if (!num(v)) { err(where, key + ' が数値ではありません'); return false; }
      if (min !== undefined && v < min) err(where, key + '=' + v + ' は下限 ' + min + ' 未満です');
      if (max !== undefined && v > max) err(where, key + '=' + v + ' は上限 ' + max + ' を超えています');
      return true;
    }
    function uniqueIds(list, where) {
      var seen = {};
      (list || []).forEach(function (it) {
        if (!it || typeof it.id !== 'string' || !it.id) err(where, 'id がない項目があります');
        else if (seen[it.id]) err(where, 'id が重複しています: ' + it.id);
        else seen[it.id] = true;
      });
    }

    if (!pack || typeof pack !== 'object') { err('pack', 'オブジェクトではありません'); return done(); }
    if (pack.contract !== CONTRACT_VERSION) {
      err('pack', 'contract は "' + CONTRACT_VERSION + '" を指定してください（現在: ' + pack.contract + '）');
    }
    if (!pack.meta || !pack.meta.id || !pack.meta.version) err('pack.meta', 'id と version が必要です');
    if (!pack.meta || typeof pack.meta.dummy !== 'boolean') err('pack.meta', 'dummy を true/false で指定してください');

    var routeKeys = {};
    if (pack.surfaces) checkSurfaces(pack.surfaces);
    if (pack.courses) { uniqueIds(pack.courses, 'courses'); pack.courses.forEach(checkCourse); }
    if (pack.cars) { uniqueIds(pack.cars, 'cars'); pack.cars.forEach(checkCar); }
    if (pack.traffic) { uniqueIds(pack.traffic, 'traffic'); checkTraffic(pack.traffic); }
    if (pack.tuning) checkTuning(pack.tuning);
    if (pack.economy) checkEconomy(pack.economy);
    if (pack.builders) {
      Object.keys(pack.builders).forEach(function (k) {
        if (['course', 'car', 'cockpit', 'traffic', 'backdrop'].indexOf(k) < 0) warn('builders', '未知のキー: ' + k);
        if (typeof pack.builders[k] !== 'function') err('builders.' + k, '関数ではありません');
      });
    }
    return done();

    function done() { return { errors: errors, warnings: warnings, info: info }; }

    function checkSurfaces(s) {
      REQUIRED_SURFACES.forEach(function (id) {
        if (!s[id]) warn('surfaces', '種別 ' + id + ' がありません（仮の値で補います）');
      });
      Object.keys(s).forEach(function (id) {
        var v = s[id], w = 'surfaces.' + id;
        needNum(v, 'grip', w, 0.05, 1.5);
        needNum(v, 'rollingResistance', w, 0, 0.5);
        needNum(v, 'decel', w, 0, 10);
        needNum(v, 'disturbance', w, 0, 1);
        needNum(v, 'vibration', w, 0, 1);
        if (!v.weather) warn(w, 'weather（rain / snow の倍率）がありません');
      });
    }

    function checkCourse(c) {
      var w = 'courses.' + c.id;
      if (!c.name) err(w, 'name がありません');
      if (!c.character || PROFILES.indexOf(c.character.profile) < 0) {
        err(w, 'character.profile は ' + PROFILES.join(' / ') + ' のいずれかです');
      }
      if (!c.paths || !c.paths.length) { err(w, 'paths がありません'); return; }
      uniqueIds(c.paths, w + '.paths');
      var built = {};
      c.paths.forEach(function (p) { var b = checkPath(p, w + '.paths.' + p.id); if (b) built[p.id] = b; });

      (c.environment || []).concat(c.patches || []).forEach(function (z) {
        if (!built[z.path]) err(w, '区間指定の path が存在しません: ' + z.path);
        else if (!(num(z.from) && num(z.to) && z.from >= 0 && z.to <= built[z.path].length + 1 && z.from < z.to)) {
          err(w, '区間指定の from/to が範囲外です（path ' + z.path + '）');
        }
      });

      if (!c.routes || !c.routes.length) { err(w, 'routes がありません'); return; }
      uniqueIds(c.routes, w + '.routes');
      c.routes.forEach(function (r) { checkRoute(c, r, built, w + '.routes.' + r.id); });
    }

    function checkPath(p, w) {
      if (ROAD_CLASSES.indexOf(p.roadClass) < 0) err(w, 'roadClass は ' + ROAD_CLASSES.join(' / ') + ' です');
      if (!p.points || p.points.length < 4) { err(w, 'points は4点以上必要です'); return null; }
      var bad = p.points.some(function (q) { return !q || q.length < 5 || !q.slice(0, 5).every(num); });
      if (bad) { err(w, 'points の各要素は [x, y, z, wL, wR] の数値です'); return null; }
      var far = 0;
      for (var i = 1; i < p.points.length; i++) {
        var a = p.points[i - 1], b = p.points[i];
        var d = Math.hypot(b[0] - a[0], b[2] - a[2]);
        if (d < 0.05) err(w, 'points[' + i + '] が直前の点と重なっています');
        far = Math.max(far, d);
      }
      if (far > 40) warn(w, '点の間隔が最大 ' + far.toFixed(0) + 'm です（40m以下を推奨）');

      var widths = p.points.map(function (q) { return q[3] + q[4]; });
      var lo = Math.min.apply(null, widths), hi = Math.max.apply(null, widths);
      if (p.roadClass === 'touge' && (lo < 4.5 - 1e-6 || hi > 6.0 + 1e-6)) {
        err(w, '峠の全幅は 4.5〜6.0m です（現在 ' + lo.toFixed(2) + '〜' + hi.toFixed(2) + 'm）');
      }
      (p.lanes || []).forEach(function (l) {
        if (p.roadClass === 'highway' && Math.abs(l.width - 3.5) > 0.01) err(w, '高速の車線幅は 3.5m です: ' + l.width);
        if (p.roadClass === 'general' && (l.width < 2.75 || l.width > 3.5)) err(w, '一般道の車線幅は 2.75〜3.5m です: ' + l.width);
        if (Math.abs(l.d) + l.width / 2 > lo / 2 + 0.01) warn(w, '車線が道路の端からはみ出しています（d=' + l.d + '）');
      });
      var dirs = (p.lanes || []).map(function (l) { return l.dir; });
      if (dirs.indexOf(1) >= 0 && dirs.indexOf(-1) >= 0) {
        p.lanes.forEach(function (l) {
          if (l.d * l.dir <= 0) warn(w, '左側通行と合いません（順方向は d>0、対向は d<0）');
        });
      }

      var built = buildPath(p.points, !!p.closed);
      var m = measurePath(built);
      if (m.minRadius < 8) warn(w, '半径 ' + m.minRadius.toFixed(1) + 'm の急な曲がりがあります（s=' + m.minRadiusAt.toFixed(0) + '）');
      if (m.maxGrade > 0.18) warn(w, '勾配 ' + (m.maxGrade * 100).toFixed(0) + '% の区間があります（s=' + m.maxGradeAt.toFixed(0) + '）');
      info.push(w + ': 長さ ' + built.length.toFixed(0) + 'm / 最小半径 ' + m.minRadius.toFixed(1) +
        'm / 最大勾配 ' + (m.maxGrade * 100).toFixed(1) + '% / 全幅 ' + lo.toFixed(2) + '〜' + hi.toFixed(2) + 'm');
      return built;
    }

    function checkRoute(course, r, built, w) {
      routeKeys[course.id + '/' + r.id] = true;
      if (!r.name) err(w, 'name がありません');
      if (START_TYPES.indexOf(r.startType) < 0) err(w, 'startType は ' + START_TYPES.join(' / ') + ' です');
      if (!r.segments || !r.segments.length) { err(w, 'segments がありません'); return; }
      if (r.segments.some(function (s) { return !built[s.path]; })) { err(w, 'segments の path が存在しないか壊れています'); return; }
      var rb = buildRoute(r, built);
      rb.gaps.forEach(function (g) {
        if (g.gap > 3) err(w, '区間 ' + g.after + ' と次の区間が ' + g.gap.toFixed(1) + 'm 離れています');
      });
      var L = rb.length;
      if (r.lengthM !== undefined && Math.abs(r.lengthM - L) > L * 0.02) {
        warn(w, '申告の長さ ' + r.lengthM + 'm と計算値 ' + L.toFixed(0) + 'm が2%以上違います');
      }
      needNum(r, 'startLine', w, 0, L);
      var finish = r.finishLine === 'end' ? L : r.finishLine;
      if (!r.loop && !(num(finish) && finish > r.startLine && finish <= L + 0.01)) err(w, 'finishLine が不正です');
      if (r.loop && !(r.laps >= 1)) err(w, '周回ルートには laps が必要です');
      if (!r.grid || r.grid.length < 4) err(w, 'grid は4台分以上必要です');
      (r.grid || []).forEach(function (g, i) {
        if (!num(g.back) || !num(g.d)) { err(w, 'grid[' + i + '] は {back, d} です'); return; }
        if (!r.loop && r.startLine - g.back < 3) err(w, 'grid[' + i + '] の後ろに道が足りません（startLine を大きくしてください）');
        var q = rb.pointAt(r.startLine - g.back);
        if (g.d + 0.9 > q.wL || g.d - 0.9 < -q.wR) err(w, 'grid[' + i + '] が道幅からはみ出します');
        for (var j = 0; j < i; j++) {
          var o = r.grid[j];
          if (Math.abs(o.back - g.back) < 5 && Math.abs(o.d - g.d) < 2) err(w, 'grid[' + i + '] と grid[' + j + '] が近すぎます');
        }
      });
      ['checkpoints', 'sectors'].forEach(function (k) {
        var a = r[k];
        if (!a || !a.length) { err(w, k + ' がありません'); return; }
        for (var i = 0; i < a.length; i++) {
          if (!num(a[i]) || a[i] <= 0 || a[i] >= L || (i && a[i] <= a[i - 1])) {
            err(w, k + ' は 0〜全長の昇順にしてください'); break;
          }
        }
      });
      info.push(w + ': レース距離 ' + L.toFixed(0) + 'm' + (r.loop ? ' × ' + r.laps + '周' : ''));
    }

    function checkDims(d, w) {
      needNum(d, 'length', w, 2.0, 12.0);
      needNum(d, 'width', w, 1.0, 2.5);
      needNum(d, 'height', w, 0.8, 3.8);
      needNum(d, 'wheelbase', w, 1.5, 7.0);
      if (d && d.wheelbase >= d.length) err(w, 'wheelbase が全長以上です');
    }

    function checkCar(c) {
      var w = 'cars.' + c.id;
      if (!c.name) err(w, 'name がありません');
      needNum(c, 'price', w, 0);
      needNum(c, 'licenseRank', w, 0);
      needNum(c, 'massKg', w, 400, 3000);
      if (['FF', 'FR', 'MR', 'RR', '4WD'].indexOf(c.drive) < 0) err(w, 'drive は FF/FR/MR/RR/4WD です');
      if (!c.dims) { err(w, 'dims がありません'); return; }
      checkDims(c.dims, w + '.dims');
      needNum(c.dims, 'track', w + '.dims', 1.0, 2.2);
      needNum(c.dims, 'wheelRadius', w + '.dims', 0.2, 0.5);
      if (c.class === 'kei' && (c.dims.length > 3.4 || c.dims.width > 1.48 || c.dims.height > 2.0)) {
        err(w, '軽自動車の枠（全長3.4m・全幅1.48m・全高2.0m以下）を超えています');
      }
      var p = c.perf || {};
      needNum(p, 'powerKW', w + '.perf', 10, 1000);
      needNum(p, 'torqueNm', w + '.perf', 30, 1500);
      needNum(p, 'topSpeedKmh', w + '.perf', 60, 450);
      needNum(p, 'brakeG', w + '.perf', 0.3, 2.0);
      needNum(p, 'lateralG', w + '.perf', 0.3, 2.0);
      needNum(p, 'driftiness', w + '.perf', 0, 1);
      needNum(p, 'offroad', w + '.perf', 0, 1);
      var e = c.engine || {};
      needNum(e, 'idleRpm', w + '.engine', 400, 2000);
      needNum(e, 'redlineRpm', w + '.engine', 3000, 12000);
      needNum(e, 'maxRpm', w + '.engine', 3000, 13000);
      if (e.redlineRpm > e.maxRpm) err(w, 'redlineRpm が maxRpm を超えています');
      if (['na', 'turbo'].indexOf(e.aspiration) < 0) err(w, 'engine.aspiration は na / turbo です');
      if (['inline', 'v', 'flat', 'rotary'].indexOf(e.layout) < 0) err(w, 'engine.layout は inline/v/flat/rotary です');
      var g = c.gearbox;
      if (!g || !g.ratios || g.ratios.length < 4 || g.ratios.length > 8 || !num(g.final)) {
        err(w, 'gearbox は ratios（4〜8段）と final が必要です');
      } else {
        for (var i = 1; i < g.ratios.length; i++) {
          if (g.ratios[i] >= g.ratios[i - 1]) { err(w, 'ギア比は1速から順に小さくしてください'); break; }
        }
        var vmax = e.redlineRpm / 60 / (g.ratios[g.ratios.length - 1] * g.final) *
          2 * Math.PI * c.dims.wheelRadius * 3.6;
        if (vmax < p.topSpeedKmh * 0.9) warn(w, 'ギア比では最高速に届きません（' + vmax.toFixed(0) + 'km/h 止まり）');
      }
      if (!c.colors || !c.colors.length) err(w, 'colors がありません');
      var k = c.cockpit;
      if (!k || !k.eye || k.eye.length !== 3) err(w, 'cockpit.eye [x,y,z] が必要です');
      else if (k.handedness === 'right' && k.eye[0] >= 0) err(w, '右ハンドルの運転席は x<0 です（+X は左）');
      else if (k.handedness === 'left' && k.eye[0] <= 0) err(w, '左ハンドルの運転席は x>0 です（+X は左）');
    }

    function checkTraffic(list) {
      list.forEach(function (t) {
        var w = 'traffic.' + t.id;
        checkDims(t.dims, w + '.dims');
        needNum(t, 'massKg', w, 500, 25000);
        needNum(t, 'spawnWeight', w, 0);
      });
      TRAFFIC_TYPES.forEach(function (id) {
        if (!list.some(function (t) { return t.id === id; })) warn('traffic', '車種 ' + id + ' がありません');
      });
    }

    function checkMods(mods, w) {
      (mods || []).forEach(function (m) {
        if (STATS.indexOf(m.stat) < 0) err(w, '未知の性能値: ' + m.stat);
        if (m.op !== 'mul' && m.op !== 'add') err(w, 'op は mul / add です');
      });
    }

    function checkTuning(t) {
      (t.tracks || []).forEach(function (tr) {
        (tr.stages || []).forEach(function (s, i) {
          var w = 'tuning.' + tr.id + '[' + i + ']';
          if (s.level !== i + 1) err(w, 'level は1から順に並べてください');
          needNum(s, 'price', w, 0);
          checkMods(s.mods, w);
          (s.mods || []).forEach(function (m) { needNum(m, 'value', w); });
        });
      });
      uniqueIds(t.settings, 'tuning.settings');
      (t.settings || []).forEach(function (s) {
        var w = 'tuning.settings.' + s.id;
        if (s.type === 'choice') {
          if (!s.options || !s.options.some(function (o) { return o.id === s['default']; })) err(w, 'default が options にありません');
          (s.options || []).forEach(function (o) { checkMods(o.mods, w); });
          return;
        }
        if (!(num(s.min) && num(s.max) && num(s.step) && num(s['default']))) { err(w, 'min/max/step/default が必要です'); return; }
        if (!(s.min < s.max && s.step > 0)) err(w, 'min<max かつ step>0 にしてください');
        if (s['default'] < s.min || s['default'] > s.max) err(w, 'default が範囲外です');
        (s.effects || []).forEach(function (e) {
          checkMods([e], w);
          if (!e.curve || e.curve.length < 2) { err(w, 'curve は2点以上です'); return; }
          for (var i = 1; i < e.curve.length; i++) {
            if (e.curve[i][0] <= e.curve[i - 1][0]) { err(w, 'curve は設定値の昇順にしてください'); break; }
          }
        });
      });
      REQUIRED_SETTINGS.forEach(function (id) {
        if (!(t.settings || []).some(function (s) { return s.id === id; })) warn('tuning', 'セッティング項目 ' + id + ' がありません');
      });
    }

    function checkEconomy(e) {
      needNum(e, 'startMoney', 'economy', 0);
      needNum(e, 'sellRate', 'economy', 0, 1);
      var r = e.rewards || {};
      needNum(r, 'defaultBase', 'economy.rewards', 0);
      needNum(r, 'cleanBonusRate', 'economy.rewards', 0, 2);
      needNum(r, 'firstClearBonus', 'economy.rewards', 0);
      needNum(r, 'driftPerPoint', 'economy.rewards', 0);
      needNum(r, 'dailyMul', 'economy.rewards', 1, 5);
      if (!r.positionMul || r.positionMul.length !== 4) err('economy.rewards', 'positionMul は順位1〜4の4要素です');
      uniqueIds(e.trophies, 'economy.trophies');
      var golds = 0;
      (e.trophies || []).forEach(function (t) {
        var w = 'economy.trophies.' + t.id;
        if (['bronze', 'silver', 'gold'].indexOf(t.tier) < 0) err(w, 'tier は bronze/silver/gold です');
        if (t.tier === 'gold') golds++;
        if (!t.condition || TROPHY_TYPES.indexOf(t.condition.type) < 0) err(w, '条件の type は ' + TROPHY_TYPES.join('/') + ' です');
        else if (t.condition.route && pack.courses && !routeKeys[t.condition.route]) warn(w, 'ルートが見つかりません: ' + t.condition.route);
      });
      var prev = -1;
      (e.licenses || []).forEach(function (l) {
        if (!(l.gold > prev)) err('economy.licenses', '必要な金トロフィー数は昇順にしてください');
        prev = l.gold;
      });
      if (!e.licenses || !e.licenses.length || e.licenses[0].gold !== 0) err('economy.licenses', '最初の級は金0個にしてください');
      if (prev > golds) err('economy.licenses', '最上級に必要な金 ' + prev + ' 個が、金トロフィー総数 ' + golds + ' 個を超えています');
      if (pack.cars && pack.cars.length) {
        var startable = pack.cars.filter(function (c) { return c.licenseRank === 0 && c.price <= e.startMoney; });
        if (!startable.length) err('economy', '初期資金で買える最初の級の車がありません');
      }
    }
  }

  /* -------------------------------------------------------- 登録と差し替え */

  function registerPack(pack) { packs.push(pack); }

  // 後から登録した同じ id が勝つ。本物のコース/車/一般車が1つでもあれば、その分類の仮データは消える。
  function resolve(list) {
    list = list || packs;
    var out = { surfaces: {}, courses: [], cars: [], traffic: [], tuning: null, economy: null, builders: {}, dummy: {} };

    ['courses', 'cars', 'traffic'].forEach(function (key) {
      var byId = {}, order = [], hasReal = false;
      list.forEach(function (p) {
        (p[key] || []).forEach(function (item) {
          if (!byId[item.id]) order.push(item.id);
          byId[item.id] = { item: item, dummy: p.meta.dummy };
          if (!p.meta.dummy) hasReal = true;
        });
      });
      order.forEach(function (id) {
        if (hasReal && byId[id].dummy) return;
        out[key].push(byId[id].item);
        if (byId[id].dummy) out.dummy[key] = true;
      });
    });

    // 仮データを先、本物を後に重ねる（登録順に左右されない）。
    var sorted = list.filter(function (p) { return p.meta.dummy; })
      .concat(list.filter(function (p) { return !p.meta.dummy; }));
    var surfaceDummy = {};
    sorted.forEach(function (p) {
      Object.keys(p.surfaces || {}).forEach(function (id) { out.surfaces[id] = p.surfaces[id]; surfaceDummy[id] = p.meta.dummy; });
      if (p.tuning) { out.tuning = p.tuning; out.dummy.tuning = p.meta.dummy; }
      if (p.economy) { out.economy = p.economy; out.dummy.economy = p.meta.dummy; }
      Object.keys(p.builders || {}).forEach(function (k) { out.builders[k] = p.builders[k]; });
    });
    out.dummy.surfaces = Object.keys(surfaceDummy).some(function (id) { return surfaceDummy[id]; });
    return out;
  }

  var api = {
    CONTRACT_VERSION: CONTRACT_VERSION, THREE_REVISION: THREE_REVISION,
    REQUIRED_SURFACES: REQUIRED_SURFACES, TRAFFIC_TYPES: TRAFFIC_TYPES, STATS: STATS,
    REQUIRED_SETTINGS: REQUIRED_SETTINGS, TROPHY_TYPES: TROPHY_TYPES,
    geometry: { buildPath: buildPath, measurePath: measurePath, buildRoute: buildRoute },
    registerPack: registerPack, validatePack: validatePack, resolve: resolve,
    packs: packs
  };
  root.ILDES = api;

  if (typeof module !== 'undefined' && module.exports) {
    module.exports = api;
    if (typeof require !== 'undefined' && require.main === module) {
      var fs = require('fs'), path = require('path');
      var files = process.argv.slice(2), failed = false;
      if (!files.length) { console.log('使い方: node ildes-contract.js データ.js [...]'); process.exit(2); }
      files.forEach(function (f) {
        if (/\.json$/i.test(f)) registerPack(JSON.parse(fs.readFileSync(f, 'utf8')));
        else require(path.resolve(f));
      });
      if (!packs.length) { console.log('registerPack が一度も呼ばれていません'); process.exit(1); }
      packs.forEach(function (p) {
        var r = validatePack(p);
        console.log('== ' + (p.meta && p.meta.id) + (p.meta && p.meta.dummy ? '（仮データ）' : ''));
        r.info.forEach(function (m) { console.log('  [情報] ' + m); });
        r.warnings.forEach(function (m) { console.log('  [注意] ' + m); });
        r.errors.forEach(function (m) { console.log('  [誤り] ' + m); });
        console.log('  結果: 誤り ' + r.errors.length + ' 件 / 注意 ' + r.warnings.length + ' 件');
        if (r.errors.length) failed = true;
      });
      process.exit(failed ? 1 : 0);
    }
  }
})(typeof globalThis !== 'undefined' ? globalThis : this);
