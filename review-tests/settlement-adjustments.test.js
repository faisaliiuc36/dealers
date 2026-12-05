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
const near=(a,b)=>Math.abs(a-b)<0.006;
login('01800000001');
const d0=S.tenantData(); const sales=d0.users.find(u=>u.role==='salesman'), driver=d0.users.find(u=>u.role==='delivery');
const P=d0.products[0], P2=d0.products[1];
S.addInitialStock({productId:P.id,qty:100,unitCost:50,price:P.price||80,basis:'unit'});
S.addInitialStock({productId:P2.id,qty:100,unitCost:40,price:P2.price||60,basis:'unit'});
S.saveCustomer({shopEn:'Shop A',phone:'01711111111',salesmanId:sales.id,area:'X',openingDue:5000});
S.saveCustomer({shopEn:'Shop B',phone:'01722222222',salesmanId:sales.id,area:'X',openingDue:100});
const [A,B]=S.tenantData().customers; const T=()=>S.tenantData();
const stock=(id)=>T().products.find(x=>x.id===id).stock; const due=(id)=>T().customers.find(x=>x.id===id).due;
const month=S.localDate().slice(0,7), today=S.localDate();
const gaps=()=>S.journalReconcile(month);
const o1=S.createOrder({customerId:A.id,items:[{productId:P.id,qty:4}],vat:5}); assignGo(o1.id,driver.id);
// settlement with old-sale return (shop B, P2 x3) and old-sale wastage (shop B, P x1)
let st=S.settleDelivery({deliveryManId:driver.id,date:today,orders:[{orderId:o1.id,lines:[{delivered:4}],paid:500,method:'cash'}],
  adjustments:[{customerId:B.id,productId:P2.id,kind:'return',qty:3,price:60},{customerId:B.id,productId:P.id,kind:'wastage',qty:1,price:420}]});
ok(stock(P2.id)===103,`old-sale return adds a new stock batch (P2 ${stock(P2.id)})`);
ok(near(due(B.id),0) || due(B.id)>=0,`shop B due reduced, never below 0 (${due(B.id)})`);
ok(near(due(B.id),Math.max(0,100-180-420)),`shop B due = max(0, 100-180-420) = 0 (${due(B.id)})`);
let g=gaps(); ok(g.journalBalanced && g.dueGaps.length===0,`ledger balanced, no shop-due gaps after settlement (gaps ${g.dueGaps.length})`);
// edit: change old-sale return qty to 1 and drop wastage
st=S.updateSettlement(st.id,{orders:[{orderId:o1.id,lines:[{delivered:4,goodReturn:1}],paid:0,method:'cash'}],adjustments:[{customerId:B.id,productId:P2.id,kind:'return',qty:1,price:60}]});
ok(stock(P2.id)===101,`edit replaces the old-sale return batch (P2 ${stock(P2.id)})`);
ok(near(due(B.id),100-60),`shop B due after edit = 40 (${due(B.id)})`);
ok(T().batches.filter(b=>b.productId===P2.id&&/^RETURN/.test(b.batchNo)).length===1,'exactly one RETURN batch left');
g=gaps(); ok(g.journalBalanced && g.dueGaps.length===0,`ledger balanced, no gaps after edit (gaps ${g.dueGaps.length})`);
ok(T().payments.filter(p=>p.settlementId===st.id).length===0,'edit to paid 0 removes the payment');
// stock used by a later order -> edit refused, nothing changes
const o2=S.createOrder({customerId:A.id,items:[{productId:P2.id,qty:101}]}); assignGo(o2.id,driver.id);   // uses the RETURN batch too
const snap=JSON.stringify([stock(P2.id),due(A.id),due(B.id)]);
const err=thr(()=>S.updateSettlement(st.id,{orders:[{orderId:o1.id,lines:[{delivered:4}],paid:0,method:'cash'}],adjustments:[]}));
ok(err==='settlement_stock',`edit refused when returned stock was already used (got ${err})`);
ok(snap===JSON.stringify([stock(P2.id),due(A.id),due(B.id)]),'refused edit changed nothing');
// a settlement needs something in it
ok(thr(()=>S.settleDelivery({deliveryManId:driver.id,date:today,orders:[],adjustments:[]}))==='validation','empty settlement refused');
// an order already delivered cannot be settled twice
ok(thr(()=>S.settleDelivery({deliveryManId:driver.id,date:today,orders:[{orderId:o1.id,lines:[{delivered:4}],paid:0}]}))==='validation','delivered order cannot be settled again');
// other driver's order cannot be included
console.log(`\n${pass} passed, ${fail} failed`);
