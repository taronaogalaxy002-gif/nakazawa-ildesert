/*
 * 3D の共通部品: 乱数、手描きテクスチャ、材質、メッシュの結合、空、水面の波
 * vendor-three.js (グローバル THREE) の後に読み込む
 */
(function () {
  'use strict';
  var T = window.THREE;
  var ILDES = window.ILDES || (window.ILDES = {});
  var K = ILDES.kit = {};

  K.rnd = function (seed) {
    seed = (seed % 2147483647) || 1;
    return function () { seed = (seed * 16807) % 2147483647; return (seed - 1) / 2147483646; };
  };

  var cache = {};
  K.cached = function (key, make) { return cache[key] || (cache[key] = make()); };

  /** canvas に描いてテクスチャにする。o.repeat=[x,y] で繰り返し、o.data=true は色変換しない */
  K.tex = function (w, h, draw, o) {
    o = o || {};
    var c = document.createElement('canvas');
    c.width = w;
    c.height = h;
    draw(c.getContext('2d'), w, h);
    var t = new T.CanvasTexture(c);
    if (!o.data) t.colorSpace = T.SRGBColorSpace;
    t.anisotropy = 8;
    if (o.repeat) {
      t.wrapS = t.wrapT = T.RepeatWrapping;
      t.repeat.set(o.repeat[0], o.repeat[1]);
    }
    return t;
  };

  /* ---------------- 材質 (同じ指定は使い回して、結合できるようにする) ---------------- */
  K.std = function (color, rough, metal, extra) {
    var key = 'std' + color + '_' + rough + '_' + (metal || 0);
    var make = function () {
      return new T.MeshStandardMaterial(Object.assign({ color: color, roughness: rough, metalness: metal || 0 }, extra));
    };
    return extra ? make() : K.cached(key, make);
  };
  K.basic = function (color, extra) {
    var make = function () { return new T.MeshBasicMaterial(Object.assign({ color: color }, extra)); };
    return extra ? make() : K.cached('basic' + color, make);
  };

  K.mesh = function (geo, mat, x, y, z, parent) {
    var m = new T.Mesh(geo, mat);
    m.position.set(x || 0, y || 0, z || 0);
    m.castShadow = true;
    m.receiveShadow = true;
    if (parent) parent.add(m);
    return m;
  };
  K.box = function (w, h, d, mat, x, y, z, parent) {
    return K.mesh(new T.BoxGeometry(w, h, d), mat, x, y, z, parent);
  };
  K.cyl = function (rt, rb, h, seg, mat, x, y, z, parent) {
    return K.mesh(new T.CylinderGeometry(rt, rb, h, seg), mat, x, y, z, parent);
  };

  /** 材質ごとに1つのメッシュへ結合して、描画の回数を減らす */
  K.merge = function (root) {
    root.updateMatrixWorld(true);
    var inv = root.matrixWorld.clone().invert();
    var buckets = {}, gone = [];
    root.traverse(function (o) {
      if (!o.isMesh || o.isInstancedMesh || o.userData.keep) return;
      var g = o.geometry.index ? o.geometry.toNonIndexed() : o.geometry.clone();
      g.applyMatrix4(new T.Matrix4().multiplyMatrices(inv, o.matrixWorld));
      var key = o.material.uuid + (o.castShadow ? 'c' : '') + (o.receiveShadow ? 'r' : '');
      if (!buckets[key]) buckets[key] = { mat: o.material, cast: o.castShadow, receive: o.receiveShadow, list: [] };
      buckets[key].list.push(g);
      gone.push(o);
    });
    gone.forEach(function (o) { o.parent.remove(o); o.geometry.dispose(); });
    Object.keys(buckets).forEach(function (key) {
      var b = buckets[key], out = new T.BufferGeometry();
      ['position', 'normal', 'uv'].forEach(function (name) {
        var size = name === 'uv' ? 2 : 3, total = 0, at = 0;
        b.list.forEach(function (g) { total += g.attributes.position.count; });
        var arr = new Float32Array(total * size);
        b.list.forEach(function (g) {
          if (g.attributes[name]) arr.set(g.attributes[name].array.subarray(0, g.attributes.position.count * size), at);
          at += g.attributes.position.count * size;
        });
        out.setAttribute(name, new T.BufferAttribute(arr, size));
      });
      b.list.forEach(function (g) { g.dispose(); });
      var m = new T.Mesh(out, b.mat);
      m.castShadow = b.cast;
      m.receiveShadow = b.receive;
      root.add(m);
    });
    return root;
  };

  K.disposeGeometry = function (obj) {
    obj.traverse(function (o) { if (o.geometry && !o.isSprite) o.geometry.dispose(); });
  };

  /* ---------------- 模様 ---------------- */
  function speckle(g, w, h, r, n, colors, size) {
    for (var i = 0; i < n; i++) {
      g.fillStyle = colors[Math.floor(r() * colors.length)];
      var s = size * (0.4 + r());
      g.fillRect(r() * w, r() * h, s, s);
    }
  }
  K.speckle = speckle;

  K.pattern = function (name) {
    return K.cached('pat_' + name, function () {
      var r = K.rnd(name.length * 977 + name.charCodeAt(0));
      return K.tex(512, 512, function (g, w, h) {
        var i, x, y;
        if (name === 'asphalt') {
          g.fillStyle = '#6c6f74'; g.fillRect(0, 0, w, h);
          speckle(g, w, h, r, 9000, ['#595c61', '#7d8086', '#4f5257', '#8a8d92'], 3);
          g.strokeStyle = 'rgba(30,32,36,.45)'; g.lineWidth = 1.5;
          for (i = 0; i < 5; i++) {
            x = r() * w; y = r() * h;
            g.beginPath(); g.moveTo(x, y);
            for (var k = 0; k < 6; k++) { x += r() * 40 - 20; y += r() * 40 - 10; g.lineTo(x, y); }
            g.stroke();
          }
        } else if (name === 'concrete') {
          g.fillStyle = '#c3bfb4'; g.fillRect(0, 0, w, h);
          speckle(g, w, h, r, 6000, ['#b3afa4', '#d2cec3', '#a7a398'], 3);
          for (i = 0; i < 14; i++) {
            var grd = g.createRadialGradient(0, 0, 0, 0, 0, 60);
            grd.addColorStop(0, 'rgba(90,80,65,.14)'); grd.addColorStop(1, 'rgba(90,80,65,0)');
            g.save(); g.translate(r() * w, r() * h); g.fillStyle = grd; g.fillRect(-60, -60, 120, 120); g.restore();
          }
          g.strokeStyle = 'rgba(80,75,66,.55)'; g.lineWidth = 3; g.strokeRect(1, 1, w - 2, h - 2);
        } else if (name === 'sand') {
          g.fillStyle = '#e9d3a2'; g.fillRect(0, 0, w, h);
          speckle(g, w, h, r, 9000, ['#d9c18f', '#f4e2b8', '#cdb380'], 3);
          g.strokeStyle = 'rgba(150,115,60,.16)'; g.lineWidth = 6;
          for (y = 16; y < h; y += 34) {
            g.beginPath();
            for (x = 0; x <= w; x += 16) g.lineTo(x, y + Math.sin(x / 512 * Math.PI * 6 + y) * 7);
            g.stroke();
          }
        } else if (name === 'stone') {
          g.fillStyle = '#6d665d'; g.fillRect(0, 0, w, h);
          for (y = 0; y < h; y += 64) {
            for (x = (y / 64 % 2) * -40; x < w; x += 85) {
              var v = 140 + Math.floor(r() * 45);
              g.fillStyle = 'rgb(' + v + ',' + (v - 6) + ',' + (v - 16) + ')';
              g.beginPath(); g.roundRect(x + 4, y + 4, 77, 56, 12); g.fill();
            }
          }
          speckle(g, w, h, r, 3000, ['rgba(60,50,40,.25)', 'rgba(255,255,255,.16)'], 3);
        } else if (name === 'grass') {
          g.fillStyle = '#6f8c43'; g.fillRect(0, 0, w, h);
          speckle(g, w, h, r, 11000, ['#5c7a35', '#84a052', '#98a85a', '#4f6b30'], 4);
        } else if (name === 'ishigaki') {
          g.fillStyle = '#4c4a44'; g.fillRect(0, 0, w, h);
          for (y = 0; y < h; y += 56) {
            for (x = -r() * 60; x < w; x += 0) {
              var bw = 55 + r() * 55, c = 115 + Math.floor(r() * 55);
              g.fillStyle = 'rgb(' + c + ',' + (c - 4) + ',' + (c - 14) + ')';
              g.beginPath(); g.moveTo(x + 6, y + 4); g.lineTo(x + bw - 4, y + 2 + r() * 8); g.lineTo(x + bw - 8, y + 52); g.lineTo(x + 3, y + 50 - r() * 6); g.closePath(); g.fill();
              x += bw;
            }
          }
          speckle(g, w, h, r, 2500, ['rgba(80,100,50,.4)', 'rgba(255,255,255,.14)'], 4);
        } else if (name === 'corrugated') {
          for (x = 0; x < w; x += 32) {
            var gr = g.createLinearGradient(x, 0, x + 32, 0);
            gr.addColorStop(0, '#8d9491'); gr.addColorStop(0.35, '#cdd3cf'); gr.addColorStop(0.7, '#9aa19e'); gr.addColorStop(1, '#7c8380');
            g.fillStyle = gr; g.fillRect(x, 0, 32, h);
          }
          for (i = 0; i < 70; i++) { g.fillStyle = 'rgba(130,70,30,' + (0.05 + r() * 0.14) + ')'; g.fillRect(r() * w, r() * h, 4 + r() * 10, 20 + r() * 90); }
          g.fillStyle = 'rgba(40,40,40,.35)'; g.fillRect(0, h - 6, w, 6);
        } else if (name === 'planks') {
          for (x = 0; x < w; x += 64) {
            var t = Math.floor(r() * 24);
            g.fillStyle = 'rgb(' + (112 + t) + ',' + (76 + t) + ',' + (46 + t / 2) + ')'; g.fillRect(x, 0, 64, h);
            g.fillStyle = 'rgba(30,16,6,.55)'; g.fillRect(x, 0, 3, h);
            g.strokeStyle = 'rgba(50,28,10,.3)'; g.lineWidth = 1.5;
            for (i = 0; i < 6; i++) { var gx = x + 6 + r() * 52; g.beginPath(); g.moveTo(gx, 0); g.bezierCurveTo(gx + 8, h * 0.3, gx - 8, h * 0.7, gx + 3, h); g.stroke(); }
          }
        }
      }, { repeat: [1, 1] });
    });
  };

  /** 模様を指定の回数だけ繰り返す材質 */
  K.surface = function (name, rx, ry, color, rough, extra) {
    return K.cached('surf_' + [name, rx, ry, color, rough].join('_'), function () {
      var t = K.pattern(name).clone();
      t.needsUpdate = true;
      t.repeat.set(rx, ry);
      return new T.MeshStandardMaterial(Object.assign({ map: t, color: color || 0xffffff, roughness: rough === undefined ? 0.92 : rough, metalness: 0 }, extra));
    });
  };

  /* ---------------- 文字の看板 ---------------- */
  K.sign = function (text, w, h, o) {
    o = o || {};
    var key = 'sign_' + [text, w, h, o.bg, o.fg, o.border].join('_');
    return K.cached(key, function () {
      var cw = 512, ch = Math.max(64, Math.round(512 * h / w));
      var t = K.tex(cw, ch, function (g) {
        g.fillStyle = o.bg || '#ffffff'; g.fillRect(0, 0, cw, ch);
        if (o.border) { g.strokeStyle = o.border; g.lineWidth = 12; g.strokeRect(14, 14, cw - 28, ch - 28); }
        g.fillStyle = o.fg || '#111111';
        var lines = text.split('\n'), size = Math.min(ch * 0.7 / lines.length, (cw - 60) / Math.max.apply(null, lines.map(function (s) { return s.length; })));
        g.font = '700 ' + size + 'px "Noto Sans JP", "Noto Sans CJK JP", sans-serif';
        g.textAlign = 'center';
        g.textBaseline = 'middle';
        lines.forEach(function (s, i) { g.fillText(s, cw / 2, ch * (i + 0.5) / lines.length + 2); });
      });
      return new T.MeshStandardMaterial({ map: t, roughness: 0.7, metalness: 0,
        emissive: 0xffffff, emissiveMap: t, emissiveIntensity: o.lit || 0 });
    });
  };

  /* ---------------- 空 ---------------- */
  /** 画面全体の背景にする空。col = [上, 中, 地平], o.sun=[x,y,色], o.clouds=量 */
  K.sky = function (col, o) {
    o = o || {};
    var key = 'sky_' + col.join('') + JSON.stringify(o);
    return K.cached(key, function () {
      var r = K.rnd(o.seed || 7);
      return K.tex(1024, 512, function (g, w, h) {
        var gr = g.createLinearGradient(0, 0, 0, h);
        gr.addColorStop(0, col[0]); gr.addColorStop(0.24, col[1]); gr.addColorStop(0.46, col[2]); gr.addColorStop(1, col[2]);
        g.fillStyle = gr; g.fillRect(0, 0, w, h);
        if (o.sun) {
          var sx = w * o.sun[0], sy = h * o.sun[1];
          var sg = g.createRadialGradient(sx, sy, 0, sx, sy, 150);
          sg.addColorStop(0, o.sun[2]); sg.addColorStop(0.12, o.sun[2]); sg.addColorStop(0.22, 'rgba(255,236,200,.4)'); sg.addColorStop(1, 'rgba(255,236,200,0)');
          g.fillStyle = sg; g.fillRect(sx - 150, sy - 150, 300, 300);
        }
        var puff = function (x, y, rad, color) {
          var p = g.createRadialGradient(x, y, rad * 0.25, x, y, rad);
          p.addColorStop(0, 'rgba(' + color + ',.85)'); p.addColorStop(0.7, 'rgba(' + color + ',.45)'); p.addColorStop(1, 'rgba(' + color + ',0)');
          g.fillStyle = p; g.beginPath(); g.arc(x, y, rad, 0, 7); g.fill();
        };
        for (var i = 0; i < (o.clouds || 0); i++) {
          var cx = r() * w, cy = h * (0.05 + r() * 0.3), s = 20 + r() * 38;
          var flat = o.towering && r() > 0.5;
          if (flat) cy = h * 0.34;
          var k;
          for (k = 0; k < 9; k++) puff(cx + (r() - 0.5) * s * 4, cy + s * 0.35 + r() * s * 0.3, s * (0.5 + r() * 0.4), o.shade || '190,205,222');
          for (k = 0; k < 12; k++) {
            var dx = (r() - 0.5) * 2;
            puff(cx + dx * s * 1.7, cy - r() * s * (flat ? 2.6 : 0.9) * (1 - Math.abs(dx)), s * (0.45 + r() * 0.45), o.cloud || '255,255,255');
          }
        }
      });
    });
  };

  /** 車の塗装に映り込む環境。空の色と、明るい帯 (看板灯の代わり) で作る */
  K.environment = function (renderer, col, ground, boost) {
    return K.cached('env_' + renderer.ildesId + col.join('') + ground + boost, function () {
      var t = K.tex(512, 256, function (g, w, h) {
        var gr = g.createLinearGradient(0, 0, 0, h);
        gr.addColorStop(0, col[0]); gr.addColorStop(0.35, col[1]); gr.addColorStop(0.5, col[2]);
        gr.addColorStop(0.52, ground); gr.addColorStop(1, '#2a2620');
        g.fillStyle = gr; g.fillRect(0, 0, w, h);
        g.fillStyle = 'rgba(255,255,255,' + (boost || 0.9) + ')';
        g.fillRect(40, 50, 120, 16); g.fillRect(250, 34, 60, 30); g.fillRect(380, 66, 100, 10);
        g.fillStyle = 'rgba(255,240,210,.55)';
        g.fillRect(190, 92, 34, 26);
      });
      t.mapping = T.EquirectangularReflectionMapping;
      var pm = new T.PMREMGenerator(renderer);
      var rt = pm.fromEquirectangular(t);
      pm.dispose();
      return rt.texture;
    });
  };

  /* ---------------- 水面の波 (法線マップ) ---------------- */
  K.waveNormal = function () {
    return K.cached('waveNormal', function () {
      return K.tex(256, 256, function (g, w, h) {
        var img = g.createImageData(w, h), TAU = Math.PI * 2;
        var waves = [[3, 1, 0.5], [-2, 4, 0.35], [7, -3, 0.2], [5, 9, 0.14], [-11, -6, 0.09]];
        for (var y = 0; y < h; y++) {
          for (var x = 0; x < w; x++) {
            var dx = 0, dy = 0;
            for (var i = 0; i < waves.length; i++) {
              var v = waves[i], c = Math.cos((v[0] * x / w + v[1] * y / h) * TAU + i) * v[2];
              dx += c * v[0] * 0.16;
              dy += c * v[1] * 0.16;
            }
            var len = Math.hypot(dx, dy, 1), p = (y * w + x) * 4;
            img.data[p] = (-dx / len * 0.5 + 0.5) * 255;
            img.data[p + 1] = (-dy / len * 0.5 + 0.5) * 255;
            img.data[p + 2] = (1 / len * 0.5 + 0.5) * 255;
            img.data[p + 3] = 255;
          }
        }
        g.putImageData(img, 0, 0);
      }, { data: true, repeat: [1, 1] });
    });
  };
})();
