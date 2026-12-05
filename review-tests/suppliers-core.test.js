/* Review 6: Suppliers (directory, ledger, payments to supplier, supplier refunds). Run from the project root. */
const fs=require('fs'), vm=require('vm');
const mem={}; const ls={getItem:k=>k in mem?mem[k]:null,setItem:(k,v)=>{mem[k]=String(v)},removeItem:k=>{delete mem[k]}};
const win={localStorage:ls,sessionStorage:ls,addEventListener(){},removeEventListener(){},dispatchEvent(){}}; win.window=win;
const ctx=vm.createContext(Object.assign(win,{console,Date,Math,JSON,Number,String,Array,Object,Set,Map,Error,RegExp,Intl,parseFloat,parseInt,isFinite,isNaN,setTimeout,crypto:require('crypto').webcrypto}));
for (const f of ['js/journal.js','js/store.js']) vm.runInContext(fs.readFileSync(f,'utf8'),ctx,{filename:f});
const S=win.DealerAppStore; S.init();
const forceClose=(m)=>{ const db2=JSON.parse(mem['dealerApp.db']); db2.accountClosures.push({id:'close_t'+m,companyId:db2.users.find(u=>u.phone==='01800000001').companyId,month:m,closedAt:new Date().toISOString(),closedBy:'t'}); mem['dealerApp.db']=JSON.stringify(db2); S.init(); };

let pass=0, fail=0; const ok=(c,m)=>{ console.log((c?'PASS':'FAIL')+' - '+m); c?pass++:fail++; };
const thr=(fn)=>{ try{ fn(); return null; }catch(e){ return e.code||e.message||String(e); } };
let e;
const thrErr=(fn)=>{ try{ fn(); return null; }catch(e){ return e; } };
const login=(p)=>{ S.logout(); S.login(p,'123456'); };
const OWNER='01800000001', OPER='01800000002', SALES='01800000003', DRIVER='01800000004';

login(OWNER);

login(OWNER);
const today=S.localDate();
const D=()=>S.tenantData();
const dayAgo=(n)=>{ const d=new Date(); d.setDate(d.getDate()-n); return d.getFullYear()+'-'+String(d.getMonth()+1).padStart(2,'0')+'-'+String(d.getDate()).padStart(2,'0'); };
const decimals=(n)=>Math.abs(n*100-Math.round(n*100))<1e-9;
const sup=(id)=>D().suppliers.find(s=>s.id===id);
const bal=(id)=>{ const r=S.supplierLedger(id); return r.length?r[r.length-1].balance:0; };
const nSup=()=>D().suppliers.length, nPay=()=>D().supplierPayments.length, nRef=()=>D().supplierRefunds.length;
const P=D().products[0];

// ---------- directory ----------
ok(thr(()=>S.saveSupplier())==='validation', '1. saveSupplier() with nothing gives a normal validation error, not a crash');
let n0=nSup();
let s1=S.saveSupplier({nameEn:'Sup One',phone:'01711000011',openingDue:100.456});
ok(decimals(sup(s1.id).openingDue), `2. an opening due with more than 2 decimals is rounded to the paisa (stored ${sup(s1.id).openingDue})`);
ok(thr(()=>S.saveSupplier({nameEn:'Neg',openingDue:-5}))==='validation' && nSup()===n0+1, '2b. a negative opening due is refused');
ok(thr(()=>S.saveSupplier({nameEn:'Bad',phone:'123'}))==='validation', '2c. a bad phone number is refused');
ok(thr(()=>S.saveSupplier({nameEn:'  '}))==='validation', '2d. a blank name is refused');
ok(thr(()=>S.saveSupplier({id:'nope',nameEn:'X'}))==='not_found', '2e. editing an unknown supplier is refused');

// ---------- opening due rules (same as shops: owner only, never below what was paid) ----------
const s2=S.saveSupplier({nameEn:'Sup Two',phone:'01711000012',openingDue:1000});
S.paySupplier({supplierId:s2.id,amount:600,method:'cash',date:today});
ok(thr(()=>S.saveSupplier({id:s2.id,nameEn:'Sup Two',openingDue:400}))!==null && sup(s2.id).openingDue===1000, '3. opening due cannot be lowered below what was already paid (nothing changes)');
ok(thr(()=>S.saveSupplier({id:s2.id,nameEn:'Sup Two',phone:'01711000012',openingDue:700}))===null && sup(s2.id).openingDue===700, '3b. owner can change the opening due when still covering what was paid');
login(OPER);
ok(thr(()=>S.saveSupplier({id:s2.id,nameEn:'Sup Two X',phone:'01711000012',openingDue:900}))!==null && sup(s2.id).openingDue===700, '3c. operator cannot change an existing supplier\'s opening due');
ok(thr(()=>S.saveSupplier({id:s2.id,nameEn:'Sup Two Renamed',phone:'01711000012',openingDue:700}))===null && sup(s2.id).nameEn==='Sup Two Renamed', '3d. operator can still edit the other details');
ok(thr(()=>S.saveSupplier({nameEn:'Oper new',phone:'01711000013',openingDue:50}))===null, '3e. operator can add a NEW supplier with an opening due');
login(OWNER);

