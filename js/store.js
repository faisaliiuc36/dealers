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
  const WASTAGE_CAUSES = ['expired', 'damaged_handling', 'water_damage', 'pests', 'broken_packaging', 'lost_theft', 'bad_quality', 'other'];
  const PAYMENT_METHODS = ['cash', 'bkash', 'nagad', 'rocket', 'cheque', 'bank_transfer'];
  /* Types that can have several accounts. A money record stores either the plain type ('bkash') or 'type:accountId' ('bkash:pa_x1'). */
  const ACCOUNT_TYPES = ['bkash', 'nagad', 'rocket', 'bank_transfer'];
  function isMethod(v, accts) {
    const str = String(v == null ? '' : v), i = str.indexOf(':'), type = i < 0 ? str : str.slice(0, i);
    if (!PAYMENT_METHODS.includes(type)) return false;
    if (i < 0) return true;
    if (!ACCOUNT_TYPES.includes(type)) return false;
    const id = str.slice(i + 1);
    return (accts || (db && db.paymentAccounts) || []).some((a) => a.id === id && a.method === type);
  }
  /** A switched-off ("retired") payment account stays in old records but cannot be chosen for a NEW entry. Plain types and live accounts pass. */
  function isRetired(d, cid, method) {
    const s = String(method == null ? '' : method), i = s.indexOf(':'); if (i < 0) return false;
    const a = ((d && d.paymentAccounts) || []).find((x) => x.companyId === cid && x.id === s.slice(i + 1));
    return !!a && a.active === false;
  }
  /** Why a pocket / method cannot be used for a new entry ('' = fine). */
  function pocketProblem(d, cid, method) { return !cashPockets(d, cid).includes(method) ? 'err_required' : isRetired(d, cid, method) ? 'err_account_retired' : ''; }
  /** Why a method cannot be used for a NEW payroll payment ('' = fine): unknown / another company's account, a switched-off account, or a pocket the company does not hold. */
  function payMethodProblem(d, cid, method) {
    if (!isMethod(method, (d.paymentAccounts || []).filter((a) => a.companyId === cid))) return 'err_required';
    return isRetired(d, cid, method) ? 'err_account_retired' : pocketProblem(d, cid, method);
  }
  const PRINT_LANGUAGES = ['bn', 'en', 'both'];
  const ORDER_STATUSES = ['pending', 'assigned', 'out_for_delivery', 'delivered', 'cancelled'];
  const TENANT_TABLES = ['users', 'products', 'batches', 'customers', 'orders', 'payments', 'suppliers', 'purchases', 'purchaseOrders', 'supplierPayments', 'employees', 'salaryAdvances', 'salaryPayouts', 'utilityTemplates', 'utilityCosts', 'fixedAssets', 'depreciationEntries', 'accountClosures', 'settlements', 'stockAdjustments', 'supplierRefunds', 'paymentAccounts', 'accountTransfers', 'partners', 'partnerDistributions', 'ownerWithdrawals', 'ownerCapital', 'vatPayments', 'badDebts', 'journal', 'ledgerHeads', 'vouchers'];

  const PERMISSIONS = {
    super_admin: ['platform.view', 'companies.manage', 'backup.manage', 'owners.manage'],
    owner: ['accounts.manage', 'employee.manage', 'company.view', 'team.view', 'products.view', 'products.manage', 'customers.view', 'customers.manage', 'orders.view', 'payments.view', 'dues.view', 'suppliers.manage', 'purchases.manage', 'purchases.receive', 'imports.manage', 'stock.view', 'stock.manage'],
    operator: ['products.view', 'customers.view', 'customers.manage', 'orders.view', 'payments.view', 'suppliers.manage', 'purchases.manage', 'imports.manage', 'stock.view', 'stock.manage'],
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
    // Default names are B1, B2, B3 … per product (next number after the highest B-number already used).
    const topNo = existing.reduce((m, b) => { const k = /^B-?(\d+)$/i.exec(String(b.batchNo || '')); return k ? Math.max(m, parseInt(k[1], 10)) : m; }, 0);
    let no = text(o.batchNo, 40) || ('B' + (topNo + 1));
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
  /** Quantity already promised to planned (assigned, not yet started) orders, per product id. Stock is not taken for them yet, but it is not free to plan again. */
  function plannedQty(d, cid) {
    const m = {};
    d.orders.forEach((o) => { if (o.companyId === cid && o.status === 'assigned') (o.items || []).forEach((it) => { m[it.productId] = r3((m[it.productId] || 0) + (Number(it.qty) || 0)); }); });
    return m;
  }
  /** A planned delivery day: today up to 30 days ahead, YYYY-MM-DD. Empty = today. */
  function checkPlanDay(v, today) {
    if (v == null || v === '') return today;
    const day = String(v); const t = new Date(today + 'T00:00:00'); t.setDate(t.getDate() + 30);
    const maxD = t.getFullYear() + '-' + String(t.getMonth() + 1).padStart(2, '0') + '-' + String(t.getDate()).padStart(2, '0');
    if (!/^\d{4}-\d{2}-\d{2}$/.test(day) || day < today || day > maxD) throw new StoreError('validation', { deliverOn: 'err_deliver_date' });
    return day;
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
  /* ------------------------------------------------------- warehouse wastage & supplier returns (both take stock out of one batch) */
  function adjustBatch(d, input, kind) {
    input = input || {};
    const u = currentUserRaw(); if (!u || !u.companyId) throw new StoreError('forbidden');
    if (!input.batchId) throw new StoreError('validation', { batchId: 'err_required' });
    const cid = u.companyId, b = d.batches.find((x) => x.id === input.batchId && x.companyId === cid);
    if (!b) throw new StoreError('not_found');
    const errors = {}, note = text(input.note, 300), today = localDate();
    let qty = Number(input.qty), cause = '', supplierId = '', purchaseId = '', purRow = null;
    if (!Number.isFinite(qty) || r3(qty) <= 0) errors.qty = 'err_required';   // a quantity that rounds to 0 is refused
    else if (qty > b.remaining + 0.0005) errors.qty = 'err_qty_over_batch';
    else qty = Math.min(qty, b.remaining);
    // No date = today. A date that is filled in but broken is refused (it used to silently become today).
    const rawDate = input.date == null ? '' : String(input.date);
    const date = rawDate === '' ? today : rawDate;
    if (!/^\d{4}-\d{2}-\d{2}$/.test(date)) errors.date = 'err_required';
    else if (date > today) errors.date = 'err_date_future';
    else if (date < String(b.date || '')) errors.date = 'err_date_before_batch';   // cannot take stock out before it arrived
    if (kind === 'wastage') {
      cause = text(input.cause, 40);
      if (!WASTAGE_CAUSES.includes(cause)) errors.cause = 'err_required';
      else if (cause === 'other' && !note) errors.note = 'err_required';
    } else {
      const pur = b.purchaseId ? d.purchases.find((x) => x.id === b.purchaseId && x.companyId === cid) : null;
      const sup = pur ? d.suppliers.find((x) => x.id === pur.supplierId && x.companyId === cid) : null;
      if (!pur || !sup) throw new StoreError('return_no_supplier');
      if (input.supplierId && input.supplierId !== sup.id) throw new StoreError('return_wrong_supplier');
      supplierId = sup.id; purchaseId = pur.id; purRow = pur;
    }
    if (Object.keys(errors).length) throw new StoreError('validation', errors);
    if (d.accountClosures.some((x) => x.companyId === cid && x.month === date.slice(0, 7))) throw new StoreError('account_closed');
    qty = r3(qty);
    b.remaining = r3(b.remaining - qty);
    syncStock(d, cid, b.productId);
    const amount = Math.round(qty * b.unitCost * 100) / 100;
    /* Return to supplier: the supplier also credits the input VAT that was on the invoice, in the same share as the goods returned (the last piece takes the rounding rest). */
    let vat = 0;
    if (kind === 'return' && purRow && Number(purRow.vat) > 0) {
      const goodsP = Math.round((Number(purRow.total) - Number(purRow.vat)) * 100) / 100, vatP = Math.round(Number(purRow.vat) * 100) / 100;
      const prev = d.stockAdjustments.filter((x) => x.companyId === cid && x.kind === 'return' && x.purchaseId === purRow.id);
      const prevGoods = prev.reduce((n, x) => n + (Number(x.amount) || 0), 0), prevVat = Math.round(prev.reduce((n, x) => n + (Number(x.vat) || 0), 0) * 100) / 100, left = Math.max(0, Math.round((vatP - prevVat) * 100) / 100);
      if (goodsP > 0) vat = prevGoods + amount >= goodsP - 0.005 ? left : Math.min(left, Math.round(vatP * amount / goodsP * 100) / 100);
    }
    const row = { id: uid('adj'), companyId: cid, kind, batchId: b.id, batchNo: b.batchNo, productId: b.productId, qty, unitCost: b.unitCost, amount, vat,
      date, cause, note, supplierId, purchaseId, createdBy: u.id, createdAt: new Date().toISOString() };
    d.stockAdjustments.push(row);
    return row;
  }

  /** A purchase's lines. New purchases carry items[]; older single-product purchases are read as one line. */
  const purchaseLines = (p) => (Array.isArray(p.items) && p.items.length ? p.items
    : (p.productId ? [{ productId: p.productId, qty: Number(p.qty) || 0, unitCost: Number(p.unitCost) || 0, batchId: p.batchId || '', batchNo: p.batchNo || '' }] : []));
  /** Quantity and cost bought of one product, optionally only up to a date. */
  function boughtOf(purchases, pid, upTo) {
    let q = 0, c = 0;
    purchases.forEach((x) => { if (upTo && x.date > upTo) return; purchaseLines(x).forEach((l) => { if (l.productId === pid) { q += Number(l.qty) || 0; c += (Number(l.qty) || 0) * (Number(l.unitCost) || 0); } }); });
    return { q, c };
  }

  /** Gives every product that has stock but no batch (older data, imports, restored backups) one opening batch. */
  function migrateBatches(d) {
    if (!Array.isArray(d.batches)) d.batches = [];
    d.products.forEach((p) => {
      if (d.batches.some((b) => b.companyId === p.companyId && b.productId === p.id)) return;
      const { q, c } = boughtOf((d.purchases || []).filter((x) => x.companyId === p.companyId), p.id);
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
      journal: [], journalMeta: [],
      companies: [], users: [], products: [], batches: [], customers: [], orders: [], payments: [], suppliers: [], purchases: [], purchaseOrders: [], supplierPayments: [], employees: [], salaryAdvances: [], salaryPayouts: [], utilityTemplates: [], utilityCosts: [], fixedAssets: [], depreciationEntries: [], accountClosures: [], settlements: [], stockAdjustments: [], supplierRefunds: [], paymentAccounts: [], accountTransfers: [], partners: [], partnerDistributions: [], ownerWithdrawals: [], ownerCapital: [], vatPayments: [], badDebts: [], ledgerHeads: [], vouchers: [], accountReports: [], accountOpening: [], activity: []
    };

    db.users.push({ id: 'u_super', companyId: null, role: 'super_admin', name: 'System Administrator', nameBn: 'সিস্টেম অ্যাডমিন', phone: '01700000000', password: DEMO_PASSWORD, active: true, createdAt: now });

    // One dealer only: Alam Enterprise (distributor for Meghna Group of Industries). Products are the Meghna Group items from the printed cash memo / daily hisab (demo prices and stock are placeholders: owner sets real ones); everything else (shops, orders, payments, stock) starts empty and is created by the user.
    const tenants = [
      {
        key: 'ae',
        company: { code: 'AE', nameEn: 'Alam Enterprise', nameBn: 'আলম এন্টারপ্রাইজ', address: 'G.E.M Gate, North Patenga, Chattogram', addressBn: 'জি.ই.এম গেইট, উত্তর পতেঙ্গা, চট্টগ্রাম', phone: '01688-251870', email: '', printLanguage: 'bn', paymentMethods: ['cash'] },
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
        ]
      }
    ];

    tenants.forEach((tn) => {
      const cid = 'c_' + tn.key;
      db.companies.push(Object.assign({ id: cid, logo: '', status: 'active', createdAt: now, updatedAt: now }, tn.company));

      const users = tn.users.map((u, i) => ({ id: `u_${tn.key}_${i + 1}`, companyId: cid, role: u[0], name: u[1], nameBn: u[2], phone: u[3], password: DEMO_PASSWORD, active: true, createdAt: now }));
      db.users.push(...users);

      const products = tn.products.map((p, i) => ({ id: `p_${tn.key}_${i + 1}`, companyId: cid, sku: p[0], nameEn: p[1], nameBn: p[2], unit: p[3], price: p[4], stock: 0, reorderLevel: p[6] }));
      db.products.push(...products);
      // Only the product list is pre-loaded. Shops, orders, payments, stock batches and everything else start empty: the owner / operator creates them.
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
        parsed.purchaseOrders = Array.isArray(parsed.purchaseOrders) ? parsed.purchaseOrders : [];
        parsed.supplierPayments = Array.isArray(parsed.supplierPayments) ? parsed.supplierPayments : [];
        parsed.supplierRefunds = Array.isArray(parsed.supplierRefunds) ? parsed.supplierRefunds : [];
        parsed.paymentAccounts = Array.isArray(parsed.paymentAccounts) ? parsed.paymentAccounts : [];
        parsed.journal = Array.isArray(parsed.journal) ? parsed.journal : [];
        parsed.journalMeta = Array.isArray(parsed.journalMeta) ? parsed.journalMeta : [];
        ['accountTransfers', 'partners', 'partnerDistributions', 'ownerWithdrawals', 'ownerCapital', 'vatPayments', 'badDebts', 'ledgerHeads', 'vouchers'].forEach((t) => { parsed[t] = Array.isArray(parsed[t]) ? parsed[t] : []; });
        ['employees','salaryAdvances','salaryPayouts','utilityTemplates','utilityCosts','fixedAssets','depreciationEntries','accountClosures','settlements','stockAdjustments','accountReports','accountOpening'].forEach(k => parsed[k] = Array.isArray(parsed[k]) ? parsed[k] : []);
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
    const ownAccts = (d.paymentAccounts || []).filter((a) => a.companyId === u.companyId);   // only THIS company's payment accounts count
    if (input.paid && Number(input.paid) > 0 && input.method && (!isMethod(input.method, ownAccts) || (isRetired(d, u.companyId, input.method) && !(input.keepMethods || []).includes(input.method)))) throw new StoreError('validation', { method: isMethod(input.method, ownAccts) ? 'err_account_retired' : 'err_required' });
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
    return { net, paid, returned, wastage, short, soldValue, method: isMethod(input.method, ownAccts)?input.method:'cash' };
  }

  /* ---- Delivery settlement: shared by "save" and "edit" -------------------------------------------------
     applySettlementBody applies one settlement's numbers (orders + old-sale return / wastage) and fills `st`.
     reverseSettlement undoes everything a saved settlement did, so an edit = reverse the old one, then apply the new numbers. */
  function applySettlementBody(d, u, driver, date, input, st, keepMethods) {
    const cid=u.companyId, num=(v,def)=>{ const n=Number(v===undefined||v===null||v===''?def:v); return Number.isFinite(n)?n:0; }, money=(n)=>Math.round(n*100)/100;
    const orderIn=Array.isArray(input.orders)?input.orders:[], adjIn=Array.isArray(input.adjustments)?input.adjustments:[];
    if(!orderIn.length && !adjIn.length) throw new StoreError('validation',{items:'err_required'});
    if(new Set(orderIn.map(x=>x.orderId)).size!==orderIn.length) throw new StoreError('validation');
    const shopSeen=new Map(); const touch=(c)=>{ if(!shopSeen.has(c.id)) shopSeen.set(c.id,{customerId:c.id,dueBefore:Math.max(0,Number(c.due)||0),dueAfter:0}); };
    const T={orderCount:0,orderTotal:0,soldValue:0,returnValue:0,wastageValue:0,undeliveredValue:0,netBill:0,collected:0,byMethod:{},orderDue:0,oldReturnValue:0,oldWastageValue:0,adjustmentTotal:0,adjustmentApplied:0};
    orderIn.forEach(oi=>{
      const o=d.orders.find(x=>x.id===oi.orderId&&x.companyId===cid&&x.deliveryManId===driver.id&&x.status==='out_for_delivery'); if(!o) throw new StoreError('validation');
      const c=d.customers.find(x=>x.id===o.customerId&&x.companyId===cid); if(!c) throw new StoreError('validation'); touch(c);
      const r=applyReconcile(d,u,o,Object.assign({},oi,{keepMethods:keepMethods||[]}));   // keepMethods is set only when the owner edits an old settlement: an account it already used keeps working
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
      /* A Return / Damage recorded on the order after the settlement already moved stock, the bill and the shop's due (and maybe paid a refund).
         Undoing the settlement from its saved numbers would lose that, so such a settlement cannot be edited. */
      if(Array.isArray(o.adjustments)&&o.adjustments.length) throw new StoreError('settlement_locked');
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

  /** Builds one order object (not saved) from form input: lines, discount, VAT, total. Shared by createOrder and directSell. */
  function makeOrder(d, u, input, customer) {
    const date=/^\d{4}-\d{2}-\d{2}$/.test(input.date||'')?input.date:localDate();
    if(date>localDate()) throw new StoreError('date_future');   // an order cannot be dated after today
    const items=(input.items||[]).map(it=>{
      const p=d.products.find(x=>x.id===it.productId && x.companyId===u.companyId);
      const qty=r3(Number(it.qty));
      /* The price is always taken from the product's price list on the order date; a price sent by the browser is ignored. */
      const hist=(p&&p.priceHistory||[]).filter(x=>x.effectiveDate<=date && Number.isFinite(Number(x.price))).sort((a,b)=>b.effectiveDate.localeCompare(a.effectiveDate));
      const price=p?Number(hist[0]?hist[0].price:p.price):NaN;
      if(!p || !Number.isFinite(qty)||qty<=0||!Number.isFinite(price)||price<0) throw new StoreError('validation',{items:'err_required'});
      return {productId:p.id,qty,price};
    }).filter(x=>x.qty>0);
    if(!items.length) throw new StoreError('validation',{items:'err_required'});
    const r2=(n)=>Math.round((Number(n)||0)*100)/100;
    const subtotal=r2(items.reduce((n,x)=>n+x.qty*x.price,0));
    const pct=(v)=>Math.max(0,Math.min(100,Number(v)||0));
    const discountMode=input.discountMode==='amount'?'amount':'percent', vatMode=input.vatMode==='amount'?'amount':'percent';
    const discount=discountMode==='amount'?r2(Math.max(0,Math.min(subtotal,Number(input.discount)||0))):r2(subtotal*pct(input.discount)/100);
    const taxable=r2(Math.max(0,subtotal-discount));
    const vat=vatMode==='amount'?r2(Math.max(0,Number(input.vat)||0)):r2(taxable*pct(input.vat)/100);
    const total=r2(Math.max(0,taxable+vat));
    /* Order numbers use the last 8 digits of the clock, which repeat every ~28 hours: make sure the number is not already taken. */
    const code=findCompany(d,u.companyId).code||'INV'; let stamp=Date.now(), number=code+'-'+String(stamp).slice(-8);
    while(d.orders.some(x=>x.companyId===u.companyId&&x.number===number)) { stamp+=1; number=code+'-'+String(stamp).slice(-8); }
    const order={id:uid('o'),companyId:u.companyId,number,date,customerId:customer.id,salesmanId:u.role==='salesman'?u.id:(customer.salesmanId||u.id),deliveryManId:null,status:'pending',items,subtotal,discount,discountMode,vat,vatMode,total,note:text(input.note,500),createdAt:new Date().toISOString()};
    if(discountMode==='percent') order.discountRate=pct(input.discount);
    if(vatMode==='percent') order.vatRate=pct(input.vat);
    assertOpenMonth(d,u.companyId,date);
    return order;
  }

  function transaction(mutator) {
    const draft = clone(read() || db);
    const result = mutator(draft);
    // Post the journal for the signed-in user's company after every change. A journal problem must never block real work.
    // A change that would alter a closed month is refused here: the whole save is cancelled and nothing is written.
    // Any other journal problem must not block real work; the next save posts what is missing.
    try { const sid = sessionUserId(), usr = sid && draft.users.find((x) => x.id === sid); if (usr && usr.companyId) syncJournal(draft, usr.companyId); }
    catch (e) { if (e && e.ledgerBlocked) { const err = new StoreError('ledger_closed'); err.refs = e.refs; throw err; } }
    persist(draft);
    db = draft;
    return result === undefined ? undefined : clone(result);
  }


  /** Splits `amount` by each partner's share %, to the paisa; the rounding remainder goes to the biggest share. */
  function splitByShare(amount, list) {
    const parts = list.map((x) => Math.floor(amount * Number(x.share)) / 100), c = (v) => Math.round(v * 100) / 100;
    const total = parts.reduce((n, v) => n + v, 0); let big = 0; list.forEach((x, i) => { if (Number(x.share) > Number(list[big].share)) big = i; });
    parts[big] = c(parts[big] + (amount - total)); return parts.map(c);
  }

  /** Every place the dealer keeps money: cash/cheque, plus one entry per account of bKash/Nagad/Rocket/bank. A plain type is kept only while it still holds old, unassigned money. */
  function cashPockets(d, cid) {
    const company = findCompany(d, cid), ob = (d.accountOpening || []).find((x) => x.companyId === cid);
    const used = new Set(Object.keys((ob && ob.cash) || {}).filter((k) => Number(ob.cash[k])));
    ['payments', 'supplierPayments', 'supplierRefunds', 'salaryPayouts', 'salaryAdvances', 'utilityCosts', 'partnerDistributions', 'ownerWithdrawals', 'ownerCapital', 'vatPayments'].forEach((t) => (d[t] || []).forEach((x) => { if (x.companyId === cid) used.add(x.method); }));
    (d.accountTransfers || []).forEach((x) => { if (x.companyId === cid) { used.add(x.fromMethod); used.add(x.toMethod); } });
    (d.vouchers || []).forEach((v) => { if (v.companyId === cid && v.status !== 'void' && v.method) used.add(v.method); });
    (d.fixedAssets || []).forEach((x) => { if (x.companyId === cid && x.payMode === 'account' && x.payMethod) used.add(x.payMethod); });
    const accts = (d.paymentAccounts || []).filter((a) => a.companyId === cid), out = [];
    (company.paymentMethods || []).forEach((m) => {
      const mine = accts.filter((a) => a.method === m && (a.active !== false || used.has(m + ':' + a.id)));
      if (!mine.length) { out.push(m); return; }
      mine.slice().sort((a, b) => a.name.localeCompare(b.name)).forEach((a) => out.push(m + ':' + a.id));
      if (used.has(m)) out.push(m);
    });
    return out;
  }

  /** One supplier's running balance: positive = we owe them (payable), negative = they owe us (receivable). Optional `upTo(row)` limits by date. */
  function supplierBalanceOf(d, cid, supplierId, upTo) {
    const ok = upTo || (() => true), s = d.suppliers.find((x) => x.id === supplierId && x.companyId === cid);
    const mine = (t, f) => (d[t] || []).filter((x) => x.companyId === cid && x.supplierId === supplierId && ok(x) && (!f || f(x))).reduce((n, x) => n + (Number(x.amount) || 0), 0);
    const bought = (d.purchases || []).filter((x) => x.companyId === cid && x.supplierId === supplierId && ok(x)).reduce((n, x) => n + (Number(x.total) || 0), 0);
    const returned = (d.stockAdjustments || []).filter((x) => x.companyId === cid && x.supplierId === supplierId && x.kind === 'return' && ok(x)).reduce((n, x) => n + (Number(x.amount) || 0) + (Number(x.vat) || 0), 0);   // goods + the VAT the supplier credits
    return (s && ok({ date: String(s.createdAt || '').slice(0, 10) }) ? Number(s.openingDue) || 0 : 0) + bought - mine('supplierPayments') - returned + mine('supplierRefunds');
  }

  /** A month closed in Accounts accepts no new or changed entries. */
  function assertOpenMonth(d, cid, date) {
    const m = String(date || '').slice(0, 7);
    if (m && d.accountClosures.some((x) => x.companyId === cid && x.month === m)) throw new StoreError('account_closed');
  }

  /** Stock entries (opening stock, added batches) are posted to the ledger on their date: never in the future, never in a closed month. */
  function assertStockDate(d, cid, date, field) {
    if (date > localDate()) throw new StoreError('validation', { [field || 'date']: 'err_date_future' });
    assertOpenMonth(d, cid, date);
  }
  const money2 = (n) => Math.round((Number(n) || 0) * 100) / 100;
  /** Same date rules as entryDate, but returns the problem as a field message so it can be shown with the other field errors (empty = today). */
  function dateProblem(raw) {
    const today = localDate(), v = raw == null ? '' : String(raw), date = v === '' ? today : v;
    return { date, err: !/^\d{4}-\d{2}-\d{2}$/.test(date) ? 'err_required' : date > today ? 'err_date_future' : '' };
  }
  /** The date of a payment / refund entry: empty = today; a filled-in broken date, a future date and a closed month are all refused. */
  function entryDate(d, cid, raw) {
    const today = localDate(), v = raw == null ? '' : String(raw), date = v === '' ? today : v;
    if (!/^\d{4}-\d{2}-\d{2}$/.test(date)) throw new StoreError('validation', { date: 'err_required' });
    if (date > today) throw new StoreError('validation', { date: 'err_date_future' });
    assertOpenMonth(d, cid, date);
    return date;
  }
  /** Money amount rounded to the paisa; NaN when it is not a number or rounds to zero or less. */
  const paisa = (v) => { const n = Math.round(Number(v) * 100) / 100; return Number.isFinite(n) && n > 0 ? n : NaN; };
  /** Money rounded to the paisa; stays NaN when it is not a number. Zero is allowed (use `paisa` when zero must be refused). */
  /** The month after today's month (YYYY-MM): bills and depreciation may be booked up to here, no further. */
  const nextMonthOf = () => { const [y, m] = localDate().slice(0, 7).split('-').map(Number); return new Date(Date.UTC(y, m, 1)).toISOString().slice(0, 7); };
  const round2 = (v) => Math.round(Number(v) * 100) / 100;

  /** Costing and revenue rules used by BOTH the reports and the journal, so a figure is defined in exactly one place.
      Revenue of a delivered order = accepted quantities x price, order discount scaled to that, VAT = the rest of the bill.
      A line carries the cost of the batches it was drawn from; older lines fall back to the average purchase cost up to `upTo`. */
  function reportRules(d, cid) {
    const num = (v) => Number(v) || 0, sum = (rows, f) => rows.reduce((n, x) => n + num(f(x)), 0), r2 = (v) => Math.round(num(v) * 100) / 100;
    const purchases = (d.purchases || []).filter((x) => x.companyId === cid), products = (d.products || []).filter((x) => x.companyId === cid);
    const unitCost = (pid, upTo) => { const { q, c } = boughtOf(purchases, pid, upTo); const p = products.find((x) => x.id === pid); return q ? c / q : num(p && p.costPrice); };
    const lineQty = (it) => num(it.acceptedQty != null ? it.acceptedQty : it.qty);
    const lineCogs = (it, upTo) => it.cost != null ? num(it.cost) : lineQty(it) * unitCost(it.productId, upTo);
    const lineWaste = (it, upTo) => it.wasteCost != null ? num(it.wasteCost) : num(it.wastageQty) * unitCost(it.productId, upTo);
    const orderFig = (o) => {
      const sub = num(o.subtotal) > 0 ? num(o.subtotal) : sum(o.items || [], (it) => num(it.qty) * num(it.price));
      const sold = sum(o.items || [], (it) => lineQty(it) * num(it.price)), ratio = sub > 0 ? Math.min(1, sold / sub) : 1;
      const gross = r2(sold), disc = r2(num(o.discount) * ratio), net = o.netBill != null ? num(o.netBill) : num(o.total);
      return { gross, disc, net, vat: r2(net - gross + disc) };
    };
    return { unitCost, lineQty, lineCogs, lineWaste, orderFig };
  }

  /** INDEPENDENT CONTROL ONLY. The statements do NOT use this: they read the ledger (buildAccountReports below). This recalculates the same figures from the
      raw records so the Journal "Check" tab can show where the records and the ledger disagree (a bug, or a record changed without posting).
      Revenue = what was actually sold (accepted qty x price, discount scaled); VAT is kept out of revenue as a liability.
      Owner's equity is built from recorded items (opening position + capital introduced + profit - payouts), and the sheet shows a real check
      line instead of a balancing figure. */
  function recordFigures(d, cid, month) {
    const end = month + '-31', num = (v) => Number(v) || 0, sum = (rows, f) => rows.reduce((n, x) => n + num(f(x)), 0), r2 = (v) => Math.round(num(v) * 100) / 100;
    const mine = (t) => (d[t] || []).filter((x) => x.companyId === cid);
    const company = findCompany(d, cid);
    const orders = mine('orders').filter((o) => o.status === 'delivered'), purchases = mine('purchases'), products = mine('products');
    const R = reportRules(d, cid), unitCost = R.unitCost, lineQty = R.lineQty;
    const lineCogs = (it) => R.lineCogs(it, end), lineWaste = (it) => R.lineWaste(it, end);   // older lines without a stored cost use the average purchase cost up to month end
    const adjs = mine('stockAdjustments');   // warehouse wastage = a loss; supplier returns = stock out + payable down, no profit effect
    const inMonth = (x) => String(x.date || '').slice(0, 7) === month, upTo = (x) => String(x.date || '') <= end;
    const mIn = (x) => String(x.month || '') === month, mUpTo = (x) => String(x.month || '') <= month;
    const asOf = (iso) => !iso || String(iso).slice(0, 10) <= end;   // created / added on or before month end
    // Salary and bills are an expense in their own month but cash leaves on the day they are actually paid.
    const salaryDate = (x) => String(x.date || (x.month ? x.month + '-01' : '')), billDate = (x) => String(x.paidDate || x.date || (x.month ? x.month + '-01' : ''));
    const billPaid = (x) => x.status !== 'unpaid' && !!x.method;
    const orderFig = R.orderFig;   // what one delivered order really sold (shared with the journal)
    /* One profit calculation for a month AND for the cumulative position, so the two can never drift apart. */
    const profitOf = (dateP, monP) => {
      const os = orders.filter(dateP), figs = os.map(orderFig);
      const grossSales = sum(figs, (f) => f.gross), discounts = sum(figs, (f) => f.disc), vat = sum(figs, (f) => f.vat);
      const netSales = Math.max(0, grossSales - discounts), cogs = sum(os, (o) => sum(o.items || [], lineCogs));
      const wastage = sum(os, (o) => sum(o.items || [], lineWaste)) + sum(adjs.filter((x) => x.kind === 'wastage' && dateP(x)), (x) => x.amount);
      const salaries = sum(mine('salaryPayouts').filter(monP), (x) => num(x.netPayable) + num(x.advanceDeduction));   // gross pay: a recovered advance is not an expense
      const utilityRows = mine('utilityCosts').filter(monP), utilities = sum(utilityRows, (x) => x.amount);
      const depreciation = sum(mine('depreciationEntries').filter(monP), (x) => x.amount);
      const badDebts = sum(mine('badDebts').filter(dateP), (x) => x.amount);   // customer dues written off as lost
      return { grossSales, discounts, netSales, vat, cogs, wastage, salaries, utilityRows, utilities, depreciation, badDebts, netProfit: netSales - cogs - wastage - salaries - utilities - depreciation - badDebts };
    };
    /* The owner's own account heads and the vouchers posted to them (a voided voucher counts for nothing). */
    const liveVouchers = mine('vouchers').filter((v) => v.status !== 'void'), myHeads = mine('ledgerHeads');
    const headNet = (dateP) => { const o = {}; liveVouchers.filter(dateP).forEach((v) => (v.lines || []).forEach((l) => { o[l.a] = num(o[l.a]) + num(l.dr) - num(l.cr); })); return (id) => o[id] || 0; };
    const hMon = global.DealerJournal.headBuckets(myHeads, headNet(inMonth)), hCum = global.DealerJournal.headBuckets(myHeads, headNet(upTo));
    /* ----- income statement (month) ----- */
    const m = profitOf(inMonth, mIn), opex = m.salaries + m.utilities + m.depreciation + m.badDebts;
    const income = { month, grossSales: m.grossSales, discounts: m.discounts, netSales: m.netSales, vatCollected: m.vat, cogs: m.cogs, grossProfit: m.netSales - m.cogs, wastage: m.wastage, salaries: m.salaries, utilities: m.utilities, depreciation: m.depreciation, badDebts: m.badDebts, otherIncome: hMon.income, otherExpenses: hMon.expense,
      totalExpenses: opex + m.wastage + hMon.expense, netProfit: m.netProfit + hMon.income - hMon.expense, utilityLines: m.utilityRows.map((x) => ({ name: x.name, nameBn: x.nameBn, amount: num(x.amount) })) };
    /* ----- balance sheet (cumulative up to month end) ----- */
    const methods = cashPockets(d, cid);
    const ob = (d.accountOpening || []).find((x) => x.companyId === cid), opening = (k) => ob && ((ob.cashFrom && ob.cashFrom[k]) || ob.month) <= month ? num(ob.cash && ob.cash[k]) : 0;
    const assetsAll = mine('fixedAssets').filter((a) => String(a.purchaseDate || '') <= end);
    const paidFromAccount = (a) => a.payMode === 'account' && a.payMethod;
    const cash = methods.map((method) => {
      const inflow = sum(mine('payments').filter((x) => x.method === method && upTo(x)), (x) => x.amount);
      const refunded = sum(mine('supplierRefunds').filter((x) => x.method === method && upTo(x)), (x) => x.amount);   // cash back in from suppliers
      const out = sum(mine('supplierPayments').filter((x) => x.method === method && upTo(x)), (x) => x.amount) + sum(mine('salaryPayouts').filter((x) => x.method === method && salaryDate(x) <= end), (x) => x.netPayable)
        + sum(mine('salaryAdvances').filter((x) => x.method === method && upTo(x)), (x) => x.amount) + sum(mine('utilityCosts').filter((x) => billPaid(x) && x.method === method && billDate(x) <= end), (x) => x.amount)
        + sum(assetsAll.filter((a) => paidFromAccount(a) && a.payMethod === method), (a) => a.purchaseCost);   // fixed assets bought from this account
      const moved = sum(mine('accountTransfers').filter((x) => x.toMethod === method && upTo(x)), (x) => x.amount) - sum(mine('accountTransfers').filter((x) => x.fromMethod === method && upTo(x)), (x) => x.amount);   // transfers between accounts
      const shared = sum(mine('partnerDistributions').filter((x) => x.method === method && upTo(x)), (x) => x.amount);   // paid out to partners
      const taken = sum(mine('ownerWithdrawals').filter((x) => x.method === method && upTo(x)), (x) => x.amount);   // owner took money out of the business
      const put = sum(mine('ownerCapital').filter((x) => x.method === method && upTo(x)), (x) => x.amount);   // owner put money in
      const vatPaid = sum(mine('vatPayments').filter((x) => x.method === method && upTo(x)), (x) => x.amount);   // VAT paid to the government
      const byVoucher = sum(liveVouchers.filter(upTo), (v) => sum(v.lines || [], (l) => (l.a === 'CASH' && l.s === method ? num(l.dr) - num(l.cr) : 0)));   // payment / receipt vouchers
      return { method, balance: inflow + refunded + moved + put - out - shared - taken - vatPaid + byVoucher + opening(method) };
    });
    const cashTotal = sum(cash, (x) => x.balance);
    // Each customer on its own: a debit balance is a receivable; a credit balance (paid more than billed) is an advance we owe back = a liability.
    const custBal = mine('customers').map((c) => (asOf(c.createdAt) ? num(c.openingDue) : 0)
      + sum(orders.filter((o) => o.customerId === c.id && upTo(o)), (o) => orderFig(o).net)
      - sum(mine('payments').filter((p) => p.customerId === c.id && upTo(p)), (p) => p.amount)
      - sum(mine('badDebts').filter((x) => x.customerId === c.id && upTo(x)), (x) => x.amount));
    const receivables = sum(custBal, (b) => Math.max(0, b)), customerAdvances = sum(custBal, (b) => Math.max(0, -b));
    // Stock at cost as at month end, batch by batch: what is on the shelf now, plus what later orders took out of each batch.
    const laterOrders = d.orders.filter((o) => o.companyId === cid && ['out_for_delivery', 'delivered'].includes(o.status) && String(o.date || '') > end);
    const outOfBatch = {}; let legacyLater = 0;
    laterOrders.forEach((o) => (o.items || []).forEach((it) => {
      const rows = o.status === 'delivered' && it.soldBatches ? (it.soldBatches || []).concat(it.wasteBatches || []) : (it.allocations || []);
      if (!rows.length) legacyLater += num(it.qty) - num(it.goodReturnQty) > 0 ? (num(it.qty) - num(it.goodReturnQty)) * unitCost(it.productId, end) : 0;
      rows.forEach((x) => { outOfBatch[x.batchId] = num(outOfBatch[x.batchId]) + num(x.qty); });
    }));
    adjs.filter((x) => String(x.date || '') > end).forEach((x) => { outOfBatch[x.batchId] = num(outOfBatch[x.batchId]) + num(x.qty); });
    const inventory = sum(mine('batches').filter((b) => String(b.date || '') <= end), (b) => (num(b.remaining) + num(outOfBatch[b.id])) * num(b.unitCost)) + legacyLater;
    // Goods on a delivery vehicle: already out of the batches, not yet sold, so still the dealer's stock.
    const costOfBatch = {}; mine('batches').forEach((b) => { costOfBatch[b.id] = num(b.unitCost); });
    const inTransit = sum(mine('orders').filter((o) => o.status === 'out_for_delivery' && String(o.date || '') <= end), (o) => sum(o.items || [], (it) => sum(it.allocations || [], (x) => num(x.qty) * num(costOfBatch[x.batchId]))));
    const accDep = sum(mine('depreciationEntries').filter((x) => mUpTo(x) && assetsAll.some((a) => a.id === x.assetId)), (x) => x.amount);
    const fixedCost = sum(assetsAll, (a) => a.purchaseCost), fixedNet = Math.max(0, fixedCost - accDep);
    // Salary advances not yet recovered from pay are money the employees owe the business.
    const empAdvances = sum(mine('salaryAdvances').filter(upTo), (x) => x.amount) - sum(mine('salaryPayouts').filter(mUpTo), (x) => x.advanceDeduction);
    // Expenses recognised by month but paid on another day: unpaid so far = accrued (liability), paid ahead = prepaid (asset).
    const expensed = sum(mine('salaryPayouts').filter(mUpTo), (x) => x.netPayable) + sum(mine('utilityCosts').filter(mUpTo), (x) => x.amount);
    const cashedOut = sum(mine('salaryPayouts').filter((x) => salaryDate(x) <= end), (x) => x.netPayable) + sum(mine('utilityCosts').filter((x) => billPaid(x) && billDate(x) <= end), (x) => x.amount);
    const accruedExpenses = Math.max(0, expensed - cashedOut), prepaidExpenses = Math.max(0, cashedOut - expensed);
    // Each supplier on its own: a debit balance is a payable (liability), a credit balance (paid in full, then returned goods) is money they owe us = an asset.
    const supBal = mine('suppliers').map((s) => supplierBalanceOf(d, cid, s.id, upTo));
    const payables = sum(supBal, (b) => Math.max(0, b)), supplierReceivables = sum(supBal, (b) => Math.max(0, -b));
    const cum = profitOf(upTo, mUpTo), retained = cum.netProfit + hCum.income - hCum.expense, vatNet = cum.vat - sum(purchases.filter(upTo), (x) => x.vat) + sum(adjs.filter((x) => x.kind === 'return' && upTo(x)), (x) => x.vat) - sum(mine('vatPayments').filter(upTo), (x) => x.amount), vatPayable = Math.max(0, vatNet), vatRecoverable = Math.max(0, -vatNet);   // VAT collected from customers is owed to the government until paid
    const distributions = sum(mine('partnerDistributions').filter(upTo), (x) => x.amount);   // profit paid out to partners reduces equity
    const drawings = sum(mine('ownerWithdrawals').filter(upTo), (x) => x.amount);   // owner withdrawals: not an expense, reduces owner's equity
    /* Owner's capital from recorded items only: what the business started with + what the owner later put in. */
    const capitalOpening = sum(methods, (k) => opening(k)) + sum(mine('customers').filter((c) => asOf(c.createdAt)), (c) => c.openingDue) - sum(mine('suppliers').filter((s) => asOf(s.createdAt)), (s) => s.openingDue)
      + sum(mine('batches').filter((b) => b.source === 'opening' && String(b.date || '') <= end), (b) => num(b.qty) * num(b.unitCost))
      + sum(assetsAll.filter((a) => !a.payMode || a.payMode === 'opening'), (a) => a.purchaseCost);
    const capitalIntroduced = sum(mine('ownerCapital').filter(upTo), (x) => x.amount) + sum(assetsAll.filter((a) => a.payMode === 'owner'), (a) => a.purchaseCost)
      + sum(mine('batches').filter((b) => b.source === 'manual' && b.batchNo !== 'RETURN' && String(b.date || '') <= end), (b) => num(b.qty) * num(b.unitCost));
    const capital = capitalOpening + capitalIntroduced, totalEquity = capital + retained - distributions - drawings + hCum.equity;
    const totalAssets = cashTotal + receivables + supplierReceivables + inventory + inTransit + empAdvances + prepaidExpenses + fixedNet + vatRecoverable + hCum.assets, totalLiabilities = payables + vatPayable + customerAdvances + accruedExpenses + hCum.liabilities;
    const check = r2(totalAssets - totalLiabilities - totalEquity);   // must be 0: anything else means an entry is missing or wrong somewhere
    const balance = { month, asAt: end.slice(0, 7), cash, cashTotal, receivables, supplierReceivables, inventory, inTransit, empAdvances, prepaidExpenses, fixedCost, accumulatedDepreciation: accDep, fixedNet, totalAssets,
      payables, vatPayable, vatRecoverable, customerAdvances, accruedExpenses, totalLiabilities, capitalOpening, capitalIntroduced, capital, retained, distributions, drawings, otherAssets: hCum.assets, otherLiabilities: hCum.liabilities, otherEquity: hCum.equity, totalEquity, totalLiabilitiesEquity: totalLiabilities + totalEquity, check, balanced: Math.abs(check) < 1 };
    const rr = (o) => JSON.parse(JSON.stringify(o, (k, v) => typeof v === 'number' ? Math.round(v * 100) / 100 : v));
    return { income: rr(income), balance: rr(balance), company: { nameEn: company.nameEn, nameBn: company.nameBn, address: company.address, addressBn: company.addressBn, code: company.code } };
  }
  /** Income Statement + Balance Sheet for one company as at the end of `month`. EVERY figure is read from the ledger (js/journal.js figures());
      nothing is calculated from the records, so the statements, the trial balance and the ledger can never disagree. Only labels (bill names, the list of
      cash / bKash / bank pockets, so an empty pocket still shows) come from the records. */
  function buildAccountReports(d, cid, month) {
    const J = global.DealerJournal, company = findCompany(d, cid), r2 = (v) => Math.round((Number(v) || 0) * 100) / 100;
    const f = J.figures((d.journal || []).filter((e) => e.companyId === cid), month, (d.ledgerHeads || []).filter((h) => h.companyId === cid));
    const byMethod = new Map(f.balance.cash.map((x) => [x.method, x.balance]));
    const pockets = cashPockets(d, cid); f.balance.cash.forEach((x) => { if (!pockets.includes(x.method)) pockets.push(x.method); });
    const cash = pockets.map((method) => ({ method, balance: r2(byMethod.get(method)) }));
    const income = f.income, balance = Object.assign({}, f.balance, { cash });
    income.utilityLines = income.utilityLines.map((l) => { const r = (d.utilityCosts || []).find((x) => x.id === l.id && x.companyId === cid); return { name: r ? r.name : '', nameBn: r ? (r.nameBn || r.name) : '', amount: l.amount }; });
    return { income, balance, company: { nameEn: company.nameEn, nameBn: company.nameBn, address: company.address, addressBn: company.addressBn, code: company.code } };
  }
  /** Makes sure the ledger exists and is on the current posting rules before a statement is read (only does work the first time, or after a rule upgrade). */
  function ensureLedger(cid) {
    const m = (db.journalMeta || []).find((x) => x.companyId === cid);
    if (m && m.version === global.DealerJournal.VERSION) return;
    try { const d = clone(db), st = syncJournal(d, cid); if (st && st.posted) { persist(d); db = d; } } catch (e) { if (!(e && e.ledgerBlocked)) throw e; }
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

  /** Posts / refreshes the double-entry journal of one company from its records (see js/journal.js). */
  function syncJournal(d, cid, opt) {
    if (!global.DealerJournal || !cid || !findCompany(d, cid)) return null;
    return global.DealerJournal.sync(d, cid, reportRules(d, cid), { uid, now: new Date().toISOString(), today: localDate(), userId: sessionUserId() || '', adjust: !!(opt && opt.adjust) });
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
    customers: ['id', 'companyId', 'shopEn', 'shopBn', 'contact', 'phone', 'area', 'areaBn', 'salesmanId', 'openingDue', 'due', 'routeDueDate', 'createdAt', 'walkIn'],
    orders: ['id', 'companyId', 'number', 'date', 'customerId', 'salesmanId', 'deliveryManId', 'status', 'items', 'total', 'subtotal', 'discount', 'discountMode', 'vat', 'vatMode', 'netBill', 'paid', 'goodReturnValue', 'wastageValue', 'undeliveredValue', 'note', 'direct', 'adjustments', 'assignedAt', 'assignedDate', 'reconciledAt', 'reconciledBy', 'createdAt', 'discountRate', 'vatRate', 'editedAt', 'editedBy', 'editCount', 'cancelledAt', 'cancelledBy', 'cancelReason', 'deliverOn', 'splitFrom', 'splitTo', 'plannedAt', 'dispatchedAt', 'dispatchedBy'],
    payments: ['id', 'companyId', 'orderId', 'customerId', 'method', 'amount', 'date', 'collectedBy', 'recordedBy', 'settlementId', 'refund', 'note'],
    settlements: ['id', 'companyId', 'number', 'deliveryManId', 'date', 'createdAt', 'createdBy', 'note', 'orders', 'adjustments', 'shops', 'totals', 'editedAt', 'editedBy', 'editCount', 'history'],
    suppliers: ['id','companyId','nameEn','nameBn','contact','phone','address','addressBn','openingDue','createdAt'],
    purchases: ['id','companyId','number','invoiceNo','orderId','supplierId','productId','qty','unitCost','vat','total','paid','due','date','note','createdBy','batchId','batchNo','items'],
    purchaseOrders: ['id','companyId','number','supplierId','date','status','items','note','receivedPurchaseId','receivedDate','createdBy','createdAt'],
    supplierPayments: ['id','companyId','supplierId','purchaseId','method','amount','date','chequeNo','chequeDate','reference','note','createdBy'],
    employees: ['id','companyId','name','nameBn','phone','designation','role','joiningDate','baseSalary','paymentMethod','active','createdAt'],
    salaryAdvances: ['id','companyId','employeeId','date','amount','method','note','createdBy'],
    salaryPayouts: ['id','companyId','employeeId','month','date','baseSalary','advanceDeduction','customDeductions','netPayable','method','note','createdBy'],
    utilityTemplates: ['id','companyId','name','nameBn','description','type','startMonth','amount','method','active','createdAt'],
    utilityCosts: ['id','companyId','templateId','name','nameBn','month','date','amount','method','status','paidDate','note','kind','createdAt'],
    fixedAssets: ['id','companyId','name','nameBn','purchaseCost','purchaseDate','monthlyAmount','ratePercent','rateMode','active','payMode','payMethod','createdAt'],
    depreciationEntries: ['id','companyId','assetId','month','date','amount','note','generated','createdAt'],
    accountClosures: ['id','companyId','month','closedAt','closedBy'],
    paymentAccounts: ['id','companyId','method','name','number','active','createdAt'],
    accountTransfers: ['id','companyId','fromMethod','toMethod','amount','date','note','createdBy'],
    partners: ['id','companyId','name','nameBn','phone','share','active','createdAt'],
    partnerDistributions: ['id','companyId','runId','partnerId','month','amount','method','date','note','createdBy'],
    ownerWithdrawals: ['id','companyId','method','amount','date','note','createdBy'],
    ownerCapital: ['id','companyId','method','amount','date','note','createdBy'],
    vatPayments: ['id','companyId','method','amount','date','note','createdBy'],
    badDebts: ['id','companyId','customerId','amount','date','note','createdBy'],
    supplierRefunds: ['id','companyId','supplierId','method','amount','date','chequeNo','chequeDate','reference','note','createdBy'],
    ledgerHeads: ['id','companyId','code','nameEn','nameBn','group','active','createdAt','createdBy'],
    vouchers: ['id','companyId','number','type','date','method','narration','lines','total','status','createdAt','createdBy','voidedAt','voidedBy','voidReason'],
    journal: ['id','companyId','seq','ref','date','kind','of','memo','lines','party','postedAt','postedBy','rev','reverses','reason','adjustment','unbalanced','restated','legacy','changedAt'],
    stockAdjustments: ['id','companyId','kind','batchId','batchNo','productId','qty','unitCost','amount','vat','date','cause','note','supplierId','purchaseId','createdBy','createdAt'],
    /* kept outside TENANT_TABLES: an OLD backup has no such list, and then the company's own rows must stay */
    accountOpening: ['id','companyId','month','cash','cashFrom','updatedAt','updatedBy'],
    accountReports: ['id','companyId','month','firstProcessedAt','processedAt','processCount','lastBy','lastByName','lastByRole','income','balance','company','log']
  };
  /** Whitelists keys and coerces each value to a safe primitive. */
  const NUMERIC = ['share', 'price', 'stock', 'reorderLevel', 'due', 'total', 'amount', 'qty', 'unitCost', 'paid', 'openingDue', 'baseSalary', 'advanceDeduction', 'netPayable', 'amount', 'purchaseCost', 'monthlyAmount', 'ratePercent', 'remaining', 'editCount', 'discountRate', 'vatRate', 'subtotal', 'discount', 'vat', 'netBill', 'goodReturnValue', 'wastageValue', 'undeliveredValue', 'seq', 'rev', 'unbalanced'];
  function pick(row, keys) {
    const out = {};
    keys.forEach((k) => {
      const v = row[k];
      if (k === 'lines') { out[k] = (Array.isArray(v) ? v : []).map((l) => ({ a: text(l && l.a, 40), s: text(l && l.s, 80), dr: Number(l && l.dr) || 0, cr: Number(l && l.cr) || 0 })); return; }   // journal lines
      if (k === 'party') { out[k] = v && typeof v === 'object' ? { type: text(v.type, 20), id: text(v.id, 80) } : null; return; }
      if (k === 'items' || k === 'paymentMethods' || k === 'customDeductions' || k === 'priceHistory') out[k] = clone(v || []);
      else if (k === 'orders' || k === 'adjustments' || k === 'shops' || k === 'history') out[k] = clone(Array.isArray(v) ? v : []); // settlement detail rows
      else if (k === 'totals') out[k] = v && typeof v === 'object' ? clone(v) : {};
      else if (k === 'cash' || k === 'cashFrom' || k === 'income' || k === 'balance' || k === 'company') out[k] = v && typeof v === 'object' && !Array.isArray(v) ? clone(v) : {};   // accounts: opening balances and processed report snapshots
      else if (k === 'log') out[k] = clone(Array.isArray(v) ? v : []);
      else if (NUMERIC.includes(k)) out[k] = v;
      else if (k === 'active' || k === 'generated' || k === 'direct' || k === 'refund' || k === 'walkIn' || k === 'restated' || k === 'legacy' || k === 'adjustment') out[k] = v === true;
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
    const suppliers = idSet('suppliers');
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
      if (!(isAmount(p.amount) || (p.refund === true && typeof p.amount === 'number' && Number.isFinite(p.amount) && p.amount < 0)) || !isMethod(p.method, tables.paymentAccounts) || !customers.has(p.customerId) || !users.has(p.collectedBy)) bad('imp_records');
      if (p.orderId !== null && !orders.has(p.orderId)) bad('imp_records');
      if (!/^\d{4}-\d{2}-\d{2}$/.test(p.date || '')) bad('imp_records');
      p.note = text(p.note, 300);
    });
    /* the owner's own account heads and the vouchers posted to them */
    const headIds = new Set(tables.ledgerHeads.map((h) => h.id)), HG = global.DealerJournal ? global.DealerJournal.HEAD_GROUPS : [];
    tables.ledgerHeads.forEach((h) => {
      if (!/^[A-Za-z0-9_]{3,80}$/.test(h.id || '') || !text(h.nameEn, 100) || !HG.includes(h.group) || !/^\d{4}$/.test(h.code || '')) bad('imp_records');
      h.nameEn = text(h.nameEn, 100); h.nameBn = text(h.nameBn, 100) || h.nameEn; h.active = h.active !== false;
    });
    if (headIds.size !== tables.ledgerHeads.length) bad('imp_records');
    tables.vouchers.forEach((v) => {
      const lines = Array.isArray(v.lines) ? v.lines : [], dr = lines.reduce((n, l) => n + l.dr, 0), cr = lines.reduce((n, l) => n + l.cr, 0);
      if (!['payment', 'receipt', 'journal'].includes(v.type) || !['posted', 'void'].includes(v.status) || !text(v.number, 20) || !/^\d{4}-\d{2}-\d{2}$/.test(v.date || '') || !isAmount(v.total) || v.total <= 0 || lines.length < 2 || Math.abs(dr - cr) > 0.01) bad('imp_records');
      if (lines.some((l) => !(headIds.has(l.a) || l.a === 'CASH') || !isAmount(l.dr) || !isAmount(l.cr) || (l.dr > 0) === (l.cr > 0) || (l.a === 'CASH' && !isMethod(l.s, tables.paymentAccounts)))) bad('imp_records');
      v.narration = text(v.narration, 300); v.voidReason = text(v.voidReason, 300);
    });
    const JA = global.DealerJournal ? global.DealerJournal.ACCOUNTS : {};
    tables.journal.forEach((e) => {   // a restored ledger must still be a valid, balanced ledger
      const dr = e.lines.reduce((n, l) => n + l.dr, 0), cr = e.lines.reduce((n, l) => n + l.cr, 0);
      if (!e.ref || !/^\d{4}-\d{2}-\d{2}$/.test(e.date || '') || !isAmount(e.seq) || !e.lines.length || e.lines.some((l) => !(JA[l.a] || headIds.has(l.a)) || !isAmount(l.dr) || !isAmount(l.cr)) || (!e.unbalanced && Math.abs(dr - cr) > 0.01)) bad('imp_records');
    });
    tables.suppliers.forEach(s => {
      s.phone=normalizePhone(s.phone);
      if(!s.nameEn || (s.phone && !isValidPhone(s.phone)) || !isAmount(s.openingDue || 0)) bad('imp_records');
    });
    tables.purchases.forEach(p => {
      const multi = Array.isArray(p.items) && p.items.length;
      const lines = multi ? p.items : [{ productId: p.productId, qty: p.qty, unitCost: p.unitCost }];
      if(!suppliers.has(p.supplierId)||lines.some(l=>!l||!products.has(l.productId)||!isAmount(l.qty)||l.qty<=0||!isAmount(l.unitCost))||
        !isAmount(p.total)||!isAmount(p.paid)||!isAmount(p.due)||
        Math.abs(p.total-p.paid-p.due)>0.01||!/^\d{4}-\d{2}-\d{2}$/.test(p.date||'')) bad('imp_records');
      if(multi) p.items = lines.map(l=>({ productId:l.productId, qty:l.qty, unitCost:l.unitCost, batchId:text(l.batchId,80), batchNo:text(l.batchNo,40) }));
      else p.items = [];
      p.invoiceNo = text(p.invoiceNo, 60); p.orderId = p.orderId || null;
      p.vat = isAmount(p.vat) ? p.vat : 0; if (p.vat > p.total + 0.005) bad('imp_records');
    });
    tables.purchaseOrders.forEach(o => {
      if(!suppliers.has(o.supplierId)||!['open','received','cancelled'].includes(o.status)||!/^\d{4}-\d{2}-\d{2}$/.test(o.date||'')||!Array.isArray(o.items)||!o.items.length) bad('imp_records');
      o.items = o.items.map(l=>{ if(!l||!products.has(l.productId)||!isAmount(l.qty)||l.qty<=0) bad('imp_records'); return { productId:l.productId, qty:l.qty, stock:isAmount(l.stock)?l.stock:0 }; });
      o.receivedPurchaseId = o.receivedPurchaseId || null; o.receivedDate = o.receivedDate || '';
    });
    tables.supplierPayments.forEach(p => {
      if(!suppliers.has(p.supplierId)||!isAmount(p.amount)||p.amount<=0||
        !isMethod(p.method, tables.paymentAccounts)||!/^\d{4}-\d{2}-\d{2}$/.test(p.date||'')) bad('imp_records');
      if(p.purchaseId!==null && !tables.purchases.some(x=>x.id===p.purchaseId)) bad('imp_records');
      if(p.method==='cheque' && (!p.chequeNo||!p.chequeDate)) bad('imp_records');
    });
    tables.supplierRefunds.forEach(p => {
      if(!suppliers.has(p.supplierId)||!isAmount(p.amount)||p.amount<=0||!isMethod(p.method, tables.paymentAccounts)||!/^\d{4}-\d{2}-\d{2}$/.test(p.date||'')) bad('imp_records');
    });
    /* payroll: a restored file must not bring in pay rows that point to nobody, use an unknown account or do not add up */
    const emps = idSet('employees'), dateOk = (v) => /^\d{4}-\d{2}-\d{2}$/.test(v || '');
    tables.employees.forEach((x) => { if (!text(x.name, 100) || !isAmount(x.baseSalary) || !isMethod(x.paymentMethod, tables.paymentAccounts)) bad('imp_records'); });
    tables.salaryAdvances.forEach((x) => { if (!emps.has(x.employeeId) || !isAmount(x.amount) || x.amount <= 0 || !dateOk(x.date) || !isMethod(x.method, tables.paymentAccounts)) bad('imp_records'); x.note = text(x.note, 500); });
    const paidMonths = new Set();
    tables.salaryPayouts.forEach((x) => {
      const key = x.employeeId + '|' + x.month;
      x.customDeductions = (Array.isArray(x.customDeductions) ? x.customDeductions : []).filter((c) => c && typeof c === 'object').map((c) => ({ reason: text(c.reason, 120), amount: c.amount }));
      if (!emps.has(x.employeeId) || !/^\d{4}-\d{2}$/.test(x.month || '') || paidMonths.has(key) || (x.date && !dateOk(x.date)) || !isMethod(x.method, tables.paymentAccounts)
        || ![x.baseSalary, x.advanceDeduction, x.netPayable].every(isAmount) || x.customDeductions.some((c) => !isAmount(c.amount))
        || Math.abs(x.baseSalary - x.advanceDeduction - x.customDeductions.reduce((n, c) => n + c.amount, 0) - x.netPayable) > 0.01) bad('imp_records');
      paidMonths.add(key); x.note = text(x.note, 500);
    });
    tables.paymentAccounts.forEach((a) => { if (!ACCOUNT_TYPES.includes(a.method) || !text(a.name, 80)) bad('imp_records'); a.active = a.active !== false; a.number = text(a.number, 40); });
    tables.partners.forEach((x) => { if (!text(x.name, 100) || !isAmount(x.share) || x.share > 100) bad('imp_records'); x.active = x.active !== false; });
    tables.accountTransfers.forEach((x) => { if (!isMethod(x.fromMethod, tables.paymentAccounts) || !isMethod(x.toMethod, tables.paymentAccounts) || x.fromMethod === x.toMethod || !isAmount(x.amount) || x.amount <= 0 || !dateOk(x.date)) bad('imp_records'); });
    tables.vatPayments.forEach((x) => { if (!isMethod(x.method, tables.paymentAccounts) || !isAmount(x.amount) || x.amount <= 0 || !dateOk(x.date)) bad('imp_records'); });
    tables.badDebts.forEach((x) => { if (!isAmount(x.amount) || x.amount <= 0 || !dateOk(x.date)) bad('imp_records'); });
    tables.ownerCapital.forEach((x) => { if (!isMethod(x.method, tables.paymentAccounts) || !isAmount(x.amount) || x.amount <= 0 || !dateOk(x.date)) bad('imp_records'); });
    tables.ownerWithdrawals.forEach((x) => { if (!isMethod(x.method, tables.paymentAccounts) || !isAmount(x.amount) || x.amount <= 0 || !dateOk(x.date)) bad('imp_records'); });
    tables.partnerDistributions.forEach((x) => { if (!tables.partners.some((q) => q.id === x.partnerId) || !isAmount(x.amount) || x.amount <= 0 || !isMethod(x.method, tables.paymentAccounts) || !dateOk(x.date)) bad('imp_records'); });
    const batchIds = idSet('batches');
    tables.stockAdjustments.forEach((a) => {
      if (!['wastage', 'return'].includes(a.kind) || !batchIds.has(a.batchId) || !products.has(a.productId) || !isAmount(a.qty) || a.qty <= 0 || !isAmount(a.unitCost) || !isAmount(a.amount) || !isAmount(a.vat || 0) || !/^\d{4}-\d{2}-\d{2}$/.test(a.date || '')) bad('imp_records');
      if (a.kind === 'return' && (!suppliers.has(a.supplierId))) bad('imp_records');
      a.vat = a.kind === 'return' ? (Number(a.vat) || 0) : 0;
      a.cause = a.kind === 'wastage' && WASTAGE_CAUSES.includes(a.cause) ? a.cause : '';
    });
    /* Accounts data: bills, assets, depreciation, closed months, opening balances and processed reports must hold real figures and point to real rows. */
    const monthOk = (v) => /^\d{4}-\d{2}$/.test(v || ''), assets = idSet('fixedAssets');
    tables.utilityTemplates.forEach((x) => { if (!text(x.name, 100) || !isAmount(x.amount) || !isMethod(x.method, tables.paymentAccounts) || (x.startMonth && !monthOk(x.startMonth))) bad('imp_records'); });
    tables.utilityCosts.forEach((x) => { if (!text(x.name, 100) || !isAmount(x.amount) || !monthOk(x.month) || (x.date && !dateOk(x.date)) || (x.paidDate && !dateOk(x.paidDate)) || (x.status !== 'unpaid' && !isMethod(x.method, tables.paymentAccounts))) bad('imp_records'); });
    tables.fixedAssets.forEach((x) => { if (!text(x.name, 100) || !isAmount(x.purchaseCost) || !dateOk(x.purchaseDate) || (x.payMode === 'account' && !isMethod(x.payMethod, tables.paymentAccounts))) bad('imp_records'); });
    tables.depreciationEntries.forEach((x) => { if (!assets.has(x.assetId) || !isAmount(x.amount) || !monthOk(x.month) || (x.date && !dateOk(x.date))) bad('imp_records'); });
    tables.accountClosures.forEach((x) => { if (!monthOk(x.month)) bad('imp_records'); });
    ['accountOpening', 'accountReports'].forEach((t) => {
      tables[t] = null;   // null = this backup has no such list (made before it was included): the company keeps what it has now
      if (payload[t] === undefined) return;
      if (!Array.isArray(payload[t]) || payload[t].some((r) => !r || typeof r !== 'object')) bad('imp_structure');
      const foreign = new Set((data[t] || []).filter((r) => r.companyId !== company.id).map((r) => r.id)), seen = new Set();
      tables[t] = payload[t].map((row) => {
        if (row.companyId !== company.id) bad('imp_tenant');
        const r = pick(row, FIELDS[t]);
        if (!/^[A-Za-z0-9_]{1,80}$/.test(r.id || '') || seen.has(r.id) || foreign.has(r.id)) bad('imp_ids');
        seen.add(r.id); return r;
      });
    });
    tables.accountOpening && tables.accountOpening.forEach((x) => {
      const plain = (o) => o && typeof o === 'object' && !Array.isArray(o);
      if (!monthOk(x.month) || !plain(x.cash)) bad('imp_records');
      const cash = {}; Object.keys(x.cash).forEach((k) => { if (!isMethod(k, tables.paymentAccounts) || typeof x.cash[k] !== 'number' || !Number.isFinite(x.cash[k])) bad('imp_records'); cash[k] = x.cash[k]; });
      const from = {}; if (x.cashFrom !== undefined && x.cashFrom !== null) { if (!plain(x.cashFrom)) bad('imp_records'); Object.keys(x.cashFrom).forEach((k) => { if (!monthOk(x.cashFrom[k])) bad('imp_records'); from[k] = x.cashFrom[k]; }); }
      x.cash = cash; x.cashFrom = from;
    });
    tables.accountReports && tables.accountReports.forEach((x) => {
      const plain = (o) => o && typeof o === 'object' && !Array.isArray(o);
      if (!monthOk(x.month) || !plain(x.income) || !plain(x.balance) || !Number.isFinite(Number(x.processCount))) bad('imp_records');
      x.processCount = Number(x.processCount); x.income = JSON.parse(JSON.stringify(x.income)); x.balance = JSON.parse(JSON.stringify(x.balance)); x.company = plain(x.company) ? JSON.parse(JSON.stringify(x.company)) : {}; x.log = (Array.isArray(x.log) ? x.log : []).filter(plain).slice(0, 20);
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
      const empty = { users: [], products: [], batches: [], customers: [], orders: [], payments: [], suppliers: [], purchases: [], purchaseOrders: [], supplierPayments: [], employees: [], salaryAdvances: [], salaryPayouts: [], utilityTemplates: [], utilityCosts: [], fixedAssets: [], depreciationEntries: [], accountClosures: [], settlements: [], stockAdjustments: [], supplierRefunds: [], paymentAccounts: [], accountTransfers: [], partners: [], partnerDistributions: [], ownerWithdrawals: [], ownerCapital: [], vatPayments: [], badDebts: [] };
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
      return clone({ users: users.map(publicUser), products, batches: ['owner', 'operator'].includes(u.role) ? mine('batches') : [], customers, orders, payments, suppliers, purchases, purchaseOrders: ['owner', 'operator'].includes(u.role) ? mine('purchaseOrders') : [], supplierPayments, employees: can('employee.manage') ? mine('employees') : [], salaryAdvances: can('employee.manage') ? mine('salaryAdvances') : [], salaryPayouts: can('employee.manage') ? mine('salaryPayouts') : [], utilityTemplates: mine('utilityTemplates'), utilityCosts: mine('utilityCosts'), fixedAssets: mine('fixedAssets'), depreciationEntries: mine('depreciationEntries'), accountClosures: mine('accountClosures'), settlements: ['owner', 'operator'].includes(u.role) ? mine('settlements') : [], stockAdjustments: ['owner', 'operator'].includes(u.role) ? mine('stockAdjustments') : [], supplierRefunds: mine('supplierRefunds'), paymentAccounts: mine('paymentAccounts'), accountTransfers: u.role === 'owner' ? mine('accountTransfers') : [], partners: u.role === 'owner' ? mine('partners') : [], partnerDistributions: u.role === 'owner' ? mine('partnerDistributions') : [], ownerWithdrawals: u.role === 'owner' ? mine('ownerWithdrawals') : [], ownerCapital: u.role === 'owner' ? mine('ownerCapital') : [], vatPayments: u.role === 'owner' ? mine('vatPayments') : [], badDebts: u.role === 'owner' ? mine('badDebts') : [] });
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
        TENANT_TABLES.forEach((t) => { d[t] = d[t].filter((r) => r.companyId !== id); }); d.accountReports = (d.accountReports || []).filter((r) => r.companyId !== id); d.accountOpening = (d.accountOpening || []).filter((r) => r.companyId !== id); d.journal = (d.journal || []).filter((e) => e.companyId !== id); d.journalMeta = (d.journalMeta || []).filter((m) => m.companyId !== id);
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
      TENANT_TABLES.forEach((t) => { payload[t] = db[t].filter((r) => r.companyId === id).map((r) => pick(r, FIELDS[t])); });   // includes the ledger (journal), which is data and cannot be rebuilt
      ['accountOpening', 'accountReports'].forEach((t) => { payload[t] = (db[t] || []).filter((r) => r.companyId === id).map((r) => pick(r, FIELDS[t])); });   // opening balances and processed reports are data too
      const jm = (db.journalMeta || []).find((m) => m.companyId === id); payload.journalMeta = jm ? { firstBuiltAt: text(jm.firstBuiltAt, 40), version: Number(jm.version) || 1 } : null;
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
        ['accountOpening', 'accountReports'].forEach((t) => { if (tables[t]) d[t] = (d[t] || []).filter((r) => r.companyId !== company.id).concat(tables[t]); });   // an old backup without these lists leaves the company's own rows alone
        // The ledger comes back exactly as it was backed up. A backup made before the ledger existed has none, so it starts now.
        // Anything that differs from the restored records is posted as reversing + new entries dated today; closed months stay untouched.
        d.journalMeta = (d.journalMeta || []).filter((m) => m.companyId !== company.id);
        if (tables.journal.length) { const jm = payload.journalMeta || {}; d.journalMeta.push({ companyId: company.id, firstBuiltAt: text(jm.firstBuiltAt, 40) || new Date().toISOString(), version: Number(jm.version) || 1, ledger: true }); }
        syncJournal(d, company.id, { adjust: true });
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
        if (Number(x.openingDue || 0)) rows.push({ id:'opening_'+x.id, date:x.createdAt ? x.createdAt.slice(0,10) : localDate(), type:'opening', description:'Opening balance', ref:'', method:'', debit:Number(x.openingDue), credit:0 });
      });
      db.purchases.filter(x => x.companyId === u.companyId && x.supplierId === supplierId).forEach(x => rows.push({ id:x.id, date:x.date, type:'purchase', description:'Purchase '+x.number+(x.invoiceNo?' · Inv '+x.invoiceNo:''), ref:x.number+(x.invoiceNo?' · '+x.invoiceNo:''), method:'', debit:Number(x.total), credit:0 }));
      db.supplierPayments.filter(x => x.companyId === u.companyId && x.supplierId === supplierId).forEach(x => rows.push({ id:x.id, date:x.date, type:'payment', description:'Payment · '+x.method+(x.chequeNo?' · '+x.chequeNo:''), ref:x.chequeNo||'', method:x.method||'', debit:0, credit:Number(x.amount) }));
      db.stockAdjustments.filter(x => x.companyId === u.companyId && x.kind === 'return' && x.supplierId === supplierId).forEach(x => rows.push({ id:x.id, date:x.date, type:'return', description:'Return to supplier · '+x.batchNo+' × '+x.qty, ref:x.batchNo+' × '+x.qty, method:'', debit:0, credit:Math.round((Number(x.amount)+(Number(x.vat)||0))*100)/100 }));
      db.supplierRefunds.filter(x => x.companyId === u.companyId && x.supplierId === supplierId).forEach(x => rows.push({ id:x.id, date:x.date, type:'refund', description:'Refund received · '+x.method+(x.chequeNo?' · '+x.chequeNo:''), ref:x.chequeNo||'', method:x.method||'', debit:Number(x.amount), credit:0 }));
      const rank={opening:0,purchase:1,payment:2,return:3,refund:4};
      rows.sort((a,b)=>a.date.localeCompare(b.date) || rank[a.type]-rank[b.type] || a.id.localeCompare(b.id));
      let balance=0; return rows.map(r => { balance += r.debit-r.credit; return Object.assign({},r,{balance}); });
    },
    saveSupplier(input) {
      authorize('suppliers.manage');
      const u=currentUserRaw(); if(!u || !u.companyId) throw new StoreError('forbidden');
      input=input||{};
      return transaction(d => {
        const nameEn=text(input.nameEn,120), nameBn=text(input.nameBn,120), phone=normalizePhone(input.phone);
        const errors={}; if(!nameEn) errors.nameEn='err_required';
        if(phone && !isValidPhone(phone)) errors.phone='err_phone';
        const openingDue=Math.round(Number(input.openingDue===''||input.openingDue==null?0:input.openingDue)*100)/100; if(!Number.isFinite(openingDue)||openingDue<0) errors.openingDue='err_required';
        let row=input.id ? d.suppliers.find(x=>x.id===input.id && x.companyId===u.companyId) : null;
        if(input.id && !row) throw new StoreError('not_found');
        if(row && u.role!=='owner' && Number.isFinite(openingDue) && openingDue!==(Number(row.openingDue)||0)) throw new StoreError('forbidden');   // same rule as shops: only the owner changes an opening balance
        // Lowering the opening balance below what was already paid / returned would leave a hidden credit.
        else if(row && !errors.openingDue && openingDue<(Number(row.openingDue)||0) && supplierBalanceOf(d,u.companyId,row.id)+(openingDue-(Number(row.openingDue)||0))<-0.005) errors.openingDue='err_sup_opening_below_paid';
        if(Object.keys(errors).length) throw new StoreError('validation',errors);
        // A new supplier's opening due is posted to the ledger today: not while this month is closed.
        if(!row && openingDue>0) assertOpenMonth(d,u.companyId,localDate());
        const values={nameEn,nameBn:nameBn||nameEn,contact:text(input.contact,100),phone,address:text(input.address,250),addressBn:text(input.addressBn,250),openingDue};
        if(row) Object.assign(row,values); else { row=Object.assign({id:uid('sup'),companyId:u.companyId,createdAt:new Date().toISOString()},values); d.suppliers.push(row); }
        return row;
      });
    },
    purchaseOrders() { authorize('purchases.manage'); return clone(db.purchaseOrders.filter(x => x.companyId === currentUserRaw()?.companyId)); },
    purchaseLines,
    /** Purchase order: what we ask a supplier for. No stock, money or ledger effect until it is received. Remembers the stock at the time of ordering. */
    createPurchaseOrder(input) {
      authorize('purchases.manage');
      const u=currentUserRaw(); if(!u || !u.companyId) throw new StoreError('forbidden');
      input=input||{};
      return transaction(d => {
        const supplier=d.suppliers.find(x=>x.id===input.supplierId && x.companyId===u.companyId);
        const errors={}; if(!supplier) errors.supplierId='err_required';
        const lines=[], seen=new Set();
        (Array.isArray(input.items)?input.items:[]).forEach(it=>{
          it=it||{}; const product=d.products.find(x=>x.id===it.productId && x.companyId===u.companyId), qty=r3(Number(it.qty));   // a quantity that rounds to zero is refused
          if(!product||!Number.isFinite(qty)||qty<=0||seen.has(product.id)){ errors.items='err_purchase_items'; return; }
          seen.add(product.id); lines.push({ productId:product.id, qty, stock:r3(product.stock) });
        });
        if(!lines.length) errors.items='err_purchase_items';
        const dv=input.date==null?'':String(input.date), date=dv===''?localDate():dv;   // empty = today; a broken date is refused
        if(!/^\d{4}-\d{2}-\d{2}$/.test(date)) errors.date='err_required'; else if(date>localDate()) errors.date='err_date_future';
        if(Object.keys(errors).length) throw new StoreError('validation',errors);
        let stamp=Date.now(), number='PO-'+String(stamp).slice(-8);   // last 8 clock digits repeat: make sure the number is free
        while(d.purchaseOrders.some(x=>x.companyId===u.companyId&&x.number===number)){ stamp+=1; number='PO-'+String(stamp).slice(-8); }
        const row={id:uid('po'),companyId:u.companyId,number,supplierId:supplier.id,date,status:'open',items:lines,note:text(input.note,500),receivedPurchaseId:null,receivedDate:'',createdBy:u.id,createdAt:new Date().toISOString()};
        d.purchaseOrders.push(row); return row;
      });
    },
    cancelPurchaseOrder(id) {
      authorize('purchases.manage');
      const u=currentUserRaw(); if(!u || !u.companyId) throw new StoreError('forbidden');
      return transaction(d => {
        const o=d.purchaseOrders.find(x=>x.id===id && x.companyId===u.companyId);
        if(!o) throw new StoreError('not_found');
        if(o.status!=='open') throw new StoreError('po_not_open');
        o.status='cancelled'; return o;
      });
    },
    /** Purchase received: goods bought from a supplier against a supplier invoice. Many items at once; every item becomes its own stock batch at its own unit cost.
        With input.orderId it receives that open purchase order (owner only) and closes it. */
    createPurchase(input) {
      authorize('purchases.manage');
      const u=currentUserRaw(); if(!u || !u.companyId) throw new StoreError('forbidden');
      input=input||{};
      return transaction(d => {
        let order=null;
        if(input.orderId){
          authorize('purchases.receive');
          order=d.purchaseOrders.find(x=>x.id===input.orderId && x.companyId===u.companyId);
          if(!order) throw new StoreError('not_found');
          if(order.status!=='open') throw new StoreError('po_not_open');
        }
        const supplier=d.suppliers.find(x=>x.id===(order?order.supplierId:input.supplierId) && x.companyId===u.companyId);
        const errors={}; if(!supplier) errors.supplierId='err_required';
        const invoiceNo=text(input.invoiceNo,60);
        if(!invoiceNo) errors.invoiceNo='err_required';
        else if(supplier && d.purchases.some(x=>x.companyId===u.companyId && x.supplierId===supplier.id && String(x.invoiceNo||'').toLowerCase()===invoiceNo.toLowerCase())) errors.invoiceNo='err_invoice_dup';
        const lines=[], seen=new Set();
        (Array.isArray(input.items)?input.items:[]).forEach(it=>{
          it=it||{}; const product=d.products.find(x=>x.id===it.productId && x.companyId===u.companyId), qty=r3(Number(it.qty)), costBlank=it.unitCost==null||String(it.unitCost).trim()==='', unitCost=Math.round(Number(it.unitCost)*100)/100;   // quantity to 3 decimals, cost to the paisa
          if(!product||!Number.isFinite(qty)||qty<=0||costBlank||!Number.isFinite(unitCost)||unitCost<0||seen.has(product.id)){ errors.items='err_purchase_items'; return; }
          const expiry=it.expiry==null?'':String(it.expiry); if(expiry!==''&&!/^\d{4}-\d{2}-\d{2}$/.test(expiry)){ errors.items='err_purchase_items'; return; }
          seen.add(product.id); lines.push({ product, qty, unitCost, expiry });
        });
        if(!lines.length) errors.items='err_purchase_items';
        // Unit costs are WITHOUT reclaimable VAT; input VAT is entered separately and added to the invoice total. (VAT you cannot reclaim: put it in the unit cost and leave this at 0.)
        const goods=Math.round(lines.reduce((n,l)=>n+l.qty*l.unitCost,0)*100)/100, vat=input.vat==null||input.vat===''?0:Math.round(Number(input.vat)*100)/100;
        if(!Number.isFinite(vat)||vat<0||vat>goods+0.005) errors.vat='err_required';
        const total=Math.round((goods+vat)*100)/100, paid=Math.round(Number(input.paid==null||input.paid===''?0:input.paid)*100)/100;
        if((paid>0||input.method) && !isMethod(input.method,d.paymentAccounts.filter(a=>a.companyId===u.companyId))) errors.method='err_required'; else if((paid>0||input.method) && isRetired(d,u.companyId,input.method)) errors.method='err_account_retired';   // no silent "cash"; only this company's accounts
        if(paid>0 && input.method==='cheque' && (!text(input.chequeNo,80)||!/^\d{4}-\d{2}-\d{2}$/.test(text(input.chequeDate,10)))) { errors.chequeNo='err_required'; errors.chequeDate='err_required'; }
        if(!Number.isFinite(paid)||paid<0||paid>total+0.005) errors.paid='err_required';
        const today=localDate(), dv=input.date==null?'':String(input.date), date=dv===''?today:dv;   // empty = today; broken and future dates are refused
        if(!/^\d{4}-\d{2}-\d{2}$/.test(date)) errors.date='err_required'; else if(date>today) errors.date='err_date_future';
        if(Object.keys(errors).length) throw new StoreError('validation',errors);
        assertOpenMonth(d,u.companyId,date);
        const paidNow=Math.min(paid,total);
        let stamp=Date.now(), number='PUR-'+String(stamp).slice(-8);   // last 8 clock digits repeat: make sure the number is free
        while(d.purchases.some(x=>x.companyId===u.companyId&&x.number===number)){ stamp+=1; number='PUR-'+String(stamp).slice(-8); }
        const purchase={id:uid('pur'),companyId:u.companyId,number,invoiceNo,orderId:order?order.id:null,supplierId:supplier.id,productId:'',qty:0,unitCost:0,vat,total,paid:paidNow,due:Math.round((total-paidNow)*100)/100,date,note:text(input.note,500),createdBy:u.id,batchId:'',batchNo:'',items:[]};
        d.purchases.push(purchase);
        lines.forEach(l=>{
          const batch=newBatch(d,{companyId:u.companyId,productId:l.product.id,date,source:'purchase',purchaseId:purchase.id,qty:l.qty,unitCost:l.unitCost,expiry:l.expiry,note:'Invoice '+invoiceNo});
          purchase.items.push({productId:l.product.id,qty:l.qty,unitCost:l.unitCost,batchId:batch.id,batchNo:batch.batchNo});
          syncStock(d,u.companyId,l.product.id);
        });
        if(paidNow>0) d.supplierPayments.push({id:uid('sp'),companyId:u.companyId,supplierId:supplier.id,purchaseId:purchase.id,method:input.method,amount:paidNow,date,chequeNo:text(input.chequeNo,80),chequeDate:text(input.chequeDate,10),reference:text(input.reference,100),note:'Payment at purchase '+invoiceNo,createdBy:u.id});
        if(order){ order.status='received'; order.receivedPurchaseId=purchase.id; order.receivedDate=date; }
        return purchase;
      });
    },
    paySupplier(input) {
      authorize('purchases.manage');
      const u=currentUserRaw(); if(!u || !u.companyId) throw new StoreError('forbidden');
      input=input||{};
      return transaction(d => {
        const supplier=d.suppliers.find(x=>x.id===input.supplierId && x.companyId===u.companyId);
        const amount=paisa(input.amount);
        if(!supplier || !Number.isFinite(amount)) throw new StoreError('validation',{amount:'err_required'});
        const method=isMethod(input.method,d.paymentAccounts.filter(a=>a.companyId===u.companyId))?input.method:null; if(!method) throw new StoreError('validation',{method:'err_required'});
        if(isRetired(d,u.companyId,method)) throw new StoreError('validation',{method:'err_account_retired'});
        if(method==='cheque' && (!text(input.chequeNo,80)||!/^\d{4}-\d{2}-\d{2}$/.test(text(input.chequeDate,10)))) throw new StoreError('validation',{chequeNo:'err_required',chequeDate:'err_required'});
        const outstanding=supplierBalanceOf(d,u.companyId,supplier.id);   // same figure the ledger shows (opening + purchases - payments - returns + refunds)
        if(amount>outstanding+0.005) throw new StoreError('validation',{amount:'err_amount_exceeds_due'});
        const payDate=entryDate(d,u.companyId,input.date);
        let remaining=amount;
        d.purchases.filter(x=>x.companyId===u.companyId&&x.supplierId===supplier.id&&x.due>0).sort((a,b)=>a.date.localeCompare(b.date)).forEach(p=>{ if(remaining<=0)return; const take=Math.min(p.due,remaining); p.due=money2(p.due-take); p.paid=money2(p.paid+take); remaining=money2(remaining-take); });
        const payment={id:uid('sp'),companyId:u.companyId,supplierId:supplier.id,purchaseId:null,method,amount,date:payDate,chequeNo:text(input.chequeNo,80),chequeDate:text(input.chequeDate,10),reference:text(input.reference,100),note:text(input.note,300),createdBy:u.id};
        d.supplierPayments.push(payment); return payment;
      });
    },

    /** Current balance of every cash / bKash / bank pocket (owner). */
    pocketBalances() {
      authorize('accounts.manage');
      const u=currentUserRaw(); if(!u || !u.companyId) return [];
      ensureLedger(u.companyId);
      return clone(buildAccountReports(db,u.companyId,localDate().slice(0,7)).balance.cash);
    },
    /** Moves money between two of the dealer's own pockets (cash <-> bKash <-> bank ...). Total cash does not change. */
    transferMoney(input) {
      authorize('accounts.manage');
      const u=currentUserRaw(); if(!u || !u.companyId) throw new StoreError('forbidden');
      input=input||{};
      return transaction(d => {
        const cid=u.companyId, pockets=cashPockets(d,cid), amount=Math.round(Number(input.amount)*100)/100, errors={};
        const from=String(input.fromMethod||''), to=String(input.toMethod||'');
        if(!pockets.includes(from)) errors.fromMethod='err_required';
        if(!pockets.includes(to)) errors.toMethod='err_required'; else if(isRetired(d,cid,to)) errors.toMethod='err_account_retired';   // money may still be moved OUT of a retired account, never into it
        if(!errors.fromMethod && !errors.toMethod && from===to) errors.toMethod='err_transfer_same';
        if(!Number.isFinite(amount)||amount<=0) errors.amount='err_required';
        const dp=dateProblem(input.date), date=dp.date; if(dp.err) errors.date=dp.err;
        if(Object.keys(errors).length) throw new StoreError('validation',errors);
        assertOpenMonth(d,cid,date);
        const row={id:uid('tr'),companyId:cid,fromMethod:from,toMethod:to,amount,date,note:text(input.note,200),createdBy:u.id};
        d.accountTransfers.push(row); return row;
      });
    },
    /** Owner takes money out of the business for personal use. Not an expense: profit is unchanged, the account balance and owner's equity go down. */
    withdrawMoney(input) {
      authorize('accounts.manage');
      const u=currentUserRaw(); if(!u || !u.companyId) throw new StoreError('forbidden');
      input=input||{};
      return transaction(d => {
        const cid=u.companyId, amount=Math.round(Number(input.amount)*100)/100, method=String(input.method||''), errors={};
        { const mp=pocketProblem(d,cid,method); if(mp) errors.method=mp; }
        if(!Number.isFinite(amount)||amount<=0) errors.amount='err_required';
        const dp=dateProblem(input.date), date=dp.date; if(dp.err) errors.date=dp.err;
        if(Object.keys(errors).length) throw new StoreError('validation',errors);
        assertOpenMonth(d,cid,date);
        const row={id:uid('ow'),companyId:cid,method,amount,date,note:text(input.note,200),createdBy:u.id};
        d.ownerWithdrawals.push(row); return row;
      });
    },
    /** Owner puts his own money into the business (opposite of a withdrawal). Not income: it raises the account balance and owner's capital. */
    introduceCapital(input) {
      authorize('accounts.manage');
      const u=currentUserRaw(); if(!u || !u.companyId) throw new StoreError('forbidden');
      input=input||{};
      return transaction(d => {
        const cid=u.companyId, amount=Math.round(Number(input.amount)*100)/100, method=String(input.method||''), errors={};
        { const mp=pocketProblem(d,cid,method); if(mp) errors.method=mp; }
        if(!Number.isFinite(amount)||amount<=0) errors.amount='err_required';
        const dp=dateProblem(input.date), date=dp.date; if(dp.err) errors.date=dp.err;
        if(Object.keys(errors).length) throw new StoreError('validation',errors);
        assertOpenMonth(d,cid,date);
        const row={id:uid('oc'),companyId:cid,method,amount,date,note:text(input.note,200),createdBy:u.id};
        d.ownerCapital.push(row); return row;
      });
    },
    /** VAT paid to the government: cash goes out of an account and the VAT payable falls. Not an expense. */
    payVat(input) {
      authorize('accounts.manage');
      const u=currentUserRaw(); if(!u || !u.companyId) throw new StoreError('forbidden');
      input=input||{};
      return transaction(d => {
        const cid=u.companyId, amount=Math.round(Number(input.amount)*100)/100, method=String(input.method||''), errors={};
        { const mp=pocketProblem(d,cid,method); if(mp) errors.method=mp; }
        if(!Number.isFinite(amount)||amount<=0) errors.amount='err_required';
        const dp=dateProblem(input.date), date=dp.date; if(dp.err) errors.date=dp.err;
        if(Object.keys(errors).length) throw new StoreError('validation',errors);
        assertOpenMonth(d,cid,date);
        const row={id:uid('vp'),companyId:cid,method,amount,date,note:text(input.note,200),createdBy:u.id};
        d.vatPayments.push(row); return row;
      });
    },
    /** VAT return for a month: output VAT on sales, input VAT on purchases, net, payments, balance carried. Read from the ledger. */
    vatReturn(month) {
      authorize('accounts.manage');
      const u=currentUserRaw(); if(!u || !u.companyId) throw new StoreError('forbidden');
      if(!/^\d{4}-(0[1-9]|1[0-2])$/.test(month||'')) throw new StoreError('validation');
      ensureLedger(u.companyId);
      return clone(global.DealerJournal.vatReturn(db.journal.filter(e=>e.companyId===u.companyId),month));
    },
    /** Write off a customer's due as a lost debt: the due goes down, the amount is an expense (bad debt). No cash moves. */
    writeOffCustomerDue(customerId, input) {
      authorize('accounts.manage');
      const u=currentUserRaw(); if(!u || !u.companyId) throw new StoreError('forbidden');
      return transaction(d => {
        const c=d.customers.find(x=>x.id===customerId&&x.companyId===u.companyId), amount=Math.round(Number(input.amount)*100)/100;
        if(!c) throw new StoreError('not_found');
        if(!Number.isFinite(amount)||amount<=0||amount>(Number(c.due)||0)) throw new StoreError('validation',{amount:'err_amount_exceeds_due'});
        const today=localDate(), date=/^\d{4}-\d{2}-\d{2}$/.test(input.date||'')?input.date:today;
        if(date>today) throw new StoreError('validation',{date:'err_required'});
        assertOpenMonth(d,u.companyId,date);
        c.due=Math.max(0,Math.round(((Number(c.due)||0)-amount)*100)/100);
        const row={id:uid('bd'),companyId:u.companyId,customerId:c.id,amount,date,note:text(input.note,200),createdBy:u.id};
        d.badDebts.push(row); return row;
      });
    },
    /** Pay a utility bill that was recorded as "pay later": cash leaves the chosen account on the payment date. */
    payUtilityBill(id, input) {
      input = input || {};
      authorize('employee.manage');
      const u=currentUserRaw(); if(!u || !u.companyId) throw new StoreError('forbidden');
      return transaction(d => {
        const x=d.utilityCosts.find(r=>r.id===id&&r.companyId===u.companyId);
        if(!x) throw new StoreError('not_found');
        if(x.status!=='unpaid') throw new StoreError('validation');
        const errors={}, dp=dateProblem(input.date), method=String(input.method==null?'':input.method);   // empty date = today; a broken or future date is refused
        if(dp.err) errors.date=dp.err;
        const mp=payMethodProblem(d,u.companyId,method); if(mp) errors.method=mp;   // this company's own, switched-on account only
        if(Object.keys(errors).length) throw new StoreError('validation',errors);
        assertOpenMonth(d,u.companyId,dp.date);
        x.method=method; x.paidDate=dp.date; x.status='paid';
        return x;
      });
    },
    /** Cash book of one account: every movement in date order with a running balance, brought forward from before `from`. */
    cashBook(method, from, to) {
      authorize('accounts.manage');
      const u=currentUserRaw(); if(!u || !u.companyId) throw new StoreError('forbidden');
      const d=db, cid=u.companyId, mine=(t)=>(d[t]||[]).filter(x=>x.companyId===cid), num=(v)=>Number(v)||0;
      const custName=(id)=>{const c=d.customers.find(x=>x.id===id);return c?(c.shopEn||c.shopBn||c.name||''):'';};
      const supName=(id)=>{const s=d.suppliers.find(x=>x.id===id);return s?(s.nameEn||s.name||''):'';};
      const E=[]; const add=(date,type,details,inn,out)=>{ if(num(inn)||num(out)) E.push({date:String(date||''),type,details:details||'',in:num(inn),out:num(out),seq:E.length}); };
      const ob=d.accountOpening.find(x=>x.companyId===cid);
      if(ob){ const k=method; const v=num(ob.cash&&ob.cash[k]); const m=(ob.cashFrom&&ob.cashFrom[k])||ob.month; add(m+'-01','Opening balance','',v,0); }
      mine('payments').filter(x=>x.method===method).forEach(x=>{ if(x.refund) add(x.date,'Customer refund',custName(x.customerId),0,-x.amount); else add(x.date,'Collection',custName(x.customerId),x.amount,0); });
      mine('supplierRefunds').filter(x=>x.method===method).forEach(x=>add(x.date,'Supplier refund',supName(x.supplierId),x.amount,0));
      mine('ownerCapital').filter(x=>x.method===method).forEach(x=>add(x.date,'Capital introduced',x.note,x.amount,0));
      mine('accountTransfers').forEach(x=>{ if(x.toMethod===method) add(x.date,'Transfer in',x.note,x.amount,0); if(x.fromMethod===method) add(x.date,'Transfer out',x.note,0,x.amount); });
      mine('supplierPayments').filter(x=>x.method===method).forEach(x=>add(x.date,'Supplier payment',supName(x.supplierId),0,x.amount));
      mine('salaryPayouts').filter(x=>x.method===method).forEach(x=>add(x.date||x.month+'-01','Salary',x.month,0,x.netPayable));
      mine('salaryAdvances').filter(x=>x.method===method).forEach(x=>add(x.date,'Salary advance',x.note,0,x.amount));
      mine('utilityCosts').filter(x=>x.status!=='unpaid'&&x.method===method).forEach(x=>add(x.paidDate||x.date||x.month+'-01','Bill / utility',x.name,0,x.amount));
      mine('partnerDistributions').filter(x=>x.method===method).forEach(x=>add(x.date,'Partner payout',x.note,0,x.amount));
      mine('ownerWithdrawals').filter(x=>x.method===method).forEach(x=>add(x.date,'Owner withdrawal',x.note,0,x.amount));
      mine('vatPayments').filter(x=>x.method===method).forEach(x=>add(x.date,'VAT payment',x.note,0,x.amount));
      mine('fixedAssets').filter(x=>x.payMode==='account'&&x.payMethod===method).forEach(x=>add(x.purchaseDate,'Fixed asset',x.name,0,x.purchaseCost));
      E.sort((a,b)=>a.date.localeCompare(b.date)||a.seq-b.seq);
      let bal=0; const rows=[]; let broughtForward=null;
      E.forEach(e=>{
        if(e.date<from){ bal+=e.in-e.out; return; }
        if(e.date>to) return;
        if(broughtForward===null){ broughtForward=bal; rows.push({date:from,type:'Brought forward',details:'',in:0,out:0,balance:bal}); }
        bal+=e.in-e.out; rows.push({date:e.date,type:e.type,details:e.details,in:e.in,out:e.out,balance:Math.round(bal*100)/100});
      });
      if(broughtForward===null) rows.push({date:from,type:'Brought forward',details:'',in:0,out:0,balance:bal});
      return clone({rows,closing:Math.round(bal*100)/100});
    },
    /** Who owes us / whom we owe, by how old the unpaid amount is. Payments are applied to the oldest bills first. */
    agingReport(kind, asOf) {
      authorize('accounts.manage');
      const u=currentUserRaw(); if(!u || !u.companyId) throw new StoreError('forbidden');
      const d=db, cid=u.companyId, num=(v)=>Number(v)||0, mine=(t)=>(d[t]||[]).filter(x=>x.companyId===cid);
      const day=(s)=>Date.parse(String(s).slice(0,10)+'T00:00:00Z'), ref=day(asOf);
      const buckets=(debits,credit)=>{ const b=[0,0,0,0]; let left=credit; debits.sort((a,c)=>a.date.localeCompare(c.date)).forEach(x=>{ let a=num(x.amount); const used=Math.min(a,Math.max(0,left)); left-=used; a-=used; if(a<=0) return; const age=Math.floor((ref-day(x.date||'1970-01-01'))/86400000); b[age<=30?0:age<=60?1:age<=90?2:3]+=a; }); return {b,advance:Math.max(0,left)}; };
      const rows=[];
      if(kind==='customer'){
        mine('customers').forEach(c=>{
          const debits=[]; const od=num(c.openingDue); if(od>0&&String(c.createdAt||'').slice(0,10)<=asOf) debits.push({date:String(c.createdAt||'').slice(0,10)||'1970-01-01',amount:od});
          mine('orders').filter(o=>o.customerId===c.id&&o.status==='delivered'&&String(o.date||'')<=asOf).forEach(o=>debits.push({date:o.date,amount:o.netBill!=null?o.netBill:o.total}));
          const credit=mine('payments').filter(p=>p.customerId===c.id&&String(p.date||'')<=asOf).reduce((n,p)=>n+num(p.amount),0)+mine('badDebts').filter(x=>x.customerId===c.id&&String(x.date||'')<=asOf).reduce((n,x)=>n+num(x.amount),0);
          const r=buckets(debits,credit), total=r.b.reduce((n,x)=>n+x,0); if(total>0||r.advance>0) rows.push({id:c.id,name:c.shopEn||c.shopBn||c.name||'',nameBn:c.shopBn||c.shopEn||'',phone:c.phone||'',b:r.b,total,advance:r.advance});
        });
      } else {
        mine('suppliers').forEach(s=>{
          const inRange=(x)=>String(x.date||'')<=asOf, bal=supplierBalanceOf(d,cid,s.id,inRange);
          const debits=[]; const od=num(s.openingDue); if(od>0&&String(s.createdAt||'').slice(0,10)<=asOf) debits.push({date:String(s.createdAt||'').slice(0,10)||'1970-01-01',amount:od});
          mine('purchases').filter(p=>p.supplierId===s.id&&inRange(p)).forEach(p=>debits.push({date:p.date,amount:p.total}));
          const totalDebit=debits.reduce((n,x)=>n+num(x.amount),0), credit=Math.max(0,totalDebit-bal);
          const r=buckets(debits,credit), total=r.b.reduce((n,x)=>n+x,0); if(total>0||r.advance>0) rows.push({id:s.id,name:s.nameEn||s.name||'',nameBn:s.nameBn||s.nameEn||'',phone:s.phone||'',b:r.b,total,advance:r.advance});
        });
      }
      return clone(rows.sort((a,b)=>b.total-a.total));
    },
    /* ---------------- partners & profit distribution (owner) ---------------- */
    savePartner(input) {
      authorize('accounts.manage');
      const u=currentUserRaw(); if(!u || !u.companyId) throw new StoreError('forbidden');
      input=input||{};
      return transaction(d => {
        const cid=u.companyId, row=input.id ? d.partners.find(x=>x.id===input.id && x.companyId===cid) : null;
        if(input.id && !row) throw new StoreError('not_found');
        const name=text(input.name,100), share=Number(input.share), errors={};
        if(!name) errors.name='err_required';
        if(!Number.isFinite(share)||share<0||share>100) errors.share='err_partner_share';
        if(Object.keys(errors).length) throw new StoreError('validation',errors);
        const values={name,nameBn:text(input.nameBn,100)||name,phone:text(input.phone,30),share:Math.round(share*100)/100,active:input.active!==false};
        if(row){ Object.assign(row,values); return row; }
        const fresh=Object.assign({id:uid('pt'),companyId:cid,createdAt:new Date().toISOString()},values); d.partners.push(fresh); return fresh;
      });
    },
    /* ---------- Account heads and vouchers (owner). A head is an account the owner adds himself; a voucher is an entry he writes by hand.
       Everything goes through the same ledger: a voucher posts a balanced entry (kind `voucher`), voiding it posts the reversal. ---------- */
    /** The company's own account heads, by code. */
    ledgerHeads() {
      authorize('accounts.manage');
      const u=currentUserRaw(); if(!u||!u.companyId) throw new StoreError('forbidden');
      const used=new Set(); db.vouchers.filter(v=>v.companyId===u.companyId&&v.status!=='void').forEach(v=>v.lines.forEach(l=>used.add(l.a)));
      return clone(db.ledgerHeads.filter(h=>h.companyId===u.companyId).sort((a,b)=>a.code.localeCompare(b.code)).map(h=>Object.assign({},h,{used:used.has(h.id)})));
    },
    /** Adds a head or edits one (names, switched on / off). The group can only change while no voucher uses the head. Codes are given automatically by group. */
    saveLedgerHead(input) {
      authorize('accounts.manage');
      const u=currentUserRaw(); if(!u||!u.companyId) throw new StoreError('forbidden');
      input=input||{};
      return transaction(d=>{
        const cid=u.companyId, J=global.DealerJournal, errors={}, nameEn=text(input.nameEn,100), nameBn=text(input.nameBn,100)||nameEn, group=String(input.group||'');
        const row=input.id?d.ledgerHeads.find(h=>h.id===input.id&&h.companyId===cid):null;
        if(input.id&&!row) throw new StoreError('not_found');
        if(!nameEn) errors.nameEn='err_required';
        if(!J.HEAD_GROUPS.includes(group)) errors.group='err_required';
        const key=(v)=>String(v||'').trim().toLowerCase().replace(/\s+/g,' ');
        if(nameEn&&!errors.nameEn){
          const builtIn=Object.keys(J.ACCOUNTS).some(k=>key(J.ACCOUNTS[k].en)===key(nameEn)||key(J.ACCOUNTS[k].bn)===key(nameEn)||key(J.ACCOUNTS[k].bn)===key(nameBn));
          const clash=d.ledgerHeads.some(h=>h.companyId===cid&&(!row||h.id!==row.id)&&(key(h.nameEn)===key(nameEn)||key(h.nameBn)===key(nameBn)));
          if(builtIn||clash) errors.nameEn='err_head_name_taken';
        }
        if(row&&!errors.group&&row.group!==group&&d.vouchers.some(v=>v.companyId===cid&&v.status!=='void'&&v.lines.some(l=>l.a===row.id))) errors.group='err_head_group_used';
        if(Object.keys(errors).length) throw new StoreError('validation',errors);
        if(row){ Object.assign(row,{nameEn,nameBn,group,active:input.active!==false}); return row; }
        // automatic code: each group has its own range; the next free number is used
        const base={asset:1600,liability:2300,equity:3300,income:4100,expense:5500}[group], taken=new Set(d.ledgerHeads.filter(h=>h.companyId===cid).map(h=>Number(h.code)));
        let code=base; while(taken.has(code)||Object.keys(J.ACCOUNTS).some(k=>Number(J.ACCOUNTS[k].code)===code)) code+=10;
        const fresh={id:uid('h'),companyId:cid,code:String(code),nameEn,nameBn,group,active:input.active!==false,createdAt:new Date().toISOString(),createdBy:u.id};
        d.ledgerHeads.push(fresh); return fresh;
      });
    },
    /** Posts a voucher by hand.
        payment: money goes OUT of one pocket (`method`) to one or more heads: lines = [{ headId, amount }].
        receipt: money comes IN to one pocket from one or more heads: lines = [{ headId, amount }].
        journal: no money moves; lines = [{ headId, debit, credit }] and the debits must equal the credits.
        Dates: empty = today; never in the future; never in a closed month. Amounts are rounded to the paisa. */
    saveVoucher(input) {
      authorize('accounts.manage');
      const u=currentUserRaw(); if(!u||!u.companyId) throw new StoreError('forbidden');
      input=input||{};
      return transaction(d=>{
        const cid=u.companyId, errors={}, type=String(input.type||''), PREFIX={payment:'PV',receipt:'RV',journal:'JV'};
        const heads=new Map(d.ledgerHeads.filter(h=>h.companyId===cid).map(h=>[h.id,h]));
        if(!PREFIX[type]) errors.type='err_required';
        const v=String(input.date==null?'':input.date), today=localDate(), date=v===''?today:v;
        const realDate=/^\d{4}-\d{2}-\d{2}$/.test(date)&&new Date(date+'T00:00:00Z').toISOString().slice(0,10)===date;
        if(!realDate) errors.date='err_required'; else if(date>today) errors.date='err_date_future';
        const raw=Array.isArray(input.lines)?input.lines:[], lines=[]; let bad=false;
        const method=String(input.method||'');
        if(type==='payment'||type==='receipt'){ const mp=pocketProblem(d,cid,method); if(mp) errors.method=mp; }
        raw.forEach(l=>{
          l=l||{}; const h=heads.get(l.headId);
          if(!h||h.active===false){ bad=true; return; }
          if(type==='journal'){
            const dr=Math.round(Number(l.debit||0)*100)/100, cr=Math.round(Number(l.credit||0)*100)/100;
            if(!Number.isFinite(dr)||!Number.isFinite(cr)||dr<0||cr<0||(dr>0)===(cr>0)){ bad=true; return; }
            lines.push({a:h.id,s:'',dr,cr});
          } else {
            const amt=paisa(l.amount); if(!Number.isFinite(amt)){ bad=true; return; }
            lines.push({a:h.id,s:'',dr:type==='payment'?amt:0,cr:type==='payment'?0:amt});
          }
        });
        if(!lines.length||bad||(type==='journal'&&lines.length<2)) errors.lines='err_voucher_lines';
        const sumDr=Math.round(lines.reduce((n,l)=>n+l.dr,0)*100)/100, sumCr=Math.round(lines.reduce((n,l)=>n+l.cr,0)*100)/100;
        if(!errors.lines&&type==='journal'&&Math.abs(sumDr-sumCr)>0.004) errors.lines='err_voucher_unbalanced';
        if(Object.keys(errors).length) throw new StoreError('validation',errors);
        assertOpenMonth(d,cid,date);
        const total=type==='journal'?sumDr:(type==='payment'?sumDr:sumCr);
        if(type==='payment') lines.push({a:'CASH',s:method,dr:0,cr:total});
        else if(type==='receipt') lines.push({a:'CASH',s:method,dr:total,cr:0});
        // numbers count up per type and never repeat (a voided voucher keeps its number)
        let n=d.vouchers.filter(x=>x.companyId===cid&&x.type===type).reduce((m,x)=>Math.max(m,Number(String(x.number||'').replace(/\D/g,''))||0),0)+1;
        const number=PREFIX[type]+'-'+String(n).padStart(4,'0');
        const row={id:uid('vch'),companyId:cid,number,type,date,method:type==='journal'?'':method,narration:text(input.narration,300),lines,total,status:'posted',createdAt:new Date().toISOString(),createdBy:u.id,voidedAt:'',voidedBy:'',voidReason:''};
        d.vouchers.push(row); return row;
      });
    },
    /** Voids a voucher: it stays in the list marked void and the ledger gets the reversing entry. Refused in a closed month. A voucher is never edited: void it and enter a new one. */
    voidVoucher(input) {
      authorize('accounts.manage');
      const u=currentUserRaw(); if(!u||!u.companyId) throw new StoreError('forbidden');
      input=input||{};
      return transaction(d=>{
        const row=d.vouchers.find(x=>x.id===input.id&&x.companyId===u.companyId);
        if(!row) throw new StoreError(input.id?'not_found':'validation',input.id?undefined:{id:'err_required'});
        if(row.status==='void') throw new StoreError('validation',{id:'err_voucher_void'});
        assertOpenMonth(d,u.companyId,row.date);
        Object.assign(row,{status:'void',voidedAt:new Date().toISOString(),voidedBy:u.id,voidReason:text(input.reason,300)});
        return row;
      });
    },
    /** Vouchers newest first. filter = { from, to, type, status, q }; each line carries the head's name (or the pocket). */
    vouchers(filter) {
      authorize('accounts.manage');
      const u=currentUserRaw(); if(!u||!u.companyId) throw new StoreError('forbidden');
      const f=filter||{}, cid=u.companyId, q=text(f.q,80).toLowerCase(), heads=new Map(db.ledgerHeads.filter(h=>h.companyId===cid).map(h=>[h.id,h]));
      const usr=new Map(db.users.filter(x=>x.companyId===cid).map(x=>[x.id,x]));
      const rows=db.vouchers.filter(v=>v.companyId===cid&&(!f.from||v.date>=f.from)&&(!f.to||v.date<=f.to)&&(!f.type||v.type===f.type)&&(!f.status||v.status===f.status)).map(v=>Object.assign({},v,{
        byEn:(usr.get(v.createdBy)||{}).name||'', byBn:(usr.get(v.createdBy)||{}).nameBn||(usr.get(v.createdBy)||{}).name||'',
        lines:v.lines.map(l=>{ const h=heads.get(l.a); return Object.assign({},l,{code:h?h.code:'',nameEn:h?h.nameEn:'',nameBn:h?(h.nameBn||h.nameEn):''}); })
      })).filter(v=>!q||(v.number+' '+v.narration+' '+v.lines.map(l=>l.nameEn+' '+l.nameBn).join(' ')).toLowerCase().includes(q));
      rows.sort((a,b)=>b.date.localeCompare(a.date)||b.number.localeCompare(a.number));
      return clone(rows);
    },

    /* ---------- Double-entry journal (owner). Entries are posted automatically after every save; these methods read and check them. ---------- */
    /** Makes sure the journal matches the records right now (builds it the first time, or after a posting-rule upgrade). Writes only when something changed. */
    journalOverview() {
      authorize('accounts.manage');
      const u=currentUserRaw(); if(!u||!u.companyId) throw new StoreError('forbidden');
      const d=clone(db); let st=null, blocked=[];
      try { st=syncJournal(d,u.companyId); } catch(e) { if(e&&e.ledgerBlocked) blocked=e.refs; else throw e; }
      if(st && st.posted){ persist(d); db=d; }
      const mine=db.journal.filter(e=>e.companyId===u.companyId), meta=db.journalMeta.find(m=>m.companyId===u.companyId)||{};
      const dr=mine.reduce((n,e)=>n+e.lines.reduce((a,l)=>a+l.dr,0),0), cr=mine.reduce((n,e)=>n+e.lines.reduce((a,l)=>a+l.cr,0),0);
      return clone({ entries:mine.length, reversals:mine.filter(e=>e.reverses).length, firstBuiltAt:meta.firstBuiltAt||'', syncedAt:meta.syncedAt||'', version:meta.version||0, debit:Math.round(dr*100)/100, credit:Math.round(cr*100)/100, balanced:Math.abs(dr-cr)<0.01,
        unbalanced:mine.filter(e=>e.unbalanced).length, restated:mine.filter(e=>e.restated).length, blocked:blocked.length, lastSync:st||null });
    },
    /* There is deliberately no "rebuild journal": the ledger is permanent. A wrong entry is corrected by a reversing entry (posted automatically when its record changes). */
    /** Entries newest first. filter = { from, to, account, kind, q, limit, offset }; each line carries the name of its shop / supplier / account. */
    journalEntries(filter) {
      authorize('accounts.manage');
      const u=currentUserRaw(); if(!u||!u.companyId) throw new StoreError('forbidden');
      const f=filter||{}, cid=u.companyId, q=text(f.q,80).toLowerCase();
      const cust=new Map(db.customers.filter(x=>x.companyId===cid).map(x=>[x.id,x])), sup=new Map(db.suppliers.filter(x=>x.companyId===cid).map(x=>[x.id,x])), emp=new Map(db.employees.filter(x=>x.companyId===cid).map(x=>[x.id,x])), par=new Map(db.partners.filter(x=>x.companyId===cid).map(x=>[x.id,x]));
      const nameOf=(type,id)=>{ const r=type==='customer'?cust.get(id):type==='supplier'?sup.get(id):type==='employee'?emp.get(id):type==='partner'?par.get(id):null; return r?{en:r.shopEn||r.nameEn||r.name||'',bn:r.shopBn||r.nameBn||r.nameEn||r.name||''}:{en:'',bn:''}; };
      let rows=db.journal.filter(e=>e.companyId===cid&&(!f.from||e.date>=f.from)&&(!f.to||e.date<=f.to)&&(!f.kind||e.kind===f.kind)&&(!f.account||e.lines.some(l=>l.a===f.account)));
      const usr=new Map(db.users.filter(x=>x.companyId===cid).map(x=>[x.id,x])), reversedIds=new Set(db.journal.filter(e=>e.companyId===cid&&e.reverses).map(e=>e.reverses));
      const named=rows.map(e=>{ const p=e.party?nameOf(e.party.type,e.party.id):{en:'',bn:''}, w=usr.get(e.postedBy); return Object.assign({},e,{partyEn:p.en,partyBn:p.bn,byEn:w?w.name:'',byBn:w?(w.nameBn||w.name):'',reversed:reversedIds.has(e.id)}); });
      rows=q?named.filter(e=>(e.memo+' '+e.ref+' '+e.partyEn+' '+e.partyBn).toLowerCase().includes(q)):named;
      rows.sort((a,b)=>b.date.localeCompare(a.date)||(b.seq||0)-(a.seq||0));
      const total=rows.length, off=Math.max(0,Number(f.offset)||0), lim=Math.max(1,Math.min(500,Number(f.limit)||100));
      const page=rows.slice(off,off+lim).map(e=>Object.assign({},e,{lines:e.lines.map(l=>{ const n=l.a==='AR'?nameOf('customer',l.s):l.a==='AP'?nameOf('supplier',l.s):{en:'',bn:''}; return Object.assign({},l,{sEn:n.en,sBn:n.bn}); })}));
      return clone({ total, rows:page, kinds:Array.from(new Set(db.journal.filter(e=>e.companyId===cid).map(e=>e.kind))).sort() });
    },
    /** Trial balance as at the end of `month`. */
    journalTrialBalance(month) {
      authorize('accounts.manage');
      const u=currentUserRaw(); if(!u||!u.companyId||!/^\d{4}-(0[1-9]|1[0-2])$/.test(month||'')) throw new StoreError('validation');
      return clone(global.DealerJournal.trialBalance(db.journal.filter(e=>e.companyId===u.companyId),month,db.ledgerHeads.filter(h=>h.companyId===u.companyId)));
    },
    /** Journal figures next to the Income Statement / Balance Sheet figures for `month`, plus shops whose stored due differs from the journal. */
    journalReconcile(month) {
      authorize('accounts.manage');
      const u=currentUserRaw(); if(!u||!u.companyId||!/^\d{4}-(0[1-9]|1[0-2])$/.test(month||'')) throw new StoreError('validation');
      this.journalOverview();
      const J=global.DealerJournal, entries=db.journal.filter(e=>e.companyId===u.companyId), heads=db.ledgerHeads.filter(h=>h.companyId===u.companyId), rep=recordFigures(db,u.companyId,month), rc=J.reconcile(entries,rep,month,heads);
      const shops=new Map(db.customers.filter(x=>x.companyId===u.companyId).map(x=>[x.id,x]));
      const gaps=J.dueGaps(entries,Array.from(shops.values()),'9999-12').slice(0,100).map(g=>{ const c=shops.get(g.customerId)||{}; return Object.assign({},g,{shopEn:c.shopEn||'',shopBn:c.shopBn||c.shopEn||''}); });
      return clone({ month, rows:rc.rows, matched:rc.matched, total:rc.total, allMatch:rc.allMatch, dueGaps:gaps, reportCheck:rep.balance.check, reportBalanced:rep.balance.balanced, journalBalanced:J.trialBalance(entries,month,heads).balanced,
        unbalanced:entries.filter(e=>e.unbalanced).length, restated:entries.filter(e=>e.restated).length });
    },
    /** Profit for one month and cumulative profit up to its end, less what has already been paid to partners. */
    profitSummary(month) {
      authorize('accounts.manage');
      const u=currentUserRaw(); if(!u || !u.companyId) throw new StoreError('forbidden');
      if(!/^\d{4}-(0[1-9]|1[0-2])$/.test(month||'')) throw new StoreError('validation');
      ensureLedger(u.companyId);
      const b=buildAccountReports(db,u.companyId,month);
      return { month, monthProfit:b.income.netProfit, cumulativeProfit:b.balance.retained, distributed:b.balance.distributions, undistributed:Math.round((b.balance.retained-b.balance.distributions)*100)/100 };
    },
    /** Pays `amount` out of one pocket, split between the active partners by their share %. Shares must add up to 100. */
    distributeProfit(input) {
      authorize('accounts.manage');
      const u=currentUserRaw(); if(!u || !u.companyId) throw new StoreError('forbidden');
      input=input||{};
      return transaction(d => {
        const cid=u.companyId, amount=Math.round(Number(input.amount)*100)/100, errors={}, method=String(input.method||'');
        const list=d.partners.filter(x=>x.companyId===cid && x.active!==false && Number(x.share)>0);
        if(!Number.isFinite(amount)||amount<=0) errors.amount='err_required';
        { const mp=pocketProblem(d,cid,method); if(mp) errors.method=mp; }
        if(!/^\d{4}-\d{2}$/.test(input.month||'')) errors.month='err_required'; else if(input.month>localDate().slice(0,7)) errors.month='err_date_future';   // profit of a month that has not happened cannot be paid out
        const dp=dateProblem(input.date), date=dp.date; if(dp.err) errors.date=dp.err;
        if(!list.length) errors.partners='err_no_partners';
        else if(Math.abs(list.reduce((n,x)=>n+Number(x.share),0)-100)>0.01) errors.partners='err_shares_not_100';
        if(Object.keys(errors).length) throw new StoreError('validation',errors);
        assertOpenMonth(d,cid,date);
        const parts=splitByShare(amount,list), runId=uid('run'), rows=[];
        list.forEach((x,i)=>{ if(parts[i]>0) rows.push({id:uid('pd'),companyId:cid,runId,partnerId:x.id,month:input.month,amount:parts[i],method,date,note:text(input.note,200),createdBy:u.id}); });
        rows.forEach(r=>d.partnerDistributions.push(r)); return rows;
      });
    },

    /** Owner adds or edits one bKash / Nagad / Rocket / bank account. The type cannot be changed once created; use `active:false` to retire an account. */
    savePaymentAccount(input) {
      authorize('accounts.manage');
      const u=currentUserRaw(); if(!u || !u.companyId) throw new StoreError('forbidden');
      input=input||{};
      return transaction(d => {
        const cid=u.companyId, row=input.id ? d.paymentAccounts.find(x=>x.id===input.id && x.companyId===cid) : null;
        if(input.id && !row) throw new StoreError('not_found');
        const method=row ? row.method : input.method, name=text(input.name,80), number=text(input.number,40), errors={};
        if(!ACCOUNT_TYPES.includes(method)) errors.method='err_required';
        if(!name) errors.name='err_required';
        else if(d.paymentAccounts.some(x=>x.companyId===cid && x.method===method && x.id!==(row&&row.id) && x.name.toLowerCase()===name.toLowerCase())) errors.name='err_account_exists';
        if(Object.keys(errors).length) throw new StoreError('validation',errors);
        const values={name,number,active:input.active===undefined?(row?row.active!==false:true):input.active!==false};   // editing without an "active" value must not switch a retired account back on
        let out=row; if(row) Object.assign(row,values); else { out=Object.assign({id:uid('pa'),companyId:cid,method,createdAt:new Date().toISOString()},values); d.paymentAccounts.push(out); }
        const c=findCompany(d,cid); if(!(c.paymentMethods||[]).includes(method)) c.paymentMethods=(c.paymentMethods||[]).concat(method);
        // A brand-new account may start with money in it: stored as that account's opening balance from the chosen month.
        const ob0=!row && input.openingBalance!=null && input.openingBalance!=='' ? Math.round(Number(input.openingBalance)*100)/100 : 0;
        if(!row && input.openingBalance!=null && input.openingBalance!=='' && (!Number.isFinite(ob0)||ob0<0)) throw new StoreError('validation',{openingBalance:'err_required'});
        if(!row && ob0>0){
          const thisMonth=localDate().slice(0,7), om=input.openingMonth==null||input.openingMonth===''?thisMonth:String(input.openingMonth);
          if(!/^\d{4}-\d{2}$/.test(om)) throw new StoreError('validation',{openingMonth:'err_required'});
          if(om>thisMonth) throw new StoreError('validation',{openingMonth:'err_date_future'});
          if(d.accountClosures.some(x=>x.companyId===cid && x.month>=om)) throw new StoreError('account_closed');   // a start balance would change a closed month
          const month=om, key=method+':'+out.id;
          let o=d.accountOpening.find(x=>x.companyId===cid);
          if(!o){o={id:uid('aop'),companyId:cid,month,cash:{}};d.accountOpening.push(o);}
          o.cash=o.cash||{}; o.cashFrom=o.cashFrom||{}; o.cash[key]=ob0; o.cashFrom[key]=month; if(month<o.month) o.month=month;
          o.updatedAt=new Date().toISOString(); o.updatedBy=u.id;
        }
        return out;
      });
    },

    /** Money received back from a supplier whose ledger is in credit (we paid more than we owe, e.g. after a return). */
    refundSupplier(input) {
      authorize('purchases.manage');
      const u=currentUserRaw(); if(!u || !u.companyId) throw new StoreError('forbidden');
      input=input||{};
      return transaction(d => {
        const cid=u.companyId, supplier=d.suppliers.find(x=>x.id===input.supplierId && x.companyId===cid);
        const amount=paisa(input.amount);
        if(!input.supplierId) throw new StoreError('validation',{supplierId:'err_required'});
        if(!supplier) throw new StoreError('not_found');
        if(!Number.isFinite(amount)) throw new StoreError('validation',{amount:'err_required'});
        const method=isMethod(input.method,d.paymentAccounts.filter(a=>a.companyId===cid))?input.method:null; if(!method) throw new StoreError('validation',{method:'err_required'});
        if(isRetired(d,cid,method)) throw new StoreError('validation',{method:'err_account_retired'});
        if(method==='cheque' && (!text(input.chequeNo,80)||!/^\d{4}-\d{2}-\d{2}$/.test(text(input.chequeDate,10)))) throw new StoreError('validation',{chequeNo:'err_required',chequeDate:'err_required'});
        const date=entryDate(d,cid,input.date);
        const receivable=-supplierBalanceOf(d,cid,supplier.id);
        if(amount>receivable+0.005) throw new StoreError('validation',{amount:'err_amount_exceeds_receivable'});
        const row={id:uid('sr'),companyId:cid,supplierId:supplier.id,method,amount,date,chequeNo:text(input.chequeNo,80),chequeDate:text(input.chequeDate,10),reference:text(input.reference,100),note:text(input.note,300),createdBy:u.id};
        d.supplierRefunds.push(row); return row;
      });
    },

    /* ------------------------------------------------ products & batches (owner) */
    saveProduct(input) {
      authorize('products.manage');
      const u=currentUserRaw(); if(!u||!u.companyId) throw new StoreError('forbidden');
      input=input||{};
      return transaction(d=>{
        const row=input.id?d.products.find(x=>x.id===input.id&&x.companyId===u.companyId):null;
        if(input.id&&!row) throw new StoreError('validation');
        const errors={}, sku=text(input.sku,60), nameEn=text(input.nameEn,120), price=input.price===''||input.price==null?NaN:money2(input.price), reorder=Number(input.reorderLevel||0);
        if(!sku) errors.sku='err_required';
        else if(d.products.some(x=>x.companyId===u.companyId&&x.id!==(row&&row.id)&&x.sku.toLowerCase()===sku.toLowerCase())) errors.sku='err_sku_taken';
        if(!nameEn) errors.nameEn='err_required';
        if(!Number.isFinite(price)||price<0) errors.price='err_required';
        if(!Number.isFinite(reorder)||reorder<0) errors.reorderLevel='err_required';
        let opening=null;
        if(!row){
          const qty=Number(input.openingStock||0), cost=Number(input.openingCost||0);
          if(!Number.isFinite(qty)||qty<0||(qty>0&&r3(qty)<=0)) errors.openingStock='err_required';
          if(!Number.isFinite(cost)||cost<0||(qty>0&&cost<=0)) errors.openingCost='err_required';
          opening={qty,cost};
        }
        if(Object.keys(errors).length) throw new StoreError('validation',errors);
        if(opening&&opening.qty>0) assertStockDate(d,u.companyId,/^\d{4}-\d{2}-\d{2}$/.test(input.openingDate||'')?input.openingDate:localDate(),'openingDate');
        const today=localDate(); let unit=text(input.unit||'piece',30)||'piece';
        { const known=['piece','bottle','bag','packet','carton','case','box','kg','litre','dozen'].concat(d.products.filter(x=>x.companyId===u.companyId).map(x=>x.unit)); // same unit typed in another case -> reuse the saved spelling
          unit=known.find(k=>String(k).toLowerCase()===unit.toLowerCase())||unit; }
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
    /* ------------------------------------------------ Stock menu (owner + operator) */
    /** First stock for a product that has none. Quantity + either cost per item or full value (the other is worked out) + selling price. Saved as the next batch (B1 for a new product). */
    addInitialStock(input) {
      authorize('stock.manage');
      const u=currentUserRaw(); if(!u||!u.companyId) throw new StoreError('forbidden');
      input=input||{};
      return transaction(d=>{
        const p=d.products.find(x=>x.id===input.productId&&x.companyId===u.companyId);
        if(!p) throw new StoreError('validation',{productId:'err_required'});
        if(Number(p.stock)>0) throw new StoreError('stock_exists');
        const errors={}, qty=Number(input.qty), price=money2(input.price);
        let cost=Number(input.unitCost);
        if(!Number.isFinite(qty)||r3(qty)<=0) errors.qty='err_required';
        if(input.basis==='value'){ const v=Number(input.totalValue); if(!Number.isFinite(v)||v<=0) errors.totalValue='err_required'; else if(!errors.qty) cost=v/qty; }
        if(!Number.isFinite(cost)||cost<=0) errors.unitCost='err_required';
        if(!Number.isFinite(price)||price<=0) errors.price='err_required';
        if(Object.keys(errors).length) throw new StoreError('validation',errors);
        cost=Math.round(cost*1000000)/1000000;
        const today=localDate(), date=/^\d{4}-\d{2}-\d{2}$/.test(input.date||'')?input.date:today;
        assertStockDate(d,u.companyId,date);
        if(Number(p.price)!==price){
          if(!p.priceHistory||!p.priceHistory.length) p.priceHistory=[{effectiveDate:'0001-01-01',price:Number(p.price)}];
          const same=p.priceHistory.find(h=>h.effectiveDate===today); if(same) same.price=price; else p.priceHistory.push({effectiveDate:today,price});
          p.price=price;
        }
        const b=newBatch(d,{companyId:u.companyId,productId:p.id,date,source:'opening',qty,unitCost:cost,note:text(input.note,200)||'Initial stock'});
        syncStock(d,u.companyId,p.id);
        return b;
      });
    },
    /** Opening stock for many products at once (the "Opening stock" sheet). All-or-nothing: if any filled row is wrong nothing is saved.
        input = {date, items:[{productId, qty, unitCost}]}. Each product gets its first batch (source 'opening'); the selling price is left as it is.
        Validation errors come back keyed by product: {['<id>.qty']:..., ['<id>.unitCost']:...}. Returns the number of products saved. */
    addInitialStockBulk(input) {
      authorize('stock.manage');
      const u=currentUserRaw(); if(!u||!u.companyId) throw new StoreError('forbidden');
      const items=Array.isArray(input&&input.items)?input.items:[];
      if(!items.length) throw new StoreError('validation',{items:'err_required'});
      return transaction(d=>{
        const errors={}, seen=new Set(), ok=[];
        items.forEach(it=>{
          const p=d.products.find(x=>x.id===it.productId&&x.companyId===u.companyId);
          if(!p||seen.has(p.id)) return; seen.add(p.id);
          if(Number(p.stock)>0||batchesOf(d,u.companyId,p.id).length) { errors[p.id+'.qty']='err_required'; return; }
          const qty=Number(it.qty), cost=Number(it.unitCost);
          if(!Number.isFinite(qty)||r3(qty)<=0) errors[p.id+'.qty']='err_required';
          if(!Number.isFinite(cost)||cost<=0) errors[p.id+'.unitCost']='err_required';
          if(!errors[p.id+'.qty']&&!errors[p.id+'.unitCost']) ok.push({p,qty,cost:Math.round(cost*1000000)/1000000});
        });
        if(Object.keys(errors).length) throw new StoreError('validation',errors);
        if(!ok.length) throw new StoreError('validation',{items:'err_required'});
        const today=localDate(), date=/^\d{4}-\d{2}-\d{2}$/.test(input.date||'')?input.date:today;
        assertStockDate(d,u.companyId,date);
        ok.forEach(r=>{
          newBatch(d,{companyId:u.companyId,productId:r.p.id,date,source:'opening',qty:r.qty,unitCost:r.cost,note:'Opening stock'});
          syncStock(d,u.companyId,r.p.id);
        });
        return ok.length;
      });
    },
    /** One batch's life, line by line, with the warehouse balance after each line.
        Lines: in (initial / purchase / added), out (sent for delivery), back (came back), sold + damaged (delivery result, already out so the balance does not move). */
    stockMovements(batchId) {
      authorize('stock.view');
      const u=currentUserRaw(); if(!u||!u.companyId) throw new StoreError('forbidden');
      const b=db.batches.find(x=>x.id===batchId&&x.companyId===u.companyId); if(!b) throw new StoreError('not_found');
      const rows=[], ORDER={in:0,out:1,back:2,sold:3,damaged:4,wastage:5,return:6};
      const shop=(o)=>{ const c=db.customers.find(x=>x.id===o.customerId&&x.companyId===u.companyId)||{}; return {shopEn:c.shopEn||'',shopBn:c.shopBn||c.shopEn||''}; };
      const pur=b.purchaseId?db.purchases.find(x=>x.id===b.purchaseId&&x.companyId===u.companyId):null;
      const sup=pur?db.suppliers.find(x=>x.id===pur.supplierId&&x.companyId===u.companyId):null;
      rows.push({type:'in',source:b.source,qty:b.qty,date:b.date,ts:b.createdAt||'',ref:pur?pur.number:'',supplierEn:sup?sup.nameEn:'',supplierBn:sup?(sup.nameBn||sup.nameEn):'',note:b.note||''});
      db.orders.filter(o=>o.companyId===u.companyId&&(o.status==='out_for_delivery'||o.status==='delivered')).forEach(o=>{
        const dm=db.users.find(x=>x.id===o.deliveryManId)||{}, sh=shop(o);
        (o.items||[]).forEach(it=>{
          const out=(it.allocations||[]).filter(a=>a.batchId===b.id).reduce((n,a)=>n+a.qty,0);
          if(out>0) rows.push({type:'out',qty:r3(out),date:o.assignedDate||String(o.assignedAt||'').slice(0,10),ts:o.assignedAt||'',ref:o.number,driverEn:dm.nameEn||dm.name||'',driverBn:dm.nameBn||dm.nameEn||dm.name||'',...sh});
          if(o.status!=='delivered') return;
          const day=String(o.reconciledAt||'').slice(0,10), ts=o.reconciledAt||'';
          const sum=(arr)=>(arr||[]).filter(a=>a.batchId===b.id).reduce((n,a)=>n+a.qty,0);
          const back=sum(it.returnBatches), sold=sum(it.soldBatches), lost=sum(it.wasteBatches);
          if(back>0) rows.push({type:'back',qty:r3(back),date:day,ts,ref:o.number,...sh});
          if(sold>0) rows.push({type:'sold',qty:r3(sold),date:day,ts,ref:o.number,...sh});
          if(lost>0) rows.push({type:'damaged',qty:r3(lost),date:day,ts,ref:o.number,...sh});
        });
      });
      db.stockAdjustments.filter(x=>x.companyId===u.companyId&&x.batchId===b.id).forEach(x=>{
        const s2=x.kind==='return'?db.suppliers.find(y=>y.id===x.supplierId&&y.companyId===u.companyId)||{}:{};
        rows.push({type:x.kind,qty:x.qty,date:x.date,ts:x.createdAt||'',cause:x.cause||'',note:x.note||'',amount:x.amount,supplierEn:s2.nameEn||'',supplierBn:s2.nameBn||s2.nameEn||''});
      });
      rows.sort((a,c)=>String(a.date).localeCompare(String(c.date))||ORDER[a.type]-ORDER[c.type]||String(a.ts).localeCompare(String(c.ts)));
      let bal=0;
      rows.forEach((r,i)=>{ if(r.type==='in'||r.type==='back') bal+=r.qty; else if(['out','wastage','return'].includes(r.type)) bal-=r.qty; r.balance=r3(bal); r.key=r.type+'_'+i; });
      const tot=(t)=>r3(rows.filter(r=>r.type===t).reduce((n,r)=>n+r.qty,0));
      const product=db.products.find(x=>x.id===b.productId&&x.companyId===u.companyId)||{};
      return clone({batch:b,productId:b.productId,received:tot('in'),out:tot('out'),back:tot('back'),sold:tot('sold'),damaged:tot('damaged'),wastage:tot('wastage'),returned:tot('return'),remaining:b.remaining,calculated:r3(bal),rows,unit:product.unit||''});
    },
    /** Warehouse wastage / damage: takes units out of one batch for a fixed cause ("other" needs a note). Counts as a loss at the batch cost. */
    recordWastage(input) {
      authorize('stock.manage');
      return transaction(d=>adjustBatch(d,input,'wastage'));
    },
    /** Return to supplier: takes units out of a purchased batch and credits that supplier qty x batch cost (shows in the supplier ledger). */
    returnToSupplier(input) {
      authorize('stock.manage');
      return transaction(d=>adjustBatch(d,input,'return'));
    },
    /** Stock added without a supplier purchase (found stock, transfer-in, correction). Normal buying goes through createPurchase. */
    addBatch(input) {
      authorize('products.manage');
      const u=currentUserRaw(); if(!u||!u.companyId) throw new StoreError('forbidden');
      input=input||{};
      return transaction(d=>{
        const p=d.products.find(x=>x.id===input.productId&&x.companyId===u.companyId), qty=Number(input.qty), cost=Number(input.unitCost), errors={};
        if(!p) errors.productId='err_required';
        if(!Number.isFinite(qty)||r3(qty)<=0) errors.qty='err_required';
        if(!Number.isFinite(cost)||cost<=0) errors.unitCost='err_required';
        if(Object.keys(errors).length) throw new StoreError('validation',errors);
        const date=/^\d{4}-\d{2}-\d{2}$/.test(input.date||'')?input.date:localDate();
        assertStockDate(d,u.companyId,date);
        const b=newBatch(d,{companyId:u.companyId,productId:p.id,batchNo:input.batchNo,date,source:'manual',qty,unitCost:cost,expiry:input.expiry,note:text(input.note,200)});
        syncStock(d,u.companyId,p.id); return b;
      });
    },
    /** Profit batch by batch for deliveries dated from..to (YYYY-MM-DD, blank = open ended). Revenue is net of the order discount and excludes VAT. */
    /** Delivery summary: one row per delivery day and delivery man. `day` of an order = the settlement date once it is settled, otherwise its delivery day.
        Orders sent = assigned, out for delivery or delivered (cancelled and waiting orders are not). Collected = what that man took from shops on that day. Owner / operator only.
        filter = { from, to, deliveryManId }. A reversed range is put the right way round. */
    deliverySummary(filter) {
      const u=currentUserRaw(); if(!u||!u.companyId||!['owner','operator'].includes(u.role)) throw new StoreError('forbidden');
      const f=filter||{}, bad=(v)=>v!=null&&v!==''&&!/^\d{4}-\d{2}-\d{2}$/.test(String(v));
      if(bad(f.from)||bad(f.to)) throw new StoreError('validation',{date:'err_required'});
      let from=f.from||'', to=f.to||''; if(from&&to&&from>to) [from,to]=[to,from];
      const cid=u.companyId, num=(v)=>Number(v)||0, r2=(v)=>Math.round(num(v)*100)/100, inR=(d)=>(!from||d>=from)&&(!to||d<=to);
      const settled=new Map(); db.settlements.filter(x=>x.companyId===cid).sort((a,b)=>String(a.date).localeCompare(String(b.date))).forEach(st=>(st.orders||[]).forEach(x=>settled.set(x.orderId,st.date)));
      const men=new Map(db.users.filter(x=>x.companyId===cid&&x.role==='delivery').map(x=>[x.id,x]));
      const rows=new Map(), get=(day,man)=>{ const k=day+'|'+man; if(!rows.has(k)){ const m=men.get(man)||{}; rows.set(k,{date:day,deliveryManId:man,name:m.name||'',nameBn:m.nameBn||m.name||'',sent:0,delivered:0,out:0,sentValue:0,deliveredValue:0,goodReturn:0,wastage:0,collected:0,unpaid:0}); } return rows.get(k); };
      const paidOn=new Map(); db.payments.filter(p=>p.companyId===cid&&p.orderId&&num(p.amount)>0).forEach(p=>paidOn.set(p.orderId,num(paidOn.get(p.orderId))+num(p.amount)));
      db.orders.filter(o=>o.companyId===cid&&o.deliveryManId&&(!f.deliveryManId||o.deliveryManId===f.deliveryManId)&&['assigned','out_for_delivery','delivered'].includes(o.status)).forEach(o=>{
        const day=o.status==='delivered'?(settled.get(o.id)||o.deliverOn||o.assignedDate||o.date):(o.deliverOn||o.assignedDate||o.date);
        if(!day||!inR(day)) return;
        const r=get(day,o.deliveryManId); r.sent+=1; r.sentValue+=num(o.total);
        if(o.status==='delivered'){ const net=num(o.netBill!=null?o.netBill:o.total); r.delivered+=1; r.deliveredValue+=net; r.goodReturn+=num(o.goodReturnValue); r.wastage+=num(o.wastageValue); r.unpaid+=Math.max(0,net-num(paidOn.get(o.id))); }
        else r.out+=1;
      });
      db.payments.filter(p=>p.companyId===cid&&p.collectedBy&&men.has(p.collectedBy)&&(!f.deliveryManId||p.collectedBy===f.deliveryManId)&&num(p.amount)>0&&inR(String(p.date||''))).forEach(p=>{ get(String(p.date),p.collectedBy).collected+=num(p.amount); });
      const out=Array.from(rows.values()).map(r=>Object.assign(r,{sentValue:r2(r.sentValue),deliveredValue:r2(r.deliveredValue),goodReturn:r2(r.goodReturn),wastage:r2(r.wastage),collected:r2(r.collected),unpaid:r2(r.unpaid)}));
      out.sort((a,b)=>b.date.localeCompare(a.date)||a.name.localeCompare(b.name));
      return clone(out);
    },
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
        const customer=d.customers.find(x=>x.id===input.customerId && x.companyId===u.companyId && !x.walkIn && (u.role!=='salesman'||x.salesmanId===u.id));
        if(!customer) throw new StoreError('validation',{customerId:'err_required'});
        const order=makeOrder(d,u,input,customer);
        d.orders.push(order); return order;
      });
    },

    /* EDIT AN ORDER until it is sent for delivery. A salesman can edit his own orders; owner / operator can edit any.
       Only a Pending order can change: once it is assigned to a delivery man, stock is already allocated, so it is locked.
       Number, creator and created time stay; the lines, shop, date, discount, VAT and note are replaced. */
    editOrder(orderId, input) {
      const u=currentUserRaw();
      if (!u || !u.companyId || !['salesman','owner','operator'].includes(u.role)) throw new StoreError('forbidden');
      input=input||{};
      return transaction(d=>{
        const o=d.orders.find(x=>x.id===orderId && x.companyId===u.companyId && (u.role!=='salesman'||x.salesmanId===u.id));
        if(!o) throw new StoreError('not_found');
        if(o.status!=='pending' || o.direct) throw new StoreError('order_locked');
        assertOpenMonth(d,u.companyId,o.date);
        const customer=d.customers.find(x=>x.id===input.customerId && x.companyId===u.companyId && !x.walkIn && (u.role!=='salesman'||x.salesmanId===u.id));
        if(!customer) throw new StoreError('validation',{customerId:'err_required'});
        const n=makeOrder(d,u,input,customer);
        const kept={id:o.id,number:o.number,createdAt:o.createdAt,salesmanId:u.role==='salesman'?o.salesmanId:(customer.salesmanId||o.salesmanId)};
        const i=d.orders.indexOf(o);
        d.orders[i]=Object.assign(n,kept,{editedAt:new Date().toISOString(),editedBy:u.id,editCount:(Number(o.editCount)||0)+1});
        return d.orders[i];
      });
    },

    /* CANCEL A PENDING ORDER (owner / operator). Nothing has left the store yet, so stock, dues and the ledger are untouched.
       The order stays in the list as Cancelled with who / when / why. */
    cancelOrder(orderId, reason) {
      const u=currentUserRaw();
      if (!u || !u.companyId || !['owner','operator'].includes(u.role)) throw new StoreError('forbidden');
      return transaction(d=>{
        const o=d.orders.find(x=>x.id===orderId && x.companyId===u.companyId);
        if(!o) throw new StoreError('not_found');
        if(o.status!=='pending' || o.direct) throw new StoreError('order_locked');
        o.status='cancelled'; o.cancelledAt=new Date().toISOString(); o.cancelledBy=u.id; o.cancelReason=text(reason,200);
        return o;
      });
    },

    /* DIRECT SALE (owner / operator): goods handed over now. One step: order is created as Delivered today, stock leaves the oldest batches (FIFO),
       the customer's due goes up by the unpaid part and the payment lands in the chosen account. No customer = a walk-in cash sale (must be paid in full).
       input = { customerId?, items:[{productId,qty,price}], discount, discountMode, vat, vatMode, paid, method, note } */
    directSell(input) {
      const u=currentUserRaw(); if(!u || !['owner','operator'].includes(u.role) || !u.companyId) throw new StoreError('forbidden');
      input=input||{};
      return transaction(d=>{
        const cid=u.companyId;
        let customer=input.customerId?d.customers.find(x=>x.id===input.customerId&&x.companyId===cid):null;
        if(input.customerId&&!customer) throw new StoreError('validation',{customerId:'err_required'});
        if(customer&&customer.walkIn) customer=null;   // picking the Walk-in customer is the same as a walk-in sale: paid in full
        const walkIn=!customer;
        if(walkIn){
          customer=d.customers.find(x=>x.companyId===cid&&(x.walkIn||x.shopEn==='Walk-in Customer'));
          if(!customer){ customer={id:uid('s'),companyId:cid,shopEn:'Walk-in Customer',shopBn:'খুচরা ক্রেতা (নগদ)',contact:'',phone:'',area:'Counter',areaBn:'কাউন্টার',salesmanId:u.id,due:0,openingDue:0,routeDueDate:'',createdAt:new Date().toISOString(),walkIn:true}; d.customers.push(customer); }
        }
        const o=makeOrder(d,u,Object.assign({},input,{date:localDate()}),customer);
        o.items.forEach(it=>{ const al=allocateFIFO(d,cid,it.productId,it.qty); if(!al) throw new StoreError('validation',{stock:'err_stock'}); it.allocations=al; });
        const method=input.method||'cash';
        if(!isMethod(method,d.paymentAccounts.filter(a=>a.companyId===cid))) throw new StoreError('validation',{method:'err_required'});
        if(isRetired(d,cid,method)) throw new StoreError('validation',{method:'err_account_retired'});
        const r=applyReconcile(d,u,o,{lines:[],paid:Number(input.paid)||0,method});
        if(walkIn && r.paid+0.005<r.net) throw new StoreError('walkin_full');
        o.direct=true; o.assignedAt=new Date().toISOString(); o.assignedDate=o.date;
        if(r.paid>0) d.payments.push({id:uid('pay'),companyId:cid,orderId:o.id,customerId:customer.id,method,amount:r.paid,date:o.date,collectedBy:u.id,recordedBy:u.id,note:'Direct sale'});
        d.orders.push(o); return o;
      });
    },

    /* RETURN / DAMAGE AGAINST A SALE (owner / operator), any time after the order is Delivered.
       input = { lines:[{goodReturn, wastage}] (same order as the order's lines), refundAmount, method, note }
       Return: stock goes back into the batches it came from. Damage: stock does not come back, its cost is a wastage loss.
       Both lower the bill (discount / VAT scale down in proportion) and the credit first reduces the customer's due; whatever the due cannot absorb
       is paid back from the chosen account (refundAmount may be higher, never above the credit). The refund is a negative payment, so cash book,
       balance sheet and customer balance all follow. Blocked when the sale's month or today's month is closed in Accounts. */
    adjustSale(orderId, input) {
      const u=currentUserRaw(); if(!u || !['owner','operator'].includes(u.role) || !u.companyId) throw new StoreError('forbidden');
      input=input||{};
      return transaction(d=>{
        const cid=u.companyId, money=(n)=>Math.round(n*100)/100, num=(v)=>{ const n=Number(v===undefined||v===null||v===''?0:v); return Number.isFinite(n)?n:0; };
        const o=d.orders.find(x=>x.id===orderId&&x.companyId===cid); if(!o||o.status!=='delivered') throw new StoreError('validation');
        const c=d.customers.find(x=>x.id===o.customerId&&x.companyId===cid); if(!c) throw new StoreError('validation');
        const today=localDate(); assertOpenMonth(d,cid,today); assertOpenMonth(d,cid,o.date);
        const merge=(a,b)=>{ const m=new Map(); (a||[]).concat(b||[]).forEach(x=>{ const k=m.get(x.batchId); if(k) k.qty=r3(k.qty+x.qty); else m.set(x.batchId,Object.assign({},x)); }); return Array.from(m.values()); };
        let retV=0, wstV=0, soldValue=0, any=false; const done=[];
        const lines=o.items.map((it,i)=>{
          const v=(input.lines||[])[i]||{}, accepted=r3(it.acceptedQty!=null?it.acceptedQty:it.qty);
          const ret=r3(Math.max(0,Math.min(accepted,num(v.goodReturn)))), waste=r3(Math.max(0,Math.min(accepted-ret,num(v.wastage)))), sold=r3(accepted-ret-waste);
          soldValue+=sold*it.price;
          if(!(ret>0||waste>0)) return it;
          any=true; retV+=ret*it.price; wstV+=waste*it.price; done.push({index:i,productId:it.productId,ret,waste});
          const line=Object.assign({},it,{acceptedQty:sold,goodReturnQty:r3((it.goodReturnQty||0)+ret),wastageQty:r3((it.wastageQty||0)+waste)});
          const p=d.products.find(x=>x.id===it.productId&&x.companyId===cid);
          if(Array.isArray(it.soldBatches)&&it.soldBatches.length){
            const sp=splitAlloc(it.soldBatches,sold,ret);
            sp.back.forEach(x=>{ const b=d.batches.find(y=>y.id===x.batchId&&y.companyId===cid); if(b) b.remaining=r3(b.remaining+x.qty); else newBatch(d,{companyId:cid,productId:it.productId,batchNo:'RETURN',date:today,source:'manual',qty:x.qty,unitCost:x.unitCost,note:'Return against '+o.number}); });
            line.soldBatches=sp.sold; line.returnBatches=merge(it.returnBatches,sp.back); line.wasteBatches=merge(it.wasteBatches,sp.lost);
            line.cost=allocCost(line.soldBatches); line.wasteCost=allocCost(line.wasteBatches);
          } else if(ret>0){
            const last=batchesOf(d,cid,it.productId).sort(fifo).pop();
            if(last){ last.remaining=r3(last.remaining+ret); last.qty=Math.max(last.qty,last.remaining); } else newBatch(d,{companyId:cid,productId:it.productId,batchNo:'RETURN',date:today,source:'manual',qty:ret,unitCost:Number(p&&p.costPrice)||0,note:'Return against '+o.number});
          }
          if(p) syncStock(d,cid,p.id);
          return line;
        });
        if(!any) throw new StoreError('validation',{items:'err_required'});
        const sub=Number(o.subtotal)>0?Number(o.subtotal):o.items.reduce((n,x)=>n+x.qty*x.price,0), oldNet=Number(o.netBill!=null?o.netBill:o.total)||0;
        const newNet=money(Math.max(0,Math.min(Number(o.total),Number(o.total)*(soldValue/(sub||1)))));
        const credit=money(Math.max(0,oldNet-newNet)), dueBefore=Math.max(0,Number(c.due)||0), excess=money(Math.max(0,credit-Math.min(dueBefore,credit)));
        const asked=input.refundAmount===undefined||input.refundAmount===null||input.refundAmount===''?excess:money(num(input.refundAmount));
        const refund=Math.min(credit,Math.max(excess,asked));
        const method=input.method||'cash';
        if(refund>0 && !isMethod(method,d.paymentAccounts.filter(a=>a.companyId===cid))) throw new StoreError('validation',{method:'err_required'});
        if(refund>0 && isRetired(d,cid,method)) throw new StoreError('validation',{method:'err_account_retired'});
        c.due=money(Math.max(0,(Number(c.due)||0)-credit+refund));
        o.items=lines; o.goodReturnValue=money((Number(o.goodReturnValue)||0)+retV); o.wastageValue=money((Number(o.wastageValue)||0)+wstV); o.netBill=newNet;
        if(refund>0){
          d.payments.push({id:uid('pay'),companyId:cid,orderId:o.id,customerId:c.id,method,amount:-refund,date:today,collectedBy:u.id,recordedBy:u.id,refund:true,note:'Refund for return / damage on '+o.number});
          o.paid=money(Math.max(0,(Number(o.paid)||0)-refund));
        }
        const entry={id:uid('sadj'),date:today,by:u.id,lines:done,returnValue:money(retV),wastageValue:money(wstV),billReduced:credit,creditToDue:money(credit-refund),refund,method:refund>0?method:'',note:text(input.note,300),at:new Date().toISOString()};
        o.adjustments=(Array.isArray(o.adjustments)?o.adjustments:[]).concat([entry]);
        return o;
      });
    },

    /* Owner / operator: send an order out with a delivery man.
       opts.lines = [{qty}] one per order line, in the order's line order: how much is really being sent (0 to the ordered quantity). Left out = send everything.
       If less is sent, the sent part stays on this order (with its own bill) and the unsent part becomes a NEW pending order for the same shop (field splitFrom), so nothing is lost and the shop can still get it later.
       opts.deliverOn = the day the delivery is planned for (today up to 30 days ahead; empty = today). It only feeds the delivery plan report; stock and the ledger still use the day of assigning. */
    assignDelivery(orderId, deliveryManId, opts) {
      const u=currentUserRaw(); if(!u || !['operator','owner'].includes(u.role)) throw new StoreError('forbidden');
      opts=opts||{};
      return transaction(d=>{
        const o=d.orders.find(x=>x.id===orderId&&x.companyId===u.companyId); const driver=d.users.find(x=>x.id===deliveryManId&&x.companyId===u.companyId&&x.role==='delivery'&&x.active); if(!o||!driver) throw new StoreError('validation'); if(o.status!=='pending') throw new StoreError('validation');
        const today=localDate(), r2=(n)=>Math.round((Number(n)||0)*100)/100;
        let deliverOn=today;
        if(opts.deliverOn!=null && opts.deliverOn!=='') {
          deliverOn=String(opts.deliverOn);
          const t=new Date(today+'T00:00:00'); t.setDate(t.getDate()+30); const maxD=t.getFullYear()+'-'+String(t.getMonth()+1).padStart(2,'0')+'-'+String(t.getDate()).padStart(2,'0');
          if(!/^\d{4}-\d{2}-\d{2}$/.test(deliverOn) || deliverOn<today || deliverOn>maxD) throw new StoreError('validation',{deliverOn:'err_deliver_date'});
        }
        const items=o.items||[];
        let sent=items.map(it=>it.qty);
        if(opts.lines!=null) {
          if(!Array.isArray(opts.lines) || opts.lines.length!==items.length) throw new StoreError('validation',{lines:'err_required'});
          sent=opts.lines.map((l,i)=>{ const raw=l?l.qty:undefined, x=(raw===''||raw==null)?NaN:Number(raw), q=r3(x); if(!Number.isFinite(x)||q<0||q>r3(items[i].qty)) throw new StoreError('validation',{lines:'err_send_qty'}); return q; });
          if(!sent.some(q=>q>0)) throw new StoreError('validation',{lines:'err_send_none'});
        }
        const partial=items.some((it,i)=>r3(sent[i])<r3(it.qty));
        let rest=null;
        if(partial) {
          const restItems=[], sentItems=[];
          items.forEach((it,i)=>{ const q=r3(sent[i]), left=r3(it.qty-q); if(q>0) sentItems.push(Object.assign({},it,{qty:q})); if(left>0) restItems.push(Object.assign({},it,{qty:left,allocations:undefined})); });
          restItems.forEach(x=>{ delete x.allocations; });
          const sub=Number(o.subtotal)||0, subS=r2(sentItems.reduce((n,x)=>n+x.qty*x.price,0)), subR=r2(sub-subS);
          const discS=sub>0?r2((Number(o.discount)||0)*subS/sub):0, discR=r2((Number(o.discount)||0)-discS);
          const vatS=(sub-(Number(o.discount)||0))>0?r2((Number(o.vat)||0)*(subS-discS)/(sub-(Number(o.discount)||0))):0, vatR=r2((Number(o.vat)||0)-vatS);
          const code=findCompany(d,u.companyId).code||'INV'; let stamp=Date.now(), number=code+'-'+String(stamp).slice(-8);
          while(d.orders.some(x=>x.companyId===u.companyId&&x.number===number)) { stamp+=1; number=code+'-'+String(stamp).slice(-8); }
          rest=Object.assign({},o,{id:uid('o'),number,items:restItems,subtotal:subR,discount:discR,vat:vatR,total:r2(Math.max(0,subR-discR+vatR)),status:'pending',deliveryManId:null,splitFrom:o.id,splitTo:undefined,deliverOn:undefined,assignedAt:undefined,assignedDate:undefined,createdAt:new Date().toISOString(),editedAt:undefined,editedBy:undefined,editCount:undefined});
          Object.keys(rest).forEach(k=>{ if(rest[k]===undefined) delete rest[k]; });
          o.items=sentItems; o.subtotal=subS; o.discount=discS; o.vat=vatS; o.total=r2(Math.max(0,subS-discS+vatS)); o.splitTo=rest.id;
        }
        /* Planning only: stock is checked here but NOT taken out. It goes down later, when the owner / operator confirms on the Delivery start page (startDelivery). */
        const reserved=plannedQty(d,u.companyId), want={}; o.items.forEach(it=>{ want[it.productId]=r3((want[it.productId]||0)+it.qty); });
        Object.keys(want).forEach(pid=>{ const p=d.products.find(x=>x.id===pid&&x.companyId===u.companyId); if(!p||r3((Number(p.stock)||0)-(reserved[pid]||0))<want[pid]) throw new StoreError('validation',{stock:'err_stock'}); });
        o.deliveryManId=driver.id; o.status='assigned'; o.plannedAt=new Date().toISOString(); o.deliverOn=deliverOn;
        if(rest) d.orders.push(rest);
        return o;
      });
    },
    /* Planning screens: for every product, the stock in hand, the quantity already planned (promised, not yet out) and what is still free to plan. */
    planAvailability() {
      const u=currentUserRaw(); if(!u || !['operator','owner'].includes(u.role)) throw new StoreError('forbidden');
      const m=plannedQty(db,u.companyId);
      return clone(db.products.filter(p=>p.companyId===u.companyId).map(p=>{ const stock=r3(Number(p.stock)||0), planned=r3(m[p.id]||0); return {productId:p.id,stock,planned,free:r3(Math.max(0,stock-planned))}; }));
    },
    /* Delivery Plan page: plan several pending orders at once (whole orders, no split). All or nothing.
       input = { orderIds:[...], deliveryManId, deliverOn }  deliverOn: today up to 30 days ahead (empty = today). Stock is checked against what is still free to plan (stock minus already planned), not taken. */
    planDelivery(input) {
      const u=currentUserRaw(); if(!u || !['operator','owner'].includes(u.role)) throw new StoreError('forbidden');
      input=input||{};
      return transaction(d=>{
        const cid=u.companyId, today=localDate();
        const driver=d.users.find(x=>x.id===input.deliveryManId&&x.companyId===cid&&x.role==='delivery'&&x.active); if(!driver) throw new StoreError('validation',{driver:'err_required'});
        const ids=input.orderIds; if(!Array.isArray(ids)||!ids.length||new Set(ids).size!==ids.length) throw new StoreError('validation',{orders:'err_required'});
        const deliverOn=checkPlanDay(input.deliverOn,today);
        const rows=ids.map(id=>d.orders.find(o=>o.id===id&&o.companyId===cid&&o.status==='pending'&&!o.direct)); if(rows.some(o=>!o)) throw new StoreError('validation');
        const reserved=plannedQty(d,cid), want={}; rows.forEach(o=>(o.items||[]).forEach(it=>{ want[it.productId]=r3((want[it.productId]||0)+it.qty); }));
        Object.keys(want).forEach(pid=>{ const p=d.products.find(x=>x.id===pid&&x.companyId===cid); if(!p||r3((Number(p.stock)||0)-(reserved[pid]||0))<want[pid]) throw new StoreError('validation',{stock:'err_stock'}); });
        const now=new Date().toISOString();
        rows.forEach(o=>{ o.status='assigned'; o.deliveryManId=driver.id; o.deliverOn=deliverOn; o.plannedAt=now; });
        return rows;
      });
    },
    /* Delivery Plan page: change the delivery man and / or the day of planned (not yet started) orders. */
    replanDelivery(input) {
      const u=currentUserRaw(); if(!u || !['operator','owner'].includes(u.role)) throw new StoreError('forbidden');
      input=input||{};
      return transaction(d=>{
        const cid=u.companyId, today=localDate();
        const ids=input.orderIds; if(!Array.isArray(ids)||!ids.length||new Set(ids).size!==ids.length) throw new StoreError('validation',{orders:'err_required'});
        let driver=null; if(input.deliveryManId){ driver=d.users.find(x=>x.id===input.deliveryManId&&x.companyId===cid&&x.role==='delivery'&&x.active); if(!driver) throw new StoreError('validation',{driver:'err_required'}); }
        const deliverOn=(input.deliverOn==null||input.deliverOn==='')?null:checkPlanDay(input.deliverOn,today);
        if(!driver&&!deliverOn) throw new StoreError('validation');
        const rows=ids.map(id=>d.orders.find(o=>o.id===id&&o.companyId===cid&&o.status==='assigned')); if(rows.some(o=>!o)) throw new StoreError('validation');
        rows.forEach(o=>{ if(driver) o.deliveryManId=driver.id; if(deliverOn) o.deliverOn=deliverOn; });
        return rows;
      });
    },
    /* Owner / operator: take a planned order back (status "assigned" -> "pending"). Nothing to undo: stock was never taken out. */
    unassignDelivery(orderId) {
      const u=currentUserRaw(); if(!u || !['operator','owner'].includes(u.role)) throw new StoreError('forbidden');
      return transaction(d=>{
        const o=d.orders.find(x=>x.id===orderId&&x.companyId===u.companyId); if(!o||o.status!=='assigned') throw new StoreError('validation');
        o.status='pending'; o.deliveryManId=null; delete o.deliverOn; delete o.plannedAt;
        return o;
      });
    },
    /* Delivery start page data: for every delivery man with planned (assigned) orders due on or before `date` (default today):
       the orders and the total of each product, with the stock in hand and the shortage (if any). Owner / operator only. */
    dispatchSummary(input) {
      const u=currentUserRaw(); if(!u || !['operator','owner'].includes(u.role)) throw new StoreError('forbidden');
      input=input||{}; const today=localDate(), date=input.date==null||input.date===''?today:String(input.date);
      if(!/^\d{4}-\d{2}-\d{2}$/.test(date)) throw new StoreError('validation',{date:'err_required'});
      const cid=u.companyId, dayOf=(o)=>o.deliverOn||o.assignedDate||o.date;
      const rows=db.orders.filter(o=>o.companyId===cid&&o.status==='assigned'&&o.deliveryManId&&dayOf(o)<=date);
      const men={};
      rows.forEach(o=>{ const m=men[o.deliveryManId]=men[o.deliveryManId]||{deliveryManId:o.deliveryManId,orders:[],products:{}};
        m.orders.push({id:o.id,number:o.number,customerId:o.customerId,total:Number(o.total)||0,deliverOn:dayOf(o),late:dayOf(o)<date,items:(o.items||[]).map(it=>({productId:it.productId,qty:it.qty,price:it.price}))});
        (o.items||[]).forEach(it=>{ m.products[it.productId]=r3((m.products[it.productId]||0)+it.qty); }); });
      const stockOf=(pid)=>{ const p=db.products.find(x=>x.id===pid&&x.companyId===cid); return p?r3(Number(p.stock)||0):0; };
      const drivers=Object.keys(men).map(id=>{ const m=men[id];
        const products=Object.keys(m.products).map(pid=>{ const need=m.products[pid], have=stockOf(pid); return {productId:pid,qty:need,stock:have,short:r3(Math.max(0,need-have))}; });
        m.orders.sort((a,b)=>a.deliverOn.localeCompare(b.deliverOn)||a.number.localeCompare(b.number));
        return {deliveryManId:id,orderCount:m.orders.length,total:Math.round(m.orders.reduce((n,o)=>n+o.total,0)*100)/100,orders:m.orders,products,enough:!products.some(x=>x.short>0)};
      }).sort((a,b)=>a.deliveryManId.localeCompare(b.deliveryManId));
      return clone({date,drivers});
    },
    /* Owner / operator CONFIRMS: this delivery man goes out now. Stock goes down here (oldest batches first), the planned orders become "out for delivery".
       input = { deliveryManId, orderIds? }  orderIds left out = all of his planned orders due today or earlier; a list = only those.
       All or nothing: if stock is not enough for the orders together, nothing changes. */
    startDelivery(input) {
      const u=currentUserRaw(); if(!u || !['operator','owner'].includes(u.role)) throw new StoreError('forbidden');
      input=input||{};
      return transaction(d=>{
        const cid=u.companyId, today=localDate();
        const driver=d.users.find(x=>x.id===input.deliveryManId&&x.companyId===cid&&x.role==='delivery'&&x.active); if(!driver) throw new StoreError('validation');
        assertOpenMonth(d,cid,today);
        const dayOf=(o)=>o.deliverOn||o.assignedDate||o.date;
        const due=d.orders.filter(o=>o.companyId===cid&&o.status==='assigned'&&o.deliveryManId===driver.id&&dayOf(o)<=today);
        let pick=due;
        if(input.orderIds!=null){
          if(!Array.isArray(input.orderIds)||!input.orderIds.length||new Set(input.orderIds).size!==input.orderIds.length) throw new StoreError('validation');
          pick=input.orderIds.map(id=>due.find(o=>o.id===id)); if(pick.some(o=>!o)) throw new StoreError('validation');
        }
        if(!pick.length) throw new StoreError('validation',{orders:'err_required'});
        const need={}; pick.forEach(o=>(o.items||[]).forEach(it=>{ need[it.productId]=r3((need[it.productId]||0)+it.qty); }));
        Object.keys(need).forEach(pid=>{ const p=d.products.find(x=>x.id===pid&&x.companyId===cid); if(!p||r3(Number(p.stock)||0)<need[pid]) throw new StoreError('validation',{stock:'err_stock'}); });
        const now=new Date().toISOString();
        pick.forEach(o=>{
          o.items.forEach(it=>{ const al=allocateFIFO(d,cid,it.productId,it.qty); if(!al) throw new StoreError('validation',{stock:'err_stock'}); it.allocations=al; });
          o.status='out_for_delivery'; o.assignedAt=now; o.assignedDate=today; o.dispatchedAt=now; o.dispatchedBy=u.id;
        });
        return pick;
      });
    },
    /* Delivery plan: how much of each product is out for delivery on the days from..to (the planned delivery day), in total and per delivery man.
       Owner / operator see everybody (or one delivery man); a delivery man sees only his own. Counts orders still out for delivery. */
    deliveryPlan(input) {
      const u=currentUserRaw(); if(!u || !u.companyId || !['owner','operator','delivery'].includes(u.role)) throw new StoreError('forbidden');
      input=input||{}; const today=localDate();
      const from=input.from==null||input.from===''?today:String(input.from), to=input.to==null||input.to===''?from:String(input.to), re=/^\d{4}-\d{2}-\d{2}$/;
      if(!re.test(from)||!re.test(to)||from>to) throw new StoreError('validation',{from:'err_required'});
      const only=u.role==='delivery'?u.id:(input.deliveryManId||'');
      const dayOf=(o)=>o.deliverOn||o.assignedDate||String(o.assignedAt||'').slice(0,10)||o.date;
      const orders=db.orders.filter(o=>o.companyId===u.companyId&&(o.status==='out_for_delivery'||o.status==='assigned')&&o.deliveryManId&&(!only||o.deliveryManId===only)&&dayOf(o)>=from&&dayOf(o)<=to);
      const total={}, men={};
      orders.forEach(o=>{ const m=men[o.deliveryManId]=men[o.deliveryManId]||{deliveryManId:o.deliveryManId,orders:0,products:{}}; m.orders++;
        (o.items||[]).forEach(it=>{ total[it.productId]=r3((total[it.productId]||0)+it.qty); m.products[it.productId]=r3((m.products[it.productId]||0)+it.qty); }); });
      const list=(obj)=>Object.keys(obj).map(id=>({productId:id,qty:obj[id]}));
      return clone({from,to,orders:orders.length,products:list(total),drivers:Object.keys(men).map(id=>({deliveryManId:id,orders:men[id].orders,products:list(men[id].products)}))});
    },
    /* Delivery man: record what was delivered / returned / wasted and the payment received, for his own order. */
    reconcileDelivery(orderId, input) {
      const u=currentUserRaw(); if(!u || u.role!=='delivery') throw new StoreError('forbidden');
      return transaction(d=>{
        const o=d.orders.find(x=>x.id===orderId&&x.companyId===u.companyId&&x.deliveryManId===u.id);
        if(!o || o.status!=='out_for_delivery') throw new StoreError('validation');
        assertOpenMonth(d,u.companyId,localDate());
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
      input=input||{};
      return transaction(d=>{
        const cid=u.companyId;
        const driver=d.users.find(x=>x.id===(input||{}).deliveryManId&&x.companyId===cid&&x.role==='delivery'); if(!driver) throw new StoreError('validation');
        const date=/^\d{4}-\d{2}-\d{2}$/.test(input.date||'')?input.date:localDate();
        if(date>localDate()) throw new StoreError('date_future');   // a settlement cannot be dated after today
        assertOpenMonth(d,cid,date);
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
        applySettlementBody(d,u,driver,st.date,input||{},st,before.orders.map(x=>x.method).filter(Boolean));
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
      input = input || {};
      // A sales representative can only add a NEW shop, always assigned to themself, with no opening due.
      if (isRep) { if (input.id) throw new StoreError('forbidden'); input = Object.assign({}, input, { salesmanId: u.id, openingDue: 0 }); }
      return transaction((d) => {
        const row = input.id ? d.customers.find((x) => x.id === input.id && x.companyId === u.companyId) : null;
        if (input.id && !row) throw new StoreError('not_found');
        if (row && row.walkIn) throw new StoreError('walkin_locked');   // the cash-sale bucket is system-made and is never edited into a shop
        const shopEn = text(input.shopEn, 120), shopBn = text(input.shopBn, 120), phone = normalizePhone(input.phone);
        const errors = {};
        if (!shopEn) errors.shopEn = 'err_required';
        if (!isValidPhone(phone)) errors.phone = 'err_phone';
        else if (d.customers.some((x) => x.companyId === u.companyId && x.phone === phone && (!row || x.id !== row.id))) errors.phone = 'err_shop_phone_taken';
        const salesman = d.users.find((x) => x.id === input.salesmanId && x.companyId === u.companyId && x.role === 'salesman');
        if (!salesman || (!salesman.active && !(row && row.salesmanId === salesman.id))) errors.salesmanId = 'err_required';
        const openingDue = Math.round(Number(input.openingDue === '' || input.openingDue == null ? 0 : input.openingDue) * 100) / 100;
        if (row && u.role !== 'owner' && Number.isFinite(openingDue) && openingDue !== (Number(row.openingDue) || 0)) throw new StoreError('forbidden');   // owner decision: only the owner changes an opening balance
        if (!Number.isFinite(openingDue) || openingDue < 0) errors.openingDue = 'err_due_invalid';
        // Lowering the opening balance below what the shop has already paid / been credited would leave an advance the screen cannot show.
        else if (row && (Number(row.due) || 0) + (openingDue - (Number(row.openingDue) || 0)) < -0.005) errors.openingDue = 'err_opening_below_paid';
        if (Object.keys(errors).length) throw new StoreError('validation', errors);
        // A new shop's opening due is posted to the ledger today, so it cannot be added while this month is closed in Accounts.
        if (!row && openingDue > 0 && d.accountClosures.some((x) => x.companyId === u.companyId && x.month === localDate().slice(0, 7))) throw new StoreError('ledger_closed');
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
        .forEach((p) => { const amt = Number(p.amount) || 0; if (p.refund === true || amt < 0) rows.push({ id: p.id, date: p.date, type: 'refund', ref: p.method, note: p.note || '', debit: -amt, credit: 0 }); else rows.push({ id: p.id, date: p.date, type: 'payment', ref: p.method, note: p.note || '', debit: 0, credit: amt }); });   // a refund paid back to the shop is its own line
      // Write-offs and old-sale returns also lower the due; show them as their own lines instead of one unexplained adjustment.
      (db.badDebts || []).filter((x) => x.companyId === u.companyId && x.customerId === c.id)
        .forEach((x) => rows.push({ id: x.id, date: x.date, type: 'writeoff', ref: '', note: x.note || '', debit: 0, credit: Number(x.amount) || 0 }));
      (db.settlements || []).filter((s) => s.companyId === u.companyId).forEach((s) => (s.adjustments || [])
        .filter((a) => a.customerId === c.id && Number(a.applied) > 0)
        .forEach((a) => rows.push({ id: a.id, date: s.date, type: 'oldreturn', ref: s.number, note: a.kind, debit: 0, credit: Number(a.applied) || 0 })));
      const rank = { bill: 0, payment: 1, refund: 1, writeoff: 2, oldreturn: 3 };
      rows.sort((a, b) => a.date.localeCompare(b.date) || (a.type === b.type ? String(a.id).localeCompare(String(b.id)) : rank[a.type] - rank[b.type]));
      const opening = Number(c.openingDue) || 0;
      let balance = opening;
      rows.forEach((r) => { balance += r.debit - r.credit; r.balance = Math.round(balance * 100) / 100; });
      const due = Number(c.due) || 0, gap = Math.round((due - balance) * 100) / 100;
      if (Math.abs(gap) >= 0.01) rows.push({ id: 'adj', date: localDate(), type: 'adjustment', ref: '', note: '', debit: gap > 0 ? gap : 0, credit: gap < 0 ? -gap : 0, balance: due });
      return clone({ opening, due, billed: rows.filter((r) => r.type === 'bill').reduce((n, r) => n + r.debit, 0), collected: rows.filter((r) => r.type === 'payment').reduce((n, r) => n + r.credit, 0) - rows.filter((r) => r.type === 'refund').reduce((n, r) => n + r.debit, 0), rows });
    },
    /** Collect money from a shop against its due. Amount is rounded to the paisa; date may not be in the future or in a closed month;
        the method must be a real one of THIS company; a delivery man may only collect from a shop he delivered to. */
    collectCustomerDue(customerId, input) {
      const u=currentUserRaw(); if(!u || !['operator','owner','delivery'].includes(u.role)) throw new StoreError('forbidden');
      input=input||{};
      return transaction(d=>{
        const cid=u.companyId, money=(n)=>Math.round(n*100)/100;
        const c=d.customers.find(x=>x.id===customerId&&x.companyId===cid), amount=money(Number(input.amount));
        if(!c) throw new StoreError('validation',{amount:'err_amount_exceeds_due'});
        if(u.role==='delivery' && !d.orders.some(o=>o.companyId===cid&&o.customerId===c.id&&o.deliveryManId===u.id)) throw new StoreError('forbidden');
        if(!Number.isFinite(amount)||amount<=0) throw new StoreError('validation',{amount:'err_required'});
        if(amount>money(Number(c.due)||0)) throw new StoreError('validation',{amount:'err_amount_exceeds_due'});
        const today=localDate(), date=input.date==null||input.date===''?today:String(input.date);
        if(!/^\d{4}-\d{2}-\d{2}$/.test(date)) throw new StoreError('validation',{date:'err_required'});
        if(date>today) throw new StoreError('validation',{date:'err_date_future'});
        assertOpenMonth(d,cid,date);
        const method=input.method==null||input.method===''?'cash':String(input.method);
        if(!isMethod(method,(d.paymentAccounts||[]).filter(a=>a.companyId===cid))) throw new StoreError('validation',{method:'err_required'});
        if(isRetired(d,cid,method)) throw new StoreError('validation',{method:'err_account_retired'});
        c.due=money(Math.max(0,(Number(c.due)||0)-amount));
        const p={id:uid('pay'),companyId:cid,orderId:null,customerId:c.id,method,amount,date,collectedBy:u.id,note:text(input.note,300)}; d.payments.push(p); return p;
      });
    },

    /* Utilities & depreciation: tenant-scoped accounting inputs, editable until month close. */
    accountMonth(month) {
      authorize('employee.manage'); const u=currentUserRaw();
      if(!/^\d{4}-\d{2}$/.test(month||'')) throw new StoreError('validation');
      transaction(d=>{
        if(d.accountClosures.some(x=>x.companyId===u.companyId&&x.month===month)) return;
        if(month>localDate().slice(0,7)) return;   // only LOOKING at a month that has not started: no bills, no depreciation are created for it
        d.utilityTemplates.filter(t=>t.companyId===u.companyId&&t.active&&(t.type||'fixed')==='fixed'&&month>=(t.startMonth||String(t.createdAt||'').slice(0,7)||month)).forEach(t=>{
          if(!d.utilityCosts.some(x=>x.companyId===u.companyId&&x.templateId===t.id&&x.month===month)) d.utilityCosts.push({id:uid('util'),companyId:u.companyId,templateId:t.id,name:t.name,nameBn:t.nameBn,month,date:month+'-01',amount:round2(t.amount),method:t.method,note:t.description||'',kind:'recurring',createdAt:new Date().toISOString()});
        });
        d.fixedAssets.filter(a=>a.companyId===u.companyId&&a.active).forEach(a=>{
          if(a.purchaseDate.slice(0,7)<=month&&!d.depreciationEntries.some(x=>x.companyId===u.companyId&&x.assetId===a.id&&x.month===month)){
            const depreciated=d.depreciationEntries.filter(x=>x.companyId===u.companyId&&x.assetId===a.id&&x.month<month).reduce((sum,x)=>sum+Number(x.amount||0),0);
            const amount=a.rateMode==='percent'?Number(a.purchaseCost)*Number(a.ratePercent)/100:Number(a.monthlyAmount);
            d.depreciationEntries.push({id:uid('dep'),companyId:u.companyId,assetId:a.id,month,date:month+'-01',amount:round2(Math.min(Math.max(0,Number(a.purchaseCost)-depreciated),Math.max(0,amount))),note:'Auto-generated monthly depreciation',generated:true,createdAt:new Date().toISOString()});
          }
        });
      });
      return this.accountingMonth(month);
    },
    accountingMonth(month) { authorize('employee.manage'); const u=currentUserRaw(); return clone({utilities:db.utilityCosts.filter(x=>x.companyId===u.companyId&&x.month===month),templates:db.utilityTemplates.filter(x=>x.companyId===u.companyId),assets:db.fixedAssets.filter(x=>x.companyId===u.companyId),depreciation:db.depreciationEntries.filter(x=>x.companyId===u.companyId&&x.month===month),closed:db.accountClosures.some(x=>x.companyId===u.companyId&&x.month===month)}); },
    /* Bills, fixed assets and depreciation. Every amount is saved to the paisa, no date or month is in the future, money can only leave a pocket this company
       holds and that is switched on, and nothing is saved into (or moved out of) a closed month. Old rows that already use a switched-off account stay editable. */
    saveUtilityTemplate(input) {
      input = input || {}; authorize('employee.manage'); const u = currentUserRaw();
      return transaction((d) => {
        const cid = u.companyId, row = input.id ? d.utilityTemplates.find((x) => x.id === input.id && x.companyId === cid) : null;
        if (input.id && !row) throw new StoreError('validation');
        const errors = {}, name = text(input.name, 100), type = input.type === 'monthly' ? 'monthly' : 'fixed', amount = round2(input.amount || 0);
        if (!name) errors.name = 'err_required';
        if (!Number.isFinite(amount) || amount < 0 || (type === 'fixed' && amount <= 0) || (Number(input.amount) > 0 && amount === 0)) errors.amount = 'err_required';
        const rawStart = input.startMonth === undefined || input.startMonth === null ? '' : String(input.startMonth);
        if (rawStart !== '' && !/^\d{4}-\d{2}$/.test(rawStart)) errors.startMonth = 'err_required';   // a broken month is refused, never turned into this month
        const start = rawStart !== '' ? rawStart : ((row && row.startMonth) || localDate().slice(0, 7));
        if (!row || String(input.method) !== row.method) { const mp = payMethodProblem(d, cid, input.method); if (mp) errors.method = mp; }
        if (Object.keys(errors).length) throw new StoreError('validation', errors);
        const v = { name, nameBn: text(input.nameBn, 100) || name, description: text(input.description, 300), type, startMonth: start, amount, method: input.method, active: input.active !== false };
        if (row) Object.assign(row, v); else { const x = Object.assign({ id: uid('ut'), companyId: cid, createdAt: new Date().toISOString() }, v); d.utilityTemplates.push(x); return x; }
        return row;
      });
    },
    saveUtilityCost(input) {
      input = input || {}; authorize('employee.manage'); const u = currentUserRaw();
      return transaction((d) => {
        const cid = u.companyId, today = localDate(), row = input.id ? d.utilityCosts.find((x) => x.id === input.id && x.companyId === cid) : null;
        if (input.id && !row) throw new StoreError('validation');
        const errors = {}, month = text(input.month, 7), unpaid = input.status === 'unpaid';
        const tid = input.templateId === undefined ? (row ? row.templateId : null) : (input.templateId || null), tpl = tid ? d.utilityTemplates.find((x) => x.id === tid && x.companyId === cid) : null;
        if (tid && !tpl) throw new StoreError('validation');
        const name = text(input.name, 100) || (tpl ? tpl.name : ''), amount = round2(input.amount);
        if (!name) errors.name = 'err_required';
        if (!Number.isFinite(amount) || amount < 0 || (Number(input.amount) > 0 && amount === 0)) errors.amount = 'err_required';
        if (!/^\d{4}-\d{2}$/.test(month)) errors.month = 'err_required'; else if (month > nextMonthOf() && !(row && month === row.month)) errors.month = 'err_month_too_far';   // this month or next month (booking ahead is allowed)
        const rawDate = input.date === undefined || input.date === null ? '' : String(input.date), date = rawDate !== '' ? rawDate : ((row && row.date) || (month + '-01' > today ? today : month + '-01'));   // booking ahead: the default day is today, never a future day
        if (!/^\d{4}-\d{2}-\d{2}$/.test(date)) errors.date = 'err_required'; else if (date > today && !(row && date === row.date)) errors.date = 'err_date_future';
        const method = unpaid ? '' : String(input.method == null ? '' : input.method);
        if (!unpaid && (!row || row.status === 'unpaid' || method !== row.method)) { const mp = payMethodProblem(d, cid, method); if (mp) errors.method = mp; }
        if (Object.keys(errors).length) throw new StoreError('validation', errors);
        assertOpenMonth(d, cid, month); if (row) assertOpenMonth(d, cid, row.month);
        if (!unpaid) {   // cash leaves on the day paid: that day must be in an open month too (unless this edit leaves the payment as it was)
          const wasPaid = row && row.status !== 'unpaid', payDay = (wasPaid && row.paidDate) || date;
          if (!(wasPaid && method === row.method && amount === round2(row.amount) && payDay === (row.paidDate || row.date))) assertOpenMonth(d, cid, payDay);
        }
        const v = { name, nameBn: text(input.nameBn, 100) || (tpl ? tpl.nameBn : name), month, date, amount, method, status: unpaid ? 'unpaid' : 'paid', paidDate: unpaid ? '' : ((row && row.paidDate) || ''), note: text(input.note, 500), kind: tpl ? ((tpl.type || 'fixed') === 'fixed' ? 'recurring' : 'variable') : 'oneoff', templateId: tpl ? tpl.id : null };
        if (row) Object.assign(row, v); else { const x = Object.assign({ id: uid('util'), companyId: cid, createdAt: new Date().toISOString() }, v); d.utilityCosts.push(x); return x; }
        return row;
      });
    },
    saveFixedAsset(input) {
      input = input || {}; authorize('employee.manage'); const u = currentUserRaw();
      return transaction((d) => {
        const cid = u.companyId, today = localDate(), row = input.id ? d.fixedAssets.find((x) => x.id === input.id && x.companyId === cid) : null;
        if (input.id && !row) throw new StoreError('validation');
        const errors = {}, name = text(input.name, 100), cost = round2(input.purchaseCost), mode = input.rateMode === 'percent' ? 'percent' : 'amount', amount = round2(input.monthlyAmount || 0), rate = Number(input.ratePercent || 0);
        if (!name) errors.name = 'err_required';
        if (!Number.isFinite(cost) || cost <= 0) errors.purchaseCost = 'err_required';
        else if (row && cost < round2(d.depreciationEntries.filter((x) => x.companyId === cid && x.assetId === row.id).reduce((n, x) => n + (Number(x.amount) || 0), 0)) - 0.004) errors.purchaseCost = 'err_asset_below_dep';   // the cost cannot drop below what is already written off
        const pdate = input.purchaseDate === undefined || input.purchaseDate === null ? '' : String(input.purchaseDate);
        if (!/^\d{4}-\d{2}-\d{2}$/.test(pdate)) errors.purchaseDate = 'err_required'; else if (pdate > today && !(row && pdate === row.purchaseDate)) errors.purchaseDate = 'err_date_future';
        if (mode === 'percent') { if (!Number.isFinite(rate) || rate <= 0 || rate > 100) errors.ratePercent = 'err_required'; }
        else if (!Number.isFinite(amount) || amount <= 0) errors.monthlyAmount = 'err_required';
        const payMode = ['account', 'owner', 'opening'].includes(input.payMode) ? input.payMode : (row && row.payMode) || 'opening', payMethod = payMode === 'account' ? String(input.payMethod || '') : '';
        if (payMode === 'account') {
          const same = row && row.payMode === 'account' && row.payMethod === payMethod;   // an old asset keeps the account it was bought from
          const mp = same ? (cashPockets(d, cid).includes(payMethod) ? '' : 'err_required') : payMethodProblem(d, cid, payMethod); if (mp) errors.payMethod = mp;   // this company's own, switched-on account
        }
        if (Object.keys(errors).length) throw new StoreError('validation', errors);
        assertOpenMonth(d, cid, pdate); if (row) assertOpenMonth(d, cid, row.purchaseDate);
        const v = { name, nameBn: text(input.nameBn, 100) || name, purchaseCost: cost, purchaseDate: pdate, monthlyAmount: amount, ratePercent: Number.isFinite(rate) ? rate : 0, rateMode: mode, active: input.active !== false, payMode, payMethod };
        if (row) Object.assign(row, v); else { const x = Object.assign({ id: uid('asset'), companyId: cid, createdAt: new Date().toISOString() }, v); d.fixedAssets.push(x); return x; }
        return row;
      });
    },
    saveDepreciationEntry(input) {
      input = input || {}; authorize('employee.manage'); const u = currentUserRaw();
      return transaction((d) => {
        const cid = u.companyId, today = localDate(), row = input.id ? d.depreciationEntries.find((x) => x.id === input.id && x.companyId === cid) : null;
        if (input.id && !row) throw new StoreError('validation');
        const asset = d.fixedAssets.find((x) => x.id === (input.assetId || (row && row.assetId)) && x.companyId === cid);
        if (!asset) throw new StoreError('validation', { assetId: 'err_required' });
        const errors = {}, amount = round2(input.amount), month = text(input.month || (row && row.month), 7);
        if (!Number.isFinite(amount) || amount < 0 || (Number(input.amount) > 0 && amount === 0)) errors.amount = 'err_required';
        if (!/^\d{4}-\d{2}$/.test(month)) errors.month = 'err_required';
        else if (month > nextMonthOf() && !(row && month === row.month)) errors.month = 'err_month_too_far';
        else if (month < String(asset.purchaseDate || '').slice(0, 7) && !(row && month === row.month)) errors.month = 'err_dep_before_purchase';
        if (Number.isFinite(amount) && !errors.amount) {   // all depreciation of one asset together can never be more than its cost (making an entry smaller is always allowed)
          const others = d.depreciationEntries.filter((x) => x.companyId === cid && x.assetId === asset.id && (!row || x.id !== row.id)).reduce((n, x) => n + (Number(x.amount) || 0), 0);
          if (round2(others + amount) > round2(asset.purchaseCost) + 0.004 && !(row && amount <= round2(row.amount))) errors.amount = 'err_dep_over_cost';
        }
        if (Object.keys(errors).length) throw new StoreError('validation', errors);
        assertOpenMonth(d, cid, month); if (row) assertOpenMonth(d, cid, row.month);
        const v = { assetId: asset.id, month, date: /^\d{4}-\d{2}-\d{2}$/.test(input.date || '') ? input.date : month + '-01', amount, note: text(input.note, 500), generated: false };
        if (row) Object.assign(row, v); else { const x = Object.assign({ id: uid('dep'), companyId: cid, createdAt: new Date().toISOString() }, v); d.depreciationEntries.push(x); return x; }
        return row;
      });
    },
    monthlyAccountStatement(month) {
      const u=currentUserRaw(); if(!u||u.role!=='owner') throw new StoreError('forbidden');
      if(!/^\d{4}-\d{2}$/.test(month||'')) throw new StoreError('validation');
      const end=month+'-31', inMonth=x=>String(x.date||'').slice(0,7)===month;
      const company=findCompany(db,u.companyId), methods=cashPockets(db,u.companyId);
      const orders=db.orders.filter(x=>x.companyId===u.companyId&&x.status==='delivered'&&String(x.date||'').slice(0,7)===month);
      const netSales=orders.reduce((sum,o)=>sum+Math.max(0,Number(o.subtotal||0)-Number(o.discount||0)),0);
      const unitAvg=(it)=>{const p=db.products.find(x=>x.id===it.productId&&x.companyId===u.companyId);const {q,c}=boughtOf(db.purchases.filter(x=>x.companyId===u.companyId),it.productId,end);return q?c/q:Number(p&&p.costPrice||0);};
      const cogs=orders.reduce((sum,o)=>sum+(o.items||[]).reduce((n,it)=>n+(it.cost!=null?Number(it.cost):Number(it.acceptedQty!=null?it.acceptedQty:it.qty||0)*unitAvg(it)),0),0);
      const wastage=orders.reduce((sum,o)=>sum+(o.items||[]).reduce((n,it)=>n+(it.wasteCost!=null?Number(it.wasteCost):Number(it.wastageQty||0)*unitAvg(it)),0),0);
      const salaries=db.salaryPayouts.filter(x=>x.companyId===u.companyId&&x.month===month).reduce((n,x)=>n+Number(x.netPayable||0),0);
      const advances=db.salaryAdvances.filter(x=>x.companyId===u.companyId&&inMonth(x)).reduce((n,x)=>n+Number(x.amount||0),0);
      const utilities=db.utilityCosts.filter(x=>x.companyId===u.companyId&&x.month===month).reduce((n,x)=>n+Number(x.amount||0),0);
      const depreciation=db.depreciationEntries.filter(x=>x.companyId===u.companyId&&x.month===month).reduce((n,x)=>n+Number(x.amount||0),0);
      const paymentBalances=methods.map(method=>{const inflow=db.payments.filter(x=>x.companyId===u.companyId&&x.method===method&&inMonth(x)).reduce((n,x)=>n+Number(x.amount||0),0);const trIn=db.accountTransfers.filter(x=>x.companyId===u.companyId&&x.toMethod===method&&inMonth(x)).reduce((n,x)=>n+Number(x.amount||0),0), trOut=db.accountTransfers.filter(x=>x.companyId===u.companyId&&x.fromMethod===method&&inMonth(x)).reduce((n,x)=>n+Number(x.amount||0),0), partnerOut=db.partnerDistributions.filter(x=>x.companyId===u.companyId&&x.method===method&&inMonth(x)).reduce((n,x)=>n+Number(x.amount||0),0);const supplierIn=db.supplierRefunds.filter(x=>x.companyId===u.companyId&&x.method===method&&inMonth(x)).reduce((n,x)=>n+Number(x.amount||0),0);const stockOut=db.supplierPayments.filter(x=>x.companyId===u.companyId&&x.method===method&&inMonth(x)).reduce((n,x)=>n+Number(x.amount||0),0);const salaryOut=db.salaryPayouts.filter(x=>x.companyId===u.companyId&&x.method===method&&String(x.date||(x.month?x.month+'-01':'')).slice(0,7)===month).reduce((n,x)=>n+Number(x.netPayable||0),0);const advanceOut=db.salaryAdvances.filter(x=>x.companyId===u.companyId&&x.method===method&&inMonth(x)).reduce((n,x)=>n+Number(x.amount||0),0);const utilityOut=db.utilityCosts.filter(x=>x.companyId===u.companyId&&x.status!=='unpaid'&&x.method===method&&String(x.paidDate||x.date||(x.month?x.month+'-01':'')).slice(0,7)===month).reduce((n,x)=>n+Number(x.amount||0),0);const ownerOut=db.ownerWithdrawals.filter(x=>x.companyId===u.companyId&&x.method===method&&inMonth(x)).reduce((n,x)=>n+Number(x.amount||0),0);const vatOut=db.vatPayments.filter(x=>x.companyId===u.companyId&&x.method===method&&inMonth(x)).reduce((n,x)=>n+Number(x.amount||0),0), capIn=db.ownerCapital.filter(x=>x.companyId===u.companyId&&x.method===method&&inMonth(x)).reduce((n,x)=>n+Number(x.amount||0),0), assetOut=db.fixedAssets.filter(x=>x.companyId===u.companyId&&x.payMode==='account'&&x.payMethod===method&&inMonth({date:x.purchaseDate})).reduce((n,x)=>n+Number(x.purchaseCost||0),0);return {method,capIn,assetOut,vatOut,inflow:inflow+supplierIn+trIn+capIn,supplierIn,trIn,trOut,partnerOut,stockOut,salaryOut,advanceOut,utilityOut,ownerOut,outflow:stockOut+salaryOut+advanceOut+utilityOut+trOut+partnerOut+ownerOut+assetOut+vatOut,net:inflow+supplierIn+trIn+capIn-trOut-partnerOut-ownerOut-assetOut-vatOut-stockOut-salaryOut-advanceOut-utilityOut};});
      ensureLedger(u.companyId);
      const inc=buildAccountReports(db,u.companyId,month).income;   // same figures as the Income Statement
      const closure=db.accountClosures.find(x=>x.companyId===u.companyId&&x.month===month)||null;
      return clone({month,company:{nameEn:company.nameEn,nameBn:company.nameBn,address:company.address,addressBn:company.addressBn,code:company.code},netSales:inc.netSales,cogs:inc.cogs,wastage:inc.wastage,salaries:inc.salaries,advances,utilities:inc.utilities,depreciation:inc.depreciation,netProfit:inc.netProfit,paymentBalances,closed:!!closure,closure});
    },

    /* ---------- Accounts: processed Income Statement & Balance Sheet ----------
       A report must be PROCESSED (snapshot saved) before it can be viewed.
       Owner may (re)process a month until the last day of the FOLLOWING month
       (Nov accounts: through 31 Dec). After that only Super Admin can reprocess. */
    accountOpeningGet() {
      const u=currentUserRaw(); if(!u||u.role!=='owner') throw new StoreError('forbidden');
      const r=db.accountOpening.find(x=>x.companyId===u.companyId);
      return clone(r?Object.assign({},r,{saved:true}):{month:localDate().slice(0,7),cash:{},saved:false});
    },
    accountOpeningSave(input) {
      input = input || {};
      const u=currentUserRaw(); if(!u||u.role!=='owner') throw new StoreError('forbidden');
      if(!/^\d{4}-\d{2}$/.test(input.month||'')) throw new StoreError('validation',{month:'err_required'});
      if(input.month>localDate().slice(0,7)) throw new StoreError('validation',{month:'err_month_future'});   // a start balance cannot start in the future
      return transaction(d=>{
        const cid=u.companyId, cash={}; let r=d.accountOpening.find(x=>x.companyId===cid);
        const oldCash=(r&&r.cash)||{}, oldFrom=(r&&r.cashFrom)||{};
        cashPockets(d,cid).forEach(m=>{
          const v=round2((input.cash||{})[m]||0);
          if(!Number.isFinite(v)||(v<0&&v!==Number(oldCash[m]))) throw new StoreError('validation',{cash:'err_required'});   // not a number or below zero (an old negative figure may stay as it is)
          cash[m]=v;
        });
        if(!r){r={id:uid('aop'),companyId:cid};d.accountOpening.push(r);}
        const from={}; Object.keys(oldFrom).forEach(k=>{ if(cash[k]!==undefined && Number(cash[k])===Number(oldCash[k]) && oldFrom[k]>=input.month) from[k]=oldFrom[k]; });   // keep an account's own start month unless its figure was edited
        /* An opening line posts to the ledger on the 1st of its month. A NEW or CHANGED line (figure or month) must not land in, or move out of, a closed month. */
        Object.keys(cash).forEach(k=>{
          const nv=cash[k], ov=Number(oldCash[k])||0, nm=from[k]||input.month, om=oldFrom[k]||(r&&r.month);
          if(nv!==ov||(nv&&nm!==om)){ if(nv) assertOpenMonth(d,cid,nm); if(ov) assertOpenMonth(d,cid,om); }
        });
        Object.assign(r,{month:input.month,cash,cashFrom:from,updatedAt:new Date().toISOString(),updatedBy:u.id});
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
      const r=db.accountReports.find(x=>x.companyId===u.companyId&&x.month===month)||null, ob=db.accountOpening.find(x=>x.companyId===u.companyId);
      return clone({month,openingSet:!!ob&&ob.month<=month,openingMonth:ob?ob.month:null,processed:!!r,processedAt:r?r.processedAt:null,processCount:r?r.processCount:0,lastBy:r?r.lastByName:'',deadline:this.reprocessDeadline(month),canProcess:this.accountsWindowOpen(month)&&month<=localDate().slice(0,7)&&!!ob&&ob.month<=month});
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
      const ob=db.accountOpening.find(x=>x.companyId===u.companyId);
      if(!ob||ob.month>month) throw new StoreError('opening_required');   // opening balances first, then the first month's accounts
      ensureLedger(u.companyId);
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
      ensureLedger(companyId);
      return transaction(d=>saveAccountSnapshot(d,companyId,month,u));
    },
    closeAccountsMonth(month) {
      const u=currentUserRaw(); if(!u||u.role!=='owner') throw new StoreError('forbidden');
      return transaction(d=>{if(/^\d{4}-\d{2}$/.test(month||'')){ if(month>=localDate().slice(0,7))throw new StoreError('validation',{month:'err_close_not_ended'});   /* only a month that has finished */ const ob=d.accountOpening.find(x=>x.companyId===u.companyId); if(ob&&month>ob.month){ const pm=new Date(Date.UTC(Number(month.slice(0,4)),Number(month.slice(5,7))-2,1)).toISOString().slice(0,7); if(!d.accountClosures.some(x=>x.companyId===u.companyId&&x.month===pm))throw new StoreError('validation',{month:'err_close_previous'}); } }if(!/^\d{4}-\d{2}$/.test(month||'')||d.accountClosures.some(x=>x.companyId===u.companyId&&x.month===month))throw new StoreError('validation');const missing=d.utilityTemplates.some(t=>t.companyId===u.companyId&&t.active&&!d.utilityCosts.some(x=>x.companyId===u.companyId&&x.templateId===t.id&&x.month===month));if(missing)throw new StoreError('account_review_required');const x={id:uid('close'),companyId:u.companyId,month,closedAt:new Date().toISOString(),closedBy:u.id};d.accountClosures.push(x);return x;});
    },

    /* Employee & payroll: every lookup and write is scoped to the signed-in company. */
    employees() { authorize('employee.manage'); const u=currentUserRaw(); return clone(db.employees.filter(x=>x.companyId===u.companyId)); },
    payrollHistory(employeeId) { authorize('employee.manage'); const u=currentUserRaw(); if(!db.employees.some(x=>x.id===employeeId&&x.companyId===u.companyId)) throw new StoreError('not_found'); return clone({advances:db.salaryAdvances.filter(x=>x.companyId===u.companyId&&x.employeeId===employeeId),payouts:db.salaryPayouts.filter(x=>x.companyId===u.companyId&&x.employeeId===employeeId)}); },
    saveEmployee(input) {
      input = input || {}; authorize('employee.manage'); const u = currentUserRaw();
      return transaction((d) => {
        const row = input.id ? d.employees.find((x) => x.id === input.id && x.companyId === u.companyId) : null;
        if (input.id && !row) throw new StoreError('not_found');
        const errors = {}, name = text(input.name, 100), blank = input.baseSalary === undefined || input.baseSalary === null || String(input.baseSalary).trim() === '';
        const salary = blank ? NaN : Math.round(Number(input.baseSalary) * 100) / 100;
        if (!name) errors.name = 'err_required';
        if (!Number.isFinite(salary) || salary < 0) errors.baseSalary = 'err_required';   // 0 is allowed (unpaid helper); blank or negative is not
        const jd = input.joiningDate === undefined || input.joiningDate === null || input.joiningDate === '' ? (row ? row.joiningDate : localDate()) : String(input.joiningDate);
        if (!/^\d{4}-\d{2}-\d{2}$/.test(jd || '')) errors.joiningDate = 'err_required';   // a broken date is refused, never turned into today (a future start date is fine)
        const keep = !!row && row.paymentMethod === input.paymentMethod;   // an old method that was switched off later may stay as it is
        const pm = keep ? '' : payMethodProblem(d, u.companyId, input.paymentMethod);
        if (pm) errors.paymentMethod = pm;
        if (Object.keys(errors).length) throw new StoreError('validation', errors);
        const values = { name, nameBn: text(input.nameBn, 100) || name, phone: text(input.phone, 30), designation: text(input.designation, 100), role: text(input.role, 60), joiningDate: jd, baseSalary: salary, paymentMethod: input.paymentMethod, active: input.active !== false };
        if (row) Object.assign(row, values); else { const fresh = Object.assign({ id: uid('emp'), companyId: u.companyId, createdAt: new Date().toISOString() }, values); d.employees.push(fresh); return fresh; }
        return row;
      });
    },
    recordSalaryAdvance(input) {
      input = input || {}; authorize('employee.manage'); const u = currentUserRaw();
      return transaction((d) => {
        const e = d.employees.find((x) => x.id === input.employeeId && x.companyId === u.companyId), errors = {};
        if (!e) errors.employeeId = 'err_required'; else if (e.active === false) errors.employeeId = 'err_emp_inactive';   // no new advance for someone who has left (final salary is still allowed)
        const amount = paisa(input.amount); if (!Number.isFinite(amount)) errors.amount = 'err_required';   // refuses 0, negative, not a number and 0.004
        const dp = dateProblem(input.date); if (dp.err) errors.date = dp.err;
        const mp = payMethodProblem(d, u.companyId, input.method); if (mp) errors.method = mp;
        if (Object.keys(errors).length) throw new StoreError('validation', errors);
        assertOpenMonth(d, u.companyId, dp.date);
        const row = { id: uid('adv'), companyId: u.companyId, employeeId: e.id, date: dp.date, amount, method: input.method, note: text(input.note, 500), createdBy: u.id };
        d.salaryAdvances.push(row); return row;
      });
    },
    recordSalaryPayout(input) {
      input = input || {}; authorize('employee.manage'); const u = currentUserRaw();
      return transaction((d) => {
        const e = d.employees.find((x) => x.id === input.employeeId && x.companyId === u.companyId), errors = {}, r2 = (v) => Math.round(Number(v) * 100) / 100;
        const month = text(input.month, 7);
        if (!e) errors.employeeId = 'err_required';
        if (!/^\d{4}-\d{2}$/.test(month)) errors.month = 'err_required'; else if (month > localDate().slice(0, 7)) errors.month = 'err_month_future';
        const dp = dateProblem(input.date); if (dp.err) errors.date = dp.err;
        const mp = payMethodProblem(d, u.companyId, input.method); if (mp) errors.method = mp;
        const base = e ? r2(e.baseSalary) : 0;   // the salary is the employee's own, never a number sent by the screen
        if (e && input.baseSalary !== undefined && input.baseSalary !== null && !(Math.abs(r2(input.baseSalary) - base) < 0.005)) errors.baseSalary = 'err_required';
        const rawDed = input.advanceDeduction === undefined || input.advanceDeduction === null || input.advanceDeduction === '' ? 0 : Number(input.advanceDeduction), deduction = r2(rawDed);
        if (!Number.isFinite(deduction) || deduction < 0 || (rawDed > 0 && deduction === 0)) errors.advanceDeduction = 'err_required';
        const lines = Array.isArray(input.customDeductions) ? input.customDeductions : [];
        const custom = lines.map((x) => ({ reason: text(x && x.reason, 120), amount: r2(x && x.amount) }));
        if (lines.some((x) => !x || typeof x !== 'object') || custom.some((x) => !x.reason || !Number.isFinite(x.amount) || x.amount <= 0)) errors.customDeductions = 'err_required';
        if (Object.keys(errors).length) throw new StoreError('validation', errors);
        if (d.salaryPayouts.some((x) => x.companyId === u.companyId && x.employeeId === e.id && x.month === month)) throw new StoreError('salary_already_paid');
        assertOpenMonth(d, u.companyId, month); assertOpenMonth(d, u.companyId, dp.date);
        const given = d.salaryAdvances.filter((x) => x.companyId === u.companyId && x.employeeId === e.id).reduce((n, x) => n + x.amount, 0), taken = d.salaryPayouts.filter((x) => x.companyId === u.companyId && x.employeeId === e.id).reduce((n, x) => n + x.advanceDeduction, 0);
        const outstanding = Math.max(0, r2(given - taken)), customTotal = r2(custom.reduce((n, x) => n + x.amount, 0));
        if (deduction > outstanding + 0.0001) throw new StoreError('validation', { advanceDeduction: 'hr_over_ded' });
        if (deduction > base || customTotal > r2(base - deduction)) throw new StoreError('validation', { customDeductions: 'hr_over_ded' });
        const net = r2(base - deduction - customTotal);
        const row = { id: uid('sal'), companyId: u.companyId, employeeId: e.id, month, date: dp.date, baseSalary: base, advanceDeduction: deduction, customDeductions: custom, netPayable: net, method: input.method, note: text(input.note, 500), createdBy: u.id };
        d.salaryPayouts.push(row); return row;
      });
    },

    resetDemo() {
      const seed = buildSeed();
      persist(seed);
      db = seed;
      this.logout();
    }
  };

  global.DealerAppStore = Store;
})(window);
