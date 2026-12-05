/* Review 9: Payment accounts, transfers, owner withdrawals, owner capital, partners and profit payout. Run from the project root. */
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
const thrErr=(fn)=>{ try{ fn(); return null; }catch(e){ return e; } };
const login=(p)=>{ S.logout(); S.login(p,'123456'); };
const OWNER='01800000001', OPER='01800000002', SALES='01800000003', DRIVER='01800000004';
login(OWNER);
const today=S.localDate(), D=()=>JSON.parse(mem['dealerApp.db']);
const cid=D().companies[0].id, mine=(t)=>(D()[t]||[]).filter(x=>x.companyId===cid);
const decimals=(n)=>Math.abs(n*100-Math.round(n*100))<1e-9;
const bank=S.savePaymentAccount({method:'bank_transfer',name:'City Bank',number:'111',openingBalance:10000,openingMonth:today.slice(0,7)});
const bkash=S.savePaymentAccount({method:'bkash',name:'Shop bKash',number:'017'});
const BANK='bank_transfer:'+bank.id, BK='bkash:'+bkash.id;
S.introduceCapital({method:'cash',amount:5000});
let e, n0;

// ---------- empty input ----------
for (const [name,fn] of [['transferMoney',()=>S.transferMoney()],['withdrawMoney',()=>S.withdrawMoney()],['introduceCapital',()=>S.introduceCapital()],['distributeProfit',()=>S.distributeProfit()],['savePartner',()=>S.savePartner()],['savePaymentAccount',()=>S.savePaymentAccount()]])
  ok(thr(fn)==='validation', `1. ${name}() with nothing gives a normal validation error, not a crash (got ${thr(fn)})`);

// ---------- dates ----------
const base={amount:10,method:'cash'};
for (const [name,call] of [['withdrawMoney',(x)=>S.withdrawMoney(Object.assign({},base,x))],['introduceCapital',(x)=>S.introduceCapital(Object.assign({},base,x))],['transferMoney',(x)=>S.transferMoney({fromMethod:'cash',toMethod:BK,amount:10,date:x.date})]]){
  n0=mine('ownerWithdrawals').length+mine('ownerCapital').length+mine('accountTransfers').length;
  e=thr(()=>call({date:'garbage'})); ok(e==='validation'&&mine('ownerWithdrawals').length+mine('ownerCapital').length+mine('accountTransfers').length===n0, `2. ${name}: a broken date is refused, not turned into today (got ${e})`);
  const fe=thrErr(()=>call({date:'2099-01-01'})); ok(fe&&fe.code==='validation'&&fe.fields&&fe.fields.date==='err_date_future', `2b. ${name}: a future date gives the future-date message (got ${fe&&JSON.stringify(fe.fields)})`);
  ok(thr(()=>call({}))===null, `2c. ${name}: an empty date still means today`); }

// ---------- rounding ----------
n0=mine('accountTransfers').length; e=thr(()=>S.transferMoney({fromMethod:'cash',toMethod:BK,amount:0.004}));
ok(e==='validation'&&mine('accountTransfers').length===n0, `3. a transfer that rounds to zero (0.004) is refused (got ${e})`);
{ const t=S.transferMoney({fromMethod:'cash',toMethod:BK,amount:10.456}); ok(t.amount===10.46&&decimals(t.amount), `3b. a transfer is saved to the paisa (${t.amount})`); }
ok(thr(()=>S.withdrawMoney({method:'cash',amount:0.004}))==='validation', '3c. a withdrawal that rounds to zero is refused');
ok(thr(()=>S.introduceCapital({method:'cash',amount:0.004}))==='validation', '3d. capital that rounds to zero is refused');
ok(thr(()=>S.withdrawMoney({method:'cash',amount:'abc'}))==='validation', '3e. an amount that is not a number is refused');

