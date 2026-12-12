/* ==========================================================
   JESA NextGen Business Tracker — application
   ========================================================== */
const S = Store;
const today = () => DateUtil.today();

/* ---------------- Calculations ---------------- */
const Calc = {
  revenue(from, to, list = S.data.payments) { return sum(list.filter(p => DateUtil.inRange(p.date, from, to)), p => p.amount); },
  expenses(from, to) { return sum(S.data.expenses.filter(e => DateUtil.inRange(e.date, from, to)), e => e.amount); },
  dailyMap(from, to, list = S.data.payments) {
    const m = {};
    list.forEach(p => { if (DateUtil.inRange(p.date, from, to)) m[p.date] = (m[p.date] || 0) + Number(p.amount || 0); });
    return m;
  },
  monthly(n = 12, list = S.data.payments, field = 'amount') {
    const keys = [];
    for (let i = n - 1; i >= 0; i--) keys.push(DateUtil.monthKey(DateUtil.addMonths(today(), -i)));
    const m = Object.fromEntries(keys.map(k => [k, 0]));
    list.forEach(p => { const k = DateUtil.monthKey(p.date); if (k in m) m[k] += Number(p[field] || 0); });
    return { keys, values: keys.map(k => m[k]) };
  },
  pendingDues() {
    return S.data.projects.filter(p => !['Lead', 'Proposal Sent', 'Cancelled'].includes(p.status))
      .map(p => ({ ...p, paid: S.projectPaid(p.id), balance: S.projectBalance(p) }))
      .filter(p => p.balance > 0).sort((a, b) => b.balance - a.balance);
  },
  invoiceStatus(inv) {
    if (inv.status === 'Sent' && inv.dueDate && inv.dueDate < today()) return 'Overdue';
    return inv.status;
  },
  overdueInvoices() { return S.data.invoices.filter(i => this.invoiceStatus(i) === 'Overdue'); },
  newClients(from, to) { return S.data.clients.filter(c => DateUtil.inRange((c.since || c.createdAt || '').slice(0, 10), from, to)).length; },
  groupBy(list, keyFn, valFn = x => x.amount) {
    const m = {};
    list.forEach(x => { const k = keyFn(x) || 'Other'; m[k] = (m[k] || 0) + Number(valFn(x) || 0); });
    return Object.entries(m).map(([label, value]) => ({ label, value })).sort((a, b) => b.value - a.value);
  },
};

function periodRange(key, cf, ct) {
  const t = today();
  const d = DateUtil.parse(t);
  switch (key) {
    case 'today': return { from: t, to: t, label: 'Today' };
    case 'yesterday': { const y = DateUtil.addDays(t, -1); return { from: y, to: y, label: 'Yesterday' }; }
    case 'week': return { from: DateUtil.weekStart(t), to: t, label: 'This week' };
    case 'lastweek': { const ws = DateUtil.addDays(DateUtil.weekStart(t), -7); return { from: ws, to: DateUtil.addDays(ws, 6), label: 'Last week' }; }
    case 'month': return { from: DateUtil.monthStart(t), to: t, label: DateUtil.monthLabel(DateUtil.monthKey(t), true) };
    case 'lastmonth': { const s = DateUtil.addMonths(t, -1); return { from: s, to: DateUtil.monthEnd(s), label: DateUtil.monthLabel(DateUtil.monthKey(s), true) }; }
    case 'quarter': { const q = Math.floor(d.getMonth() / 3) * 3; return { from: DateUtil.iso(new Date(d.getFullYear(), q, 1)), to: t, label: 'This quarter' }; }
    case 'year': return { from: `${d.getFullYear()}-01-01`, to: t, label: `Year ${d.getFullYear()}` };
    case 'fy': { const y = d.getMonth() >= 3 ? d.getFullYear() : d.getFullYear() - 1; return { from: `${y}-04-01`, to: t, label: `FY ${y}-${String(y + 1).slice(2)}` }; }
    case 'custom': return { from: cf || DateUtil.monthStart(t), to: ct || t, label: `${DateUtil.fmt(cf)} – ${DateUtil.fmt(ct)}` };
    default: return { from: '0000-01-01', to: '9999-12-31', label: 'All time' };
  }
}

/* ---------------- UI helpers ---------------- */
const AV_COLORS = ['#257de0', '#f47230', '#00a888', '#6a4ce2', '#e24d8b', '#0a8a3a', '#d28e05', '#ec4647'];
function avatar(name) {
  const n = String(name || '?').trim();
  const initials = n.split(/\s+/).slice(0, 2).map(w => w[0]).join('').toUpperCase();
  let h = 0; for (const ch of n) h = (h * 31 + ch.charCodeAt(0)) >>> 0;
  return `<span class="avatar" style="background:${AV_COLORS[h % AV_COLORS.length]}">${esc(initials)}</span>`;
}
function statusTag(s) {
  const map = {
    'Completed': 'good', 'Paid': 'good', 'Active': 'good',
    'In Progress': 'info', 'Sent': 'info', 'Review': 'violet', 'Proposal Sent': 'violet',
    'Lead': 'warn', 'On Hold': 'warn', 'Draft': '',
    'Overdue': 'bad', 'Cancelled': 'bad', 'Inactive': '',
  };
  return `<span class="tag ${map[s] ?? ''}">${esc(s)}</span>`;
}
function deltaTag(cur, prev) {
  const c = pctChange(cur, prev);
  return `<span class="delta ${c.dir}">${c.dir === 'up' ? icon('up', 16) : c.dir === 'down' ? icon('down', 16) : ''}${c.text}</span>`;
}
function toast(msg, type = 'ok') {
  const el = document.createElement('div');
  el.className = 'toast ' + type;
  el.innerHTML = icon(type === 'ok' ? 'check' : 'warn', 18) + esc(msg);
  $('#toasts').appendChild(el);
  setTimeout(() => { el.style.opacity = 0; el.style.transition = 'opacity .3s'; setTimeout(() => el.remove(), 300); }, 2600);
}
function options(list, selected, placeholder) {
  return (placeholder ? `<option value="">${esc(placeholder)}</option>` : '') +
    list.map(o => {
      const v = typeof o === 'object' ? o.value : o, l = typeof o === 'object' ? o.label : o;
      return `<option value="${esc(v)}" ${String(v) === String(selected ?? '') ? 'selected' : ''}>${esc(l)}</option>`;
    }).join('');
}
const clientOptions = sel => options([...S.data.clients].sort((a, b) => a.name.localeCompare(b.name)).map(c => ({ value: c.id, label: c.name + (c.company ? ' — ' + c.company : '') })), sel, 'Select client…');
const projectOptions = (clientId, sel) => options(S.data.projects.filter(p => !clientId || p.clientId === clientId).map(p => ({ value: p.id, label: p.name })), sel, 'No project (general payment)');
function emptyState(ic, title, text, btn) {
  return `<div class="card empty"><div class="e-ic">${icon(ic, 30)}</div><h3>${esc(title)}</h3><p>${esc(text)}</p>${btn || ''}</div>`;
}
function waLink(phone, text = '') {
  const p = String(phone || '').replace(/\D/g, '');
  if (!p) return '';
  const num = p.length === 10 ? '91' + p : p;
  return `https://wa.me/${num}${text ? '?text=' + encodeURIComponent(text) : ''}`;
}

/* ---------------- Sortable table ---------------- */
const tableState = {};
function dataTable(id, columns, rows, opts = {}) {
  const st = tableState[id] || (tableState[id] = { key: opts.sortKey || null, dir: opts.sortDir || 'desc' });
  const col = columns.find(c => c.key === st.key);
  if (col && col.sort) {
    rows = [...rows].sort((a, b) => {
      const va = col.sort(a), vb = col.sort(b);
      const r = typeof va === 'number' && typeof vb === 'number' ? va - vb : String(va).localeCompare(String(vb));
      return st.dir === 'asc' ? r : -r;
    });
  }
  if (!rows.length) return `<div class="empty-sm">${esc(opts.empty || 'Nothing to show')}</div>`;
  return `<div class="table-wrap"><table data-table="${id}">
    <thead><tr>${columns.map(c => `<th class="${c.sort ? 'sortable' : ''} ${c.cls || ''}" data-sort="${c.sort ? c.key : ''}">${esc(c.label)}${st.key === c.key ? (st.dir === 'asc' ? ' ↑' : ' ↓') : ''}</th>`).join('')}</tr></thead>
    <tbody>${rows.map(r => `<tr ${opts.rowAttr ? opts.rowAttr(r) : ''}>${columns.map(c => `<td class="${c.cls || ''}">${c.render(r)}</td>`).join('')}</tr>`).join('')}</tbody>
  </table></div>`;
}
document.addEventListener('click', e => {
  const th = e.target.closest('th[data-sort]');
  if (!th || !th.dataset.sort) return;
  const id = th.closest('table').dataset.table;
  const st = tableState[id] || (tableState[id] = {});
  if (st.key === th.dataset.sort) st.dir = st.dir === 'asc' ? 'desc' : 'asc';
  else { st.key = th.dataset.sort; st.dir = 'desc'; }
  App.render();
});

/* ---------------- Modal ---------------- */
const Modal = {
  open({ title, body, footer = '', wide = false, onMount }) {
    const back = $('#modal');
    back.innerHTML = `<div class="modal ${wide ? 'wide' : ''}" role="dialog" aria-modal="true">
      <div class="modal-h"><h2>${esc(title)}</h2><button class="btn ghost icon" data-close title="Close">${icon('close')}</button></div>
      <div class="modal-b">${body}</div>
      ${footer ? `<div class="modal-f">${footer}</div>` : ''}
    </div>`;
    back.classList.add('open');
    $$('[data-close]', back).forEach(b => b.addEventListener('click', () => this.close()));
    const first = $('input:not([type=hidden]), select, textarea', back);
    if (first) setTimeout(() => first.focus(), 50);
    onMount && onMount(back);
  },
  close() { const b = $('#modal'); b.classList.remove('open'); b.innerHTML = ''; },
  confirm(title, text, okLabel = 'Delete', onOk) {
    this.open({
      title, body: `<p style="margin:0 0 14px">${text}</p>`,
      footer: `<button class="btn" data-close>Cancel</button><button class="btn danger solid" id="m-ok">${esc(okLabel)}</button>`,
      onMount: b => $('#m-ok', b).addEventListener('click', () => { this.close(); onOk(); }),
    });
  },
};
$('#modal').addEventListener('mousedown', e => { if (e.target.id === 'modal') Modal.close(); });
document.addEventListener('keydown', e => { if (e.key === 'Escape') Modal.close(); });

function formData(form) {
  const o = {};
  new FormData(form).forEach((v, k) => { o[k] = typeof v === 'string' ? v.trim() : v; });
  return o;
}

