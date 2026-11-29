/**
 * DealerAppStore: centralized multi-tenant data engine (localStorage + JSON).
 *
 * Tables are flat and every tenant row carries `companyId`, so they map 1:1 to
 * Laravel migrations with a `company_id` column.
 *
 * NOTE: everything here runs in the browser. Role checks keep the UI and the
 * data API consistent, but they are NOT security. In Laravel, enforce them
 * again with Policies / global scopes, and hash passwords.
 */
(function (global) {
  'use strict';

  const DB_KEY = 'dealerApp.db';
  const SESSION_KEY = 'dealerApp.session';
  const SCHEMA_VERSION = 4;
  const BACKUP_FORMAT = 'dealer-app-company-backup';
  const DEMO_PASSWORD = '123456';

  const ROLES = ['super_admin', 'owner', 'operator', 'salesman', 'delivery'];
  const COMPANY_ROLES = ROLES.slice(1);
  const PAYMENT_METHODS = ['cash', 'bkash', 'nagad', 'rocket', 'cheque', 'bank_transfer'];
  const PRINT_LANGUAGES = ['bn', 'en', 'both'];
  const ORDER_STATUSES = ['pending', 'out_for_delivery', 'delivered', 'cancelled'];
  const TENANT_TABLES = ['users', 'products', 'batches', 'customers', 'orders', 'payments', 'suppliers', 'purchases', 'supplierPayments', 'employees', 'salaryAdvances', 'salaryPayouts', 'utilityTemplates', 'utilityCosts', 'fixedAssets', 'depreciationEntries', 'accountClosures', 'settlements'];

  const PERMISSIONS = {
    super_admin: ['platform.view', 'companies.manage', 'backup.manage', 'owners.manage'],
    owner: ['employee.manage', 'company.view', 'team.view', 'products.view', 'products.manage', 'customers.view', 'customers.manage', 'orders.view', 'payments.view', 'dues.view', 'suppliers.manage', 'purchases.manage', 'imports.manage'],
    operator: ['products.view', 'customers.view', 'customers.manage', 'orders.view', 'payments.view', 'suppliers.manage', 'purchases.manage', 'imports.manage'],
    salesman: ['products.view', 'customers.view_own', 'customers.create', 'orders.view_own', 'payments.view_own'],
    delivery: ['deliveries.view_own', 'payments.view_own']
  };

  class StoreError extends Error {
    constructor(code, fields) {
      super(code);
      this.name = 'StoreError';
      this.code = code;
      this.fields = fields || {};
    }
  }

  /* ---------------------------------------------------------------- helpers */
  const clone = (v) => JSON.parse(JSON.stringify(v));
  const text = (v, max = 200) => String(v == null ? '' : v).trim().slice(0, max);

  function uid(prefix) {
    const a = new Uint32Array(3);
    global.crypto.getRandomValues(a);
    return prefix + '_' + Array.from(a, (n) => n.toString(36)).join('');
  }

  /** Local (not UTC) date as YYYY-MM-DD, so "today" is right in Asia/Dhaka. */
  function localDate(offsetDays = 0) {
    const d = new Date();
    d.setDate(d.getDate() + offsetDays);
    return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
  }

  /** Converts Bangla digits, strips spaces/dashes, and turns +8801… into 01… */
  function normalizePhone(v) {
    return String(v == null ? '' : v)
      .replace(/[০-৯]/g, (d) => '০১২৩৪৫৬৭৮৯'.indexOf(d))
      .replace(/[\s-]/g, '')
      .replace(/^\+?880(?=1)/, '0');
  }
  const isValidPhone = (v) => /^01[3-9]\d{8}$/.test(v);
  const isValidEmail = (v) => /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(v);
  /** Raster data URIs only (no SVG, no remote URLs). */
  const isSafeLogo = (v) => v === '' || (typeof v === 'string' && v.length <= 400000 &&
    /^data:image\/(png|jpeg|webp);base64,[A-Za-z0-9+/]+=*$/.test(v));


  /* ------------------------------------------------------- stock batches
     Every stock lot (opening stock, a purchase, a manual add) is one batch with its own unit cost.
     Deliveries draw from the oldest batch first (FIFO) and remember which batch each unit came from,
     so cost of goods and profit are worked out batch by batch. product.stock = sum of batch remaining. */
  const r3 = (n) => Math.round((Number(n) || 0) * 1000) / 1000;
  const batchesOf = (d, cid, pid) => d.batches.filter((b) => b.companyId === cid && b.productId === pid);
  function syncStock(d, cid, pid) {
    const p = d.products.find((x) => x.id === pid && x.companyId === cid);
    if (p) p.stock = r3(batchesOf(d, cid, pid).reduce((n, b) => n + b.remaining, 0));
  }
  function newBatch(d, o) {
    const p = d.products.find((x) => x.id === o.productId && x.companyId === o.companyId) || {};
    const existing = batchesOf(d, o.companyId, o.productId);
    const stamp = String(o.date || localDate()).replace(/-/g, '').slice(2);
    let no = text(o.batchNo, 40) || ((p.sku || 'B') + '-' + stamp + '-' + String(existing.length + 1).padStart(2, '0'));
    if (existing.some((b) => b.batchNo.toLowerCase() === no.toLowerCase())) no = no + '-' + (existing.length + 1);
    const b = { id: o.id || uid('bat'), companyId: o.companyId, productId: o.productId, batchNo: no, date: o.date || localDate(), source: o.source || 'manual',
      purchaseId: o.purchaseId || null, qty: r3(o.qty), remaining: r3(o.remaining != null ? o.remaining : o.qty), unitCost: Number(o.unitCost) || 0,
      expiry: /^\d{4}-\d{2}-\d{2}$/.test(o.expiry || '') ? o.expiry : '', note: text(o.note, 200), createdAt: o.createdAt || new Date().toISOString() };
    d.batches.push(b);
    return b;
  }
  const fifo = (a, b) => String(a.date).localeCompare(String(b.date)) || String(a.createdAt).localeCompare(String(b.createdAt));
  /** Takes `qty` units from the oldest batches. Returns [{batchId,batchNo,qty,unitCost}] or null when stock is short (nothing changed). */
  function allocateFIFO(d, cid, pid, qty) {
    const list = batchesOf(d, cid, pid).filter((b) => b.remaining > 0).sort(fifo);
    if (r3(list.reduce((n, b) => n + b.remaining, 0)) < r3(qty)) return null;
    let need = r3(qty); const out = [];
    for (const b of list) {
      if (need <= 0) break;
      const take = r3(Math.min(b.remaining, need));
      b.remaining = r3(b.remaining - take); need = r3(need - take);
      out.push({ batchId: b.id, batchNo: b.batchNo, qty: take, unitCost: b.unitCost });
    }
    syncStock(d, cid, pid);
    return out;
  }
  const allocCost = (a) => (a || []).reduce((n, x) => n + x.qty * x.unitCost, 0);
  /** Splits a line's allocations in order: accepted first, then good returns, then wastage. */
  function splitAlloc(allocs, accepted, good) {
    const sold = [], back = [], lost = []; let a = accepted, g = good;
    (allocs || []).forEach((x) => {
      let q = x.qty;
      [[sold, () => a, (v) => { a = r3(a - v); }], [back, () => g, (v) => { g = r3(g - v); }]].forEach(([arr, get, dec]) => {
        const t = r3(Math.min(q, get())); if (t > 0) { arr.push(Object.assign({}, x, { qty: t })); dec(t); q = r3(q - t); }
      });
      if (q > 0) lost.push(Object.assign({}, x, { qty: q }));
    });
    return { sold, back, lost };
  }
  /** Gives every product that has stock but no batch (older data, imports, restored backups) one opening batch. */
  function migrateBatches(d) {
    if (!Array.isArray(d.batches)) d.batches = [];
    d.products.forEach((p) => {
      if (d.batches.some((b) => b.companyId === p.companyId && b.productId === p.id)) return;
      const buys = (d.purchases || []).filter((x) => x.companyId === p.companyId && x.productId === p.id);
      const q = buys.reduce((n, x) => n + Number(x.qty || 0), 0), c = buys.reduce((n, x) => n + Number(x.total || 0), 0);
      const unitCost = q ? c / q : Number(p.costPrice) || 0;
      if (Number(p.stock) > 0) newBatch(d, { companyId: p.companyId, productId: p.id, batchNo: 'OPENING', date: '2000-01-01', source: 'opening', qty: Number(p.stock), unitCost, note: 'Created from stock that existed before batch tracking' });
    });
    d.products.forEach((p) => syncStock(d, p.companyId, p.id));
  }

  /* ------------------------------------------------------------------- seed */
  function buildSeed() {
    const now = new Date().toISOString();
    const db = {
      schemaVersion: SCHEMA_VERSION,
      companies: [], users: [], products: [], batches: [], customers: [], orders: [], payments: [], suppliers: [], purchases: [], supplierPayments: [], employees: [], salaryAdvances: [], salaryPayouts: [], utilityTemplates: [], utilityCosts: [], fixedAssets: [], depreciationEntries: [], accountClosures: [], settlements: [], accountReports: [], accountOpening: [], activity: []
    };

    db.users.push({ id: 'u_super', companyId: null, role: 'super_admin', name: 'System Administrator', nameBn: 'সিস্টেম অ্যাডমিন', phone: '01700000000', password: DEMO_PASSWORD, active: true, createdAt: now });

    // One dealer only: Alam Enterprise (distributor for Meghna Group of Industries). Products are the Meghna Group items from the printed cash memo / daily hisab (demo prices and stock are placeholders: owner sets real ones); shops are added by the owner / operator.
    const tenants = [
      {
        key: 'ae',
        company: { code: 'AE', nameEn: 'Alam Enterprise', nameBn: 'আলম এন্টারপ্রাইজ', address: 'G.E.M Gate, North Patenga, Chattogram', addressBn: 'জি.ই.এম গেইট, উত্তর পতেঙ্গা, চট্টগ্রাম', phone: '01688-251870', email: '', printLanguage: 'bn', paymentMethods: ['cash', 'bkash', 'nagad', 'cheque', 'bank_transfer'] },
        users: [
          ['owner', 'Owner', 'মালিক', '01800000001'],
          ['operator', 'Operator', 'অপারেটর', '01800000002'],
          ['salesman', 'Sales Rep', 'সেলস রিপ্রেজেন্টেটিভ', '01800000003'],
          ['delivery', 'Delivery Man', 'ডেলিভারি ম্যান', '01800000004']
        ],
        products: [
          ['MGI-001', "Fresh Water 8 L", "ফ্রেশ পানি (৮ লিটার)", 'carton', 420, 150, 5],
          ['MGI-002', "Fresh Water 5 L", "ফ্রেশ পানি (৫ লিটার)", 'carton', 360, 150, 5],
          ['MGI-003', "Fresh Water 2 L", "ফ্রেশ পানি (২ লিটার)", 'carton', 300, 150, 5],
          ['MGI-004', "Fresh Water 1 L", "ফ্রেশ পানি (১ লিটার)", 'carton', 260, 150, 5],
          ['MGI-005', "Fresh Water 500 ml", "ফ্রেশ পানি (৫০০ এমএল)", 'carton', 240, 150, 5],
          ['MGI-006', "Fresh Water 300 ml", "ফ্রেশ পানি (৩০০ এমএল)", 'carton', 220, 150, 5],
          ['MGI-007', "Fresh Water 250 ml", "ফ্রেশ পানি (২৫০ এমএল)", 'carton', 200, 150, 5],
          ['MGI-008', "Fresh Atta 5 kg", "ফ্রেশ আটা (৫ কেজি)", 'bag', 310, 150, 5],
          ['MGI-009', "Fresh Atta 2 kg", "ফ্রেশ আটা (২ কেজি)", 'bag', 170, 150, 5],
          ['MGI-010', "Fresh Atta 1 kg", "ফ্রেশ আটা (১ কেজি)", 'bag', 95, 150, 5],
          ['MGI-011', "Whole Wheat Atta 1 kg", "হোল হুইট আটা (১ কেজি)", 'bag', 110, 150, 5],
          ['MGI-012', "Fresh Maida 1 kg", "ফ্রেশ ময়দা (১ কেজি)", 'bag', 100, 150, 5],
          ['MGI-013', "Fresh Suji 500 g", "ফ্রেশ সুজি (৫০০ গ্রাম)", 'bag', 70, 150, 5],
          ['MGI-014', "Fresh Milk Powder 500 g", "ফ্রেশ মিল্ক পাউডার (৫০০ গ্রাম)", 'carton', 2100, 150, 5],
          ['MGI-015', "Fresh Milk Powder 250 g", "ফ্রেশ মিল্ক পাউডার (২৫০ গ্রাম)", 'carton', 1150, 150, 5],
          ['MGI-016', "Fresh Milk Powder 75 g", "ফ্রেশ মিল্ক পাউডার (৭৫ গ্রাম)", 'carton', 520, 150, 5],
          ['MGI-017', "Fresh Milk Powder 25 g", "ফ্রেশ মিল্ক পাউডার (২৫ গ্রাম)", 'carton', 480, 150, 5],
          ['MGI-018', "Fresh Milk Powder 10 g", "ফ্রেশ মিল্ক পাউডার (১০ গ্রাম)", 'carton', 420, 150, 5],
          ['MGI-019', "Pure Milk Powder 2 kg", "পিউর মিল্ক পাউডার (২ কেজি)", 'carton', 3400, 150, 5],
          ['MGI-020', "Pure Milk Powder 1 kg", "পিউর মিল্ক পাউডার (১ কেজি)", 'carton', 1700, 150, 5],
          ['MGI-021', "Pure Milk Powder 500 g", "পিউর মিল্ক পাউডার (৫০০ গ্রাম)", 'carton', 880, 150, 5],
          ['MGI-022', "Pure Milk Powder 200 g", "পিউর মিল্ক পাউডার (২০০ গ্রাম)", 'carton', 360, 150, 5],
          ['MGI-023', "Pure Milk Powder 50 g", "পিউর মিল্ক পাউডার (৫০ গ্রাম)", 'carton', 110, 150, 5],
          ['MGI-024', "Pure Pusti 5 g (1 carton = 420 pcs)", "পিউর পুষ্টি (৫ গ্রাম) ১ কার্টুন = ৪২০ পিস", 'carton', 3200, 150, 2],
          ['MGI-025', "Fresh Sugar 1 kg (1 bag = 20 pcs)", "ফ্রেশ চিনি (১ কেজি) ১ ব্যাগ = ২০ পিস", 'bag', 780, 150, 5],
          ['MGI-026', "Fresh Sugar 500 g (1 bag = 20 pcs)", "ফ্রেশ চিনি (৫০০ গ্রাম) ১ ব্যাগ = ২০ পিস", 'bag', 420, 150, 5],
          ['MGI-027', "Fresh Tea Leaf P 400 g (1 bag = 50 pcs)", "ফ্রেশ চা পাতা (পি ৪০০ গ্রাম) ১ ব্যাগ = ৫০ পিস", 'bag', 3000, 150, 5],
          ['MGI-028', "Fresh Tea Leaf P 200 g (1 bag = 100 pcs)", "ফ্রেশ চা পাতা (পি ২০০ গ্রাম) ১ ব্যাগ = ১০০ পিস", 'bag', 2900, 150, 5],
          ['MGI-029', "Fresh Tea Leaf P 100 g (1 bag = 200 pcs)", "ফ্রেশ চা পাতা (পি ১০০ গ্রাম) ১ ব্যাগ = ২০০ পিস", 'bag', 2800, 150, 5],
          ['MGI-030', "Fresh Tea Leaf P 50 g (1 bag = 300 pcs)", "ফ্রেশ চা পাতা (পি ৫০ গ্রাম) ১ ব্যাগ = ৩০০ পিস", 'bag', 2700, 150, 5],
          ['MGI-031', "Fresh Tea Leaf P 15 g (1 bag = 50 pcs)", "ফ্রেশ চা পাতা (পি ১৫ গ্রাম) ১ ব্যাগ = ৫০ পিস", 'bag', 1400, 150, 5],
          ['MGI-032', "Gold Tea 500 g (1 bag = 40 pcs)", "গোল্ড টি (৫০০ গ্রাম) ১ ব্যাগ = ৪০ পিস", 'bag', 2600, 150, 5],
          ['MGI-033', "D Tea 500 g (1 bag = 40 pcs)", "ডি চা (৫০০ গ্রাম) ১ ব্যাগ = ৪০ পিস", 'bag', 2500, 150, 5],
          ['MGI-034', "D Tea 250 g (1 bag = 80 pcs)", "ডি চা (২৫০ গ্রাম) ১ ব্যাগ = ৮০ পিস", 'bag', 1250, 150, 5],
          ['MGI-035', "Tea Bag P 100 g (1 carton = 40 pcs)", "টি ব্যাগ (পি ১০০ গ্রাম) ১ কার্টুন = ৪০ পিস", 'carton', 1500, 150, 5],
          ['MGI-036', "Poly 1.5 g x 25 x 20", "পলি = ১.৫ গ্রাম x ২৫ x ২০", 'carton', 900, 150, 5],
          ['MGI-037', "Green Tea 37.5 g (24 pcs/carton)", "গ্রীন টি ৩৭.৫ গ্রাম (২৪ পিস/কার্টন)", 'carton', 1100, 150, 5],
          ['MGI-038', "Maida Super 25 kg (1 bag)", "ময়দা সুপার ২৫ কেজি (১ ব্যাগ)", 'bag', 2100, 150, 5],
          ['MGI-039', "Maida Harek 25 kg (1 bag)", "ময়দা হরেক ২৫ কেজি (১ ব্যাগ)", 'bag', 2000, 150, 5]
        ],
        customers: [
          // [shopEn, shopBn, contact, phone, area, areaBn, salesman index, seeded due (opening), route due offset]
          ['Rahim Store', 'রহিম স্টোর', 'Abdur Rahim', '01711000001', 'Patenga', 'পতেঙ্গা', 0, 12000],
          ['Karim General Store', 'করিম জেনারেল স্টোর', 'Abdul Karim', '01811000002', 'Halishahar', 'হালিশহর', 0, 0],
          ['Sumi Mini Mart', 'সুমি মিনি মার্ট', 'Sumi Akter', '01911000003', 'Agrabad', 'আগ্রাবাদ', 0, 25000],
          ['Hasan Traders', 'হাসান ট্রেডার্স', 'Hasan Ali', '01611000004', 'Chawkbazar', 'চকবাজার', 0, 4500],
          ['New Bismillah Store', 'নিউ বিসমিল্লাহ স্টোর', 'Nurul Islam', '01511000005', 'Bakalia', 'বাকলিয়া', 0, 0],
          ['Mayer Doa Bhandar', 'মায়ের দোয়া ভান্ডার', 'Shafiq Uddin', '01311000006', 'Kalurghat', 'কালুরঘাট', 0, 8000],
          ['City Super Shop', 'সিটি সুপার শপ', 'Jahangir Alam', '01711000007', 'GEC Circle', 'জিইসি সার্কেল', 0, 40000],
          ['Bhai Bhai Store', 'ভাই ভাই স্টোর', 'Salam Mia', '01811000008', 'Pahartali', 'পাহাড়তলী', 0, 0]
        ]
      }
    ];

    tenants.forEach((tn) => {
      const cid = 'c_' + tn.key;
      db.companies.push(Object.assign({ id: cid, logo: '', status: 'active', createdAt: now, updatedAt: now }, tn.company));

      const users = tn.users.map((u, i) => ({ id: `u_${tn.key}_${i + 1}`, companyId: cid, role: u[0], name: u[1], nameBn: u[2], phone: u[3], password: DEMO_PASSWORD, active: true, createdAt: now }));
      db.users.push(...users);
      const sales = users.filter((u) => u.role === 'salesman');
      const driver = users.find((u) => u.role === 'delivery');

      const products = tn.products.map((p, i) => ({ id: `p_${tn.key}_${i + 1}`, companyId: cid, sku: p[0], nameEn: p[1], nameBn: p[2], unit: p[3], price: p[4], stock: 0, reorderLevel: p[6] }));
      db.products.push(...products);
      const seedStock = tn.products.map((p) => p[5]);

      const customers = tn.customers.map((c, i) => ({ id: `s_${tn.key}_${i + 1}`, companyId: cid, shopEn: c[0], shopBn: c[1], contact: c[2], phone: c[3], area: c[4], areaBn: c[5], salesmanId: sales[c[6]].id, due: c[7], openingDue: c[7], routeDueDate: localDate(i % 3), createdAt: new Date().toISOString() }));
      db.customers.push(...customers);

      // One order of every kind, oldest first. cu = customer, it = [[product, qty], …], disc/vat = [mode, value], good/waste = per line, paid = amount collected on delivery.
      const plan = [
        { d: -9, st: 'delivered', cu: 0, it: [[0, 10], [7, 20], [12, 15]], paid: 'full', method: 'cash' },
        { d: -8, st: 'delivered', cu: 2, it: [[3, 12], [13, 4], [24, 6]], disc: ['percent', 5], paid: 'part', method: 'bkash' },
        { d: -7, st: 'delivered', cu: 3, it: [[26, 8], [27, 5], [30, 3]], vat: ['percent', 5], paid: 'none' },
        { d: -6, st: 'delivered', cu: 6, it: [[18, 3], [19, 6], [20, 10], [21, 12]], disc: ['amount', 500], vat: ['percent', 5], paid: 'full', method: 'cheque' },
        { d: -5, st: 'delivered', cu: 1, it: [[1, 10], [4, 8], [8, 10]], good: [0, 2, 0], paid: 'full', method: 'nagad' },
        { d: -4, st: 'delivered', cu: 5, it: [[14, 6], [15, 8], [16, 10]], waste: [0, 2, 1], paid: 'part', method: 'cash' },
        { d: -3, st: 'delivered', cu: 7, it: [[37, 2], [38, 2], [35, 6]], good: [0, 1, 0], waste: [1, 0, 0], disc: ['percent', 3], paid: 'full', method: 'bank_transfer' },
        { d: -3, st: 'cancelled', cu: 4, it: [[2, 5], [5, 5]], note: 'Shop closed for holiday' },
        { d: -2, st: 'delivered', cu: 0, it: [[28, 4], [29, 4], [31, 6]], paid: 'part', method: 'cash' },
        { d: -2, st: 'out_for_delivery', cu: 2, it: [[6, 10], [9, 25], [10, 20]] },
        { d: -1, st: 'out_for_delivery', cu: 6, it: [[22, 2], [33, 5], [34, 5]], disc: ['percent', 2] },
        { d: -1, st: 'pending', cu: 3, it: [[11, 12], [17, 10]] },
        { d: -1, st: 'cancelled', cu: 7, it: [[36, 3]] },
        { d: 0, st: 'pending', cu: 1, it: [[32, 6], [25, 4]], vat: ['percent', 5] },
        { d: 0, st: 'pending', cu: 5, it: [[0, 6], [3, 6], [7, 10]] },
        { d: 0, st: 'pending', cu: 4, it: [[26, 6], [27, 6], [28, 3], [29, 3]], disc: ['percent', 5] },
        { d: 0, st: 'pending', cu: 7, it: [[23, 10], [24, 5], [12, 20]] }
      ];
      // Stock: two batches per product (older = cheaper), sized so today's stock = 150 after the seeded deliveries.
      const usedQty = products.map(() => 0);
      plan.forEach((o) => { if (['out_for_delivery', 'delivered'].includes(o.st)) o.it.forEach(([pi, q]) => { usedQty[pi] += q; }); });
      products.forEach((p, pi) => {
        const total = seedStock[pi] + usedQty[pi];
        if (total <= 0) return;
        const cost = Math.round(p.price * (0.76 + 0.03 * (pi % 4)));
        const first = Math.round(total * 0.6);
        newBatch(db, { companyId: cid, productId: p.id, batchNo: 'B-01', date: localDate(-60), source: 'opening', qty: first, unitCost: cost, note: 'Opening stock' });
        newBatch(db, { companyId: cid, productId: p.id, batchNo: 'B-02', date: localDate(-20), source: 'manual', qty: total - first, unitCost: Math.round(cost * 1.06) });
        syncStock(db, cid, p.id);
      });
      plan.forEach((o, i) => {
        const customer = customers[o.cu];
        const items = o.it.map(([pi, qty]) => ({ productId: products[pi].id, qty, price: products[pi].price }));
        const subtotal = items.reduce((n, it) => n + it.qty * it.price, 0);
        const dm = o.disc ? o.disc[0] : 'percent', vm = o.vat ? o.vat[0] : 'percent';
        const discount = o.disc ? (dm === 'amount' ? Math.min(subtotal, o.disc[1]) : subtotal * o.disc[1] / 100) : 0;
        const vat = o.vat ? (vm === 'amount' ? o.vat[1] : (subtotal - discount) * o.vat[1] / 100) : 0;
        const total = Math.max(0, subtotal - discount + vat);
        const out = ['out_for_delivery', 'delivered'].includes(o.st);
        const order = {
          id: `o_${tn.key}_${i + 1}`, companyId: cid, number: `${tn.company.code}-${1001 + i}`, date: localDate(o.d),
          customerId: customer.id, salesmanId: customer.salesmanId, deliveryManId: out ? driver.id : null,
          status: o.st, items, subtotal, discount, discountMode: dm, vat, vatMode: vm, total, note: o.note || '', createdAt: new Date().toISOString()
        };
        if (out) order.assignedAt = new Date().toISOString();
        if (out) items.forEach((it) => { it.allocations = allocateFIFO(db, cid, it.productId, it.qty); });
        if (o.st === 'delivered') {
          let returned = 0, wastage = 0;
          items.forEach((it, li) => {
            const good = (o.good || [])[li] || 0, waste = (o.waste || [])[li] || 0, accepted = it.qty - good - waste;
            const sp = splitAlloc(it.allocations, accepted, good);
            sp.back.forEach((x) => { const b = db.batches.find((y) => y.id === x.batchId); if (b) b.remaining = r3(b.remaining + x.qty); });
            syncStock(db, cid, it.productId);
            Object.assign(it, { acceptedQty: accepted, goodReturnQty: good, wastageQty: waste, soldBatches: sp.sold, returnBatches: sp.back, wasteBatches: sp.lost, cost: allocCost(sp.sold), wasteCost: allocCost(sp.lost) });
            returned += good * it.price; wastage += waste * it.price;
          });
          const net = Math.max(0, total - returned - wastage);
          const paid = o.paid === 'full' ? net : o.paid === 'part' ? Math.round(net * 0.5) : 0;
          Object.assign(order, { goodReturnValue: returned, wastageValue: wastage, netBill: net, paid, reconciledAt: new Date().toISOString(), reconciledBy: driver.id });
          if (paid > 0) {
            const pay = { id: `m_${tn.key}_${i + 1}`, companyId: cid, orderId: order.id, customerId: customer.id, method: o.method || 'cash', amount: paid, date: order.date, collectedBy: driver.id, note: 'Delivery collection' };
            if (pay.method === 'cheque') Object.assign(pay, { chequeNo: 'CHQ-' + (4400 + i), chequeDate: order.date });
            db.payments.push(pay);
          }
          customer.due = (Number(customer.due) || 0) + net - paid;
        }
        db.orders.push(order);
      });
      // Separate due collections by the sales rep (not tied to one order).
      [[0, 5000, 'cash', -2], [5, 3000, 'bkash', -1], [6, 10000, 'bank_transfer', 0], [2, 2500, 'nagad', 0]].forEach(([ci, amount, method, off], k) => {
        const c = customers[ci], amt = Math.min(amount, Number(c.due) || 0); if (amt <= 0) return;
        db.payments.push({ id: `m_${tn.key}_s${k + 1}`, companyId: cid, orderId: null, customerId: c.id, method, amount: amt, date: localDate(off), collectedBy: sales[0].id, note: 'Due collection' });
        c.due -= amt;
      });
    });

    return db;
  }

  /* ------------------------------------------------------------ persistence */
  let db = null;
  const listeners = [];

  function persist(next) {
    try {
      global.localStorage.setItem(DB_KEY, JSON.stringify(next));
    } catch (e) {
      throw new StoreError('storage_full');
    }
  }

  function read() {
    let raw = null;
    try { raw = global.localStorage.getItem(DB_KEY); } catch (e) { throw new StoreError('storage_unavailable'); }
    if (!raw) return null;
    try {
      const parsed = JSON.parse(raw);
      if (Array.isArray(parsed.companies) && Array.isArray(parsed.users) && parsed.schemaVersion <= SCHEMA_VERSION) {
        parsed.suppliers = Array.isArray(parsed.suppliers) ? parsed.suppliers : [];
        parsed.purchases = Array.isArray(parsed.purchases) ? parsed.purchases : [];
        parsed.supplierPayments = Array.isArray(parsed.supplierPayments) ? parsed.supplierPayments : [];
        ['employees','salaryAdvances','salaryPayouts','utilityTemplates','utilityCosts','fixedAssets','depreciationEntries','accountClosures','settlements','accountReports','accountOpening'].forEach(k => parsed[k] = Array.isArray(parsed[k]) ? parsed[k] : []);
        // v3: every shop carries an opening balance (older shops: their balance at upgrade time) and a created date.
        (Array.isArray(parsed.customers) ? parsed.customers : []).forEach((c) => {
          if (!Number.isFinite(Number(c.openingDue)) || c.openingDue === '' || c.openingDue == null) c.openingDue = Number(c.due) || 0;
          if (!c.createdAt) c.createdAt = new Date().toISOString();
        });
        parsed.batches = Array.isArray(parsed.batches) ? parsed.batches : [];
        parsed.products = Array.isArray(parsed.products) ? parsed.products : [];
        migrateBatches(parsed);
        (Array.isArray(parsed.orders) ? parsed.orders : []).forEach((o) => { if (o.status === 'approved') o.status = 'pending'; }); // 'approved' step removed
        parsed.schemaVersion = SCHEMA_VERSION;
        try { global.localStorage.setItem(DB_KEY, JSON.stringify(parsed)); } catch (e) { throw new StoreError('storage_full'); }
        return parsed;
      }
    } catch (e) { /* handled below */ }
    // Never silently destroy unreadable data: keep a copy before re-seeding.
    try { global.localStorage.setItem(DB_KEY + '.corrupt.' + Date.now(), raw); }
    catch (e) { throw new StoreError('storage_full'); }
    return null;
  }

  /** All writes go through here: mutate a draft, persist, then commit. */
  /* Applies one order's delivery result (shared by the delivery man's own reconcile and the office settlement).
     Per line: delivered (<= ordered), good return and wastage (together <= delivered). Sold = delivered - return - wastage.
     Bill = order total x (sold value / order subtotal), so discount and VAT shrink in proportion.
     Returned and undelivered units go back into the batch they came from; wastage is not restocked. */
  function applyReconcile(d, u, o, input) {
    const num=(v,def)=>{ const n=Number(v===undefined||v===null||v===''?def:v); return Number.isFinite(n)?n:0; };
    input = input || {};
    if (input.paid && Number(input.paid) > 0 && input.method && !PAYMENT_METHODS.includes(input.method)) throw new StoreError('validation');
    const cid = u.companyId;
    let returned=0, wastage=0, short=0, soldValue=0;
    const lines=o.items.map((it,i)=>{const p=d.products.find(x=>x.id===it.productId&&x.companyId===cid); const v=(input.lines||[])[i]||{};
      const delivered=r3(Math.max(0,Math.min(it.qty,num(v.delivered,it.qty))));
      const good=r3(Math.max(0,Math.min(delivered,num(v.goodReturn,0))));
      const waste=r3(Math.max(0,Math.min(delivered-good,num(v.wastage,0))));
      const sold=r3(delivered-good-waste), undelivered=r3(it.qty-delivered), back=r3(good+undelivered);
      returned+=good*it.price; wastage+=waste*it.price; short+=undelivered*it.price; soldValue+=sold*it.price;
      const line=Object.assign({},it,{deliveredQty:delivered,acceptedQty:sold,goodReturnQty:good,wastageQty:waste});
      if(Array.isArray(it.allocations)&&it.allocations.length){
        const sp=splitAlloc(it.allocations,sold,back);
        sp.back.forEach(x=>{const b=d.batches.find(y=>y.id===x.batchId&&y.companyId===cid); if(b) b.remaining=r3(b.remaining+x.qty);});
        if(p) syncStock(d,cid,p.id);
        Object.assign(line,{soldBatches:sp.sold,returnBatches:sp.back,wasteBatches:sp.lost,cost:allocCost(sp.sold),wasteCost:allocCost(sp.lost)});
      } else if(p&&back>0){
        const last=batchesOf(d,cid,p.id).sort(fifo).pop();
        if(last){ last.remaining=r3(last.remaining+back); last.qty=Math.max(last.qty,last.remaining); } else newBatch(d,{companyId:cid,productId:p.id,batchNo:'RETURN',date:localDate(),source:'manual',qty:back,unitCost:Number(p.costPrice)||0});
        syncStock(d,cid,p.id);
      }
      return line;});
    const sub=Number(o.subtotal)>0?Number(o.subtotal):lines.reduce((n,x)=>n+x.qty*x.price,0);
    const net=Math.round(Math.max(0,Math.min(Number(o.total),Number(o.total)*(soldValue/(sub||1))))*100)/100;
    const paid=Math.round(Math.max(0,Math.min(net,num(input.paid,0)))*100)/100;
    const customer=d.customers.find(x=>x.id===o.customerId&&x.companyId===cid); if(!customer) throw new StoreError('validation');
    customer.due=Math.round(Math.max(0,(Number(customer.due)||0)+net-paid)*100)/100;
    o.items=lines; o.goodReturnValue=returned; o.wastageValue=wastage; o.undeliveredValue=short; o.netBill=net; o.paid=(Number(o.paid)||0)+paid; o.status='delivered'; o.reconciledAt=new Date().toISOString(); o.reconciledBy=u.id;
    return { net, paid, returned, wastage, short, soldValue, method: PAYMENT_METHODS.includes(input.method)?input.method:'cash' };
  }

  /* ---- Delivery settlement: shared by "save" and "edit" -------------------------------------------------
     applySettlementBody applies one settlement's numbers (orders + old-sale return / wastage) and fills `st`.
     reverseSettlement undoes everything a saved settlement did, so an edit = reverse the old one, then apply the new numbers. */
  function applySettlementBody(d, u, driver, date, input, st) {
    const cid=u.companyId, num=(v,def)=>{ const n=Number(v===undefined||v===null||v===''?def:v); return Number.isFinite(n)?n:0; }, money=(n)=>Math.round(n*100)/100;
    const orderIn=Array.isArray(input.orders)?input.orders:[], adjIn=Array.isArray(input.adjustments)?input.adjustments:[];
    if(!orderIn.length && !adjIn.length) throw new StoreError('validation',{items:'err_required'});
    if(new Set(orderIn.map(x=>x.orderId)).size!==orderIn.length) throw new StoreError('validation');
    const shopSeen=new Map(); const touch=(c)=>{ if(!shopSeen.has(c.id)) shopSeen.set(c.id,{customerId:c.id,dueBefore:Math.max(0,Number(c.due)||0),dueAfter:0}); };
    const T={orderCount:0,orderTotal:0,soldValue:0,returnValue:0,wastageValue:0,undeliveredValue:0,netBill:0,collected:0,byMethod:{},orderDue:0,oldReturnValue:0,oldWastageValue:0,adjustmentTotal:0,adjustmentApplied:0};
    orderIn.forEach(oi=>{
      const o=d.orders.find(x=>x.id===oi.orderId&&x.companyId===cid&&x.deliveryManId===driver.id&&x.status==='out_for_delivery'); if(!o) throw new StoreError('validation');
      const c=d.customers.find(x=>x.id===o.customerId&&x.companyId===cid); if(!c) throw new StoreError('validation'); touch(c);
      const r=applyReconcile(d,u,o,oi);
      if(r.paid>0){ d.payments.push({id:uid('pay'),companyId:cid,orderId:o.id,customerId:o.customerId,method:r.method,amount:r.paid,date,collectedBy:driver.id,recordedBy:u.id,settlementId:st.id,note:'Delivery settlement '+st.number}); T.byMethod[r.method]=money((T.byMethod[r.method]||0)+r.paid); }
      st.orders.push({orderId:o.id,number:o.number,customerId:o.customerId,orderTotal:Number(o.total)||0,soldValue:r.soldValue,returnValue:r.returned,wastageValue:r.wastage,undeliveredValue:r.short,netBill:r.net,paid:r.paid,method:r.paid>0?r.method:'',due:money(r.net-r.paid)});
      T.orderCount++; T.orderTotal+=Number(o.total)||0; T.soldValue+=r.soldValue; T.returnValue+=r.returned; T.wastageValue+=r.wastage; T.undeliveredValue+=r.short; T.netBill+=r.net; T.collected+=r.paid;
    });
    adjIn.forEach(ai=>{
      const c=d.customers.find(x=>x.id===ai.customerId&&x.companyId===cid), p=d.products.find(x=>x.id===ai.productId&&x.companyId===cid);
      const kind=ai.kind==='wastage'?'wastage':'return', qty=r3(num(ai.qty,0)), price=num(ai.price,p?p.price:0);
      if(!c||!p||!(qty>0)||!(price>=0)) throw new StoreError('validation');
      touch(c);
      const amount=money(qty*price), raw=Number(c.due)||0, before=Math.max(0,raw), applied=money(Math.min(before,amount)); c.due=money(raw-applied);
      const last=batchesOf(d,cid,p.id).sort(fifo).pop(); const unitCost=last?Number(last.unitCost)||0:Number(p.costPrice)||0;
      let batchId='';
      if(kind==='return'){ const nb=newBatch(d,{companyId:cid,productId:p.id,batchNo:'RETURN',date,source:'manual',qty,unitCost,note:'Return from '+(c.shopEn||c.shopBn)+' ('+st.number+')'}); batchId=nb.id; syncStock(d,cid,p.id); T.oldReturnValue+=amount; }
      else T.oldWastageValue+=amount;
      T.adjustmentTotal+=amount; T.adjustmentApplied+=applied;
      st.adjustments.push({id:uid('adj'),customerId:c.id,productId:p.id,kind,qty,price,amount,applied,unitCost,cost:money(qty*unitCost),batchId});
    });
    shopSeen.forEach((v,id)=>{ const c=d.customers.find(x=>x.id===id); v.dueAfter=Math.max(0,Number(c.due)||0); st.shops.push(v); });
    T.orderDue=money(T.netBill-T.collected);
    Object.keys(T).forEach(k=>{ if(typeof T[k]==='number') T[k]=money(T[k]); });
    st.totals=T;
  }
  /* Undoes a saved settlement: orders go back to "out for delivery" with their original lines, the stock that came back is taken out
     again, shop dues move back by exactly what the settlement added / removed, its payments are deleted and its old-sale return
     batches are removed. Refuses (nothing changes) when later activity makes that unsafe. Returns the ids of the shops touched. */
  function reverseSettlement(d, u, st) {
    const cid=u.companyId, money=(n)=>Math.round(n*100)/100, touched=new Set();
    const closed=(day)=>d.accountClosures.some(x=>x.companyId===cid&&x.month===String(day||'').slice(0,7));
    if(closed(st.date)) throw new StoreError('settlement_closed');
    (st.orders||[]).forEach(so=>{
      const o=d.orders.find(x=>x.id===so.orderId&&x.companyId===cid);
      if(!o||o.status!=='delivered'||o.deliveryManId!==st.deliveryManId) throw new StoreError('settlement_locked');
      if(closed(o.date)) throw new StoreError('settlement_closed');
      const c=d.customers.find(x=>x.id===o.customerId&&x.companyId===cid); if(!c) throw new StoreError('settlement_locked');
      o.items=o.items.map(it=>{
        if(!Array.isArray(it.allocations)||!it.allocations.length||!Array.isArray(it.returnBatches)) throw new StoreError('settlement_locked');
        it.returnBatches.forEach(x=>{ const b=d.batches.find(y=>y.id===x.batchId&&y.companyId===cid); if(!b||b.remaining+0.0005<x.qty) throw new StoreError('settlement_stock'); b.remaining=r3(b.remaining-x.qty); });
        syncStock(d,cid,it.productId);
        const line=Object.assign({},it); ['deliveredQty','acceptedQty','goodReturnQty','wastageQty','soldBatches','returnBatches','wasteBatches','cost','wasteCost'].forEach(k=>{ delete line[k]; });
        return line;
      });
      c.due=money((Number(c.due)||0)-((Number(so.netBill)||0)-(Number(so.paid)||0))); touched.add(c.id);
      ['goodReturnValue','wastageValue','undeliveredValue','netBill','reconciledAt','reconciledBy'].forEach(k=>{ delete o[k]; });
      o.status='out_for_delivery';
      const left=money((Number(o.paid)||0)-(Number(so.paid)||0)); if(left>0) o.paid=left; else delete o.paid;
    });
    d.payments=d.payments.filter(p=>!(p.companyId===cid&&p.settlementId===st.id));
    const used=new Set();
    (st.adjustments||[]).forEach(a=>{
      const c=d.customers.find(x=>x.id===a.customerId&&x.companyId===cid);
      if(c){ c.due=money((Number(c.due)||0)+(Number(a.applied)||0)); touched.add(c.id); }
      if(a.kind!=='return') return;
      // settlements saved before batchId was recorded: find the batch by its note / product / qty
      const b=a.batchId?d.batches.find(y=>y.id===a.batchId&&y.companyId===cid)
        :d.batches.find(y=>y.companyId===cid&&y.productId===a.productId&&y.source==='manual'&&/^RETURN/.test(y.batchNo)&&String(y.note||'').includes('('+st.number+')')&&Math.abs(y.qty-a.qty)<0.0005&&!used.has(y.id));
      if(!b||Math.abs(b.remaining-b.qty)>0.0005) throw new StoreError('settlement_stock');
      used.add(b.id); d.batches=d.batches.filter(y=>y.id!==b.id); syncStock(d,cid,a.productId);
    });
    return touched;
  }

  function transaction(mutator) {
    const draft = clone(read() || db);
    const result = mutator(draft);
    persist(draft);
    db = draft;
    return result === undefined ? undefined : clone(result);
  }


  /** Income statement + balance sheet for one company, as at the end of `month` (data-only, no auth). */
  function buildAccountReports(d, cid, month) {
    const end = month + '-31', num = (v) => Number(v) || 0, sum = (rows, f) => rows.reduce((n, x) => n + num(f(x)), 0);
    const mine = (t) => d[t].filter((x) => x.companyId === cid);
    const company = findCompany(d, cid);
    const orders = mine('orders').filter((o) => o.status === 'delivered'), purchases = mine('purchases'), products = mine('products');
    const unitCost = (pid, upTo) => { const buys = purchases.filter((x) => x.productId === pid && x.date <= upTo), q = sum(buys, (x) => x.qty), c = sum(buys, (x) => x.total); const p = products.find((x) => x.id === pid); return q ? c / q : num(p && p.costPrice); };
    const lineQty = (it) => num(it.acceptedQty != null ? it.acceptedQty : it.qty);
    // Batch costing: a delivered line carries the cost of the batches it was drawn from; older lines fall back to the average purchase cost.
    const lineCogs = (it) => it.cost != null ? num(it.cost) : lineQty(it) * unitCost(it.productId, end);
    const lineWaste = (it) => it.wasteCost != null ? num(it.wasteCost) : num(it.wastageQty) * unitCost(it.productId, end);
    const inMonth = (x) => String(x.date || '').slice(0, 7) === month;
    /* ----- income statement (month) ----- */
    const mOrders = orders.filter(inMonth);
    const grossSales = sum(mOrders, (o) => o.subtotal), discounts = sum(mOrders, (o) => o.discount), netSales = Math.max(0, grossSales - discounts);
    const cogs = sum(mOrders, (o) => sum(o.items || [], lineCogs));
    const wastage = sum(mOrders, (o) => sum(o.items || [], lineWaste));
    const salaries = sum(mine('salaryPayouts').filter((x) => x.month === month), (x) => x.netPayable);
    const utilityRows = mine('utilityCosts').filter((x) => x.month === month);
    const utilities = sum(utilityRows, (x) => x.amount);
    const depreciation = sum(mine('depreciationEntries').filter((x) => x.month === month), (x) => x.amount);
    const grossProfit = netSales - cogs, opex = salaries + utilities + depreciation;
    const income = { month, grossSales, discounts, netSales, cogs, grossProfit, wastage, salaries, utilities, depreciation, totalExpenses: opex + wastage, netProfit: grossProfit - wastage - opex,
      utilityLines: utilityRows.map((x) => ({ name: x.name, nameBn: x.nameBn, amount: num(x.amount) })) };
    /* ----- balance sheet (cumulative up to month end) ----- */
    const upTo = (x) => String(x.date || '') <= end, mUpTo = (x) => String(x.month || '') <= month;
    const methods = (company.paymentMethods || []).slice();
    const ob = (d.accountOpening || []).find((x) => x.companyId === cid), opening = (m) => ob && ob.month <= month ? num(ob.cash && ob.cash[m]) : 0;
    const cash = methods.map((method) => {
      const inflow = sum(mine('payments').filter((x) => x.method === method && upTo(x)), (x) => x.amount);
      const out = sum(mine('supplierPayments').filter((x) => x.method === method && upTo(x)), (x) => x.amount) + sum(mine('salaryPayouts').filter((x) => x.method === method && mUpTo(x)), (x) => x.netPayable)
        + sum(mine('salaryAdvances').filter((x) => x.method === method && upTo(x)), (x) => x.amount) + sum(mine('utilityCosts').filter((x) => x.method === method && mUpTo(x)), (x) => x.amount);
      return { method, balance: inflow - out + opening(method) };
    });
    const cashTotal = sum(cash, (x) => x.balance);
    const receivables = sum(mine('customers'), (c) => num(c.openingDue)
      + sum(orders.filter((o) => o.customerId === c.id && upTo(o)), (o) => o.netBill != null ? o.netBill : o.total)
      - sum(mine('payments').filter((p) => p.customerId === c.id && upTo(p)), (p) => p.amount));
    // Stock at cost as at month end, batch by batch: what is on the shelf now, plus what later orders took out of each batch.
    const laterOrders = d.orders.filter((o) => o.companyId === cid && ['out_for_delivery', 'delivered'].includes(o.status) && String(o.date || '') > end);
    const outOfBatch = {}; let legacyLater = 0;
    laterOrders.forEach((o) => (o.items || []).forEach((it) => {
      const rows = o.status === 'delivered' && it.soldBatches ? (it.soldBatches || []).concat(it.wasteBatches || []) : (it.allocations || []);
      if (!rows.length) legacyLater += num(it.qty) - num(it.goodReturnQty) > 0 ? (num(it.qty) - num(it.goodReturnQty)) * unitCost(it.productId, end) : 0;
      rows.forEach((x) => { outOfBatch[x.batchId] = num(outOfBatch[x.batchId]) + num(x.qty); });
    }));
    const inventory = sum(mine('batches').filter((b) => String(b.date || '') <= end), (b) => (num(b.remaining) + num(outOfBatch[b.id])) * num(b.unitCost)) + legacyLater;
    const assets = mine('fixedAssets').filter((a) => String(a.purchaseDate || '') <= end);
    const fixedCost = sum(assets, (a) => a.purchaseCost);
    const accDep = sum(mine('depreciationEntries').filter((x) => mUpTo(x) && assets.some((a) => a.id === x.assetId)), (x) => x.amount);
    const fixedNet = Math.max(0, fixedCost - accDep);
    const payables = sum(mine('suppliers'), (s) => num(s.openingDue)) + sum(purchases.filter(upTo), (x) => x.total) - sum(mine('supplierPayments').filter(upTo), (x) => x.amount);
    /* retained earnings = cumulative profit of all months up to `month` */
    const cOrders = orders.filter(upTo);
    const cNet = Math.max(0, sum(cOrders, (o) => o.subtotal) - sum(cOrders, (o) => o.discount));
    const cCogs = sum(cOrders, (o) => sum(o.items || [], lineCogs));
    const cWaste = sum(cOrders, (o) => sum(o.items || [], lineWaste));
    const cExp = sum(mine('salaryPayouts').filter(mUpTo), (x) => x.netPayable) + sum(mine('utilityCosts').filter(mUpTo), (x) => x.amount) + sum(mine('depreciationEntries').filter(mUpTo), (x) => x.amount);
    const retained = cNet - cCogs - cWaste - cExp;
    const totalAssets = cashTotal + receivables + inventory + fixedNet, totalLiabilities = Math.max(0, payables);
    const capital = totalAssets - totalLiabilities - retained;           // balancing figure: opening position not tracked by the app
    const balance = { month, asAt: end.slice(0, 7), cash, cashTotal, receivables, inventory, fixedCost, accumulatedDepreciation: accDep, fixedNet, totalAssets,
      payables: totalLiabilities, totalLiabilities, capital, retained, totalEquity: capital + retained, totalLiabilitiesEquity: totalLiabilities + capital + retained };
    const r2 = (o) => JSON.parse(JSON.stringify(o, (k, v) => typeof v === 'number' ? Math.round(v * 100) / 100 : v));
    return { income: r2(income), balance: r2(balance), company: { nameEn: company.nameEn, nameBn: company.nameBn, address: company.address, addressBn: company.addressBn, code: company.code } };
  }
  function saveAccountSnapshot(d, cid, month, user) {
    const built = buildAccountReports(d, cid, month), now = new Date().toISOString();
    let row = d.accountReports.find((x) => x.companyId === cid && x.month === month);
    const who = { at: now, by: user.id, name: user.name, nameBn: user.nameBn || user.name, role: user.role };
    if (!row) { row = { id: uid('acr'), companyId: cid, month, firstProcessedAt: now, processCount: 0, log: [] }; d.accountReports.push(row); }
    Object.assign(row, { processedAt: now, lastBy: user.id, lastByName: user.name, lastByRole: user.role, processCount: row.processCount + 1, income: built.income, balance: built.balance, company: built.company });
    row.log = [who].concat(row.log || []).slice(0, 20);
    return row;
  }

  function logActivity(draft, type, company) {
    draft.activity.unshift({ id: uid('a'), type, nameEn: company.nameEn, nameBn: company.nameBn, at: new Date().toISOString() });
    draft.activity = draft.activity.slice(0, 20);
  }

  /* ------------------------------------------------------- session & access */
  function sessionUserId() {
    try { return global.localStorage.getItem(SESSION_KEY); } catch (e) { return null; }
  }

  function accessProblem(user) {
    if (!user) return 'bad_credentials';
    if (!user.active) return 'user_inactive';
    if (user.role !== 'super_admin') {
      const company = db.companies.find((c) => c.id === user.companyId);
      if (!company) return 'bad_credentials';
      if (company.status !== 'active') return 'company_suspended';
    }
    return null;
  }

  function currentUserRaw() {
    const user = db.users.find((u) => u.id === sessionUserId());
    return user && !accessProblem(user) ? user : null;
  }

  const publicUser = (u) => { const { password, ...rest } = u; return clone(rest); };

  function can(permission) {
    const u = currentUserRaw();
    return !!u && PERMISSIONS[u.role].includes(permission);
  }

  function authorize(permission) {
    if (!can(permission)) throw new StoreError('forbidden');
  }

  function startSession(user) {
    const problem = accessProblem(user);
    if (problem) throw new StoreError(problem);
    global.localStorage.setItem(SESSION_KEY, user.id);
    return publicUser(user);
  }

  /* ------------------------------------------------------------- validation */
  function findCompany(data, id) {
    const c = data.companies.find((x) => x.id === id);
    if (!c) throw new StoreError('not_found');
    return c;
  }

  function cleanCompany(data, input, selfId) {
    const c = {
      code: text(input.code, 8).toUpperCase(),
      nameEn: text(input.nameEn, 100), nameBn: text(input.nameBn, 100),
      logo: input.logo || '',
      address: text(input.address, 250), addressBn: text(input.addressBn, 250),
      phone: normalizePhone(input.phone), email: text(input.email, 120),
      printLanguage: input.printLanguage,
      paymentMethods: PAYMENT_METHODS.filter((m) => (input.paymentMethods || []).includes(m))
    };
    const errors = {};
    if (!/^[A-Z0-9]{2,8}$/.test(c.code)) errors.code = 'err_code';
    else if (data.companies.some((x) => x.id !== selfId && x.code === c.code)) errors.code = 'err_code_taken';
    if (!c.nameEn) errors.nameEn = 'err_required';
    if (!c.nameBn) errors.nameBn = 'err_required';
    if (!c.address) errors.address = 'err_required';
    if (!isValidPhone(c.phone)) errors.phone = 'err_phone';
    if (c.email && !isValidEmail(c.email)) errors.email = 'err_email';
    if (!PRINT_LANGUAGES.includes(c.printLanguage)) errors.printLanguage = 'err_required';
    if (!c.paymentMethods.length) errors.paymentMethods = 'err_payment';
    if (!isSafeLogo(c.logo)) errors.logo = 'err_logo';
    if (Object.keys(errors).length) throw new StoreError('validation', errors);
    return c;
  }

  const phoneTaken = (data, phone, exceptUserId) => data.users.some((u) => u.phone === phone && u.id !== exceptUserId);

  /* -------------------------------------------------------- backup / restore */
  const FIELDS = {
    company: ['id', 'code', 'nameEn', 'nameBn', 'logo', 'address', 'addressBn', 'phone', 'email', 'printLanguage', 'paymentMethods', 'status', 'createdAt', 'updatedAt'],
    users: ['id', 'companyId', 'role', 'name', 'nameBn', 'phone', 'active', 'createdAt'], // passwords are never exported
    products: ['id', 'companyId', 'sku', 'nameEn', 'nameBn', 'unit', 'price', 'stock', 'reorderLevel', 'priceHistory'],
    batches: ['id', 'companyId', 'productId', 'batchNo', 'date', 'source', 'purchaseId', 'qty', 'remaining', 'unitCost', 'expiry', 'note', 'createdAt'],
    customers: ['id', 'companyId', 'shopEn', 'shopBn', 'contact', 'phone', 'area', 'areaBn', 'salesmanId', 'openingDue', 'due', 'routeDueDate', 'createdAt'],
    orders: ['id', 'companyId', 'number', 'date', 'customerId', 'salesmanId', 'deliveryManId', 'status', 'items', 'total'],
    payments: ['id', 'companyId', 'orderId', 'customerId', 'method', 'amount', 'date', 'collectedBy', 'recordedBy', 'settlementId'],
    settlements: ['id', 'companyId', 'number', 'deliveryManId', 'date', 'createdAt', 'createdBy', 'note', 'orders', 'adjustments', 'shops', 'totals', 'editedAt', 'editedBy', 'editCount', 'history'],
    suppliers: ['id','companyId','nameEn','nameBn','contact','phone','address','addressBn','openingDue','createdAt'],
    purchases: ['id','companyId','number','supplierId','productId','qty','unitCost','total','paid','due','date','note','createdBy','batchId','batchNo'],
    supplierPayments: ['id','companyId','supplierId','purchaseId','method','amount','date','chequeNo','chequeDate','reference','note','createdBy'],
    employees: ['id','companyId','name','nameBn','phone','designation','role','joiningDate','baseSalary','paymentMethod','active','createdAt'],
    salaryAdvances: ['id','companyId','employeeId','date','amount','method','note','createdBy'],
    salaryPayouts: ['id','companyId','employeeId','month','date','baseSalary','advanceDeduction','customDeductions','netPayable','method','note','createdBy'],
    utilityTemplates: ['id','companyId','name','nameBn','description','type','startMonth','amount','method','active','createdAt'],
    utilityCosts: ['id','companyId','templateId','name','nameBn','month','date','amount','method','note','kind','createdAt'],
    fixedAssets: ['id','companyId','name','nameBn','purchaseCost','purchaseDate','monthlyAmount','ratePercent','rateMode','active','createdAt'],
    depreciationEntries: ['id','companyId','assetId','month','date','amount','note','generated','createdAt'],
    accountClosures: ['id','companyId','month','closedAt','closedBy']
  };
  /** Whitelists keys and coerces each value to a safe primitive. */
  const NUMERIC = ['price', 'stock', 'reorderLevel', 'due', 'total', 'amount', 'qty', 'unitCost', 'paid', 'openingDue', 'baseSalary', 'advanceDeduction', 'netPayable', 'amount', 'purchaseCost', 'monthlyAmount', 'ratePercent', 'remaining', 'editCount'];
  function pick(row, keys) {
    const out = {};
    keys.forEach((k) => {
      const v = row[k];
      if (k === 'items' || k === 'paymentMethods' || k === 'customDeductions' || k === 'priceHistory') out[k] = clone(v || []);
      else if (k === 'orders' || k === 'adjustments' || k === 'shops' || k === 'history') out[k] = clone(Array.isArray(v) ? v : []); // settlement detail rows
      else if (k === 'totals') out[k] = v && typeof v === 'object' ? clone(v) : {};
      else if (NUMERIC.includes(k)) out[k] = v;
      else if (k === 'active' || k === 'generated') out[k] = v === true;
      else if (v === null) out[k] = null;
      else if (k === 'logo') out[k] = v || '';
      else out[k] = text(v, 300);
    });
    return out;
  }
  const isAmount = (n) => typeof n === 'number' && Number.isFinite(n) && n >= 0;

  /** Validates an untrusted backup object against the current database. */
  function parseBackup(data, payload) {
    const bad = (reason) => { throw new StoreError('import_invalid', { reason }); };
    if (!payload || typeof payload !== 'object' || payload.format !== BACKUP_FORMAT) bad('imp_format');
    if (![1, 2, 3, SCHEMA_VERSION].includes(payload.version)) bad('imp_version');
    const rawCompany = payload.company;
    if (!rawCompany || typeof rawCompany !== 'object') bad('imp_structure');
    TENANT_TABLES.forEach((t) => {
      if (!Array.isArray(payload[t])) payload[t] = [];
      if (payload[t].some((r) => !r || typeof r !== 'object')) bad('imp_structure');
    });

    const company = pick(rawCompany, FIELDS.company);
    if (!/^[A-Za-z0-9_]{3,80}$/.test(company.id || '')) bad('imp_ids');
    if (!['active', 'suspended'].includes(company.status)) bad('imp_structure');
    const exists = data.companies.some((c) => c.id === company.id);
    let cleaned;
    try { cleaned = cleanCompany(data, company, company.id); }
    catch (e) { bad(e.fields && e.fields.code === 'err_code_taken' ? 'imp_code' : 'imp_company'); }
    Object.assign(company, cleaned);

    const tables = {};
    TENANT_TABLES.forEach((t) => {
      const foreignIds = new Set(data[t].filter((r) => r.companyId !== company.id).map((r) => r.id));
      const seen = new Set();
      tables[t] = payload[t].map((row) => {
        if (row.companyId !== company.id) bad('imp_tenant');
        const r = pick(row, FIELDS[t]);
        if (!/^[A-Za-z0-9_]{1,80}$/.test(r.id || '') || seen.has(r.id) || foreignIds.has(r.id)) bad('imp_ids');
        seen.add(r.id);
        return r;
      });
    });

    const idSet = (t) => new Set(tables[t].map((r) => r.id));
    const users = idSet('users'), products = idSet('products'), customers = idSet('customers'), orders = idSet('orders');
    const phones = new Set();
    tables.users.forEach((u) => {
      if (!COMPANY_ROLES.includes(u.role)) bad('imp_role'); // a backup can never create a Super Admin
      u.phone = normalizePhone(u.phone);
      if (!isValidPhone(u.phone) || !u.name) bad('imp_records');
      const clash = data.users.some((x) => x.phone === u.phone && x.companyId !== company.id);
      if (phones.has(u.phone) || clash) bad('imp_phone');
      phones.add(u.phone);
    });
    if (tables.users.filter((u) => u.role === 'owner' && u.active).length > 1) bad('imp_records');
    tables.products.forEach((p) => { if (![p.price, p.stock, p.reorderLevel].every(isAmount)) bad('imp_records'); });
    tables.batches.forEach((b) => {
      if (!products.has(b.productId) || !isAmount(b.qty) || !isAmount(b.remaining) || !isAmount(b.unitCost) || b.remaining > b.qty + 0.0005 || !/^\d{4}-\d{2}-\d{2}$/.test(b.date || '')) bad('imp_records');
      b.source = ['opening', 'purchase', 'manual'].includes(b.source) ? b.source : 'manual'; b.purchaseId = b.purchaseId || null; b.expiry = /^\d{4}-\d{2}-\d{2}$/.test(b.expiry || '') ? b.expiry : '';
    });
    tables.products.forEach((p) => { p.priceHistory = (Array.isArray(p.priceHistory) ? p.priceHistory : []).filter((h) => h && isAmount(h.price) && /^\d{4}-\d{2}-\d{2}$/.test(h.effectiveDate || '')).map((h) => ({ effectiveDate: h.effectiveDate, price: h.price })); });
    tables.customers.forEach((c) => { if (c.openingDue === undefined || c.openingDue === null) c.openingDue = c.due; if (!isAmount(c.due) || !isAmount(c.openingDue) || !users.has(c.salesmanId)) bad('imp_records'); });
    tables.settlements.forEach((x) => {
      const okDate = /^\d{4}-\d{2}-\d{2}$/.test(x.date || '');
      if (!users.has(x.deliveryManId) || !okDate || !x.totals || typeof x.totals !== 'object') bad('imp_records');
      x.orders = (Array.isArray(x.orders) ? x.orders : []).filter((o) => o && typeof o === 'object');
      x.adjustments = (Array.isArray(x.adjustments) ? x.adjustments : []).filter((a) => a && typeof a === 'object');
      x.shops = (Array.isArray(x.shops) ? x.shops : []).filter((a) => a && typeof a === 'object');
      if (x.orders.some((o) => !orders.has(o.orderId) || !customers.has(o.customerId) || !isAmount(o.netBill) || !isAmount(o.paid))) bad('imp_records');
      if (x.adjustments.some((a) => !customers.has(a.customerId) || !products.has(a.productId) || !isAmount(a.qty) || !isAmount(a.amount) || !['return', 'wastage'].includes(a.kind))) bad('imp_records');
      if (x.shops.some((a) => !customers.has(a.customerId) || !isAmount(a.dueBefore) || !isAmount(a.dueAfter))) bad('imp_records');
    });
    tables.orders.forEach((o) => {
      if (o.status === 'approved') o.status = 'pending';
      if (!ORDER_STATUSES.includes(o.status) || !isAmount(o.total) || !/^\d{4}-\d{2}-\d{2}$/.test(o.date || '')) bad('imp_records');
      if (!customers.has(o.customerId) || !users.has(o.salesmanId) || (o.deliveryManId !== null && !users.has(o.deliveryManId))) bad('imp_records');
      if (!Array.isArray(o.items)) bad('imp_records');
      o.items = o.items.map((it) => {
        if (!it || !products.has(it.productId) || !isAmount(it.qty) || !isAmount(it.price)) bad('imp_records');
        const keep = {}; ['acceptedQty', 'goodReturnQty', 'wastageQty', 'cost', 'wasteCost'].forEach((k) => { if (isAmount(it[k])) keep[k] = it[k]; });
        ['allocations', 'soldBatches', 'wasteBatches', 'returnBatches'].forEach((k) => { if (Array.isArray(it[k])) keep[k] = it[k].filter((x) => x && typeof x.batchId === 'string' && isAmount(x.qty) && isAmount(x.unitCost)).map((x) => ({ batchId: x.batchId, batchNo: text(x.batchNo, 40), qty: x.qty, unitCost: x.unitCost })); });
        return Object.assign({ productId: it.productId, qty: it.qty, price: it.price }, keep);
      });
    });
    tables.payments.forEach((p) => {
      if (!isAmount(p.amount) || !PAYMENT_METHODS.includes(p.method) || !customers.has(p.customerId) || !users.has(p.collectedBy)) bad('imp_records');
      if (p.orderId !== null && !orders.has(p.orderId)) bad('imp_records');
      if (!/^\d{4}-\d{2}-\d{2}$/.test(p.date || '')) bad('imp_records');
    });
    tables.suppliers.forEach(s => {
      s.phone=normalizePhone(s.phone);
      if(!s.nameEn || (s.phone && !isValidPhone(s.phone)) || !isAmount(s.openingDue || 0)) bad('imp_records');
    });
    tables.purchases.forEach(p => {
      if(!suppliers.has(p.supplierId)||!products.has(p.productId)||!isAmount(p.qty)||p.qty<=0||
        !isAmount(p.unitCost)||!isAmount(p.total)||!isAmount(p.paid)||!isAmount(p.due)||
        Math.abs(p.total-p.paid-p.due)>0.01||!/^\d{4}-\d{2}-\d{2}$/.test(p.date||'')) bad('imp_records');
    });
    tables.supplierPayments.forEach(p => {
      if(!suppliers.has(p.supplierId)||!isAmount(p.amount)||p.amount<=0||
        !PAYMENT_METHODS.includes(p.method)||!/^\d{4}-\d{2}-\d{2}$/.test(p.date||'')) bad('imp_records');
      if(p.purchaseId!==null && !tables.purchases.some(x=>x.id===p.purchaseId)) bad('imp_records');
      if(p.method==='cheque' && (!p.chequeNo||!p.chequeDate)) bad('imp_records');
    });
    return { company, tables, exists };
  }

  /* ------------------------------------------------------------- public API */
  const Store = {
    ROLES, COMPANY_ROLES, PAYMENT_METHODS, PRINT_LANGUAGES, PERMISSIONS, DEMO_PASSWORD, StoreError,
    normalizePhone, isValidPhone, localDate,

    init() {
      db = read();
      if (!db) { const seed = buildSeed(); persist(seed); db = seed; }
      global.addEventListener('storage', (e) => {
        if (e.key !== DB_KEY && e.key !== SESSION_KEY && e.key !== null) return;
        db = read() || db;
        listeners.forEach((fn) => fn());
      });
      return this;
    },
    subscribe(fn) { listeners.push(fn); },

    /* auth */
    currentUser() { const u = currentUserRaw(); return u ? publicUser(u) : null; },
    can,
    login(phone, password) {
      const p = normalizePhone(phone);
      const user = db.users.find((u) => u.phone === p);
      if (!user || user.password !== password) throw new StoreError('bad_credentials');
      return startSession(user);
    },
    /** DEMO ONLY: passwordless role switcher. Remove in production. */
    quickLogin(userId) { return startSession(db.users.find((u) => u.id === userId)); },
    logout() { global.localStorage.removeItem(SESSION_KEY); },
    /** DEMO ONLY: account list for the role switcher (no passwords). */
    demoAccounts() {
      return db.users.map((u) => Object.assign(publicUser(u), { blocked: accessProblem(u) }));
    },
    demoCompanies() {
      return clone(db.companies.map(({ id, nameEn, nameBn, status, logo }) => ({ id, nameEn, nameBn, status, logo })));
    },

    /* tenant-scoped reads */
    myCompany() {
      const u = currentUserRaw();
      return u && u.companyId ? clone(findCompany(db, u.companyId)) : null;
    },
    /** Only the signed-in user's own company rows, narrowed further by role. */
    tenantData() {
      const u = currentUserRaw();
      const empty = { users: [], products: [], batches: [], customers: [], orders: [], payments: [], suppliers: [], purchases: [], supplierPayments: [], employees: [], salaryAdvances: [], salaryPayouts: [], utilityTemplates: [], utilityCosts: [], fixedAssets: [], depreciationEntries: [], accountClosures: [], settlements: [] };
      if (!u || !u.companyId) return empty;
      const mine = (t) => db[t].filter((r) => r.companyId === u.companyId);
      let products = mine('products'), customers = mine('customers'), orders = mine('orders'), payments = mine('payments');
      let users = mine('users'), suppliers = mine('suppliers'), purchases = mine('purchases'), supplierPayments = mine('supplierPayments');
      if (u.role === 'salesman') {
        customers = customers.filter((c) => c.salesmanId === u.id);
        orders = orders.filter((o) => o.salesmanId === u.id);
        payments = payments.filter((p) => p.collectedBy === u.id);
      } else if (u.role === 'delivery') {
        orders = orders.filter((o) => o.deliveryManId === u.id);
        const shops = new Set(orders.map((o) => o.customerId));
        customers = customers.filter((c) => shops.has(c.id));
        payments = payments.filter((p) => p.collectedBy === u.id);
        products = [];
      }
      if (!['owner', 'operator'].includes(u.role)) users = users.filter((x) => x.id === u.id);
      return clone({ users: users.map(publicUser), products, batches: ['owner', 'operator'].includes(u.role) ? mine('batches') : [], customers, orders, payments, suppliers, purchases, supplierPayments, employees: mine('employees'), salaryAdvances: mine('salaryAdvances'), salaryPayouts: mine('salaryPayouts'), utilityTemplates: mine('utilityTemplates'), utilityCosts: mine('utilityCosts'), fixedAssets: mine('fixedAssets'), depreciationEntries: mine('depreciationEntries'), accountClosures: mine('accountClosures'), settlements: ['owner', 'operator'].includes(u.role) ? mine('settlements') : [] });
    },

    /* super admin */
    companies() {
      authorize('platform.view');
      return clone(db.companies.map((c) => {
        const users = db.users.filter((u) => u.companyId === c.id);
        const roles = {};
        COMPANY_ROLES.forEach((r) => { roles[r] = users.filter((u) => u.role === r && u.active).length; });
        const owner = users.find((u) => u.role === 'owner' && u.active);
        const count = (t) => db[t].filter((r) => r.companyId === c.id).length;
        return Object.assign({}, c, {
          roles, userCount: users.filter((u) => u.active).length, owner: owner ? publicUser(owner) : null,
          counts: { products: count('products'), customers: count('customers'), orders: count('orders'), payments: count('payments') }
        });
      }));
    },
    companyUsers(companyId) {
      authorize('owners.manage');
      return db.users.filter((u) => u.companyId === companyId).map(publicUser);
    },
    overview() {
      authorize('platform.view');
      const companyUsers = db.users.filter((u) => u.companyId && u.active);
      const byRole = { super_admin: db.users.filter((u) => u.role === 'super_admin').length };
      COMPANY_ROLES.forEach((r) => { byRole[r] = companyUsers.filter((u) => u.role === r).length; });
      return {
        total: db.companies.length,
        active: db.companies.filter((c) => c.status === 'active').length,
        suspended: db.companies.filter((c) => c.status === 'suspended').length,
        withoutOwner: db.companies.filter((c) => !companyUsers.some((u) => u.companyId === c.id && u.role === 'owner')).length,
        users: companyUsers.length, byRole,
        products: db.products.length, customers: db.customers.length, orders: db.orders.length,
        orderValue: db.orders.filter((o) => o.status !== 'cancelled').reduce((s, o) => s + o.total, 0),
        storageBytes: JSON.stringify(db).length * 2,
        activity: clone(db.activity.slice(0, 6))
      };
    },
    createCompany(input) {
      authorize('companies.manage');
      return transaction((d) => {
        const now = new Date().toISOString();
        const company = Object.assign({ id: uid('c'), status: 'active', createdAt: now, updatedAt: now }, cleanCompany(d, input, null));
        d.companies.push(company);
        logActivity(d, 'created', company);
        return company;
      });
    },
    updateCompany(id, input) {
      authorize('companies.manage');
      return transaction((d) => {
        const company = findCompany(d, id);
        Object.assign(company, cleanCompany(d, input, id), { updatedAt: new Date().toISOString() });
        logActivity(d, 'updated', company);
        return company;
      });
    },
    setCompanyStatus(id, status) {
      authorize('companies.manage');
      if (!['active', 'suspended'].includes(status)) throw new StoreError('validation');
      return transaction((d) => {
        const company = findCompany(d, id);
        company.status = status;
        company.updatedAt = new Date().toISOString();
        logActivity(d, status === 'active' ? 'activated' : 'suspended', company);
        return company;
      });
    },
    deleteCompany(id) {
      authorize('companies.manage');
      transaction((d) => {
        const company = findCompany(d, id);
        d.companies = d.companies.filter((c) => c.id !== id);
        TENANT_TABLES.forEach((t) => { d[t] = d[t].filter((r) => r.companyId !== id); }); d.accountReports = (d.accountReports || []).filter((r) => r.companyId !== id); d.accountOpening = (d.accountOpening || []).filter((r) => r.companyId !== id);
        logActivity(d, 'deleted', company);
      });
    },

    /**
     * mode 'edit'     : update the current owner (blank password = unchanged)
     * mode 'new'      : create a new user as owner
     * mode 'existing' : promote a user of the same company
     * A replaced owner is deactivated (kept so history still resolves).
     */
    saveOwner(companyId, input) {
      authorize('owners.manage');
      return transaction((d) => {
        const company = findCompany(d, companyId);
        const current = d.users.find((u) => u.companyId === companyId && u.role === 'owner' && u.active);
        const password = String(input.password || '');
        let target = null;

        if (input.mode === 'existing') {
          target = d.users.find((u) => u.id === input.userId && u.companyId === companyId && u.active);
          if (!target) throw new StoreError('validation', { userId: 'err_required' });
          if (password && password.length < 6) throw new StoreError('validation', { password: 'err_password' });
          if (password) target.password = password;
        } else {
          if (input.mode === 'edit') {
            if (!current) throw new StoreError('not_found');
            target = current;
          }
          const name = text(input.name, 80), nameBn = text(input.nameBn, 80), phone = normalizePhone(input.phone);
          const errors = {};
          if (!name) errors.name = 'err_required';
          if (!isValidPhone(phone)) errors.phone = 'err_phone';
          else if (phoneTaken(d, phone, target && target.id)) errors.phone = 'err_phone_taken';
          if ((input.mode === 'new' || password) && password.length < 6) errors.password = 'err_password';
          if (Object.keys(errors).length) throw new StoreError('validation', errors);
          if (!target) {
            target = { id: uid('u'), companyId, role: 'owner', active: true, createdAt: new Date().toISOString() };
            d.users.push(target);
          }
          Object.assign(target, { name, nameBn: nameBn || name, phone });
          if (password) target.password = password;
        }

        if (current && current.id !== target.id) current.active = false;
        target.role = 'owner';
        logActivity(d, 'owner_set', company);
      });
    },

    exportCompany(id) {
      authorize('backup.manage');
      const company = findCompany(db, id);
      const payload = { format: BACKUP_FORMAT, version: SCHEMA_VERSION, exportedAt: new Date().toISOString(), company: pick(company, FIELDS.company) };
      TENANT_TABLES.forEach((t) => { payload[t] = db[t].filter((r) => r.companyId === id).map((r) => pick(r, FIELDS[t])); });
      return clone(payload);
    },
    previewBackup(payload) {
      authorize('backup.manage');
      const { company, tables, exists } = parseBackup(db, payload);
      const counts = {};
      TENANT_TABLES.forEach((t) => { counts[t] = tables[t].length; });
      return { company: clone(company), counts, exists, exportedAt: text(payload.exportedAt, 40) };
    },
    /** Adds the company, or fully replaces it if the same id already exists. */
    importCompany(payload) {
      authorize('backup.manage');
      return transaction((d) => {
        const { company, tables } = parseBackup(d, payload);
        const oldPasswords = new Map(d.users.filter((u) => u.companyId === company.id).map((u) => [u.id, u.password]));
        tables.users.forEach((u) => { u.password = oldPasswords.get(u.id) || DEMO_PASSWORD; });
        d.companies = d.companies.filter((c) => c.id !== company.id).concat(company);
        TENANT_TABLES.forEach((t) => { d[t] = d[t].filter((r) => r.companyId !== company.id).concat(tables[t]); }); migrateBatches(d);
        logActivity(d, 'restored', company);
        return company;
      });
    },


    /* supplier, purchasing and bulk-import operations */
    suppliers() { authorize('suppliers.manage'); return clone(db.suppliers.filter(x => x.companyId === currentUserRaw()?.companyId)); },
    purchases() { authorize('purchases.manage'); return clone(db.purchases.filter(x => x.companyId === currentUserRaw()?.companyId)); },
    supplierLedger(supplierId) {
      authorize('suppliers.manage');
      const u = currentUserRaw(); if (!u || !u.companyId) return [];
      const rows = [];
      db.suppliers.filter(x => x.companyId === u.companyId && x.id === supplierId).forEach(x => {
        if (Number(x.openingDue || 0)) rows.push({ id:'opening_'+x.id, date:x.createdAt ? x.createdAt.slice(0,10) : localDate(), type:'opening', description:'Opening balance', debit:Number(x.openingDue), credit:0 });
      });
      db.purchases.filter(x => x.companyId === u.companyId && x.supplierId === supplierId).forEach(x => rows.push({ id:x.id, date:x.date, type:'purchase', description:'Purchase '+x.number, debit:Number(x.total), credit:0 }));
      db.supplierPayments.filter(x => x.companyId === u.companyId && x.supplierId === supplierId).forEach(x => rows.push({ id:x.id, date:x.date, type:'payment', description:'Payment · '+x.method+(x.chequeNo?' · '+x.chequeNo:''), debit:0, credit:Number(x.amount) }));
      rows.sort((a,b)=>a.date.localeCompare(b.date) || a.id.localeCompare(b.id));
      let balance=0; return rows.map(r => { balance += r.debit-r.credit; return Object.assign({},r,{balance}); });
    },
    saveSupplier(input) {
      authorize('suppliers.manage');
      const u=currentUserRaw(); if(!u || !u.companyId) throw new StoreError('forbidden');
      return transaction(d => {
        const nameEn=text(input.nameEn,120), nameBn=text(input.nameBn,120), phone=normalizePhone(input.phone);
        const errors={}; if(!nameEn) errors.nameEn='err_required';
        if(phone && !isValidPhone(phone)) errors.phone='err_phone';
        const openingDue=Number(input.openingDue||0); if(!Number.isFinite(openingDue)||openingDue<0) errors.openingDue='err_required';
        if(Object.keys(errors).length) throw new StoreError('validation',errors);
        let row=input.id ? d.suppliers.find(x=>x.id===input.id && x.companyId===u.companyId) : null;
        if(input.id && !row) throw new StoreError('not_found');
        const values={nameEn,nameBn:nameBn||nameEn,contact:text(input.contact,100),phone,address:text(input.address,250),addressBn:text(input.addressBn,250),openingDue};
        if(row) Object.assign(row,values); else { row=Object.assign({id:uid('sup'),companyId:u.companyId,createdAt:new Date().toISOString()},values); d.suppliers.push(row); }
        return row;
      });
    },
    createPurchase(input) {
      authorize('purchases.manage');
      const u=currentUserRaw(); if(!u || !u.companyId) throw new StoreError('forbidden');
      return transaction(d => {
        const supplier=d.suppliers.find(x=>x.id===input.supplierId && x.companyId===u.companyId);
        const product=d.products.find(x=>x.id===input.productId && x.companyId===u.companyId);
        const qty=Number(input.qty), unitCost=Number(input.unitCost), paid=Number(input.paid||0);
        const errors={}; if(!supplier) errors.supplierId='err_required'; if(!product) errors.productId='err_required';
        if(!Number.isFinite(qty)||qty<=0) errors.qty='err_required';
        if(!Number.isFinite(unitCost)||unitCost<0) errors.unitCost='err_required';
        const total=qty*unitCost; if(input.method && !PAYMENT_METHODS.includes(input.method)) errors.method='err_required'; if(paid>0 && input.method==='cheque' && (!text(input.chequeNo,80)||!/^\d{4}-\d{2}-\d{2}$/.test(text(input.chequeDate,10)))) { errors.chequeNo='err_required'; errors.chequeDate='err_required'; } if(!Number.isFinite(paid)||paid<0||paid>total) errors.paid='err_required';
        const date=/^\d{4}-\d{2}-\d{2}$/.test(input.date||'')?input.date:localDate();
        if(Object.keys(errors).length) throw new StoreError('validation',errors);
        const purchase={id:uid('pur'),companyId:u.companyId,number:'PUR-'+Date.now().toString().slice(-8),supplierId:supplier.id,productId:product.id,qty,unitCost,total,paid,due:total-paid,date,note:text(input.note,500),createdBy:u.id};
        d.purchases.push(purchase);
        const batch=newBatch(d,{companyId:u.companyId,productId:product.id,batchNo:input.batchNo,date,source:'purchase',purchaseId:purchase.id,qty,unitCost,expiry:input.expiry,note:text(input.note,200)});
        purchase.batchId=batch.id; purchase.batchNo=batch.batchNo; syncStock(d,u.companyId,product.id);
        if(paid>0) d.supplierPayments.push({id:uid('sp'),companyId:u.companyId,supplierId:supplier.id,purchaseId:purchase.id,method:input.method||'cash',amount:paid,date,chequeNo:text(input.chequeNo,80),chequeDate:text(input.chequeDate,10),reference:text(input.reference,100),note:'Payment at purchase',createdBy:u.id});
        return purchase;
      });
    },
    paySupplier(input) {
      authorize('purchases.manage');
      const u=currentUserRaw(); if(!u || !u.companyId) throw new StoreError('forbidden');
      return transaction(d => {
        const supplier=d.suppliers.find(x=>x.id===input.supplierId && x.companyId===u.companyId);
        const amount=Number(input.amount);
        if(!supplier || !Number.isFinite(amount)||amount<=0) throw new StoreError('validation',{amount:'err_required'});
        const method=['cash','bkash','nagad','rocket','cheque','bank_transfer'].includes(input.method)?input.method:null; if(!method) throw new StoreError('validation',{method:'err_required'});
        if(method==='cheque' && (!text(input.chequeNo,80)||!/^\d{4}-\d{2}-\d{2}$/.test(text(input.chequeDate,10)))) throw new StoreError('validation',{chequeNo:'err_required',chequeDate:'err_required'});
        const outstanding=d.purchases.filter(x=>x.companyId===u.companyId&&x.supplierId===supplier.id).reduce((n,x)=>n+Number(x.due||0),0)+Number(supplier.openingDue||0)-d.supplierPayments.filter(x=>x.companyId===u.companyId&&x.supplierId===supplier.id&& !x.purchaseId).reduce((n,x)=>n+Number(x.amount),0);
        if(amount>outstanding+0.00001) throw new StoreError('validation',{amount:'err_amount_exceeds_due'});
        let remaining=amount;
        d.purchases.filter(x=>x.companyId===u.companyId&&x.supplierId===supplier.id&&x.due>0).sort((a,b)=>a.date.localeCompare(b.date)).forEach(p=>{ if(remaining<=0)return; const take=Math.min(p.due,remaining); p.due-=take; p.paid+=take; remaining-=take; });
        const payment={id:uid('sp'),companyId:u.companyId,supplierId:supplier.id,purchaseId:null,method,amount,date:/^\d{4}-\d{2}-\d{2}$/.test(input.date||'')?input.date:localDate(),chequeNo:text(input.chequeNo,80),chequeDate:text(input.chequeDate,10),reference:text(input.reference,100),note:text(input.note,300),createdBy:u.id};
        d.supplierPayments.push(payment); return payment;
      });
    },

    /* ------------------------------------------------ products & batches (owner) */
    saveProduct(input) {
      authorize('products.manage');
      const u=currentUserRaw(); if(!u||!u.companyId) throw new StoreError('forbidden');
      return transaction(d=>{
        const row=input.id?d.products.find(x=>x.id===input.id&&x.companyId===u.companyId):null;
        if(input.id&&!row) throw new StoreError('validation');
        const errors={}, sku=text(input.sku,60), nameEn=text(input.nameEn,120), price=Number(input.price), reorder=Number(input.reorderLevel||0);
        if(!sku) errors.sku='err_required';
        else if(d.products.some(x=>x.companyId===u.companyId&&x.id!==(row&&row.id)&&x.sku.toLowerCase()===sku.toLowerCase())) errors.sku='err_sku_taken';
        if(!nameEn) errors.nameEn='err_required';
        if(!Number.isFinite(price)||price<0) errors.price='err_required';
        if(!Number.isFinite(reorder)||reorder<0) errors.reorderLevel='err_required';
        let opening=null;
        if(!row){
          const qty=Number(input.openingStock||0), cost=Number(input.openingCost||0);
          if(!Number.isFinite(qty)||qty<0) errors.openingStock='err_required';
          if(!Number.isFinite(cost)||cost<0||(qty>0&&cost<=0)) errors.openingCost='err_required';
          opening={qty,cost};
        }
        if(Object.keys(errors).length) throw new StoreError('validation',errors);
        const today=localDate(), unit=text(input.unit||'piece',30);
        if(row){
          if(Number(row.price)!==price){
            if(!row.priceHistory||!row.priceHistory.length) row.priceHistory=[{effectiveDate:'0001-01-01',price:Number(row.price)}];
            const same=row.priceHistory.find(h=>h.effectiveDate===today); if(same) same.price=price; else row.priceHistory.push({effectiveDate:today,price});
          }
          Object.assign(row,{sku,nameEn,nameBn:text(input.nameBn,120)||nameEn,unit,price,reorderLevel:reorder});
          return row;
        }
        const p={id:uid('p'),companyId:u.companyId,sku,nameEn,nameBn:text(input.nameBn,120)||nameEn,unit,price,stock:0,reorderLevel:reorder,priceHistory:[{effectiveDate:'0001-01-01',price}]};
        d.products.push(p);
        if(opening.qty>0){
          const date=/^\d{4}-\d{2}-\d{2}$/.test(input.openingDate||'')?input.openingDate:today;
          newBatch(d,{companyId:u.companyId,productId:p.id,batchNo:input.openingBatchNo,date,source:'opening',qty:opening.qty,unitCost:opening.cost,expiry:input.openingExpiry,note:'Opening stock'});
          syncStock(d,u.companyId,p.id);
        }
        return p;
      });
    },
    /** Stock added without a supplier purchase (found stock, transfer-in, correction). Normal buying goes through createPurchase. */
    addBatch(input) {
      authorize('products.manage');
      const u=currentUserRaw(); if(!u||!u.companyId) throw new StoreError('forbidden');
      return transaction(d=>{
        const p=d.products.find(x=>x.id===input.productId&&x.companyId===u.companyId), qty=Number(input.qty), cost=Number(input.unitCost), errors={};
        if(!p) errors.productId='err_required';
        if(!Number.isFinite(qty)||qty<=0) errors.qty='err_required';
        if(!Number.isFinite(cost)||cost<=0) errors.unitCost='err_required';
        if(Object.keys(errors).length) throw new StoreError('validation',errors);
        const date=/^\d{4}-\d{2}-\d{2}$/.test(input.date||'')?input.date:localDate();
        const b=newBatch(d,{companyId:u.companyId,productId:p.id,batchNo:input.batchNo,date,source:'manual',qty,unitCost:cost,expiry:input.expiry,note:text(input.note,200)});
        syncStock(d,u.companyId,p.id); return b;
      });
    },
    /** Profit batch by batch for deliveries dated from..to (YYYY-MM-DD, blank = open ended). Revenue is net of the order discount and excludes VAT. */
    batchReport(from, to) {
      const u=currentUserRaw(); if(!u||!u.companyId||!['owner','operator'].includes(u.role)) throw new StoreError('forbidden');
      const inR=x=>(!from||String(x.date)>=from)&&(!to||String(x.date)<=to);
      const rows=new Map(); const get=b=>{ if(!rows.has(b.id)){ const p=db.products.find(x=>x.id===b.productId); rows.set(b.id,{batchId:b.id,batchNo:b.batchNo,productId:b.productId,sku:p?p.sku:'',nameEn:p?p.nameEn:'',nameBn:p?p.nameBn:'',date:b.date,source:b.source,qtyIn:b.qty,remaining:b.remaining,unitCost:b.unitCost,expiry:b.expiry||'',soldQty:0,revenue:0,cogs:0,wasteQty:0,wasteCost:0}); } return rows.get(b.id); };
      const batchById=new Map(db.batches.filter(b=>b.companyId===u.companyId).map(b=>[b.id,b]));
      batchById.forEach(b=>get(b));
      db.orders.filter(o=>o.companyId===u.companyId&&o.status==='delivered'&&inR(o)).forEach(o=>{
        const f=Number(o.subtotal)>0?Math.max(0,Number(o.subtotal)-Number(o.discount||0))/Number(o.subtotal):1;
        (o.items||[]).forEach(it=>{
          (it.soldBatches||[]).forEach(x=>{ const b=batchById.get(x.batchId); if(!b) return; const r=get(b); r.soldQty+=x.qty; r.cogs+=x.qty*x.unitCost; r.revenue+=x.qty*Number(it.price)*f; });
          (it.wasteBatches||[]).forEach(x=>{ const b=batchById.get(x.batchId); if(!b) return; const r=get(b); r.wasteQty+=x.qty; r.wasteCost+=x.qty*x.unitCost; });
        });
      });
      return clone([...rows.values()].map(r=>Object.assign(r,{profit:r.revenue-r.cogs-r.wasteCost,stockValue:r.remaining*r.unitCost})).sort((a,b)=>String(b.date).localeCompare(String(a.date))||a.batchNo.localeCompare(b.batchNo)));
    },
    previewImport(kind, rows) {
      if (kind && typeof kind === 'object') return this.previewBackup(kind); // company backup preview (Super Admin)
      authorize('imports.manage');
      const u=currentUserRaw(); if(!u || !u.companyId) throw new StoreError('forbidden');
      if(!['products','customers','suppliers'].includes(kind)) throw new StoreError('validation');
      const errors=[], valid=[], seen=new Set();
      rows.forEach((raw,i)=>{
        const r=Object.assign({},raw), line=i+2;
        if(kind==='products'){
          r.sku=text(r.sku,60); r.nameEn=text(r.nameEn||r.name,120); r.nameBn=text(r.nameBn||r.nameEn,120);
          r.unit=text(r.unit||'piece',30); r.price=Number(r.price||0); r.stock=Number(r.stock||0); r.reorderLevel=Number(r.reorderLevel||0);
          const key=r.sku.toLowerCase();
          if(!r.sku||!r.nameEn||![r.price,r.stock,r.reorderLevel].every(n=>Number.isFinite(n)&&n>=0)) errors.push({line,reason:'SKU, name and non-negative numeric price/stock/reorder level required'});
          else if(seen.has(key)||db.products.some(x=>x.companyId===u.companyId&&x.sku.toLowerCase()===key)) errors.push({line,reason:'Duplicate SKU'});
          else {seen.add(key);valid.push(r);}
        } else if(kind==='customers'){
          r.shopEn=text(r.shopEn||r.shop||r.name,120); r.shopBn=text(r.shopBn||r.shopEn,120); r.contact=text(r.contact,100); r.phone=normalizePhone(r.phone); r.area=text(r.area,100); r.areaBn=text(r.areaBn||r.area,100); r.due=Number(r.due||r.openingDue||0); r.openingDue=r.due; r.createdAt=new Date().toISOString(); r.routeDueDate=/^\d{4}-\d{2}-\d{2}$/.test(r.routeDueDate||'')?r.routeDueDate:'';
          if(!r.shopEn||!isValidPhone(r.phone)||!Number.isFinite(r.due)||r.due<0) errors.push({line,reason:'Shop name, valid 01XXXXXXXXX mobile (013–019), and non-negative opening due required'});
          else if(seen.has(r.phone)||db.customers.some(x=>x.companyId===u.companyId&&x.phone===r.phone)) errors.push({line,reason:'Duplicate customer phone'});
          else {seen.add(r.phone);valid.push(r);}
        } else {
          r.nameEn=text(r.nameEn||r.name,120); r.nameBn=text(r.nameBn||r.nameEn,120); r.contact=text(r.contact,100); r.phone=normalizePhone(r.phone); r.address=text(r.address,250); r.addressBn=text(r.addressBn||r.address,250); r.openingDue=Number(r.openingDue||0);
          if(!r.nameEn||(r.phone&&!isValidPhone(r.phone))||!Number.isFinite(r.openingDue)||r.openingDue<0) errors.push({line,reason:'Supplier name, valid optional mobile, and non-negative opening due required'});
          else valid.push(r);
        }
      });
      return {valid,errors};
    },
    importRows(kind, rows) {
      authorize('imports.manage');
      const u=currentUserRaw(); if(!u || !u.companyId) throw new StoreError('forbidden');
      const preview=this.previewImport(kind,rows);
      return transaction(d=>{
        preview.valid.forEach(r=>{
          if(kind==='products') { const stock=r.stock, cost=Number(r.cost||r.costPrice||0)||0, bno=r.batchNo; const row=Object.assign({id:uid('p'),companyId:u.companyId},r,{stock:0}); delete row.cost; delete row.costPrice; delete row.batchNo; row.priceHistory=[{effectiveDate:'0001-01-01',price:row.price}]; d.products.push(row); if(stock>0){ newBatch(d,{companyId:u.companyId,productId:row.id,batchNo:bno,date:localDate(),source:'opening',qty:stock,unitCost:cost,note:'Opening stock (import)'}); syncStock(d,u.companyId,row.id); } }
          if(kind==='customers') { const salesman=d.users.find(x=>x.companyId===u.companyId&&x.role==='salesman'&&x.active); d.customers.push(Object.assign({id:uid('shop'),companyId:u.companyId,salesmanId:salesman?salesman.id:u.id},r)); }
          if(kind==='suppliers') d.suppliers.push(Object.assign({id:uid('sup'),companyId:u.companyId,createdAt:new Date().toISOString()},r));
        });
        return {saved:preview.valid.length,errors:preview.errors};
      });
    },


    effectivePrice(productId, onDate) {
      const u=currentUserRaw(); if(!u || !u.companyId) return 0;
      const p=db.products.find(x=>x.id===productId && x.companyId===u.companyId);
      if(!p) return 0;
      const date=/^\d{4}-\d{2}-\d{2}$/.test(onDate||'')?onDate:localDate();
      const history=(p.priceHistory||[]).filter(x=>x.effectiveDate<=date && Number.isFinite(Number(x.price))).sort((a,b)=>b.effectiveDate.localeCompare(a.effectiveDate));
      return Number(history[0]?.price ?? p.price ?? 0);
    },
    createOrder(input) {
      const u=currentUserRaw();
      if (!u || !PERMISSIONS[u.role].some(p=>p==='orders.view_own'||p==='orders.view')) throw new StoreError('forbidden'); if(!u || !u.companyId) throw new StoreError('forbidden');
      return transaction(d=>{
        const customer=d.customers.find(x=>x.id===input.customerId && x.companyId===u.companyId && (u.role!=='salesman'||x.salesmanId===u.id));
        if(!customer) throw new StoreError('validation',{customerId:'err_required'});
        const date=/^\d{4}-\d{2}-\d{2}$/.test(input.date||'')?input.date:localDate();
        const items=(input.items||[]).map(it=>{
          const p=d.products.find(x=>x.id===it.productId && x.companyId===u.companyId);
          const qty=Number(it.qty), price=Number(it.price);
          if(!p || !Number.isFinite(qty)||qty<=0||!Number.isFinite(price)||price<0) throw new StoreError('validation',{items:'err_required'});
          return {productId:p.id,qty,price};
        }).filter(x=>x.qty>0);
        if(!items.length) throw new StoreError('validation',{items:'err_required'});
        const subtotal=items.reduce((n,x)=>n+x.qty*x.price,0);
        const pct=(v)=>Math.max(0,Math.min(100,Number(v)||0));
        const discountMode=input.discountMode==='amount'?'amount':'percent', vatMode=input.vatMode==='amount'?'amount':'percent';
        const discount=discountMode==='amount'?Math.max(0,Math.min(subtotal,Number(input.discount)||0)):subtotal*pct(input.discount)/100;
        const taxable=Math.max(0,subtotal-discount);
        const vat=vatMode==='amount'?Math.max(0,Number(input.vat)||0):taxable*pct(input.vat)/100;
        const total=Math.max(0,taxable+vat);
        const order={id:uid('o'),companyId:u.companyId,number:(findCompany(d,u.companyId).code||'INV')+'-'+Date.now().toString().slice(-8),date,customerId:customer.id,salesmanId:u.role==='salesman'?u.id:(customer.salesmanId||u.id),deliveryManId:null,status:'pending',items,subtotal,discount,discountMode,vat,vatMode,total,note:text(input.note,500),createdAt:new Date().toISOString()};
        d.orders.push(order); return order;
      });
    },

    assignDelivery(orderId, deliveryManId) {
      const u=currentUserRaw(); if(!u || !['operator','owner'].includes(u.role)) throw new StoreError('forbidden');
      return transaction(d=>{const o=d.orders.find(x=>x.id===orderId&&x.companyId===u.companyId); const driver=d.users.find(x=>x.id===deliveryManId&&x.companyId===u.companyId&&x.role==='delivery'&&x.active); if(!o||!driver) throw new StoreError('validation'); if(o.status==='out_for_delivery') throw new StoreError('validation'); o.items.forEach(it=>{const p=d.products.find(x=>x.id===it.productId&&x.companyId===u.companyId); const al=p?allocateFIFO(d,u.companyId,p.id,it.qty):null; if(!al) throw new StoreError('validation',{stock:'err_stock'}); it.allocations=al;}); o.deliveryManId=driver.id; o.status='out_for_delivery'; o.assignedAt=new Date().toISOString(); o.assignedDate=localDate(); return o;});
    },
    /* Delivery man: record what was delivered / returned / wasted and the payment received, for his own order. */
    reconcileDelivery(orderId, input) {
      const u=currentUserRaw(); if(!u || u.role!=='delivery') throw new StoreError('forbidden');
      return transaction(d=>{
        const o=d.orders.find(x=>x.id===orderId&&x.companyId===u.companyId&&x.deliveryManId===u.id);
        if(!o || o.status!=='out_for_delivery') throw new StoreError('validation');
        const r=applyReconcile(d,u,o,input);
        if(r.paid>0)d.payments.push({id:uid('pay'),companyId:u.companyId,orderId:o.id,customerId:o.customerId,method:r.method,amount:r.paid,date:localDate(),collectedBy:u.id,note:'Delivery collection'});
        return o;
      });
    },
    /* Owner / operator: settle one delivery man's day in one go.
       input = { deliveryManId, date, note, orders:[{orderId, lines:[{delivered,goodReturn,wastage}], paid, method}],
                 adjustments:[{customerId, productId, kind:'return'|'wastage', qty, price}] }
       Orders: same rules as reconcileDelivery. Adjustments = old-sale return / wastage for any shop and product: the amount is
       deducted from the shop's due (never below 0), returned stock goes back as a new batch, wastage is only recorded as a loss.
       The whole day is stored as one settlement against the delivery man. */
    settleDelivery(input) {
      const u=currentUserRaw(); if(!u || !['owner','operator'].includes(u.role)) throw new StoreError('forbidden');
      return transaction(d=>{
        const cid=u.companyId;
        const driver=d.users.find(x=>x.id===(input||{}).deliveryManId&&x.companyId===cid&&x.role==='delivery'); if(!driver) throw new StoreError('validation');
        const date=/^\d{4}-\d{2}-\d{2}$/.test(input.date||'')?input.date:localDate();
        const company=findCompany(d,cid), seq=d.settlements.filter(x=>x.companyId===cid).length+1;
        const st={id:uid('stl'),companyId:cid,number:(company.code||'STL')+'-S'+String(seq).padStart(4,'0'),deliveryManId:driver.id,date,createdAt:new Date().toISOString(),createdBy:u.id,note:text(input.note,500),orders:[],adjustments:[],shops:[],totals:{}};
        applySettlementBody(d,u,driver,date,input,st);
        d.settlements.push(st);
        return st;
      });
    },
    /* OWNER ONLY (the operator can create settlements but never change them). Editing = undo the saved settlement completely
       (reverseSettlement), then apply the new numbers (applySettlementBody) in the same transaction, so a failure changes nothing.
       The settlement keeps its id, number, date and delivery man; editedAt / editedBy / editCount and the previous version are recorded.
       input = { note, orders:[{orderId, lines, paid, method}], adjustments:[...] } (same shape as settleDelivery). */
    updateSettlement(settlementId, input) {
      const u=currentUserRaw(); if(!u || u.role!=='owner' || !u.companyId) throw new StoreError('forbidden');
      return transaction(d=>{
        const cid=u.companyId;
        const st=d.settlements.find(x=>x.id===settlementId&&x.companyId===cid); if(!st) throw new StoreError('not_found');
        const driver=d.users.find(x=>x.id===st.deliveryManId&&x.companyId===cid&&x.role==='delivery'); if(!driver) throw new StoreError('validation');
        const before={at:new Date().toISOString(),by:u.id,totals:clone(st.totals||{}),orders:clone(st.orders||[]),adjustments:clone(st.adjustments||[]),note:st.note||''};
        const touched=reverseSettlement(d,u,st);
        st.orders=[]; st.adjustments=[]; st.shops=[]; st.totals={};
        applySettlementBody(d,u,driver,st.date,input||{},st);
        // a shop that was touched only by the undo (e.g. its order was left out) must not stay below zero
        touched.forEach(id=>{ const c=d.customers.find(x=>x.id===id); if(c&&Number(c.due)<0) c.due=0; });
        if(input && input.note!==undefined) st.note=text(input.note,500);
        st.editedAt=before.at; st.editedBy=u.id; st.editCount=(Number(st.editCount)||0)+1;
        st.history=(Array.isArray(st.history)?st.history:[]).concat([before]).slice(-20);
        return st;
      });
    },
    /* Customer / retail shop directory (company-scoped). `due` is the live outstanding balance; `openingDue` is what the shop owed when it was added. */
    saveCustomer(input) {
      const u = currentUserRaw();
      const isRep = !!u && u.role === 'salesman';
      authorize(isRep ? 'customers.create' : 'customers.manage');
      if (!u || !u.companyId) throw new StoreError('forbidden');
      // A sales representative can only add a NEW shop, always assigned to themself, with no opening due.
      if (isRep) { if (input.id) throw new StoreError('forbidden'); input = Object.assign({}, input, { salesmanId: u.id, openingDue: 0 }); }
      return transaction((d) => {
        const row = input.id ? d.customers.find((x) => x.id === input.id && x.companyId === u.companyId) : null;
        if (input.id && !row) throw new StoreError('not_found');
        const shopEn = text(input.shopEn, 120), shopBn = text(input.shopBn, 120), phone = normalizePhone(input.phone);
        const errors = {};
        if (!shopEn) errors.shopEn = 'err_required';
        if (!isValidPhone(phone)) errors.phone = 'err_phone';
        else if (d.customers.some((x) => x.companyId === u.companyId && x.phone === phone && (!row || x.id !== row.id))) errors.phone = 'err_shop_phone_taken';
        const salesman = d.users.find((x) => x.id === input.salesmanId && x.companyId === u.companyId && x.role === 'salesman');
        if (!salesman || (!salesman.active && !(row && row.salesmanId === salesman.id))) errors.salesmanId = 'err_required';
        const openingDue = Math.round(Number(input.openingDue === '' || input.openingDue == null ? 0 : input.openingDue) * 100) / 100;
        if (!Number.isFinite(openingDue) || openingDue < 0) errors.openingDue = 'err_due_invalid';
        if (Object.keys(errors).length) throw new StoreError('validation', errors);
        const values = { shopEn, shopBn: shopBn || shopEn, contact: text(input.contact, 100), phone, area: text(input.area, 120), areaBn: text(input.areaBn, 120) || text(input.area, 120), salesmanId: salesman.id };
        if (row) {
          // Correcting the opening balance moves the live balance by the same amount (never below zero).
          const delta = openingDue - (Number(row.openingDue) || 0);
          row.due = Math.max(0, Math.round(((Number(row.due) || 0) + delta) * 100) / 100);
          row.openingDue = openingDue;
          Object.assign(row, values);
          return row;
        }
        const created = Object.assign({ id: uid('shop'), companyId: u.companyId, openingDue, due: openingDue, routeDueDate: '', createdAt: new Date().toISOString() }, values);
        d.customers.push(created);
        return created;
      });
    },
    /** Opening balance, delivered bills and collections of one shop, oldest first, with a running balance. */
    customerLedger(customerId) {
      const u = currentUserRaw();
      if (!u || !u.companyId || !['owner', 'operator', 'salesman'].includes(u.role)) throw new StoreError('forbidden');
      const c = db.customers.find((x) => x.id === customerId && x.companyId === u.companyId && (u.role !== 'salesman' || x.salesmanId === u.id));
      if (!c) throw new StoreError('not_found');
      const rows = [];
      db.orders.filter((o) => o.companyId === u.companyId && o.customerId === c.id && o.status === 'delivered')
        .forEach((o) => rows.push({ id: o.id, date: o.date, type: 'bill', ref: o.number, note: '', debit: Number(o.netBill != null ? o.netBill : o.total) || 0, credit: 0 }));
      db.payments.filter((p) => p.companyId === u.companyId && p.customerId === c.id)
        .forEach((p) => rows.push({ id: p.id, date: p.date, type: 'payment', ref: p.method, note: p.note || '', debit: 0, credit: Number(p.amount) || 0 }));
      rows.sort((a, b) => a.date.localeCompare(b.date) || (a.type === b.type ? a.id.localeCompare(b.id) : a.type === 'bill' ? -1 : 1));
      const opening = Number(c.openingDue) || 0;
      let balance = opening;
      rows.forEach((r) => { balance += r.debit - r.credit; r.balance = Math.round(balance * 100) / 100; });
      const due = Number(c.due) || 0, gap = Math.round((due - balance) * 100) / 100;
      if (Math.abs(gap) >= 0.01) rows.push({ id: 'adj', date: localDate(), type: 'adjustment', ref: '', note: '', debit: gap > 0 ? gap : 0, credit: gap < 0 ? -gap : 0, balance: due });
      return clone({ opening, due, billed: rows.filter((r) => r.type === 'bill').reduce((n, r) => n + r.debit, 0), collected: rows.filter((r) => r.type === 'payment').reduce((n, r) => n + r.credit, 0), rows });
    },
    collectCustomerDue(customerId, input) {
      const u=currentUserRaw(); if(!u || !['operator','owner','delivery'].includes(u.role)) throw new StoreError('forbidden');
      return transaction(d=>{const c=d.customers.find(x=>x.id===customerId&&x.companyId===u.companyId); const amount=Number(input.amount); if(!c||!Number.isFinite(amount)||amount<=0||amount>(Number(c.due)||0)) throw new StoreError('validation',{amount:'err_amount_exceeds_due'}); c.due=Math.max(0,(Number(c.due)||0)-amount); const p={id:uid('pay'),companyId:u.companyId,orderId:null,customerId:c.id,method:PAYMENT_METHODS.includes(input.method)?input.method:'cash',amount,date:/^\d{4}-\d{2}-\d{2}$/.test(input.date||'')?input.date:localDate(),collectedBy:u.id,note:text(input.note,300)}; d.payments.push(p); return p;});
    },

    /* Utilities & depreciation: tenant-scoped accounting inputs, editable until month close. */
    accountMonth(month) {
      authorize('employee.manage'); const u=currentUserRaw();
      if(!/^\d{4}-\d{2}$/.test(month||'')) throw new StoreError('validation');
      transaction(d=>{
        if(d.accountClosures.some(x=>x.companyId===u.companyId&&x.month===month)) return;
        d.utilityTemplates.filter(t=>t.companyId===u.companyId&&t.active&&(t.type||'fixed')==='fixed'&&month>=(t.startMonth||String(t.createdAt||'').slice(0,7)||month)).forEach(t=>{
          if(!d.utilityCosts.some(x=>x.companyId===u.companyId&&x.templateId===t.id&&x.month===month)) d.utilityCosts.push({id:uid('util'),companyId:u.companyId,templateId:t.id,name:t.name,nameBn:t.nameBn,month,date:month+'-01',amount:Number(t.amount),method:t.method,note:t.description||'',kind:'recurring',createdAt:new Date().toISOString()});
        });
        d.fixedAssets.filter(a=>a.companyId===u.companyId&&a.active).forEach(a=>{
          if(a.purchaseDate.slice(0,7)<=month&&!d.depreciationEntries.some(x=>x.companyId===u.companyId&&x.assetId===a.id&&x.month===month)){
            const depreciated=d.depreciationEntries.filter(x=>x.companyId===u.companyId&&x.assetId===a.id&&x.month<month).reduce((sum,x)=>sum+Number(x.amount||0),0);
            const amount=a.rateMode==='percent'?Number(a.purchaseCost)*Number(a.ratePercent)/100:Number(a.monthlyAmount);
            d.depreciationEntries.push({id:uid('dep'),companyId:u.companyId,assetId:a.id,month,date:month+'-01',amount:Math.min(Math.max(0,Number(a.purchaseCost)-depreciated),Math.max(0,amount)),note:'Auto-generated monthly depreciation',generated:true,createdAt:new Date().toISOString()});
          }
        });
      });
      return this.accountingMonth(month);
    },
    accountingMonth(month) { authorize('employee.manage'); const u=currentUserRaw(); return clone({utilities:db.utilityCosts.filter(x=>x.companyId===u.companyId&&x.month===month),templates:db.utilityTemplates.filter(x=>x.companyId===u.companyId),assets:db.fixedAssets.filter(x=>x.companyId===u.companyId),depreciation:db.depreciationEntries.filter(x=>x.companyId===u.companyId&&x.month===month),closed:db.accountClosures.some(x=>x.companyId===u.companyId&&x.month===month)}); },
    saveUtilityTemplate(input) { authorize('employee.manage'); const u=currentUserRaw(); return transaction(d=>{const row=input.id?d.utilityTemplates.find(x=>x.id===input.id&&x.companyId===u.companyId):null,amount=Number(input.amount||0),name=text(input.name,100),type=input.type==='monthly'?'monthly':'fixed',start=/^\d{4}-\d{2}$/.test(input.startMonth||'')?input.startMonth:localDate().slice(0,7); if(input.id&&!row||!name||!Number.isFinite(amount)||amount<0||(type==='fixed'&&amount<=0)||!PAYMENT_METHODS.includes(input.method))throw new StoreError('validation'); const v={name,nameBn:text(input.nameBn,100)||name,description:text(input.description,300),type,startMonth:start,amount,method:input.method,active:input.active!==false}; if(row)Object.assign(row,v);else{const x=Object.assign({id:uid('ut'),companyId:u.companyId,createdAt:new Date().toISOString()},v);d.utilityTemplates.push(x);return x;}return row;}); },
    saveUtilityCost(input) { authorize('employee.manage'); const u=currentUserRaw(); return transaction(d=>{const row=input.id?d.utilityCosts.find(x=>x.id===input.id&&x.companyId===u.companyId):null,amount=Number(input.amount),month=text(input.month,7),tid=input.templateId===undefined?(row?row.templateId:null):(input.templateId||null),tpl=tid?d.utilityTemplates.find(x=>x.id===tid&&x.companyId===u.companyId):null,name=text(input.name,100)||(tpl?tpl.name:''); if(input.id&&!row||(tid&&!tpl)||!name||!Number.isFinite(amount)||amount<0||!/^\d{4}-\d{2}$/.test(month)||!PAYMENT_METHODS.includes(input.method)||d.accountClosures.some(x=>x.companyId===u.companyId&&(x.month===month||(row&&x.month===row.month))))throw new StoreError('validation'); const v={name,nameBn:text(input.nameBn,100)||(tpl?tpl.nameBn:name),month,date:/^\d{4}-\d{2}-\d{2}$/.test(input.date||'')?input.date:month+'-01',amount,method:input.method,note:text(input.note,500),kind:tpl?((tpl.type||'fixed')==='fixed'?'recurring':'variable'):'oneoff',templateId:tpl?tpl.id:null}; if(row)Object.assign(row,v);else{const x=Object.assign({id:uid('util'),companyId:u.companyId,createdAt:new Date().toISOString()},v);d.utilityCosts.push(x);return x;}return row;}); },
    saveFixedAsset(input) { authorize('employee.manage'); const u=currentUserRaw(); return transaction(d=>{const row=input.id?d.fixedAssets.find(x=>x.id===input.id&&x.companyId===u.companyId):null,cost=Number(input.purchaseCost),amount=Number(input.monthlyAmount||0),rate=Number(input.ratePercent||0),mode=input.rateMode==='percent'?'percent':'amount',name=text(input.name,100); if(input.id&&!row||!name||!Number.isFinite(cost)||cost<=0||!/^\d{4}-\d{2}-\d{2}$/.test(input.purchaseDate||'')||(mode==='percent'?(!Number.isFinite(rate)||rate<=0||rate>100):(!Number.isFinite(amount)||amount<=0)))throw new StoreError('validation'); const v={name,nameBn:text(input.nameBn,100)||name,purchaseCost:cost,purchaseDate:input.purchaseDate,monthlyAmount:amount,ratePercent:rate,rateMode:mode,active:input.active!==false}; if(row)Object.assign(row,v);else{const x=Object.assign({id:uid('asset'),companyId:u.companyId,createdAt:new Date().toISOString()},v);d.fixedAssets.push(x);return x;}return row;}); },
    saveDepreciationEntry(input) { authorize('employee.manage'); const u=currentUserRaw(); return transaction(d=>{const row=input.id?d.depreciationEntries.find(x=>x.id===input.id&&x.companyId===u.companyId):null,asset=d.fixedAssets.find(x=>x.id===(input.assetId||(row&&row.assetId))&&x.companyId===u.companyId),amount=Number(input.amount),month=text(input.month||(row&&row.month),7); if(input.id&&!row||!asset||!Number.isFinite(amount)||amount<0||!/^\d{4}-\d{2}$/.test(month)||d.accountClosures.some(x=>x.companyId===u.companyId&&(x.month===month||(row&&x.month===row.month))))throw new StoreError('validation'); const v={assetId:asset.id,month,date:/^\d{4}-\d{2}-\d{2}$/.test(input.date||'')?input.date:month+'-01',amount,note:text(input.note,500),generated:false}; if(row)Object.assign(row,v);else{const x=Object.assign({id:uid('dep'),companyId:u.companyId,createdAt:new Date().toISOString()},v);d.depreciationEntries.push(x);return x;}return row;}); },
    monthlyAccountStatement(month) {
      const u=currentUserRaw(); if(!u||u.role!=='owner') throw new StoreError('forbidden');
      if(!/^\d{4}-\d{2}$/.test(month||'')) throw new StoreError('validation');
      const end=month+'-31', inMonth=x=>String(x.date||'').slice(0,7)===month;
      const company=findCompany(db,u.companyId), methods=(company.paymentMethods||[]).slice();
      const orders=db.orders.filter(x=>x.companyId===u.companyId&&x.status==='delivered'&&String(x.date||'').slice(0,7)===month);
      const netSales=orders.reduce((sum,o)=>sum+Math.max(0,Number(o.subtotal||0)-Number(o.discount||0)),0);
      const unitAvg=(it)=>{const p=db.products.find(x=>x.id===it.productId&&x.companyId===u.companyId);const buys=db.purchases.filter(x=>x.companyId===u.companyId&&x.productId===it.productId&&x.date<=end);const q=buys.reduce((a,x)=>a+Number(x.qty||0),0),c=buys.reduce((a,x)=>a+Number(x.total||0),0);return q?c/q:Number(p&&p.costPrice||0);};
      const cogs=orders.reduce((sum,o)=>sum+(o.items||[]).reduce((n,it)=>n+(it.cost!=null?Number(it.cost):Number(it.acceptedQty!=null?it.acceptedQty:it.qty||0)*unitAvg(it)),0),0);
      const wastage=orders.reduce((sum,o)=>sum+(o.items||[]).reduce((n,it)=>n+(it.wasteCost!=null?Number(it.wasteCost):Number(it.wastageQty||0)*unitAvg(it)),0),0);
      const salaries=db.salaryPayouts.filter(x=>x.companyId===u.companyId&&x.month===month).reduce((n,x)=>n+Number(x.netPayable||0),0);
      const advances=db.salaryAdvances.filter(x=>x.companyId===u.companyId&&inMonth(x)).reduce((n,x)=>n+Number(x.amount||0),0);
      const utilities=db.utilityCosts.filter(x=>x.companyId===u.companyId&&x.month===month).reduce((n,x)=>n+Number(x.amount||0),0);
      const depreciation=db.depreciationEntries.filter(x=>x.companyId===u.companyId&&x.month===month).reduce((n,x)=>n+Number(x.amount||0),0);
      const paymentBalances=methods.map(method=>{const inflow=db.payments.filter(x=>x.companyId===u.companyId&&x.method===method&&inMonth(x)).reduce((n,x)=>n+Number(x.amount||0),0);const stockOut=db.supplierPayments.filter(x=>x.companyId===u.companyId&&x.method===method&&inMonth(x)).reduce((n,x)=>n+Number(x.amount||0),0);const salaryOut=db.salaryPayouts.filter(x=>x.companyId===u.companyId&&x.method===method&&x.month===month).reduce((n,x)=>n+Number(x.netPayable||0),0);const advanceOut=db.salaryAdvances.filter(x=>x.companyId===u.companyId&&x.method===method&&inMonth(x)).reduce((n,x)=>n+Number(x.amount||0),0);const utilityOut=db.utilityCosts.filter(x=>x.companyId===u.companyId&&x.method===method&&x.month===month).reduce((n,x)=>n+Number(x.amount||0),0);return {method,inflow,stockOut,salaryOut,advanceOut,utilityOut,outflow:stockOut+salaryOut+advanceOut+utilityOut,net:inflow-stockOut-salaryOut-advanceOut-utilityOut};});
      const closure=db.accountClosures.find(x=>x.companyId===u.companyId&&x.month===month)||null;
      return clone({month,company:{nameEn:company.nameEn,nameBn:company.nameBn,address:company.address,addressBn:company.addressBn,code:company.code},netSales,cogs,wastage,salaries,advances,utilities,depreciation,netProfit:netSales-cogs-wastage-salaries-utilities-depreciation,paymentBalances,closed:!!closure,closure});
    },

    /* ---------- Accounts: processed Income Statement & Balance Sheet ----------
       A report must be PROCESSED (snapshot saved) before it can be viewed.
       Owner may (re)process a month until the last day of the FOLLOWING month
       (Nov accounts: through 31 Dec). After that only Super Admin can reprocess. */
    accountOpeningGet() {
      const u=currentUserRaw(); if(!u||u.role!=='owner') throw new StoreError('forbidden');
      const r=db.accountOpening.find(x=>x.companyId===u.companyId);
      return clone(r||{month:localDate().slice(0,7),cash:{}});
    },
    accountOpeningSave(input) {
      const u=currentUserRaw(); if(!u||u.role!=='owner') throw new StoreError('forbidden');
      if(!/^\d{4}-\d{2}$/.test(input.month||'')) throw new StoreError('validation');
      return transaction(d=>{
        const company=findCompany(d,u.companyId), cash={};
        (company.paymentMethods||[]).forEach(m=>{const v=Number((input.cash||{})[m]||0); if(!Number.isFinite(v)) throw new StoreError('validation'); cash[m]=Math.round(v*100)/100;});
        let r=d.accountOpening.find(x=>x.companyId===u.companyId);
        if(!r){r={id:uid('aop'),companyId:u.companyId};d.accountOpening.push(r);}
        Object.assign(r,{month:input.month,cash,updatedAt:new Date().toISOString(),updatedBy:u.id});
        return r;
      });
    },
    reprocessDeadline(month) {
      const [y,m]=month.split('-').map(Number), ny=m===12?y+1:y, nm=m===12?1:m+1;
      return new Date(Date.UTC(ny,nm,0)).toISOString().slice(0,10);   // last day of month after `month`
    },
    accountsWindowOpen(month) { return localDate()<=this.reprocessDeadline(month); },
    accountReportStatus(month) {
      const u=currentUserRaw(); if(!u||u.role!=='owner') throw new StoreError('forbidden');
      if(!/^\d{4}-\d{2}$/.test(month||'')) throw new StoreError('validation');
      const r=db.accountReports.find(x=>x.companyId===u.companyId&&x.month===month)||null;
      return clone({month,processed:!!r,processedAt:r?r.processedAt:null,processCount:r?r.processCount:0,lastBy:r?r.lastByName:'',deadline:this.reprocessDeadline(month),canProcess:this.accountsWindowOpen(month)&&month<=localDate().slice(0,7)});
    },
    accountReport(month) {
      const u=currentUserRaw(); if(!u||u.role!=='owner') throw new StoreError('forbidden');
      const r=db.accountReports.find(x=>x.companyId===u.companyId&&x.month===month);
      return r?clone(r):null;
    },
    processAccountReports(month) {
      const u=currentUserRaw(); if(!u||u.role!=='owner') throw new StoreError('forbidden');
      if(!/^\d{4}-\d{2}$/.test(month||'')||month>localDate().slice(0,7)) throw new StoreError('validation');
      if(!this.accountsWindowOpen(month)) throw new StoreError('reprocess_locked');
      return transaction(d=>saveAccountSnapshot(d,u.companyId,month,u));
    },
    /* Super Admin: any company, any month, no time limit. */
    adminAccountReports(companyId) {
      const u=currentUserRaw(); if(!u||u.role!=='super_admin') throw new StoreError('forbidden');
      return clone(db.accountReports.filter(x=>x.companyId===companyId).sort((a,b)=>b.month.localeCompare(a.month)).map(r=>({month:r.month,processedAt:r.processedAt,processCount:r.processCount,lastBy:r.lastByName,lastRole:r.lastByRole,locked:!this.accountsWindowOpen(r.month),netProfit:r.income.netProfit})));
    },
    adminReprocessAccounts(companyId, month) {
      const u=currentUserRaw(); if(!u||u.role!=='super_admin') throw new StoreError('forbidden');
      if(!/^\d{4}-\d{2}$/.test(month||'')||month>localDate().slice(0,7)||!findCompany(db,companyId)) throw new StoreError('validation');
      return transaction(d=>saveAccountSnapshot(d,companyId,month,u));
    },
    closeAccountsMonth(month) {
      const u=currentUserRaw(); if(!u||u.role!=='owner') throw new StoreError('forbidden');
      return transaction(d=>{if(!/^\d{4}-\d{2}$/.test(month)||d.accountClosures.some(x=>x.companyId===u.companyId&&x.month===month))throw new StoreError('validation');const missing=d.utilityTemplates.some(t=>t.companyId===u.companyId&&t.active&&!d.utilityCosts.some(x=>x.companyId===u.companyId&&x.templateId===t.id&&x.month===month));if(missing)throw new StoreError('account_review_required');const x={id:uid('close'),companyId:u.companyId,month,closedAt:new Date().toISOString(),closedBy:u.id};d.accountClosures.push(x);return x;});
    },

    /* Employee & payroll: every lookup and write is scoped to the signed-in company. */
    employees() { authorize('employee.manage'); const u=currentUserRaw(); return clone(db.employees.filter(x=>x.companyId===u.companyId)); },
    payrollHistory(employeeId) { authorize('employee.manage'); const u=currentUserRaw(); if(!db.employees.some(x=>x.id===employeeId&&x.companyId===u.companyId)) throw new StoreError('not_found'); return clone({advances:db.salaryAdvances.filter(x=>x.companyId===u.companyId&&x.employeeId===employeeId),payouts:db.salaryPayouts.filter(x=>x.companyId===u.companyId&&x.employeeId===employeeId)}); },
    saveEmployee(input) { authorize('employee.manage'); const u=currentUserRaw(); return transaction(d=>{ const row=input.id?d.employees.find(x=>x.id===input.id&&x.companyId===u.companyId):null; if(input.id&&!row) throw new StoreError('not_found'); const name=text(input.name,100), salary=Number(input.baseSalary); if(!name||!Number.isFinite(salary)||salary<0||!PAYMENT_METHODS.includes(input.paymentMethod)) throw new StoreError('validation'); const values={name,nameBn:text(input.nameBn,100)||name,phone:text(input.phone,30),designation:text(input.designation,100),role:text(input.role,60),joiningDate:/^\d{4}-\d{2}-\d{2}$/.test(input.joiningDate||'')?input.joiningDate:localDate(),baseSalary:salary,paymentMethod:input.paymentMethod,active:input.active!==false}; if(row) Object.assign(row,values); else { const fresh=Object.assign({id:uid('emp'),companyId:u.companyId,createdAt:new Date().toISOString()},values); d.employees.push(fresh); return fresh; } return row; }); },
    recordSalaryAdvance(input) { authorize('employee.manage'); const u=currentUserRaw(); return transaction(d=>{ const e=d.employees.find(x=>x.id===input.employeeId&&x.companyId===u.companyId); const amount=Number(input.amount); if(!e||!Number.isFinite(amount)||amount<=0||!PAYMENT_METHODS.includes(input.method)) throw new StoreError('validation'); const row={id:uid('adv'),companyId:u.companyId,employeeId:e.id,date:/^\d{4}-\d{2}-\d{2}$/.test(input.date||'')?input.date:localDate(),amount,method:input.method,note:text(input.note,500),createdBy:u.id}; d.salaryAdvances.push(row); return row; }); },
    recordSalaryPayout(input) { authorize('employee.manage'); const u=currentUserRaw(); return transaction(d=>{ const e=d.employees.find(x=>x.id===input.employeeId&&x.companyId===u.companyId); const month=text(input.month,7); const base=Number(input.baseSalary), deduction=Number(input.advanceDeduction||0); const custom=Array.isArray(input.customDeductions)?input.customDeductions.map(x=>({reason:text(x.reason,120),amount:Number(x.amount)})):[]; if(!e||!/^\d{4}-\d{2}$/.test(month)||!Number.isFinite(base)||base<0||!Number.isFinite(deduction)||deduction<0||!PAYMENT_METHODS.includes(input.method)||custom.some(x=>!x.reason||!Number.isFinite(x.amount)||x.amount<0)) throw new StoreError('validation'); if(d.salaryPayouts.some(x=>x.companyId===u.companyId&&x.employeeId===e.id&&x.month===month)) throw new StoreError('salary_already_paid'); const advances=d.salaryAdvances.filter(x=>x.companyId===u.companyId&&x.employeeId===e.id); const paidAdv=d.salaryPayouts.filter(x=>x.companyId===u.companyId&&x.employeeId===e.id).reduce((sum,p)=>sum+p.advanceDeduction,0); const outstanding=Math.max(0,advances.reduce((sum,x)=>sum+x.amount,0)-paidAdv); if(deduction>outstanding||deduction>base||custom.reduce((sum,x)=>sum+x.amount,0)>base-deduction) throw new StoreError('validation'); const net=base-deduction-custom.reduce((sum,x)=>sum+x.amount,0); const row={id:uid('sal'),companyId:u.companyId,employeeId:e.id,month,date:/^\d{4}-\d{2}-\d{2}$/.test(input.date||'')?input.date:localDate(),baseSalary:base,advanceDeduction:deduction,customDeductions:custom,netPayable:net,method:input.method,note:text(input.note,500),createdBy:u.id}; d.salaryPayouts.push(row); return row; }); },

    resetDemo() {
      const seed = buildSeed();
      persist(seed);
      db = seed;
      this.logout();
    }
  };

  global.DealerAppStore = Store;
})(window);
