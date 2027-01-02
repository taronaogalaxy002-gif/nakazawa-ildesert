/*
 * 案内役ケントの顔 (コードで描く。外部素材なし)。汎用の線画アイコンは使わない
 */
(function (root) {
  'use strict';
  var ILDES = root.ILDES || (root.ILDES = {});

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

  ILDES.art = { kent: kent };
})(typeof globalThis !== 'undefined' ? globalThis : this);
