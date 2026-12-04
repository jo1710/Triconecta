// Funções de servidor do TriConecta (Firebase Cloud Functions, plano Blaze).
// Tudo que exige poder de administrador fica aqui: criar contas, trocar senhas,
// montar grupos e enviar notificações. O app chama estas funções; ninguém consegue
// fazer isso direto no banco, porque as regras do Firestore proíbem.
'use strict';
const { onCall, HttpsError } = require('firebase-functions/v2/https');
const { setGlobalOptions } = require('firebase-functions/v2');
const admin = require('./admin');
const { FieldValue } = require('firebase-admin/firestore');
const C = require('./contas');

admin.initializeApp();
setGlobalOptions({ region: 'southamerica-east1', maxInstances: 5, memory: '256MiB' });
const db = admin.firestore();
const auth = admin.auth();
const APP_URL = process.env.APP_URL || 'https://jo1710.github.io/Triconecta/';
const EMULADOR = process.env.FUNCTIONS_EMULATOR === 'true';

/* ---------- checagens ---------- */
function exigirLogin(req) {
  if (!req.auth) throw new HttpsError('unauthenticated', 'Entre na sua conta.');
  return req.auth;
}
function exigirAtivo(req) {
  const a = exigirLogin(req);
  if (a.token.mustChange) throw new HttpsError('failed-precondition', 'Troque sua senha antes de continuar.');
  if (!['admin', 'professor', 'aluno'].includes(a.token.role)) throw new HttpsError('permission-denied', 'Conta sem permissão.');
  return a;
}
function exigirAdmin(req) {
  const a = exigirAtivo(req);
  if (a.token.role !== 'admin') throw new HttpsError('permission-denied', 'Apenas o administrador pode fazer isso.');
  return a;
}
function exigirProfOuAdmin(req) {
  const a = exigirAtivo(req);
  if (!['admin', 'professor'].includes(a.token.role)) throw new HttpsError('permission-denied', 'Apenas professores podem fazer isso.');
  return a;
}
// Professor principal: vê todos os grupos e alunos e mexe nos alunos de qualquer grupo.
function ehPrincipal(a) { return a.token.role === 'professor' && a.token.principal === true; }
// Admin ou professor principal: podem cuidar de qualquer grupo.
function ehChefe(a) { return a.token.role === 'admin' || ehPrincipal(a); }
// Claims do papel; "principal" só vale para professor e vem do perfil (definido pelo admin).
function claimsDe(p, mustChange) {
  const c = { role: p.role, mustChange };
  if (p.role === 'professor' && p.principal === true) c.principal = true;
  return c;
}
function nomeValido(n) {
  n = String(n || '').trim().replace(/\s+/g, ' ');
  if (n.length < 2 || n.length > 60) throw new HttpsError('invalid-argument', 'O nome precisa ter de 2 a 60 caracteres.');
  return n;
}
function usuarioValido(u) {
  u = C.normalizarUsuario(u);
  if (!C.usuarioValido(u)) {
    throw new HttpsError('invalid-argument', 'Usuário inválido: use de 3 a 30 letras minúsculas, números, ponto, hífen ou _ (sem espaços e sem acentos).');
  }
  return u;
}
function idValido(id, nome) {
  if (typeof id !== 'string' || !/^[A-Za-z0-9_-]{1,128}$/.test(id)) throw new HttpsError('invalid-argument', `${nome} inválido.`);
  return id;
}
async function membro(gid, uid) {
  const m = await db.doc(`groups/${gid}/members/${uid}`).get();
  return m.exists ? m.data() : null;
}
async function ehProfessorDoGrupo(uid, gid) {
  const m = await membro(gid, uid);
  return !!(m && m.role === 'professor');
}
async function perfil(uid) {
  const p = await db.doc(`profiles/${uid}`).get();
  if (!p.exists) throw new HttpsError('not-found', 'Usuário não encontrado.');
  return p.data();
}
// O professor só mexe em alunos que estão em algum grupo onde ele é professor.
async function podeGerenciar(a, alvoUid) {
  if (alvoUid === a.uid) return false;
  const alvo = await perfil(alvoUid);
  if (alvo.role === 'admin') return false;
  if (a.token.role === 'admin') return true;
  if (alvo.role !== 'aluno') return false;
  if (ehPrincipal(a)) return true;
  for (const gid of alvo.groupIds || []) if (await ehProfessorDoGrupo(a.uid, gid)) return true;
  return false;
}
async function exigirGerenciar(a, uid) {
  idValido(uid, 'Usuário');
  if (!(await podeGerenciar(a, uid))) throw new HttpsError('permission-denied', 'Você não pode alterar este usuário.');
}
async function criarOuErro(dados) {
  try {
    return await C.criarConta(admin, dados);
  } catch (e) {
    if (e.code === 'auth/email-already-exists') throw new HttpsError('already-exists', 'Esse usuário já existe. Escolha outro nome de usuário.');
    throw e;
  }
}
async function colocarNoGrupo(gid, uid, p, lote) {
  const b = lote || db.batch();
  b.set(db.doc(`groups/${gid}/members/${uid}`), { uid, name: p.name, role: p.role, username: p.username, disabled: !!p.disabled, joinedAt: Date.now() });
  b.update(db.doc(`profiles/${uid}`), { groupIds: FieldValue.arrayUnion(gid) });
  if (!lote) await b.commit();
}

