// Regras de contas do TriConecta, usadas pelas funções e pelo script de criar admin.
'use strict';
const crypto = require('crypto');

// Os logins são "usuário + senha". Por baixo, o Firebase Auth usa um e-mail interno
// que nunca recebe mensagens: <usuario>@usuarios.triconecta.app
const DOMINIO = 'usuarios.triconecta.app';
const USUARIO_RE = /^[a-z0-9][a-z0-9._-]{2,29}$/;
const emailDe = (usuario) => `${usuario}@${DOMINIO}`;

function normalizarUsuario(u) {
  return String(u || '').trim().toLowerCase();
}
function usuarioValido(u) {
  return USUARIO_RE.test(u);
}

// Senha temporária fácil de ditar: sem 0/O, 1/l/I. Ex.: "tri-k7m4-p9xa"
function senhaTemporaria() {
  const c = 'abcdefghjkmnpqrstuvwxyz23456789';
  const bytes = crypto.randomBytes(8);
  let s = '';
  for (let i = 0; i < 8; i++) s += c[bytes[i] % c.length];
  return `tri-${s.slice(0, 4)}-${s.slice(4)}`;
}

// Cria a conta (Auth + perfil) com troca de senha obrigatória no primeiro acesso.
async function criarConta(admin, { nome, usuario, role, criadoPor, senha }) {
  const auth = admin.auth(), db = admin.firestore();
  const pass = senha || senhaTemporaria();
  const user = await auth.createUser({ email: emailDe(usuario), password: pass, displayName: nome });
  await auth.setCustomUserClaims(user.uid, { role, mustChange: true });
  await db.doc(`profiles/${user.uid}`).set({
    name: nome, role, username: usuario, mustChange: true, disabled: false,
    groupIds: [], createdAt: Date.now(), createdBy: criadoPor || 'sistema',
  });
  return { uid: user.uid, senha: pass };
}

module.exports = { DOMINIO, emailDe, normalizarUsuario, usuarioValido, senhaTemporaria, criarConta };
