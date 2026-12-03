# TriConecta

Aplicativo web que conecta **professores e alunos de triathlon**: treinos, ocorrências, grupos e competições em um só lugar.

Versão publicada (artifact do Claude): https://claude.ai/artifact/Bn7d6NchW1ezgPcLQPunru

## Funcionalidades

### Perfis
- Cadastro com nome e papel: **Professor** ou **Aluno**.
- O login é a conta Claude da pessoa.

### Grupos (escolinha, associação, equipe ou clube)
- O professor cria o grupo e recebe um **código de 6 caracteres**.
- Os alunos entram no grupo digitando esse código.
- Cada grupo tem um **chat** com quatro tópicos:
  - 💬 **Geral**: avisos e conversa livre
  - 🏁 **Competições**: dá para anexar uma prova do calendário
  - 📋 **Treinos**: dúvidas e ajustes de planilha
  - 🙂 **Comportamento**: combinados de conduta e convivência

### Treinos
- Planilhas semanais com dia, modalidade (natação, ciclismo, corrida, brick, força, transição, descanso), descrição, tempo, distância e zona de intensidade (Z1–Z5).
- A planilha pode ser para o grupo todo ou para um aluno específico.

### Ficha do aluno
O professor registra quatro tipos de informação:
- **Resultado de treino**, por exemplo "5 km em 27:30"
- **Advertência**: motivo e o que o aluno deve cumprir (ex.: 3 km de corrida). Fica pendente até ser marcada como cumprida.
- **Comportamento**: Ótimo, Bom, Regular ou Precisa melhorar
- **Nota escolar** de 0 a 10, com média calculada

O aluno vê a própria ficha, as advertências pendentes e o treino da semana.

### Competições
- Calendário de provas no Brasil e no mundo.
- Filtros por modalidade (triathlon, duathlon, aquathlon, corrida, ciclismo, natação), estado, nível (provas de base e comunitárias ou todas) e busca por texto.
- Professores podem cadastrar as provas da sua cidade e região, com link oficial.

## Tecnologia
- Um único arquivo `index.html` em HTML, CSS e JavaScript puro, sem dependências.
- Interface responsiva: abas embaixo no celular e no topo no computador. Tem tema escuro automático.
- Os dados ficam no banco compartilhado do runtime de artifacts do Claude (`claude.use('db')`). A identificação do usuário vem de `claude.use('user')`.
- Coleções: `profiles`, `groups`, `plans`, `records`, `events`, `posts`.

> Aberto fora do Claude (por exemplo, direto no navegador), o app mostra um aviso pedindo login, porque depende do runtime de artifacts. Para rodar de forma independente, a camada `db`/`user` precisa ser trocada por um backend próprio, como Firebase/Firestore, que tem uma API bem parecida (`collection`, `doc`, `onSnapshot`, `where`).
