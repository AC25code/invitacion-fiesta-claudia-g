/* =====================================================
   countdown.js — Cuenta regresiva hasta la fiesta
   La fecha se cambia en index.html (data-target del #countdown).
   Formato: AAAA-MM-DDTHH:MM:SS-05:00  (-05:00 = hora de Lima)
   ===================================================== */

(function () {
  'use strict';

  /* ================== CONFIGURACIÓN ================== */
  const PARTY_DURATION_H = 8; // tras la hora de inicio, "la fiesta ya comenzó" dura estas horas
  const MSG_NOW  = '🎉 ¡HOY ES LA FIESTA!';
  const MSG_DONE = '💛 ¡GRACIAS POR CELEBRAR CONMIGO!';
  /* =================================================== */

  const root = document.getElementById('countdown');
  if (!root) return;

  const target = Date.parse(root.dataset.target || '');
  const grid = document.getElementById('cdGrid');
  const message = document.getElementById('cdMessage');
  if (Number.isNaN(target) || !grid) { root.hidden = true; return; }

  const reducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)');
  const nums = {};
  root.querySelectorAll('.cd-num').forEach((el) => { nums[el.dataset.unit] = el; });

  const pad = (n) => String(n).padStart(2, '0');
  const plural = (n, one, many) => n + ' ' + (n === 1 ? one : many);

  let timer = null;
  let lastMinuteLabel = '';
  let firstPaint = true;

  /* El número nuevo entra desde arriba y se asienta (solo transform/opacity: va fluido) */
  function swap(el, text) {
    if (el.textContent === text) return;
    el.textContent = text;
    if (firstPaint || document.hidden || reducedMotion.matches || !el.animate) return;
    el.animate(
      [
        { transform: 'translateY(-45%)', opacity: 0 },
        { transform: 'translateY(0)',    opacity: 1 }
      ],
      { duration: 420, easing: 'cubic-bezier(0.22, 1, 0.36, 1)' }
    );
  }

  function showMessage(text) {
    if (timer) { clearTimeout(timer); timer = null; }
    root.classList.add('is-done');
    message.hidden = false;
    message.textContent = text;
    grid.removeAttribute('aria-label');
  }

  function update() {
    const diff = target - Date.now();

    if (diff <= 0) {
      const sinceStart = -diff;
      showMessage(sinceStart < PARTY_DURATION_H * 3600e3 ? MSG_NOW : MSG_DONE);
      return;
    }

    const total = Math.floor(diff / 1000);
    const days = Math.floor(total / 86400);
    const hours = Math.floor((total % 86400) / 3600);
    const minutes = Math.floor((total % 3600) / 60);
    const seconds = total % 60;

    swap(nums.days, pad(days));
    swap(nums.hours, pad(hours));
    swap(nums.minutes, pad(minutes));
    swap(nums.seconds, pad(seconds));

    // Etiqueta para lector de pantalla: solo cambia una vez por minuto (no anuncia cada segundo)
    const label = 'Faltan ' + plural(days, 'día', 'días') + ', ' +
                  plural(hours, 'hora', 'horas') + ' y ' + plural(minutes, 'minuto', 'minutos');
    if (label !== lastMinuteLabel) {
      lastMinuteLabel = label;
      grid.setAttribute('aria-label', label);
    }

    firstPaint = false;
    schedule();
  }

  // Se alinea con el cambio real de segundo para que no se vea "a destiempo"
  function schedule() {
    clearTimeout(timer);
    timer = setTimeout(update, 1000 - (Date.now() % 1000) + 8);
  }

  // Si la pestaña estuvo oculta, se actualiza al volver sin animar el salto
  document.addEventListener('visibilitychange', () => {
    if (!document.hidden) { firstPaint = true; update(); }
  });

  update();
})();
