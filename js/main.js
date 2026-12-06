/* =====================================================
   main.js — Abrir/cerrar la invitación, escalado y confeti

   Escritorio: libro 3D horizontal (lo anima el CSS).
   Móvil / tablet vertical: calendario de mesa. La portada gira sobre sus
   argollas; su reverso (la página del nombre) cae por arriba y la vista
   se desliza hasta ella. Este archivo coordina las fases
   (is-opening / is-open / is-closing), el scroll y calcula tamaños.
   ===================================================== */

// Debe coincidir con los @media de responsive.css y music-player.css
const MOBILE_QUERY = '(max-width: 767.98px), (max-width: 1024px) and (orientation: portrait), (max-height: 500px) and (orientation: landscape) and (pointer: coarse)';
const mobileMQ = window.matchMedia(MOBILE_QUERY);
const reducedMotionMQ = window.matchMedia('(prefers-reduced-motion: reduce)');

const SCENE_W = 512;
const SCENE_H = 375;

// Duración del giro de la hoja: se lee de --cal-flip-ms en responsive.css (una sola fuente de verdad)
const FLIP_MS_FALLBACK = 1800;
function flipMs() {
  const v = parseFloat(getComputedStyle(document.documentElement).getPropertyValue('--cal-flip-ms'));
  return v > 0 ? v : FLIP_MS_FALLBACK;
}

const diptico = document.getElementById('diptico');
const coverFront = document.getElementById('coverFront');
const coverBack = document.getElementById('coverBack');
const rightBase = document.getElementById('rightBase');
const openBtn = document.getElementById('openBtn');
const closeBtn = document.getElementById('closeBtn');
const mapBox = document.getElementById('mapBox');
const mapShield = document.getElementById('mapShield');
const titleBanner = coverFront.querySelector('.title-banner');
const scrollHint = document.getElementById('scrollHint');

let isCurrentlyOpen = false;
let busy = false;            // hay una animación de calendario en curso
let phaseTimer = null;
let rafId = 0;
let lastLayoutWidth = -1;

function isMobileLayout() {
  return mobileMQ.matches;
}

/* ---------- Escritorio: el libro entero se escala para caber ---------- */
function updateDesktopScale(stage) {
  const vw = window.innerWidth;
  const vh = window.innerHeight;

  // Ancho efectivo: cerrado = 580px + pestaña lateral (~56px); abierto = 1160px + margen (36px)
  const neededWidth = isCurrentlyOpen ? 1196 : 636;
  const neededHeight = 636; // libro de 600px + margen

  const scaleX = (vw * 0.96) / neededWidth;
  const scaleY = (vh * 0.96) / neededHeight;
  const scale = Math.min(1, scaleX, scaleY);

  stage.style.transform = `scale(${scale.toFixed(4)})`;
}

/* ---------- Móvil: tamaño de la escena y de la portada ----------
   La página del nombre mide como mínimo lo mismo que la portada (son las dos caras de
   una misma hoja); si su mensaje es más largo, crece hasta su tamaño natural. */
function updateMobileLayout(stage) {
  stage.style.transform = 'none';
  if (busy) return;

  const widthNow = window.innerWidth;
  // Abierta, un cambio de alto (barra del navegador que se oculta) no debe mover nada
  if (isCurrentlyOpen && widthNow === lastLayoutWidth) return;
  lastLayoutWidth = widthNow;

  const body = getComputedStyle(document.body);
  const available = Math.floor(window.innerHeight - parseFloat(body.paddingTop) - parseFloat(body.paddingBottom)) - 1;

  const cs = getComputedStyle(coverFront);
  const innerW = coverFront.clientWidth - parseFloat(cs.paddingLeft) - parseFloat(cs.paddingRight);
  const widthFit = innerW / SCENE_W;

  const frame = parseFloat(cs.paddingTop) + parseFloat(cs.paddingBottom) +
                parseFloat(cs.borderTopWidth) + parseFloat(cs.borderBottomWidth);
  const gap = parseFloat(cs.rowGap) || 0;
  const titleMargin = parseFloat(getComputedStyle(titleBanner).marginTop) || 0;
  const fixed = frame + titleBanner.offsetHeight + titleMargin + openBtn.offsetHeight + gap * 2;

  const heightFit = (available - fixed) / SCENE_H;
  const scale = Math.max(0.4, Math.min(1, widthFit, heightFit));
  // Alto natural de la portada + un respiro (máx. 18 %), sin pasarse de la pantalla.
  // Antes se estiraba siempre a pantalla completa y quedaban huecos grandes arriba y abajo.
  const naturalCover = Math.ceil(fixed + SCENE_H * scale);
  const coverH = Math.min(available, Math.ceil(naturalCover * 1.18));

  diptico.style.setProperty('--scene-scale', scale.toFixed(4));
  diptico.style.setProperty('--cover-h', coverH + 'px');
  if (isCurrentlyOpen) fitPages(); // abierta: las páginas siguen midiendo igual que la portada
}

