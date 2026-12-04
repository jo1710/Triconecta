// Testes das regras de segurança do Firestore (rodam no emulador).
// Uso: npm test
import { test, before, after, beforeEach, describe } from 'node:test';
import { readFileSync } from 'node:fs';
import { initializeTestEnvironment, assertSucceeds, assertFails } from '@firebase/rules-unit-testing';

const PROJECT = 'triconecta-teste';
let env;
const GID = 'grupo1', G2 = 'grupo2';
const now = () => Date.now();

// pessoas: [uid, papel do token]
const ADMIN = 'admin', PROF = 'prof', PROF2 = 'prof2', ALUNO = 'aluno', ALUNO2 = 'aluno2', INTRUSO = 'intruso', NOVO = 'novo';
const ROLES = { admin: 'admin', prof: 'professor', prof2: 'professor', aluno: 'aluno', aluno2: 'aluno', intruso: 'aluno', novo: 'aluno' };

// "novo" está com a senha temporária (mustChange)
const db = (uid, claims) => {
  if (!uid) return env.unauthenticatedContext().firestore();
  return env.authenticatedContext(uid, claims || { role: ROLES[uid], mustChange: uid === NOVO }).firestore();
};

async function seed() {
  await env.withSecurityRulesDisabled(async (ctx) => {
    const d = ctx.firestore();
    for (const [uid, role] of Object.entries(ROLES)) {
      await d.doc(`profiles/${uid}`).set({ name: uid, role, username: uid, mustChange: uid === NOVO, disabled: false, groupIds: [], createdAt: 1, createdBy: 'x' });
    }
    await d.doc(`groups/${GID}`).set({ name: 'Tri Kids', kind: 'Escolinha', city: 'Aracati', desc: '', ownerId: PROF, createdAt: 1 });
    await d.doc(`groups/${G2}`).set({ name: 'Outro', kind: 'Equipe', city: '', desc: '', ownerId: PROF2, createdAt: 1 });
    const m = (g, uid, role) => d.doc(`groups/${g}/members/${uid}`).set({ uid, name: uid, role, username: uid, joinedAt: 1 });
    await m(GID, PROF, 'professor'); await m(GID, ALUNO, 'aluno'); await m(GID, ALUNO2, 'aluno'); await m(GID, NOVO, 'aluno');
    await m(G2, PROF2, 'professor'); await m(G2, INTRUSO, 'aluno');
    await d.doc(`groups/${GID}/records/r1`).set({ type: 'advertencia', studentId: ALUNO, coachId: PROF, date: '2026-12-01', note: '', createdAt: 1, reason: 'Atraso', penalty: '1 km', status: 'pendente', doneAt: 0 });
    await d.doc(`groups/${GID}/records/r2`).set({ type: 'nota', studentId: ALUNO2, coachId: PROF, date: '2026-12-01', note: '', createdAt: 1, subject: 'Mat', kind: 'Prova', grade: 8 });
    await d.doc(`groups/${GID}/plans/pAll`).set({ coachId: PROF, title: 'Semana 1', weekStart: '2026-12-01', target: 'all', notes: '', rows: [{ day: 'Seg' }], createdAt: 1 });
    await d.doc(`groups/${GID}/plans/pAluno2`).set({ coachId: PROF, title: 'Individual', weekStart: '2026-12-01', target: ALUNO2, notes: '', rows: [{ day: 'Seg' }], createdAt: 1 });
    await d.doc(`groups/${GID}/posts/m1`).set({ authorId: ALUNO, topic: 'geral', text: 'oi', eventId: '', ts: 1 });
    await d.doc(`groups/${GID}/avisos/a1`).set({ authorId: PROF, title: 'Treino cancelado', text: 'Chuva', ts: 1 });
    await d.doc('avisosGerais/g1').set({ authorId: ADMIN, title: 'Bem-vindos', text: '', ts: 1 });
    await d.doc('events/e1').set({ name: 'Prova', addedBy: PROF });
    await d.doc('pushTokens/tokAluno').set({ uid: ALUNO, createdAt: 1, ua: '' });
  });
}

