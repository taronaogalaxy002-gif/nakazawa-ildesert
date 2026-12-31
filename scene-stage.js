/*
 * 3D の舞台: 場面の切り替え、車の配置、カメラ、画質、カード用の車の絵
 * vendor-three.js, scene-kit.js, scene-car.js, scene-places.js の後に読み込む
 */
(function () {
  'use strict';
  var T = window.THREE, ILDES = window.ILDES, K = ILDES.kit;
  var W = 852, H = 393, PI = Math.PI;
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

  function createStage(canvas) {
    var renderer = new T.WebGLRenderer({ canvas: canvas, antialias: true, powerPreference: 'high-performance' });
    renderer.ildesId = 'stage';
    renderer.toneMapping = T.NeutralToneMapping;
    renderer.shadowMap.enabled = true;
    renderer.shadowMap.type = T.PCFShadowMap;
    renderer.setSize(W, H, false);

    var camera = new T.PerspectiveCamera(30, W / H, 0.3, 900);
    var scenes = {}, order = [];
    var current = null, spec = null, cars = [], quality = 'high', cssScale = 1;
    var clock = 0, spin = 0, spinVel = 0, shown = '';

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
     * o = { place, time, weather, cars:[{spec,color,wheel,aura}], view:{cx,cy}, dist }
     * view は車を置きたい画面上の位置 (852x393 基準)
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
      camera.fov = current.cam.fov;
      camera.setViewOffset(W, H, W / 2 - view.cx, H / 2 - view.cy, W, H);
      applyQuality(current);
    }

    function update(dt, lean, reduced) {
      if (!current) return;
      clock += dt;
      lean = lean || { x: 0, y: 0 };
      current.anim.forEach(function (f) { f(clock, dt); });
      var cam = current.cam, look = cam.look;
      var dist = spec.dist || cam.pos[2];
      var k = dist / cam.pos[2];
      var sway = reduced ? 0 : 0.9;
      camera.position.set(
        cam.pos[0] + (current.turntable ? 0 : lean.x * sway),
        look[1] + (cam.pos[1] - look[1]) * k + lean.y * (reduced ? 0 : 0.3),
        dist);
      camera.lookAt(look[0], look[1], look[2]);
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
    car.rotation.y = o.ry === undefined ? -0.62 : o.ry;
    shot.scene.add(car);
    shot.renderer.setSize(w, h, false);
    shot.camera.aspect = w / h;
    var len = car.userData.length;
    var d = len * (o.zoom || 1.72) * Math.max(1, 1.8 / (w / h));
    shot.camera.position.set(0, d * 0.2 + 0.4, d);
    shot.camera.lookAt(0, car.userData.height * 0.45, 0);
    shot.camera.updateProjectionMatrix();
    shot.renderer.render(shot.scene, shot.camera);
    var url = shot.renderer.domElement.toDataURL('image/png');
    shot.scene.remove(car);
    return url;
  }

  ILDES.scene3d = { createStage: createStage, carImage: carImage };
})();