/* ---------- Páginas interiores = MISMO tamaño que la portada ----------
   Cada página (nombre y detalles) mide lo mismo que la portada (--cover-h). Si su contenido no
   cabe, se busca el mayor factor --fit (entre FIT_MIN y 1) con el que sí cabe: el marco se
   dibuja más ancho (1/fit) y se encoge con scale(fit), así el texto baja lo mínimo necesario.
   Las páginas deben estar en el layout (no display:none) al llamarla. */
const FIT_MIN = 0.7;

function fitPage(page) {
  const frame = page.querySelector('.page-frame');
  if (!frame) return;
  const cs = getComputedStyle(page);
  const padY = parseFloat(cs.paddingTop) + parseFloat(cs.paddingBottom);
  const chrome = padY + parseFloat(cs.borderTopWidth) + parseFloat(cs.borderBottomWidth);
  const coverH = parseFloat(diptico.style.getPropertyValue('--cover-h'));
  if (!coverH) return;
  const innerH = coverH - chrome;

  page.style.removeProperty('height');             // vuelve a --cover-h
  frame.style.height = 'auto';                      // medir el alto natural
  const natural = (k) => { page.style.setProperty('--fit', String(k)); return frame.offsetHeight * k; };

  let best = FIT_MIN;
  if (natural(1) <= innerH) best = 1;
  else {
    let lo = FIT_MIN, hi = 1;
    for (let i = 0; i < 9; i++) {
      const mid = (lo + hi) / 2;
      if (natural(mid) <= innerH) { best = mid; lo = mid; } else hi = mid;
    }
  }
  const finalH = natural(best);
  frame.style.removeProperty('height');
  page.style.setProperty('--fit', best.toFixed(4));
  // Si ni con el mínimo cabe (pantalla diminuta), la página crece lo justo en vez de cortar texto
  if (finalH > innerH + 0.5) page.style.height = Math.ceil(finalH + chrome) + 'px';
}

function fitPages() {
  if (!isMobileLayout()) return;
  fitPage(coverBack);
  fitPage(rightBase);
}

function clearFit() {
  [coverBack, rightBase].forEach((pg) => { pg.style.removeProperty('--fit'); pg.style.removeProperty('height'); });
}

function updateResponsiveScale() {
  const stage = document.querySelector('.viewport-stage');
  if (!stage) return;

  if (isMobileLayout()) {
    updateMobileLayout(stage);
  } else {
    ['--scene-scale', '--cover-h'].forEach((v) => diptico.style.removeProperty(v));
    clearFit();
    updateDesktopScale(stage);
  }
}

function scheduleScaleUpdate() {
  cancelAnimationFrame(rafId);
  rafId = requestAnimationFrame(updateResponsiveScale);
}

/* ---------- Detalles: cada bloque aparece al llegar a la pantalla ----------
   Solo en celular y con movimiento permitido. Si algo falla, todo queda visible. */
const REVEAL_SELECTORS = [
  '.right-base .details-badge', '.right-base .info-row .info-box', '.right-base .location-box',
  '.right-base .fun-box', '.right-base .countdown', '.right-base .interactive-map-box'
  // OJO: el pie con "Cerrar portada" NO va aquí; siempre debe verse
];
let revealIO = null;

if ('IntersectionObserver' in window && !reducedMotionMQ.matches) {
  document.querySelectorAll(REVEAL_SELECTORS.join(',')).forEach((el) => el.classList.add('rv'));
  document.documentElement.classList.add('rv-on');
  revealIO = new IntersectionObserver((entries) => {
    let n = 0;
    entries.forEach((entry) => {
      if (!entry.isIntersecting) return;
      entry.target.style.setProperty('--rv-d', Math.min(n++, 4) * 90 + 'ms'); // escalonado si salen juntos
      entry.target.classList.add('in');
      revealIO.unobserve(entry.target);
    });
  }, { rootMargin: '0px 0px -14% 0px', threshold: 0.12 });
}

function startReveals() {
  if (!revealIO) return;
  document.querySelectorAll('.rv:not(.in)').forEach((el) => revealIO.observe(el));
}

