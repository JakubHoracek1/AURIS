/* ==========================================================================
   AURIS — 3D flakony (Three.js)
   Studiové osvětlení se softboxy, sklo s lomem světla, tekutina, kovové víčko a
   etiketa. Načítá se jen jako vylepšení: pokud selže WebGL nebo CDN, zůstanou SVG láhve.
   ========================================================================== */
import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';

const SPECS = {
  velu: {
    glass: { w: 1.85, h: 2.3, d: 1.05, r: 0.5 },
    inset: 0.17,
    bg: ['#5c2638', '#0a0508'],
    room: '#9c8a90',
    label: { bg: '#ffffff', fg: '#3b1520', sub: '#7b5a60', w: 0.84, h: 1.06, border: '#d6a395' },
  },
  kord: {
    glass: { w: 1.55, h: 2.55, d: 0.92, r: 0.09 },
    inset: 0.17,
    bg: ['#22437d', '#050a16'],
    room: '#070b16',
    label: { bg: '#0a0d14', fg: '#f6f5f3', sub: '#b8bdcc', w: 0.8, h: 1.0, border: '#c9cdd9' },
  },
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
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  return t;
}

function shadowTexture(rgb = '0,0,0') {
  const c = document.createElement('canvas');
  c.width = c.height = 256;
  const g = c.getContext('2d');
  const grad = g.createRadialGradient(128, 128, 0, 128, 128, 128);
  grad.addColorStop(0, `rgba(${rgb},.6)`);
  grad.addColorStop(0.45, `rgba(${rgb},.22)`);
  grad.addColorStop(1, `rgba(${rgb},0)`);
  g.fillStyle = grad;
  g.fillRect(0, 0, 256, 256);
  return new THREE.CanvasTexture(c);
}

function labelTexture(line, spec) {
  const L = spec.label;
  const c = document.createElement('canvas');
  c.width = 512; c.height = 640;
  const g = c.getContext('2d');
  g.fillStyle = L.bg;
  g.fillRect(0, 0, 512, 640);
  if (L.border) {
    g.strokeStyle = L.border; g.lineWidth = 3;
    g.strokeRect(22, 22, 468, 596);
    g.lineWidth = 1;
    g.strokeRect(34, 34, 444, 572);
  }
  g.textAlign = 'center';
  g.fillStyle = L.sub;
  g.font = '500 30px Jost, sans-serif';
  g.letterSpacing = '12px';
  g.fillText('AURIS', 262, 170);
  g.fillStyle = L.fg;
  g.font = `400 ${line === 'velu' ? 118 : 104}px "Bodoni Moda", serif`;
  g.letterSpacing = line === 'velu' ? '6px' : '10px';
  g.fillText(line === 'velu' ? 'VÉLU' : 'KORD', 262, 340);
  g.fillStyle = L.sub;
  g.fillRect(226, 392, 60, 2);
  g.font = '400 24px Jost, sans-serif';
  g.letterSpacing = '7px';
  g.fillText('EAU DE PARFUM', 262, 462);
  g.fillText('50 ML', 262, 506);
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  t.anisotropy = 8;
  return t;
}

/* Monogram „A“ na víčku (stříbrná ryba na černém povrchu) */
function monogramTexture() {
  const c = document.createElement('canvas');
  c.width = 256; c.height = 256;
  const g = c.getContext('2d');
  g.textAlign = 'center'; g.textBaseline = 'middle';
  g.fillStyle = '#d9dde8';
  g.font = '400 150px "Bodoni Moda", serif';
  g.strokeStyle = '#d9dde8'; g.lineWidth = 4; g.lineJoin = 'round';
  g.strokeText('A', 128, 118);   // obtáhnutí zesílí vlasové tahy písma
  g.fillText('A', 128, 118);
  g.fillRect(88, 196, 80, 3);
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  t.anisotropy = 8;
  return t;
}

