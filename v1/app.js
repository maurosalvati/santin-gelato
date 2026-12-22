(async () => {
// Santin — lógica. Textos en content.json, colores en theme.css.
const $ = (s, r = document) => r.querySelector(s);
const $$ = (s, r = document) => [...r.querySelectorAll(s)];
const get = (o, p) => p.split('.').reduce((a, k) => a?.[k], o);
const MOTION = document.documentElement.classList.contains('motion');
const isMobile = () => innerWidth < 768;
const cssVar = (n) => getComputedStyle(document.documentElement).getPropertyValue('--' + n).trim();

const C = window.__C;

/* ---------- 1. El texto ya viene pre-renderizado por build.mjs ---------- */

/* ---------- 2. Mapa + lojas (acción principal) ---------- */
const mapsUrl = (s) => `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent('Santin Gelato ' + s.address.replace(/\[.*?\]/g, ''))}`;
// La base del mapa (costa, islas, rutas, represas) viene de OpenStreetMap, prerenderizada por build.mjs desde assets/mapa.svg (ver plantillas/gelateria/mapa.py).
// BB tiene que coincidir con mapa.py.
const BB = { lon0: -46.27, lon1: -44.692, lat0: -22.55, lat1: -24.0 };
const proj = (lon, lat) => [((lon - BB.lon0) / (BB.lon1 - BB.lon0)) * 1000, ((lat - BB.lat0) / (BB.lat1 - BB.lat0)) * 1000];

function buildMap() {
  const svg = $('#map'); const NS = 'http://www.w3.org/2000/svg';
  svg.setAttribute('aria-label', C.lojas.mapLabel);
  const el = (tag, attrs, parent = svg) => { const e = document.createElementNS(NS, tag); for (const k in attrs) e.setAttribute(k, attrs[k]); parent.append(e); return e; };
  const [ix, iy] = proj(-45.36, -23.86);
  el('text', { class: 'geo-label', x: ix + 50, y: iy }).textContent = C.lojas.island;
  el('text', { class: 'geo-label', x: 60, y: 975 }).textContent = C.lojas.ocean;

  const cities = {};
  C.lojas.stores.forEach((s) => {
    const [x, y] = proj(s.lon, s.lat);
    const g = el('g', { class: 'pin', 'data-id': s.id, transform: `translate(${x.toFixed(1)},${y.toFixed(1)})` });
    el('circle', { class: 'ring', r: 14 }, g); el('circle', { class: 'dot', r: 11 }, g);
    g.addEventListener('click', () => select(s.id, true));
    // Una etiqueta por ciudad, para no amontonar nombres en Ubatuba y Taubaté.
    if (!cities[s.city] && !s.city.startsWith('[')) { cities[s.city] = 1; el('text', { x: 20, y: 8 }, g).textContent = s.city; }
  });
  return $('#map .coast');
}
const coastPath = buildMap();

function select(id, scroll) {
  const s = C.lojas.stores.find((x) => x.id === id); if (!s) return;
  $$('.store-btn').forEach((b) => b.setAttribute('aria-pressed', String(b.dataset.id === id)));
  $$('#map .pin').forEach((p) => p.classList.toggle('on', p.dataset.id === id));
  $('#sc-name').textContent = s.name; $('#sc-address').textContent = s.address; $('#sc-hours').textContent = s.hours;
  $('#sc-route').href = mapsUrl(s);
  const card = $('#store-card'); card.classList.remove('swap'); void card.offsetWidth; card.classList.add('swap'); // reinicia el fundido
  if (scroll && isMobile()) $('#store-card').scrollIntoView({ behavior: MOTION ? 'smooth' : 'auto', block: 'center' });
}
$('#stores').addEventListener('click', (e) => { const b = e.target.closest('.store-btn'); if (b) select(b.dataset.id); });
select(C.lojas.stores[0].id);

const km = (a, b) => { // haversine
  const R = 6371, r = Math.PI / 180, dLa = (b.lat - a.lat) * r, dLo = (b.lon - a.lon) * r;
  const h = Math.sin(dLa / 2) ** 2 + Math.cos(a.lat * r) * Math.cos(b.lat * r) * Math.sin(dLo / 2) ** 2;
  return 2 * R * Math.asin(Math.sqrt(h));
};
console.assert(Math.round(km({ lat: -23.456, lon: -45.056 }, { lat: -23.622, lon: -45.41 })) === 41, 'haversine Itaguá→Caraguá ≈ 40,5 km');
function nearest(msg, done) {
  if (!navigator.geolocation) { msg.textContent = C.lojas.geoError; return; }
  msg.textContent = C.lojas.geoWorking;
  navigator.geolocation.getCurrentPosition((pos) => {
    const me = { lat: pos.coords.latitude, lon: pos.coords.longitude };
    const best = C.lojas.stores.map((s) => ({ s, d: km(me, s) })).sort((a, b) => a.d - b.d)[0];
    msg.textContent = `${C.lojas.geoNearest} ${best.s.name} · ${Math.round(best.d)} ${C.lojas.geoKm}`;
    done(best.s);
  }, () => (msg.textContent = C.lojas.geoError), { timeout: 10000, maximumAge: 600000 });
}
$('#geo').addEventListener('click', () => nearest($('#geo-msg'), (s) => select(s.id, true)));
$('#geo2').addEventListener('click', () => nearest($('#geo2-msg'), (s) => {
  select(s.id); const r = $('#geo2-route'); r.href = mapsUrl(s); r.hidden = false; r.textContent = `${C.lojas.route}: ${s.name}`;
}));

// FAQ: acordeón, una sola respuesta abierta a la vez. Funciona también en modo estático.
$('.faq-list').addEventListener('click', (e) => {
  const q = e.target.closest('.faq-q'); if (!q) return;
  const open = q.getAttribute('aria-expanded') !== 'true';
  $$('.faq-q').forEach((b) => { const on = open && b === q; b.setAttribute('aria-expanded', String(on)); b.closest('.faq-item').classList.toggle('open', on); });
});
// La altura de la FAQ cambia: avisar a ScrollTrigger para que las escenas de abajo no se corran.
$('.faq-list').addEventListener('transitionend', (e) => { if (e.propertyName === 'grid-template-rows') window.ScrollTrigger?.refresh(); });

// El botón flotante se esconde cuando aparece el crédito final, para no taparlo (también en modo estático).
new IntersectionObserver(([e]) => $('.fab').classList.toggle('end', e.isIntersecting)).observe($('.powered'));

/* ---------- 3. Versión estática (sin WebGL o reduce-motion) ---------- */
if (!MOTION) $$('[data-count]').forEach((b) => (b.textContent = b.dataset.count));
else {

/* ---------- 4. Escena 3D: la casquinha ---------- */
const THREE = window.THREE;
const { RoomEnvironment } = window;

const canvas = $('#gl');
const renderer = new THREE.WebGLRenderer({ canvas, antialias: true, alpha: true, powerPreference: 'high-performance' });
renderer.setPixelRatio(Math.min(devicePixelRatio, 2));
renderer.toneMapping = THREE.ACESFilmicToneMapping;
renderer.outputColorSpace = THREE.SRGBColorSpace;
const scene = new THREE.Scene();
const camera = new THREE.PerspectiveCamera(32, 1, 0.1, 100);
camera.position.set(0, 0.6, 11);
const pmrem = new THREE.PMREMGenerator(renderer);
scene.environment = pmrem.fromScene(new RoomEnvironment(), 0.04).texture;
scene.add(new THREE.HemisphereLight(0xffffff, 0x7a0026, 0.6));
const key = new THREE.DirectionalLight(0xfff1d6, 2.4); key.position.set(3, 5, 5); scene.add(key);
const rim = new THREE.DirectionalLight(0xffa860, 2); rim.position.set(-5, 2, -4); scene.add(rim);

function waffle() {
  const c = document.createElement('canvas'); c.width = c.height = 512; const g = c.getContext('2d');
  g.fillStyle = '#D9994A'; g.fillRect(0, 0, 512, 512);
  for (let i = 0; i < 4000; i++) { g.fillStyle = `rgba(110,50,10,${Math.random() * 0.1})`; g.fillRect(Math.random() * 512, Math.random() * 512, 3, 3); }
  g.strokeStyle = '#8E4E1C'; g.lineWidth = 16;
  for (let i = -512; i < 1024; i += 64) {
    g.beginPath(); g.moveTo(i, 0); g.lineTo(i + 512, 512); g.stroke();
    g.beginPath(); g.moveTo(i, 512); g.lineTo(i + 512, 0); g.stroke();
  }
  const t = new THREE.CanvasTexture(c); t.wrapS = t.wrapT = THREE.RepeatWrapping; t.repeat.set(4, 2); t.colorSpace = THREE.SRGBColorSpace;
  t.anisotropy = 8; return t;
}
const wTex = waffle();
const conePts = [];
for (let i = 0; i <= 20; i++) { const t = i / 20; conePts.push(new THREE.Vector2(0.02 + t * 1.02, -2.9 + t * 2.9)); }
conePts.push(new THREE.Vector2(1.12, 0.05), new THREE.Vector2(1.14, 0.22), new THREE.Vector2(1.0, 0.24));
const cone = new THREE.Mesh(new THREE.LatheGeometry(conePts, 96),
  new THREE.MeshStandardMaterial({ map: wTex, bumpMap: wTex, bumpScale: 3, roughness: 0.78 }));

function scoopGeo(seed) {
  const g = new THREE.SphereGeometry(1, 128, 96); const p = g.attributes.position; const v = new THREE.Vector3();
  for (let i = 0; i < p.count; i++) {
    v.fromBufferAttribute(p, i).normalize();
    let r = 1 + Math.sin(v.x * 5 + seed) * Math.sin(v.y * 6 + seed * 2) * Math.sin(v.z * 4 + seed * 3) * 0.06
      + Math.sin(v.x * 14 + seed) * Math.sin(v.z * 12 - seed) * 0.018;
    const k = THREE.MathUtils.smoothstep(-v.y, 0.1, 0.55); // labio rizado de la bola
    r += k * (0.1 + Math.sin(Math.atan2(v.z, v.x) * 11 + seed) * 0.07);
    v.multiplyScalar(r);
    if (v.y < -0.55) v.y = -0.55 + (v.y + 0.55) * 0.25;
    v.y *= 0.9; p.setXYZ(i, v.x, v.y, v.z);
  }
  g.computeVertexNormals(); return g;
}
const scoopMat = (hex) => new THREE.MeshPhysicalMaterial({ color: hex, roughness: 0.6, clearcoat: 0.2, clearcoatRoughness: 0.5, sheen: 0.35, sheenRoughness: 0.8, sheenColor: 0xffffff });
const BASE = [{ y: 0.55, s: 1 }, { y: 1.62, s: 0.9 }, { y: 2.55, s: 0.78 }];
const START = ['#EBCF98', '#E78FA0', '#5A2A18']; // creme, red velvet, chocolate
const scoops = BASE.map((b, i) => { const m = new THREE.Mesh(scoopGeo(i * 1.7 + 0.4), scoopMat(START[i])); m.userData.target = new THREE.Color(START[i]); return m; });

// Calda de chocolate en espiral sobre la bola de arriba.
const spiral = []; for (let i = 0; i <= 60; i++) { const t = i / 60, a = t * Math.PI * 7, rr = 0.95 * (1 - t) + 0.05; spiral.push(new THREE.Vector3(Math.cos(a) * rr, Math.sqrt(Math.max(0, 1.02 - rr * rr)) * 0.9 + 0.04, Math.sin(a) * rr)); }
const glossy = new THREE.MeshPhysicalMaterial({ color: 0x2e1208, roughness: 0.18, clearcoat: 1, clearcoatRoughness: 0.1 });
const drizzle = new THREE.Group();
drizzle.add(new THREE.Mesh(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(spiral), 400, 0.05, 10), glossy));
[0.4, 2.2, 4.1].forEach((a, i) => { const d = new THREE.Mesh(new THREE.CapsuleGeometry(0.06, 0.35 + i * 0.12, 6, 12), glossy); d.position.set(Math.cos(a) * 0.98, -0.05 - i * 0.06, Math.sin(a) * 0.98); drizzle.add(d); });
scoops[2].add(drizzle);

const cone3d = new THREE.Group(); cone3d.add(cone, ...scoops); scene.add(cone3d);
const puddle = new THREE.Mesh(new THREE.CircleGeometry(1, 64), scoopMat('#F1E2C0')); puddle.rotation.x = -Math.PI / 2; puddle.position.y = -2.9; puddle.scale.setScalar(0.001); cone3d.add(puddle);

// Partículas: azúcar y granulado flotando.
const N = 220, pos = new Float32Array(N * 3), col = new Float32Array(N * 3), pal = ['#F6B400', '#FFF1D6', '#E78FA0', '#F05A1A'].map((c) => new THREE.Color(c));
for (let i = 0; i < N; i++) { pos.set([(Math.random() - 0.5) * 18, (Math.random() - 0.5) * 11, (Math.random() - 0.5) * 6 - 1], i * 3); const c = pal[i % 4]; col.set([c.r, c.g, c.b], i * 3); }
const pg = new THREE.BufferGeometry(); pg.setAttribute('position', new THREE.BufferAttribute(pos, 3)); pg.setAttribute('color', new THREE.BufferAttribute(col, 3));
const dotTex = (() => { const c = document.createElement('canvas'); c.width = c.height = 64; const g = c.getContext('2d'); g.beginPath(); g.arc(32, 32, 28, 0, 7); g.fillStyle = '#fff'; g.fill(); return new THREE.CanvasTexture(c); })();
const sprinkles = new THREE.Points(pg, new THREE.PointsMaterial({ size: 0.09, map: dotTex, vertexColors: true, transparent: true, alphaTest: 0.4, depthWrite: false }));
scene.add(sprinkles);

// Estado que mueve el scroll (GSAP lo interpola; el loop lo lee).
const S = { x: 2.4, y: -0.4, ry: -0.5, scale: 0, spread: 0, melt: 0, alpha: 1, focus: -1 };
const pointer = { x: 0, y: 0, tx: 0, ty: 0 };
addEventListener('pointermove', (e) => { pointer.tx = e.clientX / innerWidth - 0.5; pointer.ty = e.clientY / innerHeight - 0.5; });

function resize() {
  renderer.setSize(innerWidth, innerHeight, false);
  camera.aspect = innerWidth / innerHeight; camera.updateProjectionMatrix();
}
addEventListener('resize', resize); resize();

const clock = new THREE.Clock();
function tick() {
  const dt = Math.min(clock.getDelta(), 0.05), t = clock.elapsedTime;
  pointer.x += (pointer.tx - pointer.x) * 0.06; pointer.y += (pointer.ty - pointer.y) * 0.06;
  canvas.style.opacity = S.alpha;
  if (S.alpha > 0.01) {
    const mob = isMobile();
    cone3d.position.set(mob ? S.x * 0.12 : S.x, S.y + (mob ? 1.1 : 0) + Math.sin(t * 1.3) * 0.08 * (1 - S.melt), 0);
    cone3d.rotation.y = S.ry + t * 0.3 * (1 - S.melt) + pointer.x * 0.5;
    cone3d.rotation.x = 0.1 + pointer.y * 0.25;
    cone3d.rotation.z = Math.sin(t * 0.8) * 0.04;
    cone3d.scale.setScalar(Math.max(0.001, S.scale * (mob ? 0.6 : 0.82)));
    scoops.forEach((m, i) => {
      const b = BASE[i], m2 = S.melt, sp = S.spread;
      const pop = S.focus === i ? 1.12 : 1;
      m.position.set(Math.sin(i * 2.1) * 0.9 * sp, b.y + sp * (i + 0.6) * 0.8 - m2 * (b.y - 0.2) * 0.9, Math.cos(i * 2.1) * 0.4 * sp);
      m.rotation.y = sp * (i - 1) * 0.8;
      const s = b.s * THREE.MathUtils.lerp(m.scale.x / b.s / (1 + m2 * 0.6) || 1, pop, 0.12);
      m.scale.set(s * (1 + m2 * 0.6), s * (1 - m2 * 0.72), s * (1 + m2 * 0.6));
      m.material.color.lerp(m.userData.target, 0.07);
    });
    cone.position.y = -S.melt * 1.4; cone.scale.setScalar(1 - S.melt * 0.4);
    puddle.scale.setScalar(0.001 + S.melt * 3.2); puddle.position.y = -2.9 + S.melt * 0.8;
    puddle.material.color.copy(scoops[0].material.color);
    const p = pg.attributes.position;
    for (let i = 0; i < N; i++) { let y = p.getY(i) + dt * (0.15 + (i % 5) * 0.05); if (y > 5.5) y = -5.5; p.setY(i, y); }
    p.needsUpdate = true; sprinkles.rotation.y = pointer.x * 0.2;
    renderer.render(scene, camera);
  }
  requestAnimationFrame(tick);
}
tick();

function setFlavor(i) {
  const it = C.sabores.items[i]; if (!it) return;
  scoops[2].userData.target.set(it.scoop); drizzle.visible = it.drizzle;
  $('#flavor-name').textContent = it.name;
  gsap.fromTo(scoops[2].position, { z: 0.6 }, { z: 0, duration: 0.6, ease: 'back.out(3)' });
}

/* ---------- 5. Scroll: Lenis + GSAP ---------- */
const { gsap, ScrollTrigger, Lenis } = window;
gsap.registerPlugin(ScrollTrigger);
const lenis = new Lenis({ lerp: 0.09 });
lenis.on('scroll', ScrollTrigger.update);
gsap.ticker.add((t) => lenis.raf(t * 1000)); gsap.ticker.lagSmoothing(0);
$$('a[href^="#"]').forEach((a) => a.addEventListener('click', (e) => {
  const tg = $(a.getAttribute('href')); if (!tg) return; e.preventDefault(); lenis.scrollTo(tg, { offset: 0, duration: 1.6 });
}));

// Loader → entrada del héroe.
const ln = $('#loader-n'), cnt = { v: 0 };
gsap.to(cnt, { v: 100, duration: 1.4, ease: 'power2.inOut', onUpdate: () => (ln.textContent = Math.round(cnt.v)), onComplete: intro });
function intro() {
  $('#loader').classList.add('done');
  gsap.to(S, { scale: 1, ry: 0, duration: 1.8, ease: 'elastic.out(1,0.6)' });
  gsap.from('#hero .line', { yPercent: 110, opacity: 0, rotate: 4, duration: 1.1, stagger: 0.12, ease: 'power4.out' });
  gsap.from('#hero .kicker, #hero .lead, #hero .row', { y: 30, opacity: 0, duration: 0.9, stagger: 0.1, delay: 0.3 });
}

// Fondo y texto cambian por escena.
$$('[data-bg]').forEach((sec) => ScrollTrigger.create({
  trigger: sec, start: 'top 55%', end: 'bottom 55%',
  onToggle: (s) => { if (s.isActive) { document.body.style.setProperty('--bg', cssVar(sec.dataset.bg)); document.body.style.setProperty('--fg', cssVar(sec.dataset.fg)); } },
}));
gsap.to('.progress i', { scaleX: 1, ease: 'none', scrollTrigger: { start: 0, end: 'max', scrub: 0.3 } });
ScrollTrigger.create({ trigger: '#lojas', start: 'top 80%', end: 'max', onToggle: (s) => $('.fab').classList.toggle('off', s.isActive) });

const scrub = (trigger, vars, start = 'top bottom', end = 'top top') =>
  gsap.timeline({ scrollTrigger: { trigger, start, end, scrub: 1.2 } }).to(S, { ...vars, ease: 'power1.inOut' });
scrub('#camadas', { x: 2.7, y: -1.7, ry: Math.PI * 2, spread: 1, scale: 0.85 });
scrub('#feito', { x: 0, spread: 0, scale: 0.5, ry: Math.PI * 3, alpha: 0 }, 'top 70%', 'top 20%');
scrub('#sabores', { x: -3.6, y: -1.2, scale: 0.75, alpha: 1, ry: Math.PI * 4 }, 'top bottom', 'top top');
gsap.timeline({ scrollTrigger: { trigger: '#derrete', start: 'top 60%', end: 'bottom 40%', scrub: 1.2 } })
  .to(S, { x: 0, y: -0.2, scale: 1.05, duration: 0.3 })
  .to(S, { melt: 1, duration: 0.5, ease: 'power2.in' })
  .to(S, { alpha: 0, y: -2, duration: 0.2 });
scrub('#fim', { melt: 0, alpha: 1, x: 3, y: -0.9, scale: 0.8, ry: Math.PI * 6 }, 'top bottom', 'top 20%');

// Camadas: cada paso enciende su bola.
$$('.step').forEach((el, i) => ScrollTrigger.create({
  trigger: el, start: 'top 60%', end: 'bottom 40%',
  onToggle: (s) => { el.classList.toggle('on', s.isActive); if (s.isActive) S.focus = i; else if (S.focus === i) S.focus = -1; },
}));

// Títulos que suben al entrar.
$$('[data-reveal]').forEach((el) => gsap.from(el, { y: 60, opacity: 0, duration: 1, ease: 'power3.out', scrollTrigger: { trigger: el, start: 'top 85%' } }));

// Fotos en parallax + banda de texto que corre con el scroll.
// Parallax dentro de cada marco: la foto se mueve, el mosaico queda alineado.
$$('#collage img').forEach((im) => gsap.fromTo(im, { y: -22 }, { y: 22, ease: 'none', scrollTrigger: { trigger: im.parentNode, start: 'top bottom', end: 'bottom top', scrub: true } }));
gsap.to('#band', { xPercent: -30, ease: 'none', scrollTrigger: { trigger: '#feito', start: 'top bottom', end: 'bottom top', scrub: true } });
gsap.from('#collage figure', { y: 120, opacity: 0, rotate: (i) => [-4, 3, -2][i % 3], duration: 1.1, stagger: 0.08, ease: 'power3.out', scrollTrigger: { trigger: '#collage', start: 'top 80%' } });

// Contadores.
$$('[data-count]').forEach((b) => { const o = { v: 0 }; gsap.to(o, { v: +b.dataset.count, duration: 1.6, ease: 'power2.out', onUpdate: () => (b.textContent = Math.round(o.v)), scrollTrigger: { trigger: b, start: 'top 85%' } }); });

// Marquesina: se inclina con la velocidad del scroll.
const skew = gsap.quickTo('#marquee', 'skewX', { duration: 0.4 });
lenis.on('scroll', ({ velocity }) => skew(gsap.utils.clamp(-12, 12, velocity * -0.4)));

// Sabores: horizontal fijado en escritorio; en móvil, cada tarjeta cambia el sabor al entrar.
let curFlavor = -1;
const pickFlavor = (i) => { if (i !== curFlavor) { curFlavor = i; setFlavor(i); } };
const mm = gsap.matchMedia();
mm.add('(min-width: 768px)', () => {
  const track = $('#track'), n = C.sabores.items.length;
  const dist = () => track.scrollWidth - innerWidth;
  const step = () => track.children[0].offsetWidth + 32;
  // Pausa al inicio y al final: las cards se ven enteras antes de que el carril se mueva.
  gsap.timeline({
    onUpdate: () => { const x = -gsap.getProperty(track, 'x'); pickFlavor(x >= dist() - 4 ? n - 1 : Math.min(n - 1, Math.round(x / step()))); }, // sigue al carril, no al scroll crudo
    scrollTrigger: { trigger: '.sabores-pin', pin: true, refreshPriority: 1, start: 'top top', end: () => '+=' + (dist() + innerHeight * 0.6), scrub: 1, invalidateOnRefresh: true },
  }).to({}, { duration: 0.2 }).to(track, { x: () => -dist(), ease: 'none', duration: 1 }).to({}, { duration: 0.15 });
});
mm.add('(max-width: 767px)', () => {
  $$('.card').forEach((c) => ScrollTrigger.create({ trigger: c, start: 'top 60%', end: 'bottom 40%', onToggle: (s) => s.isActive && pickFlavor(+c.dataset.i) }));
});

// Mapa: la costa se dibuja y los pines caen.
const len = coastPath.getTotalLength();
gsap.fromTo(coastPath, { strokeDasharray: len, strokeDashoffset: len }, { strokeDashoffset: 0, ease: 'none', scrollTrigger: { trigger: '#lojas', start: 'top 80%', end: 'top 10%', scrub: 1 } });
gsap.from('#map .pin', { scale: 0, transformOrigin: 'center', opacity: 0, duration: 0.6, stagger: 0.08, ease: 'back.out(3)', scrollTrigger: { trigger: '#lojas', start: 'top 40%' } });

// Cursor propio.
const cur = $('.cursor');
if (matchMedia('(pointer:fine)').matches) {
  const qx = gsap.quickTo(cur, 'x', { duration: 0.25 }), qy = gsap.quickTo(cur, 'y', { duration: 0.25 });
  addEventListener('pointermove', (e) => { qx(e.clientX); qy(e.clientY); });
  document.addEventListener('pointerover', (e) => cur.classList.toggle('big', !!e.target.closest('a,button,.card,#map .pin')));
}
addEventListener('load', () => ScrollTrigger.refresh());
} // fin modo motion

})();
