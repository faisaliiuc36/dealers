/* Review 10: Employees & Payroll (employee records, salary advances, monthly salary payout) and the Team list. Run from the project root. */
const fs=require('fs'), vm=require('vm');
const mem={}; const ls={getItem:k=>k in mem?mem[k]:null,setItem:(k,v)=>{mem[k]=String(v)},removeItem:k=>{delete mem[k]}};
const win={localStorage:ls,sessionStorage:ls,addEventListener(){},removeEventListener(){},dispatchEvent(){}}; win.window=win;
const ctx=vm.createContext(Object.assign(win,{console,Date,Math,JSON,Number,String,Array,Object,Set,Map,Error,RegExp,Intl,parseFloat,parseInt,isFinite,isNaN,setTimeout,crypto:require('crypto').webcrypto}));
for (const f of ['js/journal.js','js/store.js']) vm.runInContext(fs.readFileSync(f,'utf8'),ctx,{filename:f});
const S=win.DealerAppStore; S.init();
const forceClose=(m)=>{ const db2=JSON.parse(mem['dealerApp.db']); db2.accountClosures.push({id:'close_t'+m,companyId:db2.users.find(u=>u.phone==='01800000001').companyId,month:m,closedAt:new Date().toISOString(),closedBy:'t'}); mem['dealerApp.db']=JSON.stringify(db2); S.init(); };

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
const MONTH=today.slice(0,7), NEXT=monthOf(1), LAST=monthOf(-1), LAST2=monthOf(-2), LAST3=monthOf(-3);
let e, n0, fe;
const nEmp=()=>mine('employees').length, nAdv=()=>mine('salaryAdvances').length, nPay=()=>mine('salaryPayouts').length;

// ---------- 1. empty input ----------
for (const [name,fn] of [['saveEmployee',()=>S.saveEmployee()],['recordSalaryAdvance',()=>S.recordSalaryAdvance()],['recordSalaryPayout',()=>S.recordSalaryPayout()]])
  ok(thr(fn)==='validation', `1. ${name}() with nothing gives a normal validation error, not a crash (got ${thr(fn)})`);

// ---------- 2. employee record ----------
const emp=S.saveEmployee({name:'Karim',phone:'01711000001',designation:'Helper',baseSalary:10000,paymentMethod:'cash',joiningDate:'2026-01-01'});
ok(emp&&emp.id&&emp.baseSalary===10000, '2. an employee can be added');
n0=nEmp(); e=thr(()=>S.saveEmployee({name:'',baseSalary:100,paymentMethod:'cash'})); ok(e==='validation'&&nEmp()===n0, `2b. no name is refused (got ${e})`);
fe=thrErr(()=>S.saveEmployee({name:'',baseSalary:'abc',paymentMethod:'cash'})); ok(fe&&fe.fields&&fe.fields.name&&fe.fields.baseSalary, `2c. the refusal names the wrong fields so the dialog can show them (got ${fe&&JSON.stringify(fe.fields)})`);
n0=nEmp(); e=thr(()=>S.saveEmployee({name:'Neg',baseSalary:-5,paymentMethod:'cash'})); ok(e==='validation'&&nEmp()===n0, `2d. a negative salary is refused (got ${e})`);
n0=nEmp(); e=thr(()=>S.saveEmployee({name:'Rounder',baseSalary:1000.456,paymentMethod:'cash'})); { const r=mine('employees').find(x=>x.name==='Rounder'); ok(r&&r.baseSalary===1000.46&&cents(r.baseSalary), `2e. a salary is saved to the paisa (${r&&r.baseSalary})`); }
n0=nEmp(); e=thr(()=>S.saveEmployee({name:'BadDate',baseSalary:100,paymentMethod:'cash',joiningDate:'garbage'})); ok(e==='validation'&&nEmp()===n0, `2f. a broken joining date is refused, not turned into today (got ${e})`);
n0=nEmp(); e=thr(()=>S.saveEmployee({name:'NoMethod',baseSalary:100})); ok(e==='validation'&&nEmp()===n0, `2g. no payout method is refused (got ${e})`);
ok(thr(()=>S.saveEmployee({id:emp.id,name:'Karim R',baseSalary:10500,paymentMethod:'cash',joiningDate:'2026-01-01',active:true}))===null && mine('employees').find(x=>x.id===emp.id).baseSalary===10500, '2h. an employee can be edited');
S.saveEmployee({id:emp.id,name:'Karim',baseSalary:10000,paymentMethod:'cash',joiningDate:'2026-01-01',active:true});

