import test from 'node:test';import assert from 'node:assert/strict';import vm from 'node:vm';import fs from 'node:fs';
function app(initial=null){
 const handlers={},store=initial?{'escala-enfermagem-diaria-v1':JSON.stringify(initial)}:{};const root={innerHTML:'',addEventListener:(name,fn)=>{(handlers[name]??=[]).push(fn);}};
 store['ucg-escala-management-v2']=JSON.stringify({schema:2,accounts:[{id:'test-user',name:'Enfermeiro do teste',role:'nurse',active:true}]});
 const context=vm.createContext({crypto,document:{querySelector:s=>s==='#app'?root:null,addEventListener(){}},window:{addEventListener(){},print(){context.printed++;}},sessionStorage:{getItem:()=> 'test-user'},localStorage:{getItem:k=>store[k]??null,setItem:(k,v)=>store[k]=v},setTimeout:()=>1,clearTimeout(){},confirm:()=>{throw Error('Unexpected confirmation blocking editing or printing');},console,printed:0});
 const html=fs.readFileSync(new URL('../index.html',import.meta.url),'utf8');vm.runInContext(html.match(/<script>([\s\S]*?)<\/script>/)[1],context);
 return {context,root,run:code=>vm.runInContext(code,context),click:dataset=>handlers.click[0]({target:{closest:sel=>sel==='[data-action]'?{dataset}:null}}),change:target=>handlers.change[0]({target}),handlers};
}
test('enfermeiro consulta calendário, mas não recebe formulário de edição prévia ou administração',()=>{
 const a=app();a.run('ui.view="roster";render()');assert.match(a.root.innerHTML,/Consulta · cadastro restrito ao administrador/);
 assert.doesNotMatch(a.root.innerHTML,/data-v2-form="(?:person|anchor|absence|extra|account)"/);
 assert.doesNotMatch(a.root.innerHTML,/data-v2-action="extra-person"/);
 a.run('ui.view="admin";render()');assert.match(a.root.innerHTML,/Acesso restrito/);assert.doesNotMatch(a.root.innerHTML,/data-v2-form="account"/);
});
test('sexo não informado permanece ausente no recarregamento e não satisfaz restrição clínica por sexo',()=>{
 const original=app().run('defaultState()');original.staff[0].sex='';original.staff[0].woman=false;
 const a=app(original);assert.equal(a.run('state.staff[0].sex'),'');
 assert.equal(a.run('canAttend({...state.beds[0],id:"201A",sexRestriction:"male",bedridden:false,enteral:false},state.staff[0])'),false);
 assert.equal(a.run('canAttend({...state.beds[0],id:"201A",sexRestriction:"female",bedridden:false,enteral:false},state.staff[0])'),false);
});
test('manual: livre, persistente, sem duplicação, impressão mesmo com pendências',()=>{
 const a=app();a.run('tryGenerate();openEditor()');
 a.click({action:'select-bed',id:'209A'});a.click({action:'move-selected',slot:'1'});
 assert.equal(a.run('state.assignment["209A"]'),1);
 assert.equal(a.run('ui.selectedBed'),null);
 assert.ok(a.run('state.manualOverride'));
 a.run('delete state.assignment["201A"];state.stale=true');
 a.click({action:'finalize-print'});assert.equal(a.context.printed,1);
 assert.match(a.root.innerHTML,/Leitos ocupados sem responsável/);
 assert.equal(a.run('JSON.parse(localStorage.getItem(STORAGE)).assignment["209A"]'),1);
});
test('arraste e destino usam a mesma transferência sem modal',()=>{
 const a=app();a.run('tryGenerate()');
 a.handlers.drop[0]({target:{closest:()=>({dataset:{dropSlot:'1'}})},preventDefault(){},dataTransfer:{getData:()=> '209A'}});
 assert.equal(a.run('state.assignment["209A"]'),1);assert.equal(a.run('ui.modal'),null);
});
test('preenchimento em lote, limpeza de dados antigos e Fugulin no relatório',()=>{
 const a=app();a.click({action:'select-post',post:'A'});
 assert.equal(a.run('ui.selectedBeds.size'),26);
 a.click({action:'bulk-status',status:'occupied'});
 assert.equal(a.run('state.beds.filter(b=>bedInfo(b.id).post==="A"&&b.status==="occupied").length'),26);
 a.change({dataset:{bed:'201A',bedField:'fugulin'},type:'number',value:'24'});
 assert.match(a.root.innerHTML,/Alta dependência \(1\):<\/strong> 201A/);
 a.change({dataset:{bed:'201A',bedField:'fugulin'},type:'number',value:'99'});
 assert.equal(a.run('state.beds.find(b=>b.id==="201A").fugulin'),24);
 a.click({action:'bed-status',id:'201A',status:'vacant'});
 assert.equal(a.run('state.beds.find(b=>b.id==="201A").fugulin'),null);
 assert.match(a.root.innerHTML,/Alta dependência \(0\)/);
});

