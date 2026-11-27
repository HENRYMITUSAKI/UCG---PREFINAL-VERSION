import { fugulinScore, fugulinCategory, FUGULIN_CATEGORIES } from './engine.js';
import { nurseRoles } from './planning.js';

// No identificadores civis, contatos, dados de saúde ou motivo de afastamento.
// Todas as datas são civis. UTC aqui evita que horário de verão altere o ciclo.
export const TEAM_LABELS={dayA:'Diurno A',dayB:'Diurno B',nightA:'Noturno A',nightB:'Noturno B'};
export const ROLE_LABELS={tech:'Técnico(a)',nurse:'Enfermeiro(a)'};
export const INSTITUTIONAL_PCR={
 source:'IDPC · SEC.POP.ASS.029 · revisão 006 · síntese dos trechos enviados (p. 5–9 e 11/13)',
 roles:{
  A:'Via aérea · cabeceira. Manter vias aéreas pérvias; realizar abertura conforme indicação e auxiliar na fixação da cânula após confirmação do posicionamento.',
  B:'Ventilação e oxigenação · ao lado da via aérea. Conectar BVM ao oxigênio, ventilar e acompanhar expansão torácica e oxigenação; auxiliar após via aérea avançada.',
  C:'Compressões e monitorização · à altura torácica. Organizar compressões e monitorização, com revezamento preferencialmente a cada 2 minutos ou antes se houver fadiga.',
  D:'Acesso, medicações e registro · próximo ao carro de parada. Marcar o início do atendimento; puncionar acesso venoso ou auxiliar no intraósseo quando indicado. Medicações conforme POP.'
 }
};
export function civilDate(value){
  if(!/^\d{4}-\d{2}-\d{2}$/.test(value||''))return null;
  const n=Date.parse(value+'T12:00:00Z');
  return Number.isFinite(n)&&new Date(n).toISOString().slice(0,10)===value?n:null;
}
export function monthDates(month){
  if(!/^\d{4}-\d{2}$/.test(month||'')||civilDate(month+'-01')===null)return [];
  const start=civilDate(month+'-01'),days=new Date(Date.UTC(Number(month.slice(0,4)),Number(month.slice(5)),0)).getUTCDate();
  return Array.from({length:days},(_,i)=>new Date(start+i*86400000).toISOString().slice(0,10));
}
export function emptyManagement(){return {
  schema:2,people:[],anchors:{day:[],night:[]},absences:[],extras:[],archive:{},audit:[],
  accounts:[],pcr:JSON.parse(JSON.stringify(INSTITUTIONAL_PCR)),drive:{clientId:'',folderId:''}
};}
export function normalizedLogin(value){return String(value||'').trim().toLowerCase();}
export function actorStamp(user){return user?{id:user.id,name:user.name,role:user.role}:null;}
export function auditEntry(db,user,action,details=''){
  if(!user)throw Error('Entre com seu acesso para continuar.');
  db.audit.push({id:crypto.randomUUID(),when:new Date().toISOString(),actor:actorStamp(user),action,details});
}
export function requireAdmin(user){if(!user?.active||user.role!=='admin')throw Error('Somente o administrador pode alterar o cadastro prévio.');}
export function savePerson(db,user,data){
  requireAdmin(user);
  const name=String(data.name||'').trim().slice(0,85);
  if(!name||!Object.hasOwn(ROLE_LABELS,data.role)||!Object.hasOwn(TEAM_LABELS,data.team))throw Error('Informe nome, categoria e turma.');
  const old=db.people.find(p=>p.id===data.id);
  const person={id:old?.id||crypto.randomUUID(),name,role:data.role,team:data.team,
    post:['A','B'].includes(data.post)?data.post:'A',active:data.active!==false};
  if(old)Object.assign(old,person);else db.people.push(person);
  auditEntry(db,user,old?'Cadastro alterado':'Profissional cadastrado',`${person.name} · ${TEAM_LABELS[person.team]}`);
  return person;
}
export function saveAnchor(db,user,{shift,effectiveFrom,anchorDate}){
  requireAdmin(user);
  if(!['day','night'].includes(shift)||civilDate(effectiveFrom)===null||civilDate(anchorDate)===null)throw Error('Informe a vigência e uma data em que a turma A trabalha.');
  const rule={effectiveFrom,anchorDate};
  db.anchors[shift]=[...db.anchors[shift].filter(a=>a.effectiveFrom!==effectiveFrom),rule].sort((a,b)=>a.effectiveFrom.localeCompare(b.effectiveFrom));
  auditEntry(db,user,'Referência 12×36 ajustada',`${shift==='day'?'Diurno':'Noturno'} · desde ${effectiveFrom} · turma A em ${anchorDate}`);
  return rule;
}
export function groupForDate(db,date,shift){
  const n=civilDate(date);if(n===null||!['day','night'].includes(shift))return null;
  const rule=[...(db.anchors[shift]||[])].filter(a=>a.effectiveFrom<=date).sort((a,b)=>b.effectiveFrom.localeCompare(a.effectiveFrom))[0];
  if(!rule||civilDate(rule.anchorDate)===null)return null;
  return Math.abs(Math.round((n-civilDate(rule.anchorDate))/86400000))%2===0?'A':'B';
}
export function inRange(date,row){return row.start<=date&&date<=row.end;}
export function personStatus(db,person,date,shift){
  if(!person.active)return {code:'inactive',label:'Inativo'};
  const absent=db.absences.filter(a=>a.personId===person.id&&inRange(date,a));
  if(absent.length){const kind=absent.some(a=>a.kind==='vacation')?'vacation':'off';return {code:kind,label:kind==='vacation'?'Férias':'Folga'};}
  const extra=db.extras.find(e=>e.personId===person.id&&e.date===date&&(e.shift===shift||e.shift==='both'));
  if(extra)return {code:'extra',label:extra.shift==='both'?'Extra · 24h':'Extra',extraId:extra.id};
  const group=groupForDate(db,date,shift);
  if(!group)return {code:'unconfigured',label:'Referência pendente'};
  const duty=person.team===shift+group;
  return {code:duty?'duty':'rest',label:duty?'Plantão':'Descanso'};
}
export function plannedTeam(db,date,shift){return db.people.filter(p=>['duty','extra'].includes(personStatus(db,p,date,shift).code)).map(p=>({...p,extra:personStatus(db,p,date,shift).code==='extra'}));}
export function saveAbsence(db,user,data){
  requireAdmin(user);
  const person=db.people.find(p=>p.id===data.personId&&p.active);
  if(!person||!['off','vacation'].includes(data.kind)||civilDate(data.start)===null||civilDate(data.end)===null||data.end<data.start)throw Error('Selecione um profissional e um período válido de folga ou férias.');
  if(db.extras.some(e=>e.personId===person.id&&inRange(e.date,data)))throw Error('Existe um extra neste período. Retire esse extra antes de registrar a ausência.');
  const row={id:crypto.randomUUID(),personId:person.id,kind:data.kind,start:data.start,end:data.end};
  db.absences.push(row);auditEntry(db,user,'Ausência registrada',`${person.name} · ${data.kind==='vacation'?'Férias':'Folga'} · ${row.start} a ${row.end}`);return row;
}
export function saveExtra(db,user,data){
  requireAdmin(user);
  const person=db.people.find(p=>p.id===data.personId&&p.active);
  if(!person||!['day','night','both'].includes(data.shift)||civilDate(data.date)===null)throw Error('Informe profissional, data e duração do extra.');
  if(db.absences.some(a=>a.personId===person.id&&inRange(data.date,a)))throw Error('Há folga ou férias nessa data. Corrija o registro de ausência antes de autorizar o extra.');
  const shifts=data.shift==='both'?['day','night']:[data.shift];
  if(db.extras.some(e=>e.personId===person.id&&e.date===data.date&&(e.shift==='both'||shifts.includes(e.shift))))throw Error('Já existe um extra que abrange esse turno.');
  if(data.shift!=='both'&&personStatus(db,person,data.date,data.shift).code==='duty')throw Error('Esse profissional já tem plantão regular nesse turno. Para jornada diurna e noturna, escolha 24 horas.');
  const row={id:crypto.randomUUID(),personId:person.id,date:data.date,shift:data.shift,actor:actorStamp(user)};
  db.extras.push(row);auditEntry(db,user,'Extra autorizado',`${person.name} · ${row.date} · ${row.shift==='both'?'24 horas':row.shift==='day'?'Diurno':'Noturno'}`);return row;
}
export function removeRosterItem(db,user,type,id){
  requireAdmin(user);if(!['absences','extras'].includes(type))throw Error('Registro inválido.');
  const row=db[type].find(x=>x.id===id);if(!row)return;
  db[type]=db[type].filter(x=>x.id!==id);auditEntry(db,user,'Lançamento prévio removido',`${type==='extras'?'Extra':'Ausência'} · ${db.people.find(p=>p.id===row.personId)?.name||'Profissional'} · ${row.date||row.start}`);
}

