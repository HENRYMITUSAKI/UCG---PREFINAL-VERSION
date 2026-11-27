import { DANTE_LOGO_PNG } from './branding.js';
import { FUGULIN_CATEGORIES, fugulinCategory, bedInfo } from './engine.js';
import { groupedBeds } from './planning.js';

export function pdfNumber(value){return value===null||value===undefined?'N/D':Number(value).toLocaleString('pt-BR',{maximumFractionDigits:2});}
export function pdfCivil(date){return date?.split('-').reverse().join('/')||'';}
function pdfClean(value){return String(value??'').replace(/[–—−]/g,'-').replace(/×/g,'x').replace(/→/g,'>').replace(/\t/g,' ').replace(/[^\x20-\x7e\u00a0-\u00ff\n]/g,'');}

// O documento é composto inteiro em vetores e só então ajustado à A4.
// Nenhuma linha é descartada para caber: nomes e leitos continuam selecionáveis.
export async function createPdfCanvas(PDFLib=globalThis.PDFLib){
  if(!PDFLib)throw Error('Biblioteca de PDF indisponível. Reabra o arquivo completo do app.');
  const doc=await PDFLib.PDFDocument.create(),normal=await doc.embedFont(PDFLib.StandardFonts.Helvetica),bold=await doc.embedFont(PDFLib.StandardFonts.HelveticaBold);
  const logo=await doc.embedPng(DANTE_LOGO_PNG),ink=PDFLib.rgb(.08,.17,.27),navy=PDFLib.rgb(.055,.16,.26),muted=PDFLib.rgb(.35,.42,.50),line=PDFLib.rgb(.79,.84,.89),pale=PDFLib.rgb(.94,.96,.98),white=PDFLib.rgb(1,1,1);
  const W=801.89,commands=[];let y=0;
  function lines(value,width,size=9,strong=false){
    const font=strong?bold:normal,result=[];
    for(const paragraph of pdfClean(value).split('\n')){
      let row='';
      for(const word of paragraph.split(/\s+/).filter(Boolean)){
        const candidate=row?row+' '+word:word;
        if(font.widthOfTextAtSize(candidate,size)<=width){row=candidate;continue;}
        if(row){result.push(row);row='';}
        let part='';
        for(const letter of word){if(part&&font.widthOfTextAtSize(part+letter,size)>width){result.push(part);part='';}part+=letter;}
        row=part;
      }
      result.push(row);
    }
    return result;
  }
  function text(value,x,top,width,size=9,strong=false,color=ink){
    const rows=lines(value,width,size,strong);
    rows.forEach((row,i)=>commands.push({type:'text',value:row,x,y:top+i*size*1.2,size,font:strong?bold:normal,color}));
    return rows.length*size*1.2;
  }
  function rect(x,top,width,height,fill=pale,border=line){commands.push({type:'rect',x,y:top,width,height,fill,border});}
  function section(title){rect(0,y,W,17);text(title,7,y+3,W-14,9,true,navy);y+=20;}
  function paragraph(value,size=8,color=ink){y+=text(value,4,y,W-8,size,false,color)+5;}
  function table(headers,rows,widths,sizes={}){
    const row=(values,heading)=>{
      const size=heading?(sizes.header||8):(sizes.body||9),pad=sizes.pad??5;let x=0;
      const height=Math.max(sizes.minimum||18,...values.map((v,i)=>{const ownSize=i===1&&!heading&&sizes.names?sizes.names:size;return lines(v,widths[i]-pad*2,ownSize,heading||i===1&&sizes.names).length*ownSize*1.2+pad*2;}));
      values.forEach((v,i)=>{rect(x,y,widths[i],height,heading?pale:white);text(v,x+pad,y+pad,widths[i]-pad*2,i===1&&!heading&&sizes.names?sizes.names:size,heading||i===1&&!!sizes.names);x+=widths[i];});y+=height;
    };
    row(headers,true);rows.forEach(r=>row(r,false));y+=6;
  }
  function cards(items,widths){
    const pad=7,heights=items.map((item,i)=>item.reduce((n,part)=>n+lines(part.value,widths[i]-pad*2,part.size,part.bold).length*part.size*1.2+3,pad*2));
    const height=Math.max(...heights);let x=0;
    items.forEach((item,i)=>{rect(x,y,widths[i],height,white);let top=y+pad;for(const part of item)top+=text(part.value,x+pad,top,widths[i]-pad*2,part.size,part.bold||false)+3;x+=widths[i];});y+=height+6;
  }
  function header(title,subtitle,executor){
    rect(0,0,107,43,navy,navy);commands.push({type:'logo',x:6,y:4,width:95,height:35});
    const titleHeight=text(title,119,0,W-119,19,true,navy),subtitleTop=Math.max(26,titleHeight+4),subtitleHeight=text(subtitle,119,subtitleTop,W-119,9,false,muted);y=Math.max(52,subtitleTop+subtitleHeight+8);
    if(executor)paragraph('Executor: '+executor,9);
  }
  function finish(){
    const height=y+5,scale=Math.min(1,555.28/height),page=doc.addPage([841.89,595.28]);
    const xBase=20+(W-W*scale)/2,yBase=575.28;
    for(const c of commands){
      if(c.type==='rect')page.drawRectangle({x:xBase+c.x*scale,y:yBase-(c.y+c.height)*scale,width:c.width*scale,height:c.height*scale,color:c.fill,borderColor:c.border,borderWidth:.4*scale});
      if(c.type==='text')page.drawText(c.value,{x:xBase+c.x*scale,y:yBase-(c.y+c.size)*scale,size:c.size*scale,font:c.font,color:c.color});
      if(c.type==='logo')page.drawImage(logo,{x:xBase+c.x*scale,y:yBase-(c.y+c.height)*scale,width:c.width*scale,height:c.height*scale});
    }
    return {scale,height,page};
  }
  return {doc,W,header,section,paragraph,table,cards,text,rect,finish,getY:()=>y,setY:value=>{y=value;},colors:{ink,navy,muted}};
}
export async function dailyScalePdf({state,stats,nurses,pcr},PDFLib){
  const c=await createPdfCanvas(PDFLib),occupied=state.beds.filter(b=>b.status==='occupied'),author=state.audit?.updatedBy?.name||state.responsible||'Não informado';
  c.header(state.printTitle||'Escala diária de enfermagem',`${pdfCivil(state.date)} | ${state.shift==='day'?'Diurno':'Noturno'} | ${occupied.length} pacientes${state.demo?' | DEMONSTRAÇÃO':''}`,author+(state.audit?.updatedAt?' | '+new Date(state.audit.updatedAt).toLocaleString('pt-BR'):''));
  c.section('Enfermeiros do plantão');
  const nurseOrder=['A','A2','AB','B','B2'];
  const nurseCards=[...nurses].sort((a,b)=>nurseOrder.indexOf(a.id)-nurseOrder.indexOf(b.id));
  if(nurseCards.length)c.cards(nurseCards.map(n=>[
    {value:n.label+' | '+n.patients.length+' pacientes',size:8,bold:true},
    {value:n.name||'A preencher',size:14,bold:true},
    {value:'Pacientes: '+(groupedBeds(n.patients).join(' / ')||'-'),size:9},
    {value:'Vagos: '+(groupedBeds(n.vacancies).join(' / ')||'-'),size:8}
  ]),nurseCards.map(()=>c.W/nurseCards.length));
  if(state.nurseOverflow?.length)c.paragraph('Outros enfermeiros previstos: '+state.nurseOverflow.map(n=>n.name).join('; '));
  c.section('Distribuição dos técnicos e apoios');
  c.table(['Esc.','Nome','Leitos por posto','Pac.','Banhos','Acam.','Prep.','PCR'],stats.map(r=>{
    const s=state.staff.find(s=>s.slot===r.slot),beds=['A','B'].map(p=>{const ids=r.beds.filter(id=>bedInfo(id)?.post===p);return ids.length?p+': '+groupedBeds(ids).join(' / '):'';}).filter(Boolean).join('\n');
    return [String(r.slot),r.name+(s.extra?' (EXTRA)':''),beds||'-',r.patients,r.baths,r.bedridden,r.surgicalPreps,s.pcrRole||'-'];
  }),[34,181,335,48,57,50,50,46.89],{body:10,names:13,minimum:22,pad:2});
  const missing=occupied.filter(b=>!state.staff.some(s=>s.active&&s.slot===Number(state.assignment[b.id])));
  if(missing.length)c.paragraph('Sem técnico ('+missing.length+'): '+groupedBeds(missing.map(b=>b.id)).join(' / '),9);
  const support=(state.supportStaff||[]).filter(s=>s.name?.trim()||s.duty?.trim());
  if(support.length){c.section('Técnicos de apoio');c.table(['Nome','Função','PCR'],support.map(s=>[s.name||'-',s.duty||'-',s.pcrRole||'-']),[250,491.89,60],{body:9,pad:2});}
  c.section('Fugulin, vagas e bloqueios');
  c.paragraph(FUGULIN_CATEGORIES.map(label=>`${label}: ${occupied.filter(b=>fugulinCategory(b)===label).length}`).join(' | '),8);
  if(state.includeVacancies)for(const post of ['A','B'])c.paragraph('Posto '+post+' | '+[['vacant','Vagos'],['blocked','Bloqueados'],['isolation-blocked','Bloq. isolamento']].map(([status,label])=>label+': '+(groupedBeds(state.beds.filter(b=>bedInfo(b.id)?.post===post&&b.status===status).map(b=>b.id)).join(' / ')||'Nenhum')).join(' | '),8);
  c.section('PCR - funções institucionais');
  c.table(['A','B','C','D'],[['A','B','C','D'].map(role=>pcr?.roles?.[role]?.trim()||'Atribuição institucional pendente de cadastro.')],[200,200,200,201.89],{body:8});
  c.paragraph('Referência: '+(pcr?.source?.trim()||'POP ABCD pendente de validação institucional.')+' | Ações simultâneas e coordenadas; seguir o POP integral. AHA: equipe com papéis definidos.',7);
  if(state.printNotes?.trim()){c.section('Observações');c.paragraph(state.printNotes.trim(),9);}
  c.paragraph(`Conferência do enfermeiro necessária.${state.manualOverride?' Distribuição ajustada manualmente.':''}${state.stale?' Alterações pendentes de recálculo.':''}${missing.length?' Há leitos sem atribuição.':''} Extra: jornada adicional autorizada.`,7);
  c.paragraph('Conferido por: ______________________________  Assinatura: ______________________________  Emitido em '+new Date().toLocaleString('pt-BR'),7);
  const fit=c.finish();c.doc.setTitle('UCG-ESCALA - '+state.date);c.doc.setAuthor(author);
  return {bytes:await c.doc.save(),scale:fit.scale,pages:1};
}
export async function monthlyReportPdf(report,executor,PDFLib){
  const c=await createPdfCanvas(PDFLib),both=report.shift==='both',shifts=both?['day','night']:[report.shift];
  c.header('Relatório mensal de equipe e pacientes',report.month.split('-').reverse().join('/')+' | '+(both?'Diurno e noturno':report.shift==='day'?'Diurno':'Noturno'),executor?.name||'Não informado');
  c.paragraph(`${report.recorded} plantões registrados | ${report.missing} sem registro | Ocupação: ${report.patientObservations} observações por turno | Presenças de técnicos: ${report.techPresences}`,9);
  const headers=['Dia',...shifts.flatMap(s=>{const p=s==='day'?'D':'N';return [`${p}: Téc.`,`${p}: Pac.`,`${p}: Pac/Téc.`,`${p}: Fug.`,`${p}: Fug/Téc.`,`${p}: Classif.`];})];
  const width=(c.W-42)/(headers.length-1),days=[...new Set(report.rows.map(r=>r.date))];
  const rows=days.map(date=>[date.slice(8),...shifts.flatMap(shift=>{
    const r=report.rows.find(r=>r.date===date&&r.shift===shift);if(!r||r.missing)return ['S/R','S/R','-','-','-','-'];
    const mark=r.unclassified?'*':'';
    return [r.technicians+(r.extras?' +E'+r.extras:''),r.patients+(r.pending||r.stale?' !':''),pdfNumber(r.patientsPerTech),r.classified?r.fugulinTotal+mark:'N/D',pdfNumber(r.fugulinPerTech)+mark,`${r.classified}/${r.patients}`];
  })]);
  c.table(headers,rows,[42,...Array(headers.length-1).fill(width)],{body:8,header:7.8,minimum:14,pad:2});
  c.paragraph(`Razão mensal ponderada: ${pdfNumber(report.patientsPerTech)} pacientes/técnico | ${pdfNumber(report.fugulinPerTech)} pontos Fugulin/técnico | Classificações disponíveis: ${report.classified}/${report.patientObservations}.`,9);
  c.paragraph('D = diurno; N = noturno; S/R = sem registro; N/D = não calculável; E = extras incluídos no total de técnicos; * = Fugulin parcial; ! = registro com pendências. Classif. = pacientes classificados / ocupados.',8);
  c.paragraph('Fugulin/técnico = soma dos escores disponíveis / técnicos presentes. Pacientes sem escore não recebem zero. Os indicadores são descritivos; não representam um limite legal de pacientes por profissional. Apoios e enfermeiros não integram o denominador de técnicos.',8);
  c.paragraph('Cada data/turno tem um registro vigente; revisões substituem esse registro. Os totais são observações de ocupação e presenças por turno, sem contagem de pacientes ou profissionais únicos. Somente plantões registrados entram nas razões mensais.',8);
  c.paragraph('Emitido em '+new Date().toLocaleString('pt-BR'),7);const fit=c.finish();c.doc.setTitle('UCG-ESCALA - Relatório '+report.month);
  return {bytes:await c.doc.save(),scale:fit.scale,pages:1};
}