/* ---------------- Forms ---------------- */
const Forms = {
  client(id) {
    const c = id ? S.get('clients', id) : { status: 'Active', source: 'Referral', since: today() };
    Modal.open({
      title: id ? 'Edit client' : 'Add new client',
      body: `<form id="f" class="form-grid">
        <div class="field"><label>Client name *</label><input name="name" required value="${esc(c.name)}" placeholder="e.g. Arun Kumar"></div>
        <div class="field"><label>Company / Business</label><input name="company" value="${esc(c.company)}" placeholder="e.g. Sri Murugan Textiles"></div>
        <div class="field"><label>Phone / WhatsApp</label><input name="phone" value="${esc(c.phone)}" placeholder="98765 43210"></div>
        <div class="field"><label>Email</label><input name="email" type="email" value="${esc(c.email)}"></div>
        <div class="field"><label>City</label><input name="city" value="${esc(c.city)}"></div>
        <div class="field"><label>GSTIN</label><input name="gstin" value="${esc(c.gstin)}"></div>
        <div class="field"><label>Lead source</label><select name="source">${options(CLIENT_SOURCES, c.source)}</select></div>
        <div class="field"><label>Status</label><select name="status">${options(CLIENT_STATUS, c.status)}</select></div>
        <div class="field"><label>Client since</label><input name="since" type="date" value="${esc(c.since || (c.createdAt || '').slice(0, 10) || today())}"></div>
        <div class="field"><label>Website / Social link</label><input name="website" value="${esc(c.website)}"></div>
        <div class="field full"><label>Address</label><input name="address" value="${esc(c.address)}"></div>
        <div class="field full"><label>Notes</label><textarea name="notes">${esc(c.notes)}</textarea></div>
      </form>`,
      footer: `<button class="btn" data-close>Cancel</button><button class="btn primary" id="save">${id ? 'Save changes' : 'Add client'}</button>`,
      onMount: b => $('#save', b).addEventListener('click', () => {
        const f = $('#f', b); if (!f.reportValidity()) return;
        const saved = S.upsert('clients', { ...(id ? { id } : {}), ...formData(f) });
        Modal.close(); toast(id ? 'Client updated' : 'Client added'); App.render();
        if (!id) App.lastCreatedClient = saved.id;
      }),
    });
  },

  project(id, preset = {}) {
    const p = id ? S.get('projects', id) : { status: 'In Progress', type: 'Website', startDate: today(), progress: 0, ...preset };
    if (!S.data.clients.length) { toast('Add a client first', 'err'); return Forms.client(); }
    Modal.open({
      title: id ? 'Edit project' : 'New project',
      body: `<form id="f" class="form-grid">
        <div class="field full"><label>Project name *</label><input name="name" required value="${esc(p.name)}" placeholder="e.g. Textile shop e-commerce website"></div>
        <div class="field"><label>Client *</label><select name="clientId" required>${clientOptions(p.clientId)}</select></div>
        <div class="field"><label>Service type</label><select name="type">${options(SERVICE_TYPES, p.type)}</select></div>
        <div class="field"><label>Project value (₹) *</label><input name="value" type="number" min="0" step="1" required value="${esc(p.value)}"></div>
        <div class="field"><label>Status</label><select name="status">${options(PROJECT_STATUS, p.status)}</select></div>
        <div class="field"><label>Start date</label><input name="startDate" type="date" value="${esc(p.startDate)}"></div>
        <div class="field"><label>Deadline</label><input name="deadline" type="date" value="${esc(p.deadline)}"></div>
        <div class="field full"><label>Progress: <span id="pv">${Number(p.progress || 0)}</span>%</label><input name="progress" type="range" min="0" max="100" step="5" value="${Number(p.progress || 0)}" style="padding:0"></div>
        <div class="field"><label>Tech stack</label><input name="tech" value="${esc(p.tech)}" placeholder="React, Node, WordPress…"></div>
        <div class="field"><label>Live URL</label><input name="url" value="${esc(p.url)}" placeholder="https://"></div>
        <div class="field full"><label>Notes / Scope</label><textarea name="notes">${esc(p.notes)}</textarea></div>
      </form>`,
      footer: `<button class="btn" data-close>Cancel</button><button class="btn primary" id="save">${id ? 'Save changes' : 'Create project'}</button>`,
      onMount: b => {
        const r = $('[name=progress]', b);
        r.addEventListener('input', () => { $('#pv', b).textContent = r.value; });
        $('[name=status]', b).addEventListener('change', e => { if (e.target.value === 'Completed') { r.value = 100; $('#pv', b).textContent = 100; } });
        $('#save', b).addEventListener('click', () => {
          const f = $('#f', b); if (!f.reportValidity()) return;
          const d = formData(f); d.value = Number(d.value); d.progress = Number(d.progress);
          S.upsert('projects', { ...(id ? { id } : {}), ...d });
          Modal.close(); toast(id ? 'Project updated' : 'Project created'); App.render();
        });
      },
    });
  },

  payment(id, preset = {}) {
    const p = id ? S.get('payments', id) : { date: today(), method: 'UPI', type: 'Advance', ...preset };
    if (!S.data.clients.length) { toast('Add a client first', 'err'); return Forms.client(); }
    Modal.open({
      title: id ? 'Edit payment' : 'Record payment received',
      body: `<form id="f" class="form-grid">
        <div class="field"><label>Client *</label><select name="clientId" required>${clientOptions(p.clientId)}</select></div>
        <div class="field"><label>Project</label><select name="projectId">${projectOptions(p.clientId, p.projectId)}</select></div>
        <div class="field"><label>Amount received (₹) *</label><input name="amount" type="number" min="1" step="1" required value="${esc(p.amount)}"></div>
        <div class="field"><label>Date *</label><input name="date" type="date" required value="${esc(p.date)}"></div>
        <div class="field"><label>Payment method</label><select name="method">${options(PAYMENT_METHODS, p.method)}</select></div>
        <div class="field"><label>Payment type</label><select name="type">${options(PAYMENT_TYPES, p.type)}</select></div>
        <div class="field full"><label>Reference / Transaction ID</label><input name="reference" value="${esc(p.reference)}" placeholder="UPI ref, cheque no…"></div>
        <div class="field full" id="bal-info"></div>
        <div class="field full"><label>Notes</label><textarea name="notes">${esc(p.notes)}</textarea></div>
      </form>`,
      footer: `<button class="btn" data-close>Cancel</button><button class="btn primary" id="save">${id ? 'Save changes' : 'Save payment'}</button>`,
      onMount: b => {
        const cSel = $('[name=clientId]', b), pSel = $('[name=projectId]', b), info = $('#bal-info', b);
        const showBal = () => {
          const pr = S.get('projects', pSel.value);
          if (!pr) { info.innerHTML = ''; return; }
          const bal = S.projectBalance(pr) + (id && p.projectId === pr.id ? Number(p.amount) : 0);
          info.innerHTML = `<div class="tag info plain" style="padding:8px 12px">Project value ${Money.fmt(pr.value)} · Received ${Money.fmt(S.projectPaid(pr.id))} · Balance due <b>&nbsp;${Money.fmt(bal)}</b>
            ${bal > 0 ? `<a href="#" id="fill-bal" style="margin-left:8px">Fill balance</a>` : ''}</div>`;
          const fb = $('#fill-bal', b);
          fb && fb.addEventListener('click', ev => { ev.preventDefault(); $('[name=amount]', b).value = bal; $('[name=type]', b).value = 'Final'; });
        };
        cSel.addEventListener('change', () => { pSel.innerHTML = projectOptions(cSel.value, ''); showBal(); });
        pSel.addEventListener('change', showBal);
        showBal();
        $('#save', b).addEventListener('click', () => {
          const f = $('#f', b); if (!f.reportValidity()) return;
          const d = formData(f); d.amount = Number(d.amount);
          S.upsert('payments', { ...(id ? { id } : {}), ...d });
          const pr = S.get('projects', d.projectId);
          Modal.close();
          toast(`${Money.fmt(d.amount)} payment saved` + (pr && S.projectBalance(pr) === 0 ? ' — project fully paid!' : ''));
          App.render();
        });
      },
    });
  },

  expense(id) {
    const x = id ? S.get('expenses', id) : { date: today(), category: 'Software / Tools' };
    Modal.open({
      title: id ? 'Edit expense' : 'Add expense',
      body: `<form id="f" class="form-grid">
        <div class="field"><label>Amount (₹) *</label><input name="amount" type="number" min="1" required value="${esc(x.amount)}"></div>
        <div class="field"><label>Date *</label><input name="date" type="date" required value="${esc(x.date)}"></div>
        <div class="field"><label>Category</label><select name="category">${options(EXPENSE_CATEGORIES, x.category)}</select></div>
        <div class="field"><label>Paid to / Vendor</label><input name="vendor" value="${esc(x.vendor)}"></div>
        <div class="field full"><label>Notes</label><textarea name="notes">${esc(x.notes)}</textarea></div>
      </form>`,
      footer: `<button class="btn" data-close>Cancel</button><button class="btn primary" id="save">${id ? 'Save changes' : 'Add expense'}</button>`,
      onMount: b => $('#save', b).addEventListener('click', () => {
        const f = $('#f', b); if (!f.reportValidity()) return;
        const d = formData(f); d.amount = Number(d.amount);
        S.upsert('expenses', { ...(id ? { id } : {}), ...d });
        Modal.close(); toast('Expense saved'); App.render();
      }),
    });
  },

  invoice(id, preset = {}) {
    if (!S.data.clients.length) { toast('Add a client first', 'err'); return Forms.client(); }
    const inv = id ? JSON.parse(JSON.stringify(S.get('invoices', id))) : {
      number: S.nextInvoiceNumber(), date: today(), dueDate: DateUtil.addDays(today(), 15), status: 'Draft',
      taxRate: S.data.settings.taxRate, discount: 0, items: [{ desc: '', qty: 1, rate: 0 }], notes: 'Thank you for your business!', ...preset,
    };
    const itemRow = (it = {}) => `<tr><td style="width:55%"><input data-k="desc" value="${esc(it.desc)}" placeholder="Description"></td>
      <td><input data-k="qty" type="number" min="0" step="any" value="${esc(it.qty ?? 1)}"></td>
      <td><input data-k="rate" type="number" min="0" step="any" value="${esc(it.rate ?? 0)}"></td>
      <td class="right num it-amt"></td><td><button type="button" class="btn ghost icon sm rm">${icon('trash', 16)}</button></td></tr>`;
    Modal.open({
      title: id ? `Edit invoice ${inv.number}` : 'Create invoice', wide: true,
      body: `<form id="f" class="form-grid">
        <div class="field"><label>Invoice number</label><input name="number" required value="${esc(inv.number)}"></div>
        <div class="field"><label>Status</label><select name="status">${options(INVOICE_STATUS, inv.status)}</select></div>
        <div class="field"><label>Client *</label><select name="clientId" required>${clientOptions(inv.clientId)}</select></div>
        <div class="field"><label>Project</label><select name="projectId">${projectOptions(inv.clientId, inv.projectId).replace('No project (general payment)', 'No project')}</select></div>
        <div class="field"><label>Invoice date</label><input name="date" type="date" value="${esc(inv.date)}"></div>
        <div class="field"><label>Due date</label><input name="dueDate" type="date" value="${esc(inv.dueDate)}"></div>
        <div class="field full"><label>Line items</label>
          <table class="items-table"><thead><tr><th>Description</th><th>Qty</th><th>Rate (₹)</th><th class="right">Amount</th><th></th></tr></thead>
          <tbody id="items">${inv.items.map(itemRow).join('')}</tbody></table>
          <button type="button" class="btn sm" id="add-item" style="margin-top:6px">${icon('plus', 16)} Add line</button>
          <button type="button" class="btn sm" id="split-toggle" style="margin-top:6px">Split website amount</button>
          <div class="split-box hidden" id="split-box">
            <div class="split-head"><label>Total website amount (₹)</label><input id="split-total" type="number" min="0" step="any" placeholder="e.g. 30000"></div>
            <table class="items-table"><thead><tr><th>Component</th><th>%</th><th class="right">Amount (₹)</th><th></th></tr></thead>
            <tbody id="split-rows"></tbody></table>
            <div class="split-foot">
              <button type="button" class="btn sm" id="split-add">${icon('plus', 16)} Add component</button>
              <span class="small muted" id="split-sum"></span>
              <span class="spacer"></span>
              <button type="button" class="btn sm primary" id="split-apply">Add to bill</button>
            </div>
          </div>
        </div>
        <div class="field"><label>Discount (₹)</label><input name="discount" type="number" min="0" value="${esc(inv.discount || 0)}"></div>
        <div class="field"><label>GST / Tax rate (%)</label><input name="taxRate" type="number" min="0" step="any" value="${esc(inv.taxRate)}"></div>
        <div class="field full"><div class="inv-totals" id="totals"></div></div>
        <div class="field full"><label>Notes / Terms</label><textarea name="notes">${esc(inv.notes)}</textarea></div>
      </form>`,
      footer: `<button class="btn" data-close>Cancel</button><button class="btn primary" id="save">${id ? 'Save invoice' : 'Create invoice'}</button>`,
      onMount: b => {
        const f = $('#f', b), body = $('#items', b);
        const readItems = () => $$('tr', body).map(tr => ({ desc: $('[data-k=desc]', tr).value.trim(), qty: Number($('[data-k=qty]', tr).value), rate: Number($('[data-k=rate]', tr).value) }));
        const recalc = () => {
          $$('tr', body).forEach(tr => { $('.it-amt', tr).textContent = Money.fmt(Number($('[data-k=qty]', tr).value) * Number($('[data-k=rate]', tr).value)); });
          const t = S.invoiceTotals({ items: readItems(), discount: $('[name=discount]', b).value, taxRate: $('[name=taxRate]', b).value });
          $('#totals', b).innerHTML = `<div><span>Subtotal</span><span class="num">${Money.fmt(t.sub)}</span></div>
            ${t.disc ? `<div><span>Discount</span><span class="num">− ${Money.fmt(t.disc)}</span></div>` : ''}
            <div><span>GST (${Number($('[name=taxRate]', b).value || 0)}%)</span><span class="num">${Money.fmt(t.tax)}</span></div>
            <div class="grand"><span>Total</span><span class="num">${Money.fmt(t.total)}</span></div>`;
        };
        b.addEventListener('input', recalc);
        $('#add-item', b).addEventListener('click', () => { body.insertAdjacentHTML('beforeend', itemRow()); recalc(); });
        body.addEventListener('click', e => { if (e.target.closest('.rm') && $$('tr', body).length > 1) { e.target.closest('tr').remove(); recalc(); } });
        // ---- Split website amount into server, database, domain… ----
        const sBox = $('#split-box', b), sRows = $('#split-rows', b), sTotal = $('#split-total', b);
        const splitRow = (r = {}) => `<tr><td style="width:55%"><input data-s="desc" value="${esc(r.desc || '')}" placeholder="Component (e.g. Server)"></td>
          <td><input data-s="pct" type="number" min="0" step="any" value="${esc(r.pct ?? 0)}"></td>
          <td><input data-s="amt" type="number" min="0" step="any"></td>
          <td><button type="button" class="btn ghost icon sm rm-s">${icon('trash', 16)}</button></td></tr>`;
        const splitTotal = () => Number(sTotal.value || 0);
        const splitSum = () => {
          const pct = $$('[data-s=pct]', sRows).reduce((s, i) => s + Number(i.value || 0), 0);
          const amt = $$('[data-s=amt]', sRows).reduce((s, i) => s + Number(i.value || 0), 0);
          const ok = Math.abs(pct - 100) < 0.01;
          $('#split-sum', b).innerHTML = `Total: <b style="color:${ok ? 'inherit' : 'var(--bad)'}">${+pct.toFixed(2)}%</b> · ${Money.fmt(amt)}${ok ? '' : ' (should be 100%)'}`;
        };
        // Amounts from % — rounded to the rupee; any rounding difference goes on the first row so the total matches exactly
        const amtsFromPct = () => {
          const tot = splitTotal(), trs = $$('tr', sRows);
          const amts = trs.map(tr => Math.round(tot * Number($('[data-s=pct]', tr).value || 0) / 100));
          const pctSum = trs.reduce((s, tr) => s + Number($('[data-s=pct]', tr).value || 0), 0);
          if (trs.length && Math.abs(pctSum - 100) < 0.01) amts[0] += tot - amts.reduce((s, a) => s + a, 0);
          trs.forEach((tr, i) => { $('[data-s=amt]', tr).value = tot ? amts[i] : ''; });
          splitSum();
        };
        sRows.innerHTML = (S.data.settings.websiteSplit || DEFAULT_DATA().settings.websiteSplit).map(splitRow).join('');
        $('#split-toggle', b).addEventListener('click', () => {
          sBox.classList.toggle('hidden');
          if (!sBox.classList.contains('hidden')) {
            if (!sTotal.value) { const pr = S.get('projects', $('[name=projectId]', b).value); if (pr) sTotal.value = S.projectBalance(pr) || pr.value; }
            amtsFromPct(); sTotal.focus();
          }
        });
        sTotal.addEventListener('input', amtsFromPct);
        sRows.addEventListener('input', e => {
          if (e.target.dataset.s === 'pct') amtsFromPct();
          if (e.target.dataset.s === 'amt') { // typed an amount → update its %
            const tot = splitTotal();
            if (tot) $('[data-s=pct]', e.target.closest('tr')).value = +(Number(e.target.value || 0) / tot * 100).toFixed(2);
            splitSum();
          }
        });
        sRows.addEventListener('click', e => { if (e.target.closest('.rm-s') && $$('tr', sRows).length > 1) { e.target.closest('tr').remove(); amtsFromPct(); } });
        $('#split-add', b).addEventListener('click', () => { sRows.insertAdjacentHTML('beforeend', splitRow()); splitSum(); });
        $('#split-apply', b).addEventListener('click', () => {
          const parts = $$('tr', sRows).map(tr => ({ desc: $('[data-s=desc]', tr).value.trim(), pct: Number($('[data-s=pct]', tr).value || 0), amt: Number($('[data-s=amt]', tr).value || 0) }))
            .filter(r => r.desc && r.amt > 0);
          if (!splitTotal() || !parts.length) { toast('Enter the website amount and at least one component', 'err'); return; }
          // Drop empty bill lines, then add one line per component
          $$('tr', body).forEach(tr => { if (!$('[data-k=desc]', tr).value.trim() && !Number($('[data-k=rate]', tr).value)) tr.remove(); });
          body.insertAdjacentHTML('beforeend', parts.map(r => itemRow({ desc: r.desc, qty: 1, rate: r.amt })).join(''));
          // Remember these components and % for next time
          S.data.settings.websiteSplit = parts.map(r => ({ desc: r.desc, pct: r.pct }));
          S.save();
          sBox.classList.add('hidden'); recalc();
          toast(`Added ${parts.length} lines to the bill`);
        });

        const cSel = $('[name=clientId]', b), pSel = $('[name=projectId]', b);
        cSel.addEventListener('change', () => { pSel.innerHTML = projectOptions(cSel.value, '').replace('No project (general payment)', 'No project'); });
        pSel.addEventListener('change', () => {
          const pr = S.get('projects', pSel.value);
          const first = $('tr', body);
          if (pr && first && !$('[data-k=desc]', first).value) {
            $('[data-k=desc]', first).value = `${pr.name} — ${pr.type}`;
            $('[data-k=rate]', first).value = S.projectBalance(pr) || pr.value;
            recalc();
          }
        });
        recalc();
        $('#save', b).addEventListener('click', () => {
          if (!f.reportValidity()) return;
          const d = formData(f);
          const items = readItems().filter(i => i.desc || i.rate);
          if (!items.length) { toast('Add at least one line item', 'err'); return; }
          S.upsert('invoices', { ...(id ? { id } : {}), ...d, items, taxRate: Number(d.taxRate), discount: Number(d.discount) });
          Modal.close(); toast(id ? 'Invoice updated' : 'Invoice created'); App.render();
        });
      },
    });
  },
};

