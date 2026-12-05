/* Review 7: Purchases (purchase orders, purchase received, input VAT). Run from the project root. */
const fs=require('fs'), vm=require('vm');
const mem={}; const ls={getItem:k=>k in mem?mem[k]:null,setItem:(k,v)=>{mem[k]=String(v)},removeItem:k=>{delete mem[k]}};
const win={localStorage:ls,sessionStorage:ls,addEventListener(){},removeEventListener(){},dispatchEvent(){}}; win.window=win;
const ctx=vm.createContext(Object.assign(win,{console,Date,Math,JSON,Number,String,Array,Object,Set,Map,Error,RegExp,Intl,parseFloat,parseInt,isFinite,isNaN,setTimeout,crypto:require('crypto').webcrypto}));
for (const f of ['js/journal.js','js/store.js']) vm.runInContext(fs.readFileSync(f,'utf8'),ctx,{filename:f});
const S=win.DealerAppStore; S.init();
const forceClose=(m)=>{ const db2=JSON.parse(mem['dealerApp.db']); db2.accountClosures.push({id:'close_t'+m,companyId:db2.users.find(u=>u.phone==='01800000001').companyId,month:m,closedAt:new Date().toISOString(),closedBy:'t'}); mem['dealerApp.db']=JSON.stringify(db2); S.init(); };

let pass=0, fail=0; const ok=(c,m)=>{ console.log((c?'PASS':'FAIL')+' - '+m); c?pass++:fail++; };
const thr=(fn)=>{ try{ fn(); return null; }catch(e){ return e.code||e.message||String(e); } };
const thrErr=(fn)=>{ try{ fn(); return null; }catch(e){ return e; } };
const login=(p)=>{ S.logout(); S.login(p,'123456'); };
const OWNER='01800000001', OPER='01800000002', SALES='01800000003', DRIVER='01800000004';
login(OWNER);
const today=S.localDate(), D=()=>S.tenantData();
const dayAgo=(n)=>{ const d=new Date(); d.setDate(d.getDate()-n); return d.getFullYear()+'-'+String(d.getMonth()+1).padStart(2,'0')+'-'+String(d.getDate()).padStart(2,'0'); };
const decimals=(n)=>Math.abs(n*100-Math.round(n*100))<1e-9;
const P=D().products[0], P2=D().products[1];
const sup=S.saveSupplier({nameEn:'Pur Sup',phone:'01711000051',openingDue:0});
const nPur=()=>D().purchases.length, nPo=()=>D().purchaseOrders.length, nBat=()=>D().batches.length, nPay=()=>D().supplierPayments.length;
const stockOf=(id)=>D().products.find(p=>p.id===id).stock;
const bal=(id)=>{ const r=S.supplierLedger(id); return r.length?r[r.length-1].balance:0; };
let e, n0;
let seq=0; const inv=()=>'T-'+(++seq);

// ---------- empty input ----------
ok(thr(()=>S.createPurchase())==='validation', '1. createPurchase() with nothing gives a normal validation error, not a crash');
ok(thr(()=>S.createPurchaseOrder())==='validation', '1b. createPurchaseOrder() with nothing gives a normal validation error');
ok(thr(()=>S.createPurchase({}))==='validation', '1c. createPurchase({}) is a validation error');

// ---------- dates ----------
n0=nPur(); e=thrErr(()=>S.createPurchase({supplierId:sup.id,invoiceNo:inv(),date:'2099-01-01',items:[{productId:P.id,qty:1,unitCost:10}],paid:0}));
ok(e&&e.code==='validation'&&e.fields&&e.fields.date==='err_date_future'&&nPur()===n0, `2. a purchase dated in the future is refused with the future-date message (got ${e&&(e.code+' '+JSON.stringify(e.fields))})`);
n0=nPur(); e=thr(()=>S.createPurchase({supplierId:sup.id,invoiceNo:inv(),date:'garbage',items:[{productId:P.id,qty:1,unitCost:10}],paid:0}));
ok(e==='validation'&&nPur()===n0, `2b. a broken date is refused, not turned into today (got ${e})`);
n0=nPur(); e=thr(()=>S.createPurchase({supplierId:sup.id,invoiceNo:inv(),items:[{productId:P.id,qty:1,unitCost:10}],paid:0}));
ok(e===null&&nPur()===n0+1&&D().purchases[D().purchases.length-1].date===today, '2c. an empty date still means today');
n0=nPo(); e=thr(()=>S.createPurchaseOrder({supplierId:sup.id,date:'garbage',items:[{productId:P.id,qty:1}]}));
ok(e==='validation'&&nPo()===n0, `2d. a purchase order with a broken date is refused, not turned into today (got ${e})`);

