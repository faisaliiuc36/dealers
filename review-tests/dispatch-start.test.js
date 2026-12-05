/* Delivery start: assign = plan only, owner/operator confirms on the Delivery start page (stock goes down then), return refills stock, settlement closes accounts. Run from the project root. */
const fs=require('fs'), vm=require('vm');
const mem={}; const ls={getItem:k=>k in mem?mem[k]:null,setItem:(k,v)=>{mem[k]=String(v)},removeItem:k=>{delete mem[k]}};
const win={localStorage:ls,sessionStorage:ls,addEventListener(){},removeEventListener(){},dispatchEvent(){}}; win.window=win;
const ctx=vm.createContext(Object.assign(win,{console,Date,Math,JSON,Number,String,Array,Object,Set,Map,Error,RegExp,Intl,parseFloat,parseInt,isFinite,isNaN,setTimeout,crypto:require('crypto').webcrypto}));
for (const f of ['js/journal.js','js/store.js']) vm.runInContext(fs.readFileSync(f,'utf8'),ctx,{filename:f});
const S=win.DealerAppStore; S.init();
let pass=0, fail=0; const ok=(c,m)=>{ console.log((c?'PASS':'FAIL')+' - '+m); c?pass++:fail++; };
const thr=(fn)=>{ try{ fn(); return null; }catch(e){ return e.code||e.message||String(e); } };
const thrErr=(fn)=>{ try{ fn(); return null; }catch(e){ return e; } };
const login=(p)=>{ S.logout(); S.login(p,'123456'); };
const OWNER='01800000001', OPER='01800000002', SALES='01800000003', DRIVER='01800000004';
login(OWNER);
const today=S.localDate(), T=()=>S.tenantData(), D=()=>JSON.parse(mem['dealerApp.db']);
const addDays=(n)=>{ const t=new Date(today+'T00:00:00'); t.setDate(t.getDate()+n); return t.getFullYear()+'-'+String(t.getMonth()+1).padStart(2,'0')+'-'+String(t.getDate()).padStart(2,'0'); };
const d0=T(), sales=d0.users.find(u=>u.role==='salesman'), drv=d0.users.find(u=>u.role==='delivery'), P=d0.products[0], P2=d0.products[1];
S.addInitialStock({productId:P.id,qty:100,unitCost:50,price:80,basis:'unit'});
S.addInitialStock({productId:P2.id,qty:100,unitCost:40,price:60,basis:'unit'});
S.saveCustomer({shopEn:'Plan Shop',phone:'01711000081',salesmanId:sales.id,area:'X',openingDue:0});
const shop=T().customers.find(c=>c.shopEn==='Plan Shop');
const stock=(id)=>T().products.find(p=>p.id===id).stock;
const mk=(q1,q2)=>S.createOrder({customerId:shop.id,items:[{productId:P.id,qty:q1},{productId:P2.id,qty:q2}]});
const order=(id)=>T().orders.find(x=>x.id===id);
let e, a, b, c;
// 1. planning moves nothing
a=mk(10,5); b=mk(6,2); const sA=stock(P.id), sB=stock(P2.id);
S.assignDelivery(a.id,drv.id); S.assignDelivery(b.id,drv.id);
ok(order(a.id).status==='assigned'&&order(b.id).status==='assigned'&&stock(P.id)===sA&&stock(P2.id)===sB, '1. assigning two orders only plans them: both "assigned", stock unchanged');
ok(!order(a.id).allocations&&!order(a.id).items[0].allocations&&!order(a.id).assignedDate&&!!order(a.id).plannedAt, '1b. no stock batches, no stock-out date, a planned time is saved');
// 2. locked while planned
ok(thr(()=>S.cancelOrder(a.id,'x'))==='order_locked'&&thr(()=>S.assignDelivery(a.id,drv.id))==='validation', '2. a planned order cannot be cancelled or assigned again (take it back first)');
// 3. summary
let sum=S.dispatchSummary(); let m=sum.drivers.find(x=>x.deliveryManId===drv.id);
const q=(id)=>(m.products.find(x=>x.productId===id)||{});
ok(sum.date===today&&m&&m.orderCount===2&&q(P.id).qty===16&&q(P2.id).qty===7&&q(P.id).stock===sA&&q(P.id).short===0&&m.enough===true, '3. summary: today, 2 orders, A 16 and B 7 in total, stock shown, nothing short');
ok(Math.abs(m.total-(order(a.id).total+order(b.id).total))<0.005&&m.orders.every(o=>o.items.length&&o.customerId===shop.id), '3b. the summary has the order money and lines');
// 4. future plan is not in today's start list
c=mk(3,1); S.assignDelivery(c.id,drv.id,{deliverOn:addDays(1)});
sum=S.dispatchSummary(); m=sum.drivers.find(x=>x.deliveryManId===drv.id);
ok(m.orderCount===2&&!m.orders.some(o=>o.id===c.id), '4. an order planned for tomorrow is not on today\'s start list');
ok(S.dispatchSummary({date:addDays(1)}).drivers.find(x=>x.deliveryManId===drv.id).orderCount===3, '4b. looking at tomorrow shows it');
e=thrErr(()=>S.startDelivery({deliveryManId:drv.id,orderIds:[c.id]})); ok(e&&e.code==='validation'&&order(c.id).status==='assigned', '4c. it cannot be started before its day');
// 5. unassign
S.unassignDelivery(c.id); ok(order(c.id).status==='pending'&&order(c.id).deliveryManId===null&&!order(c.id).deliverOn, '5. a planned order can be taken back to pending');
ok(thr(()=>S.unassignDelivery(c.id))==='validation', '5b. only planned orders can be taken back');
// 6. permissions
for (const [ph,w] of [[SALES,'salesman'],[DRIVER,'delivery']]) { login(ph); ok(thr(()=>S.startDelivery({deliveryManId:drv.id}))==='forbidden'&&thr(()=>S.dispatchSummary())==='forbidden'&&thr(()=>S.unassignDelivery(a.id))==='forbidden', '6. '+w+' cannot start, see the start list or take back a plan'); }
login(OPER); ok(thr(()=>S.dispatchSummary())===null, '6b. operator can see the start list'); login(OWNER);
// 7. the same stock cannot be planned twice
{ const av=()=>S.planAvailability().find(x=>x.productId===P.id);
  ok(av().stock===sA&&av().planned===16&&av().free===sA-16, `7. availability: stock ${sA}, already planned 16, free ${sA-16} (got ${av().stock}/${av().planned}/${av().free})`);
  const big=S.createOrder({customerId:shop.id,items:[{productId:P.id,qty:av().free}]}); S.assignDelivery(big.id,drv.id);
  ok(av().free===0&&av().planned===sA, '7b. one order that takes all the free stock can be planned (free becomes 0)');
  const extra=S.createOrder({customerId:shop.id,items:[{productId:P.id,qty:1}]});
  e=thrErr(()=>S.assignDelivery(extra.id,drv.id)); ok(e&&e.fields&&e.fields.stock==='err_stock'&&order(extra.id).status==='pending', '7c. even 1 more is refused: the stock is already promised to planned orders');
  e=thrErr(()=>S.planDelivery({orderIds:[extra.id],deliveryManId:drv.id})); ok(e&&e.fields&&e.fields.stock==='err_stock', '7d. the Delivery Plan page (bulk) refuses it too');
  S.unassignDelivery(big.id); ok(av().free===sA-16, '7e. taking a planned order back gives its stock back to "free"');
  S.assignDelivery(extra.id,drv.id); S.unassignDelivery(extra.id);
  // a real shortage at the start (stock went missing after planning): all or nothing
  const keep=JSON.stringify(D().batches); { const db2=D(); let left=10; db2.batches.forEach(bb=>{ if(bb.productId===P.id){ const t=Math.min(bb.remaining,left); left-=t; bb.remaining=t; } }); db2.products.find(x=>x.id===P.id).stock=10; mem['dealerApp.db']=JSON.stringify(db2); S.init(); login(OWNER); }
  const s2=S.dispatchSummary().drivers.find(x=>x.deliveryManId===drv.id); ok(s2.enough===false&&s2.products.find(x=>x.productId===P.id).short>0, '7f. the start page shows the shortage when stock fell after planning');
  e=thrErr(()=>S.startDelivery({deliveryManId:drv.id})); ok(e&&e.code==='validation'&&e.fields&&e.fields.stock==='err_stock'&&T().orders.filter(x=>x.status==='out_for_delivery'&&x.deliveryManId===drv.id).length===0, '7g. starting is refused and NOTHING moves');
  { const db3=D(); db3.batches=JSON.parse(keep); db3.products.find(x=>x.id===P.id).stock=sA; mem['dealerApp.db']=JSON.stringify(db3); S.init(); login(OWNER); } }
