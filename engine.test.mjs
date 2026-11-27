import test from 'node:test';
import assert from 'node:assert/strict';
import { BEDS, POST_A, POST_B, bedInfo, bathApplies, bathLimit, canAttend, generateSchedule, validateSchedule, statistics } from '../engine.js';

function example() {
  const vacant=new Set(['201B','204B','208B','210B','212A','214B','217B','220B','224A']);
  const blocked=new Set(['205B','216A']);
  const blockedIsolation=new Set(['218B','223B']);
  const bedridden=new Set(['202A','207B','209A','211B','215B','219A','221B','224B']);
  const enteral=new Set(['206B','209B','220A']);
  return {shift:'day',assignment:{},staff:Array.from({length:9},(_,i)=>({
    slot:i+1,name:`Profissional ${i+1}`,active:i<7,role:'tech',
    sex:[2,5,6].includes(i+1)?'female':'male',
    canBedridden:i!==2,canEnteral:i!==2
  })),beds:BEDS.map(b=>({id:b.id,
    status:vacant.has(b.id)?'vacant':blocked.has(b.id)?'blocked':blockedIsolation.has(b.id)?'isolation-blocked':'occupied',
    bedridden:bedridden.has(b.id),enteral:enteral.has(b.id),sexRestriction:b.id==='202B'?'female':'any',isolation:'none',bath:'auto'
  }))};
}

test('layout: 46 leitos, com quarto 213 excluído', () => {
  assert.equal(BEDS.length,46);
  assert.equal(POST_A.length,13);assert.equal(POST_B.length,10);
  assert.equal(BEDS.filter(b=>b.post==='A').length,26);
  assert.equal(BEDS.filter(b=>b.post==='B').length,20);
  assert.ok(BEDS.every(b=>b.room!==213));
  assert.equal(bedInfo('220A').post,'A');assert.equal(bedInfo('218B').post,'B');
});

test('banhos: par no diurno, ímpar no noturno, com exceção explícita',()=>{
  assert.equal(bathApplies({id:'202A',status:'occupied',bath:'auto'},'day'),true);
  assert.equal(bathApplies({id:'201B',status:'occupied',bath:'auto'},'day'),false);
  assert.equal(bathApplies({id:'201B',status:'occupied',bath:'auto'},'night'),true);
  assert.equal(bathApplies({id:'201B',status:'occupied',bath:'yes'},'day'),true);
  assert.equal(bathApplies({id:'202A',status:'occupied',bath:'no'},'day'),false);
  assert.equal(bathApplies({id:'202A',status:'blocked',bath:'yes'},'day'),false);
});

test('demonstração: Escala 1 conserva leitos habituais e extras restritos, e divisão ímpar somente em Escalas 4/7',()=>{
  const s=example();const r=generateSchedule(s);
  assert.ok(r.ok,r.errors?.join('; '));s.assignment=r.assignment;
  const v=validateSchedule(s);
  assert.deepEqual(v.errors,[]);
  const rows=statistics(s.assignment,s.beds,s.staff,s.shift);
  assert.ok(rows.every(x=>x.patients<=7&&x.baths<=4));
  assert.ok(rows.find(x=>x.slot===1).beds.some(id=>['201','202','203','204','205'].includes(id.slice(0,3))));
  assert.ok(rows.find(x=>x.slot===1).beds.every(id=>['201','202','203','204','205'].includes(id.slice(0,3)) || ['223A','223B','224A','224B'].includes(id)));
  const shared=rows.filter(x=>x.posts.A&&x.posts.B);
  assert.equal(shared.length,1,'deve tentar um único compartilhado antes de usar dois');
  assert.ok(shared.every(x=>[4,7].includes(x.slot)));
  assert.ok(shared.every(x=>Math.abs(x.posts.A-x.posts.B)<=1),JSON.stringify(shared.map(x=>x.posts)));
  // Escala 1 pode assumir os habituais (201 a 205), mais somente 223/224 como extras.
  assert.ok(rows.find(x=>x.slot===1).patients>=1);
  for(const b of s.beds){
    if(b.status!=='occupied')assert.equal(s.assignment[b.id],undefined);
    else assert.ok(canAttend(b,s.staff.find(x=>x.slot===s.assignment[b.id])));
  }
});

