// Testes das regras de segurança do Firestore (rodam no emulador).
// Uso: npm test
import { test, before, after, beforeEach, describe } from 'node:test';
import { readFileSync } from 'node:fs';
import {
  initializeTestEnvironment, assertSucceeds, assertFails,
} from '@firebase/rules-unit-testing';
import firebase from 'firebase/compat/app';
import 'firebase/compat/firestore';

const PROJECT = 'triconecta-teste';
let env;

const GID = 'grupo1';
const CODE = 'ALUNO2';
const COACH_CODE = 'PROF22';
const now = () => Date.now();

// pessoas
const PROF = 'prof';          // dono do grupo
const PROF2 = 'prof2';        // professor que entra com o código de professor
const ALUNO = 'aluno';        // aluno do grupo
const ALUNO2 = 'aluno2';      // outro aluno do grupo
const INTRUSO = 'intruso';    // aluno de fora do grupo
const FALSO = 'falso';        // aluno que criou conta de professor

const db = (uid) => (uid ? env.authenticatedContext(uid) : env.unauthenticatedContext()).firestore();

async function seed() {
  await env.withSecurityRulesDisabled(async (ctx) => {
    const d = ctx.firestore();
    const p = (uid, name, role, groupIds = []) => d.doc(`profiles/${uid}`).set({ name, role, groupIds, createdAt: 1 });
    await p(PROF, 'Prof Ana', 'professor', [GID]);
    await p(PROF2, 'Prof Beto', 'professor');
    await p(ALUNO, 'Aluno Caio', 'aluno', [GID]);
    await p(ALUNO2, 'Aluna Duda', 'aluno', [GID]);
    await p(INTRUSO, 'Intruso', 'aluno');
    await p(FALSO, 'Falso Prof', 'professor');
    await d.doc(`groups/${GID}`).set({ name: 'Tri Kids', kind: 'Escolinha', city: 'Aracati', desc: '', ownerId: PROF, code: CODE, createdAt: 1 });
    await d.doc(`groupCodes/${CODE}`).set({ groupId: GID, role: 'aluno' });
    await d.doc(`groupCodes/${COACH_CODE}`).set({ groupId: GID, role: 'professor' });
    await d.doc(`groupSecrets/${GID}`).set({ coachCode: COACH_CODE });
    const m = (uid, name, role) => d.doc(`groups/${GID}/members/${uid}`).set({ uid, name, role, code: '', joinedAt: 1 });
    await m(PROF, 'Prof Ana', 'professor');
    await m(ALUNO, 'Aluno Caio', 'aluno');
    await m(ALUNO2, 'Aluna Duda', 'aluno');
    await d.doc(`groups/${GID}/records/r1`).set({ type: 'advertencia', studentId: ALUNO, coachId: PROF, date: '2026-12-01', note: '', createdAt: 1, reason: 'Atraso', penalty: '1 km', status: 'pendente', doneAt: 0 });
    await d.doc(`groups/${GID}/records/r2`).set({ type: 'nota', studentId: ALUNO2, coachId: PROF, date: '2026-12-01', note: '', createdAt: 1, subject: 'Mat', kind: 'Prova', grade: 8 });
    await d.doc(`groups/${GID}/plans/pAll`).set({ coachId: PROF, title: 'Semana 1', weekStart: '2026-12-01', target: 'all', notes: '', rows: [{ day: 'Seg' }], createdAt: 1 });
    await d.doc(`groups/${GID}/plans/pAluno2`).set({ coachId: PROF, title: 'Individual Duda', weekStart: '2026-12-01', target: ALUNO2, notes: '', rows: [{ day: 'Seg' }], createdAt: 1 });
    await d.doc(`groups/${GID}/posts/m1`).set({ authorId: ALUNO, topic: 'geral', text: 'oi', eventId: '', ts: 1 });
    await d.doc('events/e1').set({ name: 'Prova', addedBy: PROF });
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

describe('sem login', () => {
  test('não lê nada', async () => {
    await assertFails(db(null).doc(`groups/${GID}`).get());
    await assertFails(db(null).doc('events/e1').get());
    await assertFails(db(null).doc(`groupCodes/${CODE}`).get());
    await assertFails(db(null).doc(`profiles/${ALUNO}`).get());
  });
  test('não escreve nada', async () => {
    await assertFails(db(null).doc('profiles/x').set({ name: 'x', role: 'aluno', groupIds: [], createdAt: 1 }));
    await assertFails(db(null).collection('events').add({ name: 'x' }));
  });
});

describe('perfis', () => {
  test('cada um lê só o próprio perfil', async () => {
    await assertSucceeds(db(ALUNO).doc(`profiles/${ALUNO}`).get());
    await assertFails(db(ALUNO).doc(`profiles/${PROF}`).get());
    await assertFails(db(PROF).doc(`profiles/${ALUNO}`).get());
    await assertFails(db(ALUNO).collection('profiles').get());
  });
  test('cria o próprio perfil válido', async () => {
    await assertSucceeds(db('novo').doc('profiles/novo').set({ name: 'Novo', role: 'aluno', groupIds: [], createdAt: 1 }));
  });
  test('não cria perfil de outra pessoa', async () => {
    await assertFails(db('novo').doc('profiles/outro').set({ name: 'X', role: 'aluno', groupIds: [], createdAt: 1 }));
  });
  test('não cria perfil com papel inventado, campos extras ou grupos', async () => {
    await assertFails(db('novo').doc('profiles/novo').set({ name: 'X', role: 'admin', groupIds: [], createdAt: 1 }));
    await assertFails(db('novo').doc('profiles/novo').set({ name: 'X', role: 'aluno', groupIds: [], createdAt: 1, admin: true }));
    await assertFails(db('novo').doc('profiles/novo').set({ name: 'X', role: 'aluno', groupIds: [GID], createdAt: 1 }));
    await assertFails(db('novo').doc('profiles/novo').set({ name: '', role: 'aluno', groupIds: [], createdAt: 1 }));
    await assertFails(db('novo').doc('profiles/novo').set({ name: 'x'.repeat(61), role: 'aluno', groupIds: [], createdAt: 1 }));
  });
  test('aluno não vira professor', async () => {
    await assertFails(db(ALUNO).doc(`profiles/${ALUNO}`).update({ role: 'professor' }));
  });
  test('muda o próprio nome', async () => {
    await assertSucceeds(db(ALUNO).doc(`profiles/${ALUNO}`).update({ name: 'Caio S.' }));
  });
});

describe('códigos e grupos', () => {
  test('busca um código conhecido, mas não lista os códigos', async () => {
    await assertSucceeds(db(INTRUSO).doc(`groupCodes/${CODE}`).get());
    await assertFails(db(INTRUSO).collection('groupCodes').get());
  });
  test('só o dono lê o código de professores', async () => {
    await assertSucceeds(db(PROF).doc(`groupSecrets/${GID}`).get());
    await assertFails(db(ALUNO).doc(`groupSecrets/${GID}`).get());
    await assertFails(db(INTRUSO).doc(`groupSecrets/${GID}`).get());
  });
  test('quem não é do grupo não lê o grupo, os participantes nem o chat', async () => {
    await assertFails(db(INTRUSO).doc(`groups/${GID}`).get());
    await assertFails(db(INTRUSO).collection(`groups/${GID}/members`).get());
    await assertFails(db(INTRUSO).collection(`groups/${GID}/posts`).get());
    await assertFails(db(INTRUSO).collection(`groups/${GID}/plans`).get());
    await assertFails(db(INTRUSO).collection(`groups/${GID}/records`).get());
    await assertFails(db(INTRUSO).collection('groups').get());
  });
  test('membro lê o grupo, os participantes e o chat', async () => {
    await assertSucceeds(db(ALUNO).doc(`groups/${GID}`).get());
    await assertSucceeds(db(ALUNO).collection(`groups/${GID}/members`).get());
    await assertSucceeds(db(ALUNO).collection(`groups/${GID}/posts`).orderBy('ts', 'desc').limit(300).get());
  });

  async function criarGrupo(uid, gid, code, coachCode, extra = {}) {
    const d = db(uid), b = d.batch();
    b.set(d.doc(`groups/${gid}`), { name: 'G', kind: 'Equipe', city: '', desc: '', ownerId: uid, code, createdAt: now(), ...extra });
    b.set(d.doc(`groupCodes/${code}`), { groupId: gid, role: 'aluno' });
    b.set(d.doc(`groupCodes/${coachCode}`), { groupId: gid, role: 'professor' });
    b.set(d.doc(`groupSecrets/${gid}`), { coachCode });
    b.set(d.doc(`groups/${gid}/members/${uid}`), { uid, name: 'P', role: 'professor', code: '', joinedAt: now() });
    return b.commit();
  }
  test('professor cria grupo com códigos', async () => {
    await assertSucceeds(criarGrupo(PROF2, 'g2', 'NOVO11', 'NOVO22'));
  });
  test('aluno não cria grupo', async () => {
    await assertFails(criarGrupo(ALUNO, 'g3', 'NOVO33', 'NOVO44'));
  });
  test('não cria grupo em nome de outra pessoa', async () => {
    await assertFails(criarGrupo(PROF2, 'g4', 'NOVO55', 'NOVO66', { ownerId: PROF }));
  });
  test('não sequestra um código que já existe', async () => {
    await assertFails(criarGrupo(PROF2, 'g5', CODE, 'NOVO77'));
    await assertFails(db(PROF2).doc(`groupCodes/${CODE}`).set({ groupId: 'g5', role: 'aluno' }));
  });
  test('não cria código para grupo de outra pessoa', async () => {
    await assertFails(db(PROF2).doc('groupCodes/ROUBO1').set({ groupId: GID, role: 'professor' }));
  });
  test('só o dono edita o grupo, e não troca o dono', async () => {
    await assertSucceeds(db(PROF).doc(`groups/${GID}`).update({ name: 'Tri Kids 2' }));
    await assertFails(db(PROF).doc(`groups/${GID}`).update({ ownerId: PROF2 }));
    await assertFails(db(ALUNO).doc(`groups/${GID}`).update({ name: 'hack' }));
  });
});

describe('entrar no grupo', () => {
  const join = (uid, role, code, name = 'Fulano') =>
    db(uid).doc(`groups/${GID}/members/${uid}`).set({ uid, name, role, code, joinedAt: now() });

  test('aluno entra com o código de alunos', async () => {
    await assertSucceeds(join(INTRUSO, 'aluno', CODE));
  });
  test('sem código ou com código errado não entra', async () => {
    await assertFails(join(INTRUSO, 'aluno', ''));
    await assertFails(join(INTRUSO, 'aluno', 'ERRADO'));
  });
  test('conta de professor NÃO entra com o código de alunos', async () => {
    await assertFails(join(FALSO, 'professor', CODE));
  });
  test('ninguém mente o papel (perfil aluno se dizendo professor)', async () => {
    await assertFails(join(INTRUSO, 'professor', COACH_CODE));
  });
  test('professor entra com o código de professores', async () => {
    await assertSucceeds(join(PROF2, 'professor', COACH_CODE));
  });
  test('não coloca outra pessoa no grupo', async () => {
    await assertFails(db(ALUNO).doc(`groups/${GID}/members/${INTRUSO}`).set({ uid: INTRUSO, name: 'x', role: 'aluno', code: CODE, joinedAt: now() }));
  });
  test('não troca o próprio papel depois de entrar', async () => {
    await assertFails(db(ALUNO).doc(`groups/${GID}/members/${ALUNO}`).update({ role: 'professor' }));
    await assertSucceeds(db(ALUNO).doc(`groups/${GID}/members/${ALUNO}`).update({ name: 'Caio' }));
  });
  test('sai do grupo; o dono remove alguém; aluno não remove ninguém', async () => {
    await assertFails(db(ALUNO).doc(`groups/${GID}/members/${ALUNO2}`).delete());
    await assertSucceeds(db(ALUNO).doc(`groups/${GID}/members/${ALUNO}`).delete());
    await assertSucceeds(db(PROF).doc(`groups/${GID}/members/${ALUNO2}`).delete());
  });
});

describe('ficha do aluno (records)', () => {
  const R = `groups/${GID}/records`;
  test('aluno lê só os próprios registros', async () => {
    await assertSucceeds(db(ALUNO).doc(`${R}/r1`).get());
    await assertFails(db(ALUNO).doc(`${R}/r2`).get());
    await assertSucceeds(db(ALUNO).collection(R).where('studentId', '==', ALUNO).get());
    await assertFails(db(ALUNO).collection(R).get());
  });
  test('professor do grupo lê todos', async () => {
    await assertSucceeds(db(PROF).collection(R).get());
  });
  test('professor de fora não lê', async () => {
    await assertFails(db(PROF2).collection(R).get());
    await assertFails(db(FALSO).doc(`${R}/r1`).get());
  });
  test('professor registra advertência, resultado, comportamento e nota', async () => {
    const d = db(PROF);
    await assertSucceeds(d.collection(R).add(adv()));
    await assertSucceeds(d.collection(R).add(rec({ type: 'resultado', title: 'Tiro', mod: 'Corrida', result: '5 km em 25:00' })));
    await assertSucceeds(d.collection(R).add(rec({ type: 'comportamento', level: 'bom', context: 'Treino' })));
    await assertSucceeds(d.collection(R).add(rec({ type: 'nota', subject: 'Português', kind: 'Prova', grade: 9.5 })));
  });
  test('aluno não cria registro (nem para si, nem para outro)', async () => {
    await assertFails(db(ALUNO).collection(R).add(adv({ coachId: ALUNO })));
    await assertFails(db(ALUNO).collection(R).add(rec({ type: 'nota', subject: 'Mat', kind: 'Prova', grade: 10, coachId: ALUNO })));
  });
  test('aluno não apaga nem cumpre a própria advertência', async () => {
    await assertFails(db(ALUNO).doc(`${R}/r1`).delete());
    await assertFails(db(ALUNO).doc(`${R}/r1`).update({ status: 'cumprida', doneAt: now() }));
  });
  test('professor marca cumprida, mas não altera o motivo', async () => {
    await assertSucceeds(db(PROF).doc(`${R}/r1`).update({ status: 'cumprida', doneAt: now() }));
    await assertFails(db(PROF).doc(`${R}/r1`).update({ reason: 'outro' }));
    await assertFails(db(PROF).doc(`${R}/r2`).update({ grade: 10 }));
  });
  test('registro inválido é recusado', async () => {
    const d = db(PROF);
    await assertFails(d.collection(R).add(rec({ type: 'nota', subject: 'Mat', kind: 'Prova', grade: 11 })));
    await assertFails(d.collection(R).add(adv({ status: 'cumprida' })));
    await assertFails(d.collection(R).add(adv({ coachId: PROF2 })));
    await assertFails(d.collection(R).add(adv({ studentId: INTRUSO })));
    await assertFails(d.collection(R).add(adv({ studentId: PROF })));
    await assertFails(d.collection(R).add(adv({ extra: 'x' })));
    await assertFails(d.collection(R).add(rec({ type: 'outro' })));
    await assertFails(d.collection(R).add(adv({ date: 'ontem' })));
  });
  test('professor de outro grupo não registra', async () => {
    await assertFails(db(PROF2).collection(R).add(adv({ coachId: PROF2 })));
  });
});

describe('planilhas', () => {
  const P = `groups/${GID}/plans`;
  const plan = (extra = {}) => ({ coachId: PROF, title: 'Semana 2', weekStart: '2026-12-07', target: 'all', notes: '', rows: [{ day: 'Seg', mod: 'Corrida' }], createdAt: now(), ...extra });
  test('aluno vê as do grupo e as dele, não as individuais de outro', async () => {
    await assertSucceeds(db(ALUNO).doc(`${P}/pAll`).get());
    await assertFails(db(ALUNO).doc(`${P}/pAluno2`).get());
    await assertSucceeds(db(ALUNO2).doc(`${P}/pAluno2`).get());
    await assertSucceeds(db(ALUNO).collection(P).where('target', '==', 'all').get());
    await assertSucceeds(db(ALUNO).collection(P).where('target', '==', ALUNO).get());
    await assertFails(db(ALUNO).collection(P).get());
  });
  test('professor cria e edita a própria; aluno não cria', async () => {
    await assertSucceeds(db(PROF).doc(`${P}/n1`).set(plan({ createdAt: 5 })));
    await assertSucceeds(db(PROF).doc(`${P}/n1`).set(plan({ title: 'Editada', createdAt: 5 })));
    await assertFails(db(PROF).doc(`${P}/n1`).set(plan({ title: 'Editada', createdAt: 6 })));
    await assertFails(db(ALUNO).doc(`${P}/n2`).set(plan({ coachId: ALUNO })));
  });
  test('planilha para quem não é aluno do grupo é recusada', async () => {
    await assertFails(db(PROF).doc(`${P}/n3`).set(plan({ target: INTRUSO })));
    await assertSucceeds(db(PROF).doc(`${P}/n4`).set(plan({ target: ALUNO })));
  });
  test('professor que entrou não edita/apaga a planilha de outro professor', async () => {
    await env.withSecurityRulesDisabled(async (c) => c.firestore().doc(`groups/${GID}/members/${PROF2}`).set({ uid: PROF2, name: 'B', role: 'professor', code: COACH_CODE, joinedAt: 1 }));
    await assertFails(db(PROF2).doc(`${P}/pAll`).delete());
    await assertFails(db(PROF2).doc(`${P}/pAll`).set(plan({ coachId: PROF2, createdAt: 1 })));
  });
});

describe('chat', () => {
  const M = `groups/${GID}/posts`;
  test('membro envia mensagem', async () => {
    await assertSucceeds(db(ALUNO).collection(M).add(post(ALUNO)));
  });
  test('não envia em nome de outro, nem sem ser membro', async () => {
    await assertFails(db(ALUNO).collection(M).add(post(PROF)));
    await assertFails(db(INTRUSO).collection(M).add(post(INTRUSO)));
  });
  test('mensagem inválida é recusada', async () => {
    await assertFails(db(ALUNO).collection(M).add(post(ALUNO, { text: 'x'.repeat(1001) })));
    await assertFails(db(ALUNO).collection(M).add(post(ALUNO, { text: '', eventId: '' })));
    await assertFails(db(ALUNO).collection(M).add(post(ALUNO, { topic: 'secreto' })));
    await assertFails(db(ALUNO).collection(M).add(post(ALUNO, { ts: now() + 86400000 })));
    await assertFails(db(ALUNO).collection(M).add(post(ALUNO, { admin: true })));
  });
  test('mensagem não pode ser editada', async () => {
    await assertFails(db(ALUNO).doc(`${M}/m1`).update({ text: 'editado' }));
  });
  test('autor e dono do grupo apagam; outro aluno não', async () => {
    await assertFails(db(ALUNO2).doc(`${M}/m1`).delete());
    await assertSucceeds(db(PROF).doc(`${M}/m1`).delete());
  });
});

describe('competições', () => {
  const ev = (uid, extra = {}) => ({ name: 'Duathlon', sport: 'Duathlon', distance: '', startDate: '2027-03-01', endDate: '', city: 'Fortaleza', state: 'CE', organizer: '', base: true, country: 'Brasil', scope: 'Brasil', url: 'https://exemplo.com', note: '', addedBy: uid, createdAt: now(), ...extra });
  test('qualquer pessoa logada lê', async () => {
    await assertSucceeds(db(INTRUSO).collection('events').get());
  });
  test('professor cadastra; aluno não', async () => {
    await assertSucceeds(db(PROF).collection('events').add(ev(PROF)));
    await assertFails(db(ALUNO).collection('events').add(ev(ALUNO)));
  });
  test('link perigoso é recusado', async () => {
    await assertFails(db(PROF).collection('events').add(ev(PROF, { url: 'javascript:alert(1)' })));
    await assertFails(db(PROF).collection('events').add(ev(PROF, { url: 'http://inseguro.com' })));
  });
  test('só quem cadastrou apaga', async () => {
    await assertFails(db(PROF2).doc('events/e1').delete());
    await assertSucceeds(db(PROF).doc('events/e1').delete());
  });
  test('ninguém escreve em coleções desconhecidas', async () => {
    await assertFails(db(PROF).doc('admin/config').set({ x: 1 }));
  });
});
