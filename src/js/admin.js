/* Pepusco · Mezcla v1.0.0 — lógica del panel (confi.html).
 * Esqueleto adaptado de Inmobiliaria (auth gate, métricas, kanban CRM,
 * inventario con CRUD, cotizador con folio y PDF, configuración):
 * los módulos son los de Pepusco (diagnósticos, proyectos, servicios,
 * cotizaciones, CRM, configuración) y los datos pasan por PepuscoDB,
 * que trabaja solo con Firebase (Firestore + Auth). Sin modo demo.
 */
(() => {
  'use strict';
  const $ = (id) => document.getElementById(id);
  const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const money = (v) => new Intl.NumberFormat('es-MX', { style: 'currency', currency: 'MXN', maximumFractionDigits: 0 }).format(Number(v) || 0);
  const fmtDate = (v) => (window.PepuscoDB ? window.PepuscoDB.fmtDate(v) : '—');

  const STAGES = [
    { id: 'nuevo', label: 'Nuevo', tag: 'lime' },
    { id: 'contactado', label: 'Contactado', tag: 'green' },
    { id: 'propuesta', label: 'Propuesta', tag: 'orange' },
    { id: 'obra', label: 'En obra', tag: 'dark' },
    { id: 'cerrado', label: 'Cerrado', tag: 'grey' },
  ];
  const stageLabel = (id) => (STAGES.find((s) => s.id === id) || { label: id }).label;
  const stageTag = (id) => (STAGES.find((s) => s.id === id) || { tag: 'grey' }).tag;

  let user = null;
  let cache = { diagnosticos: [], proyectos: [], servicios: [], cotizaciones: [], crm: [], settings: {} };
  let currentPanel = 'dashboard';

  /* ---------- utilidades ---------- */
  function toast(msg) {
    const t = $('toast');
    t.textContent = msg;
    t.classList.add('show');
    clearTimeout(t._timer);
    t._timer = setTimeout(() => t.classList.remove('show'), 3500);
  }

  function openModal(html, wide) {
    $('modalContent').innerHTML = html;
    $('modalBox').classList.toggle('wide', !!wide);
    $('modalBackdrop').classList.add('open');
  }
  function closeModal() {
    $('modalBackdrop').classList.remove('open');
    $('modalContent').innerHTML = '';
  }
  $('modalClose').addEventListener('click', closeModal);
  $('modalBackdrop').addEventListener('click', (e) => { if (e.target === $('modalBackdrop')) closeModal(); });
  document.addEventListener('keydown', (e) => { if (e.key === 'Escape') closeModal(); });

  function diagCollection(item) {
    return item.source === 'contacto' ? 'publicContacts' : 'publicDiagnosticos';
  }

  /* ---------- autenticación ---------- */
  function enterApp(u) {
    user = u;
    $('authGate').hidden = true;
    $('adminApp').hidden = false;
    $('userName').textContent = u.name || u.email;
    $('userMeta').textContent = (u.role || 'admin') + ' · ' + u.email;
    const st = window.PepuscoDB.status();
    const badge = $('modeBadge');
    badge.classList.add('firebase');
    $('modeBadgeText').textContent = 'Firebase: ' + (st.projectId || 'conectado');
    $('firebaseStatusText').textContent = 'Conectado al proyecto Firebase: ' + (st.projectId || '') + '. Los datos se leen y escriben en Firestore.';
    renderAll();
  }

  async function doSignIn(email, password) {
    $('authError').textContent = '';
    try {
      const u = await window.PepuscoDB.signIn(email, password);
      enterApp(u);
      toast('Bienvenido al panel PepusCo');
    } catch (e) {
      $('authError').textContent = (e && e.message) ? e.message : 'No se pudo iniciar sesión.';
    }
  }

  $('authForm').addEventListener('submit', (e) => {
    e.preventDefault();
    const data = new FormData(e.target);
    doSignIn(String(data.get('email') || '').trim(), String(data.get('password') || ''));
  });
  $('signOutBtn').addEventListener('click', async () => {
    await window.PepuscoDB.signOut();
    user = null;
    $('adminApp').hidden = true;
    $('authGate').hidden = false;
  });

  /* ---------- navegación ---------- */
  const PANEL_TITLES = {
    dashboard: ['Panel', 'Resumen de la operación de PepusCo.'],
    diagnosticos: ['Diagnósticos', 'Solicitudes del portal público por etapa.'],
    proyectos: ['Proyectos', 'Galería pública y fichas de obra.'],
    servicios: ['Servicios', 'Soluciones y precio estimado por m².'],
    cotizaciones: ['Cotizaciones', 'Estimaciones guardadas con folio COT-.'],
    crm: ['CRM', 'Prospectos y clientes.'],
    configuracion: ['Configuración', 'Datos de contacto, marca y conexión Firebase.'],
  };

  function switchPanel(name) {
    currentPanel = name;
    document.querySelectorAll('.nav-item').forEach((b) => b.classList.toggle('active', b.dataset.panel === name));
    document.querySelectorAll('.admin-panel').forEach((p) => p.classList.toggle('active', p.id === 'panel-' + name));
    const [t, s] = PANEL_TITLES[name] || [name, ''];
    $('panelTitle').textContent = t;
    $('panelSubtitle').textContent = s;
    if (name === 'dashboard') renderDashboard();
    if (name === 'diagnosticos') renderDiagnosticos();
    if (name === 'proyectos') renderProyectos();
    if (name === 'servicios') renderServicios();
    if (name === 'cotizaciones') renderCotizaciones();
    if (name === 'crm') renderCrm();
  }
  document.querySelectorAll('.nav-item').forEach((b) => b.addEventListener('click', () => switchPanel(b.dataset.panel)));
  document.querySelectorAll('[data-goto]').forEach((b) => b.addEventListener('click', () => switchPanel(b.dataset.goto)));

  /* ---------- carga ---------- */
  async function renderAll() {
    try {
      const [diags, projects, services, quotes, crm, settings] = await Promise.all([
        window.PepuscoDB.listDiagnosticos(),
        window.PepuscoDB.listProyectos(false),
        window.PepuscoDB.listServicios(),
        window.PepuscoDB.listCotizaciones(),
        window.PepuscoDB.listCrmContacts(),
        window.PepuscoDB.getSettings(),
      ]);
      cache = { diagnosticos: diags, proyectos: projects, servicios: services, cotizaciones: quotes, crm, settings };
    } catch (e) {
      console.warn('Panel: no se pudieron cargar los datos desde Firebase', e);
      toast('No se pudieron cargar los datos desde Firebase. Revisa la conexión y las reglas.');
      return;
    }
    const nuevos = cache.diagnosticos.filter((d) => d.status === 'nuevo').length;
    $('navDiagCount').textContent = nuevos;
    renderDashboard();
    renderDiagnosticos();
    renderProyectos();
    renderServicios();
    renderCotizaciones();
    renderCrm();
    renderConfig();
  }

  /* ---------- dashboard ---------- */
  function renderDashboard() {
    const d = cache.diagnosticos;
    $('mDiagNew').textContent = d.filter((x) => x.status === 'nuevo').length;
    $('mDiagTotal').textContent = d.length;
    $('mProjects').textContent = cache.proyectos.filter((p) => p.published !== false).length;
    $('mQuotes').textContent = cache.cotizaciones.length;
    $('mQuotesTotal').textContent = 'Total estimado ' + money(cache.cotizaciones.reduce((a, q) => a + (Number(q.total) || 0), 0));
    $('recentDiagBody').innerHTML = d.slice(0, 5).map((x) => `<tr>
      <td><strong>${esc(x.folio || '')}</strong></td>
      <td>${esc(x.name || '')}<span class="sub">${esc(x.phone || '')}</span></td>
      <td>${esc(x.service || '')}</td>
      <td>${x.area ? Number(x.area).toLocaleString('es-MX') + ' m²' : '—'}</td>
      <td><span class="tag ${stageTag(x.status)}">${esc(stageLabel(x.status))}</span></td>
      <td>${fmtDate(x.createdAt)}</td></tr>`).join('')
      || '<tr><td colspan="6">Sin diagnósticos todavía.</td></tr>';
    $('funnelBody').innerHTML = STAGES.map((s) => {
      const n = d.filter((x) => x.status === s.id).length;
      return `<tr><td>${esc(s.label)}</td><td><strong>${n}</strong></td></tr>`;
    }).join('') + `<tr><td>Perdido</td><td><strong>${d.filter((x) => x.status === 'perdido').length}</strong></td></tr>`;
  }

  /* ---------- diagnósticos (kanban) ---------- */
  function renderDiagnosticos() {
    const q = String($('diagSearch').value || '').toLowerCase();
    const f = $('diagStatusFilter').value;
    const items = cache.diagnosticos.filter((x) => {
      if (f !== 'all' && x.status !== f) return false;
      if (!q) return true;
      return [x.folio, x.name, x.phone, x.email, x.service, x.location].join(' ').toLowerCase().includes(q);
    });
    const cols = STAGES.map((s) => {
      const list = items.filter((x) => x.status === s.id || (s.id === 'cerrado' && x.status === 'perdido'));
      return `<div class="kanban-column"><div class="kanban-head"><span>${esc(s.label)}</span><b>${list.length}</b></div>`
        + (list.map((x) => `<button class="kanban-card" type="button" data-diag="${esc(x.id)}">
            <span class="folio">${esc(x.folio || '')}</span>
            <strong>${esc(x.name || '')}</strong>
            <small>${esc(x.service || '')}${x.area ? ' · ' + Number(x.area).toLocaleString('es-MX') + ' m²' : ''}</small>
            <small>${esc(x.location || '')} · ${fmtDate(x.createdAt)}</small>
            ${x.status === 'perdido' ? '<span class="tag red">Perdido</span>' : ''}
          </button>`).join('') || '<p class="empty-state">Sin casos</p>')
        + '</div>';
    }).join('');
    $('diagKanban').innerHTML = cols;
    $('diagKanban').querySelectorAll('[data-diag]').forEach((card) => {
      card.addEventListener('click', () => showDiagDetail(card.dataset.diag));
    });
  }
  $('diagSearch').addEventListener('input', renderDiagnosticos);
  $('diagStatusFilter').addEventListener('change', renderDiagnosticos);
  $('reloadDiag').addEventListener('click', renderAll);

  function showDiagDetail(id) {
    const x = cache.diagnosticos.find((d) => d.id === id);
    if (!x) return;
    const rows = [
      ['Folio', x.folio || '—'], ['Nombre', x.name || '—'], ['Teléfono', x.phone || '—'],
      ['Correo', x.email || '—'], ['Servicio', x.service || '—'],
      ['Tipo de espacio', x.space || '—'], ['Superficie', x.area ? Number(x.area).toLocaleString('es-MX') + ' m²' : '—'],
      ['Ubicación', x.location || '—'], ['Tiempo estimado', x.timeline || '—'],
      ['Origen', x.source === 'contacto' ? 'Formulario de contacto' : 'Diagnóstico'],
      ['Fecha', fmtDate(x.createdAt)],
    ];
    openModal(`
      <h2>${esc(x.name || 'Solicitud')}</h2>
      <p>Folio ${esc(x.folio || '')} · <span class="tag ${stageTag(x.status)}">${esc(stageLabel(x.status))}</span></p>
      <dl class="detail-list">${rows.map(([k, v]) => `<div><dt>${esc(k)}</dt><dd>${esc(v)}</dd></div>`).join('')}</dl>
      <p><strong>Detalle:</strong><br>${esc(x.details || '—')}</p>
      <div class="stage-buttons">
        ${STAGES.filter((s) => s.id !== x.status).map((s) => `<button class="button button-outline button-small" type="button" data-stage="${s.id}">→ ${esc(s.label)}</button>`).join('')}
        ${x.status !== 'perdido' ? '<button class="button button-outline button-small" type="button" data-stage="perdido">Marcar perdido</button>' : ''}
      </div>
      <div class="modal-actions">
        <button class="button button-outline" type="button" id="toCrmBtn">Convertir a contacto CRM</button>
        <button class="button" type="button" id="waBtn">Abrir WhatsApp</button>
      </div>
    `, true);
    $('modalContent').querySelectorAll('[data-stage]').forEach((b) => {
      b.addEventListener('click', async () => {
        await window.PepuscoDB.updateDiagnostico(x.id, { status: b.dataset.stage, _collection: diagCollection(x) });
        closeModal();
        await renderAll();
        toast('Etapa actualizada a ' + stageLabel(b.dataset.stage) + '.');
      });
    });
    $('toCrmBtn').addEventListener('click', async () => {
      await window.PepuscoDB.saveCrmContact({ name: x.name, phone: x.phone, email: x.email || '', service: x.service, stage: 'prospecto', originFolio: x.folio || '', notes: x.details || '' });
      if (x.status === 'nuevo') await window.PepuscoDB.updateDiagnostico(x.id, { status: 'contactado', _collection: diagCollection(x) });
      closeModal();
      await renderAll();
      toast('Contacto creado en el CRM.');
    });
    $('waBtn').addEventListener('click', () => {
      const phone = String(x.phone || '').replace(/\D/g, '');
      const text = encodeURIComponent(`Hola ${x.name || ''}, te contacto de PepusCo por tu solicitud ${x.folio || ''} (${x.service || ''}).`);
      window.open(phone ? `https://wa.me/52${phone}?text=${text}` : 'https://wa.me/', '_blank');
    });
  }

  /* ---------- proyectos ---------- */
  function renderProyectos() {
    const q = String($('projectSearch').value || '').toLowerCase();
    const f = $('projectServiceFilter').value;
    const items = cache.proyectos.filter((p) => {
      if (f !== 'all' && p.service !== f) return false;
      if (!q) return true;
      return [p.title, p.service, p.space, p.location].join(' ').toLowerCase().includes(q);
    });
    $('projectsBody').innerHTML = items.map((p) => `<tr>
      <td><strong>${esc(p.title)}</strong><span class="sub">${esc(p.description || '')}</span></td>
      <td>${esc(p.service || '')}</td>
      <td>${esc(p.space || '')}</td>
      <td>${esc(p.location || '')}</td>
      <td>${p.area ? Number(p.area).toLocaleString('es-MX') : '—'}</td>
      <td>${p.published !== false ? '<span class="tag lime">Publicado</span>' : '<span class="tag grey">Oculto</span>'}</td>
      <td><div class="row-actions">
        <button class="text-button" type="button" data-edit-project="${esc(p.id)}">Editar</button>
        <button class="text-button danger" type="button" data-del-project="${esc(p.id)}">Eliminar</button>
      </div></td></tr>`).join('')
      || '<tr><td colspan="7">Sin proyectos. Crea el primero con “+ Nuevo proyecto”.</td></tr>';
    $('projectsBody').querySelectorAll('[data-edit-project]').forEach((b) => b.addEventListener('click', () => showProjectForm(b.dataset.editProject)));
    $('projectsBody').querySelectorAll('[data-del-project]').forEach((b) => b.addEventListener('click', async () => {
      const p = cache.proyectos.find((x) => x.id === b.dataset.delProject);
      if (!p) return;
      openModal(`<h2>Eliminar proyecto</h2><p>¿Eliminar <strong>${esc(p.title)}</strong>? Dejará de verse en la galería pública.</p>
        <div class="modal-actions"><button class="button button-outline" type="button" id="cancelDel">Cancelar</button>
        <button class="button button-danger" type="button" id="confirmDel">Eliminar</button></div>`);
      $('cancelDel').addEventListener('click', closeModal);
      $('confirmDel').addEventListener('click', async () => {
        await window.PepuscoDB.deleteProyecto(p.id);
        closeModal();
        await renderAll();
        toast('Proyecto eliminado.');
      });
    }));
  }
  $('projectSearch').addEventListener('input', renderProyectos);
  $('projectServiceFilter').addEventListener('change', renderProyectos);
  $('newProjectBtn').addEventListener('click', () => showProjectForm(null));

  function showProjectForm(id) {
    const p = id ? cache.proyectos.find((x) => x.id === id) : null;
    const serviceOptions = ['Pisos epóxicos', 'Microcemento', 'Impermeabilización']
      .map((s) => `<option ${p && p.service === s ? 'selected' : ''}>${s}</option>`).join('');
    openModal(`
      <h2>${p ? 'Editar proyecto' : 'Nuevo proyecto'}</h2>
      <p>Los publicados se ven en la galería pública.</p>
      <form class="form-grid" id="projectForm">
        <label class="full">Título<input name="title" required value="${esc(p ? p.title : '')}" placeholder="Ej. Nave industrial"></label>
        <label>Servicio<select name="service">${serviceOptions}</select></label>
        <label>Categoría<select name="category">
          <option value="epoxico" ${p && p.category === 'epoxico' ? 'selected' : ''}>Epóxico</option>
          <option value="microcemento" ${p && p.category === 'microcemento' ? 'selected' : ''}>Microcemento</option>
          <option value="impermeabilizacion" ${p && p.category === 'impermeabilizacion' ? 'selected' : ''}>Impermeabilización</option>
        </select></label>
        <label>Tipo de espacio<select name="space">
          ${['Industrial', 'Comercial', 'Residencial', 'Otro'].map((s) => `<option ${p && p.space === s ? 'selected' : ''}>${s}</option>`).join('')}
        </select></label>
        <label>Superficie (m²)<input name="area" type="number" min="0" step="1" value="${p ? Number(p.area) || 0 : 0}"></label>
        <label class="full">Ubicación<input name="location" value="${esc(p ? p.location : '')}" placeholder="Ciudad o municipio"></label>
        <label class="full">Descripción<textarea name="description">${esc(p ? p.description : '')}</textarea></label>
        <label class="full">Imagen (URL opcional)<input name="image" type="url" value="${esc(p ? p.image : '')}" placeholder="https://…"></label>
        <label>Orden<input name="order" type="number" min="1" step="1" value="${p ? Number(p.order) || 99 : 99}"></label>
        <label class="check-row"><input name="published" type="checkbox" ${!p || p.published !== false ? 'checked' : ''}> Publicado en la web</label>
        <div class="modal-actions" style="grid-column:1/-1">
          <button class="button button-outline" type="button" id="cancelForm">Cancelar</button>
          <button class="button" type="submit">Guardar proyecto</button>
        </div>
      </form>
    `, true);
    $('cancelForm').addEventListener('click', closeModal);
    $('projectForm').addEventListener('submit', async (e) => {
      e.preventDefault();
      const d = new FormData(e.target);
      await window.PepuscoDB.saveProyecto({
        id: p ? p.id : undefined,
        title: d.get('title'), service: d.get('service'), category: d.get('category'),
        space: d.get('space'), area: d.get('area'), location: d.get('location'),
        description: d.get('description'), image: d.get('image'), order: d.get('order'),
        published: d.get('published') === 'on',
      });
      closeModal();
      await renderAll();
      toast('Proyecto guardado.');
    });
  }

  /* ---------- servicios ---------- */
  function renderServicios() {
    $('servicesBody').innerHTML = cache.servicios.map((s) => `<tr>
      <td><strong>${esc(s.name)}</strong></td>
      <td>${money(s.pricePerM2)} / m²</td>
      <td>${esc(s.description || '')}</td>
      <td>${s.active !== false ? '<span class="tag lime">Activo</span>' : '<span class="tag grey">Inactivo</span>'}</td>
      <td><div class="row-actions">
        <button class="text-button" type="button" data-edit-service="${esc(s.id)}">Editar</button>
        <button class="text-button danger" type="button" data-del-service="${esc(s.id)}">Eliminar</button>
      </div></td></tr>`).join('')
      || '<tr><td colspan="5">Sin servicios.</td></tr>';
    $('servicesBody').querySelectorAll('[data-edit-service]').forEach((b) => b.addEventListener('click', () => showServiceForm(b.dataset.editService)));
    $('servicesBody').querySelectorAll('[data-del-service]').forEach((b) => b.addEventListener('click', async () => {
      await window.PepuscoDB.deleteServicio(b.dataset.delService);
      await renderAll();
      toast('Servicio eliminado.');
    }));
  }
  $('newServiceBtn').addEventListener('click', () => showServiceForm(null));

  function showServiceForm(id) {
    const s = id ? cache.servicios.find((x) => x.id === id) : null;
    openModal(`
      <h2>${s ? 'Editar servicio' : 'Nuevo servicio'}</h2>
      <p>El precio por m² alimenta el cotizador público.</p>
      <form class="form-grid" id="serviceForm">
        <label class="full">Nombre<input name="name" required value="${esc(s ? s.name : '')}" placeholder="Ej. Pisos epóxicos"></label>
        <label>Precio por m² (MXN)<input name="pricePerM2" type="number" min="0" step="1" value="${s ? Number(s.pricePerM2) || 0 : 0}" required></label>
        <label class="check-row"><input name="active" type="checkbox" ${!s || s.active !== false ? 'checked' : ''}> Activo</label>
        <label class="full">Descripción<textarea name="description">${esc(s ? s.description : '')}</textarea></label>
        <div class="modal-actions" style="grid-column:1/-1">
          <button class="button button-outline" type="button" id="cancelForm">Cancelar</button>
          <button class="button" type="submit">Guardar servicio</button>
        </div>
      </form>
    `);
    $('cancelForm').addEventListener('click', closeModal);
    $('serviceForm').addEventListener('submit', async (e) => {
      e.preventDefault();
      const d = new FormData(e.target);
      await window.PepuscoDB.saveServicio({
        id: s ? s.id : undefined,
        name: d.get('name'), pricePerM2: Number(d.get('pricePerM2') || 0),
        description: d.get('description'), active: d.get('active') === 'on',
      });
      closeModal();
      await renderAll();
      toast('Servicio guardado.');
    });
  }

  /* ---------- cotizaciones ---------- */
  function printQuote(q) {
    const html = `<!doctype html><html lang="es"><head><meta charset="utf-8"><title>Cotización ${esc(q.folio || '')} PepusCo</title><style>body{font:15px Arial,sans-serif;color:#102620;margin:45px;line-height:1.5}h1{border-bottom:3px solid #d8f018;padding-bottom:15px}table{border-collapse:collapse;width:100%;margin:25px 0}td{padding:12px;border-bottom:1px solid #ddd}td:last-child{text-align:right;font-weight:bold}.note{font-size:12px;color:#555}header{font-weight:bold;letter-spacing:1px}</style></head><body><header>PEPUSCO · SOLUCIONES CONSTRUCTIVAS</header><h1>Cotización de superficies — ${esc(q.folio || '')}</h1><p><b>Servicio:</b> ${esc(q.service || '')}</p><p><b>Superficie:</b> ${Number(q.area || 0).toLocaleString('es-MX')} m² · <b>Precio por m²:</b> ${money(q.pricePerM2)}</p>${q.client ? `<p><b>Cliente:</b> ${esc(q.client)}</p>` : ''}<table><tr><td>Subtotal</td><td>${money(q.subtotal)}</td></tr><tr><td>Anticipo (${Number(q.anticipoPct) || 0}%)</td><td>${money(q.anticipo)}</td></tr><tr><td>Saldo</td><td>${money(q.saldo)}</td></tr>${q.months ? `<tr><td>Parcialidades</td><td>${q.months} × ${money(q.monthly)}</td></tr>` : ''}<tr><td>Total estimado</td><td>${money(q.total)}</td></tr></table>${q.notes ? `<p><b>Observaciones:</b> ${esc(q.notes)}</p>` : ''}<p class="note">Documento informativo, no oferta vinculante. Los precios por m² son estimados y deben confirmarse con el diagnóstico del proyecto. No incluye IVA, preparación previa de la superficie ni gastos adicionales.</p></body></html>`;
    const w = window.open('', '_blank');
    if (!w) { toast('Permite ventanas emergentes para generar el PDF.'); return; }
    w.document.open();
    w.document.write(html);
    w.document.close();
    w.addEventListener('load', () => w.print(), { once: true });
  }

  function renderCotizaciones() {
    $('quotesBody').innerHTML = cache.cotizaciones.map((q) => `<tr>
      <td><strong>${esc(q.folio || '')}</strong></td>
      <td>${esc(q.client || '—')}</td>
      <td>${esc(q.service || '')}</td>
      <td>${Number(q.area || 0).toLocaleString('es-MX')} m²</td>
      <td><strong>${money(q.total)}</strong></td>
      <td>${fmtDate(q.createdAt)}</td>
      <td><button class="text-button" type="button" data-print-quote="${esc(q.id)}">Ver PDF</button></td></tr>`).join('')
      || '<tr><td colspan="7">Sin cotizaciones guardadas todavía.</td></tr>';
    $('quotesBody').querySelectorAll('[data-print-quote]').forEach((b) => b.addEventListener('click', () => {
      const q = cache.cotizaciones.find((x) => x.id === b.dataset.printQuote);
      if (q) printQuote(q);
    }));
  }
  $('newQuoteBtn').addEventListener('click', () => showQuoteForm());

  function showQuoteForm() {
    const serviceOptions = cache.servicios.map((s) => `<option value="${esc(s.name)}" data-price="${Number(s.pricePerM2) || 0}">${esc(s.name)} — ${money(s.pricePerM2)}/m²</option>`).join('');
    openModal(`
      <h2>Nueva cotización</h2>
      <p>Se guarda con folio COT- y queda disponible para imprimir como PDF.</p>
      <form class="form-grid" id="quoteFormAdmin">
        <label>Servicio<select name="service" id="qService">${serviceOptions}</select></label>
        <label>Superficie (m²)<input name="area" id="qArea" type="number" min="1" step="1" value="120" required></label>
        <label>Precio por m² (MXN)<input name="pricePerM2" id="qPrice" type="number" min="0" step="1" value="${cache.servicios[0] ? Number(cache.servicios[0].pricePerM2) || 0 : 0}" required></label>
        <label>Anticipo (%)<input name="anticipoPct" id="qDown" type="number" min="0" max="100" step="1" value="30"></label>
        <label>Plazo<select name="months" id="qMonths">
          <option value="0">Pago único</option>
          <option value="3">3 parcialidades</option>
          <option value="6" selected>6 parcialidades</option>
          <option value="12">12 parcialidades</option>
        </select></label>
        <label>Modalidad<select name="mode" id="qMode">
          <option value="direct">Pago directo</option>
          <option value="installments">Parcialidades sin intereses</option>
        </select></label>
        <label class="full">Cliente / prospecto<input name="client" maxlength="120" placeholder="Nombre del cliente"></label>
        <label class="full">Observaciones<input name="notes" maxlength="240" placeholder="Condiciones sujetas a confirmación"></label>
        <p class="full" id="qPreview" style="margin:0;font-weight:800"></p>
        <div class="modal-actions" style="grid-column:1/-1">
          <button class="button button-outline" type="button" id="cancelForm">Cancelar</button>
          <button class="button" type="submit">Guardar cotización</button>
        </div>
      </form>
    `, true);
    const calc = () => {
      const area = Number($('qArea').value || 0);
      const price = Number($('qPrice').value || 0);
      const subtotal = area * price;
      const dep = subtotal * (Number($('qDown').value || 0) / 100);
      const months = Number($('qMonths').value || 0);
      const useInst = $('qMode').value === 'installments' && months > 0;
      $('qPreview').textContent = 'Subtotal ' + money(subtotal) + ' · Anticipo ' + money(dep)
        + ' · Saldo ' + money(subtotal - dep)
        + (useInst ? ' · ' + months + ' parcialidades de ' + money((subtotal - dep) / months) : ' · Pago único');
    };
    ['qArea', 'qPrice', 'qDown', 'qMonths', 'qMode'].forEach((id) => $(id).addEventListener('input', calc));
    $('qService').addEventListener('change', (e) => {
      const opt = e.target.selectedOptions[0];
      if (opt) $('qPrice').value = opt.dataset.price || 0;
      calc();
    });
    calc();
    $('cancelForm').addEventListener('click', closeModal);
    $('quoteFormAdmin').addEventListener('submit', async (e) => {
      e.preventDefault();
      const d = new FormData(e.target);
      const area = Number(d.get('area') || 0);
      const price = Number(d.get('pricePerM2') || 0);
      const subtotal = area * price;
      const anticipo = subtotal * (Number(d.get('anticipoPct') || 0) / 100);
      const months = Number(d.get('months') || 0);
      const useInst = d.get('mode') === 'installments' && months > 0;
      const saved = await window.PepuscoDB.saveCotizacion({
        client: d.get('client'), service: d.get('service'), area, pricePerM2: price,
        subtotal, anticipoPct: Number(d.get('anticipoPct') || 0), anticipo,
        saldo: subtotal - anticipo, months: useInst ? months : 0,
        monthly: useInst ? (subtotal - anticipo) / months : 0, total: subtotal,
        notes: d.get('notes'),
      });
      closeModal();
      await renderAll();
      toast('Cotización guardada con folio ' + saved.folio + '.');
    });
  }

  /* ---------- CRM ---------- */
  function renderCrm() {
    $('crmBody').innerHTML = cache.crm.map((c) => `<tr>
      <td><strong>${esc(c.name || '')}</strong><span class="sub">${esc(c.email || '')}${c.originFolio ? ' · Folio ' + esc(c.originFolio) : ''}</span></td>
      <td>${esc(c.phone || '')}</td>
      <td>${esc(c.service || '')}</td>
      <td><span class="tag ${c.stage === 'cliente' ? 'green' : 'lime'}">${esc(c.stage || 'prospecto')}</span></td>
      <td><button class="text-button" type="button" data-edit-crm="${esc(c.id)}">Editar</button></td></tr>`).join('')
      || '<tr><td colspan="5">Sin contactos. Convierte un diagnóstico desde su detalle.</td></tr>';
    $('crmBody').querySelectorAll('[data-edit-crm]').forEach((b) => b.addEventListener('click', () => showCrmForm(b.dataset.editCrm)));
  }
  $('newCrmBtn').addEventListener('click', () => showCrmForm(null));

  function showCrmForm(id) {
    const c = id ? cache.crm.find((x) => x.id === id) : null;
    openModal(`
      <h2>${c ? 'Editar contacto' : 'Nuevo contacto'}</h2>
      <form class="form-grid" id="crmForm">
        <label class="full">Nombre<input name="name" required value="${esc(c ? c.name : '')}"></label>
        <label>Teléfono<input name="phone" type="tel" value="${esc(c ? c.phone : '')}"></label>
        <label>Correo<input name="email" type="email" value="${esc(c ? c.email : '')}"></label>
        <label>Servicio de interés<select name="service">
          ${['Pisos epóxicos', 'Microcemento', 'Impermeabilización', 'Asesoría general'].map((s) => `<option ${c && c.service === s ? 'selected' : ''}>${s}</option>`).join('')}
        </select></label>
        <label>Etapa<select name="stage">
          ${['prospecto', 'contactado', 'propuesta', 'cliente', 'inactivo'].map((s) => `<option ${c && c.stage === s ? 'selected' : ''}>${s}</option>`).join('')}
        </select></label>
        <label class="full">Notas<textarea name="notes">${esc(c ? c.notes : '')}</textarea></label>
        <div class="modal-actions" style="grid-column:1/-1">
          <button class="button button-outline" type="button" id="cancelForm">Cancelar</button>
          <button class="button" type="submit">Guardar contacto</button>
        </div>
      </form>
    `);
    $('cancelForm').addEventListener('click', closeModal);
    $('crmForm').addEventListener('submit', async (e) => {
      e.preventDefault();
      const d = new FormData(e.target);
      await window.PepuscoDB.saveCrmContact({
        id: c ? c.id : undefined,
        name: d.get('name'), phone: d.get('phone'), email: d.get('email'),
        service: d.get('service'), stage: d.get('stage'), notes: d.get('notes'),
        originFolio: c ? c.originFolio || '' : '',
      });
      closeModal();
      await renderAll();
      toast('Contacto guardado.');
    });
  }

  /* ---------- configuración ---------- */
  function renderConfig() {
    const s = cache.settings || {};
    const form = $('settingsForm');
    const el = form.elements;
    el.phone.value = s.phone || '';
    el.email.value = s.email || '';
    el.whatsapp.value = s.whatsapp || '';
    el.address.value = s.address || '';
    el.brandName.value = s.brandName || 'PepusCo';
    el.tagline.value = s.tagline || 'Soluciones Constructivas';
  }
  $('settingsForm').addEventListener('submit', async (e) => {
    e.preventDefault();
    const d = new FormData(e.target);
    await window.PepuscoDB.saveSettings({
      phone: d.get('phone'), email: d.get('email'), whatsapp: d.get('whatsapp'),
      address: d.get('address'), brandName: d.get('brandName'), tagline: d.get('tagline'),
    });
    await renderAll();
    toast('Configuración guardada.');
  });

  /* ---------- inicio ---------- */
  if (!window.PepuscoDB) {
    $('authError').textContent = 'No se cargó la capa de datos (src/js/pepusco-data.js).';
  } else {
    const st = window.PepuscoDB.status();
    if (!st.ready) {
      $('authError').textContent = 'Firebase no disponible: ' + (st.error || 'revisa la configuración.') + ' El panel necesita Firebase para entrar.';
      $('authForm').querySelector('button[type="submit"]').disabled = true;
    } else {
      // Restaura la sesión de Firebase Auth (si la hay) y valida el perfil.
      window.PepuscoDB.onAuthStateChanged((u, err) => {
        if (u) enterApp(u);
        else if (err) $('authError').textContent = err.message || 'No se pudo validar la sesión.';
      });
    }
  }
})();