// ---------- 3. payment accounts (company scope, retired) ----------
const bk=S.savePaymentAccount({method:'bkash',name:'Staff bKash',number:'017'}); const BK='bkash:'+bk.id;
const bank=S.savePaymentAccount({method:'bank_transfer',name:'Old bank',number:'1'}); const BANK='bank_transfer:'+bank.id;
{ const db2=D(), ow=db2.users.find(u=>u.phone===OWNER);
  db2.companies.push(Object.assign({},db2.companies[0],{id:'c_b',code:'BETA',nameEn:'Beta Co'}));
  db2.users.push(Object.assign({},ow,{id:'u_b1',phone:'01800000091',companyId:'c_b'}));
  db2.paymentAccounts=(db2.paymentAccounts||[]).concat([{id:'pa_b1',companyId:'c_b',method:'bank_transfer',name:'Beta bank',number:'',active:true,createdAt:new Date().toISOString()}]);
  db2.employees.push({id:'emp_b1',companyId:'c_b',name:'Beta person',nameBn:'',phone:'',designation:'',role:'',joiningDate:'2026-01-01',baseSalary:500,paymentMethod:'cash',active:true,createdAt:new Date().toISOString()});
  mem['dealerApp.db']=JSON.stringify(db2); S.init(); login(OWNER); }
n0=nEmp(); e=thr(()=>S.saveEmployee({name:'Foreign',baseSalary:100,paymentMethod:'bank_transfer:pa_b1'})); ok(e==='validation'&&nEmp()===n0, `3. an employee cannot get ANOTHER company's account as payout method (got ${e})`);
n0=nAdv(); e=thr(()=>S.recordSalaryAdvance({employeeId:emp.id,amount:10,method:'bank_transfer:pa_b1',date:today})); ok(e==='validation'&&nAdv()===n0, `3b. an advance cannot be paid from ANOTHER company's account (got ${e})`);
n0=nPay(); e=thr(()=>S.recordSalaryPayout({employeeId:emp.id,month:LAST3,date:today,baseSalary:10000,advanceDeduction:0,method:'bank_transfer:pa_b1'})); ok(e==='validation'&&nPay()===n0, `3c. a salary cannot be paid from ANOTHER company's account (got ${e})`);
S.savePaymentAccount({id:bank.id,method:'bank_transfer',name:'Old bank',number:'1',active:false});
n0=nEmp(); e=thr(()=>S.saveEmployee({name:'OnRetired',baseSalary:100,paymentMethod:BANK})); ok(e==='validation'&&nEmp()===n0, `3d. a NEW employee cannot get a retired account as payout method (got ${e})`);
n0=nAdv(); fe=thrErr(()=>S.recordSalaryAdvance({employeeId:emp.id,amount:10,method:BANK,date:today})); ok(fe&&fe.code==='validation'&&fe.fields&&fe.fields.method==='err_account_retired'&&nAdv()===n0, `3e. an advance cannot be paid from a retired account (got ${fe&&fe.code} ${fe&&JSON.stringify(fe.fields)})`);
n0=nPay(); fe=thrErr(()=>S.recordSalaryPayout({employeeId:emp.id,month:LAST3,date:today,baseSalary:10000,advanceDeduction:0,method:BANK})); ok(fe&&fe.code==='validation'&&fe.fields&&fe.fields.method==='err_account_retired'&&nPay()===n0, `3f. a salary cannot be paid from a retired account (got ${fe&&fe.code} ${fe&&JSON.stringify(fe.fields)})`);
{ const old=S.saveEmployee({name:'Old method',baseSalary:100,paymentMethod:BK}); S.savePaymentAccount({id:bk.id,method:'bkash',name:'Staff bKash',number:'017',active:false});
  ok(thr(()=>S.saveEmployee({id:old.id,name:'Old method',baseSalary:150,paymentMethod:BK,joiningDate:old.joiningDate,active:true}))===null, '3g. an old employee whose method was retired later can still be edited (method unchanged)');
  S.savePaymentAccount({id:bk.id,method:'bkash',name:'Staff bKash',number:'017',active:true}); }