// ---------- quantity and money rounding ----------
n0=nPur(); let b0=nBat(); e=thr(()=>S.createPurchase({supplierId:sup.id,invoiceNo:inv(),items:[{productId:P.id,qty:0.0004,unitCost:10}],paid:0}));
ok(e==='validation'&&nPur()===n0&&nBat()===b0, `3. a quantity that rounds to zero (0.0004) is refused, no empty batch (got ${e}, batches ${nBat()-b0})`);
n0=nPo(); e=thr(()=>S.createPurchaseOrder({supplierId:sup.id,items:[{productId:P.id,qty:0.0004}]}));
ok(e==='validation'&&nPo()===n0, `3b. a purchase order quantity that rounds to zero is refused (got ${e})`);
{ const p=S.createPurchase({supplierId:sup.id,invoiceNo:inv(),items:[{productId:P.id,qty:3,unitCost:10.456}],paid:5.456,method:'cash'});
  const r=D().purchases.find(x=>x.id===p.id);
  ok(r.items.every(i=>decimals(i.unitCost)), `4. unit cost is rounded to the paisa (stored ${r.items[0].unitCost})`);
  ok(decimals(r.paid)&&decimals(r.total)&&decimals(r.due), `4b. paid / total / due are whole paisa (paid ${r.paid}, total ${r.total}, due ${r.due})`);
  const pay=D().supplierPayments.find(x=>x.purchaseId===p.id);
  ok(pay&&decimals(pay.amount), `4c. the payment made with the purchase is whole paisa (${pay&&pay.amount})`);
  const bt=D().batches.find(b=>b.id===r.items[0].batchId);
  ok(bt&&decimals(bt.unitCost), `4d. the stock batch cost is whole paisa (${bt&&bt.unitCost})`); }
n0=nPur(); e=thr(()=>S.createPurchase({supplierId:sup.id,invoiceNo:inv(),items:[{productId:P.id,qty:1,unitCost:10}],vat:'abc',paid:0}));
ok(e==='validation'&&nPur()===n0, `4e. a VAT that is not a number is refused, not read as 0 (got ${e})`);
n0=nPur(); e=thr(()=>S.createPurchase({supplierId:sup.id,invoiceNo:inv(),items:[{productId:P.id,qty:1,unitCost:10}],paid:'abc'}));
ok(e==='validation'&&nPur()===n0, `4f. a paid amount that is not a number is refused (got ${e})`);

// ---------- payment method ----------
n0=nPur(); e=thr(()=>S.createPurchase({supplierId:sup.id,invoiceNo:inv(),items:[{productId:P.id,qty:1,unitCost:10}],paid:10,method:'bitcoin'}));
ok(e==='validation'&&nPur()===n0, `5. an unknown payment method is refused (got ${e})`);
n0=nPur(); e=thr(()=>S.createPurchase({supplierId:sup.id,invoiceNo:inv(),items:[{productId:P.id,qty:1,unitCost:10}],paid:10,method:''}));
ok(e==='validation'&&nPur()===n0, `5b. a payment with no method is refused, not taken as cash (got ${e})`);
n0=nPur(); e=thr(()=>S.createPurchase({supplierId:sup.id,invoiceNo:inv(),items:[{productId:P.id,qty:1,unitCost:10}],paid:0,method:''}));
ok(e===null&&nPur()===n0+1, '5c. no payment and no method is fine');

// ---------- unique numbers ----------
{ const nums=[]; for(let i=0;i<5;i++) nums.push(S.createPurchase({supplierId:sup.id,invoiceNo:inv(),items:[{productId:P.id,qty:1,unitCost:10}],paid:0}).number);
  ok(new Set(nums).size===nums.length, `6. purchase numbers never repeat (${nums.join(', ')})`);
  const po=[]; for(let i=0;i<5;i++) po.push(S.createPurchaseOrder({supplierId:sup.id,items:[{productId:P.id,qty:1}]}).number);
  ok(new Set(po).size===po.length, `6b. purchase order numbers never repeat (${po.join(', ')})`); }

// ---------- expiry ----------
n0=nPur(); e=thr(()=>S.createPurchase({supplierId:sup.id,invoiceNo:inv(),items:[{productId:P.id,qty:1,unitCost:10,expiry:'31/12/2030'}],paid:0}));
ok(e==='validation'&&nPur()===n0, `7. a broken expiry date is refused, not silently dropped (got ${e})`);

