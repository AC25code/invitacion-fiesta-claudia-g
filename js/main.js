/* =====================================================
   main.js — Abrir/cerrar la invitación, escalado y confeti

   Escritorio: libro 3D horizontal (lo anima el CSS).
   Móvil / tablet vertical: calendario de pared. La portada se levanta
   hacia arriba sobre sus argollas; este archivo coordina las fases
   (is-opening / is-open / is-closing) y calcula tamaños.
   ===================================================== */

// Debe coincidir con los @media de responsive.css y music-player.css
const MOBILE_QUERY = '(max-width: 767.98px), (max-width: 1024px) and (orientation: portrait), (max-height: 500px) and (orientation: landscape) and (pointer: coarse)';
const mobileMQ = window.matchMedia(MOBILE_QUERY);
const reducedMotionMQ = window.matchMedia('(prefers-reduced-motion: reduce)');

const SCENE_W = 512;
const SCENE_H = 375;

// Tiempos de la animación de calendario (deben coincidir con responsive.css)
const OPEN_MS = 1150;          // portada se levanta (0.95 s) + página se despliega
const EXPAND_DELAY_MS = 330;   // la página de mensaje empieza a crecer a mitad del giro
const EXPAND_MS = 700;
const CLOSE_COLLAPSE_MS = 480; // se recoge la página y se desvanecen los detalles
const CLOSE_MS = 1500;         // + la portada vuelve a caer (0.9 s con 0.5 s de espera)

const diptico = document.getElementById('diptico');
const coverFront = document.getElementById('coverFront');
const coverBack = document.getElementById('coverBack');
const rightBase = document.getElementById('rightBase');
const openBtn = document.getElementById('openBtn');
const closeBtn = document.getElementById('closeBtn');
const mapBox = document.getElementById('mapBox');
const mapShield = document.getElementById('mapShield');
const titleBanner = coverFront.querySelector('.title-banner');

let isCurrentlyOpen = false;
let busy = false;            // hay una animación de calendario en curso
let phaseTimer = null;
let expandAnim = null;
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

/* ---------- Móvil: tamaño de la escena, de la portada y de la página ----------
   La portada y la página de mensaje miden lo mismo (como las hojas de un calendario),
   y llenan la pantalla. Si el mensaje es más alto que la pantalla (teléfono pequeño
   o en horizontal), la página crece hasta su tamaño natural al terminar de abrir. */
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

  // alto natural de la página de mensaje (sin recorte)
  const prevMin = coverBack.style.minHeight;
  const prevMax = coverBack.style.maxHeight;
  coverBack.style.minHeight = '0px';
  coverBack.style.maxHeight = 'none';
  const naturalMsg = coverBack.offsetHeight;
  coverBack.style.minHeight = prevMin;
  coverBack.style.maxHeight = prevMax;

  diptico.style.setProperty('--scene-scale', scale.toFixed(4));
  diptico.style.setProperty('--cover-h', coverH + 'px');
  diptico.style.setProperty('--page-h', Math.max(naturalMsg, coverH) + 'px');
}

function updateResponsiveScale() {
  const stage = document.querySelector('.viewport-stage');
  if (!stage) return;

  if (isMobileLayout()) {
    updateMobileLayout(stage);
  } else {
    ['--scene-scale', '--cover-h', '--page-h'].forEach((v) => diptico.style.removeProperty(v));
    updateDesktopScale(stage);
  }
}

function scheduleScaleUpdate() {
  cancelAnimationFrame(rafId);
  rafId = requestAnimationFrame(updateResponsiveScale);
}

/* ---------- Estado abierto/cerrado ---------- */
function syncState(open) {
  diptico.classList.toggle('is-open', open);
  document.body.classList.toggle('book-open', open); // el confeti se atenúa con la invitación abierta
  // Lo que no se ve no debe poder enfocarse con teclado ni lector de pantalla
  coverFront.inert = open;
  coverBack.inert = !open;
  rightBase.inert = !open;
  openBtn.setAttribute('aria-expanded', String(open));
  closeBtn.setAttribute('aria-expanded', String(open));
}

function clearPhase() {
  clearTimeout(phaseTimer);
  phaseTimer = null;
  if (expandAnim) { expandAnim.cancel(); expandAnim = null; }
  busy = false;
  diptico.classList.remove('is-opening', 'is-closing');
}

function focusWithoutScroll(el) {
  if (el) el.focus({ preventScroll: true });
}

/* ---------- Apertura / cierre ---------- */
function openCalendar(animate) {
  if (!animate) {
    syncState(true);
    window.scrollTo(0, 0);
    focusWithoutScroll(coverBack);
    return;
  }

  busy = true;
  coverFront.inert = true;
  document.body.classList.add('book-open');
  diptico.classList.add('is-opening');

  // La página de mensaje, recortada al alto de la portada, crece hasta su tamaño natural
  const cs = getComputedStyle(diptico);
  const fromH = parseFloat(cs.getPropertyValue('--cover-h'));
  const toH = parseFloat(cs.getPropertyValue('--page-h'));
  if (toH > fromH + 1 && coverBack.animate) {
    expandAnim = coverBack.animate(
      [{ maxHeight: fromH + 'px' }, { maxHeight: toH + 'px' }],
      { duration: EXPAND_MS, delay: EXPAND_DELAY_MS, easing: 'cubic-bezier(0.22, 1, 0.36, 1)', fill: 'both' }
    );
  }

  phaseTimer = setTimeout(() => {
    clearPhase();
    syncState(true);
    window.scrollTo(0, 0);
    focusWithoutScroll(coverBack);
  }, OPEN_MS);
}

function closeCalendar(animate) {
  if (!animate) {
    syncState(false);
    updateResponsiveScale();
    window.scrollTo(0, 0);
    focusWithoutScroll(openBtn);
    return;
  }

  busy = true;

  const startClosing = () => {
    // Congela el alto actual de la página y la recoge hasta el alto de la portada
    const fromH = coverBack.offsetHeight;
    const toH = parseFloat(getComputedStyle(diptico).getPropertyValue('--cover-h'));
    syncState(false);
    coverFront.inert = true; // mientras anima no recibe toques
    diptico.classList.add('is-closing');
    if (Math.abs(fromH - toH) > 1 && coverBack.animate) {
      expandAnim = coverBack.animate(
        [{ maxHeight: fromH + 'px' }, { maxHeight: toH + 'px' }],
        { duration: CLOSE_COLLAPSE_MS, easing: 'cubic-bezier(0.4, 0, 0.2, 1)', fill: 'both' }
      );
    }
    phaseTimer = setTimeout(() => {
      clearPhase();
      coverFront.inert = false;
      updateResponsiveScale();
      window.scrollTo(0, 0);
      focusWithoutScroll(openBtn);
    }, CLOSE_MS);
  };

  // Si está abajo en la página, primero sube suavemente hasta arriba (como volver al inicio del calendario)
  if (window.scrollY > 4) {
    window.scrollTo({ top: 0, behavior: 'smooth' });
    const t0 = performance.now();
    const waitTop = () => {
      if (window.scrollY <= 1 || performance.now() - t0 > 700) startClosing();
      else requestAnimationFrame(waitTop);
    };
    requestAnimationFrame(waitTop);
  } else {
    startClosing();
  }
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
