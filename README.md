# AURIS — parfumerie VÉLU & KORD

Školní maturitní projekt: webový obchod s parfémy dvou kolekcí, **VÉLU** (dámské) a **KORD** (pánské).
Značka, produkty a objednávky jsou fiktivní, žádná objednávka se neodesílá.

## Spuštění

```bash
npm start
```

Web poběží na http://localhost:3000 (statický web, server `serve`).

## Co web umí

- úvodní animace při každém načtení, plynulý scroll (Lenis), animace při scrollu (GSAP + ScrollTrigger)
- 3D flakony (Three.js): hero, připnutá sekce „Anatomie vůně“ a otočný detail produktu
- katalog s filtrem kolekce a nálady, řazením podle ceny, přepínačem velikosti 30/50/100 ml
- hledání (klávesa `/`), oblíbené, košík se slevovým kódem `AURIS10`, vzorek zdarma, dárkové balení
- ukázková pokladna s validací formuláře, odkazy na produkt (`#produkt=noir-cedre`)
- recenze, číselný pás, FAQ, newsletter, tmavé téma, přístupnost (klávesnice, ARIA, klidný režim animací)

## Struktura

| Soubor | Obsah |
| --- | --- |
| `index.html` | struktura stránky, SVG sprite, dialogy |
| `css/style.css` | styly (tokeny, komponenty, téma, animace, responzivita) |
| `js/main.js` | logika obchodu: katalog, košík, pokladna, hledání, oblíbené |
| `js/fx.js` | efekty: GSAP, Lenis, jiskry, 3D scény |
| `js/bottle3d.js` | model 3D flakonu (Three.js) |

Knihovny (GSAP, Lenis, Three.js, písma) se načítají z CDN; bez nich web zůstane funkční s SVG flakony.
