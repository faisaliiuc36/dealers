/**
 * DealerJournal: double-entry journal for one company.
 *
 * Every money event (sale, collection, refund, purchase, supplier payment, salary, bill, asset, capital, VAT, transfer ...) is
 * written as an entry with balanced debit and credit lines. Entries carry a stable `ref` ("pay:pay_x1", "ord:o_7" ...), so syncing
 * after any change only adds, replaces or removes the entries of the records that changed; nothing needs a hand-written reversal.
 *
 * This file is pure data logic (no DOM, no localStorage). store.js owns persistence and calls sync() inside every transaction.
 * A later phase can point the reports at figures() instead of the report code; reconcile() proves, month by month, whether that is safe.
 *
 * Laravel port: table `journal_entries` (id, company_id, ref unique per company, date, kind, memo, party_type, party_id, rev, restated)
 * and `journal_lines` (entry_id, account, sub, debit, credit).
 */
(function (global) {
  'use strict';

  const VERSION = 1;              // bump when a posting rule changes: every company is rebuilt on next sync
  const TOLERANCE = 0.5;          // ৳ difference accepted as "same" (orders are rounded to the paisa one by one in the reports)

  /* Chart of accounts. normal = side that increases the account. group decides where it shows on the statements. */
  const ACCOUNTS = {
    CASH:    { code: '1010', group: 'asset',     normal: 'dr', en: 'Cash, bKash & bank',                 bn: 'নগদ, বিকাশ ও ব্যাংক' },
    AR:      { code: '1100', group: 'asset',     normal: 'dr', en: 'Shop receivables (dues)',            bn: 'দোকানের বকেয়া' },
    INV:     { code: '1200', group: 'asset',     normal: 'dr', en: 'Inventory at cost',                  bn: 'মজুত পণ্য (ক্রয়মূল্যে)' },
    TRANSIT: { code: '1210', group: 'asset',     normal: 'dr', en: 'Goods on delivery vehicles',         bn: 'ডেলিভারি গাড়িতে থাকা পণ্য' },
    EMPADV:  { code: '1300', group: 'asset',     normal: 'dr', en: 'Employee advances',                  bn: 'কর্মীর অগ্রিম' },
    FIXED:   { code: '1500', group: 'asset',     normal: 'dr', en: 'Fixed assets at cost',               bn: 'স্থায়ী সম্পদ (ক্রয়মূল্যে)' },
    ACCDEP:  { code: '1590', group: 'asset',     normal: 'cr', en: 'Accumulated depreciation',           bn: 'সঞ্চিত অবচয়' },
    AP:      { code: '2010', group: 'liability', normal: 'cr', en: 'Supplier payable',                   bn: 'সরবরাহকারীর পাওনা' },
    VAT:     { code: '2100', group: 'liability', normal: 'cr', en: 'VAT payable',                        bn: 'প্রদেয় ভ্যাট' },
    ACCR:    { code: '2200', group: 'liability', normal: 'cr', en: 'Accrued expenses (prepaid if debit)', bn: 'বকেয়া খরচ (ডেবিট হলে অগ্রিম)' },
    CAP_OPEN:{ code: '3010', group: 'equity',    normal: 'cr', en: 'Owner capital: opening position',    bn: 'মালিকের মূলধন: শুরুর অবস্থান' },
    CAP_IN:  { code: '3020', group: 'equity',    normal: 'cr', en: 'Owner capital: introduced later',    bn: 'মালিকের মূলধন: পরে যোগ' },
    DRAW:    { code: '3100', group: 'equity',    normal: 'dr', en: 'Owner withdrawals',                  bn: 'মালিকের উত্তোলন' },
    DIST:    { code: '3110', group: 'equity',    normal: 'dr', en: 'Partner profit payouts',             bn: 'অংশীদারদের মুনাফা প্রদান' },
    SALES:   { code: '4010', group: 'income',    normal: 'cr', en: 'Sales',                              bn: 'বিক্রয়' },
    DISC:    { code: '4020', group: 'income',    normal: 'dr', en: 'Sales discounts',                    bn: 'বিক্রয় ছাড়' },
    SRET:    { code: '4030', group: 'income',    normal: 'dr', en: 'Old-sale returns & allowances',      bn: 'পুরনো বিক্রির ফেরত ও সমন্বয়' },
    COGS:    { code: '5010', group: 'expense',   normal: 'dr', en: 'Cost of goods sold',                 bn: 'বিক্রিত পণ্যের ক্রয়মূল্য' },
    WASTE:   { code: '5020', group: 'expense',   normal: 'dr', en: 'Wastage & damage',                   bn: 'অপচয় ও ক্ষতি' },
    SAL:     { code: '5100', group: 'expense',   normal: 'dr', en: 'Salaries',                           bn: 'বেতন' },
    UTIL:    { code: '5200', group: 'expense',   normal: 'dr', en: 'Utilities & other costs',            bn: 'ইউটিলিটি ও অন্যান্য খরচ' },
    DEP:     { code: '5300', group: 'expense',   normal: 'dr', en: 'Depreciation',                       bn: 'অবচয়' },
    BAD:     { code: '5400', group: 'expense',   normal: 'dr', en: 'Bad debts written off',              bn: 'অনাদায়ী বকেয়া' }
  };
  const ACCOUNT_IDS = Object.keys(ACCOUNTS);

  const num = (v) => { const n = Number(v); return Number.isFinite(n) ? n : 0; };
  const r2 = (v) => Math.round(num(v) * 100) / 100;
  const sum = (rows, f) => rows.reduce((n, x) => n + num(f(x)), 0);
  const monthOf = (date) => String(date || '').slice(0, 7);
  const validDate = (s) => /^\d{4}-\d{2}-\d{2}$/.test(String(s || ''));

  /* ------------------------------------------------------------------ posting rules */
  /** Builds the full list of entries a company's records call for. `rules` = costing helpers shared with the reports (store.js reportRules). */
  function generate(d, cid, rules) {
    const out = [];
    const mine = (t) => (d[t] || []).filter((x) => x.companyId === cid);
    const batches = mine('batches'), costOfBatch = {};
    batches.forEach((b) => { costOfBatch[b.id] = num(b.unitCost); });

    /** One entry. lines = [account, sub, debit, credit]. Zero lines are dropped; an entry with nothing left is not posted. */
    const post = (ref, date, kind, memo, lines, party) => {
      const ls = lines.map((l) => ({ a: l[0], s: l[1] || '', dr: r2(l[2]), cr: r2(l[3]) })).filter((l) => l.dr !== 0 || l.cr !== 0);
      // a negative amount on one side is the same as the same amount on the other side
      ls.forEach((l) => { if (l.dr < 0) { l.cr = r2(l.cr - l.dr); l.dr = 0; } if (l.cr < 0) { l.dr = r2(l.dr - l.cr); l.cr = 0; } });
      if (!ls.length || !validDate(date)) return;
      out.push({ ref, date, kind, memo, lines: ls, party: party || null });
    };
    const money = (ref, date, kind, memo, amount, cashSub, otherAcct, otherSub, party, cashIn) => {
      // cashIn = true: money comes into `cashSub`; false: money leaves it. amount < 0 flips the direction.
      const a = r2(amount); if (!a) return;
      const inn = cashIn ? a : -a;
      post(ref, date, kind, memo, [['CASH', cashSub, inn, 0], [otherAcct, otherSub || '', 0, inn]], party);
    };

    /* ---- opening position ---- */
    const ob = mine('accountOpening')[0];
    if (ob && ob.cash) Object.keys(ob.cash).forEach((k) => {
      const m = (ob.cashFrom && ob.cashFrom[k]) || ob.month;
      if (num(ob.cash[k]) && /^\d{4}-\d{2}$/.test(m || '')) post('ob:' + k, m + '-01', 'opening', 'Opening balance', [['CASH', k, num(ob.cash[k]), 0], ['CAP_OPEN', '', 0, num(ob.cash[k])]]);
    });
    mine('customers').forEach((c) => {
      if (!num(c.openingDue)) return;
      const date = String(c.createdAt || '').slice(0, 10);
      post('cust:' + c.id + ':open', date, 'opening', 'Opening due', [['AR', c.id, num(c.openingDue), 0], ['CAP_OPEN', '', 0, num(c.openingDue)]], { type: 'customer', id: c.id });
    });
    mine('suppliers').forEach((s) => {
      if (!num(s.openingDue)) return;
      const date = String(s.createdAt || '').slice(0, 10);
      post('sup:' + s.id + ':open', date, 'opening', 'Opening payable', [['CAP_OPEN', '', num(s.openingDue), 0], ['AP', s.id, 0, num(s.openingDue)]], { type: 'supplier', id: s.id });
    });
    batches.forEach((b) => {
      const v = num(b.qty) * num(b.unitCost);
      if (b.source === 'opening') post('bat:' + b.id, b.date, 'opening', 'Opening stock ' + (b.batchNo || ''), [['INV', '', v, 0], ['CAP_OPEN', '', 0, v]]);
      else if (b.source === 'manual' && b.batchNo !== 'RETURN') post('bat:' + b.id, b.date, 'capital', 'Stock added ' + (b.batchNo || ''), [['INV', '', v, 0], ['CAP_IN', '', 0, v]]);
    });
    mine('fixedAssets').forEach((a) => {
      const cost = num(a.purchaseCost), pay = a.payMode === 'account' && a.payMethod ? ['CASH', a.payMethod] : a.payMode === 'owner' ? ['CAP_IN', ''] : ['CAP_OPEN', ''];
      post('fa:' + a.id, a.purchaseDate, 'asset', 'Fixed asset: ' + (a.name || ''), [['FIXED', '', cost, 0], [pay[0], pay[1], 0, cost]]);
    });
    mine('depreciationEntries').forEach((x) => {
      if (/^\d{4}-\d{2}$/.test(x.month || '')) post('dep:' + x.id, x.month + '-01', 'depreciation', 'Depreciation ' + x.month, [['DEP', '', num(x.amount), 0], ['ACCDEP', '', 0, num(x.amount)]]);
    });

    /* ---- sales and stock out ---- */
    mine('orders').forEach((o) => {
      if (o.status === 'delivered') {
        const f = rules.orderFig(o), net = r2(f.net), gross = f.gross, disc = f.disc, vat = r2(net - gross + disc);
        const cogs = r2(sum(o.items || [], (it) => rules.lineCogs(it, o.date))), waste = r2(sum(o.items || [], (it) => rules.lineWaste(it, o.date)));
        post('ord:' + o.id, o.date, 'sale', 'Sale ' + (o.number || ''), [
          ['AR', o.customerId, net, 0], ['DISC', '', disc, 0], ['SALES', '', 0, gross], ['VAT', '', 0, vat],
          ['COGS', '', cogs, 0], ['WASTE', '', waste, 0], ['INV', '', 0, cogs + waste]
        ], { type: 'customer', id: o.customerId });
      } else if (o.status === 'out_for_delivery') {
        const v = r2(sum(o.items || [], (it) => sum(it.allocations || [], (x) => num(x.qty) * num(costOfBatch[x.batchId]))));
        post('ord:' + o.id, o.date, 'transit', 'Out for delivery ' + (o.number || ''), [['TRANSIT', '', v, 0], ['INV', '', 0, v]], { type: 'customer', id: o.customerId });
      }
    });
    mine('settlements').forEach((st) => (st.adjustments || []).forEach((a) => {
      // old-sale return / wastage taken in a delivery settlement: the shop's due drops by `applied`; returned goods come back into stock
      const applied = num(a.applied), cost = a.kind === 'return' ? num(a.cost) : 0;
      post('stl:' + st.id + ':' + a.id, st.date, 'old_return', (a.kind === 'return' ? 'Old-sale return ' : 'Old-sale wastage ') + (st.number || ''), [
        ['SRET', '', applied, 0], ['AR', a.customerId, 0, applied], ['INV', '', cost, 0], ['COGS', '', 0, cost]
      ], { type: 'customer', id: a.customerId });
    }));
    mine('badDebts').forEach((x) => post('bd:' + x.id, x.date, 'bad_debt', 'Bad debt written off', [['BAD', '', num(x.amount), 0], ['AR', x.customerId, 0, num(x.amount)]], { type: 'customer', id: x.customerId }));
    mine('payments').forEach((p) => {
      money('pay:' + p.id, p.date, p.refund || num(p.amount) < 0 ? 'refund' : 'collection', (p.refund || num(p.amount) < 0 ? 'Customer refund ' : 'Collection ') + (p.note || ''), p.amount, p.method, 'AR', p.customerId, { type: 'customer', id: p.customerId }, true);
    });

    /* ---- purchases and suppliers ---- */
    mine('purchases').forEach((p) => post('pur:' + p.id, p.date, 'purchase', 'Purchase ' + (p.number || ''), [['INV', '', num(p.total), 0], ['AP', p.supplierId, 0, num(p.total)]], { type: 'supplier', id: p.supplierId }));
    mine('supplierPayments').forEach((p) => money('sp:' + p.id, p.date, 'supplier_payment', 'Supplier payment', p.amount, p.method, 'AP', p.supplierId, { type: 'supplier', id: p.supplierId }, false));
    mine('supplierRefunds').forEach((p) => money('spr:' + p.id, p.date, 'supplier_refund', 'Refund from supplier', p.amount, p.method, 'AP', p.supplierId, { type: 'supplier', id: p.supplierId }, true));
    mine('stockAdjustments').forEach((x) => {
      const v = num(x.amount);
      if (x.kind === 'return') post('sadj:' + x.id, x.date, 'supplier_return', 'Return to supplier ' + (x.batchNo || ''), [['AP', x.supplierId, v, 0], ['INV', '', 0, v]], { type: 'supplier', id: x.supplierId });
      else post('sadj:' + x.id, x.date, 'wastage', 'Wastage ' + (x.batchNo || ''), [['WASTE', '', v, 0], ['INV', '', 0, v]]);
    });

    /* ---- payroll and running costs: expense in its own month, cash on the day it is paid ---- */
    mine('salaryAdvances').forEach((x) => money('adv:' + x.id, x.date, 'advance', 'Salary advance', x.amount, x.method, 'EMPADV', '', { type: 'employee', id: x.employeeId }, false));
    mine('salaryPayouts').forEach((x) => {
      if (!/^\d{4}-\d{2}$/.test(x.month || '')) return;
      const net = num(x.netPayable), ded = num(x.advanceDeduction), party = { type: 'employee', id: x.employeeId };
      post('salacc:' + x.id, x.month + '-01', 'payroll', 'Salary ' + x.month, [['SAL', '', net + ded, 0], ['EMPADV', '', 0, ded], ['ACCR', '', 0, net]], party);
      post('salpay:' + x.id, String(x.date || x.month + '-01'), 'salary_payment', 'Salary paid ' + x.month, [['ACCR', '', net, 0], ['CASH', x.method, 0, net]], party);
    });
    mine('utilityCosts').forEach((x) => {
      if (!/^\d{4}-\d{2}$/.test(x.month || '')) return;
      post('utilacc:' + x.id, x.month + '-01', 'expense', (x.name || 'Bill') + ' ' + x.month, [['UTIL', '', num(x.amount), 0], ['ACCR', '', 0, num(x.amount)]]);
      if (x.status !== 'unpaid' && x.method) post('utilpay:' + x.id, String(x.paidDate || x.date || x.month + '-01'), 'bill_payment', 'Bill paid: ' + (x.name || ''), [['ACCR', '', num(x.amount), 0], ['CASH', x.method, 0, num(x.amount)]]);
    });

    /* ---- owner, partners, tax, own transfers ---- */
    mine('ownerCapital').forEach((x) => money('oc:' + x.id, x.date, 'capital', 'Capital introduced', x.amount, x.method, 'CAP_IN', '', null, true));
    mine('ownerWithdrawals').forEach((x) => money('ow:' + x.id, x.date, 'drawings', 'Owner withdrawal', x.amount, x.method, 'DRAW', '', null, false));
    mine('partnerDistributions').forEach((x) => money('pd:' + x.id, x.date, 'distribution', 'Partner payout', x.amount, x.method, 'DIST', '', { type: 'partner', id: x.partnerId }, false));
    mine('vatPayments').forEach((x) => money('vp:' + x.id, x.date, 'vat_payment', 'VAT paid', x.amount, x.method, 'VAT', '', null, false));
    mine('accountTransfers').forEach((x) => post('tr:' + x.id, x.date, 'transfer', 'Transfer ' + x.fromMethod + ' to ' + x.toMethod, [['CASH', x.toMethod, num(x.amount), 0], ['CASH', x.fromMethod, 0, num(x.amount)]]));

    // every entry must balance; a rule that does not is a bug, and it is marked so the page can show it
    out.forEach((e) => { const dr = sum(e.lines, (l) => l.dr), cr = sum(e.lines, (l) => l.cr); if (Math.abs(dr - cr) > 0.005) e.unbalanced = r2(dr - cr); });
    return out;
  }

  /* ------------------------------------------------------------------ sync (posting) */
  /** Brings the stored journal of one company in line with its records. Adds new entries, replaces changed ones, removes entries whose record is gone.
      An entry that changes (or disappears) after its month was closed in Accounts is flagged `restated`. */
  function sync(d, cid, rules, ctx) {
    if (!Array.isArray(d.journal)) d.journal = [];
    if (!Array.isArray(d.journalMeta)) d.journalMeta = [];
    const now = (ctx && ctx.now) || new Date().toISOString(), uid = (ctx && ctx.uid) || ((p) => p + '_' + Math.random().toString(36).slice(2, 10));
    let meta = d.journalMeta.find((m) => m.companyId === cid);
    const rebuilt = !meta || meta.version !== VERSION;
    if (rebuilt) d.journal = d.journal.filter((e) => e.companyId !== cid);
    const closed = (date) => d.accountClosures.some((x) => x.companyId === cid && x.month === monthOf(date));
    const gen = generate(d, cid, rules), sig = (e) => e.date + '|' + e.kind + '|' + e.memo + '|' + JSON.stringify(e.lines);
    const old = new Map(); d.journal.forEach((e) => { if (e.companyId === cid) old.set(e.ref, e); });
    const keep = new Set(), stats = { added: 0, changed: 0, removed: 0 };
    const next = [];
    gen.forEach((g) => {
      keep.add(g.ref);
      const e = old.get(g.ref);
      if (!e) { next.push(Object.assign({ id: uid('je'), companyId: cid, postedAt: now, rev: 1 }, g)); stats.added++; return; }
      if (sig(e) === sig(g) && !!e.unbalanced === !!g.unbalanced) { next.push(e); return; }
      const restated = !!e.restated || (!rebuilt && (closed(e.date) || closed(g.date)));
      next.push(Object.assign({}, e, g, { rev: (e.rev || 1) + 1, changedAt: now, restated: restated || undefined })); stats.changed++;
    });
    old.forEach((e, ref) => { if (!keep.has(ref)) stats.removed++; });
    const removedClosed = [...old.values()].filter((e) => !keep.has(e.ref) && closed(e.date)).length;
    d.journal = d.journal.filter((e) => e.companyId !== cid).concat(next);
    if (!meta) { meta = { companyId: cid, firstBuiltAt: now, removedInClosed: 0 }; d.journalMeta.push(meta); }
    Object.assign(meta, { version: VERSION, syncedAt: now, entries: next.length });
    meta.removedInClosed = num(meta.removedInClosed) + removedClosed;
    stats.rebuilt = rebuilt; stats.entries = next.length;
    return stats;
  }

  /* ------------------------------------------------------------------ reading the journal */
  /** Debit / credit totals per account (and per sub-ledger key) for entries dated within [from, to]. */
  function totals(entries, from, to) {
    const acct = {}, subs = {};
    entries.forEach((e) => {
      if ((from && e.date < from) || (to && e.date > to)) return;
      e.lines.forEach((l) => {
        const a = acct[l.a] || (acct[l.a] = { dr: 0, cr: 0 }); a.dr += l.dr; a.cr += l.cr;
        const k = l.a + '|' + l.s, s = subs[k] || (subs[k] = { a: l.a, s: l.s, dr: 0, cr: 0 }); s.dr += l.dr; s.cr += l.cr;
      });
    });
    return { acct, subs: Object.values(subs) };
  }
  const bal = (t, a) => { const x = t.acct[a]; return x ? x.dr - x.cr : 0; };

  /** Trial balance as at the end of `month`: every account's debit and credit, plus profit for the month. */
  function trialBalance(entries, month) {
    const end = month + '-31', t = totals(entries, '', end), inMonth = totals(entries, month + '-01', end);
    const rows = ACCOUNT_IDS.map((a) => {
      const x = t.acct[a] || { dr: 0, cr: 0 }, net = r2(x.dr - x.cr);
      return { account: a, code: ACCOUNTS[a].code, group: ACCOUNTS[a].group, dr: r2(x.dr), cr: r2(x.cr), balanceDr: net > 0 ? net : 0, balanceCr: net < 0 ? -net : 0, month: r2(inMonth.acct[a] ? inMonth.acct[a].dr - inMonth.acct[a].cr : 0) };
    }).filter((r) => r.dr || r.cr);
    const totalDr = r2(sum(rows, (r) => r.balanceDr)), totalCr = r2(sum(rows, (r) => r.balanceCr));
    return { month, rows, totalDr, totalCr, balanced: Math.abs(totalDr - totalCr) < 0.01 };
  }

  /** The same figures the Income Statement and Balance Sheet show, but read from the journal only. */
  function figures(entries, month) {
    const end = month + '-31', cum = totals(entries, '', end), mon = totals(entries, month + '-01', end);
    const cr = (t, a) => -bal(t, a), dr = (t, a) => bal(t, a);
    const grossSales = cr(mon, 'SALES'), discounts = dr(mon, 'DISC'), oldReturns = dr(mon, 'SRET'), netSales = grossSales - discounts, cogs = dr(mon, 'COGS') , wastage = dr(mon, 'WASTE');
    const salaries = dr(mon, 'SAL'), utilities = dr(mon, 'UTIL'), depreciation = dr(mon, 'DEP'), badDebts = dr(mon, 'BAD');
    const profitOf = (t) => cr(t, 'SALES') - dr(t, 'DISC') - dr(t, 'SRET') - dr(t, 'COGS') - dr(t, 'WASTE') - dr(t, 'SAL') - dr(t, 'UTIL') - dr(t, 'DEP') - dr(t, 'BAD');
    const sub = (a) => cum.subs.filter((x) => x.a === a);
    const cash = sub('CASH').map((x) => ({ method: x.s, balance: x.dr - x.cr }));
    const ar = sub('AR').map((x) => x.dr - x.cr), ap = sub('AP').map((x) => x.cr - x.dr);
    const accr = cr(cum, 'ACCR'), retained = profitOf(cum);
    const fixedNet = Math.max(0, dr(cum, 'FIXED') - cr(cum, 'ACCDEP'));
    const balance = {
      cash, cashTotal: sum(cash, (x) => x.balance),
      receivables: sum(ar, (b) => Math.max(0, b)), customerAdvances: sum(ar, (b) => Math.max(0, -b)),
      supplierReceivables: sum(ap, (b) => Math.max(0, -b)), payables: sum(ap, (b) => Math.max(0, b)),
      inventory: dr(cum, 'INV'), inTransit: dr(cum, 'TRANSIT'), empAdvances: dr(cum, 'EMPADV'),
      prepaidExpenses: Math.max(0, -accr), accruedExpenses: Math.max(0, accr),
      fixedNet, accumulatedDepreciation: cr(cum, 'ACCDEP'), vatPayable: cr(cum, 'VAT'),
      capital: cr(cum, 'CAP_OPEN') + cr(cum, 'CAP_IN'), retained, distributions: dr(cum, 'DIST'), drawings: dr(cum, 'DRAW')
    };
    balance.totalAssets = balance.cashTotal + balance.receivables + balance.supplierReceivables + balance.inventory + balance.inTransit + balance.empAdvances + balance.prepaidExpenses + balance.fixedNet;
    balance.totalLiabilities = balance.payables + balance.vatPayable + balance.customerAdvances + balance.accruedExpenses;
    balance.totalEquity = balance.capital + retained - balance.distributions - balance.drawings;
    const income = { month, grossSales, discounts, oldReturns, netSales, cogs, wastage, salaries, utilities, depreciation, badDebts, netProfit: profitOf(mon) };
    const rr = (o) => JSON.parse(JSON.stringify(o, (k, v) => typeof v === 'number' ? Math.round(v * 100) / 100 : v));
    return { income: rr(income), balance: rr(balance) };
  }

  /** Lines of the "Journal figure vs Report figure" table. `report` = the object buildAccountReports returned. Each row: { key, group, report, journal, diff, ok }. */
  function reconcile(entries, report, month) {
    const j = figures(entries, month), rows = [];
    const add = (group, key, rep, jou) => { const diff = r2(jou - rep); rows.push({ key, group, report: r2(rep), journal: r2(jou), diff, ok: Math.abs(diff) <= TOLERANCE }); };
    const ri = report.income, rb = report.balance, ji = j.income, jb = j.balance;
    [['grossSales', 'grossSales'], ['discounts', 'discounts'], ['netSales', 'netSales'], ['cogs', 'cogs'], ['wastage', 'wastage'], ['salaries', 'salaries'], ['utilities', 'utilities'], ['depreciation', 'depreciation'], ['badDebts', 'badDebts'], ['netProfit', 'netProfit']]
      .forEach(([k]) => add('income', k, num(ri[k]), num(ji[k])));
    ['cashTotal', 'receivables', 'customerAdvances', 'supplierReceivables', 'payables', 'inventory', 'inTransit', 'empAdvances', 'prepaidExpenses', 'accruedExpenses', 'fixedNet', 'vatPayable', 'capital', 'retained', 'distributions', 'drawings', 'totalAssets', 'totalLiabilities', 'totalEquity']
      .forEach((k) => add('balance', k, num(rb[k]), num(jb[k])));
    (rb.cash || []).forEach((c) => { const x = jb.cash.find((y) => y.method === c.method); add('cash', 'cash:' + c.method, num(c.balance), x ? x.balance : 0); });
    jb.cash.forEach((x) => { if (!(rb.cash || []).some((c) => c.method === x.method)) add('cash', 'cash:' + x.method, 0, x.balance); });
    return { month, rows, matched: rows.filter((r) => r.ok).length, total: rows.length, allMatch: rows.every((r) => r.ok), journalBalance: jb, journalIncome: ji };
  }

  /** Shops whose stored due differs from what the journal says they owe (negative journal balance = advance, shown as 0 due). */
  function dueGaps(entries, customers, month) {
    const t = totals(entries, '', month + '-31'), out = [];
    customers.forEach((c) => {
      const x = t.subs.find((s) => s.a === 'AR' && s.s === c.id), j = x ? r2(x.dr - x.cr) : 0, jd = Math.max(0, j), stored = r2(Math.max(0, num(c.due)));
      if (Math.abs(jd - stored) > 0.01) out.push({ customerId: c.id, stored, journal: jd, diff: r2(jd - stored) });
    });
    return out.sort((a, b) => Math.abs(b.diff) - Math.abs(a.diff));
  }

  global.DealerJournal = { VERSION, TOLERANCE, ACCOUNTS, ACCOUNT_IDS, generate, sync, totals, trialBalance, figures, reconcile, dueGaps };
})(typeof window !== 'undefined' ? window : globalThis);
