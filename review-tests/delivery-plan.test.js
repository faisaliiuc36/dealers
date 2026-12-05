/* New feature: review before assigning (send less than ordered, rest becomes a new pending order) + delivery plan report. Run from the project root. */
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
const mk=(q1,q2,disc,vat)=>S.createOrder({customerId:shop.id,items:[{productId:P.id,qty:q1},{productId:P2.id,qty:q2}],discount:disc||0,vat:vat||0,discountMode:'percent',vatMode:'percent'});
const order=(id)=>T().orders.find(x=>x.id===id);
let e, o, s0;

// 1. full assign still works (no options)
o=mk(10,5); s0=stock(P.id); S.assignDelivery(o.id,drv.id);
ok(order(o.id).status==='assigned'&&stock(P.id)===s0&&!order(o.id).splitTo&&order(o.id).deliverOn===today&&!order(o.id).assignedDate, '1. assigning only PLANS the whole order: stock unchanged, planned day = today');
S.startDelivery({deliveryManId:drv.id,orderIds:[o.id]});
ok(order(o.id).status==='out_for_delivery'&&stock(P.id)===s0-10&&order(o.id).assignedDate===today, '1b. confirming the start sends it out: stock down by the full quantity');
// 2. same with all lines at full quantity: no split
o=mk(4,3); const n0=T().orders.length; S.assignDelivery(o.id,drv.id,{lines:[{qty:4},{qty:3}]}); S.startDelivery({deliveryManId:drv.id,orderIds:[o.id]});
ok(T().orders.length===n0&&!order(o.id).splitTo, '2. sending every line in full makes no split');

// 3. partial: 10 -> send 6 of A, 0 of B. 10% discount, 5% VAT
o=mk(10,5,10,5); const orig=order(o.id); const sA=stock(P.id), sB=stock(P2.id), n1=T().orders.length;
S.assignDelivery(o.id,drv.id,{lines:[{qty:6},{qty:0}],deliverOn:addDays(1)});
const sent=order(o.id), rest=T().orders.find(x=>x.splitFrom===o.id);
ok(sent.status==='assigned'&&sent.items.length===1&&sent.items[0].qty===6&&sent.deliverOn===addDays(1)&&!sent.assignedDate, '3. the sent order keeps only what is sent, planned for tomorrow');
ok(rest&&rest.status==='pending'&&rest.deliveryManId===null&&rest.items.length===2&&rest.items[0].qty===4&&rest.items[1].qty===5&&T().orders.length===n1+1, '3b. the unsent part is a new pending order for the same shop (A 4, B 5)');
ok(rest.customerId===orig.customerId&&rest.salesmanId===orig.salesmanId&&rest.number!==sent.number&&sent.splitTo===rest.id, '3c. same shop and salesman, new number, the two are linked');
ok(stock(P.id)===sA&&stock(P2.id)===sB, `3d. nothing leaves stock yet at planning (A, B unchanged): ${sA-stock(P.id)}, ${sB-stock(P2.id)}`);
ok(Math.abs((sent.total+rest.total)-orig.total)<0.005&&Math.abs((sent.discount+rest.discount)-orig.discount)<0.005&&Math.abs((sent.vat+rest.vat)-orig.vat)<0.005&&Math.abs((sent.subtotal+rest.subtotal)-orig.subtotal)<0.005, `3e. the two bills add up exactly to the original bill (${sent.total} + ${rest.total} = ${orig.total})`);
ok(sent.total===Math.round((sent.subtotal-sent.discount+sent.vat)*100)/100&&rest.total===Math.round((rest.subtotal-rest.discount+rest.vat)*100)/100, '3f. each bill is consistent (subtotal - discount + VAT = total)');
ok(!sent.items[0].allocations&&!rest.items[0].allocations, '3g. no stock batches are taken at planning');
// the rest can be assigned later
S.assignDelivery(rest.id,drv.id); ok(order(rest.id).status==='assigned'&&stock(P.id)===sA&&stock(P2.id)===sB, '3h. the waiting order can be assigned later too (still no stock movement)');
S.startDelivery({deliveryManId:drv.id,orderIds:[rest.id]}); ok(order(rest.id).status==='out_for_delivery'&&stock(P.id)===sA-4&&stock(P2.id)===sB-5, '3i. stock goes down for the rest (A -4, B -5) when it is confirmed; the order planned for tomorrow is untouched');

