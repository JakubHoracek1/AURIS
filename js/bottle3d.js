/* ==========================================================================
   AURIS — 3D flakony (Three.js)
   Fotorealistický flakon pro produktovou fotku:
   - tekutina je průsvitná (láme světlo, barva sílí s hloubkou), nahoře vzduchová mezera
   - sklo = odlesky studiových světel, které na hranách sílí (Fresnel), vnitřní stěna skla
   - tlusté skleněné dno přesně ve tvaru flakonu, lehce tónované barvou kolekce
   - sací trubička rozprašovače, kovový krček s límcem, detailní víčka
   - štítek ve vysokém rozlišení: papír se strukturou a ražba v kovové fólii
   - barevný odlesk světla prošlého parfémem na podložce, měkké stíny
   Načítá se jen jako vylepšení: pokud selže WebGL nebo CDN, zůstanou SVG láhve.

   Pozn. k vykreslování: Three.js láme přes průsvitné (transmission) materiály jen neprůhledné
   objekty a pozadí. Proto je průsvitná jen tekutina a dno; vnější sklo je vrstva odlesků
   (aditivní míchání) a štítek je „transparent“, aby se přes sklo nezobrazoval podruhé.
   ========================================================================== */
import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';

/* Nastavení jednotlivých kolekcí */
const SPECS = {
  velu: {
    name: 'VÉLU', cap: 'round',
    glass: { w: 1.85, h: 2.3, d: 1.05, r: 0.5 },
    wall: 0.075, base: 0.3, fill: 0.86,
    bg: ['#5c2638', '#0a0508'],
    room: '#9c8a90',
    exposure: 1.05, warm: 0xfff0ee, back: 2.4,
    glassEnv: 0.6, glassSpec: 0xffffff, baseTint: '#ffd9d6',
    liquid: { glow: 0.42, atten: 0.55 },
    metal: { color: 0xead9d2, rough: 0.15, aniso: 0, env: 1.0 },
    collar: 0xe9b8a4,
    label: {
      w: 0.78, h: 0.98, paper: '#fbf6f2', ink: '#6e4f55', foil: '#b9796a', foilGlow: '#5e3128',
      paperRough: 0.72, emissive: 0.7, coat: 0, size: 236, spacing: 12,
    },
    rim: [0xff9fb4, 0xffd7c8], glow: '227,120,150', spark: 0xffd6d2,
  },
  kord: {
    name: 'KORD', cap: 'block',
    glass: { w: 1.55, h: 2.55, d: 0.92, r: 0.09 },
    wall: 0.075, base: 0.34, fill: 0.88,
    bg: ['#22437d', '#050a16'],
    room: '#070b16',
    exposure: 1.12, warm: 0xe9f0ff, back: 3.6,
    glassEnv: 0.55, glassSpec: 0xdfe8ff, baseTint: '#8fa6d6',
    liquid: { glow: 0.5, atten: 0.45 },
    metal: { color: 0xdde1ea, rough: 0.22, aniso: 0.75, env: 1.6 },
    collar: 0xe4e9f5,
    label: {
      w: 0.8, h: 1.0, paper: '#0b0d12', ink: '#9aa1b3', foil: '#e2e6ef', foilGlow: '#7c8294',
      paperRough: 0.45, emissive: 0.55, coat: 0.2, size: 208, spacing: 20,
    },
    rim: [0x6f9bff, 0xa8c4ff], glow: '70,120,230', spark: 0x9db9ee,
  },
  // LUMEN (unisex): hranatější flakon, vroubkované zlaté víčko ve tvaru kapsle
  lumen: {
    name: 'LUMEN', cap: 'pill',
    glass: { w: 1.75, h: 2.3, d: 1.2, r: 0.3 },
    wall: 0.075, base: 0.32, fill: 0.86,
    bg: ['#4a3a1a', '#080604'],
    room: '#7a6a50',
    exposure: 1.06, warm: 0xfff3dc, back: 2.8,
    glassEnv: 0.65, glassSpec: 0xfff6e6, baseTint: '#ffe6b8',
    liquid: { glow: 0.45, atten: 0.6 },
    metal: { color: 0xe2bf78, rough: 0.2, aniso: 0.55, env: 1.45 },
    collar: 0xf0d79c,
    label: {
      w: 0.84, h: 1.02, paper: '#f5ecd9', ink: '#6f5a30', foil: '#b88a3e', foilGlow: '#5c4316',
      paperRough: 0.7, emissive: 0.62, coat: 0, size: 184, spacing: 12,
    },
    rim: [0xffc977, 0xffe9c4], glow: '230,170,80', spark: 0xffe2a8,
  },
};

/* ------------------------------------------------------------------------
   Textury
   ------------------------------------------------------------------------ */
const canvasTex = (c, srgb = true) => {
  const t = new THREE.CanvasTexture(c);
  if (srgb) t.colorSpace = THREE.SRGBColorSpace;
  t.anisotropy = 8;
  return t;
};

function gradientTexture([inner, outer], radius = 420) {
  const c = document.createElement('canvas');
  c.width = 512; c.height = 512;
  const g = c.getContext('2d');
  const grad = g.createRadialGradient(256, 360, 10, 256, 330, radius);
  grad.addColorStop(0, inner);
  grad.addColorStop(1, outer);
  g.fillStyle = grad;
  g.fillRect(0, 0, 512, 512);
  return canvasTex(c);
}

