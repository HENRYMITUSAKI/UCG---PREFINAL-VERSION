import test from 'node:test';
import assert from 'node:assert/strict';
import { BEDS, bedInfo } from '../engine.js';
import { nurseRoles, nurseNames, generateNurseAssignment, groupedBeds, remapStaffAfterRemoval, addStaffMember, printScaleForPage } from '../planning.js';

const beds=()=>BEDS.map(b=>({...b,status:'occupied'}));
const staff=()=>Array.from({length:9},(_,i)=>({slot:i+1,name:`Pessoa ${i+1}`,active:i<7,
  post:[1,2,3,4,9].includes(i+1)?'A':'B',role:'tech',sex:i===6?'female':'male',canEnteral:i!==6,canBedridden:true}));

test('enfermeiros: configurações de 2, 3 e 4 e nomes preservados por área',()=>{
  assert.deepEqual(nurseRoles(2).map(n=>n.post),['A','B']);
  assert.deepEqual(nurseRoles(3).map(n=>n.post),['A','B','AB']);
  assert.deepEqual(nurseRoles(4).map(n=>n.post),['A','A','B','B']);
  assert.equal(nurseNames({A:'Henrique',B:'Carolina'}).A,'Henrique');
  assert.equal(nurseNames({A:12}).A,'');
});
test('enfermeiros: todos os ocupados e vagos entram uma vez; bloqueados ficam de fora',()=>{
  const data=beds();data[0].status='vacant';data[4].status='blocked';data[8].status='isolation-blocked';
  for(const count of [2,3,4]){
    const assignment=generateNurseAssignment(data,count),roles=nurseRoles(count);
    assert.equal(Object.keys(assignment).length,44);
    assert.ok(assignment[data[0].id]);assert.ok(!assignment[data[4].id]);assert.ok(!assignment[data[8].id]);
    for(const [id,roleId] of Object.entries(assignment)){
      const role=roles.find(n=>n.id===roleId);assert.ok(role);
      assert.ok(role.post==='AB'||role.post===bedInfo(id).post);
    }
  }
});
test('3 enfermeiros: rotina A 201–208, B 209–216 e AB na transição',()=>{
  const assignment=generateNurseAssignment(beds(),3);
  for(const b of BEDS){
    const expected=b.room<=208?'A':b.post==='B'&&b.room<=216?'B':'AB';
    assert.equal(assignment[b.id],expected,b.id);
  }
});
test('3 enfermeiros: A pode absorver 224 e 223 para equilibrar após bloqueios',()=>{
  const data=beds().map(b=>({...b,status:b.room<=204?'blocked':'occupied'}));
  const assignment=generateNurseAssignment(data,3);
  assert.equal(assignment['224A'],'A');assert.equal(assignment['223A'],'A');
  const totals=nurseRoles(3).map(n=>Object.values(assignment).filter(id=>id===n.id).length);
  assert.ok(Math.max(...totals)-Math.min(...totals)<=2,JSON.stringify(totals));
});
test('admissões: quem recebe mais vagos fica com menos pacientes, equilibrando a cobertura',()=>{
  const data=beds().map(b=>({...b,status:(b.post==='A'&&b.room>=220)||(b.post==='B'&&b.room>=217)?'vacant':'occupied'}));
  const assignment=generateNurseAssignment(data,3);
  const summary=nurseRoles(3).map(n=>({id:n.id,load:data.filter(b=>assignment[b.id]===n.id).length,
    patients:data.filter(b=>assignment[b.id]===n.id&&b.status==='occupied').length,
    vacant:data.filter(b=>assignment[b.id]===n.id&&b.status==='vacant').length}));
  const ab=summary.find(n=>n.id==='AB'),a=summary.find(n=>n.id==='A');
  assert.ok(ab.vacant>a.vacant);assert.ok(ab.patients<a.patients);
  assert.ok(Math.max(...summary.map(n=>n.load))-Math.min(...summary.map(n=>n.load))<=2);
});
test('4 enfermeiros: duas divisões por posto, equilibradas sem espalhar quartos',()=>{
  const assignment=generateNurseAssignment(beds(),4);
  for(const [first,second] of [['A','A2'],['B','B2']]){
    const n1=Object.values(assignment).filter(n=>n===first).length,n2=Object.values(assignment).filter(n=>n===second).length;
    assert.ok(Math.abs(n1-n2)<=2);
  }
  assert.ok(BEDS.every(b=>assignment[b.id+'']===assignment[b.room+(b.id.endsWith('A')?'B':'A')]));
});
test('enfermeiros: ajuste manual persiste só para áreas e leitos elegíveis',()=>{
  const data=beds();data.find(b=>b.id==='201B').status='blocked';
  const assignment=generateNurseAssignment(data,3,{'201A':'AB','201B':'A','209A':'A','202A':'B2'});
  assert.equal(assignment['201A'],'AB');assert.equal(assignment['201B'],undefined);
  assert.notEqual(assignment['209A'],'A');assert.notEqual(assignment['202A'],'B2');
});
test('leitos: ordem numérica e A/B juntos, sem repetição',()=>{
  assert.deepEqual(groupedBeds(['224B','201B','201A','209A','224A','209A']),['201AB','209A','224AB']);
});
test('roda: 7 assume 1, de 2 a 6 permanecem, posição 7 inativa',()=>{
  const before=staff(),result=remapStaffAfterRemoval(before,1),after=result.staff;
  assert.equal(result.replacementSlot,7);assert.equal(after[0].name,'Pessoa 7');assert.equal(after[0].slot,1);
  assert.equal(after[0].post,'A');assert.equal(after[0].sex,'female');assert.equal(after[0].canEnteral,false);
  assert.equal(after[6].name,'Pessoa 1');assert.equal(after[6].active,false);
  for(let i=1;i<=5;i++)assert.deepEqual(after[i],before[i]);
  assert.equal(before[0].name,'Pessoa 1');assert.equal(before[6].active,true);
  assert.equal(after.filter(s=>s.active).length,6);
});
test('roda: usa última posição ativa, preenche outro número e aceita saída da última',()=>{
  const data=staff();data[8].active=true;
  const result=remapStaffAfterRemoval(data,4);
  assert.equal(result.replacementSlot,9);assert.equal(result.staff[3].name,'Pessoa 9');
  const last=remapStaffAfterRemoval(staff(),7);
  assert.equal(last.replacementSlot,null);assert.equal(last.staff[6].active,false);
  assert.deepEqual(last.staff.slice(0,6),staff().slice(0,6));
});

