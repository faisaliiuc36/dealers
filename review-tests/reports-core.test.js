/* Review 14: Delivery summary report (store side). The report tables themselves are checked in reports-browser.test.js. Run from the project root. */
const fs=require('fs'), vm=require('vm');
const mem={}; const ls={getItem:k=>k in mem?mem[k]:null,setItem:(k,v)=>{mem[k]=String(v)},removeItem:k=>{delete mem[k]}};
const win={localStorage:ls,sessionStorage:ls,addEventListener(){},removeEventListener(){},dispatchEvent(){}}; win.window=win;
const ctx=vm.createContext(Object.assign(win,{console,Date,Math,JSON,Number,String,Array,Object,Set,Map,Error,RegExp,Intl,parseFloat,parseInt,isFinite,isNaN,setTimeout,crypto:require('crypto').webcrypto}));
for (const f of ['js/journal.js','js/store.js']) vm.runInContext(fs.readFileSync(f,'utf8'),ctx,{filename:f});
const S=win.DealerAppStore; S.init();
let pass=0, fail=0; const ok=(c,m)=>{ console.log((c?'PASS':'FAIL')+' - '+m); c?pass++:fail++; };
const thr=(fn)=>{ try{ fn(); return null; }catch(e){ return e.code||e.message||String(e); } };
const login=(p)=>{ S.logout(); S.login(p,'123456'); };
const OWNER='01800000001', OPER='01800000002', SALES='01800000003', DRIVER='01800000004';
login(OWNER);
const today=S.localDate(), T=()=>S.tenantData();
const d0=T(), sales=d0.users.find(u=>u.role==='salesman'), driver=d0.users.find(u=>u.role==='delivery'), P=d0.products[0];
S.addInitialStock({productId:P.id,qty:300,unitCost:50,price:80,basis:'unit'});
S.saveCustomer({shopEn:'Shop Ds A',phone:'01711000093',salesmanId:sales.id,area:'X',openingDue:0});
const shop=T().customers.find(c=>c.shopEn==='Shop Ds A');
const go=(id)=>{ S.assignDelivery(id,driver.id); S.startDelivery({deliveryManId:driver.id,orderIds:[id]}); };
ok(Array.isArray(S.deliverySummary({}))&&S.deliverySummary({}).length===0, '1. no deliveries: the report is empty, not an error');
const o1=S.createOrder({customerId:shop.id,items:[{productId:P.id,qty:10}]}); go(o1.id);
let r=S.deliverySummary({from:today,to:today});
ok(r.length===1&&r[0].sent===1&&r[0].out===1&&r[0].delivered===0&&r[0].deliveryManId===driver.id, `2. an order on the road shows as sent and still out (${JSON.stringify(r[0]&&{s:r[0].sent,o:r[0].out,d:r[0].delivered})})`);
S.settleDelivery({deliveryManId:driver.id,date:today,orders:[{orderId:o1.id,lines:[{delivered:10,goodReturn:2,wastage:1}],paid:300.333,method:'cash'}],adjustments:[]});
r=S.deliverySummary({from:today,to:today});
const net=T().orders.find(o=>o.id===o1.id).netBill;
ok(r.length===1&&r[0].sent===1&&r[0].delivered===1&&r[0].out===0, '3. after settlement the order is delivered, no longer out');
ok(Math.abs(r[0].deliveredValue-net)<0.01&&r[0].goodReturn>0&&r[0].wastage>0, `4. delivered value, good return and wastage come from the order (${r[0].deliveredValue}, ${r[0].goodReturn}, ${r[0].wastage})`);
ok(r[0].collected===300.33&&Math.abs(r[0].unpaid-(net-300.33))<0.011, `5. collected is rounded to the paisa and unpaid = bill - paid (${r[0].collected}, ${r[0].unpaid})`);
// cancelled and waiting orders are not deliveries
const o2=S.createOrder({customerId:shop.id,items:[{productId:P.id,qty:2}]}); const o3=S.createOrder({customerId:shop.id,items:[{productId:P.id,qty:3}]}); S.cancelOrder(o3.id,'x');
ok(S.deliverySummary({from:today,to:today}).reduce((n,x)=>n+x.sent,0)===1, '6. a waiting order and a cancelled order are not counted as sent');
// ranges
ok(S.deliverySummary({from:'2000-01-01',to:'2000-01-31'}).length===0, '7. a range with no deliveries is empty');
ok(S.deliverySummary({from:today,to:'2000-01-01'}).length===1, '7b. a reversed range is put the right way round');
ok(thr(()=>S.deliverySummary({from:'garbage'}))==='validation', '7c. a broken date is refused');
ok(S.deliverySummary({deliveryManId:'nobody'}).length===0&&S.deliverySummary({deliveryManId:driver.id}).length===1, '8. filtering by delivery man works');
ok(thr(()=>S.deliverySummary())===null, '9. no argument at all works');
// permissions
login(OPER); ok(thr(()=>S.deliverySummary({}))===null, '10. the operator can open the report');
for (const [who,ph] of [['salesman',SALES],['delivery man',DRIVER]]) { login(ph); ok(thr(()=>S.deliverySummary({}))==='forbidden', `10b. the ${who} cannot`); }
login(OWNER);
// another company
{ const db2=JSON.parse(mem['dealerApp.db']), ow=db2.users.find(u=>u.phone===OWNER);
  db2.companies.push(Object.assign({},db2.companies[0],{id:'c_b',code:'BETA',nameEn:'Beta Co'}));
  db2.users.push(Object.assign({},ow,{id:'u_b1',phone:'01800000091',companyId:'c_b'}), {id:'u_bd',companyId:'c_b',role:'delivery',name:'Beta driver',nameBn:'',phone:'01800000092',active:true,createdAt:new Date().toISOString(),password:ow.password});
  db2.orders.push({id:'o_b1',companyId:'c_b',number:'B-1',date:today,customerId:'x',salesmanId:'x',deliveryManId:'u_bd',status:'delivered',items:[],total:999,netBill:999,subtotal:999,discount:0,vat:0,createdAt:new Date().toISOString()});
  mem['dealerApp.db']=JSON.stringify(db2); S.init(); login(OWNER);
  ok(!S.deliverySummary({}).some(x=>x.deliveryManId==='u_bd'), '11. another company\'s deliveries never show'); }
console.log(`\n${pass} passed, ${fail} failed`); process.exit(fail?1:0);
