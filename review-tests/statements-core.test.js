/* Review 11: Accounts (opening balances, monthly statement, close month, utility bills, fixed assets, depreciation, Income Statement / Balance Sheet, backup of accounts data). Run from the project root. */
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
const OWNER='01800000001', OPER='01800000002', SALES='01800000003', DRIVER='01800000004', SUPER='01700000000';
login(OWNER);
const today=S.localDate(), D=()=>JSON.parse(mem['dealerApp.db']);
const cid=D().companies[0].id, mine=(t)=>(D()[t]||[]).filter(x=>x.companyId===cid);
const cents=(n)=>Math.abs(n*100-Math.round(n*100))<1e-9;
const monthOf=(off)=>{ const d=new Date(); d.setDate(1); d.setMonth(d.getMonth()+off); return d.getFullYear()+'-'+String(d.getMonth()+1).padStart(2,'0'); };
const M=today.slice(0,7), LAST=monthOf(-1), LAST2=monthOf(-2), NEXT=monthOf(1), FUT='2099-01-01';
const r2=(n)=>Math.round(n*100)/100;
let e, fe, n0;

// ---------- 0. set up: opening balance in LAST2, then close LAST2 ----------
S.accountOpeningSave({month:LAST2,cash:{cash:5000}});
const bkash=S.savePaymentAccount({method:'bkash',name:'Shop bKash',number:'017'}); const BK='bkash:'+bkash.id;
const old=S.savePaymentAccount({method:'rocket',name:'Old rocket',number:'018'}); const OLD='rocket:'+old.id;
S.savePaymentAccount({id:old.id,method:'rocket',name:'Old rocket',number:'018',active:false});
S.closeAccountsMonth(LAST2);
ok(mine('accountClosures').some(x=>x.month===LAST2), '0. set-up: LAST2 is closed');
// a second company with its own bank account (for "another company" checks)
{ const db2=D(), ow=db2.users.find(u=>u.phone===OWNER);
  db2.companies.push(Object.assign({},db2.companies[0],{id:'c_b',code:'BETA',nameEn:'Beta Co'}));
  db2.users.push(Object.assign({},ow,{id:'u_b1',phone:'01800000091',companyId:'c_b'}));
  db2.paymentAccounts.push({id:'pa_b1',companyId:'c_b',method:'bank_transfer',name:'Beta bank',number:'',active:true,createdAt:new Date().toISOString()});
  db2.accountReports.push({id:'acr_b1',companyId:'c_b',month:LAST,processCount:1,income:{netProfit:123},balance:{},company:{}});
  mem['dealerApp.db']=JSON.stringify(db2); S.init(); login(OWNER); }
const FOREIGN='bank_transfer:pa_b1';

// ---------- 1. empty input ----------
const bill0=S.saveUtilityCost({name:'Seed bill',month:M,amount:10,status:'unpaid'});
for (const [name,fn] of [['saveUtilityTemplate',()=>S.saveUtilityTemplate()],['saveUtilityCost',()=>S.saveUtilityCost()],['saveFixedAsset',()=>S.saveFixedAsset()],['saveDepreciationEntry',()=>S.saveDepreciationEntry()],['payUtilityBill',()=>S.payUtilityBill(bill0.id)],['accountOpeningSave',()=>S.accountOpeningSave()],['closeAccountsMonth',()=>S.closeAccountsMonth()]])
  ok(thr(fn)==='validation', `1. ${name}() with nothing gives a normal validation error, not a crash (got ${thr(fn)})`);

