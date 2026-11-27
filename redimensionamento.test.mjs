import test from 'node:test';
import assert from 'node:assert/strict';
import { BEDS, bedInfo, canAttend, bathLimit, generateSchedule, redistributeDepartingPatients, validateSchedule, statistics } from '../engine.js';
import { normalizeStaffSlots, remapStaffAfterRemoval, remapAssignment } from '../planning.js';

function example(count=8){return {shift:'day',assignment:{},
  staff:Array.from({length:9},(_,i)=>({slot:i+1,name:`Pessoa ${i+1}`,active:i<count,role:'tech',
    post:i<4||i===8?'A':'B',sex:'male',canBedridden:true,canEnteral:true,pcrRole:'',duty:''})),
  beds:BEDS.map(b=>({...b,status:'occupied',sexRestriction:'any',bath:'no',isolation:'none',bedridden:false,enteral:false}))};}

function legalAssigned(state,out){
  const checked=validateSchedule(state,out.assignment,{partial:true});
  assert.deepEqual(checked.errors,[],checked.errors.join('; '));
  const rows=statistics(out.assignment,state.beds,state.staff,state.shift);
  assert.ok(rows.every(r=>r.patients<=7&&r.baths<=bathLimit(state.staff)));
  for(const [id,slot] of Object.entries(out.assignment))assert.ok(canAttend(state.beds.find(b=>b.id===id),state.staff.find(s=>s.slot===slot)));
}

test('um paciente sem profissional elegível não descarta os demais pacientes',()=>{
  const state=example();state.beds.find(b=>b.id==='202B').sexRestriction='female';
  const out=generateSchedule(state);
  assert.equal(out.ok,false);assert.equal(out.partial,true);
  assert.ok(Object.keys(out.assignment).length>=40);
  assert.equal(out.assignment['202B'],undefined);assert.ok(out.unassigned.includes('202B'));
  legalAssigned(state,out);
});

test('capacidade insuficiente: preenche as posições possíveis sem exceder sete pacientes',()=>{
  const state=example(0);state.staff.forEach(s=>s.active=[2,5].includes(s.slot));
  const out=generateSchedule(state);
  assert.equal(out.ok,false);assert.equal(Object.keys(out.assignment).length,14);assert.equal(out.unassigned.length,32);
  legalAssigned(state,out);
});

test('banhos acima da capacidade: distribui 24 e mantém o limite de três com oito técnicos',()=>{
  const state=example();state.beds.forEach(b=>b.bath='yes');
  const out=generateSchedule(state);
  assert.equal(out.ok,false);assert.equal(Object.keys(out.assignment).length,24);
  legalAssigned(state,out);
});

test('distribuição parcial ímpar preserva postos e proporcionalidade dos compartilhados',()=>{
  const state=example(7);state.beds.find(b=>b.id==='202B').sexRestriction='female';
  const out=generateSchedule(state);
  assert.ok(Object.keys(out.assignment).length>=35);assert.equal(out.assignment['202B'],undefined);
  legalAssigned(state,out);
});

test('nenhum profissional ativo: retorna todos os pendentes sem exceção de execução',()=>{
  const state=example(0),out=generateSchedule(state);
  assert.equal(out.ok,false);assert.deepEqual(out.assignment,{});assert.equal(out.unassigned.length,46);
});

test('oito para sete: a última pessoa preenche a Escala 2 e seus pacientes acompanham a pessoa',()=>{
  const state=example();state.staff[7].pcrRole='D';
  const moved=remapStaffAfterRemoval(state.staff,2);
  assert.deepEqual(moved.staff.filter(s=>s.active).map(s=>s.slot),[1,2,3,4,5,6,7]);
  assert.equal(moved.staff[1].name,'Pessoa 8');assert.equal(moved.staff[1].pcrRole,'D');
  assert.deepEqual(remapAssignment({'201A':2,'209A':8,'203A':3},moved.slotMap),{'209A':2,'203A':3});
});

test('configurações antigas com lacunas também são normalizadas preservando a identidade',()=>{
  const state=example();state.staff[1].active=false;
  const normalized=normalizeStaffSlots(state.staff);
  assert.deepEqual(normalized.staff.filter(s=>s.active).map(s=>s.slot),[1,2,3,4,5,6,7]);
  assert.equal(normalized.slotMap[8],2);assert.equal(normalized.slotMap[2],undefined);
});

test('redistribuição de quem saiu mantém os outros pacientes e não alcança pendências anteriores',()=>{
  const state=example(0);state.staff.forEach(s=>s.active=[1,2,5,6].includes(s.slot));
  state.beds.forEach(b=>b.status=['201A','201B','202A','209A','209B'].includes(b.id)?'occupied':'vacant');
  state.assignment={'201B':1,'209A':5};
  const out=redistributeDepartingPatients(state,['201A','209B']);
  assert.equal(out.assignment['201B'],1);assert.equal(out.assignment['209A'],5);
  assert.ok(out.assignment['201A']);assert.ok(out.assignment['209B']);assert.equal(out.assignment['202A'],undefined);
  assert.deepEqual(state.assignment,{'201B':1,'209A':5},'A busca não deve modificar a entrada');
  legalAssigned(state,out);
});

test('redistribuição pontual aproveita a capacidade livre sem mover os pacientes existentes',()=>{
  const state=example(0);state.staff.forEach(s=>s.active=[2,5].includes(s.slot));
  const a=state.beds.filter(b=>bedInfo(b.id).post==='A').slice(0,9),b=state.beds.filter(b=>bedInfo(b.id).post==='B').slice(0,9);
  state.beds.forEach(bed=>bed.status=[...a,...b].some(x=>x.id===bed.id)?'occupied':'vacant');
  state.assignment=Object.fromEntries([...a.slice(0,6).map(x=>[x.id,2]),...b.slice(0,6).map(x=>[x.id,5])]);
  const before={...state.assignment},out=redistributeDepartingPatients(state,[...a.slice(6),...b.slice(6)].map(x=>x.id));
  for(const [id,slot] of Object.entries(before))assert.equal(out.assignment[id],slot);
  assert.equal(Object.keys(out.assignment).length,14);assert.equal(out.unassigned.length,4);
  legalAssigned(state,out);
});

test('equipe ampliada com dez técnicos distribui os 46 pacientes com postos separados',()=>{
  const state=example(9);state.staff.push({slot:10,name:'Pessoa 10',active:true,role:'tech',post:'B',sex:'female',canEnteral:true,canBedridden:true});
  const out=generateSchedule(state);assert.ok(out.ok,out.errors?.join('; '));
  assert.equal(Object.keys(out.assignment).length,46);legalAssigned(state,out);
  assert.ok(statistics(out.assignment,state.beds,state.staff,state.shift).every(r=>!r.posts.A||!r.posts.B));
});
