/* Review 12: VAT Return and VAT payment (read from the ledger; pay VAT to the government). Run from the project root. */
const fs=require('fs'), vm=require('vm');
const mem={}; const ls={getItem:k=>k in mem?mem[k]:null,setItem:(k,v)=>{mem[k]=String(v)},removeItem:k=>{delete mem[k]}};
const win={localStorage:ls,sessionStorage:ls,addEventListener(){},removeEventListener(){},dispatchEvent(){}}; win.window=win;
const ctx=vm.createContext(Object.assign(win,{console,Date,Math,JSON,Number,String,Array,Object,Set,Map,Error,RegExp,Intl,parseFloat,parseInt,isFinite,isNaN,setTimeout,crypto:require('crypto').webcrypto}));
for (const f of ['js/journal.js','js/store.js']) vm.runInContext(fs.readFileSync(f,'utf8'),ctx,{filename:f});
const S=win.DealerAppStore; S.init();
const forceClose=(m)=>{ const db2=JSON.parse(mem['dealerApp.db']); db2.accountClosures.push({id:'close_t'+m.replace('-',''),companyId:db2.users.find(u=>u.phone==='01800000001').companyId,month:m,closedAt:new Date().toISOString(),closedBy:'t'}); mem['dealerApp.db']=JSON.stringify(db2); S.init(); };

let pass=0, fail=0; const ok=(c,m)=>{ console.log((c?'PASS':'FAIL')+' - '+m); c?pass++:fail++; };
const thr=(fn)=>{ try{ fn(); return null; }catch(e){ return e.code||e.message||String(e); } };
const thrErr=(fn)=>{ try{ fn(); return null; }catch(e){ return e; } };
const login=(p)=>{ S.logout(); S.login(p,'123456'); };
const OWNER='01800000001', OPER='01800000002', SALES='01800000003', DRIVER='01800000004';
login(OWNER);
const today=S.localDate(), M=today.slice(0,7), T=()=>S.tenantData(), D=()=>JSON.parse(mem['dealerApp.db']);
const cid=D().companies[0].id, mine=(t)=>(D()[t]||[]).filter(x=>x.companyId===cid);
const decimals=(n)=>Math.abs(n*100-Math.round(n*100))<1e-9;
const d0=T(), sales=d0.users.find(u=>u.role==='salesman'), P=d0.products[0];
S.addInitialStock({productId:P.id,qty:500,unitCost:50,price:80,basis:'unit'});
S.saveCustomer({shopEn:'Shop Vat A',phone:'01711000071',salesmanId:sales.id,area:'X',openingDue:0});
const shop=T().customers.find(c=>c.shopEn==='Shop Vat A');
const bank=S.savePaymentAccount({method:'bank_transfer',name:'Vat Bank',number:'9'}); const BANK='bank_transfer:'+bank.id;
S.introduceCapital({method:'cash',amount:5000});
const nPay=()=>mine('vatPayments').length;
let e, n0;

// a sale with 10% VAT: 5 x 80 = 400, VAT 40
S.directSell({customerId:shop.id,items:[{productId:P.id,qty:5,price:80}],vat:10,vatMode:'percent',paid:440,method:'cash'});
const r0=S.vatReturn(M);
ok(r0.outputVat===40&&r0.salesBase===400, `1. a sale of 400 with 10% VAT shows output VAT 40 and taxable sales 400 (${r0.outputVat}, ${r0.salesBase})`);
ok(r0.closing===40&&r0.status==='payable'&&r0.other===0, `1b. the month ends with 40 payable and nothing unexplained (${r0.closing}, ${r0.status}, ${r0.other})`);

// ---------- empty input ----------
ok(thr(()=>S.payVat())==='validation', `2. payVat() with nothing gives a normal validation error, not a crash (got ${thr(()=>S.payVat())})`);
ok(thr(()=>S.vatReturn())==='validation', `2b. vatReturn() with nothing gives a validation error (got ${thr(()=>S.vatReturn())})`);

// ---------- month check ----------
for (const bad of ['2026-13','2026-00','garbage','']) ok(thr(()=>S.vatReturn(bad))==='validation', `3. vatReturn('${bad}') is refused (got ${thr(()=>S.vatReturn(bad))})`);
ok(thr(()=>S.vatReturn(M))===null, '3b. a normal month works');

