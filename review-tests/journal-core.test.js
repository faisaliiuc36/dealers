/* Review 13: Journal (the ledger), plus the new Voucher entry and Account heads. Run from the project root. */
const fs=require('fs'), vm=require('vm');
const mem={}; const ls={getItem:k=>k in mem?mem[k]:null,setItem:(k,v)=>{mem[k]=String(v)},removeItem:k=>{delete mem[k]}};
const win={localStorage:ls,sessionStorage:ls,addEventListener(){},removeEventListener(){},dispatchEvent(){}}; win.window=win;
const ctx=vm.createContext(Object.assign(win,{console,Date,Math,JSON,Number,String,Array,Object,Set,Map,Error,RegExp,Intl,parseFloat,parseInt,isFinite,isNaN,setTimeout,crypto:require('crypto').webcrypto}));
for (const f of ['js/journal.js','js/store.js']) vm.runInContext(fs.readFileSync(f,'utf8'),ctx,{filename:f});
const S=win.DealerAppStore; S.init();
const forceClose=(m)=>{ const db2=JSON.parse(mem['dealerApp.db']); db2.accountClosures.push({id:'close_t'+m.replace('-',''),companyId:db2.users.find(u=>u.phone==='01800000001').companyId,month:m,closedAt:new Date().toISOString(),closedBy:'t'}); mem['dealerApp.db']=JSON.stringify(db2); S.init(); };

let pass=0, fail=0; const ok=(c,m)=>{ console.log((c?'PASS':'FAIL')+' - '+m); c?pass++:fail++; };
const thr=(fn)=>{ try{ fn(); return null; }catch(e){ return e.code||e.message||String(e); } };
const thrErr=(fn)=>{ try{ fn(); return null; }catch(e){ return e; } };
const login=(p)=>{ S.logout(); S.login(p,'123456'); };
const OWNER='01800000001', OPER='01800000002', SALES='01800000003', DRIVER='01800000004';
login(OWNER);
const today=S.localDate(), M=today.slice(0,7), T=()=>S.tenantData(), D=()=>JSON.parse(mem['dealerApp.db']);
const cid=D().companies[0].id, mine=(t)=>(D()[t]||[]).filter(x=>x.companyId===cid);
const d0=T(), sales=d0.users.find(u=>u.role==='salesman'), P=d0.products[0];
S.addInitialStock({productId:P.id,qty:100,unitCost:50,price:80,basis:'unit'});
S.saveCustomer({shopEn:'Shop Jr A',phone:'01711000081',salesmanId:sales.id,area:'X',openingDue:0});
const shop=T().customers.find(c=>c.shopEn==='Shop Jr A');
S.introduceCapital({method:'cash',amount:10000});
S.accountOpeningSave({month:M,cash:{cash:0}});   // the statements need an opening month
const cashBal=(m)=>{ const r=S.journalTrialBalance(M).rows.find(x=>x.account==='CASH'); return r?r.balanceDr-r.balanceCr:0; };
let e, n0;