/* ---------- contas ---------- */
exports.criarProfessor = onCall(async (req) => {
  const a = exigirAdmin(req);
  const nome = nomeValido(req.data.nome), usuario = usuarioValido(req.data.usuario);
  const r = await criarOuErro({ nome, usuario, role: 'professor', criadoPor: a.uid });
  return { uid: r.uid, usuario, senha: r.senha };
});

exports.criarAluno = onCall(async (req) => {
  const a = exigirProfOuAdmin(req);
  const gid = idValido(req.data.groupId, 'Grupo');
  const nome = nomeValido(req.data.nome), usuario = usuarioValido(req.data.usuario);
  const g = await db.doc(`groups/${gid}`).get();
  if (!g.exists) throw new HttpsError('not-found', 'Grupo não encontrado.');
  if (!ehChefe(a) && !(await ehProfessorDoGrupo(a.uid, gid))) throw new HttpsError('permission-denied', 'Você não é professor deste grupo.');
  const r = await criarOuErro({ nome, usuario, role: 'aluno', criadoPor: a.uid });
  await colocarNoGrupo(gid, r.uid, { name: nome, role: 'aluno', username: usuario });
  return { uid: r.uid, usuario, senha: r.senha };
});

// Primeiro acesso / depois de uma redefinição: a pessoa escolhe a própria senha.
exports.trocarSenha = onCall(async (req) => {
  const a = exigirLogin(req);
  const nova = req.data.novaSenha;
  if (typeof nova !== 'string' || nova.length < 8 || nova.length > 64) throw new HttpsError('invalid-argument', 'A nova senha precisa ter de 8 a 64 caracteres.');
  if (!/[A-Za-z]/.test(nova) || !/[0-9]/.test(nova)) throw new HttpsError('invalid-argument', 'Use letras e números na nova senha.');
  if (/^tri-/.test(nova)) throw new HttpsError('invalid-argument', 'Escolha uma senha diferente da temporária.');
  const p = await perfil(a.uid);
  await auth.updateUser(a.uid, { password: nova });
  await auth.setCustomUserClaims(a.uid, claimsDe(p, false));
  // a troca de senha desconecta os outros aparelhos; o app entra de novo com a senha nova
  await auth.revokeRefreshTokens(a.uid);
  await db.doc(`profiles/${a.uid}`).update({ mustChange: false });
  return { ok: true };
});