// ---------- 2. opening balances ----------
fe=thrErr(()=>S.accountOpeningSave({month:NEXT,cash:{cash:5000}})); ok(fe&&fe.code==='validation'&&fe.fields&&fe.fields.month==='err_month_future', `2. an opening month in the future is refused (got ${fe&&(fe.code+JSON.stringify(fe.fields))})`);
fe=thrErr(()=>S.accountOpeningSave({month:'garbage',cash:{}})); ok(fe&&fe.code==='validation', '2b. a broken opening month is refused');
n0=JSON.stringify(mine('accountOpening')); fe=thrErr(()=>S.accountOpeningSave({month:LAST2,cash:{cash:5000,[BK]:-50}})); ok(fe&&fe.code==='validation'&&JSON.stringify(mine('accountOpening'))===n0, `2c. a negative opening balance is refused, nothing saved (got ${fe&&fe.code})`);
e=thr(()=>S.accountOpeningSave({month:LAST2,cash:{cash:'abc'}})); ok(e==='validation', '2d. an opening balance that is not a number is refused');
n0=JSON.stringify(mine('accountOpening')); e=thr(()=>S.accountOpeningSave({month:LAST2,cash:{cash:5000,[BK]:300}}));
ok(e==='account_closed'&&JSON.stringify(mine('accountOpening'))===n0, `2e. a NEW opening line cannot be added in a closed month (got ${e}, bKash opening = ${(mine('accountOpening')[0].cash||{})[BK]})`);
e=thr(()=>S.accountOpeningSave({month:LAST2,cash:{cash:6000}})); ok(e&&mine('accountOpening')[0].cash.cash===5000, `2f. changing an opening amount in a closed month is refused (got ${e})`);
e=thr(()=>S.accountOpeningSave({month:LAST2,cash:{cash:5000}})); ok(e===null, `2g. saving the SAME opening again is fine, even in a closed month (got ${e})`);
for (const [name,p] of [['operator',OPER],['salesman',SALES],['delivery',DRIVER]]) { login(p);
  ok(thr(()=>S.accountOpeningSave({month:LAST2,cash:{cash:1}}))==='forbidden'&&thr(()=>S.accountOpeningGet())==='forbidden', `2h. ${name}: opening balances are owner only`); }
login(OWNER);

// ---------- 3. closing a month ----------
n0=mine('accountClosures').length; e=thr(()=>S.closeAccountsMonth('2099-01')); ok(e==='validation'&&mine('accountClosures').length===n0, `3. a month that has not started cannot be closed (got ${e})`);
e=thr(()=>S.closeAccountsMonth(LAST2)); ok(e==='validation', '3b. a month cannot be closed twice');
fe=thrErr(()=>S.closeAccountsMonth(M)); ok(fe&&fe.fields&&fe.fields.month==='err_close_not_ended', `3d. the current month cannot be closed before it has ended (got ${fe&&JSON.stringify(fe.fields)})`);
for (const [name,p] of [['operator',OPER],['salesman',SALES],['delivery',DRIVER]]) { login(p); ok(thr(()=>S.closeAccountsMonth(M))==='forbidden', `3c. ${name}: cannot close a month`); } login(OWNER);

// ---------- 4. recurring bill templates ----------
fe=thrErr(()=>S.saveUtilityTemplate({name:'T-old',amount:5,method:OLD,type:'fixed',startMonth:M})); ok(fe&&fe.code==='validation'&&fe.fields&&fe.fields.method==='err_account_retired', `4. a switched-off account is refused for a bill template (got ${fe&&(fe.code+JSON.stringify(fe.fields))})`);
fe=thrErr(()=>S.saveUtilityTemplate({name:'T-foreign',amount:5,method:FOREIGN,type:'fixed',startMonth:M})); ok(fe&&fe.code==='validation'&&fe.fields&&fe.fields.method, `4b. another company's account is refused for a bill template (got ${fe&&(fe.code+JSON.stringify(fe.fields))})`);
n0=mine('utilityTemplates').length; e=thr(()=>S.saveUtilityTemplate({name:'T-bad',amount:5,method:'cash',type:'fixed',startMonth:'garbage'})); ok(e==='validation'&&mine('utilityTemplates').length===n0, `4c. a broken start month is refused, not turned into this month (got ${e})`);
{ const t=S.saveUtilityTemplate({name:'Elec fixed',amount:100.456,method:'cash',type:'fixed',startMonth:M}); ok(t.amount===100.46&&cents(t.amount), `4d. a template amount is saved to the paisa (${t.amount})`); }
e=thr(()=>S.saveUtilityTemplate({name:'T-tiny',amount:0.004,method:'cash',type:'fixed',startMonth:M})); ok(e==='validation', `4e. a fixed amount that rounds to zero is refused (got ${e})`);
{ const t=S.saveUtilityTemplate({name:'Meter',amount:0,method:'cash',type:'monthly',startMonth:M}); ok(t&&t.id, '4f. a "monthly" head with default 0 is still allowed (unchanged rule)'); }
ok(thr(()=>S.saveUtilityTemplate({name:'T-ok',amount:5,method:'cash',type:'fixed'}))===null, '4g. an empty start month still means this month');
{ const t=mine('utilityTemplates').find(x=>x.name==='Elec fixed'); mem['dealerApp.db']=mem['dealerApp.db']; const db2=D(); db2.utilityTemplates.find(x=>x.id===t.id).method=OLD; mem['dealerApp.db']=JSON.stringify(db2); S.init(); login(OWNER);
  ok(thr(()=>S.saveUtilityTemplate({id:t.id,name:'Elec fixed 2',amount:100.46,method:OLD,type:'fixed',startMonth:M}))===null, '4h. an OLD template that already uses a switched-off account can still be renamed (old data tolerated)');
  S.saveUtilityTemplate({id:t.id,name:'Elec fixed',amount:100.46,method:'cash',type:'fixed',startMonth:M}); }