/* ================= A. the Journal viewer itself ================= */
S.directSell({customerId:shop.id,items:[{productId:P.id,qty:5,price:80}],paid:400,method:'cash'});
ok(S.journalOverview().balanced===true && S.journalTrialBalance(M).balanced===true, '1. the ledger and the trial balance balance after a sale');
ok(thr(()=>S.journalTrialBalance())==='validation' && thr(()=>S.journalReconcile())==='validation', '2. trial balance / check with no month give a validation error');
for (const bad of ['2026-13','2026-00','garbage','']) ok(thr(()=>S.journalTrialBalance(bad))==='validation', `3. journalTrialBalance('${bad}') is refused (got ${thr(()=>S.journalTrialBalance(bad))})`);
for (const bad of ['2026-13','2026-00']) ok(thr(()=>S.journalReconcile(bad))==='validation', `3b. journalReconcile('${bad}') is refused (got ${thr(()=>S.journalReconcile(bad))})`);
ok(thr(()=>S.journalEntries())===null && S.journalEntries().total>0, '4. journalEntries() with no filter works');
for (const [who,ph] of [['operator',OPER],['salesman',SALES],['delivery man',DRIVER]]) {
  login(ph);
  ok(['journalOverview','journalEntries','journalTrialBalance','journalReconcile','ledgerHeads','vouchers'].every(m=>thr(()=>S[m](M))==='forbidden'), `5. ${who} cannot read the journal, heads or vouchers`);
  ok(thr(()=>S.saveLedgerHead({nameEn:'X',group:'expense'}))==='forbidden' && thr(()=>S.saveVoucher({type:'payment'}))==='forbidden' && thr(()=>S.voidVoucher({id:'x'}))==='forbidden', `5b. ${who} cannot create heads or vouchers`);
}
login(OWNER);
{ // a changed record posts a reversing entry; the original stays
  S.saveCustomer({shopEn:'Shop Jr B',phone:'01711000082',salesmanId:sales.id,area:'X',openingDue:300});
  const b=T().customers.find(c=>c.shopEn==='Shop Jr B'); const before=S.journalEntries({limit:500}).total;
  S.saveCustomer({id:b.id,shopEn:'Shop Jr B',phone:'01711000082',salesmanId:sales.id,area:'X',openingDue:500});
  const all=S.journalEntries({limit:500}).rows, rev=all.find(x=>x.kind==='reversal'&&x.ref==='cust:'+b.id+':open');
  const orig=rev&&all.find(x=>x.id===rev.reverses);
  ok(!!rev&&!!orig&&all.length>before&&orig.reversed===true, '6. changing an opening due posts a reversal and keeps the first entry (ledger is append-only)');
}

/* ================= B. account heads ================= */
ok(thr(()=>S.saveLedgerHead())==='validation', '7. saveLedgerHead() with nothing gives a validation error');
e=thrErr(()=>S.saveLedgerHead({nameEn:'',group:'expense'})); ok(e&&e.code==='validation'&&e.fields&&e.fields.nameEn, '7b. a head needs a name');
e=thrErr(()=>S.saveLedgerHead({nameEn:'Rent',group:'nonsense'})); ok(e&&e.code==='validation'&&e.fields&&e.fields.group, '7c. a head needs a real group');
const rent=S.saveLedgerHead({nameEn:'Office rent',nameBn:'অফিস ভাড়া',group:'expense'});
ok(rent.id&&rent.group==='expense'&&/^5\d{3}$/.test(rent.code)&&rent.active===true, `8. an expense head is created with an automatic code (${rent.code})`);
const comm=S.saveLedgerHead({nameEn:'Commission income',nameBn:'কমিশন আয়',group:'income'});
const loan=S.saveLedgerHead({nameEn:'Bank loan',group:'liability'});
const dep=S.saveLedgerHead({nameEn:'Security deposit',group:'asset'});
ok(/^4\d{3}$/.test(comm.code)&&/^2\d{3}$/.test(loan.code)&&/^1\d{3}$/.test(dep.code)&&new Set([rent.code,comm.code,loan.code,dep.code]).size===4, '8b. codes follow the group (1 asset, 2 liability, 4 income, 5 expense) and never repeat');
ok(loan.nameBn==='Bank loan', '8c. a missing Bangla name falls back to the English one');
e=thrErr(()=>S.saveLedgerHead({nameEn:' office RENT ',group:'expense'})); ok(e&&e.code==='validation'&&e.fields&&e.fields.nameEn, '9. the same name twice is refused');
ok(thr(()=>S.saveLedgerHead({nameEn:'Cash, bKash & bank',group:'asset'}))==='validation', '9b. a name that is already a built-in account is refused');
ok(S.saveLedgerHead({id:rent.id,nameEn:'Shop rent',nameBn:'দোকান ভাড়া',group:'expense'}).nameEn==='Shop rent', '10. a head can be renamed');
ok(thr(()=>S.saveLedgerHead({id:'nope',nameEn:'Z',group:'expense'}))==='not_found', '10b. an unknown head id is refused');
ok(S.ledgerHeads().length===4&&S.ledgerHeads().every(h=>h.companyId===cid), '11. the heads list holds our four heads');