// ---------- dates ----------
n0=nPay(); e=thr(()=>S.payVat({amount:10,method:'cash',date:'garbage'}));
ok(e==='validation'&&nPay()===n0, `4. a broken date is refused, not turned into today (got ${e}, rows ${nPay()-n0})`);
{ const fe=thrErr(()=>S.payVat({amount:10,method:'cash',date:'2099-01-01'})); ok(fe&&fe.code==='validation'&&fe.fields&&fe.fields.date==='err_date_future', `4b. a future date gives the future-date message (got ${fe&&JSON.stringify(fe.fields)})`); }
n0=nPay(); ok(thr(()=>S.payVat({amount:10,method:'cash'}))===null&&nPay()===n0+1&&mine('vatPayments').pop().date===today, '4c. an empty date still means today');

// ---------- rounding and amount ----------
n0=nPay(); e=thr(()=>S.payVat({amount:0.004,method:'cash'})); ok(e==='validation'&&nPay()===n0, `5. an amount that rounds to zero (0.004) is refused (got ${e})`);
ok(thr(()=>S.payVat({amount:'abc',method:'cash'}))==='validation', '5b. an amount that is not a number is refused');
ok(thr(()=>S.payVat({amount:-5,method:'cash'}))==='validation', '5c. a negative amount is refused');
{ const r=S.payVat({amount:10.456,method:'cash'}); ok(r.amount===10.46&&decimals(r.amount), `5d. an amount is saved to the paisa (${r.amount})`); }

// ---------- account rules ----------
ok(thr(()=>S.payVat({amount:5,method:'bitcoin'}))==='validation', '6. an unknown pocket is refused');
ok(thr(()=>S.payVat({amount:5,method:''}))==='validation', '6b. no pocket is refused');
ok(thr(()=>S.payVat({amount:5,method:'bank_transfer:nope'}))==='validation', '6c. an unknown account id is refused');
{ const r=S.savePaymentAccount({method:'rocket',name:'Old Rocket',number:'1'}); S.savePaymentAccount({id:r.id,name:'Old Rocket',number:'1',active:false});
  e=thrErr(()=>S.payVat({amount:5,method:'rocket:'+r.id})); ok(e&&e.code==='validation'&&e.fields&&['err_account_retired','err_required'].includes(e.fields.method), `6d. a switched-off account is refused (got ${e&&JSON.stringify(e.fields)})`); }

// ---------- payments change the return ----------
{ const before=S.vatReturn(M), p=S.payVat({amount:20,method:BANK,note:'Q'}); const after=S.vatReturn(M);
  ok(after.paid===r2(before.paid+20)&&after.closing===r2(before.closing-20), `7. paying 20 raises "paid" by 20 and lowers the balance by 20 (${before.closing} -> ${after.closing})`);
  ok(after.outputVat===before.outputVat&&after.netVat===before.netVat, '7b. a payment is not counted as VAT collected and does not change the net VAT');
  ok(after.other===0, `7c. nothing is unexplained after a payment (${after.other})`);
  const bs=S.accountStatement?S.accountStatement(M):null; if(bs&&bs.balance) ok(Math.abs(bs.balance.vatPayable-after.closing)<0.01, `7d. the balance sheet VAT payable equals the return balance (${bs.balance.vatPayable} vs ${after.closing})`); }
function r2(n){ return Math.round(n*100)/100; }

// ---------- carried forward ----------
{ const nm=(()=>{ const [y,m]=M.split('-').map(Number); return m===12?(y+1)+'-01':y+'-'+String(m+1).padStart(2,'0'); })();
  const cur=S.vatReturn(M), nxt=S.vatReturn(nm);
  ok(nxt.opening===cur.closing, `8. next month opens with this month's closing balance (${nxt.opening} vs ${cur.closing})`);
  ok(nxt.outputVat===0&&nxt.paid===0&&nxt.closing===cur.closing&&nxt.other===0, '8b. an empty month changes nothing'); }

