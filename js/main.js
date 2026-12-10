'use strict';

(() => {
  const $ = (sel, root = document) => root.querySelector(sel);
  const $$ = (sel, root = document) => [...root.querySelectorAll(sel)];
  const html = document.documentElement;

  /* ==========================================================================
     Konstanty a pomocné funkce
     ========================================================================== */
  const { LINES, TYPES, MOODS, PRODUCTS, ATELIER } = window.AURIS;
  const FREE_SHIPPING = 2000;
  const SHIPPING_FEE = 79;
  const SIZES = [30, 50, 100];
  const PROMO_CODE = 'AURIS10';
  const PROMO_RATE = 0.1;
  const MAX_QTY = 10;
  const CUSTOM_ID = 'atelier';

  const reduceMotion = html.classList.contains('reduce-motion');
  const money = new Intl.NumberFormat('cs-CZ', { style: 'currency', currency: 'CZK', maximumFractionDigits: 0 });
  // Nahradí všechny druhy mezer (i úzké) pevnou mezerou, aby se cena nezalomila
  const nbsp = (s) => s.replace(/[   ]/g, ' ');
  const fmt = (n) => nbsp(money.format(n));

  // Escapování HTML: data vkládáme do šablon, nesmí v nich být aktivní kód
  const esc = (s) => String(s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  // České skloňování podle počtu: 1 položka, 2–4 položky, 5+ položek
  const plural = (n, one, few, many) => (n === 1 ? one : n >= 2 && n <= 4 ? few : many);
  const pick = (arr) => arr[Math.floor(Math.random() * arr.length)];

  // Bezpečný obal nad localStorage (v soukromém režimu může házet výjimky)
  const store = {
    get(key, fallback) {
      try { const v = JSON.parse(localStorage.getItem(key)); return v ?? fallback; } catch { return fallback; }
    },
    set(key, value) { try { localStorage.setItem(key, JSON.stringify(value)); } catch { /* úložiště nemusí být dostupné */ } },
  };

  /* ==========================================================================
     Katalog
     ========================================================================== */
  const products = {};
  PRODUCTS.forEach((p, order) => { products[p.id] = { ...p, order }; });
  const productList = Object.values(products);

  // Cena podle velikosti (30 ml = 70 %, 100 ml = 170 % ceny za 50 ml, zaokrouhleno na desetikoruny)
  const priceFor = (base, size) => (size === 50 ? base : Math.round((base * (size === 30 ? 0.7 : 1.7)) / 10) * 10);

  // Y pozice rytiny na skle podle tvaru flakonu (pod etiketou)
  const ENGRAVE_Y = { velu: 262, kord: 266, lumen: 262 };
  const bottleSVG = (line, liquid, engraving = '') =>
    `<svg class="bottle" viewBox="0 0 200 320" aria-hidden="true" style="--liquid:${esc(liquid)}"><use href="#bottle-${line}"/>${
      engraving ? `<text class="engrave" x="100" y="${ENGRAVE_Y[line]}" text-anchor="middle">${esc(engraving)}</text>` : ''}</svg>`;
  // Produktová fotka z 3D modelu (vyrenderuje ji fx.js), dokud není hotová, zobrazí se SVG.
  // SVG zůstává skryté i pod fotkou: je to záloha a „letí“ z něj animace do košíku.
  const shotFor = (p) => window.aurisShots?.[p.id];
  const loadedShots = new Set();   // už jednou načtené fotky se při překreslení (košík…) neprolínají znovu
  const shotImg = (p) => `<img class="bottle bottle--shot${loadedShots.has(shotFor(p)) ? ' is-ready' : ''}" src="${esc(shotFor(p))}" alt="" decoding="async" draggable="false">`;
  const productBottle = (p) => (shotFor(p) ? shotImg(p) : '') + bottleSVG(p.line, p.liquid);
  // Obrázek položky košíku: vlastní parfém z Ateliéru má SVG s rytinou, ostatní produktovou fotku
  const itemBottle = (i, info) => (i.id === CUSTOM_ID ? bottleSVG(info.line, info.liquid, info.engraving) : productBottle(products[i.id]));
  const firstNotes = (p) => [p.top, p.heart, p.base].map((n) => n.split(',')[0]).join(' · ');

  /* --- Ateliér: vlastní parfém jako položka košíku --- */
  const noteById = (group, id) => ATELIER[group].find((n) => n.id === id);
  const hexToRgb = (hex) => [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16));
  // Barva tekutiny = vážený průměr barev not (základ nejvíc, hlava nejméně), extrait je sytější
  const mixLiquid = (c) => {
    const parts = [[noteById('top', c.top).color, 0.25], [noteById('heart', c.heart).color, 0.35], [noteById('base', c.base).color, 0.4]];
    const dark = c.type === 'extrait' ? 0.8 : c.type === 'edt' ? 1.06 : 0.93;
    const rgb = [0, 1, 2].map((k) => Math.min(255, Math.round(parts.reduce((s, [hex, w]) => s + hexToRgb(hex)[k] * w, 0) * dark)));
    return `#${rgb.map((v) => v.toString(16).padStart(2, '0')).join('')}`;
  };
  const ENGRAVE_RE = /^[\p{L}\p{N} .,&'’!+\-]*$/u;
  const validCustom = (c) => Boolean(c && noteById('top', c.top) && noteById('heart', c.heart) && noteById('base', c.base)
    && LINES[c.line] && TYPES[c.type] && typeof c.engraving === 'string' && c.engraving.length <= 14 && ENGRAVE_RE.test(c.engraving));
  const customNotes = (c) => `${noteById('top', c.top).name} · ${noteById('heart', c.heart).name} · ${noteById('base', c.base).name}`;

  // Jednotný popis položky košíku (běžný parfém i vlastní z Ateliéru)
  const itemInfo = (i) => {
    if (i.id === CUSTOM_ID) {
      const c = i.custom;
      return {
        name: c.engraving ? `Ateliér „${c.engraving}“` : 'Ateliér · vlastní vůně',
        line: c.line, liquid: mixLiquid(c), engraving: c.engraving,
        unit: priceFor(ATELIER.prices[c.type], i.size),
        meta: `${TYPES[c.type].short} · ${customNotes(c)}`,
      };
    }
    const p = products[i.id];
    return { name: p.name, line: p.line, liquid: p.liquid, engraving: '', unit: priceFor(p.price, i.size), meta: `${LINES[p.line].label} · ${TYPES[p.type].short}` };
  };
  const itemKey = (i) => [i.id, i.size, i.custom ? [i.custom.top, i.custom.heart, i.custom.base, i.custom.line, i.custom.type, i.custom.engraving].join('~') : ''].join('|');

  /* ==========================================================================
     Vykreslení karet produktů (z katalogu)
     ========================================================================== */
  const grid = $('#product-grid');
  const cardSizes = {};   // vybraná velikost na každé kartě (id -> ml)
  grid.innerHTML = productList.map((p) => {
    cardSizes[p.id] = 50;
    return `
    <li class="card reveal" data-id="${esc(p.id)}" data-line="${p.line}">
      <div class="card__media card__media--${p.line}">
        <button class="card__open" type="button" aria-haspopup="dialog" aria-label="Zobrazit detail parfému ${esc(p.name)}">${productBottle(p)}</button>
        ${p.badge ? `<span class="card__badge${p.isNew ? ' card__badge--new' : ''}">${esc(p.badge)}</span>` : ''}
        <button class="wish" type="button" aria-pressed="false" aria-label="Přidat ${esc(p.name)} do oblíbených"><svg class="icon" aria-hidden="true"><use href="#i-heart"/></svg></button>
        <button class="card__quick" type="button">Přidat do košíku</button>
      </div>
      <div class="card__body">
        <p class="card__line">${LINES[p.line].label}<span class="card__type">${TYPES[p.type].short}</span></p>
        <h3 class="card__name">${esc(p.name)}</h3>
        <p class="card__meta">${TYPES[p.type].name} · <span class="card__ml">50&nbsp;ml</span></p>
        <p class="card__notes">${esc(firstNotes(p))}</p>
        <div class="card__sizes" role="group" aria-label="Velikost: ${esc(p.name)}">
          ${SIZES.map((s) => `<button type="button" class="card__size" data-size="${s}" aria-pressed="${s === 50}">${s}&nbsp;ml</button>`).join('')}
        </div>
        <p class="card__price">${fmt(p.price)}</p>
      </div>
    </li>`;
  }).join('');
  const cards = $$('.card', grid);
  const cardOf = (id) => cards.find((c) => c.dataset.id === id);

  /* ==========================================================================
     Úvodní obrazovka: počítadlo načítání
     ========================================================================== */
  const counter = $('#preloader-count');
  if (counter && !html.classList.contains('no-intro')) {
    const start = performance.now();
    const tick = (now) => {
      const p = Math.min(Math.max((now - start - 300) / 1800, 0), 1);
      counter.textContent = String(Math.round((1 - Math.pow(1 - p, 3)) * 100)).padStart(3, '0');
      if (p < 1) requestAnimationFrame(tick);
    };
    requestAnimationFrame(tick);
  }

  /* ==========================================================================
     Toast
     ========================================================================== */
  const toastEl = $('#toast');
  const toastMsg = $('#toast-msg');
  const toastAction = $('#toast-action');
  let toastTimer;
  let toastHandler = null;
  // toast(zpráva, true) = tlačítko „Zobrazit košík“; toast(zpráva, { label, run, duration }) = vlastní akce
  const toast = (message, action = false) => {
    const custom = action && typeof action === 'object' ? action : null;
    toastMsg.textContent = message;
    toastAction.hidden = !action;
    toastAction.textContent = custom ? custom.label : 'Zobrazit košík';
    toastHandler = custom ? custom.run : () => openDialog($('#cart'), $('#cart-open'));
    toastEl.classList.add('is-shown');
    clearTimeout(toastTimer);
    toastTimer = setTimeout(() => toastEl.classList.remove('is-shown'), custom?.duration || 4500);
  };
  toastAction.addEventListener('click', () => { toastEl.classList.remove('is-shown'); if (toastHandler) toastHandler(); });

  /* ==========================================================================
     Animace: přepínač a úvodní upozornění
     ========================================================================== */
  const motionToggle = $('#motion-toggle');
  const setMotion = (value) => {
    try { localStorage.setItem('auris-motion', value); } catch { /* bez úložiště se volba neuloží */ }
    location.reload();
  };
  $('#motion-state').textContent = reduceMotion ? 'omezeno' : 'zapnuto';
  motionToggle.setAttribute('aria-pressed', String(!reduceMotion));
  motionToggle.addEventListener('click', () => setMotion(reduceMotion ? 'full' : 'reduced'));

  /* ==========================================================================
     Dialogy (otevření, animované zavření, návrat fokusu)
     ========================================================================== */
  const openDialog = (dlg, trigger = document.activeElement) => {
    if (dlg.open) return;
    dlg._trigger = trigger;
    dlg.showModal();
    document.dispatchEvent(new CustomEvent('auris:lock', { detail: true }));
  };
  // then = co udělat po dokončení zavírací animace (otevřít další dialog, odscrollovat…)
  const closeDialog = (dlg, then) => {
    if (!dlg.open) { then?.(); return; }
    if (dlg.classList.contains('is-closing')) return;
    const finish = () => {
      dlg.classList.remove('is-closing');
      dlg.close();
      if (!document.querySelector('dialog[open]')) document.dispatchEvent(new CustomEvent('auris:lock', { detail: false }));
      if (dlg._trigger && document.contains(dlg._trigger)) dlg._trigger.focus({ preventScroll: true });
      then?.();
    };
    dlg.classList.add('is-closing');
    const target = dlg.classList.contains('drawer') ? $('.drawer__inner', dlg) : dlg;
    // Zavření dokončíme po skončení animace; záložní časovač zaručí, že se dialog nikdy nezasekne
    let finished = false;
    const done = (e) => {
      if (e && e.target !== target) return;
      if (finished) return;
      finished = true;
      target.removeEventListener('animationend', done);
      finish();
    };
    target.addEventListener('animationend', done);
    setTimeout(done, reduceMotion ? 450 : 700);
  };

  // Klik mimo obsah dialogu ho zavře. Klik musí začít i skončit na pozadí: tažení 3D flakonu
  // a puštění myši mimo okno ani klávesové „kliknutí“ (souřadnice 0,0) dialog nezavřou.
  const onBackdrop = (dlg, e) => {
    if (e.target !== dlg) return false;
    if (dlg.classList.contains('drawer')) return true;
    const r = dlg.getBoundingClientRect();
    return e.clientX < r.left || e.clientX > r.right || e.clientY < r.top || e.clientY > r.bottom;
  };
  $$('dialog').forEach((dlg) => {
    dlg.addEventListener('cancel', (e) => { e.preventDefault(); closeDialog(dlg); });
    $$('[data-close]', dlg).forEach((b) => b.addEventListener('click', () => closeDialog(dlg)));
    dlg.addEventListener('pointerdown', (e) => { dlg._downOnBackdrop = onBackdrop(dlg, e); });
    dlg.addEventListener('click', (e) => {
      if (dlg._downOnBackdrop && onBackdrop(dlg, e)) closeDialog(dlg);
      dlg._downOnBackdrop = false;
    });
  });
  $('.modal__close', $('#product-dialog')).addEventListener('click', () => closeDialog($('#product-dialog')));

  /* ==========================================================================
     Hlavička: progress, navigace
     ========================================================================== */
  const header = $('.site-header');
  const toggle = $('.menu-toggle');
  const nav = $('#hlavni-nav');
  const progress = $('.progress');
  const toTop = $('#to-top');
  const heroEl = $('.hero');
  const mobileQuery = window.matchMedia('(max-width: 860px)');

  let ticking = false;
  const onScroll = () => {
    const y = window.scrollY;
    header.classList.toggle('is-scrolled', y > 8);
    const max = document.documentElement.scrollHeight - window.innerHeight;
    const ratio = max > 0 ? (y / max).toFixed(4) : 0;
    progress.style.setProperty('--p', ratio);
    toTop.hidden = y < 900;
    toTop.style.setProperty('--p', ratio);   // kruhový ukazatel postupu
    if (!reduceMotion) heroEl.style.setProperty('--sy', Math.min(y / 700, 1).toFixed(3));
    ticking = false;
  };
  window.addEventListener('scroll', () => { if (!ticking) { ticking = true; requestAnimationFrame(onScroll); } }, { passive: true });
  onScroll();

  // Scroll jde přes událost: fx.js (Lenis) ji může převzít a odscrollovat plynule, jinak použijeme nativní posun
  const scrollToTarget = (target) => {
    const ev = new CustomEvent('auris:scrollto', { cancelable: true, detail: { target } });
    if (document.dispatchEvent(ev)) {
      if (target === 0) window.scrollTo({ top: 0, behavior: reduceMotion ? 'auto' : 'smooth' });
      else target.scrollIntoView({ behavior: reduceMotion ? 'auto' : 'smooth' });
    }
  };
  toTop.addEventListener('click', () => scrollToTarget(0));
  // Logo AURIS a všechny odkazy na #top: vždy zpět na začátek (nativní skok na #top by sticky hlavičku nepohnul)
  $$('a[href="#top"]').forEach((a) => a.addEventListener('click', (e) => { e.preventDefault(); scrollToTarget(0); }));

  const setMenu = (open) => {
    // Menu začíná přesně pod hlavičkou (nahoře stránky je nad ní ještě lišta s dopravou)
    if (open) nav.style.setProperty('--nav-top', `${Math.max(header.getBoundingClientRect().bottom, 0)}px`);
    toggle.setAttribute('aria-expanded', String(open));
    toggle.querySelector('.menu-toggle__label').textContent = open ? 'Zavřít' : 'Menu';
    toggle.setAttribute('aria-label', open ? 'Zavřít menu' : 'Otevřít menu');
    nav.classList.toggle('is-open', open);
    $$('main, footer, .announce').forEach((el) => { el.inert = open; });
    document.body.style.overflow = open ? 'hidden' : '';
    document.dispatchEvent(new CustomEvent('auris:lock', { detail: open }));
  };
  toggle.addEventListener('click', () => setMenu(toggle.getAttribute('aria-expanded') !== 'true'));
  nav.addEventListener('click', (e) => { if (e.target.closest('a')) setMenu(false); });
  document.addEventListener('keydown', (e) => {
    if (e.key === 'Escape' && nav.classList.contains('is-open')) { setMenu(false); toggle.focus(); }
  });
  mobileQuery.addEventListener('change', () => { if (nav.classList.contains('is-open')) setMenu(false); });

  // Zvýraznění aktivní sekce v menu
  const navLinks = $$('.nav__list a');
  if ('IntersectionObserver' in window) {
    const spy = new IntersectionObserver((entries) => {
      entries.forEach((entry) => {
        if (!entry.isIntersecting) return;
        navLinks.forEach((a) => {
          const match = a.getAttribute('href') === `#${entry.target.id}` && (a.dataset.filter ? a.dataset.filter === 'all' : true);
          if (match) a.setAttribute('aria-current', 'true'); else a.removeAttribute('aria-current');
        });
      });
    }, { rootMargin: '-45% 0px -50% 0px' });
    ['parfemy', 'atelier', 'najit'].forEach((id) => { const el = document.getElementById(id); if (el) spy.observe(el); });
  }

  /* ==========================================================================
     Hero: parallax od myši
     ========================================================================== */
  if (!reduceMotion && window.matchMedia('(hover: hover) and (pointer: fine)').matches) {
    heroEl.addEventListener('pointermove', (e) => {
      const r = heroEl.getBoundingClientRect();
      heroEl.style.setProperty('--mx', (((e.clientX - r.left) / r.width) * 2 - 1).toFixed(3));
      heroEl.style.setProperty('--my', (((e.clientY - r.top) / r.height) * 2 - 1).toFixed(3));
    });
    heroEl.addEventListener('pointerleave', () => { heroEl.style.setProperty('--mx', 0); heroEl.style.setProperty('--my', 0); });
  }

  /* ==========================================================================
     Odhalení prvků při scrollu (bez GSAP; s GSAP to řídí fx.js)
     ========================================================================== */
  const revealEls = $$('.reveal');
  if (window.gsap && window.ScrollTrigger) {
    html.classList.add('gsap-on');
  } else if ('IntersectionObserver' in window) {
    const io = new IntersectionObserver((entries) => {
      entries.forEach((entry) => {
        if (entry.isIntersecting) { entry.target.classList.add('is-visible'); io.unobserve(entry.target); }
      });
    }, { threshold: 0.12, rootMargin: '0px 0px -40px 0px' });
    revealEls.forEach((el) => {
      if (el.classList.contains('card')) el.style.setProperty('--d', String((cards.indexOf(el) % 3) * 110));
      io.observe(el);
    });
  } else {
    revealEls.forEach((el) => el.classList.add('is-visible'));
  }

  /* ==========================================================================
     Filtr (kolekce, nálada, druh) a řazení
     ========================================================================== */
  const moodWrap = $('#mood-filter');
  moodWrap.insertAdjacentHTML('beforeend', Object.values(MOODS)
    .map((m) => `<button class="filter__btn" type="button" data-mood="${m.id}" aria-pressed="false">${m.name}</button>`).join(''));
  const typeSel = $('#type-filter');
  typeSel.insertAdjacentHTML('beforeend', Object.values(TYPES).map((t) => `<option value="${t.id}">${t.name}</option>`).join(''));

  const filterBtns = $$('.filter__btn[data-filter]');
  const moodBtns = $$('.filter__btn[data-mood]');
  const sortSel = $('#sort');
  const status = $('#filter-status');
  const gridEmpty = $('#grid-empty');
  const filters = { line: 'all', mood: 'all', type: 'all' };

  // Zobrazí jen karty, které odpovídají kolekci, náladě i druhu
  const applyFilter = (next = {}) => {
    Object.assign(filters, next);
    let visible = 0;
    cards.forEach((card) => {
      const p = products[card.dataset.id];
      const show = (filters.line === 'all' || p.line === filters.line)
        && (filters.mood === 'all' || p.mood === filters.mood)
        && (filters.type === 'all' || p.type === filters.type);
      const wasHidden = card.hidden;
      card.hidden = !show;
      if (show) {
        visible += 1;
        if (wasHidden && !html.classList.contains('gsap-on')) {
          card.classList.add('is-visible');
          card.classList.remove('is-entering'); void card.offsetWidth; card.classList.add('is-entering');
        }
      }
    });
    filterBtns.forEach((b) => b.setAttribute('aria-pressed', String(b.dataset.filter === filters.line)));
    moodBtns.forEach((b) => b.setAttribute('aria-pressed', String(b.dataset.mood === filters.mood)));
    typeSel.value = filters.type;
    gridEmpty.hidden = visible > 0;
    status.textContent = `${visible} ${plural(visible, 'parfém', 'parfémy', 'parfémů')} z ${productList.length}`;
    document.dispatchEvent(new CustomEvent('auris:filter'));
  };
  const applySort = () => {
    const mode = sortSel.value;
    const by = {
      asc: (a, b) => a.price - b.price,
      desc: (a, b) => b.price - a.price,
      name: (a, b) => a.name.localeCompare(b.name, 'cs'),
      new: (a, b) => Number(Boolean(b.isNew)) - Number(Boolean(a.isNew)) || a.order - b.order,
    }[mode] || ((a, b) => a.order - b.order);
    [...productList].sort(by).forEach((p) => grid.appendChild(cardOf(p.id)));
    document.dispatchEvent(new CustomEvent('auris:filter'));
  };
  filterBtns.forEach((b) => b.addEventListener('click', () => applyFilter({ line: b.dataset.filter })));
  moodBtns.forEach((b) => b.addEventListener('click', () => applyFilter({ mood: b.dataset.mood })));
  typeSel.addEventListener('change', () => applyFilter({ type: typeSel.value }));
  sortSel.addEventListener('change', applySort);
  $('#filter-reset').addEventListener('click', () => applyFilter({ line: 'all', mood: 'all', type: 'all' }));
  // Odkazy v menu, hero a patičce (VÉLU / KORD / LUMEN / Všechny parfémy) nastaví kolekci a vynulují ostatní filtry
  $$('a[data-filter]').forEach((a) => a.addEventListener('click', () => applyFilter({ line: a.dataset.filter, mood: 'all', type: 'all' })));
  applyFilter();

  /* ==========================================================================
     Oblíbené
     ========================================================================== */
  let wishes = new Set(store.get('auris-wish', []).filter((id) => products[id]));
  const wishDlg = $('#wishlist');
  const wishLines = $('#wish-lines');
  const wishEmpty = $('#wish-empty');
  const wishCount = $('#wish-count');
  let activeProduct = null;

  const renderWishes = () => {
    cards.forEach((card) => {
      const p = products[card.dataset.id];
      const on = wishes.has(p.id);
      const btn = $('.wish', card);
      btn.setAttribute('aria-pressed', String(on));
      btn.setAttribute('aria-label', `${on ? 'Odebrat' : 'Přidat'} ${p.name} ${on ? 'z' : 'do'} oblíbených`);
    });
    const ids = [...wishes];
    wishCount.textContent = ids.length;
    wishCount.dataset.n = ids.length;
    $('#wish-open').setAttribute('aria-label', `Otevřít oblíbené, ${ids.length} ${plural(ids.length, 'položka', 'položky', 'položek')}`);
    wishEmpty.hidden = ids.length > 0;
    wishLines.innerHTML = ids.map((id) => {
      const p = products[id];
      return `
      <li class="line" data-id="${esc(id)}">
        <div class="line__media line__media--${p.line}">${productBottle(p)}</div>
        <div class="line__info">
          <p class="line__name">${esc(p.name)}</p>
          <p class="line__meta">${LINES[p.line].label} · ${TYPES[p.type].short} · 50&nbsp;ml · ${fmt(p.price)}</p>
          <div class="line__actions">
            <button type="button" class="btn btn--dark" data-wact="add"><span>Do košíku</span></button>
            <button type="button" class="line__remove" data-wact="detail">Detail</button>
            <button type="button" class="line__remove" data-wact="remove" aria-label="Odebrat ${esc(p.name)} z oblíbených">Odebrat</button>
          </div>
        </div>
      </li>`;
    }).join('');
    if (activeProduct) $('#dlg-wish').setAttribute('aria-pressed', String(wishes.has(activeProduct.id)));
  };
  const toggleWish = (id, announce = true) => {
    if (wishes.has(id)) wishes.delete(id); else wishes.add(id);
    store.set('auris-wish', [...wishes]);
    renderWishes();
    if (announce) {
      const { name } = products[id];
      toast(wishes.has(id) ? `${name} je v oblíbených.` : `${name} odebrán z oblíbených.`);
    }
  };

  /* ==========================================================================
     Košík: stav
     ========================================================================== */
  const validItem = (i) => Boolean(i && SIZES.includes(i.size) && Number.isInteger(i.qty) && i.qty > 0
    && (i.id === CUSTOM_ID ? validCustom(i.custom) : products[i.id] && !i.custom));
  let cart = store.get('auris-cart', []);
  cart = (Array.isArray(cart) ? cart : []).filter(validItem).map((i) => ({ ...i, qty: Math.min(i.qty, MAX_QTY) }));
  let promoApplied = store.get('auris-promo', false) === true;
  let sample = store.get('auris-sample', '');   // id parfému, který je zdarma jako vzorek
  let gift = store.get('auris-gift', false) === true;   // dárkové balení
  if (!products[sample]) sample = '';

  const saveCart = () => { store.set('auris-cart', cart); store.set('auris-promo', promoApplied); store.set('auris-sample', sample); store.set('auris-gift', gift); };
  const totals = () => {
    const sub = cart.reduce((s, i) => s + itemInfo(i).unit * i.qty, 0);
    const discount = promoApplied ? Math.round(sub * PROMO_RATE) : 0;
    const afterDiscount = sub - discount;
    const shipping = cart.length === 0 ? 0 : afterDiscount >= FREE_SHIPPING ? 0 : SHIPPING_FEE;
    return { sub, discount, afterDiscount, shipping, total: afterDiscount + shipping, count: cart.reduce((s, i) => s + i.qty, 0) };
  };

  // source = prvek s flakonem, ze kterého v fx.js „vyletí“ animace do košíku
  const addToCart = (id, size = 50, { custom = null, source = null } = {}) => {
    const entry = { id, size, qty: 1, ...(custom ? { custom } : {}) };
    const key = itemKey(entry);
    const existing = cart.find((i) => itemKey(i) === key);
    if (existing && existing.qty >= MAX_QTY) { toast(`Jednoho parfému lze objednat nejvýše ${MAX_QTY} kusů.`); return false; }
    if (existing) existing.qty += 1; else cart.push(entry);
    saveCart();
    renderCart();
    const badge = $('#cart-count');
    badge.classList.remove('is-bump'); void badge.offsetWidth; badge.classList.add('is-bump');
    document.dispatchEvent(new CustomEvent('auris:add', { detail: { id, source } }));
    toast(`${itemInfo(entry).name} (${size} ml) přidán do košíku.`, true);
    return true;
  };

  /* ==========================================================================
     Košík: vykreslení
     ========================================================================== */
  const cartDialog = $('#cart');
  const linesEl = $('#cart-lines');
  const emptyEl = $('#cart-empty');
  const footEl = $('#cart-foot');
  const shipEl = $('#ship');
  const promoMsg = $('#promo-msg');
  const sampleSel = $('#sample');
  const giftChk = $('#gift');

  const sumRows = (t) => `
    <div><dt>Mezisoučet</dt><dd>${fmt(t.sub)}</dd></div>
    ${t.discount ? `<div><dt>Sleva ${PROMO_CODE}</dt><dd>−${fmt(t.discount)}</dd></div>` : ''}
    <div><dt>Doprava</dt><dd>${t.shipping === 0 ? 'Zdarma' : fmt(t.shipping)}</dd></div>
    <div class="sum__total"><dt>Celkem</dt><dd>${fmt(t.total)}</dd></div>`;

  function renderCheckoutSummary(t = totals()) {
    const extra = (label, note) => `<li><div class="mini__ico"><svg class="icon" aria-hidden="true"><use href="#i-gift"/></svg></div><div><b>${label}</b><small>${note}</small></div><span>Zdarma</span></li>`;
    $('#co-lines').innerHTML = cart.map((i) => {
      const info = itemInfo(i);
      return `
      <li>
        <div class="line__media line__media--${info.line}">${itemBottle(i, info)}</div>
        <div><b>${esc(info.name)}</b><small>${i.size}&nbsp;ml · ${i.qty}&nbsp;ks</small></div>
        <span>${fmt(info.unit * i.qty)}</span>
      </li>`;
    }).join('')
      + (products[sample] ? extra('Vzorek', `${esc(products[sample].name)} · 2&nbsp;ml`) : '')
      + (gift ? extra('Dárkové balení', 'krabice a stuha') : '');
    $('#co-sum').innerHTML = sumRows(t);
  }

  const renderCart = () => {
    const t = totals();

    const badge = $('#cart-count');
    badge.textContent = t.count;
    badge.dataset.n = t.count;
    $('#cart-open').setAttribute('aria-label', `Otevřít košík, ${t.count} ${plural(t.count, 'položka', 'položky', 'položek')}`);

    const empty = cart.length === 0;
    emptyEl.hidden = !empty;
    footEl.hidden = empty;
    shipEl.hidden = empty;
    $('#cart-title').textContent = empty ? 'Váš košík' : `Váš košík (${t.count})`;
    sampleSel.value = sample;
    giftChk.checked = gift;

    linesEl.innerHTML = cart.map((i) => {
      const info = itemInfo(i);
      return `
      <li class="line" data-key="${esc(itemKey(i))}">
        <div class="line__media line__media--${info.line}">${itemBottle(i, info)}</div>
        <div class="line__info">
          <p class="line__name">${esc(info.name)}</p>
          <p class="line__meta">${esc(info.meta)} · ${i.size}&nbsp;ml</p>
          <div class="line__row">
            <div class="qty" role="group" aria-label="Množství: ${esc(info.name)}">
              <button type="button" data-action="dec" aria-label="Ubrat jeden kus"><svg class="icon" aria-hidden="true"><use href="#i-minus"/></svg></button>
              <output aria-live="polite">${i.qty}</output>
              <button type="button" data-action="inc" aria-label="Přidat jeden kus"${i.qty >= MAX_QTY ? ' disabled' : ''}><svg class="icon" aria-hidden="true"><use href="#i-plus"/></svg></button>
            </div>
            <p class="line__price">${fmt(info.unit * i.qty)}</p>
          </div>
          <button type="button" class="line__remove" data-action="remove" aria-label="Odebrat ${esc(info.name)} z košíku">Odebrat</button>
        </div>
      </li>`;
    }).join('');

    // Doprava zdarma: ukazatel
    const remaining = Math.max(FREE_SHIPPING - t.afterDiscount, 0);
    const ratio = Math.min(t.afterDiscount / FREE_SHIPPING, 1);
    $('#ship-msg').textContent = remaining === 0 ? 'Máte dopravu zdarma.' : `Do dopravy zdarma zbývá ${fmt(remaining)}.`;
    const bar = $('.ship__bar', shipEl);
    bar.style.setProperty('--p', ratio.toFixed(3));
    bar.setAttribute('aria-valuenow', String(Math.round(ratio * 100)));

    $('#sum-sub').textContent = fmt(t.sub);
    $('#sum-disc-row').hidden = !t.discount;
    $('#sum-disc').textContent = `−${fmt(t.discount)}`;
    $('#sum-ship').textContent = t.shipping === 0 ? 'Zdarma' : fmt(t.shipping);
    $('#sum-total').textContent = fmt(t.total);
    if (promoApplied) { promoMsg.textContent = `Sleva ${PROMO_CODE} (10 %) je uplatněna.`; promoMsg.className = 'promo__msg is-ok'; }

    renderCheckoutSummary(t);
  };

  linesEl.addEventListener('click', (e) => {
    const btn = e.target.closest('[data-action]');
    if (!btn) return;
    const key = btn.closest('.line').dataset.key;
    const item = cart.find((i) => itemKey(i) === key);
    if (!item) return;
    const action = btn.dataset.action;
    if (action === 'inc') item.qty = Math.min(item.qty + 1, MAX_QTY);
    if (action === 'dec') item.qty -= 1;
    if (action === 'remove') item.qty = 0;
    cart = cart.filter((i) => i.qty > 0);
    saveCart();
    renderCart();
    // Fokus vrátit do košíku, aby ho čtečka ani klávesnice neztratily
    const line = $$('.line', linesEl).find((l) => l.dataset.key === key);
    const next = line && $(`[data-action="${action === 'dec' ? 'dec' : 'inc'}"]`, line);
    if (item.qty > 0 && next && !next.disabled) next.focus();
    else if (line) $('[data-action="dec"]', line).focus();
    else if (!cart.length) $('#empty-cta').focus();
    else $('.drawer__head [data-close]', cartDialog).focus();
  });

  $('#cart-open').addEventListener('click', (e) => openDialog(cartDialog, e.currentTarget));
  $$('[data-open-cart]').forEach((b) => b.addEventListener('click', () => openDialog(cartDialog, b)));
  $('#empty-cta').addEventListener('click', () => {
    closeDialog(cartDialog, () => scrollToTarget($('#parfemy')));
  });

  // Slevový kód
  const promoInput = $('#promo');
  $('#promo-form').addEventListener('submit', (e) => {
    e.preventDefault();
    const code = promoInput.value.trim().toUpperCase();
    if (!code) { promoMsg.textContent = 'Zadejte slevový kód.'; promoMsg.className = 'promo__msg is-err'; return; }
    if (code === PROMO_CODE) {
      if (promoApplied) { promoMsg.textContent = 'Tento kód už je uplatněný.'; promoMsg.className = 'promo__msg is-ok'; return; }
      promoApplied = true;
      promoInput.value = '';
      saveCart();
      renderCart();
    } else {
      promoMsg.textContent = 'Tento kód neplatí.';
      promoMsg.className = 'promo__msg is-err';
    }
  });

  // Vzorek zdarma a dárkové balení
  sampleSel.innerHTML = '<option value="">Vyberte vzorek (2 ml)</option>' + Object.values(LINES).map((l) =>
    `<optgroup label="${l.name}">${productList.filter((p) => p.line === l.id).map((p) => `<option value="${esc(p.id)}">${esc(p.name)}</option>`).join('')}</optgroup>`).join('');
  sampleSel.addEventListener('change', () => { sample = sampleSel.value; saveCart(); renderCheckoutSummary(); });
  giftChk.addEventListener('change', () => { gift = giftChk.checked; saveCart(); renderCheckoutSummary(); });

  /* ==========================================================================
     Detail produktu
     ========================================================================== */
  const productDialog = $('#product-dialog');
  const sizesEl = $('#dlg-sizes');
  let activeSize = 50;

  const related = (p) => {
    const score = (x) => (x.mood === p.mood ? 3 : 0) + (x.line === p.line ? 2 : 0) + (x.type === p.type ? 1 : 0) - x.order / 100;
    return productList.filter((x) => x.id !== p.id).sort((a, b) => score(b) - score(a)).slice(0, 3);
  };

  const openProduct = (id, trigger, size = cardSizes[id] || 50) => {
    const p = products[id];
    if (!p) return;
    activeProduct = p;
    activeSize = size;
    const type = TYPES[p.type];
    $('#dlg-line').textContent = LINES[p.line].long;
    $('#dlg-name').textContent = p.name;
    $('#dlg-descriptor').textContent = p.descriptor;
    $('#dlg-type').textContent = `${type.name} · ${MOODS[p.mood].name} · ${type.conc} esencí`;
    $('#dlg-desc').textContent = p.desc;
    $('#dlg-top').textContent = p.top;
    $('#dlg-heart').textContent = p.heart;
    $('#dlg-base').textContent = p.base;
    const meter = $('#dlg-intensity');
    meter.innerHTML = Array.from({ length: 5 }, (_, i) => `<i${i < p.intensity ? ' class="on"' : ''}></i>`).join('');
    meter.setAttribute('aria-label', `${p.intensity} z 5`);
    $('#dlg-lasting').textContent = type.lasting;

    productDialog.dataset.line = p.line;
    const media = $('#dlg-media');
    media.className = `modal__media is-${p.line}`;
    media.innerHTML = productBottle(p);
    $('#dlg-wish').setAttribute('aria-pressed', String(wishes.has(p.id)));

    sizesEl.innerHTML = SIZES.map((s) => `
      <label class="pill"><input type="radio" name="size" value="${s}" ${s === activeSize ? 'checked' : ''}><span>${s}&nbsp;ml</span></label>`).join('');
    $('#dlg-price').textContent = fmt(priceFor(p.price, activeSize));

    $('#dlg-related').innerHTML = related(p).map((r) => `
      <li><button type="button" class="rel" data-id="${esc(r.id)}">
        <span class="line__media line__media--${r.line}">${productBottle(r)}</span>
        <span><b>${esc(r.name)}</b><small>${LINES[r.line].name} · ${fmt(r.price)}</small></span>
      </button></li>`).join('');

    openDialog(productDialog, trigger);
    productDialog.scrollTop = 0;
    // fx.js do média vloží interaktivní 3D flakon (pokud je dostupné WebGL)
    document.dispatchEvent(new CustomEvent('auris:product', { detail: { product: p, media } }));
    if (location.hash !== `#produkt=${p.id}`) history.replaceState(null, '', `#produkt=${p.id}`);
  };
  productDialog.addEventListener('close', () => {
    activeProduct = null;
    if (location.hash.startsWith('#produkt=')) history.replaceState(null, '', location.pathname + location.search);
  });

  sizesEl.addEventListener('change', (e) => {
    if (e.target.name !== 'size') return;
    activeSize = Number(e.target.value);
    $('#dlg-price').textContent = fmt(priceFor(activeProduct.price, activeSize));
  });
  $('#dlg-related').addEventListener('click', (e) => {
    const btn = e.target.closest('.rel');
    if (btn) openProduct(btn.dataset.id, productDialog._trigger);
  });

  const flashDone = (btn, doneText) => {
    const label = $('span', btn) || btn;
    if (btn.classList.contains('is-done')) return;
    const original = label.textContent;
    label.textContent = doneText;
    btn.classList.add('is-done');
    setTimeout(() => { label.textContent = original; btn.classList.remove('is-done'); }, 1600);
  };

  $('#dlg-add').addEventListener('click', (e) => {
    if (addToCart(activeProduct.id, activeSize)) flashDone(e.currentTarget, 'Přidáno ✓');
  });
  $('#dlg-wish').addEventListener('click', () => toggleWish(activeProduct.id));
  $('#dlg-share').addEventListener('click', async () => {
    const url = `${location.origin}${location.pathname}#produkt=${activeProduct.id}`;
    try {
      if (navigator.share) { await navigator.share({ title: `AURIS — ${activeProduct.name}`, url }); return; }
      await navigator.clipboard.writeText(url);
      toast('Odkaz na parfém je zkopírovaný.');
    } catch (err) {
      if (err && err.name === 'AbortError') return;   // uživatel sdílení zrušil
      toast('Odkaz se nepodařilo zkopírovat.');
    }
  });

  // Karty: detail, oblíbené, rychlé přidání a přepínač velikosti (jeden posluchač pro celou mřížku)
  grid.addEventListener('click', (e) => {
    const card = e.target.closest('.card');
    if (!card) return;
    const id = card.dataset.id;
    const p = products[id];
    const open = e.target.closest('.card__open');
    if (open) { openProduct(id, open); return; }
    if (e.target.closest('.wish')) { toggleWish(id); return; }
    const quick = e.target.closest('.card__quick');
    if (quick) {
      if (addToCart(id, cardSizes[id], { source: $('.card__open svg.bottle', card) })) flashDone(quick, 'Přidáno ✓');
      return;
    }
    const sizeBtn = e.target.closest('.card__size');
    if (sizeBtn) {
      cardSizes[id] = Number(sizeBtn.dataset.size);
      $$('.card__size', card).forEach((b) => b.setAttribute('aria-pressed', String(b === sizeBtn)));
      $('.card__price', card).textContent = fmt(priceFor(p.price, cardSizes[id]));
      $('.card__ml', card).innerHTML = `${cardSizes[id]}&nbsp;ml`;
    }
  });

  /* ==========================================================================
     Poradce vůní: bodování podle kolekce, nálady a síly
     ========================================================================== */
  const finderResult = $('#finder-result');
  const finderPick = () => {
    const who = $('input[name="who"]:checked').value;
    const mood = $('input[name="mood"]:checked').value;
    const power = $('input[name="power"]:checked').value;
    const score = (p) => {
      let s = 0;
      if (p.line === who) s += 4;
      else if (p.line === 'lumen' || who === 'lumen') s += 1.5;   // unisex sedí každému
      if (p.mood === mood) s += 3;
      if (power === 'light') s += p.intensity <= 2 ? 2 : p.intensity === 3 ? 1 : 0;
      if (power === 'strong') s += p.intensity >= 4 ? 2 : p.intensity === 3 ? 0.5 : 0;
      return s - p.order / 1000;
    };
    return [...productList].sort((a, b) => score(b) - score(a));
  };
  const renderFinder = (animate) => {
    const [p, ...rest] = finderPick();
    const alts = rest.slice(0, 2);
    finderResult.innerHTML = `
      <div class="fr__main">
        <div class="fr__media fr__media--${p.line}">${productBottle(p)}</div>
        <div class="fr__body">
          <p class="eyebrow">${LINES[p.line].label}</p>
          <h3 class="fr__name">${esc(p.name)}</h3>
          <p class="fr__notes">${esc(p.desc)}</p>
          <p>${fmt(p.price)} <small>· ${TYPES[p.type].name} · 50&nbsp;ml</small></p>
          <div class="fr__actions">
            <button type="button" class="btn btn--dark" data-fr="add"><span>Do košíku</span></button>
            <button type="button" class="btn btn--outline" data-fr="detail"><span>Detail</span></button>
          </div>
        </div>
      </div>
      <div class="fr__alts">
        <p class="fr__alts-title">Zkuste také</p>
        ${alts.map((a) => `<button type="button" class="rel" data-fr="alt" data-id="${esc(a.id)}">
          <span class="line__media line__media--${a.line}">${productBottle(a)}</span>
          <span><b>${esc(a.name)}</b><small>${esc(a.descriptor)} · ${fmt(a.price)}</small></span>
        </button>`).join('')}
      </div>`;
    finderResult.dataset.id = p.id;
    if (animate && !reduceMotion) {
      finderResult.classList.remove('is-swap'); void finderResult.offsetWidth; finderResult.classList.add('is-swap');
    }
  };
  $$('input[name="who"], input[name="mood"], input[name="power"]').forEach((i) => i.addEventListener('change', () => renderFinder(true)));
  finderResult.addEventListener('click', (e) => {
    const btn = e.target.closest('[data-fr]');
    if (!btn) return;
    const id = btn.dataset.id || finderResult.dataset.id;
    if (btn.dataset.fr === 'add') {
      if (addToCart(id, 50, { source: $('.fr__media svg.bottle', finderResult) })) flashDone(btn, 'Přidáno ✓');
    } else openProduct(id, btn);
  });
  renderFinder(false);

  /* ==========================================================================
     Ateliér: vlastní parfém se živým náhledem
     ========================================================================== */
  const atForm = $('#atelier-form');
  const atBottle = $('#at-bottle');
  const atStage = $('#at-stage');
  const atEngrave = $('#at-engrave');
  const atEngraveErr = $('#at-engrave-error');
  const atState = { top: 'bergamot', heart: 'jasmin', base: 'santal', line: 'velu', type: 'edp', engraving: '', size: 50 };

  ['top', 'heart', 'base'].forEach((group) => {
    $(`#at-${group}`).innerHTML = ATELIER[group].map((n) => `
      <label class="note">
        <input type="radio" name="at-${group}" value="${n.id}"${atState[group] === n.id ? ' checked' : ''}>
        <span><i style="--c:${n.color}" aria-hidden="true"></i><b>${n.name}</b><small>${n.hint}</small></span>
      </label>`).join('');
  });
  $('#at-type-pills').innerHTML = Object.values(TYPES).map((t) => `
    <label class="pill"><input type="radio" name="at-type" value="${t.id}"${t.id === atState.type ? ' checked' : ''}><span>${t.short}</span></label>`).join('');
  $('#at-sizes').innerHTML = SIZES.map((s) => `
    <label class="pill"><input type="radio" name="at-size" value="${s}"${s === atState.size ? ' checked' : ''}><span>${s}&nbsp;ml</span></label>`).join('');

  const renderAtelier = (pulse) => {
    const c = atState;
    $('use', atBottle).setAttribute('href', `#bottle-${c.line}`);
    atBottle.style.setProperty('--liquid', mixLiquid(c));
    const text = $('#at-engrave-svg');
    text.textContent = c.engraving;
    text.setAttribute('y', ENGRAVE_Y[c.line]);
    atStage.className = `atelier__stage is-${c.line}`;
    atStage.style.setProperty('--aura', mixLiquid(c));
    $('#at-line').textContent = `${LINES[c.line].name} · ${TYPES[c.type].name}`;
    $('#at-name').textContent = c.engraving ? `„${c.engraving}“` : 'Vaše vůně';
    $('#at-notes').textContent = customNotes(c);
    $('#at-price').textContent = `${fmt(priceFor(ATELIER.prices[c.type], c.size))} · ${c.size} ml`;
    if (pulse && !reduceMotion) { atStage.classList.remove('is-pulse'); void atStage.offsetWidth; atStage.classList.add('is-pulse'); }
    // 3D náhled (fx.js) dostane stejný stav; pulse = změna složení → flakon se znovu naplní
    document.dispatchEvent(new CustomEvent('auris:atelier', { detail: { ...atelierView(), pulse: pulse || false } }));
  };
  const atelierView = () => ({
    line: atState.line, liquid: mixLiquid(atState), type: TYPES[atState.type].name.toUpperCase(), engraving: atState.engraving,
  });
  window.aurisAtelier = atelierView;
  atForm.addEventListener('change', (e) => {
    const { name, value } = e.target;
    if (!name || !name.startsWith('at-') || name === 'at-engrave') return;
    const key = name.slice(3);
    atState[key] = key === 'size' ? Number(value) : value;
    renderAtelier(true);
  });
  atEngrave.addEventListener('input', () => {
    const v = atEngrave.value;
    const ok = ENGRAVE_RE.test(v);
    atEngrave.setAttribute('aria-invalid', String(!ok));
    atEngraveErr.textContent = ok ? '' : 'Rytina může obsahovat jen písmena, číslice, mezery a znaky . , & \' ! + -';
    if (ok) { atState.engraving = v.trim(); renderAtelier(false); }
  });
  $('#at-random').addEventListener('click', () => {
    ['top', 'heart', 'base'].forEach((g) => { atState[g] = pick(ATELIER[g]).id; });
    atState.line = pick(Object.keys(LINES));
    atState.type = pick(Object.keys(TYPES));
    ['top', 'heart', 'base', 'line', 'type'].forEach((k) => {
      const input = $(`input[name="at-${k}"][value="${atState[k]}"]`, atForm);
      if (input) input.checked = true;
    });
    renderAtelier('random');
  });
  atForm.addEventListener('submit', (e) => {
    e.preventDefault();
    if (!ENGRAVE_RE.test(atEngrave.value)) { atEngrave.focus(); return; }
    const custom = { top: atState.top, heart: atState.heart, base: atState.base, line: atState.line, type: atState.type, engraving: atEngrave.value.trim() };
    const btn = $('button[type="submit"]', atForm);
    if (addToCart(CUSTOM_ID, atState.size, { custom, source: atBottle })) flashDone(btn, 'Přidáno ✓');
  });
  renderAtelier(false);

  /* ==========================================================================
     Pokladna
     ========================================================================== */
  const checkout = $('#checkout');
  const coForm = $('#checkout-form');
  const coMain = $('#checkout-main');
  const coSide = $('#checkout-side');
  const coDone = $('#checkout-done');

  $('#checkout-open').addEventListener('click', () => {
    if (!cart.length) return;
    coMain.hidden = false; coSide.hidden = false; coDone.hidden = true;
    renderCheckoutSummary();
    closeDialog(cartDialog, () => openDialog(checkout, $('#cart-open')));
  });

  const emailOk = (v) => /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(v.trim());
  const rules = [
    { id: 'co-name', test: (v) => v.trim().split(/\s+/).filter(Boolean).length >= 2, msg: 'Zadejte jméno a příjmení.' },
    { id: 'co-email', test: emailOk, msg: 'Zadejte platný e-mail, např. jmeno@example.cz.' },
    { id: 'co-phone', test: (v) => v.trim() === '' || /^\+?[\d\s]{9,16}$/.test(v.trim()), msg: 'Telefon zadejte jako číslice, např. +420 123 456 789.' },
    { id: 'co-street', test: (v) => /\p{L}/u.test(v) && /\d/.test(v) && v.trim().length >= 3, msg: 'Zadejte ulici a číslo popisné, např. Dlouhá 12.' },
    { id: 'co-zip', test: (v) => /^\d{3}\s?\d{2}$/.test(v.trim()), msg: 'PSČ zadejte jako pět číslic, např. 110 00.' },
    { id: 'co-city', test: (v) => v.trim().length >= 2, msg: 'Zadejte město.' },
  ];
  const setError = (el, message) => {
    el.setAttribute('aria-invalid', String(Boolean(message)));
    $(`#${el.id}-error`).textContent = message || '';
  };
  rules.forEach((r) => {
    const el = $(`#${r.id}`);
    el.addEventListener('blur', () => { if (el.value || el.getAttribute('aria-invalid') === 'true') setError(el, r.test(el.value) ? '' : r.msg); });
    el.addEventListener('input', () => { if (el.getAttribute('aria-invalid') === 'true' && r.test(el.value)) setError(el, ''); });
  });
  // Po zaškrtnutí souhlasu chybová hláška zmizí hned (ne až při dalším odeslání)
  $('#co-consent').addEventListener('change', (e) => {
    if (!e.target.checked) return;
    e.target.setAttribute('aria-invalid', 'false');
    $('#co-consent-error').textContent = '';
  });

  coForm.addEventListener('submit', (e) => {
    e.preventDefault();
    if (!cart.length) { closeDialog(checkout); return; }
    let firstInvalid = null;
    rules.forEach((r) => {
      const el = $(`#${r.id}`);
      const ok = r.test(el.value);
      setError(el, ok ? '' : r.msg);
      if (!ok && !firstInvalid) firstInvalid = el;
    });
    const consent = $('#co-consent');
    consent.setAttribute('aria-invalid', String(!consent.checked));
    $('#co-consent-error').textContent = consent.checked ? '' : 'Pro odeslání objednávky je potřeba souhlas.';
    if (!consent.checked && !firstInvalid) firstInvalid = consent;
    if (firstInvalid) { firstInvalid.focus(); return; }

    const t = totals();
    const hasCustom = cart.some((i) => i.id === CUSTOM_ID);
    $('#done-number').textContent = `AU-${Math.floor(100000 + Math.random() * 900000)}`;
    $('#done-text').textContent =
      `Potvrzení by přišlo na ${$('#co-email').value.trim()}. Celková částka ${fmt(t.total)}, doprava: ${coForm.delivery.value}, platba: ${coForm.payment.value}.`
      + `${products[sample] ? ` Vzorek: ${products[sample].name}.` : ''}${gift ? ' Dárkové balení.' : ''}`
      + `${hasCustom ? ' Parfém z Ateliéru namícháme do 5 pracovních dnů.' : ''} Jde o ukázku, nic se neodeslalo.`;

    cart = []; promoApplied = false; sample = ''; gift = false;
    promoMsg.textContent = ''; promoMsg.className = 'promo__msg';
    saveCart(); renderCart();
    coForm.reset();
    $$('[aria-invalid]', coForm).forEach((el) => el.removeAttribute('aria-invalid'));

    coMain.hidden = true; coSide.hidden = true; coDone.hidden = false;
    $('#done-title').focus();
  });

  /* ==========================================================================
     Newsletter
     ========================================================================== */
  const nlForm = $('#newsletter-form');
  const nlEmail = $('#email');
  const nlConsent = $('#consent');
  const nlSuccess = $('#form-success');

  nlForm.addEventListener('submit', (e) => {
    e.preventDefault();
    nlSuccess.hidden = true;
    const okEmail = emailOk(nlEmail.value);
    nlEmail.setAttribute('aria-invalid', String(!okEmail));
    $('#email-error').textContent = okEmail ? '' : 'Zadejte prosím platnou e-mailovou adresu, např. jmeno@example.cz.';
    const okConsent = nlConsent.checked;
    nlConsent.setAttribute('aria-invalid', String(!okConsent));
    $('#consent-error').textContent = okConsent ? '' : 'Pro přihlášení je potřeba souhlas.';
    if (!okEmail) { nlEmail.focus(); return; }
    if (!okConsent) { nlConsent.focus(); return; }
    nlForm.reset();
    nlEmail.removeAttribute('aria-invalid');
    nlConsent.removeAttribute('aria-invalid');
    nlSuccess.hidden = false;
  });
  nlConsent.addEventListener('change', () => {
    if (!nlConsent.checked) return;
    nlConsent.setAttribute('aria-invalid', 'false');
    $('#consent-error').textContent = '';
  });
  nlEmail.addEventListener('input', () => {
    if (nlEmail.getAttribute('aria-invalid') === 'true' && emailOk(nlEmail.value)) {
      nlEmail.setAttribute('aria-invalid', 'false');
      $('#email-error').textContent = '';
    }
  });

  /* ==========================================================================
     Počítadla v číselném pásu: číslo „doběhne“ po vstupu do obrazovky
     ========================================================================== */
  const statProducts = $('#stat-products');
  if (statProducts) { statProducts.dataset.count = productList.length; statProducts.textContent = productList.length; }
  const runCounter = (el) => {
    const target = Number(el.dataset.count);
    if (reduceMotion) { el.textContent = target; return; }
    const start = performance.now();
    const tick = (now) => {
      const p = Math.min((now - start) / 1800, 1);
      el.textContent = Math.round(target * (1 - Math.pow(1 - p, 4)));   // easeOutQuart
      if (p < 1) requestAnimationFrame(tick);
    };
    requestAnimationFrame(tick);
  };
  if ('IntersectionObserver' in window) {
    const cio = new IntersectionObserver((entries) => {
      entries.forEach((entry) => {
        if (!entry.isIntersecting) return;
        cio.unobserve(entry.target);
        runCounter(entry.target);
      });
    }, { threshold: 0.6 });
    $$('[data-count]').forEach((el) => { if (!reduceMotion) el.textContent = '0'; cio.observe(el); });
  }

  /* ==========================================================================
     Recenze: karusel (šipky, tečky, klávesy, automatické přepínání)
     ========================================================================== */
  const reviews = $$('.review');
  if (reviews.length) {
    const dotsEl = $('#rev-dots');
    let current = 0;
    let timer = 0;
    reviews.forEach((_, i) => {
      const dot = document.createElement('button');
      dot.type = 'button'; dot.className = 'reviews__dot'; dot.setAttribute('aria-label', `Recenze ${i + 1} z ${reviews.length}`);
      dot.addEventListener('click', () => { show(i); restart(); });
      dotsEl.appendChild(dot);
    });
    const dots = $$('.reviews__dot', dotsEl);
    function show(i) {
      current = (i + reviews.length) % reviews.length;
      reviews.forEach((r, n) => { r.classList.toggle('is-active', n === current); r.setAttribute('aria-hidden', String(n !== current)); });
      dots.forEach((d, n) => { if (n === current) d.setAttribute('aria-current', 'true'); else d.removeAttribute('aria-current'); });
    }
    // Automatické přepínání každých 7 s (ne v klidném režimu, zastaví se při najetí a při fokusu)
    function restart() {
      clearInterval(timer);
      if (!reduceMotion) timer = setInterval(() => show(current + 1), 7000);
    }
    $('#rev-prev').addEventListener('click', () => { show(current - 1); restart(); });
    $('#rev-next').addEventListener('click', () => { show(current + 1); restart(); });
    const area = $('.reviews .container');
    area.addEventListener('pointerenter', () => clearInterval(timer));
    area.addEventListener('pointerleave', restart);
    area.addEventListener('focusin', () => clearInterval(timer));
    area.addEventListener('focusout', (e) => { if (!area.contains(e.relatedTarget)) restart(); });
    area.addEventListener('keydown', (e) => {
      if (e.key === 'ArrowLeft') { show(current - 1); restart(); }
      if (e.key === 'ArrowRight') { show(current + 1); restart(); }
    });
    show(0);
    restart();
  }

  /* ==========================================================================
     Hledání: živé filtrování podle názvu, not, kolekce i druhu (bez ohledu na diakritiku)
     ========================================================================== */
  const searchDlg = $('#search');
  const searchInput = $('#search-input');
  const searchList = $('#search-results');
  const searchEmpty = $('#search-empty');
  const norm = (s) => String(s).normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase();
  const hay = Object.fromEntries(productList.map((p) => [p.id, norm([
    p.name, p.descriptor, p.desc, p.top, p.heart, p.base, MOODS[p.mood].words, LINES[p.line].words,
    TYPES[p.type].name, TYPES[p.type].short, p.badge || '',
  ].join(' '))]));

  const renderSearch = (query) => {
    const tokens = norm(query).split(/\s+/).filter(Boolean);
    const found = productList.filter((p) => tokens.every((t) => hay[p.id].includes(t)));
    searchList.innerHTML = found.map((p) => `
      <li><button type="button" class="sr" data-id="${esc(p.id)}">
        <span class="line__media line__media--${p.line}">${productBottle(p)}</span>
        <span><b>${esc(p.name)}</b><small>${LINES[p.line].label} · ${TYPES[p.type].short} · ${esc(firstNotes(p))}</small></span>
        <span class="sr__price">${fmt(p.price)}</span>
      </button></li>`).join('');
    searchEmpty.hidden = found.length > 0;
    searchList.hidden = found.length === 0;
  };
  const openSearch = (trigger) => {
    if ($('dialog[open]')) return;
    searchInput.value = '';
    renderSearch('');
    openDialog(searchDlg, trigger);
    searchInput.focus();
  };
  $('#search-open').addEventListener('click', (e) => openSearch(e.currentTarget));
  searchInput.addEventListener('input', () => renderSearch(searchInput.value));
  searchList.addEventListener('click', (e) => {
    const btn = e.target.closest('.sr');
    if (!btn) return;
    closeDialog(searchDlg, () => openProduct(btn.dataset.id, $('#search-open')));
  });
  // Klávesy: Enter otevře první výsledek, šipky procházejí seznam
  searchDlg.addEventListener('keydown', (e) => {
    const items = $$('.sr', searchList);
    const i = items.indexOf(document.activeElement);
    if (e.key === 'Enter' && document.activeElement === searchInput && items[0]) { e.preventDefault(); items[0].click(); }
    if (e.key === 'ArrowDown') { e.preventDefault(); (items[i + 1] || items[0])?.focus(); }
    if (e.key === 'ArrowUp') { e.preventDefault(); if (i <= 0) searchInput.focus(); else items[i - 1].focus(); }
  });
  // Zkratka „/“ otevře hledání odkudkoli (mimo psaní do polí)
  document.addEventListener('keydown', (e) => {
    if (e.key !== '/' || e.metaKey || e.ctrlKey || e.altKey) return;
    if (/^(INPUT|TEXTAREA|SELECT)$/.test(document.activeElement?.tagName) || document.activeElement?.isContentEditable) return;
    e.preventDefault();
    openSearch($('#search-open'));
  });

  /* ==========================================================================
     Oblíbené: šuplík se seznamem uložených parfémů
     ========================================================================== */
  wishLines.addEventListener('click', (e) => {
    const btn = e.target.closest('[data-wact]');
    if (!btn) return;
    const id = btn.closest('.line').dataset.id;
    const act = btn.dataset.wact;
    if (act === 'add') { if (addToCart(id, 50)) flashDone(btn, 'Přidáno ✓'); return; }
    if (act === 'detail') {
      closeDialog(wishDlg, () => openProduct(id, $('#wish-open')));
      return;
    }
    toggleWish(id, false);
    const first = $('[data-wact]', wishLines);
    (first || $('#wish-cta')).focus();
  });
  $('#wish-open').addEventListener('click', (e) => openDialog(wishDlg, e.currentTarget));
  $$('[data-open-wish]').forEach((b) => b.addEventListener('click', () => openDialog(wishDlg, b)));
  $('#wish-cta').addEventListener('click', () => {
    closeDialog(wishDlg, () => scrollToTarget($('#parfemy')));
  });
  renderWishes();

  /* ==========================================================================
     Odkaz na parfém (#produkt=id): otevře detail po načtení i při změně adresy
     ========================================================================== */
  const openFromHash = (delay) => {
    const deep = location.hash.match(/^#produkt=([\w-]+)/);
    if (!deep || !products[deep[1]]) return;
    setTimeout(() => {
      if (productDialog.open && activeProduct?.id === deep[1]) return;   // už je otevřený
      if ($('dialog[open]') && !productDialog.open) return;               // nepřekrývat košík ani pokladnu
      openProduct(deep[1], document.body);
    }, delay);
  };
  openFromHash(html.classList.contains('no-intro') ? 500 : 3000);
  window.addEventListener('hashchange', () => openFromHash(0));

  /* ==========================================================================
     Boční navigace po sekcích (tečky vpravo)
     ========================================================================== */
  const dotSections = [['uvod', 'Úvod'], ['manifest', 'Manifest'], ['svety', 'Kolekce'], ['parfemy', 'Parfémy'], ['anatomie', 'Anatomie'], ['lumen', 'LUMEN'],
    ['najit', 'Najít vůni'], ['atelier', 'Ateliér'], ['pribeh', 'Příběh'], ['recenze', 'Recenze'], ['faq', 'Otázky'], ['kontakt', 'Newsletter']]
    .filter(([id]) => document.getElementById(id));
  const dotsNav = document.createElement('nav');
  dotsNav.className = 'dots';
  dotsNav.setAttribute('aria-label', 'Sekce stránky');
  dotsNav.innerHTML = dotSections.map(([id, label]) => `<button type="button" data-target="${id}" data-label="${label}" aria-label="${label}"></button>`).join('');
  document.body.appendChild(dotsNav);
  dotsNav.addEventListener('click', (e) => {
    const btn = e.target.closest('[data-target]');
    if (!btn) return;
    scrollToTarget(btn.dataset.target === 'uvod' ? 0 : document.getElementById(btn.dataset.target));
  });
  if ('IntersectionObserver' in window) {
    const dotSpy = new IntersectionObserver((entries) => {
      entries.forEach((entry) => {
        if (!entry.isIntersecting) return;
        $$('button', dotsNav).forEach((b) => { if (b.dataset.target === entry.target.id) b.setAttribute('aria-current', 'true'); else b.removeAttribute('aria-current'); });
      });
    }, { rootMargin: '-45% 0px -50% 0px' });
    dotSections.forEach(([id]) => dotSpy.observe(document.getElementById(id)));
  }
  // Při otevřeném dialogu nebo menu se tečky skryjí (třída na <html>)
  document.addEventListener('auris:lock', (e) => html.classList.toggle('is-locked', e.detail));

  /* ==========================================================================
     Start
     ========================================================================== */
  $('#year').textContent = new Date().getFullYear();
  renderCart();

  /* ==========================================================================
     Produktové fotky z 3D modelu: jakmile fx.js vyfotí kolekci, nahradí SVG všude, kde je flakon vidět
     ========================================================================== */
  // Načtená fotka dostane třídu is-ready (událost load nebublá, proto zachycení ve fázi capture)
  document.addEventListener('load', (e) => {
    if (!e.target.classList?.contains('bottle--shot')) return;
    e.target.classList.add('is-ready');
    loadedShots.add(e.target.getAttribute('src'));
  }, true);
  document.addEventListener('auris:shots', () => {
    cards.forEach((card) => {
      const p = products[card.dataset.id];
      const open = $('.card__open', card);
      if (shotFor(p) && !$('.bottle--shot', open)) open.insertAdjacentHTML('afterbegin', shotImg(p));
    });
    renderFinder(false);
    renderCart();
    renderWishes();
    if (searchDlg.open) renderSearch(searchInput.value);
  });
})();
