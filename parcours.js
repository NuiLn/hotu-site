// HOTU, « Comment ça marche » : un anneau qui raconte un mois, en quatre étapes.
// Autonome : aucune dépendance, aucune variable globale, aucun stockage, aucune requête.
// L'animation est une fonction pure du temps : etat(t) donne tout ce qui s'affiche à l'instant t (en ms), ecrire()
// le pose dans la page, et l'horloge ne fait qu'avancer t. Le balisage de départ est l'état final : sans script, ou
// avec « réduire les animations », c'est lui qu'on voit, immobile ; le script pose l'affiche, puis joue une fois
// quand la moitié de la scène est à l'écran depuis 0,4 s.
// Sur la racine : la classe « joue » pendant la lecture, les événements « parcours:debut » et « parcours:fin »
// (ils remontent), et racine.parcours = { duree, etapes, etat(t), placer(t), jouer(depuis), pause(), lit() }.
(function () {
  'use strict';
  var racine = document.getElementById('parcours');
  if (!racine || racine.parcours || !racine.querySelector) return;

  // ── Le budget d'exemple (XPF), celui des écrans de l'app ──
  var REVENU = 320000, EPARGNE = 80000, BESOINS = 165000, PLAISIRS = 75000;
  var RESTE_B = 4570, RESTE_P = 6630, NON_DEPENSE = RESTE_B + RESTE_P; // 11 200
  var F_OR = EPARGNE / REVENU, F_LA = BESOINS / REVENU, F_EM = PLAISIRS / REVENU;
  var B_EM = F_OR + F_EM; // la frontière plaisirs / besoins, en bas de l'anneau

  // ── L'anneau, en unités du dessin (200 × 200) ──
  var CX = 100, CY = 100, R = 91, W = 12, G = 5, C = 2 * Math.PI * R;
  // W : épaisseur ; G : intervalle visible entre deux arcs, d'un bout rond à l'autre.

  // ── Le déroulé (ms) : début de chaque étape, puis la fin ──
  var ETAPES = [0, 3400, 8800, 14400], FIN = 18400;
  // Les dépenses : apparition (s), lecture, glissement le long de l'anneau, course (l'arc s'éteint derrière la perle).
  // Une seule perle à la fois : chacune a fini sa course avant que la suivante ne parte.
  var DEP = [
    { nom: 'Loyer', cat: 'lagon', m: 85000, s: 9200, lit: 450, glisse: 0, course: 750 },
    { nom: '\u00C9lectricit\u00E9', cat: 'lagon', m: 10400, s: 10750, lit: 400, glisse: 450, course: 380 },
    { nom: 'Restaurant', cat: 'em', m: 2500, s: 12350, lit: 400, glisse: 0, course: 340 }
  ];
  var depAvantL = 0, depAvantE = 0;
  DEP.forEach(function (d) {
    d.r = d.s + 300 + d.lit; d.a0 = d.r + 150; d.a1 = d.a0 + 400; d.g1 = d.a1 + d.glisse; d.c1 = d.g1 + d.course;
    if (d.cat === 'lagon') { d.avant = depAvantL; depAvantL += d.m; } else { d.avant = depAvantE; depAvantE += d.m; }
  });
  var DEP_L = BESOINS - RESTE_B, DEP_E = PLAISIRS - RESTE_P; // dépensé à la fin du mois

  var COUL = { or: [255, 190, 61], lagon: [28, 195, 215], em: [59, 207, 131], creme: [255, 247, 232] };
  var OPA_NEUTRE = 0.36, OPA_ETEINT = 0.24;

  // ── Outils ──
  function bornes(x) { return x < 0 ? 0 : x > 1 ? 1 : x; }
  function prog(t, a, b) { return bornes((t - a) / (b - a)); }
  function doux(x) { return x < 0.5 ? 4 * x * x * x : 1 - Math.pow(-2 * x + 2, 3) / 2; }
  function sortie(x) { return 1 - Math.pow(1 - x, 3); }
  function lin(a, b, u) { return a + (b - a) * u; }
  function bosse(t, a, b, c) { return t <= a || t >= c ? 0 : t < b ? sortie(prog(t, a, b)) : 1 - doux(prog(t, b, c)); }
  function f3(x) { return Math.round(x * 1000) / 1000; }
  function melange(a, b, u) {
    return 'rgb(' + Math.round(lin(a[0], b[0], u)) + ',' + Math.round(lin(a[1], b[1], u)) + ',' + Math.round(lin(a[2], b[2], u)) + ')';
  }
  // Un montant : arrondi à 10 XPF, groupes séparés par une espace fine insécable.
  function somme(v) {
    v = Math.round(Math.max(0, v) / 10) * 10;
    return String(v).replace(/\B(?=(\d{3})+(?!\d))/g, '\u202F');
  }
  function point(f, r) { var a = f * 2 * Math.PI; return [CX + r * Math.sin(a), CY - r * Math.cos(a)]; }

  // Un arc de l'anneau, pour la part [a, b] du tour (dans le sens des aiguilles d'une montre, depuis midi).
  // Ses bouts ronds restent dans sa part, à G / 2 de la frontière : deux arcs voisins ne se touchent jamais.
  // Trop court pour un arc entier : un point, plus fin et plus pâle, qui grandit (rien n'apparaît d'un coup).
  function arc(a, b) {
    var lv = (b - a) * C - G;
    if (lv <= 0.05) return { a: a, b: b, de: a, fin: a, w: 0, o: 0, d: '' };
    var w = W, o = 1, de, fin;
    if (lv < W) {
      w = lv; o = lv / W;
      var mi = (a + b) / 2; de = mi - 0.03 / C; fin = mi + 0.03 / C;
    } else {
      var i = (G / 2 + W / 2) / C; de = a + i; fin = b - i;
    }
    var p = point(de, R), q = point(fin, R);
    var d = 'M' + f3(p[0]) + ' ' + f3(p[1]) + 'A' + R + ' ' + R + ' 0 ' + (fin - de > 0.5 ? 1 : 0) + ' 1 ' + f3(q[0]) + ' ' + f3(q[1]);
    return { a: a, b: b, de: de, fin: fin, w: f3(w), o: f3(o), d: d };
  }
  // Un secteur depuis le centre, pour la part [de, a] du tour : il sépare la partie éteinte de la partie vive.
  function secteur(de, a) {
    if (a - de <= 0) return 'M0 0Z';
    var n = Math.max(2, Math.ceil((a - de) / 0.05)), s = 'M' + CX + ' ' + CY;
    for (var i = 0; i <= n; i++) { var p = point(de + (a - de) * i / n, 140); s += 'L' + f3(p[0]) + ' ' + f3(p[1]); }
    return s + 'Z';
  }

  // ── Le centre : une suite de phases, chacune avec son montant et son étiquette ──
  var TR = 380; // durée d'un passage d'une phase à la suivante
  function pNeutre(t) { return doux(prog(t, 800, 2500)); }
  function pOr(t) { return doux(prog(t, 3700, 5000)); }
  function pLagon(t) { return doux(prog(t, 5700, 6800)); }
  function pEm(t) { return doux(prog(t, 6900, 7900)); }
  function pBalai(t) { return doux(prog(t, 14500, 15400)); } // la fin du mois : les dépenses s'achèvent
  function pBout(t) { return doux(prog(t, 15900, 16300)); } // les deux restes vifs deviennent or
  function pFusion(t) { return doux(prog(t, 16200, 16600)); } // l'or s'étend pour les prendre
  // Le bilan, à la fin : la ligne Épargne monte à 91 200 XPF ; au même moment, Besoins et Plaisirs passent de ce qui
  // reste (0 XPF) à ce qui a été dépensé (l'ancien montant monte et s'efface, le nouveau arrive d'en dessous).
  var T_BILAN = 17190;
  function pVers(t) { return doux(prog(t, T_BILAN, T_BILAN + 400)); } // + 11 200 XPF sur la ligne Épargne
  function depenses(t) {
    var l = 0, e = 0;
    for (var i = 0; i < DEP.length; i++) {
      var d = DEP[i], u = doux(prog(t, d.g1, d.c1));
      if (d.cat === 'lagon') l += d.m * u; else e += d.m * u;
    }
    var b = pBalai(t);
    return { l: l + (DEP_L - depAvantL) * b, e: e + (DEP_E - depAvantE) * b };
  }
  // Un montant qui compte avec son arc suit ce qu'on en voit : rien tant que l'arc n'a pas paru, tout quand il est
  // complet (p : avancée de l'arc, f : sa part du tour une fois complet).
  function compte(p, f) { return bornes((p * f * C - G) / (f * C - G)); }
  var PHASES = [
    { t: 0, m: function (t) { return REVENU * compte(pNeutre(t), 1); }, e: 'votre revenu du mois', s: '' },
    { t: 3700, m: function (t) { return EPARGNE * compte(pOr(t), F_OR); }, e: 'd\u2019\u00E9pargne', s: 'd\u00E8s le d\u00E9but du mois' },
    { t: 8800, m: function (t) { var d = depenses(t); return BESOINS - d.l + PLAISIRS - d.e; }, e: 'reste \u00E0 d\u00E9penser', s: '' },
    { t: 15450, m: function () { return NON_DEPENSE; }, e: 'pas d\u00E9pens\u00E9', s: '\u00E0 la fin du mois' },
    { t: 16400, vide: true, m: function () { return NON_DEPENSE; }, e: 'pas d\u00E9pens\u00E9', s: '\u00E0 la fin du mois' }, // il part en pastille
    { t: 17000, m: function () { return EPARGNE + NON_DEPENSE; }, e: 'd\u2019\u00E9pargne ce mois-ci', s: '' } // paraît quand la pastille arrive
  ];
  function couche(ph, t, om, oe, ym, ye) {
    var v = ph.vide ? 0 : 1;
    return { m: somme(ph.m(t)), e: ph.e, s: ph.s, om: f3(om * v), oe: f3(oe * v), ym: f3(ym), ye: f3(ye) };
  }
  function centre(t) {
    var i = PHASES.length - 1;
    while (i > 0 && t < PHASES[i].t) i--;
    var cur = PHASES[i], prec = i > 0 ? PHASES[i - 1] : null, res = [];
    var autre = prec || PHASES[1];
    if (!prec || t >= cur.t + TR) {
      res[i % 2] = couche(cur, t, 1, 1, 0, 0);
      res[(i + 1) % 2] = couche(autre, prec ? cur.t : autre.t, 0, 0, 0, 0);
      return res;
    }
    // Passage : l'ancienne part vers le haut, la nouvelle arrive d'en dessous, à peine chevauchées.
    var u = prog(t, cur.t, cur.t + TR), dehors = sortie(prog(u, 0, 0.55)), dedans = sortie(prog(u, 0.4, 1));
    var meme = somme(prec.m(cur.t)) === somme(cur.m(cur.t)) && !prec.vide && !cur.vide;
    res[(i + 1) % 2] = couche(prec, Math.min(t, cur.t), meme ? 0 : 1 - dehors, 1 - dehors, meme ? 0 : -5 * dehors, -5 * dehors);
    res[i % 2] = couche(cur, t, meme ? 1 : dedans, dedans, meme ? 0 : 5 * (1 - dedans), 5 * (1 - dedans));
    return res;
  }

  // ── La mise en page, mesurée (positions en px dans .parcours-dessin) ──
  var geo = { k: 1, cx: 0, cy: 0, hautY: 0, fenteX: 0, fenteY: 0, cibleX: 0, cibleY: 0, perle: 12 };

  function bezier(p0, c, p1, u) {
    var v = 1 - u;
    return [v * v * p0[0] + 2 * v * u * c[0] + u * u * p1[0], v * v * p0[1] + 2 * v * u * c[1] + u * u * p1[1]];
  }
  function surAnneau(f) { var a = f * 2 * Math.PI, r = R * geo.k; return [geo.cx + r * Math.sin(a), geo.cy - r * Math.cos(a)]; }

  // ── L'état complet à l'instant t ──
  function etat(t) {
    t = +t || 0; t = t < 0 ? 0 : t > FIN ? FIN : t;
    var pN = pNeutre(t), pO = pOr(t), pL = pLagon(t), pE = pEm(t), bout = pBout(t), fus = pFusion(t);
    var dep = depenses(t);
    var x = F_OR * pO, y = F_LA * pL, z = F_EM * pE;
    var bL = RESTE_B / REVENU * fus, bE = RESTE_P / REVENU * fus;
    // Les parts du tour : l'or (épargne) d'abord, le lagon (besoins) depuis midi en sens inverse, l'émeraude
    // (plaisirs) entre les deux ; le neutre (le revenu pas encore partagé) prend ce qui n'est à personne.
    var seg = { neutre: [x + z, pN * (1 - y)], or: [-bL, x + bE], lagon: [1 - y, 1 - bL], em: [F_OR + bE, F_OR + z] };
    var arcs = {};
    for (var cle in seg) arcs[cle] = arc(seg[cle][0], seg[cle][1]);
    // Ce qui est dépensé s'éteint : le lagon depuis son début, l'émeraude depuis sa fin (les restes vifs touchent l'or).
    var frontL = seg.lagon[0] + dep.l / REVENU, frontE = seg.em[1] - dep.e / REVENU;
    arcs.lagon.front = frontL; arcs.em.front = frontE;
    var e = {
      t: t,
      etape: t >= ETAPES[3] ? 3 : t >= ETAPES[2] ? 2 : t >= ETAPES[1] ? 1 : 0,
      arcs: arcs,
      coupes: {
        ld: secteur(seg.lagon[0] - 0.1, frontL), lv: secteur(frontL, seg.lagon[1] + 0.1),
        ed: secteur(frontE, seg.em[1] + 0.1), ev: secteur(seg.em[0] - 0.1, frontE)
      },
      vif: { lagon: melange(COUL.lagon, COUL.or, bout), em: melange(COUL.em, COUL.or, bout) },
      halo: f3(0.55 * (bosse(t, 4400, 5050, 6100) + bosse(t, 15950, 16600, 17600))),
      centre: centre(t),
      releve: [],
      pastilles: [],
      perle: { x: 0, y: 0, o: 0, d: geo.perle, c: 'lagon' },
      etapes: []
    };
    // Le relevé : ce qui est encore disponible dans chaque part ; une ligne à zéro s'atténue. À la fin, le bilan :
    // Besoins et Plaisirs montrent ce qui a été dépensé (« dépensés »), l'Épargne ce qui a été mis de côté.
    var vals = [BESOINS * compte(pL, F_LA) - dep.l - RESTE_B * bout, PLAISIRS * compte(pE, F_EM) - dep.e - RESTE_P * bout, EPARGNE * compte(pO, F_OR) + NON_DEPENSE * pVers(t)];
    var ub = prog(t, T_BILAN, T_BILAN + TR), apres = ub >= 0.5;
    var sb = apres ? sortie(prog(ub, 0.5, 1)) : 1 - sortie(prog(ub, 0, 0.5)); // l'ancien s'efface, puis le nouveau paraît
    var bilan = [DEP_L, DEP_E];
    for (var j = 0; j < 3; j++) {
      var passe = j < 2;
      e.releve.push({
        m: somme(passe && apres ? bilan[j] : vals[j]), o: f3(bornes(vals[j] / 3000)), b: passe && apres ? 1 : 0,
        s: f3(passe ? sb : 1), y: f3(passe ? (apres ? 5 : -5) * (1 - sb) : 0)
      });
    }

    // Les pastilles. 0 : le salaire, qui descend dans l'anneau et le remplit depuis midi.
    var pp = pastilles;
    var hautY = geo.hautY, cibleHaut = geo.cy - R * geo.k;
    e.pastilles.push({ x: geo.cx, y: lin(hautY, cibleHaut, doux(prog(t, 250, 900))), o: f3(1 - prog(t, 700, 950)), s: f3(1 - 0.35 * prog(t, 650, 950)) });
    // 1 à 3 : les dépenses. Chacune paraît à droite du bas de l'anneau, se lit, puis devient une perle qui entre
    // par le bas et éteint son arc en avançant.
    var entree = surAnneau(B_EM);
    for (var k = 0; k < DEP.length; k++) {
      var d = DEP[k], w = pp[k + 1] ? pp[k + 1].w : 120;
      var vient = sortie(prog(t, d.s, d.s + 300)), part = prog(t, d.r, d.r + 250);
      e.pastilles.push({ x: geo.fenteX + w / 2, y: geo.fenteY + 8 * (1 - vient), o: f3(vient * (1 - part)), s: f3(1 - 0.3 * part) });
      if (t >= d.r && t <= d.c1 + 80) {
        var p0 = [geo.fenteX + 15, geo.fenteY], pos, taille = geo.perle;
        if (t < d.a1) {
          var ctrl = [entree[0] + 0.3 * (p0[0] - entree[0]), Math.max(p0[1], entree[1]) + 34 * geo.k];
          pos = bezier(p0, ctrl, entree, doux(prog(t, d.a0, d.a1)));
          taille = lin(8, geo.perle, doux(prog(t, d.a0, d.a1)));
        } else if (t < d.g1) {
          var dest = d.cat === 'lagon' ? B_EM + d.avant / REVENU : B_EM - d.avant / REVENU;
          pos = surAnneau(lin(B_EM, dest, doux(prog(t, d.a1, d.g1))));
        } else {
          pos = surAnneau(d.cat === 'lagon' ? frontL : frontE);
        }
        e.perle = {
          x: f3(pos[0]), y: f3(pos[1]), d: f3(taille), c: d.cat,
          o: f3(prog(t, d.r, d.r + 150) * (1 - prog(t, d.c1 - 0.3 * d.course, d.c1 + 80)))
        };
      }
    }
    // 4 : « + 11 200 XPF », le montant pas dépensé, qui quitte le centre pour la ligne Épargne. Elle paraît quand
    // l'ancien montant du centre s'est presque effacé (les deux textes ne se superposent pas).
    var w4 = pp[4] ? pp[4].w : 110, vol = doux(prog(t, 16700, 17150));
    var dep4 = [geo.cx, geo.cy - 4], arr4 = [geo.cibleX + w4 / 2 - 6, geo.cibleY];
    var c4 = [(dep4[0] + arr4[0]) / 2, Math.min(dep4[1], arr4[1]) - 26 * geo.k];
    var p4 = bezier(dep4, c4, arr4, vol);
    e.pastilles.push({
      x: f3(p4[0]), y: f3(p4[1]),
      // Posée sur le montant Épargne, elle s'efface vite : il ne compte qu'une fois qu'elle est presque partie.
      o: f3(sortie(prog(t, 16520, 16720)) * (1 - prog(t, 17120, 17210))),
      s: f3(lin(0.85, 1, sortie(prog(t, 16520, 16720))) - 0.15 * prog(t, 17120, 17210))
    });
    for (var q = 0; q < e.pastilles.length; q++) { e.pastilles[q].x = f3(e.pastilles[q].x); e.pastilles[q].y = f3(e.pastilles[q].y); }

    // Les étapes : celle en cours en avant, les autres atténuées (toutes nettes à l'affiche et à la fin).
    for (var n = 0; n < 4; n++) {
      var deb = ETAPES[n], fin = n < 3 ? ETAPES[n + 1] : FIN;
      var dedans = n === 0 ? 1 - prog(t, fin, fin + 300) : Math.min(prog(t, deb, deb + 300), 1 - prog(t, fin, fin + 300));
      var a = Math.max(dedans, 1 - prog(t, 0, 300), prog(t, FIN - 400, FIN));
      e.etapes.push({ a: f3(a), p: f3(t >= FIN ? 1 : prog(t, deb, fin)) });
    }
    return e;
  }

  // ── Le DOM ──
  var dessin = racine.querySelector('.parcours-dessin');
  var svg = racine.querySelector('.parcours-svg');
  if (!dessin || !svg) return;
  var $ = function (s, r) { return (r || racine).querySelector(s); };
  var dom = {
    neutre: $('.parcours-arc-neutre'), or: $('.parcours-arc-or'), halo: $('.parcours-halo'),
    ld: $('.parcours-arc-lagon.parcours-eteint'), lv: $('.parcours-arc-lagon.parcours-vif'),
    ed: $('.parcours-arc-em.parcours-eteint'), ev: $('.parcours-arc-em.parcours-vif'),
    cld: $('#parcours-c-ld path'), clv: $('#parcours-c-lv path'), ced: $('#parcours-c-ed path'), cev: $('#parcours-c-ev path'),
    couches: Array.prototype.slice.call(racine.querySelectorAll('.parcours-couche')),
    lignes: Array.prototype.slice.call(racine.querySelectorAll('.parcours-ligne')),
    etapes: Array.prototype.slice.call(racine.querySelectorAll('.parcours-etape'))
  };
  var pastilles = [];
  var perle = null, bouton = null;

  // Écrit seulement ce qui change.
  function attr(el, n, v) { if (!el) return; var c = el['_p_' + n]; if (c !== v) { el['_p_' + n] = v; el.setAttribute(n, v); } }
  function prop(el, n, v) { if (!el) return; var c = el['_s_' + n]; if (c !== v) { el['_s_' + n] = v; el.style.setProperty(n, v); } }
  function texte(el, v) { if (el && el._t !== v) { el._t = v; el.textContent = v; } }

  function ecrireArc(el, a, base) {
    attr(el, 'd', a.d); attr(el, 'stroke-width', String(a.w)); attr(el, 'opacity', String(f3(a.o * base)));
  }
  function ecrire(e) {
    ecrireArc(dom.neutre, e.arcs.neutre, OPA_NEUTRE);
    ecrireArc(dom.or, e.arcs.or, 1);
    attr(dom.halo, 'd', e.arcs.or.d); attr(dom.halo, 'stroke-width', String(e.arcs.or.w)); attr(dom.halo, 'opacity', String(f3(e.halo * e.arcs.or.o)));
    ecrireArc(dom.ld, e.arcs.lagon, OPA_ETEINT); ecrireArc(dom.lv, e.arcs.lagon, 1);
    ecrireArc(dom.ed, e.arcs.em, OPA_ETEINT); ecrireArc(dom.ev, e.arcs.em, 1);
    prop(dom.lv, 'stroke', e.vif.lagon); prop(dom.ev, 'stroke', e.vif.em);
    attr(dom.cld, 'd', e.coupes.ld); attr(dom.clv, 'd', e.coupes.lv); attr(dom.ced, 'd', e.coupes.ed); attr(dom.cev, 'd', e.coupes.ev);
    for (var i = 0; i < 2 && i < dom.couches.length; i++) {
      var c = e.centre[i], el = dom.couches[i];
      var mt = el.querySelector('.parcours-montant'), et = el.querySelector('.parcours-etiquette'), so = el.querySelector('.parcours-sous');
      // La ligne du dessous garde sa place même vide : le montant ne bouge pas quand seule l'étiquette change.
      texte(mt.querySelector('.parcours-n'), c.m); texte(et, c.e); texte(so, c.s || '\u00A0');
      prop(so, 'visibility', c.s ? 'visible' : 'hidden');
      prop(mt, 'opacity', String(c.om)); prop(mt, 'transform', c.ym ? 'translateY(' + c.ym + 'px)' : 'none');
      prop(et, 'opacity', String(c.oe)); prop(et, 'transform', c.ye ? 'translateY(' + c.ye + 'px)' : 'none');
      prop(so, 'opacity', String(c.oe)); prop(so, 'transform', c.ye ? 'translateY(' + c.ye + 'px)' : 'none');
    }
    for (var j = 0; j < dom.lignes.length; j++) {
      var L = dom.lignes[j], rv = e.releve[j];
      texte(L.querySelector('.parcours-n'), rv.m);
      prop(L, '--parcours-o', String(rv.o)); prop(L, '--parcours-b', String(rv.b));
      prop(L, '--parcours-s', String(rv.s)); prop(L, '--parcours-y', rv.y + 'px');
    }
    for (var k = 0; k < pastilles.length; k++) {
      var p = pastilles[k], s = e.pastilles[k];
      prop(p.el, 'opacity', String(s.o));
      prop(p.el, 'visibility', s.o > 0 ? 'visible' : 'hidden');
      prop(p.el, 'transform', 'translate(' + f3(s.x - p.w / 2) + 'px,' + f3(s.y - p.h / 2) + 'px) scale(' + s.s + ')');
    }
    if (perle) {
      var b = e.perle;
      prop(perle, 'opacity', String(b.o));
      prop(perle, 'visibility', b.o > 0 ? 'visible' : 'hidden');
      prop(perle, 'width', b.d + 'px'); prop(perle, 'height', b.d + 'px');
      prop(perle, 'transform', 'translate(' + f3(b.x - b.d / 2) + 'px,' + f3(b.y - b.d / 2) + 'px)');
      prop(perle, 'background-color', 'var(--parcours-' + b.c + ')');
    }
    for (var n = 0; n < dom.etapes.length; n++) {
      prop(dom.etapes[n], '--parcours-a', String(e.etapes[n].a));
      prop(dom.etapes[n], '--parcours-p', String(e.etapes[n].p));
    }
  }

  // ── L'horloge ──
  var t = FIN, lecture = false, vu = false, horsEcran = false, ratio = 0, attente = 0, dernier = 0, raf = 0, actif = false;

  function placer(x) { t = x < 0 ? 0 : x > FIN ? FIN : x; ecrire(etat(t)); }
  function emettre(nom) {
    var ev;
    try { ev = new CustomEvent(nom, { bubbles: true }); } catch (err) { ev = document.createEvent('CustomEvent'); ev.initCustomEvent(nom, true, false, null); }
    racine.dispatchEvent(ev);
  }
  // Le nom du bouton dit ce que fera le clic : lire (jamais lue), mettre en pause (pendant la lecture), revoir.
  function majBouton() {
    if (!bouton) return;
    bouton.setAttribute('aria-label', lecture ? 'Mettre l\u2019animation en pause' : vu ? 'Revoir l\u2019animation' : 'Lire l\u2019animation');
    bouton.firstChild.innerHTML = lecture ? '<path d="M9 6v12M15 6v12"/>'
      : vu ? '<path d="M17 3l3 3-3 3M4 11V9a3 3 0 0 1 3-3h13M7 21l-3-3 3-3M20 13v2a3 3 0 0 1-3 3H4"/>'
      : '<path d="M8.5 5.5v13l10-6.5z"/>';
  }
  function boucle(maintenant) {
    raf = 0;
    if (!lecture) return;
    var dt = maintenant - dernier; dernier = maintenant;
    t = Math.min(FIN, t + (dt > 0 ? Math.min(dt, 100) : 0)); // un onglet revenu au premier plan ne saute pas
    ecrire(etat(t));
    if (t >= FIN) { arreter(); return; }
    raf = requestAnimationFrame(boucle);
  }
  function jouer(depuis) {
    if (!actif) return;
    if (typeof depuis === 'number') t = depuis;
    if (t >= FIN) t = 0;
    vu = true; horsEcran = false;
    if (attente) { clearTimeout(attente); attente = 0; }
    if (bouton) bouton.hidden = false;
    ecrire(etat(t));
    if (!lecture) { lecture = true; racine.classList.add('joue'); majBouton(); emettre('parcours:debut'); }
    dernier = performance.now();
    if (!raf) raf = requestAnimationFrame(boucle);
  }
  function arreter() {
    if (raf) { cancelAnimationFrame(raf); raf = 0; }
    if (lecture) { lecture = false; racine.classList.remove('joue'); majBouton(); emettre('parcours:fin'); }
  }
  // Pause voulue (bouton, ou la page qui lance un film) : elle ne reprend pas d'elle-même.
  function pause() { horsEcran = false; vu = true; if (attente) { clearTimeout(attente); attente = 0; } arreter(); }

  // La scène à l'écran : la première lecture, la pause en sortant, la reprise au retour.
  function surVue() {
    if (lecture && ratio < 0.25) { arreter(); horsEcran = true; }
    var peut = ratio >= 0.5 && !lecture && (!vu || horsEcran);
    if (peut && !attente) {
      attente = setTimeout(function () { attente = 0; if (ratio >= 0.5 && !lecture && (!vu || horsEcran)) jouer(); }, 400);
    } else if (!peut && attente) { clearTimeout(attente); attente = 0; }
  }

  function mesurer() {
    var d = dessin.getBoundingClientRect(), a = svg.getBoundingClientRect();
    if (!a.width) return;
    geo.k = a.width / 200;
    geo.cx = a.left - d.left + a.width / 2; geo.cy = a.top - d.top + a.height / 2;
    var hmax = 0;
    for (var i = 0; i < pastilles.length; i++) {
      pastilles[i].w = pastilles[i].el.offsetWidth; pastilles[i].h = pastilles[i].el.offsetHeight;
      if (i >= 1 && i <= 3) hmax = Math.max(hmax, pastilles[i].h);
    }
    var rext = (R + W / 2) * geo.k;
    geo.hautY = geo.cy - rext - (geo.k > 1.1 ? 12 : 7) - (pastilles[0] ? pastilles[0].h / 2 : 15);
    var rl = $('.parcours-releve').getBoundingClientRect();
    geo.fenteX = rl.left - d.left; geo.fenteY = geo.cy + rext - hmax / 2;
    var se = dom.lignes[2] ? dom.lignes[2].querySelector('.parcours-somme').getBoundingClientRect() : rl;
    geo.cibleX = se.left - d.left; geo.cibleY = se.top - d.top + se.height / 2;
    geo.perle = f3(W * geo.k * 0.95);
  }
  function remettre() { mesurer(); ecrire(etat(t)); }

  // ── Les pièces que seul le script ajoute : pastilles, perle, boutons ──
  function pastille(cle, nom, montant, deuxLignes) {
    var el = document.createElement('span');
    el.className = 'parcours-pastille' + (deuxLignes ? ' parcours-pastille-2' : '');
    el.innerHTML = '<i class="parcours-pastille-point" style="background:var(--parcours-' + cle + ')"></i>' +
      (nom ? '<span class="parcours-pastille-nom">' + nom + '</span>' : '') +
      '<b class="parcours-pastille-somme">' + montant + '<span class="parcours-u">\u00A0XPF</span></b>';
    $('.parcours-dessin').appendChild(el);
    pastilles.push({ el: el, w: 0, h: 0 });
  }
  var etapesBoutons = [];
  function activer() {
    if (actif) return;
    actif = true;
    racine.classList.add('parcours-actif');
    pastille('creme', 'Salaire', '+\u202F' + somme(REVENU), false);
    DEP.forEach(function (d) { pastille(d.cat, d.nom, '\u2212\u202F' + somme(d.m), true); });
    pastille('or', '', '+\u202F' + somme(NON_DEPENSE), false);
    perle = document.createElement('span'); perle.className = 'parcours-perle'; dessin.appendChild(perle);
    // Le bouton rond, présent dès l'affiche (on l'atteint au clavier avant même la première lecture).
    bouton = document.createElement('button');
    bouton.type = 'button'; bouton.className = 'parcours-bouton';
    bouton.innerHTML = '<svg viewBox="0 0 24 24" aria-hidden="true" focusable="false"></svg>';
    bouton.addEventListener('click', function () { if (lecture) pause(); else jouer(0); });
    $('.parcours-scene').appendChild(bouton);
    majBouton();
    // Chaque titre d'étape devient un bouton : l'animation reprend au début de cette étape.
    var aide = document.createElement('span');
    aide.id = 'parcours-aide'; aide.className = 'parcours-lecteur'; aide.textContent = 'Rejoue l\u2019animation \u00E0 partir de cette \u00E9tape.';
    racine.appendChild(aide);
    dom.etapes.forEach(function (li, i) {
      var h = li.querySelector('.parcours-titre'), b = document.createElement('button');
      b.type = 'button'; b.className = 'parcours-bouton-etape'; b.setAttribute('aria-describedby', 'parcours-aide');
      while (h.firstChild) b.appendChild(h.firstChild);
      h.appendChild(b);
      b.addEventListener('click', function () { jouer(ETAPES[i]); });
      etapesBoutons.push(b);
    });
    remettre();
    placer(0); // l'affiche
  }
  // « Réduire les animations » demandé en cours de route : l'état final, immobile, et des étapes en texte.
  function desactiver() {
    if (!actif) return;
    arreter(); if (attente) { clearTimeout(attente); attente = 0; }
    placer(FIN);
    actif = false;
    racine.classList.remove('parcours-actif');
    pastilles.forEach(function (p) { p.el.remove(); }); pastilles = [];
    if (perle) { perle.remove(); perle = null; }
    if (bouton) { bouton.remove(); bouton = null; }
    var aide = document.getElementById('parcours-aide'); if (aide) aide.remove();
    etapesBoutons.forEach(function (b) { var h = b.parentNode; while (b.firstChild) h.insertBefore(b.firstChild, b); b.remove(); });
    etapesBoutons = [];
    dom.etapes.forEach(function (li) { li.style.removeProperty('--parcours-a'); li.style.removeProperty('--parcours-p'); });
  }

  // ── Mise en route ──
  var mq = window.matchMedia ? matchMedia('(prefers-reduced-motion: reduce)') : null;
  var avecIO = 'IntersectionObserver' in window;
  racine.parcours = {
    duree: FIN,
    etapes: ETAPES.slice(),
    etat: etat,
    placer: function (x) { pause(); if (actif) placer(x); },
    jouer: function (x) { jouer(typeof x === 'number' ? x : 0); },
    pause: pause,
    lit: function () { return lecture; },
    temps: function () { return t; }
  };
  if (mq && mq.matches) return; // le balisage montre déjà l'état final
  activer();
  if (avecIO) {
    new IntersectionObserver(function (es) { ratio = es[es.length - 1].intersectionRatio; surVue(); }, { threshold: [0, 0.25, 0.5] }).observe(dessin);
  } else {
    placer(FIN); vu = true; majBouton(); // sans moyen de savoir quand elle est vue : l'image finale, et « Revoir »
  }
  if ('ResizeObserver' in window) new ResizeObserver(function () { if (actif) remettre(); }).observe(dessin);
  else window.addEventListener('resize', function () { if (actif) remettre(); });
  if (document.fonts && document.fonts.ready) document.fonts.ready.then(function () { if (actif) remettre(); });
  if (mq) {
    var surChange = function () { if (mq.matches) desactiver(); };
    if (mq.addEventListener) mq.addEventListener('change', surChange); else if (mq.addListener) mq.addListener(surChange);
  }
})();
