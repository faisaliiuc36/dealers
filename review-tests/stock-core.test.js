/* Review 5: Stock (wastage, return to supplier, movement history). Run from the project root. */
const fs=require('fs'), vm=require('vm');
const mem={}; const ls={getItem:k=>k in mem?mem[k]:null,setItem:(k,v)=>{mem[k]=String(v)},removeItem:k=>{delete mem[k]}};
const win={localStorage:ls,sessionStorage:ls,addEventListener(){},removeEventListener(){},dispatchEvent(){}}; win.window=win;
const ctx=vm.createContext(Object.assign(win,{console,Date,Math,JSON,Number,String,Array,Object,Set,Map,Error,RegExp,Intl,parseFloat,parseInt,isFinite,isNaN,setTimeout,crypto:require('crypto').webcrypto}));
for (const f of ['js/journal.js','js/store.js']) vm.runInContext(fs.readFileSync(f,'utf8'),ctx,{filename:f});
const S=win.DealerAppStore; S.init();
const assignGo=(id,dm,opts)=>{ const r=S.assignDelivery(id,dm,opts); S.startDelivery({deliveryManId:dm,orderIds:[id]}); return r; }; // plan, then confirm on the Delivery start page
const forceClose=(m)=>{ const db2=JSON.parse(mem['dealerApp.db']); db2.accountClosures.push({id:'close_t'+m,companyId:db2.users.find(u=>u.phone==='01800000001').companyId,month:m,closedAt:new Date().toISOString(),closedBy:'t'}); mem['dealerApp.db']=JSON.stringify(db2); S.init(); };

let pass=0, fail=0; const ok=(c,m)=>{ console.log((c?'PASS':'FAIL')+' - '+m); c?pass++:fail++; };
const thr=(fn)=>{ try{ fn(); return null; }catch(e){ return e.code||e.message||String(e); } };
const thrErr=(fn)=>{ try{ fn(); return null; }catch(e){ return e; } };
const login=(p)=>{ S.logout(); S.login(p,'123456'); };
const OWNER='01800000001', OPER='01800000002', SALES='01800000003', DRIVER='01800000004';

login(OWNER);
const today=S.localDate();
const D=()=>S.tenantData();
const dayAgo=(n)=>{ const d=new Date(); d.setDate(d.getDate()-n); return d.getFullYear()+'-'+String(d.getMonth()+1).padStart(2,'0')+'-'+String(d.getDate()).padStart(2,'0'); };
const batch=(id)=>D().batches.find(b=>b.id===id);
const prodOf=(id)=>D().products.find(p=>p.id===id);
const decimals=(n)=>Math.abs(n*100-Math.round(n*100))<1e-9;
let _mark=0; const nAdj=()=>D().stockAdjustments.length;
const sales=D().users.find(u=>u.role==='salesman'), driver=D().users.find(u=>u.role==='delivery');

// ---- setup: a supplier, a purchase with 2 products, and a manual batch ----
const sup=S.saveSupplier({nameEn:'Stock Test Supplier',phone:'01711000001',openingDue:0});
const P=D().products[0], P2=D().products[1];
const pur=S.createPurchase({supplierId:sup.id,invoiceNo:'ST-1',date:dayAgo(10),items:[{productId:P.id,qty:100,unitCost:33.333},{productId:P2.id,qty:50,unitCost:20}],paid:0});
const pRow=D().purchases.find(x=>x.supplierId===sup.id);
const bP=batch(pRow.items[0].batchId), bP2=batch(pRow.items[1].batchId);
const man=S.addBatch({productId:P.id,qty:40,unitCost:12.5,date:dayAgo(10)});
const supBal=()=>{ const r=S.supplierLedger(sup.id); return r.length?r[r.length-1].balance:0; };

