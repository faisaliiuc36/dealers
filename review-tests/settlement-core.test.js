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
S.saveCustomer({shopEn:'Shop A',phone:'01711111111',salesmanId:sales.id,area:'X',openingDue:200});
const shopId=S.tenantData().customers[0].id;
const T=()=>S.tenantData(); const stock=(id)=>T().products.find(x=>x.id===id).stock; const due=()=>T().customers.find(x=>x.id===shopId).due;
const o1=S.createOrder({customerId:shopId,items:[{productId:P.id,qty:10}],discount:0,vat:5});
const o2=S.createOrder({customerId:shopId,items:[{productId:P2.id,qty:5}],discount:0,vat:0});
assignGo(o1.id,driver.id); assignGo(o2.id,driver.id);
ok(stock(P.id)===90 && stock(P2.id)===95,'assign takes stock');
const today=S.localDate();
let st=S.settleDelivery({deliveryManId:driver.id,date:today,orders:[
  {orderId:o1.id,lines:[{delivered:10,goodReturn:2,wastage:1}],paid:1000,method:'cash'},
  {orderId:o2.id,lines:[{delivered:5}],paid:0,method:'cash'}],adjustments:[]});
const n1=st.orders.find(x=>x.orderId===o1.id).netBill, n2=st.orders.find(x=>x.orderId===o2.id).netBill;
ok(stock(P.id)===92,`return goes back to stock, wastage does not (P stock ${stock(P.id)})`);
ok(near(due(),200+n1-1000+n2),`shop due = opening + bills - paid (${due()})`);
ok(T().payments.filter(p=>p.settlementId===st.id).length===1,'one payment recorded');
// owner edit: no returns, pay more
st=S.updateSettlement(st.id,{orders:[
  {orderId:o1.id,lines:[{delivered:10}],paid:2000,method:'cash'},
  {orderId:o2.id,lines:[{delivered:5}],paid:0,method:'cash'}],adjustments:[]});
const m1=st.orders.find(x=>x.orderId===o1.id).netBill;
ok(stock(P.id)===90,`edit re-applies stock (P ${stock(P.id)})`);
ok(near(due(),200+m1-2000+n2),`edit re-applies due (${due()})`);
ok(T().payments.filter(p=>p.settlementId===st.id).length===1 && T().payments.find(p=>p.settlementId===st.id).amount===2000,'payment replaced, not duplicated');
// operator can't edit
login('01800000002'); ok(thr(()=>S.updateSettlement(st.id,{orders:[],adjustments:[{customerId:shopId,productId:P.id,kind:'return',qty:1,price:10}]}))==='forbidden','operator cannot edit');
login('01800000001');

// future-dated / closed-month settlement
const o3=S.createOrder({customerId:shopId,items:[{productId:P.id,qty:1}]}); assignGo(o3.id,driver.id);
const fut=S.settleDelivery ? thr(()=>S.settleDelivery({deliveryManId:driver.id,date:S.localDate(3),orders:[{orderId:o3.id,lines:[{delivered:1}],paid:0}]})) : 'n/a';
ok(fut==='date_future', `settlement dated in the future is refused (got ${fut})`);
const o4=S.createOrder({customerId:shopId,items:[{productId:P.id,qty:1}]}); assignGo(o4.id,driver.id);
S.settleDelivery({deliveryManId:driver.id,date:today,orders:[{orderId:o4.id,lines:[{delivered:1}],paid:0}]});

// Return / Damage after delivery, then edit the settlement
const dueBefore=due(), stockBefore=stock(P.id);
S.adjustSale(o1.id,{lines:[{goodReturn:3,wastage:0}],refundAmount:null,method:'cash',note:''});
const dueAfterAdj=due();
const err=thr(()=>S.updateSettlement(st.id,{orders:[
  {orderId:o1.id,lines:[{delivered:10}],paid:2000,method:'cash'},
  {orderId:o2.id,lines:[{delivered:5}],paid:0,method:'cash'}],adjustments:[]}));
const o1n=T().orders.find(x=>x.id===o1.id);
ok(err==='settlement_locked',`editing a settlement whose order has a later Return/Damage is refused (got ${err})`);
if(err!=='settlement_locked'){ console.log('   state after bad edit: due',due(),'(was',dueAfterAdj,') adjustments kept on order:',(o1n.adjustments||[]).length,' stock',stock(P.id),'(was',stockBefore+3,')'); }
console.log(`\n${pass} passed, ${fail} failed`);