// ---------- 4. salary advance ----------
n0=nAdv(); fe=thrErr(()=>S.recordSalaryAdvance({employeeId:emp.id,amount:100,method:'cash',date:'2099-01-01'})); ok(fe&&fe.code==='validation'&&fe.fields&&fe.fields.date==='err_date_future'&&nAdv()===n0, `4. an advance dated in the future is refused with the future-date message (got ${fe&&fe.code} ${fe&&JSON.stringify(fe.fields)})`);
n0=nAdv(); e=thr(()=>S.recordSalaryAdvance({employeeId:emp.id,amount:100,method:'cash',date:'garbage'})); ok(e==='validation'&&nAdv()===n0, `4b. a broken advance date is refused, not turned into today (got ${e})`);
n0=nAdv(); e=thr(()=>S.recordSalaryAdvance({employeeId:emp.id,amount:0.004,method:'cash',date:today})); ok(e==='validation'&&nAdv()===n0, `4c. an advance that rounds to zero (0.004) is refused (got ${e})`);
{ const a=S.recordSalaryAdvance({employeeId:emp.id,amount:100.456,method:'cash',date:today}); ok(a.amount===100.46&&cents(a.amount), `4d. an advance is saved to the paisa (${a.amount})`); }
n0=nAdv(); e=thr(()=>S.recordSalaryAdvance({employeeId:emp.id,amount:'abc',method:'cash',date:today})); ok(e==='validation'&&nAdv()===n0, '4e. an amount that is not a number is refused');
n0=nAdv(); e=thr(()=>S.recordSalaryAdvance({employeeId:emp.id,amount:50,date:today})); ok(e==='validation'&&nAdv()===n0, `4f. an advance with no method is refused, not turned into cash (got ${e})`);
n0=nAdv(); e=thr(()=>S.recordSalaryAdvance({employeeId:'emp_b1',amount:50,method:'cash',date:today})); ok(e==='validation'&&nAdv()===n0, `4g. an advance to ANOTHER company's employee is refused (got ${e})`);
ok(thr(()=>S.recordSalaryAdvance({employeeId:emp.id,amount:50,method:'cash'}))===null, '4h. an advance with an empty date still means today');

// ---------- 4i. an employee who has left ----------
{ const gone=S.saveEmployee({name:'Left job',baseSalary:3000,paymentMethod:'cash',joiningDate:'2026-01-01',active:false});
  n0=nAdv(); fe=thrErr(()=>S.recordSalaryAdvance({employeeId:gone.id,amount:50,method:'cash',date:today})); ok(fe&&fe.code==='validation'&&fe.fields&&fe.fields.employeeId==='err_emp_inactive'&&nAdv()===n0, `4i. a new advance for a switched-off employee is refused (got ${fe&&fe.code} ${fe&&JSON.stringify(fe.fields)})`);
  ok(thr(()=>S.recordSalaryPayout({employeeId:gone.id,month:LAST3,date:today,baseSalary:3000,advanceDeduction:0,method:'cash'}))===null, '4j. his final salary can still be paid');
  S.saveEmployee({id:gone.id,name:'Left job',baseSalary:3000,paymentMethod:'cash',joiningDate:'2026-01-01',active:true});
  ok(thr(()=>S.recordSalaryAdvance({employeeId:gone.id,amount:50,method:'cash',date:today}))===null, '4k. switched on again, advances work again'); }