// ---------- 5. bills ----------
n0=mine('utilityCosts').length;
{ const b=S.saveUtilityCost({name:'Water',month:M,amount:10.456,method:'cash',status:'paid',date:today}); ok(b.amount===10.46&&cents(b.amount), `5. a bill amount is saved to the paisa (${b.amount})`); }
e=thr(()=>S.saveUtilityCost({name:'Tiny',month:M,amount:0.004,method:'cash',status:'paid'})); ok(e==='validation', `5b. a bill that rounds to zero is refused (got ${e})`);
fe=thrErr(()=>S.saveUtilityCost({name:'Fut',month:M,date:FUT,amount:5,method:'cash',status:'paid'})); ok(fe&&fe.code==='validation'&&fe.fields&&fe.fields.date==='err_date_future', `5c. a bill dated in the future is refused (got ${fe&&(fe.code+JSON.stringify(fe.fields))})`);
n0=mine('utilityCosts').length; fe=thrErr(()=>S.saveUtilityCost({name:'Broken',month:M,date:'garbage',amount:5,method:'cash',status:'paid'})); ok(fe&&fe.code==='validation'&&mine('utilityCosts').length===n0, `5d. a broken bill date is refused, not turned into the 1st (got ${fe&&fe.code})`);
ok(thr(()=>S.saveUtilityCost({name:'Rent ahead',month:NEXT,amount:5,status:'unpaid'}))===null, '5e. a bill for NEXT month can be booked ahead (owner decision)');
fe=thrErr(()=>S.saveUtilityCost({name:'FutM',month:monthOf(2),amount:5,status:'unpaid'})); ok(fe&&fe.code==='validation'&&fe.fields&&fe.fields.month==='err_month_too_far', `5e2. but not two months ahead (got ${fe&&(fe.code+JSON.stringify(fe.fields))})`);
n0=mine('utilityCosts').length; e=thr(()=>S.saveUtilityCost({name:'Back',month:M,date:LAST2+'-15',amount:20,method:'cash',status:'paid'})); ok(e==='account_closed'&&mine('utilityCosts').length===n0, `5f. a bill PAID on a day in a closed month is refused (got ${e})`);
fe=thrErr(()=>S.saveUtilityCost({name:'Ret',month:M,amount:5,method:OLD,status:'paid'})); ok(fe&&fe.code==='validation'&&fe.fields&&fe.fields.method==='err_account_retired', `5g. a switched-off account is refused for a paid bill (got ${fe&&(fe.code+JSON.stringify(fe.fields))})`);
fe=thrErr(()=>S.saveUtilityCost({name:'For',month:M,amount:5,method:FOREIGN,status:'paid'})); ok(fe&&fe.code==='validation'&&fe.fields&&fe.fields.method, `5h. another company's account is refused for a paid bill (got ${fe&&(fe.code+JSON.stringify(fe.fields))})`);
e=thr(()=>S.saveUtilityCost({name:'Unpaid ok',month:M,amount:5,status:'unpaid'})); ok(e===null, '5i. an unpaid bill needs no account');
e=thr(()=>S.saveUtilityCost({name:'Closed month',month:LAST2,amount:5,status:'unpaid'})); ok(e==='account_closed', `5j. a bill for a closed month is refused with the closed-month message (got ${e})`);
// pay later
const unpaid=S.saveUtilityCost({name:'Rent later',month:M,amount:50,status:'unpaid'});
fe=thrErr(()=>S.payUtilityBill(unpaid.id,{method:'cash',date:'garbage'})); ok(fe&&fe.code==='validation'&&fe.fields&&fe.fields.date&&mine('utilityCosts').find(x=>x.id===unpaid.id).status==='unpaid', `5k. paying on a broken date is refused, not turned into today (got ${fe&&(fe.code+JSON.stringify(fe.fields))})`);
fe=thrErr(()=>S.payUtilityBill(unpaid.id,{method:'cash',date:FUT})); ok(fe&&fe.code==='validation'&&fe.fields&&fe.fields.date==='err_date_future', `5l. paying on a future day gives the future-date message on the date (got ${fe&&(fe.code+JSON.stringify(fe.fields))})`);
fe=thrErr(()=>S.payUtilityBill(unpaid.id,{method:OLD})); ok(fe&&fe.code==='validation'&&fe.fields&&fe.fields.method==='err_account_retired', `5m. paying from a switched-off account is refused (got ${fe&&(fe.code+JSON.stringify(fe.fields))})`);
fe=thrErr(()=>S.payUtilityBill(unpaid.id,{method:FOREIGN})); ok(fe&&fe.code==='validation'&&fe.fields&&fe.fields.method, `5n. paying from another company's account is refused (got ${fe&&(fe.code+JSON.stringify(fe.fields))})`);
e=thr(()=>S.payUtilityBill(unpaid.id,{method:'cash',date:LAST2+'-10'})); ok(e==='account_closed'&&mine('utilityCosts').find(x=>x.id===unpaid.id).status==='unpaid', `5o. paying on a day in a closed month is refused (got ${e})`);
ok(thr(()=>S.payUtilityBill(unpaid.id,{method:BK,date:today}))===null&&mine('utilityCosts').find(x=>x.id===unpaid.id).status==='paid', '5p. a good payment works (live bKash account)');
ok(thr(()=>S.payUtilityBill(unpaid.id,{method:'cash',date:today}))==='validation', '5q. a bill that is already paid cannot be paid twice');
ok(thr(()=>S.payUtilityBill('no_such_bill',{method:'cash'}))==='not_found', '5r. an unknown bill is not found');

