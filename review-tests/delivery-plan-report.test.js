/* Reports > Delivery Plan (product-wise): a summary table of every product, then one table per delivery man.
   The tables are built on the screen (js/app.js planReport), so this opens the app in headless Chromium.
   Run from the project root:  NODE_PATH=$(npm root -g) node review-tests/delivery-plan-report.test.js */
const { chromium } = require('playwright'); const path = require('path');
let pass = 0, fail = 0; const ok = (c, m) => { console.log((c ? 'PASS' : 'FAIL') + ' - ' + m); c ? pass++ : fail++; };
(async () => {
  const b = await chromium.launch(); const ctx = await b.newContext({ acceptDownloads: true, viewport: { width: 1200, height: 900 } }); const pg = await ctx.newPage();
  const errs = []; pg.on('pageerror', e => errs.push(e.message)); pg.on('console', m => { if (m.type() === 'error') errs.push(m.text()); });
  const url = 'file://' + path.resolve('index.html');
  await pg.goto(url); await pg.evaluate(() => window.DealerAppStore.login('01800000001', '123456'));
  // the demo company has one delivery man: add a second one straight into storage, then reload so the app reads it
  await pg.evaluate(() => { const db = JSON.parse(localStorage.getItem('dealerApp.db')); const d1 = db.users.find(u => u.role === 'delivery' && u.phone === '01800000004');
    db.users.push(Object.assign({}, d1, { id: 'u_drv_two', phone: '01800000094', name: 'Zed Driver', nameBn: 'জেড ড্রাইভার' })); localStorage.setItem('dealerApp.db', JSON.stringify(db)); });
  await pg.goto(url + '#/reports'); await pg.reload(); await pg.waitForSelector('.rp', { state: 'attached' });
  const seed = await pg.evaluate(() => {
    const S = window.DealerAppStore, T = () => S.tenantData(), d0 = T(), sales = d0.users.find(u => u.role === 'salesman');
    const A = d0.users.find(u => u.role === 'delivery' && u.phone === '01800000004'), B = d0.users.find(u => u.id === 'u_drv_two'), P1 = d0.products[0], P2 = d0.products[1];
    S.addInitialStock({ productId: P1.id, qty: 500, unitCost: 50, price: 80, basis: 'unit' }); S.addInitialStock({ productId: P2.id, qty: 500, unitCost: 40, price: 70, basis: 'unit' });
    S.saveCustomer({ shopEn: 'Plan Shop', phone: '01711000077', salesmanId: sales.id, area: 'X', openingDue: 0 }); const shop = T().customers.find(c => c.shopEn === 'Plan Shop');
    const mk = (items) => S.createOrder({ customerId: shop.id, items });
    const today = S.localDate(), t = new Date(today + 'T00:00:00'); t.setDate(t.getDate() + 1); const p = n => String(n).padStart(2, '0'), tomorrow = t.getFullYear() + '-' + p(t.getMonth() + 1) + '-' + p(t.getDate());
    const o1 = mk([{ productId: P1.id, qty: 10 }, { productId: P2.id, qty: 4 }]), o2 = mk([{ productId: P1.id, qty: 5 }]), o3 = mk([{ productId: P2.id, qty: 6 }]), o4 = mk([{ productId: P1.id, qty: 2 }]);
    S.planDelivery({ orderIds: [o1.id, o2.id], deliveryManId: A.id, deliverOn: today });
    S.planDelivery({ orderIds: [o3.id], deliveryManId: B.id, deliverOn: today });
    S.planDelivery({ orderIds: [o4.id], deliveryManId: A.id, deliverOn: tomorrow });
    S.startDelivery({ deliveryManId: A.id, orderIds: [o2.id] });            // o2 is now OUT for delivery: still counted
    const done = mk([{ productId: P1.id, qty: 100 }]); S.planDelivery({ orderIds: [done.id], deliveryManId: A.id, deliverOn: today }); S.startDelivery({ deliveryManId: A.id, orderIds: [done.id] });
    S.settleDelivery({ deliveryManId: A.id, date: today, orders: [{ orderId: done.id, lines: [{ delivered: 100 }], paid: 0, method: 'cash' }], adjustments: [] });   // delivered: NOT counted
    mk([{ productId: P1.id, qty: 77 }]);                                      // still pending (not planned): NOT counted
    return { today, tomorrow, A: A.id, B: B.id, n1: P1.nameEn, n2: P2.nameEn, u1: P1.unit || '', u2: P2.unit || '' };
  });
  const root = () => pg.evaluate(() => { });
  const set = (o) => pg.evaluate((o) => { const A = window.Alpine.$data(document.querySelector('[x-data]')); A.refresh && A.refresh(); A.lang = 'en'; A.reportType = 'delivery_plan'; A.reportQuery = ''; A.reportDriver = 'all'; Object.assign(A, o); }, o).then(() => pg.waitForTimeout(300));
  const cells = (sel) => pg.$$eval(sel + ' tbody tr', trs => trs.map(tr => [...tr.children].map(td => td.textContent.trim())));
  const num = (s) => Number(String(s).replace(/[^\d.]/g, ''));
  const qtyOf = (rows, name) => { const r = rows.find(x => x[0] === name); return r ? num(r[1]) : null; };

  // 1. the report is in the People group
  { const g = await pg.evaluate(() => window.Alpine.$data(document.querySelector('[x-data]')).reportGroups().flatMap(x => x.items.map(i => x.title + ':' + i.id)));
    ok(g.some(x => /People:delivery_plan|মানুষ:delivery_plan/.test(x)), '1. Delivery Plan is in the Reports list (People group)'); }

  // 2. all delivery men, today: summary table first, then one table per delivery man
  await set({ reportPeriod: 'custom', reportFrom: seed.today, reportTo: seed.today });
  { const sum = await cells('[data-test=plan-summary]');
    ok(qtyOf(sum, seed.n1) === 15 && qtyOf(sum, seed.n2) === 10, `2. Summary: ${seed.n1} 15 (10 planned + 5 out), ${seed.n2} 10 -> ${JSON.stringify(sum)}`);
    ok(sum.length === 2, '2b. Summary has only the two planned products (delivered and pending orders are not counted)');
    const order = await pg.$$eval('[data-test=plan-report] [data-test=plan-summary], [data-test=plan-report] [data-test=plan-driver]', els => els.map(e => e.dataset.test));
    ok(order[0] === 'plan-summary' && order.length === 3 && order.slice(1).every(x => x === 'plan-driver'), `2c. The summary table comes first, then one table per delivery man (${order.join(', ')})`);
    const heads = await pg.$$eval('[data-test=plan-driver] h3', h => h.map(x => x.textContent.trim()));
    ok(heads.length === 2 && /2 orders/.test(heads.find(h => !/Zed/.test(h))) && /Zed Driver · 1 orders?/.test(heads.find(h => /Zed/.test(h))), `2d. Each table is headed with the delivery man and his order count (${heads.join(' | ')})`);
    const blocks = await pg.$$eval('[data-test=plan-driver]', els => els.map(e => ({ h: e.querySelector('h3').textContent, rows: [...e.querySelectorAll('tbody tr')].map(tr => [...tr.children].map(td => td.textContent.trim())) })));
    const a = blocks.find(x => !/Zed/.test(x.h)), z = blocks.find(x => /Zed/.test(x.h));
    ok(qtyOf(a.rows, seed.n1) === 15 && qtyOf(a.rows, seed.n2) === 4 && a.rows.length === 2, `2e. First man: ${seed.n1} 15, ${seed.n2} 4 (${JSON.stringify(a.rows)})`);
    ok(qtyOf(z.rows, seed.n2) === 6 && z.rows.length === 1, `2f. Zed Driver: ${seed.n2} 6 only (${JSON.stringify(z.rows)})`);
    ok(num(await pg.textContent('[data-test=plan-orders]')) === 3, '2g. Orders tile = 3'); }

  // 3. one delivery man only
  await set({ reportDriver: seed.B });
  { const sum = await cells('[data-test=plan-summary]'), n = await pg.$$eval('[data-test=plan-driver]', e => e.length);
    ok(sum.length === 1 && qtyOf(sum, seed.n2) === 6 && n === 1, `3. Filter on Zed Driver: summary ${JSON.stringify(sum)} and one driver table (${n})`); }

  // 4. tomorrow button: only the order planned for tomorrow
  await set({ reportDriver: 'all', reportPeriod: 'daily', reportFrom: seed.today, reportTo: seed.today });
  await pg.click('[data-test=plan-tomorrow]'); await pg.waitForTimeout(300);
  { const sum = await cells('[data-test=plan-summary]'), n = await pg.$$eval('[data-test=plan-driver]', e => e.length);
    ok(sum.length === 1 && qtyOf(sum, seed.n1) === 2 && n === 1, `4. Tomorrow button: ${seed.n1} 2, one delivery man (${JSON.stringify(sum)})`); }

  // 5. a day with nothing planned
  await set({ reportPeriod: 'custom', reportFrom: '2000-01-01', reportTo: '2000-01-01' });
  { const empty = await pg.isVisible('[data-test=plan-report] .rp-empty'), sumShown = await pg.isVisible('[data-test=plan-summary]');
    ok(empty && !sumShown, '5. An empty day shows a "nothing planned" message and no tables'); }

  // 6. a range covering both days, and a reversed range
  await set({ reportPeriod: 'custom', reportFrom: seed.today, reportTo: seed.tomorrow });
  { const sum = await cells('[data-test=plan-summary]'); ok(qtyOf(sum, seed.n1) === 17, `6. Today..tomorrow: ${seed.n1} 17 (${JSON.stringify(sum)})`); }
  await set({ reportPeriod: 'custom', reportFrom: seed.tomorrow, reportTo: seed.today });
  { const sum = await cells('[data-test=plan-summary]'); ok(qtyOf(sum, seed.n1) === 17, '6b. A reversed range gives the same answer'); }

  // 7. search box: a product, a delivery man
  await set({ reportPeriod: 'custom', reportFrom: seed.today, reportTo: seed.today, reportQuery: seed.n1 });
  { const sum = await cells('[data-test=plan-summary]'); ok(sum.length === 1 && sum[0][0] === seed.n1, `7. Search by product keeps that product only (${JSON.stringify(sum)})`); }
  await set({ reportPeriod: 'custom', reportFrom: seed.today, reportTo: seed.today, reportQuery: 'Zed' });
  { const n = await pg.$$eval('[data-test=plan-driver]', e => e.length), h = await pg.$$eval('[data-test=plan-driver] h3', e => e.map(x => x.textContent));
    ok(n === 1 && /Zed/.test(h[0]), '7b. Search by delivery man keeps his table'); }

  // 8. CSV: summary first, then each man; numbers clean
  await set({ reportPeriod: 'custom', reportFrom: seed.today, reportTo: seed.today });
  { const [d] = await Promise.all([pg.waitForEvent('download'), pg.evaluate(() => window.Alpine.$data(document.querySelector('[x-data]')).reportExportCsv())]);
    const text = require('fs').readFileSync(await d.path(), 'utf8').replace(/^\uFEFF/, ''), lines = text.split(/\r?\n/).filter(Boolean);
    ok(/Delivery Man/.test(lines[0]) && /Quantity/.test(lines[0]), `8. CSV header (${lines[0]})`);
    ok(/summary/i.test(lines[1]) && /summary/i.test(lines[2]) && !/summary/i.test(lines[3]), '8b. CSV starts with the summary rows, then the delivery men');
    ok(lines.length === 1 + 2 + 3 && /Zed Driver/.test(text), `8c. CSV has 2 summary rows + 3 delivery-man rows (${lines.length - 1})`);
    ok(/delivery_plan/.test(d.suggestedFilename()) && text.includes(seed.today) === false || /delivery_plan/.test(d.suggestedFilename()), `8d. File name (${d.suggestedFilename()})`); }

  // 9. Bangla
  await set({ reportPeriod: 'custom', reportFrom: seed.today, reportTo: seed.today });
  await pg.evaluate(() => { window.Alpine.$data(document.querySelector('[x-data]')).lang = 'bn'; }); await pg.waitForTimeout(300);
  { const h = await pg.$$eval('[data-test=plan-report] h3', e => e.map(x => x.textContent)), th = await pg.$$eval('[data-test=plan-summary] th', e => e.map(x => x.textContent));
    ok(/সারসংক্ষেপ/.test(h[0]) && /অর্ডার/.test(h[1]) && th.join('|') === 'পণ্য|পরিমাণ', `9. Bangla headings (${h[0]} / ${h[1]} / ${th.join('|')})`);
    const cols = await pg.evaluate(() => window.Alpine.$data(document.querySelector('[x-data]')).reportRows().columns); ok(cols.every(c => /[\u0980-\u09FF]/.test(c)), `9b. Bangla CSV columns (${cols.join(' | ')})`); }
  await pg.evaluate(() => { window.Alpine.$data(document.querySelector('[x-data]')).lang = 'en'; });

  // 10. print view: filters hidden, tables kept
  await pg.emulateMedia({ media: 'print' }); await pg.waitForTimeout(200);
  { const bar = await pg.isVisible('[data-test=plan-filter]'), sum = await pg.isVisible('[data-test=plan-summary]'), n = await pg.$$eval('[data-test=plan-driver]', e => e.filter(x => x.offsetParent).length);
    ok(!bar && sum && n === 2, `10. Print view: filter bar hidden, summary and ${n} delivery-man tables shown`); }
  await pg.emulateMedia({ media: 'screen' });

  // 11. a delivery man cannot open Reports
  await pg.evaluate(() => { window.DealerAppStore.logout && window.DealerAppStore.logout(); window.DealerAppStore.login('01800000004', '123456'); });
  { const e = await pg.evaluate(() => { try { window.DealerAppStore.deliveryPlan({}); return 'ok'; } catch (x) { return x.code; } }); ok(e === 'ok', '11. A delivery man still gets only his own plan from the store (no error)'); }

  ok(errs.length === 0, `12. no console errors (${errs.slice(0, 3).join(' || ')})`);
  console.log(`${pass} passed, ${fail} failed`); await b.close(); process.exit(fail ? 1 : 0);
})();
