// Site de présentation de HOTU : thème, menu, apparitions au défilement, étapes « Un mois avec HOTU »,
// démonstration de la répartition, comparaison des thèmes, liens de sortie.
// Aucune dépendance, aucun appel réseau, rien d'enregistré à part le thème choisi.
(() => {
  'use strict';

  // Signale à index.html que le script tourne (sinon la page réaffiche ce que les apparitions masquent).
  window.hotuReady = true;

  // ── À remplir le jour de la sortie ───────────────────────────────────────────────────────────
  // android / ios : adresse de la fiche sur le Play Store et sur l'App Store.
  // contact : adresse derrière « Être prévenu de la sortie » (un formulaire, ou « mailto:… »).
  // Tant qu'une valeur est vide, la page affiche « Bientôt disponible » et aucun lien.
  const LINKS = { android: '', ios: '', contact: '' };

  const root = document.documentElement;
  const $ = (sel, el = document) => el.querySelector(sel);
  const $$ = (sel, el = document) => Array.from(el.querySelectorAll(sel));
  const reduce = matchMedia('(prefers-reduced-motion: reduce)').matches;
  const canObserve = 'IntersectionObserver' in window;

  // Comme dans l'app : espace fine insécable entre les milliers, espace insécable avant l'unité.
  const THIN = ' ';
  const NBSP = ' ';
  const group = (n) => String(Math.round(n)).replace(/\B(?=(\d{3})+(?!\d))/g, THIN);
  const easeOut = (t) => 1 - Math.pow(1 - t, 3);

  /** Fait varier une valeur de `from` à `to` ; `step` reçoit chaque valeur intermédiaire. */
  const tween = (from, to, ms, step, done) => {
    if (reduce || ms <= 0) {
      step(to);
      if (done) done();
      return;
    }
    const t0 = performance.now();
    const tick = (now) => {
      const t = Math.min(1, (now - t0) / ms);
      step(from + (to - from) * easeOut(t));
      if (t < 1) requestAnimationFrame(tick);
      else if (done) done();
    };
    requestAnimationFrame(tick);
  };

  // ── Thème ────────────────────────────────────────────────────────────────────────────────────
  const THEME_KEY = 'hotu-site-theme';
  const themeBtn = $('#themeBtn');
  const themeColor = $('#themeColor');
  const savedTheme = () => {
    try {
      const v = localStorage.getItem(THEME_KEY);
      return v === 'light' || v === 'dark' ? v : null;
    } catch {
      return null; // stockage indisponible : on suit l'appareil
    }
  };
  const applyTheme = (theme) => {
    root.dataset.theme = theme;
    if (themeColor) themeColor.content = theme === 'light' ? '#f2f5fa' : '#0a1222';
    if (themeBtn) themeBtn.setAttribute('aria-label', theme === 'light' ? 'Passer au thème sombre' : 'Passer au thème clair');
  };
  applyTheme(root.dataset.theme === 'light' ? 'light' : 'dark');
  if (themeBtn) {
    themeBtn.addEventListener('click', () => {
      const next = root.dataset.theme === 'light' ? 'dark' : 'light';
      try {
        localStorage.setItem(THEME_KEY, next);
      } catch {
        /* le choix vaut pour cette visite */
      }
      applyTheme(next);
    });
  }
  const lightMedia = matchMedia('(prefers-color-scheme: light)');
  if (lightMedia.addEventListener) {
    lightMedia.addEventListener('change', (e) => {
      if (!savedTheme()) applyTheme(e.matches ? 'light' : 'dark');
    });
  }

  // ── En-tête et menu ──────────────────────────────────────────────────────────────────────────
  const nav = $('#nav');
  if (nav) {
    // Une seule mise à jour par image : l'ombre de l'en-tête et l'avancement de la lecture.
    let queued = false;
    const update = () => {
      queued = false;
      const max = root.scrollHeight - window.innerHeight;
      nav.classList.toggle('scrolled', window.scrollY > 8);
      nav.style.setProperty('--progress', max > 0 ? Math.min(1, window.scrollY / max).toFixed(4) : '0');
    };
    const onScroll = () => {
      if (queued) return;
      queued = true;
      requestAnimationFrame(update);
    };
    window.addEventListener('scroll', onScroll, { passive: true });
    window.addEventListener('resize', onScroll, { passive: true });
    update();
  }

  const menuBtn = $('#menuBtn');
  const menu = $('#menu');
  if (menuBtn && menu) {
    const setMenu = (open) => {
      menu.hidden = !open;
      menuBtn.setAttribute('aria-expanded', String(open));
      menuBtn.setAttribute('aria-label', open ? 'Fermer le menu' : 'Ouvrir le menu');
      const use = $('use', menuBtn);
      if (use) use.setAttribute('href', open ? '#i-close' : '#i-menu');
    };
    menuBtn.addEventListener('click', () => setMenu(menu.hidden));
    menu.addEventListener('click', (e) => {
      if (e.target.closest('a')) setMenu(false);
    });
    document.addEventListener('click', (e) => {
      if (!menu.hidden && nav && !nav.contains(e.target)) setMenu(false);
    });
    document.addEventListener('keydown', (e) => {
      if (e.key === 'Escape' && !menu.hidden) {
        setMenu(false);
        menuBtn.focus();
      }
    });
    const wide = matchMedia('(min-width: 960px)');
    if (wide.addEventListener) wide.addEventListener('change', (e) => e.matches && setMenu(false));
  }

  // Le lien de la section affichée est mis en avant dans l'en-tête.
  const spyLinks = $$('.navLinks a');
  if (spyLinks.length && canObserve) {
    const byId = new Map(spyLinks.map((a) => [a.getAttribute('href').slice(1), a]));
    const spy = new IntersectionObserver(
      (entries) => {
        entries.forEach((e) => {
          if (!e.isIntersecting) return;
          spyLinks.forEach((a) => a.removeAttribute('aria-current'));
          const link = byId.get(e.target.id);
          if (link) link.setAttribute('aria-current', 'true');
        });
      },
      { rootMargin: '-45% 0px -50% 0px' },
    );
    $$('main > section').forEach((s) => spy.observe(s));
  }

  // ── Apparitions au défilement ────────────────────────────────────────────────────────────────
  $$('[data-stagger]').forEach((box) => {
    $$(':scope > .reveal', box).forEach((el, i) => el.style.setProperty('--d', (i * 0.09).toFixed(2) + 's'));
  });
  const reveals = $$('.reveal');
  if (reduce || !canObserve) {
    reveals.forEach((el) => el.classList.add('show'));
  } else {
    const io = new IntersectionObserver(
      (entries) => {
        entries.forEach((e) => {
          if (!e.isIntersecting) return;
          e.target.classList.add('show');
          io.unobserve(e.target);
        });
      },
      { threshold: 0.1, rootMargin: '0px 0px -5% 0px' },
    );
    reveals.forEach((el) => io.observe(el));
  }

  // ── Montants qui comptent quand ils arrivent à l'écran ───────────────────────────────────────
  const counters = $$('[data-count]');
  if (counters.length && canObserve && !reduce) {
    const co = new IntersectionObserver(
      (entries) => {
        entries.forEach((e) => {
          if (!e.isIntersecting) return;
          co.unobserve(e.target);
          const el = e.target;
          const to = Number(el.dataset.count);
          const from = Number(el.dataset.from || 0);
          const unit = el.dataset.unit ? NBSP + el.dataset.unit : '';
          el.textContent = group(from) + unit;
          setTimeout(() => tween(from, to, 1500, (v) => (el.textContent = group(v) + unit)), 450);
        });
      },
      { threshold: 0.9 },
    );
    counters.forEach((el) => co.observe(el));
  }

  // Les trois zéros de « Vos données » : un compte à rebours, de 9 à 0.
  const zeros = $$('.zero b');
  if (zeros.length && canObserve && !reduce) {
    const zo = new IntersectionObserver(
      (entries) => {
        entries.forEach((e) => {
          if (!e.isIntersecting) return;
          zo.unobserve(e.target);
          const el = e.target;
          const delay = zeros.indexOf(el) * 160;
          el.textContent = '9';
          setTimeout(() => tween(9, 0, 900, (v) => (el.textContent = String(Math.round(v)))), 250 + delay);
        });
      },
      { threshold: 0.8 },
    );
    zeros.forEach((el) => zo.observe(el));
  }

  // ── Survol : une lueur suit le pointeur sur les cartes ───────────────────────────────────────
  if (matchMedia('(hover: hover)').matches) {
    $$('.env, .feat, .vs, .zero').forEach((card) => {
      card.addEventListener('pointermove', (e) => {
        const r = card.getBoundingClientRect();
        card.style.setProperty('--mx', (e.clientX - r.left).toFixed(0) + 'px');
        card.style.setProperty('--my', (e.clientY - r.top).toFixed(0) + 'px');
      });
    });
  }

  // ── Un mois avec HOTU : l'écran du téléphone suit l'étape lue ────────────────────────────────
  const steps = $$('.stepText');
  const stepPhones = $$('.stepPhone');
  if (steps.length && canObserve) {
    const setStep = (n) => {
      steps.forEach((s) => s.classList.toggle('on', s.dataset.step === n));
      stepPhones.forEach((p) => p.classList.toggle('on', p.dataset.step === n));
    };
    // Une bande fine au milieu de l'écran : l'étape qui la traverse est l'étape lue.
    const so = new IntersectionObserver(
      (entries) => {
        entries.forEach((e) => {
          if (e.isIntersecting) setStep(e.target.dataset.step);
        });
      },
      { rootMargin: '-49% 0px -49% 0px' },
    );
    steps.forEach((s) => so.observe(s));
  }

  // ── Démonstration : répartir un revenu ───────────────────────────────────────────────────────
  const alloc = $('#essai');
  if (alloc) {
    const CUR = {
      XPF: { symbol: 'XPF', income: 200000 },
      EUR: { symbol: '€', income: 2000 },
      USD: { symbol: '$', income: 2500 },
      CHF: { symbol: 'CHF', income: 5000 },
    };
    const keys = ['bes', 'pla', 'sav'];
    const rows = keys.map((k) => $('.allocRow[data-k="' + k + '"]', alloc));
    const ranges = rows.map((r) => $('.rng', r));
    const bars = keys.map((k) => $('.allocBar .' + k, alloc));
    const incomeEl = $('#allocIncome');
    const curEl = $('#allocCur');
    const foot = $('#allocFoot');
    const statusText = $('#allocStatus span');
    const autoBtn = $('#allocAuto');

    let cur = 'XPF';
    let income = CUR[cur].income;
    const money = (n) => group(n) + NBSP + CUR[cur].symbol;

    const render = () => {
      const parts = ranges.map((r) => Number(r.value));
      const total = parts.reduce((a, b) => a + b, 0);
      const amounts = parts.map((p) => Math.round((income * p) / 100));
      parts.forEach((p, i) => {
        ranges[i].style.setProperty('--p', p + '%');
        ranges[i].setAttribute('aria-valuetext', p + ' %, soit ' + money(amounts[i]));
        bars[i].style.width = p + '%';
        bars[i].hidden = p === 0;
        $('.pct', rows[i]).textContent = p + NBSP + '%';
        $('.amt', rows[i]).textContent = money(amounts[i]);
      });
      const done = total === 100 && income > 0;
      foot.classList.toggle('ok', done);
      if (income <= 0) statusText.textContent = 'Indiquez votre revenu du mois.';
      else if (done) statusText.textContent = 'Tout votre revenu est réparti.';
      else statusText.textContent = 'Il reste ' + money(income - amounts.reduce((a, b) => a + b, 0)) + ' à répartir.';
      autoBtn.hidden = parts.join() === '50,30,20';
    };

    // On ne peut pas répartir plus que le revenu : une part s'arrête quand il ne reste plus rien.
    ranges.forEach((r, i) => {
      r.addEventListener('input', () => {
        const others = ranges.reduce((a, x, j) => a + (j === i ? 0 : Number(x.value)), 0);
        if (Number(r.value) > 100 - others) r.value = String(100 - others);
        render();
      });
    });

    autoBtn.addEventListener('click', () => {
      const from = ranges.map((r) => Number(r.value));
      const to = [50, 30, 20];
      tween(0, 1, 520, (t) => {
        ranges.forEach((r, i) => (r.value = String(Math.round(from[i] + (to[i] - from[i]) * t))));
        // Les arrondis intermédiaires ne doivent jamais dépasser 100 %.
        const over = ranges.reduce((a, r) => a + Number(r.value), 0) - 100;
        if (over > 0) ranges[2].value = String(Number(ranges[2].value) - over);
        render();
      });
    });

    const readIncome = () => {
      const digits = incomeEl.value.replace(/\D/g, '').slice(0, 9);
      income = digits ? Number(digits) : 0;
    };
    incomeEl.addEventListener('input', () => {
      readIncome();
      render();
    });
    incomeEl.addEventListener('focus', () => incomeEl.select());
    incomeEl.addEventListener('blur', () => (incomeEl.value = group(income)));
    incomeEl.addEventListener('keydown', (e) => {
      if (e.key === 'Enter') incomeEl.blur();
    });

    curEl.addEventListener('change', () => {
      cur = CUR[curEl.value] ? curEl.value : 'XPF';
      income = CUR[cur].income;
      incomeEl.value = group(income);
      render();
    });

    incomeEl.value = group(income);
    render();
  }

  // ── Comparaison des deux thèmes ──────────────────────────────────────────────────────────────
  const cmp = $('#cmp');
  const cmpRange = $('#cmpRange');
  if (cmp && cmpRange) {
    let touched = false;
    const setX = (v) => {
      cmp.style.setProperty('--x', v + '%');
      cmpRange.setAttribute('aria-valuetext', Math.round(v) + ' % en thème sombre');
    };
    cmpRange.addEventListener('input', () => {
      touched = true;
      setX(Number(cmpRange.value));
    });
    ['pointerdown', 'keydown'].forEach((type) => cmpRange.addEventListener(type, () => (touched = true)));
    setX(Number(cmpRange.value));

    // À l'arrivée à l'écran, la séparation bouge une fois pour montrer qu'elle se déplace.
    if (canObserve && !reduce) {
      const ho = new IntersectionObserver(
        (entries) => {
          if (!entries.some((e) => e.isIntersecting)) return;
          ho.disconnect();
          const move = (from, to, ms, next) =>
            tween(from, to, ms, (v) => {
              if (touched) return;
              cmpRange.value = String(Math.round(v));
              setX(v);
            }, () => !touched && next && next());
          setTimeout(() => move(50, 72, 620, () => move(72, 30, 900, () => move(30, 50, 620))), 500);
        },
        { threshold: 0.7 },
      );
      ho.observe(cmp);
    }
  }

  // ── Liens de sortie ──────────────────────────────────────────────────────────────────────────
  $$('.store[data-store]').forEach((el) => {
    const url = LINKS[el.dataset.store];
    if (!url) return;
    const a = document.createElement('a');
    a.className = 'store';
    a.href = url;
    a.rel = 'noopener';
    a.innerHTML = el.innerHTML;
    const small = $('small', a);
    if (small) small.textContent = 'Télécharger pour';
    el.replaceWith(a);
  });
  const contact = $('#ctaContact');
  if (contact && LINKS.contact) {
    const a = $('a', contact);
    if (a) a.href = LINKS.contact;
    contact.hidden = false;
  }
})();