exports.redefinirSenha = onCall(async (req) => {
  const a = exigirProfOuAdmin(req);
  const uid = req.data.uid;
  await exigirGerenciar(a, uid);
  const p = await perfil(uid);
  const senha = C.senhaTemporaria();
  await auth.updateUser(uid, { password: senha });
  await auth.setCustomUserClaims(uid, claimsDe(p, true));
  await auth.revokeRefreshTokens(uid); // derruba quem estiver logado com a senha antiga
  await db.doc(`profiles/${uid}`).update({ mustChange: true });
  return { usuario: p.username, senha };
});

exports.definirAtivo = onCall(async (req) => {
  const a = exigirProfOuAdmin(req);
  const uid = req.data.uid, ativo = req.data.ativo === true;
  await exigirGerenciar(a, uid);
  const p = await perfil(uid);
  await auth.updateUser(uid, { disabled: !ativo });
  if (!ativo) await auth.revokeRefreshTokens(uid);
  const b = db.batch();
  b.update(db.doc(`profiles/${uid}`), { disabled: !ativo });
  for (const gid of p.groupIds || []) b.update(db.doc(`groups/${gid}/members/${uid}`), { disabled: !ativo });
  await b.commit();
  return { ok: true };
});

exports.atualizarNome = onCall(async (req) => {
  const a = exigirProfOuAdmin(req);
  const uid = req.data.uid, nome = nomeValido(req.data.nome);
  await exigirGerenciar(a, uid);
  const p = await perfil(uid);
  await auth.updateUser(uid, { displayName: nome });
  const b = db.batch();
  b.update(db.doc(`profiles/${uid}`), { name: nome });
  for (const gid of p.groupIds || []) b.update(db.doc(`groups/${gid}/members/${uid}`), { name: nome });
  await b.commit();
  return { ok: true };
});

exports.excluirUsuario = onCall(async (req) => {
  const a = exigirProfOuAdmin(req);
  const uid = req.data.uid;
  await exigirGerenciar(a, uid);
  const p = await perfil(uid);
  const b = db.batch();
  for (const gid of p.groupIds || []) b.delete(db.doc(`groups/${gid}/members/${uid}`));
  b.delete(db.doc(`profiles/${uid}`));
  const toks = await db.collection('pushTokens').where('uid', '==', uid).get();
  toks.forEach((t) => b.delete(t.ref));
  await b.commit();
  await auth.deleteUser(uid).catch((e) => { if (e.code !== 'auth/user-not-found') throw e; });
  return { ok: true };
});

/* ---------- grupos ---------- */
const TIPOS = ['Escolinha', 'Associação', 'Equipe', 'Clube'];
// O professor cria o próprio grupo; o administrador cria um grupo para um professor (donoUid).
exports.criarGrupo = onCall(async (req) => {
  const a = exigirAtivo(req);
  if (!['professor', 'admin'].includes(a.token.role)) throw new HttpsError('permission-denied', 'Apenas professores criam grupos.');
  const nome = nomeValido(req.data.nome);
  const kind = TIPOS.includes(req.data.kind) ? req.data.kind : 'Escolinha';
  const city = String(req.data.city || '').trim().slice(0, 60), desc = String(req.data.desc || '').trim().slice(0, 400);
  const dono = a.token.role === 'admin' ? idValido(req.data.donoUid, 'Professor responsável')
    : (ehPrincipal(a) && req.data.donoUid ? idValido(req.data.donoUid, 'Professor responsável') : a.uid);
  const p = await perfil(dono);
  if (p.role !== 'professor') throw new HttpsError('invalid-argument', 'O responsável pelo grupo precisa ser um professor.');
  if ((p.groupIds || []).length >= 30) throw new HttpsError('resource-exhausted', 'Limite de 30 grupos por pessoa.');
  const ref = db.collection('groups').doc();
  // grupo e participação do dono gravados juntos: ou tudo, ou nada
  const b = db.batch();
  b.set(ref, { name: nome, kind, city, desc, ownerId: dono, createdAt: Date.now() });
  await colocarNoGrupo(ref.id, dono, p, b);
  await b.commit();
  return { groupId: ref.id };
});

