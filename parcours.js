// HOTU, « Comment ça marche » : l'anneau de HOTU raconte un mois en quatre étapes, que le visiteur fait avancer.
// Depuis le haut, dans le sens des aiguilles : Épargne (or), Plaisirs (vert), Besoins (lagon), comme dans l'app.
// Une seule règle de lecture : un arc allumé, c'est de l'argent qui est là ; un arc atténué (la piste à 20 %), c'est
// de l'argent dépensé. Chaque ligne du relevé dit l'argent qui se trouve dans sa part ; elle est atténuée à 0 XPF.
// Aucune dépendance, aucune variable globale, aucun stockage, aucune requête.
//
// Principe : l'animation est une fonction pure de l'étape et du temps. etat(n, t) donne tout ce qui s'affiche à
// l'instant t (en ms) de l'étape n (1 à 4) ; ecrire() le pose dans la page (seul écrivain) ; l'horloge ne fait
// qu'avancer t. etat(n, 0) est l'état de fin de l'étape n − 1 ; etat(1, 0) est le départ (anneau vide, le salaire en
// attente). Entrer dans une étape, c'est la jouer, puis tout s'arrête et attend le visiteur. Seule exception : la
// première arrivée du dessin à l'écran (60 % visibles depuis 0,5 s) joue l'étape 1 une fois.
// Invariant, à chaque image : Épargne + Besoins + Plaisirs + déjà dépensé (+ le salaire pas encore arrivé, à
// l'étape 1) = 320 000 XPF, en montants entiers. Les longueurs des arcs suivent les montants.
//
// Interface, sur la racine #parcours :
//   racine.parcours = {
//     durees        [d1, d2, d3, d4], durée de chaque étape (ms)
//     etape()       l'étape affichée (1 à 4)
//     temps()       le temps t dans cette étape
//     etat(n, t)    l'état complet (fonction pure) ; argent(n, t) : seulement les montants
//     placer(n, t)  pose l'étape n à l'instant t, immobile (pour les outils de contrôle)
//     aller(n, o)   va à l'étape n et la joue ; o = { anime: false } : directement l'état de fin
//     pause()       arrête une étape en cours sur son état de fin (le visiteur relance un film) ; ne reprend pas seule
//     lit()         vrai pendant qu'une étape se joue
//   }
// Pendant qu'une étape se joue : la classe « joue » sur la racine ; les événements « parcours:debut » et
// « parcours:fin » (ils remontent) encadrent chaque morceau de lecture (une sortie de l'écran met en pause, le retour
// reprend). site.js s'en sert pour qu'aucun film ne joue en même temps.
// Sans script : les quatre étapes en liste et le dessin fixe de la fin de l'étape 2. « Réduire les animations » :
// les boutons marchent, chaque étape s'affiche directement dans son état de fin, rien ne bouge.
(function () {
  'use strict';
  var racine = document.getElementById('parcours');
  if (!racine || racine.parcours || !racine.querySelector || !window.requestAnimationFrame) return;
  var $ = function (s, r) { return (r || racine).querySelector(s); };
  var $$ = function (s, r) { return Array.prototype.slice.call((r || racine).querySelectorAll(s)); };
  var dessin = $('.parcours-dessin'), suivant = $('.parcours-suivant'), retour = $('.parcours-retour');
  var anneauEl = $('.parcours-anneau'), zone = $('.parcours-zone'), tour = $('.parcours-tour');
  if (!dessin || !suivant || !retour || !anneauEl || !zone || !tour) return;

  // ── Le budget d'exemple (XPF), celui des écrans de l'app ──
  var REV = 320000, BUD_B = 165000, BUD_P = 75000, EPA = REV - BUD_B - BUD_P; // 80 000
  var LOYER = 85000, ELEC = 10400, RESTO = 2500, FIN_B = 4570, FIN_P = 6630;
  var B3 = BUD_B - LOYER - ELEC, P3 = BUD_P - RESTO; // 69 600 et 72 500 à la fin de l'étape 3
  var DUREES = [4200, 5800, 7700, 7200];
  var COUL = { e: [255, 190, 61], b: [28, 195, 215], p: [59, 207, 131], creme: [255, 236, 190] };
  // L'anneau, dans une boîte de 200 × 200 comme dans l'app : rayon 82, épaisseur 14, fente de 4,5 centièmes de tour.
  var R = 82, FENTE = 0.045, TOUR = 2 * Math.PI, CIRC = TOUR * R;
  var L0 = 1 - BUD_B / REV, E0 = EPA / REV; // la jonction Plaisirs | Besoins (en bas), et la fin de l'or
  // Les fenêtres (ms) où l'argent bouge ; le montant suit doux() entre leurs bornes.
  var T = { sal: [900, 3300], bes: [700, 2500], pla: [3200, 4600], loyer: [1700, 2500], elec: [4200, 4700], resto: [6400, 6900], mois: [600, 2600], ret: [4400, 5750] };
  // Étape 4 : le mois passe, « Fin du mois » (2 700–3 000), la pause (3 000–3 800), le centre passe à « Épargne »
  // (3 800–4 100), le retour, un seul mouvement (4 250–5 750), puis « + 11 200 XPF », l'onde, les lignes à 0 s'atténuent.
  var VIRE = [4150, 4400]; // les deux restes virent à l'or, juste avant de glisser vers l'or
  var APRES = [5850, 6250];
  var ATTENUE = 0.72; // opacité d'une ligne vide (au-dessus de 4,5:1 pour le lagon et le vert)

  // ── Outils ──
  function bornes(x) { return x < 0 ? 0 : x > 1 ? 1 : x; }
  function prog(t, a, b) { return bornes((t - a) / (b - a)); }
  function doux(x) { return x < 0.5 ? 4 * x * x * x : 1 - Math.pow(-2 * x + 2, 3) / 2; }
  function sortie(x) { return 1 - Math.pow(1 - x, 3); }
  function lin(a, b, u) { return a + (b - a) * u; }
  function f2(x) { return Math.round(x * 100) / 100; }
  function f3(x) { return Math.round(x * 1000) / 1000; }
  function f5(x) { return Math.round(x * 100000) / 100000; }
  // L'inverse de doux : l'instant où une part donnée du montant a bougé.
  function douxInv(y) { return y < 0.5 ? Math.cbrt(y / 4) : 1 - Math.cbrt(2 * (1 - y)) / 2; }
  function r10(x) { return Math.round(x / 10) * 10; }
  function fen(t, w) { return doux(prog(t, w[0], w[1])); }
  // Monte (a1 → b1), puis redescend (a2 → b2), avec douceur.
  function vers(t, a1, b1, a2, b2) { var v = doux(prog(t, a1, b1)); return a2 === undefined ? v : v * (1 - doux(prog(t, a2, b2))); }
  // Un montant : groupes séparés par une espace fine insécable.
  function somme(v) { return String(Math.round(v)).replace(/\B(?=(\d{3})+(?!\d))/g, '\u202F'); }
  // Un nombre pseudo-aléatoire fixe dans [-0,5 ; 0,5] (les perles ne bougent pas d'une lecture à l'autre).
  function hasard(i) { var x = Math.sin(i * 12.9898 + 4.1414) * 43758.5453; return x - Math.floor(x) - 0.5; }

  // ── L'argent à l'instant t de l'étape n : entiers, multiples de 10, somme toujours égale à 320 000 ──
  function argent(n, t) {
    var s = { e: 0, b: 0, p: 0, db: 0, dp: 0, salaire: 0, rb: 0, rp: 0 };
    if (n === 1) {
      s.e = r10(REV * fen(t, T.sal));
      s.salaire = REV - s.e; // pas encore arrivé : dans la pastille du salaire
    } else if (n === 2) {
      s.b = r10(BUD_B * fen(t, T.bes)); s.p = r10(BUD_P * fen(t, T.pla)); s.e = REV - s.b - s.p;
    } else if (n === 3) {
      var l = r10(LOYER * fen(t, T.loyer)), el = r10(ELEC * fen(t, T.elec)), r = r10(RESTO * fen(t, T.resto));
      s.e = EPA; s.b = BUD_B - l - el; s.p = BUD_P - r; s.db = l + el; s.dp = r;
    } else {
      var mb = r10((B3 - FIN_B) * fen(t, T.mois)), mp = r10((P3 - FIN_P) * fen(t, T.mois));
      s.rb = r10(FIN_B * fen(t, T.ret)); s.rp = r10(FIN_P * fen(t, T.ret));
      s.e = EPA + s.rb + s.rp; s.b = B3 - mb - s.rb; s.p = P3 - mp - s.rp; s.db = LOYER + ELEC + mb; s.dp = RESTO + mp;
    }
    s.dep = s.db + s.dp;
    return s;
  }

  // ── Les arcs, en tours depuis le haut (sens des aiguilles). brut : l'étendue qui vaut le montant de la part (sa
  //    longueur est montant / 320 000) ; a, b : le tracé (fentes ouvertes de k × FENTE) ; f : la part dépensée ;
  //    va, vb : la partie allumée (ce qui reste), collée à l'or ; lim : la frontière allumé | atténué ;
  //    vire : les restes qui virent à l'or (étape 4) ──
  function arcs(n, t, m) {
    var k = 0, B = {};
    if (n === 1) B.or = [0, m.e / REV];
    else if (n === 2) { k = doux(prog(t, 4700, 5300)); B.or = [0, m.e / REV]; B.em = [L0 - m.p / REV, L0]; B.la = [1 - m.b / REV, 1]; }
    else if (n === 3) { k = 1; B.or = [0, E0]; B.em = [E0, L0]; B.la = [L0, 1]; }
    else {
      // Le reste des Besoins rejoint le début de l'or (au-delà du haut), celui des Plaisirs sa fin : l'or grandit des
      // deux côtés.
      k = 1; B.or = [-m.rb / REV, E0 + m.rp / REV]; B.em = [E0 + m.rp / REV, L0]; B.la = [L0, 1 - m.rb / REV];
    }
    var A = { k: f3(k), rot: 0, brut: {} };
    var vire = n === 4 ? doux(prog(t, VIRE[0], VIRE[1])) : 0;
    ['or', 'em', 'la'].forEach(function (c) {
      var b = B[c];
      if (!b || b[1] - b[0] <= 0) { A[c] = null; return; }
      A.brut[c] = [f5(b[0]), f5(b[1])];
      var a0 = b[0] + k * FENTE / 2, a1 = b[1] - k * FENTE / 2;
      // Un arc qui naît apparaît en fondu sur ses premiers pixels (ses bouts ronds feraient sinon un point d'un coup).
      A[c] = { a: f5(a0), b: f5(a1), o: a1 > a0 ? f3(prog((a1 - a0) * CIRC, 0, 5)) : 0 };
      if (c === 'or') return;
      var d = c === 'em' ? m.dp : m.db, r = c === 'em' ? m.p : m.b, f = d + r > 0 ? d / (d + r) : 0;
      var P = A[c], L = Math.max(0, a1 - a0);
      P.f = f5(f);
      // La part s'éteint depuis la jonction du bas : Besoins dans le sens des aiguilles, Plaisirs dans l'autre.
      if (c === 'la') { P.lim = f5(a0 + f * L); P.va = P.lim; P.vb = P.b; }
      else { P.lim = f5(a1 - f * L); P.va = P.a; P.vb = P.lim; }
      P.vire = f3(vire);
    });
    // Le retour (étape 4) : chaque reste, devenu or, garde sa longueur et glisse jusqu'au bout final de l'or, à mesure
    // que l'argent passe ; le bout de l'or avance à sa rencontre. Une fois qu'ils se touchent, même couleur : un seul
    // arc. ga, gb : la place du reste qui glisse (le tracé « bout »).
    if (n === 4 && t > T.ret[0] && A.la && A.em) {
      var S = arcs(4, T.ret[0], argent(4, T.ret[0]));
      var tb = m.b + m.rb, tp = m.p + m.rp;
      var qb = tb > 0 ? m.rb / tb : 1, qp = tp > 0 ? m.rp / tp : 1;
      var lb = S.la.vb - S.la.va, lp = S.em.vb - S.em.va;
      var fa = 1 - tb / REV + FENTE / 2, fb = E0 + tp / REV - FENTE / 2; // les bouts de l'or à la fin
      A.la.ga = f5(lin(S.la.va, fa, qb)); A.la.gb = f5(A.la.ga + lb);
      A.em.gb = f5(lin(S.em.vb, fb, qp)); A.em.ga = f5(A.em.gb - lp);
    }
    return A;
  }

  // ── Les lignes du relevé (allumée = elle contient de l'argent) et les lueurs ──
  function lumieres(n, t, m) {
    var l = { e: 1, b: 1, p: 1 }, g = 0, pul = 0;
    if (n === 1) { l.e = bornes(m.e / 8000); l.b = l.p = 0; g = vers(t, 3300, 3900); }
    else if (n === 2) { l.b = bornes(m.b / 8000); l.p = bornes(m.p / 8000); g = (1 - vers(t, 200, 600)) + vers(t, 4700, 5300); }
    else if (n === 3) { g = 1 - vers(t, 0, 450); pul = vers(t, 400, 700, 700, 1150); } // « 240 000 », ce sont ces deux arcs
    else {
      l.b = l.p = 1 - doux(prog(t, APRES[0], APRES[1]));
      g = vers(t, VIRE[0], 5000);
      pul = vers(t, 3050, 3400, 3400, 3800); // la pause : les deux restes respirent une fois
    }
    return { l: l, g: bornes(g), pul: pul };
  }

  // ── La géométrie, mesurée (px de la toile des perles) ──
  var geo = null;
  // Un point de l'anneau (u en tours, r dans la boîte de 200), en px de la toile.
  function pt(u, r) {
    var x = u * TOUR;
    return [geo.ax + geo.s * (100 + r * Math.sin(x)), geo.ay + geo.s * (100 - r * Math.cos(x))];
  }
  function teinte(a, b, u) { return [Math.round(lin(a[0], b[0], u)), Math.round(lin(a[1], b[1], u)), Math.round(lin(a[2], b[2], u))]; }

  // Les perles. Étape 1 : le salaire tombe dans l'anneau. Étape 3 : l'argent du loyer et de l'électricité sort de la
  // frontière des Besoins et rejoint la pastille de la dépense, par une orbite au-dessus de la partie encore allumée
  // des Besoins (jamais au-dessus de l'or). Le restaurant n'a pas de perles : son trajet longerait l'or.
  // Chaque perle porte la même part du montant : départs répartis selon doux() dans la fenêtre, trajet de « vol » ms.
  var FLUX = {
    1: [{ w: T.sal, vol: 520, n: 36, forme: 'chute' }],
    2: [],
    3: [{ w: T.loyer, vol: 700, n: 12, forme: 'sort' }, { w: T.elec, vol: 650, n: 6, forme: 'sort' }],
    4: []
  };
  function perle(chemin, u, al, de, vers2, mel, r, dep) {
    // La traîne : une courte comète, d'environ 20 px quelle que soit la longueur du trajet.
    var p = chemin(u), q = [], a0 = chemin(0), am = chemin(0.5), a1 = chemin(1);
    var lg = Math.hypot(am[0] - a0[0], am[1] - a0[1]) + Math.hypot(a1[0] - am[0], a1[1] - am[1]);
    var pas = Math.min(0.028, 4.5 / Math.max(1, lg));
    for (var k = 1; k <= 5; k++) { var uk = u - k * pas; if (uk < 0) break; var pk = chemin(uk); q.push([f2(pk[0]), f2(pk[1])]); }
    return { x: f2(p[0]), y: f2(p[1]), r: r, a: f3(al), de: de, vers: vers2, mel: f3(mel), c: teinte(COUL[de], COUL[vers2], mel).join(','), q: q, dep: dep ? 1 : 0 };
  }
  function perles(n, t, A) {
    var res = [];
    if (!geo) return res;
    FLUX[n].forEach(function (f, j) {
      for (var i = 0; i < f.n; i++) {
        var w = f.w[0] + douxInv((i + 0.5) / f.n) * (f.w[1] - f.w[0]);
        // Le salaire : l'arrivée suit le montant. Une dépense : le départ suit le montant.
        var td = f.forme === 'chute' ? w - f.vol : w, ta = td + f.vol;
        if (t < td || t > ta) continue;
        var u = (t - td) / f.vol, chemin, h = hasard(i * 3 + j * 50 + 1);
        if (f.forme === 'chute') {
          // Du bas de la pastille du salaire au haut de l'anneau, en tombant.
          var S0 = [geo.anc[0] + h * 16, geo.anc[1] - 2], S1 = pt(0, R);
          chemin = function (v) { return [lin(S0[0], S1[0], sortie(v)), S0[1] + (S1[1] - S0[1]) * v * v]; };
          res.push(perle(chemin, u, prog(u, 0, 0.12) * (1 - prog(u, 0.9, 1)), 'creme', 'e', sortie(u), geo.r));
        } else {
          // De la frontière (au départ de la perle) : la perle quitte l'anneau, monte sur l'orbite à 1,28 rayon,
          // remonte la partie allumée des Besoins jusqu'en haut, puis entre dans la moitié gauche de la pastille.
          var ua = arcs(n, td, argent(n, td)).la.lim, r0 = (geo.ay + 100 * geo.s - geo.anc[1] + 4) / geo.s, x0 = -(4 + Math.abs(h) * 22) / geo.s;
          chemin = (function (ua, r0, x0) {
            return function (v) {
              var w2 = doux(1 - v), th = lin(1 + x0 / (2 * Math.PI * r0), ua, doux(prog(w2, 0, 0.82)));
              var rr = w2 < 0.3 ? lin(r0, R * 1.28, sortie(w2 / 0.3)) : w2 < 0.78 ? R * 1.28 : lin(R * 1.28, R, doux((w2 - 0.78) / 0.22));
              return pt(th, rr);
            };
          })(ua, r0, x0);
          res.push(perle(chemin, u, prog(u, 0, 0.1) * (1 - prog(u, 0.88, 1)), 'b', 'creme', doux(u), geo.r, true));
        }
      }
    });
    // Les têtes lumineuses : au bout de l'arc qui bouge, avec une courte traîne le long de l'anneau.
    function tete(u, c, al, sens) {
      if (al <= 0.001 || u === undefined) return;
      res.push(perle(function (v) { return pt(u - sens * (1 - v) * 0.15, R); }, 1, al, c, c, 0, geo.r * 1.45));
    }
    if (n === 1 && A.or) tete(A.or.b, 'e', vers(t, 850, 1150, 3150, 3500), 1);
    if (n === 2) {
      if (A.la) tete(A.la.a, 'b', vers(t, 600, 900, 2300, 2700), -1);
      if (A.em) tete(A.em.a, 'p', vers(t, 3100, 3400, 4400, 4800), -1);
    }
    if (n === 3) {
      // La frontière qui recule : Besoins vers le haut (sens des aiguilles), Plaisirs vers l'or (sens inverse).
      tete(A.la.lim, 'b', Math.max(vers(t, 1600, 1850, 2350, 2650), vers(t, 4100, 4300, 4550, 4800)), -1);
      tete(A.em.lim, 'p', vers(t, 6300, 6500, 6750, 7000), 1);
    }
    if (n === 4) {
      var mo = vers(t, 500, 800, 2400, 2800);
      tete(A.la.lim, 'b', mo, -1); tete(A.em.lim, 'p', mo, 1);
      // Le retour : la tête est sur chaque reste qui glisse (c'est lui que l'œil suit), à son bord avant.
      var re = vers(t, 4400, 4650, 5450, 5800);
      if (A.la.gb !== undefined) { tete(A.la.gb, 'e', re, 1); tete(A.em.ga, 'e', re, -1); }
    }
    return res;
  }

  // ── L'état complet ──
  function etat(n, t) {
    n = Math.max(1, Math.min(4, Math.round(+n) || 1));
    var D = DUREES[n - 1];
    t = +t || 0; t = t < 0 ? 0 : t > D ? D : t;
    var m = argent(n, t), A = arcs(n, t, m), lu = lumieres(n, t, m);
    var e = { etape: n, t: t, m: m, arcs: A, centre: null, releve: {}, pastilles: {}, halo: f3(0.42 + 0.4 * lu.g), haloBud: f3(0.42 + 0.5 * lu.pul) };
    // Le centre : deux couches, pour passer d'un nom à l'autre ; hl : le montant mis en valeur (en or).
    var EP = '\u00C9pargne', RD = 'Reste \u00E0 d\u00E9penser';
    var C = { A: [EP, m.e], B: [EP, m.e], mix: 0, hl: lu.g };
    if (n === 3) { C.A = [EP, EPA]; C.B = [RD, m.b + m.p]; C.mix = doux(prog(t, 300, 800)); C.hl = 1 - doux(prog(t, 0, 500)); }
    if (n === 4) { C.A = [RD, m.b + m.p]; C.B = [EP, m.e]; C.mix = doux(prog(t, 3800, 4100)); C.hl = lu.g; }
    e.centre = { A: { nom: C.A[0], montant: somme(C.A[1]) }, B: { nom: C.B[0], montant: somme(C.B[1]) }, mix: f3(C.mix), hl: f3(bornes(C.hl)) };
    // Le relevé : l'argent qui est dans chaque part ; allumée (1) ou atténuée (0).
    ['e', 'b', 'p'].forEach(function (c) { e.releve[c] = { montant: somme(m[c]), allume: f3(lu.l[c]) }; });
    // Les pastilles : opacité, petit déplacement vertical (px), échelle.
    function pas(o, dy, sc) { return { o: f3(bornes(o)), dy: f2(dy), sc: f3(sc === undefined ? 1 : sc) }; }
    var P = e.pastilles;
    P.salaire = pas(0, 0); P.loyer = pas(0, 0); P.elec = pas(0, 0); P.resto = pas(0, 0); P.mois = pas(0, 0); P.plus = pas(0, 0);
    P.mois.fin = 0;
    if (n === 1) {
      // Le salaire attend au-dessus de l'anneau dès le départ ; il s'efface une fois arrivé.
      var vout = doux(prog(t, 3350, 3850));
      P.salaire = pas(1 - vout, 6 * vout, 1 - 0.08 * vout);
    } else if (n === 3) {
      // La dépense paraît (pleinement opaque avant que l'argent bouge), reçoit l'argent, puis s'efface sur place.
      [['loyer', 1100, 3200], ['elec', 3700, 5400], ['resto', 5900, 7000]].forEach(function (d) {
        var i1 = sortie(prog(t, d[1], d[1] + 400)), o1 = doux(prog(t, d[2], d[2] + 400));
        P[d[0]] = pas(i1 * (1 - o1), 8 * (1 - i1), 1 - 0.06 * o1);
      });
    } else if (n === 4) {
      // « Le mois passe », puis « Fin du mois », qui reste.
      var mi = sortie(prog(t, 150, 550));
      P.mois = pas(mi, 8 * (1 - mi)); P.mois.fin = f3(doux(prog(t, 2700, 3000)));
      var pin = sortie(prog(t, APRES[0], APRES[1]));
      P.plus = pas(pin, 0, 0.85 + 0.15 * pin); // elle se pose sur place (le relevé est le bas du dessin)
    }
    // L'onde : une seule, le long de l'or, quand l'anneau se ferme (étape 1) et quand l'épargne a grandi (étape 4).
    var ou = n === 1 ? prog(t, 3300, 4150) : n === 4 ? prog(t, 5900, 6900) : 0, os = sortie(ou);
    e.onde = { r: f2(R + 16 * os), w: f2(14 * (1 - 0.8 * os)), o: f3(ou > 0 && ou < 1 ? 0.5 * Math.pow(1 - ou, 1.5) : 0), a: A.or ? A.or.a : 0, b: A.or ? A.or.b : 0 };
    e.perles = perles(n, t, A);
    return e;
  }

  // ── Le tracé d'un arc (bouts ronds, posés par la feuille de style), au rayon r ──
  function point(u, r) { var x = u * TOUR; return f2(100 + r * Math.sin(x)) + ',' + f2(100 - r * Math.cos(x)); }
  function arcD(a, b, r) {
    r = r || R;
    if (!(b > a)) return '';
    if (b - a >= 0.9995) return 'M100,' + f2(100 - r) + 'A' + r + ',' + r + ' 0 1 1 100,' + f2(100 + r) + 'A' + r + ',' + r + ' 0 1 1 100,' + f2(100 - r);
    if (b - a < 0.0002) b = a + 0.0002;
    return 'M' + point(a, r) + 'A' + r + ',' + r + ' 0 ' + (b - a > 0.5 ? 1 : 0) + ' 1 ' + point(b, r);
  }

  // ── Le DOM ──
  var tr = {};
  ['arc-or', 'clair-em', 'clair-la', 'vif-em', 'vif-la', 'bout-em', 'bout-la'].forEach(function (k) { tr[k] = $('.parcours-' + k); });
  var halosOr = $('.parcours-halos-or'), halosBud = $('.parcours-halos-bud'), onde = $('.parcours-onde');
  var couches = $$('.parcours-couche').map(function (c) { return { el: c, nom: $('.parcours-etiquette', c), mt: $('.parcours-montant', c), n: $('.parcours-n', c) }; });
  var lignes = {};
  ['e', 'b', 'p'].forEach(function (c) { var l = $('.parcours-l-' + c); lignes[c] = { el: l, n: $('.parcours-n', l) }; });
  var past = {};
  ['salaire', 'loyer', 'elec', 'resto', 'mois', 'plus'].forEach(function (k) { past[k] = $('.parcours-p-' + k); });
  var moisPasse = $('.parcours-m-passe'), moisFin = $('.parcours-m-fin');
  var onglets = $$('.parcours-onglet'), lisFrise = $$('.parcours-frise li'), lisEtapes = $$('.parcours-etape');
  var annonce = $('[aria-live]');
  var toile = null, ctx = null, dpr = 1, toileSale = false;

  // Écrit seulement ce qui change.
  function prop(el, n, v) { if (!el) return; var k = '_p_' + n; if (el[k] !== v) { el[k] = v; el.style.setProperty(n, v); } }
  function texte(el, v) { if (el && el._t !== v) { el._t = v; el.textContent = v; } }
  function attr(el, n, v) { if (!el) return; var k = '_a_' + n; if (el[k] !== v) { el[k] = v; el.setAttribute(n, v); } }
  function voir(el, o) { prop(el, 'opacity', String(o)); prop(el, 'visibility', o > 0 ? 'visible' : 'hidden'); }
  function trace(el, a, b, o) {
    var d = o > 0 ? arcD(a, b) : '';
    attr(el, 'd', d); attr(el, 'opacity', String(d ? o : 0));
  }

  function ecrire(e) {
    var A = e.arcs;
    if (A.or) trace(tr['arc-or'], A.or.a, A.or.b, A.or.o); else trace(tr['arc-or'], 0, 0, 0);
    ['em', 'la'].forEach(function (c) {
      var P = A[c];
      if (!P) { ['clair-', 'vif-', 'bout-'].forEach(function (k) { trace(tr[k + c], 0, 0, 0); }); return; }
      trace(tr['clair-' + c], P.a, P.b, P.o);
      var lv = (P.vb - P.va) * CIRC;
      // Le reste vire à l'or : le tracé d'or se pose sur la couleur (jamais deux tracés à moitié l'un sur l'autre, le
      // reste ne pâlit pas), puis la couleur se retire et l'or glisse seul.
      trace(tr['vif-' + c], P.va, P.vb, f3(P.o * prog(lv, 0, 4) * (P.vire < 1 ? 1 : 0)));
      var ga = P.ga === undefined ? P.va : P.ga, gb = P.gb === undefined ? P.vb : P.gb;
      trace(tr['bout-' + c], ga, gb, f3(P.vire * prog((gb - ga) * CIRC, 0, 2)));
    });
    attr(halosOr, 'opacity', String(e.halo)); attr(halosBud, 'opacity', String(e.haloBud));
    var C = e.centre, hl = C.hl;
    var coul = 'rgb(255,' + Math.round(lin(247, 190, hl)) + ',' + Math.round(lin(232, 61, hl)) + ')';
    [['A', 1 - C.mix], ['B', C.mix]].forEach(function (x, i) {
      var c = couches[i], d = C[x[0]];
      texte(c.nom, d.nom); texte(c.n, d.montant); prop(c.el, 'opacity', String(f3(x[1])));
      prop(c.mt, 'color', coul);
    });
    ['e', 'b', 'p'].forEach(function (c) {
      var d = lignes[c], s = e.releve[c];
      texte(d.n, s.montant);
      prop(d.el, 'opacity', String(f3(ATTENUE + (1 - ATTENUE) * s.allume)));
      prop(d.el, 'filter', s.allume >= 1 ? 'none' : 'saturate(' + f3(0.2 + 0.8 * s.allume) + ')');
    });
    var P = e.pastilles;
    for (var k in past) {
      var el = past[k], p = P[k];
      voir(el, p.o);
      prop(el, 'transform', 'translateY(' + p.dy + 'px)' + (p.sc !== 1 ? ' scale(' + p.sc + ')' : ''));
    }
    if (onde) {
      var O = e.onde;
      attr(onde, 'd', O.o > 0 ? arcD(O.a, O.b, O.r) : ''); prop(onde, 'stroke-width', String(O.w)); prop(onde, 'opacity', String(O.o));
    }
    prop(moisPasse, 'opacity', String(f3(1 - P.mois.fin))); prop(moisFin, 'opacity', String(P.mois.fin));
    dessiner(e.perles);
  }

  // Les perles, dans une toile posée sur le dessin : une lueur douce (une image préparée par teinte ; en route, les
  // deux teintes se mêlent en s'ajoutant), une traîne en comète, un cœur presque blanc.
  var lueurs = {};
  function lueur(c) {
    if (lueurs[c]) return lueurs[c];
    var cv = document.createElement('canvas'), k = 64; cv.width = cv.height = k;
    var g = cv.getContext('2d'), col = (COUL[c] || COUL.e).join(','), rg = g.createRadialGradient(k / 2, k / 2, 0, k / 2, k / 2, k / 2);
    rg.addColorStop(0, 'rgba(' + col + ',0.9)'); rg.addColorStop(0.18, 'rgba(' + col + ',0.55)'); rg.addColorStop(0.45, 'rgba(' + col + ',0.14)'); rg.addColorStop(1, 'rgba(' + col + ',0)');
    g.fillStyle = rg; g.fillRect(0, 0, k, k);
    return (lueurs[c] = cv);
  }
  function dessiner(L) {
    if (!ctx || (!L.length && !toileSale)) return;
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.clearRect(0, 0, toile.width / dpr, toile.height / dpr);
    toileSale = L.length > 0;
    ctx.globalCompositeOperation = 'lighter';
    ctx.lineCap = 'round';
    for (var i = 0; i < L.length; i++) {
      var p = L[i], a = p.a, x = p.x, y = p.y, r = p.r;
      // La traîne : des segments de plus en plus fins et pâles.
      var px = x, py = y;
      for (var j = 0; j < p.q.length; j++) {
        var q = p.q[j];
        ctx.strokeStyle = 'rgba(' + p.c + ',' + f3(a * 0.55 * (1 - j / p.q.length)) + ')';
        ctx.lineWidth = r * 1.5 * (1 - j / (p.q.length + 1));
        ctx.beginPath(); ctx.moveTo(px, py); ctx.lineTo(q[0], q[1]); ctx.stroke();
        px = q[0]; py = q[1];
      }
      var s = r * 7;
      if (p.mel < 1) { ctx.globalAlpha = a * (1 - p.mel); ctx.drawImage(lueur(p.de), x - s / 2, y - s / 2, s, s); }
      if (p.mel > 0) { ctx.globalAlpha = a * p.mel; ctx.drawImage(lueur(p.vers), x - s / 2, y - s / 2, s, s); }
      ctx.globalAlpha = 1;
      ctx.fillStyle = 'rgba(255,250,236,' + f3(a * 0.9) + ')';
      ctx.beginPath(); ctx.arc(x, y, r * 0.55, 0, 6.2832); ctx.fill();
    }
    ctx.globalCompositeOperation = 'source-over';
  }

  function mesurer() {
    var d = dessin.getBoundingClientRect();
    if (!d.width) return;
    var a = anneauEl.getBoundingClientRect(), z = zone.getBoundingClientRect();
    // La toile déborde un peu du dessin (voir la feuille de style) : les perles qui tournent autour de l'anneau y tiennent.
    var c = toile ? toile.getBoundingClientRect() : d;
    geo = { ax: a.left - c.left, ay: a.top - c.top, s: a.width / 200, anc: [z.left + z.width / 2 - c.left, z.bottom - c.top], r: a.width >= 300 ? 3.2 : 2.7, w: c.width, h: c.height };
    if (toile) {
      dpr = Math.min(2, window.devicePixelRatio || 1);
      toile.width = Math.round(c.width * dpr); toile.height = Math.round(c.height * dpr);
      toileSale = true;
    }
  }

  // ── L'étape affichée : frise, texte, boutons ──
  var n = 1, t = 0;
  function majEtape(dire) {
    lisFrise.forEach(function (li, i) {
      li.classList.toggle('parcours-courant', i === n - 1);
      li.classList.toggle('parcours-fait', i < n - 1);
      if (i === n - 1) onglets[i].setAttribute('aria-current', 'step'); else onglets[i].removeAttribute('aria-current');
    });
    lisEtapes.forEach(function (li, i) { li.classList.toggle('parcours-courante', i === n - 1); });
    texte(suivant, n === 4 ? 'Recommencer' : '\u00C9tape suivante');
    if (n === 1) {
      if (document.activeElement === retour) suivant.focus({ preventScroll: true });
      retour.setAttribute('aria-hidden', 'true'); retour.tabIndex = -1;
    } else { retour.removeAttribute('aria-hidden'); retour.removeAttribute('tabindex'); }
    if (dire && annonce) {
      var li = lisEtapes[n - 1];
      annonce.textContent = '';
      annonce.textContent = $('.parcours-titre', li).textContent + ' ' + $('.parcours-texte', li).textContent;
    }
  }

  // ── L'horloge ──
  var e0 = null, lecture = false, suspendu = false, raf = 0, dernier = 0, deja = false, clique = false;
  var ratio = 0, attente = 0, rappel = 0, reduit = false;
  function poser() { e0 = etat(n, t); ecrire(e0); }
  function emettre(nom) {
    var ev;
    try { ev = new CustomEvent(nom, { bubbles: true }); } catch (err) { ev = document.createEvent('CustomEvent'); ev.initCustomEvent(nom, true, false, null); }
    racine.dispatchEvent(ev);
  }
  function boucle(maintenant) {
    raf = 0;
    if (!lecture) return;
    var dt = maintenant - dernier; dernier = maintenant;
    t = Math.min(DUREES[n - 1], t + (dt > 0 ? Math.min(dt, 100) : 0)); // un onglet revenu au premier plan ne saute pas
    poser();
    if (t >= DUREES[n - 1]) { finir(true); return; }
    raf = requestAnimationFrame(boucle);
  }
  function demarrer() {
    suspendu = false;
    if (!lecture) { lecture = true; racine.classList.add('joue'); emettre('parcours:debut'); }
    dernier = performance.now();
    if (!raf) raf = requestAnimationFrame(boucle);
  }
  function arreter() {
    if (raf) { cancelAnimationFrame(raf); raf = 0; }
    if (lecture) { lecture = false; racine.classList.remove('joue'); emettre('parcours:fin'); }
  }
  function annulerAttente() { if (attente) { clearTimeout(attente); attente = 0; } }
  function finir(naturel) {
    t = DUREES[n - 1]; poser(); suspendu = false; arreter();
    if (naturel) inviter();
  }
  // Le dessin saute d'un état à un autre qui ne le suit pas : un fondu très court.
  function saut() {
    dessin.classList.remove('parcours-saut'); void dessin.offsetWidth; dessin.classList.add('parcours-saut');
  }
  function aller(k, o) {
    k = Math.max(1, Math.min(4, Math.round(+k) || 1));
    var anime = !(o && o.anime === false) && !reduit;
    var suite = (k === n + 1 && t >= DUREES[n - 1]) || (k === n && t === 0);
    annulerAttente(); suspendu = false; deja = true;
    if (lecture) arreter();
    n = k; majEtape(o && o.dire);
    if (!suite || !anime) saut();
    t = anime ? 0 : DUREES[n - 1];
    poser();
    if (anime) demarrer();
  }
  // L'invitation à continuer : une onde sur le bouton doré. Tant que le visiteur n'a jamais cliqué, elle revient
  // lentement (toutes les 7 s, s'il voit le bloc et que rien ne joue).
  function inviter() {
    if (reduit) return;
    suivant.classList.remove('parcours-invite'); void suivant.offsetWidth; suivant.classList.add('parcours-invite');
    clearTimeout(rappel);
    if (!clique) rappel = setTimeout(function () { if (!clique && !lecture && ratio > 0.3) inviter(); else if (!clique) inviter.attend = true; }, 7000);
  }
  suivant.addEventListener('animationend', function () { suivant.classList.remove('parcours-invite'); });

  function pause() {
    annulerAttente();
    if (lecture || suspendu) finir(false);
  }

  // La scène à l'écran : la première lecture de l'étape 1 ; la pause en sortant, la reprise au retour.
  function surVue() {
    if (lecture && ratio < 0.25) { arreter(); suspendu = true; }
    var veut = ratio >= 0.6 && !lecture && (suspendu || (!deja && !reduit));
    if (veut && !attente) {
      attente = setTimeout(function () {
        attente = 0;
        if (ratio < 0.6 || lecture) return;
        if (suspendu) demarrer();
        else if (!deja && !reduit) { deja = true; n = 1; t = 0; majEtape(false); poser(); demarrer(); }
      }, 500);
    } else if (!veut) annulerAttente();
    if (inviter.attend && ratio > 0.3 && !lecture && !clique) { inviter.attend = false; inviter(); }
  }

  // ── Mise en route ──
  var mq = window.matchMedia ? matchMedia('(prefers-reduced-motion: reduce)') : null;
  reduit = !!(mq && mq.matches);
  racine.classList.add('parcours-actif');
  $$('[hidden]').forEach(function (el) { if (el.matches('.parcours-frise, .parcours-commandes')) el.hidden = false; });
  if (!reduit) {
    toile = document.createElement('canvas'); toile.className = 'parcours-perles';
    dessin.appendChild(toile); ctx = toile.getContext('2d');
  }
  function clic(k) { clique = true; clearTimeout(rappel); inviter.attend = false; aller(k, { dire: true }); }
  suivant.addEventListener('click', function () { clic(n === 4 ? 1 : n + 1); });
  retour.addEventListener('click', function () { if (n > 1) clic(n - 1); });
  onglets.forEach(function (b, i) { b.addEventListener('click', function () { clic(i + 1); }); });

  racine.parcours = {
    durees: DUREES.slice(),
    etape: function () { return n; },
    temps: function () { return t; },
    etat: etat,
    argent: argent,
    placer: function (k, x) {
      annulerAttente(); suspendu = false; deja = true; arreter();
      n = Math.max(1, Math.min(4, Math.round(+k) || 1)); majEtape(false);
      t = Math.max(0, Math.min(DUREES[n - 1], +x || 0)); poser();
    },
    aller: function (k, o) { aller(k, o); },
    pause: pause,
    lit: function () { return lecture; }
  };

  mesurer();
  // Le départ : l'anneau vide et le salaire en attente (ou, sans mouvement, la fin de l'étape 1).
  n = 1; t = reduit ? DUREES[0] : 0; deja = reduit; majEtape(false); poser();
  if ('IntersectionObserver' in window) {
    new IntersectionObserver(function (es) { ratio = es[es.length - 1].intersectionRatio; surVue(); }, { threshold: [0, 0.25, 0.6, 1] }).observe(dessin);
  } else if (!reduit) { t = DUREES[0]; deja = true; poser(); }
  if ('ResizeObserver' in window) new ResizeObserver(function () { mesurer(); poser(); }).observe(dessin);
  else window.addEventListener('resize', function () { mesurer(); poser(); });
  if (document.fonts && document.fonts.ready) document.fonts.ready.then(function () { mesurer(); poser(); });
  if (mq) {
    var surChange = function () {
      if (!mq.matches || reduit) return;
      reduit = true; deja = true; annulerAttente();
      if (lecture || suspendu) finir(false);
      clearTimeout(rappel); suivant.classList.remove('parcours-invite');
      if (toile) { toile.remove(); toile = null; ctx = null; }
    };
    if (mq.addEventListener) mq.addEventListener('change', surChange); else if (mq.addListener) mq.addListener(surChange);
  }
})();
