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

/* ---------- 3. Versión estática (prefers-reduced-motion): todo visible, sin movimiento ---------- */
if (!MOTION) $$('[data-count]').forEach((b) => (b.textContent = b.dataset.count));
else {

/* ---------- 4. Sistema de movimiento B ----------
   2 curvas: entradas expo.out (≈ cubic-bezier(.16,1,.3,1)), escenas power3.inOut.
   Revelados 0,9–1,1 s, escalonado 0,07 s. Solo transform y opacity. */
const { gsap, ScrollTrigger, Lenis } = window;
gsap.registerPlugin(ScrollTrigger);
const M = { in: 'expo.out', scene: 'power3.inOut', dur: 1, stagger: 0.07 };
const LITE = matchMedia('(max-width: 767px)').matches; // celular: menos parallax, sin cursor ni imán, mitad de cuadros
const k = LITE ? 0.5 : 1;

const lenis = new Lenis({ lerp: LITE ? 0.14 : 0.09 });
lenis.on('scroll', ScrollTrigger.update);
gsap.ticker.add((t) => lenis.raf(t * 1000)); gsap.ticker.lagSmoothing(0);
$$('a[href^="#"]').forEach((a) => a.addEventListener('click', (e) => {
  const tg = $(a.getAttribute('href')); if (!tg) return; e.preventDefault(); lenis.scrollTo(tg, { duration: 1.4 });
}));

// Texto por palabras con máscara: cada palabra sube desde detrás de su propio recorte.
function split(el) {
  const walk = (node) => [...node.childNodes].forEach((n) => {
    if (n.nodeType === 3) {
      const frag = document.createDocumentFragment();
      n.textContent.split(/(\s+)/).forEach((t) => {
        if (!t) return;
        if (/^\s+$/.test(t)) { frag.append(t); return; }
        const w = document.createElement('span'); w.className = 'w';
        const i = document.createElement('span'); i.textContent = t; w.append(i); frag.append(w);
      });
      n.replaceWith(frag);
    } else if (n.nodeType === 1) walk(n);
  });
  walk(el); el.setAttribute('aria-label', el.textContent.replace(/\s+/g, ' ').trim());
  $$('.w', el).forEach((w) => w.setAttribute('aria-hidden', 'true'));
  return $$('.w>span', el);
}
const words = new Map($$('[data-split]').map((el) => [el, split(el)]));
const revealWords = (el, vars = {}) => gsap.from(words.get(el), { yPercent: 120, duration: M.dur, stagger: M.stagger, ease: M.in, ...vars });

// Máscara de imagen: el marco sube y la foto baja en sentido contrario (sin clip-path, solo transform).
const revealMask = (fig, vars = {}) => {
  const m = $('.mask', fig) || fig, img = $('img', fig);
  const tl = gsap.timeline(vars);
  tl.from(m, { yPercent: 100, duration: 1.1, ease: M.in }, 0).from(img, { yPercent: -100, scale: 1.3, duration: 1.1, ease: M.in }, 0);
  return tl;
};

// Intro breve → entrada del héroe.
const ln = $('#loader-n'), cnt = { v: 0 };
gsap.to(cnt, { v: 100, duration: 0.9, ease: 'power2.inOut', onUpdate: () => (ln.textContent = Math.round(cnt.v)), onComplete: intro });
function intro() {
  $('#loader').classList.add('done');
  revealWords($('#hero h1'), { delay: 0.1 });
  gsap.from('#hero .kicker, #hero .lead, #hero .row', { opacity: 0, x: -24, duration: 0.9, stagger: M.stagger, ease: M.in, delay: 0.35 });
  $$('.hm').forEach((f, i) => revealMask(f, { delay: 0.15 + i * 0.12 }));
}

// Héroe: capas en parallax con el scroll y con el puntero (solo escritorio).
$$('.hm').forEach((f) => {
  const d = +f.dataset.depth;
  gsap.to(f, { yPercent: -18 * d * k, ease: 'none', scrollTrigger: { trigger: '#hero', start: 'top top', end: 'bottom top', scrub: true } });
  gsap.fromTo($('img', f), { scale: 1.15 }, { scale: 1, ease: 'none', scrollTrigger: { trigger: '#hero', start: 'top top', end: 'bottom top', scrub: true } }); // zoom suave
  if (!LITE) {
    const qx = gsap.quickTo($('.mask', f), 'x', { duration: 0.8, ease: 'power3.out' }), qy = gsap.quickTo($('.mask', f), 'y', { duration: 0.8, ease: 'power3.out' });
    addEventListener('pointermove', (e) => { qx((e.clientX / innerWidth - 0.5) * -26 * d); qy((e.clientY / innerHeight - 0.5) * -18 * d); });
  }
});

// Fondo y texto cambian por escena (creme ↔ areia).
$$('[data-bg]').forEach((sec) => ScrollTrigger.create({
  trigger: sec, start: 'top 55%', end: 'bottom 55%',
  onToggle: (s) => { if (s.isActive) { document.body.style.setProperty('--bg', cssVar(sec.dataset.bg)); document.body.style.setProperty('--fg', cssVar(sec.dataset.fg)); } },
}));
gsap.to('.progress i', { scaleX: 1, ease: 'none', scrollTrigger: { start: 0, end: 'max', scrub: 0.3 } });
ScrollTrigger.create({ trigger: '#lojas', start: 'top 80%', end: 'max', onToggle: (s) => $('.fab').classList.toggle('off', s.isActive) });

// Títulos de cada escena: palabras con máscara al entrar.
words.forEach((_, el) => { if (el.closest('#hero')) return; revealWords(el, { scrollTrigger: { trigger: el, start: 'top 85%' } }); });

// Capas: cada paso trae su foto real (cambio con escala + opacidad).
const camFigs = $$('.camadas-media figure');
$$('.step').forEach((el, i) => ScrollTrigger.create({
  trigger: el, start: 'top 60%', end: 'bottom 40%',
  onToggle: (s) => { el.classList.toggle('on', s.isActive); if (s.isActive && !LITE) camFigs.forEach((f, j) => f.classList.toggle('on', j === i)); },
}));

// Collage: cada foto se revela con máscara y luego flota a su velocidad.
$$('#collage figure').forEach((f, i) => {
  gsap.from($('img', f), { yPercent: 100, scale: 1.25, duration: 1.1, ease: M.in, delay: (i % 3) * M.stagger, scrollTrigger: { trigger: f, start: 'top 90%' } });
  gsap.fromTo($('img', f), { y: -22 * k }, { y: 22 * k, ease: 'none', scrollTrigger: { trigger: f, start: 'top bottom', end: 'bottom top', scrub: true } }); // parallax dentro del marco
});
gsap.to('#band', { xPercent: -30, ease: 'none', scrollTrigger: { trigger: '#feito', start: 'top bottom', end: 'bottom top', scrub: true } });

// Contadores.
$$('[data-count]').forEach((b) => { const o = { v: 0 }; gsap.to(o, { v: +b.dataset.count, duration: 1.6, ease: M.in, onUpdate: () => (b.textContent = Math.round(o.v)), scrollTrigger: { trigger: b, start: 'top 85%' } }); });

// Marquesina: se inclina con la velocidad del scroll.
const skew = gsap.quickTo('#marquee', 'skewX', { duration: 0.4 });
lenis.on('scroll', ({ velocity }) => skew(gsap.utils.clamp(-12, 12, velocity * -0.4)));

// Sabores: carril horizontal fijado (escritorio); el nombre del sabor cambia con máscara.
let curFlavor = -1;
const fname = $('#flavor-name');
const pickFlavor = (i) => {
  if (i === curFlavor || !C.sabores.items[i]) return; curFlavor = i;
  gsap.timeline().to(fname, { yPercent: -60, opacity: 0, duration: 0.18, ease: 'power2.in' })
    .add(() => (fname.textContent = C.sabores.items[i].name)).fromTo(fname, { yPercent: 60, opacity: 0 }, { yPercent: 0, opacity: 1, duration: 0.35, ease: M.in });
};
const mm = gsap.matchMedia();
mm.add('(min-width: 768px)', () => {
  const track = $('#track'), n = C.sabores.items.length;
  const dist = () => track.scrollWidth - innerWidth;
  const step = () => track.children[0].offsetWidth + 32;
  gsap.timeline({
    onUpdate: () => { const x = -gsap.getProperty(track, 'x'); pickFlavor(x >= dist() - 4 ? n - 1 : Math.min(n - 1, Math.round(x / step()))); },
    scrollTrigger: { trigger: '.sabores-pin', pin: true, refreshPriority: 2, start: 'top top', end: () => '+=' + (dist() + innerHeight * 0.6), scrub: 1, invalidateOnRefresh: true },
  }).to({}, { duration: 0.2 }).to(track, { x: () => -dist(), ease: 'none', duration: 1 }).to({}, { duration: 0.15 });
  // Las imágenes dentro de las cards se desplazan un poco más lento que el carril (profundidad).
  $$('.card img').forEach((img) => gsap.fromTo(img, { xPercent: -6 }, { xPercent: 6, ease: 'none', scrollTrigger: { trigger: '.sabores-pin', start: 'top top', end: () => '+=' + (dist() + innerHeight * 0.6), scrub: true } }));
});
mm.add('(max-width: 767px)', () => {
  $$('.card').forEach((c) => ScrollTrigger.create({ trigger: c, start: 'top 60%', end: 'bottom 40%', onToggle: (s) => s.isActive && pickFlavor(+c.dataset.i) }));
});
pickFlavor(0);

// ★ Momento estrella: "Deixa derreter…" — cuadros de video (WebP) dibujados en <canvas> según el scroll.
{
  const TOTAL = 80, STEP = LITE ? 2 : 1; // celular: la mitad de los cuadros
  const idx = Array.from({ length: Math.ceil(TOTAL / STEP) }, (_, i) => i * STEP + 1);
  const frames = new Array(idx.length);
  const cv = $('#seq'), ctx = cv.getContext('2d'), box = $('.seq-frame');
  let cur = 0, loaded = false;
  const size = () => { const r = box.getBoundingClientRect(), d = Math.min(devicePixelRatio, 2); cv.width = r.width * d; cv.height = r.height * d; draw(cur); };
  function draw(i) {
    let f = frames[i]; for (let j = i; !f?.complete && j >= 0; j--) f = frames[j]; // si falta, el último cuadro listo
    if (!f?.complete || !f.naturalWidth) return;
    const s = Math.max(cv.width / f.naturalWidth, cv.height / f.naturalHeight), w = f.naturalWidth * s, h = f.naturalHeight * s;
    ctx.drawImage(f, (cv.width - w) / 2, (cv.height - h) / 2, w, h);
  }
  const load = () => { if (loaded) return; loaded = true; idx.forEach((n, i) => { const im = new Image(); im.decoding = 'async'; im.src = `assets/seq/f${String(n).padStart(3, '0')}.webp`; if (i === 0) im.onload = () => draw(cur); frames[i] = im; }); };
  new IntersectionObserver(([e]) => e.isIntersecting && load(), { rootMargin: '200% 0px' }).observe(box);
  addEventListener('resize', size); size();
  const seqObj = { p: 0 };
  const tl = gsap.timeline({ scrollTrigger: { trigger: '.seq-pin', pin: true, refreshPriority: 1, start: 'top top', end: LITE ? '+=180%' : '+=260%', scrub: 0.6 } });
  tl.to(seqObj, { p: 1, ease: 'none', duration: 1, onUpdate: () => { const i = Math.round(seqObj.p * (idx.length - 1)); if (i !== cur) { cur = i; draw(i); } } }, 0)
    .fromTo(cv, { scale: 1.15 }, { scale: 1, ease: 'none', duration: 1 }, 0) // zoom suave del video
    .fromTo('.seq-bar i', { scaleX: 0 }, { scaleX: 1, ease: 'none', duration: 1 }, 0)
    .to('#derrete-t', { yPercent: -14 * k, ease: 'none', duration: 1 }, 0) // el título flota más lento que el video
    .from('.seq-sub', { opacity: 0, x: -20, duration: 0.15 }, 0.35)
    .to('.seq-copy', { opacity: 0, duration: 0.12, ease: M.scene }, 0.88);
}

// Mapa: la costa se dibuja y los pines caen.
const len = coastPath.getTotalLength();
gsap.fromTo(coastPath, { strokeDasharray: len, strokeDashoffset: len }, { strokeDashoffset: 0, ease: 'none', scrollTrigger: { trigger: '#lojas', start: 'top 80%', end: 'top 10%', scrub: 1 } });
gsap.from('#map .pin', { scale: 0, transformOrigin: 'center', opacity: 0, duration: 0.6, stagger: M.stagger, ease: 'back.out(3)', scrollTrigger: { trigger: '#lojas', start: 'top 40%' } });

// Cierre: foto real con máscara + parallax.
const fp = $('.fim-photo');
revealMask(fp, { scrollTrigger: { trigger: '#fim', start: 'top 70%' } });
gsap.to(fp, { yPercent: -20 * k, ease: 'none', scrollTrigger: { trigger: '#fim', start: 'top bottom', end: 'bottom top', scrub: true } });

// Escritorio: cursor propio y botones magnéticos.
if (!LITE && matchMedia('(pointer:fine)').matches) {
  const cur = $('.cursor');
  const qx = gsap.quickTo(cur, 'x', { duration: 0.25 }), qy = gsap.quickTo(cur, 'y', { duration: 0.25 });
  addEventListener('pointermove', (e) => { qx(e.clientX); qy(e.clientY); });
  document.addEventListener('pointerover', (e) => cur.classList.toggle('big', !!e.target.closest('a,button,.card,#map .pin')));
  $$('.btn').forEach((b) => {
    const bx = gsap.quickTo(b, 'x', { duration: 0.4, ease: 'power3.out' }), by = gsap.quickTo(b, 'y', { duration: 0.4, ease: 'power3.out' });
    b.addEventListener('pointermove', (e) => { const r = b.getBoundingClientRect(); bx((e.clientX - r.left - r.width / 2) * 0.25); by((e.clientY - r.top - r.height / 2) * 0.35); });
    b.addEventListener('pointerleave', () => { bx(0); by(0); });
  });
}
addEventListener('load', () => ScrollTrigger.refresh());
} // fin modo motion

})();