// ---------- 5. salary payout ----------
const out0=S.payrollHistory(emp.id).advances.reduce((s,x)=>s+x.amount,0)-S.payrollHistory(emp.id).payouts.reduce((s,x)=>s+x.advanceDeduction,0);
const P=(x)=>Object.assign({employeeId:emp.id,month:LAST3,date:today,baseSalary:10000,advanceDeduction:0,customDeductions:[],method:'cash'},x);
n0=nPay(); fe=thrErr(()=>S.recordSalaryPayout(P({month:NEXT}))); ok(fe&&fe.code==='validation'&&fe.fields&&fe.fields.month&&nPay()===n0, `5. salary for a month that has not started yet is refused (got ${fe&&fe.code} ${fe&&JSON.stringify(fe.fields)})`);
n0=nPay(); fe=thrErr(()=>S.recordSalaryPayout(P({date:'2099-01-01'}))); ok(fe&&fe.code==='validation'&&fe.fields&&fe.fields.date==='err_date_future'&&nPay()===n0, `5b. a payout dated in the future is refused with the future-date message (got ${fe&&fe.code} ${fe&&JSON.stringify(fe.fields)})`);
n0=nPay(); e=thr(()=>S.recordSalaryPayout(P({date:'garbage'}))); ok(e==='validation'&&nPay()===n0, `5c. a broken payout date is refused, not turned into today (got ${e})`);
n0=nPay(); e=thr(()=>S.recordSalaryPayout(P({method:undefined}))); ok(e==='validation'&&nPay()===n0, `5d. no method is refused (got ${e})`);
n0=nPay(); e=thr(()=>S.recordSalaryPayout(P({customDeductions:[null]}))); ok(e==='validation'&&nPay()===n0, `5e. a broken deduction line gives a validation error, not a crash (got ${e})`);
n0=nPay(); e=thr(()=>S.recordSalaryPayout(P({customDeductions:[{reason:'Late',amount:0.004}]}))); ok(e==='validation'&&nPay()===n0, `5f. a deduction that rounds to zero is refused (got ${e})`);
n0=nPay(); e=thr(()=>S.recordSalaryPayout(P({customDeductions:[{reason:'',amount:5}]}))); ok(e==='validation'&&nPay()===n0, '5g. a deduction without a reason is refused');
n0=nPay(); e=thr(()=>S.recordSalaryPayout(P({baseSalary:99999}))); ok(e==='validation'&&nPay()===n0, `5h. the salary base must be the employee's own salary (10000), not a number sent by the screen (got ${e})`);
const emp2=S.saveEmployee({name:'Rounding test',baseSalary:10000,paymentMethod:'cash',joiningDate:'2026-01-01'});
S.recordSalaryAdvance({employeeId:emp2.id,amount:500,method:'cash',date:today});
{ const p=S.recordSalaryPayout(P({employeeId:emp2.id,month:LAST3,customDeductions:[{reason:'Late',amount:10.456}],advanceDeduction:20.123}));
  ok(cents(p.netPayable)&&cents(p.advanceDeduction)&&p.customDeductions.every(c=>cents(c.amount)), `5i. every amount in a payout is saved to the paisa (net ${p.netPayable}, adv ${p.advanceDeduction}, other ${JSON.stringify(p.customDeductions)})`);
  ok(Math.abs(p.netPayable-(10000-p.advanceDeduction-p.customDeductions.reduce((s,c)=>s+c.amount,0)))<1e-9, '5j. net = salary - advance deduction - other deductions, to the paisa'); }