test('enfermeiros: nomes, quantidade e ajustes salvos sem alterar a distribuição dos técnicos',()=>{
 const a=app();a.run('tryGenerate()');const technicians=a.run('JSON.stringify(state.assignment)');
 a.change({dataset:{nurseName:'A'},value:'Henrique Mitusaki'});
 a.change({dataset:{global:'nurseCount'},type:'select-one',value:'3'});
 assert.equal(a.run('state.nurseCount'),3);assert.equal(a.run('state.nurses.A'),'Henrique Mitusaki');
 a.click({action:'select-nurse-bed',id:'201A'});a.click({action:'move-nurse-bed',nurseId:'AB'});
 assert.equal(a.run('state.nurseOverrides["201A"]'),'AB');
 assert.equal(a.run('JSON.stringify(state.assignment)'),technicians);
 const loaded=app(a.run('JSON.parse(localStorage.getItem(STORAGE))'));
 assert.equal(loaded.run('state.nurseCount'),3);assert.equal(loaded.run('state.nurses.A'),'Henrique Mitusaki');
 assert.equal(loaded.run('nurseRows().find(n=>n.id==="AB").patients.includes("201A")'),true);
 loaded.click({action:'nurse-rebalance'});assert.equal(loaded.run('Object.keys(state.nurseOverrides).length'),0);
});
test('roda na interface: última assume a 1 e todos os outros profissionais ficam na posição',()=>{
 const a=app();a.run('tryGenerate()');
 const before=a.run('JSON.parse(JSON.stringify(state.staff))');
 a.run("removePerson(1,'Remanejamento')");
 assert.equal(a.run('state.staff[0].name'),before[6].name);assert.equal(a.run('state.staff[6].active'),false);
 for(let i=1;i<=5;i++)assert.equal(a.run(`JSON.stringify(state.staff[${i}])`),JSON.stringify(before[i]));
 assert.equal(a.run('Object.values(state.assignment).every(slot=>state.staff.some(s=>s.active&&s.slot===Number(slot)))'),true);
 assert.equal(a.run('state.history[0].state.staff[0].name'),before[0].name);
});
test('backup anterior ganha campos dos enfermeiros sem perder leitos nem técnicos',()=>{
 const original=app().run('defaultState()');delete original.nurseCount;delete original.nurses;delete original.nurseOverrides;
 original.staff[0].name='Nome anterior';original.assignment={'201A':1};
 const a=app(original);
 assert.equal(a.run('state.staff[0].name'),'Nome anterior');assert.equal(a.run('state.assignment["201A"]'),1);
 assert.equal(a.run('state.nurseCount'),4);assert.equal(a.run('state.beds.length'),46);
});
test('impressão contém enfermeiros em quadro separado e todos os leitos, inclusive sem técnico',()=>{
 const a=app();a.change({dataset:{nurseName:'A'},value:'Henrique Mitusaki'});
 a.run('state.nurseCount=2;state.beds.forEach(b=>{b.status="occupied";b.isolation="none";});state.assignment={"201A":1,"201B":1};render()');
 const sheet=a.run('printSheet()');
 assert.match(sheet,/sheet-nurses/);assert.match(sheet,/Henrique Mitusaki/);assert.match(sheet,/201AB/);
 assert.match(sheet,/Sem técnico \(44\)/);assert.match(sheet,/sheet-tech/);assert.match(sheet,/sheet-fugulin/);
 a.click({action:'finalize-print'});assert.equal(a.context.printed,1);
 assert.equal(a.run('state.stale'),true,'Imprimir não deve fingir que uma escala pendente foi atualizada');
});

