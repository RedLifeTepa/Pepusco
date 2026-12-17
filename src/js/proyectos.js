/* Pepusco · Mezcla Inmobiliaria v1.0.0
 * Render público de proyectos desde Firestore (PepuscoDB).
 *
 * - En proyectos.html pinta la galería completa (los publicados en
 *   Firestore) y re-engancha los filtros por servicio.
 * - En index.html pinta los primeros 4 proyectos publicados.
 * - Si Firestore está vacío, muestra un estado vacío claro; si la
 *   lectura falla (sin Firebase, sin conexión o sin permisos), muestra
 *   un error visible en la galería. Nada de tarjetas estáticas.
 */
(() => {
  'use strict';

  function cardHTML(p) {
    const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
    const style = p.image ? ` style="background-image:url('${esc(p.image)}')"` : '';
    const area = p.area ? ` · ${Number(p.area).toLocaleString('es-MX')} m²` : '';
    const loc = p.location ? ` · ${esc(p.location)}` : '';
    return `<article class="project-card" data-category="${esc(p.category || 'epoxico')}"${style}>`
      + `<div class="project-card-content"><small>${esc(p.service || '')}</small>`
      + `<h3>${esc(p.title || '')}</h3>`
      + `<p>${esc(p.description || '')}${area}${loc}</p></div></article>`;
  }

  function bindFilters() {
    const buttons = [...document.querySelectorAll('.filter-button')];
    const cards = () => [...document.querySelectorAll('.project-card[data-category]')];
    buttons.forEach((button) => {
      const fresh = button.cloneNode(true);
      button.replaceWith(fresh);
      fresh.addEventListener('click', () => {
        const filter = fresh.dataset.filter;
        document.querySelectorAll('.filter-button').forEach((item) => item.classList.toggle('active', item === fresh));
        cards().forEach((card) => {
          card.classList.toggle('is-hidden', filter !== 'todos' && card.dataset.category !== filter);
        });
      });
    });
  }

  function emptyHTML() {
    return '<p class="empty-state">Aún no hay proyectos publicados. Publícalos desde el panel (confi.html → Proyectos).</p>';
  }

  function errorHTML(msg) {
    return '<p class="empty-state">No se pudo cargar la galería: ' + msg + ' Revisa la conexión con Firebase e inténtalo de nuevo.</p>';
  }

  async function render() {
    const gallery = document.querySelector('[data-proyectos-grid]');
    const home = document.querySelector('[data-proyectos-home]');
    if (!window.PepuscoDB || !window.PepuscoDB.status().ready) {
      const msg = window.PepuscoDB && window.PepuscoDB.status().error
        ? window.PepuscoDB.status().error
        : 'Firebase no disponible.';
      if (gallery) gallery.innerHTML = errorHTML(msg);
      if (home) home.innerHTML = errorHTML(msg);
      return;
    }
    try {
      const items = await window.PepuscoDB.listProyectos(true);
      if (!items.length) {
        if (gallery) gallery.innerHTML = emptyHTML();
        if (home) home.innerHTML = emptyHTML();
        return;
      }
      if (gallery) {
        gallery.innerHTML = items.map(cardHTML).join('');
        bindFilters();
      }
      if (home) {
        home.innerHTML = items.slice(0, 4).map(cardHTML).join('');
      }
    } catch (e) {
      console.warn('Pepusco: no se pudo cargar la galería desde Firestore', e);
      const msg = e && e.message ? e.message : 'error de conexión.';
      if (gallery) gallery.innerHTML = errorHTML(msg);
      if (home) home.innerHTML = errorHTML(msg);
    }
  }

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', render);
  } else {
    render();
  }
})();
