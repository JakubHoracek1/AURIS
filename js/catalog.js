'use strict';

/* ==========================================================================
   AURIS — katalog parfémů a data pro Ateliér
   Nový parfém přidáte jedním objektem do pole PRODUCTS. Karta v katalogu, hledání,
   poradce, vzorky i detail se z něj vytvoří samy.
   ========================================================================== */
window.AURIS = (() => {
  // Kolekce (tvar flakonu, barvy, popisky)
  const LINES = {
    velu:  { id: 'velu',  name: 'VÉLU',  label: 'VÉLU · Dámský',  long: 'VÉLU · Dámský parfém',  who: 'Pro ni',       words: 'velu damske damsky zena pro ni' },
    kord:  { id: 'kord',  name: 'KORD',  label: 'KORD · Pánský',  long: 'KORD · Pánský parfém',  who: 'Pro něj',      words: 'kord panske pansky muz pro neho' },
    lumen: { id: 'lumen', name: 'LUMEN', label: 'LUMEN · Unisex', long: 'LUMEN · Unisex parfém', who: 'Pro kohokoli', words: 'lumen unisex pro oba pro kohokoli novinka' },
  };

  // Druhy parfémů podle koncentrace esencí
  const TYPES = {
    edt:     { id: 'edt',     name: 'Eau de Toilette',   short: 'EDT',     conc: '8–12 %',  lasting: '4–6 h' },
    edp:     { id: 'edp',     name: 'Eau de Parfum',     short: 'EDP',     conc: '15–20 %', lasting: '6–8 h' },
    extrait: { id: 'extrait', name: 'Extrait de Parfum', short: 'Extrait', conc: '25–30 %', lasting: '10–12 h' },
  };

  // Nálady (vůňové rodiny)
  const MOODS = {
    svezi:     { id: 'svezi',     name: 'Svěží',     words: 'svezi citrus cerstva lehka leto' },
    kvetinova: { id: 'kvetinova', name: 'Květinová', words: 'kvetinova kvetiny kvet romanticka jaro' },
    dreva:     { id: 'dreva',     name: 'Dřevitá',   words: 'drevita drevo sucha les' },
    hrejiva:   { id: 'hrejiva',   name: 'Hřejivá',   words: 'hrejiva tepla koreni sladka orientalni zima vecer' },
  };

  // price = cena za 50 ml; intensity = 1 až 5
  const PRODUCTS = [
    /* --- VÉLU · dámské --- */
    { id: 'aube-doree', line: 'velu', type: 'edp', mood: 'svezi', name: 'Aube Dorée', descriptor: 'Zlatý úsvit', badge: 'Bestseller',
      desc: 'Svěží bergamot se otevírá do hedvábného jasmínu a pivoňky. Vůně rána, které se nechce skončit.',
      top: 'Bergamot, hruška', heart: 'Jasmín sambac, pivoňka', base: 'Bílé pižmo, vanilka', price: 2890, liquid: '#f2bdb4', intensity: 3 },
    { id: 'rosee-soie', line: 'velu', type: 'edp', mood: 'kvetinova', name: 'Rosée Soie', descriptor: 'Hedvábná růže',
      desc: 'Damascénská růže pokrytá ranní rosou, zaoblená ibiškem a měkkým santalovým dřevem.',
      top: 'Litchi, růžový pepř', heart: 'Damascénská růže, ibišek', base: 'Santal, pižmo', price: 3190, liquid: '#e08a9b', intensity: 3 },
    { id: 'lune-dambre', line: 'velu', type: 'edp', mood: 'hrejiva', name: 'Lune d’Ambre', descriptor: 'Jantarový měsíc', badge: 'Novinka', isNew: true,
      desc: 'Teplá ambra, med a tonka obalené mléčným kokosem. Večerní vůně pro okamžiky bez spěchu.',
      top: 'Mandarinka, šafrán', heart: 'Med, orchidej', base: 'Ambra, tonka, vanilka', price: 3390, liquid: '#e7b48b', intensity: 4 },
    { id: 'fleur-de-minuit', line: 'velu', type: 'extrait', mood: 'kvetinova', name: 'Fleur de Minuit', descriptor: 'Půlnoční květ', badge: 'Limitovaná',
      desc: 'Tuberóza a noční jasmín v koncentraci extraitu. Hustá, sametová a nezapomenutelná.',
      top: 'Černý rybíz, kardamom', heart: 'Tuberóza, noční jasmín', base: 'Kašmírové dřevo, vanilka', price: 4290, liquid: '#b05a7a', intensity: 5 },
    { id: 'iris-poudre', line: 'velu', type: 'edp', mood: 'dreva', name: 'Iris Poudré', descriptor: 'Pudrový kosatec',
      desc: 'Kosatec z Florencie na loži z cedru a semiše. Tichá elegance, která voní jako drahá látka.',
      top: 'Aldehydy, mandarinka', heart: 'Kosatec, fialka', base: 'Cedr, semiš', price: 3290, liquid: '#c9b3cf', intensity: 2 },
    { id: 'brise-marine', line: 'velu', type: 'edt', mood: 'svezi', name: 'Brise Marine', descriptor: 'Mořský vánek',
      desc: 'Slaný vzduch, citron a bílé květy. Lehká letní vůně, kterou si nastříkáte kdykoli během dne.',
      top: 'Citron, mořská sůl', heart: 'Frézie, konvalinka', base: 'Bílé pižmo, ambroxan', price: 2390, liquid: '#bfe0e6', intensity: 2 },

    /* --- KORD · pánské --- */
    { id: 'noir-cedre', line: 'kord', type: 'edp', mood: 'dreva', name: 'Noir Cèdre', descriptor: 'Černý cedr', badge: 'Bestseller',
      desc: 'Suchý cedr z Atlasu, černý pepř a vyčiněná kůže. Elegance bez kompromisů.',
      top: 'Černý pepř, bergamot', heart: 'Cedr, kůže', base: 'Pačuli, dubový mech', price: 3090, liquid: '#26437a', intensity: 4 },
    { id: 'ambre-nuit', line: 'kord', type: 'edp', mood: 'hrejiva', name: 'Ambre Nuit', descriptor: 'Noční ambra',
      desc: 'Kardamom a tabák, hřejivá ambra a špetka koření. Vůně doutnajícího večera.',
      top: 'Kardamom, zázvor', heart: 'Tabák, skořice', base: 'Ambra, benzoin, tonka', price: 3290, liquid: '#92522f', intensity: 4 },
    { id: 'vetiver-royal', line: 'kord', type: 'edp', mood: 'svezi', name: 'Vétiver Royal', descriptor: 'Královský vetiver', badge: 'Novinka', isNew: true,
      desc: 'Čistý vetiver, šalvěj a vlhký mech po dešti. Chladná noblesa pro každý den.',
      top: 'Šalvěj, grapefruit', heart: 'Vetiver, geránium', base: 'Dubový mech, cedr, pižmo', price: 3490, liquid: '#2c6a5c', intensity: 3 },
    { id: 'lavande-noire', line: 'kord', type: 'edt', mood: 'kvetinova', name: 'Lavande Noire', descriptor: 'Černá levandule',
      desc: 'Provensálská levandule zchlazená mátou a zahřátá tonkou. Klasický barbershop v moderním střihu.',
      top: 'Máta, bergamot', heart: 'Levandule, geránium', base: 'Tonka, vetiver', price: 2490, liquid: '#5b5aa8', intensity: 3 },
    { id: 'encens-sacre', line: 'kord', type: 'extrait', mood: 'hrejiva', name: 'Encens Sacré', descriptor: 'Posvátné kadidlo', badge: 'Limitovaná',
      desc: 'Kadidlo, myrha a oud v nejvyšší koncentraci. Kouřová, hluboká vůně pro výjimečné večery.',
      top: 'Elemi, černý pepř', heart: 'Kadidlo, myrha', base: 'Oud, labdanum, kůže', price: 4490, liquid: '#5a2a1c', intensity: 5 },
    { id: 'azur-sel', line: 'kord', type: 'edt', mood: 'svezi', name: 'Azur Sel', descriptor: 'Azurová sůl',
      desc: 'Grapefruit, mořská sůl a rozmarýn. Svěží jako skok do moře na Azurovém pobřeží.',
      top: 'Grapefruit, rozmarýn', heart: 'Mořská sůl, levandule', base: 'Ambroxan, cedr', price: 2290, liquid: '#3d8fc4', intensity: 2 },

    /* --- LUMEN · unisex --- */
    { id: 'the-blanc', line: 'lumen', type: 'edt', mood: 'svezi', name: 'Thé Blanc', descriptor: 'Bílý čaj', badge: 'Novinka', isNew: true,
      desc: 'Bílý čaj, yuzu a jemné pižmo. Čistá, průzračná vůně, která sedí každému.',
      top: 'Yuzu, bergamot', heart: 'Bílý čaj, jasmín', base: 'Pižmo, cedr', price: 2590, liquid: '#e9dfb8', intensity: 2 },
    { id: 'neroli-lumiere', line: 'lumen', type: 'edp', mood: 'kvetinova', name: 'Néroli Lumière', descriptor: 'Světlo pomerančového květu', badge: 'Novinka', isNew: true,
      desc: 'Pomerančový květ z Tuniska rozjasněný petitgrainem. Vůně slunce na bílé košili.',
      top: 'Petitgrain, mandarinka', heart: 'Neroli, pomerančový květ', base: 'Bílé pižmo, ambrette', price: 3190, liquid: '#f3cf8a', intensity: 3 },
    { id: 'santal-nu', line: 'lumen', type: 'edp', mood: 'dreva', name: 'Santal Nu', descriptor: 'Nahé santalové dřevo',
      desc: 'Krémový santal, fíkový list a kardamom. Teplá kůže a dřevo, nic navíc.',
      top: 'Kardamom, fíkový list', heart: 'Santal, iris', base: 'Cedr, kašmír, pižmo', price: 3390, liquid: '#d2a679', intensity: 3 },
    { id: 'oud-dore', line: 'lumen', type: 'extrait', mood: 'hrejiva', name: 'Oud Doré', descriptor: 'Zlatý oud', badge: 'Limitovaná',
      desc: 'Vzácný oud, šafrán a růže zalité zlatou ambrou. Nejbohatší vůně celé parfumerie.',
      top: 'Šafrán, malina', heart: 'Turecká růže, oud', base: 'Ambra, pačuli, vanilka', price: 4690, liquid: '#a8692b', intensity: 5 },
  ];

  /* --- Ateliér: složky vlastní vůně (barva ovlivní barvu tekutiny v náhledu) --- */
  const ATELIER = {
    top: [
      { id: 'bergamot', name: 'Bergamot', color: '#f3d98b', hint: 'citrusová jiskra' },
      { id: 'grapefruit', name: 'Grapefruit', color: '#f4a6a0', hint: 'hořkosladká svěžest' },
      { id: 'pepr', name: 'Růžový pepř', color: '#e58fa8', hint: 'pikantní začátek' },
      { id: 'hruska', name: 'Hruška', color: '#d9e3a0', hint: 'šťavnaté ovoce' },
    ],
    heart: [
      { id: 'jasmin', name: 'Jasmín', color: '#f6ecc8', hint: 'svůdná bílá květina' },
      { id: 'ruze', name: 'Růže', color: '#e48a9e', hint: 'klasická elegance' },
      { id: 'levandule', name: 'Levandule', color: '#a99ad8', hint: 'bylinkový klid' },
      { id: 'neroli', name: 'Neroli', color: '#f6c98a', hint: 'sluneční květ' },
    ],
    base: [
      { id: 'santal', name: 'Santal', color: '#c9935f', hint: 'krémové dřevo' },
      { id: 'ambra', name: 'Ambra', color: '#c7783a', hint: 'hřejivá pryskyřice' },
      { id: 'vanilka', name: 'Vanilka', color: '#e9c98f', hint: 'sladká hloubka' },
      { id: 'vetiver', name: 'Vetiver', color: '#5f8a6c', hint: 'zemitý kořen' },
    ],
    // Cena za 50 ml podle koncentrace
    prices: { edt: 2990, edp: 3490, extrait: 4290 },
  };

  return { LINES, TYPES, MOODS, PRODUCTS, ATELIER };
})();