function stopReveals() {
  if (!revealIO) return;
  revealIO.disconnect();
  document.querySelectorAll('.rv.in').forEach((el) => { el.classList.remove('in'); el.style.removeProperty('--rv-d'); });
  hideScrollHint();
}

/* ---------- Guía "ver detalles" ---------- */
let hintTimer = null;

function armScrollHint() {
  clearTimeout(hintTimer);
  if (!scrollHint || !isMobileLayout()) return;
  hintTimer = setTimeout(() => {
    if (isCurrentlyOpen && window.scrollY < 24) scrollHint.classList.add('is-on');
  }, 700);
}

function hideScrollHint() {
  clearTimeout(hintTimer);
  if (scrollHint) scrollHint.classList.remove('is-on');
}

if (scrollHint) {
  scrollHint.addEventListener('click', () => {
    hideScrollHint();
    const top = rightBase.getBoundingClientRect().top + window.scrollY - 12;
    window.scrollTo({ top, behavior: reducedMotionMQ.matches ? 'auto' : 'smooth' });
  });
  window.addEventListener('scroll', () => { if (window.scrollY > 24) hideScrollHint(); }, { passive: true });
}

// Red de seguridad: al llegar al final de la página, todo lo que siga oculto aparece
window.addEventListener('scroll', () => {
  if (!revealIO) return;
  const atEnd = window.scrollY + window.innerHeight >= document.documentElement.scrollHeight - 6;
  if (atEnd) document.querySelectorAll('.rv:not(.in)').forEach((el) => { el.classList.add('in'); revealIO.unobserve(el); });
}, { passive: true });

/* ---------- Confeti de apertura: sale de las argollas hacia arriba y se abre ---------- */
function burst() {
  if (reducedMotionMQ.matches || !diptico.animate) return;
  const rect = rightBase.getBoundingClientRect(); // su borde de arriba = las argollas
  const layer = document.createElement('div');
  layer.className = 'burst-layer';
  layer.setAttribute('aria-hidden', 'true');
  document.body.appendChild(layer);

  const palette = ['#ff4757', '#ffd93d', '#48dbfb', '#ff85a2', '#7bed9f'];
  const COUNT = 30;
  let alive = COUNT;
  for (let i = 0; i < COUNT; i++) {
    const p = document.createElement('div');
    p.className = 'burst-piece';
    const size = 5 + Math.round(Math.random() * 4);
    p.style.cssText = `width:${size}px;height:${size}px;background:${palette[i % palette.length]};` +
      `left:${rect.left + 20 + Math.random() * Math.max(10, rect.width - 40)}px;top:${rect.top + 6}px;`;
    layer.appendChild(p);

    const dx = (Math.random() - 0.5) * 220;
    const up = 90 + Math.random() * 170;
    const fall = 60 + Math.random() * 190;
    const spin = (Math.random() - 0.5) * 540;
    const anim = p.animate([
      { transform: 'translate(0,0) rotate(0deg)', opacity: 1, offset: 0, easing: 'cubic-bezier(0.1, 0.7, 0.3, 1)' },
      { transform: `translate(${dx * 0.6}px,${-up}px) rotate(${spin * 0.5}deg)`, opacity: 1, offset: 0.4, easing: 'cubic-bezier(0.5, 0, 0.9, 0.6)' },
      { transform: `translate(${dx}px,${fall}px) rotate(${spin}deg)`, opacity: 0, offset: 1 }
    ], { duration: 1100 + Math.random() * 700, delay: Math.random() * 120, fill: 'both' });
    anim.onfinish = () => { if (--alive === 0) layer.remove(); };
  }
  setTimeout(() => layer.remove(), 2600); // red de seguridad
}

/* ---------- Desplazamiento suave (cancelable) ----------
   Lo usa la apertura (sube hasta "Mis 22 años") y el cierre (baja hasta donde cae la portada).
   Con el scroll bloqueado por .cal-busy el usuario no puede interferir. */
let scrollRaf = 0;
let scrollDelayTimer = null;

function stopScrollAnim() {
  cancelAnimationFrame(scrollRaf);
  clearTimeout(scrollDelayTimer);
}

