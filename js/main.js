'use strict';

(() => {
  const $ = (sel, root = document) => root.querySelector(sel);
  const $$ = (sel, root = document) => [...root.querySelectorAll(sel)];

  /* ==========================================================================
     Konstanty a pomocné funkce
     ========================================================================== */
  const FREE_SHIPPING = 2000;
  const SHIPPING_FEE = 79;
  const SIZES = [30, 50, 100];
  const PROMO_CODE = 'AURIS10';
  const PROMO_RATE = 0.1;

  const reduceMotion = document.documentElement.classList.contains('reduce-motion');
  const money = new Intl.NumberFormat('cs-CZ', { style: 'currency', currency: 'CZK', maximumFractionDigits: 0 });
  // Nahradí všechny druhy mezer (i úzké) pevnou mezerou, aby se cena nezalomila
  const nbsp = (s) => s.replace(/[\u00a0\u202f ]/g, '\u00a0');
  const fmt = (n) => nbsp(money.format(n));

  // Escapování HTML: data z katalogu vkládáme do šablon, nesmí v nich být aktivní kód
  const esc = (s) => String(s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  // České skloňování podle počtu: 1 položka, 2-4 položky, 5+ položek
  const plural = (n, one, few, many) => (n === 1 ? one : n >= 2 && n <= 4 ? few : many);

  // Bezpečný obal nad localStorage (v soukromém režimu může házet výjimky)
  const store = {
    get(key, fallback) {
      try { const v = JSON.parse(localStorage.getItem(key)); return v ?? fallback; } catch { return fallback; }
    },
    set(key, value) { try { localStorage.setItem(key, JSON.stringify(value)); } catch { /* úložiště nemusí být dostupné */ } },
  };

  /* ==========================================================================
     Katalog (načtený z HTML karet)
     ========================================================================== */
  const cards = $$('.card');
  const products = {};
  const cardSizes = {};   // vybraná velikost na každé kartě (id -> ml)
  cards.forEach((card, index) => {
    const d = card.dataset;
    products[d.id] = {
      id: d.id, name: d.name, line: d.line, mood: d.mood, price: Number(d.price), liquid: d.liquid,
      descriptor: d.descriptor, desc: d.desc, top: d.top, heart: d.heart, base: d.base, order: index, card,
    };
  });

  const priceFor = (p, size) => {
    if (size === 50) return p.price;
    return Math.round((p.price * (size === 30 ? 0.7 : 1.7)) / 10) * 10;
  };
  const bottleSVG = (p) =>
    `<svg class="bottle" viewBox="0 0 200 320" aria-hidden="true" style="--liquid:${esc(p.liquid)}"><use href="#bottle-${p.line}"/></svg>`;
  const lineLabel = (p) => (p.line === 'velu' ? 'VÉLU · Dámský' : 'KORD · Pánský');

  /* ==========================================================================
     Úvodní obrazovka: počítadlo načítání
     ========================================================================== */
  const counter = $('#preloader-count');
  if (counter && !document.documentElement.classList.contains('no-intro')) {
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
    toastHandler = custom ? custom.run : () => openDialog($('#cart'));
    toastEl.classList.add('is-shown');
    clearTimeout(toastTimer);
    toastTimer = setTimeout(() => toastEl.classList.remove('is-shown'), custom?.duration || 4500);
  };
  toastAction.addEventListener('click', () => { toastEl.classList.remove('is-shown'); if (toastHandler) toastHandler(); });

  /* ==========================================================================
     Animace: přepínač a úvodní upozornění
     ========================================================================== */
  const motionToggle = $('#motion-toggle');
  const motionState = $('#motion-state');
  const setMotion = (value) => {
    try { localStorage.setItem('auris-motion', value); } catch { /* bez úložiště se volba neuloží */ }
    location.reload();
  };
  motionState.textContent = reduceMotion ? 'omezeno' : 'zapnuto';
  motionToggle.setAttribute('aria-pressed', String(!reduceMotion));
  motionToggle.addEventListener('click', () => setMotion(reduceMotion ? 'full' : 'reduced'));
  // Systém má vypnuté animace a uživatel se ještě nerozhodl: nabídneme zapnutí
  if (reduceMotion && document.documentElement.classList.contains('os-reduced') && !document.documentElement.dataset.motionPref) {
    setTimeout(() => toast('Váš systém má vypnuté animace, web je proto v klidném režimu.', { label: 'Zapnout animace', run: () => setMotion('full'), duration: 14000 }), 1800);
  }

  /* ==========================================================================
     Dialogy (otevření, animované zavření, návrat fokusu)
     ========================================================================== */
  const openDialog = (dlg, trigger = document.activeElement) => {
    if (dlg.open) return;
    dlg._trigger = trigger;
    dlg.showModal();
    document.dispatchEvent(new CustomEvent('auris:lock', { detail: true }));
  };
  const closeDialog = (dlg) => {
    if (!dlg.open || dlg.classList.contains('is-closing')) return;
    const finish = () => {
      dlg.classList.remove('is-closing');
      dlg.close();
      if (!document.querySelector('dialog[open]')) document.dispatchEvent(new CustomEvent('auris:lock', { detail: false }));
      if (dlg._trigger && document.contains(dlg._trigger)) dlg._trigger.focus({ preventScroll: true });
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
    setTimeout(done, 700);
  };

  $$('dialog').forEach((dlg) => {
    dlg.addEventListener('cancel', (e) => { e.preventDefault(); closeDialog(dlg); });
    $$('[data-close]', dlg).forEach((b) => b.addEventListener('click', () => closeDialog(dlg)));
    dlg.addEventListener('click', (e) => {
      if (dlg.classList.contains('drawer')) { if (e.target === dlg) closeDialog(dlg); return; }
      const r = dlg.getBoundingClientRect();
      const outside = e.clientX < r.left || e.clientX > r.right || e.clientY < r.top || e.clientY > r.bottom;
      if (outside) closeDialog(dlg);
    });
  });
  $('.modal__close', $('#product-dialog')).addEventListener('click', () => closeDialog($('#product-dialog')));

  /* ==========================================================================
     Hlavička: skrývání, progress, navigace
     ========================================================================== */
  const header = $('.site-header');
  const toggle = $('.menu-toggle');
  const nav = $('#hlavni-nav');
  const progress = $('.progress');
  const toTop = $('#to-top');
  const mobileQuery = window.matchMedia('(max-width: 860px)');

  let ticking = false;
  const onScroll = () => {
    const y = window.scrollY;
    // Hlavička zůstává vždy viditelná (stejně jako u Diora), jen po scrollu dostane jemný stín
    header.classList.toggle('is-scrolled', y > 8);

    const max = document.documentElement.scrollHeight - window.innerHeight;
    progress.style.setProperty('--p', max > 0 ? (y / max).toFixed(4) : 0);
    toTop.hidden = y < 900;
    toTop.style.setProperty('--p', max > 0 ? (y / max).toFixed(4) : 0);   // kruhový ukazatel postupu

    if (!reduceMotion) heroEl.style.setProperty('--sy', Math.min(y / 700, 1).toFixed(3));
    ticking = false;
  };
  const heroEl = $('.hero');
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
  mobileQuery.addEventListener('change', () => setMenu(false));

  // Zvýraznění aktivní sekce
  const navLinks = $$('.nav__list a');
  if ('IntersectionObserver' in window) {
    const ids = ['parfemy', 'najit', 'pribeh'];
    const spy = new IntersectionObserver((entries) => {
      entries.forEach((entry) => {
        if (!entry.isIntersecting) return;
        navLinks.forEach((a) => {
          const match = a.getAttribute('href') === `#${entry.target.id}` && (a.dataset.filter ? a.dataset.filter === 'all' : true);
          if (match) a.setAttribute('aria-current', 'true'); else a.removeAttribute('aria-current');
        });
      });
    }, { rootMargin: '-45% 0px -50% 0px' });
    ids.forEach((id) => { const el = document.getElementById(id); if (el) spy.observe(el); });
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
     Odhalení prvků při scrollu
     ========================================================================== */
  const revealEls = $$('.reveal');
  if (window.gsap) {
    // Odhalování řídí fx.js (GSAP + ScrollTrigger)
    document.documentElement.classList.add('gsap-on');
  } else if ('IntersectionObserver' in window) {
    const io = new IntersectionObserver((entries) => {
      entries.forEach((entry) => {
        if (entry.isIntersecting) { entry.target.classList.add('is-visible'); io.unobserve(entry.target); }
      });
    }, { threshold: 0.12, rootMargin: '0px 0px -40px 0px' });
    revealEls.forEach((el) => {
      if (el.classList.contains('card')) el.style.setProperty('--d', String(([...el.parentElement.children].indexOf(el) % 3) * 110));
      io.observe(el);
    });
  } else {
    revealEls.forEach((el) => el.classList.add('is-visible'));
  }

  /* ==========================================================================
     Filtr a řazení
     ========================================================================== */
  const grid = $('#product-grid');
  const filterBtns = $$('.filter__btn[data-filter]');
  const moodBtns = $$('.filter__btn[data-mood]');
  const sortSel = $('#sort');
  const status = $('#filter-status');
  let currentFilter = 'all';   // kolekce: all | velu | kord
  let currentMood = 'all';     // nálada: all | svezi | dreva | hrejiva

  // Zobrazí jen karty, které odpovídají kolekci i náladě
  const applyFilter = (value = currentFilter, mood = currentMood) => {
    currentFilter = value;
    currentMood = mood;
    let visible = 0;
    cards.forEach((card) => {
      const show = (value === 'all' || card.dataset.line === value) && (mood === 'all' || card.dataset.mood === mood);
      const wasHidden = card.hidden;
      card.hidden = !show;
      if (show) {
        visible += 1;
        card.classList.add('is-visible');
        if (wasHidden && !window.gsap) {
          card.classList.remove('is-entering'); void card.offsetWidth; card.classList.add('is-entering');
        }
      }
    });
    filterBtns.forEach((b) => b.setAttribute('aria-pressed', String(b.dataset.filter === value)));
    moodBtns.forEach((b) => b.setAttribute('aria-pressed', String(b.dataset.mood === mood)));
    status.textContent = `Zobrazeno ${visible} ${plural(visible, 'parfém', 'parfémy', 'parfémů')}.`;
    document.dispatchEvent(new CustomEvent('auris:filter'));
  };
  const applySort = () => {
    const mode = sortSel.value;
    const sorted = Object.values(products).sort((a, b) =>
      mode === 'asc' ? a.price - b.price : mode === 'desc' ? b.price - a.price : a.order - b.order);
    sorted.forEach((p) => grid.appendChild(p.card));
  };
  filterBtns.forEach((b) => b.addEventListener('click', () => applyFilter(b.dataset.filter)));
  moodBtns.forEach((b) => b.addEventListener('click', () => applyFilter(currentFilter, b.dataset.mood)));
  sortSel.addEventListener('change', applySort);
  // Odkazy v menu a patičce (VÉLU / KORD / Všechny parfémy) nastaví kolekci a vynulují náladu
  $$('a[data-filter]').forEach((a) => a.addEventListener('click', () => applyFilter(a.dataset.filter, 'all')));

  /* ==========================================================================
     Oblíbené
     ========================================================================== */
  let onWishChange = () => {};   // připojí se níže (počítadlo, šuplík, srdíčko v detailu)
  let wishes = new Set(store.get('auris-wish', []));
  const renderWishes = () => {
    $$('.wish').forEach((btn) => {
      const p = products[btn.closest('.card').dataset.id];
      const on = wishes.has(p.id);
      btn.setAttribute('aria-pressed', String(on));
      btn.setAttribute('aria-label', `${on ? 'Odebrat' : 'Přidat'} ${p.name} ${on ? 'z' : 'do'} oblíbených`);
    });
    onWishChange();
  };
  $$('.wish').forEach((btn) => btn.addEventListener('click', () => {
    const p = products[btn.closest('.card').dataset.id];
    if (wishes.has(p.id)) wishes.delete(p.id); else wishes.add(p.id);
    store.set('auris-wish', [...wishes]);
    renderWishes();
    toast(wishes.has(p.id) ? `${p.name} je v oblíbených.` : `${p.name} odebrán z oblíbených.`);
  }));
  renderWishes();

  /* ==========================================================================
     Košík: stav
     ========================================================================== */
  let cart = store.get('auris-cart', []).filter((i) => products[i.id] && SIZES.includes(i.size) && i.qty > 0);
  let promoApplied = store.get('auris-promo', false) === true;
  let sample = store.get('auris-sample', '');   // id parfému, který je zdarma jako vzorek
  let gift = store.get('auris-gift', false) === true;   // dárkové balení

  const saveCart = () => { store.set('auris-cart', cart); store.set('auris-promo', promoApplied); store.set('auris-sample', sample); store.set('auris-gift', gift); };
  const totals = () => {
    const sub = cart.reduce((s, i) => s + priceFor(products[i.id], i.size) * i.qty, 0);
    const discount = promoApplied ? Math.round(sub * PROMO_RATE) : 0;
    const afterDiscount = sub - discount;
    const shipping = cart.length === 0 ? 0 : afterDiscount >= FREE_SHIPPING ? 0 : SHIPPING_FEE;
    return { sub, discount, afterDiscount, shipping, total: afterDiscount + shipping, count: cart.reduce((s, i) => s + i.qty, 0) };
  };

  const addToCart = (id, size = 50, qty = 1) => {
    const existing = cart.find((i) => i.id === id && i.size === size);
    if (existing) existing.qty = Math.min(existing.qty + qty, 10); else cart.push({ id, size, qty });
    saveCart();
    renderCart();
    const badge = $('#cart-count');
    badge.classList.remove('is-bump'); void badge.offsetWidth; badge.classList.add('is-bump');
    document.dispatchEvent(new CustomEvent('auris:add', { detail: { id } }));
    toast(`${products[id].name} (${size} ml) přidán do košíku.`, true);
  };

  /* ==========================================================================
     Košík: vykreslení
     ========================================================================== */
  const cartDialog = $('#cart');
  const linesEl = $('#cart-lines');
  const emptyEl = $('#cart-empty');
  const footEl = $('#cart-foot');
  const shipEl = $('#ship');

  const sumRows = (t, withTotalLabel = 'Celkem') => `
    <div><dt>Mezisoučet</dt><dd>${fmt(t.sub)}</dd></div>
    ${t.discount ? `<div><dt>Sleva ${PROMO_CODE}</dt><dd>−${fmt(t.discount)}</dd></div>` : ''}
    <div><dt>Doprava</dt><dd>${t.shipping === 0 ? 'Zdarma' : fmt(t.shipping)}</dd></div>
    <div class="sum__total"><dt>${withTotalLabel}</dt><dd>${fmt(t.total)}</dd></div>`;

  const renderCart = () => {
    const t = totals();

    // Odznak v hlavičce
    const badge = $('#cart-count');
    badge.textContent = t.count;
    badge.dataset.n = t.count;
    $('#cart-open').setAttribute('aria-label', `Otevřít košík, ${t.count} ${plural(t.count, 'položka', 'položky', 'položek')}`);

    // Prázdný / plný košík
    const empty = cart.length === 0;
    emptyEl.hidden = !empty;
    footEl.hidden = empty;
    shipEl.hidden = empty;
    $('#cart-title').textContent = empty ? 'Váš košík' : `Váš košík (${t.count})`;
    syncExtras();

    linesEl.innerHTML = cart.map((i) => {
      const p = products[i.id];
      const unit = priceFor(p, i.size);
      return `
      <li class="line" data-id="${esc(i.id)}" data-size="${i.size}">
        <div class="line__media line__media--${p.line}">${bottleSVG(p)}</div>
        <div class="line__info">
          <p class="line__name">${esc(p.name)}</p>
          <p class="line__meta">${lineLabel(p)} · ${i.size}&nbsp;ml</p>
          <div class="line__row">
            <div class="qty" role="group" aria-label="Množství: ${esc(p.name)}">
              <button type="button" data-action="dec" aria-label="Ubrat jeden kus"><svg class="icon" aria-hidden="true"><use href="#i-minus"/></svg></button>
              <output aria-live="polite">${i.qty}</output>
              <button type="button" data-action="inc" aria-label="Přidat jeden kus"><svg class="icon" aria-hidden="true"><use href="#i-plus"/></svg></button>
            </div>
            <p class="line__price">${fmt(unit * i.qty)}</p>
          </div>
          <button type="button" class="line__remove" data-action="remove" aria-label="Odebrat ${esc(p.name)} z košíku">Odebrat</button>
        </div>
      </li>`;
    }).join('');

    // Doprava zdarma — ukazatel
    const remaining = Math.max(FREE_SHIPPING - t.afterDiscount, 0);
    const ratio = Math.min(t.afterDiscount / FREE_SHIPPING, 1);
    $('#ship-msg').textContent = remaining === 0
      ? 'Máte dopravu zdarma.'
      : `Do dopravy zdarma zbývá ${fmt(remaining)}.`;
    const bar = $('.ship__bar', shipEl);
    bar.style.setProperty('--p', ratio.toFixed(3));
    bar.setAttribute('aria-valuenow', String(Math.round(ratio * 100)));

    $('#sum-sub').textContent = fmt(t.sub);
    $('#sum-disc-row').hidden = !t.discount;
    $('#sum-disc').textContent = `−${fmt(t.discount)}`;
    $('#sum-ship').textContent = t.shipping === 0 ? 'Zdarma' : fmt(t.shipping);
    $('#sum-total').textContent = fmt(t.total);

    renderCheckoutSummary(t);
  };

  linesEl.addEventListener('click', (e) => {
    const btn = e.target.closest('[data-action]');
    if (!btn) return;
    const li = btn.closest('.line');
    const item = cart.find((i) => i.id === li.dataset.id && i.size === Number(li.dataset.size));
    if (!item) return;
    const action = btn.dataset.action;
    if (action === 'inc') item.qty = Math.min(item.qty + 1, 10);
    if (action === 'dec') item.qty -= 1;
    if (action === 'remove') item.qty = 0;
    cart = cart.filter((i) => i.qty > 0);
    saveCart();
    renderCart();
    // fokus vrátit do košíku, aby ho čtečka neztratila
    const next = $(`.line[data-id="${item.id}"][data-size="${item.size}"] [data-action="${action === 'dec' ? 'dec' : 'inc'}"]`);
    if (item.qty > 0 && next) next.focus(); else if (!cart.length) $('#empty-cta').focus(); else $('.drawer__head [data-close]').focus();
  });

  $('#cart-open').addEventListener('click', (e) => openDialog(cartDialog, e.currentTarget));
  $$('[data-open-cart]').forEach((b) => b.addEventListener('click', () => openDialog(cartDialog, b)));
  $('#empty-cta').addEventListener('click', () => {
    closeDialog(cartDialog);
    setTimeout(() => scrollToTarget($('#parfemy')), reduceMotion ? 0 : 350);
  });

  // Slevový kód
  const promoForm = $('#promo-form');
  const promoInput = $('#promo');
  const promoMsg = $('#promo-msg');
  promoForm.addEventListener('submit', (e) => {
    e.preventDefault();
    const code = promoInput.value.trim().toUpperCase();
    if (!code) { promoMsg.textContent = 'Zadejte slevový kód.'; promoMsg.className = 'promo__msg is-err'; return; }
    if (code === PROMO_CODE) {
      promoApplied = true;
      promoMsg.textContent = 'Kód byl uplatněn. Sleva 10 %.';
      promoMsg.className = 'promo__msg is-ok';
      promoInput.value = '';
      saveCart();
      renderCart();
    } else {
      promoMsg.textContent = 'Tento kód neplatí.';
      promoMsg.className = 'promo__msg is-err';
    }
  });

  /* ==========================================================================
     Detail produktu
     ========================================================================== */
  const productDialog = $('#product-dialog');
  const sizesEl = $('#dlg-sizes');
  let activeProduct = null;
  let activeSize = 50;

  const renderDialogPrice = () => {
    $('#dlg-price').textContent = fmt(priceFor(activeProduct, activeSize));
  };

  const openProduct = (id, trigger) => {
    const p = products[id];
    activeProduct = p;
    activeSize = 50;
    $('#dlg-line').textContent = p.line === 'velu' ? 'VÉLU · Dámský parfém' : 'KORD · Pánský parfém';
    $('#dlg-name').textContent = p.name;
    $('#dlg-descriptor').textContent = p.descriptor;
    $('#dlg-desc').textContent = p.desc;
    $('#dlg-top').textContent = p.top;
    $('#dlg-heart').textContent = p.heart;
    $('#dlg-base').textContent = p.base;

    const media = $('#dlg-media');
    media.className = `modal__media is-${p.line}`;
    media.innerHTML = bottleSVG(p);
    // fx.js do média vloží interaktivní 3D flakon (pokud je dostupné WebGL)
    document.dispatchEvent(new CustomEvent('auris:product', { detail: { product: p, media } }));
    $('#dlg-wish').setAttribute('aria-pressed', String(wishes.has(p.id)));

    sizesEl.innerHTML = SIZES.map((s) => `
      <label class="pill"><input type="radio" name="size" value="${s}" ${s === 50 ? 'checked' : ''}><span>${s}&nbsp;ml</span></label>`).join('');
    renderDialogPrice();
    openDialog(productDialog, trigger);
  };

  sizesEl.addEventListener('change', (e) => {
    if (e.target.name === 'size') { activeSize = Number(e.target.value); renderDialogPrice(); }
  });

  const flashDone = (btn, doneText) => {
    const label = $('span', btn) || btn;
    const original = label.textContent;
    label.textContent = doneText;
    btn.classList.add('is-done');
    setTimeout(() => { label.textContent = original; btn.classList.remove('is-done'); }, 1600);
  };

  $('#dlg-add').addEventListener('click', (e) => {
    addToCart(activeProduct.id, activeSize);
    flashDone(e.currentTarget, 'Přidáno ✓');
  });

  cards.forEach((card) => {
    const id = card.dataset.id;
    const open = $('.card__open', card);
    open.addEventListener('click', () => openProduct(id, open));
    const quick = $('.card__quick', card);
    quick.addEventListener('click', () => {
      addToCart(id, cardSizes[id] || 50);
      flashDone(quick, 'Přidáno ✓');
    });
  });

  /* ==========================================================================
     Poradce vůní
     ========================================================================== */
  const finderResult = $('#finder-result');
  const renderFinder = (animate) => {
    const who = $('input[name="who"]:checked').value;
    const mood = $('input[name="mood"]:checked').value;
    const p = Object.values(products).find((x) => x.line === who && x.mood === mood);
    if (!p) return;
    finderResult.innerHTML = `
      <div class="fr__media fr__media--${p.line}">${bottleSVG(p)}</div>
      <div class="fr__body">
        <p class="eyebrow">${lineLabel(p)}</p>
        <h3 class="fr__name">${esc(p.name)}</h3>
        <p class="fr__notes">${esc(p.top)} · ${esc(p.heart)} · ${esc(p.base)}</p>
        <p>${fmt(p.price)} <small>· 50&nbsp;ml</small></p>
        <div class="fr__actions">
          <button type="button" class="btn btn--dark" data-fr="add"><span>Do košíku</span></button>
          <button type="button" class="btn btn--outline" data-fr="detail"><span>Detail</span></button>
        </div>
      </div>`;
    finderResult.dataset.id = p.id;
    if (animate && !reduceMotion) {
      finderResult.classList.remove('is-swap'); void finderResult.offsetWidth; finderResult.classList.add('is-swap');
    }
  };
  $$('input[name="who"], input[name="mood"]').forEach((i) => i.addEventListener('change', () => renderFinder(true)));
  finderResult.addEventListener('click', (e) => {
    const btn = e.target.closest('[data-fr]');
    if (!btn) return;
    const id = finderResult.dataset.id;
    if (btn.dataset.fr === 'add') { addToCart(id, 50); flashDone(btn, 'Přidáno ✓'); } else openProduct(id, btn);
  });
  renderFinder(false);

  /* ==========================================================================
     Pokladna
     ========================================================================== */
  const checkout = $('#checkout');
  const coForm = $('#checkout-form');
  const coMain = $('#checkout-main');
  const coSide = $('#checkout-side');
  const coDone = $('#checkout-done');

  function renderCheckoutSummary(t = totals()) {
    $('#co-lines').innerHTML = cart.map((i) => {
      const p = products[i.id];
      return `
      <li>
        <div class="line__media line__media--${p.line}">${bottleSVG(p)}</div>
        <div><b>${esc(p.name)}</b><small>${i.size}&nbsp;ml · ${i.qty}&nbsp;ks</small></div>
        <span>${fmt(priceFor(p, i.size) * i.qty)}</span>
      </li>`;
    }).join('');
    // Vzorek a dárkové balení se zobrazí jako položky zdarma
    const extra = (label, note) => `<li><div class="mini__ico"><svg class="icon" aria-hidden="true"><use href="#i-gift"/></svg></div><div><b>${label}</b><small>${note}</small></div><span>Zdarma</span></li>`;
    let extras = '';
    if (products[sample]) extras += extra('Vzorek', `${esc(products[sample].name)} · 2&nbsp;ml`);
    if (gift) extras += extra('Dárkové balení', 'krabice a stuha');
    $('#co-lines').insertAdjacentHTML('beforeend', extras);
    $('#co-sum').innerHTML = sumRows(t);
  }

  $('#checkout-open').addEventListener('click', () => {
    if (!cart.length) return;
    coMain.hidden = false; coSide.hidden = false; coDone.hidden = true;
    renderCheckoutSummary();
    const trigger = $('#cart-open');
    closeDialog(cartDialog);
    setTimeout(() => openDialog(checkout, trigger), reduceMotion ? 0 : 380);
  });

  const rules = [
    { id: 'co-name', test: (v) => v.trim().split(/\s+/).filter(Boolean).length >= 2, msg: 'Zadejte jméno a příjmení.' },
    { id: 'co-email', test: (v) => /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(v.trim()), msg: 'Zadejte platný e-mail, např. jmeno@example.cz.' },
    { id: 'co-phone', test: (v) => v.trim() === '' || /^\+?[\d\s]{9,16}$/.test(v.trim()), msg: 'Telefon zadejte jako číslice, např. +420 123 456 789.' },
    { id: 'co-street', test: (v) => v.trim().length >= 3, msg: 'Zadejte ulici a číslo popisné.' },
    { id: 'co-zip', test: (v) => /^\d{3}\s?\d{2}$/.test(v.trim()), msg: 'PSČ zadejte jako pět číslic, např. 110 00.' },
    { id: 'co-city', test: (v) => v.trim().length >= 2, msg: 'Zadejte město.' },
  ];
  const setError = (el, message) => {
    const err = $(`#${el.id}-error`);
    el.setAttribute('aria-invalid', String(Boolean(message)));
    err.textContent = message || '';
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
    let firstInvalid = null;
    rules.forEach((r) => {
      const el = $(`#${r.id}`);
      const ok = r.test(el.value);
      setError(el, ok ? '' : r.msg);
      if (!ok && !firstInvalid) firstInvalid = el;
    });
    const consent = $('#co-consent');
    const consentOk = consent.checked;
    consent.setAttribute('aria-invalid', String(!consentOk));
    $('#co-consent-error').textContent = consentOk ? '' : 'Pro odeslání objednávky je potřeba souhlas.';
    if (!consentOk && !firstInvalid) firstInvalid = consent;
    if (firstInvalid) { firstInvalid.focus(); return; }

    const t = totals();
    const number = `AU-${Math.floor(100000 + Math.random() * 900000)}`;
    const email = $('#co-email').value.trim();
    $('#done-number').textContent = number;
    $('#done-text').textContent =
      `Potvrzení by přišlo na ${email}. Celková částka ${fmt(t.total)}, doprava: ${coForm.delivery.value}, platba: ${coForm.payment.value}.` +
      `${products[sample] ? ` Vzorek: ${products[sample].name}.` : ''}${gift ? ' Dárkové balení.' : ''} Jde o ukázku, nic se neodeslalo.`;

    cart = []; promoApplied = false; sample = ''; gift = false;
    saveCart(); renderCart();
    coForm.reset();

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
  const emailOk = (v) => /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(v.trim());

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
     Odznaky na kartách (Bestseller / Novinka) z atributu data-badge
     ========================================================================== */
  cards.forEach((card) => {
    if (!card.dataset.badge) return;
    const badge = document.createElement('span');
    badge.className = `card__badge${card.hasAttribute('data-badge-new') ? ' card__badge--new' : ''}`;
    badge.textContent = card.dataset.badge;
    $('.card__media', card).appendChild(badge);
  });

  /* ==========================================================================
     Počítadla v číselném pásu: číslo „doběhne“ po vstupu do obrazovky
     ========================================================================== */
  const counters = $$('[data-count]');
  const runCounter = (el) => {
    const target = Number(el.dataset.count);
    if (reduceMotion) { el.textContent = target; return; }
    const start = performance.now();
    const dur = 1800;
    const tick = (now) => {
      const p = Math.min((now - start) / dur, 1);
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
    counters.forEach((el) => { if (!reduceMotion) el.textContent = '0'; cio.observe(el); });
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
    const dots = $$('.reviews__dot');
    // Zobrazí recenzi s indexem i (cyklicky) a upraví stav pro čtečky obrazovky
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
    area.addEventListener('focusout', restart);
    area.addEventListener('keydown', (e) => {
      if (e.key === 'ArrowLeft') { show(current - 1); restart(); }
      if (e.key === 'ArrowRight') { show(current + 1); restart(); }
    });
    show(0);
    restart();
  }

  /* ==========================================================================
     Velikosti a noty přímo na kartě produktu
     ========================================================================== */
  cards.forEach((card) => {
    const p = products[card.dataset.id];
    const priceEl = $('.card__price', card);
    const metaEl = $('.card__meta', card);
    cardSizes[p.id] = 50;

    // Řádek s prvními notami z každé části vůně
    const notes = document.createElement('p');
    notes.className = 'card__notes';
    notes.textContent = [p.top, p.heart, p.base].map((n) => n.split(',')[0]).join(' · ');
    metaEl.after(notes);

    // Přepínač velikosti: mění cenu i velikost, která se přidá do košíku
    const group = document.createElement('div');
    group.className = 'card__sizes';
    group.setAttribute('role', 'group');
    group.setAttribute('aria-label', `Velikost: ${p.name}`);
    group.innerHTML = SIZES.map((s) => `<button type="button" class="card__size" data-size="${s}" aria-pressed="${s === 50}">${s}&nbsp;ml</button>`).join('');
    priceEl.before(group);
    group.addEventListener('click', (e) => {
      const btn = e.target.closest('[data-size]');
      if (!btn) return;
      cardSizes[p.id] = Number(btn.dataset.size);
      $$('.card__size', group).forEach((b) => b.setAttribute('aria-pressed', String(b === btn)));
      priceEl.textContent = fmt(priceFor(p, cardSizes[p.id]));
      metaEl.innerHTML = `Eau de Parfum · ${cardSizes[p.id]}&nbsp;ml`;
    });
  });

  /* ==========================================================================
     Hledání: živé filtrování podle názvu, not, kolekce (bez ohledu na diakritiku)
     ========================================================================== */
  const searchDlg = $('#search');
  const searchInput = $('#search-input');
  const searchList = $('#search-results');
  const searchEmpty = $('#search-empty');
  const moodWords = { svezi: 'svezi citrus cerstva', dreva: 'drevita drevo suchá', hrejiva: 'hrejiva tepla koreni sladka' };
  const norm = (s) => String(s).normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase();
  const haystack = (p) => norm([
    p.name, p.descriptor, p.desc, p.top, p.heart, p.base, moodWords[p.mood],
    p.line === 'velu' ? 'velu damske damsky zena pro ni' : 'kord panske pansky muz pro neho',
  ].join(' '));
  const hay = Object.fromEntries(Object.values(products).map((p) => [p.id, haystack(p)]));

  // Vykreslí výsledky pro dotaz (prázdný dotaz = všechny parfémy)
  const renderSearch = (query) => {
    const tokens = norm(query).split(/\s+/).filter(Boolean);
    const found = Object.values(products).filter((p) => tokens.every((t) => hay[p.id].includes(t)));
    searchList.innerHTML = found.map((p) => `
      <li><button type="button" class="sr" data-id="${esc(p.id)}">
        <span class="line__media line__media--${p.line}">${bottleSVG(p)}</span>
        <span><b>${esc(p.name)}</b><small>${lineLabel(p)} · ${esc(p.top.split(',')[0])}, ${esc(p.heart.split(',')[0])}, ${esc(p.base.split(',')[0])}</small></span>
        <span class="sr__price">${fmt(p.price)}</span>
      </button></li>`).join('');
    searchEmpty.hidden = found.length > 0;
    searchList.hidden = found.length === 0;
  };
  const openSearch = (trigger) => {
    if (searchDlg.open || $('dialog[open]')) return;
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
    const id = btn.dataset.id;
    closeDialog(searchDlg);
    setTimeout(() => openProduct(id, $('#search-open')), reduceMotion ? 0 : 380);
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
    if (/^(INPUT|TEXTAREA|SELECT)$/.test(document.activeElement?.tagName)) return;
    e.preventDefault();
    openSearch($('#search-open'));
  });

  /* ==========================================================================
     Oblíbené: šuplík se seznamem uložených parfémů
     ========================================================================== */
  const wishDlg = $('#wishlist');
  const wishLines = $('#wish-lines');
  const wishEmpty = $('#wish-empty');
  const wishCount = $('#wish-count');

  const toggleWish = (id) => {
    if (wishes.has(id)) wishes.delete(id); else wishes.add(id);
    store.set('auris-wish', [...wishes]);
    renderWishes();
  };
  // Zavolá se po každé změně oblíbených: počítadlo, šuplík i srdíčko v detailu
  onWishChange = () => {
    const ids = [...wishes].filter((id) => products[id]);
    wishCount.textContent = ids.length;
    wishCount.dataset.n = ids.length;
    $('#wish-open').setAttribute('aria-label', `Otevřít oblíbené, ${ids.length} ${plural(ids.length, 'položka', 'položky', 'položek')}`);
    wishEmpty.hidden = ids.length > 0;
    wishLines.innerHTML = ids.map((id) => {
      const p = products[id];
      return `
      <li class="line" data-id="${esc(id)}">
        <div class="line__media line__media--${p.line}">${bottleSVG(p)}</div>
        <div class="line__info">
          <p class="line__name">${esc(p.name)}</p>
          <p class="line__meta">${lineLabel(p)} · 50&nbsp;ml · ${fmt(p.price)}</p>
          <div class="line__actions">
            <button type="button" class="btn btn--dark" data-wact="add"><span>Do košíku</span></button>
            <button type="button" class="line__remove" data-wact="remove" aria-label="Odebrat ${esc(p.name)} z oblíbených">Odebrat</button>
          </div>
        </div>
      </li>`;
    }).join('');
    if (activeProduct) $('#dlg-wish').setAttribute('aria-pressed', String(wishes.has(activeProduct.id)));
  };
  wishLines.addEventListener('click', (e) => {
    const btn = e.target.closest('[data-wact]');
    if (!btn) return;
    const id = btn.closest('.line').dataset.id;
    if (btn.dataset.wact === 'add') { addToCart(id, 50); flashDone(btn, 'Přidáno ✓'); } else toggleWish(id);
  });
  $('#wish-open').addEventListener('click', (e) => openDialog(wishDlg, e.currentTarget));
  $$('[data-open-wish]').forEach((b) => b.addEventListener('click', () => openDialog(wishDlg, b)));
  $('#wish-cta').addEventListener('click', () => {
    closeDialog(wishDlg);
    setTimeout(() => scrollToTarget($('#parfemy')), reduceMotion ? 0 : 350);
  });
  onWishChange();

  // Srdíčko, sdílení a odkaz v detailu produktu
  $('#dlg-wish').addEventListener('click', () => {
    toggleWish(activeProduct.id);
    toast(wishes.has(activeProduct.id) ? `${activeProduct.name} je v oblíbených.` : `${activeProduct.name} odebrán z oblíbených.`);
  });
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

  /* ==========================================================================
     Košík: vzorek zdarma a dárkové balení
     ========================================================================== */
  const sampleSel = $('#sample');
  const giftChk = $('#gift');
  sampleSel.innerHTML = '<option value="">Vyberte vzorek (2 ml)</option>' +
    Object.values(products).map((p) => `<option value="${esc(p.id)}">${esc(p.name)} · ${p.line === 'velu' ? 'VÉLU' : 'KORD'}</option>`).join('');
  sampleSel.addEventListener('change', () => { sample = sampleSel.value; saveCart(); renderCheckoutSummary(); });
  giftChk.addEventListener('change', () => { gift = giftChk.checked; saveCart(); renderCheckoutSummary(); });
  // Propíše uložený stav do ovládacích prvků (volá se při každém překreslení košíku)
  function syncExtras() {
    sampleSel.value = products[sample] ? sample : '';
    giftChk.checked = gift;
  }
  syncExtras();

  /* ==========================================================================
     Odkaz na parfém (#produkt=id): otevře detail po načtení stránky
     ========================================================================== */
  const deep = location.hash.match(/^#produkt=([\w-]+)/);
  if (deep && products[deep[1]]) {
    const introRuns = !document.documentElement.classList.contains('no-intro');
    setTimeout(() => openProduct(deep[1], document.body), introRuns ? 3000 : 500);
  }

  /* ==========================================================================
     Boční navigace po sekcích (tečky vpravo)
     ========================================================================== */
  const dotSections = [['uvod', 'Úvod'], ['manifest', 'Manifest'], ['parfemy', 'Parfémy'], ['anatomie', 'Anatomie'], ['najit', 'Najít vůni'], ['pribeh', 'Příběh'], ['recenze', 'Recenze'], ['faq', 'Otázky'], ['kontakt', 'Newsletter']]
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
  // Při otevřeném dialogu se tečky skryjí (třída na <html>)
  document.addEventListener('auris:lock', (e) => document.documentElement.classList.toggle('is-locked', e.detail));

  /* ==========================================================================
     Start
     ========================================================================== */
  $('#year').textContent = new Date().getFullYear();
  renderCart();
})();
