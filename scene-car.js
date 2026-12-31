/*
 * 車の3Dモデル (コードで作る)。+x が前、y が上。
 * 車体は断面を前後に並べてつなぐ方式。窓・扉の切れ目・灯火・ホイール・ミラー・羽根・接地影まで付ける。
 * モデル担当のデータが届いたら、buildCar() を差し替えればよい。
 */
(function () {
  'use strict';
  var T = window.THREE, ILDES = window.ILDES, K = ILDES.kit;

  /* u: 後端0 → 前端1。高さは車高に対する割合、幅は車幅の半分に対する割合 */
  var PROFILE = {
    kei: {
      top: [[0, 0.5], [0.008, 0.72], [0.028, 0.93], [0.08, 0.975], [0.3, 1], [0.55, 0.99], [0.65, 0.94], [0.8, 0.65], [0.86, 0.6], [0.95, 0.53], [1, 0.43]],
      belt: [[0, 0.5], [0.03, 0.57], [0.5, 0.575], [0.79, 0.585], [0.87, 0.55], [0.95, 0.49], [1, 0.41]],
      bottom: [[0, 0.25], [0.05, 0.14], [0.95, 0.13], [1, 0.2]],
      width: [[0, 0.9], [0.04, 0.98], [0.2, 1], [0.85, 1], [0.95, 0.95], [1, 0.84]],
      cabin: [0.012, 0.055, 0.64, 0.81], roof: 0.84, pillars: [0.235, 0.52], doors: [0.775, 0.52, 0.245], head: 'face'
    },
    coupe: {
      top: [[0, 0.55], [0.015, 0.66], [0.05, 0.71], [0.17, 0.72], [0.21, 0.73], [0.3, 0.86], [0.4, 0.975], [0.47, 1], [0.55, 0.985], [0.6, 0.945], [0.68, 0.79], [0.715, 0.695], [0.8, 0.66], [0.9, 0.6], [0.97, 0.53], [1, 0.46]],
      belt: [[0, 0.54], [0.05, 0.66], [0.2, 0.69], [0.4, 0.66], [0.7, 0.645], [0.85, 0.59], [0.97, 0.5], [1, 0.44]],
      bottom: [[0, 0.27], [0.05, 0.16], [0.1, 0.135], [0.9, 0.13], [0.97, 0.15], [1, 0.21]],
      width: [[0, 0.84], [0.03, 0.92], [0.1, 0.98], [0.25, 1], [0.75, 1], [0.9, 0.96], [0.97, 0.88], [1, 0.76]],
      cabin: [0.21, 0.4, 0.56, 0.715], roof: 0.7, pillars: [0.405], doors: [0.675, 0.405], head: 'face', wing: 'low'
    },
    gt: {
      top: [[0, 0.57], [0.02, 0.69], [0.06, 0.72], [0.18, 0.73], [0.24, 0.81], [0.33, 0.96], [0.42, 1], [0.53, 0.99], [0.58, 0.95], [0.7, 0.7], [0.76, 0.665], [0.9, 0.62], [0.975, 0.55], [1, 0.47]],
      belt: [[0, 0.56], [0.05, 0.68], [0.2, 0.7], [0.45, 0.655], [0.7, 0.645], [0.9, 0.595], [1, 0.45]],
      bottom: [[0, 0.27], [0.05, 0.14], [0.95, 0.12], [1, 0.2]],
      width: [[0, 0.86], [0.03, 0.94], [0.1, 0.99], [0.3, 1], [0.8, 1], [0.95, 0.93], [1, 0.82]],
      cabin: [0.2, 0.36, 0.55, 0.705], roof: 0.72, pillars: [0.455], doors: [0.665, 0.455, 0.29], head: 'face', wing: 'high'
    },
    mid: {
      top: [[0, 0.58], [0.02, 0.72], [0.05, 0.755], [0.22, 0.765], [0.3, 0.8], [0.42, 0.955], [0.52, 1], [0.6, 0.97], [0.72, 0.74], [0.8, 0.625], [0.9, 0.53], [0.97, 0.43], [1, 0.36]],
      belt: [[0, 0.6], [0.05, 0.72], [0.3, 0.725], [0.5, 0.67], [0.75, 0.615], [0.9, 0.505], [1, 0.34]],
      bottom: [[0, 0.28], [0.05, 0.14], [0.95, 0.12], [1, 0.18]],
      width: [[0, 0.88], [0.04, 0.97], [0.15, 1], [0.75, 1], [0.9, 0.94], [1, 0.74]],
      cabin: [0.3, 0.47, 0.58, 0.78], roof: 0.7, pillars: [0.45], doors: [0.72, 0.45], head: 'hood', intake: true
    }
  };
  var KIND = { 'd-komadori': 'kei', 'd-hayate': 'coupe', 'd-iwao': 'gt', 'd-aosagi': 'mid' };
  function kindOf(spec) {
    return KIND[spec.id] || (spec.cls === 'kei' ? 'kei' : spec.drive === 'MR' ? 'mid' : spec.massKg > 1300 ? 'gt' : 'coupe');
  }

  /* 行き過ぎない滑らかな補間 */
  function spline(p) {
    var n = p.length, d = [], m = [], i;
    for (i = 0; i < n - 1; i++) d[i] = (p[i + 1][1] - p[i][1]) / (p[i + 1][0] - p[i][0]);
    m[0] = d[0];
    m[n - 1] = d[n - 2];
    for (i = 1; i < n - 1; i++) m[i] = d[i - 1] * d[i] <= 0 ? 0 : (d[i - 1] + d[i]) / 2;
    for (i = 0; i < n - 1; i++) {
      if (d[i] === 0) { m[i] = m[i + 1] = 0; continue; }
      var a = m[i] / d[i], b = m[i + 1] / d[i], s = a * a + b * b;
      if (s > 9) { var k = 3 / Math.sqrt(s); m[i] = k * a * d[i]; m[i + 1] = k * b * d[i]; }
    }
    return function (x) {
      if (x <= p[0][0]) return p[0][1];
      if (x >= p[n - 1][0]) return p[n - 1][1];
      var j = 0;
      while (x > p[j + 1][0]) j++;
      var h = p[j + 1][0] - p[j][0], t = (x - p[j][0]) / h, t2 = t * t, t3 = t2 * t;
      return (2 * t3 - 3 * t2 + 1) * p[j][1] + (t3 - 2 * t2 + t) * h * m[j] + (-2 * t3 + 3 * t2) * p[j + 1][1] + (t3 - t2) * h * m[j + 1];
    };
  }
  var mix = function (a, b, t) { return a + (b - a) * t; };

  /* ---------------- 形の計算 ---------------- */
  function shapeOf(spec) {
    var kind = kindOf(spec), P = PROFILE[kind], d = spec.dims;
    var L = d.length, W = d.width, H = d.height, r = d.wheelRadius, wb = d.wheelbase;
    var inset = 0.035, span = L - inset * 2, R = r + 0.055;
    var top = spline(P.top), belt = spline(P.belt), bottom = spline(P.bottom), width = spline(P.width);
    var S = { kind: kind, P: P, L: L, W: W, H: H, r: r, wb: wb, R: R, track: d.track };
    S.x = function (u) { return -L / 2 + inset + u * span; };
    S.u = function (x) { return (x + L / 2 - inset) / span; };
    function arch(x) {
      var ya = 0;
      [-wb / 2, wb / 2].forEach(function (xw) {
        var dx = x - xw;
        if (Math.abs(dx) < R) ya = Math.max(ya, r + Math.sqrt(R * R - dx * dx));
      });
      return ya;
    }
    /** 右半分の断面: [z, y] を下の中央から屋根の中央まで10点 */
    S.section = function (u) {
      var yb = bottom(u) * H, yl = belt(u) * H, yt = top(u) * H, w = width(u) * W / 2;
      var cab = P.cabin, c = (u > cab[0] && u < cab[3]) ? Math.max(0, Math.min(1, (yt - yl - 0.015) / 0.2)) : 0;
      if (kind === 'kei' && u <= cab[0]) c = 0;
      var ya = arch(S.x(u)), flare = ya > 0 ? 1.018 : 1, wr = P.roof * W / 2;
      var p = [
        [0, yb + 0.03],
        [0.8 * w, Math.max(yb, ya)],
        [0.955 * w * flare, Math.max(yb + 0.06, ya + 0.02)],
        [w * flare, Math.max(mix(yb, yl, 0.42), ya + 0.05)],
        [0.99 * w * flare, Math.max(mix(yb, yl, 0.76), ya + 0.08)],
        [0.945 * w, yl - 0.03],
        [0.86 * w, yl + 0.004]
      ];
      for (var i = 5; i >= 1; i--) p[i][1] = Math.min(p[i][1], p[i + 1][1] - 0.008);
      var deck = [[0.76 * w, mix(yl, yt, 0.45) + 0.008], [0.62 * w, mix(yl, yt, 0.82) + 0.006], [0, yt]];
      var cabin = [[mix(0.86 * w, wr, 0.9), mix(yl, yt, 0.88)], [0.86 * wr, yt - 0.016], [0, yt]];
      for (var k = 0; k < 3; k++) p.push([mix(deck[k][0], cabin[k][0], c), mix(deck[k][1], cabin[k][1], c)]);
      return p;
    };
    S.sideZ = function (u, y) {
      var p = S.section(u);
      if (y <= p[2][1]) return p[2][0];
      for (var i = 2; i < 6; i++) {
        if (y <= p[i + 1][1]) return mix(p[i][0], p[i + 1][0], (y - p[i][1]) / Math.max(1e-6, p[i + 1][1] - p[i][1]));
      }
      return p[6][0];
    };
    S.topY = function (u, z) {
      var p = S.section(u), a = Math.abs(z);
      for (var i = 6; i < 9; i++) {
        if (a >= p[i + 1][0]) return mix(p[i + 1][1], p[i][1], (a - p[i + 1][0]) / Math.max(1e-6, p[i][0] - p[i + 1][0]));
      }
      return p[9][1];
    };
    S.belt = function (u) { return belt(u) * H; };
    S.top = function (u) { return top(u) * H; };
    return S;
  }

  /* ---------------- 材質 ---------------- */
  function materials(colorHex, wheelHex) {
    var light = new T.Color(colorHex).getHSL({}).l > 0.78;
    var phys = function (key, o) { return K.cached(key, function () { return new T.MeshPhysicalMaterial(o); }); };
    return {
      paint: phys('paint' + colorHex, { color: colorHex, metalness: light ? 0.1 : 0.4, roughness: 0.3, clearcoat: 1, clearcoatRoughness: 0.05 }),
      glass: phys('glass', { color: 0x1d2c36, metalness: 0.55, roughness: 0.04, clearcoat: 1, envMapIntensity: 1.7 }),
      trim: K.std(0x16181b, 0.55, 0.1),
      line: K.std(0x07080a, 0.7, 0),
      under: K.basic(0x07070a),
      chrome: K.std(0xe4e8ee, 0.14, 1),
      lens: phys('lens', { color: 0xe8f4ff, metalness: 0, roughness: 0.02, transparent: true, opacity: 0.28, clearcoat: 1, envMapIntensity: 2.4 }),
      tailLens: phys('tailLens', { color: 0xd01810, metalness: 0, roughness: 0.04, transparent: true, opacity: 0.55, clearcoat: 1, envMapIntensity: 1.6 }),
      tailBase: K.std(0x7a0a08, 0.25, 0.5),
      tailGlow: K.cached('tailGlow', function () { return new T.MeshStandardMaterial({ color: 0xff2a1a, emissive: 0xff1a0c, emissiveIntensity: 0.9 }); }),
      lamp: K.cached('lamp', function () { return new T.MeshStandardMaterial({ color: 0xffffff, emissive: 0xfff0cf, emissiveIntensity: 0.75, roughness: 0.1 }); }),
      drl: K.cached('drl', function () { return new T.MeshStandardMaterial({ color: 0xffffff, emissive: 0xeaf6ff, emissiveIntensity: 1.1 }); }),
      amber: K.std(0xff9312, 0.25, 0.2),
      white: K.std(0xf2f4f6, 0.3, 0.2),
      rubber: K.std(0x17181a, 0.82, 0),
      rubberEdge: K.std(0x34363a, 0.7, 0),
      rim: K.std(wheelHex, 0.24, 0.92),
      rimDark: K.cached('rimDark', function () { return new T.MeshStandardMaterial({ color: 0x1d1f23, roughness: 0.6, metalness: 0.5, side: T.DoubleSide }); }),
      disc: K.std(0x9aa0a8, 0.4, 0.85),
      caliper: K.std(0xd2261c, 0.35, 0.3)
    };
  }

  /* ---------------- 車体 ---------------- */
  function loft(S, M, group) {
    var P = S.P, cab = P.cabin, n = 104, us = [], i;
    for (i = 0; i <= n; i++) us.push(i / n);
    var winR = cab[0] + (S.kind === 'kei' ? 0.075 : 0.06), winF = cab[3] - 0.035;
    [cab[0], cab[1], cab[2], cab[3], cab[0] + 0.012, cab[1] - 0.006, cab[2] + 0.006, cab[3] - 0.012, winR, winF].forEach(function (u) { us.push(u); });
    P.pillars.forEach(function (p) { us.push(p - 0.013, p + 0.013); });
    [-S.wb / 2, S.wb / 2].forEach(function (xw) {
      [-S.R - 0.005, -S.R + 0.005, S.R - 0.005, S.R + 0.005].forEach(function (o) { us.push(S.u(xw + o)); });
    });
    us = us.filter(function (u) { return u >= 0 && u <= 1; }).sort(function (a, b) { return a - b; })
      .filter(function (u, k, a) { return k === 0 || u - a[k - 1] > 0.0009; });

    // 両端は少しすぼめた輪を足して、鼻先と尻を丸くする
    function capRing(u, x) {
      var s = S.section(u), cy = (s[0][1] + s[9][1]) / 2;
      return { x: x, u: u, sec: s.map(function (q) { return [q[0] * 0.87, cy + (q[1] - cy) * 0.82]; }) };
    }
    var rows = [capRing(0, -S.L / 2)];
    us.forEach(function (u) { rows.push({ x: S.x(u), u: u, sec: S.section(u) }); });
    rows.push(capRing(1, S.L / 2));

    function ringPoint(row, t) {
      var k = t <= 9 ? t : 18 - t, s = t <= 9 ? 1 : -1;
      return [row.x, row.sec[k][1], s * row.sec[k][0]];
    }
    function materialFor(band, um, cap) {
      if (band === 0) return 'under';
      if (band === 1) return 'trim';
      if (band <= 5 || cap) return 'paint';
      if (band === 6) {
        var pillar = P.pillars.some(function (p) { return Math.abs(um - p) < 0.013; });
        return um > winR && um < winF && !pillar ? 'glass' : 'paint';
      }
      if (band === 7) return 'paint';
      return ((um > cab[2] + 0.006 && um < cab[3] - 0.012) || (um > cab[0] + 0.012 && um < cab[1] - 0.006)) ? 'glass' : 'paint';
    }
    // 4つの帯に分けて面の向きを計算し、腰の線と裾の線だけ角を立てる
    [[16, 17, 18, 1, 2], [2, 3, 4, 5, 6], [6, 7, 8, 9, 10, 11, 12], [12, 13, 14, 15, 16]].forEach(function (ts) {
      var m = ts.length, pos = [], index = [], parts = {};
      rows.forEach(function (row) { ts.forEach(function (t) { pos.push.apply(pos, ringPoint(row, t % 18)); }); });
      for (var r = 0; r < rows.length - 1; r++) {
        var cap = r === 0 || r === rows.length - 2;
        var um = (rows[r].u + rows[r + 1].u) / 2;
        for (var j = 0; j < m - 1; j++) {
          var k0 = ts[j] % 18, k1 = ts[j + 1] % 18;
          var band = Math.min(k0 <= 9 ? k0 : 18 - k0, k1 <= 9 ? k1 : 18 - k1);
          var a = r * m + j, b = (r + 1) * m + j, c = b + 1, d = a + 1;
          var name = materialFor(band, um, cap);
          (parts[name] = parts[name] || []).push(a, b, d, b, c, d);
          index.push(a, b, d, b, c, d);
        }
      }
      var whole = new T.BufferGeometry();
      whole.setAttribute('position', new T.Float32BufferAttribute(pos, 3));
      whole.setIndex(index);
      whole.computeVertexNormals();
      Object.keys(parts).forEach(function (name) {
        var g = new T.BufferGeometry();
        g.setAttribute('position', whole.attributes.position);
        g.setAttribute('normal', whole.attributes.normal);
        g.setIndex(parts[name]);
        K.mesh(g, M[name], 0, 0, 0, group);
      });
    });
    // 前後のふた
    [[rows[0], -1], [rows[rows.length - 1], 1]].forEach(function (end) {
      var row = end[0], cy = (row.sec[0][1] + row.sec[9][1]) / 2, pos = [];
      for (var t = 0; t < 18; t++) {
        var a = ringPoint(row, t), b = ringPoint(row, t + 1);
        pos.push(row.x, cy, 0);
        if (end[1] > 0) pos.push(b[0], b[1], b[2], a[0], a[1], a[2]);
        else pos.push(a[0], a[1], a[2], b[0], b[1], b[2]);
      }
      var g = new T.BufferGeometry();
      g.setAttribute('position', new T.Float32BufferAttribute(pos, 3));
      g.computeVertexNormals();
      K.mesh(g, M.paint, 0, 0, 0, group);
    });
    S.winR = winR;
    S.winF = winF;
  }

  function tube(points, radius, mat, group) {
    var curve = new T.CatmullRomCurve3(points.map(function (p) { return new T.Vector3(p[0], p[1], p[2]); }));
    return K.mesh(new T.TubeGeometry(curve, Math.max(8, points.length * 3), radius, 5, false), mat, 0, 0, 0, group);
  }
  function samples(a, b, n, f) {
    var out = [];
    for (var i = 0; i <= n; i++) out.push(f(a + (b - a) * i / n));
    return out;
  }

  /* 扉の切れ目、ボンネットとトランクの線、窓の縁、ワイパー */
  function lines(S, M, group) {
    var P = S.P, cab = P.cabin;
    [1, -1].forEach(function (s) {
      var low = function (u) { return S.section(u)[2][1] + 0.07; };
      P.doors.forEach(function (u, k) {
        var lean = k === 0 ? 0.012 : -0.004;
        tube(samples(0, 1, 9, function (t) {
          var uu = u + lean * t, y = mix(low(uu), S.belt(uu) - 0.012, t);
          return [S.x(uu), y, s * (S.sideZ(uu, y) + 0.002)];
        }), 0.0048, M.line, group);
      });
      var first = P.doors[0], last = P.doors[P.doors.length - 1];
      tube(samples(last, first, 14, function (u) {
        var y = Math.max(low(u), S.section(u)[2][1] + 0.05);
        return [S.x(u), y, s * (S.sideZ(u, y) + 0.002)];
      }), 0.0048, M.line, group);
      // 取っ手
      for (var k = 1; k < P.doors.length; k++) {
        var hu = P.doors[k] + 0.04, hy = S.belt(hu) - 0.1;
        K.box(0.13, 0.024, 0.022, M.chrome, S.x(hu), hy, s * (S.sideZ(hu, hy) + 0.006), group);
      }
      // 窓の下の縁と屋根の縁
      tube(samples(S.winR, S.winF, 20, function (u) { var p = S.section(u)[6]; return [S.x(u), p[1] + 0.004, s * (p[0] + 0.003)]; }), 0.008, M.trim, group);
      tube(samples(cab[1] - 0.02, cab[2] + 0.02, 16, function (u) { var p = S.section(u)[7]; return [S.x(u), p[1] + 0.003, s * (p[0] + 0.002)]; }), 0.006, M.trim, group);
      // ボンネットの線
      tube(samples(cab[3] + 0.012, 0.985, 14, function (u) { var z = S.section(u)[6][0] * 0.76; return [S.x(u), S.topY(u, z) + 0.001, s * z]; }), 0.0045, M.line, group);
      // トランクの線
      if (cab[0] > 0.1) {
        tube(samples(0.02, cab[0] - 0.01, 8, function (u) { var z = S.section(u)[6][0] * 0.76; return [S.x(u), S.topY(u, z) + 0.001, s * z]; }), 0.0045, M.line, group);
      }
    });
    function across(u, k) {
      var half = S.section(u)[6][0] * k;
      tube(samples(-half, half, 14, function (z) { return [S.x(u), S.topY(u, z) + 0.002, z]; }), 0.005, M.line, group);
    }
    across(cab[3] + 0.01, 0.9);
    if (cab[0] > 0.1) across(cab[0] - 0.012, 0.76);
    // ワイパー
    [[-0.34, 0.06], [0.04, 0.44]].forEach(function (w) {
      var u0 = cab[3] - 0.012, u1 = cab[3] - 0.045;
      tube(samples(0, 1, 5, function (t) {
        var u = mix(u0, u1, t), z = mix(w[0], w[1], t) * S.W / 1.7;
        return [S.x(u), S.topY(u, z) + 0.02, z];
      }), 0.008, M.trim, group);
    });
  }

  /* 前面の灯火: ハウジング、反射板、投射レンズ2個、細い昼間灯、方向指示器、透明なふた */
  function headlight(M, group, x, y, z, w, h, s) {
    K.box(0.05, h * 1.3, w * 1.1, M.trim, x - 0.012, y, z, group);
    K.box(0.02, h, w, M.chrome, x + 0.01, y, z, group);
    [-0.2, 0.17].forEach(function (o) {
      var c = K.cyl(h * 0.34, h * 0.4, 0.024, 16, M.chrome, x + 0.022, y + h * 0.04, z + o * w * s, group);
      c.rotation.z = -Math.PI / 2;
      var e = K.mesh(new T.SphereGeometry(h * 0.24, 12, 8), M.lamp, x + 0.03, y + h * 0.04, z + o * w * s, group);
      e.scale.x = 0.45;
    });
    K.box(0.012, h * 0.12, w * 0.9, M.drl, x + 0.024, y - h * 0.4, z, group);
    K.box(0.016, h * 0.72, w * 0.12, M.amber, x + 0.026, y, z + s * w * 0.43, group);
    var lens = K.box(0.012, h * 1.04, w * 1.02, M.lens, x + 0.046, y, z, group);
    lens.castShadow = false;
  }
  function taillight(M, group, x, y, z, w, h, s) {
    K.box(0.05, h * 1.22, w * 1.08, M.trim, x + 0.014, y, z, group);
    K.box(0.02, h, w, M.tailBase, x - 0.012, y, z, group);
    K.box(0.012, h * 0.22, w * 0.86, M.tailGlow, x - 0.024, y + h * 0.24, z, group);
    K.box(0.012, h * 0.22, w * 0.5, M.tailGlow, x - 0.024, y - h * 0.08, z + s * w * 0.18, group);
    K.box(0.012, h * 0.2, w * 0.24, M.white, x - 0.024, y - h * 0.3, z - s * w * 0.3, group);
    var lens = K.box(0.012, h * 1.04, w * 1.02, M.tailLens, x - 0.036, y, z, group);
    lens.castShadow = false;
  }
  function plate(M, group, x, y, dir) {
    var m = K.mesh(new T.PlaneGeometry(0.33, 0.165), K.sign('カザワ 330\nい 12-34', 0.33, 0.165, { bg: '#f4f4ee', fg: '#17462c', border: '#17462c' }), x, y, 0, group);
    m.rotation.y = dir * Math.PI / 2;
    K.box(0.02, 0.19, 0.36, M.trim, x - dir * 0.014, y, 0, group);
  }

  function ends(S, M, group) {
    var P = S.P, L = S.L, k = S.kind;
    var f = S.section(1), r = S.section(0);
    var fc = (f[0][1] + f[9][1]) / 2, fh = (f[9][1] - f[0][1]) / 2 * 0.82, fw = f[6][0];
    var rc = (r[0][1] + r[9][1]) / 2, rh = (r[9][1] - r[0][1]) / 2 * 0.82, rw = r[6][0];
    var xf = L / 2, xr = -L / 2;
    // グリルと下の空気口
    var gw = k === 'gt' ? fw * 1.1 : k === 'kei' ? fw * 0.9 : fw;
    var gy = fc + fh * (k === 'kei' ? 0.14 : 0.02);
    if (k !== 'mid') {
      K.box(0.03, fh * 0.62, gw, M.line, xf - 0.002, gy, 0, group);
      for (var i = -1; i <= 1; i++) K.box(0.012, 0.012, gw * 0.96, M.chrome, xf + 0.016, gy + i * fh * 0.18, 0, group);
    }
    K.box(0.03, fh * 0.34, fw * 1.35, M.line, xf - 0.012, fc - fh * 0.74, 0, group);
    K.box(0.12, 0.035, fw * 1.6, M.trim, xf - 0.05, fc - fh * 1.0, 0, group);
    plate(M, group, xf + 0.03, fc - fh * 0.8, 1);
    plate(M, group, xr - 0.028, rc - rh * 0.3, -1);
    [1, -1].forEach(function (s) {
      if (P.head === 'face') {
        var hw = k === 'kei' ? 0.28 : k === 'gt' ? 0.42 : 0.37, hh = k === 'kei' ? 0.14 : 0.105;
        headlight(M, group, xf - 0.018, fc + fh * 0.6, s * (fw * 0.93 - hw * 0.42), hw, hh, s);
      } else {
        var u = 0.935, z = s * S.section(u)[6][0] * 0.66, y = S.topY(u, z);
        var unit = new T.Group();
        unit.position.set(S.x(u), y + 0.008, z);
        unit.rotation.z = Math.atan2(S.topY(0.97, z) - S.topY(0.9, z), S.x(0.97) - S.x(0.9));
        K.box(0.34, 0.016, 0.15, M.trim, 0, 0, 0, unit);
        K.box(0.31, 0.01, 0.125, M.chrome, 0, 0.01, 0, unit);
        [-0.02, 0.08].forEach(function (o) { K.mesh(new T.SphereGeometry(0.032, 12, 8), M.lamp, o, 0.014, 0, unit).scale.y = 0.45; });
        K.box(0.3, 0.008, 0.016, M.drl, 0, 0.019, s * 0.052, unit);
        K.box(0.33, 0.006, 0.145, M.lens, 0, 0.032, 0, unit).castShadow = false;
        unit.rotation.y = s * 0.14;
        group.add(unit);
        K.box(0.02, 0.03, 0.2, M.drl, xf + 0.008, fc + fh * 0.3, s * fw * 0.62, group);
      }
      if (k === 'kei') {
        var ty = S.H * 0.66, tu = 0.02;
        taillight(M, group, S.x(tu) - 0.03, ty, s * (S.sideZ(tu, ty) - 0.07), 0.12, 0.34, s);
      } else {
        var tw = k === 'gt' ? 0.34 : 0.4, th = k === 'mid' ? 0.085 : 0.11;
        taillight(M, group, xr + 0.012, rc + rh * 0.52, s * (rw * 0.93 - tw * 0.42), tw, th, s);
      }
      // 排気管
      if (k !== 'kei' || s < 0) {
        var ex = K.cyl(0.052, 0.052, 0.14, 16, M.chrome, xr + 0.03, rc - rh * 0.86, s * rw * 0.62, group);
        ex.rotation.z = Math.PI / 2;
        var hole = K.mesh(new T.CircleGeometry(0.038, 16), M.under, xr - 0.042, rc - rh * 0.86, s * rw * 0.62, group);
        hole.rotation.y = -Math.PI / 2;
      }
    });
    K.box(0.06, rh * 0.45, rw * 1.3, M.trim, xr + 0.015, rc - rh * 0.8, 0, group);
    if (k === 'mid') K.box(0.02, 0.03, rw * 1.2, M.tailGlow, xr - 0.02, rc + rh * 0.52, 0, group);
  }

  /* ミラー、羽根、裾、泥よけの縁、吸気口 */
  function fittings(S, M, group) {
    var P = S.P, cab = P.cabin, k = S.kind, W = S.W;
    [1, -1].forEach(function (s) {
      var u = cab[3] - 0.018, y = S.belt(u) + 0.085, z = S.sideZ(u, S.belt(u) - 0.02);
      K.box(0.06, 0.03, 0.15, M.trim, S.x(u), y - 0.05, s * (z + 0.02), group);
      var shell = K.mesh(new T.SphereGeometry(0.1, 18, 12), M.paint, S.x(u), y, s * (z + 0.115), group);
      shell.scale.set(0.62, 0.66, 1.05);
      K.box(0.008, 0.08, 0.15, M.chrome, S.x(u) - 0.058, y, s * (z + 0.115), group);
      // 裾
      var x0 = -S.wb / 2 + S.R + 0.015, x1 = S.wb / 2 - S.R - 0.015, um = S.u((x0 + x1) / 2);
      K.box(x1 - x0, 0.075, 0.07, M.trim, (x0 + x1) / 2, S.section(um)[1][1] + 0.045, s * (W / 2 * 0.955), group);
      // 泥よけの縁と内側の暗がり
      [-S.wb / 2, S.wb / 2].forEach(function (xw) {
        var lip = K.mesh(new T.TorusGeometry(S.R, k === 'kei' || k === 'gt' ? 0.026 : 0.017, 8, 30, Math.PI),
          k === 'kei' || k === 'gt' ? M.trim : M.paint, xw, S.r, s * (W / 2 * 0.975), group);
        lip.scale.z = 1.3;
        var well = K.mesh(new T.CircleGeometry(S.R, 24, 0, Math.PI), M.under, xw, S.r, s * (S.track / 2 - 0.13), group);
        if (s < 0) well.rotation.y = Math.PI;
      });
      if (P.intake) {
        var iu = 0.36, iy = S.H * 0.47, iz = S.sideZ(iu, iy);
        K.box(0.27, 0.18, 0.02, M.line, S.x(iu), iy, s * (iz - 0.001), group);
        [-0.04, 0.035].forEach(function (o) { K.box(0.27, 0.016, 0.035, M.paint, S.x(iu), iy + o, s * (iz + 0.004), group); });
      }
    });
    if (P.wing) {
      var hi = P.wing === 'high', wu = 0.052, wy = S.top(wu) + (hi ? 0.21 : 0.11), span = W * (hi ? 0.93 : 0.84);
      [-1, 1].forEach(function (s) {
        var stay = K.box(0.075, wy - S.top(wu) + 0.02, 0.03, M.trim, S.x(wu) + 0.015, (wy + S.top(wu)) / 2 - 0.01, s * span * 0.3, group);
        stay.rotation.z = -0.22;
        if (hi) K.box(0.28, 0.13, 0.022, M.trim, S.x(wu) - 0.03, wy - 0.01, s * span / 2, group);
      });
      var blade = K.box(hi ? 0.23 : 0.19, 0.03, span, M.paint, S.x(wu) - 0.025, wy, 0, group);
      blade.rotation.z = -0.08;
    }
    if (k === 'kei') {
      // 後ろの窓
      var back = new T.PlaneGeometry(P.roof * W * 0.76, 0.34);
      back.rotateY(-Math.PI / 2);
      back.rotateZ(-0.2);
      K.mesh(back, M.glass, S.x(0.012) - 0.03, S.H * 0.79, 0, group);
      var ru = cab[1] + 0.012, ry = S.top(ru), wr = P.roof * W / 2;
      K.box(0.2, 0.04, wr * 1.75, M.paint, S.x(ru) - 0.07, ry - 0.004, 0, group).rotation.z = 0.05;
      K.box(0.025, 0.022, 0.2, M.tailGlow, S.x(ru) - 0.17, ry - 0.014, 0, group);
    }
    if (k === 'mid') {
      var du = 0.035;
      K.box(0.15, 0.04, W * 0.82, M.paint, S.x(du), S.top(du) + 0.022, 0, group).rotation.z = 0.24;
      for (var i = 0; i < 5; i++) {
        var lu = 0.11 + i * 0.038;
        K.box(0.055, 0.02, W * 0.46, M.line, S.x(lu), S.topY(lu, 0) + 0.006, 0, group);
      }
    }
    if (k === 'gt' || k === 'kei') {
      var au = cab[1] + 0.045;
      K.box(0.16, 0.075, 0.025, M.paint, S.x(au), S.top(au) + 0.03, 0, group).rotation.z = 0.35;
    }
  }

  /* ---------------- ホイール ---------------- */
  function wheel(M, r, tw) {
    var g = new T.Group(), rr = r * 0.69;
    var profile = [[rr, -tw / 2], [r - 0.045, -tw / 2 - 0.006], [r - 0.012, -tw * 0.43], [r, -tw * 0.3], [r, tw * 0.3], [r - 0.012, tw * 0.43], [r - 0.045, tw / 2 + 0.006], [rr, tw / 2]]
      .map(function (p) { return new T.Vector2(p[0], p[1]); });
    var tire = K.mesh(new T.LatheGeometry(profile, 40), M.rubber, 0, 0, 0, g);
    tire.rotation.x = Math.PI / 2;
    [-0.16, 0.02, 0.18].forEach(function (o) { K.mesh(new T.TorusGeometry(r, 0.0035, 4, 40), M.under, 0, 0, o * tw, g); });
    K.mesh(new T.TorusGeometry((r + rr) / 2 + 0.008, 0.005, 6, 40), M.rubberEdge, 0, 0, tw / 2 + 0.004, g);
    var barrel = K.mesh(new T.CylinderGeometry(rr * 0.97, rr * 0.97, tw * 0.9, 32, 1, true), M.rimDark, 0, 0, 0, g);
    barrel.rotation.x = Math.PI / 2;
    K.mesh(new T.CircleGeometry(rr * 0.96, 32), M.rimDark, 0, 0, -0.01, g);
    K.mesh(new T.TorusGeometry(rr * 0.96, 0.017, 8, 40), M.rim, 0, 0, tw / 2 - 0.006, g);
    K.mesh(new T.RingGeometry(rr * 0.26, rr * 0.76, 32), M.disc, 0, 0, tw / 2 - 0.066, g);
    var caliper = K.mesh(new T.TorusGeometry(rr * 0.66, 0.026, 6, 12, 1.05), M.caliper, 0, 0, tw / 2 - 0.052, g);
    caliper.rotation.z = 2.3;
    for (var i = 0; i < 5; i++) {
      var a = i * Math.PI * 2 / 5 + Math.PI / 2;
      [-1, 1].forEach(function (o) {
        var x0 = Math.cos(a + o * 0.2) * 0.045, y0 = Math.sin(a + o * 0.2) * 0.045;
        var x1 = Math.cos(a + o * 0.13) * rr * 0.95, y1 = Math.sin(a + o * 0.13) * rr * 0.95;
        var len = Math.hypot(x1 - x0, y1 - y0);
        var spoke = K.box(len, 0.026, 0.03, M.rim, (x0 + x1) / 2, (y0 + y1) / 2, tw / 2 - 0.018, g);
        spoke.rotation.z = Math.atan2(y1 - y0, x1 - x0);
      });
      K.cyl(0.009, 0.009, 0.02, 8, M.chrome, Math.cos(a + 0.63) * 0.038, Math.sin(a + 0.63) * 0.038, tw / 2 + 0.008, g).rotation.x = Math.PI / 2;
    }
    K.cyl(0.058, 0.068, 0.036, 24, M.rim, 0, 0, tw / 2 - 0.012, g).rotation.x = Math.PI / 2;
    K.cyl(0.024, 0.024, 0.01, 16, M.chrome, 0, 0, tw / 2 + 0.01, g).rotation.x = Math.PI / 2;
    return K.merge(g);
  }

  /* ---------------- 接地影と足元の光 ---------------- */
  function contactShadow(S) {
    var Lp = S.L + 0.8, Wp = S.W + 0.7;
    var tex = K.cached('contact' + [S.L, S.W, S.wb, S.track].join('_'), function () {
      return K.tex(512, 256, function (g) {
        var sx = 512 / Lp, sz = 256 / Wp;
        g.shadowOffsetX = 2000;
        g.fillStyle = '#000';
        g.shadowColor = 'rgba(0,0,0,.62)';
        g.shadowBlur = 42;
        g.beginPath();
        g.roundRect(256 - S.L * 0.48 * sx - 2000, 128 - S.W * 0.48 * sz, S.L * 0.96 * sx, S.W * 0.96 * sz, 60);
        g.fill();
        g.shadowColor = 'rgba(0,0,0,.72)';
        g.shadowBlur = 20;
        g.beginPath();
        g.roundRect(256 - S.L * 0.4 * sx - 2000, 128 - S.W * 0.36 * sz, S.L * 0.8 * sx, S.W * 0.72 * sz, 30);
        g.fill();
        g.shadowColor = 'rgba(0,0,0,.95)';
        g.shadowBlur = 10;
        [-1, 1].forEach(function (a) {
          [-1, 1].forEach(function (b) {
            g.beginPath();
            g.ellipse(256 + a * S.wb / 2 * sx - 2000, 128 + b * S.track / 2 * sz, S.r * 0.8 * sx, 0.12 * sz, 0, 0, 7);
            g.fill();
          });
        });
      });
    });
    var m = new T.Mesh(new T.PlaneGeometry(Lp, Wp), K.cached('contactMat' + tex.uuid, function () {
      return new T.MeshBasicMaterial({ map: tex, transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2 });
    }));
    m.rotation.x = -Math.PI / 2;
    m.position.y = 0.006;
    m.renderOrder = 1;
    m.userData.keep = true;
    return m;
  }
  function underglow(S, color) {
    var tex = K.cached('glow', function () {
      return K.tex(128, 128, function (g) {
        var gr = g.createRadialGradient(64, 64, 8, 64, 64, 64);
        gr.addColorStop(0, 'rgba(255,255,255,.95)');
        gr.addColorStop(0.5, 'rgba(255,255,255,.6)');
        gr.addColorStop(1, 'rgba(255,255,255,0)');
        g.fillStyle = gr;
        g.fillRect(0, 0, 128, 128);
      });
    });
    var m = new T.Mesh(new T.PlaneGeometry(S.L + 1.1, S.W + 1.3), K.cached('glowMat' + color, function () {
      return new T.MeshBasicMaterial({ map: tex, color: color, transparent: true, depthWrite: false, blending: T.AdditiveBlending });
    }));
    m.rotation.x = -Math.PI / 2;
    m.position.y = 0.012;
    m.renderOrder = 2;
    m.userData.keep = true;
    return m;
  }

  var built = {};
  /** 車1台。同じ指定はコピーを返す (形状は共有) */
  ILDES.buildCar = function (spec, colorHex, opt) {
    opt = opt || {};
    var wheelHex = opt.wheelColor || '#c9ced8';
    var key = [spec.id, colorHex, wheelHex, opt.aura || ''].join('|');
    if (!built[key]) {
      var S = shapeOf(spec), M = materials(colorHex, wheelHex), group = new T.Group();
      loft(S, M, group);
      lines(S, M, group);
      ends(S, M, group);
      fittings(S, M, group);
      var tw = S.kind === 'kei' ? 0.18 : 0.23, w = wheel(M, S.r, tw);
      [-1, 1].forEach(function (a) {
        [-1, 1].forEach(function (b) {
          var one = w.clone();
          one.position.set(a * S.wb / 2, S.r, b * S.track / 2);
          if (b < 0) one.rotation.y = Math.PI;
          group.add(one);
        });
      });
      K.merge(group);
      group.add(contactShadow(S));
      if (opt.aura) group.add(underglow(S, opt.aura));
      group.userData = { length: S.L, width: S.W, height: S.H, wheelbase: S.wb, track: S.track, radius: S.r };
      built[key] = group;
    }
    return built[key].clone();
  };
})();