function glideScroll(to, { duration = 800, delay = 0, onDone } = {}) {
  stopScrollAnim();
  const run = () => {
    const from = window.scrollY;
    if (reducedMotionMQ.matches || Math.abs(to - from) < 2) {
      window.scrollTo(0, to);
      if (onDone) onDone();
      return;
    }
    const t0 = performance.now();
    const step = (now) => {
      const t = Math.min(1, (now - t0) / duration);
      const e = t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2; // easeInOutCubic
      window.scrollTo(0, from + (to - from) * e);
      if (t < 1) scrollRaf = requestAnimationFrame(step);
      else if (onDone) onDone();
    };
    scrollRaf = requestAnimationFrame(step);
  };
  if (delay > 0) scrollDelayTimer = setTimeout(run, delay);
  else run();
}

/* ---------- Estado abierto/cerrado ---------- */
function syncState(open, keepReveals) {
  diptico.classList.toggle('is-open', open);
  document.body.classList.toggle('book-open', open); // el confeti se atenúa con la invitación abierta
  // Lo que no se ve no debe poder enfocarse con teclado ni lector de pantalla
  coverFront.inert = open;
  coverBack.inert = !open;
  rightBase.inert = !open;
  openBtn.setAttribute('aria-expanded', String(open));
  closeBtn.setAttribute('aria-expanded', String(open));
  if (open) startReveals();
  else if (!keepReveals) stopReveals(); // al cerrar con animación, los detalles siguen visibles hasta que cae la portada
}

function clearPhase() {
  clearTimeout(phaseTimer);
  phaseTimer = null;
  stopScrollAnim();
  busy = false;
  document.body.classList.remove('cal-busy');
  document.documentElement.classList.remove('rv-instant');
  diptico.classList.remove('is-opening', 'is-closing');
}

function focusWithoutScroll(el) {
  if (el) el.focus({ preventScroll: true });
}

/* Alto de layout exacto (con decimales). No se usa getBoundingClientRect porque incluye
   las transformaciones: la hoja nace de canto (90°) y mediría 0. */
function pageHeight(el) {
  return parseFloat(getComputedStyle(el).height) || el.offsetHeight;
}

/* ---------- Apertura / cierre ----------
   Orden de las hojas en el documento (de arriba abajo):
       [ página del nombre ]  ← reverso de la portada
       ═══ argollas ═══
       [ página de detalles ] ← aquí está la portada, encima
   La portada y la página del nombre son las dos caras de UNA hoja que gira sobre las argollas.
   Cerrada, la página del nombre no existe en el layout y la portada está arriba del todo.
   Al abrir, la página del nombre entra en el flujo POR ENCIMA de la portada; para que la
   portada no se mueva ni un píxel, se compensa con el scroll (todo en la misma tarea, antes
   de pintar). Luego la hoja se levanta hacia ti, pasa por encima y cae por detrás mientras la
   vista sube a la vez, así aterriza alineada arriba. Cerrar es el recorrido inverso. */
function openCalendar(animate) {
  if (!animate) {
    syncState(true);
    fitPages();
    window.scrollTo(0, 0);
    focusWithoutScroll(coverBack);
    return;
  }

  const ms = flipMs();
  busy = true;
  coverFront.inert = true;
  document.body.classList.add('book-open', 'cal-busy');
  document.documentElement.classList.add('rv-instant'); // lo que ya está debajo de la portada no se anima
  diptico.classList.add('is-opening');                  // entran al layout la página del nombre y los detalles
  startReveals();
  fitPages();                                           // páginas del mismo tamaño que la portada

  const nameH = pageHeight(coverBack); // alto exacto de la página del nombre ya incluida en el layout
  window.scrollTo(0, nameH);            // la portada queda exactamente donde estaba
  setTimeout(burst, ms * 0.5);          // confeti justo cuando la hoja pasa de canto sobre las argollas

  // La vista sube MIENTRAS la hoja gira y termina junto con el aterrizaje
  glideScroll(0, { delay: ms * 0.04, duration: ms * 0.82 });

  phaseTimer = setTimeout(() => {
    clearPhase();
    syncState(true);
    window.scrollTo(0, 0);
    focusWithoutScroll(coverBack);
    armScrollHint();
  }, ms + 80);
}