// ---------- 6. fixed assets ----------
fe=thrErr(()=>S.saveFixedAsset({name:'Fut',purchaseCost:100,purchaseDate:FUT,rateMode:'amount',monthlyAmount:1,payMode:'opening'})); ok(fe&&fe.code==='validation'&&fe.fields&&fe.fields.purchaseDate==='err_date_future', `6. an asset bought on a future day is refused (got ${fe&&(fe.code+JSON.stringify(fe.fields))})`);
n0=mine('fixedAssets').length; e=thr(()=>S.saveFixedAsset({name:'Tiny',purchaseCost:0.004,purchaseDate:today,rateMode:'amount',monthlyAmount:1,payMode:'opening'})); ok(e==='validation'&&mine('fixedAssets').length===n0, `6b. a cost that rounds to zero is refused (got ${e})`);
{ const a=S.saveFixedAsset({name:'Printer',purchaseCost:1234.567,purchaseDate:today,rateMode:'amount',monthlyAmount:10.456,payMode:'opening'}); ok(a.purchaseCost===1234.57&&a.monthlyAmount===10.46&&cents(a.purchaseCost)&&cents(a.monthlyAmount), `6c. cost and monthly amount are saved to the paisa (${a.purchaseCost} / ${a.monthlyAmount})`); }
fe=thrErr(()=>S.saveFixedAsset({name:'Ret',purchaseCost:100,purchaseDate:today,rateMode:'amount',monthlyAmount:1,payMode:'account',payMethod:OLD})); ok(fe&&fe.code==='validation'&&fe.fields&&fe.fields.payMethod==='err_account_retired', `6d. buying from a switched-off account is refused (got ${fe&&(fe.code+JSON.stringify(fe.fields))})`);
fe=thrErr(()=>S.saveFixedAsset({name:'For',purchaseCost:100,purchaseDate:today,rateMode:'amount',monthlyAmount:1,payMode:'account',payMethod:FOREIGN})); ok(fe&&fe.code==='validation'&&fe.fields&&fe.fields.payMethod, `6e. buying from another company's account is refused (got ${fe&&(fe.code+JSON.stringify(fe.fields))})`);
e=thr(()=>S.saveFixedAsset({name:'Old',purchaseCost:100,purchaseDate:LAST2+'-15',rateMode:'amount',monthlyAmount:1,payMode:'account',payMethod:'cash'})); ok(e==='account_closed', `6f. an asset bought in a closed month is refused (got ${e})`);
ok(thr(()=>S.saveFixedAsset({name:'Owner-paid',purchaseCost:100,purchaseDate:today,rateMode:'percent',ratePercent:10,payMode:'owner'}))===null, '6g. an asset put in by the owner is fine');
fe=thrErr(()=>S.saveFixedAsset({name:'BadRate',purchaseCost:100,purchaseDate:today,rateMode:'percent',ratePercent:150,payMode:'opening'})); ok(fe&&fe.code==='validation', '6h. a rate above 100% is refused');

