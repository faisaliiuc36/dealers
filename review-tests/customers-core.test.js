/* Review 3: Customers / Shops (directory, ledger, due collection, write-off, backup). Run from the project root. */
const fs=require('fs'), vm=require('vm');
const mem={}; const ls={getItem:k=>k in mem?mem[k]:null,setItem:(k,v)=>{mem[k]=String(v)},removeItem:k=>{delete mem[k]}};
const win={localStorage:ls,sessionStorage:ls,addEventListener(){},removeEventListener(){},dispatchEvent(){}}; win.window=win;
const ctx=vm.createContext(Object.assign(win,{console,Date,Math,JSON,Number,String,Array,Object,Set,Map,Error,RegExp,Intl,parseFloat,parseInt,isFinite,isNaN,setTimeout,crypto:require('crypto').webcrypto}));
for (const f of ['js/journal.js','js/store.js','js/i18n.js']) vm.runInContext(fs.readFileSync(f,'utf8'),ctx,{filename:f});
const S=win.DealerAppStore; S.init();
const assignGo=(id,dm,opts)=>{ const r=S.assignDelivery(id,dm,opts); S.startDelivery({deliveryManId:dm,orderIds:[id]}); return r; }; // plan, then confirm on the Delivery start page
const forceClose=(m)=>{ const db2=JSON.parse(mem['dealerApp.db']); db2.accountClosures.push({id:'close_t'+m,companyId:db2.users.find(u=>u.phone==='01800000001').companyId,month:m,closedAt:new Date().toISOString(),closedBy:'t'}); mem['dealerApp.db']=JSON.stringify(db2); S.init(); };

let pass=0, fail=0; const ok=(c,m)=>{ console.log((c?'PASS':'FAIL')+' - '+m); c?pass++:fail++; };
const thr=(fn)=>{ try{ fn(); return null; }catch(e){ return e.code||e.message||String(e); } };
const login=(p)=>{ S.logout(); S.login(p,'123456'); };
const OWNER='01800000001', OPER='01800000002', SALES='01800000003', DRIVER='01800000004';

login(OWNER);
const d0=S.tenantData(); const sales=d0.users.find(u=>u.role==='salesman'), driver=d0.users.find(u=>u.role==='delivery');
const P=d0.products[0];
S.addInitialStock({productId:P.id,qty:200,unitCost:50,price:P.price||80,basis:'unit'});
const today=S.localDate(), month=today.slice(0,7);
const cust=(id)=>S.tenantData().customers.find(c=>c.id===id);
const pays=(id)=>S.tenantData().payments.filter(p=>p.customerId===id);
const mkShop=(name,phone,due)=>S.saveCustomer({shopEn:name,phone,salesmanId:sales.id,area:'X',openingDue:due||0});
const decimals=(n)=>Math.abs(n*100-Math.round(n*100))<1e-9;

// ---------- due collection ----------
const A=mkShop('Shop A','01711111111',100);
let e=thr(()=>S.collectCustomerDue(A.id,{amount:10,date:'2099-01-01',method:'cash'}));
ok(e!==null && cust(A.id).due===100 && pays(A.id).length===0, `1. a collection dated in the future is refused, nothing changes (got ${e})`);

e=thr(()=>S.collectCustomerDue(A.id,{amount:10,method:'junk'}));
ok(e!==null && cust(A.id).due===100 && pays(A.id).length===0, `2. an unknown payment method is refused instead of silently becoming cash (got ${e})`);

S.collectCustomerDue(A.id,{amount:33.333,method:'cash'});
const p3=pays(A.id).find(p=>p.amount>30);
ok(p3 && decimals(p3.amount) && decimals(cust(A.id).due), `3. an amount with 3 decimals is rounded to the paisa (payment ${p3&&p3.amount}, due ${cust(A.id).due})`);

e=thr(()=>S.collectCustomerDue(A.id,{amount:0.004,method:'cash'}));
ok(e!==null && pays(A.id).filter(p=>p.amount<1).length===0, `3b. an amount that rounds to zero is refused (got ${e})`);

e=thr(()=>S.collectCustomerDue(A.id));
ok(e==='validation', `4. collecting with no input gives a normal validation error, not a crash (got ${e})`);

e=thr(()=>S.saveCustomer());
ok(e==='validation', `4b. saving a shop with no input gives a normal validation error, not a crash (got ${e})`);