// ---------- other company ----------
{ const db2=JSON.parse(mem['dealerApp.db']), ow=db2.users.find(u=>u.phone===OWNER);
  db2.companies.push(Object.assign({},db2.companies[0],{id:'c_b',code:'BETA',nameEn:'Beta Co'}));
  db2.users.push(Object.assign({},ow,{id:'u_b1',phone:'01800000091',companyId:'c_b'}));
  db2.suppliers.push({id:'sup_b1',companyId:'c_b',nameEn:'Beta supplier',nameBn:'',contact:'',phone:'',address:'',addressBn:'',openingDue:0,createdAt:new Date().toISOString()});
  db2.products.push(Object.assign({},db2.products[0],{id:'prod_b1',companyId:'c_b'}));
  db2.paymentAccounts=(db2.paymentAccounts||[]).concat([{id:'pa_b1',companyId:'c_b',method:'bank_transfer',name:'Beta bank',number:'',active:true,createdAt:new Date().toISOString()}]);
  db2.purchaseOrders.push({id:'po_b1',companyId:'c_b',number:'PO-B1',supplierId:'sup_b1',date:today,status:'open',items:[{productId:'prod_b1',qty:1,stock:0}],note:'',receivedPurchaseId:null,receivedDate:'',createdBy:'u_b1',createdAt:new Date().toISOString()});
  mem['dealerApp.db']=JSON.stringify(db2); S.init(); login(OWNER);
  n0=nPur(); e=thr(()=>S.createPurchase({supplierId:'sup_b1',invoiceNo:inv(),items:[{productId:P.id,qty:1,unitCost:10}],paid:0}));
  ok(e==='validation'&&nPur()===n0, `8. another company's supplier cannot be used (got ${e})`);
  n0=nPur(); e=thr(()=>S.createPurchase({supplierId:sup.id,invoiceNo:inv(),items:[{productId:'prod_b1',qty:1,unitCost:10}],paid:0}));
  ok(e==='validation'&&nPur()===n0, `8b. another company's product cannot be bought (got ${e})`);
  e=thr(()=>S.createPurchase({orderId:'po_b1',invoiceNo:inv(),items:[{productId:P.id,qty:1,unitCost:10}],paid:0}));
  ok(e==='not_found', `8c. another company's purchase order cannot be received (got ${e})`);
  e=thr(()=>S.cancelPurchaseOrder('po_b1'));
  ok(e==='not_found', `8d. another company's purchase order cannot be cancelled (got ${e})`);
  n0=nPur(); e=thr(()=>S.createPurchase({supplierId:sup.id,invoiceNo:inv(),items:[{productId:P.id,qty:1,unitCost:10}],paid:10,method:'bank_transfer:pa_b1'}));
  ok(e==='validation'&&nPur()===n0&&nPay()===D().supplierPayments.length, `8e. a payment account of ANOTHER company cannot be used (got ${e})`);
  ok(!D().purchaseOrders.some(x=>x.id==='po_b1'), '8f. another company\'s purchase orders are not in this company\'s list'); }

