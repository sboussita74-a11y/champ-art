/* CHAMP ART — sound.js
   Effets sonores UNIQUEMENT (aucune musique de fond), synthétisés en direct avec la Web Audio API :
   aucun fichier audio, aucune requête réseau. Le son ne démarre qu'après un premier geste du visiteur,
   reste très discret (niveaux mesurés, limiteur de sécurité) et se coupe d'un clic (préférence mémorisée).

   Signature : le tintement d'une flûte de champagne. Deux familles de timbres seulement :
     · le VERRE  — partiels inharmoniques, léger battement de doublet, attaque brève (cristaux, flûte) ;
     · l'OR      — partiels presque harmoniques, doublet très serré (petites notes métalliques, laiton poli).
   Motif de la maison : ré → la (quinte ascendante), repris, allongé ou transposé selon le moment.
   Une gamme pentatonique en ré majeur garde tous les sons accordés entre eux.

   Principe d'usage : peu de sons, jamais au survol ni au simple clic, jamais au défilement.
   Ils ne soulignent que des gestes voulus : changer de page, ajouter à la sélection, avancer dans la commande,
   ouvrir une image, choisir un lieu sur la carte, poser le pinceau, activer le son.
   API : CA.sfx.play(nom, options), CA.sfx.toggle(), CA.sfx.enabled. */