function radialTexture(rgb = '0,0,0', stops = [[0, 0.6], [0.45, 0.22], [1, 0]]) {
  const c = document.createElement('canvas');
  c.width = c.height = 256;
  const g = c.getContext('2d');
  const grad = g.createRadialGradient(128, 128, 0, 128, 128, 128);
  stops.forEach(([o, a]) => grad.addColorStop(o, `rgba(${rgb},${a})`));
  g.fillStyle = grad;
  g.fillRect(0, 0, 256, 256);
  return new THREE.CanvasTexture(c);
}

/* Štítek: tři textury se stejnou kresbou
   - map: barvy (papír, inkoust, fólie)
   - orm: zelený kanál = drsnost, modrý = kovovost (fólie je lesklý kov, papír matný)
   - glow: vlastní jas, aby byl štítek čitelný i v tmavé scéně (fólie svítí méně, lesk jí dodá prostředí) */
function labelTextures(spec, typeText = 'EAU DE PARFUM', engraving = '') {
  const L = spec.label;
  const W = 1024; const H = 1280;
  const make = () => { const c = document.createElement('canvas'); c.width = W; c.height = H; return c; };
  const cMap = make(); const cOrm = make(); const cGlow = make();
  const gMap = cMap.getContext('2d'); const gOrm = cOrm.getContext('2d'); const gGlow = cGlow.getContext('2d');

  // Papír se jemnou strukturou (šum + vlákna)
  gMap.fillStyle = L.paper; gMap.fillRect(0, 0, W, H);
  const img = gMap.getImageData(0, 0, W, H); const px = img.data;
  for (let i = 0; i < px.length; i += 4) {
    const n = (Math.random() - 0.5) * 9;
    px[i] += n; px[i + 1] += n; px[i + 2] += n;
  }
  gMap.putImageData(img, 0, 0);
  gMap.globalAlpha = 0.05; gMap.strokeStyle = '#000';
  for (let i = 0; i < 260; i += 1) {
    const x = Math.random() * W; const y = Math.random() * H; const len = 10 + Math.random() * 30; const a = Math.random() * Math.PI;
    gMap.beginPath(); gMap.moveTo(x, y); gMap.lineTo(x + Math.cos(a) * len, y + Math.sin(a) * len); gMap.stroke();
  }
  gMap.globalAlpha = 1;
  gOrm.fillStyle = `rgb(0,${Math.round(L.paperRough * 255)},0)`; gOrm.fillRect(0, 0, W, H);
  gGlow.fillStyle = L.paper; gGlow.fillRect(0, 0, W, H);

  // Kresba do všech tří vrstev najednou
  const layer = (kind, draw) => {
    const sets = kind === 'foil'
      ? [[gMap, L.foil], [gOrm, 'rgb(0,60,255)'], [gGlow, L.foilGlow]]
      : [[gMap, L.ink], [gGlow, L.ink]];
    sets.forEach(([g, color]) => { g.save(); g.fillStyle = color; g.strokeStyle = color; draw(g); g.restore(); });
  };
  // stroke = obtažení: zesílí tenké vlasové tahy Bodoni, které by se na malém štítku ztratily
  const text = (g, str, font, spacing, x, y, stroke = 0) => {
    g.font = font; g.textAlign = 'center'; g.textBaseline = 'alphabetic';
    g.letterSpacing = `${spacing}px`;
    if (stroke) { g.lineWidth = stroke; g.lineJoin = 'round'; g.strokeText(str, x + spacing / 2, y); }
    g.fillText(str, x + spacing / 2, y);   // letterSpacing přidá mezeru i za poslední znak: vycentrujeme
  };
  const cx = W / 2;

  // Dvojitý rámeček ražený fólií
  layer('foil', (g) => { g.lineWidth = 6; g.strokeRect(44, 44, W - 88, H - 88); g.lineWidth = 2; g.strokeRect(68, 68, W - 136, H - 136); });
  // Drobné kosočtverce v rozích vnitřního rámečku
  layer('foil', (g) => {
    [[68, 68], [W - 68, 68], [68, H - 68], [W - 68, H - 68]].forEach(([x, y]) => {
      g.beginPath(); g.moveTo(x, y - 12); g.lineTo(x + 12, y); g.lineTo(x, y + 12); g.lineTo(x - 12, y); g.closePath(); g.fill();
    });
  });
  layer('ink', (g) => text(g, 'AURIS', '500 54px Jost, sans-serif', 26, cx, 330, 1.5));
  layer('foil', (g) => text(g, spec.name, `500 ${L.size}px "Bodoni Moda", serif`, L.spacing, cx, 660, 7));
  layer('foil', (g) => { g.fillRect(cx - 70, 758, 140, 6); });
  layer('ink', (g) => text(g, typeText, '500 44px Jost, sans-serif', typeText.length > 14 ? 9 : 14, cx, 900, 1.5));
  layer('ink', (g) => text(g, '50 ML · 1.7 FL.OZ', '400 34px Jost, sans-serif', 10, cx, 980, 1));
  // Rytina z Ateliéru: kurzíva Bodoni ražená fólií místo nápisu PRAHA
  if (engraving) layer('foil', (g) => text(g, engraving, `italic 400 ${engraving.length > 10 ? 54 : 64}px "Bodoni Moda", serif`, 2, cx, 1136, 2));
  else layer('ink', (g) => text(g, 'PRAHA', '500 28px Jost, sans-serif', 16, cx, 1130, 1));

  return { map: canvasTex(cMap), orm: canvasTex(cOrm, false), glow: canvasTex(cGlow) };
}