test('preparo cirúrgico: marcação por paciente persiste e aparece no CSV e nos totais',()=>{
 const a=app();a.change({dataset:{bed:'201A',bedField:'surgicalPrep'},type:'checkbox',checked:true});
 assert.equal(a.run('state.beds.find(b=>b.id==="201A").surgicalPrep'),true);
 assert.equal(a.run('totals().surgicalPreps'),1);assert.match(a.root.innerHTML,/Preparo cirúrgico/);
 const loaded=app(a.run('JSON.parse(localStorage.getItem(STORAGE))'));
 assert.equal(loaded.run('state.beds.find(b=>b.id==="201A").surgicalPrep'),true);
 loaded.run('var capturedDownload;download=(name,text,mime)=>{capturedDownload={name,text,mime};};exportCsv();');
 assert.match(loaded.run('capturedDownload.text'),/"Preparo cirúrgico"/);
 const csv=loaded.run('capturedDownload.text').split('\r\n');
 const header=csv.find(row=>row.startsWith('"Posto"')).split(';'),row=csv.find(row=>row.startsWith('"A";"201A"')).split(';');
 assert.equal(row[header.indexOf('"Preparo cirúrgico"')],'"Sim"');
});
test('preparo em lote aplica somente em ocupados e é limpo ao desocupar o leito',()=>{
 const a=app();a.click({action:'select-post',post:'A'});
 a.click({action:'bulk-flag',field:'surgicalPrep',value:'true'});
 assert.equal(a.run('state.beds.filter(b=>b.status!=="occupied").some(b=>b.surgicalPrep)'),false);
 assert.equal(a.run('state.beds.find(b=>b.id==="201A").surgicalPrep'),true);
 a.click({action:'bed-status',id:'201A',status:'occupied'});
 assert.equal(a.run('state.beds.find(b=>b.id==="201A").surgicalPrep'),true);
 a.click({action:'bed-status',id:'201A',status:'vacant'});
 assert.equal(a.run('state.beds.find(b=>b.id==="201A").surgicalPrep'),false);
});
test('impressão: AB no meio, preparos identificados por leito e sem agrupar sinais diferentes',()=>{
 const a=app();a.run('state.nurseCount=3;state.nurses={A:"ENF_AA",AB:"ENF_AB",B:"ENF_BB"};state.beds.find(b=>b.id==="201A").surgicalPrep=true;state.beds.find(b=>b.id==="201B").status="occupied";');
 const sheet=a.run('printSheet()');
 assert.ok(sheet.indexOf('ENF_AA')<sheet.indexOf('ENF_AB'));assert.ok(sheet.indexOf('ENF_AB')<sheet.indexOf('ENF_BB'));
 assert.match(sheet,/<th>Prep\.<\/th>/);assert.match(sheet,/PC: preparo cirúrgico/);
 assert.match(a.run('printedBeds(["201A","201B"])'),/201A \(PC\)/);
 assert.doesNotMatch(a.run('printedBeds(["201A","201B"])'),/201AB/);
});

test('redimensionamento abre com as duas opções em qualquer tela',()=>{
  const a=app();
  for(const view of ['schedule','edit','beds','staff','history','rules']){
    a.run(`ui.view='${view}';render()`);
    assert.match(a.root.innerHTML,/data-action="resize-modal"/);
    a.click({action:'resize-modal'});
    assert.equal(a.run('ui.modal.type'),'resize');assert.equal(a.run('ui.modal.slot'),0);
    assert.match(a.root.innerHTML,/Redistribuição automática da escala/);
    assert.match(a.root.innerHTML,/Apenas pacientes do técnico que está saindo/);
    a.click({action:'close-modal'});
  }
});

