/*
 * 3D の舞台: 場面の切り替え、車の配置、カメラ、画質、カード用の車の絵
 * vendor-three.js, scene-kit.js, scene-car.js, scene-places.js の後に読み込む
 */
(function () {
  'use strict';
  var T = window.THREE, ILDES = window.ILDES, K = ILDES.kit;
  var PI = Math.PI;
  var QUALITY = {
    high: { dpr: 2, shadow: 2048, particles: 1 },
    mid: { dpr: 1.5, shadow: 1024, particles: 0.6 },
    low: { dpr: 1, shadow: 0, particles: 0.3 }
  };
  /* 台数ごとの並べ方 [x, z, 向き] */
  var ARRANGE = {
    1: [[0, 0, -0.62]],
    2: [[-2.7, 0.3, -0.72], [2.9, -1.3, -0.5]],
    3: [[-4.1, -0.7, -0.75], [0, 0.4, -0.65], [4.1, -0.7, -0.55]],
    4: [[-5.7, -0.4, -0.95], [-1.9, 0.2, -0.95], [1.9, 0.2, -0.95], [5.7, -0.4, -0.95]]
  };
  var MAX_SCENES = 4;

  /* ---------------- 車の外形を画面の座標へ ---------------- */
  /** 車の形に沿った代表点。round = 回転台で全方向に回る時は円にする */
  function outline(car, round) {
    var u = car.userData, l = u.length / 2, w = u.width / 2, h = u.height, pts = [];
    if (round) {
      var r = Math.hypot(l, w);
      for (var i = 0; i < 24; i++) {
        var c = Math.cos(i / 24 * PI * 2), s = Math.sin(i / 24 * PI * 2);
        pts.push([c * r * 0.97, 0.05, s * r * 0.97], [c * r * 0.97, h * 0.55, s * r * 0.97], [c * r * 0.55, h, s * r * 0.55]);
      }
    } else {
      [-1, 1].forEach(function (a) {
        [-1, 1].forEach(function (b) {
          pts.push([a * l * 0.94, 0.02, b * w], [a * l, h * 0.55, b * w * 0.95], [a * l * 0.5, h, b * w * 0.8]);
        });
      });
    }
    return pts;
  }
  var tmp = new T.Vector3();
  /** 画面 (w x h) の中で車が占める四角 */
  function rectOf(cars, camera, w, h, round) {
    var r = { x0: 1e9, y0: 1e9, x1: -1e9, y1: -1e9 };
    cars.forEach(function (car) {
      outline(car, round).forEach(function (p) {
        tmp.set(p[0], p[1], p[2]);
        if (round) tmp.add(car.position);
        else { car.updateWorldMatrix(true, false); tmp.applyMatrix4(car.matrixWorld); }
        tmp.project(camera);
        var x = (tmp.x + 1) / 2 * w, y = (1 - tmp.y) / 2 * h;
        r.x0 = Math.min(r.x0, x); r.x1 = Math.max(r.x1, x);
        r.y0 = Math.min(r.y0, y); r.y1 = Math.max(r.y1, y);
      });
    });
    return r;
  }

  function createStage(canvas) {
    var W = 852, H = 393, OX = 0, OY = 0;     // 描く大きさと、その中の舞台の左上
    var renderer = new T.WebGLRenderer({ canvas: canvas, antialias: true, powerPreference: 'high-performance' });
    renderer.ildesId = 'stage';
    renderer.toneMapping = T.NeutralToneMapping;
    renderer.shadowMap.enabled = true;
    renderer.shadowMap.type = T.PCFShadowMap;
    renderer.setSize(W, H, false);

    var camera = new T.PerspectiveCamera(30, W / H, 0.3, 900);
    var scenes = {}, order = [];
    var current = null, spec = null, cars = [], quality = 'high', cssScale = 1;
    var clock = 0, spin = 0, spinVel = 0, shown = '', fitDist = 0;
    function applyQuality(c) {
      var q = QUALITY[quality];
      c.sun.castShadow = q.shadow > 0;
      if (q.shadow && c.sun.shadow.mapSize.x !== q.shadow) {
        c.sun.shadow.mapSize.set(q.shadow, q.shadow);
        if (c.sun.shadow.map) { c.sun.shadow.map.dispose(); c.sun.shadow.map = null; }
      }
      if (c.particles) c.particles.geometry.setDrawRange(0, Math.floor(c.particles.count * q.particles / 2) * 2);
    }

    function resize(scale) {
      cssScale = scale || cssScale;
      renderer.setPixelRatio(Math.min((window.devicePixelRatio || 1) * cssScale, QUALITY[quality].dpr));
      renderer.setSize(W, H, false);
    }

    /** 描く大きさ (舞台の単位) と、その中の舞台の左上の位置を変える */
    function setView(width, height, ox, oy) {
      OX = ox || 0;
      OY = oy || 0;
      if (width === W && height === H) return;
      W = width;
      H = height;
      camera.aspect = W / H;
      camera.updateProjectionMatrix();
      renderer.setSize(W, H, false);
      if (spec) show(spec);
    }

    function placeCamera(dist, lean, reduced) {
      var cam = (spec && spec.cam) || current.cam, look = cam.look;
      var k = dist / cam.pos[2];
      var sway = reduced ? 0 : 0.9;
      camera.position.set(
        cam.pos[0] + (current.turntable ? 0 : lean.x * sway),
        look[1] + (cam.pos[1] - look[1]) * k + lean.y * (reduced ? 0 : 0.3),
        dist);
      camera.lookAt(look[0], look[1], look[2]);
    }

    /** 車が枠 box の中にぴったり収まるように、距離と画面内の位置を決める */
    function frameCars(box, base) {
      var bw = (box.x1 - box.x0) * 0.96, bh = (box.y1 - box.y0) * 0.96, dist = base, r;
      var round = !!current.turntable;
      camera.clearViewOffset();
      for (var i = 0; i < 5; i++) {
        placeCamera(dist, { x: 0, y: 0 });
        camera.updateMatrixWorld();
        r = rectOf(cars, camera, W, H, round);
        var s = Math.max((r.x1 - r.x0) / bw, (r.y1 - r.y0) / bh);
        dist = Math.max(base * 0.62, Math.min(base * 2.6, dist * s));
      }
      placeCamera(dist, { x: 0, y: 0 });
      camera.updateMatrixWorld();
      r = rectOf(cars, camera, W, H, round);
      camera.setViewOffset(W, H, (r.x0 + r.x1) / 2 - (box.x0 + box.x1) / 2, (r.y0 + r.y1) / 2 - (box.y0 + box.y1) / 2, W, H);
      return dist;
    }

    function sceneFor(name, time, weather) {
      var key = name + time + weather;
      if (!scenes[key]) {
        var c = ILDES.places.build(name, time, weather);
        c.scene.environment = K.environment(renderer, c.env.sky, c.env.ground, c.time === 2 ? 0.55 : 0.9);
        scenes[key] = c;
      }
      order = order.filter(function (k) { return k !== key; });
      order.push(key);
      while (order.length > MAX_SCENES) {
        var old = order.shift();
        K.disposeGeometry(scenes[old].root);
        if (scenes[old].sun.shadow.map) scenes[old].sun.shadow.map.dispose();
        delete scenes[old];
      }
      return scenes[key];
    }

    /**
     * o = { place, time, weather, cars:[{spec,color,wheel,aura}], box:{x0,y0,x1,y1}, view:{cx,cy}, dist }
     * box は車を収める枠 (描く大きさの中の座標)。box が無ければ view の位置に置く
     */
    function show(o) {
      spec = o;
      var key = JSON.stringify([o.place, o.time, o.weather, o.cars.map(function (c) { return [c.spec.id, c.color, c.wheel, c.aura]; })]);
      var next = sceneFor(o.place, o.time || 0, o.weather || 0);
      if (next !== current || key !== shown) {
        if (current && current !== next) spin = 0;
        current = next;
        shown = key;
        while (current.holder.children.length) current.holder.remove(current.holder.children[0]);
        var layout = ARRANGE[Math.min(4, o.cars.length)];
        cars = o.cars.slice(0, 4).map(function (c, i) {
          var car = ILDES.buildCar(c.spec, c.color, { wheelColor: c.wheel, aura: c.aura });
          car.position.set(layout[i][0], 0, layout[i][1]);
          car.userData.baseRy = o.place === 'garage' && o.cars.length === 1 ? -0.7 : layout[i][2];
          car.rotation.y = car.userData.baseRy;
          current.holder.add(car);
          return car;
        });
      }
      var view = o.view || { cx: W / 2, cy: H / 2 };
      camera.fov = (o.cam || current.cam).fov;
      camera.aspect = W / H;
      fitDist = 0;
      if (o.box && cars.length) {
        current.scene.updateMatrixWorld(true);
        fitDist = frameCars(o.box, o.dist || current.cam.pos[2]);
      } else camera.setViewOffset(W, H, W / 2 - view.cx, H / 2 - view.cy, W, H);
      applyQuality(current);
    }

    function update(dt, lean, reduced) {
      if (!current) return;
      clock += dt;
      lean = lean || { x: 0, y: 0 };
      current.anim.forEach(function (f) { f(clock, dt); });
      placeCamera(fitDist || spec.dist || current.cam.pos[2], lean, reduced);
      spin += spinVel * dt;
      spinVel *= Math.exp(-dt * 4);
      if (current.turntable) {
        if (!reduced && !spec.still) spin += dt * 0.2;
        current.turntable.rotation.y = spin + lean.x * PI / 15;
      } else {
        cars.forEach(function (car) { car.rotation.y = car.userData.baseRy + spin + (reduced ? 0 : lean.x * 0.14); });
      }
    }

    return {
      show: show,
      update: update,
      resize: resize,
      setView: setView,
      /** 今の車が画面で占める四角 (確認用) */
      carRect: function () {
        if (!current || !cars.length) return null;
        current.scene.updateMatrixWorld(true);
        camera.updateMatrixWorld();
        var r = rectOf(cars, camera, W, H, false);
        return { x0: r.x0 - OX, y0: r.y0 - OY, x1: r.x1 - OX, y1: r.y1 - OY };
      },
      render: function () { if (current) renderer.render(current.scene, camera); },
      drag: function (dx) { spin += dx * 0.011; spinVel = dx * 0.25; },
      setQuality: function (q) {
        quality = QUALITY[q] ? q : 'high';
        renderer.shadowMap.enabled = QUALITY[quality].shadow > 0;
        if (current) applyQuality(current);
        resize();
      },
      stats: function () { return { calls: renderer.info.render.calls, triangles: renderer.info.render.triangles }; },
      pixelRatio: function () { return renderer.getPixelRatio(); }
    };
  }

  /* ---------------- カードや代わりの表示に使う車の絵 (背景は透明) ---------------- */
  var shot = null;
  function carImage(spec, color, o) {
    o = o || {};
    var w = o.width || 560, h = o.height || 300;
    if (!shot) {
      shot = {};
      shot.renderer = new T.WebGLRenderer({ antialias: true, alpha: true, preserveDrawingBuffer: true });
      shot.renderer.ildesId = 'shot';
      shot.renderer.toneMapping = T.NeutralToneMapping;
      shot.scene = new T.Scene();
      shot.scene.environment = K.environment(shot.renderer, ['#5b93cc', '#c2dcef', '#f2f4f2'], '#8a8478', 0.9);
      shot.scene.add(new T.HemisphereLight('#e2efff', '#8a7f6e', 1.0));
      var sun = new T.DirectionalLight('#fff2dc', 2.2);
      sun.position.set(3, 7, 6);
      shot.scene.add(sun);
      shot.camera = new T.PerspectiveCamera(20, w / h, 0.1, 100);
    }
    var car = ILDES.buildCar(spec, color, { wheelColor: o.wheel });
    // side: カード用。横に近い向きと低い目線で、形と色を大きく見せる
    car.rotation.y = o.ry === undefined ? (o.side ? -0.3 : -0.62) : o.ry;
    shot.scene.add(car);
    shot.renderer.setSize(w, h, false);
    shot.camera.aspect = w / h;
    var len = car.userData.length;
    var d = len * (o.zoom || 1.72) * Math.max(1, 1.8 / (w / h));
    if (o.side) d = Math.max(len * 1.62, car.userData.height * 4.5) * Math.max(1, 1.8 / (w / h));
    var aim = function () {
      shot.camera.position.set(0, o.side ? d * 0.08 + 0.55 : d * 0.2 + 0.4, d);
      shot.camera.lookAt(0, car.userData.height * (o.side ? 0.5 : 0.45), 0);
      shot.camera.updateProjectionMatrix();
      shot.camera.updateMatrixWorld();
    };
    shot.camera.clearViewOffset();
    aim();
    if (o.fit) {        // 絵いっぱいに車を収める
      var r;
      for (var i = 0; i < 4; i++) {
        r = rectOf([car], shot.camera, w, h, false);
        d *= Math.max((r.x1 - r.x0) / (w * 0.98), (r.y1 - r.y0) / (h * 0.94));
        aim();
      }
      r = rectOf([car], shot.camera, w, h, false);
      shot.camera.setViewOffset(w, h, (r.x0 + r.x1) / 2 - w / 2, (r.y0 + r.y1) / 2 - h / 2, w, h);
    }
    shot.renderer.render(shot.scene, shot.camera);
    var url = shot.renderer.domElement.toDataURL('image/png');
    shot.scene.remove(car);
    return url;
  }

  ILDES.scene3d = { createStage: createStage, carImage: carImage };
})();