// Coloca no grupo uma conta que já existe (ex.: aluno que treina em dois grupos, professor auxiliar).
exports.adicionarAoGrupo = onCall(async (req) => {
  const a = exigirProfOuAdmin(req);
  const gid = idValido(req.data.groupId, 'Grupo'), usuario = usuarioValido(req.data.usuario);
  const g = await db.doc(`groups/${gid}`).get();
  if (!g.exists) throw new HttpsError('not-found', 'Grupo não encontrado.');
  let user;
  try { user = await auth.getUserByEmail(C.emailDe(usuario)); } catch (e) { throw new HttpsError('not-found', 'Não existe ninguém com esse usuário.'); }
  const p = await perfil(user.uid);
  if (p.role === 'admin') throw new HttpsError('invalid-argument', 'O administrador não participa de grupos.');
  const dono = g.data().ownerId === a.uid;
  if (!ehChefe(a)) {
    if (!(await ehProfessorDoGrupo(a.uid, gid))) throw new HttpsError('permission-denied', 'Você não é professor deste grupo.');
    if (p.role === 'professor' && !dono) throw new HttpsError('permission-denied', 'Só o dono do grupo adiciona outros professores.');
  }
  if (await membro(gid, user.uid)) throw new HttpsError('already-exists', 'Essa pessoa já está no grupo.');
  if ((p.groupIds || []).length >= 30) throw new HttpsError('resource-exhausted', 'Essa pessoa já está no limite de 30 grupos.');
  await colocarNoGrupo(gid, user.uid, p);
  return { uid: user.uid, name: p.name, role: p.role };
});

exports.removerDoGrupo = onCall(async (req) => {
  const a = exigirProfOuAdmin(req);
  const gid = idValido(req.data.groupId, 'Grupo'), uid = idValido(req.data.uid, 'Usuário');
  const g = await db.doc(`groups/${gid}`).get();
  if (!g.exists) throw new HttpsError('not-found', 'Grupo não encontrado.');
  if (uid === g.data().ownerId) throw new HttpsError('invalid-argument', 'O dono não pode ser removido do próprio grupo.');
  const m = await membro(gid, uid);
  if (!m) return { ok: true };
  if (!ehChefe(a)) {
    const dono = g.data().ownerId === a.uid;
    const prof = await ehProfessorDoGrupo(a.uid, gid);
    if (!(dono || (prof && m.role === 'aluno'))) throw new HttpsError('permission-denied', 'Você não pode remover esta pessoa.');
  }
  const b = db.batch();
  b.delete(db.doc(`groups/${gid}/members/${uid}`));
  b.update(db.doc(`profiles/${uid}`), { groupIds: FieldValue.arrayRemove(gid) });
  await b.commit();
  return { ok: true };
});

// Exclui o grupo com tudo dentro (planilhas, fichas, chat, avisos). Só o administrador ou o dono.
exports.excluirGrupo = onCall(async (req) => {
  const a = exigirProfOuAdmin(req);
  const gid = idValido(req.data.groupId, 'Grupo');
  const ref = db.doc(`groups/${gid}`);
  const g = await ref.get();
  if (!g.exists) return { ok: true };
  if (!ehChefe(a) && g.data().ownerId !== a.uid) throw new HttpsError('permission-denied', 'Só o dono do grupo, o professor principal ou o administrador podem excluí-lo.');
  const membros = await ref.collection('members').get();
  const b = db.batch();
  membros.docs.forEach((m) => b.update(db.doc(`profiles/${m.id}`), { groupIds: FieldValue.arrayRemove(gid) }));
  await b.commit();
  await db.recursiveDelete(ref);
  return { ok: true };
});