/* ---------------- Invoice view / print ---------------- */
function viewInvoice(id) {
  const inv = S.get('invoices', id), c = S.get('clients', inv.clientId) || {}, st = S.data.settings;
  const t = S.invoiceTotals(inv), status = Calc.invoiceStatus(inv);
  Modal.open({
    title: `Invoice ${inv.number}`, wide: true,
    body: `<div id="print-area"><div class="invoice-doc">
      <div class="inv-top">
        <div class="inv-brand"><div class="brand-logo">JN</div>
          <div><b style="font-size:18px">${esc(st.companyName)}</b><div style="color:#666">${esc(st.tagline)}</div>
          <div style="color:#666;font-size:12px">${esc(st.address)}${st.phone ? ' · ' + esc(st.phone) : ''}${st.email ? ' · ' + esc(st.email) : ''}</div>
          ${st.gstin ? `<div style="color:#666;font-size:12px">GSTIN: ${esc(st.gstin)}</div>` : ''}</div></div>
        <div style="text-align:right"><h1>INVOICE</h1><div><b>${esc(inv.number)}</b></div><div style="margin-top:4px">${statusTag(status)}</div></div>
      </div>
      <div class="inv-meta">
        <div><div style="color:#888;font-size:11px;text-transform:uppercase;letter-spacing:1px">Bill to</div>
          <b style="font-size:15px">${esc(c.name)}</b><div>${esc(c.company)}</div><div style="color:#666">${esc(c.address || c.city || '')}</div>
          <div style="color:#666">${esc(c.phone || '')} ${esc(c.email || '')}</div>${c.gstin ? `<div style="color:#666">GSTIN: ${esc(c.gstin)}</div>` : ''}</div>
        <div style="text-align:right"><div><span style="color:#888">Invoice date:</span> <b>${DateUtil.fmt(inv.date)}</b></div>
          <div><span style="color:#888">Due date:</span> <b>${DateUtil.fmt(inv.dueDate)}</b></div>
          ${inv.projectId ? `<div><span style="color:#888">Project:</span> ${esc(S.projectName(inv.projectId))}</div>` : ''}</div>
      </div>
      <table><thead><tr><th>#</th><th>Description</th><th class="right">Qty</th><th class="right">Rate</th><th class="right">Amount</th></tr></thead>
      <tbody>${inv.items.map((it, i) => `<tr><td>${i + 1}</td><td>${esc(it.desc)}</td><td class="right">${it.qty}</td><td class="right num">${Money.fmt(it.rate)}</td><td class="right num">${Money.fmt(it.qty * it.rate)}</td></tr>`).join('')}</tbody></table>
      <div class="inv-totals" style="margin-top:14px">
        <div><span>Subtotal</span><span>${Money.fmt(t.sub)}</span></div>
        ${t.disc ? `<div><span>Discount</span><span>− ${Money.fmt(t.disc)}</span></div>` : ''}
        ${inv.taxRate ? `<div><span>CGST (${inv.taxRate / 2}%)</span><span>${Money.fmt(t.tax / 2)}</span></div><div><span>SGST (${inv.taxRate / 2}%)</span><span>${Money.fmt(t.tax / 2)}</span></div>` : ''}
        <div class="grand"><span>Total</span><span>${Money.fmt(t.total)}</span></div>
      </div>
      <div class="inv-foot"><div>${st.bankDetails ? `<b>Payment details</b><div style="white-space:pre-line">${esc(st.bankDetails)}</div>` : ''}${inv.notes ? `<div style="margin-top:8px">${esc(inv.notes)}</div>` : ''}</div>
        <div style="text-align:right;align-self:flex-end"><div style="margin-top:30px;border-top:1px solid #999;padding-top:4px">Authorised signatory<br><b>${esc(st.companyName)}</b></div></div></div>
    </div></div>`,
    footer: `${c.phone ? `<a class="btn" target="_blank" href="${waLink(c.phone, `Hi ${c.name}, invoice ${inv.number} for ${Money.fmt(t.total)} from ${st.companyName}. Due on ${DateUtil.fmt(inv.dueDate)}. Thank you!`)}">${icon('whatsapp', 16)} WhatsApp</a>` : ''}
      <button class="btn" id="edit-inv">${icon('edit', 16)} Edit</button>
      <button class="btn primary" id="print-inv">${icon('print', 16)} Print / Save PDF</button>`,
    onMount: b => {
      $('#edit-inv', b).addEventListener('click', () => Forms.invoice(id));
      $('#print-inv', b).addEventListener('click', () => {
        document.body.classList.add('printing-invoice');
        window.print();
        setTimeout(() => document.body.classList.remove('printing-invoice'), 500);
      });
    },
  });
}

function markInvoicePaid(id) {
  const inv = S.get('invoices', id), t = S.invoiceTotals(inv);
  Modal.open({
    title: `Mark ${inv.number} as paid`,
    body: `<p style="margin-top:0">Invoice total: <b>${Money.fmt(t.total)}</b></p>
      <label style="display:flex;gap:8px;align-items:center;font-weight:500;color:var(--text)"><input type="checkbox" id="rec" checked style="width:auto"> Also record a payment entry of ${Money.fmt(t.total)} for today</label>
      <div class="field" style="margin-top:12px"><label>Payment method</label><select id="meth">${options(PAYMENT_METHODS, 'UPI')}</select></div>`,
    footer: `<button class="btn" data-close>Cancel</button><button class="btn primary" id="ok">Mark paid</button>`,
    onMount: b => $('#ok', b).addEventListener('click', () => {
      S.upsert('invoices', { id, status: 'Paid', paidDate: today() });
      if ($('#rec', b).checked) S.upsert('payments', { clientId: inv.clientId, projectId: inv.projectId || '', amount: Math.round(t.total), date: today(), method: $('#meth', b).value, type: 'Full Payment', reference: inv.number, notes: 'Invoice ' + inv.number });
      Modal.close(); toast('Invoice marked as paid'); App.render();
    }),
  });
}

/* ---------------- Views ---------------- */
const Views = {};