before(async () => {
  env = await initializeTestEnvironment({
    projectId: PROJECT,
    firestore: { rules: readFileSync(new URL('../firestore.rules', import.meta.url), 'utf8') },
  });
});
after(async () => { await env.cleanup(); });
beforeEach(async () => { await env.clearFirestore(); await seed(); });

const rec = (extra) => ({ studentId: ALUNO, coachId: PROF, date: '2026-12-02', note: '', createdAt: now(), ...extra });
const adv = (extra = {}) => rec({ type: 'advertencia', reason: 'Bagunça', penalty: '3 km', status: 'pendente', doneAt: 0, ...extra });
const post = (uid, extra = {}) => ({ authorId: uid, topic: 'geral', text: 'olá', eventId: '', ts: now(), ...extra });
const aviso = (uid, extra = {}) => ({ authorId: uid, title: 'Aviso', text: 'Texto', ts: now(), ...extra });

describe('sem login', () => {
  test('não lê nem grava nada', async () => {
    await assertFails(db(null).doc(`groups/${GID}`).get());
    await assertFails(db(null).doc('events/e1').get());
    await assertFails(db(null).doc('avisosGerais/g1').get());
    await assertFails(db(null).doc(`profiles/${ALUNO}`).get());
    await assertFails(db(null).collection('events').add({ name: 'x' }));
  });
});

describe('papel vem só do servidor', () => {
  test('ninguém cria, edita ou apaga perfil pelo app (nem o admin)', async () => {
    await assertFails(db('x', { role: 'aluno' }).doc('profiles/x').set({ name: 'x', role: 'professor' }));
    await assertFails(db(ALUNO).doc(`profiles/${ALUNO}`).update({ role: 'professor' }));
    await assertFails(db(ALUNO).doc(`profiles/${ALUNO}`).update({ name: 'Outro' }));
    await assertFails(db(ADMIN).doc(`profiles/${ALUNO}`).update({ role: 'professor' }));
    await assertFails(db(ALUNO).doc(`profiles/${ALUNO}`).delete());
  });
  test('cada um lê o próprio perfil; só o admin lê os dos outros', async () => {
    await assertSucceeds(db(ALUNO).doc(`profiles/${ALUNO}`).get());
    await assertFails(db(ALUNO).doc(`profiles/${PROF}`).get());
    await assertFails(db(PROF).doc(`profiles/${ALUNO}`).get());
    await assertSucceeds(db(ADMIN).doc(`profiles/${ALUNO}`).get());
    await assertSucceeds(db(ADMIN).collection('profiles').where('role', '==', 'professor').get());
    await assertFails(db(PROF).collection('profiles').get());
  });
  test('token sem papel ou com papel inventado não acessa nada', async () => {
    await assertFails(db(ALUNO, {}).doc(`groups/${GID}`).get());
    await assertFails(db(ALUNO, { role: 'superuser' }).doc(`groups/${GID}`).get());
  });
  test('aluno com token de professor forjado? o papel no grupo também é conferido', async () => {
    // mesmo que alguém tivesse um token "professor", não é professor deste grupo
    await assertFails(db(INTRUSO, { role: 'professor' }).collection(`groups/${GID}/records`).get());
    await assertFails(db(ALUNO, { role: 'professor' }).collection(`groups/${GID}/records`).add(adv({ coachId: ALUNO })));
  });
});

describe('senha temporária (mustChange)', () => {
  test('só lê o próprio perfil; nada mais', async () => {
    await assertSucceeds(db(NOVO).doc(`profiles/${NOVO}`).get());
    await assertFails(db(NOVO).doc(`groups/${GID}`).get());
    await assertFails(db(NOVO).collection(`groups/${GID}/posts`).get());
    await assertFails(db(NOVO).collection(`groups/${GID}/posts`).add(post(NOVO)));
    await assertFails(db(NOVO).collection('events').get());
    await assertFails(db(NOVO).doc('pushTokens/tokNovo').set({ uid: NOVO, createdAt: 1, ua: '' }));
  });
});

