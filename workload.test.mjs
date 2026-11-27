import test from 'node:test';
import assert from 'node:assert/strict';
import { BEDS, bedInfo, careLoad, generateSchedule, statistics, validateSchedule } from '../engine.js';

function setup(ids,slots=[1,2]){
  const occupied=new Set(ids);
  return {shift:'day',assignment:{},staff:Array.from({length:9},(_,i)=>({slot:i+1,name:`Pessoa ${i+1}`,
    active:slots.includes(i+1),post:[1,2,3,4,9].includes(i+1)?'A':'B',role:'tech',sex:'female',canBedridden:true,canEnteral:true})),
    beds:BEDS.map(b=>({...b,status:occupied.has(b.id)?'occupied':'vacant',bedridden:false,surgicalPrep:false,
      bath:'no',sexRestriction:'any',isolation:'none',enteral:false,fugulin:null}))};
}
function assign(state,ids,slot,flags={}){for(const id of ids){state.assignment[id]=slot;Object.assign(state.beds.find(b=>b.id===id),flags);}}
function run(state,preserve=true){
  const out=generateSchedule(state,{preserve});assert.ok(out.ok,out.errors?.join('; '));
  assert.deepEqual(validateSchedule(state,out.assignment).errors,[]);
  return statistics(out.assignment,state.beds,state.staff,state.shift);
}

test('3 banhos + 3 acamados: redistribui com os preparos, mesmo preservando a escala anterior',()=>{
  const heavy=['202A','202B','204A'],prep=['201A','201B','205A'];
  const state=setup([...heavy,...prep]);
  assign(state,heavy,1,{bath:'yes',bedridden:true});assign(state,prep,2,{surgicalPrep:true});
  const before=statistics(state.assignment,state.beds,state.staff,state.shift);
  assert.deepEqual(before.map(r=>[r.baths,r.bedridden,r.surgicalPreps]),[[3,3,0],[0,0,3]]);
  const rows=run(state);
  for(const field of ['baths','bedridden','surgicalPreps','careLoad'])
    assert.ok(Math.max(...rows.map(r=>r[field]))-Math.min(...rows.map(r=>r[field]))<=1,field+': '+JSON.stringify(rows.map(r=>r[field])));
  assert.ok(rows.every(r=>r.patients===3));
  assert.ok(rows.every(r=>r.beds.every(id=>bedInfo(id).post==='A')));
});
test('preparo cirúrgico: distribui os preparos proporcionalmente dentro do mesmo posto',()=>{
  const ids=['201A','201B','202A','202B','203A','203B'];
  const state=setup(ids);assign(state,ids.slice(0,3),1,{surgicalPrep:true});assign(state,ids.slice(3),2);
  const rows=run(state);
  assert.deepEqual(rows.map(r=>r.surgicalPreps).sort(),[1,2]);
  assert.ok(rows.every(r=>r.patients===3));
});
test('cuidados: não transfere pacientes para outro posto para disfarçar desproporção',()=>{
  const a=['201A','202A','203A'],b=['209A','210A','211A'];
  const state=setup([...a,...b],[1,5]);assign(state,a,1,{surgicalPrep:true,bedridden:true});assign(state,b,5);
  const rows=run(state);
  assert.ok(rows.find(r=>r.slot===1).beds.every(id=>bedInfo(id).post==='A'));
  assert.ok(rows.find(r=>r.slot===5).beds.every(id=>bedInfo(id).post==='B'));
  assert.equal(rows.find(r=>r.slot===1).surgicalPreps,3);
  assert.equal(rows.find(r=>r.slot===5).surgicalPreps,0);
});
test('equilíbrio não viola a restrição de acamados, mesmo que 3 banhos + 3 acamados sejam inevitáveis',()=>{
  const heavy=['202A','202B','204A'],others=['201A','201B','205A'];
  const state=setup([...heavy,...others]);state.staff[1].canBedridden=false;
  assign(state,heavy,1,{bath:'yes',bedridden:true});assign(state,others,2,{surgicalPrep:true});
  const rows=run(state);
  assert.equal(rows.find(r=>r.slot===2).bedridden,0);
  assert.equal(rows.find(r=>r.slot===1).bedridden,3);
});
test('preparo e acamados continuam respeitando restrição por sexo e regra de extras da Escala 1',()=>{
  const ids=['201A','202A','203A','204A','205A','206A','223A','224A'];
  const state=setup(ids);state.staff[0].sex='male';
  state.beds.forEach(b=>{if(ids.includes(b.id)){b.surgicalPrep=true;b.bedridden=true;if(b.id==='202A')b.sexRestriction='female';}});
  const out=generateSchedule(state);assert.ok(out.ok,out.errors?.join('; '));
  assert.equal(out.assignment['202A'],2);assert.notEqual(out.assignment['206A'],1);
  assert.deepEqual(validateSchedule(state,out.assignment).errors,[]);
});
test('estatísticas contam preparos e carga somente de pacientes ocupados atribuídos',()=>{
  const state=setup(['201A']);assign(state,['201A'],1,{bath:'yes',bedridden:true,surgicalPrep:true});
  state.beds.find(b=>b.id==='201B').surgicalPrep=true;state.assignment['201B']=1;
  const row=statistics(state.assignment,state.beds,state.staff,state.shift).find(r=>r.slot===1);
  assert.equal(row.surgicalPreps,1);assert.equal(row.careLoad,3);
  assert.equal(careLoad({status:'vacant',bedridden:true,surgicalPrep:true,bath:'yes'},'day'),0);
});

test('mesmo 4 e 7 mantêm o posto cadastrado quando não estão no compartilhamento autorizado',()=>{
  const a=['201A','202A','203A'],b=['209A','210A','211A'];
  const state=setup([...a,...b],[4,7]);assign(state,a,4,{surgicalPrep:true});assign(state,b,7);
  const rows=run(state);
  assert.ok(rows.find(r=>r.slot===4).beds.every(id=>bedInfo(id).post==='A'));
  assert.ok(rows.find(r=>r.slot===7).beds.every(id=>bedInfo(id).post==='B'));
  const wrong={...state.assignment,...Object.fromEntries(a.map(id=>[id,7])),...Object.fromEntries(b.map(id=>[id,4]))};
  assert.ok(validateSchedule(state,wrong).errors.some(e=>e.includes('pertence ao Posto')));
});
test('8 técnicos: redistribui preparos entre os quatro do A sem mover o técnico do B',()=>{
  const vacant=new Set(['201B','204B','208B','210B','212A','214B','217B','220B','224A']);
  const blocked=new Set(['205B','216A','218B','223B']);
  const ids=BEDS.filter(b=>!vacant.has(b.id)&&!blocked.has(b.id)).map(b=>b.id);
  const state=setup(ids,[1,2,3,4,5,6,7,8]);state.beds.forEach(b=>b.bath='auto');
  const initial=generateSchedule(state);assert.ok(initial.ok,initial.errors?.join(';'));state.assignment=initial.assignment;
  const first=statistics(initial.assignment,state.beds,state.staff,state.shift).find(r=>r.slot===1);
  first.beds.slice(0,3).forEach(id=>state.beds.find(b=>b.id===id).surgicalPrep=true);
  const rows=run(state);
  for(const r of rows){const person=state.staff.find(s=>s.slot===r.slot);assert.ok(r.beds.every(id=>bedInfo(id).post===person.post));}
  assert.ok(rows.filter(r=>r.posts.A).every(r=>r.surgicalPreps<=1));
  assert.equal(rows.filter(r=>r.posts.B).reduce((sum,r)=>sum+r.surgicalPreps,0),0);
});