// 8. choose which orders go
e=thrErr(()=>S.startDelivery({deliveryManId:drv.id,orderIds:[a.id,a.id]})); ok(e&&e.code==='validation', '8. the same order twice is refused');
e=thrErr(()=>S.startDelivery({deliveryManId:drv.id,orderIds:['nope']})); ok(e&&e.code==='validation'&&order(a.id).status==='assigned', '8b. an unknown order is refused');
e=thrErr(()=>S.startDelivery({deliveryManId:drv.id,orderIds:[]})); ok(e&&e.code==='validation', '8c. an empty list is refused');
e=thrErr(()=>S.startDelivery({deliveryManId:'nobody'})); ok(e&&e.code==='validation', '8d. an unknown delivery man is refused');
// 9. confirm: stock down now
const out=S.startDelivery({deliveryManId:drv.id,orderIds:[a.id]});
ok(out.length===1&&order(a.id).status==='out_for_delivery'&&order(b.id).status==='assigned', '9. only the chosen order goes out; the other stays planned');
ok(stock(P.id)===sA-10&&stock(P2.id)===sB-5, `9b. stock goes down now for the order that left (A -10, B -5): ${sA-stock(P.id)}, ${sB-stock(P2.id)}`);
ok(order(a.id).assignedDate===today&&!!order(a.id).dispatchedAt&&order(a.id).dispatchedBy&&order(a.id).items.every(i=>i.allocations&&i.allocations.length), '9c. the order has its batches, the stock-out date and who confirmed');
S.startDelivery({deliveryManId:drv.id}); ok(order(b.id).status==='out_for_delivery'&&stock(P.id)===sA-16&&S.dispatchSummary().drivers.length===0, '9d. starting with no list takes everything still due today; the start list is then empty');
e=thrErr(()=>S.startDelivery({deliveryManId:drv.id})); ok(e&&e.code==='validation', '9e. nothing left to start is refused');
// 10. he comes back: delivery man records, stock refills, accounts
login(DRIVER); const oa=order(a.id), cash0=0;
S.reconcileDelivery(a.id,{lines:[{delivered:8,goodReturn:2,wastage:0},{delivered:5,goodReturn:0,wastage:0}],paid:100,method:'cash'});
login(OWNER);
ok(order(a.id).status==='delivered'&&stock(P.id)===sA-16+2+2, `10. back at the shop: 2 returned + 2 not delivered of A go back to stock (${stock(P.id)} = ${sA-16+4})`);
ok(order(a.id).netBill<oa.total&&order(a.id).paid===100&&T().customers.find(x=>x.id===shop.id).due>0, '10b. the final bill is lower, the payment is recorded and the rest is the shop due');
// 11. report / roles for plan include planned orders; backup
const p1=S.deliveryPlan({from:today,to:addDays(30)}); ok(p1.orders>=0, '11. plan report still works');
{ const z=mk(1,1); S.assignDelivery(z.id,drv.id,{deliverOn:addDays(2)}); ok(S.deliveryPlan({from:addDays(2),to:addDays(2)}).orders===1, '11b. the plan report counts a planned (not yet started) order');
  login('01700000000'); const cid=D().companies[0].id, pay=S.exportCompany(cid); ok(pay.orders.some(x=>x.status==='assigned'&&x.plannedAt)&&pay.orders.some(x=>x.dispatchedAt), '11c. the backup keeps planned orders, plannedAt and dispatchedAt');
  S.importCompany(JSON.parse(JSON.stringify(pay))); login(OWNER); ok(T().orders.some(x=>x.status==='assigned')&&T().orders.some(x=>x.dispatchedAt), '11d. and restore brings them back'); }