test('folha única: preserva todo o conteúdo e escolhe a maior escala que cabe na área A4',()=>{
  const width=281*96/25.4-2,height=192*96/25.4-4;
  for(const naturalHeight of [400,700,950,1400,2200]){
    const measure=w=>({width:w,height:naturalHeight*.45+naturalHeight*.55*(width/w)});
    const scale=printScaleForPage(width,height,measure),size=measure(width/scale);
    assert.ok(scale>0&&scale<=1);assert.ok(size.height*scale<=height+.001);
    assert.ok(size.width*scale<=width+.5);
    if(scale<.999){const larger=scale+.00005;assert.ok(measure(width/larger).height*larger>height,'deve preservar a maior leitura possível');}
  }
});
test('folha única: considera conteúdo largo para evitar corte lateral',()=>{
  const width=1060,height=720;
  const measure=w=>({width:Math.max(w,1800),height:300});
  const scale=printScaleForPage(width,height,measure);
  assert.ok(scale<1);assert.ok(measure(width/scale).width*scale<=width+.5);
});

test('entrada: preenche a Escala 8 e conserva os profissionais existentes',()=>{
  const before=staff(),details={name:'Nova técnica',post:'B',sex:'female',canEnteral:false,canBedridden:true,pcrRole:'C'};
  const out=addStaffMember(before,details);
  assert.ok(out.ok);assert.equal(out.addedSlot,8);assert.equal(out.staff.filter(s=>s.active).length,8);
  assert.deepEqual(out.staff.slice(0,7),before.slice(0,7));assert.equal(before[7].active,false);
  assert.equal(out.staff[7].name,'Nova técnica');assert.equal(out.staff[7].pcrRole,'C');assert.equal(out.staff[7].canEnteral,false);
});
test('entrada: cria uma nova posição quando as nove existentes já estão ocupadas',()=>{
  const before=staff().map(s=>({...s,active:true})),out=addStaffMember(before,{name:'Técnico 10',post:'B',sex:'male'});
  assert.ok(out.ok);assert.equal(out.addedSlot,10);assert.equal(out.staff.length,10);assert.equal(out.staff[9].post,'B');
  assert.equal(before.length,9);
});
test('retorno: pessoa cadastrada assume a próxima escala, com perfil e posto explícitos',()=>{
  const before=staff(),out=addStaffMember(before,{name:'Retorno da 9',post:'A',sex:'female',pcrRole:'B'},{existingSlot:9});
  assert.ok(out.ok);assert.equal(out.addedSlot,8);assert.equal(out.staff[7].name,'Retorno da 9');assert.equal(out.staff[7].post,'A');
  assert.equal(out.staff[7].pcrRole,'B');assert.equal(out.staff[8].active,false);
});
test('entrada inválida não altera presença nem cadastro',()=>{
  const before=staff(),copy=JSON.stringify(before);
  assert.equal(addStaffMember(before,{name:'',post:'A',sex:'female'}).ok,false);
  assert.equal(addStaffMember(before,{name:'Nome',post:'A',sex:''}).ok,false);
  assert.equal(addStaffMember(before,{name:'Nome',post:'A',sex:'male'},{existingSlot:2}).ok,false);
  assert.equal(JSON.stringify(before),copy);
});

test('retorno preserva a categoria de apoio ou enfermeiro de cobertura cadastrada',()=>{
  for(const role of ['support','nurse']){
    const before=staff();before[8].role=role;
    const out=addStaffMember(before,{name:'Profissional de cobertura',post:'B',sex:'female'},{existingSlot:9});
    assert.ok(out.ok);assert.equal(out.staff.find(s=>s.slot===out.addedSlot).role,role);
  }
});
