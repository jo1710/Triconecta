(function(){
'use strict';
var MOD=['Natação','Ciclismo','Corrida','Brick (bike + corrida)','Força / funcional','Transição','Descanso'];
var SPORTS=['Triathlon','Duathlon','Aquathlon','Corrida','Ciclismo','Natação','Outra'];
var DIAS=['Seg','Ter','Qua','Qui','Sex','Sáb','Dom'];
var INTENS=['—','Z1 (leve)','Z2 (aeróbico)','Z3 (moderado)','Z4 (limiar)','Z5 (máximo)'];
var BEH={otimo:['Ótimo','ok'],bom:['Bom','ok'],regular:['Regular','amber'],ruim:['Precisa melhorar','warn']};
var KINDS=['Escolinha','Associação','Equipe','Clube'];
var TOPICS={geral:['💬','Geral','Avisos e conversa livre do grupo.'],competicoes:['🏁','Competições','Provas, inscrições, viagens e resultados. Dá para compartilhar uma competição do calendário.'],treinos:['📋','Treinos','Dúvidas sobre planilhas, feedback e ajustes de treino.'],comportamento:['🙂','Comportamento','Combinados de conduta, disciplina e convivência. Evite expor um aluno na frente da turma: registros individuais ficam na ficha do aluno.']};

var S={uid:null,me:null,profiles:{},groups:{},members:{},plans:[],records:[],events:[],posts:[],avisos:[],avisosGerais:[],allProfiles:{},allGroups:{},adminG:null,adminMembers:{},adminAvisos:{},login:false,mustChange:false,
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
function nameOf(id){var p=S.profiles[id];return (p&&p.name)||'Ex-participante'}
function initials(n){return String(n||'?').trim().split(/\s+/).slice(0,2).map(function(x){return x[0]||''}).join('').toUpperCase()||'?'}
function isCoach(){return !!(S.me&&S.me.role==='professor')}
function isAdmin(){return !!(S.me&&S.me.role==='admin')}
/* professor principal: marcado pelo admin; só vale depois que o token do login também tem a marca */
function isMaster(){return !!(S.me&&S.me.role==='professor'&&S.me.principal===true&&S.tokPrincipal)}
function isChefe(){return isAdmin()||isMaster()}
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
var subs={},parts={plans:{},records:{},posts:{},avisos:{}},fsEvents=[],staticEvents=[];
function gpath(gid,sub){return 'groups/'+gid+(sub?'/'+sub:'')}
function startSubs(){
  var lastMe='';
  db.doc('profiles/'+S.uid).onSnapshot(function(s){
    /* com o cache offline o perfil pode chegar duas vezes (aparelho e servidor): só redesenha se mudou */
    var key=s.exists?JSON.stringify(s.data()):'-';
    if(S.ready&&key===lastMe)return;
    lastMe=key;
    S.me=s.exists?s.data():null;S.ready=true;
    /* o admin marcou ou desmarcou "principal": pega um token novo para as permissões valerem já */
    if(S.me&&S.me.role==='professor'&&!!S.me.principal!==!!S.tokPrincipal&&auth.currentUser){
      auth.currentUser.getIdTokenResult(true).then(function(t){S.tokPrincipal=t.claims.principal===true;syncSubs();schedule()}).catch(function(e){console.warn(e)});
    }
    if(S.me)S.me.uid=S.uid;
    syncSubs();schedule();
  },function(e){if(S.leaving)return;console.error(e);S.gate='Não foi possível carregar seu perfil. Recarregue a página.';render()});
  db.collection('events').onSnapshot(function(s){fsEvents=snapList(s);mergeEvents();schedule()},onErr);
  db.collection('eventosOcultos').onSnapshot(function(s){hiddenEv=snapMap(s);mergeEvents();schedule()},onErr);
  db.collection('avisosGerais').orderBy('ts','desc').limit(20).onSnapshot(function(s){S.avisosGerais=snapList(s);schedule()},onErr);
  fetch('data/eventos.json',{cache:'no-cache'}).then(function(r){return r.ok?r.json():[]}).then(function(list){
    staticEvents=(Array.isArray(list)?list:[]).map(function(e){e.url=httpsOnly(e.url);e.builtin=true;return e});mergeEvents();schedule();
  }).catch(function(e){console.error(e)});
}
/* provas do calendário que vem com o app e que o administrador tirou do calendário */
var hiddenEv={};
function mergeEvents(){
  S.events=staticEvents.filter(function(e){return !hiddenEv[e.id]}).concat(fsEvents);
  S.hiddenEvents=staticEvents.filter(function(e){return hiddenEv[e.id]});
}
function canRemoveEvent(e){return !!e.id&&(e.builtin?(isAdmin()||isCoach()):(e.addedBy===S.uid||isAdmin()))}
function removeEvent(e){
  confirmBox('Remover "'+e.name+'" do calendário?'+(e.builtin?' Ela some para todos; dá para restaurar depois em "Ver provas removidas".':''),'Remover',function(){
    safe(function(){return e.builtin?db.doc('eventosOcultos/'+e.id).set({by:S.uid,ts:Date.now()}):db.doc('events/'+e.id).delete()}).then(function(ok){if(ok)toast('Competição removida do calendário.')});
  });
}
function collect(){
  function flat(o){return Object.keys(o).reduce(function(a,k){return a.concat(o[k])},[])}
  S.plans=flat(parts.plans);S.records=flat(parts.records);S.posts=flat(parts.posts);S.avisos=flat(parts.avisos);
  var prof={};
  Object.keys(S.members).forEach(function(gid){
    var mem=S.members[gid];
    Object.keys(mem).forEach(function(uid){
      var m=mem[uid],p=prof[uid]||(prof[uid]={name:m.name,role:m.role,username:m.username,disabled:!!m.disabled,groupIds:[]});
      p.groupIds.push(gid);
    });
  });
  if(S.me)prof[S.uid]=Object.assign({},prof[S.uid]||{},{name:S.me.name,role:S.me.role,username:S.me.username,groupIds:myGids()});
  S.profiles=prof;
}
var pending={};
function lostGroup(gid){
  return function(e){
    if(S.leaving)return;
    if(!(e&&e.code==='permission-denied')){onErr(e);return}
    if(pending[gid])return;
    /* Pode ser só um atraso (o servidor acabou de colocar a pessoa no grupo) ou a pessoa foi removida:
       para tudo deste grupo, espera e tenta de novo. */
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
        ['plans','records','posts','avisos'].forEach(function(kind){Object.keys(parts[kind]).forEach(function(k){if(k.split('|')[1]===gid)delete parts[kind][k]})});
        collect();schedule();
      });
    },1500);
  };
}
function syncSubs(){
  var want={};
  if(S.me&&isChefe()){
    want['admin|profiles']=function(){return db.collection('profiles').onSnapshot(function(s){S.allProfiles=snapMap(s);schedule()},onErr)};
    want['admin|groups']=function(){return db.collection('groups').onSnapshot(function(s){S.allGroups=snapMap(s);schedule()},onErr)};
    var ag=S.adminG;
    if(ag){
      want['am|'+ag]=function(){return db.collection(gpath(ag,'members')).onSnapshot(function(s){S.adminMembers[ag]=snapMap(s);schedule()},function(e){if(!S.leaving)console.warn(e)})};
      want['aa|'+ag]=function(){return db.collection(gpath(ag,'avisos')).orderBy('ts','desc').limit(50).onSnapshot(function(s){S.adminAvisos[ag]=snapList(s,ag);schedule()},function(e){if(!S.leaving)console.warn(e)})};
    }
  }
  if(S.me&&!isAdmin()){
    var coach=isCoach(),uid=S.uid;
    myGids().forEach(function(gid){
      if(pending[gid])return;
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
      into('avisos','av|'+gid,function(){return db.collection(gpath(gid,'avisos')).orderBy('ts','desc').limit(50)});
    });
  }
  Object.keys(subs).forEach(function(k){
    if(!want[k]){
      try{subs[k]()}catch(e){}
      delete subs[k];
      ['plans','records','posts','avisos'].forEach(function(kind){delete parts[kind][k]});
      var gid=k.split('|')[1];
      if(k.indexOf('g|')===0)delete S.groups[gid];
      if(k.indexOf('m|')===0)delete S.members[gid];
    }
  });
  Object.keys(want).forEach(function(k){if(!subs[k])subs[k]=want[k]()});
  collect();
}
function banner(t){var b=$('#banner');b.textContent='';if(t)b.append(h('div',{class:'banner'},t))}
/* ---------- servidor (Cloud Functions) ---------- */
function call(name,data){return fx.httpsCallable(name)(data||{}).then(function(r){return r.data})}
async function callSafe(name,data,btn){
  if(btn)btn.disabled=true;
  try{return await call(name,data)}
  catch(e){
    console.error(e);
    var m=e&&e.message||'';
    toast(m&&!/^(internal|INTERNAL)$/.test(m)&&e.code!=='functions/internal'?m:'Não foi possível concluir. Confira a conexão e tente de novo.');
    return null;
  }finally{if(btn)btn.disabled=false}
}
/* avisa as pessoas certas depois de gravar algo (o servidor confere tudo) */
function notify(tipo,id,groupId){call('notificar',{tipo:tipo,id:id,groupId:groupId||null}).catch(function(e){console.warn('notificar',e&&e.message)})}
function appUrl(){return location.origin+location.pathname.replace(/index\.html$/,'')}
/* mostra usuário e senha temporária para o professor/admin entregar */
function credModal(titulo,nome,usuario,senha){
  var txt='TriConecta\nAcesse: '+appUrl()+'\nUsuário: '+usuario+'\nSenha temporária: '+senha+'\nNo primeiro acesso você vai criar sua própria senha.';
  var m;
  var body=h('div',{class:'stack'},
    h('p',null,'Entregue estes dados para ',h('b',null,nome),'. A senha temporária aparece só agora; no primeiro acesso a pessoa cria a própria senha.'),
    h('div',{class:'card',style:'background:var(--brand-soft)'},
      h('div',{class:'muted small'},'Usuário'),h('div',{class:'code',style:'margin:2px 0 10px'},usuario),
      h('div',{class:'muted small'},'Senha temporária'),h('div',{class:'code',style:'margin-top:2px'},senha)),
    h('div',{class:'row'},
      h('button',{class:'btn pri',onclick:function(){copyText(txt,'Dados de acesso copiados.')}},'📋 Copiar dados'),
      h('a',{class:'btn',href:'https://wa.me/?text='+encodeURIComponent(txt),target:'_blank',rel:'noopener noreferrer'},'💬 Enviar por WhatsApp')),
    h('div',{class:'row end'},h('button',{class:'btn',onclick:function(){m.close()}},'Pronto')));
  m=modal(titulo,body);
}
function copyText(t,ok){try{navigator.clipboard.writeText(t).then(function(){toast(ok||'Copiado.')},function(){toast('Não consegui copiar. Selecione e copie manualmente.')})}catch(e){toast('Não consegui copiar.')}}
function usuarioSugerido(nome){
  var s=String(nome||'').normalize('NFD').replace(/[̀-ͯ]/g,'').toLowerCase().replace(/[^a-z0-9 ]/g,'').trim().split(/\s+/);
  if(!s[0])return '';
  return (s.length>1?s[0]+'.'+s[s.length-1]:s[0]).slice(0,30);
}
/* formulário de nova conta (aluno ou professor) */
function newAccountModal(kind,groupId){
  var m,nome=h('input',{type:'text',maxlength:'60',placeholder:'Nome completo'}),user=h('input',{type:'text',maxlength:'30',placeholder:'ex.: ana.souza',autocapitalize:'none',autocomplete:'off',spellcheck:'false'});
  var touched=false;
  nome.addEventListener('input',function(){if(!touched)user.value=usuarioSugerido(nome.value)});
  user.addEventListener('input',function(){touched=true;user.value=user.value.toLowerCase().replace(/\s/g,'')});
  var gsel=null;
  if(kind==='aluno'){
    var gs=isChefe()?adminGroups():myGroups().filter(function(g){return iAmCoachOf(g.id)});
    if(!gs.length){toast(isAdmin()?'Crie um grupo antes de cadastrar alunos.':'Crie um grupo antes.');return}
    gsel=sel(gs.map(function(g){return [g.id,g.name]}),groupId||(gs[0]&&gs[0].id),{'aria-label':'Grupo'});
  }
  var go=h('button',{class:'btn pri',onclick:async function(){
    var n=nome.value.trim(),u=user.value.trim();
    if(n.length<2){toast('Digite o nome.');return}
    if(!/^[a-z0-9][a-z0-9._-]{2,29}$/.test(u)){toast('Usuário: de 3 a 30 letras minúsculas, números, ponto, hífen ou _.');return}
    var r=await callSafe(kind==='aluno'?'criarAluno':'criarProfessor',kind==='aluno'?{nome:n,usuario:u,groupId:gsel.value}:{nome:n,usuario:u},go);
    if(r){m.close();credModal(kind==='aluno'?'Aluno criado':'Professor criado',n,r.usuario,r.senha)}
  }},kind==='aluno'?'Criar aluno':'Criar professor');
  var body=h('div',{class:'stack'},fld('Nome',nome),fld('Usuário (para entrar no app)',user),gsel&&fld('Grupo',gsel),
    h('p',{class:'muted small'},'O sistema gera uma senha temporária. No primeiro acesso a pessoa cria a própria senha.'),
    h('div',{class:'row end'},h('button',{class:'btn',onclick:function(){m.close()}},'Cancelar'),go));
  m=modal(kind==='aluno'?'Novo aluno':'Novo professor',body);
}
/* ações sobre uma conta: redefinir senha, ativar/desativar, renomear, excluir */
function accountActions(uid,p,after){
  var nm=p.name||'esta pessoa';
  return h('div',{class:'row'},
    h('button',{class:'btn sm',onclick:function(e){var b=e.currentTarget;confirmBox('Gerar uma nova senha temporária para '+nm+'? A senha atual deixa de funcionar e a pessoa é desconectada.','Redefinir',async function(){
      var r=await callSafe('redefinirSenha',{uid:uid},b);if(r)credModal('Senha redefinida',nm,r.usuario,r.senha)})}},'🔑 Redefinir senha'),
    h('button',{class:'btn sm',onclick:function(e){var b=e.currentTarget;
      var mm,inp=h('input',{type:'text',value:p.name||'',maxlength:'60'});
      mm=modal('Alterar nome',h('div',{class:'stack'},fld('Nome',inp),h('div',{class:'row end'},h('button',{class:'btn',onclick:function(){mm.close()}},'Cancelar'),
        h('button',{class:'btn pri',onclick:async function(ev){if(await callSafe('atualizarNome',{uid:uid,nome:inp.value},ev.currentTarget)){mm.close();toast('Nome alterado.')}}},'Salvar'))))}},'✏️ Nome'),
    h('button',{class:'btn sm'+(p.disabled?'':' danger'),onclick:function(e){var b=e.currentTarget;
      confirmBox(p.disabled?'Reativar o acesso de '+nm+'?':'Desativar o acesso de '+nm+'? A pessoa não consegue mais entrar até ser reativada.',p.disabled?'Reativar':'Desativar',async function(){
        if(await callSafe('definirAtivo',{uid:uid,ativo:!!p.disabled},b))toast(p.disabled?'Acesso reativado.':'Acesso desativado.')})}},p.disabled?'✅ Reativar':'⛔ Desativar'),
    h('button',{class:'btn sm danger',onclick:function(e){var b=e.currentTarget;confirmBox('Excluir a conta de '+nm+' para sempre? Os registros antigos ficam na ficha como "Ex-participante".','Excluir',async function(){
      if(await callSafe('excluirUsuario',{uid:uid},b)){toast('Conta excluída.');if(after)after()}})}},'🗑 Excluir'));
}
/* avisos */
function avisoModal(groupId){
  var m,t=h('input',{type:'text',maxlength:'100',placeholder:'Ex.: Treino de sábado cancelado'}),x=h('textarea',{maxlength:'2000',placeholder:'Escreva o aviso'});
  var checks=[],sec=null;
  var geral=isAdmin()&&!groupId;
  if(isAdmin()&&groupId){checks.push([groupId,{checked:true}])}
  else if(!isAdmin()){
    var gs=myGroups().filter(function(g){var me=S.members[g.id]&&S.members[g.id][S.uid];return me&&me.role==='professor'});
    sec=h('div',null,h('div',{class:'muted small',style:'font-weight:600;margin-bottom:4px'},'Enviar para'),gs.map(function(g){
      var cb=h('input',{type:'checkbox'});cb.checked=!groupId||groupId===g.id;checks.push([g.id,cb]);
      return h('label',{class:'row small',style:'margin:3px 0'},cb,g.name)}));
  }
  var go=h('button',{class:'btn pri',onclick:async function(){
    var title=t.value.trim(),text=x.value.trim();
    if(!title){toast('Dê um título ao aviso.');return}
    go.disabled=true;
    try{
      if(geral){
        var ref=db.collection('avisosGerais').doc();
        await ref.set({authorId:S.uid,title:title,text:text,ts:Date.now()});notify('aviso-geral',ref.id);
      }else{
        var alvo=checks.filter(function(c){return c[1].checked}).map(function(c){return c[0]});
        if(!alvo.length){toast('Escolha pelo menos um grupo.');go.disabled=false;return}
        var b=db.batch(),ids=[];
        alvo.forEach(function(gid){var r=db.collection(gpath(gid,'avisos')).doc();ids.push([gid,r.id]);b.set(r,{authorId:S.uid,title:title,text:text,ts:Date.now()})});
        await b.commit();ids.forEach(function(p){notify('aviso',p[1],p[0])});
      }
      m.close();toast('Aviso enviado.');
    }catch(e){console.error(e);toast('Não foi possível enviar o aviso.');go.disabled=false}
  }},'📢 Enviar aviso');
  var body=h('div',{class:'stack'},fld('Título',t),fld('Mensagem',x),sec,
    h('p',{class:'muted small'},geral?'Vai para todos os professores e alunos do TriConecta, com notificação.':'Os participantes recebem uma notificação no celular.'),
    h('div',{class:'row end'},h('button',{class:'btn',onclick:function(){m.close()}},'Cancelar'),go));
  m=modal(geral?'Aviso para todos':'Aviso para o grupo',body);
}
function avisosList(list,max,canDelete){
  var c=h('div',{class:'list'});
  if(!list.length)c.append(h('div',{class:'empty'},'Nenhum aviso por enquanto.'));
  list.slice(0,max||50).forEach(function(a){
    var g=a.groupId&&S.groups[a.groupId];
    c.append(h('div',{class:'post'},h('div',{class:'row between'},h('b',null,'📢 '+a.title),h('span',{class:'small muted'},new Date(a.ts).toLocaleString('pt-BR',{day:'2-digit',month:'short',hour:'2-digit',minute:'2-digit'}))),
      h('div',{class:'small muted'},a.groupId?(g?g.name:'Grupo')+' · '+nameOf(a.authorId):'Aviso geral do TriConecta'),
      a.text&&h('p',null,a.text),
      canDelete&&canDelete(a)&&h('div',{class:'row end'},h('button',{class:'btn sm danger',onclick:function(){confirmBox('Apagar este aviso?','Apagar',function(){safe(function(){return db.doc(a.groupId?gpath(a.groupId,'avisos/'+a.id):'avisosGerais/'+a.id).delete()})})}},'Apagar'))));
  });
  return c;
}
function allAvisos(){return (S.avisos||[]).concat(S.avisosGerais||[]).sort(function(a,b){return b.ts-a.ts})}