/* ================= C. vouchers ================= */
const nV=()=>mine('vouchers').length;
ok(thr(()=>S.saveVoucher())==='validation', '12. saveVoucher() with nothing gives a validation error');
n0=nV(); e=thrErr(()=>S.saveVoucher({type:'payment',method:'cash',lines:[{headId:rent.id,amount:1000}],date:'garbage'})); ok(e&&e.code==='validation'&&e.fields&&e.fields.date&&nV()===n0, '12b. a broken date is refused');
n0=nV(); e=thrErr(()=>S.saveVoucher({type:'payment',method:'cash',lines:[{headId:rent.id,amount:1000}],date:'2099-01-01'})); ok(e&&e.fields&&e.fields.date==='err_date_future'&&nV()===n0, '12c. a future date gets the future-date message');
ok(thr(()=>S.saveVoucher({type:'payment',method:'cash',lines:[{headId:rent.id,amount:1000}],date:'2026-02-31'}))==='validation', '12d. a day that does not exist (31 Feb) is refused');
ok(thr(()=>S.saveVoucher({type:'oops',method:'cash',lines:[{headId:rent.id,amount:5}]}))==='validation', '13. an unknown voucher type is refused');
ok(thr(()=>S.saveVoucher({type:'payment',method:'cash',lines:[]}))==='validation', '13b. a voucher with no lines is refused');
ok(thr(()=>S.saveVoucher({type:'payment',method:'bitcoin',lines:[{headId:rent.id,amount:5}]}))==='validation' && thr(()=>S.saveVoucher({type:'payment',lines:[{headId:rent.id,amount:5}]}))==='validation', '13c. an unknown or missing pocket is refused (no silent cash)');
for (const bad of [0,0.004,-5,'abc','']) ok(thr(()=>S.saveVoucher({type:'payment',method:'cash',lines:[{headId:rent.id,amount:bad}]}))==='validation', `14. a line amount of ${JSON.stringify(bad)} is refused`);
for (const bad of ['AR','CASH','SALES','nope']) ok(thr(()=>S.saveVoucher({type:'payment',method:'cash',lines:[{headId:bad,amount:5}]}))==='validation', `15. a built-in account ('${bad}') cannot be used as a voucher head`);

// payment voucher: rent 1000 paid in cash
const cash0=cashBal(), prof0=S.accountMonthFigures?null:null;
const pv=S.saveVoucher({type:'payment',method:'cash',date:today,narration:'January rent',lines:[{headId:rent.id,amount:1000.456}]});
ok(pv.number==='PV-0001'&&pv.status==='posted'&&pv.total===1000.46, `16. a payment voucher gets number PV-0001 and is saved to the paisa (${pv.number}, ${pv.total})`);
ok(Math.abs((cash0-cashBal())-1000.46)<0.005, '16b. the cash pocket fell by the voucher amount');
{ const en=S.journalEntries({limit:500}).rows.find(x=>x.ref==='vch:'+pv.id);
  ok(en&&en.kind==='voucher'&&en.lines.some(l=>l.a===rent.id&&l.dr===1000.46)&&en.lines.some(l=>l.a==='CASH'&&l.s==='cash'&&l.cr===1000.46), '16c. it is posted to the ledger: debit the head, credit the pocket'); }
{ const inc=S.accountReport?null:null; }
const stmt=()=>{ S.processAccountReports(M); return S.accountReport(M); };
{ const r=stmt(); ok(r.income.otherExpenses===1000.46&&r.balance.balanced===true&&r.balance.check===0, `17. the income statement shows other expenses 1000.46 and the balance sheet still balances (${r.income.otherExpenses}, check ${r.balance.check})`); }
{ const rc=S.journalReconcile(M); ok(rc.allMatch===true, `17b. the Check tab still matches the records with a voucher in the books (${rc.matched}/${rc.total})`); }

// receipt voucher
const rv=S.saveVoucher({type:'receipt',method:'cash',date:today,narration:'Commission',lines:[{headId:comm.id,amount:2500}]});
ok(rv.number==='RV-0001', '18. a receipt voucher gets its own number series (RV-0001)');
{ const r=stmt(); ok(r.income.otherIncome===2500&&r.income.netProfit===Math.round((r.income.grossProfit-r.income.totalExpenses+2500)*100)/100&&r.balance.balanced, `18b. other income 2500 is in the profit and the sheet balances (${r.income.otherIncome}, profit ${r.income.netProfit})`); }
// payment voucher to an asset head and a liability head (loan repayment)
S.saveVoucher({type:'payment',method:'cash',date:today,lines:[{headId:dep.id,amount:700},{headId:loan.id,amount:300}]});
{ const r=stmt(); ok(r.balance.balanced&&r.balance.otherAssets===1000&&r.balance.otherLiabilities===0&&S.journalReconcile(M).allMatch, `19. a two-line payment voucher (asset 700 + a loan head repaid 300 with nothing borrowed yet) keeps the sheet balanced; the over-repaid loan shows as an asset (assets ${r.balance.otherAssets})`); }

