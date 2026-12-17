/* Pepusco · Mezcla Inmobiliaria v1.0.0
 * Cotizador de superficies (adaptado del cotizador V12.4.0 de Inmobiliaria).
 *
 * Estima por m² según el servicio: subtotal = m² × precio/m²,
 * anticipo, saldo y —si se eligen parcialidades— mensualidad sin
 * intereses. Genera PDF por impresión del navegador (mismo patrón que
 * Inmobiliaria) y guarda la cotización con folio COT- en Firestore
 * (colección `cotizaciones`). Sin Firebase no se guarda nada.
 */
(() => {
  'use strict';
  const $ = (id) => document.getElementById(id);
  const fmt = (v) => new Intl.NumberFormat('es-MX', { style: 'currency', currency: 'MXN', maximumFractionDigits: 2 }).format(v);
  const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));

  const PRICE_DEFAULT = { 'Pisos epóxicos': 450, Microcemento: 380, 'Impermeabilización': 220, 'Asesoría general': 0 };

  function buildUI() {
    if ($('quoteDialog')) return;
    const btn = document.createElement('button');
    btn.type = 'button';
    btn.className = 'quote-launch';
    btn.id = 'quoteLaunch';
    btn.setAttribute('aria-haspopup', 'dialog');
    btn.setAttribute('aria-controls', 'quoteDialog');
    btn.textContent = '▤ Cotizador de superficies';
    document.body.append(btn);

    const wrap = document.createElement('div');
    wrap.id = 'quoteDialog';
    wrap.className = 'quote-overlay';
    wrap.hidden = true;
    wrap.setAttribute('role', 'dialog');
    wrap.setAttribute('aria-modal', 'true');
    wrap.setAttribute('aria-labelledby', 'quoteTitle');
    wrap.innerHTML = `
      <section class="quote-window">
        <header class="quote-header">
          <div><span class="eyebrow">PEPUSCO · MEZCLA V1.0.0</span>
          <h2 id="quoteTitle">Cotizador de superficies</h2>
          <p>Estimación comercial por m² según el servicio</p></div>
          <button type="button" id="quoteClose" class="button button-outline" aria-label="Cerrar cotizador">✕</button>
        </header>
        <form id="quoteForm" class="quote-fields">
          <label>Servicio
            <select id="quoteService">
              <option value="Pisos epóxicos">Pisos epóxicos</option>
              <option value="Microcemento">Microcemento</option>
              <option value="Impermeabilización">Impermeabilización</option>
              <option value="Asesoría general">Asesoría general</option>
            </select>
          </label>
          <label>Superficie (m²)
            <input id="quoteArea" type="number" min="1" max="1000000" step="1" value="120" required>
          </label>
          <label>Precio por m² (MXN)
            <input id="quotePriceM2" type="number" min="0" max="100000" step="1" value="450" required>
          </label>
          <label>Anticipo (%)
            <input id="quoteDown" type="number" min="0" max="100" step="1" value="30" required>
          </label>
          <label>Plazo
            <select id="quoteMonths">
              <option value="0">Pago único</option>
              <option value="3">3 parcialidades</option>
              <option value="6" selected>6 parcialidades</option>
              <option value="12">12 parcialidades</option>
            </select>
          </label>
          <label>Modalidad
            <select id="quoteMode">
              <option value="direct">Pago directo</option>
              <option value="installments">Parcialidades sin intereses</option>
            </select>
          </label>
          <label class="quote-admin-field">Cliente / prospecto (opcional)
            <input id="quoteClient" maxlength="120" placeholder="Nombre del cliente">
          </label>
          <label class="quote-admin-field">Observaciones (opcional)
            <input id="quoteNotes" maxlength="240" placeholder="Condiciones sujetas a confirmación">
          </label>
        </form>
        <div id="quoteError" class="quote-error" role="alert"></div>
        <div class="quote-results" aria-live="polite">
          <div><small>Subtotal</small><strong id="quoteSubtotal">—</strong></div>
          <div><small>Anticipo</small><strong id="quoteDeposit">—</strong></div>
          <div><small>Saldo</small><strong id="quoteBalance">—</strong></div>
          <div><small>Parcialidad estimada</small><strong id="quoteMonthly">—</strong></div>
          <div><small>Total estimado</small><strong id="quoteTotal">—</strong></div>
        </div>
        <p class="quote-disclaimer">Simulación informativa, no oferta vinculante. Los precios por m² son estimados y deben confirmarse con el diagnóstico del proyecto. No incluye IVA, preparación previa de la superficie ni gastos adicionales.</p>
        <footer class="quote-actions">
          <button type="button" class="button" id="quotePrint">Generar cotización PDF</button>
          <button type="button" class="button button-outline" id="quoteSave">Guardar con folio</button>
          <button type="button" class="button button-outline" id="quoteReset">Restablecer</button>
        </footer>
        <p id="quoteSaved" class="quote-saved" role="status"></p>
      </section>`;
    document.body.append(wrap);
  }

  function init() {
    buildUI();
    const dialog = $('quoteDialog');
    const launch = $('quoteLaunch');
    if (!dialog || !launch) return;
    let lastFocus = null;
    let latest = null;
    const num = (id) => Number($(id).value);

    const valid = () => {
      const area = num('quoteArea'), price = num('quotePriceM2'), down = num('quoteDown'), months = num('quoteMonths');
      return Number.isFinite(area) && area > 0 && area <= 1e6
        && Number.isFinite(price) && price >= 0 && price <= 100000
        && Number.isFinite(down) && down >= 0 && down <= 100
        && Number.isFinite(months) && months >= 0;
    };

    function calculate() {
      if (!valid()) {
        $('quoteError').textContent = 'Verifica superficie, precio por m² y anticipo.';
        latest = null;
        for (const id of ['quoteSubtotal', 'quoteDeposit', 'quoteBalance', 'quoteMonthly', 'quoteTotal']) $(id).textContent = '—';
        return;
      }
      $('quoteError').textContent = '';
      const area = num('quoteArea'), priceM2 = num('quotePriceM2');
      const subtotal = area * priceM2;
      const deposit = subtotal * num('quoteDown') / 100;
      const balance = subtotal - deposit;
      const months = num('quoteMonths');
      const useInstallments = $('quoteMode').value === 'installments' && months > 0;
      const monthly = useInstallments ? balance / months : 0;
      latest = {
        service: $('quoteService').value, area, pricePerM2: priceM2,
        subtotal, deposit, balance, months: useInstallments ? months : 0,
        monthly, total: subtotal, anticipoPct: num('quoteDown'),
        mode: $('quoteMode').value,
      };
      $('quoteSubtotal').textContent = fmt(subtotal);
      $('quoteDeposit').textContent = fmt(deposit);
      $('quoteBalance').textContent = fmt(balance);
      $('quoteMonthly').textContent = useInstallments ? fmt(monthly) : '—';
      $('quoteTotal').textContent = fmt(subtotal);
    }

    async function loadServicePrices() {
      if (!window.PepuscoDB || !window.PepuscoDB.status().ready) return;
      try {
        const services = await window.PepuscoDB.listServicios();
        services.forEach((s) => { if (s.name && PRICE_DEFAULT[s.name] !== undefined) PRICE_DEFAULT[s.name] = Number(s.pricePerM2) || 0; });
      } catch (e) { /* se quedan los precios por defecto */ }
    }

    function open() {
      lastFocus = document.activeElement;
      dialog.hidden = false;
      document.body.style.overflow = 'hidden';
      $('quoteClose').focus();
      loadServicePrices().then(() => {
        const current = PRICE_DEFAULT[$('quoteService').value];
        if (current !== undefined) $('quotePriceM2').value = current;
        calculate();
      });
    }

    function close() {
      dialog.hidden = true;
      document.body.style.overflow = '';
      if (lastFocus) lastFocus.focus();
    }

    launch.addEventListener('click', open);
    $('quoteClose').addEventListener('click', close);
    dialog.addEventListener('click', (e) => { if (e.target === dialog) close(); });
    document.addEventListener('keydown', (e) => {
      if (dialog.hidden) return;
      if (e.key === 'Escape') close();
      if (e.key === 'Tab') {
        const controls = [...dialog.querySelectorAll('button,input,select')].filter((x) => x.offsetParent !== null);
        const a = controls[0], b = controls.at(-1);
        if (e.shiftKey && document.activeElement === a) { e.preventDefault(); b.focus(); }
        else if (!e.shiftKey && document.activeElement === b) { e.preventDefault(); a.focus(); }
      }
    });

    $('quoteService').addEventListener('change', () => {
      const price = PRICE_DEFAULT[$('quoteService').value];
      if (price !== undefined) $('quotePriceM2').value = price;
      calculate();
    });
    for (const id of ['quoteArea', 'quotePriceM2', 'quoteDown', 'quoteMonths', 'quoteMode']) {
      $(id).addEventListener('input', calculate);
    }
    $('quoteReset').addEventListener('click', () => { $('quoteForm').reset(); $('quoteSaved').textContent = ''; calculate(); });

    $('quoteSave').addEventListener('click', async () => {
      calculate();
      if (!latest) return;
      const savedEl = $('quoteSaved');
      savedEl.textContent = 'Guardando…';
      try {
        if (!window.PepuscoDB) throw new Error('Store no disponible');
        const saved = await window.PepuscoDB.saveCotizacion({
          ...latest,
          client: $('quoteClient').value || '',
          notes: $('quoteNotes').value || '',
        });
        savedEl.textContent = 'Cotización guardada con folio ' + saved.folio + '. La puedes ver en el panel (confi.html → Cotizaciones).';
      } catch (e) {
        savedEl.textContent = 'No se pudo guardar la cotización: ' + (e && e.message ? e.message : e);
      }
    });

    $('quotePrint').addEventListener('click', () => {
      calculate();
      if (!latest) return;
      const q = latest;
      const client = $('quoteClient').value || '';
      const notes = $('quoteNotes').value || '';
      const html = `<!doctype html><html lang="es"><head><meta charset="utf-8"><title>Cotización PepusCo</title><style>body{font:15px Arial,sans-serif;color:#102620;margin:45px;line-height:1.5}h1{border-bottom:3px solid #d8f018;padding-bottom:15px}table{border-collapse:collapse;width:100%;margin:25px 0}td{padding:12px;border-bottom:1px solid #ddd}td:last-child{text-align:right;font-weight:bold}.note{font-size:12px;color:#555}header{font-weight:bold;letter-spacing:1px}</style></head><body><header>PEPUSCO · SOLUCIONES CONSTRUCTIVAS</header><h1>Cotización de superficies — estimación</h1><p><b>Servicio:</b> ${esc(q.service)}</p><p><b>Superficie:</b> ${q.area.toLocaleString('es-MX')} m² · <b>Precio por m²:</b> ${fmt(q.pricePerM2)}</p>${client ? `<p><b>Cliente:</b> ${esc(client)}</p>` : ''}<table><tr><td>Subtotal</td><td>${fmt(q.subtotal)}</td></tr><tr><td>Anticipo (${q.anticipoPct}%)</td><td>${fmt(q.deposit)}</td></tr><tr><td>Saldo</td><td>${fmt(q.balance)}</td></tr>${q.months ? `<tr><td>Parcialidades</td><td>${q.months} × ${fmt(q.monthly)}</td></tr>` : ''}<tr><td>Modalidad</td><td>${q.mode === 'direct' ? 'Pago directo' : 'Parcialidades sin intereses'}</td></tr><tr><td>Total estimado</td><td>${fmt(q.total)}</td></tr></table>${notes ? `<p><b>Observaciones:</b> ${esc(notes)}</p>` : ''}<p class="note">Documento informativo, no oferta vinculante. Los precios por m² son estimados y deben confirmarse con el diagnóstico del proyecto. No incluye IVA, preparación previa de la superficie ni gastos adicionales.</p></body></html>`;
      const w = window.open('', '_blank');
      if (!w) { $('quoteError').textContent = 'Permite ventanas emergentes para generar el PDF.'; return; }
      w.document.open();
      w.document.write(html);
      w.document.close();
      w.addEventListener('load', () => w.print(), { once: true });
    });

    calculate();
  }

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', init);
  } else {
    init();
  }
})();