// 4. validation
o=mk(2,2);
for (const [name,opt,key] of [['more than ordered',{lines:[{qty:3},{qty:2}]},'err_send_qty'],['negative',{lines:[{qty:-1},{qty:2}]},'err_send_qty'],['text',{lines:[{qty:'abc'},{qty:2}]},'err_send_qty'],['blank',{lines:[{qty:''},{qty:2}]},'err_send_qty'],['all zero',{lines:[{qty:0},{qty:0}]},'err_send_none'],['wrong number of lines',{lines:[{qty:1}]},'err_required']]) {
  e=thrErr(()=>S.assignDelivery(o.id,drv.id,opt)); ok(e&&e.code==='validation'&&e.fields&&e.fields.lines===key&&order(o.id).status==='pending', `4. ${name} is refused and the order stays pending (${e&&JSON.stringify(e.fields)})`); }
e=thrErr(()=>S.assignDelivery(o.id,drv.id,{lines:[{qty:0.0004},{qty:0}]})); ok(e&&e.code==='validation'&&order(o.id).status==='pending', '4b. a quantity that rounds to zero everywhere is refused');
for (const [name,day] of [['yesterday',addDays(-1)],['garbage','nope'],['31 days ahead',addDays(31)]]) {
  e=thrErr(()=>S.assignDelivery(o.id,drv.id,{deliverOn:day})); ok(e&&e.code==='validation'&&e.fields&&e.fields.deliverOn==='err_deliver_date'&&order(o.id).status==='pending', `4c. delivery day ${name} is refused`); }
ok(thr(()=>S.assignDelivery(o.id,drv.id,{deliverOn:addDays(30)}))===null, '4d. 30 days ahead is allowed');
e=thr(()=>S.assignDelivery(o.id,drv.id)); ok(e==='validation', '4e. an order that is already out cannot be assigned again');
// stock: ask for more than stock but send what exists
{ const freeA=()=>S.planAvailability().find(x=>x.productId===P.id).free; const big=S.createOrder({customerId:shop.id,items:[{productId:P.id,qty:freeA()+50}]}); const have=freeA(), st0=stock(P.id);
  ok(thr(()=>S.assignDelivery(big.id,drv.id))==='validation'&&order(big.id).status==='pending'&&stock(P.id)===st0, '5. a full assign with not enough FREE stock (stock minus already planned) is refused and changes nothing');
  S.assignDelivery(big.id,drv.id,{lines:[{qty:have}]}); ok(freeA()===0&&stock(P.id)===st0, '5a. planning only what is free uses it all up (free 0) without touching stock'); S.startDelivery({deliveryManId:drv.id,orderIds:[big.id]}); const r=T().orders.find(x=>x.splitFrom===big.id); ok(stock(P.id)===st0-have&&r&&r.items[0].qty===50, '5b. sending only what is free works; the 50 short wait as a new order'); }

// 6. permissions
for (const [who,ph,code] of [['salesman',SALES,'forbidden'],['delivery',DRIVER,'forbidden']]) { login(ph); const x=mk0(); function mk0(){ return null; }
  ok(thr(()=>S.assignDelivery('x',drv.id,{lines:[{qty:1}]}))===code, `6. ${who} cannot assign`); }
login(OPER); { S.addInitialStock&&0; const x=thrErr(()=>S.assignDelivery('nope',drv.id)); ok(x&&x.code==='validation', '6b. an unknown order is refused for operator (allowed role)'); }
login(OWNER);