/* Monogram „A“ na víčku KORD */
function monogramTexture() {
  const c = document.createElement('canvas');
  c.width = 512; c.height = 512;
  const g = c.getContext('2d');
  g.textAlign = 'center'; g.textBaseline = 'middle';
  g.fillStyle = '#e4e8f1';
  g.font = '400 300px "Bodoni Moda", serif';
  g.strokeStyle = '#e4e8f1'; g.lineWidth = 6; g.lineJoin = 'round';
  g.strokeText('A', 256, 236);   // obtáhnutí zesílí vlasové tahy písma
  g.fillText('A', 256, 236);
  g.fillRect(176, 392, 160, 5);
  return canvasTex(c);
}

/* Svislý přechod pro vlastní jas tekutiny: dole hlubší, nahoře světlejší */
function liquidGlowTexture() {
  const c = document.createElement('canvas');
  c.width = 4; c.height = 256;
  const g = c.getContext('2d');
  const grad = g.createLinearGradient(0, 256, 0, 0);
  grad.addColorStop(0, '#6f6f6f');
  grad.addColorStop(0.55, '#d0d0d0');
  grad.addColorStop(1, '#ffffff');
  g.fillStyle = grad; g.fillRect(0, 0, 4, 256);
  return canvasTex(c);
}

/* Studiové prostředí: tmavý prostor se softboxy — dává na skle dlouhé čisté odlesky */
function studioEnvironment(renderer, spec) {
  const env = new THREE.Scene();
  env.add(new THREE.Mesh(new THREE.SphereGeometry(40, 32, 16), new THREE.MeshBasicMaterial({ color: new THREE.Color(spec.room), side: THREE.BackSide })));
  const box = (w, h, pos, power, color = 0xffffff) => {
    const m = new THREE.Mesh(new THREE.PlaneGeometry(w, h), new THREE.MeshBasicMaterial({ color: new THREE.Color(color).multiplyScalar(power), side: THREE.DoubleSide }));
    m.position.set(...pos); m.lookAt(0, 1.6, 0); env.add(m);
  };
  const { warm } = spec;
  box(16, 9, [0, 15, 7], 2.4, warm);            // horní softbox
  box(2.2, 18, [-12, 3, 5], 6.5, 0xffffff);     // levý pás (dlouhý odlesk na hranách a kovu)
  box(2.2, 18, [12, 3, 5], 5, warm);            // pravý pás
  // Úzké přední pásy: jen jemné. Rovné plochy (sklo, lak) je při natočení zrcadlí celou plochou,
  // silné pásy z nich dělaly bílé „obrazovky“.
  box(1.5, 13, [-6.5, 3, 15], 4, 0xffffff);     // úzký přední pás vlevo
  box(1.0, 13, [8, 3, 14], 3, warm);            // úzký přední pás vpravo
  box(9, 7, [0, 5, -15], spec.back, warm);      // zadní světlo (obrys)
  box(26, 5, [0, -9, 9], 0.7, warm);            // odraz od podlahy
  const pmrem = new THREE.PMREMGenerator(renderer);
  const tex = pmrem.fromScene(env, 0.015).texture;
  pmrem.dispose();
  return tex;
}

/* Lathe profil → geometrie; volitelně se svislými drážkami (vroubkování) v pásmu výšek [y0, y1] */
function latheGeometry(points, segments, flutes = null) {
  const geo = new THREE.LatheGeometry(points.map(([x, y]) => new THREE.Vector2(Math.max(x, 0), y)), segments);
  if (flutes) {
    const pos = geo.attributes.position;
    for (let i = 0; i < pos.count; i += 1) {
      const y = pos.getY(i);
      if (y < flutes.y0 || y > flutes.y1) continue;
      const x = pos.getX(i); const z = pos.getZ(i);
      const a = Math.atan2(z, x);
      // Drážky se k okrajům pásma plynule ztrácejí
      const edge = Math.min((y - flutes.y0) / 0.05, (flutes.y1 - y) / 0.05, 1);
      const k = 1 - flutes.depth * edge * (0.5 - 0.5 * Math.cos(a * flutes.count)) ** 2;
      pos.setX(i, x * k); pos.setZ(i, z * k);
    }
    geo.computeVertexNormals();
  }
  return geo;
}

/* Tvar dna: vnější tvar skla „seříznutý“ ve výšce top (horní část se zploští do roviny) */
function baseGeometry(w, h, d, r, top) {
  const geo = new RoundedBoxGeometry(w, h, d, 16, r);
  geo.translate(0, h / 2, 0);
  const pos = geo.attributes.position; const nor = geo.attributes.normal;
  for (let i = 0; i < pos.count; i += 1) {
    if (pos.getY(i) >= top) { pos.setY(i, top); nor.setXYZ(i, 0, 1, 0); }
  }
  return geo;
}

