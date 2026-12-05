/* Review 8: Payments and Due Collection (money in from shops, refunds to shops, who sees what). Run from the project root. */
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
const login=(p)=>{ S.logout(); S.login(p,'123456'); };
const OWNER='01800000001', OPER='01800000002', SALES='01800000003', DRIVER='01800000004', SUPER='01700000000';
login(OWNER);
const today=S.localDate(), T=()=>S.tenantData();
const d0=T(), sales=d0.users.find(u=>u.role==='salesman'), driver=d0.users.find(u=>u.role==='delivery');
const P=d0.products[0], P2=d0.products[1];
S.addInitialStock({productId:P.id,qty:500,unitCost:50,price:P.price||80,basis:'unit'});
S.addInitialStock({productId:P2.id,qty:500,unitCost:40,price:P2.price||60,basis:'unit'});
S.saveCustomer({shopEn:'Shop Pay A',phone:'01711000061',salesmanId:sales.id,area:'X',openingDue:0});
S.saveCustomer({shopEn:'Shop Pay B',phone:'01711000062',salesmanId:sales.id,area:'X',openingDue:500});
const shopA=T().customers.find(c=>c.shopEn==='Shop Pay A'), shopB=T().customers.find(c=>c.shopEn==='Shop Pay B');
const nPay=()=>T().payments.length, dueOf=(id)=>T().customers.find(c=>c.id===id).due;
const acct=S.savePaymentAccount({method:'bank_transfer',name:'Own bank',number:'123'}); const ownMethod='bank_transfer:'+(acct&&acct.id);
let e, n0;

// ---------- another company ----------
{ const db2=JSON.parse(mem['dealerApp.db']), ow=db2.users.find(u=>u.phone===OWNER);
  db2.companies.push(Object.assign({},db2.companies[0],{id:'c_b',code:'BETA',nameEn:'Beta Co'}));
  db2.users.push(Object.assign({},ow,{id:'u_b1',phone:'01800000091',companyId:'c_b'}));
  db2.customers.push({id:'shop_b1',companyId:'c_b',shopEn:'Beta shop',shopBn:'',contact:'',phone:'',area:'',areaBn:'',salesmanId:'u_b1',openingDue:300,due:300,routeDueDate:'',createdAt:new Date().toISOString()});
  db2.paymentAccounts=(db2.paymentAccounts||[]).concat([{id:'pa_b1',companyId:'c_b',method:'bank_transfer',name:'Beta bank',number:'',active:true,createdAt:new Date().toISOString()}]);
  mem['dealerApp.db']=JSON.stringify(db2); S.init(); login(OWNER); }
const FOREIGN='bank_transfer:pa_b1';
ok(thr(()=>S.collectCustomerDue('shop_b1',{amount:10,method:'cash',date:today}))==='validation', '1. another company\'s shop cannot be collected from');
n0=nPay(); e=thr(()=>S.collectCustomerDue(shopB.id,{amount:10,method:FOREIGN,date:today}));
ok(e==='validation'&&nPay()===n0, `2. collecting into another company's account is refused (got ${e})`);
n0=nPay(); e=thr(()=>S.collectCustomerDue(shopB.id,{amount:10,method:ownMethod,date:today}));
ok(e===null&&nPay()===n0+1, `2b. collecting into this company's own account works (got ${e})`);
n0=nPay(); e=thr(()=>S.directSell({customerId:shopA.id,items:[{productId:P.id,qty:1,price:80}],paid:80,method:FOREIGN}));
ok(e==='validation'&&nPay()===n0, `3. a direct sale paid into another company's account is refused (got ${e})`);
n0=nPay(); e=thr(()=>S.directSell({customerId:shopA.id,items:[{productId:P.id,qty:1,price:80}],paid:80,method:ownMethod}));
ok(e===null&&nPay()===n0+1, `3b. a direct sale paid into this company's account works (got ${e})`);
// refund of a return
const sale=S.directSell({customerId:shopA.id,items:[{productId:P.id,qty:5,price:80}],paid:400,method:'cash'});
n0=nPay(); e=thr(()=>S.adjustSale(sale.id,{lines:[{goodReturn:1}],refundAmount:80,method:FOREIGN}));
ok(e==='validation'&&nPay()===n0, `4. a refund paid out of another company's account is refused (got ${e})`);
n0=nPay(); e=thr(()=>S.adjustSale(sale.id,{lines:[{goodReturn:1}],refundAmount:80,method:'cash'}));
ok(e===null&&nPay()===n0+1&&T().payments[T().payments.length-1].amount===-80, `4b. a refund from cash works and is a negative payment (got ${e})`);
// delivery man's own reconcile and the office settlement
const o1=S.createOrder({customerId:shopA.id,items:[{productId:P.id,qty:3}]}), o2=S.createOrder({customerId:shopA.id,items:[{productId:P2.id,qty:2}]});
assignGo(o1.id,driver.id); assignGo(o2.id,driver.id);
login(DRIVER);
n0=nPay(); e=thr(()=>S.reconcileDelivery(o1.id,{lines:[{delivered:3}],paid:50,method:FOREIGN}));
ok(e==='validation'&&nPay()===n0, `5. a delivery man cannot collect into another company's account (got ${e})`);
n0=nPay(); e=thr(()=>S.reconcileDelivery(o1.id,{lines:[{delivered:3}],paid:50,method:'bitcoin'}));
ok(e==='validation'&&nPay()===n0, `5b. an unknown method with a payment is refused (got ${e})`);
login(OWNER);
n0=nPay(); e=thr(()=>S.settleDelivery({deliveryManId:driver.id,date:today,orders:[{orderId:o2.id,lines:[{delivered:2}],paid:20,method:FOREIGN}],adjustments:[]}));
ok(e==='validation'&&nPay()===n0, `6. a settlement paid into another company's account is refused (got ${e})`);