// journal voucher
ok(thr(()=>S.saveVoucher({type:'journal',date:today,lines:[{headId:rent.id,debit:500,credit:0},{headId:loan.id,debit:0,credit:400}]}))==='validation', '20. a journal voucher whose debits and credits differ is refused');
ok(thr(()=>S.saveVoucher({type:'journal',date:today,lines:[{headId:rent.id,debit:500,credit:0}]}))==='validation', '20b. a journal voucher needs at least two lines');
ok(thr(()=>S.saveVoucher({type:'journal',date:today,lines:[{headId:rent.id,debit:500,credit:500},{headId:loan.id,debit:0,credit:0}]}))==='validation', '20c. a line cannot be both debit and credit, and an empty line is refused');
{ const jv=S.saveVoucher({type:'journal',date:today,narration:'Rent owed',lines:[{headId:rent.id,debit:500,credit:0},{headId:loan.id,debit:0,credit:500}]});
  ok(jv.number==='JV-0001'&&jv.total===500, '21. a balanced journal voucher is saved (JV-0001)');
  const r=stmt(); ok(r.balance.balanced&&S.journalReconcile(M).allMatch, '21b. the sheet still balances and the Check tab matches'); }

// heads in use / switched off
e=thrErr(()=>S.saveLedgerHead({id:rent.id,nameEn:'Shop rent',group:'asset'})); ok(e&&e.code==='validation'&&e.fields&&e.fields.group, '22. the group of a head that has been used cannot change');
S.saveLedgerHead({id:dep.id,nameEn:'Security deposit',group:'asset',active:false});
e=thrErr(()=>S.saveVoucher({type:'payment',method:'cash',date:today,lines:[{headId:dep.id,amount:5}]})); ok(e&&e.code==='validation', '23. a switched-off head is refused for new vouchers');
{ const s=S.journalTrialBalance(M); const row=s.rows.find(x=>x.account===rent.id); ok(row&&row.code===rent.code&&row.nameEn==='Shop rent'&&s.balanced, '24. the trial balance lists the head by code and name and still balances'); }
ok(S.journalEntries({account:rent.id,limit:500}).total>=2, '25. the journal can be filtered by a custom head');
ok(S.journalEntries({kind:'voucher',limit:500}).rows.every(x=>x.kind==='voucher'), '25b. the journal can be filtered by kind voucher');

// list and void
{ const l=S.vouchers({}); ok(l.length>=4&&l.every(v=>v.companyId===cid)&&l[0].lines&&l[0].lines.every(x=>x.nameEn!==undefined), '26. the voucher list shows our vouchers with head names'); }
{ const pv2=S.saveVoucher({type:'payment',method:'cash',date:today,lines:[{headId:rent.id,amount:50}]});
  ok(pv2.number==='PV-0003'||/^PV-\d{4}$/.test(pv2.number), `27. numbers keep counting up (${pv2.number})`);
  ok(thr(()=>S.voidVoucher())==='validation'&&thr(()=>S.voidVoucher({id:'nope'}))==='not_found', '27b. voidVoucher with nothing / an unknown id is refused cleanly');
  const before=cashBal(); S.voidVoucher({id:pv2.id,reason:'typed twice'});
  ok(Math.abs(cashBal()-before-50)<0.005&&mine('vouchers').find(v=>v.id===pv2.id).status==='void', '28. voiding gives the money back to the pocket and keeps the voucher marked void');
  ok(S.journalEntries({limit:500}).rows.some(x=>x.kind==='reversal'&&x.ref==='vch:'+pv2.id), '28b. a reversing entry is posted (nothing is erased)');
  ok(thr(()=>S.voidVoucher({id:pv2.id}))==='validation', '28c. a voucher cannot be voided twice');
  ok(S.journalOverview().balanced&&S.journalReconcile(M).allMatch, '28d. everything still balances and matches'); }