// 12. Delivery Plan page: bulk plan and change
login(OWNER);
{ const x1=mk(1,1), x2=mk(2,0.5>1?1:1), x3=mk(1,1); const s0=stock(P.id);
  S.planDelivery({orderIds:[x1.id,x2.id],deliveryManId:drv.id,deliverOn:addDays(2)});
  ok(order(x1.id).status==='assigned'&&order(x2.id).status==='assigned'&&order(x1.id).deliverOn===addDays(2)&&order(x2.id).deliveryManId===drv.id&&stock(P.id)===s0, '12. several pending orders are planned in one go (same man, same day), stock unchanged');
  e=thrErr(()=>S.planDelivery({orderIds:[x3.id,x1.id],deliveryManId:drv.id})); ok(e&&e.code==='validation'&&order(x3.id).status==='pending', '12b. one order that is not pending refuses the whole batch');
  e=thrErr(()=>S.planDelivery({orderIds:[x3.id],deliveryManId:drv.id,deliverOn:addDays(31)})); ok(e&&e.fields&&e.fields.deliverOn==='err_deliver_date'&&order(x3.id).status==='pending', '12c. a day more than 30 ahead is refused');
  ok(thr(()=>S.planDelivery({orderIds:[],deliveryManId:drv.id}))==='validation'&&thr(()=>S.planDelivery({orderIds:[x3.id,x3.id],deliveryManId:drv.id}))==='validation'&&thr(()=>S.planDelivery({orderIds:[x3.id],deliveryManId:'nobody'}))==='validation', '12d. empty list, same order twice and unknown delivery man are refused');
  const big=S.createOrder({customerId:shop.id,items:[{productId:P.id,qty:S.planAvailability().find(x=>x.productId===P.id).free+5}]}); e=thrErr(()=>S.planDelivery({orderIds:[x3.id,big.id],deliveryManId:drv.id})); ok(e&&e.fields&&e.fields.stock==='err_stock'&&order(x3.id).status==='pending'&&order(big.id).status==='pending', '12e. an order bigger than the stock refuses the batch and nothing changes');
  S.cancelOrder(big.id,'test');
  S.replanDelivery({orderIds:[x1.id,x2.id],deliverOn:addDays(3)}); ok(order(x1.id).deliverOn===addDays(3)&&order(x2.id).deliverOn===addDays(3)&&order(x1.id).deliveryManId===drv.id, '12f. the day of planned orders can be changed');
  const drv2=T().users.find(u=>u.role==='delivery'&&u.id!==drv.id&&u.active);
  if(drv2){ S.replanDelivery({orderIds:[x1.id],deliveryManId:drv2.id}); ok(order(x1.id).deliveryManId===drv2.id&&order(x1.id).deliverOn===addDays(3), '12g. the delivery man can be changed'); }
  ok(thr(()=>S.replanDelivery({orderIds:[x3.id],deliverOn:addDays(1)}))==='validation'&&thr(()=>S.replanDelivery({orderIds:[x1.id]}))==='validation'&&thr(()=>S.replanDelivery({orderIds:[x1.id],deliverOn:addDays(40)}))==='validation', '12h. only planned orders can be changed; nothing to change and a bad day are refused');
}
for (const [ph,w] of [[SALES,'salesman'],[DRIVER,'delivery']]) { login(ph); ok(thr(()=>S.planDelivery({orderIds:['x'],deliveryManId:drv.id}))==='forbidden'&&thr(()=>S.replanDelivery({orderIds:['x'],deliverOn:today}))==='forbidden', '12i. '+w+' cannot plan or change a plan'); ok(thr(()=>S.planAvailability())==='forbidden', '12j. '+w+' cannot read the plan availability'); }
login(OWNER);
console.log(`\n${pass} passed, ${fail} failed`); process.exit(fail?1:0);