// ---------- cross-company payment account ----------
login('01700000000');
S.createCompany({code:'ZZ',nameEn:'Other Co',nameBn:'অন্য',address:'Dhaka',phone:'01911111111',printLanguage:'en',paymentMethods:['cash','bkash']});
const co2=S.companies().find(c=>c.code==='ZZ');
S.saveOwner(co2.id,{mode:'new',name:'Owner Two',phone:'01922222222',password:'123456'});
login('01922222222');
S.savePaymentAccount({method:'bkash',name:'Other bKash',number:'01922222223'});
const foreignAcct=S.tenantData().paymentAccounts.find(a=>a.method==='bkash');
const crossLedger=thr(()=>S.customerLedger(A.id)), crossCollect=thr(()=>S.collectCustomerDue(A.id,{amount:1,method:'cash'})), crossEdit=thr(()=>S.saveCustomer({id:A.id,shopEn:'Stolen',phone:'01711111111',salesmanId:null}));
login(OWNER);
e=thr(()=>S.collectCustomerDue(A.id,{amount:5,method:'bkash:'+(foreignAcct&&foreignAcct.id)}));
ok(foreignAcct && e!==null, `5. money cannot be collected into ANOTHER company's payment account (got ${e})`);
ok(crossLedger==='not_found' && crossCollect==='validation' && crossEdit==='not_found' && cust(A.id).shopEn==='Shop A', `5b. another company cannot read, collect from or edit this shop (got ${crossLedger} / ${crossCollect} / ${crossEdit})`);

// ---------- delivery man scope ----------
login(DRIVER);
e=thr(()=>S.collectCustomerDue(A.id,{amount:1,method:'cash'}));
ok(e==='forbidden' && cust(A.id)===undefined, `6. a delivery man cannot collect from a shop he never delivered to (got ${e})`);
login(OWNER);
const dueBefore6=cust(A.id).due;
ok(dueBefore6===66.67 || dueBefore6===66.667 || dueBefore6>0, '6b. (shop A still owes money)');
const B=mkShop('Shop B','01711111112',0);
const ob=S.createOrder({customerId:B.id,items:[{productId:P.id,qty:2}]});
assignGo(ob.id,driver.id);
login(DRIVER);
S.reconcileDelivery(ob.id,{lines:[{delivered:2,goodReturn:0,wastage:0}],paid:0,method:'cash'});
const dueB=S.tenantData().customers.find(c=>c.id===B.id).due;
ok(thr(()=>S.collectCustomerDue(B.id,{amount:10,method:'cash'}))===null, `6c. the same delivery man CAN collect from his own delivered shop (due ${dueB})`);
login(SALES);
ok(thr(()=>S.collectCustomerDue(B.id,{amount:1,method:'cash'}))==='forbidden', '6d. salesman cannot collect dues');
login(OWNER);

// ---------- ledger rows ----------
const C=mkShop('Shop C','01711111113',200);
S.writeOffCustomerDue(C.id,{amount:20,date:today,note:'lost'});
let led=S.customerLedger(C.id);
ok(led.rows.some(r=>r.type==='writeoff') && !led.rows.some(r=>r.type==='adjustment'), `7. a write-off is shown as its own ledger line, not "Balance adjustment" (types: ${led.rows.map(r=>r.type)})`);
ok(Math.abs(led.rows[led.rows.length-1].balance-cust(C.id).due)<0.005, '7b. last running balance equals the shop due');

// old-sale return inside a settlement
const D=mkShop('Shop D','01711111114',0);
const od=S.createOrder({customerId:D.id,items:[{productId:P.id,qty:3}]});
const ob2=S.createOrder({customerId:C.id,items:[{productId:P.id,qty:1}]});
assignGo(od.id,driver.id); assignGo(ob2.id,driver.id);
S.settleDelivery({deliveryManId:driver.id,date:today,orders:[{orderId:od.id,delivered:3,returned:0,wastage:0,paid:0,method:'cash'},{orderId:ob2.id,delivered:1,returned:0,wastage:0,paid:0,method:'cash'}],adjustments:[{customerId:C.id,productId:P.id,kind:'return',qty:1,price:50}]});
led=S.customerLedger(C.id);
ok(led.rows.some(r=>r.type==='oldreturn') && !led.rows.some(r=>r.type==='adjustment'), `7c. an old-sale return from a settlement is its own ledger line (types: ${led.rows.map(r=>r.type)})`);
ok(Math.abs(led.rows[led.rows.length-1].balance-cust(C.id).due)<0.005, '7d. running balance still equals the shop due after the return');

// ---------- opening due edits ----------
const E=mkShop('Shop E','01711111115',100);
S.collectCustomerDue(E.id,{amount:100,method:'cash'});
e=thr(()=>S.saveCustomer({id:E.id,shopEn:'Shop E',phone:'01711111115',salesmanId:sales.id,openingDue:50}));
ok(e==='validation' && cust(E.id).openingDue===100, `8. opening due cannot be lowered below what was already collected (got ${e}, opening ${cust(E.id).openingDue})`);
ok(thr(()=>S.saveCustomer({id:E.id,shopEn:'Shop E2',phone:'01711111115',salesmanId:sales.id,openingDue:100}))===null && cust(E.id).shopEn==='Shop E2', '8b. editing only the name still works');

// ---------- walk-in ----------
S.directSell({items:[{productId:P.id,qty:1}],paid:1000,method:'cash'});
const W=S.tenantData().customers.find(c=>c.walkIn);
e=thr(()=>S.saveCustomer({id:W.id,shopEn:'Renamed',phone:'01744444444',salesmanId:sales.id,openingDue:50}));
const W2=S.tenantData().customers.find(c=>c.walkIn);
ok(e!==null && W2.shopEn==='Walk-in Customer' && W2.due===0, `9. the Walk-in cash customer cannot be edited into a normal shop (got ${e}, name ${W2.shopEn}, due ${W2.due})`);

