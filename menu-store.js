/*
 * 設定の保存 (端末内)。版番号を付け、古い形式は移し替える。
 * 保存できない・壊れている場合も止まらず、初期値で動く。
 * 傾きの「真っ直ぐ」の向きは保存しない (開くたびに今の持ち方を基準にする)。
 */
(function (root) {
  'use strict';
  var ILDES = root.ILDES || (root.ILDES = {});

  var KEY = 'ildes:menu:settings';
  var VERSION = 2;
  var RANGE = {
    sens: [0, 1, 2, 3, 4, 5], maxDeg: [0, 1, 2, 3, 4, 5], dead: [0, 1, 2, 3, 4, 5],
    vib: [true, false], sfx: [true, false], bgm: [true, false],
    quality: [null, 'high', 'mid', 'low'], qualityBy: [null, 'auto', 'manual'],
    flip: [1, -1]                        // 縦持ちの回転表示の向き (手で反転した時)
  };
  var DEFAULTS = { sens: 3, maxDeg: 2, dead: 2, vib: true, sfx: true, bgm: true,
    quality: null, qualityBy: null, flip: 1, frameMs: null };

  function normalize(raw) {
    var out = Object.assign({}, DEFAULTS);
    if (!raw || typeof raw !== 'object') return out;
    Object.keys(RANGE).forEach(function (k) { if (RANGE[k].indexOf(raw[k]) >= 0) out[k] = raw[k]; });
    if (typeof raw.frameMs === 'number' && isFinite(raw.frameMs) && raw.frameMs > 0) out.frameMs = raw.frameMs;
    return out;
  }

  /** 版番号の無い古い形式: 画質が「高」(当時の初期値)なら選び直し、それ以外は手で選んだ扱い */
  function migrate(raw) {
    var out = normalize(raw);
    if (raw.v === undefined) {
      if (out.quality === 'high') out.quality = null;
      out.qualityBy = out.quality ? 'manual' : null;
    }
    return out;
  }

  /** 戻り値: { data, status: 'new' | 'ok' | 'migrated' | 'broken' | 'unavailable' } */
  function load(storage) {
    var text;
    try { text = storage.getItem(KEY); } catch (e) { return { data: normalize(null), status: 'unavailable' }; }
    if (text === null || text === undefined) return { data: normalize(null), status: 'new' };
    try {
      var raw = JSON.parse(text);
      if (!raw || typeof raw !== 'object' || Array.isArray(raw)) throw new Error('形式が違う');
      return { data: migrate(raw), status: raw.v === VERSION ? 'ok' : 'migrated' };
    } catch (e) { return { data: normalize(null), status: 'broken' }; }
  }

  function save(storage, data) {
    try {
      storage.setItem(KEY, JSON.stringify(Object.assign({ v: VERSION }, data)));
      return true;
    } catch (e) { return false; }
  }

  ILDES.store = { KEY: KEY, VERSION: VERSION, DEFAULTS: DEFAULTS, load: load, save: save, normalize: normalize };
})(typeof globalThis !== 'undefined' ? globalThis : this);
