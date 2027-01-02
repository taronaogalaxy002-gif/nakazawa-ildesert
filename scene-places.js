/*
 * 島の場面 (コードで作る): 漁港の町 / 峠 / 高速 / 砂浜 / 温泉街の湖畔 / 岬 / ガレージ
 * 車は原点に置き、カメラは +z 側から見る。モデル担当の地形が届いたら build() を差し替える。
 */
(function () {
  'use strict';
  var T = window.THREE, ILDES = window.ILDES, K = ILDES.kit;
  var P = ILDES.places = {};
  var PI = Math.PI;

  var LIGHT = [
    { sky: ['#2d78c8', '#86c0ee', '#e2f0f6'], fog: '#d3e4ee', sun: '#fff0d6', sunI: 2.5, dir: [6, 10, 6],
      hemiSky: '#cfe6ff', hemiGround: '#8f836c', hemiI: 1.05, lit: 0, cloud: '255,255,255', shade: '190,206,224', clouds: 8 },
    { sky: ['#3c4f96', '#c97386', '#ffc07c'], fog: '#dfa487', sun: '#ffb272', sunI: 2.4, dir: [-8, 4.5, 4],
      hemiSky: '#ffd4b4', hemiGround: '#5e4d58', hemiI: 1.0, lit: 0.85, cloud: '255,198,170', shade: '148,100,142', clouds: 9, sunSpot: [0.66, 0.34, '#fff0c6'] },
    { sky: ['#070c22', '#152552', '#304678'], fog: '#202e50', sun: '#a9c2ff', sunI: 0.95, dir: [4, 9, 5],
      hemiSky: '#7089cc', hemiGround: '#2c2832', hemiI: 0.95, lit: 1.5, cloud: '92,110,152', shade: '40,52,92', clouds: 6 }
  ];

  function mix(a, b, t) { return '#' + new T.Color(a).lerp(new T.Color(b), t).getHexString(); }

  function begin(id, time, weather, tune) {
    var L = Object.assign({}, LIGHT[time], tune && tune[time]);
    if (weather === 1) {
      L.sky = [mix(L.sky[0], '#4a535e', 0.75), mix(L.sky[1], '#7b858f', 0.75), mix(L.sky[2], '#a7b0b8', 0.7)];
      L.fog = mix(L.fog, '#98a2ab', 0.7);
      L.cloud = time === 2 ? '80,90,115' : '200,207,214';
      L.shade = time === 2 ? '40,46,70' : '130,140,152';
    } else if (weather === 2) {
      var night = time === 2;     // 夜の雪は暗いまま白っぽくする
      L.sky = [mix(L.sky[0], night ? '#151c30' : '#8e9bad', 0.65), mix(L.sky[1], night ? '#27324c' : '#b9c3d0', 0.65), mix(L.sky[2], night ? '#4a5876' : '#e4e9ef', 0.6)];
      L.fog = mix(L.fog, night ? '#3d4a66' : '#d8dfe8', 0.6);
      if (night) { L.cloud = '86,98,128'; L.shade = '36,44,68'; }
    }
    var scene = new T.Scene();
    scene.background = K.sky(L.sky, {
      sun: weather ? null : L.sunSpot, clouds: weather ? 26 : L.clouds, towering: !!L.towering && !weather,
      cloud: L.cloud, shade: L.shade, seed: id.length * 13 + time
    });
    scene.fog = new T.Fog(new T.Color(L.fog), weather ? 16 : 30, weather ? 140 : 250);
    var sun = new T.DirectionalLight(L.sun, L.sunI * (weather === 1 ? 0.4 : weather === 2 ? 0.65 : 1));
    sun.position.set(L.dir[0], L.dir[1], L.dir[2]);
    sun.castShadow = true;
    Object.assign(sun.shadow.camera, { left: -10, right: 10, top: 10, bottom: -10, near: 0.5, far: 45 });
    sun.shadow.bias = -0.0004;
    sun.shadow.normalBias = 0.03;
    var fill = new T.DirectionalLight('#ffffff', time === 2 ? 0.45 : 0.55);
    fill.position.set(1.5, 3, 9);
    scene.add(new T.HemisphereLight(L.hemiSky, L.hemiGround, L.hemiI), sun, fill);
    if (time === 2) {
      var warm = new T.PointLight('#ffc98a', 45, 26);
      warm.position.set(-4.5, 4.2, 3.5);
      var cool = new T.PointLight('#9ec6ff', 30, 24);
      cool.position.set(6, 3.6, -2.5);
      scene.add(warm, cool);
    }
    var root = new T.Group();
    var holder = new T.Group();
    scene.add(root, holder);
    return {
      id: id, scene: scene, root: root, holder: holder, L: L, time: time, weather: weather, sun: sun, anim: [], particles: null,
      cam: { pos: [0, 1.85, 10], look: [0, 0.85, 0], fov: 30 },
      env: { sky: L.sky, ground: '#8a8274' }
    };
  }

  function finish(c) {
    K.merge(c.root);
    weatherParticles(c);
    return c;
  }

  /* ================= 共通の部品 ================= */

  /* 地面。tile は模様1枚の一辺(m) */
  function ground(c, name, w, d, x, y, z, tile, color) {
    var map = K.pattern(name).clone();
    map.needsUpdate = true;
    map.repeat.set(w / tile, d / tile);
    var mat = new T.MeshStandardMaterial({ map: map, color: color || '#ffffff', roughness: c.weather === 1 ? 0.3 : 0.93, metalness: c.weather === 1 ? 0.15 : 0 });
    if (c.weather === 2) mat.emissive.set(c.time === 2 ? '#2a3448' : '#66717f');
    var g = new T.PlaneGeometry(w, d);
    g.rotateX(-PI / 2);
    var m = K.mesh(g, mat, x, y, z, c.root);
    m.castShadow = false;
    return m;
  }

  function flat(c, w, d, mat, x, y, z, parent) {
    var g = new T.PlaneGeometry(w, d);
    g.rotateX(-PI / 2);
    var m = K.mesh(g, mat, x, y, z, parent || c.root);
    m.castShadow = false;
    return m;
  }

  function forestTexture() {
    return K.cached('forest', function () {
      var r = K.rnd(1234);
      return K.tex(256, 256, function (g) {
        g.fillStyle = '#ececec'; g.fillRect(0, 0, 256, 256);
        for (var i = 0; i < 260; i++) {
          var x = r() * 256, y = r() * 256, s = 9 + r() * 9;
          [[0, 0, 'rgba(95,95,95,.2)'], [-s * 0.18, -s * 0.12, 'rgba(255,255,255,.28)']].forEach(function (k) {
            g.fillStyle = k[2];
            g.beginPath(); g.moveTo(x + k[0], y + k[1] - s); g.lineTo(x + k[0] - s * 0.55, y + k[1] + s * 0.5); g.lineTo(x + k[0] + s * 0.55, y + k[1] + s * 0.5); g.fill();
          });
        }
      }, { repeat: [1, 1] });
    });
  }

  /* 遠くの山並み。霞むほど空の色に近づける */
  function ridge(c, z, width, height, baseY, color, seed, haze, o) {
    o = o || {};
    var r = K.rnd(seed), s = new T.Shape(), n = 260, ph = [r() * 7, r() * 7, r() * 7];
    s.moveTo(-width / 2, -30);
    for (var i = 0; i <= n; i++) {
      var u = i / n;
      var h = height * (0.55 + 0.22 * Math.sin(u * 9 + ph[0]) + 0.13 * Math.sin(u * 23 + ph[1]) + 0.05 * Math.sin(u * 61 + ph[2]));
      if (o.peak) h += o.peak * height * Math.pow(Math.max(0, 1 - Math.abs(u - o.at) * 7), 1.4);
      h += r() * height * 0.035 * (1 - haze); // 木立のぎざぎざ
      s.lineTo(-width / 2 + u * width, h);
    }
    s.lineTo(width / 2, -30);
    var col = c.time === 2 ? mix(mix(color, '#070b18', 0.6), c.L.fog, haze) : mix(color, c.L.fog, haze);
    var geo = new T.ShapeGeometry(s);
    var pos = geo.attributes.position, colors = [], top = new T.Color(col), foot = new T.Color(mix(col, c.L.fog, 0.55));
    for (var v = 0; v < pos.count; v++) {
      var k = Math.min(1, Math.max(0, pos.getY(v) / (height * 0.8)));
      var mixed = foot.clone().lerp(top, k);
      colors.push(mixed.r, mixed.g, mixed.b);
    }
    geo.setAttribute('color', new T.Float32BufferAttribute(colors, 3));
    var map = forestTexture().clone();
    map.needsUpdate = true;
    map.repeat.set(1 / (20 + haze * 45), 1 / (20 + haze * 45));
    var m = new T.Mesh(geo, new T.MeshBasicMaterial({ map: map, vertexColors: true, fog: false }));
    m.position.set(o.x || 0, baseY, z);
    m.userData.keep = true;
    c.root.add(m);
  }

  function water(c, w, d, x, y, z, color) {
    var n = K.waveNormal().clone();
    n.needsUpdate = true;
    n.repeat.set(w / 14, d / 11);
    var col = c.time === 2 ? mix(color, '#0a1430', 0.65) : c.time === 1 ? mix(color, '#6a4a70', 0.3) : color;
    var mat = new T.MeshStandardMaterial({ color: col, roughness: 0.18, metalness: 0.3, normalMap: n, normalScale: new T.Vector2(0.42, 0.42) });
    var m = flat(c, w, d, mat, x, y, z);
    m.userData.keep = true;
    c.anim.push(function (t) { n.offset.set(t * 0.011, t * 0.019); });
    return m;
  }

  /* 瓦屋根の材質 */
  function kawara(color, rx) {
    return K.cached('kawara' + color + rx, function () {
      var t = K.tex(256, 256, function (g, w, h) {
        g.fillStyle = color; g.fillRect(0, 0, w, h);
        for (var x = 0; x < w; x += 32) {
          var gr = g.createLinearGradient(x, 0, x + 32, 0);
          gr.addColorStop(0, 'rgba(0,0,0,.42)'); gr.addColorStop(0.4, 'rgba(255,255,255,.26)'); gr.addColorStop(1, 'rgba(0,0,0,.3)');
          g.fillStyle = gr; g.fillRect(x, 0, 32, h);
        }
        g.fillStyle = 'rgba(0,0,0,.4)';
        for (var y = 0; y < h; y += 43) g.fillRect(0, y, w, 4);
      }, { repeat: [rx, 2] });
      return new T.MeshStandardMaterial({ map: t, roughness: 0.7, metalness: 0.05 });
    });
  }

  /* 切妻屋根 (棟は x 方向) */
  function gable(parent, w, d, rise, roofMat, wallMat, x, y, z) {
    var half = d / 2 + 0.35, len = Math.hypot(half, rise), a = Math.atan2(rise, half);
    [1, -1].forEach(function (s) {
      var slope = K.box(w + 0.6, 0.11, len, roofMat, x, y + rise / 2, z + s * half / 2, parent);
      slope.rotation.x = s * a;
    });
    K.box(w + 0.7, 0.16, 0.24, K.std('#2c3036', 0.6), x, y + rise + 0.05, z, parent);
    var tri = new T.Shape();
    tri.moveTo(-d / 2, 0); tri.lineTo(d / 2, 0); tri.lineTo(0, rise * (d / 2) / half); tri.closePath();
    [1, -1].forEach(function (s) {
      var g = new T.ShapeGeometry(tri);
      g.rotateY(s * PI / 2);
      K.mesh(g, wallMat, x + s * w / 2, y, z, parent);
    });
  }

  /* 建物の正面の絵。窓は夜に光る */
  function facade(c, seed, o) {
    var key = 'facade' + seed + o.wall + o.floors + o.cols + (o.shoji ? 's' : '') + (o.door ? 'd' : '') + c.time;
    return K.cached(key, function () {
      var r = K.rnd(seed * 331 + 17), lits = [];
      var cw = 512, ch = 384, fh = ch / o.floors;
      var map = K.tex(cw, ch, function (g) {
        g.fillStyle = o.wall; g.fillRect(0, 0, cw, ch);
        K.speckle(g, cw, ch, r, 2200, ['rgba(0,0,0,.07)', 'rgba(255,255,255,.1)'], 3);
        for (var f = 0; f < o.floors; f++) {
          var top = f * fh;
          g.fillStyle = 'rgba(0,0,0,.28)'; g.fillRect(0, top, cw, 7);
          var ground1 = f === o.floors - 1 && o.door;
          for (var i = 0; i < o.cols; i++) {
            var bw = cw / o.cols, x = i * bw + bw * 0.14, ww = bw * 0.72;
            var y = top + fh * 0.2, wh = fh * (ground1 ? 0.78 : 0.56);
            if (!ground1 && r() < 0.12) continue;
            g.fillStyle = o.frame || '#e9e6dc'; g.fillRect(x - 6, y - 6, ww + 12, wh + 12);
            var lit = r() < 0.7;
            if (o.shoji) {
              g.fillStyle = '#efe6cf'; g.fillRect(x, y, ww, wh);
              g.fillStyle = '#6b4a30';
              for (var k = 1; k < 4; k++) g.fillRect(x + ww * k / 4 - 2, y, 4, wh);
              for (k = 1; k < 3; k++) g.fillRect(x, y + wh * k / 3 - 2, ww, 4);
            } else {
              var gr = g.createLinearGradient(x, y, x + ww, y + wh);
              gr.addColorStop(0, '#5d7f96'); gr.addColorStop(0.45, '#2a3c4c'); gr.addColorStop(1, '#1c2833');
              g.fillStyle = gr; g.fillRect(x, y, ww, wh);
              g.fillStyle = 'rgba(255,255,255,.2)';
              g.beginPath(); g.moveTo(x + ww * 0.1, y + wh); g.lineTo(x + ww * 0.42, y); g.lineTo(x + ww * 0.56, y); g.lineTo(x + ww * 0.24, y + wh); g.fill();
              if (r() < 0.45) { g.fillStyle = 'rgba(232,220,196,.55)'; g.fillRect(x, y, ww * (0.25 + r() * 0.2), wh); }
              g.fillStyle = o.frame || '#e9e6dc'; g.fillRect(x + ww / 2 - 3, y, 6, wh);
            }
            if (lit) lits.push([x, y, ww, wh]);
            if (!ground1) { g.fillStyle = 'rgba(40,30,20,.55)'; g.fillRect(x - 10, y + wh + 6, ww + 20, 7); }
          }
        }
        g.fillStyle = 'rgba(60,62,66,.8)'; g.fillRect(cw - 16, 0, 9, ch);
        var shade = g.createLinearGradient(0, ch - 70, 0, ch);
        shade.addColorStop(0, 'rgba(60,40,20,0)'); shade.addColorStop(1, 'rgba(60,40,20,.3)');
        g.fillStyle = shade; g.fillRect(0, ch - 70, cw, 70);
      });
      var glow = K.tex(cw, ch, function (g) {
        g.fillStyle = '#000'; g.fillRect(0, 0, cw, ch);
        lits.forEach(function (w) {
          g.fillStyle = r() < 0.8 ? '#ffc46e' : '#fff0c8';
          g.fillRect(w[0], w[1], w[2], w[3]);
          g.fillStyle = 'rgba(40,20,0,.55)';
          g.fillRect(w[0] + w[2] / 2 - 3, w[1], 6, w[3]);
        });
      });
      return new T.MeshStandardMaterial({ map: map, roughness: 0.82, metalness: 0, emissive: '#ffffff', emissiveMap: glow, emissiveIntensity: c.L.lit });
    });
  }

  function house(c, o) {
    var g = new T.Group();
    var wall = K.std(o.wall, 0.9);
    K.box(o.w, o.h, o.d, wall, 0, o.h / 2, 0, g);
    var front = new T.PlaneGeometry(o.w - 0.08, o.h - 0.06);
    K.mesh(front, facade(c, o.seed, o), 0, o.h / 2, o.d / 2 + 0.012, g);
    [1, -1].forEach(function (s) {
      var side = new T.PlaneGeometry(o.d - 0.08, o.h - 0.06);
      side.rotateY(s * PI / 2);
      K.mesh(side, facade(c, o.seed + 40, Object.assign({}, o, { cols: 2, door: false })), s * (o.w / 2 + 0.012), o.h / 2, 0, g);
    });
    gable(g, o.w, o.d, o.rise || o.d * 0.24, kawara(o.roof, Math.round(o.w * 1.3)), wall, 0, o.h, 0);
    if (o.eave) K.box(o.w + 0.3, 0.07, 0.8, kawara(o.roof, Math.round(o.w * 1.3)), 0, o.h * (o.eave), o.d / 2 + 0.35, g).rotation.x = 0.28;
    g.position.set(o.x, o.y || 0, o.z);
    g.rotation.y = o.ry || 0;
    (o.parent || c.root).add(g);
    return g;
  }

  /* 布の看板 (のれん、のぼり) */
  function cloth(text, w, h, bg, fg, slits, vertical) {
    return K.cached('cloth' + text + bg + w + h, function () {
      var cw = Math.round(256 * Math.max(1, w / h)), ch = Math.round(256 * Math.max(1, h / w));
      var t = K.tex(cw, ch, function (g) {
        g.fillStyle = bg; g.fillRect(0, 0, cw, ch);
        for (var x = 0; x < cw; x += 24) { g.fillStyle = 'rgba(0,0,0,.08)'; g.fillRect(x, 0, 9, ch); }
        g.fillStyle = fg; g.textAlign = 'center'; g.textBaseline = 'middle';
        var chars = text.split('');
        var size = vertical ? Math.min(cw * 0.74, ch / (chars.length + 0.4)) : Math.min(ch * 0.62, cw / (chars.length + 0.6));
        g.font = '900 ' + size + 'px "Noto Sans JP", "Noto Sans CJK JP", sans-serif';
        chars.forEach(function (s, i) {
          if (vertical) g.fillText(s, cw / 2, ch * (i + 0.5) / chars.length);
          else g.fillText(s, cw * (i + 0.5) / chars.length, ch * 0.52);
        });
        if (slits) for (var k = 1; k < slits; k++) g.clearRect(cw * k / slits - 4, ch * 0.3, 8, ch * 0.7);
      });
      return new T.MeshStandardMaterial({ map: t, alphaTest: 0.5, side: T.DoubleSide, roughness: 0.95 });
    });
  }

  function leafTexture() {
    return K.cached('frond', function () {
      return K.tex(256, 96, function (g, w, h) {
        g.clearRect(0, 0, w, h);
        for (var x = 6; x < w - 4; x += 11) {
          var len = 44 * Math.sin(PI * (x / w) * 0.86 + 0.18);
          g.strokeStyle = x % 22 < 11 ? '#2f8a46' : '#4aa557';
          g.lineWidth = 8; g.lineCap = 'round';
          g.beginPath(); g.moveTo(x, h / 2); g.lineTo(x + 24, h / 2 - len); g.moveTo(x, h / 2); g.lineTo(x + 24, h / 2 + len); g.stroke();
        }
        g.strokeStyle = '#86803a'; g.lineWidth = 5; g.beginPath(); g.moveTo(0, h / 2); g.lineTo(w - 6, h / 2); g.stroke();
      });
    });
  }

  function palm(c, x, z, h, lean, seed) {
    var r = K.rnd(seed), bark = K.std('#8a6a45', 0.95), n = 8;
    var px = x, py = 0;
    for (var i = 0; i < n; i++) {
      var a = lean * (i / n);
      var seg = K.cyl(0.13 - i * 0.007, 0.16 - i * 0.007, h / n + 0.04, 9, bark, px + Math.sin(a) * h / n / 2, py + Math.cos(a) * h / n / 2, z, c.root);
      seg.rotation.z = -a;
      px += Math.sin(a) * h / n;
      py += Math.cos(a) * h / n;
    }
    var mat = K.cached('frondMat', function () {
      return new T.MeshStandardMaterial({ map: leafTexture(), alphaTest: 0.4, side: T.DoubleSide, roughness: 0.85 });
    });
    for (var k = 0; k < 9; k++) {
      var g = new T.PlaneGeometry(2.3, 0.85, 10, 2);
      g.rotateX(-PI / 2);
      var p = g.attributes.position;
      for (var v = 0; v < p.count; v++) {
        var u = (p.getX(v) + 1.15) / 2.3;
        p.setXYZ(v, p.getX(v) + 1.12, 0.62 * u - 1.35 * u * u - Math.abs(p.getZ(v)) * 0.35, p.getZ(v));
      }
      g.computeVertexNormals();
      g.rotateY(k / 9 * PI * 2 + r() * 0.4);
      K.mesh(g, mat, px, py + r() * 0.12, z, c.root);
    }
    [0, 1, 2].forEach(function (i) { K.mesh(new T.SphereGeometry(0.13, 10, 8), K.std('#6d5a2a', 0.8), px + Math.cos(i * 2.1) * 0.17, py - 0.15, z + Math.sin(i * 2.1) * 0.17, c.root); });
  }

  function blobGeometry(detail) {
    detail = detail === undefined ? 3 : detail;
    return K.cached('blob' + detail, function () {
      var g = new T.IcosahedronGeometry(1, detail);
      var p = g.attributes.position, n = g.attributes.normal;
      for (var i = 0; i < p.count; i++) {
        var x = p.getX(i), y = p.getY(i), z = p.getZ(i);
        var h = Math.sin(x * 12.99 + y * 78.23 + z * 37.72) * 43758.55;
        var s = 1 + (h - Math.floor(h) - 0.5) * 0.24 + Math.sin(x * 6) * Math.sin(y * 7 + z * 5) * 0.14;
        p.setXYZ(i, x * s, y * s, z * s);
        n.setXYZ(i, x, y, z);
      }
      return g;
    });
  }

  /* far=true は遠くの木: 面を少なくして影も落とさない */
  function broadleaf(c, x, y, z, s, color, seed, far) {
    var r = K.rnd(seed);
    K.cyl(0.09 * s, 0.15 * s, 1.5 * s, far ? 4 : 7, K.std('#5a412c', 0.95), x, y + 0.75 * s, z, c.root).castShadow = !far;
    var mat = K.std(color, 0.95);
    [[0, 2.0, 0, 0.95], [-0.65, 1.6, 0.15, 0.62], [0.68, 1.7, -0.1, 0.66], [0.1, 2.65, 0, 0.6]].forEach(function (b) {
      var m = K.mesh(blobGeometry(far ? 1 : 3).clone(), mat, x + b[0] * s, y + b[1] * s, z + b[2] * s, c.root);
      m.castShadow = !far;
      m.scale.setScalar(b[3] * s * (0.9 + r() * 0.25));
      m.rotation.set(r() * 3, r() * 3, 0);
    });
  }

  function cedar(c, x, y, z, s, color, far) {
    K.cyl(0.09 * s, 0.13 * s, 1.0 * s, far ? 4 : 7, K.std('#4d3a28', 0.95), x, y + 0.5 * s, z, c.root).castShadow = !far;
    var mat = K.std(color, 0.95);
    for (var i = 0; i < 4; i++) {
      K.mesh(new T.ConeGeometry((1.0 - i * 0.18) * s, 1.25 * s, far ? 7 : 11), mat, x, y + (1.25 + i * 0.66) * s, z, c.root).castShadow = !far;
    }
  }

  function pine(c, x, y, z, s, seed) {
    var r = K.rnd(seed), bark = K.std('#5b4030', 0.95), leaf = K.std('#2e5c3c', 0.95);
    var t = K.cyl(0.1 * s, 0.18 * s, 2.4 * s, 7, bark, x + 0.18 * s, y + 1.2 * s, z, c.root);
    t.rotation.z = -0.15;
    [[0.35, 2.55, 0.95], [-0.45, 2.0, 0.7], [1.0, 1.75, 0.6]].forEach(function (b) {
      var m = K.mesh(blobGeometry().clone(), leaf, x + b[0] * s, y + b[1] * s, z, c.root);
      m.scale.set(b[2] * s, b[2] * s * 0.34, b[2] * s * 0.8);
      m.rotation.y = r() * 3;
    });
  }

  function rock(c, x, y, z, sx, sy, sz, color, seed) {
    var m = K.mesh(blobGeometry().clone(), K.std(color, 0.98), x, y, z, c.root);
    m.scale.set(sx, sy, sz);
    m.rotation.y = K.rnd(seed)() * 6;
    return m;
  }

  function utilityPoles(c, xs, z, h) {
    var post = K.std('#6f6a61', 0.9), arm = K.std('#3c4045', 0.6), wire = K.std('#24272b', 0.6);
    xs.forEach(function (x) {
      K.cyl(0.09, 0.13, h, 9, post, x, h / 2, z, c.root);
      K.box(1.3, 0.08, 0.08, arm, x, h - 0.25, z, c.root);
      K.box(0.9, 0.08, 0.08, arm, x, h - 0.65, z, c.root);
      K.cyl(0.18, 0.18, 0.5, 10, arm, x + 0.22, h - 1.25, z, c.root);
    });
    for (var i = 0; i < xs.length - 1; i++) {
      [[-0.55, 0.2], [0.55, 0.2], [0.35, 0.6]].forEach(function (o) {
        var a = xs[i] + o[0], b = xs[i + 1] + o[0], y = h - o[1];
        var curve = new T.QuadraticBezierCurve3(new T.Vector3(a, y, z), new T.Vector3((a + b) / 2, y - 0.55, z), new T.Vector3(b, y, z));
        K.mesh(new T.TubeGeometry(curve, 16, 0.012, 4), wire, 0, 0, 0, c.root).castShadow = false;
      });
    }
  }

  function paperLantern(c, x, y, z, color) {
    var mat = K.cached('lantern' + color + c.time, function () {
      return new T.MeshStandardMaterial({ color: color, roughness: 0.6, emissive: color, emissiveIntensity: 0.18 + c.L.lit * 0.8 });
    });
    K.mesh(new T.SphereGeometry(0.2, 14, 10), mat, x, y, z, c.root).scale.y = 1.25;
    K.cyl(0.11, 0.11, 0.07, 12, K.std('#1c1a1a', 0.6), x, y + 0.26, z, c.root);
    K.cyl(0.11, 0.11, 0.07, 12, K.std('#1c1a1a', 0.6), x, y - 0.26, z, c.root);
  }

  function softDot() {
    return K.cached('softDot', function () {
      return K.tex(64, 64, function (g) {
        var gr = g.createRadialGradient(32, 32, 0, 32, 32, 32);
        gr.addColorStop(0, 'rgba(255,255,255,1)'); gr.addColorStop(0.5, 'rgba(255,255,255,.45)'); gr.addColorStop(1, 'rgba(255,255,255,0)');
        g.fillStyle = gr; g.fillRect(0, 0, 64, 64);
      });
    });
  }

  function steam(c, x, y, z, count, spread) {
    var r = K.rnd(Math.round(x * 100 + z * 7 + 999)), list = [];
    for (var i = 0; i < count; i++) {
      var s = new T.Sprite(new T.SpriteMaterial({ map: softDot(), transparent: true, depthWrite: false, opacity: 0.25, color: c.time === 2 ? '#8d9cc0' : '#ffffff' }));
      c.scene.add(s);
      list.push({ s: s, x: x + (r() - 0.5) * spread, z: z + (r() - 0.5) * 1.5, o: r() });
    }
    c.anim.push(function (t) {
      list.forEach(function (p) {
        var k = (t * 0.09 + p.o) % 1;
        p.s.position.set(p.x + Math.sin(t * 0.4 + p.o * 9) * 0.35, y + k * 2.6, p.z);
        p.s.scale.setScalar(0.6 + k * 1.9);
        p.s.material.opacity = 0.36 * Math.sin(PI * k);
      });
    });
  }

  function weatherParticles(c) {
    if (!c.weather) return;
    var rain = c.weather === 1, n = rain ? 900 : 700, r = K.rnd(31);
    var per = rain ? 2 : 1, pos = new Float32Array(n * per * 3), base = [];
    for (var i = 0; i < n; i++) base.push([(r() - 0.5) * 30, r() * 11, 7 - r() * 22, r()]);
    var g = new T.BufferGeometry();
    g.setAttribute('position', new T.BufferAttribute(pos, 3));
    var obj = rain
      ? new T.LineSegments(g, new T.LineBasicMaterial({ color: '#cfdcea', transparent: true, opacity: 0.45 }))
      : new T.Points(g, new T.PointsMaterial({ map: softDot(), color: '#ffffff', size: 0.19, transparent: true, depthWrite: false }));
    obj.frustumCulled = false;
    c.scene.add(obj);
    c.particles = { geometry: g, count: n * per };
    c.anim.push(function (t) {
      for (var i = 0; i < n; i++) {
        var b = base[i], at = i * per * 3;
        var y = ((b[1] - t * (rain ? 13 + b[3] * 4 : 0.9 + b[3])) % 11 + 11) % 11;
        var x = b[0] + (rain ? 0 : Math.sin(t * 0.9 + b[3] * 20) * 0.35);
        pos[at] = x; pos[at + 1] = y; pos[at + 2] = b[2];
        if (rain) { pos[at + 3] = x + 0.04; pos[at + 4] = y + 0.34; pos[at + 5] = b[2]; }
      }
      g.attributes.position.needsUpdate = true;
    });
  }

  /* 道に沿った帯 (道路、白線、石垣)。pts は [x,z] の並び */
  function curveOf(pts) {
    return new T.CatmullRomCurve3(pts.map(function (p) { return new T.Vector3(p[0], 0, p[1]); }), false, 'catmullrom', 0.5);
  }
  function ribbon(c, curve, o) {
    var n = o.segments || 120, pos = [], uv = [], idx = [], len = curve.getLength();
    for (var i = 0; i <= n; i++) {
      var u = o.from + (o.to - o.from) * i / n;
      var p = curve.getPointAt(u), t = curve.getTangentAt(u);
      var nx = t.z, nz = -t.x; // 進行方向の左 (カメラから見て奥)
      var a = o.a, b = o.b;
      pos.push(p.x + nx * a[0], a[1], p.z + nz * a[0], p.x + nx * b[0], b[1], p.z + nz * b[0]);
      uv.push(u * len / o.tile, 0, u * len / o.tile, o.vTile || 1);
      if (i < n) { var k = i * 2; idx.push(k, k + 2, k + 1, k + 1, k + 2, k + 3); }
    }
    var g = new T.BufferGeometry();
    g.setAttribute('position', new T.Float32BufferAttribute(pos, 3));
    g.setAttribute('uv', new T.Float32BufferAttribute(uv, 2));
    g.setIndex(idx);
    g.computeVertexNormals();
    var m = K.mesh(g, o.mat, 0, 0, 0, c.root);
    m.castShadow = !!o.cast;
    return m;
  }
  function patterned(c, name, color, extra) {
    var t = K.pattern(name).clone();
    t.needsUpdate = true;
    t.repeat.set(1, 1);
    var m = new T.MeshStandardMaterial(Object.assign({ map: t, color: color || '#ffffff', roughness: c.weather === 1 ? 0.35 : 0.92, side: T.DoubleSide }, extra));
    if (c.weather === 2) m.emissive.set(c.time === 2 ? '#2a3448' : '#56616f');
    return m;
  }
  function paint(color) {
    return K.cached('paint' + color, function () { return new T.MeshStandardMaterial({ color: color, roughness: 0.6, side: T.DoubleSide }); });
  }

  function guardrail(c, curve, offset, from, to) {
    var steel = K.std('#e8ebee', 0.45, 0.35), post = K.std('#c3c8cd', 0.5, 0.35);
    var len = curve.getLength() * (to - from), n = Math.floor(len / 1.6);
    var rail = [];
    for (var i = 0; i <= n; i++) {
      var u = from + (to - from) * i / n, p = curve.getPointAt(u), t = curve.getTangentAt(u);
      var x = p.x + t.z * offset, z = p.z - t.x * offset;
      K.cyl(0.05, 0.05, 0.85, 8, post, x, 0.42, z, c.root);
      rail.push(new T.Vector3(x, 0, z));
    }
    var line = new T.CatmullRomCurve3(rail);
    [0.72, 0.5].forEach(function (y) {
      var m = K.mesh(new T.TubeGeometry(line, n * 3, 0.065, 6), steel, 0, y, 0, c.root);
      m.scale.y = 1;
    });
  }

  /* ================= 漁港の町 ================= */
  function boat(c, x, z, ry, stripe, s, phase) {
    var g = new T.Group();
    var shape = new T.Shape();
    shape.moveTo(-2.4, -0.78);
    shape.lineTo(1.1, -0.85);
    shape.quadraticCurveTo(2.5, -0.55, 3.0, 0);
    shape.quadraticCurveTo(2.5, 0.55, 1.1, 0.85);
    shape.lineTo(-2.4, 0.78);
    shape.closePath();
    var layer = function (depth, y, color, k) {
      var geo = new T.ExtrudeGeometry(shape, { depth: depth, bevelEnabled: false, curveSegments: 10 });
      geo.rotateX(-PI / 2);
      K.mesh(geo, K.std(color, 0.5), 0, y, 0, g).scale.set(k, 1, k);
    };
    layer(0.28, 0, stripe, 0.96);
    layer(0.42, 0.28, '#f4f6f6', 1);
    layer(0.07, 0.7, '#2b4c63', 1.015);
    var white = K.std('#f1f3f2', 0.6), glass = K.std('#1d3040', 0.15, 0.4), metal = K.std('#9aa3aa', 0.4, 0.6);
    K.box(1.35, 0.82, 1.0, white, -1.0, 1.18, 0, g);
    K.box(1.55, 0.09, 1.2, K.std(stripe, 0.5), -1.0, 1.63, 0, g);
    K.box(1.1, 0.34, 1.02, glass, -0.98, 1.3, 0, g);
    K.cyl(0.035, 0.05, 2.5, 8, metal, 0.35, 2.0, 0, g);
    K.cyl(0.025, 0.025, 1.9, 6, metal, 1.6, 1.55, 0, g).rotation.z = -0.5;
    [['#e23b2e', 2.95], ['#f2b705', 2.5]].forEach(function (f) {
      var fg = new T.PlaneGeometry(0.62, 0.34);
      K.mesh(fg, paint(f[0]), 0.7, f[1], 0, g);
    });
    [-1.6, -0.2, 1.1].forEach(function (fx) {
      [0.88, -0.88].forEach(function (fz) {
        K.mesh(new T.TorusGeometry(0.17, 0.065, 8, 16), K.std('#22252a', 0.9), fx, 0.42, fz, g);
      });
    });
    K.merge(g);
    g.position.set(x, -0.55, z);
    g.rotation.y = ry;
    g.scale.setScalar(s);
    c.scene.add(g);
    c.anim.push(function (t) {
      g.position.y = -0.55 + Math.sin(t * 1.25 + phase) * 0.045;
      g.rotation.z = Math.sin(t * 0.9 + phase) * 0.018;
      g.rotation.x = Math.sin(t * 0.7 + phase * 2) * 0.022;
    });
  }

  function port(time, weather) {
    var c = begin('port', time, weather);
    c.cam.pos = [0, 2.5, 10];
    var quay = '#d6c6a8';
    ground(c, 'concrete', 60, 22.5, 0, 0, 5.75, 3.2, quay);
    ground(c, 'concrete', 24, 11, 19, 0, -11, 3.2, quay);
    ground(c, 'concrete', 22, 13, -19.5, 0, -11.5, 3.2, quay);
    var edge = K.std('#8c877c', 0.95);
    K.box(37, 0.7, 0.3, edge, -1.5, -0.37, -5.55, c.root);
    K.box(0.3, 0.7, 11, edge, 7, -0.37, -11, c.root);
    for (var bx = -6; bx <= 6; bx += 3) {
      K.cyl(0.14, 0.18, 0.4, 14, K.std('#2f3236', 0.5, 0.5), bx, 0.2, -5.15, c.root);
      K.cyl(0.2, 0.2, 0.09, 14, K.std('#2f3236', 0.5, 0.5), bx, 0.44, -5.15, c.root);
    }
    flat(c, 36, 0.16, paint('#e9b21a'), -1.5, 0.006, -4.5);
    water(c, 420, 210, 0, -0.5, -110.5, '#1c7d8c');

    // 漁船
    boat(c, -2.9, -8.4, 0.14, '#d63a2f', 1.2, 0);
    boat(c, 4.1, -9.6, PI - 0.22, '#1968b3', 1.15, 2.1);
    boat(c, -9, -19, 0.4, '#1d9d74', 1.1, 4);

    // 倉庫と食堂
    var wh = new T.Group();
    K.box(6.6, 3.4, 4, K.surface('corrugated', 3, 1, '#d8e4e2', 0.7), 0, 1.7, 0, wh);
    gable(wh, 6.6, 4, 0.9, kawara('#3f7a80', 9), K.std('#b9c6c3', 0.8), 0, 3.4, 0);
    K.box(2.6, 2.3, 0.08, K.surface('corrugated', 1, 0.3, '#7d93a0', 0.6), -1.1, 1.15, 2.02, wh);
    K.mesh(new T.PlaneGeometry(3.6, 0.72), K.sign('カザワ漁協', 3.6, 0.72, { bg: '#f7f5ee', fg: '#10454d', border: '#10454d', lit: time === 2 ? 0.7 : 0 }), 0.2, 2.9, 2.06, wh);
    wh.position.set(9.6, 0, -10.6);
    wh.rotation.y = -0.28;
    c.root.add(wh);
    var shop = house(c, { x: -8.8, z: -9.6, w: 5, h: 3.2, d: 3.4, wall: '#d9cbae', roof: '#3b4754', seed: 3, floors: 2, cols: 4, door: true, ry: 0.32, eave: 0.52 });
    K.mesh(new T.PlaneGeometry(2.6, 0.75), cloth('食堂', 2.6, 0.75, '#1f4f8f', '#ffffff', 4), 0.4, 1.28, 2.2, shop);
    [-1.5, 2.3].forEach(function (lx) { K.mesh(new T.SphereGeometry(0.2, 14, 10), K.std('#d2362a', 0.6, 0, { emissive: '#d2362a', emissiveIntensity: 0.2 + c.L.lit * 0.7 }), lx, 1.3, 2.15, shop).scale.y = 1.3; });
    house(c, { x: -15.5, z: -13, w: 4.4, h: 4.4, d: 3.4, wall: '#b9c9c4', roof: '#7d3b30', seed: 8, floors: 2, cols: 3, door: true, ry: 0.3 });

    // 木箱、浮き
    var crate = [K.std('#2f7fc2', 0.7), K.std('#e2a21c', 0.7), K.std('#3b9a6b', 0.7)];
    [[5.3, -4.1, 0, 0], [5.95, -4.0, 0, 1], [5.6, -4.05, 0.42, 2], [-5.6, -4.2, 0, 0], [-5.6, -4.2, 0.42, 1]].forEach(function (b) {
      K.box(0.62, 0.4, 0.46, crate[b[3]], b[0], 0.2 + b[2], b[1], c.root);
      K.box(0.66, 0.06, 0.5, K.std('#e8e6de', 0.8), b[0], 0.4 + b[2], b[1], c.root);
    });
    [[4.6, -4.8], [-4.6, -4.6], [-4.2, -5.0]].forEach(function (p, i) {
      K.mesh(new T.SphereGeometry(0.24, 14, 12), K.std(i ? '#e8663a' : '#f2f2ee', 0.5), p[0], 0.23, p[1], c.root);
    });

    // 防波堤、灯台、向こう岸の町
    var conc = K.std('#b4afa3', 0.95);
    K.box(30, 1.5, 1.6, conc, 12, -0.3, -36, c.root);
    var tet = K.std('#a7a296', 0.95), r = K.rnd(55);
    for (var i = 0; i < 46; i++) {
      var m = K.mesh(new T.ConeGeometry(0.55, 1.1, 4), tet, -3 + r() * 28, -0.45 + r() * 0.35, -34.7 - r() * 0.8, c.root);
      m.rotation.set(r() * 3, r() * 3, r() * 3);
    }
    K.cyl(0.48, 0.72, 3.4, 18, K.std('#f6f4ee', 0.6), -1.6, 2.1, -36, c.root);
    K.cyl(0.62, 0.62, 0.16, 18, K.std('#c0352b', 0.5), -1.6, 3.86, -36, c.root);
    K.cyl(0.34, 0.34, 0.55, 14, K.std('#ffe9a8', 0.3, 0, { emissive: '#ffd96a', emissiveIntensity: 0.2 + c.L.lit }), -1.6, 4.22, -36, c.root);
    K.mesh(new T.ConeGeometry(0.52, 0.5, 18), K.std('#c0352b', 0.5), -1.6, 4.74, -36, c.root);
    ground(c, 'grass', 200, 14, 0, 0.1, -70, 5);
    K.box(200, 1.4, 0.4, conc, 0, -0.55, -63, c.root);
    var walls = ['#e8e0cc', '#c9d6d2', '#d9b89a', '#eceff0', '#b9c4d4'], roofs = ['#3d4a57', '#9a4434', '#2f6b73', '#5b4a3c'];
    var rr = K.rnd(91);
    for (i = 0; i < 34; i++) {
      var w = 2 + rr() * 2.4, h = 1.5 + rr() * 2.2, x = -34 + i * 2.1 + rr() * 1.4, z = -65 - rr() * 7;
      house(c, { x: x, z: z, w: w, h: h, d: 2.6, wall: walls[i % 5], roof: roofs[(i * 3) % 4], seed: 20 + i % 5, floors: 2, cols: 3, rise: 0.8 });
    }
    utilityPoles(c, [-13, -4.6, 8.2, 18], -6.2 - 8, 6.4);
    ridge(c, -96, 260, 12, -2, '#3e6f62', 5, 0.25);
    ridge(c, -150, 420, 26, -4, '#4c7390', 11, 0.5, { peak: 0.5, at: 0.62 });
    c.env.ground = '#9a9588';
    return finish(c);
  }

  /* ================= 峠 ================= */
  function pass(time, weather) {
    var c = begin('pass', time, weather, [
      { sky: ['#3b7fc4', '#a9d0ea', '#f6ecd8'], fog: '#e8ddc9', sun: '#ffe3b0', dir: [-7, 7, 5] }
    ]);
    var road = curveOf([[-32, 3.5], [-16, 1.2], [-4, 0.1], [4, -0.2], [10, -2.2], [15, -7], [16, -15], [11, -23], [2, -28]]);
    var asphalt = patterned(c, 'asphalt', '#aeb0b4');
    ribbon(c, road, { from: 0, to: 1, a: [3.9, 0.004], b: [-3.9, 0.004], tile: 5, vTile: 1.6, mat: asphalt, segments: 160 });
    [[3.55, 3.4], [-3.4, -3.55]].forEach(function (l) {
      ribbon(c, road, { from: 0, to: 1, a: [l[0], 0.012], b: [l[1], 0.012], tile: 4, mat: paint('#f4f4f0'), segments: 160 });
    });
    [[0.2, 0.09], [-0.09, -0.2]].forEach(function (l) {
      ribbon(c, road, { from: 0, to: 1, a: [l[0], 0.012], b: [l[1], 0.012], tile: 4, mat: paint('#f0b400'), segments: 160 });
    });
    // 手前の路肩
    ground(c, 'grass', 80, 16, 0, -0.03, 11.5, 4, '#d9c48a');
    // 谷側: ガードレールと崖
    var at = function (x) { // x 座標に近い道の位置
      var best = 0, d = 1e9;
      for (var i = 0; i <= 200; i++) { var p = road.getPointAt(i / 200), e = Math.abs(p.x - x) + (p.z < -12 ? 100 : 0); if (e < d) { d = e; best = i / 200; } }
      return best;
    };
    var cut = at(-5.5);
    ribbon(c, road, { from: cut, to: 1, a: [3.9, 0], b: [5.1, -0.05], tile: 3, mat: patterned(c, 'grass', '#d0b878') });
    ribbon(c, road, { from: cut, to: 1, a: [5.1, -0.05], b: [5.9, -6], tile: 4, vTile: 2, mat: patterned(c, 'ishigaki', '#a89c88') });
    guardrail(c, road, 4.25, cut + 0.005, 0.96);
    ground(c, 'grass', 220, 120, 0, -6, -62, 6, '#c9a560');
    // 山側: 石垣と紅葉
    ribbon(c, road, { from: 0, to: cut, a: [4.3, 0], b: [4.7, 1.5], tile: 3, vTile: 0.55, mat: patterned(c, 'ishigaki', '#d5cdbb'), cast: true });
    ribbon(c, road, { from: 0, to: cut, a: [4.7, 1.5], b: [13, 3.4], tile: 4, vTile: 2, mat: patterned(c, 'grass', '#cf9a48') });
    var autumn = ['#d5421c', '#ee8416', '#f2b21d', '#a8301f', '#78913a'];
    var r = K.rnd(17), i;
    for (i = 0; i < 30; i++) {
      var x = -28 + r() * 20.5, back = r();
      var z = -3.9 - 1.8 - back * 4.5;
      if (i % 5 === 4) cedar(c, x, 1.4 + back * 1.6, z, 0.8 + r() * 0.35, '#2c5a3a');
      else broadleaf(c, x, 1.0 + back * 1.6, z, 0.65 + r() * 0.4, autumn[i % 4], 100 + i);
    }
    // 谷の森
    for (i = 0; i < 150; i++) {
      var tx = -44 + r() * 88, tz = -11 - r() * 46;
      var near = false;
      for (var k = 0; k <= 60; k++) { var q = road.getPointAt(k / 60); if (Math.hypot(q.x - tx, q.z - tz) < 7.5) { near = true; break; } }
      if (near) continue;
      if (i % 4 === 0) cedar(c, tx, -6.2, tz, 1.5 + r(), '#2f5b3b', true);
      else broadleaf(c, tx, -6.4, tz, 1.4 + r() * 0.9, autumn[i % 5], 300 + i, true);
    }
    // カーブミラーと標識
    var orange = K.std('#e8761e', 0.5);
    K.cyl(0.06, 0.06, 2.7, 10, orange, 4.6, 1.35, -4.55, c.root);
    var mirror = K.mesh(new T.SphereGeometry(0.55, 28, 14, 0, PI * 2, 0, 0.62), K.std('#dfe8f0', 0.04, 1), 4.6, 2.75, -4.9, c.root);
    mirror.rotation.x = PI / 2;
    K.mesh(new T.TorusGeometry(0.33, 0.055, 10, 32), orange, 4.6, 2.75, -4.45, c.root);
    var diamond = K.cached('curveSign', function () {
      var t = K.tex(256, 256, function (g) {
        g.fillStyle = '#ffd016'; g.fillRect(0, 0, 256, 256);
        g.strokeStyle = '#17191d'; g.lineWidth = 12; g.strokeRect(14, 14, 228, 228);
        g.save(); g.translate(128, 128); g.rotate(-PI / 4);
        g.lineWidth = 26; g.lineCap = 'round';
        g.beginPath(); g.moveTo(-18, 62); g.quadraticCurveTo(-24, -10, 30, -26); g.stroke();
        g.fillStyle = '#17191d'; g.beginPath(); g.moveTo(22, -58); g.lineTo(66, -32); g.lineTo(32, 6); g.fill();
        g.restore();
      });
      return new T.MeshStandardMaterial({ map: t, roughness: 0.55 });
    });
    K.cyl(0.05, 0.05, 2.2, 8, K.std('#b9bfc4', 0.5, 0.5), -3.6, 1.1, -4.5, c.root);
    K.box(0.95, 0.95, 0.06, diamond, -3.6, 2.35, -4.45, c.root).rotation.z = PI / 4;
    ridge(c, -75, 220, 14, -10, '#9c551f', 21, 0.1);
    ridge(c, -108, 300, 25, -10, '#3f6a48', 8, 0.3);
    ridge(c, -160, 440, 42, -10, '#46688f', 30, 0.52, { peak: 0.45, at: 0.58 });
    c.env.ground = '#8d7350';
    return finish(c);
  }

  /* ================= 高速 (海の上の橋) ================= */
  function highway(time, weather) {
    var c = begin('highway', time, weather, [
      { sky: ['#2670c0', '#7ebcea', '#dff0f5'] }
    ]);
    c.cam.pos = [0, 2.45, 10];
    ground(c, 'asphalt', 160, 22, 0, 0, 5, 5, '#b4b7bd');
    var white = paint('#f4f4f0');
    flat(c, 160, 0.18, white, 0, 0.006, -5.05);
    for (var x = -48; x < 48; x += 5) flat(c, 2.6, 0.14, white, x, 0.006, -2.55);
    for (x = -48; x < 48; x += 5) flat(c, 2.6, 0.14, white, x, 0.006, 2.7);
    var conc = K.surface('concrete', 60, 0.4, '#ddd8cc', 0.9);
    K.box(160, 0.55, 0.42, conc, 0, 0.27, -6, c.root);
    var steel = K.std('#aeb6bd', 0.35, 0.65);
    K.cyl(0.055, 0.055, 160, 8, steel, 0, 0.92, -6, c.root).rotation.z = PI / 2;
    for (x = -40; x <= 40; x += 2.5) K.cyl(0.04, 0.04, 0.4, 8, steel, x, 0.72, -6, c.root);
    K.box(160, 1.6, 0.5, K.std('#8f8b82', 0.95), 0, -0.85, -6.25, c.root);
    water(c, 500, 240, 0, -11, -124, '#27639a');
    var red = K.std('#d9482f', 0.55);
    [-10.5, 16].forEach(function (px) {
      [-1.1, 1.1].forEach(function (s) { K.box(0.55, 24, 0.7, red, px + s, 1, -7.4, c.root); });
      [3.5, 10.5].forEach(function (y) { K.box(2.2, 0.5, 0.6, red, px, y, -7.4, c.root); });
      for (var i = 1; i <= 6; i++) {
        [-1, 1].forEach(function (s) {
          var a = new T.Vector3(px, 12.6 - i * 0.35, -7.4), b = new T.Vector3(px + s * i * 2.1, 0.3, -6.5);
          var d = b.clone().sub(a);
          var cable = K.cyl(0.028, 0.028, d.length(), 5, K.std('#e9e6dd', 0.4, 0.4), 0, 0, 0, c.root);
          cable.position.copy(a).addScaledVector(d, 0.5);
          cable.quaternion.setFromUnitVectors(new T.Vector3(0, 1, 0), d.normalize());
          cable.castShadow = false;
        });
      }
    });
    // 案内標識
    [2.1, 6.5].forEach(function (px) { K.cyl(0.07, 0.07, 2.5, 8, steel, px, 1.25, -6.35, c.root); });
    K.mesh(new T.PlaneGeometry(4.8, 1.05), K.sign('カザワケン大橋', 4.8, 1.05, { bg: '#0f7a4c', fg: '#ffffff', border: '#ffffff', lit: time === 2 ? 0.6 : 0.05 }), 4.3, 2.35, -6.27, c.root);
    K.mesh(new T.PlaneGeometry(2.4, 0.62), K.sign('海底トンネル 2km', 2.4, 0.62, { bg: '#1c5fae', fg: '#ffffff', border: '#ffffff', lit: time === 2 ? 0.6 : 0.05 }), -4.4, 1.5, -5.77, c.root);
    // 道路灯
    [-7, 9].forEach(function (px) {
      K.cyl(0.08, 0.11, 6.2, 9, steel, px, 3.1, -5.7, c.root);
      K.box(0.09, 0.09, 1.3, steel, px, 6.2, -5.1, c.root);
      K.box(0.36, 0.14, 0.6, K.std('#fff1c4', 0.4, 0, { emissive: '#ffd27a', emissiveIntensity: 0.15 + c.L.lit }), px, 6.14, -4.4, c.root);
    });
    // 島影と町の灯
    ridge(c, -105, 190, 11, -12, '#2e5a58', 44, 0.3, { x: -55 });
    ridge(c, -130, 200, 20, -13, '#3d5c78', 13, 0.46, { x: 45, peak: 0.6, at: 0.45 });
    ridge(c, -175, 480, 17, -14, '#5a7690', 61, 0.68);
    var r = K.rnd(12), lamp = K.std('#f4efe2', 0.8, 0, { emissive: '#ffcf82', emissiveIntensity: c.L.lit * 0.9 });
    for (var i = 0; i < 70; i++) K.box(0.5 + r() * 1.3, 0.4 + r() * 1.2, 0.5, lamp, -52 + r() * 46, -10.4 + r() * 1.4, -96 - r() * 4, c.root).castShadow = false;
    c.env.ground = '#77797e';
    return finish(c);
  }

  /* ================= 砂浜 ================= */
  function beach(time, weather) {
    var c = begin('beach', time, weather, [
      { sky: ['#0b73cc', '#59bdee', '#d8f3f4'], fog: '#cdeaf0', towering: true, clouds: 9 }
    ]);
    ground(c, 'sand', 120, 25, 0, 0, 3.5, 4);
    ground(c, 'sand', 120, 2, 0, -0.01, -10, 4, '#b79a6e');
    // タイヤの跡
    var track = K.cached('track', function () {
      var t = K.tex(64, 64, function (g) {
        g.clearRect(0, 0, 64, 64);
        g.fillStyle = 'rgba(120,88,45,.5)';
        for (var y = 0; y < 64; y += 16) g.fillRect(8, y, 48, 9);
      }, { repeat: [1, 22] });
      return new T.MeshStandardMaterial({ map: t, transparent: true, depthWrite: false, roughness: 1 });
    });
    [-0.72, 0.72].forEach(function (o) {
      var g = new T.PlaneGeometry(0.3, 22);
      g.rotateX(-PI / 2);
      g.rotateY(-0.62 + PI / 2);
      K.mesh(g, track, -9 + o * 0.6, 0.01, 6.4 + o * 0.8, c.root).castShadow = false;
    });
    water(c, 500, 230, 0, -0.04, -125.8, '#10a9b8');
    // 波の泡
    var foamTex = K.tex(512, 64, function (g, w, h) {
      var r = K.rnd(4);
      g.clearRect(0, 0, w, h);
      for (var i = 0; i < 900; i++) {
        var x = r() * w, y = h / 2 + Math.sin(x / w * PI * 8) * 9 + (r() - 0.5) * r() * 34;
        g.fillStyle = 'rgba(255,255,255,' + (0.35 + r() * 0.6) + ')';
        g.beginPath(); g.arc(x, y, 1 + r() * 4, 0, 7); g.fill();
      }
    }, { repeat: [8, 1] });
    var foam = new T.MeshStandardMaterial({ map: foamTex, transparent: true, depthWrite: false, roughness: 0.6 });
    [[-10.9, 0.012, 1.5], [-15, -0.02, 0.8]].forEach(function (f, i) {
      var m = flat(c, 120, f[2], foam, 0, f[1], f[0]);
      m.userData.keep = true;
      c.anim.push(function (t) { m.position.z = f[0] + Math.sin(t * 0.8 + i * 2) * 0.35; foamTex.offset.x = t * 0.004; });
    });
    palm(c, -6.6, -5.2, 4.3, 0.42, 3);
    palm(c, -8.3, -6.4, 3.4, -0.3, 9);
    palm(c, 9.6, -7.4, 4.6, -0.38, 5);
    // 海の家
    var wood = K.surface('planks', 3, 1, '#ffffff', 0.85), hut = new T.Group();
    K.box(4.2, 0.3, 2.8, wood, 0, 0.3, 0, hut);
    [[-1.9, 1.2], [1.9, 1.2], [-1.9, -1.2], [1.9, -1.2]].forEach(function (p) { K.cyl(0.07, 0.07, 2.4, 8, K.std('#8a6238', 0.9), p[0], 1.4, p[1], hut); });
    K.box(4.2, 1.5, 0.12, wood, 0, 1.2, -1.25, hut);
    var roof = K.box(4.9, 0.14, 3.6, K.surface('corrugated', 4, 1, '#3fb0c4', 0.6), 0, 2.72, 0.1, hut);
    roof.rotation.x = 0.1;
    K.box(2.6, 0.75, 0.55, K.std('#f4f1e6', 0.7), -0.4, 0.82, 0.9, hut);
    K.mesh(new T.PlaneGeometry(2.3, 0.55), K.sign('海の家', 2.3, 0.55, { bg: '#fdfaf0', fg: '#c5362c', border: '#c5362c', lit: c.L.lit * 0.4 }), -0.2, 2.34, 1.62, hut);
    hut.position.set(6.6, 0, -6.4);
    hut.rotation.y = -0.3;
    c.root.add(hut);
    K.cyl(0.03, 0.03, 2.7, 8, K.std('#d8d8d2', 0.5), 3.75, 1.35, -5.3, c.root);
    K.mesh(new T.PlaneGeometry(0.66, 1.65), cloth('氷', 0.66, 1.65, '#f6f8f8', '#d3302a', 0, true), 4.1, 1.75, -5.3, c.root);
    // パラソル、サーフボード、浮き輪
    var parasol = function (x, z, a, b) {
      K.cyl(0.035, 0.035, 2.0, 8, K.std('#d9d9d4', 0.4, 0.4), x, 1.0, z, c.root);
      for (var i = 0; i < 10; i++) {
        var cone = K.mesh(new T.ConeGeometry(1.15, 0.5, 4, 1, true, i / 10 * PI * 2, PI / 5), paint(i % 2 ? a : b), x, 2.1, z, c.root);
        cone.rotation.z = 0.04;
      }
      K.box(1.5, 0.03, 0.7, paint(a), x + 0.3, 0.02, z + 0.7, c.root);
    };
    parasol(-3.3, -7.3, '#e8392f', '#fbf7ee');
    parasol(0.9, -8.4, '#f5b50a', '#fbf7ee');
    [['#ff7a2f', -5.3], ['#1f8fd6', -4.75]].forEach(function (s, i) {
      var b = K.mesh(new T.SphereGeometry(0.5, 20, 14), K.std(s[0], 0.35), s[1], 0.95, -4.6, c.root);
      b.scale.set(0.5, 1.95, 0.11);
      b.rotation.z = -0.1 + i * 0.16;
    });
    K.mesh(new T.TorusGeometry(0.32, 0.12, 10, 22), K.std('#f2546a', 0.4), -2.3, 0.14, -5.8, c.root).rotation.x = PI / 2;
    rock(c, 15, -0.3, -16, 5, 2.6, 3.4, '#8e8169', 2);
    pine(c, 13.6, 1.8, -15, 1.3, 8);
    pine(c, 16.8, 1.6, -16, 1.0, 12);
    boat(c, -9, -30, 0.3, '#1968b3', 0.8, 1);
    ridge(c, -120, 190, 16, -3, '#2f7a5c', 71, 0.32, { x: 90, peak: 0.5, at: 0.3 });
    ridge(c, -175, 300, 14, -5, '#4d85a0', 19, 0.6, { x: -110 });
    c.env.ground = '#cdb584';
    return finish(c);
  }

  /* ================= 温泉街の湖畔 ================= */
  function onsen(time, weather) {
    var c = begin('onsen', time, weather, [
      { sky: ['#3579bd', '#98c7e6', '#eef0e8'] },
      { sky: ['#2f3f7c', '#a8628c', '#ffae7e'], fog: '#c58a8c' }
    ]);
    ground(c, 'stone', 90, 23, 0, 0, 5, 3.4);
    K.box(90, 0.6, 0.35, K.surface('ishigaki', 30, 0.3, '#c9c0ae', 0.95), 0, -0.32, -6.65, c.root);
    water(c, 420, 90, 0, -0.55, -51, '#2a6a78');
    // 柵と柳のかわりの松
    var verm = K.std('#cf3b25', 0.5);
    for (var x = -7.5; x <= 7.5; x += 1.5) {
      K.box(0.12, 0.62, 0.12, verm, x, 0.31, -6.3, c.root);
      K.mesh(new T.SphereGeometry(0.09, 10, 8), K.std('#c9a23a', 0.35, 0.7), x, 0.68, -6.3, c.root);
    }
    [0.5, 0.28].forEach(function (y) { K.box(15.1, 0.07, 0.07, verm, 0, y, -6.3, c.root); });
    // 朱塗りの太鼓橋
    var bx0 = -2.6, bx1 = 7.8, bz = -13.5, span = bx1 - bx0;
    var arch = function (x) { return -0.4 + Math.sin(PI * (x - bx0) / span) * 1.55; };
    for (var i = 0; i < 26; i++) {
      var xa = bx0 + span * (i + 0.5) / 26;
      var slope = Math.atan(Math.cos(PI * (xa - bx0) / span) * PI / span * 1.55);
      var deck = K.box(span / 26 + 0.04, 0.2, 1.5, verm, xa, arch(xa), bz, c.root);
      deck.rotation.z = slope;
    }
    [-0.7, 0.7].forEach(function (dz) {
      var pts = [];
      for (var i = 0; i <= 20; i++) { var x = bx0 + span * i / 20; pts.push(new T.Vector3(x, arch(x) + 0.78, bz + dz)); }
      K.mesh(new T.TubeGeometry(new T.CatmullRomCurve3(pts), 50, 0.07, 6), verm, 0, 0, 0, c.root);
      for (var k = 0; k <= 9; k++) {
        var x = bx0 + span * k / 9;
        K.box(0.13, 0.95, 0.13, verm, x, arch(x) + 0.45, bz + dz, c.root);
        K.mesh(new T.SphereGeometry(0.1, 10, 8), K.std('#c9a23a', 0.35, 0.7), x, arch(x) + 0.98, bz + dz, c.root);
      }
    });
    [0.25, 0.75].forEach(function (u) { K.cyl(0.2, 0.2, 2, 12, K.std('#8f2a1c', 0.7), bx0 + span * u, arch(bx0 + span * u) - 1.1, bz, c.root); });
    // 旅館
    var inn = house(c, { x: -8.6, z: -9.3, w: 5.4, h: 4.9, d: 3.2, wall: '#6d4a32', roof: '#2e3440', seed: 12, floors: 3, cols: 5, shoji: true, door: true, frame: '#3a2618', ry: 0.34, eave: 0.36 });
    K.box(5.7, 0.08, 0.7, kawara('#2e3440', 7), 0, 3.3, 1.9, inn).rotation.x = 0.28;
    K.mesh(new T.PlaneGeometry(1.9, 0.82), cloth('湯', 1.9, 0.82, '#1f3b73', '#ffffff', 3), 0.4, 1.3, 2.2, inn);
    var inn2 = house(c, { x: 10.6, z: -11, w: 5.6, h: 3.6, d: 3.2, wall: '#e3d7bd', roof: '#38404c', seed: 27, floors: 2, cols: 5, shoji: true, frame: '#4a3020', ry: -0.34, eave: 0.52 });
    K.mesh(new T.PlaneGeometry(0.7, 1.9), cloth('温泉宿', 0.7, 1.9, '#a32a22', '#fff6e4', 0, true), -2.0, 1.9, 1.86, inn2);
    // 提灯の列と灯籠
    [[-5.6, -6.1], [5.6, -6.1]].forEach(function (p) { K.cyl(0.08, 0.1, 3.3, 9, K.std('#3d2b1e', 0.9), p[0], 1.65, p[1], c.root); });
    var cord = new T.QuadraticBezierCurve3(new T.Vector3(-5.6, 3.2, -6.1), new T.Vector3(0, 2.3, -6.1), new T.Vector3(5.6, 3.2, -6.1));
    K.mesh(new T.TubeGeometry(cord, 30, 0.015, 4), K.std('#1c1a1a', 0.8), 0, 0, 0, c.root);
    for (i = 1; i < 10; i++) { var p = cord.getPoint(i / 10); paperLantern(c, p.x, p.y - 0.32, p.z, i % 2 ? '#e0402c' : '#f2e3c0'); }
    var stone = K.std('#9a958a', 0.98);
    [[-4.3, -5.2], [4.4, -5.2]].forEach(function (p) {
      K.cyl(0.26, 0.34, 0.18, 8, stone, p[0], 0.09, p[1], c.root);
      K.cyl(0.11, 0.14, 0.7, 8, stone, p[0], 0.52, p[1], c.root);
      K.box(0.5, 0.1, 0.5, stone, p[0], 0.92, p[1], c.root);
      K.box(0.28, 0.28, 0.28, K.std('#ffdf9a', 0.5, 0, { emissive: '#ffb648', emissiveIntensity: 0.25 + c.L.lit }), p[0], 1.11, p[1], c.root);
      K.mesh(new T.ConeGeometry(0.46, 0.34, 6), stone, p[0], 1.42, p[1], c.root);
    });
    pine(c, -5.2, 0, -8.2, 1.15, 3);
    pine(c, 7.6, 0, -7.9, 1.0, 21);
    steam(c, -6.5, 0.4, -7.6, 9, 2);
    steam(c, 1, -0.4, -9.5, 8, 9);
    steam(c, 8, 0.6, -8.5, 6, 2);
    // 向こう岸
    ground(c, 'grass', 200, 16, 0, -0.1, -52, 5, '#9bb07a');
    var r = K.rnd(33);
    for (i = 0; i < 16; i++) {
      house(c, { x: -26 + i * 3.4 + r() * 1.5, z: -48 - r() * 5, w: 2.4 + r() * 1.6, h: 1.8 + r() * 1.6, d: 2.4, wall: ['#d9ccb0', '#8a6248', '#e8e4d8'][i % 3], roof: '#333b47', seed: 40 + i % 4, floors: 2, cols: 4, shoji: true, frame: '#4a3020', rise: 0.8 });
    }
    for (i = 0; i < 40; i++) cedar(c, -40 + r() * 80, -0.3, -55 - r() * 6, 1.6 + r() * 1.3, '#234a38', true);
    ridge(c, -72, 220, 17, -3, '#2f5546', 9, 0.2);
    ridge(c, -118, 340, 32, -4, '#46607c', 52, 0.46, { peak: 0.4, at: 0.42 });
    c.env.ground = '#7d7468';
    return finish(c);
  }

  /* ================= 岬 (全周) ================= */
  function cape(time, weather) {
    var c = begin('cape', time, weather);
    ground(c, 'asphalt', 120, 9, 0, 0, 0.5, 5, '#b4b7bd');
    var white = paint('#f4f4f0');
    flat(c, 120, 0.14, white, 0, 0.006, -3.55);
    for (var x = -40; x < 40; x += 4) flat(c, 2, 0.13, paint('#f0b400'), x, 0.006, 2.3);
    ground(c, 'grass', 120, 16, 0, -0.02, 13, 4);
    ground(c, 'grass', 120, 4.6, 0, -0.02, -6.3, 4);
    K.box(120, 12, 0.6, K.surface('ishigaki', 36, 3.5, '#b8a98e', 0.98), 0, -6.05, -8.6, c.root);
    var fence = K.std('#f2f2ee', 0.6);
    for (x = -10; x <= 10; x += 1.4) K.box(0.11, 0.75, 0.11, fence, x, 0.37, -7.8, c.root);
    [0.68, 0.4].forEach(function (y) { K.box(20.2, 0.09, 0.07, fence, 0, y, -7.8, c.root); });
    water(c, 500, 240, 0, -11, -128, '#146f96');
    // 灯台の岬
    var r = K.rnd(70), i;
    for (i = 0; i < 16; i++) rock(c, 5 + r() * 9, -10 + r() * 5, -22 - r() * 5, 2.5 + r() * 2.5, 2 + r() * 3, 2.5, i % 2 ? '#8d806a' : '#a3967c', i + 1);
    K.cyl(4.6, 6, 8, 20, K.std('#8d806a', 0.98), 8, -5.4, -23, c.root);
    K.cyl(4.5, 4.6, 0.5, 20, K.std('#6f9247', 0.95), 8, -1.2, -23, c.root);
    K.cyl(0.66, 1.0, 5.2, 22, K.std('#f7f5ef', 0.55), 7, 1.6, -22, c.root);
    K.cyl(0.9, 0.9, 0.2, 22, K.std('#2a2e34', 0.5, 0.4), 7, 4.3, -22, c.root);
    K.cyl(0.48, 0.48, 0.75, 16, K.std('#ffefb4', 0.2, 0, { emissive: '#ffdc74', emissiveIntensity: 0.25 + c.L.lit }), 7, 4.77, -22, c.root);
    K.mesh(new T.ConeGeometry(0.72, 0.66, 18), K.std('#c0352b', 0.45), 7, 5.47, -22, c.root);
    K.box(0.5, 0.9, 0.06, K.std('#37485a', 0.4), 7, -0.5, -21.02, c.root);
    for (i = 0; i < 5; i++) pine(c, 9.5 + r() * 2.5, -1.1, -21 - r() * 4, 0.9, i + 30);
    pine(c, -7.4, 0, -6.8, 1.2, 40);
    pine(c, -9.6, 0, -6.2, 0.9, 41);
    for (i = 0; i < 40; i++) rock(c, -30 + r() * 60, -10.9, -11 - r() * 5, 0.7 + r(), 0.6 + r() * 0.8, 0.8, '#7f7463', i + 80);
    utilityPoles(c, [-16, -5.5, 14], -5.2, 6.6);
    boat(c, -10, -34, -0.2, '#d63a2f', 1.1, 3);
    ridge(c, -125, 150, 13, -13, '#2f6a5a', 14, 0.34, { x: -38, peak: 1.3, at: 0.55 });
    ridge(c, -175, 460, 12, -15, '#57809c', 88, 0.64);
    c.env.ground = '#7a8264';
    return finish(c);
  }

  /* メニュー用の舞台照明: 真上の主光、後ろからの冷たい縁取り、白く飛ぶ灯り。車や建物の形は変えない */
  function glow(c, x, y, z, size, color, alpha) {
    var tex = K.cached('glow' + color, function () {
      return K.tex(128, 128, function (g) {
        var r = g.createRadialGradient(64, 64, 0, 64, 64, 64);
        r.addColorStop(0, '#ffffff'); r.addColorStop(0.16, '#ffffff'); r.addColorStop(0.34, color); r.addColorStop(1, 'rgba(0,0,0,0)');
        g.fillStyle = r; g.fillRect(0, 0, 128, 128);
      });
    });
    var s = new T.Sprite(new T.SpriteMaterial({ map: tex, transparent: true, opacity: alpha === undefined ? 1 : alpha,
      blending: T.AdditiveBlending, depthWrite: false, fog: false }));
    s.position.set(x, y, z);
    s.scale.set(size, size, 1);
    c.root.add(s);
  }
  function stageLight(c) {
    function spot(color, power, x, y, z, angle) {
      var l = new T.SpotLight(color, power, 26, angle, 0.6, 1.4);
      l.position.set(x, y, z);
      l.target.position.set(0, 0.2, 0);
      c.scene.add(l, l.target);
    }
    spot('#fff0d8', 210, 1.6, 6.2, 3.8, 0.52);
    spot('#63a8ff', 150, -6.0, 3.0, -3.6, 0.6);
    spot('#ff9a4a', 90, 6.4, 2.4, -2.2, 0.6);
    [-3.4, 3.4].forEach(function (x) { glow(c, x, 3.6, -2.5, 2.4, 'rgba(255,196,110,.75)'); });
    [[-2.45, 3.18], [-0.6, 3.18], [1.3, 3.18], [3.2, 3.18], [5.05, 3.18]].forEach(function (p) {
      K.box(0.7, 0.05, 0.05, K.basic('#eaf6ff'), p[0], p[1], -5.98, c.root);
      glow(c, p[0], p[1], -5.9, 1.5, 'rgba(120,180,255,.5)', 0.9);
    });
  }

  /* ================= ガレージ ================= */
  function garage(time, weather) {
    var c = begin('garage', time, weather, [
      { hemiSky: '#fff4e2', hemiGround: '#6d6154', hemiI: 1.0, sunI: 1.9, dir: [3, 8, 6], fog: '#dfe8ee' },
      null,
      // 夜 = メニューの舞台照明。周りは沈め、回転台の上だけを強く照らす
      { sky: ['#02040a', '#08101f', '#16223a'], fog: '#0a0f1c', sunI: 0.22, hemiSky: '#55648c', hemiGround: '#1b1410', hemiI: 0.34 }
    ]);
    c.scene.fog.near = 60;
    c.scene.fog.far = 300;
    ground(c, 'concrete', 40, 24, 0, -0.14, 4, 3.4, '#b9ab97');
    var yellow = paint('#eab308');
    [-4.3, 4.3].forEach(function (x) { flat(c, 0.13, 7, yellow, x, -0.13, 0.4); });
    flat(c, 8.7, 0.13, yellow, 0, -0.13, -3.1);
    // 奥の壁と、開いたシャッター (外は港)
    var wall = K.surface('corrugated', 3.4, 1.4, '#c9bfae', 0.75);
    K.box(10, 6, 0.3, wall, -8, 2.86, -6.4, c.root);
    K.box(10, 6, 0.3, wall, 9.6, 2.86, -6.4, c.root);
    K.box(7.6, 2.2, 0.3, wall, 1.3, 4.9, -6.4, c.root);
    K.box(7.8, 0.6, 0.5, K.surface('corrugated', 2.4, 0.2, '#5c7d86', 0.6), 1.3, 3.55, -6.2, c.root);
    var frame = K.std('#3b4046', 0.6, 0.4);
    [-2.55, 5.15].forEach(function (x) { K.box(0.22, 4, 0.4, frame, x, 1.86, -6.3, c.root); });
    ground(c, 'concrete', 30, 6, 1, -0.15, -9.4, 3.4);
    water(c, 300, 160, 0, -0.8, -92, '#1c86a0');
    boat(c, 1.6, -15.5, 0.15, '#d63a2f', 0.9, 0);
    K.cyl(0.45, 0.66, 3.2, 16, K.std('#f6f4ee', 0.6), -0.8, 0.9, -34, c.root);
    K.mesh(new T.ConeGeometry(0.52, 0.55, 16), K.std('#c0352b', 0.5), -0.8, 2.76, -34, c.root);
    ridge(c, -90, 240, 9, -2, '#356a62', 5, 0.3);
    // 天井の梁と照明
    var beam = K.std('#4a4f55', 0.6, 0.5);
    [-5.6, -2.6].forEach(function (z) { K.box(24, 0.2, 0.2, beam, 0, 4.6, z, c.root); });
    [-3.4, 3.4].forEach(function (x) {
      K.cyl(0.015, 0.015, 0.7, 6, beam, x, 4.2, -2.6, c.root);
      K.mesh(new T.CylinderGeometry(0.14, 0.42, 0.28, 18, 1, true), K.std('#2f6b73', 0.4, 0.3, { side: T.DoubleSide }), x, 3.75, -2.6, c.root);
      K.mesh(new T.SphereGeometry(0.14, 12, 10), K.basic('#fff3cc'), x, 3.66, -2.6, c.root).castShadow = false;
      var lamp = new T.PointLight('#ffd9a0', 14, 12);
      lamp.position.set(x, 3.4, -2.4);
      c.scene.add(lamp);
    });
    // 工具棚
    var drawers = K.cached('drawers', function () {
      var t = K.tex(256, 256, function (g) {
        g.fillStyle = '#c8342a'; g.fillRect(0, 0, 256, 256);
        for (var y = 8; y < 250; y += 41) {
          g.fillStyle = '#9d241d'; g.fillRect(8, y + 33, 240, 4);
          g.fillStyle = '#dfe3e6'; g.fillRect(40, y + 10, 176, 9);
        }
      });
      return new T.MeshStandardMaterial({ map: t, roughness: 0.35, metalness: 0.2 });
    });
    K.box(1.7, 1.25, 0.7, K.std('#b52d24', 0.4, 0.2), -4.3, 0.62, -5.4, c.root);
    K.box(1.62, 1.16, 0.04, drawers, -4.3, 0.62, -5.03, c.root);
    K.box(1.8, 0.07, 0.76, K.std('#2b2e33', 0.6), -4.3, 1.29, -5.4, c.root);
    // 作業台と壁の工具
    var peg = K.cached('pegboard', function () {
      var t = K.tex(512, 256, function (g) {
        g.fillStyle = '#39414c'; g.fillRect(0, 0, 512, 256);
        g.fillStyle = 'rgba(0,0,0,.5)';
        for (var y = 14; y < 256; y += 22) for (var x = 14; x < 512; x += 22) g.fillRect(x, y, 4, 4);
        g.strokeStyle = g.fillStyle = '#aab3be'; g.lineCap = 'round';
        for (var i = 0; i < 7; i++) {
          var wx = 40 + i * 40, len = 150 - i * 12;
          g.lineWidth = 11; g.beginPath(); g.moveTo(wx, 46); g.lineTo(wx, 46 + len); g.stroke();
          g.lineWidth = 8; g.beginPath(); g.arc(wx, 38, 14, 0.6, 2.55, true); g.stroke();
        }
        g.fillStyle = '#2f6b73'; g.fillRect(350, 40, 40, 120);
        g.fillStyle = '#c8342a'; g.fillRect(420, 40, 60, 44); g.fillRect(444, 80, 14, 110);
      });
      return new T.MeshStandardMaterial({ map: t, roughness: 0.85 });
    });
    K.box(2.6, 1.3, 0.06, peg, 7.2, 2.1, -6.2, c.root);
    K.box(2.8, 0.1, 0.8, K.surface('planks', 2, 0.6, '#ffffff', 0.7), 7.2, 0.92, -5.75, c.root);
    [6, 8.4].forEach(function (x) { K.box(0.1, 0.9, 0.7, frame, x, 0.45, -5.75, c.root); });
    K.box(0.4, 0.22, 0.26, K.std('#2f6b73', 0.4, 0.5), 6.5, 1.08, -5.6, c.root);
    // タイヤの山、ドラム缶
    var rubber = K.std('#1f2226', 0.92);
    [[-3.45, -5.2, 3], [-6.0, -4.6, 4]].forEach(function (s) {
      for (var i = 0; i < s[2]; i++) K.mesh(new T.TorusGeometry(0.3, 0.14, 12, 26), rubber, s[0], 0.05 + i * 0.26, s[1], c.root).rotation.x = PI / 2;
    });
    [[5.8, -4.2, '#2868b0'], [6.55, -4.5, '#e2a21c']].forEach(function (d) {
      K.cyl(0.36, 0.36, 1.0, 22, K.std(d[2], 0.4, 0.35), d[0], 0.37, d[1], c.root);
      [0.14, 0.62].forEach(function (y) { K.mesh(new T.TorusGeometry(0.365, 0.022, 6, 28), K.std(d[2], 0.4, 0.35), d[0], y, d[1], c.root).rotation.x = PI / 2; });
    });
    // 島の地図
    var map = K.cached('islandMap', function () {
      var t = K.tex(384, 288, function (g) {
        g.fillStyle = '#9fd2dc'; g.fillRect(0, 0, 384, 288);
        g.fillStyle = '#e8ddb4';
        g.beginPath(); g.moveTo(60, 150); g.bezierCurveTo(50, 60, 170, 70, 210, 46); g.bezierCurveTo(300, 40, 350, 130, 316, 190); g.bezierCurveTo(280, 262, 170, 214, 130, 244); g.bezierCurveTo(80, 250, 66, 200, 60, 150); g.fill();
        g.fillStyle = '#8fb06a'; g.beginPath(); g.ellipse(190, 130, 62, 44, 0.3, 0, 7); g.fill();
        g.strokeStyle = '#d3402c'; g.lineWidth = 6; g.setLineDash([14, 8]);
        g.beginPath(); g.ellipse(194, 146, 104, 72, 0.1, 0, 7); g.stroke();
        g.setLineDash([]);
        g.fillStyle = '#17191d'; g.font = '900 34px "Noto Sans JP", "Noto Sans CJK JP", sans-serif';
        g.fillText('カザワケン島', 14, 40);
      });
      return new T.MeshStandardMaterial({ map: t, roughness: 0.8 });
    });
    K.box(1.9, 1.42, 0.05, map, -4.2, 2.45, -6.2, c.root);
    // 回転台
    var skirt = K.std('#23262c', 0.38, 0.75);
    var table = new T.Group();
    K.mesh(new T.CylinderGeometry(2.85, 2.95, 0.13, 64, 1, true), skirt, 0, -0.07, 0, table);
    K.mesh(new T.TorusGeometry(2.86, 0.014, 6, 96), K.basic(time === 2 ? '#ffb45a' : '#c9ced6'), 0, -0.004, 0, table).rotation.x = PI / 2;
    var steelTop = K.std('#8c929a', 0.42, 0.55);
    flat(c, 0, 0, steelTop, 0, 0, 0, table).geometry = new T.CircleGeometry(2.85, 64).rotateX(-PI / 2);
    for (var i = 0; i < 12; i++) {
      var line = K.box(2.6, 0.004, 0.02, K.std('#6f757d', 0.5, 0.5), 0, 0.003, 0, table);
      line.rotation.y = i / 12 * PI;
      line.scale.x = 2.1;
    }
    c.scene.add(table);
    c.turntable = table;
    c.scene.remove(c.holder);
    table.add(c.holder);
    c.cam = { pos: [0, 2.2, 10], look: [0, 0.72, 0], fov: 30 };
    c.env = { sky: ['#f2ead8', '#e6dcc8', '#cfc2aa'], ground: '#8d7f6a' };
    if (time === 2) stageLight(c);
    return finish(c);
  }

  P.list = { port: port, pass: pass, highway: highway, beach: beach, onsen: onsen, cape: cape, garage: garage };
  /** time 0昼 1夕 2夜、weather 0晴 1雨 2雪 */
  P.build = function (name, time, weather) {
    return P.list[name](time || 0, weather || 0);
  };
})();