// ---------- paying a supplier ----------
const sp=S.saveSupplier({nameEn:'Sup Pay',phone:'01711000014',openingDue:0});
S.createPurchase({supplierId:sp.id,invoiceNo:'SP-1',date:dayAgo(6),items:[{productId:P.id,qty:10,unitCost:100}],paid:0});
S.createPurchase({supplierId:sp.id,invoiceNo:'SP-2',date:dayAgo(3),items:[{productId:P.id,qty:10,unitCost:50}],paid:0});
ok(bal(sp.id)===1500, `4. supplier owes 1,500 after two purchases (${bal(sp.id)})`);
ok(thr(()=>S.paySupplier())==='validation', '5. paySupplier() with nothing gives a normal validation error');
ok(thr(()=>S.refundSupplier())==='validation' || thr(()=>S.refundSupplier())==='not_found', '5b. refundSupplier() with nothing gives a normal error, not a crash');
n0=nPay();
let err=thrErr(()=>S.paySupplier({supplierId:sp.id,amount:10,method:'cash',date:'2099-01-01'}));
ok(err && err.code==='validation' && err.fields.date==='err_date_future' && nPay()===n0, `6. a payment dated in the future is refused with the future-date message (got ${err&&(err.code+' '+JSON.stringify(err.fields))})`);
n0=nPay(); e=thr(()=>S.paySupplier({supplierId:sp.id,amount:10,method:'cash',date:'garbage'}));
ok(e==='validation' && nPay()===n0, `6b. a broken date is refused, not turned into today (got ${e})`);
n0=nPay(); e=thr(()=>S.paySupplier({supplierId:sp.id,amount:0.004,method:'cash',date:today}));
ok(e==='validation' && nPay()===n0, `7. an amount that rounds to zero is refused (got ${e})`);
n0=nPay(); e=thr(()=>S.paySupplier({supplierId:sp.id,amount:10,method:'bank:other-company-account',date:today}));
ok(e==='validation' && nPay()===n0, `7b. an unknown payment account is refused (got ${e})`);
const pay1=S.paySupplier({supplierId:sp.id,amount:33.333,method:'cash',date:today});
ok(decimals(pay1.amount) && pay1.amount===33.33, `8. a payment is rounded to the paisa (33.333 -> ${pay1.amount})`);
ok(D().purchases.filter(x=>x.supplierId===sp.id).every(x=>decimals(x.due)&&decimals(x.paid)), '8b. purchase paid / due stay on whole paisa');
ok(Math.abs(bal(sp.id)-(1500-33.33))<1e-9, `8c. ledger balance = 1,500 - 33.33 (${bal(sp.id)})`);
n0=nPay(); e=thr(()=>S.paySupplier({supplierId:sp.id,amount:5000,method:'cash',date:today}));
ok(e==='validation', '9. paying more than is owed is refused');
const oldest=D().purchases.find(x=>x.supplierId===sp.id&&x.invoiceNo==='SP-1');
ok(oldest.paid===33.33 && oldest.due===966.67, `9b. the payment goes to the OLDEST purchase first (paid ${oldest.paid}, due ${oldest.due})`);

// ---------- refunds from a supplier ----------
const sr=S.saveSupplier({nameEn:'Sup Refund',phone:'01711000015',openingDue:0});
S.createPurchase({supplierId:sr.id,invoiceNo:'SR-1',date:dayAgo(6),items:[{productId:P.id,qty:10,unitCost:100}],paid:1000,method:'cash'});
const bR=D().batches.find(b=>b.purchaseId===D().purchases.find(x=>x.supplierId===sr.id).id);
S.returnToSupplier({batchId:bR.id,qty:4,date:today});     // supplier now owes US 400
ok(bal(sr.id)===-400, `10. after a paid purchase and a return, the supplier owes us 400 (${bal(sr.id)})`);
n0=nRef();
n0=nRef(); err=thrErr(()=>S.refundSupplier({supplierId:sr.id,amount:10,method:'cash',date:'2099-01-01'}));
ok(err && err.code==='validation' && err.fields.date==='err_date_future' && nRef()===n0, `11. a refund dated in the future gets the future-date message (got ${err&&JSON.stringify(err.fields)})`);
n0=nRef(); e=thr(()=>S.refundSupplier({supplierId:sr.id,amount:10,method:'cash',date:'garbage'}));
ok(e==='validation' && nRef()===n0, `11b. a broken refund date is refused (got ${e})`);
n0=nRef(); e=thr(()=>S.refundSupplier({supplierId:sr.id,amount:0.004,method:'cash',date:today}));
ok(e==='validation' && nRef()===n0, `12. a refund that rounds to zero is refused (got ${e})`);
n0=nRef(); e=thr(()=>S.refundSupplier({supplierId:sr.id,amount:10,method:'bank:nothing',date:today}));
ok(e==='validation' && nRef()===n0, `12b. an unknown payment account is refused (got ${e})`);
const rf=S.refundSupplier({supplierId:sr.id,amount:100.126,method:'cash',date:today});
ok(decimals(rf.amount), `13. a refund is rounded to the paisa (100.126 -> ${rf.amount})`);
ok(thr(()=>S.refundSupplier({supplierId:sr.id,amount:9999,method:'cash',date:today}))==='validation', '13b. refunding more than the supplier owes us is refused');