// size = { w, h }: režim „produktové fotky“ (pevná velikost plátna mimo stránku, bez jisker, snímek přes api.snapshot)
export async function createBottle(canvas, { line = 'velu', liquid = '#e8a1a6', bg = null, bgRadius = 420, size = null } = {}) {
  try {
    await Promise.all(['italic 400 40px "Bodoni Moda"', '400 40px "Bodoni Moda"', '500 40px "Bodoni Moda"', '400 20px Jost', '500 20px Jost'].map((f) => document.fonts.load(f)));
  } catch { /* písmo je jen vylepšení */ }

  const spec = SPECS[line] || SPECS.velu;
  const renderer = new THREE.WebGLRenderer({ canvas, antialias: true, alpha: false, powerPreference: 'high-performance', preserveDrawingBuffer: Boolean(size) });
  renderer.setPixelRatio(size ? 1 : Math.min(window.devicePixelRatio || 1, 2));
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.toneMappingExposure = spec.exposure;

  const scene = new THREE.Scene();
  scene.background = gradientTexture(bg || spec.bg, bgRadius);
  scene.environment = studioEnvironment(renderer, spec);

  const bottle = new THREE.Group();
  const { w, h, d, r } = spec.glass;
  const wall = spec.wall;

  /* --- Sklo: vnější povrch (jen odlesky, na hranách silnější díky Fresnelu) --- */
  const shellGeo = new RoundedBoxGeometry(w, h, d, 16, r);
  const glassMat = new THREE.MeshPhysicalMaterial({
    // Odrazivost skla (~4 % kolmo, k hranám roste) – silnější hodnoty dělaly z hran svítící obrys
    color: 0x000000, metalness: 0, roughness: 0.045, specularIntensity: 1, specularColor: new THREE.Color(spec.glassSpec),
    envMapIntensity: spec.glassEnv,
    transparent: true, blending: THREE.AdditiveBlending, depthWrite: false,
  });
  const glass = new THREE.Mesh(shellGeo, glassMat);
  glass.position.y = h / 2;
  glass.renderOrder = 2;
  bottle.add(glass);

  // Vnitřní stěna skla (vidět hlavně ve vzduchové mezeře nad hladinou a přes boky)
  const cavityW = w - wall * 2; const cavityD = d - wall * 2; const cavityR = Math.max(r - wall, 0.04);
  const cavityH = h - spec.base - wall;
  const inner = new THREE.Mesh(
    new RoundedBoxGeometry(cavityW, cavityH, cavityD, 12, cavityR),
    new THREE.MeshPhysicalMaterial({
      color: 0x000000, roughness: 0.14, specularIntensity: 1, envMapIntensity: spec.glassEnv * 0.28,
      transparent: true, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.BackSide,
    }),
  );
  inner.position.y = spec.base + cavityH / 2;
  inner.renderOrder = 1;
  bottle.add(inner);

  /* --- Tlusté skleněné dno: průsvitné, láme pozadí, lehce tónované --- */
  const baseMesh = new THREE.Mesh(
    baseGeometry(w - 0.004, h, d - 0.004, r, spec.base - 0.004),
    new THREE.MeshPhysicalMaterial({
      color: 0xffffff, roughness: 0.02, metalness: 0, transmission: 1, ior: 1.5, thickness: spec.base * 2.2,
      // Zploštělý vršek dna je schovaný pod tekutinou; s plnými odlesky by svítil jako deska
      attenuationColor: new THREE.Color(spec.baseTint), attenuationDistance: 1.4, specularIntensity: 0.4, envMapIntensity: 0.3,
    }),
  );
  bottle.add(baseMesh);

  /* --- Tekutina: průsvitná, barva sílí s hloubkou, vlastní jas dole slabší --- */
  const liquidH = cavityH * spec.fill;
  const liquidGeo = new RoundedBoxGeometry(cavityW - 0.006, liquidH, cavityD - 0.006, 14, Math.max(cavityR - 0.003, 0.04));
  const liquidMat = new THREE.MeshPhysicalMaterial({
    color: 0xffffff, roughness: 0.03, metalness: 0, transmission: 1, ior: 1.36, thickness: cavityD,
    attenuationColor: new THREE.Color(liquid), attenuationDistance: spec.liquid.atten,
    // Nízká odrazivost: rovné stěny tekutiny jinak zrcadlí jasné studiové pásy a celé zbělají
    specularIntensity: 0.6, envMapIntensity: 0.3,
    emissive: new THREE.Color(liquid), emissiveIntensity: spec.liquid.glow, emissiveMap: liquidGlowTexture(),
  });
  // Hladina se přelévá: vrchní vrcholy se naklánějí podle setrvačnosti a vlní se.
  // Vrchní pás se posouvá ve shaderu, tvar flakonu zůstává.
  const slosh = {
    uTilt: { value: new THREE.Vector2() }, uWave: { value: 0 }, uTime: { value: 0 },
    uTop: { value: liquidH / 2 }, uBand: { value: Math.max(cavityR, 0.08) + 0.06 },
  };
  liquidMat.onBeforeCompile = (sh) => {
    Object.assign(sh.uniforms, slosh);
    sh.vertexShader = `uniform vec2 uTilt; uniform float uWave; uniform float uTime; uniform float uTop; uniform float uBand;\n${sh.vertexShader}`
      .replace('#include <begin_vertex>', `#include <begin_vertex>
        float sk = smoothstep(uTop - uBand, uTop, position.y);
        float ripple = sin(position.x * 6.0 + uTime * 3.4) * cos(position.z * 5.0 - uTime * 2.6) * uWave;
        transformed.y += sk * (position.x * uTilt.x + position.z * uTilt.y + ripple);`);
  };
  liquidMat.customProgramCacheKey = () => 'auris-liquid';
  const liquidMesh = new THREE.Mesh(liquidGeo, liquidMat);
  liquidMesh.position.y = spec.base + liquidH / 2;
  bottle.add(liquidMesh);
  // Výška hladiny 0–1 (Ateliér ji při změně složení vypustí a znovu naplní)
  const applyLevel = (lv) => {
    const k = Math.max(lv, 0.02);
    liquidMesh.scale.y = k;
    liquidMesh.position.y = spec.base + (liquidH * k) / 2;
    slosh.uTop.value = liquidH / 2;
  };

  /* --- Sací trubička rozprašovače (neprůhledná, takže ji tekutina lomí) --- */
  const tubeLen = h - spec.base - 0.06;
  const tube = new THREE.Mesh(
    new THREE.CylinderGeometry(0.013, 0.013, tubeLen, 20, 1, true),
    new THREE.MeshStandardMaterial({ color: 0xc9d0d6, roughness: 0.3, metalness: 0, envMapIntensity: 0.6 }),
  );
  tube.position.set(0, spec.base + 0.06 + tubeLen / 2, -cavityD * 0.12);
  bottle.add(tube);

  /* --- Bublinky: drobné perličky stoupají tekutinou (tekutina je láme, takže se třpytí) --- */
  const BUBBLES = size ? 0 : 34;
  const bubbleMesh = new THREE.InstancedMesh(
    new THREE.SphereGeometry(1, 12, 8),
    new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.05, metalness: 0, emissive: 0xffffff, emissiveIntensity: 0.55, envMapIntensity: 2 }),
    Math.max(BUBBLES, 1),
  );
  bubbleMesh.count = BUBBLES;
  const bubbles = Array.from({ length: BUBBLES }, () => ({
    x: (Math.random() - 0.5) * (cavityW - 0.22), z: (Math.random() - 0.5) * (cavityD - 0.18),
    y: Math.random(), r: 0.006 + Math.random() ** 2 * 0.018, v: 0.05 + Math.random() * 0.12, ph: Math.random() * 6.28,
  }));
  const bubbleM = new THREE.Matrix4();
  bottle.add(bubbleMesh);

  /* --- Kovy --- */
  const metal = new THREE.MeshPhysicalMaterial({
    color: spec.metal.color, metalness: 1, roughness: spec.metal.rough, envMapIntensity: spec.metal.env,
    anisotropy: spec.metal.aniso, anisotropyRotation: Math.PI / 2,
  });
  const collarMat = new THREE.MeshPhysicalMaterial({ color: spec.collar, metalness: 1, roughness: 0.12, envMapIntensity: 1.8 });

  // Krček: skleněné hrdlo + kovový límec (crimp) s jemnými hranami
  const neckH = 0.28;
  const glassNeck = new THREE.Mesh(new THREE.CylinderGeometry(0.2, 0.24, 0.08, 48), glassMat);
  glassNeck.position.y = h + 0.03;
  glassNeck.renderOrder = 2;
  bottle.add(glassNeck);
  const collar = new THREE.Mesh(new THREE.TorusGeometry(0.3, 0.026, 24, 128), collarMat);
  collar.rotation.x = Math.PI / 2;
  collar.position.y = h + 0.03;
  bottle.add(collar);
  const ferrule = new THREE.Mesh(
    latheGeometry([[0.18, 0], [0.28, 0], [0.295, 0.015], [0.295, neckH - 0.06], [0.285, neckH - 0.035], [0.26, neckH - 0.02], [0.26, neckH], [0.18, neckH]], 96),
    metal,
  );
  ferrule.position.y = h + 0.02;
  bottle.add(ferrule);

  /* --- Víčka --- */
  const capBase = h + 0.02 + neckH - 0.01;
  let capTop;
  if (spec.cap === 'round') {
    // VÉLU: leštěný kulatý uzávěr se dvěma rytými linkami a zaobleným vrškem
    const pts = [[0, 0], [0.44, 0], [0.49, 0.03], [0.5, 0.08], [0.5, 0.18], [0.484, 0.195], [0.484, 0.215], [0.5, 0.23],
      [0.5, 0.74], [0.484, 0.755], [0.484, 0.775], [0.5, 0.79], [0.495, 0.86], [0.47, 0.93], [0.42, 0.98], [0.33, 1.01], [0, 1.02]];
    const cap = new THREE.Mesh(latheGeometry(pts, 160), metal);
    cap.position.y = capBase;
    bottle.add(cap);
    capTop = capBase + 1.02;
  } else if (spec.cap === 'pill') {
    // LUMEN: kapsle z kartáčovaného zlata s jemným svislým vroubkováním
    const capH = 1.0; const capR = 0.42;
    const pts = [[0, 0], [capR - 0.035, 0], [capR, 0.035], [capR, 0.09], [capR - 0.012, 0.1], [capR - 0.012, 0.115], [capR, 0.125]];
    for (let i = 0; i <= 18; i += 1) {
      const a = (i / 18) * (Math.PI / 2);
      pts.push([capR * Math.cos(a), capH - capR + capR * Math.sin(a)]);
    }
    const cap = new THREE.Mesh(latheGeometry(pts, 288, { y0: 0.14, y1: capH - capR, count: 48, depth: 0.035 }), metal);
    cap.position.y = capBase;
    bottle.add(cap);
    capTop = capBase + capH;
  } else {
    // KORD: hranatý černý lakovaný blok, chromové pásky a monogram
    const capH = 1.18;
    const capMat = new THREE.MeshPhysicalMaterial({ color: 0x07080d, roughness: 0.2, metalness: 0.15, clearcoat: 0.7, clearcoatRoughness: 0.06, envMapIntensity: 1.0 });
    const cap = new THREE.Mesh(new RoundedBoxGeometry(1.0, capH, 0.76, 10, 0.045), capMat);
    cap.position.y = capBase + 0.13 + capH / 2;
    bottle.add(cap);
    const ring = new THREE.Mesh(new RoundedBoxGeometry(1.06, 0.13, 0.82, 8, 0.035), metal);
    ring.position.y = capBase + 0.065;
    bottle.add(ring);
    const topRing = new THREE.Mesh(new RoundedBoxGeometry(1.02, 0.03, 0.78, 4, 0.012), metal);
    topRing.position.y = capBase + 0.13 + capH - 0.2;
    bottle.add(topRing);
    capTop = capBase + 0.13 + capH;
    const mono = new THREE.Mesh(
      new THREE.PlaneGeometry(0.44, 0.44),
      new THREE.MeshPhysicalMaterial({ map: monogramTexture(), transparent: true, metalness: 0.95, roughness: 0.22, envMapIntensity: 1.4, emissive: 0x9aa6c4, emissiveIntensity: 0.35 }),
    );
    mono.position.set(0, capBase + 0.13 + capH * 0.47, 0.76 / 2 + 0.002);
    mono.renderOrder = 3;
    bottle.add(mono);
  }

  /* --- Štítek: papír + kovová fólie, sedí na přední ploše skla --- */
  const L = spec.label;
  let tex = labelTextures(spec);
  let labelType = 'EAU DE PARFUM';
  let labelEngraving = '';
  const labelMat = new THREE.MeshPhysicalMaterial({
    map: tex.map, roughnessMap: tex.orm, metalnessMap: tex.orm, roughness: 1, metalness: 1,
    emissive: 0xffffff, emissiveMap: tex.glow, emissiveIntensity: L.emissive,
    clearcoat: L.coat, clearcoatRoughness: 0.08, envMapIntensity: 1.25,
    // transparent: štítek se nekreslí do obrazu, který lámou průsvitné části (jinak by byl vidět dvakrát)
    transparent: true, depthWrite: true, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2,
  });
  const label = new THREE.Mesh(new THREE.PlaneGeometry(L.w, L.h), labelMat);
  label.position.set(0, h * 0.47, d / 2 + 0.0015);
  label.renderOrder = 3;
  bottle.add(label);
  // Rub štítku: neprůhledný, otočený dovnitř. Při pohledu zezadu je vidět skrz tekutinu (jako u skutečného flakonu)
  const labelBack = new THREE.Mesh(
    new THREE.PlaneGeometry(L.w, L.h),
    new THREE.MeshStandardMaterial({ color: new THREE.Color(L.paper).multiplyScalar(0.85), roughness: 0.9, emissive: new THREE.Color(L.paper), emissiveIntensity: 0.25 }),
  );
  labelBack.rotation.y = Math.PI;
  labelBack.position.set(0, h * 0.47, d / 2 - 0.002);
  bottle.add(labelBack);

  scene.add(bottle);

  /* --- Podložka: stíny, záře a barevný odlesk světla prošlého parfémem --- */
  const floorPlane = (texture, sx, sz, opts = {}) => {
    const m = new THREE.Mesh(new THREE.PlaneGeometry(1, 1), new THREE.MeshBasicMaterial({ map: texture, transparent: true, depthWrite: false, ...opts }));
    m.rotation.x = -Math.PI / 2;
    m.scale.set(sx, sz, 1);
    scene.add(m);
    return m;
  };
  const shadow = floorPlane(radialTexture('0,0,0'), w * 2.5, d * 3.6);
  shadow.position.y = -0.005;
  const glow = floorPlane(radialTexture(spec.glow), w * 3.4, d * 4.6, { blending: THREE.AdditiveBlending, opacity: 0.32 });
  glow.position.y = -0.004;
  const contact = floorPlane(radialTexture('0,0,0', [[0, 0.85], [0.5, 0.35], [1, 0]]), w * 1.3, d * 1.9);
  contact.position.y = -0.003;
  const caustic = floorPlane(radialTexture('255,255,255', [[0, 0.9], [0.35, 0.45], [1, 0]]), w * 1.5, d * 2.4, {
    blending: THREE.AdditiveBlending, opacity: 0.55, color: new THREE.Color(liquid),
  });
  // Odlesk leží za flakonem (hlavní světlo svítí zepředu shora) a otáčí se spolu s ním
  const causticPivot = new THREE.Group();
  scene.remove(caustic);
  causticPivot.add(caustic);
  scene.add(causticPivot);
  caustic.position.set(w * 0.15, -0.002, -d * 0.95);

  /* --- Okrajová světla: barevná záře za láhví, která zvýrazní hrany skla --- */
  const rimA = new THREE.PointLight(spec.rim[0], 22, 14, 2);
  rimA.position.set(-2.6, 2.8, -2.4);
  const rimB = new THREE.PointLight(spec.rim[1], 14, 14, 2);
  rimB.position.set(2.6, 1.6, -2.2);
  const key = new THREE.DirectionalLight(0xffffff, 0.6);
  key.position.set(-2, 5, 4);
  scene.add(rimA, rimB, key);

  /* --- Jiskřičky: měkké světelné body, které pomalu stoupají kolem flakonu --- */
  const SPARKS = 70;
  const sparkPos = new Float32Array(SPARKS * 3);
  const sparkSpeed = new Float32Array(SPARKS);
  const sparkSpan = capTop + 0.6;
  for (let i = 0; i < SPARKS; i += 1) {
    sparkPos[i * 3] = (Math.random() - 0.5) * w * 3.2;
    sparkPos[i * 3 + 1] = Math.random() * sparkSpan;
    sparkPos[i * 3 + 2] = (Math.random() - 0.5) * d * 3.5;
    sparkSpeed[i] = 0.05 + Math.random() * 0.14;
  }
  const sparkGeo = new THREE.BufferGeometry();
  sparkGeo.setAttribute('position', new THREE.BufferAttribute(sparkPos, 3));
  const sparks = new THREE.Points(sparkGeo, new THREE.PointsMaterial({
    map: radialTexture('255,255,255'), color: spec.spark, size: 0.09, transparent: true, opacity: 0.85,
    depthWrite: false, blending: THREE.AdditiveBlending, sizeAttenuation: true,
  }));
  sparks.renderOrder = 4;
  sparks.visible = !size;
  scene.add(sparks);

  /* --- Kamera --- */
  const H = capTop;
  const camera = new THREE.PerspectiveCamera(24, 1, 0.1, 100);
  const state = { fill: 0.46, centerY: 0.5, px: 0, py: 0, tx: 0, ty: 0, spin: 0, spinT: 0, intro: 0, auto: true, time: 0, level: 1 };
  // Pružina hladiny: náklon (x, z), rychlost a vlnky
  const wob = { x: 0, z: 0, vx: 0, vz: 0, wave: 0, prevRot: null };

  const viewW = () => (size ? size.w : canvas.clientWidth);
  const viewH = () => (size ? size.h : canvas.clientHeight);
  const frame = () => {
    const aspect = viewW() / Math.max(viewH(), 1);
    const tan = Math.tan(THREE.MathUtils.degToRad(camera.fov / 2));
    let visibleH = H / state.fill;
    const needW = w * 2.1;
    if (visibleH * aspect < needW) visibleH = needW / aspect;
    const dist = visibleH / 2 / tan;
    const targetY = H / 2 + (state.centerY - 0.5) * visibleH;
    camera.position.set(0, targetY + 0.55, dist);
    camera.lookAt(0, targetY, 0);
  };

  const resize = () => {
    const cw = viewW(); const ch = viewH();
    if (!cw || !ch) return;
    renderer.setSize(cw, ch, false);
    camera.aspect = cw / ch;
    camera.updateProjectionMatrix();
    frame();
  };
  const ro = new ResizeObserver(resize);
  if (!size) ro.observe(canvas);
  resize();

  /* --- Smyčka --- */
  let raf = 0; let running = false; let last = 0;
  const render = (now) => {
    raf = requestAnimationFrame(render);
    const dt = Math.min((now - last) / 1000, 0.05); last = now;
    state.time += dt;
    state.px += (state.tx - state.px) * Math.min(dt * 4, 1);
    state.py += (state.ty - state.py) * Math.min(dt * 4, 1);
    // Otáčení se setrvačností: spin dobíhá k cíli (scroll, tažení) místo skoku
    state.spin += (state.spinT - state.spin) * Math.min(dt * 7, 1);
    const idle = state.auto ? Math.sin(state.time * 0.5) * 0.4 : 0;
    bottle.rotation.y = state.spin + idle + state.px * 0.6 + (1 - state.intro) * -1.2;
    bottle.rotation.x = state.py * 0.08;
    const lift = (1 - state.intro) * 0.7;
    bottle.position.y = lift + (state.auto ? Math.sin(state.time * 0.9) * 0.035 : 0);
    bottle.scale.setScalar(0.9 + state.intro * 0.1);

    // Přelévání: rychlost otáčení vychýlí hladinu, pružina ji rozhoupe a utlumí
    if (dt > 0) {
      const rot = bottle.rotation.y;
      const omega = wob.prevRot === null ? 0 : (rot - wob.prevRot) / dt;
      wob.prevRot = rot;
      const targetX = THREE.MathUtils.clamp(-omega * 0.05, -0.2, 0.2);
      const targetZ = Math.tan(bottle.rotation.x);       // hladina zůstává vodorovná i při náklonu
      wob.vx += (-(wob.x - targetX) * 60 - wob.vx * 4.2) * dt;
      wob.vz += (-(wob.z - targetZ) * 60 - wob.vz * 4.2) * dt;
      wob.x += wob.vx * dt; wob.z += wob.vz * dt;
      wob.wave += (Math.min(Math.abs(omega) * 0.012 + Math.hypot(wob.vx, wob.vz) * 0.02, 0.03) - wob.wave) * Math.min(dt * 3, 1);
      slosh.uTilt.value.set(wob.x, wob.z);
      slosh.uWave.value = wob.wave + 0.0025;
      slosh.uTime.value = state.time;
    }
    applyLevel(state.level);

    // Bublinky stoupají jen pod hladinou
    if (BUBBLES) {
      const top = liquidH * Math.max(state.level, 0.02);
      bubbles.forEach((b, i) => {
        b.y += (b.v * dt) / Math.max(top, 0.1);
        if (b.y > 0.97) { b.y = 0; b.x = (Math.random() - 0.5) * (cavityW - 0.22); }
        const wx = b.x + Math.sin(state.time * 2.2 + b.ph) * 0.012;
        const s = b.r * Math.min(1, b.y * 8) * Math.min(1, state.level * 3);
        bubbleM.makeScale(s, s, s).setPosition(wx, spec.base + 0.03 + b.y * (top - 0.06), b.z);
        bubbleMesh.setMatrixAt(i, bubbleM);
      });
      bubbleMesh.instanceMatrix.needsUpdate = true;
    }
    // Odlesk prošlého světla se otáčí s flakonem a slábne, když se flakon zvedne
    const near = Math.max(0, 1 - bottle.position.y * 2.2);
    causticPivot.rotation.y = bottle.rotation.y;
    caustic.material.opacity = 0.55 * state.intro * near;
    shadow.material.opacity = state.intro;
    contact.material.opacity = state.intro * near;
    // Jiskry stoupají a po opuštění scény se objeví dole
    for (let i = 0; i < SPARKS; i += 1) {
      sparkPos[i * 3 + 1] += sparkSpeed[i] * dt;
      if (sparkPos[i * 3 + 1] > sparkSpan) sparkPos[i * 3 + 1] = 0;
    }
    sparkGeo.attributes.position.needsUpdate = true;
    sparks.material.opacity = 0.85 * state.intro;
    renderer.render(scene, camera);
  };

  const api = {
    state,
    group: bottle,
    setPointer(x, y) { state.tx = x; state.ty = y; },
    setSpin(rad) { state.spinT = rad; },
    // Šplouchnutí: krátce rozhoupe hladinu (Ateliér, přidání do košíku)
    splash(strength = 1) { wob.vx += (Math.random() < 0.5 ? -1 : 1) * 1.6 * strength; wob.vz += 1.1 * strength; wob.wave = 0.03 * strength; },
    setLevel(v) { state.level = v; },
    setIntro(v) { state.intro = v; },
    setLiquid(color) {
      liquidMat.attenuationColor.set(color);
      liquidMat.emissive.set(color);
      caustic.material.color.set(color);
    },
    // Druh parfému na štítku (EAU DE TOILETTE / EAU DE PARFUM / EXTRAIT DE PARFUM)
    setLabelType(text, engraving = labelEngraving) {
      if (!text) text = labelType;
      if (text === labelType && engraving === labelEngraving) return;
      labelType = text; labelEngraving = engraving;
      const old = tex;
      tex = labelTextures(spec, text, engraving);
      Object.assign(labelMat, { map: tex.map, roughnessMap: tex.orm, metalnessMap: tex.orm, emissiveMap: tex.glow });
      labelMat.needsUpdate = true;
      Object.values(old).forEach((t) => t.dispose());
    },
    // Jeden snímek ve zvolené póze → Blob (PNG/WebP) pro produktovou fotku
    snapshot({ spin = 0, type = 'image/webp', quality = 0.92 } = {}) {
      Object.assign(state, { auto: false, intro: 1, spin, spinT: spin, tx: 0, ty: 0, px: 0, py: 0, level: 1 });
      Object.assign(wob, { x: 0, z: 0, vx: 0, vz: 0, wave: 0, prevRot: null });
      last = performance.now();
      render(last);
      cancelAnimationFrame(raf);
      return new Promise((resolve) => canvas.toBlob(resolve, type, quality));
    },
    setLayout({ fill, centerY }) { if (fill) state.fill = fill; if (centerY !== undefined) state.centerY = centerY; frame(); },
    start() { if (running) return; running = true; last = performance.now(); raf = requestAnimationFrame(render); },
    stop() { running = false; cancelAnimationFrame(raf); },
    renderOnce() { render(performance.now()); cancelAnimationFrame(raf); },
    dispose() {
      api.stop(); ro.disconnect();
      scene.traverse((o) => {
        if (o.geometry) o.geometry.dispose();
        if (o.material) [].concat(o.material).forEach((m) => { Object.values(m).forEach((v) => { if (v && v.isTexture) v.dispose(); }); m.dispose(); });
      });
      renderer.dispose();
      if (size) renderer.forceContextLoss();   // pomocné plátno pro fotky uvolní WebGL kontext hned
    },
  };
  return api;
}