// ---------- permissions (these already hold) ----------
login(SALES);
ok(thr(()=>S.saveCustomer({id:A.id,shopEn:'x',phone:'01711111111'}))==='forbidden', '10. salesman cannot edit an existing shop');
const sn=S.saveCustomer({shopEn:'Rep shop',phone:'01755555555',openingDue:9999,salesmanId:'someone-else'});
ok(sn.salesmanId===sales.id && sn.openingDue===0 && sn.due===0, '10b. salesman-created shop is his own and starts with no due');
ok(thr(()=>S.customerLedger(B.id))===null && S.tenantData().customers.every(c=>c.salesmanId===sales.id), '10c. salesman sees only his own shops');
login(DRIVER);
ok(thr(()=>S.saveCustomer({shopEn:'x',phone:'01766666666',salesmanId:sales.id}))==='forbidden', '10d. delivery man cannot add shops');

// ---------- owner decisions (opening due = owner only; Walk-in hidden from credit orders) ----------
login(OWNER);
const G=mkShop('Shop OD','01711111120',100);
login(OPER);
e=thr(()=>S.saveCustomer({id:G.id,shopEn:'Shop OD',phone:'01711111120',salesmanId:sales.id,openingDue:500}));
ok(e==='forbidden', `13. operator cannot change a shop's opening due (got ${e})`);
ok(thr(()=>S.saveCustomer({id:G.id,shopEn:'Shop OD renamed',phone:'01711111120',salesmanId:sales.id,openingDue:100}))===null, '13b. operator can still edit the other shop details');
login(OWNER);
ok(thr(()=>S.saveCustomer({id:G.id,shopEn:'Shop OD renamed',phone:'01711111120',salesmanId:sales.id,openingDue:120}))===null && cust(G.id).openingDue===120, '13c. owner can change the opening due');
e=thr(()=>S.createOrder({customerId:W.id,items:[{productId:P.id,qty:1}]}));
ok(e!==null, `14. a normal credit order cannot be placed on the Walk-in customer (got ${e})`);
const dsBefore=S.tenantData().customers.find(c=>c.id===W.id).due;
e=thr(()=>S.directSell({customerId:W.id,items:[{productId:P.id,qty:1}],paid:0,method:'cash'}));
ok(e!==null && S.tenantData().customers.find(c=>c.id===W.id).due===dsBefore, `14b. a direct sale on Walk-in must be paid in full, no due can be left (got ${e})`);
const appSrc=fs.readFileSync('js/app.js','utf8');
ok(/customerRows\(\) \{[\s\S]{0,400}walkIn/.test(appSrc), '14c. shop directory list leaves out the Walk-in customer');
ok(/s2OrderCustomer\(\)[^\n]*walkIn/.test(appSrc), '14d. order shop picker leaves out the Walk-in customer');

// ---------- closed month ----------
login(OWNER);
const F=mkShop('Shop F','01711111116',60);
forceClose(month);
const before=S.tenantData().customers.length;
e=thr(()=>mkShop('Shop G','01711111117',70));
ok(e!==null && S.tenantData().customers.length===before, `11. a new shop with an opening due is refused when this month is closed (got ${e})`);
ok(thr(()=>mkShop('Shop H','01711111118',0))===null, '11b. a new shop with NO opening due is still fine in a closed month');
ok(thr(()=>S.collectCustomerDue(F.id,{amount:5,method:'cash'}))==='account_closed', '11c. collecting in a closed month is refused (already worked)');

// ---------- text: new messages exist in both languages ----------
const T=win.DealerI18n||win.I18n||null;
const dict=(()=>{ try{ return vm.runInContext('typeof D!=="undefined"?D:null',ctx); }catch(x){ return null; } })();
const src=fs.readFileSync('js/i18n.js','utf8');
const keys=['err_date_future','err_opening_below_paid','e_walkin_locked','ledger_writeoff','ledger_oldreturn','record_collection','optional_note'];
const both=(k)=>{ const m=src.match(new RegExp("^\\s*"+k+":\\s*\\['([^']|\\\\')*',\\s*'([^']|\\\\')*'\\]","m")); return !!m; };
keys.forEach(k=>ok(both(k), `12. i18n key ${k} has English and Bangla text`));
const html=fs.readFileSync('index.html','utf8');
const dlg=html.slice(html.indexOf("modal === 'collectDue'"), html.indexOf("Customer / shop directory dialogs"));
ok(!/>Cancel<|Record collection|'Outstanding: '|>Amount \(৳\)<|>Method<|>Note<|Optional note/.test(dlg), '12b. the Collect-due dialog has no hard-coded English text');

console.log(`\n${pass} passed, ${fail} failed`);
