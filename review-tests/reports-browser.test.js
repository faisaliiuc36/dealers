/* Review 14: Reports hub. The report tables are calculated on the screen (js/app.js), so this test opens the app in headless Chromium.
   Run from the project root:  NODE_PATH=$(npm root -g) node review-tests/reports-browser.test.js   (needs Playwright + Chromium) */
const { chromium } = require('playwright'); const path = require('path'); const fs = require('fs');
let pass = 0, fail = 0; const ok = (c, m) => { console.log((c ? 'PASS' : 'FAIL') + ' - ' + m); c ? pass++ : fail++; };
(async () => {
  const b = await chromium.launch(); const ctx = await b.newContext({ acceptDownloads: true, viewport: { width: 1200, height: 900 } }); const pg = await ctx.newPage();
  const errs = []; pg.on('pageerror', e => errs.push(e.message)); pg.on('console', m => { if (m.type() === 'error') errs.push(m.text()); });
  const url = 'file://' + path.resolve('index.html');
  await pg.goto(url); await pg.evaluate(() => window.DealerAppStore.login('01800000001', '123456'));
  await pg.goto(url + '#/reports'); await pg.reload(); await pg.waitForSelector('.rp', { state: 'attached' });
  // ---- seed through the store ----
  const seed = await pg.evaluate(() => {
    const S = window.DealerAppStore, T = () => S.tenantData(), d0 = T(), sales = d0.users.find(u => u.role === 'salesman'), driver = d0.users.find(u => u.role === 'delivery'), P = d0.products[0];
    S.addInitialStock({ productId: P.id, qty: 200, unitCost: 50, price: 80, basis: 'unit' });
    S.saveCustomer({ shopEn: '=Shop Eq', phone: '01711000091', salesmanId: sales.id, area: 'X', openingDue: 0 });
    const shop = T().customers.find(c => c.shopEn === '=Shop Eq');
    const done = S.createOrder({ customerId: shop.id, items: [{ productId: P.id, qty: 10 }] }); S.assignDelivery(done.id, driver.id); S.startDelivery({ deliveryManId: driver.id, orderIds: [done.id] });
    S.settleDelivery({ deliveryManId: driver.id, date: S.localDate(), orders: [{ orderId: done.id, lines: [{ delivered: 10 }], paid: 300.333, method: 'cash' }], adjustments: [] });
    const gone = S.createOrder({ customerId: shop.id, items: [{ productId: P.id, qty: 7 }] }); S.cancelOrder(gone.id, 'test');
    const waiting = S.createOrder({ customerId: shop.id, items: [{ productId: P.id, qty: 3 }] });
    S.directSell({ items: [{ productId: P.id, qty: 1, price: 80 }], paid: 80, method: 'cash' });   // a walk-in cash sale creates the Walk-in customer
    return { today: S.localDate(), sold: 10 * 80 + 80, cancelled: 7 * 80, waiting: 3 * 80, hasWalkIn: T().customers.some(c => c.walkIn) };
  });
  // ---- helpers that drive the Alpine screen ----
  const rows = (type, extra) => pg.evaluate(([type, extra]) => { const A = window.Alpine.$data(document.querySelector('[x-data]')); A.refresh && A.refresh(); A.reportType = type; A.reportFrom = extra.from; A.reportTo = extra.to; A.lang = 'en'; return A.reportRows(); }, [type, extra || { from: seed.today, to: seed.today }]);
  const R = (type) => rows(type, { from: seed.today, to: seed.today });

  // 1. cancelled and waiting orders are not sales
  { const r = await R('sales'); const row = r.rows[0] || [];
    ok(row[1] === 3, `1. Daily sales: 3 orders = delivered + waiting + walk-in; the cancelled one is not counted (orders shown ${row[1]})`);
    ok(Math.abs(Number(row[2]) - (seed.sold + seed.waiting)) < 0.01, `1b. Daily sales subtotal does not include the cancelled order (subtotal ${row[2]}, sold ${seed.sold}, cancelled ${seed.cancelled})`); }
  { const r = await R('salesman'); const row = r.rows.find(x => Number(x[1]) > 0) || [];
    ok(Number(row[1]) === 2, `2. Sales representative report: delivered + waiting, not the cancelled one (orders ${row[1]})`); }
  // 3. profit counts only delivered orders (a waiting order has sold nothing and cost nothing yet)
  { const r = await R('profit'); const row = r.rows[0] || [];
    ok(Math.abs(Number(row[1]) - seed.sold) < 0.01, `3. Profit report: net sales are the delivered order only (${row[1]} vs ${seed.sold})`);
    ok(Math.abs(Number(row[2]) - 550) < 0.01, `3b. Profit report: cost is the delivered goods only (${row[2]} vs 550)`); }
  // 4. the Walk-in customer is not a shop
  { const r = await R('collection'); ok(!r.rows.some(x => /walk-in|খুচরা/i.test(String(x[0]))), `4. Collection report does not list the Walk-in customer (has one: ${seed.hasWalkIn})`); }
  // 5. a reversed date range
  { const r = await rows('sales', { from: seed.today, to: '2000-01-01' }); ok(r.rows.length >= 0, '5. a reversed range does not crash'); 
    const right = await rows('sales', { from: '2000-01-01', to: seed.today });
    ok(r.rows.length === right.rows.length && right.rows.length > 0, `5b. a reversed range gives the same rows as the right-way-round range (${r.rows.length} vs ${right.rows.length})`); }
  // 6. download: compact CSV
  await pg.evaluate((t) => { const A = window.Alpine.$data(document.querySelector('[x-data]')); A.reportType = 'collection'; A.reportFrom = t; A.reportTo = t; A.lang = 'en'; A.reportQuery = ''; }, seed.today);
  const dl = async (q) => { await pg.evaluate((q) => { const A = window.Alpine.$data(document.querySelector('[x-data]')); A.reportQuery = q; }, q); const [d] = await Promise.all([pg.waitForEvent('download'), pg.evaluate(() => window.Alpine.$data(document.querySelector('[x-data]')).reportExportCsv())]); const p = await d.path(); return { name: d.suggestedFilename(), text: fs.readFileSync(p, 'utf8') }; };
  { const f = await dl('Shop Eq');
    ok(!/"=Shop Eq"/.test(f.text) && /'=Shop Eq|"'=Shop Eq/.test(f.text), '6. a shop name that starts with = is neutralised in the CSV (no spreadsheet formula)');
    ok(!/\d\.\d{3,}/.test(f.text), '6b. numbers in the CSV are rounded to the paisa (no 300.33300000000003)');
    ok(f.text.split(/\r?\n/).filter(x => /Eq/.test(x)).length === 1 && !/Walk-in/i.test(f.text), '6c. the CSV holds what the screen shows after the search (only the matching shop)');
    ok(f.name.includes(seed.today), `6d. the file name carries the date range (${f.name})`); }
  { await pg.evaluate((t) => { const A = window.Alpine.$data(document.querySelector('[x-data]')); A.reportType = 'sales'; A.reportFrom = t; A.reportTo = t; A.reportQuery = ''; }, seed.today);
    const f = await dl(''); const lines = f.text.replace(/^\uFEFF/, '').split(/\r?\n/).filter(Boolean); ok(/Total|মোট/.test(lines[lines.length - 1]), '6e. the CSV ends with a totals row like the screen'); }
  // 7. the delivery summary report is on the page, in the People group, with a total row
  { const r = await R('delivery_summary'); ok(r.columns.length === 11 && r.rows.length === 1 && r.rows[0][2] === 1 && r.rows[0][3] === 1, `7. Delivery summary: one row, 1 order sent and delivered (${JSON.stringify(r.rows[0])})`);
    const g = await pg.evaluate(() => { const A = window.Alpine.$data(document.querySelector('[x-data]')); return A.reportGroups().flatMap(x => x.items.map(i => x.title + ':' + i.id)); });
    ok(g.some(x => /People:delivery_summary|মানুষ:delivery_summary/.test(x)), 'the Delivery summary is in the report list');
    await pg.evaluate((t) => { const A = window.Alpine.$data(document.querySelector('[x-data]')); A.reportType = 'delivery_summary'; A.reportFrom = t; A.reportTo = t; A.reportQuery = ''; A.lang = 'bn'; }, seed.today);
    const bn = await pg.evaluate(() => window.Alpine.$data(document.querySelector('[x-data]')).reportRows().columns); ok(!bn.some(c => /^[A-Za-z ]+$/.test(c)), `7b. Delivery summary columns are all in Bangla (${bn.join(' | ')})`);
    await pg.evaluate(() => { window.Alpine.$data(document.querySelector('[x-data]')).lang = 'en'; });
    const f = await dl(''); const last = f.text.replace(/^\uFEFF/, '').split(/\r?\n/).filter(Boolean).pop(); ok(/^"Total"/.test(last), `7c. its CSV ends with the totals row (${last})`); }
  ok(errs.length === 0, 'no console errors ' + JSON.stringify(errs.slice(0, 3)));
  await b.close(); console.log(`\n${pass} passed, ${fail} failed`); process.exit(fail ? 1 : 0);
})().catch(e => { console.error('TEST CRASH', e.message); process.exit(1); });
