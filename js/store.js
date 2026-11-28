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
  const SCHEMA_VERSION = 3;
  const BACKUP_FORMAT = 'dealer-app-company-backup';
  const DEMO_PASSWORD = '123456';

  const ROLES = ['super_admin', 'owner', 'operator', 'salesman', 'delivery'];
  const COMPANY_ROLES = ROLES.slice(1);
  const PAYMENT_METHODS = ['cash', 'bkash', 'nagad', 'rocket', 'cheque', 'bank_transfer'];
  const PRINT_LANGUAGES = ['bn', 'en', 'both'];
  const ORDER_STATUSES = ['pending', 'approved', 'out_for_delivery', 'delivered', 'cancelled'];
  const TENANT_TABLES = ['users', 'products', 'customers', 'orders', 'payments', 'suppliers', 'purchases', 'supplierPayments', 'employees', 'salaryAdvances', 'salaryPayouts', 'utilityTemplates', 'utilityCosts', 'fixedAssets', 'depreciationEntries', 'accountClosures'];

  const PERMISSIONS = {
    super_admin: ['platform.view', 'companies.manage', 'backup.manage', 'owners.manage'],
    owner: ['employee.manage', 'company.view', 'team.view', 'products.view', 'customers.view', 'customers.manage', 'orders.view', 'payments.view', 'dues.view', 'suppliers.manage', 'purchases.manage', 'imports.manage'],
    operator: ['products.view', 'customers.view', 'customers.manage', 'orders.view', 'payments.view', 'suppliers.manage', 'purchases.manage', 'imports.manage'],
    salesman: ['products.view', 'customers.view_own', 'orders.view_own', 'payments.view_own'],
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

  /* ------------------------------------------------------------------- seed */
  function buildSeed() {
    const now = new Date().toISOString();
    const db = {
      schemaVersion: SCHEMA_VERSION,
      companies: [], users: [], products: [], customers: [], orders: [], payments: [], suppliers: [], purchases: [], supplierPayments: [], employees: [], salaryAdvances: [], salaryPayouts: [], utilityTemplates: [], utilityCosts: [], fixedAssets: [], depreciationEntries: [], accountClosures: [], accountReports: [], accountOpening: [], activity: []
    };

    db.users.push({ id: 'u_super', companyId: null, role: 'super_admin', name: 'System Administrator', nameBn: 'সিস্টেম অ্যাডমিন', phone: '01700000000', password: DEMO_PASSWORD, active: true, createdAt: now });

    const tenants = [
      {
        key: 'kt',
        company: { code: 'KT', nameEn: 'Karnafuli Traders', nameBn: 'কর্ণফুলী ট্রেডার্স', address: '112 Khatunganj, Chattogram', addressBn: '১১২ খাতুনগঞ্জ, চট্টগ্রাম', phone: '01819000100', email: 'info@karnafuli.example', printLanguage: 'both', paymentMethods: ['cash', 'bkash', 'nagad', 'cheque', 'bank_transfer'] },
        users: [
          ['owner', 'Abdul Karim', 'আব্দুল করিম', '01819000101'],
          ['operator', 'Nasrin Akter', 'নাসরিন আক্তার', '01819000102'],
          ['salesman', 'Rafiqul Islam', 'রফিকুল ইসলাম', '01819000103'],
          ['salesman', 'Sumon Das', 'সুমন দাস', '01819000104'],
          ['delivery', 'Jamal Uddin', 'জামাল উদ্দিন', '01819000105']
        ],
        products: [
          ['KT-OIL-5L', 'Soybean Oil 5L', 'সয়াবিন তেল ৫ লিটার', 'bottle', 880, 140, 40],
          ['KT-RICE-25', 'Miniket Rice 25kg', 'মিনিকেট চাল ২৫ কেজি', 'bag', 1850, 62, 25],
          ['KT-SUG-50', 'Sugar 50kg', 'চিনি ৫০ কেজি', 'bag', 6200, 9, 15],
          ['KT-TEA-400', 'Tea Leaf 400g', 'চা পাতা ৪০০ গ্রাম', 'packet', 240, 310, 60],
          ['KT-SALT-1', 'Iodised Salt 1kg', 'আয়োডিন লবণ ১ কেজি', 'packet', 40, 28, 100]
        ],
        customers: [
          ['Bhai Bhai Store', 'ভাই ভাই স্টোর', 'Md. Selim', '01812000111', 'Agrabad', 'আগ্রাবাদ', 0, 18500],
          ['Madina General Store', 'মদিনা জেনারেল স্টোর', 'Hafez Ahmed', '01912000112', 'Chawkbazar', 'চকবাজার', 0, 7200],
          ['Shah Amanat Traders', 'শাহ আমানত ট্রেডার্স', 'Nurul Alam', '01712000113', 'Bahaddarhat', 'বহদ্দারহাট', 1, 125000],
          ['New Sagor Store', 'নিউ সাগর স্টোর', 'Rubel Barua', '01612000114', 'Halishahar', 'হালিশহর', 1, 0]
        ]
      },
      {
        key: 'pd',
        company: { code: 'PD', nameEn: 'Padma Distribution', nameBn: 'পদ্মা ডিস্ট্রিবিউশন', address: '45 Saheb Bazar, Rajshahi', addressBn: '৪৫ সাহেব বাজার, রাজশাহী', phone: '01715000200', email: 'hello@padma.example', printLanguage: 'bn', paymentMethods: ['cash', 'bkash', 'rocket', 'cheque'] },
        users: [
          ['owner', 'Mahbubur Rahman', 'মাহবুবুর রহমান', '01715000201'],
          ['operator', 'Tania Sultana', 'তানিয়া সুলতানা', '01715000202'],
          ['salesman', 'Arif Hossain', 'আরিফ হোসেন', '01715000203'],
          ['delivery', 'Babul Mia', 'বাবুল মিয়া', '01715000204']
        ],
        products: [
          ['PD-BIS-CTN', 'Biscuit Carton', 'বিস্কুট কার্টন', 'carton', 960, 85, 20],
          ['PD-NOOD-CTN', 'Noodles Carton', 'নুডলস কার্টন', 'carton', 720, 14, 20],
          ['PD-JUICE-CS', 'Mango Juice Case', 'ম্যাংগো জুস কেস', 'case', 540, 120, 30],
          ['PD-SOAP-CTN', 'Soap Carton', 'সাবান কার্টন', 'carton', 2400, 33, 10]
        ],
        customers: [
          ['Rajshahi Variety Store', 'রাজশাহী ভ্যারাইটি স্টোর', 'Kamrul Hasan', '01714000211', 'Saheb Bazar', 'সাহেব বাজার', 0, 9600],
          ['Mitali Store', 'মিতালী স্টোর', 'Gopal Saha', '01914000212', 'Laxmipur', 'লক্ষ্মীপুর', 0, 24300],
          ['Barind Enterprise', 'বরেন্দ্র এন্টারপ্রাইজ', 'Shahin Reza', '01314000213', 'Kazla', 'কাজলা', 0, 0]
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

      const products = tn.products.map((p, i) => ({ id: `p_${tn.key}_${i + 1}`, companyId: cid, sku: p[0], nameEn: p[1], nameBn: p[2], unit: p[3], price: p[4], stock: p[5], reorderLevel: p[6] }));
      db.products.push(...products);

      const customers = tn.customers.map((c, i) => ({ id: `s_${tn.key}_${i + 1}`, companyId: cid, shopEn: c[0], shopBn: c[1], contact: c[2], phone: c[3], area: c[4], areaBn: c[5], salesmanId: sales[c[6]].id, due: c[7], routeDueDate: localDate(i % 2 === 0 ? 0 : 1) }));
      db.customers.push(...customers);

      // [dayOffset, status, customer, [[product, qty], …]]
      const plan = [
        [0, 'pending', 0, [[0, 10], [3, 24]]],
        [0, 'approved', 1, [[1, 5]]],
        [0, 'out_for_delivery', 2, [[2, 2], [0, 6]]],
        [0, 'delivered', 0, [[1, 4], [3, 12]]],
        [-1, 'delivered', 2, [[0, 20]]],
        [-2, 'out_for_delivery', 1, [[3, 15]]],
        [-3, 'cancelled', customers.length - 1, [[1, 2]]]
      ];
      plan.forEach((o, i) => {
        const customer = customers[o[2]];
        const items = o[3].map(([pi, qty]) => ({ productId: products[pi].id, qty, price: products[pi].price }));
        const order = {
          id: `o_${tn.key}_${i + 1}`, companyId: cid, number: `${tn.company.code}-${1001 + i}`, date: localDate(o[0]),
          customerId: customer.id, salesmanId: customer.salesmanId,
          deliveryManId: ['out_for_delivery', 'delivered'].includes(o[1]) ? driver.id : null,
          status: o[1], items, total: items.reduce((s, it) => s + it.qty * it.price, 0)
        };
        db.orders.push(order);
        if (o[1] === 'delivered') {
          db.payments.push({ id: `m_${tn.key}_${i + 1}`, companyId: cid, orderId: order.id, customerId: customer.id, method: tn.company.paymentMethods[i % 2], amount: Math.round(order.total * 0.6), date: order.date, collectedBy: driver.id });
        }
      });
      db.payments.push({ id: `m_${tn.key}_s1`, companyId: cid, orderId: null, customerId: customers[0].id, method: 'cash', amount: 5000, date: localDate(0), collectedBy: sales[0].id });
      // Opening balance chosen so that opening + delivered bills - collections equals the seeded current due.
      customers.forEach((c) => {
        const billed = db.orders.filter((o) => o.customerId === c.id && o.status === 'delivered').reduce((n, o) => n + o.total, 0);
        const paid = db.payments.filter((p) => p.customerId === c.id).reduce((n, p) => n + p.amount, 0);
        c.openingDue = Math.max(0, c.due - billed + paid);
        c.createdAt = new Date().toISOString();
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
        ['employees','salaryAdvances','salaryPayouts','utilityTemplates','utilityCosts','fixedAssets','depreciationEntries','accountClosures','accountReports','accountOpening'].forEach(k => parsed[k] = Array.isArray(parsed[k]) ? parsed[k] : []);
        // v3: every shop carries an opening balance (older shops: their balance at upgrade time) and a created date.
        (Array.isArray(parsed.customers) ? parsed.customers : []).forEach((c) => {
          if (!Number.isFinite(Number(c.openingDue)) || c.openingDue === '' || c.openingDue == null) c.openingDue = Number(c.due) || 0;
          if (!c.createdAt) c.createdAt = new Date().toISOString();
        });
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
    const inMonth = (x) => String(x.date || '').slice(0, 7) === month;
    /* ----- income statement (month) ----- */
    const mOrders = orders.filter(inMonth);
    const grossSales = sum(mOrders, (o) => o.subtotal), discounts = sum(mOrders, (o) => o.discount), netSales = Math.max(0, grossSales - discounts);
    const cogs = sum(mOrders, (o) => sum(o.items || [], (it) => lineQty(it) * unitCost(it.productId, end)));
    const wastage = sum(mOrders, (o) => sum(o.items || [], (it) => num(it.wastageQty) * unitCost(it.productId, end)));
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
    const inventory = sum(products, (p) => {
      const later = d.orders.filter((o) => o.companyId === cid && ['out_for_delivery', 'delivered'].includes(o.status) && String(o.date || '') > end)
        .reduce((n, o) => n + sum((o.items || []).filter((it) => it.productId === p.id), (it) => num(it.qty) - num(it.goodReturnQty)), 0);
      const boughtLater = sum(purchases.filter((x) => x.productId === p.id && x.date > end), (x) => x.qty);
      return Math.max(0, num(p.stock) - boughtLater + later) * unitCost(p.id, end);
    });
    const assets = mine('fixedAssets').filter((a) => String(a.purchaseDate || '') <= end);
    const fixedCost = sum(assets, (a) => a.purchaseCost);
    const accDep = sum(mine('depreciationEntries').filter((x) => mUpTo(x) && assets.some((a) => a.id === x.assetId)), (x) => x.amount);
    const fixedNet = Math.max(0, fixedCost - accDep);
    const payables = sum(mine('suppliers'), (s) => num(s.openingDue)) + sum(purchases.filter(upTo), (x) => x.total) - sum(mine('supplierPayments').filter(upTo), (x) => x.amount);
    /* retained earnings = cumulative profit of all months up to `month` */
    const cOrders = orders.filter(upTo);
    const cNet = Math.max(0, sum(cOrders, (o) => o.subtotal) - sum(cOrders, (o) => o.discount));
    const cCogs = sum(cOrders, (o) => sum(o.items || [], (it) => lineQty(it) * unitCost(it.productId, end)));
    const cWaste = sum(cOrders, (o) => sum(o.items || [], (it) => num(it.wastageQty) * unitCost(it.productId, end)));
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
    products: ['id', 'companyId', 'sku', 'nameEn', 'nameBn', 'unit', 'price', 'stock', 'reorderLevel'],
    customers: ['id', 'companyId', 'shopEn', 'shopBn', 'contact', 'phone', 'area', 'areaBn', 'salesmanId', 'openingDue', 'due', 'routeDueDate', 'createdAt'],
    orders: ['id', 'companyId', 'number', 'date', 'customerId', 'salesmanId', 'deliveryManId', 'status', 'items', 'total'],
    payments: ['id', 'companyId', 'orderId', 'customerId', 'method', 'amount', 'date', 'collectedBy'],
    suppliers: ['id','companyId','nameEn','nameBn','contact','phone','address','addressBn','openingDue','createdAt'],
    purchases: ['id','companyId','number','supplierId','productId','qty','unitCost','total','paid','due','date','note','createdBy'],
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
  const NUMERIC = ['price', 'stock', 'reorderLevel', 'due', 'total', 'amount', 'qty', 'unitCost', 'paid', 'openingDue', 'baseSalary', 'advanceDeduction', 'netPayable', 'amount', 'purchaseCost', 'monthlyAmount', 'ratePercent'];
  function pick(row, keys) {
    const out = {};
    keys.forEach((k) => {
      const v = row[k];
      if (k === 'items' || k === 'paymentMethods' || k === 'customDeductions') out[k] = clone(v || []);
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
    if (![1, 2, SCHEMA_VERSION].includes(payload.version)) bad('imp_version');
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
    tables.customers.forEach((c) => { if (c.openingDue === undefined || c.openingDue === null) c.openingDue = c.due; if (!isAmount(c.due) || !isAmount(c.openingDue) || !users.has(c.salesmanId)) bad('imp_records'); });
    tables.orders.forEach((o) => {
      if (!ORDER_STATUSES.includes(o.status) || !isAmount(o.total) || !/^\d{4}-\d{2}-\d{2}$/.test(o.date || '')) bad('imp_records');
      if (!customers.has(o.customerId) || !users.has(o.salesmanId) || (o.deliveryManId !== null && !users.has(o.deliveryManId))) bad('imp_records');
      if (!Array.isArray(o.items)) bad('imp_records');
      o.items = o.items.map((it) => {
        if (!it || !products.has(it.productId) || !isAmount(it.qty) || !isAmount(it.price)) bad('imp_records');
        return { productId: it.productId, qty: it.qty, price: it.price };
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
      const empty = { users: [], products: [], customers: [], orders: [], payments: [], suppliers: [], purchases: [], supplierPayments: [], employees: [], salaryAdvances: [], salaryPayouts: [], utilityTemplates: [], utilityCosts: [], fixedAssets: [], depreciationEntries: [], accountClosures: [] };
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
      return clone({ users: users.map(publicUser), products, customers, orders, payments, suppliers, purchases, supplierPayments, employees: mine('employees'), salaryAdvances: mine('salaryAdvances'), salaryPayouts: mine('salaryPayouts'), utilityTemplates: mine('utilityTemplates'), utilityCosts: mine('utilityCosts'), fixedAssets: mine('fixedAssets'), depreciationEntries: mine('depreciationEntries'), accountClosures: mine('accountClosures') });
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
        TENANT_TABLES.forEach((t) => { d[t] = d[t].filter((r) => r.companyId !== company.id).concat(tables[t]); });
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
        product.stock=Number(product.stock||0)+qty;
        const purchase={id:uid('pur'),companyId:u.companyId,number:'PUR-'+Date.now().toString().slice(-8),supplierId:supplier.id,productId:product.id,qty,unitCost,total,paid,due:total-paid,date,note:text(input.note,500),createdBy:u.id};
        d.purchases.push(purchase);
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
          if(kind==='products') d.products.push(Object.assign({id:uid('p'),companyId:u.companyId},r));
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
      return transaction(d=>{const o=d.orders.find(x=>x.id===orderId&&x.companyId===u.companyId); const driver=d.users.find(x=>x.id===deliveryManId&&x.companyId===u.companyId&&x.role==='delivery'&&x.active); if(!o||!driver) throw new StoreError('validation'); if(o.status==='out_for_delivery') throw new StoreError('validation'); o.items.forEach(it=>{const p=d.products.find(x=>x.id===it.productId&&x.companyId===u.companyId); if(!p||Number(p.stock)<it.qty) throw new StoreError('validation',{stock:'err_stock'}); p.stock-=it.qty;}); o.deliveryManId=driver.id; o.status='out_for_delivery'; o.assignedAt=new Date().toISOString(); return o;});
    },
    reconcileDelivery(orderId, input) {
      const u=currentUserRaw(); if(!u || u.role!=='delivery') throw new StoreError('forbidden');
      return transaction(d=>{
        const o=d.orders.find(x=>x.id===orderId&&x.companyId===u.companyId&&x.deliveryManId===u.id);
        if(!o || !['out_for_delivery','approved'].includes(o.status)) throw new StoreError('validation');
        let returned=0, wastage=0;
        const lines=o.items.map((it,i)=>{const p=d.products.find(x=>x.id===it.productId&&x.companyId===u.companyId); const v=(input.lines||[])[i]||{}; const accepted=Math.max(0,Math.min(it.qty,Number(v.accepted ?? it.qty)||0)); const good=Math.max(0,Math.min(it.qty-accepted,Number(v.goodReturn)||0)); const waste=Math.max(0,Math.min(it.qty-accepted-good,Number(v.wastage)||0)); if(p)p.stock+=good; returned+=good*it.price; wastage+=waste*it.price; return Object.assign({},it,{acceptedQty:accepted,goodReturnQty:good,wastageQty:waste});});
        const net=Math.max(0,Number(o.total)-returned-wastage); const paid=Math.max(0,Math.min(net,Number(input.paid)||0));
        const customer=d.customers.find(x=>x.id===o.customerId&&x.companyId===u.companyId); if(!customer) throw new StoreError('validation');
        const previousDue=Number(customer.due)||0; customer.due=Math.max(0,previousDue+net-paid);
        o.items=lines; o.goodReturnValue=returned; o.wastageValue=wastage; o.netBill=net; o.paid=(Number(o.paid)||0)+paid; o.status='delivered'; o.reconciledAt=new Date().toISOString(); o.reconciledBy=u.id;
        if(paid>0)d.payments.push({id:uid('pay'),companyId:u.companyId,orderId:o.id,customerId:o.customerId,method:PAYMENT_METHODS.includes(input.method)?input.method:'cash',amount:paid,date:localDate(),collectedBy:u.id,note:'Delivery collection'});
        return o;
      });
    },
    /* Customer / retail shop directory (company-scoped). `due` is the live outstanding balance; `openingDue` is what the shop owed when it was added. */
    saveCustomer(input) {
      authorize('customers.manage');
      const u = currentUserRaw(); if (!u || !u.companyId) throw new StoreError('forbidden');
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
      const cogs=orders.reduce((sum,o)=>sum+(o.items||[]).reduce((n,it)=>{const p=db.products.find(x=>x.id===it.productId&&x.companyId===u.companyId);const qty=Number(it.acceptedQty!=null?it.acceptedQty:it.qty)||0;const buys=db.purchases.filter(x=>x.companyId===u.companyId&&x.productId===it.productId&&x.date<=end);const q=buys.reduce((a,x)=>a+Number(x.qty||0),0),cost=buys.reduce((a,x)=>a+Number(x.total||0),0);const unit=q?cost/q:Number(p&&p.costPrice||0);return n+qty*unit;},0),0);
      const wastage=orders.reduce((sum,o)=>sum+(o.items||[]).reduce((n,it)=>{const p=db.products.find(x=>x.id===it.productId&&x.companyId===u.companyId);const buys=db.purchases.filter(x=>x.companyId===u.companyId&&x.productId===it.productId&&x.date<=end);const q=buys.reduce((a,x)=>a+Number(x.qty||0),0),cost=buys.reduce((a,x)=>a+Number(x.total||0),0);const unit=q?cost/q:Number(p&&p.costPrice||0);return n+Number(it.wastageQty||0)*unit;},0),0);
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
