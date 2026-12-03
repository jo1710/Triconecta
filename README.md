# TriConecta

Aplicativo web que conecta **professores e alunos de triathlon**: treinos, ocorrências, grupos e competições em um só lugar.

- Página: **https://jo1710.github.io/Triconecta/** (depois de ativar o GitHub Pages, veja abaixo)
- Hospedagem gratuita: GitHub Pages (a página) + Firebase plano Spark (login e banco de dados)

## Funcionalidades

- **Login com Google** e perfil de **Professor** ou **Aluno**. O papel não pode ser trocado depois.
- **Grupos** (escolinha, associação, equipe ou clube), cada um com dois códigos:
  - **código de alunos**: o professor passa para a turma;
  - **código de professores**: só o dono do grupo vê, para convidar outros professores.
- **Chat do grupo** com os tópicos Geral, Competições, Treinos e Comportamento.
- **Planilhas de treino** semanais para o grupo todo ou para um aluno.
- **Ficha do aluno**: resultados de treino, advertências (com o que cumprir), comportamento e notas escolares.
- **App instalável (PWA)**: no celular aparece a opção **"Instalar app"** (Android/Chrome) ou **Compartilhar → Adicionar à Tela de Início** (iPhone/Safari). Ele abre em tela cheia, com ícone próprio, e **funciona sem internet** com os dados já carregados. O que for enviado offline sobe quando a conexão voltar. Ao sair da conta, os dados guardados no aparelho são apagados.
- **Calendário de competições** com 73 provas já incluídas (arquivo `data/eventos.json`). Os professores podem cadastrar outras.

## Segurança

As regras ficam em [`firestore.rules`](firestore.rules) e garantem que:

| Quem | Pode | Não pode |
|---|---|---|
| Pessoa sem login | nada | ler ou gravar qualquer dado |
| Aluno | ver o grupo, o chat, as planilhas do grupo e as dele, e a **própria** ficha | ver a ficha de outros alunos, criar ou apagar advertências e notas, marcar advertência como cumprida, virar professor, mandar mensagem em nome de outro |
| Professor do grupo | registrar e ver as fichas dos alunos do grupo, publicar planilhas | mexer em grupos dos quais não participa, editar a planilha de outro professor |
| Conta de professor sem convite | criar o próprio grupo | entrar num grupo usando o código de alunos |
| Dono do grupo | ver o código de professores, remover participantes, apagar mensagens | trocar o dono ou os códigos depois de criados |

Outras proteções:
- Os dados são validados (tipos, tamanhos, notas de 0 a 10, links só `https://`).
- A página tem Content-Security-Policy e não monta HTML a partir de texto digitado (só usa `textContent`).

### Testes
- `tests/regras.test.mjs`: **49 testes** das regras no emulador do Firestore. Rodam sozinhos no GitHub Actions a cada push.
- `tests/pwa.cjs`: manifesto, ícones, service worker, app abrindo sem internet e limpeza dos dados ao sair.
- `tests/e2e.cjs`: teste no navegador (Playwright) com professor, aluno e intruso. Cobre criar grupo, entrar com código, chat em tempo real, planilha, advertência, nota, 10 tentativas de ataque pelo console e remoção de participante.

```bash
npm install
npm test
```

## Como colocar no ar (gratuito)

### 1. Criar o projeto no Firebase
1. Acesse https://console.firebase.google.com → **Adicionar projeto** (pode desativar o Google Analytics).
2. **Build → Authentication → Começar → Google → Ativar**. Salve.
3. **Build → Firestore Database → Criar banco de dados**. Escolha o local `southamerica-east1 (São Paulo)` e o **modo de produção**.
4. Na aba **Regras** do Firestore, apague o conteúdo, cole o arquivo [`firestore.rules`](firestore.rules) inteiro e clique em **Publicar**.
5. **Configurações do projeto (⚙️) → Seus apps → Web (`</>`)**. Registre o app (sem Firebase Hosting) e copie o bloco `firebaseConfig`.
6. Cole esses valores em [`firebase-config.js`](firebase-config.js). Esses dados não são secretos.
7. **Authentication → Configurações → Domínios autorizados → Adicionar domínio**: `jo1710.github.io`.

### 2. Ativar o GitHub Pages
No repositório: **Settings → Pages → Build and deployment → Source: Deploy from a branch → Branch: `main` / `(root)` → Save**.
Em 1 ou 2 minutos o app fica em https://jo1710.github.io/Triconecta/.

### Recomendado
No Google Cloud Console (**APIs e serviços → Credenciais**), restrinja a chave de API ao site `https://jo1710.github.io/*`.

## Estrutura

| Arquivo | Para quê |
|---|---|
| `index.html`, `style.css`, `app.js` | o aplicativo (HTML, CSS e JavaScript puros) |
| `firebase-config.js` | configuração do projeto Firebase |
| `manifest.webmanifest`, `sw.js`, `icons/` | PWA: instalação, ícones e funcionamento offline |
| `vendor/` | SDK do Firebase 10.14.1 (cópia local, sem depender de CDN) |
| `data/eventos.json` | calendário inicial de competições |
| `firestore.rules` | regras de segurança do banco |
| `tests/` | testes de segurança e de navegador |

### Modelo de dados (Firestore)
```
profiles/{uid}                 perfil (nome, papel)
groups/{gid}                   grupo
groups/{gid}/members/{uid}     participantes e papel no grupo
groups/{gid}/plans/{id}        planilhas
groups/{gid}/records/{id}      ficha dos alunos
groups/{gid}/posts/{id}        chat
groupCodes/{code}              código de convite → grupo
groupSecrets/{gid}             código de professores
events/{id}                    competições cadastradas
```

## Rodar localmente com emuladores
```bash
npm run emulador
```
```bash
python3 -m http.server 5050 --bind 127.0.0.1
```
Abra `http://127.0.0.1:5050/?emulador=1`. Para os testes de navegador:
```bash
node tests/e2e.cjs
```
```bash
node tests/pwa.cjs
```

> Ao publicar uma mudança no app, aumente `VERSAO` em `sw.js` (ex.: `triconecta-v2`) para os celulares baixarem a versão nova.

Versão original (artifact do Claude): https://claude.ai/artifact/Bn7d6NchW1ezgPcLQPunru
