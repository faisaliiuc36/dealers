const fs=require('fs'), vm=require('vm');
const mem={}; const ls={getItem:k=>k in mem?mem[k]:null,setItem:(k,v)=>{mem[k]=String(v)},removeItem:k=>{delete mem[k]}};
const win={localStorage:ls,sessionStorage:ls,addEventListener(){},removeEventListener(){},dispatchEvent(){}}; win.window=win;
const ctx=vm.createContext(Object.assign(win,{console,Date,Math,JSON,Number,String,Array,Object,Set,Map,Error,RegExp,Intl,parseFloat,parseInt,isFinite,isNaN,setTimeout,crypto:require('crypto').webcrypto}));
for (const f of ['js/journal.js','js/store.js']) vm.runInContext(fs.readFileSync(f,'utf8'),ctx,{filename:f});
const S=win.DealerAppStore; S.init();
const assignGo=(id,dm,opts)=>{ const r=S.assignDelivery(id,dm,opts); S.startDelivery({deliveryManId:dm,orderIds:[id]}); return r; }; // plan, then confirm on the Delivery start page
let pass=0, fail=0; const ok=(c,m)=>{ console.log((c?'PASS':'FAIL')+' - '+m); c?pass++:fail++; };
const thr=(fn)=>{ try{ fn(); return null; }catch(e){ return e.code||e.message||String(e); } };

S.login('01800000001','123456');
const d0=S.tenantData(); const sales=d0.users.find(u=>u.role==='salesman'), driver=d0.users.find(u=>u.role==='delivery');
const P=d0.products[0], P2=d0.products[1];
S.addInitialStock({productId:P.id,qty:100,unitCost:50,price:P.price||80,basis:'unit'});
S.addInitialStock({productId:P2.id,qty:100,unitCost:40,price:P2.price||60,basis:'unit'});
const shop=S.saveCustomer({shopEn:'Test & Co <b>',phone:'01711111111',salesmanId:sales.id,area:'X',openingDue:0});
const shopId=(shop&&shop.id)||S.tenantData().customers[0].id;
const price=S.effectivePrice(P.id);

// 1. server-side price: browser sends price 1 -> must be ignored
let o=S.createOrder({customerId:shopId,items:[{productId:P.id,qty:3,price:1}],discount:5,vat:5});
ok(o.items[0].price===price, `price taken from catalog (got ${o.items[0].price}, catalog ${price}), not the browser's 1`);
ok(Math.abs(o.total*100-Math.round(o.total*100))<1e-9, `total is rounded to paisa (${o.total})`);

// 2. numbers unique even on same clock tick
const realNow=Date.now; Date.now=()=>1700000000000;
const a=S.createOrder({customerId:shopId,items:[{productId:P.id,qty:1}]}), b=S.createOrder({customerId:shopId,items:[{productId:P.id,qty:1}]});
Date.now=realNow;
ok(a.number!==b.number, `order numbers unique on same millisecond (${a.number} / ${b.number})`);

// 3. assign twice / assign delivered
const stock0=S.tenantData().products.find(x=>x.id===P.id).stock;
assignGo(o.id,driver.id);
const stock1=S.tenantData().products.find(x=>x.id===P.id).stock;
ok(stock1===stock0-3, `assign deducts stock once (${stock0} -> ${stock1})`);
ok(thr(()=>assignGo(o.id,driver.id))==='validation', 'assign again while out-for-delivery refused');
S.logout(); S.login('01800000004','123456');
S.reconcileDelivery(o.id,{lines:[{delivered:3,goodReturn:0,wastage:0}],paid:0,method:'cash'});
S.logout(); S.login('01800000001','123456');
const stock2=S.tenantData().products.find(x=>x.id===P.id).stock;
const err=thr(()=>assignGo(o.id,driver.id));
const after=S.tenantData(); const od=after.orders.find(x=>x.id===o.id);
ok(err!==null, `assigning an already DELIVERED order is refused (got: ${err})`);
ok(od.status==='delivered', `delivered order stays delivered (status ${od.status})`);
ok(after.products.find(x=>x.id===P.id).stock===stock2, 'stock not double-deducted');

// 4. salesman cannot order for someone else's shop; delivery cannot create
S.logout(); S.login('01800000004','123456');
ok(thr(()=>S.createOrder({customerId:shopId,items:[{productId:P.id,qty:1}]}))==='forbidden','delivery man cannot create orders');
console.log(`\n${pass} passed, ${fail} failed`);