/* ===== DASHBOARD ===== */
Views.dashboard = () => {
  const t = today(), g = S.data.goals;
  const d = DateUtil.parse(t);
  const yest = DateUtil.addDays(t, -1);
  const ws = DateUtil.weekStart(t), lws = DateUtil.addDays(ws, -7), lwSame = DateUtil.addDays(t, -7);
  const ms = DateUtil.monthStart(t), lms = DateUtil.addMonths(t, -1);
  const dayOfMonth = d.getDate(), dim = DateUtil.daysInMonth(t);
  const lmSameEnd = DateUtil.addDays(lms, Math.min(dayOfMonth, DateUtil.daysInMonth(lms)) - 1);
  const ys = `${d.getFullYear()}-01-01`;

  const rToday = Calc.revenue(t, t), rYest = Calc.revenue(yest, yest);
  const rWeek = Calc.revenue(ws, t), rLastWeek = Calc.revenue(lws, lwSame);
  const rMonth = Calc.revenue(ms, t), rLastMonthSame = Calc.revenue(lms, lmSameEnd), rLastMonthFull = Calc.revenue(lms, DateUtil.monthEnd(lms));
  const eMonth = Calc.expenses(ms, t), eLastMonthSame = Calc.expenses(lms, lmSameEnd);
  const rYear = Calc.revenue(ys, t);
  const dues = Calc.pendingDues(), totalDue = sum(dues, p => p.balance);
  const activeProjects = S.data.projects.filter(p => ['In Progress', 'Review'].includes(p.status));
  const newClientsMonth = Calc.newClients(ms, t);
  const overdue = Calc.overdueInvoices();
  const pipeline = S.data.projects.filter(p => ['Lead', 'Proposal Sent'].includes(p.status));

  const mGoal = S.monthlyGoal(DateUtil.monthKey(t));
  const remainingDays = dim - dayOfMonth + 1;
  const needPerDay = Math.max(0, mGoal - rMonth) / remainingDays;
  const projected = dayOfMonth ? (rMonth / dayOfMonth) * dim : 0;
  const daysLeftWeek = 7 - ((d.getDay() + 6) % 7);

  const greeting = d.getHours() < 12 ? 'Good morning' : d.getHours() < 17 ? 'Good afternoon' : 'Good evening';
  const name = S.data.settings.ownerName ? ', ' + S.data.settings.ownerName.split(' ')[0] : '';

  const kpi = (ic, color, label, value, foot) => `<div class="card kpi"><div class="k-top"><span class="k-ic ${color}">${icon(ic, 18)}</span>${label}</div><div class="k-val">${value}</div><div class="k-foot">${foot}</div></div>`;
  const goalRow = (label, got, goal, foot) => {
    const p = goal ? Math.min(100, (got / goal) * 100) : 0;
    return `<div class="goal"><div class="goal-h"><b>${label}</b><span class="gv">${Money.fmt(got)} <span class="muted small">/ ${Money.fmt(goal, true)}</span></span></div>
      <div class="progress ${got >= goal && goal ? 'done' : ''}"><div style="width:${p}%"></div></div>
      <div class="goal-f"><span>${goal ? Math.round((got / goal) * 100) : 0}% achieved</span><span>${foot}</span></div></div>`;
  };

  const recent = [...S.data.payments].sort((a, b) => (b.date + (b.createdAt || '')).localeCompare(a.date + (a.createdAt || ''))).slice(0, 7);
  const deadlines = S.data.projects.filter(p => ['In Progress', 'Review'].includes(p.status) && p.deadline)
    .sort((a, b) => a.deadline.localeCompare(b.deadline)).slice(0, 6);

  if (!S.data.clients.length && !S.data.payments.length) {
    return `<div class="hero"><div><h2>Welcome to ${esc(S.data.settings.companyName)} Tracker</h2><p>Track clients, projects, payments, revenue and goals — all in one place.</p></div></div>
      ${emptyState('dashboard', 'Let\'s get started', 'Add your first client and payment, or load demo data to explore every feature.',
      `<div class="btn-row" style="justify-content:center"><button class="btn primary" data-act="add-client">${icon('plus', 16)} Add first client</button><button class="btn" data-act="load-sample">Load demo data</button></div>`)}`;
  }

  return `
  <div class="hero">
    <div>
      <p>${greeting}${esc(name)} · ${d.toLocaleDateString('en-IN', { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' })}</p>
      <div class="hero-num">${Money.fmt(rMonth)}</div>
      <p>collected in ${DateUtil.monthLabel(DateUtil.monthKey(t), true)} · ${pct(rMonth, mGoal)}% of ${Money.fmt(mGoal, true)} goal</p>
      <div class="btn-row" style="margin-top:14px">
        <button class="btn" data-act="add-payment">${icon('plus', 16)} Payment</button>
        <button class="btn" data-act="add-client">${icon('plus', 16)} Client</button>
        <button class="btn" data-act="add-project">${icon('plus', 16)} Project</button>
        <button class="btn" data-act="add-invoice">${icon('plus', 16)} Invoice</button>
      </div>
    </div>
    <div class="hero-side">
      <div><div class="hs-label">Today</div><div class="hs-val">${Money.fmt(rToday)}</div></div>
      <div><div class="hs-label">This week</div><div class="hs-val">${Money.fmt(rWeek)}</div></div>
      <div><div class="hs-label">Need / day to hit goal</div><div class="hs-val">${rMonth >= mGoal ? 'Goal hit!' : Money.fmt(needPerDay)}</div></div>
      <div><div class="hs-label">Projected month-end</div><div class="hs-val">${Money.fmt(projected, true)}</div></div>
    </div>
  </div>

  <div class="grid g-4 mb">
    ${kpi('payments', 'c-blue', "Today's revenue", Money.fmt(rToday), `${deltaTag(rToday, rYest)} vs yesterday (${Money.fmt(rYest, true)})`)}
    ${kpi('reports', 'c-violet', 'This week', Money.fmt(rWeek), `${deltaTag(rWeek, rLastWeek)} vs same days last week`)}
    ${kpi('goals', 'c-green', 'This month', Money.fmt(rMonth), `${deltaTag(rMonth, rLastMonthSame)} vs ${DateUtil.monthLabel(DateUtil.monthKey(lms))} (same days)`)}
    ${kpi('expenses', 'c-aqua', 'Net profit (month)', Money.fmt(rMonth - eMonth), `Expenses ${Money.fmt(eMonth, true)} · margin ${rMonth ? Math.round(((rMonth - eMonth) / rMonth) * 100) : 0}%`)}
    ${kpi('warn', 'c-orange', 'Pending dues', Money.fmt(totalDue), `${dues.length} project${dues.length === 1 ? '' : 's'} with balance · <a href="#projects">view</a>`)}
    ${kpi('projects', 'c-violet', 'Active projects', activeProjects.length, `${pipeline.length} in pipeline · worth ${Money.fmt(sum(pipeline, p => p.value), true)}`)}
    ${kpi('clients', 'c-blue', 'Total clients', S.data.clients.length, `<b>+${newClientsMonth}</b> new this month · goal ${g.newClientsMonthly}`)}
    ${kpi('invoices', overdue.length ? 'c-red' : 'c-green', 'Overdue invoices', overdue.length, overdue.length ? `${Money.fmt(sum(overdue, i => S.invoiceTotals(i).total))} to follow up · <a href="#invoices">view</a>` : 'All invoices on track')}
  </div>

  <div class="grid g-2-1 mb">
    <div class="card"><div class="card-h"><div><h3>Daily revenue — last 30 days</h3><div class="sub">Dashed line = daily goal (${Money.fmt(g.daily)})</div></div>
      <div class="right"><span class="muted small">30-day total</span> <b>${Money.fmt(Calc.revenue(DateUtil.addDays(t, -29), t))}</b></div></div>
      <div class="card-b"><div class="chart" id="ch-daily"></div></div></div>
    <div class="card"><div class="card-h"><h3>Goal tracker</h3><a class="right small" href="#goals">Edit goals</a></div>
      <div class="card-b">
        ${goalRow('Today', rToday, g.daily, rToday >= g.daily ? '✓ Daily goal hit' : `${Money.fmt(g.daily - rToday)} to go`)}
        ${goalRow('This week', rWeek, g.weekly, `${daysLeftWeek} day${daysLeftWeek > 1 ? 's' : ''} left`)}
        ${goalRow('This month', rMonth, mGoal, `${remainingDays} days left · ${Money.fmt(needPerDay, true)}/day`)}
        ${goalRow(`Year ${d.getFullYear()}`, rYear, g.yearly, `Projected ${Money.fmt((rYear / (DateUtil.diffDays(ys, t) + 1)) * 365, true)}`)}
      </div></div>
  </div>

  <div class="grid g-2-1 mb">
    <div class="card"><div class="card-h"><div><h3>Month progress — ${DateUtil.monthLabel(DateUtil.monthKey(t), true)}</h3><div class="sub">Cumulative revenue vs goal pace and last month</div></div></div>
      <div class="card-b"><div class="chart" id="ch-cum"></div></div></div>
    <div class="card"><div class="card-h"><div><h3>Collection calendar</h3><div class="sub">Each day shaded by revenue vs daily goal</div></div></div>
      <div class="card-b">${calendarHeat(t)}</div></div>
  </div>

  <div class="grid g-2-1 mb">
    <div class="card"><div class="card-h"><div><h3>Revenue vs expenses — last 12 months</h3><div class="sub">Last month: ${Money.fmt(rLastMonthFull)}</div></div></div>
      <div class="card-b"><div class="chart" id="ch-12m"></div></div></div>
    <div class="card"><div class="card-h"><div><h3>Revenue by service</h3><div class="sub">This financial year</div></div></div>
      <div class="card-b" id="ch-service"></div></div>
  </div>

  <div class="grid g-3">
    <div class="card"><div class="card-h"><h3>Recent payments</h3><a class="right small" href="#payments">View all</a></div>
      <div class="card-b"><div class="list">${recent.length ? recent.map(p => `<div class="li">${avatar(S.clientName(p.clientId))}<div class="li-main"><b>${esc(S.clientName(p.clientId))}</b><small>${esc(p.projectId ? S.projectName(p.projectId) : p.type)} · ${esc(p.method)}</small></div>
        <div class="li-amt">${Money.fmt(p.amount)}<small>${p.date === t ? 'Today' : DateUtil.fmtShort(p.date)}</small></div></div>`).join('') : '<div class="empty-sm">No payments yet</div>'}</div></div></div>
    <div class="card"><div class="card-h"><h3>Pending dues</h3><span class="right tag warn">${Money.fmt(totalDue, true)}</span></div>
      <div class="card-b"><div class="list">${dues.slice(0, 7).map(p => {
        const c = S.get('clients', p.clientId) || {};
        return `<div class="li"><div class="li-main"><b>${esc(p.name)}</b><small>${esc(c.name || '')} · paid ${pct(p.paid, p.value)}%</small></div>
        <div class="li-amt">${Money.fmt(p.balance)}<small><a href="#" data-act="add-payment" data-client="${p.clientId}" data-project="${p.id}">+ Record</a>${c.phone ? ` · <a target="_blank" href="${waLink(c.phone, `Hi ${c.name}, gentle reminder: balance of ${Money.fmt(p.balance)} is pending for "${p.name}". Thank you! — ${S.data.settings.companyName}`)}">Remind</a>` : ''}</small></div></div>`;
      }).join('') || '<div class="empty-sm">No pending dues 🎉</div>'}</div></div></div>
    <div class="card"><div class="card-h"><h3>Upcoming deadlines</h3><a class="right small" href="#projects">Projects</a></div>
      <div class="card-b"><div class="list">${deadlines.map(p => {
        const left = DateUtil.diffDays(t, p.deadline);
        return `<div class="li"><div class="li-main"><b>${esc(p.name)}</b><small>${esc(S.clientName(p.clientId))} · ${p.progress || 0}% done</small></div>
        <div class="li-amt">${left < 0 ? `<span class="tag bad">${-left}d late</span>` : left <= 3 ? `<span class="tag warn">${left === 0 ? 'Today' : left + 'd left'}</span>` : `<span class="tag plain">${left}d left</span>`}<small>${DateUtil.fmtShort(p.deadline)}</small></div></div>`;
      }).join('') || '<div class="empty-sm">No active deadlines</div>'}</div></div></div>
  </div>`;
};
Views.dashboard.after = () => {
  const t = today(), g = S.data.goals;
  if (!$('#ch-daily')) return;
  const from = DateUtil.addDays(t, -29), map = Calc.dailyMap(from, t);
  const days = [...Array(30)].map((_, i) => DateUtil.addDays(from, i));
  Charts.bar($('#ch-daily'), {
    labels: days.map(x => DateUtil.parse(x).getDate()), tipLabels: days.map(x => `${DateUtil.weekday(x)}, ${DateUtil.fmt(x)}`),
    series: [{ name: 'Revenue', color: 'var(--series-1)', values: days.map(x => map[x] || 0) }],
    ref: g.daily ? { value: g.daily, label: 'Daily goal' } : null,
  });
  // cumulative
  const ms = DateUtil.monthStart(t), dim = DateUtil.daysInMonth(t), dom = DateUtil.parse(t).getDate();
  const lms = DateUtil.addMonths(t, -1), lmDim = DateUtil.daysInMonth(lms);
  const cm = Calc.dailyMap(ms, t), lm = Calc.dailyMap(lms, DateUtil.monthEnd(lms));
  const goal = S.monthlyGoal(DateUtil.monthKey(t));
  let a = 0, b = 0; const cur = [], last = [], pace = [];
  for (let i = 1; i <= dim; i++) {
    const ds = DateUtil.addDays(ms, i - 1);
    a += cm[ds] || 0; cur.push(i <= dom ? a : null);
    if (i <= lmDim) { b += lm[DateUtil.addDays(lms, i - 1)] || 0; } last.push(i <= lmDim ? b : null);
    pace.push(Math.round((goal / dim) * i));
  }
  Charts.line($('#ch-cum'), {
    labels: [...Array(dim)].map((_, i) => i + 1), tipLabels: [...Array(dim)].map((_, i) => 'Day ' + (i + 1)),
    series: [
      { name: 'This month', color: 'var(--series-1)', values: cur, area: true, endLabel: true },
      { name: 'Last month', color: 'var(--series-2)', values: last },
      { name: 'Goal pace', color: 'var(--text-3)', values: pace, dashed: true },
    ],
  });
  const rev = Calc.monthly(12), exp = Calc.monthly(12, S.data.expenses);
  Charts.bar($('#ch-12m'), {
    labels: rev.keys.map(k => DateUtil.monthLabel(k)), tipLabels: rev.keys.map(k => DateUtil.monthLabel(k, true)),
    series: [{ name: 'Revenue', color: 'var(--series-1)', values: rev.values }, { name: 'Expenses', color: 'var(--series-2)', values: exp.values }],
  });
  const fy = periodRange('fy');
  const payFy = S.data.payments.filter(p => DateUtil.inRange(p.date, fy.from, fy.to));
  Charts.hbar($('#ch-service'), { items: Calc.groupBy(payFy, p => (S.get('projects', p.projectId) || {}).type || (p.type === 'AMC / Renewal' ? 'Maintenance / AMC' : 'Other')).slice(0, 8) });
};

function calendarHeat(t) {
  const ms = DateUtil.monthStart(t), dim = DateUtil.daysInMonth(t), map = Calc.dailyMap(ms, DateUtil.monthEnd(t));
  const goal = S.data.goals.daily || 1;
  const steps = ['#cce3fd', '#84b9f3', '#338ced', '#1b64be', '#0e3d7e'];
  const lvl = v => (v <= 0 ? -1 : v < goal * 0.25 ? 0 : v < goal * 0.5 ? 1 : v < goal ? 2 : v < goal * 2 ? 3 : 4);
  const offset = (DateUtil.parse(ms).getDay() + 6) % 7;
  let h = '<div class="cal">' + ['M', 'T', 'W', 'T', 'F', 'S', 'S'].map(x => `<div class="ch">${x}</div>`).join('');
  for (let i = 0; i < offset; i++) h += '<div></div>';
  for (let i = 1; i <= dim; i++) {
    const ds = DateUtil.addDays(ms, i - 1), v = map[ds] || 0, l = lvl(v);
    const future = ds > t;
    h += `<div class="cd ${ds === t ? 'today' : ''} ${l >= 2 ? 'dark' : ''}" style="${l >= 0 ? `background:${steps[l]}` : ''}${future ? ';opacity:.45' : ''}" data-tip="${esc(DateUtil.fmt(ds))}" data-val="${v}">${i}</div>`;
  }
  h += '</div><div class="cal-legend">No sales <i style="background:var(--surface-2);border:1px solid var(--border)"></i>' + steps.map(s => `<i style="background:${s}"></i>`).join('') + ' 2× goal</div>';
  return h;
}
document.addEventListener('mousemove', e => {
  const c = e.target.closest('.cd[data-tip]');
  if (!c) return;
  const v = Number(c.dataset.val), g = S.data.goals.daily;
  Charts.showTip(`<b>${esc(c.dataset.tip)}</b><div class="tr">Revenue<span>${Money.fmt(v)}</span></div><div class="tr muted">vs daily goal<span>${g ? Math.round((v / g) * 100) : 0}%</span></div>`, e);
});
document.addEventListener('mouseout', e => { if (e.target.closest && e.target.closest('.cd[data-tip]')) Charts.hideTip(); });

/* ===== CLIENTS ===== */
const ui = { clientQ: '', clientStatus: '', clientSource: '', projQ: '', projStatus: '', projType: '', projView: 'table',
  payPeriod: 'month', payFrom: '', payTo: '', payMethod: '', payQ: '', invStatus: '', invQ: '',
  expPeriod: 'month', expFrom: '', expTo: '', expCat: '', repPeriod: 'month', repFrom: '', repTo: '' };

Views.clients = () => {
  let rows = S.data.clients.map(c => {
    const billed = S.clientBilled(c.id), paid = S.clientPaid(c.id);
    return { ...c, billed, paid, balance: Math.max(0, billed - paid), projects: S.data.projects.filter(p => p.clientId === c.id).length };
  });
  const q = ui.clientQ.toLowerCase();
  rows = rows.filter(c => (!q || [c.name, c.company, c.phone, c.email, c.city].join(' ').toLowerCase().includes(q))
    && (!ui.clientStatus || c.status === ui.clientStatus) && (!ui.clientSource || c.source === ui.clientSource));
  if (!S.data.clients.length) return emptyState('clients', 'No clients yet', 'Add your first client to start tracking projects and payments.', `<button class="btn primary" data-act="add-client">${icon('plus', 16)} Add client</button>`);
  const all = S.data.clients;
  return `
  <div class="summary-strip">
    <div class="ss"><small>Total clients</small><b>${all.length}</b></div>
    <div class="ss"><small>Active</small><b>${all.filter(c => c.status === 'Active').length}</b></div>
    <div class="ss"><small>Leads</small><b>${all.filter(c => c.status === 'Lead').length}</b></div>
    <div class="ss"><small>New this month</small><b>${Calc.newClients(DateUtil.monthStart(today()), today())}</b></div>
    <div class="ss"><small>Lifetime collected</small><b>${Money.fmt(sum(S.data.payments, p => p.amount), true)}</b></div>
  </div>
  <div class="toolbar">
    <input class="search-in" data-ui="clientQ" placeholder="Search name, company, phone…" value="${esc(ui.clientQ)}">
    <select data-ui="clientStatus">${options(CLIENT_STATUS, ui.clientStatus, 'All statuses')}</select>
    <select data-ui="clientSource">${options(CLIENT_SOURCES, ui.clientSource, 'All sources')}</select>
    <div class="spacer"></div>
    <button class="btn" data-act="export-clients">${icon('download', 16)} Export CSV</button>
    <button class="btn primary" data-act="add-client">${icon('plus', 16)} Add client</button>
  </div>
  <div class="card">${dataTable('clients', [
    { key: 'name', label: 'Client', sort: r => r.name.toLowerCase(), render: r => `<div class="who">${avatar(r.name)}<div><div class="t-main">${esc(r.name)}</div><div class="t-sub">${esc(r.company || '')}</div></div></div>` },
    { key: 'contact', label: 'Contact', render: r => `<div>${esc(r.phone || '—')}</div><div class="t-sub">${esc(r.email || '')}</div>` },
    { key: 'city', label: 'City', sort: r => r.city || '', render: r => esc(r.city || '—') },
    { key: 'source', label: 'Source', sort: r => r.source || '', render: r => `<span class="tag plain">${esc(r.source || '—')}</span>` },
    { key: 'projects', label: 'Projects', cls: 'right', sort: r => r.projects, render: r => r.projects },
    { key: 'paid', label: 'Paid', cls: 'right num', sort: r => r.paid, render: r => Money.fmt(r.paid) },
    { key: 'balance', label: 'Balance', cls: 'right num', sort: r => r.balance, render: r => r.balance ? `<b style="color:var(--warn)">${Money.fmt(r.balance)}</b>` : '<span class="muted">—</span>' },
    { key: 'status', label: 'Status', sort: r => r.status, render: r => statusTag(r.status) },
    { key: 'a', label: '', cls: 'right', render: r => `<div class="row-actions">
      ${r.phone ? `<a class="btn ghost icon sm" title="WhatsApp" target="_blank" href="${waLink(r.phone)}">${icon('whatsapp', 16)}</a>` : ''}
      <a class="btn ghost icon sm" title="View" href="#client/${r.id}">${icon('eye', 16)}</a>
      <button class="btn ghost icon sm" title="Edit" data-act="edit-client" data-id="${r.id}">${icon('edit', 16)}</button>
      <button class="btn ghost icon sm" title="Delete" data-act="del-client" data-id="${r.id}">${icon('trash', 16)}</button></div>` },
  ], rows, { sortKey: 'paid', empty: 'No clients match your filters' })}
  <div class="table-foot"><span>${rows.length} of ${all.length} clients</span><span>Filtered paid total: <b>${Money.fmt(sum(rows, r => r.paid))}</b></span></div></div>`;
};

