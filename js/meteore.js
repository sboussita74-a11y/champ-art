/* CHAMP ART — meteore.js
   Page Météore : (1) la trajectoire, une étoile dessinée sur canvas qui suit le défilement
   et fait apparaître quatre stations ; (2) l'atelier du geste, une toile où l'on trace un ruban au pinceau.
   Tout est dessiné en code à partir des photographies de la maison, aucune vidéo. */
(function () {
  'use strict';
  var CA = window.CA, $ = CA.$, $$ = CA.$$, clamp = CA.clamp;
  function rnd(a, b) { return a + Math.random() * (b - a); }
  function lerp(a, b, t) { return a + (b - a) * t; }

  /* =====================================================================
     1. Trajectoire
     ===================================================================== */
  var PTS = [[.015, .955], [.10, .86], [.21, .70], [.32, .52], [.45, .41], [.57, .50], [.67, .66], [.78, .58], [.89, .34], [1.08, .05]];
  var ANCH = [[.20, .66], [.40, .46], [.60, .52], [.84, .46]];

  function catmull(p, n) {
    var out = [], i, k, a, b, c, d, t, t2, t3;
    for (i = 0; i < p.length - 1; i++) {
      a = p[Math.max(0, i - 1)]; b = p[i]; c = p[i + 1]; d = p[Math.min(p.length - 1, i + 2)];
      for (k = 0; k < n; k++) {
        t = k / n; t2 = t * t; t3 = t2 * t;
        out.push([
          .5 * (2 * b[0] + (-a[0] + c[0]) * t + (2 * a[0] - 5 * b[0] + 4 * c[0] - d[0]) * t2 + (-a[0] + 3 * b[0] - 3 * c[0] + d[0]) * t3),
          .5 * (2 * b[1] + (-a[1] + c[1]) * t + (2 * a[1] - 5 * b[1] + 4 * c[1] - d[1]) * t2 + (-a[1] + 3 * b[1] - 3 * c[1] + d[1]) * t3)
        ]);
      }
    }
    out.push(p[p.length - 1]);
    return out;
  }

  var SAMPLES = catmull(PTS, 40), LEN = [0], TOTAL = 0;
  (function () {
    for (var i = 1; i < SAMPLES.length; i++) {
      /* longueur mesurée avec le rapport d'aspect moyen 16:9, pour une vitesse visuelle régulière */
      var dx = (SAMPLES[i][0] - SAMPLES[i - 1][0]) * 1.78, dy = SAMPLES[i][1] - SAMPLES[i - 1][1];
      TOTAL += Math.sqrt(dx * dx + dy * dy); LEN.push(TOTAL);
    }
  })();
  var THRESH = ANCH.map(function (a) {
    var best = 1e9, bi = 0;
    SAMPLES.forEach(function (s, i) { var d = Math.pow((s[0] - a[0]) * 1.78, 2) + Math.pow(s[1] - a[1], 2); if (d < best) { best = d; bi = i; } });
    return LEN[bi] / TOTAL - .015;
  });

  function at(s) {            /* s : fraction 0..1 de la longueur */
    var target = clamp(s) * TOTAL, lo = 0, hi = LEN.length - 1;
    while (hi - lo > 1) { var m = (lo + hi) >> 1; if (LEN[m] <= target) lo = m; else hi = m; }
    var f = (target - LEN[lo]) / Math.max(1e-6, LEN[hi] - LEN[lo]);
    return [lerp(SAMPLES[lo][0], SAMPLES[hi][0], f), lerp(SAMPLES[lo][1], SAMPLES[hi][1], f)];
  }

  var T = null;
  function setupTraj(view) {
    var sec = $('[data-traj]', view);
    if (!sec) { T = null; return; }
    if (T && T.sec === sec) { T.layout(); return; }
    var cv = $('[data-traj-cv]', sec), field = $('.mx-traj__field', sec), ctx = cv.getContext('2d'), figs = $$('[data-st]', sec);
    var stars = []; for (var si = 0; si < 80; si++) stars.push({ x: Math.random(), y: Math.random(), r: rnd(.4, 1.4), p: rnd(0, 6.28), a: rnd(.15, .5) });
    var st = { sec: sec, stars: stars, live: false, w: 0, h: 0, dpr: 1, cur: 0, tgt: 0, vis: false, sparks: [], shown: [false, false, false, false], run: false, last: 0 };
    st.layout = function () {
      var want = !CA.reduce && window.innerWidth >= 860 && window.innerHeight >= 520;
      if (want !== st.live) {
        st.live = want; sec.classList.toggle('is-live', want);
        figs.forEach(function (f) { f.classList.toggle('is-on', !want); });
        st.shown = [false, false, false, false];
      }
      if (!want) return;
      var r = field.getBoundingClientRect(); st.dpr = Math.min(window.devicePixelRatio || 1, 2);
      st.w = Math.max(1, r.width); st.h = Math.max(1, r.height);
      cv.width = Math.round(st.w * st.dpr); cv.height = Math.round(st.h * st.dpr);
      ctx.setTransform(st.dpr, 0, 0, st.dpr, 0, 0);
      st.read(); st.cur = st.tgt; st.draw(0);
    };
    st.read = function () {
      var r = sec.getBoundingClientRect(), vh = window.innerHeight, p = clamp(-r.top / Math.max(1, sec.offsetHeight - vh));
      st.p = p;
      var k = clamp(p / .9); st.tgt = k * k * (3 - 2 * k);
      sec.classList.toggle('is-late', p > .04);
    };
    st.draw = function (dt) {
      if (!st.live) return;
      var w = st.w, h = st.h, s = st.cur, i, q, a, b;
      ctx.clearRect(0, 0, w, h);
      function X(pt) { return pt[0] * w; } function Y(pt) { return pt[1] * h; }
      /* ciel : de petites étoiles qui scintillent doucement */
      var tw = performance.now() / 1400;
      for (i = 0; i < st.stars.length; i++) { q = st.stars[i]; ctx.fillStyle = 'rgba(243,222,176,' + (q.a * (.55 + .45 * Math.sin(tw + q.p))).toFixed(3) + ')'; ctx.beginPath(); ctx.arc(q.x * w, q.y * h, q.r, 0, 6.283); ctx.fill(); }
      /* tracé fantôme de la trajectoire complète */
      ctx.save(); ctx.setLineDash([2, 11]); ctx.lineWidth = 1.2; ctx.strokeStyle = 'rgba(216,186,124,.28)'; ctx.beginPath();
      for (i = 0; i < SAMPLES.length; i += 2) { if (i) ctx.lineTo(X(SAMPLES[i]), Y(SAMPLES[i])); else ctx.moveTo(X(SAMPLES[i]), Y(SAMPLES[i])); }
      ctx.stroke(); ctx.restore();
      /* trace persistante, fine, derrière l'étoile */
      var n = 90, head = at(s);
      ctx.lineCap = 'round'; ctx.lineJoin = 'round';
      ctx.lineWidth = 1.4; ctx.strokeStyle = 'rgba(216,186,124,.42)'; ctx.beginPath();
      for (i = 0; i <= n; i++) { q = at(s * i / n); if (i) ctx.lineTo(X(q), Y(q)); else ctx.moveTo(X(q), Y(q)); }
      ctx.stroke();
      /* queue de comète : plus large et plus claire vers la tête */
      var tail = Math.max(.0001, Math.min(s, .2)), segs = 40;
      ctx.globalCompositeOperation = 'lighter';
      for (i = 0; i < segs; i++) {
        var t0 = i / segs, t1 = (i + 1) / segs;
        a = at(s - tail * (1 - t0)); b = at(s - tail * (1 - t1));
        var al = Math.pow(t1, 1.7), c = t1 < .55 ? '179,36,63' : t1 < .85 ? '216,186,124' : '255,238,200';
        ctx.strokeStyle = 'rgba(' + c + ',' + (al * .85).toFixed(3) + ')'; ctx.lineWidth = 1.2 + 9 * t1 * t1;
        ctx.beginPath(); ctx.moveTo(X(a), Y(a)); ctx.lineTo(X(b), Y(b)); ctx.stroke();
      }
      /* étincelles */
      var moving = Math.abs(st.tgt - st.cur) > .0004;
      if (moving && st.sparks.length < 110) {
        for (i = 0; i < 2; i++) st.sparks.push({ x: X(head), y: Y(head), vx: rnd(-1.4, 1.4) - 0.5, vy: rnd(-1.2, 1.6), r: rnd(.6, 2.2), l: 1, d: rnd(.012, .03), c: Math.random() < .4 ? '179,36,63' : Math.random() < .5 ? '216,186,124' : '255,238,200' });
      }
      for (i = st.sparks.length - 1; i >= 0; i--) {
        q = st.sparks[i]; q.x += q.vx; q.y += q.vy; q.vy += .02; q.l -= q.d;
        if (q.l <= 0) { st.sparks.splice(i, 1); continue; }
        ctx.fillStyle = 'rgba(' + q.c + ',' + (q.l * .9).toFixed(3) + ')'; ctx.beginPath(); ctx.arc(q.x, q.y, q.r * (.4 + q.l), 0, 6.283); ctx.fill();
      }
      /* tête */
      var hx = X(head), hy = Y(head), g = ctx.createRadialGradient(hx, hy, 0, hx, hy, 40);
      g.addColorStop(0, 'rgba(255,246,222,.95)'); g.addColorStop(.25, 'rgba(244,214,150,.5)'); g.addColorStop(1, 'rgba(216,186,124,0)');
      ctx.fillStyle = g; ctx.beginPath(); ctx.arc(hx, hy, 40, 0, 6.283); ctx.fill();
      ctx.fillStyle = '#FFF6DE'; ctx.beginPath(); ctx.arc(hx, hy, 4.2, 0, 6.283); ctx.fill();
      ctx.globalCompositeOperation = 'source-over';
    };
    st.stations = function () {
      for (var i = 0; i < figs.length; i++) {
        var on = st.cur >= THRESH[i];
        if (on !== st.shown[i]) {
          st.shown[i] = on; figs[i].classList.toggle('is-on', on);
        }
      }
    };
    st.loop = function (now) {
      if (!st.run) return;
      window.requestAnimationFrame(st.loop);
      if (document.hidden) return;
      var dt = Math.min(48, now - (st.last || now)); st.last = now;
      st.read();
      st.cur += (st.tgt - st.cur) * Math.min(1, .0055 * dt + .02);
      if (Math.abs(st.tgt - st.cur) < .00025) st.cur = st.tgt;
      st.stations(); st.draw(dt);
    };
    st.start = function () { if (st.run) return; st.run = true; st.last = 0; window.requestAnimationFrame(st.loop); };
    st.stop = function () { st.run = false; };
    if ('IntersectionObserver' in window) {
      new IntersectionObserver(function (en) {
        st.vis = en[0].isIntersecting;
        if (st.vis && st.live) st.start(); else st.stop();
      }, { rootMargin: '10% 0px' }).observe(sec);
    }
    T = st; st.layout();
    if (st.live) st.start();
  }

  /* =====================================================================
     2. Atelier du geste
     ===================================================================== */
  var PAL = {
    or: ['#D8BA7C', '#B8894A', '#C9A15B', '#F3E8D7', '#E8C98A'],
    rubis: ['#B3243F', '#D4415A', '#7A1A2D', '#E9B1A0', '#C4304B'],
    rose: ['#9B2C6B', '#C45A93', '#6A1A4B', '#E6B6CF', '#B04A85']
  };
  function atelier(board) {
    var cv = $('[data-atelier]', board), ctx = cv.getContext('2d'), ph = $('[data-atelier-ph]', board);
    var ink = 'or', down = false, st = null, w = 0, h = 0, dpr = 1;
    function size() {
      var r = cv.getBoundingClientRect(); if (!r.width) return;
      var keep = null;
      if (w && cv.width) { keep = document.createElement('canvas'); keep.width = cv.width; keep.height = cv.height; keep.getContext('2d').drawImage(cv, 0, 0); }
      dpr = Math.min(window.devicePixelRatio || 1, 2); w = r.width; h = r.height;
      cv.width = Math.round(w * dpr); cv.height = Math.round(h * dpr);
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      if (keep) { ctx.save(); ctx.setTransform(1, 0, 0, 1, 0, 0); ctx.drawImage(keep, 0, 0); ctx.restore(); }
    }
    function colors() {
      var a = ink === 'mix' ? PAL.or.concat(PAL.rubis, PAL.rose) : PAL[ink], out = [];
      for (var i = 0; i < 16; i++) out.push(a[Math.floor(Math.random() * a.length)]);
      return out;
    }
    function pos(e) { var r = cv.getBoundingClientRect(); return [e.clientX - r.left, e.clientY - r.top]; }
    function seg(a, b, wa, wb, nrmA, nrmB, rA, rB, fast) {
      var N = st.cols.length, i, o0, o1;
      for (i = 0; i < N; i++) {
        if (fast > .5 && Math.random() < fast * .45) continue;        /* pinceau sec : des brins sautent à vitesse élevée */
        var k = i / (N - 1) - .5;
        o0 = k * wa * rA; o1 = k * wb * rB;
        ctx.strokeStyle = st.cols[i]; ctx.globalAlpha = .55 + .4 * (1 - Math.abs(k) * 1.2) * (.6 + .4 * ((i * 7) % 5) / 4);
        ctx.lineWidth = .8 + ((i * 13) % 7) / 7 * 1.9;
        ctx.beginPath(); ctx.moveTo(a[0] + nrmA[0] * o0, a[1] + nrmA[1] * o0); ctx.lineTo(b[0] + nrmB[0] * o1, b[1] + nrmB[1] * o1); ctx.stroke();
      }
      ctx.globalAlpha = 1;
    }
    function begin(e) {
      if (e.button > 0) return;
      var p = pos(e); down = true; cv.setPointerCapture && cv.setPointerCapture(e.pointerId);
      st = { x: p[0], y: p[1], nx: 0, ny: 1, w: 8, cols: colors(), dist: 0 };
      board.classList.add('is-used'); ctx.lineCap = 'round';
      if (CA.sfx) CA.sfx.play('brush');
      e.preventDefault();
    }
    function move(e) {
      if (!down || !st) return;
      var p = pos(e), dx = p[0] - st.x, dy = p[1] - st.y, d = Math.sqrt(dx * dx + dy * dy);
      if (d < 1.2) return;
      var nrm = [-dy / d, dx / d];
      /* le trait s'élargit quand on ralentit, s'affine quand on accélère */
      var wTarget = clamp(40 - d * 1.5, 9, 40) * (w < 520 ? .7 : 1), wNew = lerp(st.w, wTarget, .35);
      var steps = Math.max(1, Math.ceil(d / 7)), prev = [st.x, st.y], pw = st.w, pn = [st.nx, st.ny], pr = clamp(st.dist / 70), i;
      if (st.dist === 0) { pn = nrm; }
      for (i = 1; i <= steps; i++) {
        var t = i / steps, cur = [st.x + dx * t, st.y + dy * t], cw = lerp(pw, wNew, t), cn = [lerp(pn[0], nrm[0], t), lerp(pn[1], nrm[1], t)];
        var ramp = clamp((st.dist + d * t) / 70);
        seg(prev, cur, pw, cw, pn, cn, pr, ramp, clamp(d / 46));
        prev = cur; pw = cw; pn = cn; pr = ramp;
      }
      if (Math.random() < .5 && d > 4) {          /* quelques paillettes lancées à côté du trait */
        ctx.fillStyle = PAL.or[Math.floor(Math.random() * 3)]; ctx.globalAlpha = rnd(.4, .9);
        ctx.beginPath(); ctx.arc(p[0] + rnd(-26, 26), p[1] + rnd(-26, 26), rnd(.6, 1.8), 0, 6.283); ctx.fill(); ctx.globalAlpha = 1;
      }
      st.x = p[0]; st.y = p[1]; st.nx = nrm[0]; st.ny = nrm[1]; st.w = wNew; st.dist += d;
    }
    function end() { down = false; st = null; }
    cv.addEventListener('pointerdown', begin);
    cv.addEventListener('pointermove', move);
    cv.addEventListener('pointerup', end); cv.addEventListener('pointercancel', end); cv.addEventListener('pointerleave', function () { if (!down) return; });
    $$('[data-ink]', board).forEach(function (b) {
      b.addEventListener('click', function () {
        ink = b.getAttribute('data-ink');
        $$('[data-ink]', board).forEach(function (o) { var on = o === b; o.classList.toggle('is-on', on); o.setAttribute('aria-pressed', on ? 'true' : 'false'); });
      });
    });
    var clr = $('[data-atelier-clear]', board.parentNode);
    if (clr) clr.addEventListener('click', function () {
      ctx.save(); ctx.setTransform(1, 0, 0, 1, 0, 0); ctx.clearRect(0, 0, cv.width, cv.height); ctx.restore();
      board.classList.remove('is-used');
    });
    if ('ResizeObserver' in window) {
      var lastW = 0; new ResizeObserver(function () { var r = cv.getBoundingClientRect(); if (Math.abs(r.width - lastW) > 1) { lastW = r.width; size(); } }).observe(cv);
    } else { size(); window.addEventListener('resize', size); }
    size();
  }

  CA.onInit(function () {
    $$('.mx-atelier__board').forEach(atelier);
    CA.on('view', function (d) {
      if (d.id === 'meteore') {
        setupTraj(d.el);
        window.setTimeout(function () { if (T) T.layout(); }, 350);
      } else if (T) { T.stop(); }
    });
    var rt = 0;
    window.addEventListener('resize', function () { window.clearTimeout(rt); rt = window.setTimeout(function () { if (T && CA.current === 'meteore') { T.layout(); if (T.live && T.vis) T.start(); } }, 160); });
  });
})();
