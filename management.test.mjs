import test from 'node:test';
import assert from 'node:assert/strict';
import { BEDS } from '../engine.js';
import { emptyManagement, monthDates, civilDate, savePerson, saveAnchor, groupForDate, saveAbsence, saveExtra, personStatus, plannedTeam, teamFromRoster, removeRosterItem, archiveCensus, monthlyCensus, careReference, createLocalAccount, authenticateLocal, deactivateLocalAccount } from '../management.js';
const admin={id:'admin',name:'Administrador teste',role:'admin',active:true};
const nurse={id:'nurse',name:'Enfermeiro teste',role:'nurse',active:true};
function setup(){const db=emptyManagement();for(const shift of ['day','night'])saveAnchor(db,admin,{shift,effectiveFrom:'2026-01-01',anchorDate:'2026-01-01'});return db;}
function person(db,data={}){return savePerson(db,admin,{name:'Técnico de teste',role:'tech',team:'dayA',post:'A',...data});}
function scale(data={}){return {date:'2026-01-01',shift:'day',staff:[{slot:1,active:true,role:'tech',name:'Técnico teste'}],beds:BEDS.map((b,i)=>({...b,status:i<2?'occupied':'vacant',fugulin:i===0?12:null})),assignment:{'201A':1,'201B':1},nurses:{A:'Enfermeiro teste',B:''},supportStaff:[],demo:false,...data};}