// closed month
{ const pm=(()=>{ const [y,m]=M.split('-').map(Number); const d=new Date(Date.UTC(y,m-2,1)); return d.toISOString().slice(0,7); })();
  const pv3=S.saveVoucher({type:'payment',method:'cash',date:pm+'-10',lines:[{headId:rent.id,amount:20}]});
  forceClose(pm); login(OWNER);
  n0=nV(); e=thr(()=>S.saveVoucher({type:'payment',method:'cash',date:pm+'-12',lines:[{headId:rent.id,amount:20}]})); ok(e==='account_closed'&&nV()===n0, `29. a new voucher in a closed month is refused (got ${e})`);
  e=thr(()=>S.voidVoucher({id:pv3.id})); ok(e==='account_closed'&&mine('vouchers').find(v=>v.id===pv3.id).status==='posted', `29b. a voucher in a closed month cannot be voided (got ${e})`); }

/* ================= D. another company ================= */
{ const db2=D(), ow=db2.users.find(u=>u.phone===OWNER);
  db2.companies.push(Object.assign({},db2.companies[0],{id:'c_b',code:'BETA',nameEn:'Beta Co'}));
  db2.users.push(Object.assign({},ow,{id:'u_b1',phone:'01800000091',companyId:'c_b'}));
  db2.ledgerHeads.push({id:'h_beta',companyId:'c_b',code:'5500',nameEn:'Beta head',nameBn:'Beta head',group:'expense',active:true,createdAt:new Date().toISOString()});
  mem['dealerApp.db']=JSON.stringify(db2); S.init(); login(OWNER);
  ok(!S.ledgerHeads().some(h=>h.id==='h_beta'), '30. another company\'s heads are not in our list');
  ok(thr(()=>S.saveVoucher({type:'payment',method:'cash',date:today,lines:[{headId:'h_beta',amount:5}]}))==='validation', '30b. another company\'s head cannot be used in our voucher');
  ok(thr(()=>S.saveLedgerHead({id:'h_beta',nameEn:'Taken',group:'expense'}))==='not_found', '30c. another company\'s head cannot be edited');
  ok(!S.journalEntries({limit:500}).rows.some(x=>x.companyId!==cid), '30d. the journal shows only our entries');
  ok(thr(()=>S.saveLedgerHead({nameEn:'Beta head',group:'expense'}))===null, '30e. the same head name in another company does not clash'); }

/* ================= E. backup / restore ================= */
{ const nh=mine('ledgerHeads').length, nv=nV(); login('01700000000'); const payload=S.exportCompany(cid); login(OWNER);
  ok(Array.isArray(payload.ledgerHeads)&&payload.ledgerHeads.length===nh&&Array.isArray(payload.vouchers)&&payload.vouchers.length===nv, `31. the backup holds all heads and vouchers (${payload.ledgerHeads&&payload.ledgerHeads.length}, ${payload.vouchers&&payload.vouchers.length})`);
  login('01700000000'); S.importCompany(JSON.parse(JSON.stringify(payload))); login(OWNER);
  ok(mine('ledgerHeads').length===nh&&nV()===nv&&S.journalOverview().balanced&&S.journalReconcile(M).allMatch, '31b. after restore the heads, vouchers and a balanced ledger are back, and the check matches');
  ok(mine('vouchers').every(v=>v.lines&&v.lines.length&&v.number&&v.status), '31c. restored vouchers keep their lines, numbers and status');
  const bad=JSON.parse(JSON.stringify(payload)); bad.vouchers[0].lines[0].a='h_missing'; login('01700000000');
  ok(thr(()=>S.importCompany(bad))!==null, '31d. a backup whose voucher points to a missing head is refused'); login(OWNER);
  const bad2=JSON.parse(JSON.stringify(payload)); bad2.ledgerHeads[0].group='nonsense'; login('01700000000');
  ok(thr(()=>S.importCompany(bad2))!==null, '31e. a backup with a bad head group is refused'); login(OWNER); }

console.log(`\n${pass} passed, ${fail} failed`); process.exit(fail?1:0);