Views.client = (id) => {
  const c = S.get('clients', id);
  if (!c) return emptyState('clients', 'Client not found', 'This client may have been deleted.', '<a class="btn" href="#clients">Back to clients</a>');
  const projects = S.data.projects.filter(p => p.clientId === id);
  const payments = S.data.payments.filter(p => p.clientId === id).sort((a, b) => b.date.localeCompare(a.date));
  const invoices = S.data.invoices.filter(i => i.clientId === id);
  const billed = S.clientBilled(id), paid = S.clientPaid(id);
  return `
  <div class="toolbar"><a class="btn ghost" href="#clients">← All clients</a></div>
  <div class="detail-head">${avatar(c.name)}<div><h2>${esc(c.name)}</h2><div class="muted">${esc(c.company || '')}${c.city ? ' · ' + esc(c.city) : ''}</div></div>
    ${statusTag(c.status)}<div class="spacer" style="flex:1"></div>
    <div class="btn-row">
      ${c.phone ? `<a class="btn" target="_blank" href="${waLink(c.phone, `Hi ${c.name}, `)}">${icon('whatsapp', 16)} WhatsApp</a>` : ''}
      <button class="btn" data-act="edit-client" data-id="${id}">${icon('edit', 16)} Edit</button>
      <button class="btn" data-act="add-project" data-client="${id}">${icon('plus', 16)} Project</button>
      <button class="btn primary" data-act="add-payment" data-client="${id}">${icon('plus', 16)} Payment</button>
    </div></div>
  <div class="grid g-4 mb">
    <div class="card kpi"><div class="k-top">Total project value</div><div class="k-val">${Money.fmt(billed)}</div><div class="k-foot">${projects.length} projects</div></div>
    <div class="card kpi"><div class="k-top">Received</div><div class="k-val">${Money.fmt(paid)}</div><div class="k-foot">${payments.length} payments</div></div>
    <div class="card kpi"><div class="k-top">Balance due</div><div class="k-val" style="color:${billed - paid > 0 ? 'var(--warn)' : 'inherit'}">${Money.fmt(Math.max(0, billed - paid))}</div><div class="k-foot">${billed ? pct(paid, billed) : 0}% collected</div></div>
    <div class="card kpi"><div class="k-top">Client since</div><div class="k-val" style="font-size:20px">${DateUtil.fmt(c.since || (c.createdAt || '').slice(0, 10))}</div><div class="k-foot">Source: ${esc(c.source || '—')}</div></div>
  </div>
  <div class="grid g-1-2">
    <div class="card"><div class="card-h"><h3>Details</h3></div><div class="card-b"><dl class="kv">
      <dt>Phone</dt><dd>${esc(c.phone || '—')}</dd><dt>Email</dt><dd>${c.email ? `<a href="mailto:${esc(c.email)}">${esc(c.email)}</a>` : '—'}</dd>
      <dt>Address</dt><dd>${esc(c.address || c.city || '—')}</dd><dt>GSTIN</dt><dd>${esc(c.gstin || '—')}</dd>
      <dt>Website</dt><dd>${esc(c.website || '—')}</dd><dt>Notes</dt><dd style="white-space:pre-line">${esc(c.notes || '—')}</dd></dl></div></div>
    <div>
      <div class="card mb"><div class="card-h"><h3>Projects</h3></div>${dataTable('cl-proj', [
        { key: 'name', label: 'Project', render: r => `<div class="t-main">${esc(r.name)}</div><div class="t-sub">${esc(r.type)}</div>` },
        { key: 'value', label: 'Value', cls: 'right num', render: r => Money.fmt(r.value) },
        { key: 'paid', label: 'Paid', cls: 'right num', render: r => Money.fmt(S.projectPaid(r.id)) },
        { key: 'bal', label: 'Balance', cls: 'right num', render: r => Money.fmt(S.projectBalance(r)) },
        { key: 'st', label: 'Status', render: r => statusTag(r.status) },
        { key: 'a', label: '', cls: 'right', render: r => `<div class="row-actions"><button class="btn ghost icon sm" data-act="edit-project" data-id="${r.id}">${icon('edit', 16)}</button></div>` },
      ], projects, { empty: 'No projects yet' })}</div>
      <div class="card mb"><div class="card-h"><h3>Payment history</h3></div>${dataTable('cl-pay', [
        { key: 'date', label: 'Date', render: r => DateUtil.fmt(r.date) },
        { key: 'proj', label: 'For', render: r => esc(r.projectId ? S.projectName(r.projectId) : r.type) },
        { key: 'method', label: 'Method', render: r => esc(r.method) },
        { key: 'amount', label: 'Amount', cls: 'right num', render: r => `<b>${Money.fmt(r.amount)}</b>` },
      ], payments, { empty: 'No payments yet' })}</div>
      ${invoices.length ? `<div class="card"><div class="card-h"><h3>Invoices</h3></div>${dataTable('cl-inv', [
        { key: 'n', label: 'Invoice', render: r => `<a href="#" data-act="view-invoice" data-id="${r.id}">${esc(r.number)}</a>` },
        { key: 'd', label: 'Date', render: r => DateUtil.fmt(r.date) },
        { key: 't', label: 'Total', cls: 'right num', render: r => Money.fmt(S.invoiceTotals(r).total) },
        { key: 's', label: 'Status', render: r => statusTag(Calc.invoiceStatus(r)) },
      ], invoices)}</div>` : ''}
    </div>
  </div>`;
};

/* ===== PROJECTS ===== */
Views.projects = () => {
  if (!S.data.projects.length) return emptyState('projects', 'No projects yet', 'Create a project for a client to track value, progress, deadline and balance.', `<button class="btn primary" data-act="add-project">${icon('plus', 16)} New project</button>`);
  const q = ui.projQ.toLowerCase();
  const rows = S.data.projects.map(p => ({ ...p, client: S.clientName(p.clientId), paid: S.projectPaid(p.id), balance: S.projectBalance(p) }))
    .filter(p => (!q || [p.name, p.client, p.type, p.tech].join(' ').toLowerCase().includes(q)) && (!ui.projStatus || p.status === ui.projStatus) && (!ui.projType || p.type === ui.projType));
  const t = today();
  const active = S.data.projects.filter(p => ['In Progress', 'Review'].includes(p.status));
  const won = S.data.projects.filter(p => !['Lead', 'Proposal Sent', 'Cancelled'].includes(p.status));
  const toolbar = `
  <div class="summary-strip">
    <div class="ss"><small>Active projects</small><b>${active.length}</b></div>
    <div class="ss"><small>Completed</small><b>${S.data.projects.filter(p => p.status === 'Completed').length}</b></div>
    <div class="ss"><small>Pipeline (leads + proposals)</small><b>${Money.fmt(sum(S.data.projects.filter(p => ['Lead', 'Proposal Sent'].includes(p.status)), p => p.value), true)}</b></div>
    <div class="ss"><small>Avg project value</small><b>${Money.fmt(won.length ? sum(won, p => p.value) / won.length : 0, true)}</b></div>
    <div class="ss"><small>Balance to collect</small><b style="color:var(--warn)">${Money.fmt(sum(Calc.pendingDues(), p => p.balance), true)}</b></div>
  </div>
  <div class="toolbar">
    <input class="search-in" data-ui="projQ" placeholder="Search project, client, tech…" value="${esc(ui.projQ)}">
    <select data-ui="projStatus">${options(PROJECT_STATUS, ui.projStatus, 'All statuses')}</select>
    <select data-ui="projType">${options(SERVICE_TYPES, ui.projType, 'All services')}</select>
    <div class="seg"><button class="${ui.projView === 'table' ? 'on' : ''}" data-set="projView" data-val="table">Table</button><button class="${ui.projView === 'board' ? 'on' : ''}" data-set="projView" data-val="board">Board</button></div>
    <div class="spacer"></div>
    <button class="btn" data-act="export-projects">${icon('download', 16)} Export</button>
    <button class="btn primary" data-act="add-project">${icon('plus', 16)} New project</button>
  </div>`;
  if (ui.projView === 'board') {
    const cols = PROJECT_STATUS.filter(s => s !== 'Cancelled' || rows.some(r => r.status === 'Cancelled'));
    return toolbar + `<div style="display:grid;grid-template-columns:repeat(${cols.length},minmax(220px,1fr));gap:14px;overflow-x:auto;padding-bottom:10px">
      ${cols.map(s => { const items = rows.filter(r => r.status === s); return `<div class="card" style="background:var(--surface-2)"><div class="card-h"><h3>${esc(s)}</h3><span class="right tag plain">${items.length}</span></div>
        <div class="card-b" style="display:flex;flex-direction:column;gap:10px">${items.map(r => `<div class="card" style="padding:12px;cursor:pointer" data-act="edit-project" data-id="${r.id}">
          <div class="t-main" style="font-weight:600">${esc(r.name)}</div><div class="t-sub muted small">${esc(r.client)} · ${esc(r.type)}</div>
          <div style="display:flex;justify-content:space-between;margin-top:8px;font-size:12.5px"><b>${Money.fmt(r.value)}</b>${r.balance && !['Lead', 'Proposal Sent'].includes(r.status) ? `<span style="color:var(--warn)">Due ${Money.fmt(r.balance, true)}</span>` : ''}</div>
          ${r.status !== 'Lead' && r.status !== 'Proposal Sent' ? `<div class="mini-progress" style="margin-top:8px"><div class="mp"><div style="width:${r.progress || 0}%"></div></div><span>${r.progress || 0}%</span></div>` : ''}
          ${r.deadline ? `<div class="small muted" style="margin-top:6px">Due ${DateUtil.fmtShort(r.deadline)}</div>` : ''}</div>`).join('') || '<div class="empty-sm">Empty</div>'}</div></div>`; }).join('')}</div>`;
  }
  return toolbar + `<div class="card">${dataTable('projects', [
    { key: 'name', label: 'Project', sort: r => r.name.toLowerCase(), render: r => `<div class="t-main">${esc(r.name)}</div><div class="t-sub"><a href="#client/${r.clientId}">${esc(r.client)}</a> · ${esc(r.type)}</div>` },
    { key: 'value', label: 'Value', cls: 'right num', sort: r => Number(r.value), render: r => Money.fmt(r.value) },
    { key: 'paid', label: 'Received', cls: 'right num', sort: r => r.paid, render: r => Money.fmt(r.paid) },
    { key: 'balance', label: 'Balance', cls: 'right num', sort: r => r.balance, render: r => r.balance && !['Lead', 'Proposal Sent', 'Cancelled'].includes(r.status) ? `<b style="color:var(--warn)">${Money.fmt(r.balance)}</b>` : '<span class="muted">—</span>' },
    { key: 'progress', label: 'Progress', sort: r => Number(r.progress || 0), render: r => `<div class="mini-progress"><div class="mp"><div style="width:${r.progress || 0}%"></div></div><span>${r.progress || 0}%</span></div>` },
    { key: 'deadline', label: 'Deadline', sort: r => r.deadline || '9999', render: r => {
      if (!r.deadline) return '—';
      const late = r.deadline < t && !['Completed', 'Cancelled'].includes(r.status);
      return `<span style="${late ? 'color:var(--bad);font-weight:600' : ''}">${DateUtil.fmt(r.deadline)}</span>${late ? '<div class="t-sub" style="color:var(--bad)">Overdue</div>' : ''}`;
    } },
    { key: 'status', label: 'Status', sort: r => r.status, render: r => statusTag(r.status) },
    { key: 'a', label: '', cls: 'right', render: r => `<div class="row-actions">
      <button class="btn ghost sm" title="Record payment" data-act="add-payment" data-client="${r.clientId}" data-project="${r.id}">${icon('plus', 14)} Pay</button>
      <button class="btn ghost icon sm" title="Invoice" data-act="add-invoice" data-client="${r.clientId}" data-project="${r.id}">${icon('invoices', 16)}</button>
      <button class="btn ghost icon sm" title="Edit" data-act="edit-project" data-id="${r.id}">${icon('edit', 16)}</button>
      <button class="btn ghost icon sm" title="Delete" data-act="del-project" data-id="${r.id}">${icon('trash', 16)}</button></div>` },
  ], rows, { sortKey: 'deadline', sortDir: 'desc', empty: 'No projects match your filters' })}
  <div class="table-foot"><span>${rows.length} projects</span><span>Value <b>${Money.fmt(sum(rows, r => r.value))}</b> · Received <b>${Money.fmt(sum(rows, r => r.paid))}</b></span></div></div>`;
};

