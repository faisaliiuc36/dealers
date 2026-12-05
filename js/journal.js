/**
 * DealerJournal: double-entry journal for one company.
 *
 * Every money event (sale, collection, refund, purchase, supplier payment, salary, bill, asset, capital, VAT, transfer ...) is
 * written as an entry with balanced debit and credit lines. Entries carry a stable `ref` ("pay:pay_x1", "ord:o_7" ...).
 * THE LEDGER IS PERMANENT (append-only): an entry is never edited or deleted. When a record changes, sync() posts a reversing entry
 * (`reverses` = original id) and a new entry; a change that would alter a closed month is refused. Each entry records who posted it (`postedBy`).
 *
 * This file is pure data logic (no DOM, no localStorage). store.js owns persistence and calls sync() inside every transaction.
 * A later phase can point the reports at figures() instead of the report code; reconcile() proves, month by month, whether that is safe.
 *
 * Laravel port: table `journal_entries` (id, company_id, seq unique per company, ref, date, kind, memo, party_type, party_id, rev, reverses nullable FK, posted_by, posted_at; no UPDATE or DELETE grants)
 * and `journal_lines` (entry_id, account, sub, debit, credit).
 */
(function (global) {
  'use strict';

  const VERSION = 2;              // bump when a posting rule changes: the difference is posted as reversing + new entries, nothing is erased
  const TOLERANCE = 0.5;          // ৳ difference accepted as "same" (orders are rounded to the paisa one by one in the reports)

  /* Chart of accounts. normal = side that increases the account. group decides where it shows on the statements. */
  const ACCOUNTS = {
    CASH:    { code: '1010', group: 'asset',     normal: 'dr', en: 'Cash, bKash & bank',                 bn: 'নগদ, বিকাশ ও ব্যাংক' },
    AR:      { code: '1100', group: 'asset',     normal: 'dr', en: 'Shop receivables (dues)',            bn: 'দোকানের বকেয়া' },
    INV:     { code: '1200', group: 'asset',     normal: 'dr', en: 'Inventory at cost',                  bn: 'মজুত পণ্য (ক্রয়মূল্যে)' },
    TRANSIT: { code: '1210', group: 'asset',     normal: 'dr', en: 'Goods on delivery vehicles',         bn: 'ডেলিভারি গাড়িতে থাকা পণ্য' },
    VATIN:   { code: '1250', group: 'asset',     normal: 'dr', en: 'Input VAT (reclaimable)',            bn: 'ইনপুট ভ্যাট (ফেরতযোগ্য)' },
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
  /* Account heads the owner adds himself (a rent expense, commission income, a bank loan ...). Stored per company in `ledgerHeads`; a head id is used as the account id on a journal line.
     The group decides where it shows on the statements: income / expense go into profit; asset / liability / equity go to the balance sheet. */
  const HEAD_GROUPS = ['asset', 'liability', 'equity', 'income', 'expense'];
  const GROUP_NORMAL = { asset: 'dr', expense: 'dr', liability: 'cr', equity: 'cr', income: 'cr' };
  const headMap = (heads) => { const m = {}; (heads || []).forEach((h) => { m[h.id] = h; }); return m; };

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
    // The supplier is owed the whole invoice; stock is valued WITHOUT reclaimable VAT; the VAT goes to Input VAT (offsets output VAT in the VAT return).
    mine('purchases').forEach((p) => { const vat = Math.min(r2(p.vat), r2(p.total)), tot = num(p.total); post('pur:' + p.id, p.date, 'purchase', 'Purchase ' + (p.number || ''), [['INV', '', tot - vat, 0], ['VATIN', '', vat, 0], ['AP', p.supplierId, 0, tot]], { type: 'supplier', id: p.supplierId }); });
    mine('supplierPayments').forEach((p) => money('sp:' + p.id, p.date, 'supplier_payment', 'Supplier payment', p.amount, p.method, 'AP', p.supplierId, { type: 'supplier', id: p.supplierId }, false));
    mine('supplierRefunds').forEach((p) => money('spr:' + p.id, p.date, 'supplier_refund', 'Refund from supplier', p.amount, p.method, 'AP', p.supplierId, { type: 'supplier', id: p.supplierId }, true));
    mine('stockAdjustments').forEach((x) => {
      const v = num(x.amount), vt = r2(num(x.vat));   // vt = input VAT the supplier credits back with the goods
      if (x.kind === 'return') post('sadj:' + x.id, x.date, 'supplier_return', 'Return to supplier ' + (x.batchNo || ''), [['AP', x.supplierId, v + vt, 0], ['INV', '', 0, v]].concat(vt ? [['VATIN', '', 0, vt]] : []), { type: 'supplier', id: x.supplierId });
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

    /* ---- vouchers entered by hand (payment / receipt / journal voucher); a voided voucher posts nothing, so the ledger reverses it ---- */
    mine('vouchers').forEach((v) => {
      if (v.status === 'void') return;
      post('vch:' + v.id, v.date, 'voucher', (v.number || '') + (v.narration ? ' · ' + v.narration : ''), (v.lines || []).map((l) => [l.a, l.s, l.dr, l.cr]), null);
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
  /** Thrown when a change would alter a month that is already closed in Accounts. store.js turns it into the `ledger_closed` error and the whole save is cancelled. */
  function blockedError(refs) { const e = new Error('ledger_closed'); e.ledgerBlocked = true; e.refs = refs; return e; }

  /** Entries that are currently in force: not a reversal, and not yet reversed. At most one per ref. */
  function liveEntries(entries) {
    const reversed = new Set(); entries.forEach((e) => { if (e.reverses) reversed.add(e.reverses); });
    const live = new Map(); entries.forEach((e) => { if (!e.reverses && !reversed.has(e.id)) live.set(e.ref, e); });
    return live;
  }

  /** Brings the ledger of one company in line with its records. THE LEDGER IS APPEND-ONLY: stored entries are never edited or deleted.
      - a new record posts a new entry;
      - a changed or removed record posts a reversing entry (debits and credits swapped, `reverses` = the original) and, if the record still exists, a fresh entry;
      - a change that would touch a closed month is refused (throws, nothing is saved), unless ctx.adjust is set (posting-rule upgrade, restore): then the
        reversal and the new entry are dated today, so closed months keep exactly the figures they had.
      ctx = { uid, now, today, userId, adjust } */
  function sync(d, cid, rules, ctx) {
    if (!Array.isArray(d.journal)) d.journal = [];
    if (!Array.isArray(d.journalMeta)) d.journalMeta = [];
    ctx = ctx || {};
    const now = ctx.now || new Date().toISOString(), today = ctx.today || now.slice(0, 10), by = ctx.userId || '';
    const uid = ctx.uid || ((p) => p + '_' + Math.random().toString(36).slice(2, 10));
    let meta = d.journalMeta.find((m) => m.companyId === cid);
    const first = !meta, upgrade = !!meta && meta.version !== VERSION;
    const adjust = !!ctx.adjust || upgrade;
    const closed = (date) => d.accountClosures.some((x) => x.companyId === cid && x.month === monthOf(date));
    const mine = d.journal.filter((e) => e.companyId === cid);

    // one-time step for journals made before the ledger existed: number them in posting order and keep them as they are
    if (mine.some((e) => !e.seq)) {
      mine.slice().sort((a, b) => String(a.postedAt || '').localeCompare(String(b.postedAt || ''))).forEach((e, i) => { if (!e.seq) { e.seq = i + 1; e.legacy = true; } });
    }
    let nextSeq = Math.max(num(meta && meta.nextSeq), 1, ...mine.map((e) => num(e.seq) + 1));

    const gen = generate(d, cid, rules), sig = (e) => e.date + '|' + e.kind + '|' + e.memo + '|' + JSON.stringify(e.lines);
    const live = liveEntries(mine), genRefs = new Set(gen.map((g) => g.ref));
    const out = [], blocked = [], stats = { added: 0, changed: 0, removed: 0 };
    // an entry dated in a closed month is never touched; during an upgrade/restore the correction goes into today's month instead
    const when = (date) => (closed(date) ? today : date);
    const reversal = (e, why) => {
      const date = when(e.date);
      out.push({ id: uid('je'), seq: nextSeq++, companyId: cid, ref: e.ref, date, kind: 'reversal', of: e.kind, memo: 'Reversal: ' + e.memo, reverses: e.id, reason: why, adjustment: closed(e.date) || undefined,
        lines: e.lines.map((l) => ({ a: l.a, s: l.s, dr: l.cr, cr: l.dr })), party: e.party || null, postedAt: now, postedBy: by, rev: num(e.rev) || 1 });
    };
    const append = (g, rev, adj) => out.push(Object.assign({ id: uid('je'), seq: nextSeq++, companyId: cid, postedAt: now, postedBy: by, rev, adjustment: adj || undefined }, g, { date: adj ? today : g.date }));

    gen.forEach((g) => {
      const e = live.get(g.ref);
      if (!e) { append(g, 1, false); stats.added++; return; }
      if (sig(e) === sig(g) && !!e.unbalanced === !!g.unbalanced) return;
      const touchesClosed = closed(e.date) || closed(g.date);
      if (touchesClosed && !adjust) { blocked.push(g.ref); return; }
      reversal(e, upgrade ? 'rule_upgrade' : 'record_changed');
      append(g, (num(e.rev) || 1) + 1, touchesClosed);
      stats.changed++;
    });
    live.forEach((e, ref) => {
      if (genRefs.has(ref)) return;
      if (closed(e.date) && !adjust) { blocked.push(ref); return; }
      reversal(e, 'record_removed'); stats.removed++;
    });
    if (blocked.length) throw blockedError(blocked);

    out.forEach((e) => { d.journal.push(e); });
    if (!meta) { meta = { companyId: cid, firstBuiltAt: now }; d.journalMeta.push(meta); }
    Object.assign(meta, { version: VERSION, ledger: true, syncedAt: now, nextSeq, entries: d.journal.filter((e) => e.companyId === cid).length });
    stats.rebuilt = false; stats.upgraded = upgrade; stats.first = first; stats.entries = meta.entries; stats.posted = out.length;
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

  /** Adds up the account heads by where they show: net(id) = debit less credit of a head over the period asked.
      income / expense = the profit side; assets / liabilities = the balance sheet (a head with a balance on the unusual side moves to the other side); equity = credit less debit. */
  function headBuckets(heads, net) {
    const o = { income: 0, expense: 0, assets: 0, liabilities: 0, equity: 0 };
    (heads || []).forEach((h) => {
      const b = num(net(h.id));
      if (h.group === 'income') o.income += -b;
      else if (h.group === 'expense') o.expense += b;
      else if (h.group === 'asset') { if (b > 0) o.assets += b; else o.liabilities += -b; }
      else if (h.group === 'liability') { if (b < 0) o.liabilities += -b; else o.assets += b; }
      else if (h.group === 'equity') o.equity += -b;
    });
    return o;
  }

  /** Trial balance as at the end of `month`: every account's debit and credit, plus profit for the month. `heads` = the company's own account heads. */
  function trialBalance(entries, month, heads) {
    const end = month + '-31', t = totals(entries, '', end), inMonth = totals(entries, month + '-01', end);
    const list = ACCOUNT_IDS.map((a) => ({ id: a, code: ACCOUNTS[a].code, group: ACCOUNTS[a].group })).concat((heads || []).map((h) => ({ id: h.id, code: h.code, group: h.group, nameEn: h.nameEn, nameBn: h.nameBn || h.nameEn })));
    const rows = list.map((h) => {
      const a = h.id, x = t.acct[a] || { dr: 0, cr: 0 }, net = r2(x.dr - x.cr);
      const row = { account: a, code: h.code, group: h.group, dr: r2(x.dr), cr: r2(x.cr), balanceDr: net > 0 ? net : 0, balanceCr: net < 0 ? -net : 0, month: r2(inMonth.acct[a] ? inMonth.acct[a].dr - inMonth.acct[a].cr : 0) };
      if (h.nameEn) { row.nameEn = h.nameEn; row.nameBn = h.nameBn; }
      return row;
    }).filter((r) => r.dr || r.cr);
    const totalDr = r2(sum(rows, (r) => r.balanceDr)), totalCr = r2(sum(rows, (r) => r.balanceCr));
    return { month, rows, totalDr, totalCr, balanced: Math.abs(totalDr - totalCr) < 0.01 };
  }

  /** THE source of the Income Statement and Balance Sheet: every figure is read from the ledger, nothing is calculated from the records.
      Income = the month's movement; balance = cumulative to month end. Returns the full set of fields the statements show. */
  function figures(entries, month, heads) {
    const end = month + '-31', cum = totals(entries, '', end), mon = totals(entries, month + '-01', end);
    const hb = (t) => headBuckets(heads, (id) => bal(t, id)), hMon = hb(mon), hCum = hb(cum);   // the owner's own heads
    const cr = (t, a) => -bal(t, a), dr = (t, a) => bal(t, a);
    const grossSales = cr(mon, 'SALES'), discounts = dr(mon, 'DISC'), oldReturns = dr(mon, 'SRET'), netSales = grossSales - discounts - oldReturns, cogs = dr(mon, 'COGS'), wastage = dr(mon, 'WASTE');
    const salaries = dr(mon, 'SAL'), utilities = dr(mon, 'UTIL'), depreciation = dr(mon, 'DEP'), badDebts = dr(mon, 'BAD');
    const profitOf = (t) => cr(t, 'SALES') - dr(t, 'DISC') - dr(t, 'SRET') - dr(t, 'COGS') - dr(t, 'WASTE') - dr(t, 'SAL') - dr(t, 'UTIL') - dr(t, 'DEP') - dr(t, 'BAD') + (t === mon ? hMon.income - hMon.expense : hCum.income - hCum.expense);
    // each bill of the month, net of any reversal (grouped by the record it came from)
    const bills = {};
    entries.forEach((e) => { if (e.date < month + '-01' || e.date > end || String(e.ref).indexOf('utilacc:') !== 0) return; const u = e.lines.reduce((n, l) => n + (l.a === 'UTIL' ? l.dr - l.cr : 0), 0); bills[e.ref] = (bills[e.ref] || 0) + u; });
    const utilityLines = Object.keys(bills).filter((k) => Math.abs(bills[k]) > 0.004).map((k) => ({ id: k.slice(8), amount: bills[k] }));
    const vatNet = cr(cum, 'VAT') - dr(cum, 'VATIN');   // output VAT owed less input VAT reclaimable: positive = payable, negative = refundable
    const sub = (a) => cum.subs.filter((x) => x.a === a);
    const cash = sub('CASH').map((x) => ({ method: x.s, balance: x.dr - x.cr }));
    const ar = sub('AR').map((x) => x.dr - x.cr), ap = sub('AP').map((x) => x.cr - x.dr);
    const accr = cr(cum, 'ACCR'), retained = profitOf(cum);
    const fixedCost = dr(cum, 'FIXED'), accDep = cr(cum, 'ACCDEP'), fixedNet = fixedCost - accDep;
    const vatCollected = sum(entries.filter((e) => e.date >= month + '-01' && e.date <= end && e.kind !== 'vat_payment' && e.of !== 'vat_payment'), (e) => sum(e.lines, (l) => (l.a === 'VAT' ? l.cr - l.dr : 0)));   // VAT added by sales in the month (payments to the government are not collections)
    const balance = {
      month, asAt: month, cash, cashTotal: sum(cash, (x) => x.balance),
      receivables: sum(ar, (b) => Math.max(0, b)), customerAdvances: sum(ar, (b) => Math.max(0, -b)),
      supplierReceivables: sum(ap, (b) => Math.max(0, -b)), payables: sum(ap, (b) => Math.max(0, b)),
      inventory: dr(cum, 'INV'), inTransit: dr(cum, 'TRANSIT'), empAdvances: dr(cum, 'EMPADV'),
      prepaidExpenses: Math.max(0, -accr), accruedExpenses: Math.max(0, accr),
      fixedCost, fixedNet, accumulatedDepreciation: accDep, vatOutput: cr(cum, 'VAT'), vatInput: dr(cum, 'VATIN'), vatPayable: Math.max(0, vatNet), vatRecoverable: Math.max(0, -vatNet),
      capitalOpening: cr(cum, 'CAP_OPEN'), capitalIntroduced: cr(cum, 'CAP_IN'), capital: cr(cum, 'CAP_OPEN') + cr(cum, 'CAP_IN'),
      retained, distributions: dr(cum, 'DIST'), drawings: dr(cum, 'DRAW'),
      otherAssets: hCum.assets, otherLiabilities: hCum.liabilities, otherEquity: hCum.equity
    };
    balance.totalAssets = balance.cashTotal + balance.receivables + balance.supplierReceivables + balance.inventory + balance.inTransit + balance.empAdvances + balance.prepaidExpenses + balance.fixedNet + balance.vatRecoverable + balance.otherAssets;
    balance.totalLiabilities = balance.payables + balance.vatPayable + balance.customerAdvances + balance.accruedExpenses + balance.otherLiabilities;
    balance.totalEquity = balance.capital + retained - balance.distributions - balance.drawings + balance.otherEquity;
    balance.totalLiabilitiesEquity = balance.totalLiabilities + balance.totalEquity;
    balance.check = r2(balance.totalAssets - balance.totalLiabilities - balance.totalEquity);   // must be 0: the ledger always balances, so anything else is a bug
    balance.balanced = Math.abs(balance.check) < 0.01;
    const otherIncome = hMon.income, otherExpenses = hMon.expense, totalExpenses = salaries + utilities + depreciation + badDebts + wastage + otherExpenses;
    const vatInput = sum(entries.filter((e) => e.date >= month + '-01' && e.date <= end), (e) => sum(e.lines, (l) => (l.a === 'VATIN' ? l.dr - l.cr : 0)));
    const income = { month, vatInput, grossSales, discounts, oldReturns, netSales, vatCollected, cogs, grossProfit: netSales - cogs, wastage, salaries, utilities, depreciation, badDebts, otherIncome, otherExpenses, totalExpenses, netProfit: profitOf(mon), utilityLines };
    const rr = (o) => JSON.parse(JSON.stringify(o, (k, v) => typeof v === 'number' ? Math.round(v * 100) / 100 : v));
    return { income: rr(income), balance: rr(balance) };
  }

  /** VAT return for one month, read from the ledger: output VAT on sales less input VAT on purchases = net VAT for the period, then payments and the balance carried.
      Positive closing = still payable to the government; negative = refundable / carried forward. Schedules list the invoices behind each side (reversals show as negatives). */
  function vatReturn(entries, month) {
    const start = month + '-01', end = month + '-31', inM = (e) => e.date >= start && e.date <= end;
    const line = (e, a, side) => sum(e.lines, (l) => (l.a === a ? (side === 'cr' ? l.cr - l.dr : l.dr - l.cr) : 0));
    const isPay = (e) => e.kind === 'vat_payment' || e.of === 'vat_payment';
    const of = (e, k) => e.kind === k || e.of === k;
    const here = entries.filter(inM);
    const salesRows = [], purchaseRows = [];
    here.forEach((e) => {
      if (of(e, 'sale')) { const base = line(e, 'SALES', 'cr') - line(e, 'DISC', 'dr'), vat = line(e, 'VAT', 'cr'); if (r2(base) || r2(vat)) salesRows.push({ date: e.date, ref: e.ref, memo: e.memo, base: r2(base), vat: r2(vat), reversal: e.kind === 'reversal', seq: e.seq || 0 }); }
      if (of(e, 'purchase') || of(e, 'supplier_return')) { const base = line(e, 'INV', 'dr'), vat = line(e, 'VATIN', 'dr'); if (r2(base) || r2(vat)) purchaseRows.push({ date: e.date, ref: e.ref, memo: e.memo, base: r2(base), vat: r2(vat), reversal: e.kind === 'reversal', seq: e.seq || 0 }); }
    });
    const byDate = (a, b) => a.date.localeCompare(b.date) || a.seq - b.seq;
    salesRows.sort(byDate); purchaseRows.sort(byDate);
    const outputVat = sum(here.filter((e) => !isPay(e)), (e) => line(e, 'VAT', 'cr')), inputVat = sum(here, (e) => line(e, 'VATIN', 'dr'));
    const paid = sum(here.filter(isPay), (e) => line(e, 'VAT', 'dr'));
    const before = totals(entries, '', month + '-00'), upto = totals(entries, '', end);
    const pos = (t) => -bal(t, 'VAT') - bal(t, 'VATIN');
    const opening = r2(pos(before)), closing = r2(pos(upto)), net = r2(outputVat - inputVat);
    return { month, salesBase: r2(sum(salesRows, (r) => r.base)), outputVat: r2(outputVat), purchasesBase: r2(sum(purchaseRows, (r) => r.base)), inputVat: r2(inputVat), netVat: net,
      opening, paid: r2(paid), closing, other: r2(closing - (opening + net - paid)), status: closing > 0.004 ? 'payable' : closing < -0.004 ? 'refundable' : 'nil', salesRows, purchaseRows };
  }

  /** Control table: the ledger (which the statements read) against an independent calculation from the records (`report` = recordFigures() in store.js). The records calculation does not feed any statement. Each row: { key, group, report, journal, diff, ok }. */
  function reconcile(entries, report, month, heads) {
    const j = figures(entries, month, heads), rows = [];
    const add = (group, key, rep, jou) => { const diff = r2(jou - rep); rows.push({ key, group, report: r2(rep), journal: r2(jou), diff, ok: Math.abs(diff) <= TOLERANCE }); };
    const ri = report.income, rb = report.balance, ji = j.income, jb = j.balance;
    [['grossSales', 'grossSales'], ['otherIncome', 'otherIncome'], ['otherExpenses', 'otherExpenses'], ['discounts', 'discounts'], ['cogs', 'cogs'], ['wastage', 'wastage'], ['salaries', 'salaries'], ['utilities', 'utilities'], ['depreciation', 'depreciation'], ['badDebts', 'badDebts'], ['netProfit', 'netProfit']]
      .forEach(([k]) => add('income', k, num(ri[k]), num(ji[k])));
    add('income', 'netSales', num(ri.netSales), num(ji.netSales) + num(ji.oldReturns));   // the records calculation never took old-sale returns off sales; compare before them
    add('income', 'oldReturns', 0, num(ji.oldReturns));
    ['cashTotal', 'vatPayable', 'vatRecoverable', 'receivables', 'customerAdvances', 'supplierReceivables', 'payables', 'inventory', 'inTransit', 'empAdvances', 'prepaidExpenses', 'accruedExpenses', 'fixedNet', 'vatPayable', 'capital', 'retained', 'distributions', 'drawings', 'otherAssets', 'otherLiabilities', 'otherEquity', 'totalAssets', 'totalLiabilities', 'totalEquity']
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

  global.DealerJournal = { VERSION, TOLERANCE, ACCOUNTS, ACCOUNT_IDS, HEAD_GROUPS, GROUP_NORMAL, headMap, headBuckets, generate, sync, liveEntries, totals, trialBalance, figures, vatReturn, reconcile, dueGaps };
})(typeof window !== 'undefined' ? window : globalThis);