// Mantém as atribuições do mesmo profissional e deixa as saídas sem técnico.
// Identidades são estáveis e não dependem do número da escala ou de nomes iguais.
export function teamFromRoster(current,people){
  const techs=people.filter(p=>p.role==='tech'),nurses=people.filter(p=>p.role==='nurse');
  if(techs.length>46)throw Error('A equipe excede as 46 posições do protótipo.');
  const mapping={},used=new Set();
  const staff=techs.map((p,i)=>{
    let old=current.staff.find(s=>s.registryId===p.id);
    if(!old){const matches=current.staff.filter(s=>!s.registryId&&s.name===p.name);if(matches.length===1)old=matches[0];}
    if(old&&old.slot>0&&!used.has(old.slot)){mapping[old.slot]=i+1;used.add(old.slot);}
    return {...(old||{sex:'',woman:false,canBedridden:true,canEnteral:true,pcrRole:'',duty:''}),
      slot:i+1,registryId:p.id,name:p.name,post:p.post,role:'tech',active:true,extra:p.extra};
  });
  // Preserve compatibility with older backups (at least nine available slots).
  while(staff.length<9)staff.push({slot:staff.length+1,name:'Profissional '+(staff.length+1),post:'B',role:'tech',active:false,sex:'',woman:false,canBedridden:true,canEnteral:true,pcrRole:'',duty:''});
  const assignment=Object.fromEntries(Object.entries(current.assignment).filter(([,slot])=>mapping[slot]).map(([bed,slot])=>[bed,mapping[slot]]));
  const count=nurses.length>=4?4:nurses.length===3?3:2,roles=nurseRoles(count),names={A:'',A2:'',AB:'',B:'',B2:''},ids={};
  const available=[...nurses];
  for(const role of roles){let i=available.findIndex(p=>p.post===role.post);if(i<0)i=available.length?0:-1;if(i>=0){const p=available.splice(i,1)[0];names[role.id]=p.name;ids[role.id]=p.id;}}
  return {staff,assignment,nurseCount:count,nurses:names,nurseRegistryIds:ids,nursePresentCount:nurses.length,
    rosterWarnings:[nurses.length<2?`${nurses.length} enfermeiro(s) previsto(s); quadros sem nome aguardam preenchimento.`:'',nurses.length>4?'Mais de 4 enfermeiros previstos: ajuste a cobertura na equipe diária.':''].filter(Boolean),
    nurseOverflow:available.map(p=>({id:p.id,name:p.name})),supportStaff:current.supportStaff,
    nurseOverrides:{},stale:true,demo:current.demo,lastError:[]};
}