/* ---------- screens ---------- */
function render(){
  var root=$('#app');
  var log0=$('#chatlog'),in0=$('#chatin'),keep=null;
  if(log0)chatPos={key:log0.getAttribute('data-key'),top:log0.scrollTop,bottom:log0.scrollHeight-log0.scrollTop-log0.clientHeight<40};
  if(in0)keep={v:in0.value,f:document.activeElement===in0,s:in0.selectionStart};
  root.textContent='';
  if(S.gate){root.append(gateView(S.gate,S.gateLogout));return}
  /* telas de login e de troca de senha são montadas uma vez, para não perder o que foi digitado */
  if(S.login){if(!S.loginEl)S.loginEl=loginView();root.append(S.loginEl);return}
  S.loginEl=null;
  if(S.mustChange){if(!S.pwEl)S.pwEl=changePasswordView();root.append(S.pwEl);return}
  S.pwEl=null;
  if(!S.ready){root.append(h('div',{class:'center muted'},'Carregando…'));return}
  if(!S.me){root.append(gateView('Sua conta ainda não está configurada. Fale com seu professor ou com o administrador.',true));return}
  root.append(header(),h('main',{id:'view',class:'view'},currentView()));
  var log=$('#chatlog');
  if(log){
    if(chatPos&&chatPos.key===log.getAttribute('data-key')&&!chatPos.bottom)log.scrollTop=chatPos.top;else log.scrollTop=log.scrollHeight;
    var inn=$('#chatin');
    if(inn&&keep){inn.value=keep.v;if(keep.v){inn.style.height='auto';inn.style.height=Math.min(inn.scrollHeight,120)+'px'}if(keep.f){inn.focus();try{inn.setSelectionRange(keep.s,keep.s)}catch(e){}}}
  }
}
function gateView(msg,withLogout){
  return h('div',{class:'center'},h('div',{class:'brand',style:'justify-content:center;margin-bottom:12px'},h('i',null,h('b'),h('b'),h('b')),'TriConecta'),h('p',null,msg),
    withLogout&&h('button',{class:'btn',onclick:logout},'Sair da conta'));
}
function roleLabel(r){return r==='admin'?'Admin':r==='professor'?(isMaster()&&S.me.role==='professor'?'Prof. principal':'Professor'):'Aluno'}
function header(){
  var tabs;
  if(isAdmin())tabs=[['painel','🛠️','Painel'],['competicoes','🏁','Competições']];
  else tabs=[['inicio','🏠','Início'],['grupos','👥','Grupos'],['treinos','📋','Treinos'],
    [isCoach()?'alunos':'ficha',isCoach()?'🧑‍🎓':'📒',isCoach()?'Alunos':'Minha ficha'],['competicoes','🏁','Competições']];
  if(isMaster())tabs.splice(1,0,['painel','⭐','Geral']);
  if(!tabs.some(function(t){return t[0]===S.tab}))S.tab=tabs[0][0];
  var nav=h('nav',{class:'tabs','aria-label':'Navegação'},tabs.map(function(t){
    return h('button',{class:S.tab===t[0]?'on':'','aria-current':S.tab===t[0]?'page':null,onclick:function(){S.tab=t[0];S.asel=null;render();window.scrollTo(0,0)}},h('span',{class:'ic'},t[1]),t[2]);
  }));
  return h('header',{class:'top'},h('div',{class:'top-in'},
    h('div',{class:'brand'},h('i',null,h('b'),h('b'),h('b')),'TriConecta'),
    h('div',{class:'spacer'}),nav,
    h('button',{class:'chip',title:'Minha conta',onclick:editProfile},h('span',null,S.me.name),h('span',{class:'role'},roleLabel(S.me.role)))));
}
function currentView(){
  switch(S.tab){
    case 'painel':return viewAdmin();
    case 'grupos':return viewGrupos();
    case 'treinos':return viewTreinos();
    case 'alunos':return viewAlunos();
    case 'ficha':return fichaView(S.uid,true);
    case 'competicoes':return viewComp();
    default:return viewInicio();
  }
}
function editProfile(){
  var m;
  var body=h('div',{class:'stack'},
    h('div',null,h('div',{class:'muted small'},'Nome'),h('b',null,S.me.name)),
    h('div',null,h('div',{class:'muted small'},'Usuário'),h('b',null,S.me.username||'—')),
    h('div',null,h('div',{class:'muted small'},'Perfil'),h('b',null,roleLabel(S.me.role))),
    pushStatusRow(),
    h('p',{class:'muted small'},isAdmin()?'':'Para mudar seu nome, fale com seu professor ou com o administrador.'),
    h('div',{class:'row between'},h('button',{class:'btn danger',onclick:function(){m.close();logout()}},'Sair da conta'),
      h('div',{class:'row'},h('button',{class:'btn',onclick:function(){m.close();ownPasswordModal()}},'🔑 Trocar minha senha'),h('button',{class:'btn',onclick:function(){m.close()}},'Fechar'))));
  m=modal('Minha conta',body);
}
/* campo de senha com botão de mostrar/ocultar */
function pwBox(input){
  var eye=h('button',{type:'button',class:'pw-eye','aria-label':'Mostrar senha',title:'Mostrar senha'},'👁');
  eye.onclick=function(e){e.preventDefault();var show=input.type==='password';input.type=show?'text':'password';
    eye.textContent=show?'🙈':'👁';eye.setAttribute('aria-label',show?'Ocultar senha':'Mostrar senha');eye.title=eye.getAttribute('aria-label');input.focus()};
  return h('div',{class:'pw'},input,eye);
}
/* rótulo ligado só ao campo (o botão de olho fica fora do nome do campo) */
var pwSeq=0;
function pwFld(label,input){input.id=input.id||('pw'+(++pwSeq));return h('div',{class:'fld'},h('label',{for:input.id},h('span',null,label)),pwBox(input))}
function pwFields(){
  var a=h('input',{type:'password',autocomplete:'new-password',maxlength:'64',placeholder:'Mínimo 8 caracteres, com letras e números'});
  var b=h('input',{type:'password',autocomplete:'new-password',maxlength:'64',placeholder:'Repita a nova senha'});
  return {a:a,b:b,check:function(){
    if(a.value.length<8){toast('A senha precisa ter pelo menos 8 caracteres.');return null}
    if(!/[A-Za-z]/.test(a.value)||!/[0-9]/.test(a.value)){toast('Use letras e números na senha.');return null}
    if(a.value!==b.value){toast('As duas senhas não são iguais.');return null}
    return a.value}};
}
function ownPasswordModal(){
  var m,f=pwFields();
  var go=h('button',{class:'btn pri',onclick:async function(){var p=f.check();if(!p)return;
    if(await callSafe('trocarSenha',{novaSenha:p},go)){m.close();if(await reentrar(p))toast('Senha alterada.')}}},'Salvar nova senha');
  m=modal('Trocar minha senha',h('div',{class:'stack'},pwFld('Nova senha',f.a),pwFld('Confirme a nova senha',f.b),h('div',{class:'row end'},h('button',{class:'btn',onclick:function(){m.close()}},'Cancelar'),go)));
}
/* trocar a senha encerra a sessão no Firebase: entra de novo com a senha nova (token novo, já com o papel atualizado) */
async function reentrar(senha){
  var email=auth.currentUser&&auth.currentUser.email;
  try{await auth.signInWithEmailAndPassword(email,senha);return true}
  catch(e){
    console.error(e);
    try{sessionStorage.setItem('tri-aviso','Senha salva! Entre de novo com a sua senha nova.')}catch(x){}
    logout();return false;
  }
}
function changePasswordView(){
  var f=pwFields();
  var go=h('button',{class:'btn pri',onclick:async function(){
    var p=f.check();if(!p)return;
    if(await callSafe('trocarSenha',{novaSenha:p},go)){
      go.disabled=true;
      if(!(await reentrar(p)))return;
      S.mustChange=false;toast('Senha criada! Bem-vindo(a) ao TriConecta.');
      startSubs();render();
    }}},'Criar minha senha');
  var form=h('form',{class:'card stack',style:'margin-top:14px',onsubmit:function(e){e.preventDefault();go.click()}},
    h('h2',null,'Crie sua senha'),
    h('p',{class:'muted'},'Este é seu primeiro acesso (ou sua senha foi redefinida). Escolha uma senha só sua para continuar.'),
    pwFld('Nova senha',f.a),pwFld('Confirme a nova senha',f.b),
    h('div',{class:'row between'},h('button',{class:'btn',type:'button',onclick:logout},'Sair'),go));
  return h('div',{class:'view'},h('div',{class:'hero'},h('h1',null,'TriConecta'),h('p',null,'Quase lá!')),form);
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
  var pc0=pushCard();if(pc0)wrap.append(pc0);
  var ic=installCard();if(ic)wrap.append(ic);
  if(!gs.length){
    wrap.append(h('div',{class:'card stack'},h('h3',null,isCoach()?'Comece criando seu primeiro grupo':'Você ainda não está em nenhum grupo'),
      h('p',{class:'muted'},isCoach()?'Crie o grupo da escolinha ou associação e depois cadastre seus alunos.':'Seu professor vai colocar você no grupo da escolinha.'),
      isCoach()&&h('div',{class:'row'},h('button',{class:'btn pri',onclick:newGroup},'Criar grupo'))));
  }else if(isCoach()){
    var alunos={};gs.forEach(function(g){membersOf(g.id,'aluno').forEach(function(id){alunos[id]=1})});
    var pend=pendingWarnings();
    wrap.append(h('div',{class:'grid g4'},stat(gs.length,'grupos'),stat(Object.keys(alunos).length,'alunos'),stat(pend.length,'advertências pendentes',pend.length?'warn':null),stat(plansForMe().length,'planilhas')));
    wrap.append(h('div',{class:'row'},h('button',{class:'btn pri',onclick:function(){avisoModal()}},'📢 Novo aviso'),h('button',{class:'btn',onclick:function(){newPlan()}},'+ Nova planilha'),
      h('button',{class:'btn',onclick:function(){newAccountModal('aluno')}},'+ Novo aluno'),h('button',{class:'btn',onclick:function(){S.tab='alunos';render()}},'Registrar ocorrência')));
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
  var av=allAvisos();
  wrap.append(h('div',{class:'card'},h('div',{class:'row between'},h('h3',null,'📢 Avisos'),isCoach()&&gs.length&&h('button',{class:'btn sm',onclick:function(){avisoModal()}},'+ Novo aviso')),
    avisosList(av,5,function(a){return a.authorId===S.uid})));
  var ev=upcomingEvents(3),ec=h('div',{class:'card'},h('div',{class:'row between'},h('h3',null,'Próximas competições'),h('button',{class:'btn sm',onclick:function(){S.tab='competicoes';render()}},'Ver todas')));
  if(!ev.length)ec.append(h('div',{class:'empty'},'Nenhuma competição cadastrada ainda.'));
  ev.forEach(function(e){ec.append(h('div',{class:'rec'},h('div',{class:'d'},fmtShort(e.startDate)),h('div',{class:'b'},h('b',null,e.name),h('div',{class:'small muted'},[e.city,e.country].filter(Boolean).join(', ')+' · '+e.sport),
    h('div',{class:'row',style:'margin-top:4px'},calButtons(e)))))});
  wrap.append(ec);
  return wrap;
}
/* ---------- grupos ---------- */
function adminGroups(){var G=S.allGroups||{};return Object.keys(G).map(function(g){return Object.assign({id:g},G[g])}).sort(function(a,b){return a.name.localeCompare(b.name)})}
function newGroup(){
  var dono=null;
  if(isChefe()){
    var P=S.allProfiles||{},profs=Object.keys(P).filter(function(u){return P[u].role==='professor'&&!P[u].disabled}).sort(function(a,b){return P[a].name.localeCompare(P[b].name)});
    if(!profs.length){toast('Crie um professor antes: todo grupo tem um professor responsável.');return}
    dono=sel(profs.map(function(u){return [u,P[u].name+' (@'+P[u].username+')']}),profs[0],{'aria-label':'Professor responsável'});
  }
  var m,name=h('input',{type:'text',placeholder:'Ex.: Escolinha Tri Kids',maxlength:'60'}),kind=sel(KINDS,'Escolinha'),city=h('input',{type:'text',placeholder:'Cidade / UF',maxlength:'60'}),desc=h('textarea',{placeholder:'Sobre o grupo (opcional)',maxlength:'400'});
  var go=h('button',{class:'btn pri',onclick:async function(){
    if(name.value.trim().length<2){toast('Dê um nome ao grupo.');return}
    var r=await callSafe('criarGrupo',{nome:name.value,kind:kind.value,city:city.value,desc:desc.value,donoUid:dono?dono.value:null},go);
    if(!r)return;
    m.close();
    if(isChefe()){S.tab='painel';openAdminGroup(r.groupId);toast('Grupo criado. Agora cadastre os alunos.');return}
    S.tab='grupos';S.gsel=r.groupId;S.gselWait=Date.now();render();toast('Grupo criado. Agora cadastre seus alunos.');
  }},'Criar grupo');
  var body=h('div',{class:'stack'},fld('Nome do grupo',name),dono&&fld('Professor responsável',dono),h('div',{class:'formgrid'},fld('Tipo',kind),fld('Cidade',city)),fld('Descrição',desc),
    h('div',{class:'row end'},h('button',{class:'btn',onclick:function(){m.close()}},'Cancelar'),go));
  m=modal('Novo grupo',body);
}
function editGroupModal(gid,g){
  var m,name=h('input',{type:'text',value:g.name||'',maxlength:'60'}),kind=sel(KINDS,g.kind||'Escolinha'),city=h('input',{type:'text',value:g.city||'',maxlength:'60'}),desc=h('textarea',{maxlength:'400'});desc.value=g.desc||'';
  var go=h('button',{class:'btn pri',onclick:async function(){
    if(name.value.trim().length<2){toast('Dê um nome ao grupo.');return}
    if(await safe(function(){return db.doc(gpath(gid)).update({name:name.value.trim(),kind:kind.value,city:city.value.trim(),desc:desc.value.trim()})})){m.close();toast('Grupo atualizado.')}
  }},'Salvar');
  m=modal('Editar grupo',h('div',{class:'stack'},fld('Nome do grupo',name),h('div',{class:'formgrid'},fld('Tipo',kind),fld('Cidade',city)),fld('Descrição',desc),
    h('div',{class:'row end'},h('button',{class:'btn',onclick:function(){m.close()}},'Cancelar'),go)));
}
function deleteGroup(gid,g,btn,after){
  confirmBox('Excluir o grupo "'+g.name+'"? Somem junto as planilhas, as fichas, o chat e os avisos dele. As contas dos alunos continuam existindo.','Excluir grupo',async function(){
    if(await callSafe('excluirGrupo',{groupId:gid},btn)){toast('Grupo excluído.');if(after)after()}
  });
}
function addExistingModal(gid){
  var m,u=h('input',{type:'text',maxlength:'30',placeholder:'usuário da pessoa',autocapitalize:'none',autocomplete:'off',spellcheck:'false'});
  var go=h('button',{class:'btn pri',onclick:async function(){
    var r=await callSafe('adicionarAoGrupo',{groupId:gid,usuario:u.value.trim().toLowerCase()},go);
    if(r){m.close();toast(r.name+' entrou no grupo.')}
  }},'Adicionar');
  m=modal('Adicionar pessoa que já tem conta',h('div',{class:'stack'},fld('Usuário',u),
    h('p',{class:'muted small'},'Use para um aluno que já treina em outro grupo, ou para um professor auxiliar (só o dono do grupo adiciona professores).'),
    h('div',{class:'row end'},h('button',{class:'btn',onclick:function(){m.close()}},'Cancelar'),go)));
}
function viewGrupos(){
  var wrap=h('div',{class:'stack'});
  var gs=myGroups();
  wrap.append(h('div',{class:'row between'},h('h2',null,'Grupos'),isCoach()&&h('button',{class:'btn pri',onclick:newGroup},'+ Criar grupo')));
  /* logo depois de criar, o grupo ainda está chegando do servidor: espera um pouco antes de desistir */
  if(S.gsel&&myGids().indexOf(S.gsel)<0&&!(S.gselWait&&Date.now()-S.gselWait<20000))S.gsel=null;
  if(S.gsel){wrap.append(groupDetail(S.gsel));return wrap}
  if(!gs.length){wrap.append(h('div',{class:'card empty'},isCoach()?'Crie seu primeiro grupo para cadastrar alunos.':'Você ainda não participa de nenhum grupo. Seu professor vai colocar você.'));return wrap}
  var g=h('div',{class:'grid g2'});
  gs.forEach(function(x){
    g.append(h('button',{class:'card',style:'text-align:left;cursor:pointer',onclick:function(){S.gsel=x.id;render()}},
      h('div',{class:'row between'},h('h3',null,x.name),pill(x.kind||'Grupo')),
      h('div',{class:'muted small'},x.city||'—'),
      h('div',{class:'row',style:'margin-top:8px'},pill(membersOf(x.id,'professor').length+' professor(es)'),pill(membersOf(x.id,'aluno').length+' aluno(s)','ok'))));
  });
  wrap.append(g);return wrap;
}
function iAmCoachOf(gid){var m=S.members[gid]&&S.members[gid][S.uid];return !!(m&&m.role==='professor')}
function groupDetail(gid){
  var g=S.groups[gid];
  if(!g)return h('div',{class:'card empty'},'Carregando o grupo…');
  var owner=g.ownerId===S.uid,coach=iAmCoachOf(gid);
  var wrap=h('div',{class:'stack'});
  wrap.append(h('button',{class:'btn sm',onclick:function(){S.gsel=null;render()}},'← Todos os grupos'));
  var head=h('div',{class:'card stack'},h('div',null,h('h2',null,g.name),h('div',{class:'muted'},(g.kind||'Grupo')+(g.city?' · '+g.city:''))));
  if(g.desc)head.append(h('p',null,g.desc));
  if(coach)head.append(h('div',{class:'row'},h('button',{class:'btn pri',onclick:function(){newAccountModal('aluno',gid)}},'+ Novo aluno'),
    h('button',{class:'btn',onclick:function(){avisoModal(gid)}},'📢 Aviso para o grupo'),
    h('button',{class:'btn',onclick:function(){addExistingModal(gid)}},'Adicionar pessoa com conta'),
    owner&&h('button',{class:'btn',onclick:function(){editGroupModal(gid,g)}},'✏️ Editar grupo'),
    owner&&h('button',{class:'btn danger',onclick:function(e){deleteGroup(gid,g,e.currentTarget,function(){S.gsel=null;render()})}},'🗑 Excluir grupo')));
  wrap.append(head);
  /* avisos do grupo */
  var av=(S.avisos||[]).filter(function(a){return a.groupId===gid}).sort(function(a,b){return b.ts-a.ts});
  wrap.append(h('div',{class:'card'},h('h3',null,'📢 Avisos do grupo'),avisosList(av,10,function(a){return coach&&(a.authorId===S.uid||owner)})));
  /* participantes */
  var mem=h('div',{class:'card'},h('h3',null,'Participantes'));
  var list=h('div',{class:'list'});
  var ids=membersOf(gid).sort(function(a,b){var pa=S.profiles[a].role,pb=S.profiles[b].role;return pa===pb?nameOf(a).localeCompare(nameOf(b)):pa==='professor'?-1:1});
  ids.forEach(function(id){var p=S.profiles[id];
    var canRemove=id!==S.uid&&id!==g.ownerId&&(owner||(coach&&p.role==='aluno'));
    list.append(h('div',{class:'item'},h('div',{class:'avatar'},initials(p.name)),
      h('div',{class:'grow'},h('b',null,p.name||'Sem nome'),id===S.uid&&' (você)',coach&&p.username&&h('div',{class:'small muted'},'@'+p.username+(p.disabled?' · acesso desativado':''))),
      pill(p.role==='professor'?(id===g.ownerId?'Professor · dono':'Professor'):'Aluno',p.role==='professor'?'':'ok'),
      canRemove&&h('button',{class:'btn sm danger','aria-label':'Remover '+(p.name||''),onclick:function(e){var b=e.currentTarget;confirmBox('Remover '+(p.name||'esta pessoa')+' do grupo? A conta continua existindo.','Remover',function(){callSafe('removerDoGrupo',{groupId:gid,uid:id},b)})}},'Remover')))});
  mem.append(list);
  /* chat */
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
      ev&&h('div',{class:'evc'},h('b',null,'🏁 '+ev.name),h('div',{class:'small muted'},fmt(ev.startDate)+' · '+[ev.city,ev.country].filter(Boolean).join(', ')),h('div',{class:'row',style:'margin-top:4px'},calButtons(ev))),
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

/* ---------- painel admin ---------- */
function moveModal(uid,nome,de){
  var outros=adminGroups().filter(function(g){return g.id!==de});
  if(!outros.length){toast('Não há outro grupo para onde mudar.');return}
  var m,dest=sel(outros.map(function(g){return [g.id,g.name]}),outros[0].id,{'aria-label':'Novo grupo'});
  var go=h('button',{class:'btn pri',onclick:async function(){
    var r=await callSafe('moverAluno',{uid:uid,de:de,para:dest.value},go);
    if(r){m.close();toast(nome+' agora está em '+r.grupo+'.')}
  }},'Mudar de grupo');
  m=modal('Mudar '+nome+' de grupo',h('div',{class:'stack'},fld('Novo grupo',dest),
    h('p',{class:'muted small'},'A ficha antiga fica guardada no grupo de origem. No grupo novo, o aluno passa a ver as planilhas e os avisos de lá.'),
    h('div',{class:'row end'},h('button',{class:'btn',onclick:function(){m.close()}},'Cancelar'),go)));
}
function fichaModal(uid,nome,gid){
  var body=h('div',{class:'stack'},h('div',{class:'muted'},'Carregando…'));
  var fm=modal('Ficha de '+nome,body,true);
  fm.box.append(h('div',{class:'row end',style:'margin-top:10px'},h('button',{class:'btn',onclick:function(){fm.close()}},'Fechar')));
  db.collection(gpath(gid,'records')).where('studentId','==',uid).get().then(function(snap){
    var rs=snapList(snap,gid).sort(function(a,b){return a.date<b.date?1:-1});
    body.textContent='';
    if(!rs.length){body.append(h('div',{class:'empty'},'Nada registrado neste grupo ainda.'));return}
    Object.keys(REC_LABEL).forEach(function(t){
      var part=rs.filter(function(r){return r.type===t});if(!part.length)return;
      body.append(h('h3',null,REC_LABEL[t]+' ('+part.length+')'),h('div',null,part.map(function(r){return recRow(r,true)})));
    });
  }).catch(function(e){console.error(e);body.textContent='Não foi possível carregar a ficha.'});
}
function openAdminGroup(gid){S.adminG=gid;syncSubs();render();window.scrollTo(0,0)}
function adminGroupView(gid){
  var P=S.allProfiles||{},g=(S.allGroups||{})[gid];
  var wrap=h('div',{class:'stack'});
  wrap.append(h('button',{class:'btn sm',onclick:function(){S.adminG=null;syncSubs();render()}},isAdmin()?'← Voltar ao painel':'← Voltar à visão geral'));
  if(!g){wrap.append(h('div',{class:'card empty'},'Carregando o grupo…'));return wrap}
  var mem=S.adminMembers[gid]||{};
  var head=h('div',{class:'card stack'},h('div',null,h('h2',null,g.name),h('div',{class:'muted'},(g.kind||'Grupo')+(g.city?' · '+g.city:'')+' · responsável: '+(P[g.ownerId]?P[g.ownerId].name:'—'))),
    g.desc&&h('p',null,g.desc),
    h('div',{class:'row'},h('button',{class:'btn pri',onclick:function(){newAccountModal('aluno',gid)}},'+ Novo aluno'),
      h('button',{class:'btn',onclick:function(){addExistingModal(gid)}},'Adicionar pessoa com conta'),
      h('button',{class:'btn',onclick:function(){avisoModal(gid)}},'📢 Aviso para o grupo'),
      h('button',{class:'btn',onclick:function(){editGroupModal(gid,g)}},'✏️ Editar grupo'),
      h('button',{class:'btn danger',onclick:function(e){deleteGroup(gid,g,e.currentTarget,function(){S.adminG=null;syncSubs();render()})}},'🗑 Excluir grupo')));
  wrap.append(head);
  var ids=Object.keys(mem).sort(function(a,b){var x=mem[a],y=mem[b];return x.role===y.role?String(x.name).localeCompare(y.name):x.role==='professor'?-1:1});
  var list=h('div',{class:'list'});
  if(!ids.length)list.append(h('div',{class:'empty'},'Ninguém neste grupo ainda.'));
  ids.forEach(function(u){var m=mem[u],p=P[u]||m;
    list.append(h('div',{class:'item',style:'flex-wrap:wrap'},h('div',{class:'avatar'},initials(m.name)),
      h('div',{class:'grow'},h('b',null,m.name),h('div',{class:'small muted'},'@'+(m.username||'?')),
        h('div',{class:'row',style:'margin-top:3px'},pill(m.role==='professor'?(u===g.ownerId?'Professor · responsável':'Professor'):'Aluno',m.role==='professor'?'':'ok'),p.disabled&&pill('acesso desativado','warn'),p.mustChange&&pill('aguardando 1º acesso','amber'))),
      h('div',{class:'row'},P[u]&&(isAdmin()||m.role==='aluno')&&accountActions(u,P[u]),
        m.role==='aluno'&&h('button',{class:'btn sm',onclick:function(){fichaModal(u,m.name,gid)}},'📒 Ficha'),
        m.role==='aluno'&&h('button',{class:'btn sm',onclick:function(){moveModal(u,m.name,gid)}},'↔ Mudar de grupo'),
        u!==g.ownerId&&h('button',{class:'btn sm',onclick:function(e){var b=e.currentTarget;confirmBox('Tirar '+m.name+' deste grupo? A conta continua existindo.','Tirar do grupo',function(){callSafe('removerDoGrupo',{groupId:gid,uid:u},b)})}},'Tirar do grupo'))));
  });
  wrap.append(h('div',{class:'card'},h('h3',null,'Participantes ('+ids.length+')'),list));
  wrap.append(h('div',{class:'card'},h('h3',null,'📢 Avisos do grupo'),avisosList((S.adminAvisos[gid]||[]).slice().sort(function(a,b){return b.ts-a.ts}),20,function(a){return isAdmin()||a.authorId===S.uid})));
  return wrap;
}
function viewAdmin(){
  if(S.adminG)return adminGroupView(S.adminG);
  var wrap=h('div',{class:'stack'});
  var P=S.allProfiles||{},G=S.allGroups||{};
  var profs=Object.keys(P).filter(function(u){return P[u].role==='professor'}).sort(function(a,b){return P[a].name.localeCompare(P[b].name)});
  var alunos=Object.keys(P).filter(function(u){return P[u].role==='aluno'}).sort(function(a,b){return P[a].name.localeCompare(P[b].name)});
  var adm=isAdmin();
  wrap.append(h('div',{class:'hero'},h('h1',null,adm?'Painel do administrador':'Visão geral'),h('p',null,adm?'Professores, alunos, grupos e avisos de todo o TriConecta.':'Como professor principal, você vê e organiza todos os grupos e alunos.')));
  var pc0=pushCard();if(pc0)wrap.append(pc0);
  wrap.append(h('div',{class:'grid g4'},stat(profs.length,'professores'),stat(alunos.length,'alunos'),stat(Object.keys(G).length,'grupos'),
    stat(profs.concat(alunos).filter(function(u){return P[u].mustChange}).length,'ainda sem o primeiro acesso')));
  wrap.append(h('div',{class:'row'},adm&&h('button',{class:'btn pri',onclick:function(){newAccountModal('professor')}},'+ Novo professor'),
    h('button',{class:'btn pri',onclick:newGroup},'+ Novo grupo'),
    h('button',{class:'btn pri',onclick:function(){newAccountModal('aluno')}},'+ Novo aluno'),
    adm&&h('button',{class:'btn',onclick:function(){avisoModal()}},'📢 Aviso para todos'),h('button',{class:'btn',onclick:function(){S.tab='competicoes';render()}},'+ Competição')));
  function personList(ids,emptyMsg){
    var l=h('div',{class:'list'});
    if(!ids.length)l.append(h('div',{class:'empty'},emptyMsg));
    ids.forEach(function(u){var p=P[u];
      var gnames=(p.groupIds||[]).map(function(g){return G[g]?G[g].name:null}).filter(Boolean).join(', ');
      l.append(h('div',{class:'item',style:'flex-wrap:wrap'},h('div',{class:'avatar'},initials(p.name)),
        h('div',{class:'grow'},h('b',null,p.name),h('div',{class:'small muted'},'@'+p.username+(gnames?' · '+gnames:'')),
          h('div',{class:'row',style:'margin-top:3px'},p.principal&&pill('⭐ Principal','amber'),p.disabled&&pill('acesso desativado','warn'),p.mustChange&&pill('aguardando 1º acesso','amber'))),
        (adm||p.role==='aluno')&&accountActions(u,p),
        adm&&p.role==='professor'&&h('button',{class:'btn sm',onclick:function(e){var b=e.currentTarget;
          confirmBox(p.principal?'Tirar '+p.name+' de professor principal? Ele volta a ver só os próprios grupos.':'Tornar '+p.name+' professor principal? Ele vai ver todos os grupos, todos os alunos e as fichas, e poderá mudar alunos de grupo.',p.principal?'Tirar':'Tornar principal',async function(){
            if(await callSafe('definirPrincipal',{uid:u,principal:!p.principal},b))toast(p.principal?p.name+' não é mais principal.':p.name+' agora é professor principal.')})}},p.principal?'Tirar de principal':'⭐ Tornar principal')));
    });
    return l;
  }
  var q=S.adminQ||'';
  var search=h('input',{type:'search',placeholder:'Buscar aluno por nome ou usuário…',value:q,'aria-label':'Buscar aluno'});
  var alunosBox=h('div');
  function drawAlunos(){alunosBox.textContent='';var qq=(S.adminQ||'').toLowerCase();
    alunosBox.append(personList(alunos.filter(function(u){return !qq||(P[u].name+' '+P[u].username).toLowerCase().indexOf(qq)>=0}).slice(0,100),'Nenhum aluno encontrado.'))}
  search.addEventListener('input',function(){S.adminQ=search.value;drawAlunos()});drawAlunos();
  wrap.append(h('div',{class:'card'},h('h3',null,'Professores'),personList(profs,'Nenhum professor ainda. Crie o primeiro!')));
  var gl=h('div',{class:'list'});
  var gids=Object.keys(G).sort(function(a,b){return G[a].name.localeCompare(G[b].name)});
  if(!gids.length)gl.append(h('div',{class:'empty'},'Nenhum grupo ainda. Use "+ Novo grupo" ou peça a um professor para criar.'));
  gids.forEach(function(g){var x=G[g];var n=alunos.filter(function(u){return (P[u].groupIds||[]).indexOf(g)>=0}).length;
    gl.append(h('div',{class:'item'},h('div',{class:'grow'},h('b',null,x.name),h('div',{class:'small muted'},(x.kind||'')+(x.city?' · '+x.city:'')+' · responsável: '+(P[x.ownerId]?P[x.ownerId].name:'—'))),pill(n+' aluno(s)','ok'),
      h('button',{class:'btn sm pri',onclick:function(){openAdminGroup(g)}},'Gerenciar')))});
  wrap.append(h('div',{class:'card'},h('div',{class:'row between'},h('h3',null,'Grupos'),h('button',{class:'btn sm',onclick:newGroup},'+ Novo grupo')),gl));
  wrap.append(h('div',{class:'card stack'},h('div',{class:'row between'},h('h3',null,'Alunos'),h('button',{class:'btn sm',onclick:function(){newAccountModal('aluno')}},'+ Novo aluno')),search,alunosBox));
  wrap.append(h('div',{class:'card'},h('h3',null,'📢 Avisos para todos'),avisosList(S.avisosGerais||[],20,function(){return adm})));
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
  if(!gs.length){toast('Crie um grupo antes.');return}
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
      var gid=edit?edit.groupId:grp.value;
      var ref=edit?db.doc(gpath(gid,'plans/'+edit.id)):db.collection(gpath(gid,'plans')).doc();
      if(edit&&edit.notified)doc.notified=true;
      if(await safe(function(){return ref.set(doc)})){m.close();toast('Planilha salva.');if(!edit)notify('planilha',ref.id,gid)}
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
  if(!gs.length){wrap.append(h('h2',null,'Alunos'),h('div',{class:'card empty'},'Crie um grupo na aba Grupos e depois cadastre seus alunos.'));return wrap}
  if(!S.agrp||!S.groups[S.agrp]||myGids().indexOf(S.agrp)<0)S.agrp=gs[0].id;
  wrap.append(h('div',{class:'row between'},h('h2',null,'Alunos'),iAmCoachOf(S.agrp)&&h('button',{class:'btn pri',onclick:function(){newAccountModal('aluno',S.agrp)}},'+ Novo aluno')));
  wrap.append(h('div',{class:'row'},h('span',{class:'muted small'},'Grupo:'),sel(gs.map(function(g){return [g.id,g.name]}),S.agrp,{onchange:function(e){S.agrp=e.target.value;render()},'aria-label':'Grupo'})));
  var ids=membersOf(S.agrp,'aluno').sort(function(a,b){return nameOf(a).localeCompare(nameOf(b))});
  var c=h('div',{class:'card'});
  if(!ids.length)c.append(h('div',{class:'empty'},'Nenhum aluno neste grupo ainda. Use "+ Novo aluno" para criar o acesso de cada um.'));
  var list=h('div',{class:'list'});
  ids.forEach(function(id){
    var s=summary(id);
    list.append(h('div',{class:'item'},h('div',{class:'avatar'},initials(nameOf(id))),h('div',{class:'grow'},h('b',null,nameOf(id)),(S.profiles[id]||{}).username&&h('span',{class:'muted small'},' @'+S.profiles[id].username),
      h('div',{class:'row',style:'margin-top:3px'},(S.profiles[id]||{}).disabled&&pill('acesso desativado','warn'),s.pend?pill(s.pend+' advertência(s)','warn'):pill('sem pendências','ok'),s.media!=null&&pill('média '+f1(s.media)),s.beh&&pill(BEH[s.beh.level][0],BEH[s.beh.level][1]))),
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
  if(!readOnly&&S.profiles[sid])wrap.append(h('div',{class:'card'},h('div',{class:'muted small',style:'margin-bottom:6px'},'Acesso do aluno (usuário @'+(S.profiles[sid].username||'?')+'):'),accountActions(sid,S.profiles[sid],function(){S.asel=null;render()})));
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
    var ref=db.collection(gpath(gid,'records')).doc();
    if(await safe(function(){return ref.set(d)})){m.close();S.fsub=type;toast('Registro salvo.');notify('registro',ref.id,gid)}
  }},'Salvar')));
  m=modal(title,body);
}

/* ---------- competições ---------- */
function viewComp(){
  var wrap=h('div',{class:'stack'});
  wrap.append(h('div',{class:'row between'},h('h2',null,'Competições'),(isCoach()||isAdmin())&&h('button',{class:'btn pri',onclick:newEvent},'+ Adicionar competição')));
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
      var acts=h('div',{class:'row'},calButtons(e));
      if(u)acts.append(h('a',{class:'btn sm',href:u,target:'_blank',rel:'noopener noreferrer'},'Site oficial ↗'));
      if(canRemoveEvent(e))acts.append(h('button',{class:'btn sm danger',onclick:function(){removeEvent(e)}},'Remover'));
      c.append(acts);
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
  var hid=S.hiddenEvents||[];
  if((isAdmin()||isCoach())&&hid.length){
    var hl=h('div',{class:'list'});
    hid.slice().sort(function(a,b){return a.startDate<b.startDate?-1:1}).forEach(function(e){
      hl.append(h('div',{class:'item'},h('div',{class:'grow'},h('b',null,e.name),h('div',{class:'small muted'},fmt(e.startDate)+' · '+[e.city,e.country].filter(Boolean).join(', '))),
        h('button',{class:'btn sm',onclick:function(ev){var b=ev.currentTarget;b.disabled=true;safe(function(){return db.doc('eventosOcultos/'+e.id).delete()}).then(function(ok){if(ok)toast('Competição de volta ao calendário.');b.disabled=false})}},'Restaurar')));
    });
    wrap.append(h('details',{class:'card'},h('summary',{style:'cursor:pointer;font-weight:700'},'Ver provas removidas ('+hid.length+')'),h('div',{style:'margin-top:8px'},hl)));
  }
  wrap.append(h('p',{class:'small muted'},'Calendário montado a partir de fontes públicas (federações, organizadores e calendários de eventos). Datas podem mudar: confirme no link oficial antes de inscrever os alunos. Professores podem cadastrar as provas da sua cidade e região. Use 📅 para colocar a prova no seu Google Agenda.'));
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
      var ref=db.collection('events').doc();
      if(await safe(function(){return ref.set(d)})){m.close();toast('Competição adicionada.');notify('competicao',ref.id)}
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

/* ---------- calendário (Google Agenda e .ics) ---------- */
function ymd(iso){return String(iso||'').replace(/-/g,'')}
function nextDay(iso){var d=pd(iso);d.setDate(d.getDate()+1);return d.getFullYear()+pad(d.getMonth()+1)+pad(d.getDate())}
function evDetails(e){return [e.distance&&('Formato: '+e.distance),e.organizer&&('Organização: '+e.organizer),e.note,httpsOnly(e.url)&&('Site oficial: '+httpsOnly(e.url)),'Adicionado pelo TriConecta'].filter(Boolean).join('\n')}
function gcalUrl(e){
  var end=nextDay(e.endDate||e.startDate);
  return 'https://calendar.google.com/calendar/render?action=TEMPLATE'+
    '&text='+encodeURIComponent('🏁 '+e.name)+
    '&dates='+ymd(e.startDate)+'/'+end+
    '&details='+encodeURIComponent(evDetails(e))+
    '&location='+encodeURIComponent([e.city,e.country].filter(Boolean).join(', '));
}
function icsEsc(s){return String(s||'').replace(/\\/g,'\\\\').replace(/;/g,'\;').replace(/,/g,'\\,').replace(/\r?\n/g,'\\n')}
function downloadIcs(e){
  var stamp=new Date().toISOString().replace(/[-:]/g,'').replace(/\.\d+Z$/,'Z');
  var ics=['BEGIN:VCALENDAR','VERSION:2.0','PRODID:-//TriConecta//PT-BR','CALSCALE:GREGORIAN','BEGIN:VEVENT',
    'UID:'+icsEsc((e.id||ymd(e.startDate))+'@triconecta'),'DTSTAMP:'+stamp,
    'DTSTART;VALUE=DATE:'+ymd(e.startDate),'DTEND;VALUE=DATE:'+nextDay(e.endDate||e.startDate),
    'SUMMARY:'+icsEsc('🏁 '+e.name),'LOCATION:'+icsEsc([e.city,e.country].filter(Boolean).join(', ')),'DESCRIPTION:'+icsEsc(evDetails(e)),
    httpsOnly(e.url)?'URL:'+httpsOnly(e.url):null,
    'BEGIN:VALARM','TRIGGER:-P1D','ACTION:DISPLAY','DESCRIPTION:'+icsEsc('Amanhã: '+e.name),'END:VALARM',
    'END:VEVENT','END:VCALENDAR'].filter(Boolean).join('\r\n');
  var a=h('a',{href:URL.createObjectURL(new Blob([ics],{type:'text/calendar;charset=utf-8'})),download:String(e.name).replace(/[^\wÀ-ú -]/g,'').slice(0,60)+'.ics'});
  document.body.append(a);a.click();setTimeout(function(){URL.revokeObjectURL(a.href);a.remove()},1000);
}
function calButtons(e){
  return [h('a',{class:'btn sm',href:gcalUrl(e),target:'_blank',rel:'noopener noreferrer',title:'Adicionar ao Google Agenda'},'📅 Google Agenda'),
    h('button',{class:'btn sm',title:'Baixar para iPhone, Outlook e outros calendários',onclick:function(){downloadIcs(e)}},'⬇ iPhone/Outlook')];
}

/* ---------- notificações (push) ---------- */
var messaging=null,pushToken=null;
function pushSupported(){return !!(messaging&&window.TRI_VAPID_KEY&&'Notification' in window&&'serviceWorker' in navigator&&'PushManager' in window)}
function pushCard(){
  if(!pushSupported()){
    if(isIOS()&&!isStandalone()&&window.TRI_VAPID_KEY&&!installHidden)return null; /* o cartão de instalar já explica */
    return null;
  }
  if(Notification.permission==='granted'||Notification.permission==='denied'||S.pushHidden)return null;
  return h('div',{class:'card stack'},h('h3',null,'🔔 Ative as notificações'),
    h('div',{class:'muted small'},'Receba no celular os avisos, novas planilhas, competições e o que o professor registrar na sua ficha.'),
    h('div',{class:'row'},h('button',{class:'btn pri',onclick:function(e){enablePush(e.currentTarget)}},'Ativar notificações'),
      h('button',{class:'btn sm',onclick:function(){S.pushHidden=true;render()}},'Agora não')));
}
function pushStatusRow(){
  if(!pushSupported())return h('div',null,h('div',{class:'muted small'},'Notificações'),h('span',{class:'small'},isIOS()&&!isStandalone()?'No iPhone, instale o app na tela inicial para receber notificações.':'Não disponíveis neste navegador.'));
  var st=Notification.permission;
  return h('div',null,h('div',{class:'muted small'},'Notificações'),
    st==='granted'?h('div',{class:'row'},h('span',{class:'small'},'✅ Ativadas neste aparelho'),h('button',{class:'btn sm',onclick:function(){disablePush().then(function(){toast('Notificações desativadas neste aparelho.')})}},'Desativar')):
    st==='denied'?h('span',{class:'small'},'Bloqueadas no navegador. Libere nas configurações do site para receber.'):
    h('button',{class:'btn sm pri',onclick:function(e){enablePush(e.currentTarget)}},'Ativar notificações'));
}
async function enablePush(btn){
  if(btn)btn.disabled=true;
  try{
    var perm=await Notification.requestPermission();
    if(perm!=='granted'){toast('Sem permissão, não dá para enviar notificações.');render();return}
    var reg=await navigator.serviceWorker.ready;
    var tok=await messaging.getToken({vapidKey:window.TRI_VAPID_KEY,serviceWorkerRegistration:reg});
    if(!tok)throw new Error('sem token');
    pushToken=tok;
    await db.doc('pushTokens/'+tok).set({uid:S.uid,createdAt:Date.now(),ua:navigator.userAgent.slice(0,200)});
    try{localStorage.setItem('tri-push','1')}catch(e){}
    toast('Notificações ativadas! 🔔');
  }catch(e){console.error(e);toast('Não foi possível ativar as notificações neste aparelho.')}
  finally{if(btn)btn.disabled=false;render()}
}
/* se já estava ativado, renova o registro do aparelho a cada abertura */
async function refreshPush(){
  if(!pushSupported()||Notification.permission!=='granted')return;
  try{
    var reg=await navigator.serviceWorker.ready;
    var tok=await messaging.getToken({vapidKey:window.TRI_VAPID_KEY,serviceWorkerRegistration:reg});
    if(tok){pushToken=tok;await db.doc('pushTokens/'+tok).set({uid:S.uid,createdAt:Date.now(),ua:navigator.userAgent.slice(0,200)})}
  }catch(e){console.warn('push',e)}
}
async function disablePush(){
  try{if(pushToken)await db.doc('pushTokens/'+pushToken).delete()}catch(e){console.warn(e)}
  try{if(messaging)await messaging.deleteToken()}catch(e){console.warn(e)}
  pushToken=null;
}

/* ---------- login ---------- */
function usuarioEmail(u){return String(u||'').trim().toLowerCase()+'@usuarios.triconecta.app'}
function loginView(){
  var u=h('input',{type:'text',autocomplete:'username',autocapitalize:'none',spellcheck:'false',maxlength:'30',placeholder:'seu usuário'});
  var p=h('input',{type:'password',autocomplete:'current-password',maxlength:'64',placeholder:'sua senha'});
  var btn=h('button',{class:'btn pri',type:'submit',style:'font-size:16px;padding:10px 18px'},'Entrar');
  var form=h('form',{class:'card stack',style:'margin-top:14px',onsubmit:async function(e){
    e.preventDefault();
    var user=u.value.trim().toLowerCase();
    if(!user||!p.value){toast('Digite usuário e senha.');return}
    btn.disabled=true;
    try{await auth.signInWithEmailAndPassword(usuarioEmail(user),p.value)}
    catch(err){
      console.error(err);
      var c=err&&err.code;
      toast(c==='auth/user-disabled'?'Seu acesso está desativado. Fale com seu professor.':
        c==='auth/too-many-requests'?'Muitas tentativas. Espere alguns minutos e tente de novo.':
        c==='auth/network-request-failed'?'Sem conexão com a internet.':'Usuário ou senha incorretos.');
      btn.disabled=false;
    }
  }},h('h2',null,'Entrar'),fld('Usuário',u),pwFld('Senha',p),h('div',{class:'row end'},btn),
    h('p',{class:'muted small'},'Esqueceu a senha? Peça ao seu professor para gerar uma nova. Professores: falem com o administrador.'));
  return h('div',{class:'view'},h('div',{class:'hero'},h('h1',null,'TriConecta'),h('p',null,'Professores e alunos de triathlon conectados: treinos, ocorrências, grupos e competições em um só lugar.')),
    form,h('div',{style:'margin-top:14px'},installCard()));
}
function logout(){
  S.leaving=true;
  Object.keys(subs).forEach(function(k){try{subs[k]()}catch(e){}delete subs[k]});
  /* apaga o registro de notificação e os dados guardados no aparelho, para o próximo usuário não ver nada */
  disablePush().then(function(){return auth.signOut()}).then(function(){return db.terminate()}).then(function(){return db.clearPersistence()}).catch(function(e){console.error(e)}).then(function(){location.reload()});
}

/* ---------- boot ---------- */
var fx=null;
function configOk(c){return c&&c.apiKey&&c.projectId&&!/COLE_AQUI/.test(c.apiKey+c.projectId)}
function boot(){
  render();
  if('serviceWorker' in navigator)navigator.serviceWorker.register('sw.js').catch(function(e){console.warn('Service worker:',e)});
  var cfg=window.TRI_FIREBASE_CONFIG;
  var emu=/^(localhost|127\.0\.0\.1)$/.test(location.hostname)&&/[?&]emulador=1\b/.test(location.search);
  if(emu)cfg={apiKey:'emulador',authDomain:'localhost',projectId:'triconecta-teste'};
  if(typeof firebase==='undefined'||!configOk(cfg)){S.gate='O TriConecta ainda não foi configurado: falta colar o bloco firebaseConfig no arquivo firebase-config.js.';render();return}
  firebase.initializeApp(cfg);
  auth=firebase.auth();db=firebase.firestore();fx=firebase.app().functions('southamerica-east1');
  if(emu){
    auth.useEmulator('http://'+location.hostname+':9099',{disableWarnings:true});
    db.useEmulator(location.hostname,8080);
    fx.useEmulator(location.hostname,5001);
  }else{
    try{if(firebase.messaging&&firebase.messaging.isSupported())messaging=firebase.messaging();}catch(e){console.warn(e)}
    if(messaging)messaging.onMessage(function(p){var n=p&&p.notification;if(n)toast((n.title||'')+(n.body?' — '+n.body:''))});
  }
  db.enablePersistence({synchronizeTabs:true}).catch(function(e){console.warn('Sem cache offline:',e&&e.code)});
  netBanner();
  var started=false;
  auth.onAuthStateChanged(async function(u){
    if(!u){
      S.login=true;S.ready=false;render();
      if(!S.leaving)try{var av=sessionStorage.getItem('tri-aviso');if(av){sessionStorage.removeItem('tri-aviso');toast(av)}}catch(e){}
      return;
    }
    if(started)return;
    S.login=false;S.uid=u.uid;
    var tok=null;
    try{tok=await u.getIdTokenResult()}catch(e){
      console.error(e);
      /* sessão encerrada no servidor (senha trocada ou redefinida, conta desativada): volta para o login */
      if(e&&/user-token-expired|user-disabled|user-not-found|invalid-user-token/.test(e.code||'')){
        try{sessionStorage.setItem('tri-aviso',e.code==='auth/user-disabled'?'Seu acesso está desativado. Fale com seu professor.':'Sua sessão terminou. Entre de novo com seu usuário e senha.')}catch(x){}
        logout();return;
      }
    }
    if(!tok){S.gate='Não foi possível verificar sua conta. Recarregue a página.';render();return}
    var role=tok.claims.role;
    if(['admin','professor','aluno'].indexOf(role)<0){
      /* o papel pode ter acabado de ser definido: pede um token novo antes de desistir */
      try{tok=await u.getIdTokenResult(true);role=tok.claims.role}catch(e){console.error(e)}
    }
    if(['admin','professor','aluno'].indexOf(role)<0){
      if(!/@usuarios\.triconecta\.app$/i.test(u.email||'')){
        /* sessão antiga do login com Google (versão anterior do app): sai e mostra a tela de usuário e senha */
        try{sessionStorage.setItem('tri-aviso','O login com Google foi substituído por usuário e senha. Entre com os dados que você recebeu.')}catch(e){}
        logout();return;
      }
      S.gate='Sua conta ainda não tem acesso liberado. Fale com o administrador.';S.gateLogout=true;render();return;
    }
    started=true;
    S.tokPrincipal=tok.claims.principal===true;
    if(tok.claims.mustChange){S.mustChange=true;render();return}
    startSubs();refreshPush();
    setTimeout(function(){if(!S.ready&&!S.gate){S.gate='Não foi possível carregar seus dados agora. Verifique a conexão e recarregue a página.';render()}},15000);
  });
}
boot();
})();
