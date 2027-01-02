/*
 * 傾き設定の大きなハンドルと角度の目盛り (すべて SVG。外部素材なし)
 *  - 白い弧: 効く範囲 / 灰色: 遊び / 赤: 最大角度の先
 *  - ハンドルは実際の角度で回り、最大角度を超えると赤くなる
 */
(function (root) {
  'use strict';
  var ILDES = root.ILDES || (root.ILDES = {});

  var CX = 120, CY = 124, R = 96, END = 100;

  function point(deg, r) {
    var a = deg * Math.PI / 180;
    return (CX + r * Math.sin(a)).toFixed(1) + ' ' + (CY - r * Math.cos(a)).toFixed(1);
  }
  function arc(from, to, r) {
    if (to - from <= 0) return '';
    return 'M' + point(from, r) + 'A' + r + ' ' + r + ' 0 ' + (to - from > 180 ? 1 : 0) + ' 1 ' + point(to, r);
  }

  function markup() {
    var ticks = '';
    for (var d = -90; d <= 90; d += 15) ticks += 'M' + point(d, R + 9) + 'L' + point(d, R + (d % 45 ? 13 : 16));
    return '<svg viewBox="0 12 240 196" width="240" height="196" aria-hidden="true">' +
      '<circle class="disc" cx="' + CX + '" cy="' + CY + '" r="104"/>' +
      '<path class="ticks" d="' + ticks + '"/>' +
      '<path class="red"/><path class="ok"/><path class="dead"/>' +
      '<g class="wheel">' +
      '<circle class="rim" cx="' + CX + '" cy="' + CY + '" r="66"/>' +
      '<circle class="edge" cx="' + CX + '" cy="' + CY + '" r="74"/>' +
      '<circle class="edge" cx="' + CX + '" cy="' + CY + '" r="58"/>' +
      '<path class="spoke" d="M62 116Q90 108 104 116L104 132Q88 134 63 135ZM178 116Q150 108 136 116L136 132Q152 134 177 135ZM111 140L129 140L127 182L113 182Z"/>' +
      '<circle class="hub" cx="' + CX + '" cy="' + CY + '" r="22"/>' +
      '<path class="mark" d="M115 50h10v17h-10z"/>' +
      '</g>' +
      '<path class="needle" d="M' + CX + ' ' + (CY - R + 6) + 'l-8 -17h16z"/>' +
      '</svg>';
  }

  function create(host) {
    host.innerHTML = markup();
    var q = function (s) { return host.querySelector(s); };
    var red = q('.red'), ok = q('.ok'), dead = q('.dead'), wheel = q('.wheel'), needle = q('.needle');
    var drawn = '', over = false;
    return {
      /** 戻り値: 最大角度を超えているか */
      update: function (roll, max, deadDeg) {
        var key = max + ',' + deadDeg;
        if (key !== drawn) {
          drawn = key;
          ok.setAttribute('d', arc(-max, max, R));
          dead.setAttribute('d', arc(-deadDeg, deadDeg, R));
          red.setAttribute('d', arc(-END, -max, R) + arc(max, END, R));
        }
        if (!over && Math.abs(roll) >= max) over = true;
        else if (over && Math.abs(roll) < max - 1) over = false;
        var turn = Math.max(-135, Math.min(135, roll));
        wheel.setAttribute('transform', 'rotate(' + turn.toFixed(1) + ' ' + CX + ' ' + CY + ')');
        needle.setAttribute('transform', 'rotate(' + Math.max(-END, Math.min(END, roll)).toFixed(1) + ' ' + CX + ' ' + CY + ')');
        host.classList.toggle('over', over);
        return over;
      }
    };
  }

  ILDES.handle = { create: create };
})(typeof globalThis !== 'undefined' ? globalThis : this);