// ---------- 7. depreciation ----------
const fridge=S.saveFixedAsset({name:'Fridge',purchaseCost:1000,purchaseDate:today,rateMode:'amount',monthlyAmount:100,payMode:'opening'});
fe=thrErr(()=>S.saveDepreciationEntry({assetId:fridge.id,month:M,amount:1500})); ok(fe&&fe.code==='validation'&&fe.fields&&fe.fields.amount, `7. depreciation above the asset's cost is refused (got ${fe&&(fe.code+JSON.stringify(fe.fields))})`);
fe=thrErr(()=>S.saveDepreciationEntry({assetId:fridge.id,month:monthOf(2),amount:10})); ok(fe&&fe.code==='validation'&&fe.fields&&fe.fields.month==='err_month_too_far', `7b. depreciation two months ahead is refused (got ${fe&&(fe.code+JSON.stringify(fe.fields))})`);
fe=thrErr(()=>S.saveDepreciationEntry({assetId:fridge.id,month:LAST,amount:10})); ok(fe&&fe.code==='validation'&&fe.fields&&fe.fields.month, `7c. depreciation for a month before the asset was bought is refused (got ${fe&&(fe.code+JSON.stringify(fe.fields))})`);
{ const x=S.saveDepreciationEntry({assetId:fridge.id,month:M,amount:12.345}); ok(x.amount===12.35&&cents(x.amount), `7d. a depreciation amount is saved to the paisa (${x.amount})`);
  e=thr(()=>S.saveDepreciationEntry({id:x.id,assetId:fridge.id,month:M,amount:1500})); ok(e==='validation'&&mine('depreciationEntries').find(y=>y.id===x.id).amount===12.35, `7e. editing an entry above the cost is refused too (got ${e})`);
  ok(thr(()=>S.saveDepreciationEntry({id:x.id,assetId:fridge.id,month:M,amount:1000}))===null, '7f. editing an entry up to exactly the remaining cost is fine (the entry itself is not counted twice)'); }
e=thr(()=>S.saveDepreciationEntry({assetId:'nope',month:M,amount:1})); ok(e==='validation', '7g. an unknown asset is refused');
e=thr(()=>S.saveFixedAsset({id:fridge.id,name:'Fridge',purchaseCost:500,purchaseDate:today,rateMode:'amount',monthlyAmount:100,payMode:'opening'})); ok(e==='validation'&&mine('fixedAssets').find(x=>x.id===fridge.id).purchaseCost===1000, `7h. an asset's cost cannot be edited below the depreciation already booked (got ${e})`);
{ const r=S.processAccountReports(M); ok(r.balance.fixedNet>=0, `7i. net asset value never goes below zero (fixedNet = ${r.balance.fixedNet})`); }

