/* ==========================================================
   JESA NextGen Business Tracker — Data store
   All data is kept in the browser (localStorage).
   Use Settings → Backup to export / import a JSON file.
   ========================================================== */
const STORAGE_KEY = 'jesa_nextgen_tracker_v1';

const DEFAULT_DATA = () => ({
  settings: {
    companyName: 'JESA NextGen',
    tagline: 'Websites • Web Apps • Digital Solutions',
    ownerName: '',
    email: '',
    phone: '',
    address: '',
    gstin: '',
    currency: 'INR',
    invoicePrefix: 'JNG',
    taxRate: 18,
    bankDetails: '',
    theme: 'light',
    // Default split used by "Split website amount" in the invoice form (percent of total)
    websiteSplit: [
      { desc: 'Website design & development', pct: 60 },
      { desc: 'Server / Hosting (1 year)', pct: 15 },
      { desc: 'Database setup', pct: 10 },
      { desc: 'Domain name (1 year)', pct: 5 },
      { desc: 'SSL certificate', pct: 5 },
      { desc: 'Deployment & setup', pct: 5 },
    ],
  },
  goals: {
    daily: 10000,
    weekly: 60000,
    monthly: 250000,
    yearly: 3000000,
    newClientsMonthly: 5,
    monthOverrides: {}, // { '2026-12': 300000 }
  },
  clients: [],
  projects: [],
  payments: [],
  invoices: [],
  expenses: [],
  meta: { createdAt: new Date().toISOString(), version: 1 },
});

const SERVICE_TYPES = [
  'Website', 'Web Application', 'E-commerce', 'Mobile App', 'Landing Page',
  'UI/UX Design', 'SEO / Marketing', 'Maintenance / AMC', 'Hosting / Domain', 'Other',
];
const PROJECT_STATUS = ['Lead', 'Proposal Sent', 'In Progress', 'Review', 'Completed', 'On Hold', 'Cancelled'];
const CLIENT_STATUS = ['Lead', 'Active', 'Inactive'];
const CLIENT_SOURCES = ['Referral', 'Instagram', 'Facebook', 'LinkedIn', 'Google', 'Website', 'WhatsApp', 'Walk-in', 'Other'];
const PAYMENT_METHODS = ['UPI', 'Bank Transfer', 'Cash', 'Card', 'Cheque', 'Other'];
const PAYMENT_TYPES = ['Advance', 'Milestone', 'Final', 'Full Payment', 'AMC / Renewal', 'Other'];
const EXPENSE_CATEGORIES = ['Salary', 'Freelancer', 'Software / Tools', 'Hosting / Domain', 'Marketing', 'Office Rent', 'Internet / Phone', 'Travel', 'Equipment', 'Other'];
const INVOICE_STATUS = ['Draft', 'Sent', 'Paid', 'Cancelled'];