describe('grupos e participantes (só o servidor cria)', () => {
  test('ninguém cria grupo ou coloca participante pelo app', async () => {
    await assertFails(db(PROF).doc('groups/novo').set({ name: 'G', kind: 'Equipe', city: '', desc: '', ownerId: PROF, createdAt: 1 }));
    await assertFails(db(PROF).doc(`groups/${GID}/members/${INTRUSO}`).set({ uid: INTRUSO, name: 'x', role: 'aluno', username: 'x', joinedAt: 1 }));
    await assertFails(db(INTRUSO).doc(`groups/${GID}/members/${INTRUSO}`).set({ uid: INTRUSO, name: 'x', role: 'aluno', username: 'x', joinedAt: 1 }));
    await assertFails(db(ALUNO).doc(`groups/${GID}/members/${ALUNO}`).update({ role: 'professor' }));
    await assertFails(db(PROF).doc(`groups/${GID}/members/${ALUNO}`).delete());
  });
  test('membro lê o grupo; quem é de fora não', async () => {
    await assertSucceeds(db(ALUNO).doc(`groups/${GID}`).get());
    await assertSucceeds(db(ALUNO).collection(`groups/${GID}/members`).get());
    await assertFails(db(INTRUSO).doc(`groups/${GID}`).get());
    await assertFails(db(INTRUSO).collection(`groups/${GID}/members`).get());
    await assertFails(db(PROF2).collection(`groups/${GID}/posts`).get());
    await assertFails(db(ALUNO).collection('groups').get());
  });
  test('admin vê os grupos e participantes', async () => {
    await assertSucceeds(db(ADMIN).collection('groups').get());
    await assertSucceeds(db(ADMIN).collection(`groups/${GID}/members`).get());
  });
  test('admin lê as fichas, mas não o chat dos grupos', async () => {
    await assertSucceeds(db(ADMIN).collection(`groups/${GID}/records`).get());
    await assertFails(db(ADMIN).collection(`groups/${GID}/records`).add(adv({ coachId: ADMIN })));
    await assertFails(db(ADMIN).collection(`groups/${GID}/posts`).get());
  });
  test('só o dono edita o nome do grupo', async () => {
    await assertSucceeds(db(PROF).doc(`groups/${GID}`).update({ name: 'Tri Kids 2' }));
    await assertFails(db(PROF).doc(`groups/${GID}`).update({ ownerId: PROF2 }));
    await assertFails(db(ALUNO).doc(`groups/${GID}`).update({ name: 'hack' }));
    await assertSucceeds(db(ADMIN).doc(`groups/${GID}`).update({ name: 'Editado pelo admin', city: 'Fortaleza' }));
    await assertFails(db(ADMIN).doc(`groups/${GID}`).update({ ownerId: PROF2 }));
    await assertFails(db(PROF2).doc(`groups/${GID}`).update({ name: 'hack' }));
  });
});