// ---------- 8. opening a month (auto-generation) ----------
const nb0=mine('utilityCosts').length, nd0=mine('depreciationEntries').length; S.accountMonth(NEXT);
ok(mine('utilityCosts').length===nb0&&mine('depreciationEntries').length===nd0, `8. just LOOKING at a month that has not started creates no bills and no depreciation (bills ${mine('utilityCosts').filter(x=>x.month===NEXT).length}, depreciation ${mine('depreciationEntries').filter(x=>x.month===NEXT).length})`);
{ const pa=S.saveFixedAsset({name:'Oddrate',purchaseCost:1234.56,purchaseDate:today,rateMode:'percent',ratePercent:7,payMode:'opening'}); S.accountMonth(M);
  const g=mine('depreciationEntries').find(x=>x.assetId===pa.id&&x.month===M); ok(g&&g.amount===86.42&&cents(g.amount), `8b. automatic depreciation is saved to the paisa (${g&&g.amount})`); }
{ const before=mine('utilityCosts').length+mine('depreciationEntries').length; S.accountMonth(M); ok(mine('utilityCosts').length+mine('depreciationEntries').length===before, '8c. opening the same month twice creates nothing new'); }
ok(mine('utilityCosts').filter(x=>x.month===M&&x.templateId&&x.name==='Elec fixed').length===1, '8d. a fixed bill is generated once per month');
e=thr(()=>S.accountMonth(LAST2)); ok(e===null, '8e. viewing a closed month is fine and changes nothing');
for (const [name,p] of [['operator',OPER],['salesman',SALES],['delivery',DRIVER]]) { login(p);
  ok(['accountMonth','accountingMonth'].every(f=>thr(()=>S[f](M))==='forbidden')&&thr(()=>S.saveUtilityTemplate({name:'x',amount:1,method:'cash'}))==='forbidden'&&thr(()=>S.saveUtilityCost({name:'x',month:M,amount:1,method:'cash'}))==='forbidden'&&thr(()=>S.saveFixedAsset({name:'x'}))==='forbidden'&&thr(()=>S.saveDepreciationEntry({}))==='forbidden'&&thr(()=>S.payUtilityBill(unpaid.id,{method:'cash'}))==='forbidden', `8f. ${name}: bills, assets and depreciation are refused in the store`);
  ok(['monthlyAccountStatement','accountReport','accountReportStatus','processAccountReports','accountOpeningGet'].every(f=>thr(()=>S[f](M))==='forbidden'), `8g. ${name}: statements, reports and processing are owner only`); }
login(OWNER);

// ---------- 9. monthly statement agrees with the cash book ----------
{ const emp=S.saveEmployee({name:'Karim',phone:'01711000001',designation:'Helper',baseSalary:1000,paymentMethod:'cash',joiningDate:'2026-01-01'});
  S.recordSalaryPayout({employeeId:emp.id,month:LAST,date:today,method:'cash'});                     // salary for LAST, paid today
  S.saveUtilityCost({name:'Gas LAST',month:LAST,date:today,amount:200,method:'cash',status:'paid'});   // bill for LAST, paid today
  S.recordSalaryAdvance({employeeId:emp.id,amount:30,method:BK,date:today});
  S.introduceCapital({method:'cash',amount:700,date:today}); S.withdrawMoney({method:'cash',amount:40,date:today}); S.transferMoney({fromMethod:'cash',toMethod:BK,amount:25,date:today});
  S.saveFixedAsset({name:'Fan',purchaseCost:300,purchaseDate:today,rateMode:'amount',monthlyAmount:5,payMode:'account',payMethod:BK});
  let allSame=true, msg='';
  for (const X of [LAST,M]) { const st=S.monthlyAccountStatement(X);
    for (const p of st.paymentBalances) { const cb=S.cashBook(p.method,X+'-01',X+'-31'); const moved=r2(cb.rows.filter(r=>r.type!=='Brought forward'&&r.type!=='Opening balance').reduce((n,r)=>n+r.in-r.out,0));
      if (Math.abs(moved-r2(p.net))>0.005) { allSame=false; msg+=` [${X} ${p.method}: statement ${r2(p.net)} vs cash book ${moved}]`; } } }
  ok(allSame, '9. the monthly statement\'s money movement per account equals the cash book (salary and bills count on the day they were PAID)'+msg);
  const stLast=S.monthlyAccountStatement(LAST), cashLast=stLast.paymentBalances.find(x=>x.method==='cash');
  ok(cashLast&&cashLast.salaryOut===0&&cashLast.utilityOut===0, `9b. salary and a bill paid today for LAST month do not reduce LAST month's cash (salaryOut ${cashLast&&cashLast.salaryOut}, utilityOut ${cashLast&&cashLast.utilityOut})`);
  const stM=S.monthlyAccountStatement(M), cashM=stM.paymentBalances.find(x=>x.method==='cash');
  ok(cashM&&cashM.salaryOut===1000&&cashM.utilityOut>=200, `9c. they reduce THIS month's cash (salaryOut ${cashM&&cashM.salaryOut}, utilityOut ${cashM&&cashM.utilityOut})`);
  ok(stLast.salaries===1000&&stLast.utilities>=200, `9d. the EXPENSE still belongs to LAST month (salaries ${stLast.salaries}, utilities ${stLast.utilities})`); }

