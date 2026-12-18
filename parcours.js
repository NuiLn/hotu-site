// HOTU, « Comment ça marche » : l'anneau de HOTU raconte un mois en quatre étapes, que le visiteur fait avancer.
// Depuis le haut, dans le sens des aiguilles : Épargne (or), Plaisirs (vert), Besoins (lagon), comme dans l'app.
// Tons de l'app : plein = dépensé, clair = pas encore dépensé. Aucune dépendance, aucune variable globale, aucun
// stockage, aucune requête.
//
// Principe : l'animation est une fonction pure de l'étape et du temps. etat(n, t) donne tout ce qui s'affiche à
// l'instant t (en ms) de l'étape n (1 à 4) ; ecrire() le pose dans la page (seul écrivain) ; l'horloge ne fait
// qu'avancer t. etat(n, 0) est l'état de fin de l'étape n − 1 ; etat(1, 0) est le départ (anneau vide).
// Entrer dans une étape, c'est la jouer, puis tout s'arrête et attend le visiteur. Seule exception : la première
// arrivée du dessin à l'écran (60 % visibles depuis 0,5 s) joue l'étape 1 une fois.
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
  var DUREES = [4200, 5800, 6600, 7000];
  var COUL = { e: [255, 190, 61], b: [28, 195, 215], p: [59, 207, 131], creme: [255, 236, 190] };
  // L'anneau, dans une boîte de 200 × 200 comme dans l'app : rayon 82, épaisseur 14, fente de 4,5 centièmes de tour.
  var R = 82, FENTE = 0.045, TOUR = 2 * Math.PI, CIRC = TOUR * R;
  var L0 = 1 - BUD_B / REV, E0 = EPA / REV; // la frontière Plaisirs | Besoins, et la fin de l'or, à la fin de l'étape 2
  // Les fenêtres (ms) où l'argent passe ; le montant suit doux() entre leurs bornes.
  var T = { sal: [900, 3300], bes: [700, 2500], pla: [3200, 4600], loyer: [1700, 2700], elec: [3600, 4100], resto: [5100, 5500], mois: [600, 2500], ret: [3900, 5300] };

  // ── Outils ──
  function bornes(x) { return x < 0 ? 0 : x > 1 ? 1 : x; }
  function prog(t, a, b) { return bornes((t - a) / (b - a)); }
  function doux(x) { return x < 0.5 ? 4 * x * x * x : 1 - Math.pow(-2 * x + 2, 3) / 2; }
  function sortie(x) { return 1 - Math.pow(1 - x, 3); }
  function lin(a, b, u) { return a + (b - a) * u; }
  function f2(x) { return Math.round(x * 100) / 100; }
  function f3(x) { return Math.round(x * 1000) / 1000; }
  function f5(x) { return Math.round(x * 100000) / 100000; }
  // L'inverse de doux : l'instant où une part donnée du montant est arrivée.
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

  // ── Les arcs, en tours depuis le haut (sens des aiguilles). brut : l'étendue qui vaut le montant (sa longueur est
  //    montant / 320 000) ; a, b : le tracé (fentes ouvertes de k × FENTE) ; dep : jusqu'où la part est dépensée ;
  //    plein : le ton plein du budget (étape 2) ; bout : le reste pas dépensé qui s'éclaire en or (étape 4) ──
  function arcs(n, t, m) {
    var k = 0, rot = 0, B = {};
    if (n === 1) B.or = [0, m.e / REV];
    else if (n === 2) { k = doux(prog(t, 4700, 5300)); B.or = [0, m.e / REV]; B.em = [L0 - m.p / REV, L0]; B.la = [1 - m.b / REV, 1]; }
    else if (n === 3) { k = 1; B.or = [0, E0]; B.em = [E0, L0]; B.la = [L0, 1]; }
    else {
      // Le reste des Besoins rejoint le début de l'or (au-delà du haut), celui des Plaisirs sa fin ; puis l'anneau se
      // recompose : il tourne d'autant que le reste des Besoins, et l'or repart du haut.
      k = 1; B.or = [-m.rb / REV, E0 + m.rp / REV]; B.em = [E0 + m.rp / REV, L0]; B.la = [L0, 1 - m.rb / REV];
      rot = (FIN_B / REV) * doux(prog(t, 5400, 6300));
    }
    var A = { k: f3(k), rot: f3(rot * 360), brut: {} };
    var plein = n === 2 ? 1 : n === 3 ? 1 - doux(prog(t, 200, 800)) : 0;
    var bout = n === 4 ? doux(prog(t, 3000, 3400)) : 0;
    ['or', 'em', 'la'].forEach(function (c) {
      var b = B[c];
      if (!b || b[1] - b[0] <= 0) { A[c] = null; return; }
      A.brut[c] = [f5(b[0]), f5(b[1])];
      var a0 = b[0] + k * FENTE / 2, a1 = b[1] - k * FENTE / 2;
      // Un arc qui naît apparaît en fondu sur ses premiers pixels (ses bouts ronds feraient sinon un point d'un coup).
      A[c] = { a: f5(a0), b: f5(a1), o: a1 > a0 ? f3(prog((a1 - a0) * CIRC, 0, 5)) : 0 };
      if (c === 'or') return;
      var d = c === 'em' ? m.dp : m.db, r = c === 'em' ? m.p : m.b, f = d + r > 0 ? d / (d + r) : 0;
      var P = A[c];
      P.f = f5(f); P.dep = f5(P.a + f * (P.b - P.a)); P.plein = f3(plein); P.bout = f3(bout);
    });
    return A;
  }

  // ── L'attention : ce qui n'est pas concerné s'atténue (0 : atténué, 1 : net) ; la lueur ──
  function attention(n, t) {
    var a = { e: 1, b: 1, p: 1 }, g = 0;
    if (n === 1) {
      a.b = a.p = 1 - vers(t, 200, 650, 3500, 4100);
      g = vers(t, 3300, 3900);
    } else if (n === 2) {
      a.p = 1 - vers(t, 150, 500, 2600, 3000);
      a.b = 1 - vers(t, 2600, 3000, 4700, 5200);
      g = (1 - vers(t, 200, 600)) + vers(t, 4700, 5300);
    } else if (n === 3) {
      a.e = 1 - vers(t, 100, 500, 5900, 6300);
      a.p = 1 - vers(t, 700, 1100, 4100, 4500);
      a.b = 1 - vers(t, 4300, 4700, 5900, 6300);
      g = 1 - vers(t, 0, 450);
    } else {
      a.e = 1 - vers(t, 100, 500, 3000, 3400);
      a.b = a.p = 1 - vers(t, 3500, 3900, 5300, 5800);
      g = vers(t, 5400, 6000);
    }
    return { a: a, g: bornes(g) };
  }

  // ── La géométrie, mesurée (px dans .parcours-dessin) ──
  var geo = null;
  // Un point de l'anneau (u en tours, r dans la boîte de 200), en px de la toile.
  function pt(u, r, rot) {
    var x = (u + (rot || 0) / 360) * TOUR;
    return [geo.ax + geo.s * (100 + r * Math.sin(x)), geo.ay + geo.s * (100 - r * Math.cos(x))];
  }
  function teinte(a, b, u) { return [Math.round(lin(a[0], b[0], u)), Math.round(lin(a[1], b[1], u)), Math.round(lin(a[2], b[2], u))]; }

  // Les perles : l'argent qui arrive. Arrivées entre les bornes de la fenêtre (selon doux), trajet de « vol » ms ;
  // chacune porte la même part du montant, si bien que l'arc et les compteurs suivent les perles.
  var FLUX = {
    1: [{ de: 'salaire', vers: 'or', w: T.sal, vol: 520, n: 36, forme: 'chute' }],
    2: [],
    // Le restaurant n'a pas de perle : de la pastille (en haut) à l'arc des Plaisirs (à droite), elle longerait l'or,
    // et l'on croirait que la dépense passe par l'épargne. L'arc vert se remplit seul, avec sa tête lumineuse.
    3: [{ vers: 'la', w: T.loyer, vol: 760, n: 12, forme: 'vole' },
        { vers: 'la', w: T.elec, vol: 680, n: 6, forme: 'vole' }],
    4: [{ de: 'la', vers: 'or', w: T.ret, vol: 800, n: 6, forme: 'tour' },
        { de: 'em', vers: 'or', w: T.ret, vol: 1150, n: 9, forme: 'tour' }]
  };
  var CLE = { or: 'e', la: 'b', em: 'p' };
  function perle(chemin, u, al, de, vers2, mel, r) {
    // La traîne : une courte comète, d'environ 20 px quelle que soit la longueur du trajet.
    var p = chemin(u), q = [], a0 = chemin(0), am = chemin(0.5), a1 = chemin(1);
    var lg = Math.hypot(am[0] - a0[0], am[1] - a0[1]) + Math.hypot(a1[0] - am[0], a1[1] - am[1]);
    var pas = Math.min(0.028, 4.5 / Math.max(1, lg));
    for (var k = 1; k <= 5; k++) { var uk = u - k * pas; if (uk < 0) break; var pk = chemin(uk); q.push([f2(pk[0]), f2(pk[1])]); }
    return { x: f2(p[0]), y: f2(p[1]), r: r, a: f3(al), de: de, vers: vers2, mel: f3(mel), c: teinte(COUL[de], COUL[vers2], mel).join(','), q: q };
  }
  function perles(n, t, A) {
    var res = [];
    if (!geo) return res;
    FLUX[n].forEach(function (f, j) {
      for (var i = 0; i < f.n; i++) {
        var ta = f.w[0] + douxInv((i + 0.5) / f.n) * (f.w[1] - f.w[0]), td = ta - f.vol;
        if (t < td || t > ta) continue;
        var u = (t - td) / f.vol, chemin, de, vs, mel = doux(u), h = hasard(i * 3 + j * 50 + 1);
        if (f.forme === 'chute') {
          // Du bas de la pastille du salaire au haut de l'anneau, en tombant.
          var S0 = [geo.anc[0] + h * 16, geo.anc[1] - 2], S1 = pt(0, R, 0);
          chemin = function (v) { return [lin(S0[0], S1[0], sortie(v)), S0[1] + (S1[1] - S0[1]) * v * v]; };
          de = 'creme'; vs = 'e'; mel = sortie(u);
        } else if (f.forme === 'vole') {
          // De la pastille de la dépense (en haut) jusqu'à la tête de la partie dépensée des Besoins : la perle part
          // vers la gauche, tourne autour de l'anneau à distance (au-dessus de la partie claire des Besoins, jamais de
          // l'or), puis entre dans l'arc.
          var ua = arcs(n, ta, argent(n, ta))[f.vers].dep, r0 = (geo.ay + 100 * geo.s - geo.anc[1] + 4) / geo.s, x0 = -(4 + Math.abs(h) * 22) / geo.s; // la moitié gauche de la pastille, loin de l'or
          chemin = (function (ua, r0, x0) {
            return function (v) {
              var w = doux(v), th = lin(1 + x0 / (2 * Math.PI * r0), ua, doux(prog(w, 0, 0.82)));
              var rr = w < 0.3 ? lin(r0, R * 1.28, sortie(w / 0.3)) : w < 0.78 ? R * 1.28 : lin(R * 1.28, R, doux((w - 0.78) / 0.22));
              return pt(th, rr, 0);
            };
          })(ua, r0, x0);
          de = 'creme'; vs = CLE[f.vers];
        } else {
          // Le long de l'anneau : du reste pas dépensé jusqu'au bout de l'or, en flottant un peu au-dessus.
          var Ad = arcs(n, td, argent(n, td))[f.de], Aa = arcs(n, ta, argent(n, ta)).or;
          var u0 = (Ad.dep + Ad.b) / 2, u1 = f.de === 'la' ? Aa.a + 1 : Aa.b;
          chemin = function (v) { return pt(lin(u0, u1, doux(v)), R + 9 * Math.sin(Math.PI * v), 0); };
          de = 'e'; vs = 'e';
        }
        res.push(perle(chemin, u, prog(u, 0, 0.12) * (1 - prog(u, 0.9, 1)), de, vs, mel, geo.r));
      }
    });
    // Les têtes lumineuses : au bout de l'arc qui bouge, avec une courte traîne le long de l'anneau.
    function tete(u, c, al, sens) {
      if (al <= 0.001 || u === undefined) return;
      var rot = A.rot;
      res.push(perle(function (v) { return pt(u - sens * (1 - v) * 0.15, R, rot); }, 1, al, c, c, 0, geo.r * 1.45));
    }
    if (n === 1 && A.or) tete(A.or.b, 'e', vers(t, 850, 1150, 3150, 3500), 1);
    if (n === 2) {
      if (A.la) tete(A.la.a, 'b', vers(t, 600, 900, 2300, 2700), -1);
      if (A.em) tete(A.em.a, 'p', vers(t, 3100, 3400, 4400, 4800), -1);
    }
    if (n === 3) {
      tete(A.la.dep, 'b', Math.max(vers(t, 1650, 1950, 2600, 2900), vers(t, 3550, 3800, 4000, 4300)), 1);
      tete(A.em.dep, 'p', vers(t, 5050, 5300, 5400, 5700), 1);
    }
    if (n === 4) {
      var mo = vers(t, 500, 800, 2300, 2700);
      tete(A.la.dep, 'b', mo, 1); tete(A.em.dep, 'p', mo, 1);
    }
    return res;
  }

  // ── L'état complet ──
  function etat(n, t) {
    n = Math.max(1, Math.min(4, Math.round(+n) || 1));
    var D = DUREES[n - 1];
    t = +t || 0; t = t < 0 ? 0 : t > D ? D : t;
    var m = argent(n, t), at = attention(n, t), A = arcs(n, t, m);
    var e = { etape: n, t: t, m: m, arcs: A, centre: null, releve: {}, pastilles: {}, halo: f3(0.42 + 0.4 * at.g) };
    // Le centre : deux couches, pour passer d'un nom à l'autre ; hl : le montant mis en valeur (en or).
    var C = { A: ['\u00C9pargne', m.e], B: ['\u00C9pargne', m.e], mix: 0, hl: at.g };
    if (n === 3) { C.A = ['\u00C9pargne', EPA]; C.B = ['Reste \u00E0 d\u00E9penser', m.b + m.p]; C.mix = doux(prog(t, 300, 800)); C.hl = 1 - doux(prog(t, 0, 500)); }
    if (n === 4) {
      C.B = ['Pas d\u00E9pens\u00E9', m.b + m.p];
      if (t < 3200) { C.A = ['Reste \u00E0 d\u00E9penser', m.b + m.p]; C.mix = doux(prog(t, 2600, 2950)); }
      else { C.A = ['\u00C9pargne', m.e]; C.mix = 1 - doux(prog(t, 3500, 3850)); }
    }
    e.centre = { A: { nom: C.A[0], montant: somme(C.A[1]) }, B: { nom: C.B[0], montant: somme(C.B[1]) }, mix: f3(C.mix), hl: f3(bornes(C.hl)) };
    // Le relevé. À la fin de l'étape 4, ce qui reste des Besoins et des Plaisirs descend jusqu'au bout pendant le
    // retour à l'épargne ; puis, quand l'anneau se recompose, un fondu enchaîné le remplace par ce qui a été dépensé,
    // avec le mot « dépensés » (jamais un compteur qui remonte).
    var bil = n === 4 ? doux(prog(t, 5450, 5950)) : 0;
    ['e', 'b', 'p'].forEach(function (c) {
      var x = c === 'e' ? 0 : bil;
      e.releve[c] = {
        montant: somme(m[c]), o: f3(1 - x),
        bilan: somme(c === 'b' ? m.db : c === 'p' ? m.dp : 0), ob: f3(x), q: f3(x),
        ligne: f3(0.5 + 0.5 * at.a[c])
      };
    });
    // Les pastilles : opacité, petit déplacement vertical (px), échelle.
    function pas(o, dy, sc) { return { o: f3(bornes(o)), dy: f2(dy), sc: f3(sc === undefined ? 1 : sc) }; }
    var P = e.pastilles;
    P.salaire = pas(0, 0); P.loyer = pas(0, 0); P.elec = pas(0, 0); P.resto = pas(0, 0); P.mois = pas(0, 0); P.plus = pas(0, 0);
    P.mois.fin = 0;
    if (n === 1) {
      var vin = sortie(prog(t, 150, 650)), vout = doux(prog(t, 3350, 3850));
      P.salaire = pas(vin * (1 - vout), 10 * (1 - vin) + 6 * vout, 1 - 0.08 * vout);
    } else if (n === 3) {
      // La dépense se présente, puis entre dans l'arc : elle descend un peu, rapetisse et s'efface.
      [['loyer', 900, 1800], ['elec', 2800, 3500], ['resto', 4300, 5100]].forEach(function (d) {
        var i1 = sortie(prog(t, d[1], d[1] + 400)), o1 = doux(prog(t, d[2], d[2] + 500));
        P[d[0]] = pas(i1 * (1 - o1), 8 * (1 - i1) + 10 * o1, 1 - 0.12 * o1);
      });
    } else if (n === 4) {
      var mi = sortie(prog(t, 150, 550)), so = doux(prog(t, 3200, 3500));
      P.mois = pas(mi * (1 - so), 8 * (1 - mi) + 6 * so); P.mois.fin = f3(doux(prog(t, 2500, 2850)));
      var pin = sortie(prog(t, 5300, 5750));
      P.plus = pas(pin, 0, 0.85 + 0.15 * pin); // elle se pose sur place (le relevé est le bas du dessin)
    }
    // L'onde : une seule, qui part de l'anneau quand il se ferme (étape 1) et quand l'épargne grandit (étape 4).
    var ou = n === 1 ? prog(t, 3300, 4150) : n === 4 ? prog(t, 5450, 6500) : 0, os = sortie(ou);
    e.onde = { r: f2(R + 16 * os), w: f2(14 * (1 - 0.8 * os)), o: f3(ou > 0 && ou < 1 ? 0.5 * Math.pow(1 - ou, 1.5) : 0) };
    e.perles = perles(n, t, A);
    return e;
  }

  // ── Le tracé d'un arc (bouts ronds, posés par la feuille de style) ──
  function point(u) { var x = u * TOUR; return f2(100 + R * Math.sin(x)) + ',' + f2(100 - R * Math.cos(x)); }
  function arcD(a, b) {
    if (!(b > a)) return '';
    if (b - a >= 0.9995) return 'M100,18A82,82 0 1 1 100,182A82,82 0 1 1 100,18';
    if (b - a < 0.0002) b = a + 0.0002;
    return 'M' + point(a) + 'A82,82 0 ' + (b - a > 0.5 ? 1 : 0) + ' 1 ' + point(b);
  }

  // ── Le DOM ──
  var tr = {};
  ['arc-or', 'clair-em', 'clair-la', 'plein-em', 'plein-la', 'bout-em', 'bout-la', 'dep-em', 'dep-la'].forEach(function (k) { tr[k] = $('.parcours-' + k); });
  var halos = $('.parcours-halos'), onde = $('.parcours-onde');
  var couches = $$('.parcours-couche').map(function (c) { return { el: c, nom: $('.parcours-etiquette', c), mt: $('.parcours-montant', c), n: $('.parcours-n', c) }; });
  var lignes = {};
  ['e', 'b', 'p'].forEach(function (c) {
    var l = $('.parcours-l-' + c), b = $('.parcours-s-bil', l);
    lignes[c] = { el: l, n: $('.parcours-n', l), somme: $('.parcours-somme', l), q: $('.parcours-qualif', l), bil: b, bn: b ? $('.parcours-n', b) : null };
  });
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
    attr(tour, 'transform', A.rot ? 'rotate(' + A.rot + ' 100 100)' : '');
    if (A.or) trace(tr['arc-or'], A.or.a, A.or.b, A.or.o); else trace(tr['arc-or'], 0, 0, 0);
    ['em', 'la'].forEach(function (c) {
      var P = A[c];
      if (!P) { ['clair-', 'plein-', 'bout-', 'dep-'].forEach(function (k) { trace(tr[k + c], 0, 0, 0); }); return; }
      trace(tr['clair-' + c], P.a, P.b, P.o);
      trace(tr['plein-' + c], P.a, P.b, f3(P.o * P.plein));
      trace(tr['dep-' + c], P.a, P.dep, f3(prog((P.dep - P.a) * CIRC, 0, 4)));
      trace(tr['bout-' + c], P.dep, P.b, f3(P.bout * prog((P.b - P.dep) * CIRC, 0, 2)));
    });
    attr(halos, 'opacity', String(e.halo));
    var C = e.centre, hl = C.hl;
    var coul = 'rgb(255,' + Math.round(lin(247, 190, hl)) + ',' + Math.round(lin(232, 61, hl)) + ')';
    [['A', 1 - C.mix], ['B', C.mix]].forEach(function (x, i) {
      var c = couches[i], d = C[x[0]];
      texte(c.nom, d.nom); texte(c.n, d.montant); prop(c.el, 'opacity', String(f3(x[1])));
      prop(c.mt, 'color', coul);
    });
    ['e', 'b', 'p'].forEach(function (c) {
      var d = lignes[c], s = e.releve[c];
      texte(d.n, s.montant); prop(d.somme, 'opacity', String(s.o)); prop(d.el, 'opacity', String(s.ligne));
      if (d.bil) { texte(d.bn, s.bilan); prop(d.bil, 'opacity', String(s.ob)); }
      if (d.q) prop(d.q, 'opacity', String(s.q));
    });
    var P = e.pastilles;
    for (var k in past) {
      var el = past[k], p = P[k];
      voir(el, p.o);
      prop(el, 'transform', 'translateY(' + p.dy + 'px)' + (p.sc !== 1 ? ' scale(' + p.sc + ')' : ''));
    }
    if (onde) {
      var O = e.onde;
      attr(onde, 'r', String(O.r)); prop(onde, 'stroke-width', String(O.w)); prop(onde, 'opacity', String(O.o));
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
  // Le départ : l'anneau vide (ou, sans mouvement, la fin de l'étape 1).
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