describe('ficha do aluno', () => {
  const R = `groups/${GID}/records`;
  test('aluno lê só a própria ficha', async () => {
    await assertSucceeds(db(ALUNO).doc(`${R}/r1`).get());
    await assertFails(db(ALUNO).doc(`${R}/r2`).get());
    await assertSucceeds(db(ALUNO).collection(R).where('studentId', '==', ALUNO).get());
    await assertFails(db(ALUNO).collection(R).get());
  });
  test('professor do grupo lê e registra; professor de outro grupo não', async () => {
    await assertSucceeds(db(PROF).collection(R).get());
    await assertSucceeds(db(PROF).collection(R).add(adv()));
    await assertSucceeds(db(PROF).collection(R).add(rec({ type: 'nota', subject: 'Port', kind: 'Prova', grade: 9.5 })));
    await assertFails(db(PROF2).collection(R).get());
    await assertFails(db(PROF2).collection(R).add(adv({ coachId: PROF2 })));
  });
  test('aluno não cria, não apaga e não cumpre advertência', async () => {
    await assertFails(db(ALUNO).collection(R).add(adv({ coachId: ALUNO })));
    await assertFails(db(ALUNO).doc(`${R}/r1`).delete());
    await assertFails(db(ALUNO).doc(`${R}/r1`).update({ status: 'cumprida', doneAt: now() }));
  });
  test('professor marca cumprida, mas não altera o resto', async () => {
    await assertSucceeds(db(PROF).doc(`${R}/r1`).update({ status: 'cumprida', doneAt: now() }));
    await assertFails(db(PROF).doc(`${R}/r1`).update({ reason: 'outro' }));
    await assertFails(db(PROF).doc(`${R}/r2`).update({ grade: 10 }));
    await assertFails(db(PROF).doc(`${R}/r1`).update({ notified: true }));
  });
  test('registro inválido é recusado', async () => {
    const d = db(PROF);
    await assertFails(d.collection(R).add(rec({ type: 'nota', subject: 'Mat', kind: 'Prova', grade: 11 })));
    await assertFails(d.collection(R).add(adv({ status: 'cumprida' })));
    await assertFails(d.collection(R).add(adv({ studentId: INTRUSO })));
    await assertFails(d.collection(R).add(adv({ studentId: PROF })));
    await assertFails(d.collection(R).add(adv({ notified: true })));
    await assertFails(d.collection(R).add(rec({ type: 'outro' })));
  });
});

describe('planilhas', () => {
  const P = `groups/${GID}/plans`;
  const plan = (extra = {}) => ({ coachId: PROF, title: 'Semana 2', weekStart: '2026-12-07', target: 'all', notes: '', rows: [{ day: 'Seg' }], createdAt: 5, ...extra });
  test('aluno vê as do grupo e as dele', async () => {
    await assertSucceeds(db(ALUNO).doc(`${P}/pAll`).get());
    await assertFails(db(ALUNO).doc(`${P}/pAluno2`).get());
    await assertSucceeds(db(ALUNO2).doc(`${P}/pAluno2`).get());
    await assertSucceeds(db(ALUNO).collection(P).where('target', '==', 'all').get());
    await assertFails(db(ALUNO).collection(P).get());
  });
  test('professor cria e edita; aluno não; não marca notified', async () => {
    await assertSucceeds(db(PROF).doc(`${P}/n1`).set(plan()));
    await assertSucceeds(db(PROF).doc(`${P}/n1`).set(plan({ title: 'Editada' })));
    await assertFails(db(PROF).doc(`${P}/n1`).set(plan({ createdAt: 6 })));
    await assertFails(db(PROF).doc(`${P}/n2`).set(plan({ notified: true })));
    await assertFails(db(ALUNO).doc(`${P}/n3`).set(plan({ coachId: ALUNO })));
    await assertFails(db(PROF).doc(`${P}/n4`).set(plan({ target: INTRUSO })));
  });
});

