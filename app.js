const menuButton = document.querySelector('.menu-toggle');
const navigation = document.querySelector('.main-nav');
const currentPage = document.body.dataset.page;

document.querySelectorAll('[data-year]').forEach((item) => {
  item.textContent = new Date().getFullYear();
});

document.querySelectorAll(`[data-nav="${currentPage}"]`).forEach((link) => {
  link.classList.add('active');
  link.setAttribute('aria-current', 'page');
});

if (menuButton && navigation) {
  menuButton.addEventListener('click', () => {
    const open = navigation.classList.toggle('open');
    document.body.classList.toggle('menu-open', open);
    menuButton.setAttribute('aria-expanded', String(open));
    menuButton.setAttribute('aria-label', open ? 'Cerrar menú' : 'Abrir menú');
  });

  navigation.querySelectorAll('a').forEach((link) => {
    link.addEventListener('click', () => {
      navigation.classList.remove('open');
      document.body.classList.remove('menu-open');
      menuButton.setAttribute('aria-expanded', 'false');
      menuButton.setAttribute('aria-label', 'Abrir menú');
    });
  });
}

const filterButtons = [...document.querySelectorAll('.filter-button')];
const projectCards = [...document.querySelectorAll('.project-card[data-category]')];

filterButtons.forEach((button) => {
  button.addEventListener('click', () => {
    const filter = button.dataset.filter;
    filterButtons.forEach((item) => item.classList.toggle('active', item === button));
    projectCards.forEach((card) => {
      card.classList.toggle('is-hidden', filter !== 'todos' && card.dataset.category !== filter);
    });
  });
});

function cleanPhone(value) {
  return value.replace(/\D/g, '');
}

function createFolio() {
  const date = new Date().toISOString().slice(0, 10).replaceAll('-', '');
  const random = globalThis.crypto?.getRandomValues
    ? globalThis.crypto.getRandomValues(new Uint32Array(1))[0] % 100000
    : Math.floor(Math.random() * 100000);
  return `PEP-${date}-${String(random).padStart(5, '0')}`;
}

function ensureModal() {
  let modal = document.querySelector('#folio-modal');
  if (modal) return modal;

  modal = document.createElement('dialog');
  modal.className = 'folio-modal';
  modal.id = 'folio-modal';
  modal.innerHTML = `
    <button class="modal-close" type="button" aria-label="Cerrar">×</button>
    <span class="success-icon" aria-hidden="true">✓</span>
    <p class="eyebrow dark">Solicitud preparada</p>
    <h2>Tu folio preliminar está listo</h2>
    <p data-folio-summary></p>
    <strong class="folio-code" data-folio-code></strong>
    <p>Conserva este folio para continuar tu atención con PepusCo.</p>
    <button class="button" type="button" data-modal-accept>Entendido</button>`;
  document.body.append(modal);

  const close = () => modal.close();
  modal.querySelector('.modal-close').addEventListener('click', close);
  modal.querySelector('[data-modal-accept]').addEventListener('click', close);
  modal.addEventListener('click', (event) => {
    if (event.target === modal) close();
  });
  return modal;
}

const queryService = new URLSearchParams(window.location.search).get('servicio');
if (queryService) {
  document.querySelectorAll('select[name="service"]').forEach((select) => {
    const option = [...select.options].find((item) => item.value === queryService);
    if (option) select.value = queryService;
  });
}

document.querySelectorAll('.js-lead-form').forEach((form) => {
  const message = form.querySelector('.form-message');
  form.addEventListener('submit', async (event) => {
    event.preventDefault();
    if (message) message.textContent = '';

    if (!form.checkValidity()) {
      if (message) message.textContent = 'Completa los campos obligatorios para continuar.';
      form.reportValidity();
      return;
    }

    const data = new FormData(form);
    const phone = cleanPhone(String(data.get('phone') || ''));
    if (phone.length !== 10) {
      if (message) message.textContent = 'Escribe un teléfono válido de 10 dígitos.';
      form.querySelector('[name="phone"]')?.focus();
      return;
    }

    // Sin Firebase no se genera ni se muestra ningún folio.
    if (!window.PepuscoDB || !window.PepuscoDB.status().ready) {
      if (message) message.textContent = 'No hay conexión con el servidor (Firebase). Revisa tu conexión e inténtalo de nuevo.';
      return;
    }

    const modal = ensureModal();
    const name = data.get('name');
    const service = data.get('service') || 'una solución constructiva';
    const folio = createFolio();
    // Guardar la solicitud en Firestore y mostrar el folio solo si quedó
    // guardada. El folio que se muestra es el mismo que se guarda.
    const payload = {
      folio,
      name: data.get('name'),
      phone: data.get('phone'),
      email: data.get('email'),
      service: data.get('service'),
      details: data.get('details'),
    };
    const area = data.get('area');
    if (area !== null && area !== undefined && String(area) !== '') {
      payload.space = data.get('space');
      payload.area = area;
      payload.location = data.get('location');
      payload.timeline = data.get('timeline');
    }
    try {
      const saved = await window.PepuscoDB.saveLead(payload);
      modal.querySelector('[data-folio-summary]').textContent = `${name}, registramos tu interés en ${service}.`;
      modal.querySelector('[data-folio-code]').textContent = saved.folio || folio;
      if (typeof modal.showModal === 'function') modal.showModal();
      else modal.setAttribute('open', ''); // Entornos sin <dialog> (p. ej. pruebas jsdom)
      form.reset();
    } catch (e) {
      console.warn('Pepusco: no se pudo guardar la solicitud', e);
      if (message) message.textContent = 'No se pudo enviar tu solicitud: ' + (e && e.message ? e.message : 'error de conexión con Firebase.') + ' Inténtalo de nuevo.';
    }
  });
});

// Aviso visible en la página cuando Firebase no está disponible: los
// formularios, la galería y el cotizador dependen de él.
document.addEventListener('DOMContentLoaded', () => {
  if (window.PepuscoDB && !window.PepuscoDB.status().ready) {
    const banner = document.createElement('div');
    banner.className = 'firebase-error-banner';
    banner.setAttribute('role', 'alert');
    banner.textContent = 'Aviso: no hay conexión con el servidor (Firebase). Los formularios, la galería y el cotizador no funcionarán hasta restablecerla.';
    document.body.prepend(banner);
  }
});