export function censusSnapshot(state,user){
  if(civilDate(state.date)===null||!['day','night'].includes(state.shift))throw Error('Data ou turno inválido.');
  const occupied=state.beds.filter(b=>b.status==='occupied'),valid=occupied.filter(b=>fugulinScore(b)!==null);
  const technicians=state.staff.filter(s=>s.active&&s.role==='tech');
  const patients=occupied.length,techs=technicians.length,sum=valid.reduce((n,b)=>n+fugulinScore(b),0);
  const categories=Object.fromEntries(FUGULIN_CATEGORIES.map(c=>[c,occupied.filter(b=>fugulinCategory(b)===c).length]));
  const missing=occupied.filter(b=>!state.staff.some(s=>s.active&&s.slot===Number(state.assignment[b.id]))).length;
  return {date:state.date,shift:state.shift,patients,technicians:techs,
    nurses:Object.values(state.nurses||{}).filter(n=>String(n).trim()).length+(state.nurseOverflow||[]).length,
    support:(state.supportStaff||[]).filter(s=>s.name?.trim()).length,
    extras:technicians.filter(s=>s.extra).length,fugulinTotal:sum,classified:valid.length,unclassified:patients-valid.length,categories,
    patientsPerTech:techs?patients/techs:null,fugulinPerTech:techs&&valid.length?sum/techs:null,
    pending:missing,manual:!!state.manualOverride,stale:!!state.stale,demo:!!state.demo,
    recordedAt:new Date().toISOString(),actor:actorStamp(user),executor:state.audit?.updatedBy||actorStamp(user)};
}
export function archiveCensus(db,state,user){
  if(!user?.active)throw Error('Entre com seu acesso para registrar.');
  if(state.demo)throw Error('Dados de demonstração não entram no relatório. Confirme a equipe e os leitos do plantão.');
  const row=censusSnapshot(state,user),key=row.date+'|'+row.shift,old=db.archive[key];
  db.archive[key]={...row,revision:(old?.revision||0)+1,firstRecordedAt:old?.firstRecordedAt||row.recordedAt};
  auditEntry(db,user,old?'Registro mensal atualizado':'Plantão registrado',key);return db.archive[key];
}
export function monthlyCensus(db,month,shift='both'){
  const rows=monthDates(month).flatMap(date=>(shift==='both'?['day','night']:[shift]).map(turn=>db.archive[date+'|'+turn]||{date,shift:turn,missing:true}));
  const recorded=rows.filter(r=>!r.missing),patientObservations=recorded.reduce((n,r)=>n+r.patients,0),techPresences=recorded.reduce((n,r)=>n+r.technicians,0),classified=recorded.reduce((n,r)=>n+r.classified,0),fugulinTotal=recorded.reduce((n,r)=>n+r.fugulinTotal,0);
  return {month,shift,rows,recorded:recorded.length,missing:rows.length-recorded.length,patientObservations,techPresences,classified,fugulinTotal,
    patientsPerTech:techPresences?patientObservations/techPresences:null,fugulinPerTech:techPresences&&classified?fugulinTotal/techPresences:null};
}
// Referência informativa por 24h (Parecer Normativo Cofen 1/2024).
// Não é um teto de pacientes/técnico nem uma restrição do motor de distribuição.
export const COFEN_REFERENCE={
  'Cuidados mínimos':{hours:4,nurses:.33},'Cuidados intermediários':{hours:6,nurses:.33},
  'Alta dependência':{hours:10,nurses:.36},'Cuidados semi-intensivos':{hours:10,nurses:.42},'Cuidados intensivos':{hours:18,nurses:.52}
};
export function careReference(beds){
  const occupied=beds.filter(b=>b.status==='occupied'),categories=Object.entries(COFEN_REFERENCE).map(([label,c])=>{
    const count=occupied.filter(b=>fugulinCategory(b)===label).length;return {label,count,hours:count*c.hours,perPatient:c.hours,nurseFraction:c.nurses};
  });
  const classified=categories.reduce((n,c)=>n+c.count,0),hours=categories.reduce((n,c)=>n+c.hours,0);
  return {categories,hours,classified,patients:occupied.length,complete:classified===occupied.length,missing:occupied.length-classified};
}

