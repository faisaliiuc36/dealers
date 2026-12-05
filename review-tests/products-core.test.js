/* Review 4: Products (product records, prices, batches, FIFO, opening stock). Run from the project root. */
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
const OWNER='01800000001', OPER='01800000002', SALES='01800000003', DRIVER='01800000004';

login(OWNER);
const today=S.localDate(), month=today.slice(0,7);
const D=()=>S.tenantData();
const prod=(id)=>D().products.find(p=>p.id===id);
const batchesOf=(id)=>D().batches.filter(b=>b.productId===id);
const decimals=(n)=>Math.abs(n*100-Math.round(n*100))<1e-9;
const sales=D().users.find(u=>u.role==='salesman'), driver=D().users.find(u=>u.role==='delivery');
const P=D().products[0], P2=D().products[1];

// ---------- product record ----------
let e=thr(()=>S.saveProduct({sku:'T-1',nameEn:'Test one',price:'',unit:'piece'}));
ok(e==='validation' && !D().products.some(p=>p.sku==='T-1'), `1. a blank price is refused instead of being saved as ৳0 (got ${e})`);
const p1=S.saveProduct({sku:'T-2',nameEn:'Test two',price:12.3456,unit:'piece'});
ok(decimals(prod(p1.id).price), `2. a price with more than 2 decimals is rounded to the paisa (stored ${prod(p1.id).price})`);
S.saveProduct({id:p1.id,sku:'T-2',nameEn:'Test two',price:15.6789,unit:'piece'});
ok(decimals(prod(p1.id).price) && D().products.find(p=>p.id===p1.id).priceHistory.every(h=>decimals(h.price)), '2b. same on edit, including the price history');
ok(thr(()=>S.saveProduct())==='validation', '3. saving a product with no input gives a normal validation error, not a crash');
ok(thr(()=>S.saveProduct({sku:'t-2',nameEn:'dup',price:5}))==='validation', '3b. duplicate SKU (any letter case) refused');

// ---------- tiny quantities ----------
const before=D().batches.length;
e=thr(()=>S.saveProduct({sku:'T-3',nameEn:'Tiny',price:10,openingStock:0.0004,openingCost:5}));
ok(e==='validation' && D().batches.filter(b=>b.qty<=0).length===0, `4. an opening quantity that rounds to zero is refused, no empty batch is made (got ${e})`);
const p3=S.saveProduct({sku:'T-4',nameEn:'Tiny2',price:10});
e=thr(()=>S.addBatch({productId:p3.id,qty:0.0004,unitCost:5}));
ok(e==='validation' && D().batches.filter(b=>b.qty<=0).length===0, `4b. same for Add batch (got ${e})`);

// ---------- dates of stock entries ----------
const nb=()=>D().batches.length;
let n0=nb();
e=thr(()=>S.addBatch({productId:p3.id,qty:5,unitCost:10,date:'2099-01-01'}));
ok(e!==null && nb()===n0, `5. a batch dated in the future is refused (got ${e})`);
e=thr(()=>S.saveProduct({sku:'T-5',nameEn:'Fut',price:10,openingStock:5,openingCost:5,openingDate:'2099-01-01'}));
ok(e!==null && nb()===n0 && !D().products.some(p=>p.sku==='T-5'), `5b. opening stock dated in the future is refused and the product is not half-saved (got ${e})`);
const pA=S.saveProduct({sku:'T-A',nameEn:'A',price:10}), pB=S.saveProduct({sku:'T-B',nameEn:'B',price:10});
e=thr(()=>S.addInitialStock({productId:pA.id,qty:5,unitCost:10,price:10,date:'2099-01-01'}));
ok(e!==null && nb()===n0, `5c. Initial stock dated in the future is refused (got ${e})`);
e=thr(()=>S.addInitialStockBulk({date:'2099-01-01',items:[{productId:pB.id,qty:5,unitCost:10}]}));
ok(e!==null && nb()===n0, `5d. Opening stock sheet dated in the future is refused (got ${e})`);

// ---------- normal stock + FIFO (should already work) ----------
S.addInitialStock({productId:P.id,qty:10,unitCost:50,price:80,date:'2026-01-01'});
S.addBatch({productId:P.id,qty:10,unitCost:70,date:'2026-02-01'});
S.addBatch({productId:P.id,qty:10,unitCost:60,date:'2025-12-15'});   // older date added last
ok(prod(P.id).stock===30, '6. stock = sum of batches (30)');
const cust=S.saveCustomer({shopEn:'FIFO shop',phone:'01711111111',salesmanId:sales.id,openingDue:0});
const o=S.createOrder({customerId:cust.id,items:[{productId:P.id,qty:15}]});
assignGo(o.id,driver.id);
const used=D().orders.find(x=>x.id===o.id).items[0].allocations;
ok(used.length===2 && used[0].unitCost===60 && used[0].qty===10 && used[1].unitCost===50 && used[1].qty===5, `6b. FIFO takes the oldest-DATED batch first (cost ${used.map(a=>a.unitCost+'x'+a.qty)})`);
ok(prod(P.id).stock===15 && batchesOf(P.id).reduce((n,b)=>n+b.remaining,0)===15, '6c. product stock still equals the sum of batch remaining');
ok(thr(()=>S.createOrder({customerId:cust.id,items:[{productId:P.id,qty:1}]}))===null && thr(()=>{ const o2=S.createOrder({customerId:cust.id,items:[{productId:P.id,qty:100}]}); assignGo(o2.id,driver.id); })==='validation' && prod(P.id).stock===15, '6d. assigning more than the stock is refused and nothing moves');