// ---------- quantity ----------
let n0=nAdj(), rem0=batch(man.id).remaining;
let e=thr(()=>S.recordWastage({batchId:man.id,qty:0.0004,cause:'expired',date:today}));
ok(e==='validation' && nAdj()===n0 && batch(man.id).remaining===rem0, `1. a wastage quantity that rounds to zero is refused, no empty movement (got ${e})`);
n0=nAdj(); e=thr(()=>S.returnToSupplier({batchId:bP.id,qty:0.0004,date:today}));
ok(e==='validation' && nAdj()===n0, `1b. same for a return to supplier (got ${e})`);
n0=nAdj(); e=thr(()=>S.recordWastage({batchId:man.id,qty:rem0+1,cause:'expired',date:today}));
ok(e==='validation' && nAdj()===n0, `1c. more than the batch holds is refused (got ${e})`);
n0=nAdj(); e=thr(()=>S.recordWastage({batchId:man.id,qty:'abc',cause:'expired',date:today}));
ok(e==='validation' && nAdj()===n0, `1d. a non-number quantity is refused (got ${e})`);

// ---------- dates ----------
let err=thrErr(()=>S.recordWastage({batchId:man.id,qty:1,cause:'expired',date:'2099-01-01'}));
ok(err && err.code==='validation' && err.fields && err.fields.date==='err_date_future' && nAdj()===n0, `2. a future date says "date cannot be in the future" (got ${err&&err.fields&&err.fields.date})`);
n0=nAdj(); err=thrErr(()=>S.returnToSupplier({batchId:bP.id,qty:1,date:'2099-01-01'}));
ok(err && err.code==='validation' && err.fields && err.fields.date==='err_date_future' && nAdj()===n0, `2b. same for a return to supplier (got ${err&&err.fields&&err.fields.date})`);
n0=nAdj(); e=thr(()=>S.recordWastage({batchId:man.id,qty:1,cause:'expired',date:'not-a-date'}));
ok(e==='validation' && nAdj()===n0, `3. a broken date is refused instead of silently using today (got ${e})`);
n0=nAdj(); e=thr(()=>S.recordWastage({batchId:man.id,qty:1,cause:'expired',date:dayAgo(30)}));
ok(e==='validation' && nAdj()===n0, `4. wastage dated BEFORE the batch existed is refused (got ${e})`);
n0=nAdj(); e=thr(()=>S.returnToSupplier({batchId:bP.id,qty:1,date:dayAgo(30)}));
ok(e==='validation' && nAdj()===n0, `4b. a return dated BEFORE the purchase is refused (got ${e})`);

// ---------- no input ----------
ok(thr(()=>S.recordWastage())==='validation', '5. recordWastage() with nothing gives a normal validation error, not a crash');
ok(thr(()=>S.returnToSupplier())==='validation', '5b. returnToSupplier() with nothing gives a normal validation error');
ok(thr(()=>S.addInitialStock())==='validation', '5c. addInitialStock() with nothing gives a normal validation error');
ok(thr(()=>S.addInitialStockBulk())==='validation', '5d. addInitialStockBulk() with nothing gives a normal validation error');
ok(thr(()=>S.addBatch())==='validation', '5e. addBatch() with nothing gives a normal validation error');

// ---------- amounts ----------
const pur2=S.createPurchase({supplierId:sup.id,invoiceNo:'ST-2',date:dayAgo(5),items:[{productId:P.id,qty:100,unitCost:33.333}],paid:0});
// Purchases now round the unit cost to the paisa (Review 7). To keep testing the return rounding on an OLD saved batch, give this batch a 3-decimal cost directly in the saved data.
{ const bid=D().purchases.find(x=>x.invoiceNo==='ST-2').items[0].batchId, db2=JSON.parse(mem['dealerApp.db']); db2.batches.find(x=>x.id===bid).unitCost=33.333; mem['dealerApp.db']=JSON.stringify(db2); S.init(); login(OWNER); }
const bF=batch(D().purchases.find(x=>x.invoiceNo==='ST-2').items[0].batchId);
const man2=S.addBatch({productId:P.id,qty:40,unitCost:12.5,date:dayAgo(5)});
const sumRem=(pid)=>D().batches.filter(b=>b.productId===pid).reduce((n,b)=>n+b.remaining,0);
const before=supBal(), stock0=prodOf(P.id).stock;
const r1=S.returnToSupplier({batchId:bF.id,qty:3,date:today});
ok(decimals(r1.amount) && r1.amount===100, `6. return amount is rounded to the paisa (3 x 33.333 = ${r1.amount})`);
ok(Math.abs((before-supBal())-r1.amount)<1e-9, `6b. supplier balance falls by exactly the returned amount (${before} -> ${supBal()})`);
ok(batch(bF.id).remaining===97 && prodOf(P.id).stock===stock0-3 && prodOf(P.id).stock===sumRem(P.id), '6c. batch and product stock go down by the quantity and stay equal to the sum of batches');
const w1=S.recordWastage({batchId:man2.id,qty:2.5,cause:'expired',date:today});
ok(w1.amount===31.25 && batch(man2.id).remaining===37.5, '6d. wastage loss = qty x batch cost, batch goes down');