test('8 técnicos: postos rigorosamente separados, sem quarto banho',()=>{
  const s=example();s.staff.find(x=>x.slot===8).active=true;
  assert.equal(bathLimit(s.staff),3);
  const r=generateSchedule(s);
  assert.ok(r.ok,r.errors?.join('; '));s.assignment=r.assignment;
  assert.deepEqual(validateSchedule(s).errors,[]);
  const rows=statistics(s.assignment,s.beds,s.staff,s.shift);
  assert.ok(rows.every(x=>!x.posts.A||!x.posts.B));
  assert.ok(rows.every(x=>x.baths<=3));
  assert.ok(rows.find(x=>x.slot===1).beds.every(id=>['201','202','203','204','205'].includes(id.slice(0,3)) || ['223A','223B','224A','224B'].includes(id)));
});

test('remanejamento de técnico para equipe par não divide nenhum posto',()=>{
  const s=example();s.assignment=generateSchedule(s).assignment;
  s.staff.find(p=>p.slot===7).active=false;
  const after=generateSchedule(s,{preserve:true});
  assert.ok(after.ok,after.errors?.join('; '));s.assignment=after.assignment;
  const checked=validateSchedule(s);
  assert.deepEqual(checked.errors,[]);
  assert.ok(checked.warnings.some(x=>x.includes('mínimo habitual')));
  assert.ok(!Object.values(s.assignment).includes(7));
  const rows=statistics(s.assignment,s.beds,s.staff,s.shift);
  assert.ok(rows.every(x=>!x.posts.A||!x.posts.B));
});

test('exceção de quatro banhos permitida só com menos de 8 técnicos',()=>{
  const s=example();s.beds.forEach(b=>b.status='occupied');
  assert.equal(bathLimit(s.staff),4);
  const out=generateSchedule(s);
  assert.ok(out.ok,out.errors?.join('; '));s.assignment=out.assignment;
  assert.deepEqual(validateSchedule(s).errors,[]);
  assert.ok(statistics(s.assignment,s.beds,s.staff,s.shift).some(r=>r.baths===4));
  s.staff.find(x=>x.slot===8).active=true;
  assert.equal(bathLimit(s.staff),3);
  const old=validateSchedule(s);
  assert.ok(old.errors.some(e=>e.includes('banhos')));
});

test('somente homem e somente mulher são ambas restrições obrigatórias',()=>{
  const s=example();
  const female=s.beds.find(x=>x.id==='202B');
  const male=s.beds.find(x=>x.id==='206A');male.sexRestriction='male';
  assert.equal(canAttend(female,s.staff.find(x=>x.sex==='male')),false);
  assert.equal(canAttend(male,s.staff.find(x=>x.sex==='female')),false);
  assert.equal(canAttend(male,s.staff.find(x=>x.sex==='male'&&x.slot!==1)),true);
  s.staff.forEach(p=>p.sex='male');
  const out=generateSchedule(s);
  assert.equal(out.ok,false);
  assert.ok(out.errors.some(x=>x.includes('202B')));
});

test('validação automática restringe leitos extras da Escala 1, mas manual não bloqueia',()=>{
  const s=example();s.assignment=generateSchedule(s).assignment;
  // 209A está ocupado no Posto B: não é habitual nem extra permitido.
  s.assignment['209A']=1;
  assert.ok(validateSchedule(s).errors.some(e=>e.includes('209A')));
  const manual=validateSchedule(s,s.assignment,{manual:true});
  assert.deepEqual(manual.errors,[]);
  assert.ok(manual.warnings.some(e=>e.includes('209A')));
  assert.ok(manual.overrides.some(e=>e.includes('209A')));
});

