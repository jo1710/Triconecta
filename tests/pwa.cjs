// Teste do PWA: manifesto, ícones, service worker, modo offline e limpeza ao sair.
// Requer os emuladores e o servidor local (veja tests/e2e.cjs).
const { chromium } = require('playwright');
const path = require('path');
process.env.FIREBASE_AUTH_EMULATOR_HOST = '127.0.0.1:9099';
process.env.FIRESTORE_EMULATOR_HOST = '127.0.0.1:8080';
const admin = require(path.join(__dirname, '..', 'functions', 'node_modules', 'firebase-admin'));
const C = require(path.join(__dirname, '..', 'functions', 'contas'));
const ROOT = 'http://127.0.0.1:5050/', BASE = ROOT + '?emulador=1';
const fails = [];
const check = (ok, msg) => { console.log((ok ? '  ✔ ' : '  ✘ ') + msg); if (!ok) fails.push(msg); };
(async () => {
  await fetch('http://127.0.0.1:8080/emulator/v1/projects/triconecta-teste/databases/(default)/documents', { method: 'DELETE' });
  await fetch('http://127.0.0.1:9099/emulator/v1/projects/triconecta-teste/accounts', { method: 'DELETE' });
  // professora já com senha própria (sem a troca obrigatória)
  admin.initializeApp({ projectId: 'triconecta-teste' });
  const { uid } = await C.criarConta(admin, { nome: 'Paula Prof', usuario: 'paula.prof', role: 'professor', senha: 'Paula2026ok' });
  await admin.auth().setCustomUserClaims(uid, { role: 'professor', mustChange: false });
  await admin.firestore().doc('profiles/' + uid).update({ mustChange: false });
  const man = await (await fetch(ROOT + 'manifest.webmanifest')).json();
  check(man.display === 'standalone' && man.start_url && man.name, 'manifesto válido (standalone, nome, start_url)');
  for (const ic of man.icons) {
    const r = await fetch(ROOT + ic.src);
    check(r.ok && r.headers.get('content-type').includes('png'), `ícone ${ic.sizes} ${ic.purpose} existe`);
  }
  check(man.icons.some((i) => i.sizes === '512x512' && i.purpose === 'maskable'), 'tem ícone maskable 512 (Android)');

  const browser = await chromium.launch();
  const ctx = await browser.newContext({ viewport: { width: 390, height: 844 } });
  const page = await ctx.newPage();
  const errs = [];
  page.on('pageerror', (e) => errs.push(String(e)));
  page.on('console', (m) => { if (m.type() === 'error' && !/Failed to load resource|ERR_INTERNET_DISCONNECTED|Could not reach Cloud Firestore/.test(m.text())) errs.push(m.text()); });
  await page.goto(BASE);
  await page.getByLabel('Usuário').waitFor();
  const sw = await page.evaluate(async () => { const r = await navigator.serviceWorker.ready; return !!r.active; });
  check(sw, 'service worker instalado e ativo');
  const linked = await page.evaluate(() => !!document.querySelector('link[rel=manifest]') && !!document.querySelector('link[rel=apple-touch-icon]'));
  check(linked, 'página aponta para o manifesto e o ícone do iPhone');

  await page.getByLabel('Usuário').fill('paula.prof');
  await page.getByLabel('Senha', { exact: true }).fill('Paula2026ok');
  await page.getByRole('button', { name: 'Entrar', exact: true }).click();
  await page.getByText('Olá, Paula').waitFor();
  await page.locator('nav.tabs button', { hasText: 'Grupos' }).click();
  await page.getByRole('button', { name: '+ Criar grupo' }).click();
  await page.locator('.modal').getByLabel('Nome do grupo').fill('Grupo Offline');
  await page.locator('.modal').getByRole('button', { name: 'Criar grupo' }).click();
  await page.getByRole('button', { name: '+ Novo aluno' }).first().waitFor();
  await page.waitForTimeout(1500);
  const cached = await page.evaluate(async () => (await caches.keys()).length > 0 && !!(await caches.match('./app.js')) && !!(await caches.match('./vendor/firebase-functions-compat.js')));
  check(cached, 'arquivos do app guardados no aparelho');

  // sem internet
  await ctx.setOffline(true);
  await page.reload();
  await page.getByText('Olá, Paula').waitFor({ timeout: 15000 });
  check(true, 'sem internet, o app abre e mantém o login');
  check(await page.getByText('Você está sem internet').isVisible(), 'mostra o aviso de sem internet');
  await page.locator('nav.tabs button', { hasText: 'Grupos' }).click();
  check(await page.getByText('Grupo Offline').first().isVisible({ timeout: 10000 }), 'sem internet, mostra os grupos já carregados');
  await page.locator('nav.tabs button', { hasText: 'Competições' }).click();
  check((await page.locator('.card h3').count()) > 3, 'sem internet, mostra o calendário de competições');
  await ctx.setOffline(false);

  // sair da conta apaga os dados do aparelho
  await page.locator('nav.tabs button', { hasText: 'Início' }).click();
  await page.locator('button.chip').click();
  await page.locator('.modal').getByRole('button', { name: 'Sair da conta' }).click();
  await page.getByLabel('Usuário').waitFor({ timeout: 15000 });
  const leftover = await page.evaluate(async () => {
    const dbs = indexedDB.databases ? await indexedDB.databases() : [];
    return dbs.filter((d) => /firestore.*main/i.test(d.name)).map((d) => d.name);
  });
  check(leftover.length === 0, 'ao sair da conta, os dados do Firestore são apagados do aparelho' + (leftover.length ? ': ' + leftover.join(',') : ''));
  check(errs.length === 0, 'sem erros no console' + (errs.length ? ': ' + errs.slice(0, 3).join(' | ') : ''));
  await browser.close();
  console.log(fails.length ? `\n${fails.length} FALHA(S)` : '\nTUDO OK');
  process.exit(fails.length ? 1 : 0);
})().catch((e) => { console.error(e); process.exit(1); });