// ---------- payment account rules ----------
ok(thr(()=>S.transferMoney({fromMethod:'cash',toMethod:'cash',amount:5}))==='validation', '4. a transfer to the same pocket is refused');
ok(thr(()=>S.transferMoney({fromMethod:'cash',toMethod:'bitcoin',amount:5}))==='validation', '4b. a transfer to an unknown pocket is refused');
ok(thr(()=>S.savePaymentAccount({method:'bank_transfer',name:'city bank'}))==='validation', '4c. the same account name for the same type is refused (any letter case)');
ok(thr(()=>S.savePaymentAccount({method:'cash',name:'Cash box'}))==='validation', '4d. cash cannot be made an account type');
{ const r=S.savePaymentAccount({id:bkash.id,name:'Shop bKash 2',number:'018',active:false}); ok(r.active===false&&r.name==='Shop bKash 2', '5. an account can be retired');
  const r2=S.savePaymentAccount({id:bkash.id,name:'Shop bKash 3',number:'018'}); ok(r2.active===false, `5b. editing a retired account without an "active" value keeps it retired (active = ${r2.active})`);
  const r3=S.savePaymentAccount({id:bkash.id,name:'Shop bKash 3',number:'018',active:true}); ok(r3.active===true, '5c. it can be switched on again on purpose'); }
{ const m=today.slice(0,7);
  n0=mine('paymentAccounts').length; e=thr(()=>S.savePaymentAccount({method:'rocket',name:'Rocket A',openingBalance:100,openingMonth:'garbage'}));
  ok(e==='validation'&&mine('paymentAccounts').length===n0, `6. a broken opening month is refused, not turned into this month (got ${e})`);
  n0=mine('paymentAccounts').length; e=thr(()=>S.savePaymentAccount({method:'rocket',name:'Rocket B',openingBalance:100,openingMonth:'2099-01'}));
  ok(e==='validation'&&mine('paymentAccounts').length===n0, `6b. an opening month in the future is refused (got ${e})`);
  n0=mine('paymentAccounts').length; e=thr(()=>S.savePaymentAccount({method:'rocket',name:'Rocket C',openingBalance:-5}));
  ok(e==='validation'&&mine('paymentAccounts').length===n0, `6c. a negative opening balance is refused (got ${e})`);
  const ob=mine('accountOpening')[0]; ok(ob&&ob.cash[BANK]===10000&&ob.cashFrom[BANK]===m, '6d. an opening balance is stored for the new account from its month'); }

// ---------- another company ----------
{ const db2=D(), ow=db2.users.find(u=>u.phone===OWNER);
  db2.companies.push(Object.assign({},db2.companies[0],{id:'c_b',code:'BETA',nameEn:'Beta Co'}));
  db2.users.push(Object.assign({},ow,{id:'u_b1',phone:'01800000091',companyId:'c_b'}));
  db2.paymentAccounts.push({id:'pa_b1',companyId:'c_b',method:'bank_transfer',name:'Beta bank',number:'',active:true,createdAt:new Date().toISOString()});
  db2.partners=(db2.partners||[]).concat([{id:'pt_b1',companyId:'c_b',name:'Beta partner',nameBn:'',phone:'',share:100,active:true,createdAt:new Date().toISOString()}]);
  mem['dealerApp.db']=JSON.stringify(db2); S.init(); login(OWNER); }
const FOREIGN='bank_transfer:pa_b1';
ok(thr(()=>S.transferMoney({fromMethod:'cash',toMethod:FOREIGN,amount:5}))==='validation', '7. a transfer into another company\'s account is refused');
ok(thr(()=>S.transferMoney({fromMethod:FOREIGN,toMethod:'cash',amount:5}))==='validation', '7b. a transfer out of another company\'s account is refused');
ok(thr(()=>S.withdrawMoney({method:FOREIGN,amount:5}))==='validation', '7c. a withdrawal from another company\'s account is refused');
ok(thr(()=>S.introduceCapital({method:FOREIGN,amount:5}))==='validation', '7d. capital into another company\'s account is refused');
ok(thr(()=>S.savePaymentAccount({id:'pa_b1',name:'Hacked'}))==='not_found', '7e. another company\'s account cannot be edited');
ok(thr(()=>S.savePartner({id:'pt_b1',name:'Hacked',share:50}))==='not_found', '7f. another company\'s partner cannot be edited');

