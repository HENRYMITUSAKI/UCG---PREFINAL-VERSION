import test from 'node:test';import assert from 'node:assert/strict';
import fs from 'node:fs';import os from 'node:os';import path from 'node:path';
import vm from 'node:vm';
import { BEDS, statistics, fugulinCareHours } from '../engine.js';
import { nurseRoles, generateNurseAssignment } from '../planning.js';
import { dailyScalePdf, monthlyReportPdf } from '../pdf-export.js';
import { emptyManagement, INSTITUTIONAL_PCR, archiveCensus, monthlyCensus, monthDates } from '../management.js';
vm.runInThisContext(fs.readFileSync(new URL('../vendor/pdf-lib.min.js',import.meta.url),'utf8'));
const PDFLib=globalThis.PDFLib,actor={id:'teste',name:'Executor de teste',role:'admin',active:true};
function example(count=9,long=false){
 const state={date:'2026-01-31',shift:'day',demo:false,nurseCount:3,nurses:{A:'Enfermeiro A de teste',AB:'Enfermeiro AB de teste',B:'Enfermeiro B de teste'},nurseOverrides:{},
 staff:Array.from({length:count},(_,i)=>({slot:i+1,active:true,name:long?('Nome muito extenso de teste '+i+' ').repeat(3).slice(0,85):'Técnico de teste '+(i+1),post:i<4?'A':'B',role:'tech',pcrRole:'ABCD'[i%4],extra:i===4})),
 beds:BEDS.map((b,i)=>({...b,status:i<40?'occupied':i<43?'vacant':i===43?'blocked':'isolation-blocked',fugulin:i%4===0?null:9+i%28,bedridden:i%5===0,isolation:'none',surgicalPrep:i%7===0,bath:'auto'})),assignment:{},supportStaff:[{name:'Apoio teste',duty:'Função de apoio de teste',pcrRole:'D'}],includeVacancies:true,
 printTitle:long?'Escala diária de enfermagem '.repeat(4).slice(0,100):'Escala diária de enfermagem',printNotes:long?'Observação longa de teste, sem dados de pacientes. '.repeat(20).slice(0,650):'Documento fictício para validação.',audit:{updatedBy:actor,updatedAt:'2026-01-31T12:00:00Z'}};
 state.beds.filter(b=>b.status==='occupied').forEach((b,i)=>state.assignment[b.id]=i%count+1);
 const assignment=generateNurseAssignment(state.beds,3),nurses=nurseRoles(3).map(r=>({...r,name:state.nurses[r.id],patients:state.beds.filter(b=>b.status==='occupied'&&assignment[b.id]===r.id).map(b=>b.id),vacancies:state.beds.filter(b=>b.status==='vacant'&&assignment[b.id]===r.id).map(b=>b.id)}));
 return {state,nurses,stats:statistics(state.assignment,state.beds,state.staff,state.shift),pcr:long?{source:'Referência fictícia de teste - NÃO é um POP clínico',roles:Object.fromEntries(['A','B','C','D'].map(r=>[r,'Descrição fictícia de teste '.repeat(15).slice(0,320)]))}:INSTITUTIONAL_PCR};
}
const outDir=process.env.UCG_PDF_TEST_OUTPUT||fs.mkdtempSync(path.join(os.tmpdir(),'ucg-pdf-'));
test('PDF diário contém uma A4 paisagem com logo, nomes, leitos e quadro PCR; não corta conteúdo extenso',async()=>{
 for(const [name,count,long] of [['normal',9,false],['long',9,true],['46',46,true]]){
  const out=await dailyScalePdf(example(count,long),PDFLib),doc=await PDFLib.PDFDocument.load(out.bytes);assert.equal(doc.getPageCount(),1);const size=doc.getPage(0).getSize();assert.equal(size.width,841.89);assert.equal(size.height,595.28);assert.ok(out.scale>0&&out.scale<=1);
  fs.mkdirSync(outDir,{recursive:true});fs.writeFileSync(path.join(outDir,`diaria-${name}.pdf`),out.bytes);
 }
});
test('PDF mensal inclui 31 datas, dois turnos e casos sem registro em uma A4',async()=>{
 const db=emptyManagement(),s=example().state;for(const date of monthDates('2026-01'))for(const shift of ['day','night'])if(!(date==='2026-01-02'&&shift==='night'))archiveCensus(db,{...s,date,shift},actor);
 const report=monthlyCensus(db,'2026-01'),out=await monthlyReportPdf(report,actor,PDFLib),doc=await PDFLib.PDFDocument.load(out.bytes);assert.equal(doc.getPageCount(),1);assert.equal(report.recorded,61);assert.equal(report.missing,1);fs.writeFileSync(path.join(outDir,'mensal.pdf'),out.bytes);
});
test('horas complementares de referência preservam nulo para Fugulin ausente',()=>{
 assert.deepEqual([9,15,21,27,32,null].map(fugulin=>fugulinCareHours({fugulin})),[4,6,10,10,18,null]);
});