// ---------- return to supplier / input VAT ----------
{ const sup=(()=>{ return S.saveSupplier({nameEn:'Vat Supplier',phone:'01722000071',openingDue:0}); })();
  const b=S.vatReturn(M);
  S.createPurchase({supplierId:sup.id,invoiceNo:'V1',vat:15,paid:0,method:'cash',items:[{productId:P.id,qty:10,unitCost:10}]});
  const a=S.vatReturn(M); ok(a.inputVat===r2(b.inputVat+15)&&a.purchasesBase===r2(b.purchasesBase+100)&&a.other===0, `9. a purchase of 100 + VAT 15 adds input VAT 15 and purchases 100 (${a.inputVat-b.inputVat}, ${a.purchasesBase-b.purchasesBase})`);
  ok(a.netVat===r2(a.outputVat-a.inputVat), `9b. net = output - input (${a.netVat})`); }

// ---------- permissions ----------
for (const [who,ph] of [['operator',OPER],['salesman',SALES],['delivery',DRIVER]]) { login(ph);
  ok(thr(()=>S.vatReturn(M))==='forbidden', `10. ${who} cannot read the VAT return (got ${thr(()=>S.vatReturn(M))})`);
  n0=nPay(); ok(thr(()=>S.payVat({amount:5,method:'cash'}))==='forbidden'&&nPay()===n0, `10b. ${who} cannot pay VAT`);
  ok((T().vatPayments||[]).length===0, `10c. ${who} does not receive the VAT payment list`); }
login(OWNER);

// ---------- another company ----------
{ const db2=D(), ow=db2.users.find(u=>u.phone===OWNER);
  db2.companies.push(Object.assign({},db2.companies[0],{id:'c_b',code:'BETA',nameEn:'Beta Co'}));
  db2.users.push(Object.assign({},ow,{id:'u_b1',phone:'01800000091',companyId:'c_b'}));
  mem['dealerApp.db']=JSON.stringify(db2); S.init();
  const own=S.vatReturn(M); login('01800000091');
  const other=S.vatReturn(M); ok(other.outputVat===0&&other.inputVat===0&&other.closing===0&&!other.salesRows.length, `11. another company does not see our VAT (${other.outputVat}, ${other.closing})`);
  e=thr(()=>S.payVat({amount:5,method:BANK})); ok(e==='validation', `11b. another company cannot pay from our account (got ${e})`);
  login(OWNER); ok(S.vatReturn(M).closing===own.closing, '11c. our figures are not changed by the other company'); }

// ---------- closed month ----------
{ const prev=(()=>{ const [y,m]=M.split('-').map(Number); return m===1?(y-1)+'-12':y+'-'+String(m-1).padStart(2,'0'); })();
  n0=nPay(); forceClose(prev); e=thr(()=>S.payVat({amount:5,method:'cash',date:prev+'-15'}));
  ok(e==='account_closed'&&nPay()===n0, `12. a VAT payment dated in a closed month is refused (got ${e})`);
  ok(thr(()=>S.vatReturn(prev))===null, '12b. a closed month can still be viewed'); }

// ---------- backup / restore ----------
{ const before=nPay(); login('01700000000'); const payload=S.exportCompany(cid); login(OWNER);
  ok(Array.isArray(payload.vatPayments)&&payload.vatPayments.length===before, `13. the backup contains all VAT payments (${payload.vatPayments&&payload.vatPayments.length} of ${before})`);
  ok(payload.vatPayments.every(x=>x.companyId===cid&&x.note!==undefined), '13b. the backup holds only our own VAT payments, with notes');
  login('01700000000'); S.importCompany(JSON.parse(JSON.stringify(payload))); login(OWNER);
  ok(nPay()===before&&S.vatReturn(M).paid>0, `13c. after restore the same VAT payments are back and the return still works (${nPay()})`);
  const bad=JSON.parse(JSON.stringify(payload)); bad.vatPayments[0].amount=-5; login('01700000000');
  ok(thr(()=>S.importCompany(bad))!==null, '13d. a backup with a negative VAT payment is refused'); login(OWNER); }

console.log(`\n${pass} passed, ${fail} failed`); process.exit(fail?1:0);