// ---------- partners and profit payout ----------
{ ok(thr(()=>S.savePartner({name:'',share:50}))==='validation', '8. a partner needs a name');
  ok(thr(()=>S.savePartner({name:'X',share:101}))==='validation'&&thr(()=>S.savePartner({name:'X',share:-1}))==='validation'&&thr(()=>S.savePartner({name:'X',share:'abc'}))==='validation', '8b. a share below 0, above 100 or not a number is refused');
  const a=S.savePartner({name:'Partner A',share:60}), b=S.savePartner({name:'Partner B',share:30});
  const month=today.slice(0,7);
  n0=mine('partnerDistributions').length; e=thr(()=>S.distributeProfit({amount:100,method:'cash',month}));
  ok(e==='validation'&&mine('partnerDistributions').length===n0, `8c. shares that do not add up to 100 refuse a payout (got ${e})`);
  const c=S.savePartner({name:'Partner C',share:10});
  const rows=S.distributeProfit({amount:100.01,method:'cash',month});
  ok(rows.length===3&&Math.abs(rows.reduce((n,x)=>n+x.amount,0)-100.01)<1e-9&&rows.every(x=>decimals(x.amount)), `8d. a payout splits by share and adds up exactly (${rows.map(x=>x.amount).join(' + ')})`);
  ok(thr(()=>S.distributeProfit({amount:100,method:'cash',month:'garbage'}))==='validation', '8e. a payout needs a valid month');
  ok(thr(()=>S.distributeProfit({amount:100,method:'cash',month:'2099-01'}))==='validation', '8f. a payout for a month in the future is refused');
  ok(thr(()=>S.distributeProfit({amount:100,method:FOREIGN,month}))==='validation', '8g. a payout from another company\'s account is refused');
  const fe=thrErr(()=>S.distributeProfit({amount:100,method:'cash',month,date:'garbage'})); ok(fe&&fe.code==='validation', `8h. a payout with a broken date is refused (got ${fe&&fe.code})`);
  const fe2=thrErr(()=>S.distributeProfit({amount:100,method:'cash',month,date:'2099-01-01'})); ok(fe2&&fe2.fields&&fe2.fields.date==='err_date_future', '8i. a payout dated in the future gives the future-date message');
  S.savePartner({id:c.id,name:'Partner C',share:10,active:false}); S.savePartner({id:b.id,name:'Partner B',share:40}); }

// ---------- who can do what ----------
for (const [who,ph] of [['operator',OPER],['salesman',SALES],['delivery',DRIVER]]) { login(ph);
  ok(thr(()=>S.transferMoney({fromMethod:'cash',toMethod:BK,amount:5}))==='forbidden'&&thr(()=>S.withdrawMoney({method:'cash',amount:5}))==='forbidden'&&thr(()=>S.introduceCapital({method:'cash',amount:5}))==='forbidden', `9. a ${who} cannot transfer, withdraw or introduce capital`);
  ok(thr(()=>S.savePaymentAccount({method:'bkash',name:'Mine'}))==='forbidden'&&thr(()=>S.savePartner({name:'Mine',share:10}))==='forbidden'&&thr(()=>S.distributeProfit({amount:5,method:'cash',month:today.slice(0,7)}))==='forbidden', `9b. a ${who} cannot add accounts, partners or pay out profit`);
  ok(thr(()=>S.pocketBalances())==='forbidden'&&thr(()=>S.cashBook('cash',today,today))==='forbidden', `9c. a ${who} cannot see pocket balances or the cash book`); }
login(OWNER);

// ---------- screen figures = store figures ----------
{ const m=today.slice(0,7), pb=S.pocketBalances();
  const bal=(k)=>{ const r=Array.isArray(pb)?pb.find(x=>x.method===k||x.key===k||x.id===k):pb[k]; return r==null?null:(typeof r==='number'?r:(r.balance!=null?r.balance:r.amount)); };
  for (const k of ['cash',BANK,BK]) { const cb=S.cashBook(k,m+'-01',today).closing, b=bal(k);
    ok(b!==null&&Math.abs(cb-b)<0.01, `10. cash book closing = pocket balance for ${k.split(':')[0]} (${cb} vs ${b})`); } }

