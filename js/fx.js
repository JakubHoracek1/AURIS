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

  // Fotky z 3D modelu do míst s [data-shot] (Tři světy, LUMEN): jakmile je kolekce vyfocená
  const fillShots = () => $$('[data-shot]').forEach((el) => {
    const url = window.aurisShots?.[el.dataset.shot];
    if (!url || $('.shot', el)) return;
    const img = new Image();
    img.className = 'shot'; img.alt = ''; img.decoding = 'async'; img.draggable = false;
    img.onload = () => el.classList.add('has-shot');
    img.src = url;
    el.prepend(img);
  });
  document.addEventListener('auris:shots', fillShots);

  // 3D flakony fungují i bez GSAP
  init3D().catch((err) => console.warn('3D flakony nejsou k dispozici:', err));
  initProduct3D().catch((err) => console.warn('3D detail produktu není k dispozici:', err));
  initAtelier3D().catch((err) => console.warn('3D Ateliér není k dispozici:', err));
  // Produktové fotky pro katalog se vyrenderují z 3D modelu až po načtení stránky (nebrzdí úvod)
  const startShots = () => setTimeout(() => initShots().catch((err) => console.warn('Fotky flakonů nejsou k dispozici:', err)), 600);
  if (document.readyState === 'complete') startShots(); else window.addEventListener('load', startShots, { once: true });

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
      onEnter: (batch) => {
        gsap.fromTo(batch, { autoAlpha: 0, y: reduce ? 0 : 90 }, { autoAlpha: 1, y: 0, duration: reduce ? 1 : 1.5, ease: 'expo.out', stagger: 0.14, overwrite: true });
        if (reduce) return;
        // Fotka flakonu se odkryje zdola maskou a zároveň se „usadí“ ze zvětšení
        const media = batch.map((c) => $('.card__media', c)).filter(Boolean);
        gsap.fromTo(media, { clipPath: 'inset(100% 0% 0% 0%)' }, {
          clipPath: 'inset(0% 0% 0% 0%)', duration: 1.5, ease: 'expo.inOut', stagger: 0.14, clearProps: 'clipPath',
        });
        gsap.fromTo(batch.map((c) => $('.card__open', c)).filter(Boolean), { scale: 1.25 }, { scale: 1, duration: 2, ease: 'expo.out', stagger: 0.14, clearProps: 'transform' });
      },
    });

    /* --- Po změně filtru: karty se plynule vynoří a přepočítají se pozice scrollu --- */
    document.addEventListener('auris:filter', () => {
      const visible = $$('.card').filter((c) => !c.hidden);
      ScrollTrigger.refresh();
      if (!visible.length) return;   // prázdný výsledek filtru: není co animovat
      gsap.fromTo(visible, { autoAlpha: 0, y: reduce ? 0 : 60 }, { autoAlpha: 1, y: 0, duration: 1.1, ease: 'expo.out', stagger: 0.09, overwrite: true });
    });

    /* --- Hero: paralaxa při scrollu --- */
    const hero = $('.hero');
    if (!reduce) {
      gsap.to('.hero__title', { yPercent: -35, ease: 'none', scrollTrigger: { trigger: hero, start: 'top top', end: 'bottom top', scrub: true } });
      gsap.to('.hero__caption', { yPercent: 40, opacity: 0, ease: 'none', scrollTrigger: { trigger: hero, start: '35% top', end: 'bottom top', scrub: true } });
      // Při odjezdu se hero „vzdálí“: zaoblí se, zúží a lehce ztmavne, jako karta, která odplouvá
      gsap.fromTo(hero, { clipPath: 'inset(0% 0% 0% 0% round 0px)' }, {
        clipPath: 'inset(0% 2.2% 6% 2.2% round 32px)', ease: 'none',
        scrollTrigger: { trigger: hero, start: 'top top', end: 'bottom top', scrub: 0.6 },
      });
      gsap.fromTo(hero, { '--hero-dim': 0 }, { '--hero-dim': 0.5, ease: 'none', scrollTrigger: { trigger: hero, start: '20% top', end: 'bottom top', scrub: true } });
      gsap.to('.hero__title > span > span', {
        yPercent: (i) => [-60, -25, 0, -25, -60][i] || 0, ease: 'none',
        scrollTrigger: { trigger: hero, start: 'top top', end: 'bottom top', scrub: 0.8 },
      });
    }

    /* --- Patička: obří logo --- */
    gsap.from('.site-footer__logo', {
      yPercent: reduce ? 0 : 45, opacity: 0, duration: 1.8, ease: 'expo.out',
      scrollTrigger: { trigger: '.site-footer', start: 'top 85%', once: true },
    });

    /* Běžící pruhy s názvy jedou nonstop stálou rychlostí čistě přes CSS animaci
       (dřív se horní pruh při scrollu prudce zrychloval a při najetí myší zastavoval). */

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
        // Flakon se hledá až při pohybu: SVG se později vymění za produktovou fotku
        media.addEventListener('pointermove', (e) => {
          const bottle = $('.bottle', media);
          const photo = bottle.tagName === 'IMG';   // fotka = jen jemný náklon, aby nepůsobila jako kartička
          const r = media.getBoundingClientRect();
          // Pozice kurzoru pro světelný odlesk (CSS .card__media::after)
          media.style.setProperty('--sx', `${e.clientX - r.left}px`);
          media.style.setProperty('--sy', `${e.clientY - r.top}px`);
          const nx = ((e.clientX - r.left) / r.width) * 2 - 1;
          const ny = ((e.clientY - r.top) / r.height) * 2 - 1;
          gsap.to(bottle, photo
            ? { rotateY: nx * 4, rotateX: -ny * 3, x: nx * -6, y: ny * -4, scale: 1.05, transformPerspective: 900, duration: 0.8, ease: 'power3.out', overwrite: 'auto' }
            : { rotateY: nx * 16, rotateX: -ny * 10, y: -10, scale: 1.06, transformPerspective: 700, duration: 0.7, ease: 'power3.out', overwrite: 'auto' });
        });
        media.addEventListener('pointerleave', () => gsap.to($('.bottle', media), { rotateY: 0, rotateX: 0, x: 0, y: 0, scale: 1, duration: 1.1, ease: 'elastic.out(1,.6)', overwrite: 'auto' }));
      });
    }

    /* --- Let láhve do košíku --- */
    document.addEventListener('auris:add', (e) => {
      if (reduce || $('dialog[open]')) return;
      const src = e.detail.source;
      const dest = $('#cart-open .icon');
      if (!src || !dest || !src.isConnected) return;
      const a = src.getBoundingClientRect(); const b = dest.getBoundingClientRect();
      // Flakon musí být vidět (skrytá karta nebo prvek mimo obrazovku by letěl odnikud)
      if (!a.width || a.bottom < 0 || a.top > window.innerHeight) return;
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

    /* --- LUMEN: tři flakony se vynoří postupně a jemně se rozestoupí při scrollu --- */
    const lumenBottles = $$('.lumen__item');
    if (lumenBottles.length) {
      gsap.fromTo(lumenBottles, { autoAlpha: 0, y: reduce ? 0 : 120 }, {
        autoAlpha: 1, y: 0, duration: reduce ? 1 : 1.6, ease: 'expo.out', stagger: 0.15,
        scrollTrigger: { trigger: '.lumen', start: 'top 75%', once: true },
      });
      if (!reduce) {
        gsap.to(lumenBottles[0], { xPercent: -14, rotate: -6, ease: 'none', scrollTrigger: { trigger: '.lumen', start: 'top bottom', end: 'bottom top', scrub: true } });
        gsap.to(lumenBottles[2], { xPercent: 14, rotate: 6, ease: 'none', scrollTrigger: { trigger: '.lumen', start: 'top bottom', end: 'bottom top', scrub: true } });
      }
    }

    /* --- Tři světy: připnutá vodorovná galerie kolekcí --- */
    const worlds = $('#svety');
    if (worlds) {
      const track = $('.worlds__track', worlds);
      const items = $$('.world', worlds);
      gsap.from($$('.worlds__head > *', worlds), {
        y: reduce ? 0 : 50, autoAlpha: 0, duration: 1.3, ease: 'expo.out', stagger: 0.1,
        scrollTrigger: { trigger: worlds, start: 'top 75%', once: true },
      });
      const mmW = gsap.matchMedia();
      mmW.add('(min-width: 861px)', () => {
        if (reduce) return undefined;
        worlds.classList.add('is-pinned');
        const dist = () => Math.max(track.scrollWidth - window.innerWidth, 0);
        const slide = gsap.to(track, {
          x: () => -dist(), ease: 'none',
          scrollTrigger: { trigger: worlds, start: 'top top', end: () => `+=${dist()}`, pin: '.worlds__pin', scrub: 0.8, anticipatePin: 1, invalidateOnRefresh: true },
        });
        gsap.to($('.worlds__progress span', worlds), { scaleX: 1, ease: 'none', scrollTrigger: { trigger: worlds, start: 'top top', end: () => `+=${dist()}`, scrub: true, invalidateOnRefresh: true } });
        items.forEach((w, i) => {
          const within = (vars) => ({ trigger: w, containerAnimation: slide, scrub: true, ...vars });
          // Obří obrysový nápis jede proti směru, flakon se vytočí a zvětší do středu
          gsap.fromTo($('.world__big', w), { xPercent: 18 }, { xPercent: -18, ease: 'none', scrollTrigger: within({ start: 'left right', end: 'right left' }) });
          if (i > 0) {
            gsap.fromTo($('.world__media', w), { scale: 0.7, rotate: -8, yPercent: 8 }, { scale: 1, rotate: 0, yPercent: 0, ease: 'none', scrollTrigger: within({ start: 'left right', end: 'left 15%' }) });
            gsap.from($$('.world__text > *', w), {
              y: 70, autoAlpha: 0, duration: 1.2, ease: 'expo.out', stagger: 0.08,
              scrollTrigger: { trigger: w, containerAnimation: slide, start: 'left 55%', toggleActions: 'play none none reverse' },
            });
          } else {
            gsap.from($$('.world__text > *', w), { y: 70, autoAlpha: 0, duration: 1.3, ease: 'expo.out', stagger: 0.08, scrollTrigger: { trigger: worlds, start: 'top 45%', once: true } });
            gsap.from($('.world__media', w), { scale: 0.85, autoAlpha: 0, duration: 1.8, ease: 'expo.out', scrollTrigger: { trigger: worlds, start: 'top 55%', once: true } });
          }
          // Odjíždějící svět lehce zhasne
          gsap.to(w, { autoAlpha: 0.25, ease: 'none', scrollTrigger: within({ start: 'right 55%', end: 'right left' }) });
        });
        return () => { worlds.classList.remove('is-pinned'); gsap.set([track, ...items], { clearProps: 'all' }); };
      });
      mmW.add('(max-width: 860px)', () => {
        items.forEach((w) => gsap.from(w, { y: reduce ? 0 : 60, autoAlpha: 0, duration: 1.3, ease: 'expo.out', scrollTrigger: { trigger: w, start: 'top 85%', once: true } }));
      });
    }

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
        // Barva parfému se mění s aktem: světlá hlava → růžové srdce → jantarový základ
        const tint = { c: 'rgb(244,221,170)' };
        const paint = () => window.aurisAnatomy?.setLiquid(tint.c);
        paint();
        tl.to(tint, { c: 'rgb(232,161,166)', duration: 0.6, ease: 'power1.inOut', onUpdate: paint }, 0.7);
        tl.to(tint, { c: 'rgb(214,150,96)', duration: 0.6, ease: 'power1.inOut', onUpdate: paint }, 1.7);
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
      return { canvas, bottle, line: p.line };
    };

    document.addEventListener('auris:product', async (e) => {
      const { product: p, media } = e.detail;
      const mine = ++token;
      try {
        // Přepnutí na parfém jiné kolekce (doporučené vůně): předchozí 3D scénu zastavit a odpojit
        if (active && active.line !== p.line) { active.bottle.stop(); active.canvas.remove(); active = null; }
        cache[p.line] = cache[p.line] || build(p);
        const entry = await cache[p.line];
        if (mine !== token || !dlg.open) return;
        media.appendChild(entry.canvas);
        const { bottle } = entry;
        bottle.setLiquid(p.liquid);
        const type = window.AURIS?.TYPES[p.type];
        if (type) bottle.setLabelType(type.name.toUpperCase());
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

    // Otáčení tažením; po puštění flakon dojede setrvačností
    let dragging = false; let lastX = 0; let vel = 0; let lastT = 0; let fling = 0;
    stage.addEventListener('pointerdown', (e) => { dragging = true; lastX = e.clientX; lastT = performance.now(); vel = 0; cancelAnimationFrame(fling); stage.setPointerCapture(e.pointerId); });
    stage.addEventListener('pointermove', (e) => {
      if (!dragging || !active) return;
      const now = performance.now();
      const d = (e.clientX - lastX) * 0.012;
      vel = vel * 0.6 + (d / Math.max(now - lastT, 8)) * 16 * 0.4;   // rad za snímek (~16 ms)
      spin += d; lastX = e.clientX; lastT = now;
      active.bottle.setSpin(spin);
    });
    const stop = () => {
      if (!dragging) return;
      dragging = false;
      if (reduce || Math.abs(vel) < 0.002) return;
      const step = () => {
        vel *= 0.94; spin += vel;
        active?.bottle.setSpin(spin);
        if (Math.abs(vel) > 0.0008 && active) fling = requestAnimationFrame(step);
      };
      fling = requestAnimationFrame(step);
    };
    stage.addEventListener('lostpointercapture', stop);
    stage.addEventListener('pointerup', stop);
    stage.addEventListener('pointercancel', stop);
  }

  /* ------------------------------------------------------------------------
     Ateliér: živý 3D flakon místo SVG. Každá volba se projeví hned: flakon kolekce,
     barva namíchané tekutiny, koncentrace a rytina na štítku. Při změně složení se
     flakon vypustí a znovu naplní, „Překvap mě“ s ním zatočí.
     ------------------------------------------------------------------------ */
  async function initAtelier3D() {
    const stage = $('#at-stage');
    if (!stage || !hasWebGL() || !window.aurisAtelier) return;
    const cache = {};
    let active = null; let want = window.aurisAtelier(); let spin = 0; let visible = false; let busy = Promise.resolve();
    const anim = (target, vars) => (window.gsap ? gsap.to(target, vars) : Object.assign(target, vars));

    const build = async (line) => {
      const { createBottle } = await import('./bottle3d.js');
      const canvas = document.createElement('canvas');
      canvas.className = 'atelier__canvas';
      canvas.setAttribute('aria-hidden', 'true');
      stage.appendChild(canvas);
      const bottle = await createBottle(canvas, { line, liquid: want.liquid });
      bottle.setLayout({ fill: 0.7, centerY: 0.5 });
      canvas.remove();
      return { canvas, bottle, line };
    };

    const show = async (view, pulse) => {
      cache[view.line] = cache[view.line] || build(view.line);
      const entry = await cache[view.line];
      if (want.line !== view.line) return;   // mezitím přišla jiná volba
      const { bottle } = entry;
      if (active !== entry) {
        if (active) { active.bottle.stop(); active.canvas.remove(); }
        stage.appendChild(entry.canvas);
        active = entry;
        bottle.setLiquid(view.liquid);
        bottle.setLabelType(view.type, view.engraving);
        bottle.setIntro(reduce ? 1 : 0); bottle.setSpin(spin);
        if (!reduce) anim(bottle.state, { intro: 1, duration: 1.4, ease: 'expo.out' });
        stage.classList.add('has-3d');
        if (visible) bottle.start();
        return;
      }
      bottle.setLabelType(view.type, view.engraving);
      if (!pulse || reduce) { bottle.setLiquid(view.liquid); return; }
      if (pulse === 'random') { spin += Math.PI * 2; bottle.setSpin(spin); }
      // Vypustit, přebarvit, znovu naplnit (s šplouchnutím)
      if (window.gsap) {
        gsap.killTweensOf(bottle.state, 'level');
        gsap.timeline()
          .to(bottle.state, { level: 0.25, duration: 0.45, ease: 'power2.in' })
          .add(() => { bottle.setLiquid(view.liquid); bottle.splash(0.8); })
          .to(bottle.state, { level: 1, duration: 1.3, ease: 'power3.out' })
          .add(() => bottle.splash(0.5), '-=0.6');
      } else bottle.setLiquid(view.liquid);
    };

    document.addEventListener('auris:atelier', (e) => {
      want = e.detail;
      busy = busy.then(() => show(e.detail, e.detail.pulse)).catch((err) => console.warn('3D Ateliér selhal:', err));
    });
    document.addEventListener('auris:add', (e) => { if (e.detail.id === 'atelier') active?.bottle.splash(1.2); });

    // Vykreslovat jen, když je náhled vidět
    new IntersectionObserver(([entry]) => {
      visible = entry.isIntersecting;
      if (!active) return;
      if (visible) active.bottle.start(); else active.bottle.stop();
    }, { rootMargin: '120px' }).observe(stage);

    // Tažení otáčí flakonem, myš ho jemně naklání
    let dragging = false; let lastX = 0;
    stage.addEventListener('pointerdown', (e) => { dragging = true; lastX = e.clientX; stage.setPointerCapture(e.pointerId); });
    stage.addEventListener('pointermove', (e) => {
      if (!active) return;
      if (dragging) { spin += (e.clientX - lastX) * 0.012; lastX = e.clientX; active.bottle.setSpin(spin); return; }
      if (!finePointer || reduce) return;
      const r = stage.getBoundingClientRect();
      active.bottle.setPointer(((e.clientX - r.left) / r.width) * 2 - 1, ((e.clientY - r.top) / r.height) * 2 - 1);
    });
    stage.addEventListener('pointerleave', () => active?.bottle.setPointer(0, 0));
    const stop = () => { dragging = false; };
    stage.addEventListener('lostpointercapture', stop);
    stage.addEventListener('pointerup', stop);

    busy = show(want, false);
    await busy;
  }

  /* ------------------------------------------------------------------------
     Produktové fotky: každý parfém se jednou vyrenderuje realistickým 3D modelem
     (správná barva tekutiny i druh na štítku) a obrázek nahradí ploché SVG v katalogu,
     poradci, hledání, košíku i oblíbených. Na kolekci stačí jedna 3D scéna, ta se po
     vyfocení hned uvolní (16 živých 3D scén by prohlížeč neutáhl).
     ------------------------------------------------------------------------ */
  async function initShots() {
    const catalog = window.AURIS;
    if (!catalog || !hasWebGL()) return;
    const { createBottle } = await import('./bottle3d.js');
    const shots = (window.aurisShots = window.aurisShots || {});
    const size = { w: 720, h: 810 };   // poměr stran karty 4 : 4,5
    for (const line of Object.keys(catalog.LINES)) {
      // Seřadit podle druhu: štítek se pak přegeneruje jen při změně druhu
      const items = catalog.PRODUCTS.filter((p) => p.line === line).sort((a, b) => a.type.localeCompare(b.type));
      if (!items.length) continue;
      const canvas = document.createElement('canvas');
      const bottle = await createBottle(canvas, { line, liquid: items[0].liquid, size });
      bottle.setLayout({ fill: 0.64, centerY: 0.47 });
      for (const p of items) {
        bottle.setLiquid(p.liquid);
        bottle.setLabelType(catalog.TYPES[p.type].name.toUpperCase());
        const blob = await bottle.snapshot({ spin: -0.28 });
        if (blob) shots[p.id] = URL.createObjectURL(blob);
        await new Promise((r) => setTimeout(r, 16));   // nechat prohlížeč mezi snímky vykreslit stránku
      }
      bottle.dispose();
      document.dispatchEvent(new CustomEvent('auris:shots', { detail: { line } }));
    }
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
