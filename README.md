# AURIS — parfumerie VÉLU, KORD & LUMEN

Školní maturitní projekt: webový obchod s parfémy tří kolekcí, **VÉLU** (dámské), **KORD** (pánské) a **LUMEN** (unisex).
Značka, produkty a objednávky jsou fiktivní, žádná objednávka se neodesílá.

## Spuštění

```bash
npm start
```

Web poběží na http://localhost:3000 (statický web, server `serve`).

## Co web umí

- 16 parfémů ve třech kolekcích a třech druzích: Eau de Toilette, Eau de Parfum a Extrait de Parfum
- katalog s filtrem kolekce, nálady (svěží, květinová, dřevitá, hřejivá) a druhu, řazením (cena, název, novinky)
  a přepínačem velikosti 30/50/100 ml
- **Ateliér**: složení vlastního parfému (hlava, srdce, základ, flakon, koncentrace, rytina na skle) se živým náhledem,
  tlačítkem „Překvap mě“ a přidáním do košíku
- detail parfému s 3D flakonem (otáčení tažením), intenzitou, výdrží a doporučenými vůněmi
- poradce vůní (pro koho, nálada, síla) s hlavním doporučením a dvěma alternativami
- realistické 3D flakony: hladina parfému se při otáčení přelévá, stoupají v ní bublinky, otáčení má setrvačnost
- sekce Tři světy: připnutá vodorovná galerie kolekcí s fotkami vyrenderovanými z 3D modelu
- Ateliér s živým 3D náhledem (flakon se při změně složení vypustí a znovu naplní, rytina se razí na štítek)
- úvodní animace, plynulý scroll (Lenis), animace při scrollu (GSAP + ScrollTrigger), 3D flakony (Three.js)
- hledání (klávesa `/`), oblíbené, košík se slevovým kódem `AURIS10`, vzorek zdarma, dárkové balení
- ukázková pokladna s validací formuláře, odkazy na produkt (`#produkt=noir-cedre`)
- recenze, číselný pás, FAQ, newsletter, tmavé téma, přístupnost (klávesnice, ARIA, klidný režim animací)

## Struktura

| Soubor | Obsah |
| --- | --- |
| `index.html` | struktura stránky, SVG sprite (ikony a flakony), dialogy |
| `css/style.css` | styly (tokeny, komponenty, téma, animace, responzivita) |
| `js/catalog.js` | **data**: kolekce, druhy, nálady, parfémy a složky pro Ateliér |
| `js/main.js` | logika obchodu: katalog, filtry, košík, pokladna, hledání, oblíbené, poradce, Ateliér |
| `js/fx.js` | efekty: GSAP, Lenis, jiskry, 3D scény |
| `js/bottle3d.js` | model 3D flakonu (Three.js) pro všechny tři kolekce |

## Jak přidat parfém

Do pole `PRODUCTS` v `js/catalog.js` přidejte jeden objekt, například:

```js
{ id: 'muj-parfem', line: 'velu', type: 'edp', mood: 'kvetinova', name: 'Můj parfém', descriptor: 'Krátký podtitul',
  desc: 'Popis vůně.', top: 'Bergamot, hruška', heart: 'Růže', base: 'Pižmo', price: 2990, liquid: '#e8a1a6', intensity: 3 },
```

- `line`: `velu` | `kord` | `lumen`
- `type`: `edt` | `edp` | `extrait`
- `mood`: `svezi` | `kvetinova` | `dreva` | `hrejiva`
- `price` je cena za 50 ml (30 ml a 100 ml se dopočítají), `intensity` je 1 až 5
- nepovinně `badge: 'Novinka'` a `isNew: true`

Karta, hledání, poradce, nabídka vzorků i detail se vytvoří automaticky.

Knihovny (GSAP, Lenis, Three.js, písma) se načítají z CDN; bez nich web zůstane funkční s SVG flakony.