const Store = {
  data: null,

  // Fill in any missing fields from the defaults (old saves, backup files)
  normalize(parsed) {
    const base = DEFAULT_DATA();
    return {
      ...base, ...parsed,
      settings: { ...base.settings, ...(parsed.settings || {}) },
      goals: { ...base.goals, ...(parsed.goals || {}) },
      meta: { ...base.meta, ...(parsed.meta || {}) },
    };
  },

  load() {
    try {
      const raw = localStorage.getItem(STORAGE_KEY);
      this.data = raw ? this.normalize(JSON.parse(raw)) : DEFAULT_DATA();
    } catch (e) {
      console.error('Failed to load data', e);
      this.data = DEFAULT_DATA();
    }
    const theme = localStorage.getItem('jesa_theme');
    if (theme) this.data.settings.theme = theme;
    return this.data;
  },

  // Signed in → saves to the cloud (Firebase). Otherwise → this browser only (localStorage).
  save() {
    localStorage.setItem('jesa_theme', this.data.settings.theme || 'light');
    if (typeof Cloud !== 'undefined' && Cloud.live) Cloud.push();
    else localStorage.setItem(STORAGE_KEY, JSON.stringify(this.data));
  },

  uid(prefix = 'id') {
    return prefix + '_' + Date.now().toString(36) + Math.random().toString(36).slice(2, 7);
  },

  /* ---------- generic CRUD ---------- */
  list(col) { return this.data[col]; },
  get(col, id) { return this.data[col].find(x => x.id === id); },
  upsert(col, item) {
    const arr = this.data[col];
    if (item.id) {
      const i = arr.findIndex(x => x.id === item.id);
      if (i >= 0) { arr[i] = { ...arr[i], ...item, updatedAt: new Date().toISOString() }; this.save(); return arr[i]; }
    }
    const created = { ...item, id: item.id || this.uid(col.slice(0, 3)), createdAt: item.createdAt || new Date().toISOString() };
    arr.push(created);
    this.save();
    return created;
  },
  remove(col, id) {
    this.data[col] = this.data[col].filter(x => x.id !== id);
    this.save();
  },

  /* ---------- relations & computed ---------- */
  clientName(id) { const c = this.get('clients', id); return c ? c.name : '—'; },
  projectName(id) { const p = this.get('projects', id); return p ? p.name : '—'; },
  projectPaid(id) { return this.data.payments.filter(p => p.projectId === id).reduce((s, p) => s + Number(p.amount || 0), 0); },
  projectBalance(p) { return Math.max(0, Number(p.value || 0) - this.projectPaid(p.id)); },
  clientPaid(id) { return this.data.payments.filter(p => p.clientId === id).reduce((s, p) => s + Number(p.amount || 0), 0); },
  clientBilled(id) { return this.data.projects.filter(p => p.clientId === id && p.status !== 'Cancelled' && p.status !== 'Lead').reduce((s, p) => s + Number(p.value || 0), 0); },
  invoiceTotals(inv) {
    const sub = (inv.items || []).reduce((s, it) => s + Number(it.qty || 0) * Number(it.rate || 0), 0);
    const disc = Number(inv.discount || 0);
    const taxable = Math.max(0, sub - disc);
    const tax = taxable * Number(inv.taxRate || 0) / 100;
    return { sub, disc, taxable, tax, total: taxable + tax };
  },
  nextInvoiceNumber() {
    const prefix = this.data.settings.invoicePrefix || 'INV';
    const yr = new Date().getFullYear();
    const nums = this.data.invoices.map(i => parseInt(String(i.number).split('-').pop(), 10)).filter(n => !isNaN(n));
    const next = (nums.length ? Math.max(...nums) : 0) + 1;
    return `${prefix}-${yr}-${String(next).padStart(4, '0')}`;
  },
  monthlyGoal(monthKey) {
    return Number(this.data.goals.monthOverrides[monthKey] ?? this.data.goals.monthly ?? 0);
  },

  /* ---------- backup ---------- */
  exportJSON() { return JSON.stringify(this.data, null, 2); },
  importJSON(text) {
    const parsed = JSON.parse(text);
    if (!parsed || !Array.isArray(parsed.clients) || !Array.isArray(parsed.payments)) throw new Error('Not a valid JESA backup file');
    const theme = this.data.settings.theme;
    this.data = this.normalize(parsed);
    this.data.settings.theme = theme;
    this.save();
  },
  reset() { this.data = DEFAULT_DATA(); this.save(); },

  /* ---------- demo data ---------- */
  loadSample() {
    const d = DEFAULT_DATA();
    d.settings = { ...this.data.settings };
    d.goals = { ...this.data.goals };
    let seed = 7;
    const rnd = () => { seed = (seed * 16807) % 2147483647; return (seed - 1) / 2147483646; };
    const pick = a => a[Math.floor(rnd() * a.length)];
    const today = new Date();
    const dayStr = dt => DateUtil.iso(dt);
    const addDays = (dt, n) => { const x = new Date(dt); x.setDate(x.getDate() + n); return x; };

    const names = ['Arun Kumar', 'Priya Sharma', 'Karthik Raja', 'Divya Lakshmi', 'Suresh Babu', 'Meena Krishnan', 'Vignesh S', 'Lakshmi Narayanan',
      'Rahul Verma', 'Deepa Ravi', 'Mohammed Irfan', 'Sanjay Patel', 'Anitha Joseph', 'Gokul Prakash', 'Revathi M', 'Bala Murugan', 'Nisha Thomas', 'Ajay Menon'];
    const companies = ['Sri Murugan Textiles', 'Priya Boutique', 'KR Constructions', 'Lakshmi Silks', 'Babu Motors', 'Meena Catering', 'VS Fitness Studio', 'LN Traders',
      'Verma Logistics', 'Deepa Dental Clinic', 'Irfan Tours & Travels', 'Patel Hardware', 'Joseph Academy', 'GP Real Estate', 'Revathi Bakery', 'BM Electricals', 'Nisha Salon', 'Menon Exports'];
    const cities = ['Chennai', 'Coimbatore', 'Madurai', 'Trichy', 'Salem', 'Bangalore', 'Erode', 'Tirunelveli'];
    const priceFor = { 'Website': [15000, 45000], 'Web Application': [60000, 250000], 'E-commerce': [40000, 120000], 'Mobile App': [80000, 300000],
      'Landing Page': [5000, 15000], 'UI/UX Design': [10000, 40000], 'SEO / Marketing': [8000, 30000], 'Maintenance / AMC': [6000, 24000], 'Hosting / Domain': [3000, 9000], 'Other': [5000, 20000] };

    names.forEach((n, i) => {
      const created = addDays(today, -Math.floor(rnd() * 360) - 5);
      d.clients.push({ id: 'cli_demo' + i, name: n, company: companies[i], email: n.toLowerCase().replace(/[^a-z]/g, '') + '@example.com',
        phone: '9' + Math.floor(100000000 + rnd() * 899999999), city: pick(cities), source: pick(CLIENT_SOURCES),
        status: i < 14 ? 'Active' : (i < 16 ? 'Lead' : 'Inactive'), notes: '', createdAt: created.toISOString(), since: dayStr(created) });
    });

    let pIdx = 0;
    d.clients.forEach(c => {
      if (c.status === 'Lead') {
        const type = pick(SERVICE_TYPES.slice(0, 5));
        const [lo, hi] = priceFor[type];
        d.projects.push({ id: 'pro_demo' + (pIdx++), clientId: c.id, name: `${c.company} ${type}`, type, value: Math.round((lo + rnd() * (hi - lo)) / 500) * 500,
          startDate: dayStr(addDays(today, 7)), deadline: dayStr(addDays(today, 40)), status: pick(['Lead', 'Proposal Sent']), progress: 0, notes: '' });
        return;
      }
      const count = 1 + Math.floor(rnd() * 3);
      for (let k = 0; k < count; k++) {
        const type = pick(SERVICE_TYPES.slice(0, 9));
        const [lo, hi] = priceFor[type];
        const value = Math.round((lo + rnd() * (hi - lo)) / 500) * 500;
        const start = addDays(new Date(c.since), Math.floor(rnd() * 60));
        if (start > today) continue;
        const duration = 15 + Math.floor(rnd() * 75);
        const deadline = addDays(start, duration);
        const finished = deadline < addDays(today, -5);
        const status = finished ? (rnd() < 0.9 ? 'Completed' : 'On Hold') : pick(['In Progress', 'In Progress', 'Review']);
        const pid = 'pro_demo' + (pIdx++);
        d.projects.push({ id: pid, clientId: c.id, name: `${c.company.split(' ')[0]} ${type}`, type, value, startDate: dayStr(start), deadline: dayStr(deadline),
          status, progress: status === 'Completed' ? 100 : Math.floor(20 + rnd() * 70), notes: '' });
        // payments: advance, milestone, final
        const adv = Math.round(value * 0.4 / 100) * 100;
        d.payments.push({ id: this.uid('pay'), clientId: c.id, projectId: pid, amount: adv, date: dayStr(start), method: pick(PAYMENT_METHODS.slice(0, 4)), type: 'Advance', reference: 'UPI' + Math.floor(rnd() * 1e8), notes: '' });
        const mid = addDays(start, Math.floor(duration / 2));
        if (mid <= today) d.payments.push({ id: this.uid('pay'), clientId: c.id, projectId: pid, amount: Math.round(value * 0.3 / 100) * 100, date: dayStr(mid), method: pick(PAYMENT_METHODS.slice(0, 3)), type: 'Milestone', reference: '', notes: '' });
        if (status === 'Completed' && rnd() < 0.8) {
          const fin = addDays(deadline, Math.floor(rnd() * 5));
          if (fin <= today) d.payments.push({ id: this.uid('pay'), clientId: c.id, projectId: pid, amount: value - adv - Math.round(value * 0.3 / 100) * 100, date: dayStr(fin), method: pick(PAYMENT_METHODS.slice(0, 3)), type: 'Final', reference: '', notes: '' });
        }
      }
    });
    // a few live projects started recently, so the pipeline/active views have data
    const actives = d.clients.filter(x => x.status === 'Active');
    for (let i = 0; i < 6; i++) {
      const c = actives[(i * 2 + 1) % actives.length];
      const type = ['Web Application', 'E-commerce', 'Website', 'Mobile App', 'Website', 'UI/UX Design'][i];
      const [lo, hi] = priceFor[type];
      const value = Math.round((lo + rnd() * (hi - lo)) / 500) * 500;
      const start = addDays(today, -(3 + Math.floor(rnd() * 35)));
      const pid = 'pro_demo' + (pIdx++);
      d.projects.push({ id: pid, clientId: c.id, name: `${c.company.split(' ')[0]} ${type}`, type, value, startDate: dayStr(start),
        deadline: dayStr(addDays(start, 20 + Math.floor(rnd() * 40))), status: i === 5 ? 'Review' : 'In Progress', progress: Math.floor(15 + rnd() * 70), tech: pick(['React + Node', 'WordPress', 'Next.js', 'Flutter', 'Laravel']), notes: '' });
      d.payments.push({ id: this.uid('pay'), clientId: c.id, projectId: pid, amount: Math.round(value * 0.4 / 100) * 100, date: dayStr(start), method: pick(['UPI', 'Bank Transfer']), type: 'Advance', reference: '', notes: '' });
    }

    // some small daily payments this month (AMC, hosting) so today/week show data
    for (let i = 0; i < 12; i++) {
      const c = pick(d.clients.filter(x => x.status === 'Active'));
      const dt = addDays(today, -Math.floor(rnd() * 20));
      d.payments.push({ id: this.uid('pay'), clientId: c.id, projectId: '', amount: Math.round((2000 + rnd() * 10000) / 100) * 100, date: dayStr(dt), method: 'UPI', type: pick(['AMC / Renewal', 'Other']), reference: '', notes: 'Hosting / AMC renewal' });
    }
    d.payments.push({ id: this.uid('pay'), clientId: d.clients[0].id, projectId: '', amount: 8500, date: dayStr(today), method: 'UPI', type: 'AMC / Renewal', reference: '', notes: 'Annual maintenance' });

    // expenses
    for (let m = 0; m < 12; m++) {
      const base = new Date(today.getFullYear(), today.getMonth() - m, 1);
      const dt = (day) => { const x = new Date(base); x.setDate(Math.min(day, 28)); return x > today ? today : x; };
      if (dt(1) > today) continue;
      d.expenses.push({ id: this.uid('exp'), date: dayStr(dt(1)), category: 'Office Rent', amount: 12000, vendor: 'Landlord', notes: '' });
      d.expenses.push({ id: this.uid('exp'), date: dayStr(dt(5)), category: 'Salary', amount: 45000, vendor: 'Team', notes: '' });
      d.expenses.push({ id: this.uid('exp'), date: dayStr(dt(8)), category: 'Software / Tools', amount: Math.round(2000 + rnd() * 4000), vendor: 'Subscriptions', notes: '' });
      d.expenses.push({ id: this.uid('exp'), date: dayStr(dt(12)), category: 'Internet / Phone', amount: 1500, vendor: 'ISP', notes: '' });
      if (rnd() < 0.6) d.expenses.push({ id: this.uid('exp'), date: dayStr(dt(18)), category: 'Marketing', amount: Math.round(3000 + rnd() * 12000), vendor: 'Meta Ads', notes: '' });
      if (rnd() < 0.5) d.expenses.push({ id: this.uid('exp'), date: dayStr(dt(22)), category: 'Freelancer', amount: Math.round(8000 + rnd() * 20000), vendor: 'Freelancer', notes: '' });
    }

    // invoices for ongoing projects
    let n = 1;
    d.projects.filter(p => ['In Progress', 'Review', 'Completed'].includes(p.status)).slice(-8).forEach((p, i) => {
      const date = addDays(today, -Math.floor(rnd() * 40));
      d.invoices.push({ id: this.uid('inv'), number: `${d.settings.invoicePrefix || 'JNG'}-${today.getFullYear()}-${String(n++).padStart(4, '0')}`,
        clientId: p.clientId, projectId: p.id, date: dayStr(date), dueDate: dayStr(addDays(date, 15)),
        items: [{ desc: p.name + ' — ' + p.type + ' development', qty: 1, rate: p.value }], taxRate: 18, discount: 0,
        status: p.status === 'Completed' ? 'Paid' : (i % 2 ? 'Sent' : 'Draft'), notes: 'Thank you for your business!' });
    });

    this.data = d;
    this.save();
  },
};