// Acesso de teste local. Um servidor deverá validar permissões e sessões em produção.
export async function passwordDigest(password,saltHex){
  if(!globalThis.crypto?.subtle)throw Error('Abra o app por HTTPS ou localhost para usar os acessos de teste.');
  const salt=saltHex?Uint8Array.from(saltHex.match(/.{2}/g).map(n=>parseInt(n,16))):crypto.getRandomValues(new Uint8Array(16));
  const key=await crypto.subtle.importKey('raw',new TextEncoder().encode(password),'PBKDF2',false,['deriveBits']);
  const hash=await crypto.subtle.deriveBits({name:'PBKDF2',hash:'SHA-256',salt,iterations:210000},key,256);
  const hex=bytes=>Array.from(bytes,n=>n.toString(16).padStart(2,'0')).join('');
  return {salt:hex(salt),hash:hex(new Uint8Array(hash)),iterations:210000};
}
export async function createLocalAccount(db,admin,data){
  if(db.accounts.length)requireAdmin(admin);
  const login=normalizedLogin(data.login),name=String(data.name||'').trim().slice(0,85);
  if(!name||!/^[a-z0-9._-]{3,50}$/.test(login)||String(data.password||'').length<10)throw Error('Preencha nome, usuário (3–50 letras/números) e senha de pelo menos 10 caracteres.');
  if(db.accounts.some(a=>a.login===login))throw Error('Esse usuário já está cadastrado.');
  const digest=await passwordDigest(data.password),account={id:crypto.randomUUID(),name,login,role:db.accounts.length&&data.role!=='admin'?'nurse':'admin',active:true,...digest};
  db.accounts.push(account);auditEntry(db,admin||account,'Acesso criado',`${name} · ${account.role==='admin'?'Administrador':'Enfermeiro'}`);return account;
}
export async function authenticateLocal(db,login,password){
  const user=db.accounts.find(a=>a.login===normalizedLogin(login)&&a.active);if(!user)return null;
  const digest=await passwordDigest(password,user.salt);return digest.hash===user.hash?user:null;
}
export function deactivateLocalAccount(db,admin,id){
  requireAdmin(admin);const account=db.accounts.find(a=>a.id===id&&a.active);if(!account)return;
  if(account.id===admin.id)throw Error('Use outro administrador para desativar seu acesso.');
  if(account.role==='admin'&&db.accounts.filter(a=>a.active&&a.role==='admin').length<=1)throw Error('Mantenha pelo menos um administrador ativo.');
  account.active=false;delete account.hash;delete account.salt;auditEntry(db,admin,'Acesso desativado',account.name);
}