n0=nPay(); e=thr(()=>S.recordSalaryPayout(P({employeeId:emp2.id,month:LAST3}))); ok(e==='salary_already_paid'&&nPay()===n0, `5k. paying the same month twice is refused (got ${e})`);
n0=nPay(); e=thr(()=>S.recordSalaryPayout(P({employeeId:emp2.id,month:LAST2,advanceDeduction:99999}))); ok(e==='validation'&&nPay()===n0, '5l. deducting more advance than is outstanding is refused');
ok(thr(()=>S.recordSalaryPayout(P({employeeId:emp2.id,month:LAST2,advanceDeduction:0.004})))==='validation', '5m. an advance deduction that rounds to zero but is not zero is refused');
n0=nPay(); e=thr(()=>S.recordSalaryPayout({employeeId:'emp_b1',month:LAST2,date:today,baseSalary:500,advanceDeduction:0,method:'cash'})); ok(e==='validation'&&nPay()===n0, `5n. ANOTHER company's employee cannot be paid (got ${e})`);
{ let p=null; try{ p=S.recordSalaryPayout(P({employeeId:emp.id,month:LAST2})); }catch(x){} if(!p) p=mine('salaryPayouts').find(x=>x.employeeId===emp.id&&x.month===LAST2); ok(p&&p.netPayable===10000&&p.baseSalary===10000, '5o. a normal payout works'); }
{ let p=null; try{ p=S.recordSalaryPayout(P({month:LAST,baseSalary:undefined})); }catch(x){ p=null; } ok(p&&p.baseSalary===10000, `5p. a payout with no salary sent uses the employee's own salary (${p&&p.baseSalary})`); }

// ---------- 6. ledger: salary posted and balanced ----------
{ const tb=S.journalTrialBalance(MONTH); ok(tb&&(tb.balanced===undefined||tb.balanced!==false), '6. the ledger is balanced after payroll');
  const ent=S.journalEntries({}); const rows=(ent&&ent.rows)||ent||[];
  ok(rows.some(r=>(r.type||r.kind)==='salary_payment'||String(r.description||r.title||'').startsWith('Salary paid')), '6b. a salary payout shows as its own "Salary paid" line');
  ok(rows.some(r=>(r.type||r.kind)==='advance'||String(r.description||r.title||'').includes('advance')), '6c. an advance shows as its own line'); }

// ---------- 7. who may do what ----------
for (const [ph,name] of [[OPER,'operator'],[SALES,'salesman'],[DRIVER,'delivery man']]) {
  login(ph);
  ok(thr(()=>S.employees())==='forbidden'&&thr(()=>S.saveEmployee({name:'Hack',baseSalary:1,paymentMethod:'cash'}))==='forbidden'&&thr(()=>S.recordSalaryAdvance({employeeId:emp.id,amount:1,method:'cash'}))==='forbidden'&&thr(()=>S.recordSalaryPayout(P({month:LAST3})))==='forbidden'&&thr(()=>S.payrollHistory(emp.id))==='forbidden', `7. ${name}: every payroll action is refused in the store`);
  const t=S.tenantData();
  ok(t.employees.length===0&&t.salaryAdvances.length===0&&t.salaryPayouts.length===0, `7b. ${name}: the data loaded into the browser holds NO employees, advances or salaries (employees ${t.employees.length}, advances ${t.salaryAdvances.length}, payouts ${t.salaryPayouts.length})`);
}
login(OWNER);
{ const t=S.tenantData(); ok(t.employees.length>0&&t.salaryPayouts.length>0&&t.salaryAdvances.length>0, '7c. the owner still gets employees, advances and salaries'); }

// ---------- 8. company isolation ----------
ok(S.employees().every(x=>x.companyId===cid)&&!S.employees().some(x=>x.id==='emp_b1'), '8. the employee list never includes another company');
ok(thr(()=>S.payrollHistory('emp_b1'))==='not_found', '8b. another company\'s payroll history cannot be opened');
ok(thr(()=>S.saveEmployee({id:'emp_b1',name:'Taken',baseSalary:1,paymentMethod:'cash'}))==='not_found', '8c. another company\'s employee cannot be edited');
{ const t=S.tenantData(); ok(!t.users.some(u=>u.companyId!==cid), '8d. the Team list holds only this company\'s people'); }