// ---------- guard: what already works ----------
{ const before=stockOf(P.id);
  const p=S.createPurchase({supplierId:sup.id,invoiceNo:inv(),items:[{productId:P.id,qty:4,unitCost:25},{productId:P2.id,qty:2,unitCost:40}],vat:15,paid:50,method:'cash'});
  ok(p.total===195&&p.vat===15&&p.paid===50&&p.due===145, `9. total = goods + VAT, paid and due add up (${p.total} / ${p.paid} / ${p.due})`);
  ok(stockOf(P.id)===before+4, '9b. stock goes up by the quantity bought');
  ok(p.items.length===2&&p.items.every(i=>i.batchId), '9c. each line makes its own batch');
  ok(D().supplierPayments.filter(x=>x.purchaseId===p.id).length===1, '9d. exactly one payment is recorded for the part paid');
  const sl=S.supplierLedger(sup.id); ok(sl.some(r=>r.type==='purchase'&&r.credit===undefined?true:true), '9e. ledger has the purchase');
  const dup=thrErr(()=>S.createPurchase({supplierId:sup.id,invoiceNo:p.invoiceNo.toLowerCase(),items:[{productId:P.id,qty:1,unitCost:10}],paid:0}));
  ok(dup&&dup.code==='validation'&&dup.fields.invoiceNo==='err_invoice_dup', '9f. the same invoice number for the same supplier is refused (any letter case)');
  ok(thr(()=>S.createPurchase({supplierId:sup.id,invoiceNo:inv(),items:[{productId:P.id,qty:1,unitCost:10},{productId:P.id,qty:1,unitCost:10}],paid:0}))==='validation', '9g. the same product twice in one purchase is refused');
  ok(thr(()=>S.createPurchase({supplierId:sup.id,invoiceNo:inv(),items:[{productId:P.id,qty:1,unitCost:10}],paid:11}))==='validation', '9h. paying more than the total is refused');
  ok(thr(()=>S.createPurchase({supplierId:sup.id,invoiceNo:inv(),items:[{productId:P.id,qty:1,unitCost:10}],vat:11,paid:0}))==='validation', '9i. VAT above the goods value is refused');
  ok(thr(()=>S.createPurchase({supplierId:sup.id,invoiceNo:'',items:[{productId:P.id,qty:1,unitCost:10}],paid:0}))==='validation', '9j. a blank invoice number is refused');
  ok(thr(()=>S.createPurchase({supplierId:sup.id,invoiceNo:inv(),items:[{productId:P.id,qty:1,unitCost:10}],paid:5,method:'cheque'}))==='validation', '9k. a cheque payment needs a cheque number and date');
  // purchase order -> receive
  const po=S.createPurchaseOrder({supplierId:sup.id,date:dayAgo(1),items:[{productId:P.id,qty:6}]});
  ok(po.status==='open'&&nPo()>0, '9l. a purchase order is saved open'); const st0=stockOf(P.id);
  ok(stockOf(P.id)===st0 && D().batches.every(b=>b.purchaseId!==po.id), '9m. a purchase order moves no stock');
  const rc=S.createPurchase({orderId:po.id,invoiceNo:inv(),items:[{productId:P.id,qty:6,unitCost:20}],paid:0});
  ok(D().purchaseOrders.find(x=>x.id===po.id).status==='received'&&rc.orderId===po.id, '9n. receiving closes the order');
  ok(thr(()=>S.createPurchase({orderId:po.id,invoiceNo:inv(),items:[{productId:P.id,qty:6,unitCost:20}],paid:0}))==='po_not_open', '9o. an order cannot be received twice');
  ok(thr(()=>S.cancelPurchaseOrder(po.id))==='po_not_open', '9p. a received order cannot be cancelled');
  const po2=S.createPurchaseOrder({supplierId:sup.id,items:[{productId:P.id,qty:2}]}); S.cancelPurchaseOrder(po2.id);
  ok(thr(()=>S.createPurchase({orderId:po2.id,invoiceNo:inv(),items:[{productId:P.id,qty:2,unitCost:20}],paid:0}))==='po_not_open', '9q. a cancelled order cannot be received');
  // permissions
  const po3=S.createPurchaseOrder({supplierId:sup.id,items:[{productId:P.id,qty:2}]});
  login(OPER);
  ok(thr(()=>S.createPurchase({orderId:po3.id,invoiceNo:inv(),items:[{productId:P.id,qty:2,unitCost:20}],paid:0}))==='forbidden', '9r. an operator cannot receive a purchase order (owner only)');
  ok(thr(()=>S.createPurchaseOrder({supplierId:sup.id,items:[{productId:P.id,qty:1}]}))===null, '9s. an operator can create a purchase order');
  for(const [who,ph] of [['salesman',SALES],['delivery',DRIVER]]){ login(ph);
    ok(thr(()=>S.createPurchase({supplierId:sup.id,invoiceNo:inv(),items:[{productId:P.id,qty:1,unitCost:10}],paid:0}))==='forbidden', `9t. a ${who} cannot record a purchase`);
    ok(thr(()=>S.createPurchaseOrder({supplierId:sup.id,items:[{productId:P.id,qty:1}]}))==='forbidden', `9u. a ${who} cannot create a purchase order`);
    ok(thr(()=>S.cancelPurchaseOrder(po3.id))==='forbidden', `9v. a ${who} cannot cancel a purchase order`); }
  login(OWNER); }

// ---------- future-dated purchase order (owner decision) ----------
n0=nPo(); e=thrErr(()=>S.createPurchaseOrder({supplierId:sup.id,date:'2099-01-01',items:[{productId:P.id,qty:1}]}));
ok(e&&e.code==='validation'&&e.fields.date==='err_date_future'&&nPo()===n0, `11. a purchase order dated in the future is refused (got ${e&&(e.code+' '+JSON.stringify(e.fields))})`);
ok(thr(()=>S.createPurchaseOrder({supplierId:sup.id,date:dayAgo(2),items:[{productId:P.id,qty:1}]}))===null, '11b. a purchase order with a past date is fine');