// O admin marca (ou desmarca) um professor como principal.
exports.definirPrincipal = onCall(async (req) => {
  exigirAdmin(req);
  const uid = idValido(req.data.uid, 'Usuário'), principal = req.data.principal === true;
  const p = await perfil(uid);
  if (p.role !== 'professor') throw new HttpsError('invalid-argument', 'Só professores podem ser principais.');
  const u = await auth.getUser(uid);
  const atual = u.customClaims || {};
  await auth.setCustomUserClaims(uid, claimsDe({ ...p, principal }, atual.mustChange === true));
  await db.doc(`profiles/${uid}`).update({ principal });
  return { ok: true };
});

// Muda um aluno de grupo (sai de um, entra no outro, tudo junto).
exports.moverAluno = onCall(async (req) => {
  const a = exigirProfOuAdmin(req);
  const uid = idValido(req.data.uid, 'Aluno'), de = idValido(req.data.de, 'Grupo de origem'), para = idValido(req.data.para, 'Grupo de destino');
  if (de === para) throw new HttpsError('invalid-argument', 'Escolha um grupo diferente.');
  const p = await perfil(uid);
  if (p.role !== 'aluno') throw new HttpsError('invalid-argument', 'Só alunos mudam de grupo por aqui.');
  const [gDe, gPara] = await Promise.all([db.doc(`groups/${de}`).get(), db.doc(`groups/${para}`).get()]);
  if (!gDe.exists || !gPara.exists) throw new HttpsError('not-found', 'Grupo não encontrado.');
  if (!ehChefe(a) && !((await ehProfessorDoGrupo(a.uid, de)) && (await ehProfessorDoGrupo(a.uid, para)))) {
    throw new HttpsError('permission-denied', 'Você precisa ser professor dos dois grupos.');
  }
  if (!(await membro(de, uid))) throw new HttpsError('failed-precondition', 'O aluno não está no grupo de origem.');
  const b = db.batch();
  b.delete(db.doc(`groups/${de}/members/${uid}`));
  b.update(db.doc(`profiles/${uid}`), { groupIds: FieldValue.arrayRemove(de) });
  if (!(await membro(para, uid))) await colocarNoGrupo(para, uid, p, b);
  await b.commit();
  return { ok: true, grupo: gPara.data().name };
});

/* ---------- notificações ---------- */
async function tokensDe(uids) {
  const out = [];
  for (let i = 0; i < uids.length; i += 30) {
    const q = await db.collection('pushTokens').where('uid', 'in', uids.slice(i, i + 30)).get();
    q.forEach((d) => out.push(d.id));
  }
  return out;
}
async function enviar(uids, titulo, texto) {
  uids = [...new Set(uids)].filter(Boolean);
  let tokens;
  if (uids[0] === '*') tokens = (await db.collection('pushTokens').select().get()).docs.map((d) => d.id);
  else tokens = uids.length ? await tokensDe(uids) : [];
  titulo = String(titulo).slice(0, 120); texto = String(texto || '').slice(0, 240);
  if (EMULADOR) { // no emulador não existe FCM: só registra o que seria enviado
    await db.collection('_notificacoesEmulador').add({ uids, titulo, texto, tokens: tokens.length, ts: Date.now() });
    return tokens.length;
  }
  let enviados = 0;
  for (let i = 0; i < tokens.length; i += 500) {
    const lote = tokens.slice(i, i + 500);
    const r = await admin.messaging().sendEachForMulticast({
      tokens: lote,
      notification: { title: titulo, body: texto },
      webpush: { notification: { icon: APP_URL + 'icons/icone-192.png', badge: APP_URL + 'icons/icone-192.png' }, fcmOptions: { link: APP_URL } },
    });
    enviados += r.successCount;
    const b = db.batch();
    r.responses.forEach((x, j) => {
      const c = x.error && x.error.code;
      if (c === 'messaging/registration-token-not-registered' || c === 'messaging/invalid-registration-token' || c === 'messaging/invalid-argument') {
        b.delete(db.doc(`pushTokens/${lote[j]}`));
      }
    });
    await b.commit();
  }
  return enviados;
}
async function membrosDe(gid, papel) {
  const q = await db.collection(`groups/${gid}/members`).get();
  return q.docs.map((d) => d.data()).filter((m) => !papel || m.role === papel).map((m) => m.uid);
}
const REC = {
  advertencia: '⚠️ Nova advertência', nota: '📚 Nova nota escolar',
  resultado: '🏁 Resultado de treino registrado', comportamento: '🙂 Nova avaliação de comportamento',
};