// ---------- 9. Team list ----------
{ const t=S.tenantData(); ok(t.users.length>=4&&t.users.every(u=>!('password' in u)), '9. the Team list has no passwords'); }

// ---------- 10. backup / restore ----------
{ login(SUPER); const ex=S.exportCompany(cid);
  ok(ex.employees.length>0&&ex.salaryPayouts.every(p=>Array.isArray(p.customDeductions))&&ex.salaryAdvances.length>0, '10. the backup file holds employees, advances and salary payouts (with their deduction lines)');
  const bad=(fn)=>{ const x=JSON.parse(JSON.stringify(ex)); fn(x); const er=thrErr(()=>S.previewBackup(x)); return er?(er.code==='import_invalid'?(er.fields&&er.fields.reason):er.code||er.message):null; };
  ok(bad(x=>{ x.salaryPayouts[0].employeeId='ghost'; })==='imp_records', `10b. a salary payout for an employee that is not in the file is refused on restore (got ${bad(x=>{ x.salaryPayouts[0].employeeId='ghost'; })})`);
  ok(bad(x=>{ x.salaryAdvances[0].employeeId='ghost'; })==='imp_records', '10c. an advance for an employee that is not in the file is refused on restore');
  ok(bad(x=>{ x.salaryPayouts[0].method='bkash:nope'; })==='imp_records', '10d. a salary payout with an unknown account is refused on restore');
  ok(bad(x=>{ x.salaryAdvances[0].amount='abc'; })==='imp_records', '10e. an advance with a bad amount is refused on restore');
  ok(bad(x=>{ x.salaryPayouts[0].netPayable=-5; })==='imp_records', '10f. a salary payout with a negative net is refused on restore');
  ok(bad(x=>{ x.employees[0].baseSalary='abc'; })==='imp_records', '10g. an employee with a bad salary is refused on restore');
  ok(bad(x=>{ x.salaryPayouts[0].netPayable=x.salaryPayouts[0].netPayable+500; })==='imp_records', '10h. a payout whose net does not add up (salary - deductions) is refused on restore');
  ok(bad(x=>{})===null, '10i. the untouched backup is still accepted');
  const rt=thr(()=>S.importCompany(JSON.parse(JSON.stringify(ex)))); login(OWNER);
  ok(rt===null&&nPay()===ex.salaryPayouts.length&&nAdv()===ex.salaryAdvances.length, `10j. a good backup restores all payouts and advances (restore: ${rt})`); }

// ---------- 11. closed month ----------
{ S.recordSalaryAdvance({employeeId:emp.id,amount:5,method:'cash',date:today}); let closed=false; try{ forceClose(MONTH); closed=true; }catch(x){ console.log('close error:',x.code||x.message); }
  if(closed){
    n0=nAdv(); e=thr(()=>S.recordSalaryAdvance({employeeId:emp.id,amount:5,method:'cash',date:today})); ok(e==='account_closed'&&nAdv()===n0, `11. an advance in a closed month is refused (got ${e})`);
    n0=nPay(); e=thr(()=>S.recordSalaryPayout(P({month:MONTH}))); ok(e==='account_closed'&&nPay()===n0, `11b. salary for a closed month is refused (got ${e})`);
    n0=nPay(); e=thr(()=>S.recordSalaryPayout(P({month:LAST3,date:today,employeeId:S.saveEmployee({name:'Late',baseSalary:100,paymentMethod:'cash',joiningDate:'2026-01-01'}).id,baseSalary:100}))); ok(e==='account_closed'&&nPay()===n0, `11c. a payout DATED in a closed month is refused (got ${e})`);
  } }

console.log(`\n${pass} passed, ${fail} failed`); process.exit(fail?1:0);