describe('avisos', () => {
  const A = `groups/${GID}/avisos`;
  test('professor do grupo publica; membros leem', async () => {
    await assertSucceeds(db(PROF).collection(A).add(aviso(PROF)));
    await assertSucceeds(db(ALUNO).collection(A).orderBy('ts', 'desc').limit(50).get());
  });
  test('aluno e professor de fora não publicam; de fora não lê', async () => {
    await assertFails(db(ALUNO).collection(A).add(aviso(ALUNO)));
    await assertFails(db(PROF2).collection(A).add(aviso(PROF2)));
    await assertFails(db(INTRUSO).collection(A).get());
  });
  test('aviso inválido ou editado é recusado', async () => {
    await assertFails(db(PROF).collection(A).add(aviso(PROF, { title: '' })));
    await assertFails(db(PROF).collection(A).add(aviso(PROF, { notified: true })));
    await assertFails(db(PROF).collection(A).add(aviso(ALUNO)));
    await assertFails(db(PROF).doc(`${A}/a1`).update({ text: 'editado' }));
  });
  test('admin lê, publica e apaga avisos de qualquer grupo', async () => {
    await assertSucceeds(db(ADMIN).collection(A).get());
    await assertSucceeds(db(ADMIN).collection(A).add(aviso(ADMIN)));
    await assertFails(db(ADMIN).collection(A).add(aviso(PROF)));
    await assertSucceeds(db(ADMIN).doc(`${A}/a1`).delete());
    await assertFails(db(PROF2).doc(`${A}/a1`).delete());
  });
  test('aviso geral: só o admin publica; todos leem', async () => {
    await assertSucceeds(db(ADMIN).collection('avisosGerais').add(aviso(ADMIN)));
    await assertFails(db(PROF).collection('avisosGerais').add(aviso(PROF)));
    await assertSucceeds(db(ALUNO).collection('avisosGerais').get());
    await assertSucceeds(db(INTRUSO).doc('avisosGerais/g1').get());
  });
});

describe('chat', () => {
  const M = `groups/${GID}/posts`;
  test('membro envia; de fora e em nome de outro não', async () => {
    await assertSucceeds(db(ALUNO).collection(M).add(post(ALUNO)));
    await assertFails(db(ALUNO).collection(M).add(post(PROF)));
    await assertFails(db(INTRUSO).collection(M).add(post(INTRUSO)));
    await assertFails(db(ALUNO).collection(M).add(post(ALUNO, { ts: now() + 86400000 })));
  });
  test('autor e dono apagam; outro aluno não', async () => {
    await assertFails(db(ALUNO2).doc(`${M}/m1`).delete());
    await assertSucceeds(db(PROF).doc(`${M}/m1`).delete());
  });
});

describe('competições', () => {
  const ev = (uid, extra = {}) => ({ name: 'Duathlon', sport: 'Duathlon', distance: '', startDate: '2027-03-01', endDate: '', city: 'Fortaleza', state: 'CE', organizer: '', base: true, country: 'Brasil', scope: 'Brasil', url: 'https://exemplo.com', note: '', addedBy: uid, createdAt: now(), ...extra });
  test('logados leem; professor e admin cadastram; aluno não', async () => {
    await assertSucceeds(db(INTRUSO).collection('events').get());
    await assertSucceeds(db(PROF).collection('events').add(ev(PROF)));
    await assertSucceeds(db(ADMIN).collection('events').add(ev(ADMIN)));
    await assertFails(db(ALUNO).collection('events').add(ev(ALUNO)));
  });
  test('link perigoso é recusado', async () => {
    await assertFails(db(PROF).collection('events').add(ev(PROF, { url: 'javascript:alert(1)' })));
  });
  test('quem cadastrou e o admin apagam; outro professor não', async () => {
    await assertFails(db(PROF2).doc('events/e1').delete());
    await assertSucceeds(db(ADMIN).doc('events/e1').delete());
  });
});

describe('notificações (pushTokens)', () => {
  test('cada um registra o próprio aparelho', async () => {
    await assertSucceeds(db(ALUNO2).doc('pushTokens/tokA2').set({ uid: ALUNO2, createdAt: 1, ua: 'x' }));
    await assertFails(db(ALUNO2).doc('pushTokens/tokX').set({ uid: ALUNO, createdAt: 1, ua: 'x' }));
  });
  test('ninguém lê, sequestra ou apaga o aparelho de outro', async () => {
    await assertFails(db(ALUNO2).doc('pushTokens/tokAluno').get());
    await assertFails(db(ALUNO2).collection('pushTokens').get());
    await assertFails(db(ALUNO2).doc('pushTokens/tokAluno').set({ uid: ALUNO2, createdAt: 1, ua: '' }));
    await assertFails(db(ALUNO2).doc('pushTokens/tokAluno').delete());
    await assertSucceeds(db(ALUNO).doc('pushTokens/tokAluno').delete());
  });
});