/* ===== PAYMENTS ===== */
function periodControls(prefix, cur, from, to) {
  const opts = [['today', 'Today'], ['week', 'This week'], ['month', 'This month'], ['lastmonth', 'Last month'], ['fy', 'This FY'], ['all', 'All'], ['custom', 'Custom']];
  return `<div class="seg">${opts.map(([k, l]) => `<button class="${cur === k ? 'on' : ''}" data-set="${prefix}Period" data-val="${k}">${l}</button>`).join('')}</div>
    ${cur === 'custom' ? `<input type="date" data-ui="${prefix}From" value="${esc(from)}" style="min-width:0;width:150px"> <span class="muted">to</span> <input type="date" data-ui="${prefix}To" value="${esc(to)}" style="min-width:0;width:150px">` : ''}`;
}
Views.payments = () => {
  if (!S.data.payments.length) return emptyState('payments', 'No payments recorded', 'Every rupee received from clients goes here — advance, milestone, final, AMC.', `<button class="btn primary" data-act="add-payment">${icon('plus', 16)} Record payment</button>`);
  const r = periodRange(ui.payPeriod, ui.payFrom, ui.payTo);
  const q = ui.payQ.toLowerCase();
  const rows = S.data.payments.filter(p => DateUtil.inRange(p.date, r.from, r.to) && (!ui.payMethod || p.method === ui.payMethod)
    && (!q || [S.clientName(p.clientId), S.projectName(p.projectId), p.reference, p.notes, p.type].join(' ').toLowerCase().includes(q)));
  const total = sum(rows, p => p.amount);
  const byMethod = Calc.groupBy(rows, p => p.method);
  return `
  <div class="toolbar">${periodControls('pay', ui.payPeriod, ui.payFrom, ui.payTo)}<div class="spacer"></div>
    <button class="btn" data-act="export-payments">${icon('download', 16)} Export CSV</button>
    <button class="btn primary" data-act="add-payment">${icon('plus', 16)} Record payment</button></div>
  <div class="summary-strip">
    <div class="ss"><small>Total received · ${esc(r.label)}</small><b>${Money.fmt(total)}</b></div>
    <div class="ss"><small>Payments</small><b>${rows.length}</b></div>
    <div class="ss"><small>Average payment</small><b>${Money.fmt(rows.length ? total / rows.length : 0)}</b></div>
    <div class="ss"><small>Paying clients</small><b>${new Set(rows.map(p => p.clientId)).size}</b></div>
    ${byMethod.slice(0, 3).map(m => `<div class="ss"><small>${esc(m.label)}</small><b>${Money.fmt(m.value, true)}</b></div>`).join('')}
  </div>
  <div class="toolbar">
    <input class="search-in" data-ui="payQ" placeholder="Search client, project, reference…" value="${esc(ui.payQ)}">
    <select data-ui="payMethod">${options(PAYMENT_METHODS, ui.payMethod, 'All methods')}</select>
  </div>
  <div class="card">${dataTable('payments', [
    { key: 'date', label: 'Date', sort: r => r.date, render: r => `<div class="t-main">${DateUtil.fmt(r.date)}</div><div class="t-sub">${DateUtil.weekday(r.date)}</div>` },
    { key: 'client', label: 'Client', sort: r => S.clientName(r.clientId), render: r => `<div class="who">${avatar(S.clientName(r.clientId))}<a href="#client/${r.clientId}">${esc(S.clientName(r.clientId))}</a></div>` },
    { key: 'project', label: 'Project', render: r => esc(r.projectId ? S.projectName(r.projectId) : '—') },
    { key: 'type', label: 'Type', sort: r => r.type, render: r => `<span class="tag plain">${esc(r.type)}</span>` },
    { key: 'method', label: 'Method', sort: r => r.method, render: r => `${esc(r.method)}${r.reference ? `<div class="t-sub">${esc(r.reference)}</div>` : ''}` },
    { key: 'amount', label: 'Amount', cls: 'right num', sort: r => Number(r.amount), render: r => `<b>${Money.fmt(r.amount)}</b>` },
    { key: 'a', label: '', cls: 'right', render: r => `<div class="row-actions"><button class="btn ghost icon sm" data-act="edit-payment" data-id="${r.id}">${icon('edit', 16)}</button><button class="btn ghost icon sm" data-act="del-payment" data-id="${r.id}">${icon('trash', 16)}</button></div>` },
  ], rows, { sortKey: 'date', empty: 'No payments in this period' })}
  <div class="table-foot"><span>${rows.length} payments · ${esc(r.label)}</span><span>Total <b>${Money.fmt(total)}</b></span></div></div>`;
};

/* ===== INVOICES ===== */
Views.invoices = () => {
  if (!S.data.invoices.length) return emptyState('invoices', 'No invoices yet', 'Create GST-ready invoices, print / save as PDF and share on WhatsApp.', `<button class="btn primary" data-act="add-invoice">${icon('plus', 16)} Create invoice</button>`);
  const q = ui.invQ.toLowerCase();
  const all = S.data.invoices.map(i => ({ ...i, st: Calc.invoiceStatus(i), total: S.invoiceTotals(i).total, client: S.clientName(i.clientId) }));
  const rows = all.filter(i => (!ui.invStatus || i.st === ui.invStatus) && (!q || [i.number, i.client].join(' ').toLowerCase().includes(q)));
  const by = s => all.filter(i => i.st === s);
  return `
  <div class="summary-strip">
    <div class="ss"><small>Total invoiced</small><b>${Money.fmt(sum(all.filter(i => i.st !== 'Cancelled'), i => i.total), true)}</b></div>
    <div class="ss"><small>Paid (${by('Paid').length})</small><b style="color:var(--good)">${Money.fmt(sum(by('Paid'), i => i.total), true)}</b></div>
    <div class="ss"><small>Awaiting (${by('Sent').length})</small><b>${Money.fmt(sum(by('Sent'), i => i.total), true)}</b></div>
    <div class="ss"><small>Overdue (${by('Overdue').length})</small><b style="color:var(--bad)">${Money.fmt(sum(by('Overdue'), i => i.total), true)}</b></div>
    <div class="ss"><small>Drafts</small><b>${by('Draft').length}</b></div>
  </div>
  <div class="toolbar">
    <input class="search-in" data-ui="invQ" placeholder="Search invoice no, client…" value="${esc(ui.invQ)}">
    <select data-ui="invStatus">${options([...INVOICE_STATUS, 'Overdue'], ui.invStatus, 'All statuses')}</select>
    <div class="spacer"></div>
    <button class="btn primary" data-act="add-invoice">${icon('plus', 16)} Create invoice</button>
  </div>
  <div class="card">${dataTable('invoices', [
    { key: 'number', label: 'Invoice #', sort: r => r.number, render: r => `<a href="#" class="t-main" data-act="view-invoice" data-id="${r.id}">${esc(r.number)}</a>` },
    { key: 'client', label: 'Client', sort: r => r.client, render: r => `<div class="t-main">${esc(r.client)}</div><div class="t-sub">${esc(r.projectId ? S.projectName(r.projectId) : '')}</div>` },
    { key: 'date', label: 'Date', sort: r => r.date, render: r => DateUtil.fmt(r.date) },
    { key: 'due', label: 'Due', sort: r => r.dueDate || '', render: r => `<span style="${r.st === 'Overdue' ? 'color:var(--bad);font-weight:600' : ''}">${DateUtil.fmt(r.dueDate)}</span>` },
    { key: 'total', label: 'Amount', cls: 'right num', sort: r => r.total, render: r => `<b>${Money.fmt(r.total)}</b>` },
    { key: 'st', label: 'Status', sort: r => r.st, render: r => statusTag(r.st) },
    { key: 'a', label: '', cls: 'right', render: r => `<div class="row-actions">
      ${r.st !== 'Paid' && r.st !== 'Cancelled' ? `<button class="btn ghost sm" data-act="pay-invoice" data-id="${r.id}">${icon('check', 14)} Paid</button>` : ''}
      <button class="btn ghost icon sm" title="View / Print" data-act="view-invoice" data-id="${r.id}">${icon('print', 16)}</button>
      <button class="btn ghost icon sm" title="Edit" data-act="edit-invoice" data-id="${r.id}">${icon('edit', 16)}</button>
      <button class="btn ghost icon sm" title="Delete" data-act="del-invoice" data-id="${r.id}">${icon('trash', 16)}</button></div>` },
  ], rows, { sortKey: 'date', empty: 'No invoices match' })}</div>`;
};

/* ===== EXPENSES ===== */
Views.expenses = () => {
  const r = periodRange(ui.expPeriod, ui.expFrom, ui.expTo);
  const rows = S.data.expenses.filter(e => DateUtil.inRange(e.date, r.from, r.to) && (!ui.expCat || e.category === ui.expCat));
  const total = sum(rows, e => e.amount), rev = Calc.revenue(r.from, r.to);
  return `
  <div class="toolbar">${periodControls('exp', ui.expPeriod, ui.expFrom, ui.expTo)}
    <select data-ui="expCat">${options(EXPENSE_CATEGORIES, ui.expCat, 'All categories')}</select>
    <div class="spacer"></div>
    <button class="btn" data-act="export-expenses">${icon('download', 16)} Export</button>
    <button class="btn primary" data-act="add-expense">${icon('plus', 16)} Add expense</button></div>
  <div class="summary-strip">
    <div class="ss"><small>Expenses · ${esc(r.label)}</small><b>${Money.fmt(total)}</b></div>
    <div class="ss"><small>Revenue (same period)</small><b>${Money.fmt(rev)}</b></div>
    <div class="ss"><small>Net profit</small><b style="color:${rev - total >= 0 ? 'var(--good)' : 'var(--bad)'}">${Money.fmt(rev - total)}</b></div>
    <div class="ss"><small>Profit margin</small><b>${rev ? Math.round(((rev - total) / rev) * 100) : 0}%</b></div>
  </div>
  <div class="grid g-2-1">
    <div class="card">${dataTable('expenses', [
      { key: 'date', label: 'Date', sort: r => r.date, render: r => DateUtil.fmt(r.date) },
      { key: 'category', label: 'Category', sort: r => r.category, render: r => `<span class="tag plain">${esc(r.category)}</span>` },
      { key: 'vendor', label: 'Paid to', sort: r => r.vendor || '', render: r => `${esc(r.vendor || '—')}${r.notes ? `<div class="t-sub">${esc(r.notes)}</div>` : ''}` },
      { key: 'amount', label: 'Amount', cls: 'right num', sort: r => Number(r.amount), render: r => `<b>${Money.fmt(r.amount)}</b>` },
      { key: 'a', label: '', cls: 'right', render: r => `<div class="row-actions"><button class="btn ghost icon sm" data-act="edit-expense" data-id="${r.id}">${icon('edit', 16)}</button><button class="btn ghost icon sm" data-act="del-expense" data-id="${r.id}">${icon('trash', 16)}</button></div>` },
    ], rows, { sortKey: 'date', empty: 'No expenses in this period' })}</div>
    <div class="card"><div class="card-h"><h3>By category</h3></div><div class="card-b" id="ch-expcat"></div></div>
  </div>`;
};
Views.expenses.after = () => {
  const r = periodRange(ui.expPeriod, ui.expFrom, ui.expTo);
  const rows = S.data.expenses.filter(e => DateUtil.inRange(e.date, r.from, r.to) && (!ui.expCat || e.category === ui.expCat));
  Charts.hbar($('#ch-expcat'), { items: Calc.groupBy(rows, e => e.category), color: 'var(--series-2)' });
};

/* ===== GOALS ===== */
Views.goals = () => {
  const g = S.data.goals, t = today();
  const months = [];
  for (let i = -11; i <= 2; i++) months.push(DateUtil.monthKey(DateUtil.addMonths(t, i)));
  const curKey = DateUtil.monthKey(t);
  const hist = months.map(k => {
    const from = k + '-01', to = DateUtil.monthEnd(from);
    const got = k <= curKey ? Calc.revenue(from, to) : null;
    return { k, goal: S.monthlyGoal(k), got, override: g.monthOverrides[k] != null, clients: k <= curKey ? Calc.newClients(from, to) : null };
  });
  const past = hist.filter(h => h.k < curKey && h.got != null);
  const hit = past.filter(h => h.got >= h.goal).length;
  // daily goal streak
  let streak = 0; { let d = t; const map = Calc.dailyMap(DateUtil.addDays(t, -365), t); if ((map[t] || 0) < g.daily) d = DateUtil.addDays(t, -1); while ((map[d] || 0) >= g.daily && streak < 366) { streak++; d = DateUtil.addDays(d, -1); } }
  const ms = DateUtil.monthStart(t), dmap = Calc.dailyMap(ms, t);
  const daysHit = Object.values(dmap).filter(v => v >= g.daily).length;
  const best = past.reduce((b, h) => (h.got > (b?.got || 0) ? h : b), null);
  return `
  <div class="grid g-4 mb">
    <div class="card kpi"><div class="k-top"><span class="k-ic c-green">${icon('goals', 18)}</span>Months goal achieved</div><div class="k-val">${hit} / ${past.length}</div><div class="k-foot">in the last ${past.length} completed months</div></div>
    <div class="card kpi"><div class="k-top"><span class="k-ic c-blue">${icon('check', 18)}</span>Daily goal streak</div><div class="k-val">${streak} day${streak === 1 ? '' : 's'}</div><div class="k-foot">${daysHit} days hit this month</div></div>
    <div class="card kpi"><div class="k-top"><span class="k-ic c-violet">${icon('reports', 18)}</span>Best month</div><div class="k-val">${best ? Money.fmt(best.got, true) : '—'}</div><div class="k-foot">${best ? DateUtil.monthLabel(best.k, true) : 'No history yet'}</div></div>
    <div class="card kpi"><div class="k-top"><span class="k-ic c-orange">${icon('clients', 18)}</span>New clients this month</div><div class="k-val">${Calc.newClients(ms, t)} / ${g.newClientsMonthly}</div><div class="k-foot">client acquisition goal</div></div>
  </div>
  <div class="grid g-1-2">
    <div class="card"><div class="card-h"><div><h3>Default targets</h3><div class="sub">Used every day / week / month unless overridden</div></div></div>
      <div class="card-b"><form id="goal-form">
        <div class="field"><label>Daily revenue goal (₹)</label><input type="number" min="0" name="daily" value="${g.daily}"></div>
        <div class="field"><label>Weekly revenue goal (₹)</label><input type="number" min="0" name="weekly" value="${g.weekly}"></div>
        <div class="field"><label>Monthly revenue goal (₹)</label><input type="number" min="0" name="monthly" value="${g.monthly}"></div>
        <div class="field"><label>Yearly revenue goal (₹)</label><input type="number" min="0" name="yearly" value="${g.yearly}"></div>
        <div class="field"><label>New clients per month</label><input type="number" min="0" name="newClientsMonthly" value="${g.newClientsMonthly}"></div>
        <div class="btn-row"><button type="button" class="btn primary" data-act="save-goals">Save targets</button>
        <button type="button" class="btn" data-act="auto-goals" title="Derive daily/weekly/yearly from monthly goal">Auto-fill from monthly</button></div>
      </form></div></div>
    <div class="card"><div class="card-h"><div><h3>Monthly goals & achievement</h3><div class="sub">Set a different goal for any month (festive season, slow months…)</div></div></div>
      <div class="card-b" style="padding-top:4px"><div class="chart" id="ch-goals"></div></div>
      ${dataTable('goals', [
        { key: 'k', label: 'Month', render: h => `<b>${DateUtil.monthLabel(h.k, true)}</b>${h.k === curKey ? ' <span class="tag info">Current</span>' : ''}` },
        { key: 'goal', label: 'Goal (₹)', render: h => `<input type="number" min="0" data-month-goal="${h.k}" data-orig="${h.goal}" value="${h.goal}" style="width:130px;padding:6px 9px;${h.override ? 'border-color:var(--brand)' : ''}">` },
        { key: 'got', label: 'Achieved', cls: 'right num', render: h => h.got == null ? '<span class="muted">—</span>' : Money.fmt(h.got) },
        { key: 'p', label: 'Progress', render: h => h.got == null ? '' : `<div class="mini-progress"><div class="mp"><div style="width:${Math.min(100, pct(h.got, h.goal))}%;${h.got >= h.goal ? 'background:var(--good)' : ''}"></div></div><span>${pct(h.got, h.goal)}%</span></div>` },
        { key: 's', label: 'Result', render: h => h.got == null ? '<span class="tag plain">Upcoming</span>' : h.k === curKey ? (h.got >= h.goal ? statusTag('Completed').replace('Completed', 'Achieved') : '<span class="tag info">In progress</span>') : h.got >= h.goal ? '<span class="tag good">Achieved</span>' : `<span class="tag bad">Missed by ${Money.fmt(h.goal - h.got, true)}</span>` },
        { key: 'c', label: 'New clients', cls: 'right', render: h => h.clients ?? '—' },
      ], [...hist].reverse())}
    </div>
  </div>`;
};
Views.goals.after = () => {
  const t = today(), cur = DateUtil.monthKey(t);
  const keys = []; for (let i = -11; i <= 0; i++) keys.push(DateUtil.monthKey(DateUtil.addMonths(t, i)));
  Charts.bar($('#ch-goals'), {
    labels: keys.map(k => DateUtil.monthLabel(k)), tipLabels: keys.map(k => DateUtil.monthLabel(k, true) + (k === cur ? ' (so far)' : '')), height: 220,
    series: [{ name: 'Achieved', color: 'var(--series-1)', values: keys.map(k => Calc.revenue(k + '-01', DateUtil.monthEnd(k + '-01'))) },
      { name: 'Goal', color: 'var(--series-3)', values: keys.map(k => S.monthlyGoal(k)) }],
  });
};

