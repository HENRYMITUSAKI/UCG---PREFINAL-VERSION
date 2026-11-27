import { DANTE_LOGO_SVG } from './branding.js';
import {
 TEAM_LABELS, ROLE_LABELS, INSTITUTIONAL_PCR, emptyManagement, civilDate, monthDates, actorStamp, auditEntry, requireAdmin,
 savePerson, saveAnchor, groupForDate, personStatus, plannedTeam, saveAbsence, saveExtra, removeRosterItem,
 teamFromRoster, archiveCensus, monthlyCensus, careReference, createLocalAccount, authenticateLocal,
 deactivateLocalAccount, passwordDigest
} from './management.js';
import { dailyScalePdf, monthlyReportPdf, pdfNumber, pdfCivil } from './pdf-export.js';

export function createManagementUI(host){
 const KEY='ucg-escala-management-v2',SESSION='ucg-escala-session-v2',root=host.root;
 const html=x=>String(x??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
 let db=emptyManagement(),loadProblem=false;
 try{const saved=JSON.parse(localStorage.getItem(KEY));if(saved?.schema===2)db={...db,...saved};}catch{loadProblem=true;}
 if(!db.pcr.source&&Object.values(db.pcr.roles).every(v=>!v?.trim()))db.pcr=JSON.parse(JSON.stringify(INSTITUTIONAL_PCR));
 const local={month:host.getState().date.slice(0,7),shift:host.getState().shift,editPerson:null,extraPerson:null,extraShift:null,absencePerson:null,error:'',busy:false,lastPdf:null,driveBusy:false,deleteAccount:null,removeItem:null};
 function currentUser(){try{const id=sessionStorage.getItem(SESSION);return db.accounts.find(a=>a.id===id&&a.active)||null;}catch{return null;}}
 function admin(){return currentUser()?.role==='admin';}
 function persist(){try{localStorage.setItem(KEY,JSON.stringify(db));}catch{throw Error('Não foi possível salvar neste navegador. Libere espaço ou faça um backup antes de continuar.');}}
 function redraw(){host.render();}
 function message(value,error=false){local.error=error?value:'';host.toast(value,error);}
 function attempt(action){try{action();persist();local.error='';redraw();}catch(e){message(e.message,true);}}
 function input(label,name,value='',type='text',attrs=''){return `<label class="label-field">${label}<input class="control" type="${type}" name="${name}" value="${html(value)}" ${attrs}></label>`;}
 function select(label,name,choices,value,attrs=''){return `<label class="label-field">${label}<select class="control" name="${name}" ${attrs}>${choices.map(([v,l])=>`<option value="${html(v)}" ${v===value?'selected':''}>${html(l)}</option>`).join('')}</select></label>`;}
 function button(label,action,extra='',primary=false){return `<button type="button" class="btn ${primary?'btn-primary':''}" data-v2-action="${action}" ${extra}>${label}</button>`;}
 function panel(title,sub,body,actions=''){return `<section class="panel"><div class="panel-header"><div><h2>${title}</h2>${sub?`<p class="panel-subtitle">${sub}</p>`:''}</div>${actions}</div><div class="panel-body">${body}</div></section>`;}
 function errors(){return local.error?`<p class="inline-error" role="alert">${html(local.error)}</p>`:'';}
 function loginView(){const setup=!db.accounts.length;return `<main class="login-shell"><section class="login-brand"><img src="${DANTE_LOGO_SVG}" alt="Instituto Dante Pazzanese de Cardiologia"><p class="eyebrow">UCG-ESCALA</p><h1>O plantão começa<br>com uma equipe organizada.</h1><p>Distribuição de pacientes, equipe prevista e registro dos plantões.</p><span class="test-label">Versão de teste · GitHub</span></section><section class="login-card"><p class="eyebrow">${setup?'Primeiro acesso':'Acesso da equipe'}</p><h2>${setup?'Crie o administrador':'Entre na escala'}</h2><p>${setup?'O administrador autoriza acessos, cadastra as turmas e registra folgas, férias e extras.':'Use o acesso individual criado pelo administrador neste navegador.'}</p>${loadProblem?'<p class="inline-error">O cadastro salvo não pôde ser lido. Preserve seu backup antes de continuar.</p>':''}<form data-v2-form="${setup?'setup':'login'}" class="stack-form">${setup?input('Nome profissional','name','','text','required maxlength="85" autocomplete="name"'):''}${input('Usuário','login','','text','required autocomplete="username" autocapitalize="none" pattern="[a-zA-Z0-9._-]{3,50}"')}${input('Senha','password','','password',`required minlength="${setup?10:1}" autocomplete="${setup?'new-password':'current-password'}"`)}${setup?input('Confirme a senha','passwordAgain','','password','required minlength="10" autocomplete="new-password"'):''}${errors()}<button class="btn btn-primary" type="submit" ${local.busy?'disabled':''}>${local.busy?'Aguarde…':setup?'Criar administrador':'Entrar'}</button></form><p class="local-access-note">Teste local: acessos e registros ficam neste navegador. Na migração, o servidor fará a proteção dos acessos e o armazenamento compartilhado.</p><p class="form-note">Use dados fictícios para testar. O cadastro não pede CPF, contato ou dados de saúde.</p></section></main>`;}
 function sessionPanel(){const user=currentUser();return `<div class="session-card"><span>${user?.role==='admin'?'Administrador':'Enfermeiro(a)'}</span><strong>${html(user?.name)}</strong>${button('Sair','logout','',false)}</div>`;}
 function touch(state){const user=currentUser();if(!user)return;const key=state.date+'|'+state.shift,old=state.audit?.key===key?state.audit:null;
   state.audit={key,createdBy:old?.createdBy||actorStamp(user),createdAt:old?.createdAt||new Date().toISOString(),updatedBy:actorStamp(user),updatedAt:new Date().toISOString()};state.responsible=user.name;
 }
 function sheetPcr(){return `<section class="sheet-box sheet-pcr-legend"><h2>PCR · funções institucionais</h2><div class="sheet-pcr-grid">${['A','B','C','D'].map(r=>`<div><strong>${r}</strong><span>${html(db.pcr.roles[r]?.trim()||'Atribuição institucional pendente de cadastro.')}</span></div>`).join('')}</div><p>${html(db.pcr.source?.trim()||'POP ABCD pendente de validação institucional.')} · Ações simultâneas e coordenadas; seguir o POP integral. AHA: organização de equipe com papéis definidos.</p></section>`;}
 function toolbar(){const s=host.getState(),group=groupForDate(db,s.date,s.shift),planned=plannedTeam(db,s.date,s.shift),techs=planned.filter(p=>p.role==='tech').length,nurses=planned.filter(p=>p.role==='nurse').length;
  return `<section class="roster-bar no-print"><div><strong>${group?`${s.shift==='day'?'Diurno':'Noturno'} ${group}`:'Referência 12×36 pendente'}</strong><span>${group?`${techs} técnicos e ${nurses} enfermeiros previstos`:'O administrador precisa definir uma data de plantão da turma A.'}</span></div><div class="row-actions">${button('Carregar equipe prevista','load-roster',!group?'disabled':'')}${button('Registrar plantão','archive')}${button('Baixar PDF','daily-pdf','',true)}</div></section>${(s.rosterWarnings||[]).map(w=>`<p class="form-note">${html(w)}</p>`).join('')}`;
 }
 function dimensions(){const r=careReference(host.getState().beds);return `<section class="panel dimension-panel"><div class="panel-header"><div><h2>Referência de carga assistencial</h2><p class="panel-subtitle">Parecer Normativo Cofen 1/2024 · indicador informativo por 24 horas</p></div><span class="pill ${r.complete?'pill-teal':'pill-amber'}">${r.classified}/${r.patients} classificados</span></div><div class="panel-body"><div class="dimension-summary"><strong>${pdfNumber(r.hours)} h</strong><p>${r.complete?'Soma das horas de referência dos pacientes classificados para 24 horas.':'Soma parcial: faltam classificações. Não representa a necessidade completa da unidade.'}</p></div><div class="reference-chips">${r.categories.map(c=>`<span>${html(c.label)}: <b>${c.perPatient} h</b> · ${c.count} pac.</span>`).join('')}</div><p class="form-note">Este indicador orienta a revisão da carga; não bloqueia a geração, os ajustes ou a impressão. O dimensionamento formal considera também jornada, ocupação, composição profissional e índice de segurança técnica. As regras de postos, banhos e competências permanecem disponíveis.</p><a href="https://www.cofen.gov.br/wp-content/uploads/2024/03/Parecer-Normativo-1-2024.pdf" target="_blank" rel="noopener">Consultar a referência do Cofen</a></div></section>`;}
 function anchorForms(){return ['day','night'].map(shift=>{
  const rows=db.anchors[shift]||[],rule=[...rows].filter(a=>a.effectiveFrom<=local.month+'-31').sort((a,b)=>b.effectiveFrom.localeCompare(a.effectiveFrom))[0];
  return `<form data-v2-form="anchor" class="form-grid anchor-form"><h3>${shift==='day'?'Diurno A e B':'Noturno A e B'}</h3><input name="shift" type="hidden" value="${shift}">${input('Aplicar a partir de','effectiveFrom',local.month+'-01','date','required')}${input('Uma data em que a turma A trabalha','anchorDate',rule?.anchorDate||'','date','required')}<button type="submit" class="btn">Salvar referência ${shift==='day'?'diurna':'noturna'}</button><p class="form-note">${rule?`Referência atual: A trabalha em ${pdfCivil(rule.anchorDate)}; vigência desde ${pdfCivil(rule.effectiveFrom)}.`:'Nenhuma referência cadastrada.'}</p></form>`;
 }).join('');}
 function personForm(){if(!admin())return '';const p=db.people.find(p=>p.id===local.editPerson)||{name:'',role:'tech',team:'dayA',post:'A',active:true};
  return `<form data-v2-form="person" class="form-grid" id="person-form"><input type="hidden" name="id" value="${html(p.id||'')}">${input('Nome profissional','name',p.name,'text','required maxlength="85" placeholder="Nome usado na escala"')}${select('Categoria','role',Object.entries(ROLE_LABELS),p.role)}${select('Turma','team',Object.entries(TEAM_LABELS),p.team)}${select('Posto de referência','post',[['A','Posto A'],['B','Posto B']],p.post)}<label class="checkline"><input type="checkbox" name="active" ${p.active?'checked':''}>Cadastro ativo</label><div class="row-actions"><button class="btn btn-primary" type="submit">${p.id?'Salvar alterações':'Cadastrar profissional'}</button>${p.id?button('Novo cadastro','new-person'):''}</div></form>`;
 }
 function exceptionForms(){if(!admin())return '';const people=db.people.filter(p=>p.active),options=[['','Selecione'],...people.map(p=>[p.id,p.name+' · '+TEAM_LABELS[p.team]])];
  const formDate=host.getState().date.startsWith(local.month)?host.getState().date:local.month+'-01';
  return `<div class="exception-grid"><form data-v2-form="absence" class="stack-form"><h3>Folga ou férias</h3>${select('Profissional','personId',options,local.absencePerson||'','required')}${select('Tipo de ausência','kind',[['off','Folga'],['vacation','Férias']],'off')}<div class="form-grid">${input('Início','start',formDate,'date','required')}${input('Fim (inclusive)','end',formDate,'date','required')}</div><button type="submit" class="btn">Registrar ausência</button></form><form data-v2-form="extra" class="stack-form" id="extra-form"><h3>Autorizar extra</h3>${select('Profissional','personId',options,local.extraPerson||'','required')}${input('Data de início do extra','date',formDate,'date','required')}${select('Turnos do extra','shift',[['day','Diurno'],['night','Noturno'],['both','24 horas · diurno + noturno']],local.extraShift||local.shift)}<p class="form-note">24 horas inclui os dois turnos da data selecionada; o noturno começa nessa data. Folgas e férias precisam ser corrigidas antes de lançar um extra no mesmo dia.</p><button type="submit" class="btn btn-primary">Autorizar extra</button></form></div>`;
 }
 function exceptionList(){const monthStart=local.month+'-01',monthEnd=monthDates(local.month).at(-1)||monthStart,
  rows=[...db.absences.filter(a=>a.start<=monthEnd&&a.end>=monthStart).map(a=>({...a,type:'absences',label:a.kind==='vacation'?'Férias':'Folga',period:pdfCivil(a.start)+' a '+pdfCivil(a.end)})),...db.extras.filter(a=>a.date.startsWith(local.month)).map(a=>({...a,type:'extras',label:'Extra · '+(a.shift==='both'?'24 horas':a.shift==='day'?'Diurno':'Noturno'),period:pdfCivil(a.date)}))];
  return rows.length?`<div class="timeline">${rows.map(r=>`<div class="timeline-item"><div><strong>${html(db.people.find(p=>p.id===r.personId)?.name||'Profissional inativo')} · ${r.label}</strong><span>${r.period}</span></div>${admin()?button('Retirar lançamento','remove-item',`data-type="${r.type}" data-id="${r.id}"`):''}</div>`).join('')}</div>`:'<p class="form-note">Nenhuma folga, férias ou extra registrado neste mês.</p>';
 }
 function rosterView(){const days=monthDates(local.month),start=days[0],end=days.at(-1),statuses={duty:'P',rest:'—',off:'F',vacation:'FR',extra:'EX',unconfigured:'?',inactive:'—'};
  const people=db.people.filter(p=>p.active&&(p.team.startsWith(local.shift)||db.extras.some(e=>e.personId===p.id&&e.date>=start&&e.date<=end&&(e.shift===local.shift||e.shift==='both'))));
  const calendar=`<div class="roster-table-wrap"><table class="roster-table"><thead><tr><th>Profissional / turma</th>${days.map(d=>`<th>${Number(d.slice(8))}<small>${groupForDate(db,d,local.shift)||'?'}</small></th>`).join('')}</tr></thead><tbody>${people.map(p=>`<tr><th>${html(p.name)}<small>${ROLE_LABELS[p.role]} · ${TEAM_LABELS[p.team]}</small>${admin()?`<div class="row-actions roster-person-actions">${button('Editar','edit-person',`data-id="${p.id}"`)}${button('Extra','extra-person',`data-id="${p.id}" data-shift="${local.shift}"`)}</div>`:''}</th>${days.map(date=>{const s=personStatus(db,p,date,local.shift);return `<td class="roster-${s.code}" title="${html(p.name)} · ${pdfCivil(date)} · ${s.label}">${statuses[s.code]}</td>`;}).join('')}</tr>`).join('')||`<tr><td colspan="${days.length+2}">Nenhum profissional cadastrado para este turno.</td></tr>`}</tbody></table></div><p class="calendar-legend"><b>P</b> Plantão · <b>EX</b> Extra · <b>F</b> Folga registrada · <b>FR</b> Férias · <b>—</b> Descanso · <b>?</b> Referência pendente</p>`;
  return `${errors()}${panel('Escala mensal prevista','A alternância de 12×36 continua entre os meses. Folgas e férias substituem a previsão; extras são lançamentos autorizados.',`<div class="month-controls">${input('Mês','rosterMonth',local.month,'month','data-v2-field="month"')}${select('Turno','rosterShift',[['day','Diurno'],['night','Noturno']],local.shift,'data-v2-field="shift"')}<span class="pill ${admin()?'pill-teal':'pill-amber'}">${admin()?'Edição pelo administrador':'Consulta · cadastro restrito ao administrador'}</span></div>${calendar}`)}${admin()?panel('Referência das turmas','Informe uma data de plantão da turma A em cada turno. A turma B trabalha no dia seguinte. Uma nova vigência preserva as referências anteriores.',`<div class="exception-grid">${anchorForms()}</div>`):''}${admin()?panel(local.editPerson?'Alterar profissional':'Cadastrar profissional','Somente nome profissional, categoria, turma e posto. Nenhum dado identificador de paciente.',personForm()):''}${admin()?panel('Folgas, férias e extras','As datas são inclusivas. Não é necessário informar motivo ou anexar documentos.',exceptionForms()):''}${panel('Lançamentos do mês','Os registros são identificados pelo executor no histórico administrativo.',exceptionList())}`;
 }
 function reportsView(){const report=monthlyCensus(db,local.month,local.reportShift||'both');
  return `${errors()}${panel('Relatório mensal','Os indicadores usam o último registro de cada data e turno. A equipe prevista não entra como presença efetiva.',`<div class="month-controls">${input('Mês','reportMonth',local.month,'month','data-v2-field="month"')}${select('Turnos','reportShift',[['both','Diurno e noturno'],['day','Diurno'],['night','Noturno']],local.reportShift||'both','data-v2-field="reportShift"')}${button('Baixar relatório PDF','monthly-pdf','',true)}</div><div class="metrics report-metrics"><article class="metric"><span>Plantões registrados</span><strong class="metric-value">${report.recorded}</strong><span>${report.missing} sem registro</span></article><article class="metric"><span>Pacientes / técnico</span><strong class="metric-value">${pdfNumber(report.patientsPerTech)}</strong><span>Razão ponderada nos turnos registrados</span></article><article class="metric"><span>Fugulin / técnico</span><strong class="metric-value">${pdfNumber(report.fugulinPerTech)}</strong><span>${report.classified}/${report.patientObservations} escores disponíveis</span></article></div><div class="table-wrap"><table><thead><tr><th>Dia / turno</th><th>Técnicos</th><th>Pacientes</th><th>Pac./téc.</th><th>Fugulin total</th><th>Fug./téc.</th><th>Classificados</th><th>Executor / revisão</th></tr></thead><tbody>${report.rows.map(r=>`<tr><td>${pdfCivil(r.date)}<small class="block-muted">${r.shift==='day'?'Diurno':'Noturno'}</small></td>${r.missing?'<td colspan="7" class="text-muted">Sem registro</td>':`<td>${r.technicians}${r.extras?` (${r.extras} extra)`:' '}</td><td>${r.patients}${r.pending||r.stale?' · conferir':''}</td><td>${pdfNumber(r.patientsPerTech)}</td><td>${r.classified?r.fugulinTotal:'N/D'}${r.unclassified?' *':''}</td><td>${pdfNumber(r.fugulinPerTech)}${r.unclassified?' *':''}</td><td>${r.classified}/${r.patients}</td><td>${html(r.actor?.name||'Não informado')}<small class="block-muted">Revisão ${r.revision}</small></td>`}</tr>`).join('')}</tbody></table></div><p class="form-note">* Soma parcial: pacientes sem Fugulin não recebem zero. O denominador inclui apenas técnicos presentes na distribuição, excluindo enfermeiros e apoios separados. Os totais mensais contam observações e presenças por turno, sem identificar pacientes únicos.</p>`)}${local.lastPdf?drivePanel():''}`;
 }
 function drivePanel(){return panel('Arquivar o PDF no Google Drive','O PDF fica pronto para baixar. O envio automático requer a configuração do cliente Google do hospital.',`<div class="row-actions">${button('Enviar último PDF ao Drive','drive-upload',local.driveBusy?'disabled':'')}${button('Baixar novamente','download-last')}${button('Compartilhar PDF','share-last')}<a class="btn" href="https://drive.google.com/drive/my-drive" target="_blank" rel="noopener">Abrir Google Drive</a></div>${local.lastPdf?`<p class="form-note">Arquivo preparado: ${html(local.lastPdf.filename)}</p>`:''}${local.driveLink?`<p><a href="${html(local.driveLink)}" target="_blank" rel="noopener">Abrir PDF arquivado</a></p>`:''}`);}
 function adminView(){if(!admin())return panel('Acesso restrito','',`<p>Somente o administrador pode gerenciar cadastros e acessos.</p>`);
  const accounts=`<form data-v2-form="account" class="form-grid">${input('Nome profissional','name','','text','required maxlength="85"')}${input('Usuário','login','','text','required pattern="[a-zA-Z0-9._-]{3,50}" autocomplete="off"')}${input('Senha inicial','password','','password','required minlength="10" autocomplete="new-password"')}${select('Perfil','role',[['nurse','Enfermeiro(a)'],['admin','Administrador']],'nurse')}<button type="submit" class="btn btn-primary" ${local.busy?'disabled':''}>Criar acesso</button></form><div class="timeline account-list">${db.accounts.map(a=>`<div class="timeline-item"><div><strong>${html(a.name)}${a.active?'':' · Desativado'}</strong><span>${html(a.login)} · ${a.role==='admin'?'Administrador':'Enfermeiro(a)'}</span></div>${a.active&&a.id!==currentUser()?.id?button('Desativar acesso','deactivate',`data-id="${a.id}"`):''}</div>`).join('')}</div><p class="form-note">Desativar o acesso remove sua senha de teste e impede novas entradas neste navegador. O nome permanece nos registros históricos.</p>`;
  const pcr=`<form data-v2-form="pcr" class="stack-form">${input('POP / versão / referência validada','source',db.pcr.source,'text','maxlength="160" placeholder="Identificação do POP institucional"')}${['A','B','C','D'].map(r=>`<label class="label-field">Função ${r}<textarea class="control" name="${r}" maxlength="320" rows="2" placeholder="Preencher conforme o POP validado">${html(db.pcr.roles[r])}</textarea></label>`).join('')}<p class="form-note">As letras ABCD dependem do POP institucional. A referência AHA sobre equipes não define essas letras para o hospital. Até cadastrar o documento, a impressão informa a pendência.</p><button class="btn" type="submit">Salvar quadro de PCR</button></form>`;
  const drive=`<form data-v2-form="drive" class="stack-form">${input('Client ID OAuth público do Google','clientId',db.drive.clientId,'text','maxlength="250" placeholder="…apps.googleusercontent.com"')}${input('ID da pasta de destino (opcional)','folderId',db.drive.folderId,'text','maxlength="200"')}<p class="form-note">O administrador do Google precisa autorizar a origem HTTPS do GitHub. Não cadastre senhas, chaves privadas ou client secret. A autorização solicitada é drive.file e o token não é salvo.</p><button class="btn" type="submit">Salvar configuração</button></form>`;
  const inactive=db.people.filter(p=>!p.active);return `${errors()}${panel('Acessos da equipe','Contas locais para testar os perfis de administrador e enfermeiro.',accounts)}${panel('Quadro institucional de PCR','Incluído na impressão e no PDF em uma folha A4.',pcr)}${panel('Google Drive','Configuração opcional do envio direto de PDFs.',drive)}${inactive.length?panel('Cadastros inativos','Os nomes anteriores permanecem nos registros.',inactive.map(p=>`<p>${html(p.name)} ${button('Editar cadastro','edit-person',`data-id="${p.id}"`)}</p>`).join('')):''}${panel('Backup administrativo','Inclui cadastro, calendário, acessos de teste e registros mensais. Guarde o arquivo em local autorizado.',`<div class="row-actions">${button('Exportar backup completo','management-backup')}<label class="btn" for="management-import">Restaurar backup completo</label><input id="management-import" type="file" accept="application/json,.json" hidden></div><p class="form-note">O backup contém nomes e hashes de senha. Restaurar exige o acesso de administrador contido no arquivo e substitui os dados locais após confirmação.</p>`)}${panel('Histórico administrativo','Alterações do cadastro prévio, extras, acessos e registros do plantão.',`<div class="timeline">${db.audit.slice(-100).reverse().map(a=>`<div class="timeline-item"><div><strong>${html(a.action)}</strong><span>${html(a.actor?.name)} · ${new Date(a.when).toLocaleString('pt-BR')}<br>${html(a.details)}</span></div></div>`).join('')||'<p>Sem alterações.</p>'}</div>`)}`;
 }
 function renderView(view){if(view==='roster')return rosterView();if(view==='reports')return reportsView();if(view==='admin')return adminView();return '';}
 function downloadBytes(bytes,filename,type){host.download(filename,bytes,type);}
 async function pdf(kind){
  if(!currentUser())throw Error('Entre com seu acesso.');
  if(kind==='daily'){host.applyDraft();touch(host.getState());host.saveState();const s=host.getState();
    const out=await dailyScalePdf({state:s,stats:host.getStats(),nurses:host.nurseRows(),pcr:db.pcr});
    if(!s.demo){archiveCensus(db,s,currentUser());persist();}
    local.lastPdf={bytes:out.bytes,filename:`escala-${s.date}-${s.shift==='day'?'diurno':'noturno'}.pdf`};
  }else{const report=monthlyCensus(db,local.month,local.reportShift||'both');if(!report.recorded)throw Error('Não há plantões registrados neste mês. Registre a escala diária primeiro.');
    const out=await monthlyReportPdf(report,currentUser());local.lastPdf={bytes:out.bytes,filename:`relatorio-mensal-${local.month}.pdf`};}
  local.driveLink='';downloadBytes(local.lastPdf.bytes,local.lastPdf.filename,'application/pdf');message('PDF gerado em uma folha A4.');
 }
 let googleLoader=null;
 async function googleIdentity(){
  if(globalThis.google?.accounts?.oauth2)return;
  if(!googleLoader)googleLoader=new Promise((resolve,reject)=>{const s=document.createElement('script');s.src='https://accounts.google.com/gsi/client';s.async=true;s.onload=resolve;s.onerror=()=>{googleLoader=null;reject(Error('Não foi possível carregar a autorização Google. O PDF continua disponível para baixar.'));};document.head.append(s);});
  await googleLoader;
 }
 async function uploadDrive(){
  if(!local.lastPdf)throw Error('Gere o PDF antes de enviar.');
  if(!db.drive.clientId)throw Error('O administrador precisa configurar o Client ID Google para envio direto. Você já pode baixar o PDF e anexá-lo ao Drive.');
  const file=local.lastPdf;local.driveBusy=true;redraw();
  try{await googleIdentity();const token=await new Promise((resolve,reject)=>{
    const client=google.accounts.oauth2.initTokenClient({client_id:db.drive.clientId,scope:'https://www.googleapis.com/auth/drive.file',callback:r=>r.error?reject(Error('A autorização Google não foi concluída.')):resolve(r.access_token),error_callback:()=>reject(Error('A janela de autorização foi fechada.'))});client.requestAccessToken({prompt:''});
  });
  const metadata={name:file.filename,mimeType:'application/pdf',...(db.drive.folderId?{parents:[db.drive.folderId]}:{})},form=new FormData();
  form.append('metadata',new Blob([JSON.stringify(metadata)],{type:'application/json'}));form.append('file',new Blob([file.bytes],{type:'application/pdf'}),file.filename);
  const response=await fetch('https://www.googleapis.com/upload/drive/v3/files?uploadType=multipart&fields=id,webViewLink',{method:'POST',headers:{Authorization:'Bearer '+token},body:form});
  if(!response.ok)throw Error('O Google Drive recusou o envio. Confira autorização e pasta de destino.');const result=await response.json();
  if(!result.id)throw Error('O Drive não confirmou o arquivo. Não foi possível confirmar o arquivamento.');
  local.driveLink=result.webViewLink||'https://drive.google.com/file/d/'+encodeURIComponent(result.id)+'/view';message('PDF arquivado no Google Drive.');
  }finally{local.driveBusy=false;redraw();}
 }
 async function onSubmit(e){const form=e.target.closest('[data-v2-form]');if(!form||form.dataset.v2Form==='restore')return;e.preventDefault();if(local.busy)return;local.busy=true;local.error='';
  const data=Object.fromEntries(new FormData(form)),type=form.dataset.v2Form;
  const submit=form.querySelector('[type="submit"]');if(submit){submit.disabled=true;submit.textContent='Salvando…';}
  try{
   if(type==='setup'){
    if(db.accounts.length)throw Error('O administrador já está cadastrado.');if(data.password!==data.passwordAgain)throw Error('As senhas não coincidem.');
    const user=await createLocalAccount(db,null,data);persist();sessionStorage.setItem(SESSION,user.id);
   }else if(type==='login'){
    const user=await authenticateLocal(db,data.login,data.password);if(!user)throw Error('Usuário ou senha inválidos, ou acesso desativado.');sessionStorage.setItem(SESSION,user.id);
   }else{
    requireAdmin(currentUser());
    if(type==='person'){savePerson(db,currentUser(),{...data,active:form.elements.active.checked});local.editPerson=null;}
    else if(type==='anchor')saveAnchor(db,currentUser(),data);
    else if(type==='absence'){saveAbsence(db,currentUser(),data);local.absencePerson=null;}
    else if(type==='extra'){saveExtra(db,currentUser(),data);local.extraPerson=null;local.extraShift=null;}
    else if(type==='account')await createLocalAccount(db,currentUser(),data);
    else if(type==='pcr'){
      db.pcr={source:data.source.trim().slice(0,160),roles:Object.fromEntries(['A','B','C','D'].map(r=>[r,data[r].trim().slice(0,320)]))};auditEntry(db,currentUser(),'Quadro de PCR atualizado',db.pcr.source);
    }else if(type==='drive'){
      if(data.clientId&&!/^[a-zA-Z0-9._-]+\.apps\.googleusercontent\.com$/.test(data.clientId.trim()))throw Error('Client ID Google inválido.');
      if(data.folderId&&!/^[a-zA-Z0-9_-]+$/.test(data.folderId.trim()))throw Error('ID de pasta inválido.');
      db.drive={clientId:data.clientId.trim(),folderId:data.folderId.trim()};auditEntry(db,currentUser(),'Configuração do Drive atualizada');
    }
    persist();
   }
   local.busy=false;local.error='';redraw();if(type!=='login'&&type!=='setup')message('Cadastro salvo.');
  }catch(error){local.busy=false;local.error=error.message;redraw();}
 }
 async function onClick(e){const b=e.target.closest('[data-v2-action]');if(!b)return;const action=b.dataset.v2Action;
  if(!currentUser())return;
  try{
   if(action==='logout'){sessionStorage.removeItem(SESSION);local.lastPdf=null;host.setView('schedule');redraw();return;}
   if(action==='new-person'){requireAdmin(currentUser());local.editPerson=null;redraw();return;}
   if(action==='edit-person'){requireAdmin(currentUser());local.editPerson=b.dataset.id;host.setView('roster');redraw();document.querySelector('#person-form')?.scrollIntoView({behavior:'smooth',block:'center'});return;}
   if(action==='extra-person'){requireAdmin(currentUser());local.extraPerson=b.dataset.id;local.extraShift=b.dataset.shift;if(b.dataset.fromDaily)local.month=host.getState().date.slice(0,7);host.setView('roster');redraw();document.querySelector('#extra-form')?.scrollIntoView({behavior:'smooth',block:'center'});return;}
   if(action==='remove-item'){requireAdmin(currentUser());if(!confirm('Retirar este lançamento da previsão mensal? A alteração ficará no histórico.'))return;attempt(()=>removeRosterItem(db,currentUser(),b.dataset.type,b.dataset.id));return;}
   if(action==='deactivate'){requireAdmin(currentUser());if(!confirm('Desativar este acesso? Os registros anteriores manterão o nome do executor.'))return;attempt(()=>deactivateLocalAccount(db,currentUser(),b.dataset.id));return;}
   if(action==='load-roster'){
    const s=host.getState();if(!groupForDate(db,s.date,s.shift))throw Error('O administrador precisa cadastrar a referência 12×36 deste turno.');
    const people=plannedTeam(db,s.date,s.shift);if(!people.length)throw Error('Nenhum profissional previsto. Revise o cadastro, as folgas e as férias.');
    if(!confirm('Carregar a equipe prevista para esta data e turno? Os pacientes de quem sair ficarão disponíveis para redistribuição.'))return;
    host.record('Antes de carregar equipe prevista');
    s.rosterProfiles||={};for(const person of s.staff)if(person.registryId)s.rosterProfiles[person.registryId]={...person};
    const previous={...s,staff:[...s.staff,...Object.entries(s.rosterProfiles).filter(([id])=>!s.staff.some(p=>p.registryId===id)).map(([,profile])=>({...profile,slot:0}))]};
    Object.assign(s,teamFromRoster(previous,people));host.resetDraft();host.saveState();auditEntry(db,currentUser(),'Equipe prevista carregada',s.date+' · '+s.shift);persist();message('Equipe carregada. Confirme presenças e gere ou ajuste a distribuição.');return;
   }
   if(action==='archive'){host.applyDraft();touch(host.getState());host.saveState();archiveCensus(db,host.getState(),currentUser());persist();message('Plantão registrado no relatório mensal. Novas revisões atualizarão esta data e turno.');return;}
   if(action==='daily-pdf'||action==='monthly-pdf'){if(local.pdfBusy)return;local.pdfBusy=true;try{await pdf(action==='daily-pdf'?'daily':'monthly');}finally{local.pdfBusy=false;}return;}
   if(action==='drive-upload'){if(!local.driveBusy)await uploadDrive();return;}
   if(action==='download-last'&&local.lastPdf){downloadBytes(local.lastPdf.bytes,local.lastPdf.filename,'application/pdf');return;}
   if(action==='share-last'&&local.lastPdf){const file=new File([local.lastPdf.bytes],local.lastPdf.filename,{type:'application/pdf'});if(!navigator.canShare?.({files:[file]}))throw Error('Compartilhamento de arquivos indisponível neste navegador. Use Baixar PDF e envie para o Drive.');await navigator.share({files:[file],title:'UCG-ESCALA'});return;}
   if(action==='management-backup'){requireAdmin(currentUser());downloadBytes(JSON.stringify({format:'ucg-backup-v2',database:db,scale:host.getState()},null,2),'ucg-escala-backup-'+new Date().toISOString().slice(0,10)+'.json','application/json');message('Backup administrativo exportado.');return;}
  }catch(error){if(error.name!=='AbortError')message(error.message,true);}
 }
 root.addEventListener('submit',onSubmit);root.addEventListener('click',onClick);
 root.addEventListener('change',async e=>{
  const x=e.target;if(x.dataset.v2Field){if(['month','shift','reportShift'].includes(x.dataset.v2Field)&&x.value){local[x.dataset.v2Field]=x.value;redraw();}return;}
  if(x.id!=='management-import'||!x.files?.[0])return;
  try{requireAdmin(currentUser());const file=x.files[0];if(file.size>20_000_000)throw Error('Backup acima de 20 MB.');const content=JSON.parse(await file.text());
   if(content.format!=='ucg-backup-v2'||content.database?.schema!==2||!Array.isArray(content.database.accounts)||!Array.isArray(content.database.people)||!content.scale?.beds||!content.database.accounts.some(a=>a.active&&a.role==='admin'))throw Error('Backup completo incompatível.');
   local.pendingImport=content;host.setView('admin');redraw();const target=document.createElement('section');target.className='panel panel-body';target.innerHTML=`<h2>Confirmar restauração</h2><p>Entre com um administrador do arquivo de backup. Os dados locais serão substituídos após a confirmação.</p><form data-v2-form="restore" class="stack-form">${input('Usuário do backup','login','','text','required')}${input('Senha do backup','password','','password','required')}<button class="btn btn-primary" type="submit">Confirmar substituição</button>${button('Cancelar','cancel-import')}</form>`;root.querySelector('.workspace').prepend(target);target.scrollIntoView({block:'start'});
  }catch(error){message(error.message,true);}
 });
 // Uma segunda etapa autentica o administrador do arquivo antes de substituir.
 root.addEventListener('submit',async e=>{
  if(e.target.dataset.v2Form!=='restore')return;e.preventDefault();
  try{requireAdmin(currentUser());const data=Object.fromEntries(new FormData(e.target)),content=local.pendingImport;if(!content)throw Error('Selecione o backup novamente.');
   const user=await authenticateLocal(content.database,data.login,data.password);if(user?.role!=='admin')throw Error('Informe um administrador ativo do backup.');
   if(!confirm('Substituir os dados locais por este backup? Exporte o backup atual antes, se necessário.'))return;
   const next=content.database;localStorage.setItem(KEY,JSON.stringify(next));db=next;sessionStorage.setItem(SESSION,user.id);host.replaceState(content.scale);auditEntry(db,user,'Backup administrativo restaurado');persist();local.pendingImport=null;message('Backup restaurado.');
  }catch(error){message(error.message,true);}
 });
 root.addEventListener('click',e=>{if(e.target.closest('[data-v2-action="cancel-import"]')){local.pendingImport=null;redraw();}});
 // Uma desativação feita em outra aba invalida a sessão desta aba.
 window.addEventListener('storage',e=>{if(e.key===KEY){try{const next=JSON.parse(e.newValue);if(next?.schema===2){db=next;redraw();}}catch{message('O cadastro mudou em outra aba. Reabra o aplicativo.',true);}}});
 return {currentUser,admin,loginView,sessionPanel,touch,sheetPcr,toolbar,dimensions,renderView,drivePanel,hasPdf:()=>!!local.lastPdf,
  actor:()=>actorStamp(currentUser()),onPrinted:()=>{if(currentUser()&&!host.getState().demo){archiveCensus(db,host.getState(),currentUser());persist();}},
  extraButton:person=>admin()&&person.registryId?button('Extra','extra-person',`data-id="${html(person.registryId)}" data-shift="${host.getState().shift}" data-from-daily="true"`):'',
  pcr:()=>db.pcr};
}
