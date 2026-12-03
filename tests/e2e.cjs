// Teste de ponta a ponta no navegador, com os emuladores do Firebase.
// 1) npm run emulador     2) python3 -m http.server 5050 --bind 127.0.0.1     3) node tests/e2e.cjs
const { chromium } = require('playwright');
const BASE = process.env.BASE || 'http://127.0.0.1:5050/?emulador=1';
const fails = [];
const pages = [];
const check = (ok, msg) => { console.log((ok ? '  ✔ ' : '  ✘ ') + msg); if (!ok) fails.push(msg); };

async function person(browser, uid, name, role) {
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
  await page.getByRole('button', { name: 'Entrar com Google' }).waitFor();
  await page.evaluate(([u, n]) => window.__triTestLogin(u, n), [uid, name]);
  await page.getByText('Criar meu perfil').waitFor();
  await page.getByLabel('Seu nome').fill(name);
  await page.getByRole('button', { name: role === 'professor' ? /Sou professor/ : /Sou aluno/ }).click();
  await page.getByRole('button', { name: 'Entrar no TriConecta' }).click();
  await page.getByText('Olá, ' + name.split(' ')[0]).waitFor();
  return page;
}
const tab = (page, name) => page.locator('nav.tabs button', { hasText: name }).click();

(async () => {
  // começa com o emulador vazio
  await fetch('http://127.0.0.1:8080/emulator/v1/projects/triconecta-teste/databases/(default)/documents', { method: 'DELETE' });
  await fetch('http://127.0.0.1:9099/emulator/v1/projects/triconecta-teste/accounts', { method: 'DELETE' });
  const browser = await chromium.launch();
  const prof = await person(browser, 'prof-e2e', 'Ana Prof', 'professor');
  console.log('Professor:');
  await prof.getByRole('button', { name: 'Criar grupo' }).first().click();
  await prof.locator('.modal input').first().fill('Tri Kids Aracati');
  await prof.locator('.modal').getByRole('button', { name: 'Criar grupo' }).click();
  await prof.getByText('Código para os alunos entrarem:').waitFor();
  await prof.locator('.code').nth(1).waitFor();
  const codes = await prof.locator('.code').allTextContents();
  check(codes.length === 2 && codes[0] !== codes[1], 'grupo criado com código de alunos e código de professores: ' + codes.join(' / '));

  const aluno = await person(browser, 'aluno-e2e', 'Caio Aluno', 'aluno');
  console.log('Aluno:');
  // tentativa com o código de professor
  await aluno.getByRole('button', { name: 'Entrar com código' }).first().click();
  await aluno.locator('.modal input').fill(codes[1]);
  await aluno.locator('.modal').getByRole('button', { name: 'Entrar' }).click();
  await aluno.getByText('Este é um código de professor').waitFor();
  check(true, 'aluno não entra com o código de professores');
  await aluno.locator('.modal input').fill(codes[0]);
  await aluno.locator('.modal').getByRole('button', { name: 'Entrar' }).click();
  await aluno.getByText('Tri Kids Aracati').first().waitFor();
  check(true, 'aluno entra com o código de alunos');
  await aluno.locator('#chatin').fill('Bom dia, professora!');
  await aluno.getByRole('button', { name: 'Enviar mensagem' }).click();
  await aluno.locator('.msg.me', { hasText: 'Bom dia, professora!' }).waitFor();
  check(true, 'aluno envia mensagem no chat');

  console.log('Professor de novo:');
  await prof.locator('.msg', { hasText: 'Bom dia, professora!' }).waitFor({ timeout: 10000 });
  check(true, 'professor recebe a mensagem em tempo real');
  await prof.getByText('Caio Aluno').first().waitFor();
  // planilha
  await tab(prof, 'Treinos');
  await prof.getByRole('button', { name: '+ Nova planilha' }).click();
  await prof.locator('.modal input[type=text]').first().fill('Semana 1 — Base');
  await prof.locator('.modal [aria-label="Descrição"]').fill('5x400m forte');
  await prof.locator('.modal').getByRole('button', { name: 'Salvar planilha' }).click();
  await prof.getByText('Planilha salva.').waitFor();
  check(true, 'professor publica planilha');
  // advertência
  await tab(prof, 'Alunos');
  await prof.getByRole('button', { name: 'Abrir ficha' }).click();
  await prof.getByRole('button', { name: '⚠️ Advertência' }).click();
  await prof.locator('.modal input[type=text]').nth(0).fill('Chegou atrasado');
  await prof.locator('.modal input[type=text]').nth(1).fill('2 km de corrida');
  await prof.locator('.modal').getByRole('button', { name: 'Salvar' }).click();
  await prof.getByText('Registro salvo.').waitFor();
  await prof.getByRole('button', { name: '📚 Nota escolar' }).click();
  await prof.locator('.modal input[type=text]').fill('Matemática');
  await prof.locator('.modal input[type=number]').fill('8.5');
  await prof.locator('.modal').getByRole('button', { name: 'Salvar' }).click();
  await prof.getByText('Registro salvo.').waitFor();
  check(true, 'professor registra advertência e nota');
  // competição
  await tab(prof, 'Competições');
  const evCount = await prof.locator('.card h3').count();
  check(evCount > 3, 'calendário mostra as competições importadas (' + evCount + ' visíveis)');

  console.log('Aluno de novo:');
  await tab(aluno, 'Início');
  await aluno.getByText('Você tem advertências para cumprir').waitFor({ timeout: 10000 });
  check(await aluno.getByText('Cumprir: 2 km de corrida').isVisible(), 'aluno vê a advertência e o que cumprir');
  check(await aluno.getByText('5x400m forte').isVisible(), 'aluno vê o treino da semana');
  await tab(aluno, 'Minha ficha');
  await aluno.getByRole('tab', { name: 'Notas escolares' }).click();
  check(await aluno.getByText('Matemática').isVisible(), 'aluno vê a própria nota');
  check(!(await aluno.getByRole('button', { name: 'Marcar cumprida' }).count()), 'aluno não tem botão para cumprir a própria advertência');

  console.log('Ataques pelo console do navegador (aluno):');
  const attacks = await aluno.evaluate(async () => {
    const db = firebase.firestore(), uid = firebase.auth().currentUser.uid, out = {};
    const gid = (await db.doc('profiles/' + uid).get()).data().groupIds[0];
    const tryIt = async (k, fn) => { try { await fn(); out[k] = 'PERMITIDO'; } catch (e) { out[k] = e.code; } };
    await tryIt('virar professor', () => db.doc('profiles/' + uid).update({ role: 'professor' }));
    await tryIt('mudar papel no grupo', () => db.doc(`groups/${gid}/members/${uid}`).update({ role: 'professor' }));
    await tryIt('criar advertência', () => db.collection(`groups/${gid}/records`).add({ type: 'nota', studentId: uid, coachId: uid, date: '2026-12-01', note: '', createdAt: Date.now(), subject: 'x', kind: 'Prova', grade: 10 }));
    await tryIt('apagar advertência', async () => { const q = await db.collection(`groups/${gid}/records`).where('studentId', '==', uid).get(); await q.docs[0].ref.delete(); });
    await tryIt('ler ficha dos outros', () => db.collection(`groups/${gid}/records`).get());
    await tryIt('ler perfil do professor', () => db.doc('profiles/prof-e2e').get());
    await tryIt('ler código de professores', () => db.doc('groupSecrets/' + gid).get());
    await tryIt('listar códigos', () => db.collection('groupCodes').get());
    await tryIt('mensagem como professor', () => db.collection(`groups/${gid}/posts`).add({ authorId: 'prof-e2e', topic: 'geral', text: 'fake', eventId: '', ts: Date.now() }));
    await tryIt('cadastrar competição', () => db.collection('events').add({ name: 'x' }));
    return out;
  });
  for (const [k, v] of Object.entries(attacks)) check(v === 'permission-denied', `${k}: ${v}`);

  console.log('Intruso (aluno de fora):');
  const intruso = await person(browser, 'intruso-e2e', 'Ivo Intruso', 'aluno');
  const leaks = await intruso.evaluate(async (gidHint) => {
    const db = firebase.firestore(), out = {};
    const tryIt = async (k, fn) => { try { await fn(); out[k] = 'PERMITIDO'; } catch (e) { out[k] = e.code; } };
    await tryIt('listar grupos', () => db.collection('groups').get());
    await tryIt('ler qualquer perfil', () => db.collection('profiles').get());
    return out;
  });
  for (const [k, v] of Object.entries(leaks)) check(v === 'permission-denied', `${k}: ${v}`);

  console.log('Remoção pelo dono:');
  await tab(prof, 'Grupos');
  await prof.getByRole('button', { name: /Tri Kids Aracati/ }).click().catch(() => {});
  await prof.getByRole('button', { name: 'Remover Caio Aluno' }).click();
  await prof.locator('.modal').getByRole('button', { name: 'Remover' }).click();
  await aluno.waitForTimeout(2500);
  await tab(aluno, 'Grupos');
  check(await aluno.getByText('Você ainda não participa de nenhum grupo.').isVisible(), 'aluno removido perde o acesso ao grupo');

  await prof.setViewportSize({ width: 390, height: 844 });
  await tab(prof, 'Início');
  const overflow = await prof.evaluate(() => document.documentElement.scrollWidth > window.innerWidth + 1);
  check(!overflow, 'sem rolagem horizontal no celular');
  await prof.screenshot({ path: process.env.SHOT || require('os').tmpdir() + '/e2e-celular.png' });

  for (const [n, p] of [['professor', prof], ['aluno', aluno], ['intruso', intruso]]) {
    const errs = p.errors.filter((e) => !/permission|PERMISSION|Missing or insufficient/i.test(e));
    check(errs.length === 0, `sem erros inesperados no console (${n})` + (errs.length ? ': ' + errs.slice(0, 3).join(' | ') : ''));
  }
  await browser.close();
  console.log(fails.length ? `\n${fails.length} FALHA(S)` : '\nTUDO OK');
  process.exit(fails.length ? 1 : 0);
})().catch(async (e) => {
  console.error(e);
  // ajuda a investigar: o que cada tela mostrava na hora da falha
  for (const p of pages) {
    try { console.error('--- tela:', (await p.locator('body').innerText()).slice(0, 600).replace(/\n+/g, ' | ')); console.error('erros:', p.errors.slice(0, 5)); console.error('avisos:', await p.evaluate(() => window.__toasts)); console.error('campos:', await p.evaluate(() => [...document.querySelectorAll('.modal input,.modal select')].map((e) => (e.getAttribute('aria-label') || e.type) + '=' + e.value).join(' ; '))); } catch (x) {}
  }
  process.exit(1);
});
