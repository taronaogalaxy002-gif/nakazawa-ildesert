/*
 * プレイヤーの名前 (端末内に保存)
 * 決まりは記録用 SQL の ildes_profiles に合わせる:
 *   前後の空白を除いて 1〜12 文字、制御文字は不可、変えられるのは 7 日に 1 回
 */
(function (root) {
  'use strict';
  var ILDES = root.ILDES || (root.ILDES = {});

  var KEY = 'ildes:menu:profile';
  var MAX = 12;
  var LOCK_MS = 7 * 24 * 60 * 60 * 1000;

  var HIDDEN = /[\u200B\u2060\uFEFF\u200E\u200F\u202A-\u202E\u2066-\u2069]/g;   // 見えない指示文字
  var CONTROL = /[\u0000-\u001F\u007F-\u009F]/;
  var VISIBLE = /[^\s\u200C\u200D\uFE00-\uFE0F\u115F\u1160\u2800\u3164\uFFA0]/;  // 空白にしか見えない名前を断る

  function clean(raw) {
    var s = String(raw === null || raw === undefined ? '' : raw);
    if (s.normalize) s = s.normalize('NFC');
    return s.replace(HIDDEN, '').trim();
  }

  /** 戻り値: { ok, name, length, reason } 。length は SQL の char_length と同じ数え方 */
  function check(raw) {
    var name = clean(raw), length = Array.from(name).length, reason = '';
    if (!VISIBLE.test(name)) reason = '名前を入力してください';
    else if (CONTROL.test(name)) reason = '使えない文字が入っています';
    else if (length > MAX) reason = MAX + '文字までです';
    return { ok: !reason, name: name, length: length, reason: reason };
  }

  /** まだ変えられない時は、変えられるようになる時刻 (ms)。変えられる時は 0 */
  function lockedUntil(profile, now) {
    if (!profile || !profile.name) return 0;
    var next = profile.changedAt + LOCK_MS;
    return now < next ? next : 0;
  }

  /** storage は localStorage 相当。使えない時は null でもよい */
  function load(storage) {
    try {
      var saved = JSON.parse(storage.getItem(KEY));
      var r = check(saved && saved.name);
      if (r.ok && typeof saved.changedAt === 'number') return { name: r.name, changedAt: saved.changedAt };
    } catch (e) { /* 保存がない、壊れている、使えない */ }
    return { name: '', changedAt: 0 };
  }

  /** 戻り値: { ok, reason, profile, saved } 。saved が false の時は、この起動の間だけ有効 */
  function rename(profile, raw, now, storage) {
    var r = check(raw);
    if (!r.ok) return { ok: false, reason: r.reason, profile: profile, saved: false };
    if (r.name === profile.name) return { ok: true, reason: '', profile: profile, saved: true };
    if (lockedUntil(profile, now)) return { ok: false, reason: 'まだ変えられません', profile: profile, saved: false };
    var next = { name: r.name, changedAt: now }, saved = true;
    try { storage.setItem(KEY, JSON.stringify(next)); } catch (e) { saved = false; }
    return { ok: true, reason: '', profile: next, saved: saved };
  }

  ILDES.profile = { KEY: KEY, MAX: MAX, LOCK_MS: LOCK_MS, clean: clean, check: check, lockedUntil: lockedUntil, load: load, rename: rename };
})(typeof globalThis !== 'undefined' ? globalThis : this);
