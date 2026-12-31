/*
 * 画面で使う小さな絵: 線画アイコンとケントの顔 (すべてコード。外部素材なし)
 */
(function (root) {
  'use strict';
  var ILDES = root.ILDES || (root.ILDES = {});

  var ICONS = {
    race: 'M4 22V3M4 4q4-2 8 0t8 0v9q-4 2-8 0t-8 0M8 4v9M12 4v9M16 4v9M4 8.5q4-2 8 0t8 0',
    time: 'M12 22a8 8 0 100-16 8 8 0 000 16zM12 14l4-4M9 2h6M12 2v4M18 7l2-2',
    online: 'M12 4a2 2 0 100 .1M5 18a2 2 0 100 .1M19 18a2 2 0 100 .1M12 6v6M12 12l-6 5M12 12l6 5M7 19h10',
    free: 'M4 22L9 3M20 22L15 3M12 5v3M12 11v3M12 17v4',
    daily: 'M4 6h16v15H4zM4 10h16M8 3v5M16 3v5M9 15l2 2 4-4',
    story: 'M3 5q5-2 9 1 4-3 9-1v14q-5-2-9 1-4-3-9-1zM12 6v14',
    garage: 'M3 21V9l9-6 9 6v12M7 21v-9h10v9M7 15h10M7 18h10',
    settings: 'M4 7h10M18 7h2M4 17h2M10 17h10M16 4.5v5M8 14.5v5',
    paint: 'M5 4h11v6H5zM16 6h3v7h-8v3M9.5 16h3v6h-3z',
    wheel: 'M12 22a10 10 0 100-20 10 10 0 000 20zM12 15a3 3 0 100-6 3 3 0 000 6zM12 2v7M3 15l6.5-2M21 15l-6.5-2M7 20l3-6M17 20l-3-6',
    aura: 'M5 17h14l-2-6H7zM3 21q9 2 18 0M7 7L5 3M12 7V2M17 7l2-4',
    meter: 'M3 18a9 9 0 1118 0M12 18l5-6M6 18h.1M18 18h.1M12 9v.1',
    interior: 'M7 21l1-8 2-9h5l-1 9 5 2v6M7 21h12',
    lock: 'M6 11h12v10H6zM9 11V7a3 3 0 016 0v4M12 15v3',
    start: 'M7 4l12 8-12 8z',
    back: 'M9 7l-5 5 5 5M4 12h11a5 5 0 000-10',
    room: 'M4 21V4h11v17M15 8h5v13M8 12h.1'
  };
  function icon(name, size) {
    return '<svg class="ico" viewBox="0 0 24 24" width="' + size + '" height="' + size + '" aria-hidden="true">' +
      '<path d="' + (ICONS[name] || ICONS.start) + '"/></svg>';
  }

  /* ---------------- ケント (ガイド役の男子高校生) ---------------- */
  function kent(size) {
    return '<svg viewBox="0 0 100 100" width="' + size + '" height="' + size + '" aria-label="ケント">' +
      '<path d="M8 100q4-22 30-28h24q26 6 30 28z" fill="#1b2746"/>' +
      '<path d="M38 72l12 20 12-20-4-4H42z" fill="#eef1f7"/><path d="M47 78h6l3 22H44z" fill="#a3161c"/>' +
      '<path d="M38 72l12 20-10 8-10-24zM62 72L50 92l10 8 10-24z" fill="#26365f"/>' +
      '<path d="M41 58h18v15q-9 9-18 0z" fill="#d9a67f"/>' +
      '<path d="M28 34q0-22 22-22t22 22q0 18-9 28-7 9-13 9t-13-9q-9-10-9-28z" fill="#f0c6a0"/>' +
      '<path d="M62 62q8-10 9-24l3 2q2 8-4 13-2 6-8 9z" fill="#d9a67f"/>' +
      '<path d="M24 46q-9-34 20-41 22-6 33 8 9 10 1 33-1-12-6-19-3 6-8 7 2-5 0-10-9 11-28 13 3-3 4-7-9 4-10 16z" fill="#15151b"/>' +
      '<path d="M40 12q14-6 28 4-13-3-24 2z" fill="#3a4a7a"/>' +
      '<path d="M33 40l13 2M67 40l-13 2" stroke="#15151b" stroke-width="3.2" stroke-linecap="round" fill="none"/>' +
      '<path d="M35 46q6-3 11 1l-2 3q-4 2-8-1zM65 46q-6-3-11 1l2 3q4 2 8-1z" fill="#fff"/>' +
      '<circle cx="41" cy="47.5" r="2.4" fill="#1a2a4c"/><circle cx="59" cy="47.5" r="2.4" fill="#1a2a4c"/>' +
      '<path d="M34 45.5q6-3 12 1M66 45.5q-6-3-12 1" stroke="#15151b" stroke-width="1.6" fill="none"/>' +
      '<path d="M50 49l-2 9 3 1" stroke="#c48d68" stroke-width="1.3" fill="none"/>' +
      '<path d="M43 64q7 2 14-1" stroke="#8c4a3c" stroke-width="1.8" fill="none" stroke-linecap="round"/></svg>';
  }

  ILDES.art = { icon: icon, kent: kent };
})(typeof globalThis !== 'undefined' ? globalThis : this);
