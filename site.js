// HOTU, page de présentation. Aucune dépendance, aucun stockage, aucun appel réseau.
// Ce qui bouge, et rien d'autre : la barre du haut, les films de l'app et le schéma « Comment ça marche »
// (parcours.js), jamais deux à la fois ; l'entrée des titres et des cartes au défilement, une fois.
// (Le halo du premier écran est en CSS.) Sans script, rien n'est caché.
(function () {
  'use strict';
  var html = document.documentElement;
  html.classList.add('js');
  var calme = !!(window.matchMedia && matchMedia('(prefers-reduced-motion: reduce)').matches);
  var avecIO = 'IntersectionObserver' in window;
  var $ = function (s, r) { return (r || document).querySelector(s); };
  var $$ = function (s, r) { return Array.prototype.slice.call((r || document).querySelectorAll(s)); };

  // ── La barre du haut : disparaît quand on descend, revient en pastille quand on remonte ──
  var barre = $('#barre'), dernierY = window.scrollY;
  function majBarre() {
    var y = window.scrollY, d = y - dernierY;
    if (y < 40) { barre.classList.remove('cachee', 'pastille'); }
    else if (d > 4) { barre.classList.add('cachee'); }
    else if (d < -4) { barre.classList.remove('cachee'); barre.classList.add('pastille'); }
    dernierY = y;
  }

  // ── La couleur de la barre du navigateur suit la section à l'écran ──
  var meta = $('meta[name="theme-color"]'), sections = $$('[data-couleur]'), couleurActuelle = '';
  function majCouleur() {
    var c = '';
    for (var i = sections.length - 1; i >= 0; i--) {
      var r = sections[i].getBoundingClientRect();
      if (r.top <= 1 && r.bottom > 1) { c = sections[i].getAttribute('data-couleur'); break; }
    }
    if (c && c !== couleurActuelle) { couleurActuelle = c; meta.setAttribute('content', c); }
  }

  // ── Films : l'image fixe d'abord, pour tous. Un film part quand son téléphone est bien visible (60 % ; celui du
  //    premier écran : 30 %, après le chargement) et l'est encore 0,4 s plus tard : pas pendant un défilement rapide.
  //    Il ne compte pour « vu » que s'il est allé au bout, ou si le visiteur l'a mis en pause ; interrompu parce
  //    qu'il sort de l'écran, il repartira du début la prochaine fois. Jamais deux à la fois. Le bouton paraît à la
  //    première image jouée ; il met en pause, puis propose de revoir. Rien en mouvement réduit, ni en économie
  //    de données. ──
  var eco = !!(navigator.connection && navigator.connection.saveData);
  var enCours = null, figures = [];
  // Le schéma animé de « Comment ça marche » (parcours.js) passe avant les films : quand il commence, un film en
  // cours s'arrête sans compter pour « vu » ; tant qu'il joue (classe « joue »), aucun film ne part.
  var schema = document.getElementById('parcours');
  function schemaJoue() { return !!(schema && schema.classList.contains('joue')); }
  var ICONE_PAUSE = '<path d="M9 6v12M15 6v12"/>', ICONE_REVOIR = '<use href="#boucle"/>';
  function seuil(fig) { return fig.classList.contains('tel-hero') ? 0.3 : 0.6; }
  // Le nom du bouton dit ce que fera un clic : mettre en pause ce qui joue (ou va jouer), sinon revoir.
  function majBouton(fig) {
    var b = fig.bouton, joue = fig.video && !fig.video.paused;
    var nom = (joue ? 'Mettre en pause le film ' : 'Revoir le film ') + fig.getAttribute('data-nom');
    b.setAttribute('aria-label', nom);
    b.title = nom; // le même mot au survol : l'icône seule ne suffisait pas à dire « revoir »
    $('svg', b).innerHTML = joue ? ICONE_PAUSE : ICONE_REVOIR;
  }
  // Pause ou fin (certains navigateurs n'émettent que « ended ») : l'image fixe revient en fondu, la place se libère.
  function arret(fig) {
    if (fig.video && fig.video.ended) fig.vu = true;
    fig.classList.remove('joue');
    if (enCours === fig) enCours = null;
    if (fig.bouton) majBouton(fig);
    chercher();
  }
  function preparer(fig) {
    if (fig.video || fig.sansFilm) return;
    var v = document.createElement('video'), b = document.createElement('button');
    v.muted = true; v.playsInline = true; v.preload = 'auto';
    v.setAttribute('muted', ''); v.setAttribute('playsinline', ''); v.setAttribute('aria-hidden', 'true');
    v.className = 'film';
    v.addEventListener('playing', function () { fig.classList.add('joue'); b.hidden = false; majBouton(fig); });
    v.addEventListener('play', function () { majBouton(fig); });
    v.addEventListener('pause', function () { arret(fig); });
    v.addEventListener('ended', function () { arret(fig); });
    v.addEventListener('canplay', function () { if (fig.lent) { fig.lent = false; chercher(); } });    v.addEventListener('error', function () { v.remove(); b.remove(); fig.video = fig.bouton = null; fig.sansFilm = true; arret(fig); }, true);
    v.src = fig.getAttribute('data-film');
    $('.tel-ecran', fig).appendChild(v);
    // Pastille ronde, hors de l'écran du téléphone ; cachée jusqu'à la première image jouée.
    b.type = 'button'; b.className = 'film-bouton'; b.hidden = true;
    b.innerHTML = '<svg viewBox="0 0 24 24" aria-hidden="true" focusable="false"></svg>';
    b.addEventListener('click', function () { if (v.paused) lancer(fig); else { fig.vu = true; v.pause(); } });
    fig.appendChild(b);
    fig.video = v; fig.bouton = b;
    majBouton(fig);
  }
  function lancer(fig) {
    preparer(fig);
    var v = fig.video; if (!v) return;
    if (enCours && enCours !== fig && enCours.video) enCours.video.pause();
    enCours = fig;
    // Le visiteur relance un film pendant le schéma : le schéma se met en pause (il ne reprendra pas de lui-même).
    if (schemaJoue() && schema.parcours) schema.parcours.pause();
    if (v.ended || v.currentTime > 0) v.currentTime = 0;
    // Un film qui n'arrive pas (réseau lent) rend la place au bout de 3 s : un autre téléphone visible peut jouer.
    // Il retentera sa chance quand il pourra jouer (« canplay »).
    clearTimeout(fig.delai);
    fig.delai = setTimeout(function () { if (enCours === fig && !fig.classList.contains('joue')) { fig.lent = true; v.pause(); } }, 3000);
    v.play().catch(function (err) {
      if (err && err.name === 'NotAllowedError') fig.vu = true; // lecture refusée par le navigateur : l'image fixe reste
      fig.classList.remove('joue'); if (enCours === fig) enCours = null; majBouton(fig);
    });
  }
  // Un film pas encore vu, bien visible, et rien d'autre qui joue : il part s'il est toujours là 0,4 s plus tard.
  function pret(fig) { return !fig.vu && !fig.sansFilm && !fig.lent && fig.ratio >= seuil(fig); }
  function chercher() {
    if (enCours || schemaJoue()) return;
    figures.forEach(function (fig) {
      if (pret(fig) && !fig.attente) fig.attente = setTimeout(function () { fig.attente = 0; if (!enCours && !schemaJoue() && pret(fig)) lancer(fig); }, 400);
    });
  }
  if (!calme && !eco && avecIO) {
    figures = $$('[data-film]');
    var ioVue = new IntersectionObserver(function (entrees) {
      entrees.forEach(function (e) {
        var fig = e.target; fig.ratio = e.intersectionRatio;
        if (fig.ratio < seuil(fig)) { clearTimeout(fig.attente); fig.attente = 0; }
        // Sorti de l'écran pendant sa lecture : il s'arrête, et repartira du début (s'il n'était pas déjà vu).
        if (fig.ratio < 0.3 && fig.video && !fig.video.paused) fig.video.pause();
      });
      chercher();
    }, { threshold: [0, 0.3, 0.6] });
    // Chargement : un peu avant que le téléphone n'arrive à l'écran.
    var ioCharge = new IntersectionObserver(function (entrees) {
      entrees.forEach(function (e) { if (e.isIntersecting) { preparer(e.target); ioCharge.unobserve(e.target); } });
    }, { rootMargin: '0px 0px 25% 0px' });
    // Tout commence après le chargement de la page : le film du premier écran ne la ralentit pas.
    window.addEventListener('load', function () {
      figures.forEach(function (fig) { ioCharge.observe(fig); ioVue.observe(fig); });
    });
    // Le schéma commence : le film en cours (ou sur le point de partir) s'arrête, sans compter pour « vu ».
    // Il s'arrête (pause ou fin) : les films reprennent leur règle.
    document.addEventListener('parcours:debut', function () {
      figures.forEach(function (fig) { clearTimeout(fig.attente); fig.attente = 0; });
      if (enCours && enCours.video) enCours.video.pause();
    });
    document.addEventListener('parcours:fin', function () { chercher(); });
  }

  // ── L'entrée au défilement : les titres de section et les cartes entrent une seule fois (fondu et glissement de
  //    14 px, 450 ms, 70 ms d'écart entre voisines). Seul ce qui est sous l'écran au démarrage est caché : rien ne
  //    clignote, et une page rouverte au milieu montre tout de suite ce qui est à l'écran. Rien en mouvement réduit.
  //    Une fois entré, l'élément retrouve son état ordinaire (classes et délai retirés). ──
  if (!calme && avecIO) {
    var aVoir = $$('.sec > .grille > h2.titre, .tete > h2.titre, .aussi, .carte, .vig, .prive-carte').filter(function (el) {
      // Les cartes de la rangée qui glisse (téléphone) restées à droite de l'écran ne sont pas cachées : elles
      // arrivent sous le doigt, déjà là.
      var r = el.getBoundingClientRect();
      return !el.closest('#parcours, .hero') && r.top > window.innerHeight && r.left < window.innerWidth;
    });
    var ioEntree = new IntersectionObserver(function (entrees) {
      var n = 0;
      entrees.forEach(function (e) {
        if (!e.isIntersecting) return;
        var el = e.target, d = Math.min(n++, 4) * 70;
        ioEntree.unobserve(el);
        el.style.transitionDelay = d + 'ms';
        el.classList.add('vu');
        setTimeout(function () { el.classList.remove('apparait', 'vu'); el.style.transitionDelay = ''; }, d + 500);
      });
    }, { rootMargin: '0px 0px -6% 0px' });
    aVoir.forEach(function (el) { el.classList.add('apparait'); ioEntree.observe(el); });
  }

  // ── La rangée des détails (téléphone) : un arrêt du clavier seulement quand elle défile, et ses images chargées
  //    avant d'arriver à l'écran (les cartes du bord ne restent jamais vides). ──
  var defil = $('.defil');
  function majDefil() { if (defil.scrollWidth > defil.clientWidth + 1) defil.setAttribute('tabindex', '0'); else defil.removeAttribute('tabindex'); }
  if (avecIO) {
    var ioDefil = new IntersectionObserver(function (es) {
      if (es[0].isIntersecting) { $$('img', defil).forEach(function (im) { im.loading = 'eager'; }); ioDefil.disconnect(); }
    }, { rootMargin: '0px 0px 150% 0px' });
    ioDefil.observe(defil);
  }

  // ── Mise en route ──
  var demande = false;
  function auDefilement() { if (!demande) { demande = true; requestAnimationFrame(function () { demande = false; majBarre(); majCouleur(); }); } }
  window.addEventListener('scroll', auDefilement, { passive: true });
  window.addEventListener('resize', function () { majDefil(); majCouleur(); });
  majDefil(); majBarre(); majCouleur();
})();