// ---------- customer ledger: a refund is its own labelled line ----------
{ const L=S.customerLedger(shopA.id); const rf=L.rows.filter(r=>r.credit<0||r.type==='refund');
  ok(rf.length>=1&&rf.every(r=>r.type==='refund'), `7. a refund to the shop is its own 'refund' line (types: ${rf.map(r=>r.type).join(',')||'none'})`);
  ok(!L.rows.some(r=>r.type==='adjustment'), '7b. the ledger has no unexplained adjustment line'); }

// ---------- backup keeps the payment note ----------
{ S.collectCustomerDue(shopB.id,{amount:25,method:'cash',date:today,note:'paid at counter'});
  const cid=JSON.parse(mem['dealerApp.db']).companies[0].id;
  login(SUPER); let ex=null; try{ ex=S.exportCompany(cid); }catch(x){ console.log('export error',x.code||x.message); }
  ok(ex&&ex.payments.some(p=>p.note==='paid at counter'), '8. the backup file keeps the note written on a collection');
  let imp=null; if(ex){ imp=thr(()=>S.importCompany(JSON.parse(JSON.stringify(ex)))); }
  login(OWNER);
  ok(imp===null&&T().payments.some(p=>p.note==='paid at counter'), `8b. after restore the collection note is still there (restore: ${imp})`); }

// ---------- guards: who can collect and who sees which payments ----------
login(SALES); ok(thr(()=>S.collectCustomerDue(shopB.id,{amount:5,method:'cash'}))==='forbidden', '9. a salesman cannot collect a due');
login(OPER); n0=nPay(); ok(thr(()=>S.collectCustomerDue(shopB.id,{amount:5,method:'cash'}))===null&&nPay()===n0+1, '9b. an operator can collect a due');
login(DRIVER); ok(thr(()=>S.collectCustomerDue(shopB.id,{amount:5,method:'cash'}))==='forbidden', '9c. a delivery man cannot collect from a shop he has not delivered to');
ok(thr(()=>S.collectCustomerDue(shopA.id,{amount:0.001,method:'cash'}))!==null, '9d. a collection that rounds to zero is refused');
ok(T().payments.every(p=>p.collectedBy===driver.id), '9e. a delivery man sees only the payments he collected');
login(SALES); ok(T().payments.every(p=>p.collectedBy===sales.id), '9f. a salesman sees only the payments he collected');
login(OWNER); ok(T().payments.some(p=>p.collectedBy!==driver.id), '9g. the owner sees all payments');
ok(thr(()=>S.collectCustomerDue(shopB.id,{amount:99999,method:'cash'}))==='validation', '9h. collecting more than the due is refused');
ok(thr(()=>S.collectCustomerDue(shopB.id,{amount:5,method:'cash',date:'2099-01-01'}))==='validation', '9i. a future date is refused');
ok(thr(()=>S.collectCustomerDue(shopB.id))==='validation', '9j. collectCustomerDue with nothing is a validation error');

// ---------- closed month ----------
{ const cm=today.slice(0,7); let closed=false; try{ forceClose(cm); closed=true; }catch(x){ console.log('close error:',x.code||x.message); }
  if(closed){ n0=nPay();
    ok(thr(()=>S.collectCustomerDue(shopB.id,{amount:5,method:'cash',date:today}))==='account_closed'&&nPay()===n0, '10. a collection in a closed month is refused');
    ok(thr(()=>S.directSell({customerId:shopA.id,items:[{productId:P.id,qty:1,price:80}],paid:80,method:'cash'}))==='account_closed'&&nPay()===n0, '10b. a direct sale in a closed month is refused');
    ok(thr(()=>S.adjustSale(sale.id,{lines:[{goodReturn:1}],refundAmount:80,method:'cash'}))==='account_closed'&&nPay()===n0, '10c. a refund in a closed month is refused');
  } else ok(false,'10. could not close the month to test'); }

console.log(`\n${pass} passed, ${fail} failed`);
