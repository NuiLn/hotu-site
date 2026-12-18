// HOTU, page de présentation. Aucune dépendance, aucun stockage, aucun appel réseau.
// Ce qui bouge, et rien d'autre : la barre du haut, les anneaux de la méthode (une fois), les films de l'app
// (une fois chacun, jamais deux à la fois). Sans script, la page est complète et immobile.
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

  // ── Les anneaux de la méthode : leurs arcs se dessinent une fois, quand ils entrent dans l'écran ──
  // Seuls ceux qui sont encore sous l'écran attendent (« attend », site.css) : rien de visible ne disparaît.
  if (!calme && avecIO) {
    var attente = $$('.temps').filter(function (li) { return li.getBoundingClientRect().top > window.innerHeight; });
    var ioAnneaux = new IntersectionObserver(function (entrees) {
      var k = 0; // ceux qui entrent ensemble se suivent de 0,13 s (quatre anneaux : 1 s en tout)
      entrees.forEach(function (e) {
        if (!e.isIntersecting) return;
        e.target.style.setProperty('--d', (k++ * 0.13).toFixed(2) + 's');
        e.target.classList.remove('attend');
        e.target.classList.add('trace');
        ioAnneaux.unobserve(e.target);
      });
    }, { rootMargin: '0px 0px -12% 0px' });
    attente.forEach(function (li) { li.classList.add('attend'); ioAnneaux.observe(li); });
  }

  // ── Films : l'image fixe d'abord, pour tous. Chaque film se joue une seule fois, quand son téléphone est
  //    bien visible (60 % ; celui du premier écran, après le chargement), puis rend la place à l'image fixe.
  //    Jamais deux à la fois. Le bouton met en pause, puis propose de revoir. Rien en mouvement réduit,
  //    ni en économie de données. ──
  var eco = !!(navigator.connection && navigator.connection.saveData);
  var enCours = null;
  var ICONE_PAUSE = '<path d="M9 6v12M15 6v12"/>', ICONE_REVOIR = '<use href="#boucle"/>';
  function seuil(fig) { return fig.classList.contains('tel-hero') ? 0.3 : 0.6; }
  function majBouton(fig) {
    var b = fig.bouton, joue = fig.video && !fig.video.paused;
    b.setAttribute('aria-label', (joue ? 'Mettre en pause le film ' : 'Revoir le film ') + fig.getAttribute('data-nom'));
    $('svg', b).innerHTML = joue ? ICONE_PAUSE : ICONE_REVOIR;
  }
  function preparer(fig) {
    if (fig.video || fig.sansFilm) return;
    var v = document.createElement('video');
    v.muted = true; v.playsInline = true; v.preload = 'auto';
    v.setAttribute('muted', ''); v.setAttribute('playsinline', ''); v.setAttribute('aria-hidden', 'true');
    v.className = 'film';
    // Le film paraît en fondu quand il joue ; à la pause comme à la fin, il rend l'image fixe en fondu.
    v.addEventListener('playing', function () { fig.classList.add('joue'); majBouton(fig); });
    v.addEventListener('pause', function () { fig.classList.remove('joue'); if (enCours === fig) enCours = null; majBouton(fig); });
    v.addEventListener('error', function () { v.remove(); b.remove(); fig.classList.remove('joue'); fig.video = null; fig.sansFilm = true; if (enCours === fig) enCours = null; }, true);
    v.src = fig.getAttribute('data-film');
    $('.tel-ecran', fig).appendChild(v);
    // Le bouton paraît à la première lecture : pastille ronde, hors de l'écran du téléphone.
    var b = document.createElement('button');
    b.type = 'button'; b.className = 'film-bouton'; b.hidden = true;
    b.innerHTML = '<svg viewBox="0 0 24 24" aria-hidden="true" focusable="false"></svg>';
    b.addEventListener('click', function () { if (v.paused) lancer(fig); else v.pause(); });
    fig.appendChild(b);
    fig.video = v; fig.bouton = b;
    majBouton(fig);
  }
  function lancer(fig) {
    preparer(fig);
    var v = fig.video; if (!v) return;
    if (enCours && enCours !== fig && enCours.video) enCours.video.pause();
    enCours = fig; fig.vu = true; fig.bouton.hidden = false;
    if (v.ended || v.currentTime > 0) v.currentTime = 0;
    v.play().catch(function () { fig.classList.remove('joue'); if (enCours === fig) enCours = null; majBouton(fig); });
  }
  if (!calme && !eco && avecIO) {
    var figures = $$('[data-film]');
    // Lecture : au seuil de visibilité, une seule fois ; un film qui sort de l'écran s'arrête,
    // et celui qui arrive prend la place de celui qui jouait encore (lancer).
    var ioVue = new IntersectionObserver(function (entrees) {
      entrees.forEach(function (e) {
        var fig = e.target, r = e.intersectionRatio;
        if (fig.video && !fig.video.paused && r < 0.3) fig.video.pause();
        else if (!fig.vu && r >= seuil(fig)) lancer(fig);
      });
    }, { threshold: [0, 0.3, 0.6] });
    // Chargement : un peu avant que le téléphone n'arrive à l'écran.
    var ioCharge = new IntersectionObserver(function (entrees) {
      entrees.forEach(function (e) { if (e.isIntersecting) { preparer(e.target); ioCharge.unobserve(e.target); } });
    }, { rootMargin: '0px 0px 25% 0px' });
    // Tout commence après le chargement de la page : le film du premier écran ne la ralentit pas.
    window.addEventListener('load', function () {
      setTimeout(function () { figures.forEach(function (fig) { ioCharge.observe(fig); ioVue.observe(fig); }); }, 300);
    });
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
