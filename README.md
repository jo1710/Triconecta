# TriConecta

Aplicativo web que conecta **professores e alunos de triathlon**: treinos, ocorrências, grupos, avisos e competições em um só lugar.

- Página: **https://jo1710.github.io/Triconecta/** (depois de ativar o GitHub Pages, veja abaixo)
- Hospedagem: GitHub Pages (a página, grátis) e Firebase **plano Blaze** (login, banco de dados, funções do servidor e notificações). No uso de uma escolinha ou equipe, o custo fica dentro da cota gratuita.

## Como funciona o acesso

Ninguém cria a própria conta e ninguém escolhe o próprio papel:

| Quem | Criado por | O que faz |
|---|---|---|
| **Administrador** (você) | workflow "Criar administrador" no GitHub | painel com todos os professores, alunos e grupos; cria professores, grupos e alunos; edita e exclui grupos; manda avisos para um grupo; redefine senhas; desativa e exclui contas; envia **aviso para todos**; cadastra competições |
| **Professor** | administrador, no painel | cria grupos; **cria os alunos** (usuário e senha); redefine a senha, desativa e exclui os seus alunos; publica planilhas; registra a ficha; envia avisos ao grupo; cadastra competições |
| **Professor principal** | um professor que o admin marca com ⭐ no Painel | tudo do professor e mais: aba **Geral** com todos os grupos e alunos, fichas de qualquer aluno, **mudar aluno de grupo**, criar e excluir grupos. Não cria professores e não mexe no admin |
| **Aluno** | professor | vê o grupo, os avisos, as planilhas, a própria ficha e o calendário de competições; usa o chat do grupo |

- Ao criar uma conta, o app mostra **usuário e senha temporária** (ex.: `tri-k7m4-p9xa`). Eles podem ser copiados ou enviados por WhatsApp.
- No **primeiro acesso**, a pessoa precisa criar uma senha própria. A senha precisa ter pelo menos 8 caracteres, com letras e números. Enquanto não trocar, a conta não lê nada.
- Se o aluno esqueceu a senha, o professor clica em **🔑 Redefinir senha**. A senha antiga para de funcionar na hora e a pessoa é desconectada. Professores pedem a nova senha ao administrador.

## Funcionalidades

- **Avisos**: do professor para um ou mais grupos e do administrador para todo mundo. Aparecem no início do app e chegam como notificação.
- **Notificações no celular**, para avisos, planilhas novas, competições novas e registros na ficha do aluno. No Android e no computador funcionam pelo navegador ou pelo app instalado. No iPhone é preciso o **iOS 16.4 ou mais novo** e o app **instalado na tela inicial**.
- **Competições no Google Agenda**: cada prova tem o botão **📅 Google Agenda**. Tem também **⬇ iPhone/Outlook**, que baixa um arquivo `.ics` com lembrete um dia antes.
- **Grupos** (escolinha, associação, equipe ou clube) com **chat**, separado nos tópicos Geral, Competições, Treinos e Comportamento.
- **Planilhas de treino** semanais para o grupo todo ou para um aluno.
- **Ficha do aluno**: resultados de treino, advertências (com o que cumprir), comportamento e notas escolares.
- **Calendário de competições**: 73 provas já incluídas (`data/eventos.json`), e professores e o administrador podem cadastrar outras. Professores e o admin também removem provas do calendário (as do app ficam em **"Ver provas removidas"** e podem ser restauradas).
- **App instalável (PWA)**: abre em tela cheia e **funciona sem internet** com os dados já carregados. Ao sair da conta, os dados guardados no aparelho são apagados.

## Colocar no ar: passo a passo

### 1. Firebase (uma vez)
1. Em https://console.firebase.google.com, abra o projeto **triconecta-bdb64**.
2. **Mude para o plano Blaze**: clique em ⚙️ e depois em **Uso e faturamento → Detalhes e configurações → Modificar plano**. Em seguida, crie um **alerta de orçamento** (ex.: R$ 10) em https://console.cloud.google.com/billing → **Orçamentos e alertas**.
3. **Authentication → Método de login → E-mail/senha → Ativar**. Os logins do app usam um e-mail interno (`usuario@usuarios.triconecta.app`) que nunca recebe mensagens. Se quiser, desative o login do Google.
4. **Authentication → Configurações → Domínios autorizados**: confira se `jo1710.github.io` está na lista.
5. **Notificações**: vá em ⚙️ **Configurações do projeto → Cloud Messaging → Certificados push da Web → Gerar par de chaves**. Copie a chave e cole em [`firebase-config.js`](firebase-config.js), em `self.TRI_VAPID_KEY = '...'`. Essa chave é pública.

### 2. Conta de serviço para o GitHub publicar as funções
No console do Google Cloud, abra o **Cloud Shell** (ícone `>_` no topo). Confira que o projeto selecionado é **triconecta-bdb64** e cole:

```bash
P=triconecta-bdb64
gcloud config set project $P
gcloud services enable cloudfunctions.googleapis.com cloudbuild.googleapis.com artifactregistry.googleapis.com run.googleapis.com eventarc.googleapis.com pubsub.googleapis.com firebaseextensions.googleapis.com cloudbilling.googleapis.com
gcloud iam service-accounts create github-deploy --display-name="GitHub deploy"
SA=github-deploy@$P.iam.gserviceaccount.com
for R in roles/firebase.admin roles/cloudfunctions.admin roles/run.admin roles/iam.serviceAccountUser roles/artifactregistry.admin roles/cloudbuild.builds.editor roles/serviceusage.serviceUsageAdmin; do gcloud projects add-iam-policy-binding $P --member=serviceAccount:$SA --role=$R --condition=None -q >/dev/null; done
gcloud iam service-accounts keys create chave.json --iam-account=$SA
cat chave.json
```