/* ===== REPORTS ===== */
Views.reports = () => {
  const r = periodRange(ui.repPeriod, ui.repFrom, ui.repTo);
  const pays = S.data.payments.filter(p => DateUtil.inRange(p.date, r.from, r.to));
  const rev = sum(pays, p => p.amount), exp = Calc.expenses(r.from, r.to);
  const won = S.data.projects.filter(p => DateUtil.inRange(p.startDate || '', r.from, r.to) && !['Lead', 'Proposal Sent', 'Cancelled'].includes(p.status));
  const completed = S.data.projects.filter(p => p.status === 'Completed' && DateUtil.inRange(p.deadline || '', r.from, r.to));
  const allTimeBilled = sum(S.data.projects.filter(p => !['Lead', 'Proposal Sent', 'Cancelled'].includes(p.status)), p => p.value);
  const allTimePaid = sum(S.data.payments.filter(p => p.projectId), p => p.amount);
  const opts = [['month', 'This month'], ['lastmonth', 'Last month'], ['quarter', 'This quarter'], ['fy', 'This FY'], ['year', 'Calendar year'], ['all', 'All time'], ['custom', 'Custom']];
  return `
  <div class="toolbar"><div class="seg">${opts.map(([k, l]) => `<button class="${ui.repPeriod === k ? 'on' : ''}" data-set="repPeriod" data-val="${k}">${l}</button>`).join('')}</div>
    ${ui.repPeriod === 'custom' ? `<input type="date" data-ui="repFrom" value="${esc(ui.repFrom)}" style="min-width:0;width:150px"> <span class="muted">to</span> <input type="date" data-ui="repTo" value="${esc(ui.repTo)}" style="min-width:0;width:150px">` : ''}
    <div class="spacer"></div><button class="btn" data-act="export-report">${icon('download', 16)} Export report CSV</button><button class="btn" onclick="window.print()">${icon('print', 16)} Print</button></div>
  <div class="grid g-4 mb">
    <div class="card kpi"><div class="k-top"><span class="k-ic c-blue">${icon('payments', 18)}</span>Revenue · ${esc(r.label)}</div><div class="k-val">${Money.fmt(rev)}</div><div class="k-foot">${pays.length} payments</div></div>
    <div class="card kpi"><div class="k-top"><span class="k-ic c-orange">${icon('expenses', 18)}</span>Expenses</div><div class="k-val">${Money.fmt(exp)}</div><div class="k-foot">${rev ? Math.round((exp / rev) * 100) : 0}% of revenue</div></div>
    <div class="card kpi"><div class="k-top"><span class="k-ic c-green">${icon('goals', 18)}</span>Net profit</div><div class="k-val" style="color:${rev - exp >= 0 ? 'var(--good)' : 'var(--bad)'}">${Money.fmt(rev - exp)}</div><div class="k-foot">Margin ${rev ? Math.round(((rev - exp) / rev) * 100) : 0}%</div></div>
    <div class="card kpi"><div class="k-top"><span class="k-ic c-violet">${icon('projects', 18)}</span>Projects won</div><div class="k-val">${won.length}</div><div class="k-foot">worth ${Money.fmt(sum(won, p => p.value), true)} · ${completed.length} completed</div></div>
    <div class="card kpi"><div class="k-top"><span class="k-ic c-aqua">${icon('clients', 18)}</span>New clients</div><div class="k-val">${Calc.newClients(r.from, r.to)}</div><div class="k-foot">${new Set(pays.map(p => p.clientId)).size} clients paid in period</div></div>
    <div class="card kpi"><div class="k-top"><span class="k-ic c-blue">${icon('reports', 18)}</span>Avg project value</div><div class="k-val">${Money.fmt(won.length ? sum(won, p => p.value) / won.length : 0)}</div><div class="k-foot">projects started in period</div></div>
    <div class="card kpi"><div class="k-top"><span class="k-ic c-green">${icon('check', 18)}</span>Collection rate</div><div class="k-val">${pct(allTimePaid, allTimeBilled)}%</div><div class="k-foot">all-time project value collected</div></div>
    <div class="card kpi"><div class="k-top"><span class="k-ic c-red">${icon('warn', 18)}</span>Outstanding</div><div class="k-val">${Money.fmt(sum(Calc.pendingDues(), p => p.balance))}</div><div class="k-foot">across all projects today</div></div>
  </div>
  <div class="card mb"><div class="card-h"><div><h3>Revenue trend — ${esc(r.label)}</h3><div class="sub" id="trend-sub"></div></div></div><div class="card-b"><div class="chart" id="ch-trend"></div></div></div>
  <div class="grid g-2 mb">
    <div class="card"><div class="card-h"><h3>Top clients</h3></div><div class="card-b" id="ch-topclients"></div></div>
    <div class="card"><div class="card-h"><h3>Revenue by service</h3></div><div class="card-b" id="ch-rservice"></div></div>
    <div class="card"><div class="card-h"><h3>Payment methods</h3></div><div class="card-b" id="ch-method"></div></div>
    <div class="card"><div class="card-h"><div><h3>Revenue by lead source</h3><div class="sub">Where your paying clients came from</div></div></div><div class="card-b" id="ch-source"></div></div>
  </div>
  <div class="card"><div class="card-h"><h3>Month-by-month summary</h3></div>${monthTable(r)}</div>`;
};
function monthRows(r) {
  const first = r.from === '0000-01-01' ? (S.data.payments.map(p => p.date).sort()[0] || today()) : r.from;
  const last = r.to > today() ? today() : r.to;
  const rows = [];
  let k = DateUtil.monthStart(first);
  while (k <= last && rows.length < 120) {
    const f = k < first ? first : k, e = DateUtil.monthEnd(k) > last ? last : DateUtil.monthEnd(k);
    const rev = Calc.revenue(f, e), exp = Calc.expenses(f, e);
    rows.push({ k: DateUtil.monthKey(k), rev, exp, profit: rev - exp, goal: S.monthlyGoal(DateUtil.monthKey(k)), count: S.data.payments.filter(p => DateUtil.inRange(p.date, f, e)).length, clients: Calc.newClients(f, e) });
    k = DateUtil.addMonths(k, 1);
  }
  return rows.reverse();
}
function monthTable(r) {
  const rows = monthRows(r);
  return dataTable('rep-months', [
    { key: 'k', label: 'Month', render: x => `<b>${DateUtil.monthLabel(x.k, true)}</b>` },
    { key: 'rev', label: 'Revenue', cls: 'right num', render: x => Money.fmt(x.rev) },
    { key: 'exp', label: 'Expenses', cls: 'right num', render: x => Money.fmt(x.exp) },
    { key: 'profit', label: 'Profit', cls: 'right num', render: x => `<b style="color:${x.profit >= 0 ? 'var(--good)' : 'var(--bad)'}">${Money.fmt(x.profit)}</b>` },
    { key: 'goal', label: 'Goal %', cls: 'right', render: x => `${pct(x.rev, x.goal)}%` },
    { key: 'count', label: 'Payments', cls: 'right', render: x => x.count },
    { key: 'clients', label: 'New clients', cls: 'right', render: x => x.clients },
  ], rows, { empty: 'No data' });
}
Views.reports.after = () => {
  const r = periodRange(ui.repPeriod, ui.repFrom, ui.repTo);
  const pays = S.data.payments.filter(p => DateUtil.inRange(p.date, r.from, r.to));
  const from = r.from === '0000-01-01' ? (pays.map(p => p.date).sort()[0] || today()) : r.from;
  const to = r.to > today() ? today() : r.to;
  const span = DateUtil.diffDays(from, to) + 1;
  if (span <= 62) {
    const map = Calc.dailyMap(from, to);
    const days = [...Array(Math.max(1, span))].map((_, i) => DateUtil.addDays(from, i));
    $('#trend-sub').textContent = 'Daily revenue';
    Charts.bar($('#ch-trend'), { labels: days.map(d => DateUtil.fmtShort(d)), tipLabels: days.map(d => DateUtil.weekday(d) + ', ' + DateUtil.fmt(d)), series: [{ name: 'Revenue', color: 'var(--series-1)', values: days.map(d => map[d] || 0) }], ref: S.data.goals.daily ? { value: S.data.goals.daily, label: 'Daily goal' } : null });
  } else {
    const rows = monthRows({ from, to }).reverse();
    $('#trend-sub').textContent = 'Monthly revenue vs expenses';
    Charts.bar($('#ch-trend'), { labels: rows.map(x => DateUtil.monthLabel(x.k)), tipLabels: rows.map(x => DateUtil.monthLabel(x.k, true)), series: [{ name: 'Revenue', color: 'var(--series-1)', values: rows.map(x => x.rev) }, { name: 'Expenses', color: 'var(--series-2)', values: rows.map(x => x.exp) }] });
  }
  Charts.hbar($('#ch-topclients'), { items: Calc.groupBy(pays, p => S.clientName(p.clientId)).slice(0, 8) });
  Charts.hbar($('#ch-rservice'), { items: Calc.groupBy(pays, p => (S.get('projects', p.projectId) || {}).type || (p.type === 'AMC / Renewal' ? 'Maintenance / AMC' : 'Other')).slice(0, 8) });
  Charts.hbar($('#ch-method'), { items: Calc.groupBy(pays, p => p.method) });
  Charts.hbar($('#ch-source'), { items: Calc.groupBy(pays, p => (S.get('clients', p.clientId) || {}).source).slice(0, 8) });
};

/* ===== SETTINGS ===== */
Views.settings = () => {
  const s = S.data.settings, d = S.data;
  return `
  <div class="grid g-2">
    <div class="card settings-section"><div class="card-b" style="padding-top:18px">
      <h3>Company profile</h3><p class="desc">Shown on invoices and the dashboard.</p>
      <form id="set-form" class="form-grid">
        <div class="field"><label>Company name</label><input name="companyName" value="${esc(s.companyName)}"></div>
        <div class="field"><label>Your name</label><input name="ownerName" value="${esc(s.ownerName)}" placeholder="for greetings"></div>
        <div class="field full"><label>Tagline</label><input name="tagline" value="${esc(s.tagline)}"></div>
        <div class="field"><label>Phone</label><input name="phone" value="${esc(s.phone)}"></div>
        <div class="field"><label>Email</label><input name="email" value="${esc(s.email)}"></div>
        <div class="field full"><label>Address</label><input name="address" value="${esc(s.address)}"></div>
        <div class="field"><label>GSTIN</label><input name="gstin" value="${esc(s.gstin)}"></div>
        <div class="field"><label>Default GST %</label><input name="taxRate" type="number" min="0" value="${esc(s.taxRate)}"></div>
        <div class="field"><label>Invoice prefix</label><input name="invoicePrefix" value="${esc(s.invoicePrefix)}"></div>
        <div class="field full"><label>Bank / UPI details (printed on invoice)</label><textarea name="bankDetails" placeholder="Bank: …&#10;A/C: …&#10;IFSC: …&#10;UPI: …">${esc(s.bankDetails)}</textarea></div>
      </form>
      <button class="btn primary" data-act="save-settings">Save profile</button>
    </div></div>
    <div>
      <div class="card settings-section mb"><div class="card-b" style="padding-top:18px">
        <h3>Backup & restore</h3><p class="desc">${Cloud.live ? 'Your data is saved in the cloud (Firebase) and shared with everyone who has access. Still download a backup now and then and keep it in Google Drive.' : 'Your data is stored in this browser only. Download a backup regularly (weekly recommended) and keep it in Google Drive.'}</p>
        <div class="btn-row"><button class="btn primary" data-act="backup">${icon('download', 16)} Download backup</button>
        <label class="btn" style="margin:0;color:var(--text)">Restore from file<input type="file" id="restore" accept=".json" hidden></label></div>
        <p class="small muted" style="margin:14px 0 0">${d.clients.length} clients · ${d.projects.length} projects · ${d.payments.length} payments · ${d.invoices.length} invoices · ${d.expenses.length} expenses</p>
      </div></div>
      <div class="card settings-section mb"><div class="card-b" style="padding-top:18px">
        <h3>Appearance</h3><p class="desc">Switch between light and dark theme.</p>
        <div class="seg"><button class="${s.theme !== 'dark' ? 'on' : ''}" data-act="theme" data-val="light">Light</button><button class="${s.theme === 'dark' ? 'on' : ''}" data-act="theme" data-val="dark">Dark</button></div>
      </div></div>
      <div class="card settings-section"><div class="card-b" style="padding-top:18px">
        <h3>Demo & reset</h3><p class="desc">Load realistic sample data to explore, or wipe everything to start fresh. (Your profile & goals are kept.)</p>
        <div class="btn-row"><button class="btn" data-act="load-sample">Load demo data</button><button class="btn danger" data-act="reset">Delete all data</button></div>
      </div></div>
    </div>
  </div>`;
};

