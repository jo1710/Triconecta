// Teste de ponta a ponta no navegador, com os emuladores do Firebase (auth, firestore e functions).
// 1) npm run emulador     2) python3 -m http.server 5050 --bind 127.0.0.1     3) node tests/e2e.cjs
const { chromium } = require('playwright');
const { execFileSync } = require('child_process');
const path = require('path');
const BASE = process.env.BASE || 'http://127.0.0.1:5050/?emulador=1';
const PROJ = 'triconecta-teste';
const FS = `http://127.0.0.1:8080/v1/projects/${PROJ}/databases/(default)/documents`;
const fails = [];
const pages = [];
const check = (ok, msg) => { console.log((ok ? '  ✔ ' : '  ✘ ') + msg); if (!ok) fails.push(msg); };
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

async function abrir(browser) {
  const ctx = await browser.newContext({ viewport: { width: 1100, height: 900 } });
  await ctx.addInitScript(() => {
    window.__toasts = [];
    new MutationObserver((ms) => ms.forEach((m) => m.addedNodes.forEach((n) => {
      if (n.classList && n.classList.contains('toast')) window.__toasts.push(n.textContent);
    }))).observe(document, { childList: true, subtree: true });
  });
  const page = await ctx.newPage();
  pages.push(page);
  page.errors = [];
  page.on('console', (m) => { if (m.type() === 'error') page.errors.push(m.text()); });
  page.on('pageerror', (e) => page.errors.push(String(e)));
  await page.goto(BASE);
  return page;
}
async function entrar(page, usuario, senha) {
  await page.getByLabel('Usuário').waitFor();
  await page.getByLabel('Usuário').fill(usuario);
  await page.getByLabel('Senha', { exact: true }).fill(senha);
  await page.getByRole('button', { name: 'Entrar', exact: true }).click();
}
async function criarSenha(page, nova) {
  await page.getByText('Crie sua senha').waitFor();
  await page.getByLabel('Nova senha', { exact: true }).fill(nova);
  await page.getByLabel('Confirme a nova senha').fill(nova);
  await page.getByRole('button', { name: 'Criar minha senha' }).click();
}
const toasts = (page) => page.evaluate(() => window.__toasts.slice());
const esperarToast = async (page, re, timeout = 15000) => {
  const t0 = Date.now();
  while (Date.now() - t0 < timeout) { if ((await toasts(page)).some((t) => re.test(t))) return true; await sleep(150); }
  return false;
};
const tab = (page, name) => page.locator('nav.tabs button', { hasText: name }).click();
async function lerCredenciais(page) {
  await page.locator('.modal .code').nth(1).waitFor();
  const [usuario, senha] = await page.locator('.modal .code').allTextContents();
  await page.locator('.modal').getByRole('button', { name: 'Pronto' }).click();
  return { usuario, senha };
}
async function notificacoes() {
  const r = await fetch(FS + '/_notificacoesEmulador?pageSize=100', { headers: { Authorization: 'Bearer owner' } });
  const j = await r.json();
  return (j.documents || []).map((d) => ({ titulo: d.fields.titulo.stringValue, n: (d.fields.uids.arrayValue.values || []).length }));
}
// executa no navegador do usuário: tenta algo proibido e devolve o código do erro
const ataque = (page, fn, arg) => page.evaluate(new Function('arg', `return (async()=>{try{await (${fn})(arg);return 'PERMITIDO'}catch(e){return e.code||e.message}})()`), arg);

