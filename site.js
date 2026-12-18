// HOTU, page de présentation. Aucune dépendance, aucun stockage, aucun appel réseau.
// Le défilement reste celui du navigateur : on lit la position, on ne capte ni la molette ni le doigt.
(function () {
  'use strict';
  var html = document.documentElement;
  var anim = html.classList.contains('anim');
  var $ = function (s, r) { return (r || document).querySelector(s); };
  var $$ = function (s, r) { return Array.prototype.slice.call((r || document).querySelectorAll(s)); };
  var clamp = function (x, a, b) { return x < a ? a : x > b ? b : x; };
  var lisse = function (x) { x = clamp(x, 0, 1); return x * x * (3 - 2 * x); };
  var lerp = function (a, b, t) { return a + (b - a) * t; };
  var NS = '\u202F'; // fine insécable des milliers
  var milliers = function (n) { return String(Math.round(n)).replace(/\B(?=(\d{3})+(?!\d))/g, NS); };

  // ── Apparition des titres : la classe « vu » lance l'étirement des lignes (site.css) ──
  if (anim && 'IntersectionObserver' in window) {
    var io = new IntersectionObserver(function (entrees) {
      entrees.forEach(function (e) { if (e.isIntersecting) { e.target.classList.add('vu'); io.unobserve(e.target); } });
    }, { rootMargin: '0px 0px -12% 0px' });
    $$('.titre').forEach(function (t) { if (!t.closest('.temps') && t.id !== 't-fruit') io.observe(t); });
  } else {
    $$('.titre').forEach(function (t) { t.classList.add('vu'); });
  }

  // ── La barre du haut : disparaît quand on descend, revient en pastille quand on remonte ──
  var barre = $('#barre'), dernierY = window.scrollY;
  function majBarre() {
    var y = window.scrollY, d = y - dernierY;
    if (y < 40) { barre.classList.remove('cachee', 'pastille'); }
    else if (d > 4) { barre.classList.add('cachee'); }
    else if (d < -4) { barre.classList.remove('cachee'); barre.classList.add('pastille'); }
    dernierY = y;
  }

  // ── Les arcs du premier écran tournent de quelques degrés avec le défilement (de −1° à +3,8°) ──
  var hero = $('.hero');
  function majHero() {
    if (!anim) return;
    var h = hero.offsetHeight || 1;
    hero.style.setProperty('--tour', (clamp(window.scrollY / h, 0, 1.2) * 4 - 1).toFixed(2) + 'deg');
  }
  // Ordinateur : l'espace entre l'émeraude et le lagon (38°) est tourné vers le petit texte (jamais d'arc derrière).
  var arcsHero = $('.hero-arcs');
  function orienterHero() {
    if (!arcsHero || window.innerWidth < 900) { hero.style.setProperty('--base', '19deg'); return; }
    var b = arcsHero.getBoundingClientRect(), cx = b.left + b.width / 2, cy = b.top + b.height / 2;
    var R = b.width * 26 / 68, bande = b.width * 3.5 / 68 + 12, amin = 1e9, amax = -1e9;
    $$('.hero-sous, .hero .appel .bouton, .bientot').forEach(function (el) {
      var rg = document.createRange(); rg.selectNodeContents(el);
      var boites = el.classList.contains('bouton') ? [el.getBoundingClientRect()] : rg.getClientRects();
      Array.prototype.forEach.call(boites, function (r) {
        for (var i = 0; i <= 16; i++) for (var j = 0; j <= 3; j++) {
          var x = r.left + r.width * i / 16, y = r.top + r.height * j / 3;
          if (Math.abs(Math.sqrt((x - cx) * (x - cx) + (y - cy) * (y - cy)) - R) > bande) continue;
          var a = Math.atan2(y - cy, x - cx) * 180 / Math.PI; if (a < 0) a += 360;
          amin = Math.min(amin, a); amax = Math.max(amax, a);
        }
      });
    });
    hero.style.setProperty('--base', (amin > amax ? 68 : (amin + amax) / 2 - 90).toFixed(1) + 'deg');
  }

  // ══════════ La méthode ══════════
  // Une scène épinglée. Tout ce qui est dessiné est une fonction pure de p (0 à 1) : on peut aller et venir,
  // défiler vite, arriver au milieu par une ancre ou redimensionner, l'image est toujours la même pour un même p.
  var M = { sec: $('#methode') };
  M.scene = $('.scene', M.sec);
  M.svg = $('.scene-fond', M.sec);
  M.or = $('.sf-or', M.sec);
  M.lueur = $('.sf-lueur', M.sec);
  M.arcs = {};
  $$('.sf-arc', M.sec).forEach(function (c) { M.arcs[c.getAttribute('data-nom')] = c; });
  M.suite = $('#besoins');
  M.accroche = $('.accroche', M.sec);
  M.centre = $('.centre', M.sec);
  M.centreN = $('.centre-n', M.sec);
  M.centreL = $('.centre-l', M.sec);
  M.temps = $$('.temps', M.sec);
  M.place = $('.anneau-place', M.sec);
  M.liste = $('.temps-liste', M.sec);

  // Calendrier en centièmes d'écran de défilement épinglé (406, comme .en-scene). La feuille Besoins (−140vh) est
  // sous la scène, cachée, dès 366 : la goutte l'ouvre de 366 à 400.
  var L = 406, f = function (a) { return a.map(function (x) { return x / L; }); };
  var T = {
    accroche: f([57, 72]),     // la phrase d'accroche s'éteint, avant que le temps 1 ne paraisse (74)
    bascule: f([30, 80]),      // le doré se resserre et devient l'anneau
    besoins: f([144, 195]),    // l'arc lagon prend sa part
    plaisirs: f([216, 265]),   // l'arc émeraude prend la sienne
    rend: f([285, 302]),       // besoins et plaisirs rendent ce qui n'a pas servi : un petit arc doré naît…
    soude: f([318, 341]),      // … puis rejoint l'or
    goutte: f([366, 400]),     // la goutte lagon s'ouvre sur la feuille Besoins et remplit l'écran
    textes: f([74, 140, 210, 280]) // passage d'un temps au suivant (le texte paraît juste avant que son arc bouge)
  };
  var P = 320000, PARTS = { lagon: 165000 / P, emeraude: 75000 / P, rendL: 6700 / P, rendE: 4500 / P };
  var RETOUR = 11200;
  var LIBELLES = [null, ['au coffre', '#FFBE3D'], ['pour vos besoins', '#1CC3D7'], ['pour vos plaisirs', '#3BCF83'], ['de retour au coffre', '#FFBE3D']];
  var seg = function (p, ab) { return clamp((p - ab[0]) / (ab[1] - ab[0]), 0, 1); };

  // Pose des arcs dans le sens des aiguilles depuis le haut. jn[i] : écart entre segs[i] et le suivant (1 = G, 0 = soudés).
  // J : longueur d'axe qui garde au moins G entre deux bouts ronds. Un arc trop court naît dans l'écart.
  function poser(R, S, G, segs, jn) {
    var C = 2 * Math.PI * R, J = 2 * R * Math.asin(Math.min(1, (G + S) / (2 * R))) - S, K = J + S, n = segs.length, res = { C: C, J: J }, a = 0;
    for (var i = 0; i < n; i++) {
      var nom = segs[i][0], f = segs[i][1], sg = jn[(i + n - 1) % n] * K, sd = jn[i] * K;
      if (f > 0.99999) res[nom] = { plein: true, w: S };
      else if (f * C - J > 0.3) { var E = f * C - (sg + sd) / 2 + S, w = Math.min(S, E); res[nom] = { w: w, L: E - w, debut: a * C + sg / 2 - S / 2 + w / 2 }; }
      a += f;
    }
    return res;
  }
  M.poser = poser;

  function mesurerScene() {
    // Hauteur du plus grand des quatre textes : sur téléphone, l'anneau et le texte forment un bloc centré dans l'écran.
    var hb = 0; M.temps.forEach(function (t) { hb = Math.max(hb, t.offsetHeight); });
    M.sec.style.setProperty('--bloc', Math.ceil(hb) + 'px');
    var rs = M.scene.getBoundingClientRect(), rp = M.place.getBoundingClientRect(), ra = M.accroche.getBoundingClientRect();
    M.W = rs.width; M.H = rs.height;
    M.cx = rp.left - rs.left + rp.width / 2;
    M.cy = rp.top - rs.top + rp.height / 2;
    // La bascule part du milieu de la phrase d'accroche : le trou s'ouvre dans le texte.
    M.ax = ra.left - rs.left + ra.width / 2;
    M.ay = ra.top - rs.top + ra.height / 2;
    M.R = rp.width / 2.31; M.S = M.R * 0.31; M.G = M.S * 0.24;
    M.svg.setAttribute('viewBox', '0 0 ' + M.W.toFixed(1) + ' ' + M.H.toFixed(1));
    M.sec.style.setProperty('--cx', M.cx.toFixed(1) + 'px');
    M.sec.style.setProperty('--cy', M.cy.toFixed(1) + 'px');
    M.sec.style.setProperty('--fc', (M.R * 0.2).toFixed(1) + 'px');
    Object.keys(M.arcs).forEach(function (k) { M.arcs[k].setAttribute('cx', M.cx.toFixed(2)); M.arcs[k].setAttribute('cy', M.cy.toFixed(2)); });
  }
  // Distance d'un point au coin de l'écran le plus loin : le rayon qui couvre tout l'écran.
  function loin(x, y) { return Math.hypot(Math.max(x, M.W - x), Math.max(y, M.H - y)) + 2; }

  function progresScene() {
    var r = M.sec.getBoundingClientRect(), total = M.sec.offsetHeight - M.scene.offsetHeight;
    return { p: total > 0 ? clamp(-r.top / total, 0, 1) : 0, haut: r.top };
  }

  var etatTemps = -1;
  function dessinerScene(p) {
    var R = M.R, S = M.S;
    // 1. La bascule : un seul cercle (centre, r, épaisseur) qui va de tout l'écran à l'anneau ; le trou s'ouvre dans la phrase.
    var tb = seg(p, T.bascule);
    if (tb < 1) {
      var k = lisse(tb), bx = lerp(M.ax, M.cx, k), by = lerp(M.ay, M.cy, k);
      var ext = lerp(loin(M.ax, M.ay), R + S / 2, k), int = lerp(0, R - S / 2, lisse((tb - 0.3) / 0.7));
      [M.or, M.lueur].forEach(function (c) {
        c.setAttribute('cx', bx.toFixed(2)); c.setAttribute('cy', by.toFixed(2));
        c.setAttribute('r', ((ext + int) / 2).toFixed(2)); c.setAttribute('stroke-width', (ext - int).toFixed(2));
      });
      var g = $('#scene-lueur');
      g.setAttribute('cx', bx.toFixed(1)); g.setAttribute('cy', by.toFixed(1)); g.setAttribute('r', Math.min(ext * 0.9, by).toFixed(1)); // la lueur s'éteint avant le haut : aucun raccord visible avec le premier écran
      M.lueur.style.opacity = (1 - lisse(tb * 1.6)).toFixed(3);
      M.or.style.display = ''; M.lueur.style.display = '';
      for (var n in M.arcs) M.arcs[n].style.display = 'none';
      M.pose = {};
    } else {
      M.or.style.display = 'none'; M.lueur.style.display = 'none';
      // 2. Les parts : le lagon, puis l'émeraude, puis un petit arc doré (ce qui est rendu) qui se soude à l'or.
      var u = lisse(seg(p, T.rend)), m = lisse(seg(p, T.soude));
      var fl = PARTS.lagon * lisse(seg(p, T.besoins)) - PARTS.rendL * u;
      var fe = PARTS.emeraude * lisse(seg(p, T.plaisirs)) - PARTS.rendE * u;
      var fr = (PARTS.rendL + PARTS.rendE) * u;
      var C = 2 * Math.PI * R, J = 2 * R * Math.asin(Math.min(1, (M.G + S) / (2 * R))) - S;
      var o = Math.min(1, (fl * C) / J); // l'or ne s'ouvre qu'à mesure que le lagon prend sa part
      var pose = poser(R, S, M.G, [['or', 1 - fl - fe - fr], ['retour', fr], ['emeraude', fe], ['lagon', fl]], [o * (1 - m), 1, 1, o]);
      for (var nom in M.arcs) {
        var c = M.arcs[nom], a = pose[nom];
        if (!a) { c.style.display = 'none'; continue; }
        c.style.display = '';
        c.setAttribute('r', R.toFixed(2));
        c.setAttribute('stroke-width', a.w.toFixed(2));
        if (a.plein) { c.removeAttribute('stroke-dasharray'); c.removeAttribute('transform'); continue; }
        c.setAttribute('stroke-dasharray', Math.max(0.001, a.L).toFixed(2) + ' ' + (pose.C + S).toFixed(2));
        c.setAttribute('transform', 'rotate(' + (-90 + (a.debut / pose.C) * 360).toFixed(3) + ' ' + M.cx.toFixed(2) + ' ' + M.cy.toFixed(2) + ')');
      }
      M.fl = fl; M.pose = pose;
    }
    // Le texte d'accroche est encre sur or : la nuit l'efface en passant. Il s'éteint quand l'anneau se ferme.
    M.accroche.style.opacity = (1 - seg(p, T.accroche)).toFixed(3);
    M.accroche.style.visibility = p > T.accroche[1] ? 'hidden' : '';

    // 3. Le texte du temps change un peu avant son arc ; le montant et son libellé, eux, ne changent qu'au moment où
    //    l'arc paraît (jamais « 0 XPF pour vos besoins » sur un anneau tout doré, ni « +0 XPF »).
    var X = T.textes, i = p < X[0] ? 0 : p < X[1] ? 1 : p < X[2] ? 2 : p < X[3] ? 3 : 4;
    M.centre.style.opacity = seg(p, f([70, 86])).toFixed(3);
    var vb = 165000 * lisse(seg(p, T.besoins)), vp = 75000 * lisse(seg(p, T.plaisirs)), vr = RETOUR * lisse(seg(p, [T.rend[0], T.soude[1]]));
    var po = M.pose || {}, c = po.retour ? 4 : po.emeraude ? 3 : po.lagon ? 2 : 1, v = [0, P, vb, vp, vr][c];
    M.centreN.textContent = (c === 4 ? '+' : '') + milliers(Math.round(v / 100) * 100);
    if (c !== M.etatCentre) {
      M.etatCentre = c;
      M.centreL.textContent = LIBELLES[c][0];
      M.centre.style.setProperty('--teinte', LIBELLES[c][1]);
    }
    if (i !== etatTemps) {
      etatTemps = i;
      M.temps.forEach(function (t, j) { t.classList.toggle('actif', j + 1 === i); });
    }

    // 4. La sortie : la goutte part du milieu de l'arc lagon et grandit jusqu'à remplir l'écran. C'est une fenêtre
    //    ronde sur la feuille Besoins, déjà en place sous la scène : son titre et son téléphone sont dans la goutte.
    var tg = seg(p, T.goutte);
    // La goutte naît lagon : le titre et le téléphone n'y paraissent qu'à mesure qu'elle grandit.
    // Côte à côte (900 px et plus), le titre de la feuille attend que le texte du temps 4 soit parti : jamais l'un sur l'autre.
    M.suite.style.setProperty('--revele-t', window.innerWidth >= 900 ? lisse((tg - 0.45) / 0.3).toFixed(3) : '1');
    M.suite.style.setProperty('--revele', lisse((tg - 0.25) / 0.35).toFixed(3));
    M.liste.style.opacity = (1 - lisse((tg - 0.2) / 0.3)).toFixed(3); // le texte du temps 4 s'efface pendant que la goutte le couvre
    if (tg >= 1) M.suite.style.clipPath = '';
    else {
      var fl0 = M.fl || PARTS.lagon, ang = (1 - fl0 / 2) * 2 * Math.PI - Math.PI / 2; // milieu de la part lagon
      var gx = M.cx + R * Math.cos(ang), gy = M.cy + R * Math.sin(ang);
      var e = tg < 0.5 ? 4 * tg * tg * tg : 1 - Math.pow(-2 * tg + 2, 3) / 2;
      var r = tg > 0 ? lerp(S / 2, loin(gx, gy) + 2, e) : 0, haut = M.suite.getBoundingClientRect().top;
      M.suite.style.clipPath = 'circle(' + r.toFixed(1) + 'px at ' + gx.toFixed(1) + 'px ' + (gy - haut).toFixed(1) + 'px)';
    }
    M.couleur = p < 55 / L ? '#FFBE3D' : tg >= 0.75 ? '#1CC3D7' : '#0A1222';
  }

  function majScene() {
    if (!M.actif) return;
    var pr = progresScene();
    M.p = pr.p;
    dessinerScene(pr.p);
  }

  // ══════════ Le fruit : les trois arcs arrivent de loin, tournent et se rejoignent ══════════
  var F = { sec: $('#porter') };
  F.scene = $('.fruit-scene', F.sec);
  F.svg = $('.fruit-dessin', F.sec);
  F.g = $('.fruit-g', F.sec);
  F.arcs = $$('.fa', F.sec).map(function (el) { var a = el.getAttribute('data-a').split(',').map(Number); return { el: el, a0: a[0], a1: a[1] }; });
  F.feuilles = $$('.ff', F.sec);
  F.place = $('.fruit-fixe', F.sec);
  F.titre = $('#t-fruit');

  function arcChemin(a0, a1) {
    // Arc du logo (centre 100,32 ; rayon 26), dans le sens des aiguilles, de a0 à a1 (degrés).
    var r = 26, d = Math.PI / 180;
    var x0 = 100 + r * Math.cos(a0 * d), y0 = 32 + r * Math.sin(a0 * d), x1 = 100 + r * Math.cos(a1 * d), y1 = 32 + r * Math.sin(a1 * d);
    return 'M' + x0.toFixed(3) + ' ' + y0.toFixed(3) + 'A26 26 0 ' + (a1 - a0 > 180 ? 1 : 0) + ' 1 ' + x1.toFixed(3) + ' ' + y1.toFixed(3);
  }
  function mesurerFruit() {
    var rs = F.scene.getBoundingClientRect(), rp = F.place.getBoundingClientRect();
    F.W = rs.width; F.H = rs.height;
    F.svg.setAttribute('viewBox', '0 0 ' + F.W.toFixed(1) + ' ' + F.H.toFixed(1));
    // La place du logo final : le carré de .fruit-fixe (viewBox 56 -22 88 88), donc 1 unité = largeur / 88.
    F.u = rp.width / 88;
    F.px = rp.left - rs.left + (100 - 56) * F.u;
    F.py = rp.top - rs.top + (32 + 22) * F.u;
    // Au départ, l'anneau est immense : ses arcs traversent l'écran et en sortent par les bords.
    F.s0 = Math.max(1, (Math.max(F.W, F.H) * 0.42) / (26 * F.u));
  }
  function dessinerFruit(p) {
    var e = lisse(seg(p, [0, 0.7]));
    var s = Math.pow(F.s0, 1 - e);             // échelle : de l'immense au logo
    var rot = lerp(-150, 0, e);                 // les arcs tournent en arrivant
    var lam = lerp(0.45, 1, lisse(seg(p, [0.08, 0.6]))); // longueur des arcs : de 45 % à 100 %
    var ep = lerp(0.4, 1, e);                  // épaisseur relative : moins épaisse quand c'est immense
    // Le centre monte un peu en arrivant.
    var dx = 0, dy = lerp(F.H * 0.12, 0, e);
    F.g.setAttribute('transform', 'translate(' + (F.px + dx).toFixed(2) + ' ' + (F.py + dy).toFixed(2) + ') scale(' + (s * F.u).toFixed(4) + ') rotate(' + rot.toFixed(2) + ') translate(-100 -32)');
    F.arcs.forEach(function (a) {
      var m = (a.a0 + a.a1) / 2, h = ((a.a1 - a.a0) / 2) * lam;
      a.el.setAttribute('d', arcChemin(m - h, m + h));
      a.el.setAttribute('stroke-width', (12 * ep).toFixed(3));
    });
    // Les deux feuilles poussent depuis leur pied.
    var f = lisse(seg(p, [0.64, 0.84]));
    F.feuilles.forEach(function (el, j) {
      var bx = j ? 98.4 : 101.6, by = -1.2, ang = (j ? 1 : -1) * 18 * (1 - f);
      el.setAttribute('transform', 'translate(' + bx + ' ' + by + ') rotate(' + ang.toFixed(2) + ') scale(' + f.toFixed(4) + ') translate(' + -bx + ' ' + -by + ')');
    });
    if (p > 0.58 && !F.titre.classList.contains('vu')) F.titre.classList.add('vu');
    if (p < 0.4 && F.titre.classList.contains('vu')) F.titre.classList.remove('vu');
    F.sec.classList.toggle('mur', p > 0.6);
  }
  function majFruit() {
    if (!F.actif) return;
    var r = F.sec.getBoundingClientRect(), h = F.scene.offsetHeight, total = F.sec.offsetHeight - h;
    // Le mouvement commence quand la feuille entre par le bas ; les arcs se rejoignent pendant l'épinglage.
    var p = clamp((h - r.top) / (total + h), 0, 1);
    dessinerFruit(p);
  }

  // ── Le chiffre du Coffre compte quand il entre dans l'écran ──
  function compter(el) {
    var fin = +el.getAttribute('data-fin'), t0 = null, n = milliers(fin).length;
    function pas(t) {
      if (t0 === null) t0 = t;
      var x = clamp((t - t0) / 1600, 0, 1), e = 1 - Math.pow(1 - x, 4), s = milliers(Math.round((fin * e) / 1000) * 1000);
      // Les chiffres qui manquent à gauche sont des zéros invisibles : la largeur du nombre ne bouge pas.
      var pad = milliers(fin).slice(0, Math.max(0, n - s.length)).replace(/\d/g, '0');
      el.innerHTML = (pad ? '<i class="fantome">' + pad + '</i>' : '') + s;
      if (x < 1) requestAnimationFrame(pas);
    }
    requestAnimationFrame(pas);
  }
  if (anim && 'IntersectionObserver' in window) {
    var ioC = new IntersectionObserver(function (es) {
      es.forEach(function (e) { if (e.isIntersecting) { compter(e.target); ioC.unobserve(e.target); } });
    }, { threshold: 0.6 });
    $$('.compte').forEach(function (el) { el.innerHTML = '<i class="fantome">' + milliers(+el.getAttribute('data-fin')).slice(0, -1) + '</i>0'; ioC.observe(el); });
  }

  // ── Les détails extraits glissent un peu moins vite que leur téléphone ──
  var extraits = anim ? $$('.extrait') : [];
  function majExtraits() {
    var vh = window.innerHeight;
    extraits.forEach(function (el, i) {
      var r = el.parentNode.getBoundingClientRect();
      if (r.bottom < -200 || r.top > vh + 200) return;
      var d = ((r.top + r.height / 2) - vh / 2) * (i % 2 ? -0.07 : -0.045);
      el.style.setProperty('--dec', d.toFixed(1) + 'px');
    });
  }

  // ── Films : l'image parlante d'abord, pour tous. Le film est demandé après le chargement (premier écran) ou à
  //    l'approche, et ne la remplace qu'en jouant. Jamais avec le mouvement réduit ni en économie de données. ──
  var eco = navigator.connection && navigator.connection.saveData;
  var PAUSE = 'M9 6v12M15 6v12', LIRE = 'M8 5.5v13l11-6.5z';
  function preparerFilm(fig) {
    if (fig.video || fig.film === false) return;
    var ecran = $('.tel-ecran', fig), v = document.createElement('video'), nom = fig.getAttribute('data-nom');
    v.muted = true; v.loop = true; v.playsInline = true; v.preload = 'auto';
    v.setAttribute('muted', ''); v.setAttribute('playsinline', ''); v.setAttribute('aria-hidden', 'true');
    v.className = 'film';
    v.addEventListener('playing', function () { fig.classList.add('joue'); });
    v.addEventListener('error', function () { v.remove(); b.remove(); fig.classList.remove('joue'); fig.video = null; fig.film = false; }, true);
    v.src = fig.getAttribute('data-film');
    ecran.appendChild(v);
    // Un mouvement de plus de cinq secondes : on doit pouvoir l'arrêter. Une pastille ronde, hors de l'écran.
    var b = document.createElement('button');
    b.type = 'button'; b.className = 'film-pause';
    b.innerHTML = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="' + PAUSE + '"/></svg>';
    b.setAttribute('aria-label', 'Mettre en pause le film ' + nom);
    b.addEventListener('click', function () {
      fig.arrete = !fig.arrete;
      b.setAttribute('aria-label', (fig.arrete ? 'Relancer le film ' : 'Mettre en pause le film ') + nom);
      $('path', b).setAttribute('d', fig.arrete ? LIRE : PAUSE);
      b.classList.toggle('arrete', fig.arrete);
      if (fig.arrete) v.pause(); else v.play().catch(function () {});
    });
    fig.appendChild(b);
    fig.video = v;
  }
  function lireFilm(fig, oui) {
    var v = fig.video; if (!v) return;
    if (oui && !fig.arrete) v.play().catch(function () {}); else v.pause();
  }
  if (anim && !eco && 'IntersectionObserver' in window) {
    // Lecture : le téléphone du premier écran dépasse souvent le bas de l'écran, il joue dès qu'un tiers est visible.
    var ioF = new IntersectionObserver(function (es) {
      es.forEach(function (e) { lireFilm(e.target, e.intersectionRatio >= (e.target.classList.contains('tel-hero') ? 0.3 : 0.5)); });
    }, { threshold: [0, 0.3, 0.5] });
    // Chargement : à moins d'un écran du téléphone.
    var ioA = new IntersectionObserver(function (es) {
      es.forEach(function (e) { if (e.isIntersecting) { preparerFilm(e.target); ioA.unobserve(e.target); ioF.unobserve(e.target); ioF.observe(e.target); } });
    }, { rootMargin: '0px 0px 100% 0px' });
    window.addEventListener('load', function () {
      setTimeout(function () { $$('[data-film]').forEach(function (fig) { ioA.observe(fig); }); }, 300);
    });
  }

  // ── La couleur de la barre du navigateur suit la section à l'écran ──
  var meta = $('meta[name="theme-color"]'), sections = $$('[data-couleur]'), couleurActuelle = '';
  function majCouleur() {
    var c = '';
    for (var i = sections.length - 1; i >= 0; i--) {
      var r = sections[i].getBoundingClientRect();
      if (r.top <= 1 && r.bottom > 1) { c = sections[i].getAttribute('data-couleur'); if (sections[i] === M.sec && M.actif) c = M.couleur || c; break; }
    }
    if (c && c !== couleurActuelle) { couleurActuelle = c; meta.setAttribute('content', c); }
  }

  // ── Copier l'adresse (pour qui n'a pas de logiciel de messagerie) ──
  $$('.copier').forEach(function (b) {
    b.addEventListener('click', function () {
      var txt = b.getAttribute('data-copie'), ok = b.parentNode.querySelector('.copie-ok');
      var fini = function () { ok.textContent = 'Adresse copiée.'; setTimeout(function () { ok.textContent = ''; }, 3000); };
      if (navigator.clipboard && navigator.clipboard.writeText) navigator.clipboard.writeText(txt).then(fini, choisir);
      else choisir();
      function choisir() { var s = getSelection(), r = document.createRange(); r.selectNodeContents($('#adresse')); s.removeAllRanges(); s.addRange(r); ok.textContent = 'Adresse sélectionnée\u00A0: copiez-la.'; }
    });
  });

  // ── La rangée des détails (téléphone) : un arrêt du clavier seulement quand elle défile, et ses images chargées
  //    avant d'arriver à l'écran (les cartes du bord ne restent jamais vides). ──
  var defil = $('.defil');
  function majDefil() { if (defil.scrollWidth > defil.clientWidth + 1) defil.setAttribute('tabindex', '0'); else defil.removeAttribute('tabindex'); }
  if ('IntersectionObserver' in window) {
    var ioD = new IntersectionObserver(function (es) {
      if (es[0].isIntersecting) { $$('img', defil).forEach(function (im) { im.loading = 'eager'; }); ioD.disconnect(); }
    }, { rootMargin: '0px 0px 150% 0px' });
    ioD.observe(defil);
  }

  // ── Mise en route ──
  function activer() {
    M.actif = anim;
    F.actif = anim;
    if (anim) {
      M.sec.classList.add('en-scene', 'sans-transition');
      $('#besoins').classList.add('suite');
      F.sec.classList.add('en-fruit');
    }
    mesurer();
    tout();
    // La première image se pose sans transition (arrivée au milieu par une ancre ou un rechargement).
    requestAnimationFrame(function () { requestAnimationFrame(function () { M.sec.classList.remove('sans-transition'); }); });
  }
  function mesurer() { orienterHero(); majDefil(); if (M.actif) mesurerScene(); if (F.actif) mesurerFruit(); }
  function tout() { majBarre(); majHero(); majScene(); majFruit(); majExtraits(); majCouleur(); }

  var demande = false;
  function auDefilement() { if (!demande) { demande = true; requestAnimationFrame(function () { demande = false; tout(); }); } }
  window.addEventListener('scroll', auDefilement, { passive: true });
  var minuterie;
  var largeur = window.innerWidth;
  window.addEventListener('resize', function () {
    // On redessine à chaque événement ; si la largeur change (le téléphone pivote), on garde le même moment de la scène.
    var p0 = M.p, garder = M.actif && window.innerWidth !== largeur && p0 > 0 && p0 < 1;
    largeur = window.innerWidth;
    mesurer();
    if (garder) window.scrollTo(0, M.sec.offsetTop + p0 * (M.sec.offsetHeight - M.scene.offsetHeight));
    tout();
    clearTimeout(minuterie); minuterie = setTimeout(function () { mesurer(); tout(); }, 120);
  });
  // Les polices changent la hauteur des titres, donc la place de l'anneau : on remesure quand elles arrivent.
  if (document.fonts && document.fonts.ready) document.fonts.ready.then(function () { mesurer(); tout(); });
  window.addEventListener('load', function () { mesurer(); tout(); });

  activer();
  window.hotuPret = true;
  window.hotu = { M: M, F: F, T: T, poser: poser, dessinerScene: dessinerScene, mesurer: mesurer, tout: tout };
})();
