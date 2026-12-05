/* Account heads + vouchers through the real dialogs (Select2 clicks), in headless Chromium.
   Guards two bugs: (1) a Select2 inside a <label> opened the native select on top of it; (2) the voucher lines lost their row layout.
   It also enters the demo heads and vouchers suggested to the owner, so they are known to work.
   Run from the project root:  NODE_PATH=$(npm root -g) node review-tests/journal-select2.test.js */
const { chromium } = require('playwright'); const path = require('path');
let pass = 0, fail = 0; const ok = (c, m) => { console.log((c ? 'PASS' : 'FAIL') + ' - ' + m); c ? pass++ : fail++; };
(async () => {
  const b = await chromium.launch(); const pg = await (await b.newContext({ viewport: { width: 1200, height: 1000 } })).newPage();
  const errs = []; pg.on('pageerror', e => errs.push(e.message)); pg.on('console', m => { if (m.type() === 'error') errs.push(m.text()); });
  const url = 'file://' + path.resolve('index.html');
  await pg.goto(url); await pg.evaluate(() => window.DealerAppStore.login('01800000001', '123456'));
  await pg.goto(url + '#/journal'); await pg.reload(); await pg.waitForTimeout(800);
  const A = (f, a) => pg.evaluate(([f, a]) => { const d = window.Alpine.$data(document.querySelector('[x-data]')); return (new Function('d', 'a', 'return (' + f + ')'))(d, a); }, [f, a]);
  const pick = async (sel, text) => { await pg.click(sel + ' .select2-selection'); await pg.waitForSelector('.select2-results__option', { state: 'visible' });
    await pg.click('.select2-results__option:text-matches("(^| · )' + text.replace(/[.*+?^${}()|[\]\\]/g, '\\$&') + '$")'); await pg.waitForTimeout(150); };
  const noLabelWrap = () => pg.evaluate(() => [...document.querySelectorAll('.overlay select[x-select2]')].every(s => !s.closest('label')));

  // a money account is only usable once it holds money: set the opening balances first (Accounts > Opening balance)
  await pg.evaluate(() => { const S = window.DealerAppStore; S.accountOpeningSave({ month: S.localDate().slice(0, 7), cash: { cash: 50000 } }); });
  await pg.reload(); await pg.waitForTimeout(800);
  // ---- 1. account heads ----
  const heads = [['Shop Rent', 'দোকান ভাড়া', 'Expense'], ['Electricity Bill', 'বিদ্যুৎ বিল', 'Expense'], ['Van Fuel & Repair', 'ভ্যান জ্বালানি ও মেরামত', 'Expense'], ['Tea & Snacks', 'চা-নাশতা', 'Expense'],
    ['Commission Income', 'কমিশন আয়', 'Income'], ['Bank Loan', 'ব্যাংক ঋণ', 'Liability'], ['Rent Payable', 'ভাড়া বকেয়া', 'Liability'], ['Furniture & Fittings', 'আসবাব ও ফিটিংস', 'Asset']];
  for (let i = 0; i < heads.length; i++) {
    const [en, bn, grp] = heads[i];
    await pg.click('[data-test=jr-new-head]'); await pg.waitForSelector('[data-test=head-dialog]');
    if (i === 0) { ok(await noLabelWrap(), '1. head dialog: the Select2 is not inside a <label> (no native select pops up)');
      const vis = await pg.$$eval('[data-test=head-dialog] select', s => s.map(x => { const r = x.getBoundingClientRect(); return r.width <= 2 && r.height <= 2; }));
      ok(vis.every(Boolean), '1b. the native select stays hidden behind Select2'); }
    await pg.fill('[data-test=hd-name-en]', en); await pg.fill('[data-test=hd-name-bn]', bn);
    if (grp !== 'Expense') await pick('.field:has([data-test=hd-group])', grp);
    await pg.click('[data-test=hd-save]'); await pg.waitForTimeout(250);
  }
  const hs = await A('d.jrHeads.map(h=>h.nameEn+":"+h.group)'); ok(hs.length === 8 && hs.includes('Bank Loan:liability') && hs.includes('Commission Income:income'), `1c. 8 heads saved with the right groups (${hs.join(', ')})`);

  // ---- 2. vouchers ----
  const typeText = { payment: 'Payment voucher (money out)', receipt: 'Receipt voucher (money in)', journal: 'Journal voucher' };
  const v = async (type, method, narration, lines) => {
    await pg.click('[data-test=jr-new-voucher]'); await pg.waitForSelector('[data-test=voucher-dialog]');
    if (type !== 'payment') { const txt = await pg.$$eval('.select2-results__option', () => 0).catch(() => 0); await pg.click('.field:has([data-test=vc-type]) .select2-selection'); await pg.waitForSelector('.select2-results__option', { state: 'visible' });
      const opts = await pg.$$eval('.select2-results__option', o => o.map(x => x.textContent.trim())); const want = opts.find(x => x.toLowerCase().startsWith(type)); await pg.click('.select2-results__option:text-is("' + want + '")'); await pg.waitForTimeout(150); }
    if (method) await pick('.field:has([data-test=vc-method])', method);
    await pg.fill('[data-test=vc-narration]', narration);
    const have = () => pg.$$eval('[data-test^=vc-line-]', e => e.length);
    while (await have() < lines.length) await pg.click('text=+ Add line');
    while (await have() > lines.length) await pg.click('[data-test=vc-line-' + (await have() - 1) + '] button');
    for (let i = 0; i < lines.length; i++) { const [head, a, c] = lines[i]; await pick('[data-test=vc-line-' + i + ']', head);
      if (type === 'journal') { if (a) await pg.fill('[data-test=vc-debit-' + i + ']', String(a)); if (c) await pg.fill('[data-test=vc-credit-' + i + ']', String(c)); }
      else await pg.fill('[data-test=vc-amount-' + i + ']', String(a)); }
    return;
  };
  const save = async () => { await pg.click('[data-test=vc-save]'); await pg.waitForTimeout(300); const open = await pg.isVisible('[data-test=voucher-dialog]'); if (open) { console.log('   dialog still open:', JSON.stringify(await A('({f:d.formError,e:d.errors,form:d.voucherForm})'))); } };
  const heads2 = async () => A('d.jrHeads.map(h=>h.nameEn+"|"+h.code).join(";")');

  // receipt first so the cash / bank pockets have money
  await v('receipt', 'Cash', 'Bank loan received for the shop', [['Bank Loan', 100000]]);
  ok(await noLabelWrap(), '2. voucher dialog: no Select2 inside a <label>');
  { const r = await pg.evaluate(() => { const rows = [...document.querySelectorAll('[data-test^=vc-line-]')].map(e => { const r = e.getBoundingClientRect(); const ch = [...e.children].map(c => c.getBoundingClientRect()).filter(c => c.width > 0); return { display: getComputedStyle(e).display, sameRow: ch.every(c => Math.abs(c.top - ch[0].top) < 60) }; }); return rows; });
    ok(r.length === 1 && r[0].display === 'grid' && r[0].sameRow, `2b. a voucher line is one grid row (head, amount, remove side by side) ${JSON.stringify(r)}`); }
  await pg.screenshot({ path: '/tmp/voucher-filled.png' });
  await save();
  await v('receipt', 'Cash', 'Commission from the water company', [['Commission Income', 5000]]); await save();
  await v('payment', 'Cash', 'December shop rent', [['Shop Rent', 15000]]); await save();
  await v('payment', 'Cash', 'Van diesel and tea for the team', [['Van Fuel & Repair', 3200], ['Tea & Snacks', 450]]); await save();
  await v('payment', 'Cash', 'Electricity bill - November', [['Electricity Bill', 2850]]); await save();
  await v('journal', '', 'Furniture bought on the bank loan', [['Furniture & Fittings', 25000, 0], ['Bank Loan', 0, 25000]]);
  await pg.screenshot({ path: '/tmp/voucher-journal.png' }); await save();
  await v('journal', '', 'December rent not yet paid (accrual)', [['Shop Rent', 15000, 0], ['Rent Payable', 0, 15000]]); await save();

  const vs = await A('Store.vouchers({}).map(x=>x.number+" "+x.type)'.replace('Store', 'window.DealerAppStore'));
  ok(vs.length === 7, `2c. 7 vouchers saved (${vs.join(', ')})`);
  ok(vs.filter(x => /^PV/.test(x)).length === 3 && vs.filter(x => /^RV/.test(x)).length === 2 && vs.filter(x => /^JV/.test(x)).length === 2, '2d. 3 payment, 2 receipt and 2 journal vouchers');
  const tb = await pg.evaluate(() => { const S = window.DealerAppStore; return S.journalReconcile ? S.journalReconcile(S.localDate().slice(0, 7)) : null; });
  ok(tb && tb.rows.length > 0 && tb.matched === tb.rows.length, '2e. every journal line still reconciles with the reports after these entries (' + (tb && tb.matched) + ' of ' + (tb && tb.rows.length) + ')');
  const trial = await pg.evaluate(() => { const S = window.DealerAppStore; const t = S.journalTrialBalance(S.localDate().slice(0, 7)); return { dr: t.totalDr ?? t.dr, cr: t.totalCr ?? t.cr, keys: Object.keys(t).join(',') }; });
  ok(trial.dr !== undefined && Math.abs(trial.dr - trial.cr) < 0.005, '2f. trial balance: debits = credits (' + JSON.stringify(trial) + ')');
  await pg.click('text=Vouchers'); await pg.waitForTimeout(400); await pg.screenshot({ path: '/tmp/vouchers-list.png' });
  ok(errs.length === 0, `3. no console errors (${errs.slice(0, 3).join(' || ')})`);
  console.log(`${pass} passed, ${fail} failed`); await b.close(); process.exit(fail ? 1 : 0);
})();