Copie o JSON inteiro que aparecer. Depois apague o arquivo com `rm chave.json`.

### 3. Segredos no GitHub
No repositório, abra **Settings → Secrets and variables → Actions → New repository secret** e crie:

| Nome | Valor |
|---|---|
| `FIREBASE_SERVICE_ACCOUNT` | o JSON da conta de serviço (passo 2) |
| `ADMIN_USUARIO` | seu usuário de administrador (ex.: `josue`): de 3 a 30 letras minúsculas, números, `.`, `-` ou `_` |
| `ADMIN_SENHA` | uma senha provisória com 8 ou mais caracteres. No primeiro login o app pede uma nova. |

### 4. Publicar e criar o administrador
1. **Actions → Publicar no Firebase → Run workflow**: publica as funções e as regras. Depois disso, roda sozinho sempre que `functions/` ou `firestore.rules` mudarem.
2. **Actions → Criar administrador → Run workflow**: cria a sua conta. Rodar de novo **redefine a sua senha** para o valor de `ADMIN_SENHA`, o que serve para recuperar o acesso.

### 5. GitHub Pages
Abra **Settings → Pages → Source: Deploy from a branch → Branch: `main` / `(root)` → Save**. Em 1 ou 2 minutos o app fica em https://jo1710.github.io/Triconecta/.

### Recomendado
No Google Cloud Console, em **APIs e serviços → Credenciais**, restrinja a chave de API ao site `https://jo1710.github.io/*`.

## Segurança

- **Papéis no token de login**: o papel de cada pessoa (admin, professor ou aluno) fica gravado pelo servidor no token. Ninguém consegue mudar o próprio papel.
- **O que só o servidor faz**: contas, senhas, grupos e participantes são criados apenas pelas funções em [`functions/index.js`](functions/index.js). As regras do Firestore bloqueiam qualquer gravação direta.
- **Professor**: só gerencia alunos dos grupos em que é professor. Não cria professores e não mexe no administrador.
- **Aluno**: só vê a própria ficha. Não vê as fichas dos colegas, não lista contas e não envia avisos.
- **Notificações**: o servidor confere quem escreveu o item e se ele é recente antes de notificar. Cada item notifica uma vez só.
- **Validação**: os dados são validados (tipos, tamanhos, notas de 0 a 10, links só `https://`).
- **Proteções da página**: Content-Security-Policy, sem HTML montado a partir de texto digitado.

### Testes
- `tests/regras.test.mjs`: **38 testes** das regras no emulador do Firestore. Rodam sozinhos no GitHub Actions a cada push.
- `tests/e2e.cjs`: **73 verificações** no navegador com os emuladores (auth, firestore e functions):
  - admin, professor e aluno no primeiro acesso, com troca de senha;
  - criar professor, grupo e aluno;
  - avisos e notificações;
  - Google Agenda e `.ics`;
  - redefinir senha e desativar conta;
  - 11 tentativas de ataque pelo console.
- `tests/pwa.cjs`: manifesto, ícones, service worker, app abrindo sem internet e limpeza dos dados ao sair.

```bash
npm install
npm install --prefix functions
npm test
```

## Rodar localmente com emuladores
```bash
npm run emulador
```
```bash
python3 -m http.server 5050 --bind 127.0.0.1
```
Para criar um administrador no emulador:
```bash
FIREBASE_AUTH_EMULATOR_HOST=127.0.0.1:9099 FIRESTORE_EMULATOR_HOST=127.0.0.1:8080 GCLOUD_PROJECT=triconecta-teste ADMIN_USUARIO=admin ADMIN_SENHA=provisoria123 node functions/criar-admin.js
```
Abra `http://127.0.0.1:5050/?emulador=1`. No emulador, as notificações não são enviadas: ficam registradas na coleção `_notificacoesEmulador`. Testes de navegador:
```bash
node tests/e2e.cjs
```
```bash
node tests/pwa.cjs
```

> Ao publicar uma mudança no app, aumente `VERSAO` em `sw.js` (ex.: `triconecta-v4`) para os celulares baixarem a versão nova.

## Estrutura

| Arquivo | Para quê |
|---|---|
| `index.html`, `style.css`, `app.js` | o aplicativo (HTML, CSS e JavaScript puros) |
| `firebase-config.js` | configuração do projeto Firebase e chave pública de notificações |
| `functions/` | funções do servidor: contas, senhas, grupos, notificações e o script de criar admin |
| `firestore.rules` | regras de segurança do banco |
| `manifest.webmanifest`, `sw.js`, `icons/` | PWA: instalação, ícones, offline e notificações |
| `vendor/` | SDK do Firebase 10.14.1 (cópia local, sem depender de CDN) |
| `data/eventos.json` | calendário inicial de competições |
| `.github/workflows/` | testes, publicação no Firebase e criação do administrador |

### Modelo de dados (Firestore)
```
profiles/{uid}                 perfil (nome, usuário, papel, grupos)        só o servidor grava
pushTokens/{token}             aparelhos que recebem notificação
groups/{gid}                   grupo                                        criado pelo servidor
groups/{gid}/members/{uid}     participantes e papel no grupo               só o servidor grava
groups/{gid}/avisos/{id}       avisos do professor
groups/{gid}/plans/{id}        planilhas
groups/{gid}/records/{id}      ficha dos alunos
groups/{gid}/posts/{id}        chat
avisosGerais/{id}              avisos do administrador para todos
events/{id}                    competições cadastradas
eventosOcultos/{id}            provas do calendário do app removidas pelo admin
```

Versão original (artifact do Claude): https://claude.ai/artifact/Bn7d6NchW1ezgPcLQPunru