test('desmarcar presença oferece as duas opções; cancelar mantém técnico e pacientes',()=>{
  const a=app();a.run('state.staff[7].active=true;state.assignment={"201A":2,"209A":8};');
  a.change({dataset:{staff:'2',staffField:'active'},type:'checkbox',checked:false});
  assert.equal(a.run('ui.modal.slot'),2);assert.equal(a.run('state.staff[1].active'),true);
  a.click({action:'close-modal'});
  assert.equal(a.run('state.staff[1].active'),true);assert.equal(a.run('state.assignment["201A"]'),2);
});

test('confirmação pela presença atualiza imediatamente as Escalas 1 a 7 na impressão',()=>{
  const a=app();a.run('state.staff[7].active=true;state.staff[7].pcrRole="C";state.assignment={"201A":2,"209A":8};');
  a.run('ui.draftAssignment=clone(state.assignment);ui.draftDirty=true');
  a.change({dataset:{staff:'2',staffField:'active'},type:'checkbox',checked:false});
  a.click({action:'resize-confirm'});
  assert.equal(a.run('state.staff[1].name'),'Profissional 8');assert.equal(a.run('state.staff[1].pcrRole'),'C');
  assert.equal(a.run('state.staff.filter(s=>s.active).map(s=>s.slot).join(",")'),'1,2,3,4,5,6,7');
  assert.equal(a.run('state.assignment["209A"]'),2,'O paciente do técnico 8 acompanha a pessoa até a posição 2');
  assert.equal(a.run('ui.draftDirty'),false);
  const sheet=a.run('printSheet()');assert.match(sheet,/<td class="sheet-slot">2<\/td><td><strong class="sheet-name">Profissional 8/);
  assert.doesNotMatch(sheet,/<td class="sheet-slot">8<\/td>/);
  a.click({action:'finalize-print'});assert.equal(a.context.printed,1);
  const loaded=app(a.run('JSON.parse(localStorage.getItem(STORAGE))'));
  assert.equal(loaded.run('state.staff.filter(s=>s.active).length'),7);
});

test('opção automática também retira a Escala 2 e imprime a equipe atualizada, aproveitando os pacientes possíveis',()=>{
  const a=app();a.run('state.staff[7].active=true;');
  a.click({action:'resize-modal'});
  a.change({dataset:{},id:'removed-slot',value:'2'});
  a.click({action:'resize-confirm'});
  assert.equal(a.run('state.staff.filter(s=>s.active).map(s=>s.slot).join(",")'),'1,2,3,4,5,6,7');
  assert.equal(a.run('state.staff[1].name'),'Profissional 8');assert.ok(a.run('Object.keys(state.assignment).length')>=25);
  assert.equal(a.run('validateSchedule(state,state.assignment,{partial:true}).errors.length'),0);
  assert.doesNotMatch(a.run('printSheet()'),/<td class="sheet-slot">8<\/td>/);
});

test('modo automático sem técnico saindo recalcula e não retira ninguém',()=>{
  const a=app();a.click({action:'resize-modal'});a.click({action:'resize-confirm'});
  assert.equal(a.run('state.staff.filter(s=>s.active).length'),7);
  assert.ok(a.run('Object.keys(state.assignment).length')>0);assert.equal(a.run('ui.modal'),null);
});

test('modo pontual exige identificar o técnico e não escolhe uma saída arbitrária',()=>{
  const a=app();a.click({action:'resize-modal'});
  a.change({dataset:{resizeMode:''},value:'departing'});a.click({action:'resize-confirm'});
  assert.equal(a.run('state.staff.filter(s=>s.active).length'),7);assert.equal(a.run('ui.modal.type'),'resize');
  assert.match(a.root.innerHTML,/Selecione o técnico que está saindo/);
});

test('a geração mantém distribuição parcial e deixa os restantes disponíveis para revisão e impressão',()=>{
  const a=app();a.run('state.staff.forEach(s=>s.sex="male");tryGenerate()');
  assert.ok(a.run('Object.keys(state.assignment).length')>=25);
  assert.equal(a.run('state.assignment["202B"]'),undefined);assert.equal(a.run('state.stale'),false);
  assert.match(a.root.innerHTML,/Leitos ocupados sem responsável/);
  assert.match(a.run('printSheet()'),/Sem técnico/);
  a.click({action:'finalize-print'});assert.equal(a.context.printed,1);
});

