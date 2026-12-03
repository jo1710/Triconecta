(function(){
'use strict';
var MOD=['Natação','Ciclismo','Corrida','Brick (bike + corrida)','Força / funcional','Transição','Descanso'];
var SPORTS=['Triathlon','Duathlon','Aquathlon','Corrida','Ciclismo','Natação','Outra'];
var DIAS=['Seg','Ter','Qua','Qui','Sex','Sáb','Dom'];
var INTENS=['—','Z1 (leve)','Z2 (aeróbico)','Z3 (moderado)','Z4 (limiar)','Z5 (máximo)'];
var BEH={otimo:['Ótimo','ok'],bom:['Bom','ok'],regular:['Regular','amber'],ruim:['Precisa melhorar','warn']};
var KINDS=['Escolinha','Associação','Equipe','Clube'];
var TOPICS={geral:['💬','Geral','Avisos e conversa livre do grupo.'],competicoes:['🏁','Competições','Provas, inscrições, viagens e resultados. Dá para compartilhar uma competição do calendário.'],treinos:['📋','Treinos','Dúvidas sobre planilhas, feedback e ajustes de treino.'],comportamento:['🙂','Comportamento','Combinados de conduta, disciplina e convivência. Evite expor um aluno na frente da turma: registros individuais ficam na ficha do aluno.']};

var S={uid:null,me:null,profiles:{},groups:{},members:{},plans:[],records:[],events:[],posts:[],login:false,secrets:{},
  tab:'inicio',gsel:null,asel:null,agrp:null,fsub:'resultado',ev:{scope:'todas',sport:'todas',level:'base',state:'todas',q:'',past:false},tgrp:'todas',gate:null,ready:false};
var db=null,auth=null;

/* ---------- helpers ---------- */
function $(s,r){return (r||document).querySelector(s)}
function h(tag,attrs){
  var e=document.createElement(tag),a=attrs||{},k;
  for(k in a){var v=a[k];
    if(k==='class')e.className=v;
    else if(k.slice(0,2)==='on')e.addEventListener(k.slice(2),v);
    else if(k==='value')e.value=v;
    else if(v===true)e.setAttribute(k,'');
    else if(v!==false&&v!=null)e.setAttribute(k,v);}
  for(var i=2;i<arguments.length;i++)add(e,arguments[i]);
  return e;
}
function add(e,c){
  if(c==null||c===false)return;
  if(Array.isArray(c)){c.forEach(function(x){add(e,x)});return}
  e.append(c.nodeType?c:document.createTextNode(String(c)));
}
function toast(m){var t=h('div',{class:'toast',role:'status'},m);document.body.append(t);setTimeout(function(){t.remove()},4200)}
function pad(n){return String(n).padStart(2,'0')}
function todayISO(){var d=new Date();return d.getFullYear()+'-'+pad(d.getMonth()+1)+'-'+pad(d.getDate())}
function pd(iso){var p=String(iso||'').split('-').map(Number);return new Date(p[0],(p[1]||1)-1,p[2]||1)}
function fmt(iso){if(!iso)return '';return pd(iso).toLocaleDateString('pt-BR',{day:'2-digit',month:'short',year:'numeric'}).replace(/\./g,'')}
function fmtShort(iso){if(!iso)return '';return pd(iso).toLocaleDateString('pt-BR',{day:'2-digit',month:'short'}).replace(/\./g,'')}
function daysUntil(iso){var t=pd(todayISO());return Math.round((pd(iso)-t)/864e5)}
function nid(){return Date.now().toString(36)+Math.random().toString(36).slice(2,7)}
function mkcode(){var c='ABCDEFGHJKLMNPQRSTUVWXYZ23456789',s='';for(var i=0;i<6;i++)s+=c[Math.floor(Math.random()*c.length)];return s}
function nameOf(id){var p=S.profiles[id];return (p&&p.name)||'Ex-participante'}
function initials(n){return String(n||'?').trim().split(/\s+/).slice(0,2).map(function(x){return x[0]||''}).join('').toUpperCase()||'?'}
function isCoach(){return !!(S.me&&S.me.role==='professor')}
function myGids(){return (S.me&&S.me.groupIds)||[]}
function myGroups(){return myGids().filter(function(g){return S.groups[g]}).map(function(g){return Object.assign({id:g},S.groups[g])})}
function membersOf(gid,role){return Object.keys(S.profiles).filter(function(id){var p=S.profiles[id];return (p.groupIds||[]).indexOf(gid)>=0&&(!role||p.role===role)})}
function avg(a){return a.length?a.reduce(function(x,y){return x+y},0)/a.length:null}
function f1(n){return n==null?'—':(Math.round(n*10)/10).toLocaleString('pt-BR')}
function httpsOnly(u){u=String(u||'').trim();return /^https:\/\//i.test(u)?u:''}
function fld(label,input){return h('label',{class:'fld'},h('span',null,label),input)}
function sel(opts,val,attrs){
  var s=h('select',attrs);
  opts.forEach(function(o){var v=Array.isArray(o)?o[0]:o,l=Array.isArray(o)?o[1]:o;var op=h('option',{value:v},l);if(v===val)op.selected=true;s.append(op)});
  return s;
}
function dayLabel(d){var t=new Date(),y=new Date();y.setDate(t.getDate()-1);
  if(d.toDateString()===t.toDateString())return 'Hoje';if(d.toDateString()===y.toDateString())return 'Ontem';
  return d.toLocaleDateString('pt-BR',{day:'2-digit',month:'long',year:'numeric'})}
function colorOf(id){var n=0,s=String(id);for(var i=0;i<s.length;i++)n=(n*31+s.charCodeAt(i))%360;return 'hsl('+n+' 55% 42%)'}
var chatPos=null;
function copyBtn(code){return h('button',{class:'btn sm',onclick:function(){try{navigator.clipboard.writeText(code).then(function(){toast('Código copiado.')},function(){toast('Copie manualmente: '+code)})}catch(e){toast('Copie manualmente: '+code)}}},'Copiar')}
function pill(t,c){return h('span',{class:'pill '+(c||'')},t)}
function modPill(m){var c=/Nata/.test(m)?'swim':/Cicl|Brick/.test(m)?'bike':/Corr/.test(m)?'run':'';return pill(m,c)}
async function safe(fn){
  try{await fn();return true}
  catch(e){console.error(e);toast(e&&e.code==='permission-denied'?'Você não tem permissão para fazer isso.':'Não foi possível salvar. Confira sua conexão.');return false}
}
function modal(title,body,wide){
  var ov=h('div',{class:'ov',onmousedown:function(e){if(e.target===ov)close()}});
  var box=h('div',{class:'modal'+(wide?' wide':''),role:'dialog','aria-modal':'true','aria-label':title},h('h3',null,title),body);
  ov.append(box);document.body.append(ov);
  function close(){ov.remove()}
  var f=box.querySelector('input,select,textarea');if(f){try{f.focus()}catch(e){}}
  return {close:close,box:box};
}
function confirmBox(msg,yesLabel,onYes){
  var m;
  var body=h('div',null,h('p',null,msg),h('div',{class:'row end'},
    h('button',{class:'btn',onclick:function(){m.close()}},'Cancelar'),
    h('button',{class:'btn danger',onclick:function(){m.close();onYes()}},yesLabel)));
  m=modal('Confirmar',body);
}

/* ---------- render scheduling ---------- */
var rt=null;
function schedule(){
  if(rt)return;
  rt=setTimeout(function(){
    rt=null;
    var a=document.activeElement;
    if(a&&a.id!=='chatin'&&a.closest&&a.closest('#view')&&(a.tagName==='TEXTAREA'||(a.tagName==='INPUT'&&/text|search|number|date|url/.test(a.type)))){schedule();return}
    render();
  },a_delay());
}
function a_delay(){var a=document.activeElement;return (a&&a.id!=='chatin'&&a.closest&&a.closest('#view')&&/TEXTAREA|INPUT/.test(a.tagName))?900:60}

/* ---------- data ---------- */
var errShown=false;
function onErr(e){if(S.leaving)return;console.error(e);if(!errShown){errShown=true;toast('Falha ao carregar alguns dados. Recarregue a página.')}}
function snapMap(snap){var o={};snap.docs.forEach(function(d){o[d.id]=d.data()});return o}
function snapList(snap,gid){return snap.docs.map(function(d){var o=Object.assign({id:d.id},d.data());if(gid)o.groupId=gid;return o})}
var subs={},parts={plans:{},records:{},posts:{}},fsEvents=[],staticEvents=[];
function gpath(gid,sub){return 'groups/'+gid+(sub?'/'+sub:'')}
function startSubs(){
  var lastMe='';
  db.doc('profiles/'+S.uid).onSnapshot({includeMetadataChanges:true},function(s){
    /* com o cache offline o perfil chega duas vezes (aparelho e servidor): só redesenha se mudou,
       para não apagar o que a pessoa está digitando na tela de criar perfil */
    /* enquanto a gravação do perfil (ex.: entrar/criar grupo) não foi confirmada pelo servidor,
       não começa a ler o grupo novo: o servidor ainda negaria a leitura */
    S.mePending=s.metadata.hasPendingWrites;
    var key=(s.exists?JSON.stringify(s.data()):'-')+(S.mePending?'*':'');
    if(S.ready&&key===lastMe)return;
    lastMe=key;
    S.me=s.exists?s.data():null;S.ready=true;
    if(S.me)S.me.uid=S.uid;
    syncSubs();schedule();
  },function(e){if(S.leaving)return;console.error(e);S.gate='Não foi possível carregar seu perfil. Recarregue a página.';render()});
  db.collection('events').onSnapshot(function(s){fsEvents=snapList(s);mergeEvents();schedule()},onErr);
  fetch('data/eventos.json',{cache:'no-cache'}).then(function(r){return r.ok?r.json():[]}).then(function(list){
    staticEvents=(Array.isArray(list)?list:[]).map(function(e){e.url=httpsOnly(e.url);return e});mergeEvents();schedule();
  }).catch(function(e){console.error(e)});
}
function mergeEvents(){S.events=staticEvents.concat(fsEvents)}
function collect(){
  function flat(o){return Object.keys(o).reduce(function(a,k){return a.concat(o[k])},[])}
  S.plans=flat(parts.plans);S.records=flat(parts.records);S.posts=flat(parts.posts);
  var prof={};
  Object.keys(S.members).forEach(function(gid){
    var mem=S.members[gid];
    Object.keys(mem).forEach(function(uid){
      var p=prof[uid]||(prof[uid]={name:mem[uid].name,role:mem[uid].role,groupIds:[]});
      p.groupIds.push(gid);
    });
  });
  if(S.me)prof[S.uid]=Object.assign({},prof[S.uid]||{},{name:S.me.name,role:S.me.role,groupIds:myGids()});
  S.profiles=prof;
}
var pending={};
function lostGroup(gid){
  return function(e){
    if(S.leaving)return;
    if(!(e&&e.code==='permission-denied')){onErr(e);return}
    if(pending[gid])return;
    /* Pode ser só um atraso (o grupo acabou de ser criado/aceito no servidor) ou a pessoa
       realmente saiu/foi removida. Para tudo deste grupo, espera e confere. */
    pending[gid]=true;
    Object.keys(subs).forEach(function(k){if(k.split('|')[1]===gid){try{subs[k]()}catch(x){}delete subs[k]}});
    setTimeout(function(){
      db.doc(gpath(gid,'members/'+S.uid)).get().then(function(d){
        delete pending[gid];
        if(d.exists){syncSubs();return}
        throw {code:'permission-denied'};
      }).catch(function(){
        delete pending[gid];
        delete S.groups[gid];delete S.members[gid];
        ['plans','records','posts'].forEach(function(kind){Object.keys(parts[kind]).forEach(function(k){if(k.split('|')[1]===gid)delete parts[kind][k]})});
        if(myGids().indexOf(gid)>=0)db.doc('profiles/'+S.uid).update({groupIds:firebase.firestore.FieldValue.arrayRemove(gid)}).catch(function(){});
        collect();schedule();
      });
    },1500);
  };
}
function syncSubs(){
  var want={};
  if(S.me){
    var coach=isCoach(),uid=S.uid;
    myGids().forEach(function(gid){
      if(pending[gid])return;
      if(S.mePending&&navigator.onLine&&!subs['g|'+gid])return; /* grupo novo ainda não confirmado */
      var err=lostGroup(gid);
      want['g|'+gid]=function(){return db.doc(gpath(gid)).onSnapshot(function(s){if(s.exists)S.groups[gid]=s.data();else delete S.groups[gid];schedule()},err)};
      want['m|'+gid]=function(){return db.collection(gpath(gid,'members')).onSnapshot(function(s){S.members[gid]=snapMap(s);collect();schedule()},err)};
      function into(kind,key,q){want[key]=function(){return q().onSnapshot(function(s){parts[kind][key]=snapList(s,gid);collect();schedule()},err)}}
      if(coach){
        into('plans','pl|'+gid,function(){return db.collection(gpath(gid,'plans'))});
        into('records','rc|'+gid,function(){return db.collection(gpath(gid,'records'))});
      }else{
        into('plans','pa|'+gid,function(){return db.collection(gpath(gid,'plans')).where('target','==','all')});
        into('plans','pu|'+gid,function(){return db.collection(gpath(gid,'plans')).where('target','==',uid)});
        into('records','rc|'+gid,function(){return db.collection(gpath(gid,'records')).where('studentId','==',uid)});
      }
      into('posts','po|'+gid,function(){return db.collection(gpath(gid,'posts')).orderBy('ts','desc').limit(300)});
    });
  }
  Object.keys(subs).forEach(function(k){
    if(!want[k]){
      try{subs[k]()}catch(e){}
      delete subs[k];
      ['plans','records','posts'].forEach(function(kind){delete parts[kind][k]});
      var gid=k.split('|')[1];
      if(k.indexOf('g|')===0)delete S.groups[gid];
      if(k.indexOf('m|')===0)delete S.members[gid];
    }
  });
  Object.keys(want).forEach(function(k){if(!subs[k])subs[k]=want[k]()});
  collect();
}
function banner(t){var b=$('#banner');b.textContent='';if(t)b.append(h('div',{class:'banner'},t))}

/* ---------- screens ---------- */
function render(){
  var root=$('#app');
  var log0=$('#chatlog'),in0=$('#chatin'),keep=null;
  if(log0)chatPos={key:log0.getAttribute('data-key'),top:log0.scrollTop,bottom:log0.scrollHeight-log0.scrollTop-log0.clientHeight<40};
  if(in0)keep={v:in0.value,f:document.activeElement===in0,s:in0.selectionStart};
  root.textContent='';
  if(S.gate){root.append(gateView(S.gate));return}
  if(S.login){root.append(loginView());return}
  if(!S.ready){root.append(h('div',{class:'center muted'},'Carregando…'));return}
  /* a tela de criar perfil é montada uma vez e reaproveitada, para não perder o que foi digitado */
  if(!S.me){if(!S.onbEl)S.onbEl=onboarding();root.append(S.onbEl);return}
  S.onbEl=null;
  root.append(header(),h('main',{id:'view',class:'view'},currentView()));
  var log=$('#chatlog');
  if(log){
    if(chatPos&&chatPos.key===log.getAttribute('data-key')&&!chatPos.bottom)log.scrollTop=chatPos.top;else log.scrollTop=log.scrollHeight;
    var inn=$('#chatin');
    if(inn&&keep){inn.value=keep.v;if(keep.v){inn.style.height='auto';inn.style.height=Math.min(inn.scrollHeight,120)+'px'}if(keep.f){inn.focus();try{inn.setSelectionRange(keep.s,keep.s)}catch(e){}}}
  }
}
function gateView(msg){
  return h('div',{class:'center'},h('div',{class:'brand',style:'justify-content:center;margin-bottom:12px'},h('i',null,h('b'),h('b'),h('b')),'TriConecta'),h('p',null,msg));
}
function header(){
  var tabs=[['inicio','🏠','Início'],['grupos','👥','Grupos'],['treinos','📋','Treinos'],
    [isCoach()?'alunos':'ficha',isCoach()?'🧑‍🎓':'📒',isCoach()?'Alunos':'Minha ficha'],['competicoes','🏁','Competições']];
  var nav=h('nav',{class:'tabs','aria-label':'Navegação'},tabs.map(function(t){
    return h('button',{class:S.tab===t[0]?'on':'','aria-current':S.tab===t[0]?'page':null,onclick:function(){S.tab=t[0];S.asel=null;render();window.scrollTo(0,0)}},h('span',{class:'ic'},t[1]),t[2]);
  }));
  return h('header',{class:'top'},h('div',{class:'top-in'},
    h('div',{class:'brand'},h('i',null,h('b'),h('b'),h('b')),'TriConecta'),
    h('div',{class:'spacer'}),nav,
    h('button',{class:'chip',title:'Editar meu nome',onclick:editProfile},h('span',null,S.me.name),h('span',{class:'role'},isCoach()?'Professor':'Aluno'))));
}
function currentView(){
  switch(S.tab){
    case 'grupos':return viewGrupos();
    case 'treinos':return viewTreinos();
    case 'alunos':return viewAlunos();
    case 'ficha':return fichaView(S.uid,true);
    case 'competicoes':return viewComp();
    default:return viewInicio();
  }
}

/* ---------- onboarding ---------- */
function onboarding(){
  var role=null;
  var name=h('input',{type:'text',placeholder:'Ex.: Ana Souza',maxlength:'60','aria-label':'Seu nome',value:(auth.currentUser&&auth.currentUser.displayName||'').slice(0,60)});
  var rp=h('button',{class:'role',type:'button'},h('b',null,'🏊🚴🏃 Sou professor'),h('span',{class:'muted small'},'Monto treinos, registro resultados e ocorrências.'));
  var ra=h('button',{class:'role',type:'button'},h('b',null,'🧑‍🎓 Sou aluno'),h('span',{class:'muted small'},'Vejo meus treinos e minha ficha, entro no grupo da escolinha.'));
  function pick(r){role=r;rp.classList.toggle('on',r==='professor');ra.classList.toggle('on',r==='aluno')}
  rp.onclick=function(){pick('professor')};ra.onclick=function(){pick('aluno')};
  var go=h('button',{class:'btn pri',onclick:async function(){
    var n=name.value.trim();
    if(!n){toast('Digite seu nome.');return}
    if(!role){toast('Escolha professor ou aluno.');return}
    go.disabled=true;
    var ok=await safe(function(){return db.doc('profiles/'+S.uid).set({name:n,role:role,groupIds:[],createdAt:Date.now()})});
    if(!ok)go.disabled=false;
  }},'Entrar no TriConecta');
  return h('div',{class:'view'},h('div',{class:'hero'},h('h1',null,'TriConecta'),h('p',null,'Professores e alunos de triathlon conectados: treinos, ocorrências, grupos e competições em um só lugar.')),
    h('div',{class:'card stack',style:'margin-top:14px'},h('h2',null,'Criar meu perfil'),
      fld('Seu nome',name),h('div',null,h('div',{class:'muted small',style:'margin-bottom:6px;font-weight:600'},'Eu sou…'),h('div',{class:'roles'},rp,ra)),
      h('div',{class:'row between'},h('button',{class:'btn',onclick:logout},'Sair da conta'),go)),
    h('p',{class:'muted small'},'Atenção: o papel (professor ou aluno) não pode ser trocado depois.'));
}
function editProfile(){
  var m,name=h('input',{type:'text',value:S.me.name,maxlength:'60'});
  var body=h('div',{class:'stack'},fld('Nome',name),h('p',{class:'muted small'},'Perfil: '+(isCoach()?'Professor':'Aluno')+'. Conta Google: '+((auth.currentUser&&auth.currentUser.email)||'—')+'.'),
    h('div',{class:'row between'},h('button',{class:'btn danger',onclick:function(){m.close();logout()}},'Sair da conta'),h('div',{class:'row'},h('button',{class:'btn',onclick:function(){m.close()}},'Cancelar'),
    h('button',{class:'btn pri',onclick:async function(){var n=name.value.trim();if(!n)return;
      if(await safe(function(){var b=db.batch();b.update(db.doc('profiles/'+S.uid),{name:n});
        myGids().forEach(function(g){if(S.members[g]&&S.members[g][S.uid])b.update(db.doc(gpath(g,'members/'+S.uid)),{name:n})});return b.commit()}))m.close()}},'Salvar'))));
  m=modal('Meu perfil',body);
}

/* ---------- início ---------- */
function myRecords(){return S.records}
function pendingWarnings(studentId){return S.records.filter(function(r){return r.type==='advertencia'&&r.status!=='cumprida'&&(!studentId||r.studentId===studentId)})}
function upcomingEvents(n){
  var t=todayISO();
  return S.events.filter(function(e){return (e.endDate||e.startDate)>=t}).sort(function(a,b){return a.startDate<b.startDate?-1:1}).slice(0,n);
}
function plansForMe(){
  var g=myGids();
  return S.plans.filter(function(p){
    if(g.indexOf(p.groupId)<0)return false;
    if(isCoach())return true;
    return p.target==='all'||p.target===S.uid;
  }).sort(function(a,b){return (b.weekStart||'')<(a.weekStart||'')?-1:1});
}
function stat(n,l,c){return h('div',{class:'card stat'},h('div',{class:'n',style:c?'color:var(--'+c+')':''},n),h('div',{class:'l'},l))}
function viewInicio(){
  var wrap=h('div',{class:'stack'});
  var gs=myGroups();
  wrap.append(h('div',{class:'hero'},h('h1',null,'Olá, '+S.me.name.split(' ')[0]+'!'),
    h('p',null,isCoach()?'Seus alunos, treinos e ocorrências de hoje.':'Seus treinos, sua ficha e o que vem por aí.')));
  var ic=installCard();if(ic)wrap.append(ic);
  if(!gs.length){
    wrap.append(h('div',{class:'card stack'},h('h3',null,isCoach()?'Comece criando seu primeiro grupo':'Entre no grupo da sua escolinha'),
      h('p',{class:'muted'},isCoach()?'Crie o grupo da escolinha ou associação e passe o código para os alunos.':'Peça o código de 6 letras ao seu professor.'),
      h('div',{class:'row'},isCoach()&&h('button',{class:'btn pri',onclick:newGroup},'Criar grupo'),h('button',{class:'btn'+(isCoach()?'':' pri'),onclick:joinGroup},'Entrar com código'))));
  }else if(isCoach()){
    var alunos={};gs.forEach(function(g){membersOf(g.id,'aluno').forEach(function(id){alunos[id]=1})});
    var pend=pendingWarnings();
    wrap.append(h('div',{class:'grid g4'},stat(gs.length,'grupos'),stat(Object.keys(alunos).length,'alunos'),stat(pend.length,'advertências pendentes',pend.length?'warn':null),stat(plansForMe().length,'planilhas')));
    wrap.append(h('div',{class:'row'},h('button',{class:'btn pri',onclick:function(){newPlan()}},'+ Nova planilha'),h('button',{class:'btn',onclick:function(){S.tab='alunos';render()}},'Registrar ocorrência'),h('button',{class:'btn',onclick:newGroup},'Criar grupo')));
    var pc=h('div',{class:'card'},h('h3',null,'Advertências para cumprir'));
    if(!pend.length)pc.append(h('div',{class:'empty'},'Nenhuma advertência pendente. 👏'));
    else pend.slice(0,6).forEach(function(r){pc.append(h('div',{class:'rec'},h('div',{class:'d'},fmtShort(r.date)),h('div',{class:'b'},h('b',null,nameOf(r.studentId)),' — '+r.reason,h('div',{class:'small muted'},'Cumprir: '+r.penalty))))});
    wrap.append(pc);
  }else{
    var pend2=pendingWarnings(S.uid),notas=S.records.filter(function(r){return r.type==='nota'}).map(function(r){return Number(r.grade)}).filter(function(n){return !isNaN(n)});
    var beh=S.records.filter(function(r){return r.type==='comportamento'}).sort(function(a,b){return a.date<b.date?1:-1})[0];
    wrap.append(h('div',{class:'grid g4'},stat(pend2.length,'advertências a cumprir',pend2.length?'warn':null),stat(f1(avg(notas)),'média escolar'),
      stat(beh?BEH[beh.level][0]:'—','último comportamento'),stat(S.records.filter(function(r){return r.type==='resultado'}).length,'resultados de treino')));
    if(pend2.length){var wc=h('div',{class:'card',style:'border-color:var(--warn)'},h('h3',{style:'color:var(--warn)'},'⚠️ Você tem advertências para cumprir'));
      pend2.forEach(function(r){wc.append(h('div',{class:'rec'},h('div',{class:'d'},fmtShort(r.date)),h('div',{class:'b'},r.reason,h('div',null,h('b',null,'Cumprir: '+r.penalty)))))});wrap.append(wc)}
    var pl=plansForMe()[0];
    var pcard=h('div',{class:'card'},h('h3',null,'Treino da semana'));
    if(pl)pcard.append(planBody(pl));else pcard.append(h('div',{class:'empty'},'Seu professor ainda não publicou uma planilha.'));
    wrap.append(pcard);
  }
  var ev=upcomingEvents(3),ec=h('div',{class:'card'},h('div',{class:'row between'},h('h3',null,'Próximas competições'),h('button',{class:'btn sm',onclick:function(){S.tab='competicoes';render()}},'Ver todas')));
  if(!ev.length)ec.append(h('div',{class:'empty'},'Nenhuma competição cadastrada ainda.'));
  ev.forEach(function(e){ec.append(h('div',{class:'rec'},h('div',{class:'d'},fmtShort(e.startDate)),h('div',{class:'b'},h('b',null,e.name),h('div',{class:'small muted'},[e.city,e.country].filter(Boolean).join(', ')+' · '+e.sport))))});
  wrap.append(ec);
  return wrap;
}

/* ---------- grupos ---------- */
function newGroup(){
  var m,name=h('input',{type:'text',placeholder:'Ex.: Escolinha Tri Kids',maxlength:'60'}),kind=sel(KINDS,'Escolinha'),city=h('input',{type:'text',placeholder:'Cidade / UF',maxlength:'60'}),desc=h('textarea',{placeholder:'Sobre o grupo (opcional)',maxlength:'400'});
  var body=h('div',{class:'stack'},fld('Nome do grupo',name),h('div',{class:'formgrid'},fld('Tipo',kind),fld('Cidade',city)),fld('Descrição',desc),
    h('div',{class:'row end'},h('button',{class:'btn',onclick:function(){m.close()}},'Cancelar'),h('button',{class:'btn pri',onclick:async function(){
      if(!name.value.trim()){toast('Dê um nome ao grupo.');return}
      var gid=db.collection('groups').doc().id,ok=false,tries=0;
      while(!ok&&tries<3){
        tries++;
        var code=mkcode(),coachCode=mkcode(),err=null;
        try{
          var b=db.batch();
          b.set(db.doc(gpath(gid)),{name:name.value.trim(),kind:kind.value,city:city.value.trim(),desc:desc.value.trim(),ownerId:S.uid,code:code,createdAt:Date.now()});
          b.set(db.doc('groupCodes/'+code),{groupId:gid,role:'aluno'});
          b.set(db.doc('groupCodes/'+coachCode),{groupId:gid,role:'professor'});
          b.set(db.doc('groupSecrets/'+gid),{coachCode:coachCode});
          b.set(db.doc(gpath(gid,'members/'+S.uid)),{uid:S.uid,name:S.me.name,role:'professor',code:'',joinedAt:Date.now()});
          b.update(db.doc('profiles/'+S.uid),{groupIds:firebase.firestore.FieldValue.arrayUnion(gid)});
          await b.commit();ok=true;
        }catch(e){err=e;console.error(e);if(!(e&&e.code==='permission-denied'))break}
      }
      if(!ok){toast('Não foi possível criar o grupo. Tente de novo.');return}
      m.close();S.tab='grupos';S.gsel=gid;render();
    }},'Criar grupo')));
  m=modal('Novo grupo',body);
}
function joinGroup(){
  var m,code=h('input',{type:'text',placeholder:'CÓDIGO',maxlength:'6',style:'text-transform:uppercase;letter-spacing:3px;font-weight:700'});
  var body=h('div',{class:'stack'},fld('Código do grupo (6 caracteres)',code),
    h('div',{class:'row end'},h('button',{class:'btn',onclick:function(){m.close()}},'Cancelar'),h('button',{class:'btn pri',onclick:async function(){
      var c=code.value.trim().toUpperCase();if(c.length!==6){toast('O código tem 6 caracteres.');return}
      var found=null;
      try{var snap=await db.doc('groupCodes/'+c).get();if(snap.exists)found=snap.data()}catch(e){console.error(e)}
      if(!found){toast('Código não encontrado.');return}
      if(found.role!==S.me.role){toast(found.role==='professor'?'Este é um código de professor. Peça o código de alunos.':'Este é o código de alunos. Professores entram com o código de professores, que o dono do grupo vê na página do grupo.');return}
      var gid=found.groupId;
      if(myGids().indexOf(gid)>=0&&S.groups[gid]){toast('Você já está nesse grupo.');m.close();return}
      var ok=await safe(function(){
        var b=db.batch();
        b.set(db.doc(gpath(gid,'members/'+S.uid)),{uid:S.uid,name:S.me.name,role:S.me.role,code:c,joinedAt:Date.now()});
        b.update(db.doc('profiles/'+S.uid),{groupIds:firebase.firestore.FieldValue.arrayUnion(gid)});
        return b.commit();
      });
      if(ok){m.close();S.tab='grupos';S.gsel=gid;render();toast('Você entrou no grupo.')}
    }},'Entrar')));
  m=modal('Entrar em um grupo',body);
}
function viewGrupos(){
  var wrap=h('div',{class:'stack'});
  var gs=myGroups();
  wrap.append(h('div',{class:'row between'},h('h2',null,'Grupos'),h('div',{class:'row'},isCoach()&&h('button',{class:'btn pri',onclick:newGroup},'+ Criar grupo'),h('button',{class:'btn',onclick:joinGroup},'Entrar com código'))));
  if(S.gsel&&myGids().indexOf(S.gsel)<0)S.gsel=null;
  if(S.gsel){wrap.append(groupDetail(S.gsel));return wrap}
  if(!gs.length){wrap.append(h('div',{class:'card empty'},'Você ainda não participa de nenhum grupo.'));return wrap}
  var g=h('div',{class:'grid g2'});
  gs.forEach(function(x){
    g.append(h('button',{class:'card',style:'text-align:left;cursor:pointer',onclick:function(){S.gsel=x.id;render()}},
      h('div',{class:'row between'},h('h3',null,x.name),pill(x.kind||'Grupo')),
      h('div',{class:'muted small'},x.city||'—'),
      h('div',{class:'row',style:'margin-top:8px'},pill(membersOf(x.id,'professor').length+' professor(es)'),pill(membersOf(x.id,'aluno').length+' aluno(s)','ok'))));
  });
  wrap.append(g);return wrap;
}
function groupDetail(gid){
  var g=S.groups[gid];
  if(!g)return h('div',{class:'card empty'},'Carregando o grupo…');
  var owner=g.ownerId===S.uid;
  var wrap=h('div',{class:'stack'});
  wrap.append(h('button',{class:'btn sm',onclick:function(){S.gsel=null;render()}},'← Todos os grupos'));
  var head=h('div',{class:'card stack'},h('div',{class:'row between'},h('div',null,h('h2',null,g.name),h('div',{class:'muted'},(g.kind||'Grupo')+(g.city?' · '+g.city:''))),
    h('button',{class:'btn sm danger',onclick:function(){confirmBox('Sair do grupo "'+g.name+'"?','Sair',function(){safe(function(){var b=db.batch();b.delete(db.doc(gpath(gid,'members/'+S.uid)));b.update(db.doc('profiles/'+S.uid),{groupIds:firebase.firestore.FieldValue.arrayRemove(gid)});return b.commit()}).then(function(ok){if(ok){S.gsel=null;render()}})})}},'Sair do grupo')));
  if(g.desc)head.append(h('p',null,g.desc));
  if(isCoach()){
    head.append(h('div',null,h('div',{class:'muted small',style:'margin-bottom:4px'},'Código para os alunos entrarem:'),h('div',{class:'row'},h('span',{class:'code'},g.code),
      copyBtn(g.code))));
  }
  if(owner){
    if(S.secrets[gid]===undefined){S.secrets[gid]=null;db.doc('groupSecrets/'+gid).get().then(function(d){S.secrets[gid]=d.exists?d.data().coachCode:'';schedule()},function(e){console.error(e)})}
    if(S.secrets[gid])head.append(h('div',null,h('div',{class:'muted small',style:'margin-bottom:4px'},'Código para outros professores (só você vê; entregue apenas a professores de confiança):'),h('div',{class:'row'},h('span',{class:'code'},S.secrets[gid]),copyBtn(S.secrets[gid]))));
  }
  wrap.append(head);
  var mem=h('div',{class:'card'},h('h3',null,'Participantes'));
  var list=h('div',{class:'list'});
  var ids=membersOf(gid).sort(function(a,b){var pa=S.profiles[a].role,pb=S.profiles[b].role;return pa===pb?nameOf(a).localeCompare(nameOf(b)):pa==='professor'?-1:1});
  ids.forEach(function(id){var p=S.profiles[id];list.append(h('div',{class:'item'},h('div',{class:'avatar'},initials(p.name)),h('div',{class:'grow'},h('b',null,p.name||'Sem nome'),id===S.uid&&' (você)'),pill(p.role==='professor'?'Professor':'Aluno',p.role==='professor'?'':'ok'),
    owner&&id!==S.uid&&h('button',{class:'btn sm danger','aria-label':'Remover '+(p.name||''),onclick:function(){confirmBox('Remover '+(p.name||'esta pessoa')+' do grupo?','Remover',function(){safe(function(){return db.doc(gpath(gid,'members/'+id)).delete()})})}},'Remover')))});
  mem.append(list);
  /* mural */
  var topic=S.gtopic||'geral';
  var posts=S.posts.filter(function(p){return p.groupId===gid&&(p.topic||'geral')===topic}).sort(function(x,y){return x.ts-y.ts});
  var chat=h('div',{class:'card chat'});
  chat.append(h('div',{class:'chat-head'},h('div',{class:'avatar'},initials(g.name)),h('div',{class:'grow'},h('b',null,g.name),h('div',{class:'small muted'},membersOf(gid).length+' participantes'))));
  chat.append(h('div',{class:'seg',role:'tablist',style:'margin:8px 10px 0'},Object.keys(TOPICS).map(function(k){
    var n=S.posts.filter(function(p){return p.groupId===gid&&(p.topic||'geral')===k}).length;
    return h('button',{role:'tab','aria-selected':topic===k,class:topic===k?'on':'',onclick:function(){S.gtopic=k;chatPos=null;render()}},TOPICS[k][0]+' '+TOPICS[k][1]+(n?' ('+n+')':''))})));
  chat.append(h('div',{class:'muted small',style:'padding:6px 12px'},TOPICS[topic][2]));
  var log=h('div',{id:'chatlog',class:'chatlog','data-key':gid+'|'+topic,role:'log','aria-live':'polite'});
  if(!posts.length)log.append(h('div',{class:'empty'},'Nenhuma mensagem em '+TOPICS[topic][1]+' ainda. Comece a conversa!'));
  var lastDay='';
  posts.forEach(function(p){
    var d=new Date(p.ts),dk=d.toDateString();
    if(dk!==lastDay){lastDay=dk;log.append(h('div',{class:'day'},dayLabel(d)))}
    var mine=p.authorId===S.uid,pr=S.profiles[p.authorId],prof=pr&&pr.role==='professor';
    var ev=p.eventId&&S.events.filter(function(e){return e.id===p.eventId})[0];
    log.append(h('div',{class:'msg'+(mine?' me':'')},
      !mine&&h('div',{class:'who',style:'color:'+colorOf(p.authorId)},nameOf(p.authorId)+(prof?' · Professor':'')),
      p.text&&h('div',{class:'txt'},p.text),
      ev&&h('div',{class:'evc'},h('b',null,'🏁 '+ev.name),h('div',{class:'small muted'},fmt(ev.startDate)+' · '+[ev.city,ev.country].filter(Boolean).join(', '))),
      h('div',{class:'meta'},d.toLocaleTimeString('pt-BR',{hour:'2-digit',minute:'2-digit'}),
        (mine||owner)&&h('button',{class:'del',title:'Apagar mensagem','aria-label':'Apagar mensagem',onclick:function(){confirmBox('Apagar esta mensagem?','Apagar',function(){safe(function(){return db.doc(gpath(gid,'posts/'+p.id)).delete()})})}},'🗑'))));
  });
  chat.append(log);
  var evSel=null;
  if(topic==='competicoes'){
    var evs=upcomingEvents(40);
    evSel=sel([['','🏁 Anexar uma competição (opcional)']].concat(evs.map(function(e){return [e.id,e.name+' · '+fmtShort(e.startDate)]})),'',{'aria-label':'Anexar competição',style:'margin:0 10px 6px;width:calc(100% - 20px)'});
    chat.append(evSel);
  }
  var ta=h('textarea',{id:'chatin',rows:'1',placeholder:'Mensagem em '+TOPICS[topic][1],maxlength:'1000','aria-label':'Mensagem'});
  var send=h('button',{class:'sendbtn',type:'button','aria-label':'Enviar mensagem'},'➤');
  async function doSend(){
    var t=ta.value.trim(),evId=evSel?evSel.value:'';
    if(!t&&!evId)return;send.disabled=true;
    var ok=await safe(function(){return db.collection(gpath(gid,'posts')).add({topic:topic,authorId:S.uid,text:t,eventId:evId,ts:Date.now()})});
    send.disabled=false;if(ok){ta.value='';ta.style.height='';chatPos=null}
  }
  send.onclick=doSend;
  ta.addEventListener('keydown',function(e){if(e.key==='Enter'&&!e.shiftKey&&window.innerWidth>=760){e.preventDefault();doSend()}});
  ta.addEventListener('input',function(){ta.style.height='auto';ta.style.height=Math.min(ta.scrollHeight,120)+'px'});
  chat.append(h('div',{class:'composer'},ta,send));
  wrap.append(chat);wrap.append(mem);
  return wrap;
}

/* ---------- treinos ---------- */
function planBody(p){
  var rows=(p.rows||[]),t=h('table',{class:'t'});
  t.append(h('thead',null,h('tr',null,['Dia','Modalidade','Treino','Tempo','Dist.','Intens.'].map(function(x){return h('th',null,x)}))));
  var tb=h('tbody');
  rows.forEach(function(r){tb.append(h('tr',null,h('td',null,r.day),h('td',null,modPill(r.mod)),h('td',null,r.desc),h('td',null,r.min?r.min+' min':'—'),h('td',null,r.km?r.km+' km':'—'),h('td',null,r.zone&&r.zone!=='—'?r.zone.split(' ')[0]:'—')))});
  t.append(tb);
  return h('div',null,h('div',{class:'muted small',style:'margin-bottom:6px'},p.title+(p.weekStart?' · semana de '+fmt(p.weekStart):'')),h('div',{class:'scroll'},t),p.notes&&h('p',{class:'small'},'📝 '+p.notes));
}
function viewTreinos(){
  var wrap=h('div',{class:'stack'});
  wrap.append(h('div',{class:'row between'},h('h2',null,'Treinos'),isCoach()&&h('button',{class:'btn pri',onclick:function(){newPlan()}},'+ Nova planilha')));
  var gs=myGroups();
  if(isCoach()&&gs.length>1){
    wrap.append(h('div',{class:'row'},h('span',{class:'muted small'},'Grupo:'),sel([['todas','Todos']].concat(gs.map(function(g){return [g.id,g.name]})),S.tgrp,{onchange:function(e){S.tgrp=e.target.value;render()},'aria-label':'Filtrar por grupo'})));
  }
  var plans=plansForMe().filter(function(p){return S.tgrp==='todas'||p.groupId===S.tgrp});
  if(!plans.length)wrap.append(h('div',{class:'card empty'},isCoach()?(gs.length?'Nenhuma planilha ainda. Crie a primeira!':'Crie um grupo primeiro para montar planilhas.'):'Seu professor ainda não publicou planilhas.'));
  plans.forEach(function(p){
    var g=S.groups[p.groupId]||{name:'?'};
    var c=h('div',{class:'card stack'},h('div',{class:'row between'},h('div',null,h('h3',null,p.title),h('div',{class:'row small muted'},pill(g.name),p.target==='all'?pill('Todos do grupo','ok'):pill('Para '+nameOf(p.target),'amber'),h('span',null,'por '+nameOf(p.coachId)))),
      isCoach()&&p.coachId===S.uid&&h('div',{class:'row'},h('button',{class:'btn sm',onclick:function(){newPlan(p)}},'Editar'),h('button',{class:'btn sm danger',onclick:function(){confirmBox('Excluir a planilha "'+p.title+'"?','Excluir',function(){safe(function(){return db.doc(gpath(p.groupId,'plans/'+p.id)).delete()})})}},'Excluir'))),
      planBody(p));
    wrap.append(c);
  });
  return wrap;
}
function newPlan(edit){
  var gs=myGroups().filter(function(g){return true});
  if(!gs.length){toast('Crie ou entre em um grupo antes.');return}
  var m,rows=edit?JSON.parse(JSON.stringify(edit.rows||[])):[blankRow()];
  function blankRow(){return {day:'Seg',mod:'Corrida',desc:'',min:'',km:'',zone:'—'}}
  var title=h('input',{type:'text',value:edit?edit.title:'',placeholder:'Ex.: Semana 1 — Base aeróbica',maxlength:'80'});
  var grp=sel(gs.map(function(g){return [g.id,g.name]}),edit?edit.groupId:(S.tgrp!=='todas'?S.tgrp:gs[0].id));
  if(edit)grp.disabled=true;
  var tgt=h('select');
  function fillTgt(){
    tgt.textContent='';tgt.append(h('option',{value:'all'},'Todos os alunos do grupo'));
    membersOf(grp.value,'aluno').forEach(function(id){var o=h('option',{value:id},'Somente '+nameOf(id));tgt.append(o)});
    if(edit&&edit.groupId===grp.value)tgt.value=edit.target||'all';
  }
  grp.onchange=fillTgt;fillTgt();
  var week=h('input',{type:'date',value:edit?edit.weekStart:todayISO()});
  var notes=h('textarea',{placeholder:'Observações gerais (opcional)',maxlength:'600'});notes.value=edit?(edit.notes||''):'';
  var tbody=h('tbody');
  function drawRows(){
    tbody.textContent='';
    rows.forEach(function(r,i){
      function bind(el,key){el.addEventListener('input',function(){r[key]=el.value});return el}
      tbody.append(h('tr',null,
        h('td',null,bind(sel(DIAS,r.day,{style:'min-width:70px','aria-label':'Dia'}),'day')),
        h('td',null,bind(sel(MOD,r.mod,{style:'min-width:130px','aria-label':'Modalidade'}),'mod')),
        h('td',null,bind(h('input',{type:'text',value:r.desc,placeholder:'Ex.: 5x1000m ritmo forte',style:'min-width:170px',maxlength:'200','aria-label':'Descrição'}),'desc')),
        h('td',null,bind(h('input',{type:'number',value:r.min,min:'0',style:'width:72px','aria-label':'Minutos'}),'min')),
        h('td',null,bind(h('input',{type:'number',value:r.km,min:'0',step:'any',style:'width:72px','aria-label':'Distância km'}),'km')),
        h('td',null,bind(sel(INTENS,r.zone,{style:'min-width:110px','aria-label':'Intensidade'}),'zone')),
        h('td',null,h('button',{class:'btn sm',type:'button','aria-label':'Remover linha',onclick:function(){if(rows.length>1){rows.splice(i,1);drawRows()}}},'✕'))));
    });
  }
  drawRows();
  var tbl=h('table',{class:'t'},h('thead',null,h('tr',null,['Dia','Modalidade','Treino','Min','Km','Intensidade',''].map(function(x){return h('th',null,x)}))),tbody);
  var body=h('div',{class:'stack'},fld('Título',title),h('div',{class:'formgrid'},fld('Grupo',grp),fld('Para quem',tgt),fld('Semana de',week)),
    h('div',{class:'scroll'},tbl),h('div',null,h('button',{class:'btn sm',type:'button',onclick:function(){rows.push(blankRow());drawRows()}},'+ Adicionar linha')),fld('Observações',notes),
    h('div',{class:'row end'},h('button',{class:'btn',onclick:function(){m.close()}},'Cancelar'),h('button',{class:'btn pri',onclick:async function(){
      if(!title.value.trim()){toast('Dê um título à planilha.');return}
      var clean=rows.filter(function(r){return r.desc.trim()||r.mod==='Descanso'}).map(function(r){return {day:r.day,mod:r.mod,desc:r.desc.trim(),min:r.min===''?'':Number(r.min),km:r.km===''?'':Number(r.km),zone:r.zone}});
      if(!clean.length){toast('Preencha pelo menos uma linha de treino.');return}
      var doc={coachId:S.uid,title:title.value.trim(),weekStart:week.value,target:tgt.value,notes:notes.value.trim(),rows:clean,createdAt:edit?edit.createdAt:Date.now()};
      var ref=edit?db.doc(gpath(edit.groupId,'plans/'+edit.id)):db.collection(gpath(grp.value,'plans')).doc();
      if(await safe(function(){return ref.set(doc)})){m.close();toast('Planilha salva.')}
    }},'Salvar planilha')));
  m=modal(edit?'Editar planilha':'Nova planilha de treino',body,true);
}

/* ---------- alunos / ficha ---------- */
function summary(sid){
  var rs=S.records.filter(function(r){return r.studentId===sid});
  var notas=rs.filter(function(r){return r.type==='nota'}).map(function(r){return Number(r.grade)}).filter(function(n){return !isNaN(n)});
  var beh=rs.filter(function(r){return r.type==='comportamento'}).sort(function(a,b){return a.date<b.date?1:-1})[0];
  return {pend:rs.filter(function(r){return r.type==='advertencia'&&r.status!=='cumprida'}).length,media:avg(notas),beh:beh};
}
function viewAlunos(){
  var wrap=h('div',{class:'stack'});
  var gs=myGroups();
  if(S.asel)return fichaView(S.asel,false);
  wrap.append(h('h2',null,'Alunos'));
  if(!gs.length){wrap.append(h('div',{class:'card empty'},'Crie um grupo e passe o código para seus alunos entrarem.'));return wrap}
  if(!S.agrp||!S.groups[S.agrp]||myGids().indexOf(S.agrp)<0)S.agrp=gs[0].id;
  wrap.append(h('div',{class:'row'},h('span',{class:'muted small'},'Grupo:'),sel(gs.map(function(g){return [g.id,g.name]}),S.agrp,{onchange:function(e){S.agrp=e.target.value;render()},'aria-label':'Grupo'})));
  var ids=membersOf(S.agrp,'aluno').sort(function(a,b){return nameOf(a).localeCompare(nameOf(b))});
  var c=h('div',{class:'card'});
  if(!ids.length)c.append(h('div',{class:'empty'},'Nenhum aluno neste grupo ainda. Código: '+S.groups[S.agrp].code));
  var list=h('div',{class:'list'});
  ids.forEach(function(id){
    var s=summary(id);
    list.append(h('div',{class:'item'},h('div',{class:'avatar'},initials(nameOf(id))),h('div',{class:'grow'},h('b',null,nameOf(id)),
      h('div',{class:'row',style:'margin-top:3px'},s.pend?pill(s.pend+' advertência(s)','warn'):pill('sem pendências','ok'),s.media!=null&&pill('média '+f1(s.media)),s.beh&&pill(BEH[s.beh.level][0],BEH[s.beh.level][1]))),
      h('button',{class:'btn sm pri',onclick:function(){S.asel=id;S.fsub='resultado';render();window.scrollTo(0,0)}},'Abrir ficha')));
  });
  c.append(list);wrap.append(c);return wrap;
}
var REC_LABEL={resultado:'Resultados de treino',advertencia:'Advertências',comportamento:'Comportamento',nota:'Notas escolares'};
function fichaView(sid,readOnly){
  var wrap=h('div',{class:'stack'});
  if(!readOnly)wrap.append(h('button',{class:'btn sm',onclick:function(){S.asel=null;render()}},'← Voltar aos alunos'));
  var s=summary(sid);
  var groupId=null;
  var gids=(S.profiles[sid]&&S.profiles[sid].groupIds)||[];
  if(readOnly)groupId=myGids()[0];
  else{groupId=gids.indexOf(S.agrp)>=0?S.agrp:gids.filter(function(g){return myGids().indexOf(g)>=0})[0]}
  wrap.append(h('div',{class:'card'},h('div',{class:'row'},h('div',{class:'avatar'},initials(nameOf(sid))),h('div',null,h('h2',null,readOnly?'Minha ficha':nameOf(sid)),h('div',{class:'muted small'},groupId&&S.groups[groupId]?S.groups[groupId].name:'Sem grupo'))),
    h('div',{class:'row',style:'margin-top:10px'},s.pend?pill(s.pend+' advertência(s) pendente(s)','warn'):pill('sem advertências pendentes','ok'),pill('média escolar '+f1(s.media)),s.beh&&pill('comportamento: '+BEH[s.beh.level][0],BEH[s.beh.level][1]))));
  if(!readOnly&&groupId){
    wrap.append(h('div',{class:'card'},h('div',{class:'muted small',style:'margin-bottom:6px'},'Registrar:'),h('div',{class:'row'},
      h('button',{class:'btn',onclick:function(){recModal('resultado',sid,groupId)}},'🏁 Resultado de treino'),
      h('button',{class:'btn',onclick:function(){recModal('advertencia',sid,groupId)}},'⚠️ Advertência'),
      h('button',{class:'btn',onclick:function(){recModal('comportamento',sid,groupId)}},'🙂 Comportamento'),
      h('button',{class:'btn',onclick:function(){recModal('nota',sid,groupId)}},'📚 Nota escolar'))));
  }
  var types=['resultado','advertencia','comportamento','nota'];
  var seg=h('div',{class:'seg',role:'tablist'},types.map(function(t){return h('button',{role:'tab','aria-selected':S.fsub===t,class:S.fsub===t?'on':'',onclick:function(){S.fsub=t;render()}},REC_LABEL[t])}));
  wrap.append(seg);
  var rs=S.records.filter(function(r){return r.studentId===sid&&r.type===S.fsub}).sort(function(a,b){return a.date===b.date?(b.createdAt||0)-(a.createdAt||0):(a.date<b.date?1:-1)});
  var card=h('div',{class:'card'});
  if(!rs.length)card.append(h('div',{class:'empty'},'Nada registrado em '+REC_LABEL[S.fsub].toLowerCase()+'.'));
  rs.forEach(function(r){card.append(recRow(r,readOnly))});
  wrap.append(card);
  return wrap;
}
function recRow(r,readOnly){
  var b=h('div',{class:'b'}),right=null;
  if(r.type==='resultado'){
    b.append(h('div',null,h('b',null,r.title||'Treino'),' ',r.mod&&modPill(r.mod)),h('div',{style:'font-weight:700;font-size:16px'},r.result),r.note&&h('div',{class:'small muted'},r.note));
  }else if(r.type==='advertencia'){
    var done=r.status==='cumprida';
    b.append(h('div',null,h('b',null,r.reason),' ',pill(done?'Cumprida':'Pendente',done?'ok':'warn')),h('div',null,'Cumprir: ',h('b',null,r.penalty)),r.note&&h('div',{class:'small muted'},r.note),done&&r.doneAt&&h('div',{class:'small muted'},'Cumprida em '+new Date(r.doneAt).toLocaleDateString('pt-BR')));
    if(!readOnly)right=h('button',{class:'btn sm',onclick:function(){safe(function(){return db.doc(gpath(r.groupId,'records/'+r.id)).update(done?{status:'pendente',doneAt:0}:{status:'cumprida',doneAt:Date.now()})})}},done?'Reabrir':'Marcar cumprida');
  }else if(r.type==='comportamento'){
    b.append(h('div',null,pill(BEH[r.level][0],BEH[r.level][1]),' ',pill(r.context||'Treino')),r.note&&h('div',null,r.note));
  }else{
    b.append(h('div',null,h('b',null,r.subject),' ',pill(r.kind||'Prova')),r.note&&h('div',{class:'small muted'},r.note));
    right=h('div',{class:'grade',style:'color:var(--'+(Number(r.grade)>=6?'ok':'warn')+')'},f1(Number(r.grade)));
  }
  var row=h('div',{class:'rec'},h('div',{class:'d'},fmtShort(r.date),h('div',null,pd(r.date).getFullYear())),b,right);
  if(!readOnly)row.append(h('button',{class:'btn sm','aria-label':'Excluir registro',title:'Excluir',onclick:function(){confirmBox('Excluir este registro?','Excluir',function(){safe(function(){return db.doc(gpath(r.groupId,'records/'+r.id)).delete()})})}},'🗑'));
  return row;
}
function recModal(type,sid,gid){
  var m,date=h('input',{type:'date',value:todayISO()}),note=h('textarea',{placeholder:'Observações (opcional)',maxlength:'500'});
  var f={},fields=[],title='';
  if(type==='resultado'){
    title='Resultado de treino — '+nameOf(sid);
    var plans=S.plans.filter(function(p){return p.groupId===gid&&(p.target==='all'||p.target===sid)});
    f.title=h('input',{type:'text',placeholder:'Ex.: Corrida intervalada',maxlength:'100',list:'plist'});
    var dl=h('datalist',{id:'plist'},plans.map(function(p){return h('option',{value:p.title})}));
    f.mod=sel(MOD.filter(function(x){return x!=='Descanso'}),'Corrida');
    f.result=h('input',{type:'text',placeholder:'Ex.: 5 km em 27:30',maxlength:'120'});
    fields=[fld('Data',date),fld('Treino',f.title),dl,fld('Modalidade',f.mod),fld('Resultado do aluno',f.result),fld('Observações',note)];
  }else if(type==='advertencia'){
    title='Advertência — '+nameOf(sid);
    f.reason=h('input',{type:'text',placeholder:'Ex.: Bagunçou durante a aula',maxlength:'160'});
    f.penalty=h('input',{type:'text',placeholder:'Ex.: 3 km de corrida',maxlength:'120'});
    fields=[fld('Data',date),fld('Motivo',f.reason),fld('O que o aluno deve cumprir',f.penalty),fld('Observações',note)];
  }else if(type==='comportamento'){
    title='Comportamento — '+nameOf(sid);
    f.level=sel(Object.keys(BEH).map(function(k){return [k,BEH[k][0]]}),'bom');
    f.context=sel(['Treino','Aula','Competição','Outro'],'Treino');
    fields=[fld('Data',date),h('div',{class:'formgrid'},fld('Avaliação',f.level),fld('Onde',f.context)),fld('Observações',note)];
  }else{
    title='Nota escolar — '+nameOf(sid);
    f.subject=h('input',{type:'text',placeholder:'Ex.: Matemática',maxlength:'80'});
    f.kind=sel(['Prova','Trabalho','Participação','Recuperação','Média do bimestre'],'Prova');
    f.grade=h('input',{type:'number',min:'0',max:'10',step:'0.1',placeholder:'0 a 10'});
    fields=[fld('Data',date),fld('Disciplina',f.subject),h('div',{class:'formgrid'},fld('Tipo',f.kind),fld('Nota (0–10)',f.grade)),fld('Observações',note)];
  }
  var body=h('div',{class:'stack'},fields,h('div',{class:'row end'},h('button',{class:'btn',onclick:function(){m.close()}},'Cancelar'),h('button',{class:'btn pri',onclick:async function(){
    var d={type:type,studentId:sid,coachId:S.uid,date:date.value||todayISO(),note:note.value.trim(),createdAt:Date.now()};
    if(type==='resultado'){if(!f.result.value.trim()){toast('Informe o resultado do aluno.');return}d.title=f.title.value.trim()||'Treino';d.mod=f.mod.value;d.result=f.result.value.trim()}
    else if(type==='advertencia'){if(!f.reason.value.trim()||!f.penalty.value.trim()){toast('Preencha o motivo e o que o aluno deve cumprir.');return}d.reason=f.reason.value.trim();d.penalty=f.penalty.value.trim();d.status='pendente';d.doneAt=0}
    else if(type==='comportamento'){d.level=f.level.value;d.context=f.context.value}
    else{var g=Number(f.grade.value);if(!f.subject.value.trim()||f.grade.value===''||isNaN(g)||g<0||g>10){toast('Informe a disciplina e uma nota de 0 a 10.');return}d.subject=f.subject.value.trim();d.kind=f.kind.value;d.grade=g}
    if(await safe(function(){return db.collection(gpath(gid,'records')).add(d)})){m.close();S.fsub=type;toast('Registro salvo.')}
  }},'Salvar')));
  m=modal(title,body);
}

/* ---------- competições ---------- */
function viewComp(){
  var wrap=h('div',{class:'stack'});
  wrap.append(h('div',{class:'row between'},h('h2',null,'Competições'),isCoach()&&h('button',{class:'btn pri',onclick:newEvent},'+ Adicionar competição')));
  var q=h('input',{type:'search',placeholder:'Buscar por nome ou cidade…',value:S.ev.q,'aria-label':'Buscar'});
  var sc=sel([['todas','Brasil e mundo'],['Brasil','Brasil'],['Mundo','Exterior']],S.ev.scope,{'aria-label':'Local'});
  var sp=sel([['todas','Todas as modalidades']].concat(SPORTS),S.ev.sport,{'aria-label':'Modalidade'});
  var lv=sel([['base','Provas de base e comunitárias (infantil, super sprint, estaduais, corridas de rua)'],['todas','Todas as provas (inclui elite, maratonas e longa distância)']],S.ev.level,{'aria-label':'Nível das provas'});
  var ufs={};S.events.forEach(function(e){if(e.state)ufs[e.state]=1});
  var st=sel([['todas','Todos os estados']].concat(Object.keys(ufs).sort()),S.ev.state,{'aria-label':'Estado'});
  var pastCb=h('input',{type:'checkbox'});pastCb.checked=S.ev.past;
  var list=h('div',{class:'stack'});
  function draw(){
    list.textContent='';
    var t=todayISO(),qq=S.ev.q.toLowerCase();
    var evs=S.events.filter(function(e){
      if(!S.ev.past&&(e.endDate||e.startDate)<t)return false;
      if(S.ev.scope!=='todas'&&e.scope!==S.ev.scope)return false;
      if(S.ev.sport!=='todas'&&e.sport!==S.ev.sport)return false;
      if(S.ev.level==='base'&&!e.base)return false;
      if(S.ev.state!=='todas'&&e.state!==S.ev.state)return false;
      if(qq&&(e.name+' '+(e.city||'')+' '+(e.country||'')+' '+(e.organizer||'')).toLowerCase().indexOf(qq)<0)return false;
      return true;
    }).sort(function(a,b){return a.startDate<b.startDate?-1:1});
    if(!evs.length){list.append(h('div',{class:'card empty'},S.events.length?'Nenhuma competição com esses filtros.'+(S.ev.level==='base'?' Tente "Todas as provas" ou cadastre a prova da sua cidade.':''):'Nenhuma competição cadastrada ainda.'));return}
    var g=h('div',{class:'grid g2'});
    evs.forEach(function(e){
      var d=daysUntil(e.startDate),when=d<0?((e.endDate||e.startDate)>=t?'acontecendo agora':'já aconteceu'):d===0?'hoje':d===1?'amanhã':'em '+d+' dias';
      var c=h('div',{class:'card stack'},h('div',{class:'row between'},h('div',{class:'pill '+(e.scope==='Brasil'?'ok':'')},e.scope==='Brasil'?'🇧🇷 Brasil':'🌍 Mundo'),h('span',{class:'small muted'},when)),
        h('h3',null,e.name),
        h('div',null,'📅 '+fmt(e.startDate)+(e.endDate&&e.endDate!==e.startDate?' – '+fmt(e.endDate):'')),
        h('div',null,'📍 '+[e.city,e.country].filter(Boolean).join(', ')),
        h('div',{class:'row'},pill(e.sport,'amber'),e.distance&&pill(e.distance),e.base&&pill('Base','ok')),
        e.organizer&&h('div',{class:'small muted'},'Organização: '+e.organizer),
        e.note&&h('div',{class:'small muted'},e.note));
      var u=httpsOnly(e.url);
      var acts=h('div',{class:'row'});
      if(u)acts.append(h('a',{class:'btn sm',href:u,target:'_blank',rel:'noopener noreferrer'},'Site oficial ↗'));
      if(e.addedBy===S.uid)acts.append(h('button',{class:'btn sm danger',onclick:function(){confirmBox('Remover "'+e.name+'" do calendário?','Remover',function(){safe(function(){return db.doc('events/'+e.id).delete()})})}},'Remover'));
      if(acts.childNodes.length)c.append(acts);
      g.append(c);
    });
    list.append(g);
  }
  q.addEventListener('input',function(){S.ev.q=q.value;draw()});
  sc.addEventListener('change',function(){S.ev.scope=sc.value;draw()});
  sp.addEventListener('change',function(){S.ev.sport=sp.value;draw()});
  lv.addEventListener('change',function(){S.ev.level=lv.value;draw()});
  st.addEventListener('change',function(){S.ev.state=st.value;draw()});
  pastCb.addEventListener('change',function(){S.ev.past=pastCb.checked;draw()});
  wrap.append(h('div',{class:'card'},h('div',{class:'formgrid'},q,lv,sc,sp,st),h('label',{class:'row small',style:'margin-top:8px'},pastCb,'Mostrar competições já realizadas')));
  wrap.append(list);draw();
  wrap.append(h('p',{class:'small muted'},'Calendário montado a partir de fontes públicas (federações, organizadores e calendários de eventos). Datas podem mudar: confirme no link oficial antes de inscrever os alunos. Professores podem cadastrar as provas da sua cidade e região.'));
  return wrap;
}
function newEvent(){
  var m,name=h('input',{type:'text',placeholder:'Ex.: Duathlon de Brasília',maxlength:'120'}),sport=sel(SPORTS,'Triathlon'),
    s=h('input',{type:'date'}),e=h('input',{type:'date'}),city=h('input',{type:'text',placeholder:'Cidade / UF',maxlength:'80'}),country=h('input',{type:'text',value:'Brasil',maxlength:'60'}),
    dist=h('input',{type:'text',placeholder:'Ex.: Super Sprint, Infantil, 5 km',maxlength:'60'}),uf=h('input',{type:'text',placeholder:'UF (ex.: CE)',maxlength:'2',style:'text-transform:uppercase'}),org=h('input',{type:'text',placeholder:'Ex.: Fetriece, prefeitura, clube',maxlength:'80'}),baseCb=h('input',{type:'checkbox',checked:true}),url=h('input',{type:'url',placeholder:'https://…'}),note=h('textarea',{maxlength:'300',placeholder:'Observações (inscrição, categoria, etc.)'});
  var body=h('div',{class:'stack'},fld('Nome da competição',name),h('div',{class:'formgrid'},fld('Modalidade',sport),fld('Formato / distância',dist)),
    h('div',{class:'formgrid'},fld('Data de início',s),fld('Data final (opcional)',e)),h('div',{class:'formgrid'},fld('Cidade',city),fld('UF',uf),fld('País',country)),fld('Organização / federação',org),h('label',{class:'row small'},baseCb,'Prova de base (infantil, super sprint, estadual ou regional)'),fld('Link oficial (https)',url),fld('Observações',note),
    h('div',{class:'row end'},h('button',{class:'btn',onclick:function(){m.close()}},'Cancelar'),h('button',{class:'btn pri',onclick:async function(){
      if(!name.value.trim()||!s.value){toast('Informe o nome e a data de início.');return}
      if(e.value&&e.value<s.value){toast('A data final não pode ser antes da inicial.');return}
      var c=country.value.trim()||'Brasil';
      var d={name:name.value.trim(),sport:sport.value,distance:dist.value.trim(),startDate:s.value,endDate:e.value||'',city:city.value.trim(),state:uf.value.trim().toUpperCase(),organizer:org.value.trim(),base:baseCb.checked,country:c,scope:/^(brasil|brazil)$/i.test(c)?'Brasil':'Mundo',url:httpsOnly(url.value),note:note.value.trim(),addedBy:S.uid,createdAt:Date.now()};
      if(await safe(function(){return db.collection('events').add(d)})){m.close();toast('Competição adicionada.')}
    }},'Salvar')));
  m=modal('Adicionar competição',body);
}

/* ---------- instalar (PWA) ---------- */
var installEvt=null,installHidden=false;
try{installHidden=localStorage.getItem('tri-sem-instalar')==='1'}catch(e){}
function isStandalone(){return (window.matchMedia&&matchMedia('(display-mode: standalone)').matches)||navigator.standalone===true}
function isIOS(){return /iphone|ipad|ipod/i.test(navigator.userAgent)||(navigator.platform==='MacIntel'&&navigator.maxTouchPoints>1)}
function installCard(){
  if(isStandalone()||installHidden)return null;
  if(!installEvt&&!isIOS())return null;
  var close=h('button',{class:'btn sm','aria-label':'Dispensar',onclick:function(){installHidden=true;try{localStorage.setItem('tri-sem-instalar','1')}catch(e){}render()}},'Agora não');
  var body;
  if(installEvt){
    body=h('div',{class:'row'},h('button',{class:'btn pri',onclick:async function(){
      var ev=installEvt;installEvt=null;
      try{ev.prompt();var r=await ev.userChoice;if(r&&r.outcome==='accepted')toast('TriConecta instalado! Procure o ícone na tela inicial.')}catch(e){console.error(e)}
      render();
    }},'📲 Instalar app'),close);
  }else{
    body=h('div',null,h('p',{class:'small',style:'margin:4px 0 8px'},'No iPhone: toque em Compartilhar (□↑) no Safari e depois em “Adicionar à Tela de Início”.'),close);
  }
  return h('div',{class:'card stack'},h('h3',null,'Instale o TriConecta no celular'),h('div',{class:'muted small'},'Abre em tela cheia, com ícone próprio, e funciona mesmo sem internet.'),body);
}
window.addEventListener('beforeinstallprompt',function(e){e.preventDefault();installEvt=e;schedule()});
window.addEventListener('appinstalled',function(){installEvt=null;schedule()});
function netBanner(){banner(navigator.onLine?'':'Você está sem internet. Mostrando o que já estava salvo; o que você enviar sobe quando a conexão voltar.')}
window.addEventListener('online',netBanner);window.addEventListener('offline',netBanner);

/* ---------- login ---------- */
function loginView(){
  var btn=h('button',{class:'btn pri',style:'font-size:16px;padding:10px 18px',onclick:async function(){
    btn.disabled=true;
    try{await auth.signInWithPopup(new firebase.auth.GoogleAuthProvider())}
    catch(e){
      console.error(e);
      if(e&&(e.code==='auth/popup-blocked'||e.code==='auth/operation-not-supported-in-this-environment')){try{await auth.signInWithRedirect(new firebase.auth.GoogleAuthProvider());return}catch(e2){console.error(e2)}}
      if(!(e&&e.code==='auth/popup-closed-by-user'||e&&e.code==='auth/cancelled-popup-request'))toast('Não foi possível entrar. Tente de novo.');
    }
    btn.disabled=false;
  }},'Entrar com Google');
  return h('div',{class:'view'},h('div',{class:'hero'},h('h1',null,'TriConecta'),h('p',null,'Professores e alunos de triathlon conectados: treinos, ocorrências, grupos e competições em um só lugar.')),
    h('div',{class:'card stack',style:'margin-top:14px;text-align:center'},h('p',null,'Entre com sua conta Google para continuar.'),h('div',null,btn),
      h('p',{class:'muted small'},'Usamos só o seu nome e e-mail para identificar você. As informações dos alunos ficam visíveis apenas para os professores do grupo e para o próprio aluno.')),
    h('div',{style:'margin-top:14px'},installCard()));
}
function logout(){
  S.leaving=true;
  Object.keys(subs).forEach(function(k){try{subs[k]()}catch(e){}delete subs[k]});
  /* apaga os dados guardados no aparelho, para o próximo usuário não ver nada */
  auth.signOut().then(function(){return db.terminate()}).then(function(){return db.clearPersistence()}).catch(function(e){console.error(e)}).then(function(){location.reload()});
}

/* ---------- boot ---------- */
function configOk(c){return c&&c.apiKey&&c.projectId&&!/COLE_AQUI/.test(c.apiKey+c.projectId)}
function boot(){
  render();
  if('serviceWorker' in navigator)navigator.serviceWorker.register('sw.js').catch(function(e){console.warn('Service worker:',e)});
  var cfg=window.TRI_FIREBASE_CONFIG;
  var emu=/^(localhost|127\.0\.0\.1)$/.test(location.hostname)&&/[?&]emulador=1\b/.test(location.search);
  if(emu)cfg={apiKey:'emulador',authDomain:'localhost',projectId:'triconecta-teste'};
  if(typeof firebase==='undefined'||!configOk(cfg)){S.gate='O TriConecta ainda não foi configurado: falta colar o bloco firebaseConfig no arquivo firebase-config.js.';render();return}
  firebase.initializeApp(cfg);
  auth=firebase.auth();db=firebase.firestore();
  if(emu){
    auth.useEmulator('http://'+location.hostname+':9099',{disableWarnings:true});
    db.useEmulator(location.hostname,8080);
    /* só no emulador local: login de teste automatizado */
    window.__triTestLogin=function(uid,name){return auth.signInWithCredential(firebase.auth.GoogleAuthProvider.credential(JSON.stringify({sub:uid,email:uid+'@teste.dev',email_verified:true,name:name||uid})))};
  }
  db.enablePersistence({synchronizeTabs:true}).catch(function(e){console.warn('Sem cache offline:',e&&e.code)});
  netBanner();
  auth.getRedirectResult().catch(function(e){console.error(e)});
  var started=false;
  auth.onAuthStateChanged(function(u){
    if(!u){S.login=true;S.ready=false;render();return}
    if(started)return;
    started=true;S.login=false;S.uid=u.uid;
    startSubs();
    setTimeout(function(){if(!S.ready){S.gate='Não foi possível carregar seus dados agora. Verifique a conexão e recarregue a página.';render()}},15000);
  });
}
boot();
})();
