// Cria (ou recupera) a conta de administrador do TriConecta.
// Uso: ADMIN_USUARIO=fulano ADMIN_SENHA='senha-provisoria' node criar-admin.js
// Precisa de credenciais do projeto (GOOGLE_APPLICATION_CREDENTIALS) ou do emulador.
// A senha informada é provisória: no primeiro login o app pede uma senha nova.
'use strict';
const admin = require('firebase-admin');
const C = require('./contas');

async function main() {
  const usuario = C.normalizarUsuario(process.env.ADMIN_USUARIO);
  const senha = String(process.env.ADMIN_SENHA || '');
  const nome = String(process.env.ADMIN_NOME || 'Administrador').trim().slice(0, 60) || 'Administrador';
  if (!C.usuarioValido(usuario)) throw new Error('ADMIN_USUARIO inválido: use de 3 a 30 letras minúsculas, números, ponto, hífen ou _.');
  if (senha.length < 8) throw new Error('ADMIN_SENHA precisa ter pelo menos 8 caracteres.');

  admin.initializeApp(process.env.GCLOUD_PROJECT ? { projectId: process.env.GCLOUD_PROJECT } : undefined);
  const auth = admin.auth(), db = admin.firestore();
  let user = null;
  try { user = await auth.getUserByEmail(C.emailDe(usuario)); } catch (e) { if (e.code !== 'auth/user-not-found') throw e; }

  if (!user) {
    const r = await C.criarConta(admin, { nome, usuario, role: 'admin', criadoPor: 'script', senha });
    console.log(`Administrador "${usuario}" criado (uid ${r.uid}).`);
  } else {
    // já existe: redefine a senha e garante o papel de admin (serve para recuperar o acesso)
    await auth.updateUser(user.uid, { password: senha, disabled: false, displayName: nome });
    await auth.setCustomUserClaims(user.uid, { role: 'admin', mustChange: true });
    await auth.revokeRefreshTokens(user.uid);
    await db.doc(`profiles/${user.uid}`).set({
      name: nome, role: 'admin', username: usuario, mustChange: true, disabled: false,
    }, { merge: true });
    console.log(`Administrador "${usuario}" já existia: senha redefinida e acesso de admin garantido.`);
  }
  console.log('No primeiro login o app vai pedir uma senha nova.');
}

main().then(() => process.exit(0)).catch((e) => { console.error('Erro:', e.message); process.exit(1); });