test('12×36: A ímpar em janeiro vira par em fevereiro, conservando 48h entre inícios de plantões',()=>{
 const db=setup();assert.equal(groupForDate(db,'2026-01-31','day'),'A');assert.equal(groupForDate(db,'2026-02-01','day'),'B');assert.equal(groupForDate(db,'2026-02-02','day'),'A');
 assert.equal(groupForDate(db,'2026-03-02','day'),'A');assert.equal(groupForDate(db,'2026-04-02','day'),'B');
 const dates=[...monthDates('2026-01'),...monthDates('2026-02'),...monthDates('2026-03')].filter(d=>groupForDate(db,d,'day')==='A');
 for(let i=1;i<dates.length;i++)assert.equal(civilDate(dates[i])-civilDate(dates[i-1]),2*86400000);
});
test('diurno e noturno têm referências independentes; nova vigência não muda meses anteriores',()=>{
 const db=setup();saveAnchor(db,admin,{shift:'night',effectiveFrom:'2026-01-01',anchorDate:'2026-01-02'});
 assert.equal(groupForDate(db,'2026-01-01','day'),'A');assert.equal(groupForDate(db,'2026-01-01','night'),'B');
 saveAnchor(db,admin,{shift:'day',effectiveFrom:'2026-03-01',anchorDate:'2026-03-01'});
 assert.equal(groupForDate(db,'2026-01-31','day'),'A');assert.equal(groupForDate(db,'2026-03-01','day'),'A');assert.equal(groupForDate(db,'2026-03-02','day'),'B');
});
test('datas civis rejeitam rolagem silenciosa; ano bissexto e virada de ano respeitados',()=>{
 assert.equal(civilDate('2026-02-30'),null);assert.equal(monthDates('2028-02').length,29);assert.equal(monthDates('2027-02').length,28);assert.deepEqual(monthDates('2026-13'),[]);
 const db=emptyManagement();assert.equal(groupForDate(db,'2026-01-01','day'),null);
 saveAnchor(db,admin,{shift:'day',effectiveFrom:'2026-12-01',anchorDate:'2026-12-31'});
 assert.equal(groupForDate(db,'2027-01-01','day'),'B');assert.equal(groupForDate(db,'2027-01-02','day'),'A');
});
test('enfermeiro não altera pessoas, referências, folgas, férias, extras ou remove lançamentos',()=>{
 const db=setup(),p=person(db),before=JSON.stringify(db);
 const calls=[()=>savePerson(db,nurse,{name:'Indevido',role:'tech',team:'nightB'}),()=>saveAnchor(db,nurse,{shift:'day',effectiveFrom:'2026-01-01',anchorDate:'2026-01-02'}),()=>saveAbsence(db,nurse,{personId:p.id,kind:'off',start:'2026-01-01',end:'2026-01-01'}),()=>saveExtra(db,nurse,{personId:p.id,date:'2026-01-02',shift:'day'}),()=>removeRosterItem(db,nurse,'extras','x')];
 for(const call of calls)assert.throws(call,/Somente o administrador/);assert.equal(JSON.stringify(db),before);
});
test('folgas e férias inclusivas substituem previsão sem mudar ciclo dos dias seguintes',()=>{
 const db=setup(),p=person(db);saveAbsence(db,admin,{personId:p.id,kind:'vacation',start:'2026-01-03',end:'2026-01-09'});
 for(const d of ['03','05','09'])assert.equal(personStatus(db,p,'2026-01-'+d,'day').code,'vacation');
 assert.equal(personStatus(db,p,'2026-01-10','day').code,'rest');assert.equal(personStatus(db,p,'2026-01-11','day').code,'duty');
 saveAbsence(db,admin,{personId:p.id,kind:'off',start:'2026-01-11',end:'2026-01-11'});assert.equal(plannedTeam(db,'2026-01-11','day').length,0);
});
test('extra em dia de descanso ou no turno oposto inclui uma pessoa; não modifica turma',()=>{
 const db=setup(),p=person(db);saveExtra(db,admin,{personId:p.id,date:'2026-01-02',shift:'night'});
 assert.equal(plannedTeam(db,'2026-01-02','day').length,0);assert.equal(plannedTeam(db,'2026-01-02','night')[0].id,p.id);assert.equal(p.team,'dayA');
 assert.equal(personStatus(db,p,'2026-01-03','day').code,'duty');assert.throws(()=>saveExtra(db,admin,{personId:p.id,date:'2026-01-02',shift:'night'}),/Já existe/);
});
test('extra 24h inclui diurno e noturno da mesma data, uma única vez por turno',()=>{
 const db=setup(),p=person(db);saveExtra(db,admin,{personId:p.id,date:'2026-01-01',shift:'both'});
 for(const shift of ['day','night']){const team=plannedTeam(db,'2026-01-01',shift);assert.equal(team.length,1);assert.equal(team[0].extra,true);}
 assert.equal(plannedTeam(db,'2026-01-02','night').length,0);assert.throws(()=>saveExtra(db,admin,{personId:p.id,date:'2026-01-01',shift:'night'}),/Já existe/);
});
test('conflitos entre ausências e extras são explícitos nas duas direções',()=>{
 const db=setup(),p=person(db),row=saveAbsence(db,admin,{personId:p.id,kind:'off',start:'2026-01-02',end:'2026-01-02'});
 assert.throws(()=>saveExtra(db,admin,{personId:p.id,date:'2026-01-02',shift:'both'}),/folga ou férias/);
 removeRosterItem(db,admin,'absences',row.id);saveExtra(db,admin,{personId:p.id,date:'2026-01-02',shift:'both'});
 assert.throws(()=>saveAbsence(db,admin,{personId:p.id,kind:'vacation',start:'2026-01-01',end:'2026-01-03'}),/Existe um extra/);
});
test('homônimos têm identidades diferentes; carregar previsão preserva atribuições e restrições de quem continua',()=>{
 const db=setup(),one=person(db),two=person(db);assert.notEqual(one.id,two.id);
 const current=scale({staff:[{registryId:one.id,slot:3,name:one.name,role:'tech',active:true,canEnteral:false,canBedridden:true},{registryId:two.id,slot:1,name:two.name,role:'tech',active:true,canEnteral:true,canBedridden:false}],assignment:{'201A':3,'201B':1}});
 const out=teamFromRoster(current,[{...one,extra:true}]);assert.equal(out.staff[0].canEnteral,false);assert.equal(out.staff[0].extra,true);assert.deepEqual(out.assignment,{'201A':1});assert.equal(out.staff.filter(s=>s.active).length,1);assert.deepEqual(current.assignment,{'201A':3,'201B':1});
});
test('relatório usa efetivos, não equipe prevista; ausência de escore não vira zero; zero técnicos não divide por zero',()=>{
 const db=setup();person(db);let r=archiveCensus(db,scale({staff:[]}),nurse);
 assert.equal(r.technicians,0);assert.equal(r.patients,2);assert.equal(r.fugulinTotal,12);assert.equal(r.classified,1);assert.equal(r.unclassified,1);assert.equal(r.patientsPerTech,null);assert.equal(r.fugulinPerTech,null);
 r=archiveCensus(db,scale({beds:BEDS.map(b=>({...b,status:'occupied',fugulin:null}))}),nurse);assert.equal(r.fugulinPerTech,null);
});
test('revisões atualizam uma data/turno, não duplicam censo; diurno e noturno ficam separados',()=>{
 const db=setup();archiveCensus(db,scale(),nurse);archiveCensus(db,scale(),admin);archiveCensus(db,scale({shift:'night'}),nurse);
 const report=monthlyCensus(db,'2026-01');assert.equal(report.recorded,2);assert.equal(report.missing,60);assert.equal(db.archive['2026-01-01|day'].revision,2);assert.equal(report.patientObservations,4);assert.equal(report.rows.filter(r=>r.missing).length,60);
});
test('razão mensal é ponderada pelas presenças; meses sem dados são distintos de registros com zero',()=>{
 const db=setup();archiveCensus(db,scale(),nurse);archiveCensus(db,scale({date:'2026-01-02',staff:Array.from({length:3},(_,i)=>({slot:i+1,active:true,role:'tech'}))}),nurse);
 let r=monthlyCensus(db,'2026-01','day');assert.equal(r.patientsPerTech,1);assert.equal(r.fugulinPerTech,6);
 r=monthlyCensus(db,'2026-02');assert.equal(r.recorded,0);assert.equal(r.patientsPerTech,null);assert.equal(r.missing,56);
});
test('dados demonstrativos não entram no mês e histórico conserva o autor depois de desativação',()=>{
 const db=setup();assert.throws(()=>archiveCensus(db,scale({demo:true}),nurse),/demonstração/);
 db.accounts=[{...admin},{...nurse,hash:'x',salt:'y'}];archiveCensus(db,scale(),nurse);deactivateLocalAccount(db,admin,nurse.id);
 assert.equal(db.archive['2026-01-01|day'].actor.name,nurse.name);assert.equal(db.accounts[1].active,false);assert.equal(db.accounts[1].hash,undefined);
});
test('referência Cofen por categoria soma carga de 24h, sinaliza incompletude e não altera o estado',()=>{
 const beds=[9,15,21,27,32,null].map((fugulin,i)=>({id:'201'+i,status:'occupied',fugulin})),before=JSON.stringify(beds),r=careReference(beds);
 assert.equal(r.hours,48);assert.equal(r.missing,1);assert.equal(r.complete,false);assert.equal(JSON.stringify(beds),before);
});
test('primeiro administrador exige senha; credenciais salgadas não guardam texto puro; enfermeiro não cria contas',async()=>{
 const db=emptyManagement();await assert.rejects(()=>createLocalAccount(db,null,{name:'Teste',login:'adm',password:'123'}),/pelo menos 10/);
 const user=await createLocalAccount(db,null,{name:'Teste',login:'Admin.Teste',password:'SenhaFicticia#2026'});assert.equal(user.role,'admin');assert.ok(user.salt);assert.equal(user.password,undefined);
 assert.equal((await authenticateLocal(db,'ADMIN.TESTE','SenhaFicticia#2026')).id,user.id);assert.equal(await authenticateLocal(db,'admin.teste','errada'),null);
 await assert.rejects(()=>createLocalAccount(db,nurse,{name:'Outro',login:'outro',password:'SenhaFicticia#2026'}),/Somente o administrador/);
 const second=await createLocalAccount(db,user,{name:'Teste 2',login:'outro',password:'SenhaFicticia#2026',role:'nurse'});assert.notEqual(second.hash,user.hash);deactivateLocalAccount(db,user,second.id);assert.equal(await authenticateLocal(db,'outro','SenhaFicticia#2026'),null);
});