// ---------- retired accounts (owner decision) ----------
{ const d0=S.tenantData(), sm=d0.users.find(u=>u.role==='salesman'), drv=d0.users.find(u=>u.role==='delivery'), P=d0.products[0];
  S.addInitialStock({productId:P.id,qty:200,unitCost:50,price:80,basis:'unit'});
  S.saveCustomer({shopEn:'Retire Shop',phone:'01711000071',salesmanId:sm.id,area:'X',openingDue:900});
  const shop=S.tenantData().customers.find(c=>c.shopEn==='Retire Shop'), sup=S.saveSupplier({nameEn:'Retire Sup',phone:'01711000072',openingDue:500});
  const before=S.collectCustomerDue(shop.id,{amount:10,method:BANK});   // used while the account was live
  const o1=S.createOrder({customerId:shop.id,items:[{productId:P.id,qty:2}]}); assignGo(o1.id,drv.id);
  const st=S.settleDelivery({deliveryManId:drv.id,date:today,orders:[{orderId:o1.id,lines:[{delivered:2}],paid:20,method:BANK}],adjustments:[]});
  S.savePaymentAccount({id:bank.id,name:'City Bank',number:'111',active:false});
  const fe=(fn)=>{ const x=thrErr(fn); return x&&x.code==='validation'&&x.fields&&x.fields.method==='err_account_retired'; };
  const nTo=()=>mine('accountTransfers').length+mine('ownerWithdrawals').length+mine('ownerCapital').length+mine('partnerDistributions').length+mine('payments').length+mine('supplierPayments').length+mine('purchases').length;
  const n1=nTo();
  ok(fe(()=>S.collectCustomerDue(shop.id,{amount:5,method:BANK})), '12. a due cannot be collected into a retired account');
  ok(fe(()=>S.directSell({customerId:shop.id,items:[{productId:P.id,qty:1,price:80}],paid:80,method:BANK})), '12b. a direct sale cannot be paid into a retired account');
  ok(fe(()=>S.createPurchase({supplierId:sup.id,invoiceNo:'RT-1',items:[{productId:P.id,qty:1,unitCost:10}],paid:10,method:BANK})), '12c. a purchase cannot be paid from a retired account');
  ok(fe(()=>S.paySupplier({supplierId:sup.id,amount:10,method:BANK})), '12d. a supplier cannot be paid from a retired account');
  ok(fe(()=>S.withdrawMoney({method:BANK,amount:5})), '12e. an owner withdrawal from a retired account is refused');
  ok(fe(()=>S.introduceCapital({method:BANK,amount:5})), '12f. capital into a retired account is refused');
  ok(fe(()=>S.distributeProfit({amount:100,method:BANK,month:today.slice(0,7)}))||thr(()=>S.distributeProfit({amount:100,method:BANK,month:today.slice(0,7)}))==='validation', '12g. a profit payout from a retired account is refused');
  { const x=thrErr(()=>S.transferMoney({fromMethod:'cash',toMethod:BANK,amount:5})); ok(x&&x.code==='validation'&&x.fields.toMethod==='err_account_retired', '12h. a transfer INTO a retired account is refused'); }
  ok(thr(()=>S.transferMoney({fromMethod:BANK,toMethod:'cash',amount:5}))===null, '12i. money can still be moved OUT of a retired account');
  ok(mine('payments').some(x=>x.id===before.id)&&S.customerLedger(shop.id).rows.some(r=>r.id===before.id), '12j. old payments into the account stay in the records and the ledger');
  ok(nTo()===n1+1, '12k. none of the refused entries was saved');
  { const o2=S.createOrder({customerId:shop.id,items:[{productId:P.id,qty:1}]}); assignGo(o2.id,drv.id);
    ok(fe(()=>S.settleDelivery({deliveryManId:drv.id,date:today,orders:[{orderId:o2.id,lines:[{delivered:1}],paid:10,method:BANK}],adjustments:[]})), '12l. a NEW settlement cannot take money into a retired account');
    ok(thr(()=>S.updateSettlement(st.id,{orders:[{orderId:o1.id,lines:[{delivered:2}],paid:25,method:BANK}],adjustments:[]}))===null, '12m. editing an OLD settlement that already used that account still works');
    ok(thr(()=>S.collectCustomerDue(shop.id,{amount:5,method:'cash'}))===null, '12n. cash and live accounts are not affected'); }
  S.savePaymentAccount({id:bank.id,name:'City Bank',number:'111',active:true});
  ok(thr(()=>S.collectCustomerDue(shop.id,{amount:5,method:BANK}))===null, '12o. switching the account on again makes it usable'); }

// ---------- closed month ----------
{ const m=today.slice(0,7); let closed=false; try{ forceClose(m); closed=true; }catch(x){ console.log('close error:',x.code||x.message); }
  if(closed){ const month=m;
    ok(thr(()=>S.transferMoney({fromMethod:'cash',toMethod:BK,amount:5}))==='account_closed', '11. a transfer in a closed month is refused');
    ok(thr(()=>S.withdrawMoney({method:'cash',amount:5}))==='account_closed', '11b. a withdrawal in a closed month is refused');
    ok(thr(()=>S.introduceCapital({method:'cash',amount:5}))==='account_closed', '11c. capital in a closed month is refused');
    ok(thr(()=>S.distributeProfit({amount:100,method:'cash',month}))==='account_closed', '11d. a profit payout in a closed month is refused');
    n0=mine('paymentAccounts').length; e=thr(()=>S.savePaymentAccount({method:'nagad',name:'Late Nagad',openingBalance:500,openingMonth:m}));
    ok(e==='account_closed'&&mine('paymentAccounts').length===n0, `11e. a new account cannot start with money in a closed month (got ${e})`);
    ok(thr(()=>S.savePaymentAccount({method:'nagad',name:'Empty Nagad'}))===null, '11f. a new account with no money can still be added in a closed month');
  } else ok(false,'11. could not close the month to test'); }

console.log(`\n${pass} passed, ${fail} failed`);