test('apoios e PCR: campos vazios, persistência, impressão, CSV e histórico',()=>{
  const a=app();assert.equal(a.run('state.supportStaff[0].duty'),'');assert.equal(a.run('state.staff[0].pcrRole'),'');
  a.change({dataset:{support:'0',supportField:'name'},value:'Apoio Teste'});
  a.change({dataset:{support:'0',supportField:'duty'},value:'Atividade preenchida pelo enfermeiro'});
  a.change({dataset:{support:'0',supportField:'pcrRole'},value:'B'});
  a.change({dataset:{staff:'1',staffField:'pcrRole'},value:'A'});
  assert.equal(a.run('state.stale'),true,'Metadados não devem fingir que a distribuição foi recalculada');
  a.run('state.stale=false');a.change({dataset:{staff:'1',staffField:'pcrRole'},value:'C'});assert.equal(a.run('state.stale'),false);
  const loaded=app(a.run('JSON.parse(localStorage.getItem(STORAGE))'));
  assert.equal(loaded.run('state.supportStaff[0].duty'),'Atividade preenchida pelo enfermeiro');assert.equal(loaded.run('state.staff[0].pcrRole'),'C');
  const sheet=loaded.run('printSheet()');assert.match(sheet,/Técnicos de apoio/);assert.match(sheet,/Apoio Teste/);assert.match(sheet,/Atividade preenchida pelo enfermeiro/);assert.match(sheet,/<th>PCR<\/th>/);
  loaded.run('var capturedDownload;download=(name,text,mime)=>{capturedDownload={name,text,mime};};exportCsv();record("Teste de histórico")');
  assert.match(loaded.run('capturedDownload.text'),/Apoio Teste/);assert.match(loaded.run('capturedDownload.text'),/"PCR"/);
  assert.equal(loaded.run('state.history[0].state.supportStaff[0].pcrRole'),'B');
});

test('carregar backup antigo com lacuna normaliza tela e impressão sem trocar pacientes de pessoa',()=>{
  const original=app().run('defaultState()');original.staff[7].active=true;original.staff[1].active=false;
  original.assignment={'201A':1,'209A':8};delete original.supportStaff;
  const a=app(original);
  assert.equal(a.run('state.staff[1].name'),'Profissional 8');assert.equal(a.run('state.assignment["209A"]'),2);
  assert.equal(a.run('state.supportStaff[0].duty'),'');assert.equal(a.run('state.staff.filter(s=>s.active).map(s=>s.slot).join(",")'),'1,2,3,4,5,6,7');
  assert.doesNotMatch(a.run('printSheet()'),/<td class="sheet-slot">8<\/td>/);
});

test('texto recém-digitado no apoio não se perde ao abrir redimensionamento ou selecionar PCR',()=>{
  const a=app();
  a.handlers.input[0]({target:{dataset:{support:'0',supportField:'name'},value:'Apoio digitado'}});
  a.handlers.input[0]({target:{dataset:{support:'0',supportField:'duty'},value:'Função digitada'}});
  a.change({dataset:{support:'0',supportField:'pcrRole'},value:'A'});
  a.click({action:'resize-modal'});
  assert.equal(a.run('state.supportStaff[0].name'),'Apoio digitado');assert.equal(a.run('state.supportStaff[0].duty'),'Função digitada');
  const loaded=app(a.run('JSON.parse(localStorage.getItem(STORAGE))'));
  assert.match(loaded.run('printSheet()'),/Apoio digitado/);assert.match(loaded.run('printSheet()'),/Função digitada/);
});