function closeCalendar(animate) {
  if (!animate) {
    syncState(false);
    updateResponsiveScale();
    window.scrollTo(0, 0);
    focusWithoutScroll(openBtn);
    return;
  }

  const ms = flipMs();
  busy = true;
  document.body.classList.add('cal-busy');
  hideScrollHint();

  // 2) la hoja del nombre se levanta, pasa por encima y cae sobre los detalles (portada);
  //    la vista baja a la vez hasta el lugar donde queda la portada
  const startClosing = () => {
    syncState(false, true);   // los detalles siguen a la vista debajo de la portada
    coverFront.inert = true;  // mientras anima no recibe toques
    diptico.classList.add('is-closing');
    glideScroll(pageHeight(coverBack), { delay: ms * 0.04, duration: ms * 0.82 });
    phaseTimer = setTimeout(() => {
      clearPhase();           // vuelve al layout cerrado (sin página del nombre ni detalles)
      stopReveals();
      coverFront.inert = false;
      updateResponsiveScale();
      window.scrollTo(0, 0);  // misma tarea: la portada queda justo donde estaba al cerrar
      focusWithoutScroll(openBtn);
    }, ms + 80);
  };

  // 1) si estás leyendo los detalles, primero la vista vuelve arriba, a la página del nombre
  const dist = window.scrollY;
  if (dist < 4) startClosing();
  else glideScroll(0, { duration: Math.min(900, 300 + dist * 0.5), onDone: startClosing });
}

function setBookOpen(open) {
  if (busy || open === isCurrentlyOpen) return;
  isCurrentlyOpen = open;
  // El primer toque en "Abrir" inicia la música (los navegadores exigen un gesto del usuario)
  if (open && window.MusicPlayer) window.MusicPlayer.autoStart();
  if (!open) setMapActive(false);

  if (!isMobileLayout()) {
    // Escritorio: libro 3D animado por CSS
    syncState(open);
    updateResponsiveScale();
    focusWithoutScroll(open ? closeBtn : openBtn);
    return;
  }

  const animate = !reducedMotionMQ.matches;
  if (open) openCalendar(animate);
  else closeCalendar(animate);
}
window.setBookOpen = setBookOpen;

openBtn.addEventListener('click', () => setBookOpen(true));
closeBtn.addEventListener('click', () => setBookOpen(false));

/* ---------- Mapa: en táctil se activa con un toque para no bloquear el scroll ---------- */
function setMapActive(active) {
  mapBox.classList.toggle('is-active', active);
}

mapShield.addEventListener('click', () => setMapActive(true));

/* Sin internet el mapa de Google no carga: se muestra un aviso y el botón "Abrir en Google Maps".
   Al volver la conexión, el mapa se recarga solo. */
const mapFrame = document.getElementById('explomakMapFrame');
let mapWasOffline = !navigator.onLine;

function syncMapOnline() {
  const online = navigator.onLine;
  mapBox.classList.toggle('is-offline', !online);
  if (online && mapWasOffline && mapFrame) mapFrame.src = mapFrame.src; // reintenta la carga
  mapWasOffline = !online;
}
window.addEventListener('online', syncMapOnline);
window.addEventListener('offline', syncMapOnline);
syncMapOnline();

document.addEventListener('pointerdown', (e) => {
  if (mapBox.classList.contains('is-active') && !mapBox.contains(e.target)) {
    setMapActive(false);
  }
});

/* ---------- Eventos de tamaño / orientación ---------- */
window.addEventListener('resize', scheduleScaleUpdate);
window.addEventListener('load', scheduleScaleUpdate);
window.addEventListener('orientationchange', () => {
  lastLayoutWidth = -1;
  setTimeout(updateResponsiveScale, 120);
});
// Las fuentes del sistema pueden cambiar los alturas al cargar: se recalcula
if (document.fonts && document.fonts.ready) document.fonts.ready.then(scheduleScaleUpdate);

const onLayoutModeChange = () => {
  clearPhase();
  lastLayoutWidth = -1;
  syncState(isCurrentlyOpen);
  setMapActive(false);
  hideScrollHint();
  scheduleScaleUpdate();
};
if (mobileMQ.addEventListener) {
  mobileMQ.addEventListener('change', onLayoutModeChange);
} else if (mobileMQ.addListener) {
  mobileMQ.addListener(onLayoutModeChange);
}

syncState(false);
updateResponsiveScale();

/* ---------- Confeti pixelado (menos partículas en móvil) ---------- */
const confettiLayer = document.getElementById('confetti');
const colors = ['#ff4757', '#ffd93d', '#48dbfb', '#ff85a2', '#7bed9f'];
const confettiCount = isMobileLayout() ? 22 : 40;

for (let i = 0; i < confettiCount; i++) {
  const dot = document.createElement('div');
  dot.classList.add('px-confetti');
  dot.style.backgroundColor = colors[Math.floor(Math.random() * colors.length)];
  dot.style.left = `${Math.random() * 100}%`;
  dot.style.animationDuration = `${3 + Math.random() * 3}s`;
  dot.style.animationDelay = `${Math.random() * -6}s`;
  confettiLayer.appendChild(dot);
}
