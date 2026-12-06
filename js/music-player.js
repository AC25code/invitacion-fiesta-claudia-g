/* =====================================================
   music-player.js — Música de fondo tipo Spotify
   Archivos esperados:
     assets/audio/te-invito-a-mi-fiesta.mp3
     assets/img/portada-cancion.jpg
   (las rutas se cambian en index.html)
   ===================================================== */

(function () {
  'use strict';

  /* ================== CONFIGURACIÓN ================== */
  const START_TIME      = 16;    // segundo donde empieza  (0:16)
  const END_TIME        = 187;   // segundo donde termina  (3:07)
  const LOOP            = true;  // true = vuelve a empezar al llegar al final
  const AUTOPLAY        = true;  // intenta sonar apenas carga la página
  const DEFAULT_VOLUME  = 0.7;   // 0 a 1
  const PANEL_AUTOHIDE_MS = 6000; // el panel se pliega solo tras este tiempo
  /* =================================================== */

  const $ = (id) => document.getElementById(id);
  const player    = $('musicPlayer');
  const audio     = $('bgMusic');
  const discBtn   = $('vinylBtn');
  const playBtn   = $('playBtn');
  const muteBtn   = $('muteBtn');
  const seekBar   = $('seekBar');
  const volumeBar = $('volumeBar');
  const timeNow   = $('timeNow');
  const timeTotal = $('timeTotal');
  if (!player || !audio || !discBtn) return;

  const TRACK_NAME = player.dataset.track || 'la música';

  const ICONS = {
    play:  '<svg viewBox="0 0 24 24" aria-hidden="true"><polygon points="7,4 20,12 7,20" stroke="none"/></svg>',
    pause: '<svg viewBox="0 0 24 24" aria-hidden="true"><rect x="6" y="4" width="4.5" height="16" stroke="none"/><rect x="13.5" y="4" width="4.5" height="16" stroke="none"/></svg>',
    high:  '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M3 9h4l5-4v14l-5-4H3z" stroke="none"/><path d="M15.5 8.5a5 5 0 0 1 0 7M18 6a8.5 8.5 0 0 1 0 12" fill="none" stroke-width="2" stroke-linecap="square"/></svg>',
    low:   '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M3 9h4l5-4v14l-5-4H3z" stroke="none"/><path d="M15.5 8.5a5 5 0 0 1 0 7" fill="none" stroke-width="2" stroke-linecap="square"/></svg>',
    mute:  '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M3 9h4l5-4v14l-5-4H3z" stroke="none"/><path d="M15.5 9.5l5 5M20.5 9.5l-5 5" fill="none" stroke-width="2" stroke-linecap="square"/></svg>'
  };

  let segEnd = END_TIME;       // se ajusta si el audio dura menos
  let tickTimer = null;
  let pausedByUser = false;
  let lastVolume = DEFAULT_VOLUME;
  let userEngaged = false;     // el usuario ya usó el panel: no se pliega solo
  let autoHideTimer = null;
  let panelShownOnce = false;
  let lastAriaSecond = -1;
  const GESTURE_EVENTS = ['pointerup', 'mousedown', 'touchend', 'keydown', 'click'];

  /* ---------- utilidades ---------- */
  const segLength = () => Math.max(1, segEnd - START_TIME);

  function fmt(seconds) {
    const s = Math.max(0, Math.floor(seconds));
    return Math.floor(s / 60) + ':' + String(s % 60).padStart(2, '0');
  }

  function paintRange(input) {
    const min = Number(input.min) || 0;
    const max = Number(input.max) || 100;
    const pct = ((Number(input.value) - min) / (max - min)) * 100;
    input.style.setProperty('--pct', pct + '%');
  }

  function whenReady(cb) {
    if (audio.readyState >= 1) cb();
    else audio.addEventListener('loadedmetadata', cb, { once: true });
  }

  /* ---------- progreso y recorte 0:16 → 3:07 ---------- */
  function renderProgress() {
    const rel = Math.min(segLength(), Math.max(0, audio.currentTime - START_TIME));
    if (document.activeElement !== seekBar || audio.paused === false) {
      seekBar.value = String(rel);
    }
    timeNow.textContent = fmt(rel);
    paintRange(seekBar);
    const sec = Math.floor(rel);
    if (sec !== lastAriaSecond) {
      lastAriaSecond = sec;
      seekBar.setAttribute('aria-valuetext', fmt(rel) + ' de ' + fmt(segLength()));
    }
  }

  function wrapAround() {
    audio.currentTime = START_TIME;
    if (LOOP) {
      if (audio.paused) play();
    } else {
      audio.pause();
      renderProgress();
    }
  }

  function tick() {
    if (!audio.paused) {
      if (audio.currentTime >= segEnd - 0.15) wrapAround();
      else if (audio.currentTime < START_TIME - 0.3) audio.currentTime = START_TIME;
    }
    renderProgress();
  }

  function startTicking() { if (!tickTimer) tickTimer = setInterval(tick, 150); }
  function stopTicking()  { clearInterval(tickTimer); tickTimer = null; }

  function onMetadata() {
    if (isFinite(audio.duration) && audio.duration > START_TIME) {
      segEnd = Math.min(END_TIME, audio.duration);
    }
    seekBar.max = String(segLength());
    timeTotal.textContent = fmt(segLength());
    if (audio.currentTime < START_TIME) audio.currentTime = START_TIME;
    renderProgress();
  }

  /* ---------- reproducir / pausar ---------- */
  function play() {
    whenReady(() => {
      if (audio.currentTime < START_TIME || audio.currentTime >= segEnd) audio.currentTime = START_TIME;
      const attempt = audio.play();
      if (attempt && typeof attempt.catch === 'function') {
        attempt.catch((err) => {
          if (err && err.name === 'NotAllowedError') awaitGesture();
          render();
        });
      }
    });
  }

  function pause() { audio.pause(); }

  function togglePlay() {
    if (audio.paused) { pausedByUser = false; play(); }
    else { pausedByUser = true; pause(); }
  }

  /* ---------- autoplay: si el navegador lo bloquea, arranca con el primer toque ---------- */
  function onFirstGesture(e) {
    if (pausedByUser) return;
    if (e.target && e.target.closest && e.target.closest('#musicPlayer')) return;
    play();
  }

  function awaitGesture() {
    player.classList.add('needs-gesture');
    GESTURE_EVENTS.forEach((ev) => document.addEventListener(ev, onFirstGesture, true));
  }

  function stopAwaitingGesture() {
    player.classList.remove('needs-gesture');
    GESTURE_EVENTS.forEach((ev) => document.removeEventListener(ev, onFirstGesture, true));
  }

  /* ---------- panel desplegable ---------- */
  function setPanel(open) {
    player.classList.toggle('is-open', open);
    discBtn.setAttribute('aria-expanded', String(open));
    clearTimeout(autoHideTimer);
    if (open && !userEngaged) {
      autoHideTimer = setTimeout(() => setPanel(false), PANEL_AUTOHIDE_MS);
    }
  }

  function engage() {
    userEngaged = true;
    clearTimeout(autoHideTimer);
  }

  /* ---------- volumen ---------- */
  function renderVolume() {
    const silent = audio.muted || audio.volume === 0;
    volumeBar.value = String(audio.muted ? 0 : Math.round(audio.volume * 100));
    paintRange(volumeBar);
    muteBtn.innerHTML = silent ? ICONS.mute : (audio.volume < 0.5 ? ICONS.low : ICONS.high);
    muteBtn.setAttribute('aria-pressed', String(silent));
    muteBtn.setAttribute('aria-label', silent ? 'Activar sonido' : 'Silenciar');
    volumeBar.setAttribute('aria-valuetext', silent ? 'silenciado' : volumeBar.value + '%');
  }

  /* ---------- estado visual ---------- */
  function render() {
    const playing = !audio.paused;
    player.classList.toggle('is-playing', playing);
    playBtn.innerHTML = playing ? ICONS.pause : ICONS.play;
    playBtn.setAttribute('aria-label', playing ? 'Pausar' : 'Reproducir');
    discBtn.setAttribute('aria-label', 'Abrir o cerrar el reproductor: ' + TRACK_NAME);
    if ('mediaSession' in navigator) {
      navigator.mediaSession.playbackState = playing ? 'playing' : 'paused';
    }
  }

  /* ---------- eventos del audio ---------- */
  audio.addEventListener('loadedmetadata', onMetadata);
  audio.addEventListener('play', () => { render(); startTicking(); });
  audio.addEventListener('playing', () => {
    stopAwaitingGesture();
    if (!panelShownOnce) { panelShownOnce = true; setPanel(true); } // se despliega el nombre
  });
  audio.addEventListener('pause', () => { render(); stopTicking(); renderProgress(); });
  audio.addEventListener('ended', () => { audio.currentTime = START_TIME; if (LOOP) play(); else render(); });
  audio.addEventListener('volumechange', renderVolume);
  audio.addEventListener('error', () => {
    player.classList.add('has-error');
    stopAwaitingGesture();
    discBtn.title = 'No se encontró el archivo de audio (revisa la ruta en index.html)';
    playBtn.disabled = true;
    render();
  });

  /* ---------- controles ---------- */
  discBtn.addEventListener('click', () => {
    engage();
    // si el navegador había bloqueado el sonido, tocar el disco también lo inicia
    if (player.classList.contains('needs-gesture') && audio.paused && !pausedByUser) play();
    setPanel(!player.classList.contains('is-open'));
  });

  playBtn.addEventListener('click', () => { engage(); togglePlay(); });

  muteBtn.addEventListener('click', () => {
    engage();
    if (audio.volume === 0) {
      audio.volume = lastVolume || DEFAULT_VOLUME;
      audio.muted = false;
    } else {
      audio.muted = !audio.muted;
    }
  });

  volumeBar.addEventListener('input', () => {
    engage();
    const v = Number(volumeBar.value) / 100;
    audio.volume = v;
    if (v > 0) { lastVolume = v; audio.muted = false; }
    renderVolume();
  });

  seekBar.addEventListener('input', () => {
    engage();
    audio.currentTime = START_TIME + Number(seekBar.value);
    renderProgress();
  });

  player.addEventListener('pointerdown', engage);
  player.addEventListener('focusin', engage);

  // Cerrar el panel al tocar fuera o con Escape
  document.addEventListener('pointerdown', (e) => {
    if (player.classList.contains('is-open') && !player.contains(e.target)) setPanel(false);
  });
  document.addEventListener('keydown', (e) => {
    if (e.key === 'Escape' && player.classList.contains('is-open')) {
      setPanel(false);
      discBtn.focus({ preventScroll: true });
    }
  });

  /* ---------- controles del sistema (pantalla de bloqueo, teclas multimedia) ---------- */
  if ('mediaSession' in navigator) {
    try {
      const img = document.querySelector('.vinyl-label img');
      navigator.mediaSession.metadata = new MediaMetadata({
        title: TRACK_NAME,
        artist: 'Los Niños Cantores de Huaraz',
        artwork: img && img.src ? [{ src: img.src }] : []
      });
      navigator.mediaSession.setActionHandler('play',  () => { pausedByUser = false; play(); });
      navigator.mediaSession.setActionHandler('pause', () => { pausedByUser = true; pause(); });
    } catch (e) { /* no crítico */ }
  }

  /* ---------- API para main.js ---------- */
  function autoStart() {
    if (!AUTOPLAY || pausedByUser || !audio.paused) return;
    play();
  }
  window.MusicPlayer = { play, pause, toggle: togglePlay, autoStart };

  /* ---------- inicio ---------- */
  audio.volume = DEFAULT_VOLUME;
  seekBar.max = String(segLength());
  timeTotal.textContent = fmt(segLength());
  render();
  renderVolume();
  renderProgress();
  if (audio.readyState >= 1) onMetadata();
  if (AUTOPLAY) play();
})();