/* Studiové prostředí: tmavý prostor se softboxy — dává na skle dlouhé čisté odlesky */
function studioEnvironment(renderer, spec, line) {
  const env = new THREE.Scene();
  env.add(new THREE.Mesh(new THREE.SphereGeometry(40, 32, 16), new THREE.MeshBasicMaterial({ color: new THREE.Color(spec.room), side: THREE.BackSide })));
  const box = (w, h, pos, power, color = 0xffffff) => {
    const m = new THREE.Mesh(new THREE.PlaneGeometry(w, h), new THREE.MeshBasicMaterial({ color: new THREE.Color(color).multiplyScalar(power), side: THREE.DoubleSide }));
    m.position.set(...pos); m.lookAt(0, 1.6, 0); env.add(m);
  };
  const warm = line === 'velu' ? 0xfff0ee : 0xe9f0ff;
  box(16, 9, [0, 15, 7], 2.4, warm);            // horní softbox
  box(2.2, 18, [-12, 3, 5], 10, 0xffffff);      // levý pás
  box(2.2, 18, [12, 3, 5], 8, warm);            // pravý pás
  box(1.5, 13, [-6.5, 3, 15], 14, 0xffffff);    // úzký přední pás vlevo (diagonální odlesk na přední straně)
  box(1.0, 13, [8, 3, 14], 9, warm);            // úzký přední pás vpravo
  box(9, 7, [0, 5, -15], line === 'velu' ? 2.2 : 3.5, warm); // zadní světlo (obrys)
  box(26, 5, [0, -9, 9], 0.7, warm);            // odraz od podlahy
  const pmrem = new THREE.PMREMGenerator(renderer);
  const tex = pmrem.fromScene(env, 0.015).texture;
  pmrem.dispose();
  return tex;
}