test('redimensionamento permite escolher entrada; cancelar preserva a equipe',()=>{
  const a=app();a.click({action:'resize-modal'});
  a.change({dataset:{},id:'resize-operation',value:'add'});
  assert.equal(a.run('ui.modal.operation'),'add');assert.match(a.root.innerHTML,/Nome de quem está entrando/);
  assert.match(a.root.innerHTML,/Manter os pacientes para ajuste manual/);
  a.click({action:'close-modal'});assert.equal(a.run('state.staff.filter(s=>s.active).length'),7);
});
test('adicionar técnico redistribui automaticamente, atualiza impressão e persiste PCR e restrições',()=>{
  const a=app();a.click({action:'add-modal'});
  a.handlers.input[0]({target:{dataset:{resizeAdd:'name'},value:'Técnica nova'}});
  a.change({dataset:{resizeAdd:'sex'},value:'female'});
  a.change({dataset:{resizeAdd:'post'},value:'B'});
  a.change({dataset:{resizeAdd:'pcrRole'},value:'D'});
  a.click({action:'resize-confirm'});
  assert.equal(a.run('state.staff.filter(s=>s.active).length'),8);assert.equal(a.run('state.staff[7].name'),'Técnica nova');
  assert.equal(a.run('state.staff[7].pcrRole'),'D');assert.equal(a.run('state.stale'),false);
  assert.ok(a.run('Object.keys(state.assignment).length')>=30);assert.equal(a.run('validateSchedule(state,state.assignment,{partial:true}).errors.length'),0);
  assert.match(a.run('printSheet()'),/<td class="sheet-slot">8<\/td>/);
  const loaded=app(a.run('JSON.parse(localStorage.getItem(STORAGE))'));
  assert.equal(loaded.run('state.staff[7].name'),'Técnica nova');assert.equal(loaded.run('state.staff[7].pcrRole'),'D');
});
test('entrada com ajuste manual mantém exatamente os pacientes dos demais técnicos',()=>{
  const a=app();a.run('state.assignment={"201A":1,"209A":5};');const before=a.run('JSON.stringify(state.assignment)');
  a.click({action:'add-modal'});a.run('ui.modal.added={name:"Novo técnico",sex:"male",post:"B",canEnteral:true,canBedridden:true};ui.modal.mode="keep"');
  a.click({action:'resize-confirm'});
  assert.equal(a.run('state.staff.filter(s=>s.active).length'),8);assert.equal(a.run('JSON.stringify(state.assignment)'),before);
  assert.equal(a.run('getStats().find(s=>s.slot===8).patients'),0);assert.equal(a.run('state.manualOverride'),true);
});
test('presença de profissional ausente também abre entrada e aplica o retorno com confirmação',()=>{
  const a=app();a.change({dataset:{staff:'9',staffField:'active'},type:'checkbox',checked:true});
  assert.equal(a.run('ui.modal.operation'),'add');assert.equal(a.run('ui.modal.existingSlot'),9);
  assert.equal(a.run('state.staff[8].active'),false);
  a.click({action:'resize-confirm'});
  assert.equal(a.run('state.staff[7].name'),'Profissional 9');assert.equal(a.run('state.staff.filter(s=>s.active).length'),8);
});
test('dez técnicos sobrevivem a recarregamento e continuam na impressão',()=>{
  const a=app();a.run('state.staff.forEach(s=>s.active=true);addPerson({name:"Técnico dez",post:"B",sex:"male",pcrRole:"A"},{redistribute:false});');
  assert.equal(a.run('state.staff.length'),10);assert.equal(a.run('state.staff.filter(s=>s.active).length'),10);
  const loaded=app(a.run('JSON.parse(localStorage.getItem(STORAGE))'));
  assert.equal(loaded.run('state.staff.length'),10);assert.equal(loaded.run('state.staff[9].name'),'Técnico dez');
  assert.match(loaded.run('printSheet()'),/<td class="sheet-slot">10<\/td>/);assert.match(loaded.run('printSheet()'),/Técnico dez/);
});
test('entrada sem nome não altera a escala e mantém o formulário aberto',()=>{
  const a=app();a.click({action:'add-modal'});a.click({action:'resize-confirm'});
  assert.equal(a.run('state.staff.filter(s=>s.active).length'),7);assert.equal(a.run('ui.modal.operation'),'add');
  assert.match(a.root.innerHTML,/Preencha o nome do técnico/);
});
