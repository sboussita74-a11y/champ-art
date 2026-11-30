/* CHAMP ART — map.js
   Carte zoomable dessinée en SVG à partir de coordonnées réelles (longitude, latitude).
   Projection locale centrée sur le point de référence : 1 unité = 1 km, nord en haut.
   Les points (implantation, port, fournisseurs, villes) sont placés par leurs coordonnées ;
   le tracé de la Marne, des routes et de la voie ferrée est schématique.
   Trois vues (locale, fournisseurs, régionale), zoom libre (molette, pincement, boutons, clavier),
   couches, échelle dynamique, fiches d'information. */
(function () {
  'use strict';
  var CA = window.CA, $ = CA.$, $$ = CA.$$, clamp = CA.clamp;
  var NS = 'http://www.w3.org/2000/svg', RAD = Math.PI / 180;

  /* Point de référence fourni : 49°03'40,40" N  3°24'09,60" E */
  var HOME = [3.402667, 49.061222];
  var KLAT = 111.2, KLON = 111.32 * Math.cos(HOME[1] * RAD);
  function P(ll) { return [(ll[0] - HOME[0]) * KLON, (HOME[1] - ll[1]) * KLAT]; }
  function km(a, b) {
    var dl = (b[1] - a[1]) * RAD, dn = (b[0] - a[0]) * RAD;
    var h = Math.sin(dl / 2) * Math.sin(dl / 2) + Math.cos(a[1] * RAD) * Math.cos(b[1] * RAD) * Math.sin(dn / 2) * Math.sin(dn / 2);
    return 12742 * Math.asin(Math.sqrt(h));
  }
  function cap(a, b) {
    var y = Math.sin((b[0] - a[0]) * RAD) * Math.cos(b[1] * RAD);
    var x = Math.cos(a[1] * RAD) * Math.sin(b[1] * RAD) - Math.sin(a[1] * RAD) * Math.cos(b[1] * RAD) * Math.cos((b[0] - a[0]) * RAD);
    return (Math.atan2(y, x) / RAD + 360) % 360;
  }
  function pt(b) { return ['nord', 'nord-est', 'est', 'sud-est', 'sud', 'sud-ouest', 'ouest', 'nord-ouest'][Math.round(b / 45) % 8]; }
  function fr(n, d) { return n.toFixed(d).replace('.', ','); }
  function dms(v, p, n) {
    var s = v < 0 ? n : p; v = Math.abs(v);
    var d = Math.floor(v), m = Math.floor((v - d) * 60), x = ((v - d) * 60 - m) * 60;
    return d + '°' + (m < 10 ? '0' : '') + m + '′' + (x < 10 ? '0' : '') + fr(x, 2) + '″ ' + s;
  }
  function el(name, attrs, parent) {
    var e = document.createElementNS(NS, name);
    for (var k in attrs) if (Object.prototype.hasOwnProperty.call(attrs, k)) e.setAttribute(k, attrs[k]);
    if (parent) parent.appendChild(e);
    return e;
  }
  function f(p) { return p[0].toFixed(3) + ' ' + p[1].toFixed(3); }
  function smooth(pts) {                       // Catmull-Rom → Bézier
    var d = 'M' + f(pts[0]);
    for (var i = 0; i < pts.length - 1; i++) {
      var p0 = pts[i - 1] || pts[i], p1 = pts[i], p2 = pts[i + 1], p3 = pts[i + 2] || p2;
      d += ' C' + f([p1[0] + (p2[0] - p0[0]) / 6, p1[1] + (p2[1] - p0[1]) / 6]) + ' ' + f([p2[0] - (p3[0] - p1[0]) / 6, p2[1] - (p3[1] - p1[1]) / 6]) + ' ' + f(p2);
    }
    return d;
  }
  function line(pts) { return 'M' + pts.map(f).join(' L'); }

  /* ---------- Données (longitude, latitude) ---------- */
  var MARNE = [[2.415, 48.820], [2.50, 48.850], [2.60, 48.880], [2.70, 48.880], [2.78, 48.920], [2.88, 48.960], [2.94, 48.962], [3.03, 48.950], [3.13, 48.950], [3.20, 48.960], [3.27, 48.980], [3.33, 48.985], [3.36, 48.984], [3.372, 49.001], [3.380, 49.025], [3.395, 49.039], [3.4012, 49.0418], [3.418, 49.0445], [3.440, 49.049], [3.470, 49.055], [3.500, 49.066], [3.530, 49.083], [3.580, 49.084], [3.630, 49.072], [3.680, 49.070], [3.730, 49.072], [3.780, 49.080], [3.830, 49.072], [3.880, 49.062], [3.925, 49.054], [3.965, 49.050], [4.0044, 49.0556], [4.045, 49.058], [4.0875, 49.0577], [4.14, 49.050], [4.19, 49.038], [4.27, 49.008], [4.32, 48.970], [4.3633, 48.954]];
  var A4 = [[2.42, 48.83], [2.50, 48.84], [2.62, 48.855], [2.72, 48.87], [2.80, 48.90], [2.90, 48.93], [3.02, 48.955], [3.12, 48.985], [3.20, 49.020], [3.29, 49.048], [3.37, 49.066], [3.45, 49.078], [3.54, 49.098], [3.65, 49.110], [3.78, 49.145], [3.90, 49.200], [3.98, 49.235], [4.12, 49.225], [4.28, 49.140], [4.40, 49.050], [4.52, 48.990]];
  var A26 = [[3.62, 49.57], [3.75, 49.48], [3.92, 49.38], [4.05, 49.31], [4.14, 49.24], [4.27, 49.12], [4.36, 49.00], [4.38, 48.85], [4.34, 48.66]];
  var N3 = MARNE.slice(8).map(function (p) { return [p[0], p[1] - 0.0035]; });         // D1003 (ex-N3), rive sud, schématique
  var RAIL = [[2.37, 48.877], [2.55, 48.90], [2.75, 48.925], [2.88, 48.945], [3.10, 48.935], [3.2742, 48.989], [3.33, 48.987], [3.365, 48.996], [3.377, 49.016], [3.388, 49.036], [3.399, 49.047], [3.418, 49.049], [3.44, 49.054], [3.47, 49.061], [3.50, 49.072], [3.53, 49.089], [3.58, 49.090], [3.63, 49.080], [3.68, 49.078], [3.73, 49.079], [3.78, 49.087], [3.83, 49.079], [3.88, 49.069], [3.93, 49.058], [3.96, 49.053], [4.01, 49.060], [4.15, 49.052], [4.27, 49.012], [4.3633, 48.958]];
  var D1 = [[3.385, 49.068], [3.393, 49.063], [3.3985, 49.058], [3.399, 49.052], [3.400, 49.046]];   // RD1 : A4 (sortie 20) ↔ centre-ville
  var EXIT20 = [3.385, 49.068];

  var PLACES = [
    { id: 'paris', n: 'Paris', ll: [2.3522, 48.8566], t: 1, big: 1, side: 'r' },
    { id: 'reims', n: 'Reims', ll: [4.0317, 49.2583], t: 1, big: 1, side: 'r' },
    { id: 'soissons', n: 'Soissons', ll: [3.3236, 49.3817], t: 1, side: 'r' },
    { id: 'meaux', n: 'Meaux', ll: [2.8786, 48.9606], t: 1, side: 'b' },
    { id: 'chalons', n: 'Châlons-en-Champagne', ll: [4.3633, 48.9566], t: 1, side: 'l' },
    { id: 'epernay', n: 'Épernay', ll: [3.9603, 49.0433], t: 1, side: 'r' },
    { id: 'ct', n: 'Château-Thierry', ll: [3.4008, 49.0436], t: 1, side: 'l', big: 1 },
    { id: 'laferte', n: 'La Ferté-sous-Jouarre', ll: [3.1286, 48.9503], t: 2, side: 'b' },
    { id: 'dormans', n: 'Dormans', ll: [3.6403, 49.0772], t: 3, side: 't' },
    { id: 'fere', n: 'Fère-en-Tardenois', ll: [3.5208, 49.1983], t: 2, side: 'r' },
    { id: 'montmirail', n: 'Montmirail', ll: [3.5333, 48.8733], t: 2, side: 'r' },
    { id: 'villers', n: 'Villers-Cotterêts', ll: [3.0875, 49.2556], t: 2, side: 'r' },
    { id: 'sezanne', n: 'Sézanne', ll: [3.7167, 48.7222], t: 2, side: 'r' },
    { id: 'jaulgonne', n: 'Jaulgonne', ll: [3.5342, 49.0892], t: 3, side: 't' },
    { id: 'azy', n: 'Azy-sur-Marne', ll: [3.3669, 49.0019], t: 3, side: 'l' },
    { id: 'chezy', n: 'Chézy-sur-Marne', ll: [3.3681, 48.9886], t: 3, side: 'l' },
    { id: 'pierry', n: 'Pierry', ll: [3.9381, 49.0197], t: 3, side: 'l' },
    { id: 'fleury', n: 'Fleury-la-Rivière', ll: [3.8833, 49.0972], t: 3, side: 'l' }
  ];

  /* Lieux de la maison */
  var SPOTS = {
    home: { id: 'home', n: 'Implantation envisagée', ll: HOME, tag: 'Notre implantation · point de référence',
      osm: 'https://www.openstreetmap.org/?mlat=49.061222&mlon=3.402667#map=15/49.061222/3.402667' },
    port: { id: 'port', n: 'Petit port de Château-Thierry', ll: [3.4018, 49.0418], tag: 'Halte fluviale · sur la Marne', side: 'b',
      text: 'La halte fluviale accueille les bateaux de plaisance en cœur de ville, à proximité de la Maison du Tourisme. C\'est le port le plus proche de l\'implantation.',
      osm: 'https://www.openstreetmap.org/?mlat=49.0418&mlon=3.4018#map=16/49.0418/3.4018' },
    tonnellerie: { id: 'tonnellerie', n: 'Tonnellerie des Cinq Chênes', ll: [3.8833, 49.0972], tag: 'Fournisseur · tonneaux', mark: 'T', side: 'l',
      addr: '3 Rue des Vergers, 51480 Fleury-la-Rivière', approx: true,
      text: 'Notre fournisseur de tonneaux est installé à Fleury-la-Rivière, dans la vallée de la Marne, en amont d\'Épernay.',
      osm: 'https://www.openstreetmap.org/search?query=3%20Rue%20des%20Vergers%2051480%20Fleury-la-Rivi%C3%A8re' },
    verrerie: { id: 'verrerie', n: 'Saverglass Champagne', ll: [3.9490, 49.0250], tag: 'Fournisseur · bouteilles', mark: 'V', side: 'b',
      addr: 'Allée de Maxenu, 51530 Pierry', approx: true,
      text: 'Notre fournisseur de bouteilles est installé dans le pôle d\'activité de Pierry, au sud d\'Épernay.',
      osm: 'https://www.openstreetmap.org/search?query=All%C3%A9e%20de%20Maxenu%2051530%20Pierry' }
  };

  CA.onInit(function () {
    var svg = $('#map-svg'), wrap = $('#map'), card = $('#map-card');
    if (!svg || !wrap) return;
    var hint = $('.map__hint', wrap), scaleEl = $('.map__scale', wrap);

    var W = 0, H = 0;
    var view = { x: 0, y: 1, s: 80 };
    var sMax = 340, sMin = 3.2;

    /* ---------- Dessin ---------- */
    var gW = el('g', { class: 'm-world' }, svg);        // coordonnées en km
    var gS = el('g', { class: 'm-screen' }, svg);       // coordonnées en pixels (textes, repères)

    var gUrb = el('g', { class: 'g-urb' }, gW);
    [{ ll: [2.3522, 48.8566], rx: 11, ry: 8, r: -8 }, { ll: [4.0317, 49.2583], rx: 5.4, ry: 4.4, r: 0 }, { ll: [3.3236, 49.3817], rx: 3, ry: 2.4, r: 0 },
     { ll: [2.8786, 48.9606], rx: 3.4, ry: 2.2, r: -10 }, { ll: [4.3633, 48.9566], rx: 4, ry: 3, r: 0 }, { ll: [3.9603, 49.0433], rx: 2.6, ry: 1.9, r: 0 },
     { ll: [3.4008, 49.044], rx: 1.45, ry: .95, r: -14 }, { ll: [3.1286, 48.9503], rx: 1.6, ry: 1.1, r: 0 }, { ll: [3.6403, 49.0772], rx: 1, ry: .7, r: 0 }].forEach(function (u) {
      var c = P(u.ll);
      el('ellipse', { class: 'm-urb', cx: c[0].toFixed(2), cy: c[1].toFixed(2), rx: u.rx, ry: u.ry, transform: 'rotate(' + u.r + ' ' + c[0].toFixed(2) + ' ' + c[1].toFixed(2) + ')' }, gUrb);
    });

    var gVin = el('g', { class: 'g-vin' }, gW);
    var vallee = MARNE.slice(12, 31).map(function (p) { return P([p[0], p[1] + .004]); });
    el('path', { class: 'm-vband', d: smooth(vallee) }, gVin);
    [{ ll: [4.04, 49.14], rx: 17, ry: 11, r: -22 }, { ll: [3.99, 48.96], rx: 6, ry: 17, r: 0 }, { ll: [3.74, 48.74], rx: 10, ry: 6.5, r: -10 }].forEach(function (z) {
      var c = P(z.ll);
      el('ellipse', { class: 'm-vzone', cx: c[0].toFixed(2), cy: c[1].toFixed(2), rx: z.rx, ry: z.ry, transform: 'rotate(' + z.r + ' ' + c[0].toFixed(2) + ' ' + c[1].toFixed(2) + ')' }, gVin);
    });

    var gM = el('g', { class: 'g-marne' }, gW);
    var dM = smooth(MARNE.map(P));
    el('path', { class: 'm-river-c', d: dM }, gM);
    el('path', { class: 'm-river', d: dM }, gM);

    var gR = el('g', { class: 'g-rail' }, gW);
    el('path', { class: 'm-rail', d: smooth(RAIL.map(P)) }, gR);

    var gA = el('g', { class: 'g-routes' }, gW);
    var n3 = el('g', { class: 'm-mid' }, gA);
    el('path', { class: 'm-road2-c', d: smooth(N3.map(P)) }, n3); el('path', { class: 'm-road2', d: smooth(N3.map(P)) }, n3);
    var d1 = el('g', { class: 'm-loc' }, gA);
    el('path', { class: 'm-road2-c', d: line(D1.map(P)) }, d1); el('path', { class: 'm-road2', d: line(D1.map(P)) }, d1);
    [A26, A4].forEach(function (r) { el('path', { class: 'm-road-c', d: smooth(r.map(P)) }, gA); });
    [A26, A4].forEach(function (r) { el('path', { class: 'm-road', d: smooth(r.map(P)) }, gA); });

    var gF = el('g', { class: 'g-four' }, gW);
    ['tonnellerie', 'verrerie'].forEach(function (k) {
      var b = P(SPOTS[k].ll);
      el('path', { class: 'm-link', 'data-k': k, d: 'M0 0 L' + f(b) }, gF);
    });
    var hp = P(SPOTS.port.ll);
    el('path', { class: 'm-link m-link--port', d: 'M0 0 L' + f(hp) }, gW);
    el('circle', { class: 'm-unc', cx: 0, cy: 0, r: .4 }, gW);

    /* ---------- Marqueurs et textes (en pixels) ---------- */
    var items = [];
    function label(parent, txt, cls) { var t = el('text', { class: cls }, parent); t.textContent = txt; return t; }
    function add(o) { items.push(o); return o; }

    PLACES.forEach(function (c) {
      var g = el('g', { class: 'm-pl' + (c.big ? ' m-pl--big' : ''), 'data-t': c.t }, gS);
      el('circle', { class: 'm-dot', r: c.big ? 4.6 : 3.4 }, g);
      add({ g: g, w: P(c.ll), prio: c.id === 'ct' ? 60 : 40 - c.t * 6, minS: c.t === 1 ? 0 : c.t === 2 ? 6 : 17, txt: c.n, size: c.big ? 15 : 12.5, side: c.side || 'r', lab: label(g, c.n, 'm-lab'), isPlace: true, mr: 5 });
    });

    var home = (function () {
      var g = el('g', { class: 'm-home', tabindex: 0, role: 'button', 'data-id': 'home', 'aria-label': 'Implantation envisagée, afficher la fiche' }, gS);
      el('circle', { class: 'm-hit', r: 24 }, g);
      el('circle', { class: 'm-halo', r: 24 }, g);
      el('circle', { class: 'm-core', r: 15 }, g);
      label(g, 'CA', 'm-mono').setAttribute('y', 5);
      add({ g: g, w: [0, 0], prio: 100, minS: 0, txt: 'CHAMP ART', size: 17, side: 'tr', lab: label(g, 'CHAMP ART', 'm-lab m-lab--home'), key: 'home', mr: 17, wk: .7 });
      var sub = el('g', { class: 'm-homesub' }, gS);
      return add({ g: sub, w: [0, 0], prio: 99, minS: 30, txt: 'zone d\'implantation envisagée', size: 11.5, side: 'trb', lab: label(sub, 'zone d\'implantation envisagée', 'm-lab m-lab--s') });
    })();

    var port = (function () {
      var g = el('g', { class: 'm-port', tabindex: 0, role: 'button', 'data-id': 'port', 'aria-label': 'Petit port de Château-Thierry, afficher la fiche' }, gS);
      el('circle', { class: 'm-hit', r: 18 }, g);
      el('circle', { class: 'm-pbg', r: 10 }, g);
      el('path', { class: 'm-boat', d: 'M-5 1.6 L5 1.6 L3 5 L-3 5 Z M0 -6 L0 .6 M.8 -5.6 L4.6 -.4 L.8 -.4 Z' }, g);
      return add({ g: g, w: P(SPOTS.port.ll), prio: 90, minS: 11, txt: 'Petit port · halte fluviale', size: 13, side: 'br', lab: label(g, 'Petit port · halte fluviale', 'm-lab m-lab--port'), key: 'port', mr: 11, full: 'Petit port · halte fluviale', short: 'Petit port' });
    })();

    ['tonnellerie', 'verrerie'].forEach(function (k) {
      var S = SPOTS[k];
      var g = el('g', { class: 'm-sup', tabindex: 0, role: 'button', 'data-id': k, 'aria-label': S.n + ', afficher la fiche' }, gS);
      el('circle', { class: 'm-hit', r: 20 }, g);
      el('rect', { class: 'm-sq', x: -9, y: -9, width: 18, height: 18, rx: 3, transform: 'rotate(45)' }, g);
      label(g, S.mark, 'm-mk');
      add({ g: g, w: P(S.ll), prio: 95, minS: 0, txt: S.n, size: 13.5, side: S.side, lab: label(g, S.n, 'm-lab m-lab--sup'), key: k, layer: 'fournisseurs', mr: 13, full: S.n, short: k === 'tonnellerie' ? 'Tonnellerie' : 'Verrerie' });
    });

    /* repères de routes et de rivière */
    function shield(t, ll, minS, rot) {
      var g = el('g', { class: 'm-shield' }, gS);
      el('rect', { x: -15, y: -8.5, width: 30, height: 17, rx: 4 }, g); label(g, t, 'm-sh').setAttribute('y', 4);
      add({ g: g, w: P(ll), prio: 20, minS: minS, size: 0, shield: true, layer: 'routes', w2: 34, h2: 20 });
    }
    shield('A4', [3.12, 48.985], 0); shield('A4', [3.585, 49.103], 9); shield('A26', [3.92, 49.38], 0);
    shield('D1003', [3.50, 49.0585 - .0035], 22); shield('A4', [3.345, 49.058], 24);
    var ex = el('g', { class: 'm-exit' }, gS);
    el('circle', { r: 6 }, ex); label(ex, '20', 'm-sh').setAttribute('y', 3.4);
    add({ g: ex, w: P(EXIT20), prio: 30, minS: 24, size: 0, shield: true, layer: 'routes', w2: 16, h2: 16, exitLab: label(ex, 'Sortie Château-Thierry', 'm-lab m-lab--s') });
    ex.lastChild.setAttribute('x', 12); ex.lastChild.setAttribute('y', -8);

    var rl = [];
    [[3.15, .5, 'La Marne', 0], [3.60, 6, 'La Marne', 1], [3.78, 6, 'La Marne', 2], [3.46, 22, 'La Marne', 3]].forEach(function (r) {
      var i = 0, best = 1e9, k;
      for (k = 0; k < MARNE.length; k++) { var dd = Math.abs(MARNE[k][0] - r[0]); if (dd < best) { best = dd; i = k; } }
      var a = P(MARNE[Math.max(0, i - 1)]), b = P(MARNE[Math.min(MARNE.length - 1, i + 1)]);
      var g = el('g', { class: 'm-rv' }, gS), t = label(g, r[2], 'm-rtxt');
      add({ g: g, w: P(MARNE[i]), prio: 12, minS: r[1], size: 0, river: Math.atan2(b[1] - a[1], b[0] - a[0]) / RAD, layer: 'marne', rtxt: t, w2: 60, h2: 18 });
    });
    var vt = el('g', { class: 'm-vt' }, gS), vtt = label(vt, 'Vallée de la Marne · AOC Champagne', 'm-vtxt');
    add({ g: vt, w: P([3.74, 49.0]), prio: 8, minS: 5, size: 0, layer: 'vignoble', w2: 220, h2: 18, vt: true });
    [['Montagne de Reims', [4.04, 49.14]], ['Côte des Blancs', [4.0, 48.93]], ['Côte de Sézanne', [3.74, 48.74]]].forEach(function (z) {
      var g = el('g', { class: 'm-vt' }, gS); label(g, z[0], 'm-vtxt');
      add({ g: g, w: P(z[1]), prio: 6, minS: 0, size: 0, layer: 'vignoble', w2: 130, h2: 16, vt: true, maxS: 11 });
    });

    /* ---------- Vue, rendu ---------- */
    var layersOff = {}, selected = null, active = false, raf = 0;
    function worldToScreen(w) { return [W / 2 + (w[0] - view.x) * view.s, H / 2 + (w[1] - view.y) * view.s]; }
    function nice(v) { var p = Math.pow(10, Math.floor(Math.log(v) / Math.LN10)), m = v / p; return (m >= 5 ? 5 : m >= 2 ? 2 : 1) * p; }

    var reserved = [];
    function calcReserved() {
      reserved = []; var sr = svg.getBoundingClientRect();
      ['.map__levels', '.map__zoom', '.map__scale', '.map__north'].forEach(function (q) { var e = wrap.querySelector(q); if (!e) return; var r = e.getBoundingClientRect(); if (!r.width) return; reserved.push([r.left - sr.left - 4, r.top - sr.top - 4, r.width + 8, r.height + 8]); });
    }
    var ALT = { l: ['l', 'r', 't', 'b'], r: ['r', 'l', 't', 'b'], t: ['t', 'b', 'r', 'l'], b: ['b', 't', 'r', 'l'], br: ['br', 'r', 'l', 't'], tr: ['tr', 'tl'], trb: ['trb'] };
    function geo(it, side, x, y) {
      var wd = it.txt.length * it.size * (it.wk || .5) + 8, ht = it.size * 1.15 + 3, dx = 11, dy = 0, anchor = 'start';
      if (side === 'l') { dx = -11; anchor = 'end'; }
      else if (side === 't') { dx = 0; dy = -12; anchor = 'middle'; }
      else if (side === 'b') { dx = 0; dy = it.size + 8; anchor = 'middle'; }
      else if (side === 'tr') { dx = 30; dy = -4; }
      else if (side === 'tl') { dx = -30; dy = -4; anchor = 'end'; }
      else if (side === 'br') { dx = 14; dy = 4; }
      else if (side === 'trb') { dx = 30; dy = 17; }
      var ty = dy + (side === 'r' || side === 'l' ? it.size * .34 : 0);
      var rx = x + (anchor === 'end' ? dx - wd : anchor === 'middle' ? dx - wd / 2 : dx), ry = y + ty - it.size * .82;
      return { side: side, dx: dx, ty: ty, anchor: anchor, r: [rx, ry, wd, ht] };
    }
    function render() {
      raf = 0;
      if (!W || !H) return;
      var s = view.s, tx = W / 2 - view.x * s, ty = H / 2 - view.y * s;
      gW.setAttribute('transform', 'translate(' + tx.toFixed(2) + ' ' + ty.toFixed(2) + ') scale(' + s.toFixed(4) + ')');
      svg.setAttribute('data-z', s < 9 ? 'r' : s < 32 ? 'm' : 'l');
      svg.style.setProperty('--rw', clamp(s * .06, 2.2, 9).toFixed(2) + 'px');
      svg.style.setProperty('--rc', clamp(s * .06 + 4, 5, 14).toFixed(2) + 'px');
      svg.style.setProperty('--rd', clamp(s * .05, 2.2, 7).toFixed(2) + 'px');
      svg.style.setProperty('--ro', clamp(s * .03, 1.6, 4).toFixed(2) + 'px');
      /* placement des textes avec évitement des chevauchements */
      var placed = reserved.slice(), list = items.slice().sort(function (a, b) { return (b.key && b.key === selected ? 1000 : b.prio) - (a.key && a.key === selected ? 1000 : a.prio); });
      var mk = [];
      list.forEach(function (it) {
        if (!it.mr || layersOff[it.layer]) return;
        var sc0 = worldToScreen(it.w); if (sc0[0] < -40 || sc0[0] > W + 40 || sc0[1] < -40 || sc0[1] > H + 40) return;
        mk.push({ o: it, r: [sc0[0] - it.mr, sc0[1] - it.mr, it.mr * 2, it.mr * 2] });
      });
      list.forEach(function (it) {
        var sc = worldToScreen(it.w), x = sc[0], y = sc[1];
        var off = layersOff[it.layer] || s < it.minS || (it.maxS && s > it.maxS) || x < -80 || x > W + 80 || y < -40 || y > H + 40;
        it.g.style.display = off ? 'none' : '';
        if (off) return;
        var rot = '';
        if (it.river !== undefined) {
          var a = it.river; if (a > 90) a -= 180; if (a < -90) a += 180; rot = ' rotate(' + a.toFixed(1) + ')';
        }
        it.g.setAttribute('transform', 'translate(' + x.toFixed(1) + ' ' + y.toFixed(1) + ')' + rot);
        var w, h, rx, ry;
        if (it.lab) {
          var cand = ALT[it.side] || [it.side], chosen = null, lastRect = null;
          if (it.short) { var nm = W < 560 ? it.short : it.full; if (it.txt !== nm) { it.txt = nm; it.lab.textContent = nm; it.lab.removeAttribute('data-sd'); } }
          for (var ci = 0; ci < cand.length && !chosen; ci++) {
            var g0 = geo(it, cand[ci], x, y), r0 = g0.r, ok = r0[0] > 6 && r0[0] + r0[2] < W - 6 && r0[1] > 4 && r0[1] + r0[3] < H - 4;
            if (ok) { for (var mi = 0; mi < mk.length; mi++) { if (mk[mi].o === it) continue; var m0 = mk[mi].r; if (r0[0] < m0[0] + m0[2] + 3 && r0[0] + r0[2] + 3 > m0[0] && r0[1] < m0[1] + m0[3] + 2 && r0[1] + r0[3] + 2 > m0[1]) { ok = false; break; } } }
            if (ok) { for (var i = 0; i < placed.length; i++) { var p = placed[i]; if (r0[0] < p[0] + p[2] + 3 && r0[0] + r0[2] + 3 > p[0] && r0[1] < p[1] + p[3] + 2 && r0[1] + r0[3] + 2 > p[1]) { ok = false; break; } } }
            if (ok) chosen = g0; else if (!lastRect) lastRect = g0;
          }
          if (!chosen && it.key && it.key === selected) chosen = lastRect;
          if (chosen) {
            var tag = chosen.side + it.minS;
            if (it.lab.getAttribute('data-sd') !== tag) { it.lab.setAttribute('x', chosen.dx); it.lab.setAttribute('y', chosen.ty); it.lab.setAttribute('text-anchor', chosen.anchor); it.lab.setAttribute('data-sd', tag); }
            it.lab.style.display = ''; placed.push(chosen.r);
          } else it.lab.style.display = 'none';
        } else if (it.w2) {
          w = it.w2; h = it.h2; rx = x - w / 2; ry = y - h / 2;
          if (it.river !== undefined) { var ar = it.river * RAD, ca = Math.abs(Math.cos(ar)), sa = Math.abs(Math.sin(ar)); w = ca * it.w2 + sa * it.h2 + 4; h = sa * it.w2 + ca * it.h2 + 4; rx = x + Math.sin(ar) * 9 - w / 2; ry = y - Math.cos(ar) * 9 - h / 2; }
          var hid = false;
          for (var j = 0; j < placed.length; j++) { var q = placed[j]; if (rx < q[0] + q[2] && rx + w > q[0] && ry < q[1] + q[3] && ry + h > q[1]) { hid = true; break; } }
          it.g.style.display = hid ? 'none' : '';
          if (!hid) placed.push([rx, ry, w, h]);
        }
      });
      /* échelle */
      var len = nice(110 / s), px = len * s;
      if (scaleEl) { scaleEl.firstElementChild.style.width = px.toFixed(0) + 'px'; scaleEl.lastElementChild.textContent = len >= 1 ? len + ' km' : (len * 1000) + ' m'; }
      /* boutons de niveau */
      var lv = s > 45 ? 'local' : s < 8 ? 'region' : null;
      $$('[data-level]', wrap).forEach(function (b) { var on = b.getAttribute('data-level') === curLevel && Math.abs(Math.log(s / lvS) ) < .08; b.classList.toggle('is-on', on); b.setAttribute('aria-pressed', on ? 'true' : 'false'); });
    }
    var curLevel = 'local', lvS = 80;
    function req() { if (!raf) raf = window.requestAnimationFrame(render); }
    function clampView() {
      view.s = clamp(view.s, sMin, sMax);
      view.x = clamp(view.x, -105, 110); view.y = clamp(view.y, -75, 70);
    }

    var flyId = 0;
    function flyTo(t, dur) {
      if (flyId) { window.cancelAnimationFrame(flyId); flyId = 0; }
      t.s = clamp(t.s, sMin, sMax);
      if (CA.reduce || !dur) { view.x = t.x; view.y = t.y; view.s = t.s; clampView(); req(); return; }
      var a = { x: view.x, y: view.y, s: view.s }, t0 = null;
      (function step(now) {
        if (t0 === null) t0 = now;
        var k = Math.min(1, (now - t0) / dur), e = k < .5 ? 4 * k * k * k : 1 - Math.pow(-2 * k + 2, 3) / 2;
        view.s = Math.exp(Math.log(a.s) + (Math.log(t.s) - Math.log(a.s)) * e);
        view.x = a.x + (t.x - a.x) * e; view.y = a.y + (t.y - a.y) * e;
        clampView(); render();
        if (k < 1) flyId = window.requestAnimationFrame(step); else flyId = 0;
      })(performance.now());
    }
    function fit(pts, padX, padY) {
      var x0 = 1e9, x1 = -1e9, y0 = 1e9, y1 = -1e9;
      pts.forEach(function (p) { x0 = Math.min(x0, p[0]); x1 = Math.max(x1, p[0]); y0 = Math.min(y0, p[1]); y1 = Math.max(y1, p[1]); });
      var s = Math.min((W - 2 * padX) / Math.max(x1 - x0, .4), (H - 2 * padY) / Math.max(y1 - y0, .4));
      return { x: (x0 + x1) / 2, y: (y0 + y1) / 2, s: clamp(s, sMin, sMax) };
    }
    var LEVELS = {
      local: function () { var narrow = W < 560; return fit([[narrow ? -1.5 : -2.4, -2.4], [narrow ? 1.5 : 2.4, 3.1]], 24, 24); },
      fournisseurs: function () { var a = P(SPOTS.tonnellerie.ll), b = P(SPOTS.verrerie.ll); return fit([[0, 0], a, b], W < 560 ? 56 : 170, 90); },
      region: function () { return fit([P([2.33, 49.0]), P([4.42, 49.0]), [0, -34], [0, 30]], 14, 14); }
    };
    function goLevel(name, dur) {
      curLevel = name; var t = LEVELS[name](); lvS = t.s; flyTo(t, dur === undefined ? 1500 : dur);
    }

    function size() {
      var r = svg.getBoundingClientRect();
      if (!r.width || !r.height) return false;
      var first = !W;
      W = r.width; H = r.height; calcReserved();
      svg.setAttribute('viewBox', '0 0 ' + W.toFixed(0) + ' ' + H.toFixed(0));
      sMin = Math.max(2.4, W / 200);
      if (first) { var t = LEVELS.region(); view.x = t.x; view.y = t.y; view.s = t.s; lvS = t.s; }
      req();
      return first;
    }

    /* ---------- Fiches ---------- */
    function showCard(k) {
      var S = SPOTS[k]; if (!S) return;
      var d = km(HOME, S.ll), b = pt(cap(HOME, S.ll));
      card.textContent = '';
      var left = document.createElement('div');
      var tag = document.createElement('span'); tag.className = 'map__tag'; tag.textContent = S.tag;
      var h = document.createElement('h3'); h.textContent = S.n;
      left.appendChild(tag); left.appendChild(h);
      var right = document.createElement('div');
      var p = document.createElement('p');
      if (k === 'home') p.textContent = 'Coordonnées de référence : ' + dms(HOME[1], 'N', 'S') + ' · ' + dms(HOME[0], 'E', 'O') + '. L\'emplacement réel envisagé se situe à proximité de ce point, et non exactement dessus : le cercle autour du repère indique une marge d\'environ 400 m.';
      else p.textContent = (S.addr ? S.addr + '. ' : '') + S.text;
      right.appendChild(p);
      var m = document.createElement('p'); m.className = 'map__meta';
      if (k !== 'home') m.appendChild(document.createTextNode('À vol d\'oiseau depuis l\'implantation : ≈ ' + (d < 10 ? fr(d, 1) : fr(Math.round(d), 0)) + ' km, cap ' + pt(cap(HOME, S.ll)) + (S.approx ? ' · position à l\'échelle de la commune. ' : '. ')));
      var a = document.createElement('a'); a.href = S.osm; a.target = '_blank'; a.rel = 'noopener'; a.textContent = 'Voir sur OpenStreetMap';
      m.appendChild(a); right.appendChild(m);
      card.appendChild(left); card.appendChild(right);
    }
    function select(k, move) {
      selected = k;
      $$('.m-home,.m-port,.m-sup', svg).forEach(function (g) { g.classList.toggle('is-sel', g.getAttribute('data-id') === k); });
      $$('[data-place]', wrap.parentNode).forEach(function (b) { b.classList.toggle('is-on', b.getAttribute('data-place') === k); });
      $$('.m-link', svg).forEach(function (l) { l.classList.toggle('is-sel', l.getAttribute('data-k') === k || (k === 'port' && l.classList.contains('m-link--port'))); });
      showCard(k);
      if (move !== false && CA.sfx) CA.sfx.play('ping');
      if (move === false) { req(); return; }
      if (k === 'home') { goLevel('local', 1100); }
      else if (k === 'port') { curLevel = 'local'; var t = fit([[0, 0], P(SPOTS.port.ll)], W < 560 ? 60 : 160, 80); lvS = t.s; flyTo(t, 1100); }
      else { var w = P(SPOTS[k].ll); curLevel = 'none'; flyTo(fit([[0, 0], w], W < 560 ? 54 : 150, 90), 1300); }
      req();
    }
    function bind(g) {
      g.addEventListener('click', function () { if (!moved) select(g.getAttribute('data-id')); });
      g.addEventListener('keydown', function (e) { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); select(g.getAttribute('data-id')); } });
    }
    $$('.m-home,.m-port,.m-sup', svg).forEach(bind);
    $$('[data-place]', wrap.parentNode).forEach(function (b) { b.addEventListener('click', function () { select(b.getAttribute('data-place')); }); });
    $$('[data-dist]', wrap.parentNode).forEach(function (s) {
      var S = SPOTS[s.getAttribute('data-dist')]; if (!S) return;
      var d = km(HOME, S.ll); s.textContent = '≈ ' + (d < 10 ? fr(d, 1) : fr(Math.round(d), 0)) + ' km';
    });

    /* ---------- Couches ---------- */
    var gmap = { marne: ['.g-marne'], routes: ['.g-routes'], rail: ['.g-rail'], vignoble: ['.g-vin'], fournisseurs: ['.g-four'] };
    $$('[data-layer]', wrap).forEach(function (b) {
      b.addEventListener('click', function () {
        var on = b.getAttribute('aria-pressed') !== 'true', k = b.getAttribute('data-layer');
        b.setAttribute('aria-pressed', on ? 'true' : 'false'); b.classList.toggle('is-on', on);
        layersOff[k] = !on;
        (gmap[k] || []).forEach(function (q) { var g = svg.querySelector(q); if (g) g.style.display = on ? '' : 'none'; });
        if (k === 'fournisseurs') $$('.m-link', svg).forEach(function (l) { l.style.display = on ? '' : 'none'; });
        req();
      });
    });

    /* ---------- Zoom et déplacement ---------- */
    function zoomAt(px, py, factor) {
      var ns = clamp(view.s * factor, sMin, sMax); if (ns === view.s) return;
      var wx = view.x + (px - W / 2) / view.s, wy = view.y + (py - H / 2) / view.s;
      view.s = ns; view.x = wx - (px - W / 2) / ns; view.y = wy - (py - H / 2) / ns;
      clampView(); curLevel = 'none'; req();
    }
    $$('[data-zoom]', wrap).forEach(function (b) {
      b.addEventListener('click', function () {
        var z = b.getAttribute('data-zoom');
        if (z === 'reset') { select('home'); return; }
        var k = z === 'in' ? 1.7 : 1 / 1.7, ns = clamp(view.s * k, sMin, sMax);
        curLevel = 'none'; flyTo({ x: view.x, y: view.y, s: ns }, 420);
      });
    });
    $$('[data-level]', wrap).forEach(function (b) { b.addEventListener('click', function () { goLevel(b.getAttribute('data-level')); }); });

    var ptrs = {}, nPtr = 0, drag = null, pinch = null, moved = false, hintT = 0;
    function showHint(t) {
      if (!hint) return; hint.textContent = t; hint.classList.add('is-on');
      window.clearTimeout(hintT); hintT = window.setTimeout(function () { hint.classList.remove('is-on'); }, 1600);
    }
    svg.addEventListener('pointerdown', function (e) {
      if (e.button !== undefined && e.button !== 0) return;
      ptrs[e.pointerId] = { x: e.clientX, y: e.clientY }; nPtr++;
      active = true; wrap.classList.add('is-active');
      if (flyId) { window.cancelAnimationFrame(flyId); flyId = 0; }
      if (nPtr === 1) { drag = { x: e.clientX, y: e.clientY, vx: view.x, vy: view.y, cap: false }; moved = false; }
      else if (nPtr === 2) {
        var ks = Object.keys(ptrs), a = ptrs[ks[0]], b = ptrs[ks[1]];
        pinch = { d: Math.hypot(a.x - b.x, a.y - b.y), s: view.s }; drag = null; moved = true;
      }
    });
    svg.addEventListener('pointermove', function (e) {
      if (!ptrs[e.pointerId]) return;
      ptrs[e.pointerId] = { x: e.clientX, y: e.clientY };
      var r = svg.getBoundingClientRect();
      if (pinch && nPtr >= 2) {
        var ks = Object.keys(ptrs), a = ptrs[ks[0]], b = ptrs[ks[1]];
        var d = Math.hypot(a.x - b.x, a.y - b.y), mx = (a.x + b.x) / 2 - r.left, my = (a.y + b.y) / 2 - r.top;
        zoomAt(mx, my, (pinch.s * d / pinch.d) / view.s); return;
      }
      if (!drag) return;
      var dx = e.clientX - drag.x, dy = e.clientY - drag.y;
      if (!drag.cap && Math.abs(dx) + Math.abs(dy) > 5) { drag.cap = true; moved = true; svg.classList.add('is-dragging'); try { svg.setPointerCapture(e.pointerId); } catch (err) { /* ignoré */ } }
      if (!drag.cap) return;
      view.x = drag.vx - dx / view.s; view.y = drag.vy - dy / view.s; clampView(); curLevel = 'none'; req();
    });
    function up(e) {
      if (ptrs[e.pointerId]) { delete ptrs[e.pointerId]; nPtr = Math.max(0, nPtr - 1); }
      if (nPtr < 2) pinch = null;
      if (nPtr === 0) { drag = null; svg.classList.remove('is-dragging'); window.setTimeout(function () { moved = false; }, 0); }
    }
    svg.addEventListener('pointerup', up); svg.addEventListener('pointercancel', up);
    wrap.addEventListener('pointerleave', function (e) { if (e.pointerType === 'mouse') { active = false; wrap.classList.remove('is-active'); } });
    svg.addEventListener('wheel', function (e) {
      if (!(e.ctrlKey || e.metaKey || active)) { showHint('Cliquez sur la carte, ou Ctrl + molette, pour zoomer'); return; }
      e.preventDefault();
      var r = svg.getBoundingClientRect();
      zoomAt(e.clientX - r.left, e.clientY - r.top, Math.exp(-e.deltaY * (e.deltaMode === 1 ? .05 : .0018)));
    }, { passive: false });
    svg.addEventListener('dblclick', function (e) {
      var r = svg.getBoundingClientRect(), px = e.clientX - r.left, py = e.clientY - r.top;
      var wx = view.x + (px - W / 2) / view.s, wy = view.y + (py - H / 2) / view.s;
      curLevel = 'none'; flyTo({ x: wx - (px - W / 2) / (view.s * 2), y: wy - (py - H / 2) / (view.s * 2), s: view.s * 2 }, 420);
    });
    svg.addEventListener('keydown', function (e) {
      var st = 70 / view.s, k = e.key;
      if (k === '+' || k === '=') { flyTo({ x: view.x, y: view.y, s: view.s * 1.5 }, 260); curLevel = 'none'; }
      else if (k === '-' || k === '_') { flyTo({ x: view.x, y: view.y, s: view.s / 1.5 }, 260); curLevel = 'none'; }
      else if (k === 'ArrowLeft') { view.x -= st; }
      else if (k === 'ArrowRight') { view.x += st; }
      else if (k === 'ArrowUp') { view.y -= st; }
      else if (k === 'ArrowDown') { view.y += st; }
      else if (k === 'Home' || k === '0') { select('home'); }
      else return;
      e.preventDefault(); clampView(); req();
    });

    /* ---------- Premier affichage : de la région vers l'implantation ---------- */
    var intro = false;
    function maybeIntro() {
      if (intro || !W) return; intro = true;
      wrap.classList.add('is-drawn');
      select('home', false);
      goLevel('region', 0);
      window.setTimeout(function () { goLevel('local', CA.reduce ? 0 : 2800); }, CA.reduce ? 0 : 500);
    }
    var visible = false;
    if ('IntersectionObserver' in window) {
      new IntersectionObserver(function (en) { visible = en[0].isIntersecting; if (visible && W) maybeIntro(); }, { threshold: .25 }).observe(wrap);
    } else visible = true;
    var lastW = 0;
    var onSize = function () {
      var first = size();
      if (W && Math.abs(W - lastW) > 40) { lastW = W; if (intro) goLevel(curLevel === 'none' ? 'local' : curLevel, 0); }
      if (first && visible) maybeIntro();
    };
    if ('ResizeObserver' in window) new ResizeObserver(onSize).observe(svg);
    window.addEventListener('resize', onSize);
    CA.on('ca:view', function () { window.setTimeout(onSize, 30); });
    onSize();
  });
})();