export async function createBottle(canvas, { line = 'velu', liquid = '#e8a1a6', bg = null, bgRadius = 420 } = {}) {
  try { await Promise.all([document.fonts.load('400 40px "Bodoni Moda"'), document.fonts.load('500 20px Jost')]); } catch { /* písmo je jen vylepšení */ }

  const spec = SPECS[line];
  const renderer = new THREE.WebGLRenderer({ canvas, antialias: true, alpha: false, powerPreference: 'high-performance' });
  renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.toneMappingExposure = line === 'kord' ? 1.15 : 1.05;

  const scene = new THREE.Scene();
  scene.background = gradientTexture(bg || spec.bg, bgRadius);
  scene.environment = studioEnvironment(renderer, spec, line);

  /* --- Láhev --- */
  const bottle = new THREE.Group();
  const { w, h, d, r } = spec.glass;

  const glassMat = new THREE.MeshPhysicalMaterial({
    color: line === 'kord' ? 0xdfe6f7 : 0xffffff, metalness: 0, roughness: 0.02, transmission: 1,
    thickness: line === 'kord' ? 0.8 : 0.4, ior: line === 'kord' ? 1.5 : 1.35,
    envMapIntensity: line === 'kord' ? 2.2 : 1.9, specularIntensity: 1,
    attenuationColor: new THREE.Color(line === 'kord' ? '#7d95c9' : '#ffd9d6'), attenuationDistance: line === 'kord' ? 2.2 : 2.6,
  });
  const glass = new THREE.Mesh(new RoundedBoxGeometry(w, h, d, 12, r), glassMat);
  glass.position.y = h / 2;
  bottle.add(glass);

  // Tlusté skleněné dno: typický prvek luxusních flakonů, láme světlo pod tekutinou
  const baseH = 0.2;
  const glassBase = new THREE.Mesh(new RoundedBoxGeometry(w - 0.04, baseH, d - 0.04, 10, Math.max(r - 0.02, 0.05)), glassMat);
  glassBase.position.y = baseH / 2 + 0.01;
  bottle.add(glassBase);

  const ins = spec.inset;
  const liquidMat = new THREE.MeshPhysicalMaterial({
    color: 0xffffff, vertexColors: true, roughness: 0.22, metalness: 0, clearcoat: 0.8, clearcoatRoughness: 0.12, envMapIntensity: 0.65,
    emissive: new THREE.Color(liquid), emissiveIntensity: line === 'kord' ? 0.1 : 0.03,
  });
  const liquidH = h - ins * 2.4;
  const liquidGeo = new RoundedBoxGeometry(w - ins * 2, liquidH, d - ins * 2, 14, Math.max(r - ins, 0.04));
  // Barva tekutiny se plynule mění: dole sytější a tmavší, nahoře světlejší (jako skutečná esence)
  const paintLiquid = (hex) => {
    const base = new THREE.Color(hex);
    const pos = liquidGeo.attributes.position;
    const colors = new Float32Array(pos.count * 3);
    for (let i = 0; i < pos.count; i += 1) {
      const t = (pos.getY(i) + liquidH / 2) / liquidH;          // 0 dole … 1 nahoře
      const k = 0.62 + 0.52 * t;
      colors[i * 3] = Math.min(base.r * k, 1.4); colors[i * 3 + 1] = Math.min(base.g * k, 1.4); colors[i * 3 + 2] = Math.min(base.b * k, 1.4);
    }
    liquidGeo.setAttribute('color', new THREE.BufferAttribute(colors, 3));
    liquidMat.emissive.set(hex);
  };
  paintLiquid(liquid);
  const liquidMesh = new THREE.Mesh(liquidGeo, liquidMat);
  liquidMesh.position.y = ins * 1.4 + liquidH / 2;
  bottle.add(liquidMesh);

  const metal = new THREE.MeshStandardMaterial({ color: line === 'kord' ? 0xdadde6 : 0xcdc6c8, metalness: 1, roughness: 0.28, envMapIntensity: line === 'kord' ? 1.6 : 1.05 });
  const darkMetal = new THREE.MeshStandardMaterial({ color: 0x8c909d, metalness: 1, roughness: 0.35, envMapIntensity: 1.4 });

  // Krček a víčko
  const neckH = 0.26;
  // Prstenec kolem krčku (VÉLU růžové zlato, KORD chrom)
  const ringMat = new THREE.MeshStandardMaterial({ color: line === 'kord' ? 0xe4e9f5 : 0xe9b8a4, metalness: 1, roughness: 0.18, envMapIntensity: 1.8 });
  const collar = new THREE.Mesh(new THREE.TorusGeometry(0.325, 0.03, 20, 96), ringMat);
  collar.rotation.x = Math.PI / 2;
  collar.position.y = h + 0.015;
  bottle.add(collar);
  const neck = new THREE.Mesh(new THREE.CylinderGeometry(0.27, 0.31, neckH, 64), darkMetal);
  neck.position.y = h + neckH / 2 - 0.02;
  bottle.add(neck);

  let capTop;
  if (line === 'velu') {
    const pts = [[0, 0], [0.45, 0], [0.5, 0.05], [0.5, 0.2], [0.485, 0.22], [0.5, 0.24], [0.5, 0.78], [0.46, 0.92], [0.34, 1.0], [0, 1.02]].map(([x, y]) => new THREE.Vector2(x, y));
    const cap = new THREE.Mesh(new THREE.LatheGeometry(pts, 96), metal);
    cap.position.y = h + neckH - 0.02;
    bottle.add(cap);
    capTop = h + neckH + 1.0;
  } else {
    const capH = 1.2;
    const capMat = new THREE.MeshPhysicalMaterial({ color: 0x090b12, roughness: 0.2, metalness: 0.3, clearcoat: 1, clearcoatRoughness: 0.05, envMapIntensity: 1.6 });
    const cap = new THREE.Mesh(new RoundedBoxGeometry(1.02, capH, 0.78, 8, 0.05), capMat);
    cap.position.y = h + neckH + capH / 2 - 0.02;
    bottle.add(cap);
    const ring = new THREE.Mesh(new RoundedBoxGeometry(1.08, 0.13, 0.84, 8, 0.04), metal);
    ring.position.y = h + neckH + 0.065;
    bottle.add(ring);
    const topRing = new THREE.Mesh(new RoundedBoxGeometry(1.06, 0.035, 0.82, 4, 0.015), metal);
    topRing.position.y = h + neckH + capH - 0.2;
    bottle.add(topRing);
    capTop = h + neckH + capH - 0.02;
    // Monogram na přední straně víčka
    const mono = new THREE.Mesh(
      new THREE.PlaneGeometry(0.46, 0.46),
      new THREE.MeshStandardMaterial({ map: monogramTexture(), transparent: true, metalness: 0.9, roughness: 0.3, envMapIntensity: 1.2, emissive: 0x1a2236, emissiveIntensity: 0.6 }),
    );
    mono.position.set(0, h + neckH + capH * 0.5, 0.78 / 2 + 0.003);
    bottle.add(mono);
  }

  // Etiketa na přední straně
  const lbl = spec.label;
  const labelTex = labelTexture(line, spec);
  const label = new THREE.Mesh(
    new THREE.PlaneGeometry(lbl.w, lbl.h),
    new THREE.MeshStandardMaterial({ map: labelTex, roughness: 0.55, metalness: 0, envMapIntensity: 0.4, emissive: 0xffffff, emissiveMap: labelTex, emissiveIntensity: line === 'kord' ? 0.3 : 0.85 }),
  );
  label.position.set(0, h * 0.46, d / 2 + 0.004);
  bottle.add(label);

  scene.add(bottle);

  // Měkký stín pod láhví (u KORD s modrou září)
  const shadow = new THREE.Mesh(
    new THREE.PlaneGeometry(1, 1),
    new THREE.MeshBasicMaterial({ map: shadowTexture('0,0,0'), transparent: true, depthWrite: false }),
  );
  shadow.rotation.x = -Math.PI / 2;
  shadow.position.y = -0.005;
  shadow.scale.set(w * 2.5, d * 3.6, 1);
  scene.add(shadow);

  {
    const glow = new THREE.Mesh(
      new THREE.PlaneGeometry(1, 1),
      new THREE.MeshBasicMaterial({ map: shadowTexture(line === 'kord' ? '70,120,230' : '227,120,150'), transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, opacity: 0.35 }),
    );
    glow.rotation.x = -Math.PI / 2;
    glow.position.y = -0.003;
    glow.scale.set(w * 3.4, d * 4.6, 1);
    scene.add(glow);
  }

  // Druhý, ostřejší kontaktní stín těsně pod láhví
  const contact = new THREE.Mesh(
    new THREE.PlaneGeometry(1, 1),
    new THREE.MeshBasicMaterial({ map: shadowTexture('0,0,0'), transparent: true, depthWrite: false }),
  );
  contact.rotation.x = -Math.PI / 2;
  contact.position.y = -0.003;
  contact.scale.set(w * 1.45, d * 2.1, 1);
  scene.add(contact);

  // Okrajová světla: barevná záře za láhví, která zvýrazní hrany skla
  const rimA = new THREE.PointLight(line === 'kord' ? 0x6f9bff : 0xff9fb4, 22, 14, 2);
  rimA.position.set(-2.6, 2.8, -2.4);
  const rimB = new THREE.PointLight(line === 'kord' ? 0xa8c4ff : 0xffd7c8, 14, 14, 2);
  rimB.position.set(2.6, 1.6, -2.2);
  scene.add(rimA, rimB);

  // Jiskřičky: měkké světelné body, které pomalu stoupají kolem flakonu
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
    map: shadowTexture('255,255,255'), color: line === 'kord' ? 0x9db9ee : 0xffd6d2, size: 0.09, transparent: true, opacity: 0.85,
    depthWrite: false, blending: THREE.AdditiveBlending, sizeAttenuation: true,
  }));
  scene.add(sparks);

  /* --- Kamera --- */
  const H = capTop;
  const camera = new THREE.PerspectiveCamera(24, 1, 0.1, 100);
  const state = { fill: 0.46, centerY: 0.5, yaw: 0, pitch: 0, px: 0, py: 0, spin: 0, intro: 0, auto: true, time: 0 };

  const frame = () => {
    const aspect = canvas.clientWidth / Math.max(canvas.clientHeight, 1);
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
    const cw = canvas.clientWidth; const ch = canvas.clientHeight;
    if (!cw || !ch) return;
    renderer.setSize(cw, ch, false);
    camera.aspect = cw / ch;
    camera.updateProjectionMatrix();
    frame();
  };
  const ro = new ResizeObserver(resize);
  ro.observe(canvas);
  resize();

  /* --- Smyčka --- */
  let raf = 0; let running = false; let last = 0;
  const render = (now) => {
    raf = requestAnimationFrame(render);
    const dt = Math.min((now - last) / 1000, 0.05); last = now;
    state.time += dt;
    state.px += (state.tx - state.px || 0) * Math.min(dt * 4, 1);
    state.py += (state.ty - state.py || 0) * Math.min(dt * 4, 1);
    const idle = state.auto ? Math.sin(state.time * 0.5) * 0.4 : 0;
    bottle.rotation.y = state.spin + idle + (state.px || 0) * 0.6 + (1 - state.intro) * -1.2;
    bottle.rotation.x = (state.py || 0) * 0.08;
    const lift = (1 - state.intro) * 0.7;
    bottle.position.y = lift + (state.auto ? Math.sin(state.time * 0.9) * 0.035 : 0);
    bottle.scale.setScalar(0.9 + state.intro * 0.1);
    shadow.material.opacity = state.intro;
    contact.material.opacity = state.intro;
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
    setSpin(rad) { state.spin = rad; },
    setIntro(v) { state.intro = v; },
    setLiquid(color) { paintLiquid(color); },
    setLayout({ fill, centerY }) { if (fill) state.fill = fill; if (centerY !== undefined) state.centerY = centerY; frame(); },
    start() { if (running) return; running = true; last = performance.now(); raf = requestAnimationFrame(render); },
    stop() { running = false; cancelAnimationFrame(raf); },
    renderOnce() { render(performance.now()); cancelAnimationFrame(raf); },
    dispose() {
      api.stop(); ro.disconnect(); renderer.dispose();
      scene.traverse((o) => { if (o.geometry) o.geometry.dispose(); });
      sparks.material.dispose();
    },
  };
  state.tx = 0; state.ty = 0; state.intro = 0;
  return api;
}