// ---------- 10. Income Statement / Balance Sheet ----------
{ for (const X of [LAST,M]) { const rep=S.processAccountReports(X), s=S.accountReport(X);
    ok(rep.balance.balanced===true&&Math.abs(rep.balance.check)<0.005, `10. ${X}: the Balance Sheet balances (check = ${rep.balance.check})`);
    const i=s.income, np=r2(i.netSales-i.cogs-i.wastage-i.salaries-i.utilities-i.depreciation-i.badDebts);
    ok(Math.abs(np-i.netProfit)<0.011, `10b. ${X}: net profit = sales - cost - wastage - salaries - bills - depreciation - bad debts (${i.netProfit} vs ${np})`);
    ok(Math.abs(s.balance.totalAssets-s.balance.totalLiabilitiesEquity)<0.011, `10c. ${X}: assets = liabilities + equity`); }
  const stM=S.monthlyAccountStatement(M), repM=S.accountReport(M); ok(Math.abs(stM.netProfit-repM.income.netProfit)<0.005&&stM.utilities===repM.income.utilities&&stM.salaries===repM.income.salaries, '10d. the monthly statement and the processed Income Statement show the same profit, bills and salaries');
  const pk=S.pocketBalances(), bs=S.accountReport(M).balance.cash; ok(pk.every(p=>{ const b=bs.find(x=>x.method===p.method); return b&&Math.abs(b.balance-p.balance)<0.005; }), '10e. pocket balances equal the Balance Sheet cash lines');
  const old=mine('accountReports').find(x=>x.month===M).processCount; S.processAccountReports(M); ok(mine('accountReports').find(x=>x.month===M).processCount===old+1&&mine('accountReports').filter(x=>x.month===M).length===1, '10f. reprocessing keeps one report per month and counts the runs');
  e=thr(()=>S.processAccountReports(NEXT)); ok(e==='validation', '10g. a month that has not started cannot be processed');
  e=thr(()=>S.processAccountReports(LAST2)); ok(e==='reprocess_locked', `10h. an owner cannot (re)process a month after the end of the following month (got ${e})`);
  ok(S.accountReport(LAST)&&S.accountReport(LAST).income.netProfit!==123, '10i. another company\'s report for the same month is never returned'); }

// ---------- 11. other company / Super Admin ----------
{ login(SUPER); const a=thr(()=>S.adminReprocessAccounts(cid,M)), b=thr(()=>S.adminReprocessAccounts('nope',M)), c=thr(()=>S.adminReprocessAccounts(cid,NEXT)); ok(a===null&&(b==='not_found'||b==='validation')&&c==='validation', `11. Super Admin can reprocess any company, but not an unknown company or a month that has not started (got ${a} / ${b} / ${c})`);
  ok(thr(()=>S.adminAccountReports(cid))===null, '11b. Super Admin can list a company\'s reports'); login(OWNER);
  ok(thr(()=>S.adminReprocessAccounts(cid,M))==='forbidden'&&thr(()=>S.adminAccountReports(cid))==='forbidden', '11c. an owner cannot use the Super Admin reprocess'); }