// ---------- ledger ----------
const led=S.supplierLedger(sp.id);
ok(led.length===3 && led[led.length-1].balance===bal(sp.id), '14. the ledger lists both purchases and the payment, and ends at the supplier balance');
ok(led.every(r=>r.type&&('ref' in r)), '14b. every ledger line carries its type and a language-free reference (so the screen can translate the label)');
ok(S.supplierLedger('nope').length===0, '14c. an unknown supplier gives an empty ledger');

// ---------- permissions ----------
for (const [who,ph] of [['salesman',SALES],['delivery man',DRIVER]]) {
  login(ph);
  ok(thr(()=>S.saveSupplier({nameEn:'Hack',phone:'01711000099'}))==='forbidden' && thr(()=>S.paySupplier({supplierId:sp.id,amount:1,method:'cash'}))==='forbidden' && thr(()=>S.refundSupplier({supplierId:sr.id,amount:1,method:'cash'}))==='forbidden' && thr(()=>S.supplierLedger(sp.id))==='forbidden' && thr(()=>S.suppliers())==='forbidden', `15. ${who} cannot read or change suppliers, pay or refund`);
}
login(OPER);
ok(thr(()=>S.paySupplier({supplierId:sp.id,amount:10,method:'cash',date:today}))===null, '15b. operator CAN pay a supplier');
login(OWNER);

// ---------- another company (injected into the saved data) ----------
{
  const db2=JSON.parse(mem['dealerApp.db']), ow=db2.users.find(u=>u.phone===OWNER);
  db2.companies.push(Object.assign({},db2.companies[0],{id:'c_b',code:'BETA',nameEn:'Beta Co'}));
  db2.users.push(Object.assign({},ow,{id:'u_b1',phone:'01800000091',companyId:'c_b'}));
  db2.suppliers.push({id:'sup_b1',companyId:'c_b',nameEn:'Beta supplier',nameBn:'',contact:'',phone:'',address:'',addressBn:'',openingDue:500,createdAt:new Date().toISOString()});
  db2.paymentAccounts=(db2.paymentAccounts||[]).concat([{id:'pa_b1',companyId:'c_b',method:'bank_transfer',name:'Beta bank',number:'',active:true,createdAt:new Date().toISOString()}]);
  mem['dealerApp.db']=JSON.stringify(db2); S.init(); login(OWNER);
  ok(!D().suppliers.some(x=>x.id==='sup_b1'), '17. another company\'s supplier is not in this company\'s list');
  ok(S.supplierLedger('sup_b1').length===0, '17b. another company\'s supplier ledger is empty');
  ok(thr(()=>S.saveSupplier({id:'sup_b1',nameEn:'Taken'}))==='not_found', '17c. another company\'s supplier cannot be edited');
  ok(thr(()=>S.paySupplier({supplierId:'sup_b1',amount:5,method:'cash',date:today}))==='validation', '17d. another company\'s supplier cannot be paid');
  n0=nPay(); e=thr(()=>S.paySupplier({supplierId:sp.id,amount:5,method:'bank_transfer:pa_b1',date:today}));
  ok(e==='validation' && nPay()===n0, `17e. a payment account of ANOTHER company cannot be used to pay a supplier (got ${e})`);
  n0=nRef(); e=thr(()=>S.refundSupplier({supplierId:sr.id,amount:5,method:'bank_transfer:pa_b1',date:today}));
  ok(e==='validation' && nRef()===n0, `17f. same for a supplier refund (got ${e})`);
}

// ---------- closed month ----------
const cm=today.slice(0,7);
let closed=false; try{ forceClose(cm); closed=true; }catch(x){ console.log('close error:',x.code||x.message); }
if(closed){
  n0=nSup();
  e=thr(()=>S.saveSupplier({nameEn:'Closed sup',phone:'01711000077',openingDue:500}));
  ok(e==='account_closed' && nSup()===n0, `16. a NEW supplier with an opening due is refused while this month is closed (got ${e})`);
  ok(thr(()=>S.saveSupplier({nameEn:'Closed sup no due',phone:'01711000078',openingDue:0}))===null, '16b. a new supplier with no opening due is still fine');
  n0=nPay(); e=thr(()=>S.paySupplier({supplierId:sp.id,amount:10,method:'cash',date:today}));
  ok(e==='account_closed' && nPay()===n0, `16c. paying a supplier in a closed month is refused (got ${e})`);
  n0=nRef(); e=thr(()=>S.refundSupplier({supplierId:sr.id,amount:10,method:'cash',date:today}));
  ok(e==='account_closed' && nRef()===n0, `16d. a supplier refund in a closed month is refused (got ${e})`);
} else console.log('SKIP - could not close this month in the test setup');

console.log(`\n${pass} passed, ${fail} failed`);