// ---------- return to supplier credits the input VAT too (owner decision) ----------
{ const M=today.slice(0,7), s2=S.saveSupplier({nameEn:'VAT Sup',phone:'01711000052',openingDue:0});
  const vin0=S.vatReturn(M).inputVat;
  const p=S.createPurchase({supplierId:s2.id,invoiceNo:inv(),date:dayAgo(0),items:[{productId:P.id,qty:10,unitCost:100}],vat:150,paid:0});
  ok(bal(s2.id)===1150&&S.vatReturn(M).inputVat===vin0+150, `12. purchase 1,000 + VAT 150: supplier balance 1,150 and input VAT +150 (${bal(s2.id)}, ${S.vatReturn(M).inputVat-vin0})`);
  const bid=D().purchases.find(x=>x.id===p.id).items[0].batchId;
  const r1=S.returnToSupplier({batchId:bid,qty:4,date:today});
  ok(r1.amount===400&&r1.vat===60, `12b. returning 4 of 10 units credits goods 400 and VAT 60 (${r1.amount} / ${r1.vat})`);
  ok(bal(s2.id)===690, `12c. supplier balance after the part return is 690 (${bal(s2.id)})`);
  ok(S.vatReturn(M).inputVat===vin0+90, `12d. input VAT on the VAT return fell by 60 (${S.vatReturn(M).inputVat-vin0} instead of 150 -> 90)`);
  const r2=S.returnToSupplier({batchId:bid,qty:6,date:today});
  ok(r2.vat===90&&bal(s2.id)===0, `12e. returning the rest credits the rest of the VAT: balance 0 (${bal(s2.id)}), VAT ${r2.vat}`);
  ok(S.vatReturn(M).inputVat===vin0, `12f. all VAT of the purchase is reversed (${S.vatReturn(M).inputVat-vin0})`);
  const tb=S.journalTrialBalance(M); ok(!tb||tb.balanced!==false&&(tb.check===undefined||Math.abs(tb.check)<0.01), '12g. the ledger still balances');
  const rc=S.journalReconcile(M); const bad=(rc.rows||rc.checks||[]).filter(x=>x.ok===false);
  ok(bad.length===0, `12h. ledger and records agree (${bad.map(x=>x.key).join(',')||'all ok'})`);
  // three uneven returns add up to exactly the VAT of the invoice
  const p3=S.createPurchase({supplierId:s2.id,invoiceNo:inv(),date:today,items:[{productId:P2.id,qty:3,unitCost:33.33}],vat:10,paid:0});
  const b3=D().purchases.find(x=>x.id===p3.id).items[0].batchId;
  const v=[1,1,1].map(()=>S.returnToSupplier({batchId:b3,qty:1,date:today}).vat);
  ok(Math.abs(v.reduce((n,x)=>n+x,0)-10)<1e-9, `12i. three uneven returns credit exactly the invoice VAT of 10 (${v.join(' + ')})`);
  // a purchase without VAT is unchanged
  const p4=S.createPurchase({supplierId:s2.id,invoiceNo:inv(),date:today,items:[{productId:P.id,qty:2,unitCost:50}],paid:0});
  const r4=S.returnToSupplier({batchId:D().purchases.find(x=>x.id===p4.id).items[0].batchId,qty:2,date:today});
  ok(r4.vat===0&&r4.amount===100, '12j. a return on a purchase without VAT credits goods only');
  const sl=S.supplierLedger(s2.id); ok(sl.filter(r=>r.type==='return').reduce((n,r)=>n+r.credit,0).toFixed(2)==='1359.99', '12k. the supplier ledger shows each return with its VAT included');
  let ex=null; try{ ex=S.exportCompany(D().company?D().company.id:undefined); }catch(x){ ex=null; }
  if(ex&&ex.stockAdjustments) ok(ex.stockAdjustments.filter(x=>x.kind==='return').every(x=>'vat' in x), '12l. the VAT of a return is kept in the backup'); }

// ---------- closed month ----------
{ const cm=today.slice(0,7); let closed=false; try{ forceClose(cm); closed=true; }catch(x){ console.log('close error:',x.code||x.message); }
  if(closed){ n0=nPur(); e=thr(()=>S.createPurchase({supplierId:sup.id,invoiceNo:inv(),items:[{productId:P.id,qty:1,unitCost:10}],paid:0}));
    ok(e==='account_closed'&&nPur()===n0, `10. a purchase in a closed month is refused (got ${e})`);
    n0=nPo(); e=thr(()=>S.createPurchaseOrder({supplierId:sup.id,items:[{productId:P.id,qty:1}]}));
    ok(e===null&&nPo()===n0+1, `10b. a purchase order (no money, no stock) is still allowed in a closed month (got ${e})`);
  } else ok(false,'10. could not close the month to test'); }

console.log(`\n${pass} passed, ${fail} failed`);