describe('o resto', () => {
  test('coleções desconhecidas e as antigas de convite estão fechadas', async () => {
    await assertFails(db(ADMIN).doc('admin/config').set({ x: 1 }));
    await assertFails(db(PROF).doc('groupCodes/ABCDEF').set({ groupId: GID, role: 'aluno' }));
    await assertFails(db(ADMIN).collection('_notificacoesEmulador').get());
  });
});

describe('provas removidas do calendário embutido', () => {
  test('admin e professores removem e restauram; aluno não; todos leem', async () => {
    await assertSucceeds(db(ADMIN).doc('eventosOcultos/m-prova-2027').set({ by: ADMIN, ts: Date.now() }));
    await assertSucceeds(db(ALUNO).collection('eventosOcultos').get());
    await assertSucceeds(db(PROF).doc('eventosOcultos/m-outra').set({ by: PROF, ts: Date.now() }));
    await assertSucceeds(db(PROF2).doc('eventosOcultos/m-outra').delete());
    await assertFails(db(ALUNO).doc('eventosOcultos/m-x').set({ by: ALUNO, ts: Date.now() }));
    await assertFails(db(ALUNO).doc('eventosOcultos/m-prova-2027').delete());
    await assertFails(db(ADMIN).doc('eventosOcultos/m-x').set({ by: PROF, ts: Date.now() }));
    await assertFails(db(null).collection('eventosOcultos').get());
    await assertSucceeds(db(ADMIN).doc('eventosOcultos/m-prova-2027').delete());
  });
  test('professor apaga a prova que cadastrou, não a de outro', async () => {
    await assertSucceeds(db(PROF).doc('events/e1').delete());
  });
});

describe('professor principal', () => {
  const MASTER = { role: 'professor', mustChange: false, principal: true };
  test('vê todos os grupos, participantes, perfis e fichas', async () => {
    await assertSucceeds(db(PROF2, MASTER).doc(`groups/${GID}`).get());
    await assertSucceeds(db(PROF2, MASTER).collection(`groups/${GID}/members`).get());
    await assertSucceeds(db(PROF2, MASTER).collection('profiles').get());
    await assertSucceeds(db(PROF2, MASTER).collection(`groups/${GID}/records`).get());
    await assertSucceeds(db(PROF2, MASTER).collection(`groups/${GID}/plans`).get());
    await assertSucceeds(db(PROF2, MASTER).collection(`groups/${GID}/avisos`).get());
  });
  test('age como professor em qualquer grupo', async () => {
    await assertSucceeds(db(PROF2, MASTER).collection(`groups/${GID}/avisos`).add(aviso(PROF2)));
    await assertSucceeds(db(PROF2, MASTER).collection(`groups/${GID}/records`).add(adv({ coachId: PROF2 })));
    await assertSucceeds(db(PROF2, MASTER).doc(`groups/${GID}`).update({ name: 'Renomeado' }));
    await assertFails(db(PROF2, MASTER).doc(`groups/${GID}`).update({ ownerId: PROF2 }));
  });
  test('sem a marca de principal, o mesmo professor não vê', async () => {
    await assertFails(db(PROF2).doc(`groups/${GID}`).get());
    await assertFails(db(PROF2).collection('profiles').get());
  });
  test('aluno não vira principal pelo token', async () => {
    await assertFails(db(ALUNO, { role: 'aluno', mustChange: false, principal: true }).doc(`groups/${G2}`).get());
  });
  test('principal não escreve perfis nem participantes', async () => {
    await assertFails(db(PROF2, MASTER).doc(`profiles/${ALUNO}`).update({ role: 'professor' }));
    await assertFails(db(PROF2, MASTER).doc(`groups/${GID}/members/${PROF2}`).set({ uid: PROF2, role: 'professor' }));
  });
});