test('edição manual aceita inclusive restrição de sexo, desequilíbrio e leito sem responsável, sinalizando tudo',()=>{
  const s=example();const out=generateSchedule(s);assert.ok(out.ok);
  s.assignment={...out.assignment,'202B':1}; // 202B requer profissional mulher e Escala 1 é homem
  delete s.assignment['203A'];
  const manual=validateSchedule(s,s.assignment,{manual:true});
  assert.deepEqual(manual.errors,[]);
  assert.ok(manual.warnings.some(x=>x.includes('202B')));
  assert.ok(manual.warnings.some(x=>x.includes('203A')));
  assert.ok(validateSchedule(s).errors.length>=2);
});

test('se Escala 4 está ausente, Escala 7 é a única autorizada a dividir com equipe ímpar',()=>{
  const s=example();s.staff.find(x=>x.slot===4).active=false;s.staff.find(x=>x.slot===8).active=true;
  // Cobertura explicitamente designada ao A; o motor não muda o posto sozinho.
  s.staff.find(x=>x.slot===8).post='A';
  // 7 ativos: 1,2,3,5,6,7,8; 7 precisa ser o compartilhado.
  const out=generateSchedule(s); assert.ok(out.ok,out.errors?.join('; '));
  const rows=statistics(out.assignment,s.beds,s.staff,s.shift);
  const shared=rows.filter(x=>x.posts.A&&x.posts.B);
  assert.deepEqual(shared.map(x=>x.slot),[7]);
});

test('validação recusa divisão dos postos com número par de técnicos',()=>{
  const s=example();s.staff.find(x=>x.slot===8).active=true;
  const r=generateSchedule(s);assert.ok(r.ok,r.errors?.join('; '));s.assignment=r.assignment;
  // Um técnico do A recebe por engano leito do B.
  const rows=statistics(s.assignment,s.beds,s.staff,s.shift);
  const a=rows.find(x=>x.slot!==1&&x.posts.A>0);
  const bbed=s.beds.find(x=>x.status==='occupied'&&bedInfo(x.id).post==='B'&&canAttend(x,s.staff.find(y=>y.slot===a.slot)));
  assert.ok(bbed);
  s.assignment[bbed.id]=a.slot;
  assert.ok(validateSchedule(s).errors.some(e=>e.includes('proibido compartilhar')));
});

test('posto de referência impede deslocar uma escala inteira para o outro posto',()=>{
  const s=example();s.beds.forEach(b=>{b.status=b.id==='209A'?'occupied':'vacant';b.bedridden=false;b.bath='no';});
  s.staff.forEach(p=>{p.active=p.slot===2;p.post='A';});
  assert.equal(generateSchedule(s).ok,false);
  s.assignment={'209A':2};assert.ok(validateSchedule(s).errors.some(x=>x.includes('pertence ao Posto A')));
  assert.equal(validateSchedule(s,s.assignment,{manual:true}).errors.length,0);
  s.staff[1].post='B';assert.equal(generateSchedule(s).ok,true);
});

test('Fugulin alto não rompe postos, elegibilidade e limites, nem ignora acamados',()=>{
  const s=example();s.beds.forEach((b,i)=>b.fugulin=i%2?36:9);
  const out=generateSchedule(s);assert.ok(out.ok,out.errors?.join('; '));
  assert.deepEqual(validateSchedule(s,out.assignment).errors,[]);
  for(const b of s.beds.filter(b=>b.status==='occupied')){
    const p=s.staff.find(p=>p.slot===out.assignment[b.id]);
    if(![4,7].includes(p.slot))assert.equal(bedInfo(b.id).post,[1,2,3,9].includes(p.slot)?'A':'B');
    if(b.bedridden)assert.ok(p.canBedridden);
  }
});