// O app chama depois de gravar algo. A função confere que quem chamou é o autor,
// que é recente e que ainda não foi notificado, e só então avisa as pessoas certas.
exports.notificar = onCall(async (req) => {
  const a = exigirAtivo(req);
  const tipo = req.data.tipo, id = idValido(req.data.id, 'Item');
  const gid = req.data.groupId ? idValido(req.data.groupId, 'Grupo') : null;
  const caminhos = {
    aviso: gid && `groups/${gid}/avisos/${id}`, planilha: gid && `groups/${gid}/plans/${id}`,
    registro: gid && `groups/${gid}/records/${id}`, competicao: `events/${id}`, 'aviso-geral': `avisosGerais/${id}`,
  };
  const caminho = caminhos[tipo];
  if (!caminho) throw new HttpsError('invalid-argument', 'Tipo de notificação inválido.');
  const ref = db.doc(caminho);
  const doc = await db.runTransaction(async (t) => {
    const s = await t.get(ref);
    if (!s.exists) throw new HttpsError('not-found', 'Item não encontrado.');
    const d = s.data();
    const autor = d.authorId || d.coachId || d.addedBy;
    if (autor !== a.uid) throw new HttpsError('permission-denied', 'Só quem criou pode notificar.');
    if (d.notified) throw new HttpsError('already-exists', 'Já notificado.');
    const quando = d.ts || d.createdAt || 0;
    if (Math.abs(Date.now() - quando) > 15 * 60 * 1000) throw new HttpsError('failed-precondition', 'Item antigo demais para notificar.');
    t.update(ref, { notified: true });
    return d;
  });
  let uids = [], titulo = '', texto = '';
  if (tipo === 'aviso') {
    uids = (await membrosDe(gid)).filter((u) => u !== a.uid);
    titulo = '📢 ' + doc.title; texto = doc.text;
  } else if (tipo === 'planilha') {
    uids = doc.target === 'all' ? await membrosDe(gid, 'aluno') : [doc.target];
    titulo = '📋 Nova planilha de treino'; texto = doc.title;
  } else if (tipo === 'registro') {
    uids = [doc.studentId];
    titulo = REC[doc.type] || 'Nova anotação na sua ficha';
    texto = doc.type === 'advertencia' ? `Cumprir: ${doc.penalty}` : doc.type === 'nota' ? `${doc.subject}: ${doc.grade}` : (doc.result || doc.title || '');
  } else if (tipo === 'competicao') {
    const p = await perfil(a.uid);
    if (a.token.role === 'admin') uids = ['*'];
    else for (const g of p.groupIds || []) uids.push(...(await membrosDe(g)));
    uids = uids.filter((u) => u !== a.uid);
    const [y, m, d] = String(doc.startDate).split('-');
    titulo = '🏁 Nova competição no calendário'; texto = `${doc.name} — ${d}/${m}/${y}`;
  } else if (tipo === 'aviso-geral') {
    if (a.token.role !== 'admin') throw new HttpsError('permission-denied', 'Apenas o administrador.');
    uids = ['*']; titulo = '📢 ' + doc.title; texto = doc.text;
  }
  const enviados = await enviar(uids, titulo, texto);
  return { enviados };
});
