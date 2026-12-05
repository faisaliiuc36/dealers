const fs=require('fs'), vm=require('vm');
const mem={}; const ls={getItem:k=>k in mem?mem[k]:null,setItem:(k,v)=>{mem[k]=String(v)},removeItem:k=>{delete mem[k]}};
const win={localStorage:ls,sessionStorage:ls,addEventListener(){},removeEventListener(){},dispatchEvent(){}}; win.window=win;
const ctx=vm.createContext(Object.assign(win,{console,Date,Math,JSON,Number,String,Array,Object,Set,Map,Error,RegExp,Intl,parseFloat,parseInt,isFinite,isNaN,setTimeout,crypto:require('crypto').webcrypto}));
for (const f of ['js/journal.js','js/store.js']) vm.runInContext(fs.readFileSync(f,'utf8'),ctx,{filename:f});
const S=win.DealerAppStore; S.init();
const assignGo=(id,dm,opts)=>{ const r=S.assignDelivery(id,dm,opts); S.startDelivery({deliveryManId:dm,orderIds:[id]}); return r; }; // plan, then confirm on the Delivery start page
let pass=0, fail=0; const ok=(c,m)=>{ console.log((c?'PASS':'FAIL')+' - '+m); c?pass++:fail++; };
const thr=(fn)=>{ try{ fn(); return null; }catch(e){ return e.code||e.message||String(e); } };
const login=(p)=>{ S.logout(); S.login(p,'123456'); };

login('01800000001');
const d0=S.tenantData(); const sales=d0.users.find(u=>u.role==='salesman'), driver=d0.users.find(u=>u.role==='delivery');
const P=d0.products[0], P2=d0.products[1];
S.addInitialStock({productId:P.id,qty:100,unitCost:50,price:P.price||80,basis:'unit'});
S.addInitialStock({productId:P2.id,qty:100,unitCost:40,price:P2.price||60,basis:'unit'});
S.saveCustomer({shopEn:'Shop A',phone:'01711111111',salesmanId:sales.id,area:'X',openingDue:0});
const shopId=S.tenantData().customers[0].id;
const stockOf=(id)=>S.tenantData().products.find(x=>x.id===id).stock;

// --- salesman edits own pending order
login('01800000003');
let o=S.createOrder({customerId:shopId,items:[{productId:P.id,qty:2}],discount:5,vat:5,note:'first'});
const num=o.number, created=o.createdAt;
let e=S.editOrder(o.id,{customerId:shopId,date:o.date,items:[{productId:P.id,qty:5},{productId:P2.id,qty:1}],discount:10,vat:5,note:'changed'});
ok(e.number===num && e.id===o.id && e.createdAt===created, 'edit keeps id / number / created time');
ok(e.items.length===2 && e.items[0].qty===5, 'edit replaces the lines');
const exp=Math.round((5*e.items[0].price+e.items[1].price)*100)/100;
ok(e.subtotal===exp, `subtotal recalculated (${e.subtotal})`);
ok(e.discountRate===10 && e.vatRate===5 && e.status==='pending', 'discount/VAT rates stored, still pending');
ok(e.editCount===1 && e.editedBy===sales.id && e.salesmanId===sales.id, 'edit audit fields set, salesman unchanged');
ok(S.tenantData().orders.filter(x=>x.number===num).length===1, 'no duplicate order created');
ok(stockOf(P.id)===100, 'editing does not move stock');

// --- future date
const tomorrow=S.localDate(1);
ok(thr(()=>S.createOrder({customerId:shopId,date:tomorrow,items:[{productId:P.id,qty:1}]}))==='date_future','create with tomorrow date refused');
ok(thr(()=>S.editOrder(o.id,{customerId:shopId,date:tomorrow,items:[{productId:P.id,qty:1}]}))==='date_future','edit to tomorrow refused');
ok(thr(()=>S.createOrder({customerId:shopId,date:S.localDate(-1),items:[{productId:P.id,qty:1}]}))===null,'yesterday is still allowed');

// --- salesman cannot cancel
ok(thr(()=>S.cancelOrder(o.id,'x'))==='forbidden','salesman cannot cancel');

// --- owner edits / cancels
login('01800000001');
let e2=S.editOrder(o.id,{customerId:shopId,date:o.date,items:[{productId:P.id,qty:1}],discount:0,vat:5});
ok(e2.editCount===2 && e2.items.length===1,'owner can edit a pending order too');
const o2=S.createOrder({customerId:shopId,items:[{productId:P.id,qty:1}]});
const c=S.cancelOrder(o2.id,'Shop changed mind');
ok(c.status==='cancelled' && c.cancelReason==='Shop changed mind' && c.cancelledBy,'owner cancels pending order with reason');
ok(thr(()=>assignGo(o2.id,driver.id))==='validation','cancelled order cannot be dispatched');
ok(thr(()=>S.editOrder(o2.id,{customerId:shopId,items:[{productId:P.id,qty:1}]}))==='order_locked','cancelled order cannot be edited');
ok(thr(()=>S.cancelOrder(o2.id,''))==='order_locked','cannot cancel twice');
ok(stockOf(P.id)===100,'cancel does not move stock');

// --- locked once assigned
assignGo(o.id,driver.id);
login('01800000003');
ok(thr(()=>S.editOrder(o.id,{customerId:shopId,date:o.date,items:[{productId:P.id,qty:9}]}))==='order_locked','salesman cannot edit once assigned for delivery');
login('01800000001');
ok(thr(()=>S.cancelOrder(o.id,''))==='order_locked','owner cannot cancel once assigned');
ok(thr(()=>S.editOrder(o.id,{customerId:shopId,items:[{productId:P.id,qty:9}]}))==='order_locked','owner cannot edit once assigned');
login('01800000004');
ok(thr(()=>S.editOrder(o.id,{customerId:shopId,items:[{productId:P.id,qty:9}]}))==='forbidden','delivery man cannot edit');

// --- salesman sees only own orders
login('01800000003');
ok(S.tenantData().orders.some(x=>x.status==='cancelled'),'salesman sees cancelled status on own order');
console.log(`\n${pass} passed, ${fail} failed`);