// ---------- 12. backup and restore of accounts data ----------
{ login(SUPER); const payload=S.exportCompany(cid);
  ok(Array.isArray(payload.accountOpening)&&payload.accountOpening.length===1, `12. the backup includes the opening balances (${payload.accountOpening&&payload.accountOpening.length})`);
  ok(Array.isArray(payload.accountReports)&&payload.accountReports.length>0, `12b. the backup includes the processed reports (${payload.accountReports&&payload.accountReports.length})`);
  const bad=(patch)=>{ const p=JSON.parse(JSON.stringify(payload)); try{ patch(p); }catch(x){ return 'no_such_list'; } return thr(()=>S.previewBackup(p)); };
  ok(bad(p=>{ p.utilityCosts[0].amount='abc'; })==='import_invalid', '12c. a bill with a non-number amount is refused on restore');
  ok(bad(p=>{ p.utilityCosts[0].month='garbage'; })==='import_invalid', '12d. a bill with a broken month is refused on restore');
  ok(bad(p=>{ p.fixedAssets[0].purchaseCost='x'; })==='import_invalid', '12e. an asset with a non-number cost is refused on restore');
  ok(bad(p=>{ p.fixedAssets[0].purchaseDate='garbage'; })==='import_invalid', '12f. an asset with a broken date is refused on restore');
  ok(bad(p=>{ p.depreciationEntries[0].assetId='no_such_asset'; })==='import_invalid', '12g. depreciation for an unknown asset is refused on restore');
  ok(bad(p=>{ p.depreciationEntries[0].amount=-5; })==='import_invalid', '12h. a negative depreciation amount is refused on restore');
  ok(bad(p=>{ p.utilityTemplates[0].amount='abc'; })==='import_invalid', '12i. a template with a non-number amount is refused on restore');
  ok(bad(p=>{ p.accountClosures[0].month='garbage'; })==='import_invalid', '12j. a closure with a broken month is refused on restore');
  ok(bad(p=>{ p.accountOpening[0].cash.cash='abc'; })==='import_invalid', '12k. an opening balance that is not a number is refused on restore');
  ok(bad(p=>{ p.accountOpening[0].month='garbage'; })==='import_invalid', '12l. an opening balance with a broken month is refused on restore');
  ok(bad(p=>{ p.accountReports[0].month='garbage'; })==='import_invalid', '12m. a report with a broken month is refused on restore');
  ok(bad(p=>{})===null, '12n. the untouched backup is accepted');
  const before=S.exportCompany(cid), cashBefore=JSON.stringify(before.journal.length);
  S.deleteCompany(cid); S.importCompany(payload);
  const after=D(); const ob=(after.accountOpening||[]).filter(x=>x.companyId===cid), rp=(after.accountReports||[]).filter(x=>x.companyId===cid);
  ok(ob.length===1&&ob[0].cash.cash===5000, `12o. after delete + restore the opening balance is back (${JSON.stringify(ob[0]&&ob[0].cash)})`);
  ok(rp.length===(payload.accountReports||[]).length&&rp.length>0, `12p. after restore the processed reports are back (${rp.length} of ${(payload.accountReports||[]).length})`);
  login(OWNER); const cashNow=S.pocketBalances().find(p=>p.method==='cash'); const cashWas=(payload.journal||[]); 
  const lastRep=S.accountReport(M); ok(lastRep&&Math.abs(lastRep.balance.cash.find(x=>x.method==='cash').balance-cashNow.balance)<0.005, `12q. after restore the cash balance still equals the processed Balance Sheet (${cashNow.balance} vs ${lastRep&&lastRep.balance.cash.find(x=>x.method==='cash').balance})`);
  ok(S.journalTrialBalance(M).balanced!==false, '12r. the restored ledger is balanced');
  // an OLD backup (made before these tables existed) must not wipe what the company already has
  login(SUPER); const old=JSON.parse(JSON.stringify(payload)); delete old.accountOpening; delete old.accountReports; S.importCompany(old);
  ok(D().accountOpening.filter(x=>x.companyId===cid).length===1&&D().accountReports.filter(x=>x.companyId===cid).length===rp.length, '12s. restoring an OLD backup (no opening / report lists) keeps the opening balance and reports already there'); }

// ---------- 13. months are closed in order ----------
{ login(OWNER); const db2=D(); db2.utilityTemplates.forEach(x=>{ x.active=false; }); db2.accountClosures=db2.accountClosures.filter(x=>x.companyId!==cid); mem['dealerApp.db']=JSON.stringify(db2); S.init(); login(OWNER); S.accountOpeningSave({month:monthOf(-4),cash:{cash:5000}});
  fe=thrErr(()=>S.closeAccountsMonth(monthOf(-3))); ok(fe&&fe.fields&&fe.fields.month==='err_close_previous', `13. a month cannot be closed while the month before it is open (got ${fe&&JSON.stringify(fe.fields)})`);
  ok(thr(()=>S.closeAccountsMonth(monthOf(-4)))===null, '13b. the first month (the opening month) can be closed');
  ok(thr(()=>S.closeAccountsMonth(monthOf(-3)))===null, '13c. then the next month can be closed');
  fe=thrErr(()=>S.closeAccountsMonth(monthOf(-1))); ok(fe&&fe.fields&&fe.fields.month==='err_close_previous', '13d. skipping a month is refused'); }

console.log(`\n${pass} passed, ${fail} failed`); process.exit(fail?1:0);
