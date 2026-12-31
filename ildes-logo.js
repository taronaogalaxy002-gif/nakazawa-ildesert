/*
 * ナカザワ イルデゼルト ロゴ
 *  - 簡易版: このファイル内の自作ストロークを Canvas に描く (画像・フォントに依存しないカタカナ)
 *  - 通常版: assets/logo.webp などの画像があれば、読み込めた時だけ差し替える
 *  - 画像が無い・壊れている・遅い場合は簡易版のまま (ゲームは止めない)
 */
(function (root) {
  'use strict';
  var ILDES = root.ILDES || (root.ILDES = {});

  // 各文字は 100×100 の枠内の線。濁点は右上に別の線で持つ。
  var DAKUTEN = 'M81 1 L86 16 M101 -3 L106 12';
  var GLYPHS = {
    'ナ': 'M8 34 L92 34 M56 8 L56 46 Q55 74 26 94',
    'カ': 'M10 32 L84 32 Q84 72 72 88 Q66 93 54 88 M48 8 Q46 62 10 94',
    'ザ': 'M4 32 L84 32 M28 12 L28 60 M62 8 L62 48 Q62 78 34 94 ' + DAKUTEN,
    'ワ': 'M16 18 L16 54 M16 20 L84 20 Q84 74 34 94',
    'イ': 'M82 8 Q56 42 8 60 M52 40 L52 96',
    'ル': 'M32 14 L32 48 Q30 76 8 92 M60 8 L60 88 Q80 82 96 56',
    'デ': 'M22 14 L66 14 M6 42 L86 42 M48 42 Q48 76 20 94 ' + DAKUTEN,
    'ゼ': 'M6 40 L84 27 Q80 46 64 58 M32 10 L32 76 Q32 90 46 90 L90 90 ' + DAKUTEN,
    'ト': 'M32 6 L32 96 M32 38 Q62 48 84 64'
  };

  var LINES = [
    { text: 'ナカザワ', size: 0.80, x: 0, y: 0 },
    { text: 'イルデゼルト', size: 1.00, x: 46, y: 96 }
  ];
  var SKEW = 0.20;          // 斜体の傾き
  var DESIGN_W = 790;       // 設計上の幅
  var DESIGN_H = 244;       // 設計上の高さ (欧文込み)

  function drawLine(ctx, line, width, color) {
    var advance = 112;
    ctx.save();
    ctx.translate(line.x, line.y);
    ctx.scale(line.size, line.size);
    ctx.strokeStyle = color;
    ctx.lineWidth = width;
    ctx.lineCap = 'square';
    ctx.lineJoin = 'miter';
    ctx.miterLimit = 3;
    for (var i = 0; i < line.text.length; i++) {
      var d = GLYPHS[line.text[i]];
      ctx.save();
      ctx.translate(i * advance, 0);
      ctx.stroke(new Path2D(d));
      ctx.restore();
    }
    ctx.restore();
  }

  /** canvas を指定幅 (CSSピクセル) で描き直す */
  function drawSimpleLogo(canvas, cssWidth, opts) {
    opts = opts || {};
    var fg = opts.color || '#f4f5f7';
    var edge = opts.edge || '#0b0c10';
    var dpr = Math.min(root.devicePixelRatio || 1, 2);
    var k = cssWidth / DESIGN_W;
    canvas.width = Math.round(cssWidth * dpr);
    canvas.height = Math.round(DESIGN_H * k * dpr);
    canvas.style.width = cssWidth + 'px';
    canvas.style.height = (DESIGN_H * k) + 'px';
    var ctx = canvas.getContext('2d');
    ctx.setTransform(k * dpr, 0, 0, k * dpr, 0, 0);
    ctx.clearRect(0, 0, DESIGN_W, DESIGN_H);
    ctx.translate(48, 14);
    ctx.transform(1, 0, -SKEW, 1, SKEW * 100, 0);
    LINES.forEach(function (line) {
      drawLine(ctx, line, 27, edge);
      drawLine(ctx, line, 15, fg);
    });
    ctx.setTransform(k * dpr, 0, 0, k * dpr, 0, 0);
    ctx.fillStyle = fg;
    ctx.font = 'italic 24px Georgia, "Times New Roman", serif';
    ctx.textAlign = 'right';
    ctx.textBaseline = 'alphabetic';
    ctx.fillText('NAKAZAWA île déserte', DESIGN_W - 24, DESIGN_H - 8);
  }

  /**
   * container にロゴを置く。
   * opts = { width, imageSrc, timeoutMs }
   * 戻り値: Promise<'image' | 'simple'> (どちらが表示されているか)
   */
  function mountLogo(container, opts) {
    opts = opts || {};
    var width = opts.width || 320;
    var canvas = document.createElement('canvas');
    canvas.setAttribute('role', 'img');
    canvas.setAttribute('aria-label', 'ナカザワ イルデゼルト');
    drawSimpleLogo(canvas, width);
    container.textContent = '';
    container.appendChild(canvas);
    if (!opts.imageSrc) return Promise.resolve('simple');

    return new Promise(function (resolve) {
      var done = false;
      var img = new Image();
      var timer = setTimeout(function () { finish('simple'); }, opts.timeoutMs || 3000);
      function finish(kind) {
        if (done) return;
        done = true;
        clearTimeout(timer);
        if (kind === 'image' && canvas.parentNode === container) {
          img.alt = 'ナカザワ イルデゼルト';
          img.style.width = width + 'px';
          img.style.height = 'auto';
          img.style.display = 'block';
          container.replaceChild(img, canvas);
        }
        resolve(kind);
      }
      img.onload = function () { finish(img.naturalWidth > 0 ? 'image' : 'simple'); };
      img.onerror = function () { finish('simple'); };
      img.src = opts.imageSrc;
    });
  }

  ILDES.logo = { draw: drawSimpleLogo, mount: mountLogo };
})(typeof globalThis !== 'undefined' ? globalThis : this);