// ---------- price history ----------
S.saveProduct({id:P2.id,sku:P2.sku,nameEn:P2.nameEn,price:P2.price+10,unit:P2.unit});
S.saveProduct({id:P2.id,sku:P2.sku,nameEn:P2.nameEn,price:P2.price+20,unit:P2.unit});
const todays=prod(P2.id).priceHistory.filter(h=>h.effectiveDate===today);
ok(todays.length===1 && S.effectivePrice(P2.id)===P2.price+20, '7. two price edits on one day keep one history line with the last price');
ok(S.effectivePrice(P2.id,'2020-01-01')===P2.price, '7b. an older date still gets the old price');

// ---------- permissions and company isolation (should already hold) ----------
login(OPER);
ok(thr(()=>S.saveProduct({sku:'OP-1',nameEn:'Op',price:5}))==='forbidden', '8. operator cannot add or edit products');
login(SALES);
ok(thr(()=>S.addBatch({productId:P.id,qty:1,unitCost:1}))==='forbidden' && D().batches.length===0, '8b. salesman cannot add stock and does not receive batch costs');
login(DRIVER);
ok(D().products.length===0 && D().batches.length===0, '8c. delivery man receives no product or batch data');
login('01700000000');
S.createCompany({code:'YY',nameEn:'Other Co',nameBn:'অন্য',address:'Dhaka',phone:'01911111111',printLanguage:'en',paymentMethods:['cash']});
const co2=S.companies().find(c=>c.code==='YY');
S.saveOwner(co2.id,{mode:'new',name:'Owner Two',phone:'01922222222',password:'123456'});
login('01922222222');
ok(thr(()=>S.saveProduct({id:P.id,sku:'X',nameEn:'Stolen',price:1}))==='validation' && thr(()=>S.addBatch({productId:P.id,qty:1,unitCost:1}))==='validation', '9. another company cannot edit this product or add stock to it');
ok(thr(()=>S.saveProduct({sku:P.sku,nameEn:'Same SKU, other company',price:9}))===null, '9b. the same SKU may exist in another company');
ok(thr(()=>S.stockMovements(batchesOf(P.id)[0]&&'nope'))==='not_found' && D().batches.length===0, '9c. other company sees none of these batches');

// ---------- closed month ----------
login(OWNER);
const p5=S.saveProduct({sku:'T-6',nameEn:'ClosedTest',price:10}), pC=S.saveProduct({sku:'T-C',nameEn:'C',price:10}), pD=S.saveProduct({sku:'T-D',nameEn:'D',price:10});
forceClose(month);
n0=nb();
e=thr(()=>S.addBatch({productId:p5.id,qty:5,unitCost:10}));
ok(e!==null && nb()===n0, `10. adding a batch is refused when this month is closed in Accounts (got ${e})`);
e=thr(()=>S.saveProduct({sku:'T-7',nameEn:'ClosedOpen',price:10,openingStock:5,openingCost:5}));
ok(e!==null && nb()===n0 && !D().products.some(p=>p.sku==='T-7'), `10b. a new product with opening stock is refused in a closed month (got ${e})`);
e=thr(()=>S.addInitialStock({productId:pC.id,qty:5,unitCost:10,price:10}));
ok(e!==null && nb()===n0, `10c. Initial stock is refused in a closed month (got ${e})`);
e=thr(()=>S.addInitialStockBulk({items:[{productId:pD.id,qty:5,unitCost:10}]}));
ok(e!==null && nb()===n0, `10d. Opening stock sheet is refused in a closed month (got ${e})`);
ok(thr(()=>S.saveProduct({sku:'T-8',nameEn:'NoStock',price:10}))===null, '10e. a product without stock can still be added in a closed month');
ok(thr(()=>S.saveProduct({id:p5.id,sku:'T-6',nameEn:'ClosedTest renamed',price:11}))===null, '10f. renaming / re-pricing is still fine in a closed month');

// ---------- text ----------
const src=fs.readFileSync('js/i18n.js','utf8'); const html=fs.readFileSync('index.html','utf8');
const both=(k)=>new RegExp("^\\s*"+k+":\\s*\\['([^']|\\\\')*',\\s*'([^']|\\\\')*'\\]","m").test(src);
['pr_sku','pr_price','pr_opening_qty','err_required'].forEach(k=>ok(both(k),`11. i18n key ${k} has English and Bangla text`));
const i0=html.indexOf("<template x-if=\"modal === 'product'\">"), seg=html.slice(i0,html.indexOf('<template x-if="modal',i0+10));
ok(/formError/.test(seg), '11b. the product dialog can show a refusal message (closed month etc.)');
const app=fs.readFileSync('js/app.js','utf8');
ok(/dpField\(productForm,'openingDate'\)|dpPastDate\(productForm,'openingDate'\)/.test(seg) && /dpPastDate/.test(seg), '11c. batch / opening date pickers grey out future days');

console.log(`\n${pass} passed, ${fail} failed`);
