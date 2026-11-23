'use strict';

/* ==========================================================================
   AURIS — efekty (GSAP + ScrollTrigger + Lenis + Three.js)
   Vše je vylepšení: když knihovny nejsou dostupné, web zůstane plně funkční.
   ========================================================================== */
(() => {
  const html = document.documentElement;
  const $ = (s, r = document) => r.querySelector(s);
  const $$ = (s, r = document) => [...r.querySelectorAll(s)];
  // Omezený pohyb = jen jemné prolnutí, bez posunů, paralaxy a otáčení
  const reduce = html.classList.contains('reduce-motion');
  const finePointer = window.matchMedia('(hover: hover) and (pointer: fine)').matches;

  // Zjistí (jen jednou), zda prohlížeč umí WebGL. Zkušební kontext se hned uvolní, aby se neplýtvalo limitem kontextů.
  let webglOk = null;
  const hasWebGL = () => {
    if (webglOk !== null) return webglOk;
    try {
      const probe = document.createElement('canvas');
      const gl = probe.getContext('webgl2') || probe.getContext('webgl');
      webglOk = Boolean(gl);
      if (gl) gl.getExtension('WEBGL_lose_context')?.loseContext();
    } catch { webglOk = false; }
    return webglOk;
  };

  const showEverything = () => {
    html.classList.remove('gsap-on');
    $$('.reveal').forEach((el) => { el.classList.add('is-visible'); el.style.opacity = ''; el.style.transform = ''; el.style.visibility = ''; });
  };

  // 3D flakony fungují i bez GSAP
  init3D().catch((err) => console.warn('3D flakony nejsou k dispozici:', err));
  initProduct3D().catch((err) => console.warn('3D detail produktu není k dispozici:', err));

  if (!window.gsap || !window.ScrollTrigger) { showEverything(); return; }
  try { init(); } catch (err) { console.error(err); showEverything(); }

  /* ------------------------------------------------------------------------
     Pomocné funkce
     ------------------------------------------------------------------------ */
  function splitWords(el) {
    el.setAttribute('aria-label', el.textContent.replace(/\s+/g, ' ').trim());
    const inner = [];
    const walk = (node) => {
      [...node.childNodes].forEach((n) => {
        if (n.nodeType === 3) {
          const frag = document.createDocumentFragment();
          n.textContent.split(/([ \t\n\r]+)/).forEach((part) => {
            if (!part) return;
            if (/^[ \t\n\r]+$/.test(part)) { frag.appendChild(document.createTextNode(' ')); return; }
            const w = document.createElement('span'); w.className = 'w'; w.setAttribute('aria-hidden', 'true');
            const i = document.createElement('span'); i.className = 'wi'; i.textContent = part;
            w.appendChild(i); frag.appendChild(w); inner.push(i);
          });
          node.replaceChild(frag, n);
        } else if (n.nodeType === 1) walk(n);
      });
    };
    walk(el);
    return inner;
  }

  /* ------------------------------------------------------------------------
     Hlavní inicializace
     ------------------------------------------------------------------------ */
  function init() {
    gsap.registerPlugin(ScrollTrigger);
    html.classList.add('fx-on');

    /* --- Plynulé scrollování --- */
    let lenis = null;
    if (!reduce && window.Lenis) {
      lenis = new Lenis({ lerp: 0.085, wheelMultiplier: 0.95, smoothWheel: true });
      lenis.on('scroll', ScrollTrigger.update);
      gsap.ticker.add((t) => lenis.raf(t * 1000));
      gsap.ticker.lagSmoothing(0);
      document.addEventListener('auris:lock', (e) => { if (e.detail) lenis.stop(); else lenis.start(); });

      // Plynulý scroll na požádání z main.js (tlačítko nahoru, Prohlédnout parfémy)
      document.addEventListener('auris:scrollto', (e) => {
        e.preventDefault();
        const t = e.detail.target;
        lenis.scrollTo(t, { offset: t === 0 ? 0 : -($('.site-header')?.offsetHeight || 72), duration: 1.6, easing: (v) => 1 - Math.pow(1 - v, 4) });
      });

      // Kotvy (#parfemy apod.) odscrolluje Lenis místo skoku
      document.addEventListener('click', (e) => {
        const a = e.target.closest('a[href^="#"]');
        if (!a || e.defaultPrevented) return;
        const hash = a.getAttribute('href');
        if (hash === '#') return;
        const target = hash === '#top' ? 0 : document.querySelector(hash);
        if (target === null) return;
        e.preventDefault();
        const headerH = $('.site-header')?.offsetHeight || 72;
        lenis.scrollTo(target, { offset: hash === '#top' ? 0 : -headerH, duration: 1.6, easing: (t) => 1 - Math.pow(1 - t, 4) });
      });
    }

    /* --- Titulky po slovech (maska) + citát --- */
    $$('.section__title, .quote__text').forEach((el) => {
      el.classList.remove('reveal');
      const words = splitWords(el);
      gsap.from(words, {
        ...(reduce ? { opacity: 0, duration: 1.2, stagger: 0.04 } : { yPercent: 120, duration: 1.4, stagger: 0.07 }),
        ease: reduce ? 'power1.out' : 'expo.out',
        scrollTrigger: { trigger: el, start: 'top 88%', once: true },
      });
    });

    /* --- Manifest: text se rozsvěcuje při scrollu --- */
    const manifest = $('[data-scrub]');
    if (manifest) {
      const words = splitWords(manifest);
      manifest.classList.add('is-scrub');
      gsap.fromTo(words, { opacity: 0.16 }, {
        opacity: 1, ease: 'none', stagger: 0.12,
        scrollTrigger: { trigger: manifest, start: 'top 80%', end: 'bottom 45%', scrub: true },
      });
    }

    /* --- Ostatní prvky: jemné vynoření --- */
    const singles = $$('.reveal').filter((el) => !el.classList.contains('card'));
    singles.forEach((el) => {
      gsap.fromTo(el, { autoAlpha: 0, y: reduce ? 0 : 54 }, {
        autoAlpha: 1, y: 0, duration: reduce ? 1 : 1.4, ease: 'expo.out',
        scrollTrigger: { trigger: el, start: 'top 90%', once: true },
      });
    });
    ScrollTrigger.batch('.card.reveal', {
      start: 'top 92%', once: true,
      onEnter: (batch) => gsap.fromTo(batch, { autoAlpha: 0, y: reduce ? 0 : 90 }, { autoAlpha: 1, y: 0, duration: reduce ? 1 : 1.5, ease: 'expo.out', stagger: 0.14, overwrite: true }),
    });

    /* --- Po změně filtru: karty se plynule vynoří a přepočítají se pozice scrollu --- */
    document.addEventListener('auris:filter', () => {
      const visible = $$('.card').filter((c) => !c.hidden);
      gsap.fromTo(visible, { autoAlpha: 0, y: reduce ? 0 : 60 }, { autoAlpha: 1, y: 0, duration: 1.1, ease: 'expo.out', stagger: 0.09, overwrite: true });
      ScrollTrigger.refresh();
    });

    /* --- Hero: paralaxa při scrollu --- */
    const hero = $('.hero');
    if (!reduce) {
      gsap.to('.hero__title', { yPercent: -35, ease: 'none', scrollTrigger: { trigger: hero, start: 'top top', end: 'bottom top', scrub: true } });
      gsap.to('.hero__caption', { yPercent: 40, opacity: 0, ease: 'none', scrollTrigger: { trigger: hero, start: '35% top', end: 'bottom top', scrub: true } });
    }

    /* --- Patička: obří logo --- */
    gsap.from('.site-footer__logo', {
      yPercent: reduce ? 0 : 45, opacity: 0, duration: 1.8, ease: 'expo.out',
      scrollTrigger: { trigger: '.site-footer', start: 'top 85%', once: true },
    });

    /* --- Běžící pruh reagující na rychlost scrollu --- */
    const track = $('.marquee__track');
    if (track && !reduce) {
      html.classList.add('marquee-js');
      let x = 0; let vel = 0; let skewCur = 0; let hover = false;
      const marquee = $('.marquee');
      marquee.addEventListener('pointerenter', () => { hover = true; });
      marquee.addEventListener('pointerleave', () => { hover = false; });
      if (lenis) lenis.on('scroll', ({ velocity }) => { vel = velocity; });
      gsap.ticker.add((_, dt) => {
        const half = track.scrollWidth / 2;
        const speed = hover ? 0 : 60 + Math.abs(vel) * 25;
        x -= (speed * dt) / 1000;
        if (x <= -half) x += half;
        skewCur += (Math.max(Math.min(-vel * 0.9, 9), -9) - skewCur) * 0.1;
        track.style.transform = `translate3d(${x}px,0,0) skewX(${skewCur.toFixed(2)}deg)`;
        vel *= 0.92;
      });
    }

    /* --- Magnetická tlačítka + náklon karet --- */
    if (finePointer && !reduce) {
      $$('.btn').forEach((btn) => {
        const xTo = gsap.quickTo(btn, 'x', { duration: 0.5, ease: 'power3' });
        const yTo = gsap.quickTo(btn, 'y', { duration: 0.5, ease: 'power3' });
        btn.addEventListener('pointermove', (e) => {
          const r = btn.getBoundingClientRect();
          xTo((e.clientX - (r.left + r.width / 2)) * 0.22);
          yTo((e.clientY - (r.top + r.height / 2)) * 0.3);
        });
        btn.addEventListener('pointerleave', () => { xTo(0); yTo(0); });
      });

      $$('.card__media').forEach((media) => {
        const bottle = $('.bottle', media);
        media.addEventListener('pointermove', (e) => {
          const r = media.getBoundingClientRect();
          // Pozice kurzoru pro světelný odlesk (CSS .card__media::after)
          media.style.setProperty('--sx', `${e.clientX - r.left}px`);
          media.style.setProperty('--sy', `${e.clientY - r.top}px`);
          const nx = ((e.clientX - r.left) / r.width) * 2 - 1;
          const ny = ((e.clientY - r.top) / r.height) * 2 - 1;
          gsap.to(bottle, { rotateY: nx * 16, rotateX: -ny * 10, y: -10, scale: 1.06, transformPerspective: 700, duration: 0.7, ease: 'power3.out', overwrite: 'auto' });
        });
        media.addEventListener('pointerleave', () => gsap.to(bottle, { rotateY: 0, rotateX: 0, y: 0, scale: 1, duration: 1.1, ease: 'elastic.out(1,.6)', overwrite: 'auto' }));
      });
    }

    /* --- Let láhve do košíku --- */
    document.addEventListener('auris:add', (e) => {
      if (reduce || $('dialog[open]')) return;
      const src = $(`.card[data-id="${e.detail.id}"] .card__open .bottle`);
      const dest = $('#cart-open .icon');
      if (!src || !dest) return;
      const a = src.getBoundingClientRect(); const b = dest.getBoundingClientRect();
      const clone = src.cloneNode(true);
      Object.assign(clone.style, { position: 'fixed', left: `${a.left}px`, top: `${a.top}px`, width: `${a.width}px`, height: `${a.height}px`, zIndex: 3000, pointerEvents: 'none', margin: 0, transform: 'none' });
      document.body.appendChild(clone);
      const dx = b.left + b.width / 2 - (a.left + a.width / 2);
      const dy = b.top + b.height / 2 - (a.top + a.height / 2);
      gsap.timeline({ onComplete: () => clone.remove() })
        .to(clone, { x: dx, duration: 0.95, ease: 'power2.in' }, 0)
        .to(clone, { y: dy, duration: 0.95, ease: 'power3.out' }, 0)
        .to(clone, { scale: 0.1, opacity: 0.2, duration: 0.95, ease: 'power2.inOut' }, 0);
    });

    /* --- Anatomie vůně: připnutá scroll scéna --- */
    const anat = $('#anatomie');
    if (anat && !reduce) {
      const steps = $$('.step', anat);
      const num = $('#anat-num');
      const bar = $('.anatomy__bar span', anat);
      const mm = gsap.matchMedia();
      mm.add('(min-width: 861px)', () => {
        anat.classList.add('is-pinned');
        gsap.set(steps, { autoAlpha: 0, y: 40 });
        gsap.set(steps[0], { autoAlpha: 1, y: 0 });
        const spin = { v: 0 };
        const tl = gsap.timeline({
          defaults: { ease: 'none' },
          scrollTrigger: {
            trigger: anat, start: 'top top', end: '+=320%', pin: '.anatomy__pin', scrub: 0.7, anticipatePin: 1,
            onUpdate: (self) => { num.textContent = String(Math.min(3, Math.floor(self.progress * 3 + 0.0001) + 1)).padStart(2, '0'); },
          },
        });
        tl.to(spin, { v: Math.PI * 2, duration: 3, onUpdate: () => { window.aurisAnatomy?.setSpin(spin.v); } }, 0);
        tl.to(bar, { scaleX: 1, duration: 3 }, 0);
        tl.to('.anatomy__fallback .bottle', { rotate: 8, scale: 1.1, duration: 3 }, 0);
        [1, 2].forEach((i) => {
          tl.to(steps[i - 1], { autoAlpha: 0, y: -40, duration: 0.35, ease: 'power2.in' }, i - 0.35);
          tl.fromTo(steps[i], { autoAlpha: 0, y: 40 }, { autoAlpha: 1, y: 0, duration: 0.45, ease: 'power2.out' }, i - 0.05);
        });
        return () => { anat.classList.remove('is-pinned'); gsap.set(steps, { clearProps: 'all' }); };
      });
    }

    if (!reduce) $$('canvas[data-dust]').forEach(initDust);

    window.addEventListener('load', () => ScrollTrigger.refresh());
    if (document.fonts?.ready) document.fonts.ready.then(() => ScrollTrigger.refresh());
  }

  /* ------------------------------------------------------------------------
     Jiskry: lehke castice, ktere pomalu stoupaji (hero a citat).
     Kresli se jen, kdyz je canvas videt (IntersectionObserver).
     ------------------------------------------------------------------------ */
  function initDust(canvas) {
    const ctx = canvas.getContext('2d');
    const isHero = canvas.dataset.dust === 'hero';
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    let w = 0; let h = 0; let raf = 0; let parts = [];

    // Vytvori jednu castici (pri obnoveni vzdy dole, aby plynule stoupaly)
    const make = (anywhere) => ({
      x: Math.random() * w, y: anywhere ? Math.random() * h : h + 10,
      r: 0.6 + Math.random() * 1.8, v: 8 + Math.random() * 22, drift: (Math.random() - 0.5) * 10,
      a: 0.25 + Math.random() * 0.55, ph: Math.random() * Math.PI * 2,
    });
    const resize = () => {
      w = canvas.clientWidth; h = canvas.clientHeight;
      canvas.width = w * dpr; canvas.height = h * dpr;
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      parts = Array.from({ length: Math.round(Math.min((w * h) / 14000, 70)) }, () => make(true));
    };
    new ResizeObserver(resize).observe(canvas);
    resize();

    // Barva: v hero podle poloviny (ruzova vlevo / modra vpravo, na mobilu nahore / dole)
    const colorFor = (p) => {
      if (!isHero) return p.x < w / 2 ? '255,214,210' : '157,185,238';
      const first = window.innerWidth > 860 ? p.x < w / 2 : p.y < h / 2;
      return first ? '255,255,255' : '157,185,238';
    };

    let last = performance.now();
    const frame = (now) => {
      raf = requestAnimationFrame(frame);
      const dt = Math.min((now - last) / 1000, 0.05); last = now;
      ctx.clearRect(0, 0, w, h);
      parts.forEach((p, i) => {
        p.y -= p.v * dt; p.x += (p.drift + Math.sin(now / 1400 + p.ph) * 6) * dt;
        if (p.y < -10) { parts[i] = make(false); return; }
        // Mizi nahore i tesne po vzniku dole
        const fade = Math.min(1, Math.max(0, (p.y / h) * 3)) * Math.min(1, (h - p.y) / 60);
        const col = colorFor(p);
        const g = ctx.createRadialGradient(p.x, p.y, 0, p.x, p.y, p.r * 4);
        g.addColorStop(0, `rgba(${col},${(p.a * fade).toFixed(3)})`);
        g.addColorStop(1, `rgba(${col},0)`);
        ctx.fillStyle = g;
        ctx.beginPath(); ctx.arc(p.x, p.y, p.r * 4, 0, Math.PI * 2); ctx.fill();
      });
    };
    new IntersectionObserver(([entry]) => {
      cancelAnimationFrame(raf);
      if (entry.isIntersecting) { last = performance.now(); raf = requestAnimationFrame(frame); }
    }).observe(canvas);
  }

  /* ------------------------------------------------------------------------
     3D flakon v detailu produktu: otáčení tažením myši / prstu.
     Kontexty WebGL se znovupoužívají (jeden na kolekci), aby jich při opakovaném
     otevírání detailu nebylo příliš.
     ------------------------------------------------------------------------ */
  async function initProduct3D() {
    if (!hasWebGL()) return;

    const dlg = $('#product-dialog');
    const stage = $('#dlg-media');
    const cache = {};     // kolekce -> Promise<{ canvas, bottle }>
    let active = null;    // právě zobrazený flakon
    let token = 0;        // ochrana proti zpožděnému dokončení po zavření
    let spin = 0;

    const build = async (p) => {
      const { createBottle } = await import('./bottle3d.js');
      const canvas = document.createElement('canvas');
      canvas.className = 'modal__canvas';
      canvas.setAttribute('aria-hidden', 'true');
      stage.appendChild(canvas);   // musí být v DOM, aby měl velikost
      const bottle = await createBottle(canvas, { line: p.line, liquid: p.liquid });
      return { canvas, bottle };
    };

    document.addEventListener('auris:product', async (e) => {
      const { product: p, media } = e.detail;
      const mine = ++token;
      try {
        cache[p.line] = cache[p.line] || build(p);
        const entry = await cache[p.line];
        if (mine !== token || !dlg.open) return;
        media.appendChild(entry.canvas);
        const { bottle } = entry;
        bottle.setLiquid(p.liquid);
        bottle.setLayout({ fill: 0.6, centerY: 0.52 });
        bottle.state.auto = true;
        spin = 0; bottle.setSpin(0); bottle.setIntro(0);
        if (window.gsap) gsap.to(bottle.state, { intro: 1, duration: 1.6, ease: 'expo.out' }); else bottle.setIntro(1);
        bottle.start();
        media.classList.add('has-3d');
        active = entry;
      } catch (err) { console.warn('3D detail selhal:', err); }
    });

    // Po zavření detailu se vykreslování zastaví a canvas se odpojí (kontext zůstane pro příště)
    dlg.addEventListener('close', () => {
      token += 1;
      if (active) { active.bottle.stop(); active.canvas.remove(); active = null; }
    });

    // Otáčení tažením
    let dragging = false; let lastX = 0;
    stage.addEventListener('pointerdown', (e) => { dragging = true; lastX = e.clientX; stage.setPointerCapture(e.pointerId); });
    stage.addEventListener('pointermove', (e) => {
      if (!dragging || !active) return;
      spin += (e.clientX - lastX) * 0.012; lastX = e.clientX;
      active.bottle.setSpin(spin);
    });
    const stop = () => { dragging = false; };
    stage.addEventListener('pointerup', stop);
    stage.addEventListener('pointercancel', stop);
  }

  /* ------------------------------------------------------------------------
     3D flakony
     ------------------------------------------------------------------------ */
  async function init3D() {
    const canvases = $$('canvas[data-bottle]');
    if (!canvases.length) return;
    if (!hasWebGL()) return;

    const { createBottle } = await import('./bottle3d.js');
    const hero = $('.hero');
    const heroBottles = [];

    for (const canvas of canvases) {
      const line = canvas.dataset.bottle;
      const dark = canvas.classList.contains('anatomy__canvas');
      const bottle = await createBottle(canvas, { line, liquid: canvas.dataset.liquid, bg: dark ? ['#16295a', '#04060c'] : null, bgRadius: dark ? 330 : 420 });
      (window.aurisBottles = window.aurisBottles || []).push(bottle);
      if (reduce) { bottle.state.auto = false; bottle.setIntro(1); }
      const host = canvas.closest('.hero__panel, .anatomy__stage');
      host.classList.add('has-3d');

      // Rozmístění v hero: láhev vyplní prostor mezi nadpisem a popiskem
      if (host.classList.contains('hero__panel')) {
        const slot = $('.hero__bottle', host);
        const layout = () => {
          const c = canvas.getBoundingClientRect(); const s = slot.getBoundingClientRect();
          if (!c.height) return;
          bottle.setLayout({ fill: Math.min((s.height * 1.08) / c.height, 0.74), centerY: (s.top + s.height / 2 - c.top) / c.height });
        };
        new ResizeObserver(layout).observe(host);
        layout();
        heroBottles.push({ bottle, line });
        if (window.gsap) gsap.to(bottle.state, { intro: 1, duration: 2.2, ease: 'expo.out', delay: html.classList.contains('no-intro') ? 0.2 : 2.5 + (line === 'kord' ? 0.2 : 0) });
        else bottle.setIntro(1);
      } else {
        window.aurisAnatomy = bottle;
        bottle.setLayout({ fill: 0.62, centerY: 0.52 });
        bottle.setIntro(1);
        // V připnutém režimu láhev točí scroll, ne automatické houpání
        bottle.state.auto = !canvas.closest('.anatomy')?.classList.contains('is-pinned');
      }

      // Vykreslujeme jen to, co je vidět
      new IntersectionObserver(([entry]) => { if (entry.isIntersecting) bottle.start(); else bottle.stop(); }, { rootMargin: '100px' }).observe(canvas);
    }

    // Hero: láhve reagují na myš a otáčejí se při scrollu
    if (hero && heroBottles.length) {
      if (finePointer && !reduce) {
        hero.addEventListener('pointermove', (e) => {
          const r = hero.getBoundingClientRect();
          const x = ((e.clientX - r.left) / r.width) * 2 - 1; const y = ((e.clientY - r.top) / r.height) * 2 - 1;
          heroBottles.forEach(({ bottle }) => bottle.setPointer(x, y));
        });
        hero.addEventListener('pointerleave', () => heroBottles.forEach(({ bottle }) => bottle.setPointer(0, 0)));
      }
      if (window.gsap && window.ScrollTrigger && !reduce) {
        ScrollTrigger.create({
          trigger: hero, start: 'top top', end: 'bottom top', scrub: true,
          onUpdate: (self) => heroBottles.forEach(({ bottle, line }) => bottle.setSpin(self.progress * 1.6 * (line === 'velu' ? -1 : 1))),
        });
      }
    }
  }
})();