(async () => {
  // começa com os emuladores vazios e cria o administrador como no GitHub Actions
  await fetch(`http://127.0.0.1:8080/emulator/v1/projects/${PROJ}/databases/(default)/documents`, { method: 'DELETE' });
  await fetch(`http://127.0.0.1:9099/emulator/v1/projects/${PROJ}/accounts`, { method: 'DELETE' });
  execFileSync('node', [path.join(__dirname, '..', 'functions', 'criar-admin.js')], {
    env: { ...process.env, FIREBASE_AUTH_EMULATOR_HOST: '127.0.0.1:9099', FIRESTORE_EMULATOR_HOST: '127.0.0.1:8080',
      GCLOUD_PROJECT: PROJ, ADMIN_USUARIO: 'chefe', ADMIN_SENHA: 'provisoria123', ADMIN_NOME: 'Josué Admin' },
    stdio: 'ignore',
  });
  const browser = await chromium.launch();

  console.log('Administrador:');
  const adm = await abrir(browser);
  await entrar(adm, 'chefe', 'senhaerrada1');
  check(await esperarToast(adm, /Usuário ou senha incorretos/), 'senha errada é recusada');
  await entrar(adm, 'chefe', 'provisoria123');
  await criarSenha(adm, 'tri-abc12345');
  check(await esperarToast(adm, /diferente da temporária/), 'nova senha não pode parecer senha temporária');
  await adm.getByLabel('Nova senha', { exact: true }).fill('Admin2026forte');
  await adm.getByLabel('Confirme a nova senha').fill('Admin2026forte');
  await adm.getByRole('button', { name: 'Criar minha senha' }).click();
  await adm.getByText('Painel do administrador').waitFor();
  check(true, 'primeiro login obriga a trocar a senha e abre o painel do administrador');
  await adm.getByRole('button', { name: '+ Novo professor' }).click();
  await adm.locator('.modal').getByLabel('Nome').fill('Ana Professora');
  await adm.locator('.modal').getByLabel(/Usuário/).fill('ana.prof');
  await adm.locator('.modal').getByRole('button', { name: 'Criar professor' }).click();
  const credProf = await lerCredenciais(adm);
  check(credProf.usuario === 'ana.prof' && /^tri-[a-z2-9]{4}-[a-z2-9]{4}$/.test(credProf.senha), 'admin cria professor e recebe usuário e senha temporária');
  await adm.getByRole('button', { name: '📢 Aviso para todos' }).click();
  await adm.locator('.modal').getByLabel('Título').fill('Bem-vindos ao TriConecta');
  await adm.locator('.modal').getByLabel('Mensagem').fill('Calendário 2027 publicado.');
  await adm.locator('.modal').getByRole('button', { name: '📢 Enviar aviso' }).click();
  check(await esperarToast(adm, /Aviso enviado/), 'admin envia aviso geral');

  console.log('Professor:');
  const prof = await abrir(browser);
  await entrar(prof, credProf.usuario, credProf.senha);
  await criarSenha(prof, 'Natacao2026');
  await prof.getByText('Olá, Ana').waitFor();
  check(true, 'professor entra com a senha temporária e cria a própria');
  check(await prof.getByText('Bem-vindos ao TriConecta').first().waitFor({ timeout: 10000 }).then(() => true, () => false), 'professor vê o aviso geral no início');
  await tab(prof, 'Grupos');
  await prof.getByRole('button', { name: '+ Criar grupo' }).first().click();
  await prof.locator('.modal').getByLabel('Nome do grupo').fill('Tri Kids Aracati');
  await prof.locator('.modal').getByRole('button', { name: 'Criar grupo' }).click();
  check(await esperarToast(prof, /Grupo criado/), 'professor cria grupo pelo servidor');
  await prof.getByRole('button', { name: '+ Novo aluno' }).first().waitFor();
  await prof.getByRole('button', { name: '+ Novo aluno' }).first().click();
  await prof.locator('.modal').getByLabel('Nome').fill('Caio Aluno');
  check(await prof.locator('.modal').getByLabel(/Usuário/).inputValue() === 'caio.aluno', 'usuário sugerido a partir do nome');
  await prof.locator('.modal').getByRole('button', { name: 'Criar aluno' }).click();
  const credAluno = await lerCredenciais(prof);
  check(credAluno.usuario === 'caio.aluno', 'professor cria aluno com usuário e senha temporária');
  // usuário repetido
  await prof.getByRole('button', { name: '+ Novo aluno' }).first().click();
  await prof.locator('.modal').getByLabel('Nome').fill('Outro Caio');
  await prof.locator('.modal').getByLabel(/Usuário/).fill('caio.aluno');
  await prof.locator('.modal').getByRole('button', { name: 'Criar aluno' }).click();
  check(await esperarToast(prof, /já existe|em uso/i), 'não deixa criar usuário repetido');
  await prof.locator('.modal').getByRole('button', { name: 'Cancelar' }).click();

  console.log('Aluno:');
  const aluno = await abrir(browser);
  await entrar(aluno, credAluno.usuario, credAluno.senha);
  await aluno.getByText('Crie sua senha').waitFor();
  // com a senha temporária, o aluno não lê nada no banco
  const temp = await ataque(aluno, async () => { const s = await firebase.firestore().collection('avisosGerais').get(); return s.size; });
  check(temp !== 'PERMITIDO', 'com senha temporária não lê nada (' + temp + ')');
  await criarSenha(aluno, 'Corrida2026');
  await aluno.getByText('Olá, Caio').waitFor();
  check(true, 'aluno entra e troca a senha no primeiro acesso');
  check(await aluno.getByText('Bem-vindos ao TriConecta').first().waitFor({ timeout: 10000 }).then(() => true, () => false), 'aluno vê o aviso geral');
  check(await aluno.locator('nav.tabs button', { hasText: 'Painel' }).count() === 0, 'aluno não tem painel de administrador');

  console.log('Ataques do aluno pelo console:');
  const r1 = await ataque(aluno, () => firebase.app().functions('southamerica-east1').httpsCallable('criarProfessor')({ nome: 'Hacker', usuario: 'hacker' }));
  check(r1 !== 'PERMITIDO', 'aluno não cria professor (' + r1 + ')');
  const gid = await aluno.evaluate(async () => { const t = await firebase.auth().currentUser.getIdTokenResult(); return t.claims.role; });
  check(gid === 'aluno', 'papel do aluno vem do servidor: ' + gid);
  const r2 = await ataque(aluno, () => firebase.firestore().doc('profiles/' + firebase.auth().currentUser.uid).update({ role: 'professor' }));
  check(r2 !== 'PERMITIDO', 'aluno não muda o próprio papel (' + r2 + ')');
  const r3 = await ataque(aluno, () => firebase.app().functions('southamerica-east1').httpsCallable('criarGrupo')({ nome: 'Meu grupo', kind: 'Equipe' }));
  check(r3 !== 'PERMITIDO', 'aluno não cria grupo (' + r3 + ')');
  const r4 = await ataque(aluno, () => firebase.firestore().collection('avisosGerais').add({ authorId: firebase.auth().currentUser.uid, title: 'Falso', text: '', ts: Date.now() }));
  check(r4 !== 'PERMITIDO', 'aluno não envia aviso geral (' + r4 + ')');
  const r5 = await ataque(aluno, () => firebase.app().functions('southamerica-east1').httpsCallable('redefinirSenha')({ uid: 'qualquer' }));
  check(r5 !== 'PERMITIDO', 'aluno não redefine senha de ninguém (' + r5 + ')');
  const r6 = await ataque(aluno, () => firebase.firestore().collection('profiles').get());
  check(r6 !== 'PERMITIDO', 'aluno não lista os perfis (' + r6 + ')');
  const r7 = await ataque(aluno, () => firebase.firestore().collection('events').add({ name: 'x', sport: 'Corrida', distance: '', startDate: '2027-01-01', endDate: '', city: '', state: '', organizer: '', base: true, country: 'Brasil', scope: 'Brasil', url: '', note: '', addedBy: firebase.auth().currentUser.uid, createdAt: Date.now() }));
  check(r7 !== 'PERMITIDO', 'aluno não cadastra competição (' + r7 + ')');

  console.log('Avisos, planilha e notificações:');
  await tab(prof, 'Grupos');
  await prof.getByText('Tri Kids Aracati').first().click();
  await prof.getByRole('button', { name: '📢 Aviso para o grupo' }).click();
  await prof.locator('.modal').getByLabel('Título').fill('Treino de sábado na praia');
  await prof.locator('.modal').getByRole('button', { name: '📢 Enviar aviso' }).click();
  check(await esperarToast(prof, /Aviso enviado/), 'professor envia aviso para o grupo');
  await aluno.getByText('Treino de sábado na praia').first().waitFor({ timeout: 10000 });
  check(true, 'aluno recebe o aviso do grupo em tempo real');
  await tab(prof, 'Treinos');
  await prof.getByRole('button', { name: /Nova planilha/ }).first().click();
  await prof.locator('.modal').getByLabel('Título').fill('Semana 1 — Base');
  await prof.locator('.modal input[aria-label="Descrição"]').first().fill('5 km leve');
  await prof.locator('.modal').getByRole('button', { name: 'Salvar planilha' }).click();
  check(await esperarToast(prof, /Planilha salva/), 'professor publica planilha');
  await sleep(2500);
  const ns = await notificacoes();
  const tem = (re) => ns.some((n) => re.test(n.titulo) && n.n > 0);
  check(tem(/Bem-vindos/), 'notificação do aviso geral enviada');
  check(tem(/Treino de sábado/), 'notificação do aviso do grupo enviada');
  check(tem(/planilha/i), 'notificação da planilha enviada para o aluno');
  const rr = await ataque(aluno, (n) => firebase.app().functions('southamerica-east1').httpsCallable('notificar')({ tipo: 'aviso-geral', id: n }), 'x');
  check(rr !== 'PERMITIDO', 'aluno não dispara notificação para todos (' + rr + ')');

  console.log('Competições e Google Agenda:');
  await tab(aluno, 'Competições');
  await aluno.getByRole('link', { name: '📅 Google Agenda' }).first().waitFor();
  const href = await aluno.getByRole('link', { name: '📅 Google Agenda' }).first().getAttribute('href');
  check(/^https:\/\/calendar\.google\.com\/calendar\/render\?action=TEMPLATE&text=.+&dates=\d{8}\/\d{8}/.test(href), 'botão do Google Agenda com a data da prova');
  const [down] = await Promise.all([aluno.waitForEvent('download'), aluno.getByRole('button', { name: '⬇ iPhone/Outlook' }).first().click()]);
  const ics = require('fs').readFileSync(await down.path(), 'utf8');
  check(/BEGIN:VEVENT[\s\S]*DTSTART;VALUE=DATE:\d{8}[\s\S]*END:VCALENDAR/.test(ics), 'arquivo .ics para iPhone/Outlook');

  console.log('Professor controla o acesso do aluno:');
  await tab(prof, 'Alunos');
  await prof.getByRole('button', { name: 'Abrir ficha' }).first().click();
  await prof.getByRole('button', { name: '🔑 Redefinir senha' }).click();
  await prof.locator('.modal').getByRole('button', { name: 'Redefinir' }).click();
  const nova = await lerCredenciais(prof);
  check(nova.usuario === 'caio.aluno' && nova.senha !== credAluno.senha, 'professor gera senha nova para o aluno');
  const aluno2 = await abrir(browser);
  await entrar(aluno2, 'caio.aluno', 'Corrida2026');
  check(await esperarToast(aluno2, /incorretos/), 'senha antiga do aluno deixa de funcionar');
  await entrar(aluno2, 'caio.aluno', nova.senha);
  await criarSenha(aluno2, 'Ciclismo2027');
  await aluno2.getByText('Olá, Caio').waitFor();
  check(true, 'aluno entra com a senha nova e cria outra');
  await prof.getByRole('button', { name: '⛔ Desativar' }).click();
  await prof.locator('.modal').getByRole('button', { name: 'Desativar' }).click();
  check(await esperarToast(prof, /Acesso desativado/), 'professor desativa o aluno');
  const aluno3 = await abrir(browser);
  await entrar(aluno3, 'caio.aluno', 'Ciclismo2027');
  check(await esperarToast(aluno3, /desativado/), 'aluno desativado não entra');

  console.log('Professor não mexe no que não é dele:');
  const p1 = await ataque(prof, () => firebase.app().functions('southamerica-east1').httpsCallable('criarProfessor')({ nome: 'Outro', usuario: 'outro.prof' }));
  check(p1 !== 'PERMITIDO', 'professor não cria professor (' + p1 + ')');
  const admUid = await adm.evaluate(() => firebase.auth().currentUser.uid);
  const p2 = await ataque(prof, (u) => firebase.app().functions('southamerica-east1').httpsCallable('redefinirSenha')({ uid: u }), admUid);
  check(p2 !== 'PERMITIDO', 'professor não redefine a senha do admin (' + p2 + ')');

  console.log('Administrador gerencia grupos:');
  await adm.getByRole('button', { name: '+ Novo grupo' }).first().click();
  await adm.locator('.modal').getByLabel('Nome do grupo').fill('Equipe Admin');
  check(await adm.locator('.modal').getByLabel('Professor responsável').inputValue() !== '', 'admin escolhe o professor responsável');
  await adm.locator('.modal').getByRole('button', { name: 'Criar grupo' }).click();
  check(await esperarToast(adm, /Grupo criado/), 'admin cria grupo para um professor');
  await adm.getByRole('button', { name: '← Voltar ao painel' }).waitFor();
  await adm.getByText('Ana Professora').first().waitFor({ timeout: 10000 });
  check(true, 'grupo novo abre com o professor responsável como participante');
  await adm.getByRole('button', { name: '+ Novo aluno' }).first().click();
  await adm.locator('.modal').getByLabel('Nome').fill('Bia Admin');
  await adm.locator('.modal').getByRole('button', { name: 'Criar aluno' }).click();
  const credBia = await lerCredenciais(adm);
  check(credBia.usuario === 'bia.admin', 'admin cria aluno direto no grupo');
  await adm.locator('.item', { hasText: 'Bia Admin' }).waitFor({ timeout: 10000 });
  await adm.getByRole('button', { name: '📢 Aviso para o grupo' }).click();
  await adm.locator('.modal').getByLabel('Título').fill('Reunião de pais');
  await adm.locator('.modal').getByRole('button', { name: '📢 Enviar aviso' }).click();
  check(await esperarToast(adm, /Aviso enviado/), 'admin envia aviso para um grupo');
  await adm.getByText('Reunião de pais').first().waitFor({ timeout: 10000 });
  await adm.getByRole('button', { name: '✏️ Editar grupo' }).click();
  await adm.locator('.modal').getByLabel('Nome do grupo').fill('Equipe Admin Editada');
  await adm.locator('.modal').getByRole('button', { name: 'Salvar' }).click();
  await adm.getByRole('heading', { name: 'Equipe Admin Editada' }).waitFor({ timeout: 10000 });
  check(true, 'admin edita o grupo');
  await adm.locator('.item', { hasText: 'Bia Admin' }).getByRole('button', { name: 'Tirar do grupo' }).click();
  await adm.locator('.modal').getByRole('button', { name: 'Tirar do grupo' }).click();
  await adm.locator('.item', { hasText: 'Bia Admin' }).waitFor({ state: 'detached', timeout: 10000 });
  check(true, 'admin tira aluno do grupo');
  await adm.getByRole('button', { name: '🗑 Excluir grupo' }).click();
  await adm.locator('.modal').getByRole('button', { name: 'Excluir grupo' }).click();
  check(await esperarToast(adm, /Grupo excluído/), 'admin exclui o grupo');
  await adm.getByText('Painel do administrador').waitFor();
  check(await adm.locator('.item', { hasText: 'Equipe Admin Editada' }).first().waitFor({ state: 'detached', timeout: 10000 }).then(() => true, () => false), 'grupo some da lista');
  // professor de fora não exclui o grupo de outro
  const gidTri = await adm.evaluate(async () => (await firebase.firestore().collection('groups').get()).docs.map((d) => d.id)[0]);
  const prof2 = await abrir(browser);
  const ex = await ataque(prof, (g) => firebase.app().functions('southamerica-east1').httpsCallable('excluirGrupo')({ groupId: g + 'x' }), gidTri);
  check(ex === 'PERMITIDO', 'excluir grupo inexistente não quebra');
  const al = await ataque(aluno2, (g) => firebase.app().functions('southamerica-east1').httpsCallable('excluirGrupo')({ groupId: g }), gidTri);
  check(al !== 'PERMITIDO', 'aluno não exclui grupo (' + al + ')');
  await prof2.close();

  console.log('Remover competições:');
  await tab(prof, 'Competições');
  await prof.getByRole('button', { name: '+ Adicionar competição' }).click();
  await prof.locator('.modal').getByLabel('Nome da competição').fill('Travessia Teste Aracati');
  await prof.locator('.modal').getByLabel('Data de início').fill('2027-03-10');
  await prof.locator('.modal').getByRole('button', { name: 'Salvar' }).click();
  check(await esperarToast(prof, /Competição adicionada/), 'professor cadastra competição');
  const cardP = prof.locator('.card', { hasText: 'Travessia Teste Aracati' });
  await cardP.getByRole('button', { name: 'Remover' }).click();
  await prof.locator('.modal').getByRole('button', { name: 'Remover' }).click();
  await cardP.waitFor({ state: 'detached', timeout: 10000 });
  check(true, 'professor remove a competição que cadastrou');
  const embutida = await prof.locator('.card h3').first().textContent();
  const cardE = (pg) => pg.locator('.card', { has: pg.locator('h3', { hasText: embutida }) });
  await cardE(prof).getByRole('button', { name: 'Remover' }).click();
  await prof.locator('.modal').getByRole('button', { name: 'Remover' }).click();
  await cardE(prof).waitFor({ state: 'detached', timeout: 10000 });
  check(true, 'professor remove prova do calendário do app');
  await tab(adm, 'Competições');
  await adm.getByText(/Ver provas removidas/).waitFor({ timeout: 10000 });
  check(await cardE(adm).count() === 0, 'prova removida some para os outros também');
  await adm.getByText(/Ver provas removidas/).click();
  await adm.locator('details .item', { hasText: embutida }).getByRole('button', { name: 'Restaurar' }).click();
  await cardE(adm).waitFor({ timeout: 10000 });
  check(true, 'admin restaura a prova removida');
  await cardE(adm).getByRole('button', { name: 'Remover' }).click();
  await adm.locator('.modal').getByRole('button', { name: 'Remover' }).click();
  await cardE(adm).waitFor({ state: 'detached', timeout: 10000 });
  check(true, 'admin também remove prova do calendário do app');
  await tab(adm, 'Painel');

  console.log('Professor principal:');
  check(await prof.locator('nav.tabs button', { hasText: 'Geral' }).count() === 0, 'professor comum não tem a visão geral');
  const pr0 = await ataque(prof, () => firebase.firestore().collection('profiles').get());
  check(pr0 !== 'PERMITIDO', 'professor comum não lista todos os perfis (' + pr0 + ')');
  await adm.locator('.item', { hasText: '@ana.prof' }).getByRole('button', { name: '⭐ Tornar principal' }).click();
  await adm.locator('.modal').getByRole('button', { name: 'Tornar principal' }).click();
  check(await esperarToast(adm, /agora é professor principal/), 'admin torna a professora principal');
  await prof.locator('nav.tabs button', { hasText: 'Geral' }).waitFor({ timeout: 20000 });
  check(true, 'a aba Geral aparece para a principal sem precisar sair e entrar');
  await tab(prof, 'Geral');
  await prof.getByText('Visão geral').waitFor();
  check(await prof.locator('.item', { hasText: 'Bia Admin' }).first().waitFor({ timeout: 10000 }).then(() => true, () => false), 'principal vê alunos de fora dos grupos dela');
  check(await prof.getByRole('button', { name: '+ Novo professor' }).count() === 0, 'principal não cria professores');
  await prof.getByRole('button', { name: '+ Novo grupo' }).first().click();
  await prof.locator('.modal').getByLabel('Nome do grupo').fill('Turma B');
  await prof.locator('.modal').getByRole('button', { name: 'Criar grupo' }).click();
  check(await esperarToast(prof, /Grupo criado/), 'principal cria grupo');
  await prof.getByRole('button', { name: /Voltar à visão geral/ }).click();
  await prof.locator('.item', { hasText: 'Tri Kids Aracati' }).getByRole('button', { name: 'Gerenciar' }).click();
  await prof.locator('.item', { hasText: 'Caio Aluno' }).getByRole('button', { name: '📒 Ficha' }).click();
  await prof.locator('.modal', { hasText: 'Ficha de Caio Aluno' }).waitFor();
  check(true, 'principal abre a ficha do aluno');
  await prof.locator('.modal').getByRole('button', { name: 'Fechar' }).click();
  await prof.locator('.item', { hasText: 'Caio Aluno' }).getByRole('button', { name: '↔ Mudar de grupo' }).click();
  await prof.locator('.modal').getByLabel('Novo grupo').selectOption({ label: 'Turma B' });
  await prof.locator('.modal').getByRole('button', { name: 'Mudar de grupo' }).click();
  check(await esperarToast(prof, /agora está em Turma B/), 'principal muda aluno de grupo');
  await prof.locator('.item', { hasText: 'Caio Aluno' }).waitFor({ state: 'detached', timeout: 10000 });
  check(true, 'aluno sai do grupo de origem');
  const pr1 = await ataque(prof, () => firebase.app().functions('southamerica-east1').httpsCallable('criarProfessor')({ nome: 'X', usuario: 'xprof' }));
  check(pr1 !== 'PERMITIDO', 'principal não cria professor pelo console (' + pr1 + ')');
  const admUid2 = await adm.evaluate(() => firebase.auth().currentUser.uid);
  const pr2 = await ataque(prof, (u) => firebase.app().functions('southamerica-east1').httpsCallable('redefinirSenha')({ uid: u }), admUid2);
  check(pr2 !== 'PERMITIDO', 'principal não mexe no admin (' + pr2 + ')');
  await adm.locator('.item', { hasText: '@ana.prof' }).getByRole('button', { name: 'Tirar de principal' }).click();
  await adm.locator('.modal').getByRole('button', { name: 'Tirar' }).click();
  await prof.locator('nav.tabs button', { hasText: 'Geral' }).waitFor({ state: 'detached', timeout: 20000 });
  check(true, 'admin tira a marca de principal e a aba some');
  const pr3 = await ataque(prof, () => firebase.firestore().collection('profiles').get());
  check(pr3 !== 'PERMITIDO', 'sem a marca, volta a não ver todos os perfis (' + pr3 + ')');

  console.log('Campo de senha:');
  const pg = await abrir(browser);
  await pg.getByLabel('Senha', { exact: true }).fill('segredo1');
  await pg.getByRole('button', { name: 'Mostrar senha' }).click();
  check(await pg.getByLabel('Senha', { exact: true }).getAttribute('type') === 'text', 'botão mostra a senha');
  await pg.getByRole('button', { name: 'Ocultar senha' }).click();
  check(await pg.getByLabel('Senha', { exact: true }).getAttribute('type') === 'password', 'botão oculta a senha de novo');

  const erros = pages.flatMap((p) => p.errors).filter((e) => !/permission|PERMISSION|insufficient|400|401|403|404|409|Missing or|FirebaseError|functions\/|auth\//.test(e));
  check(erros.length === 0, 'sem erros inesperados no console' + (erros.length ? ': ' + erros.slice(0, 3).join(' | ') : ''));
  await browser.close();
  console.log(fails.length ? `\n${fails.length} FALHA(S)` : '\nTudo certo.');
  process.exit(fails.length ? 1 : 0);
})().catch(async (e) => {
  console.error('ERRO:', e.message);
  for (const [i, p] of pages.entries()) {
    try { await p.screenshot({ path: `/tmp/e2e-falha-${i}.png` }); console.error(`--- página ${i}:`, (await p.locator('#app').innerText()).slice(0, 600), '\nerros:', p.errors.slice(-5), '\ntoasts:', await toasts(p)); } catch (x) {}
  }
  process.exit(1);
});