(function () {
  'use strict';
  var CA = window.CA, $ = CA.$, $$ = CA.$$;
  var KEY = 'champart-sfx';
  var ctx = null, bus = null, send = null, noiseBuf = null, master = null;
  var enabled = true, unlocked = false, voices = 0, lastAt = {}, level = 1;
  try { if (window.localStorage.getItem(KEY) === 'off') enabled = false; } catch (e) { /* préférence indisponible */ }

  /* ré majeur pentatonique */
  var N = { D4: 293.66, A4: 440, D5: 587.33, E5: 659.25, Fs5: 739.99, A5: 880, B5: 987.77, D6: 1174.66, E6: 1318.51, Fs6: 1479.98, A6: 1760, B6: 1975.53, D7: 2349.32, Fs7: 2959.96 };
  function rnd(a, b) { return a + Math.random() * (b - a); }
  function clamp(v, a, b) { return Math.max(a, Math.min(b, v)); }

  /* ---------- Moteur ---------- */
  function makeIR(c, sec, decay) {
    var rate = c.sampleRate, len = Math.floor(rate * sec), buf = c.createBuffer(2, len, rate);
    for (var ch = 0; ch < 2; ch++) {
      var d = buf.getChannelData(ch), lp = 0;
      for (var i = 0; i < len; i++) {
        var t = i / len, a = .8 - .7 * t;                                       /* la queue s'assombrit */
        lp += ((Math.random() * 2 - 1) - lp) * a;
        d[i] = lp * Math.pow(1 - t, decay) * (i < rate * .012 ? i / (rate * .012) : 1) * 1.6;
      }
    }
    return buf;
  }
  function makeNoise(c) {
    var len = c.sampleRate * 2, buf = c.createBuffer(1, len, c.sampleRate), d = buf.getChannelData(0), b0 = 0, b1 = 0, b2 = 0;
    for (var i = 0; i < len; i++) {                                              /* bruit rose */
      var w = Math.random() * 2 - 1; b0 = .99765 * b0 + w * .099046; b1 = .963 * b1 + w * .2965164; b2 = .57 * b2 + w * 1.0526913;
      d[i] = (b0 + b1 + b2 + w * .1848) * .22;
    }
    return buf;
  }
  function build(c) {
    var g = {};
    g.bus = c.createGain();
    g.send = c.createGain();
    var conv = c.createConvolver(); conv.buffer = makeIR(c, 2.2, 3.2);
    var wetHp = c.createBiquadFilter(); wetHp.type = 'highpass'; wetHp.frequency.value = 520;   /* queue limpide, sans grave */
    var wet = c.createGain(); wet.gain.value = .36;
    var hp = c.createBiquadFilter(); hp.type = 'highpass'; hp.frequency.value = 160;
    var soft = c.createBiquadFilter(); soft.type = 'lowpass'; soft.frequency.value = 8800; soft.Q.value = .5;   /* adoucit les aigus */
    var lim = c.createDynamicsCompressor(); lim.threshold.value = -6; lim.knee.value = 0; lim.ratio.value = 20; lim.attack.value = .001; lim.release.value = .08;
    g.master = c.createGain(); g.master.gain.value = .8;
    g.bus.connect(hp);
    g.send.connect(conv); conv.connect(wetHp); wetHp.connect(wet); wet.connect(hp);
    hp.connect(soft); soft.connect(lim); lim.connect(g.master); g.master.connect(c.destination);
    g.noise = makeNoise(c);
    return g;
  }
  function use(c, g) { ctx = c; bus = g.bus; send = g.send; noiseBuf = g.noise; master = g.master; }

  function init() {
    if (ctx) return true;
    var AC = window.AudioContext || window.webkitAudioContext; if (!AC) return false;
    var c;
    try { c = new AC({ latencyHint: 'interactive' }); } catch (e) { try { c = new AC(); } catch (e2) { return false; } }
    use(c, build(c));
    return true;
  }

  /* ---------- Briques sonores ---------- */
  function route(node, rev, pan) {
    var out = node;
    if (pan && ctx.createStereoPanner) { var p = ctx.createStereoPanner(); p.pan.value = clamp(pan, -1, 1); node.connect(p); out = p; }
    out.connect(bus);
    if (rev > 0) { var r = ctx.createGain(); r.gain.value = rev; out.connect(r); r.connect(send); }
  }
  function track(src) { voices++; src.onended = function () { voices--; }; }

  /* o : t, f, f2 (glissando), gt, a (attaque), d (extinction), v (volume), rev, pan */
  function tone(o) {
    var t = o.t, osc = ctx.createOscillator(), g = ctx.createGain(), a = o.a || .004; g.gain.value = .0001;
    osc.type = 'sine'; osc.frequency.setValueAtTime(o.f, t);
    if (o.f2) osc.frequency.exponentialRampToValueAtTime(o.f2, t + (o.gt || o.d));
    g.gain.setValueAtTime(.0001, t); g.gain.exponentialRampToValueAtTime(Math.max(o.v * level, .0002), t + a); g.gain.exponentialRampToValueAtTime(.0001, t + a + o.d);
    osc.connect(g); route(g, o.rev || 0, o.pan); osc.start(t); osc.stop(t + a + o.d + .05); track(osc);
  }
  /* bruit filtré très bref : sert uniquement de « touche » (le contact du verre) */
  function touch(t, f, v, d) {
    var src = ctx.createBufferSource(), fl = ctx.createBiquadFilter(), g = ctx.createGain(); g.gain.value = .0001;
    src.buffer = noiseBuf; src.loop = true; fl.type = 'bandpass'; fl.Q.value = 2.6; fl.frequency.value = f;
    g.gain.setValueAtTime(.0001, t); g.gain.exponentialRampToValueAtTime(Math.max(v * level, .0002), t + .0015); g.gain.exponentialRampToValueAtTime(.0001, t + (d || .014));
    src.connect(fl); fl.connect(g); g.connect(bus); src.start(t, Math.random() * 1.2); src.stop(t + (d || .014) + .03); track(src);
  }

  /* VERRE : partiels inharmoniques qui s'éteignent à des vitesses différentes, doublet qui bat doucement */
  var GLASS = [[1, 1, 1], [2.76, .2, .5], [5.4, .06, .26]];
  function glass(f, t, v, d, rev, pan, strike) {
    for (var i = 0; i < GLASS.length; i++) {
      var fr = f * GLASS[i][0]; if (fr > 11000) break;
      tone({ t: t, f: fr, a: .0016, d: d * GLASS[i][2], v: v * GLASS[i][1], rev: rev, pan: pan });
    }
    tone({ t: t, f: f * 1.0017, a: .0016, d: d * .8, v: v * .34, rev: rev, pan: pan });               /* doublet : le « frémissement » du cristal */
    if (strike) touch(t, clamp(f * 3.6, 3800, 7600), v * .16);
  }
  /* OR : petites notes métalliques, presque harmoniques, plus chaudes que le verre */
  var GOLD = [[1, 1, 1], [2.003, .26, .5], [3.99, .1, .28], [6.02, .04, .18]];
  function gold(f, t, v, d, rev, pan) {
    for (var i = 0; i < GOLD.length; i++) {
      var fr = f * GOLD[i][0]; if (fr > 11000) break;
      tone({ t: t, f: fr, a: .002, d: d * GOLD[i][2], v: v * GOLD[i][1], rev: rev, pan: pan });
    }
    tone({ t: t, f: f * 1.0028, a: .002, d: d * .7, v: v * .4, rev: rev, pan: pan });
  }
  /* souffle de verre : deux sons purs en quinte, lente montée, lente extinction (transitions) */
  function veil(t, d, v, f) {
    tone({ t: t, f: f, a: d * .46, d: d * .54, v: v, rev: .55 });
    tone({ t: t, f: f * 1.5, a: d * .5, d: d * .5, v: v * .55, rev: .6 });
    tone({ t: t, f: f * 2.01, a: d * .52, d: d * .48, v: v * .26, rev: .6 });
  }
  /* effervescence : quelques minuscules bulles très haut perchées, presque imperceptibles */
  function fizz(t, n, span, v) {
    for (var i = 0; i < n; i++) {
      var f = rnd(3800, 7000);
      tone({ t: t + rnd(0, span), f: f, f2: f * 1.08, gt: .02, a: .002, d: rnd(.012, .03), v: v * rnd(.4, 1), rev: .5, pan: rnd(-.6, .6) });
    }
  }

  /* ---------- Arrivée sur une page : une courte signature par univers ---------- */
  function arrival(who, t) {
    if (who === 'crystal') {
      glass(N.Fs6, t, .1, 1.7, .8, -.15); glass(N.A6, t + .07, .09, 1.7, .8, .1); glass(N.D7, t + .14, .07, 1.6, .8, .25);
    } else if (who === 'obsidienne') {
      gold(N.D4, t, .15, 2.2, .7); gold(N.A4, t + .13, .08, 1.9, .7);
    } else if (who === 'meteore') {
      [N.E6, N.Fs6, N.A6, N.D7].forEach(function (f, i) { glass(f, t + i * .058, .07 + i * .006, 1.1 + i * .15, .8, i % 2 ? .3 : -.3); });
      fizz(t + .16, 5, .5, .02);
    } else if (who === 'maison') {
      gold(N.D5, t, .11, 1.8, .7); gold(N.A5, t + .1, .07, 1.5, .7);
    } else {
      glass(N.D6, t, .1, 1.5, .75, -.1); glass(N.A6, t + .09, .085, 1.5, .75, .1);              /* le motif de la maison */
    }
  }

  /* ---------- Catalogue (volontairement court) ---------- */
  var S = {
    /* transition : un souffle de verre pendant que le rideau passe… */
    curtain: function (t) { veil(t, .85, .06, N.D5); },
    /* …puis la note d'arrivée de la page */
    arrive: function (t, o) { var who = o.who || 'default'; level *= ({ crystal: .91, obsidienne: .76, meteore: .87, maison: .72 })[who] || 1; arrival(who, t); },
    /* ajout à la sélection : une petite montée pendant que la bouteille s'élève… */
    lift: function (t, o) {
      var D = clamp(o.dur || 1, .5, 1.4);
      gold(N.D6, t, .06, .5, .6, .1); gold(N.Fs6, t + D * .11, .05, .5, .6, .2); gold(N.A6, t + D * .22, .045, .5, .6, .3);
    },
    /* …et le tintement de la flûte quand elle arrive dans le panier */
    land: function (t) {
      var j = rnd(.997, 1.003);
      glass(N.D6 * j, t, .16, 1.7, .8, -.1, true); glass(N.A6 * j, t + .085, .12, 1.7, .85, .12);
      fizz(t + .1, 5, .55, .02);
    },
    step: function (t, o) { gold([N.A5, N.D6, N.Fs6, N.A6][clamp((o.i || 1) - 1, 0, 3)], t, .1, 1, .6); },
    confirm: function (t) {
      [N.D6, N.Fs6, N.A6, N.D7].forEach(function (f, i) { glass(f, t + i * .1, .13 - i * .01, 2.2, .85, (i - 1.5) * .18, i === 0); });
      gold(N.D5, t, .06, 2, .6);
      fizz(t + .3, 10, 1.1, .02);
    },
    error: function (t) { tone({ t: t, f: 466, f2: 440, gt: .1, a: .004, d: .26, v: .1, rev: .3 }); tone({ t: t, f: 932, a: .004, d: .12, v: .03, rev: .3 }); },
    open: function (t) { glass(N.A5, t, .1, 1.2, .7, 0, true); glass(N.A6, t + .07, .04, .9, .7); },
    ping: function (t) { gold(N.A5, t, .1, 1.1, .6); },
    brush: function (t) { glass([N.E6, N.Fs6, N.A6, N.B6][Math.floor(Math.random() * 4)], t, .07, .7, .6, rnd(-.3, .3)); },
    toggleOn: function (t) { glass(N.D6, t, .1, 1.3, .7); glass(N.A6, t + .09, .08, 1.3, .7); }
  };
  S.add = S.land;                                                   /* repli sans animation : même tintement */

  /* Délai minimal entre deux sons du même nom (ms) */
  var MIN = { curtain: 500, arrive: 500, lift: 250, land: 140, step: 150, error: 400, open: 400, ping: 250, brush: 700, toggleOn: 400 };
  /* Niveaux relatifs mesurés (voir tools/sfxtest2.py) : tous les sons restent très en dessous du volume de la navigation */
  var TRIM = { curtain: .178, arrive: .15, lift: .155, land: .183, add: .183, step: .155, confirm: .168, error: .337, open: .116, ping: .157, brush: .224, toggleOn: .116 };

  function play(name, o) {
    if (!enabled || !unlocked || !ctx || !S[name]) return;
    if (ctx.state === 'suspended') { try { ctx.resume(); } catch (e) { /* ignoré */ } }
    var now = performance.now(), gap = MIN[name] || 120;
    if (now - (lastAt[name] || 0) < gap) return;
    if (voices > 40) return;                                        /* jamais de saturation */
    lastAt[name] = now;
    level = TRIM[name] || 1;
    try { S[name](ctx.currentTime + .006, o || {}); } catch (e) { /* un son raté ne doit jamais gêner la navigation */ }
    level = 1;
  }

  /* ---------- État, bouton, premier geste ---------- */
  function paint() {
    $$('[data-sound-toggle]').forEach(function (b) {
      b.setAttribute('aria-pressed', enabled ? 'true' : 'false');
      if (b.classList.contains('top__snd')) b.setAttribute('aria-label', enabled ? 'Couper les effets sonores' : 'Activer les effets sonores');
      var l = $('[data-snd-label]', b); if (l) l.textContent = enabled ? 'Effets sonores : activés' : 'Effets sonores : coupés';
    });
  }
  function toggle() {
    if (enabled) { enabled = false; }                               /* on coupe en silence */
    else { enabled = true; if (!unlocked) unlock(); play('toggleOn'); }
    try { window.localStorage.setItem(KEY, enabled ? 'on' : 'off'); } catch (e) { /* ignoré */ }
    paint();
  }
  function unlock() {
    if (unlocked) { if (ctx && ctx.state === 'suspended') ctx.resume(); return; }
    if (!init()) return;
    try { ctx.resume(); } catch (e) { /* ignoré */ }
    try { var b = ctx.createBuffer(1, 1, 22050), s = ctx.createBufferSource(); s.buffer = b; s.connect(ctx.destination); s.start(0); } catch (e2) { /* amorce iOS */ }
    unlocked = true;
  }

  CA.sfx = {
    play: play, toggle: toggle,
    get enabled() { return enabled; },
    set enabled(v) { enabled = !!v; paint(); },
    /* Mesure hors ligne (tests) : rend un son dans un contexte non temps réel et renvoie crête, RMS, durée audible,
       et, si raw est vrai, les échantillons du canal gauche. trim remplace le niveau relatif du son. */
    _render: function (name, o, secs, raw, trim) {
      var OAC = window.OfflineAudioContext || window.webkitOfflineAudioContext;
      var oc = new OAC(2, Math.ceil(44100 * (secs || 3)), 44100), g = build(oc), save = [ctx, bus, send, noiseBuf, master, enabled, unlocked, voices];
      use(oc, g); unlocked = true; enabled = true;
      level = trim != null ? trim : (TRIM[name] || 1);
      try { S[name](.01, o || {}); } finally { level = 1; }
      return oc.startRendering().then(function (buf) {
        ctx = save[0]; bus = save[1]; send = save[2]; noiseBuf = save[3]; master = save[4]; enabled = save[5]; unlocked = save[6]; voices = save[7];
        var a = buf.getChannelData(0), b = buf.getChannelData(1), pk = 0, sum = 0, last = 0, n = a.length;
        for (var i = 0; i < n; i++) { var m = Math.max(Math.abs(a[i]), Math.abs(b[i])); if (m > pk) pk = m; if (m > .002) last = i; sum += a[i] * a[i] + b[i] * b[i]; }
        var r = { name: name, peak: pk, peakDb: 20 * Math.log10(pk || 1e-9), rmsDb: 10 * Math.log10(sum / (2 * n) || 1e-12), audibleSec: last / 44100, clipped: pk >= .999 };
        if (raw) r.samples = Array.prototype.slice.call(a);
        return r;
      });
    },
    names: function () { return Object.keys(S); }
  };

  /* ---------- Branchements automatiques ---------- */
  CA.onInit(function () {
    paint();
    ['pointerdown', 'keydown', 'touchend'].forEach(function (ev) {
      document.addEventListener(ev, function () { if (enabled) unlock(); }, { passive: true, capture: true });
    });
    /* seul geste géré ici : le bouton d'activation. Aucun son au survol, au simple clic ni au défilement. */
    document.addEventListener('click', function (e) {
      var b = e.target.closest('[data-sound-toggle]'); if (b) { e.preventDefault(); toggle(); }
    });

    /* changement de page : souffle pendant le rideau, note d'arrivée quand la page apparaît */
    CA.on('curtain', function () { play('curtain'); });
    CA.on('view', function (d) {
      if (!d.prev) return;                                          /* pas de son au tout premier affichage */
      play('arrive', { who: d.id === 'crystal' || d.id === 'obsidienne' || d.id === 'meteore' || d.id === 'maison' ? d.id : 'default' });
    });

    document.addEventListener('visibilitychange', function () {
      if (!ctx) return;
      if (document.hidden) { try { ctx.suspend(); } catch (e) { /* ignoré */ } }
      else if (enabled) { try { ctx.resume(); } catch (e2) { /* ignoré */ } }
    });
  });
})();
