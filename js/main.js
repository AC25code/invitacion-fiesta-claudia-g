/* =====================================================
   main.js — Abrir/cerrar la invitación, escalado y confeti
   ===================================================== */

// Debe coincidir con el @media del CSS (móvil 320–767px y teléfonos en horizontal)
const MOBILE_QUERY = '(max-width: 767.98px), (max-height: 500px) and (orientation: landscape) and (pointer: coarse)';
const mobileMQ = window.matchMedia(MOBILE_QUERY);
const reducedMotionMQ = window.matchMedia('(prefers-reduced-motion: reduce)');

const SCENE_W = 512;
const SCENE_H = 375;
const FLIP_MS = 420;

const diptico = document.getElementById('diptico');
const coverFront = document.getElementById('coverFront');
const coverBack = document.getElementById('coverBack');
const rightBase = document.getElementById('rightBase');
const openBtn = document.getElementById('openBtn');
const closeBtn = document.getElementById('closeBtn');
const mapBox = document.getElementById('mapBox');
const mapShield = document.getElementById('mapShield');

let isCurrentlyOpen = false;
let flipTimer = null;
let rafId = 0;

function isMobileLayout() {
  return mobileMQ.matches;
}

/* ---------- Escala: escritorio/tablet = todo el libro; móvil = solo la escena de la portada ---------- */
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

function updateMobileCoverScale(stage) {
  stage.style.transform = 'none';
  if (diptico.classList.contains('is-open') || diptico.classList.contains('is-flipping-out')) return;

  const cs = getComputedStyle(coverFront);
  const innerW = coverFront.clientWidth - parseFloat(cs.paddingLeft) - parseFloat(cs.paddingRight);
  const widthFit = innerW / SCENE_W;

  // 1) ajusta al ancho disponible
  diptico.style.setProperty('--scene-scale', widthFit.toFixed(4));

  // 2) si aún no cabe en alto (teléfono en horizontal), reduce un poco más
  const bs = getComputedStyle(document.body);
  const verticalPadding = parseFloat(bs.paddingTop) + parseFloat(bs.paddingBottom);
  const fixedHeight = coverFront.offsetHeight - SCENE_H * widthFit;
  const heightFit = (window.innerHeight - verticalPadding - fixedHeight) / SCENE_H;

  const scale = Math.max(0.4, Math.min(1, widthFit, heightFit));
  diptico.style.setProperty('--scene-scale', scale.toFixed(4));
}

function updateResponsiveScale() {
  const stage = document.querySelector('.viewport-stage');
  if (!stage) return;

  if (isMobileLayout()) {
    updateMobileCoverScale(stage);
  } else {
    diptico.style.removeProperty('--scene-scale');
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
  // Lo que no se ve no debe poder enfocarse con teclado ni lector de pantalla
  coverFront.inert = open;
  coverBack.inert = !open;
  rightBase.inert = !open;
  openBtn.setAttribute('aria-expanded', String(open));
  closeBtn.setAttribute('aria-expanded', String(open));
}

function clearFlip() {
  clearTimeout(flipTimer);
  flipTimer = null;
  diptico.classList.remove('is-flipping-out', 'is-flipping-in');
}

function focusWithoutScroll(el) {
  if (el) el.focus({ preventScroll: true });
}

function setBookOpen(open) {
  if (open === isCurrentlyOpen && !flipTimer) return;
  isCurrentlyOpen = open;
  // El primer toque en "Abrir" inicia la música (los navegadores exigen un gesto del usuario)
  if (open && window.MusicPlayer) window.MusicPlayer.autoStart();
  clearFlip();
  if (!open) setMapActive(false);

  if (!isMobileLayout()) {
    // Escritorio: comportamiento original (animación 3D por CSS)
    syncState(open);
    updateResponsiveScale();
    focusWithoutScroll(open ? closeBtn : openBtn);
    return;
  }

  const animate = !reducedMotionMQ.matches;

  if (open) {
    const reveal = () => {
      clearFlip();
      syncState(true);
      window.scrollTo(0, 0);
      focusWithoutScroll(coverBack);
    };
    if (animate) {
      diptico.classList.add('is-flipping-out');
      flipTimer = setTimeout(reveal, FLIP_MS);
    } else {
      reveal();
    }
  } else {
    syncState(false);
    updateResponsiveScale();
    window.scrollTo(0, 0);
    if (animate) {
      diptico.classList.add('is-flipping-in');
      flipTimer = setTimeout(clearFlip, FLIP_MS);
    }
    focusWithoutScroll(openBtn);
  }
}
window.setBookOpen = setBookOpen;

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
  setTimeout(updateResponsiveScale, 120);
});

const onLayoutModeChange = () => {
  clearFlip();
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
  