/* ---------------- Exports ---------------- */
const Exports = {
  clients() {
    downloadFile('jesa-clients.csv', toCSV([['Name', 'Company', 'Phone', 'Email', 'City', 'Source', 'Status', 'Since', 'Project value', 'Paid', 'Balance'],
      ...S.data.clients.map(c => { const b = S.clientBilled(c.id), p = S.clientPaid(c.id); return [c.name, c.company, c.phone, c.email, c.city, c.source, c.status, c.since, b, p, Math.max(0, b - p)]; })]), 'text/csv');
  },
  projects() {
    downloadFile('jesa-projects.csv', toCSV([['Project', 'Client', 'Type', 'Value', 'Received', 'Balance', 'Status', 'Progress', 'Start', 'Deadline'],
      ...S.data.projects.map(p => [p.name, S.clientName(p.clientId), p.type, p.value, S.projectPaid(p.id), S.projectBalance(p), p.status, p.progress, p.startDate, p.deadline])]), 'text/csv');
  },
  payments() {
    const r = periodRange(ui.payPeriod, ui.payFrom, ui.payTo);
    const rows = S.data.payments.filter(p => DateUtil.inRange(p.date, r.from, r.to)).sort((a, b) => a.date.localeCompare(b.date));
    downloadFile(`jesa-payments-${r.from}-to-${r.to}.csv`.replace('0000-01-01', 'start').replace('9999-12-31', 'now'), toCSV([['Date', 'Client', 'Project', 'Type', 'Method', 'Reference', 'Amount', 'Notes'],
      ...rows.map(p => [p.date, S.clientName(p.clientId), p.projectId ? S.projectName(p.projectId) : '', p.type, p.method, p.reference, p.amount, p.notes])]), 'text/csv');
  },
  expenses() {
    downloadFile('jesa-expenses.csv', toCSV([['Date', 'Category', 'Vendor', 'Amount', 'Notes'], ...S.data.expenses.map(e => [e.date, e.category, e.vendor, e.amount, e.notes])]), 'text/csv');
  },
  report() {
    const r = periodRange(ui.repPeriod, ui.repFrom, ui.repTo);
    downloadFile('jesa-monthly-report.csv', toCSV([['Month', 'Revenue', 'Expenses', 'Profit', 'Goal', 'Goal %', 'Payments', 'New clients'],
      ...monthRows(r).map(x => [DateUtil.monthLabel(x.k, true), x.rev, x.exp, x.profit, x.goal, pct(x.rev, x.goal), x.count, x.clients])]), 'text/csv');
  },
};

/* ---------------- Actions (event delegation) ---------------- */
const Actions = {
  'add-client': () => Forms.client(),
  'edit-client': el => Forms.client(el.dataset.id),
  'del-client': el => {
    const c = S.get('clients', el.dataset.id);
    const np = S.data.projects.filter(p => p.clientId === c.id).length, npay = S.data.payments.filter(p => p.clientId === c.id).length;
    Modal.confirm('Delete client?', `Delete <b>${esc(c.name)}</b>${np || npay ? ` along with <b>${np}</b> projects and <b>${npay}</b> payments` : ''}? This cannot be undone.`, 'Delete', () => {
      S.data.projects = S.data.projects.filter(p => p.clientId !== c.id);
      S.data.payments = S.data.payments.filter(p => p.clientId !== c.id);
      S.data.invoices = S.data.invoices.filter(p => p.clientId !== c.id);
      S.remove('clients', c.id); toast('Client deleted');
      if (location.hash.startsWith('#client/')) location.hash = '#clients'; else App.render();
    });
  },
  'add-project': el => Forms.project(null, el.dataset.client ? { clientId: el.dataset.client } : {}),
  'edit-project': el => Forms.project(el.dataset.id),
  'del-project': el => {
    const p = S.get('projects', el.dataset.id);
    Modal.confirm('Delete project?', `Delete <b>${esc(p.name)}</b>? Payments linked to it will be kept but unlinked.`, 'Delete', () => {
      S.data.payments.forEach(x => { if (x.projectId === p.id) x.projectId = ''; });
      S.remove('projects', p.id); toast('Project deleted'); App.render();
    });
  },
  'add-payment': el => Forms.payment(null, { ...(el.dataset.client ? { clientId: el.dataset.client } : {}), ...(el.dataset.project ? { projectId: el.dataset.project } : {}) }),
  'edit-payment': el => Forms.payment(el.dataset.id),
  'del-payment': el => { const p = S.get('payments', el.dataset.id); Modal.confirm('Delete payment?', `Delete payment of <b>${Money.fmt(p.amount)}</b> from ${esc(S.clientName(p.clientId))} on ${DateUtil.fmt(p.date)}?`, 'Delete', () => { S.remove('payments', p.id); toast('Payment deleted'); App.render(); }); },
  'add-invoice': el => Forms.invoice(null, el.dataset.client ? { clientId: el.dataset.client, projectId: el.dataset.project || '', ...(el.dataset.project ? (() => { const p = S.get('projects', el.dataset.project); return { items: [{ desc: `${p.name} — ${p.type}`, qty: 1, rate: S.projectBalance(p) || p.value }] }; })() : {}) } : {}),
  'edit-invoice': el => Forms.invoice(el.dataset.id),
  'view-invoice': el => viewInvoice(el.dataset.id),
  'pay-invoice': el => markInvoicePaid(el.dataset.id),
  'del-invoice': el => { const i = S.get('invoices', el.dataset.id); Modal.confirm('Delete invoice?', `Delete invoice <b>${esc(i.number)}</b>?`, 'Delete', () => { S.remove('invoices', i.id); toast('Invoice deleted'); App.render(); }); },
  'add-expense': () => Forms.expense(),
  'edit-expense': el => Forms.expense(el.dataset.id),
  'del-expense': el => { const x = S.get('expenses', el.dataset.id); Modal.confirm('Delete expense?', `Delete expense of <b>${Money.fmt(x.amount)}</b> (${esc(x.category)})?`, 'Delete', () => { S.remove('expenses', x.id); toast('Expense deleted'); App.render(); }); },
  'save-goals': () => {
    const d = formData($('#goal-form'));
    Object.keys(d).forEach(k => { S.data.goals[k] = Number(d[k]) || 0; });
    $$('[data-month-goal]').forEach(inp => {
      const k = inp.dataset.monthGoal, v = Number(inp.value);
      if (v === Number(inp.dataset.orig)) return; // untouched row: keep as is
      if (v === Number(S.data.goals.monthly)) delete S.data.goals.monthOverrides[k]; else S.data.goals.monthOverrides[k] = v;
    });
    S.save(); toast('Goals saved'); App.render();
  },
  'auto-goals': () => {
    const m = Number($('[name=monthly]').value) || 0;
    $('[name=daily]').value = Math.round(m / 26 / 100) * 100;
    $('[name=weekly]').value = Math.round((m / 30) * 7 / 100) * 100;
    $('[name=yearly]').value = m * 12;
    toast('Filled — click Save targets to keep');
  },
  'save-settings': () => {
    const d = formData($('#set-form')); d.taxRate = Number(d.taxRate) || 0;
    Object.assign(S.data.settings, d); S.save(); toast('Profile saved'); App.render();
  },
  'theme': el => { S.data.settings.theme = el.dataset.val; S.save(); App.applyTheme(); App.render(); },
  'toggle-theme': () => { S.data.settings.theme = S.data.settings.theme === 'dark' ? 'light' : 'dark'; S.save(); App.applyTheme(); App.render(); },
  'backup': () => { downloadFile(`jesa-nextgen-backup-${today()}.json`, S.exportJSON(), 'application/json'); S.data.meta.lastBackup = today(); S.save(); toast('Backup downloaded'); },
  'load-sample': () => Modal.confirm('Load demo data?', 'This <b>replaces</b> your current clients, projects, payments, invoices and expenses with sample data. Download a backup first if you have real data.', 'Load demo', () => { S.loadSample(); toast('Demo data loaded'); location.hash = '#dashboard'; App.render(); }),
  'sign-out': () => Cloud.signOut(),
  'reset': () => Modal.confirm('Delete ALL data?', Cloud.live
    ? 'All clients, projects, payments, invoices, expenses, goals and settings will be permanently erased <b>from the cloud, for everyone on your team</b>. Download a backup first.'
    : 'All clients, projects, payments, invoices, expenses, goals and settings will be permanently erased from this browser.', 'Erase everything', () => { S.reset(); App.applyTheme(); toast('All data deleted'); location.hash = '#dashboard'; App.render(); }),
  'export-clients': () => Exports.clients(),
  'export-projects': () => Exports.projects(),
  'export-payments': () => Exports.payments(),
  'export-expenses': () => Exports.expenses(),
  'export-report': () => Exports.report(),
  'menu': () => $('.sidebar').classList.toggle('open'),
};
document.addEventListener('click', e => {
  const el = e.target.closest('[data-act]');
  if (el && Actions[el.dataset.act]) { e.preventDefault(); Actions[el.dataset.act](el); return; }
  const set = e.target.closest('[data-set]');
  if (set) { ui[set.dataset.set] = set.dataset.val; App.render(); }
  if (e.target.closest('.nav a')) $('.sidebar').classList.remove('open');
});
let uiTimer;
document.addEventListener('input', e => {
  const k = e.target.dataset.ui;
  if (!k) return;
  ui[k] = e.target.value;
  clearTimeout(uiTimer);
  const isText = e.target.tagName === 'INPUT' && e.target.type !== 'date';
  uiTimer = setTimeout(() => {
    const pos = e.target.selectionStart;
    App.render();
    if (isText) { const n = $(`[data-ui="${k}"]`); if (n) { n.focus(); try { n.setSelectionRange(pos, pos); } catch (_) {} } }
  }, isText ? 220 : 0);
});
document.addEventListener('change', e => {
  if (e.target.id === 'restore' && e.target.files[0]) {
    const reader = new FileReader();
    reader.onload = () => {
      try { S.importJSON(reader.result); App.applyTheme(); toast('Backup restored'); App.render(); }
      catch (err) { toast('Restore failed: ' + err.message, 'err'); }
    };
    reader.readAsText(e.target.files[0]);
  }
});

/* ---------------- Global search ---------------- */
function setupSearch() {
  const inp = $('#gsearch'), box = $('#gresults');
  inp.addEventListener('input', () => {
    const q = inp.value.trim().toLowerCase();
    if (q.length < 2) { box.classList.remove('open'); return; }
    const res = [
      ...S.data.clients.filter(c => [c.name, c.company, c.phone, c.email].join(' ').toLowerCase().includes(q)).slice(0, 6).map(c => ({ href: '#client/' + c.id, title: c.name, sub: c.company || c.phone || '', tag: 'Client' })),
      ...S.data.projects.filter(p => p.name.toLowerCase().includes(q)).slice(0, 5).map(p => ({ href: '#client/' + p.clientId, title: p.name, sub: S.clientName(p.clientId) + ' · ' + Money.fmt(p.value), tag: 'Project' })),
      ...S.data.invoices.filter(i => i.number.toLowerCase().includes(q)).slice(0, 4).map(i => ({ act: i.id, title: i.number, sub: S.clientName(i.clientId), tag: 'Invoice' })),
    ];
    box.innerHTML = res.length ? res.map(r => `<div class="sr" ${r.act ? `data-act="view-invoice" data-id="${r.act}"` : `data-href="${r.href}"`}>${avatar(r.title)}<div><b>${esc(r.title)}</b><small>${esc(r.sub)}</small></div><span class="tag plain tag-r">${r.tag}</span></div>`).join('') : '<div class="empty-sm">No matches</div>';
    box.classList.add('open');
  });
  box.addEventListener('click', e => { const s = e.target.closest('.sr'); if (s && s.dataset.href) location.hash = s.dataset.href; box.classList.remove('open'); inp.value = ''; });
  document.addEventListener('click', e => { if (!e.target.closest('.search')) box.classList.remove('open'); });
  document.addEventListener('keydown', e => { if (e.key === '/' && !/INPUT|TEXTAREA|SELECT/.test(document.activeElement.tagName)) { e.preventDefault(); inp.focus(); } });
}

/* ---------------- App shell ---------------- */
const PAGES = {
  dashboard: { title: 'Dashboard', sub: 'Your business at a glance' },
  clients: { title: 'Clients', sub: 'Everyone you work with' },
  client: { title: 'Client details', sub: '' },
  projects: { title: 'Projects', sub: 'Value, progress, deadlines & balances' },
  payments: { title: 'Payments', sub: 'Money received from clients' },
  invoices: { title: 'Invoices', sub: 'Bill clients with GST-ready invoices' },
  expenses: { title: 'Expenses', sub: 'Track spending & real profit' },
  goals: { title: 'Goals', sub: 'Daily, weekly, monthly & yearly targets' },
  reports: { title: 'Reports', sub: 'Analyse performance over any period' },
  settings: { title: 'Settings', sub: 'Company profile, backup & preferences' },
};

const App = {
  init() {
    if (!Cloud.live) S.load(); // when signed in, Cloud has already filled S.data
    this.applyTheme();
    setupSearch();
    window.addEventListener('hashchange', () => this.render());
    let rz; window.addEventListener('resize', () => { clearTimeout(rz); rz = setTimeout(() => { const v = Views[this.page]; v && v.after && v.after(this.param); }, 150); });
    this.render();
  },
  applyTheme() {
    document.documentElement.dataset.theme = S.data.settings.theme === 'dark' ? 'dark' : 'light';
    $('#theme-btn').innerHTML = icon(S.data.settings.theme === 'dark' ? 'sun' : 'moon');
  },
  render() {
    Charts.hideTip();
    const [page, param] = (location.hash.slice(1) || 'dashboard').split('/');
    this.page = Views[page] ? page : 'dashboard';
    this.param = param;
    const meta = PAGES[this.page];
    $('#page-title').textContent = this.page === 'client' ? (S.clientName(param) || 'Client') : meta.title;
    $('#page-sub').textContent = meta.sub;
    document.title = `${meta.title} · ${S.data.settings.companyName}`;
    $$('.nav a').forEach(a => a.classList.toggle('active', a.getAttribute('href') === '#' + (this.page === 'client' ? 'clients' : this.page)));
    // nav badges
    const od = Calc.overdueInvoices().length;
    $('#badge-inv').textContent = od; $('#badge-inv').classList.toggle('hidden', !od);
    // sidebar goal
    const t = today(), got = Calc.revenue(DateUtil.monthStart(t), t), goal = S.monthlyGoal(DateUtil.monthKey(t));
    $('#side-goal').innerHTML = `<div style="display:flex;justify-content:space-between"><span>${DateUtil.monthLabel(DateUtil.monthKey(t), true)} goal</span><b style="color:#fff">${pct(got, goal)}%</b></div>
      <div class="bar"><div style="width:${Math.min(100, pct(got, goal))}%"></div></div><div style="margin-top:6px">${Money.fmt(got, true)} of ${Money.fmt(goal, true)}</div>`;
    $('#brand-name').textContent = S.data.settings.companyName;
    const lb = S.data.meta.lastBackup;
    $('#backup-note').innerHTML = lb ? `Last backup: ${DateUtil.fmt(lb)}` : `<a href="#settings" style="color:#ffb86b">⚠ No backup yet</a>`;
    Cloud.status();
    $('#content').innerHTML = Views[this.page](param);
    const v = Views[this.page];
    if (v.after) requestAnimationFrame(() => v.after(param));
  },
};

Cloud.start(() => App.init());