// ---------- permissions and company isolation ----------
login(SALES);
ok(thr(()=>S.recordWastage({batchId:man.id,qty:1,cause:'expired',date:today}))==='forbidden', '7. salesman cannot record wastage');
ok(thr(()=>S.returnToSupplier({batchId:bP.id,qty:1,date:today}))==='forbidden', '7b. salesman cannot return stock');
ok(thr(()=>S.stockMovements(bP.id))==='forbidden', '7c. salesman cannot read stock movements');
login(DRIVER);
ok(thr(()=>S.recordWastage({batchId:man.id,qty:1,cause:'expired',date:today}))==='forbidden', '7d. delivery man cannot record wastage');
login(OPER);
ok(thr(()=>S.recordWastage({batchId:man.id,qty:1,cause:'expired',date:today}))===null, '7e. operator CAN record wastage');
login(OWNER);

// ---------- closed month (uses its own batches, closes a month long ago) ----------
const oldM=dayAgo(400).slice(0,7), oldD=oldM+'-15';
let closedNow=false;
if(S.closeAccountsMonth){ try{ forceClose(oldM); }catch(x){ console.log('close error',x.code||x.message); } closedNow=!!(D().accountClosures||[]).some(c=>c.month===oldM); }
if(closedNow){
  n0=nAdj();
  e=thr(()=>S.recordWastage({batchId:man2.id,qty:1,cause:'expired',date:oldD}));
  ok(e!==null && nAdj()===n0, `8. wastage into a closed month is refused (got ${e})`);
  e=thr(()=>S.returnToSupplier({batchId:bF.id,qty:1,date:oldD}));
  ok(e!==null && nAdj()===n0, `8b. a return into a closed month is refused (got ${e})`);
} else console.log('SKIP - could not close a month in this test setup');

// ---------- movement history balance ----------
const mv=S.stockMovements(man2.id);
ok(mv.calculated===mv.remaining, `9. history balance (${mv.calculated}) equals what is left in the batch (${mv.remaining})`);
const mv2=S.stockMovements(bF.id);
ok(mv2.calculated===mv2.remaining && mv2.rows.every(r=>r.balance>=0), `9b. return shows in the history and the balance never goes negative (${mv2.calculated} vs ${mv2.remaining})`);
ok(mv2.rows.some(r=>r.type==='return' && r.supplierEn==='Stock Test Supplier'), '9c. the return row names the supplier');

// ---------- orders still move stock in step ----------
const cust=S.saveCustomer({shopEn:'Stock shop',phone:'01722222222',salesmanId:sales.id,openingDue:0});
const o=S.createOrder({customerId:cust.id,items:[{productId:P2.id,qty:10}]});
assignGo(o.id,driver.id);
const mv3=S.stockMovements(bP2.id);
ok(mv3.calculated===mv3.remaining && mv3.remaining===40, `10. an order sent for delivery shows as "out" and the balance still matches (${mv3.calculated}/${mv3.remaining})`);

console.log(`\n${pass} passed, ${fail} failed`);
