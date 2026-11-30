/* CHAMP ART — fly.js
   « Ajouter à ma sélection » : la bouteille quitte son emplacement, décrit un arc et tombe dans l'icône du panier.
   Position recalculée à chaque image (la barre se compacte au défilement), uniquement transform/opacity, aucun blocage de la navigation. */
(function () {
  'use strict';
  var CA = window.CA, $ = CA.$, $$ = CA.$$, clamp = CA.clamp;
  var IMG = { crystal: 'assets/img/crystal-640.webp', obsidienne: 'assets/img/obsidienne-640.webp', meteore: 'assets/img/meteore-640.webp' };
  function lerp(a, b, t) { return a + (b - a) * t; }
  function eio(t) { return t < .5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2; }

  function targetEl() {
    var list = $$('#top [data-cart-count]');
    for (var i = 0; i < list.length; i++) { if (list[i].getClientRects().length) return list[i]; }
    return null;
  }
  function center(el) { var r = el.getBoundingClientRect(); return [r.left + r.width / 2, r.top + r.height / 2]; }

  /* Point de départ : la vignette de la carte cliquée, sinon la bouteille de la page si elle est visible, sinon le bouton */
  function start(btn) {
    var vh = window.innerHeight, img = null, card = btn.closest('.pick__item, .prod');
    if (card) img = $('img', card);
    else { var v = CA.view && CA.view(); if (v) { var b = $('[data-bottle] img', v) || $('.stage__scene.is-on img', v); if (b) { var rr = b.getBoundingClientRect(); if (rr.width && rr.top < vh * .7 && rr.bottom > vh * .3) img = b; } } }
    var br = btn.getBoundingClientRect(), c, w;
    if (img) { var r = img.getBoundingClientRect(); c = [r.left + r.width / 2, r.top + r.height / 2]; w = clamp(r.width * .55, 78, 150); }
    else { c = [br.left + br.width / 2, br.top + br.height / 2]; w = 64; }
    return { c: c, w: w };
  }

  function ring(at, delay, size) {
    var r = document.createElement('i'); r.className = 'fly-ring'; r.style.left = at[0] + 'px'; r.style.top = at[1] + 'px'; document.body.appendChild(r);
    var a = r.animate([{ transform: 'scale(.5)', opacity: .95 }, { transform: 'scale(' + (size || 3.2) + ')', opacity: 0 }], { duration: 700, delay: delay, easing: 'cubic-bezier(.2,.7,.3,1)', fill: 'both' });
    a.onfinish = function () { r.remove(); };
  }
  function sparks(at) {
    for (var i = 0; i < 9; i++) {
      var s = document.createElement('i'); s.className = 'fly-spark'; s.style.left = at[0] + 'px'; s.style.top = at[1] + 'px'; document.body.appendChild(s);
      var ang = (i / 9) * 6.283 + Math.random() * .6, d = 20 + Math.random() * 26, sz = .6 + Math.random() * .8;
      var a = s.animate([{ transform: 'translate(0,0) scale(' + sz + ')', opacity: 1 }, { transform: 'translate(' + (Math.cos(ang) * d).toFixed(1) + 'px,' + (Math.sin(ang) * d + 8).toFixed(1) + 'px) scale(0)', opacity: 0 }], { duration: 520 + Math.random() * 260, easing: 'cubic-bezier(.15,.7,.3,1)', fill: 'both' });
      a.onfinish = (function (el) { return function () { el.remove(); }; })(s);
    }
  }

  /* opts : { id, btn, delay, onland } -> true si l'envol est lancé */
  function launch(o) {
    var tEl = targetEl();
    if (!tEl || CA.reduce || document.hidden || !o.btn) return false;
    var st = start(o.btn), D = window.innerWidth < 720 ? 880 : 1020, w = st.w, h = w * 1.5;
    var el = document.createElement('div'); el.className = 'fly'; el.style.width = w + 'px'; el.style.height = h + 'px'; el.style.opacity = '0';
    var im = new Image(); im.src = IMG[o.id] || IMG.crystal; im.alt = ''; im.width = 640; im.height = 960; el.appendChild(im); el.setAttribute('aria-hidden', 'true');
    var ghosts = [0, 1, 2].map(function (k) { var g = document.createElement('div'); g.className = 'fly-ghost'; g.style.width = w + 'px'; g.style.height = h + 'px'; g.style.opacity = '0'; g.setAttribute('aria-hidden', 'true'); document.body.appendChild(g); return g; });
    document.body.appendChild(el);
    var S = st.c, t0 = 0, delay = o.delay || 0, done = false, tc = center(tEl), landed = false;
    var endScale = clamp(26 / w, .12, .3);
    if (CA.sfx) window.setTimeout(function () { CA.sfx.play('lift', { dur: D / 1000 }); }, delay);

    function pos(u) {         /* u : 0..1 sur le vol ; renvoie [x, y, échelle, rotation, opacité] */
      var T = tc, e = eio(u), dx = T[0] - S[0], dy = T[1] - S[1], d = Math.hypot(dx, dy) || 1;
      var nx = dy / d, ny = -dx / d; if (ny > 0) { nx = -nx; ny = -ny; }          /* normale orientée vers le haut */
      var bulge = d * .26 + 30, cx = (S[0] + T[0]) / 2 + nx * bulge, cy = (S[1] + T[1]) / 2 + ny * bulge;
      var q = 1 - e, x = q * q * S[0] + 2 * q * e * cx + e * e * T[0], y = q * q * S[1] + 2 * q * e * cy + e * e * T[1];
      var sc = lerp(1.1, endScale * 1.6, e); if (e > .86) sc = lerp(endScale * 1.6, endScale * .3, (e - .86) / .14);
      var rot = lerp(-4, 14, e) + 5 * Math.sin(e * Math.PI), op = e > .9 ? 1 - (e - .9) / .1 : 1;
      return [x, y, sc, rot, op];
    }
    function paint(node, p, k) { node.style.transform = 'translate3d(' + (p[0] - w / 2).toFixed(1) + 'px,' + (p[1] - h / 2).toFixed(1) + 'px,0) rotate(' + p[3].toFixed(1) + 'deg) scale(' + p[2].toFixed(3) + ')'; }
    function land() {
      landed = true; var at = center(tEl);
      ring(at, 0, 3.4); ring(at, 130, 2.4); sparks(at);
      var link = tEl.closest('a'); if (link) { link.classList.remove('is-catch'); void link.offsetWidth; link.classList.add('is-catch'); }
      if (o.onland) o.onland();
    }
    function frame(now) {
      if (!t0) t0 = now + delay;
      var el_ = now - t0;
      if (el_ < 0) { window.requestAnimationFrame(frame); return; }
      tc = center(tEl);
      var lift = 150, u;
      if (el_ < lift) {         /* 1. petit soulèvement avant le départ */
        var a = eio(el_ / lift); el.style.opacity = '1';
        paint(el, [S[0], S[1] - 10 * a, lerp(1, 1.1, a), lerp(0, -4, a), 1]);
        window.requestAnimationFrame(frame); return;
      }
      u = clamp((el_ - lift) / (D - lift));
      var p = pos(u); el.style.opacity = p[4].toFixed(3); paint(el, p);
      for (var g = 0; g < ghosts.length; g++) {   /* traînée : trois images retardées */
        var ug = clamp(u - (g + 1) * .045); if (u < .02 || ug <= 0) { ghosts[g].style.opacity = '0'; continue; }
        var pg = pos(ug); ghosts[g].style.opacity = (pg[4] * (.34 - g * .1)).toFixed(3); paint(ghosts[g], pg);
      }
      if (u >= 1) {
        if (!landed) land();
        el.remove(); ghosts.forEach(function (g2) { g2.remove(); });
        return;
      }
      window.requestAnimationFrame(frame);
    }
    window.requestAnimationFrame(frame);
    return true;
  }

  CA.fly = { launch: launch };
})();