// 7. delivery plan
const plan=S.deliveryPlan({from:today,to:addDays(1)});
const qtyOf=(list,id)=>(list.find(x=>x.productId===id)||{}).qty||0;
const outs=T().orders.filter(x=>(x.status==='out_for_delivery'||x.status==='assigned')&&x.deliverOn>=today&&x.deliverOn<=addDays(1));
const expA=outs.reduce((n,x)=>n+x.items.filter(i=>i.productId===P.id).reduce((m,i)=>m+i.qty,0),0), expB=outs.reduce((n,x)=>n+x.items.filter(i=>i.productId===P2.id).reduce((m,i)=>m+i.qty,0),0);
ok(qtyOf(plan.products,P.id)===expA&&qtyOf(plan.products,P2.id)===expB&&plan.orders===outs.length, `7. the plan total per product matches the orders out for delivery (A ${expA}, B ${expB})`);
ok(plan.drivers.length===1&&qtyOf(plan.drivers[0].products,P.id)===expA, '7b. per delivery man figures add up to the total');
const tom=S.deliveryPlan({from:addDays(1),to:addDays(1)}), expT=T().orders.filter(x=>(x.status==='out_for_delivery'||x.status==='assigned')&&x.deliverOn===addDays(1)); ok(tom.orders===expT.length&&tom.orders>=1&&qtyOf(tom.products,P.id)===expT.reduce((n,x)=>n+x.items.filter(i=>i.productId===P.id).reduce((m,i)=>m+i.qty,0),0)&&qtyOf(tom.products,P.id)>=6, '7c. tomorrow only counts orders planned for tomorrow (includes the 6 sent for tomorrow)');
const none=S.deliveryPlan({from:addDays(5),to:addDays(6)}); ok(none.orders===0&&!none.products.length, '7d. a day with nothing planned is empty');
ok(S.deliveryPlan().from===today&&S.deliveryPlan().to===today, '7e. no dates means today');
ok(thr(()=>S.deliveryPlan({from:'garbage'}))==='validation'&&thr(()=>S.deliveryPlan({from:addDays(2),to:today}))==='validation', '7f. a broken or backwards range is refused');
ok(S.deliveryPlan({from:today,to:addDays(1),deliveryManId:'nobody'}).orders===0, '7g. filtering by another / unknown delivery man gives nothing');
// delivered orders are not counted
{ const before=S.deliveryPlan({from:today,to:today}).orders; const x=outs.find(y=>y.deliverOn===today&&y.status==='out_for_delivery'); login(DRIVER); S.reconcileDelivery(x.id,{lines:x.items.map(i=>({delivered:i.qty,goodReturn:0,wastage:0})),paid:0,method:'cash'}); login(OWNER);
  ok(S.deliveryPlan({from:today,to:today}).orders===before-1, '7h. a delivered order leaves the plan (only goods still out are counted)'); }
// roles
login(OPER); ok(thr(()=>S.deliveryPlan())===null, '8. operator can read the plan');
login(SALES); ok(thr(()=>S.deliveryPlan())==='forbidden', '8b. salesman cannot'); 
login(DRIVER); { const p=S.deliveryPlan({from:today,to:addDays(30),deliveryManId:'someone-else'}); ok(p.drivers.every(x=>x.deliveryManId===drv.id), '8c. a delivery man only ever sees his own goods'); }
login(OWNER);
// 9. another company
{ const db2=D(), ow=db2.users.find(u=>u.phone===OWNER);
  db2.companies.push(Object.assign({},db2.companies[0],{id:'c_b',code:'BETA',nameEn:'Beta Co'})); db2.users.push(Object.assign({},ow,{id:'u_b1',phone:'01800000091',companyId:'c_b'}));
  mem['dealerApp.db']=JSON.stringify(db2); S.init(); login('01800000091'); const p=S.deliveryPlan({from:today,to:addDays(30)}); ok(p.orders===0&&!p.products.length, '9. another company sees none of our plan'); login(OWNER); }
// 10. backup keeps the new fields
{ login('01700000000'); const cid=D().companies[0].id, pay=S.exportCompany(cid); const sp=pay.orders.find(x=>x.splitTo), sf=pay.orders.find(x=>x.splitFrom);
  ok(sp&&sf&&sp.deliverOn, '10. the backup keeps deliverOn / split links'); S.importCompany(JSON.parse(JSON.stringify(pay))); login(OWNER); ok(T().orders.some(x=>x.splitFrom)&&T().orders.some(x=>x.deliverOn), '10b. and restore brings them back'); }
console.log(`\n${pass} passed, ${fail} failed`); process.exit(fail?1:0);
