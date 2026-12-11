# Prompt: habilidades por questão, mapa de dificuldades e painel da escola

Cole o texto abaixo em uma nova sessão de agente (Claude Code ou Codex) aberta na raiz do repositório.

---

## Contexto

Você vai trabalhar no CORRIGE+, um app Next.js 16 (App Router, Server Components e Server Actions) com Supabase (Postgres, RLS e Auth). Ele corrige provas de múltipla escolha a partir de cartões-resposta. O monorepo usa pnpm, e o app web fica em `apps/web`. Leia `PRODUCT.md`, `DESIGN.md` e `docs/superpowers/specs/2026-10-19-atividades-personalizadas-e-evolucao-da-aprendizagem-design.md` antes de começar.

**O que já existe (reaproveite, não recrie):**
- **Habilidades:** as tabelas `learning_skills` (por instituição, com `bncc_code` opcional) e `exam_question_skills` (N:N entre questão e habilidade) estão em `supabase/migrations/202610190018_learning_foundation.sql`. Hoje o professor digita os nomes das habilidades em texto livre na página do gabarito, `app/dashboard/avaliacoes/[examId]/gabarito/page.tsx`, e elas são salvas pela RPC `save_exam_question_skills`, chamada em `features/workspace/actions.ts`.
- **Resultados por questão:** `confirmed_question_results` guarda o resultado de cada questão das provas **confirmadas** (correct, incorrect, blank, multiple ou cancelled).
- **Métricas:** `features/learning/learning-metrics.ts` tem `calculateSkillAccuracy`. Quando uma questão tem várias habilidades, o acerto é dividido igualmente entre elas.
- **Página de desempenho:** `app/dashboard/desempenho/page.tsx` mostra o desempenho por turma, avaliação, aluno e habilidade. Ela faz o cálculo no servidor, dentro da própria página, com um filtro opcional de turma e de matéria.
- **Escola:** `organizations.kind` pode ser `personal` ou `school`, e `organization_memberships` usa o enum `user_role` (`teacher`, `organization_admin`, `platform_admin`). Os convites de professor por e-mail ficam em `features/workspace/school-actions.ts` (`inviteTeacherAction`) e na página `app/dashboard/escola/page.tsx`.
- **Permissões (RLS):** hoje o professor só vê o que ele mesmo criou (`created_by = auth.uid()`), e o `organization_admin` vê tudo da instituição. Os helpers ficam em `private.has_organization_access` e `private.has_organization_role`.
- **Sessão:** `features/workspace/data.ts` → `workspaceData()` é cacheado por requisição e verifica a sessão com `getClaims()`. Use essa função em todas as páginas.

## Objetivo

Entregar quatro capacidades ligadas entre si:

### 1. Habilidades atreladas às questões (melhorar o fluxo existente)
- Trocar o texto livre por um **seletor de habilidades** com busca no catálogo da instituição. O seletor deve permitir criar uma habilidade nova ali mesmo e aceitar várias habilidades por questão.
- Permitir **importar habilidades da BNCC** (código e descrição) para o catálogo da escola, a partir de um CSV ou JSON versionado no repositório e filtrado por componente curricular e ano/série. Não invente códigos BNCC: use apenas a lista importada.
- Na avaliação, mostrar um aviso quando houver questões sem habilidade, porque elas não entram no mapa de dificuldades.
- Permitir copiar o mapeamento de habilidades de outra avaliação com o mesmo número de questões.

### 2. Mapa de dificuldades por aluno
- Calcular, para cada aluno e cada habilidade, o percentual de acerto, o número de questões avaliadas (amostra) e a tendência entre as últimas avaliações. Use só as provas confirmadas.
- Classificar cada habilidade do aluno como **Dominada**, **Em desenvolvimento**, **Dificuldade** ou **Dados insuficientes**. Os limites ficam numa configuração única. Proposta inicial:
  - Dificuldade: abaixo de 50%;
  - Em desenvolvimento: de 50% a 74%;
  - Dominada: 75% ou mais;
  - Dados insuficientes: menos de 3 questões, para nunca rotular um aluno a partir de uma única questão.
- Coloque a lógica em funções puras em `features/learning/` (por exemplo `difficulty-map.ts`), com testes Vitest para limites, amostra mínima, questões anuladas e questões com várias habilidades.
- Se o volume de dados exigir, crie uma view ou RPC no Postgres que agregue por aluno e habilidade, para não puxar todas as respostas para o servidor Node. Ela deve respeitar a RLS (`security invoker`).

### 3. Painel do professor e da escola
- **Visão geral:** todas as turmas que o usuário pode ver, com a média de cada turma, as habilidades com mais dificuldade e o número de alunos em situação de dificuldade.
- **Visão da turma:** uma matriz de **alunos × habilidades** (heatmap) com as quatro classificações. Ordenar por nome ou por número de dificuldades, e filtrar por matéria, período e avaliação.
- **Visão do aluno:** o histórico de provas, o perfil de habilidades (pontos fortes e dificuldades), a evolução ao longo do tempo e um link para as observações e os planos de intervenção que já existem em `/dashboard/acompanhamento`.
- **Visão da escola** (coordenação, ou seja, `organization_admin`): comparar turmas, séries e matérias, e listar as habilidades com mais dificuldade na escola inteira.
- **Exportação:** CSV ou XLSX da matriz da turma, reaproveitando a dependência `xlsx` que já está no projeto.
- Reaproveite os componentes, tokens e o estilo de `app/dashboard/desempenho/page.tsx` e `features/learning/progress-chart.tsx`. Siga o `DESIGN.md`. A interface deve ser acessível: o heatmap precisa de rótulo em texto além da cor, e de navegação por teclado.

### 4. Cadastro de professores e visibilidade escolar
- **Na página Escola e equipe, a coordenação deve poder:**
  - cadastrar professores por convite por e-mail (fluxo que já existe), informando nome, e-mail, matérias e turmas;
  - vincular e desvincular professores das turmas, criando uma tabela `class_teachers (class_id, user_id, organization_id, subject, created_by, created_at)`;
  - mudar o papel de alguém para professor ou coordenação;
  - desativar o acesso de um professor sem apagar o histórico.
- **Regras de quem vê o quê** (decisão já confirmada pelo usuário: toda a escola vê os dados agregados, e o detalhe de cada aluno fica restrito à coordenação e aos professores vinculados à turma):
  - O professor vê as turmas que criou e as turmas a que foi vinculado em `class_teachers`.
  - Todo membro de uma organização do tipo `school` pode **ver** o painel consolidado da escola, mas só com dados agregados por turma e habilidade.
  - O detalhamento **por aluno** de uma turma é visível para a coordenação e para os professores vinculados àquela turma.
  - Só quem criou a avaliação, ou a coordenação, pode **editar** resultados e habilidades.
  - Contas pessoais (`kind = personal`) continuam privadas como hoje.
- Implementar essas regras em **RLS** numa nova migração em `supabase/migrations/` (seguindo o padrão de nome com timestamp), atualizando as políticas de `classes`, `students`, `answer_sheets`, `confirmed_question_results`, `exam_question_skills` e `exams`. Não confie só em filtros no código do app.
- **Privacidade (LGPD, dados de menores):**
  - não exponha nomes de alunos na visão agregada da escola;
  - registre em `audit_logs` quem mudou vínculos e papéis;
  - não envie dados de alunos para serviços externos nesta funcionalidade.

## Restrições

- Não altere o leitor de cartões nem o fluxo de correção.
- Toda consulta passa por `workspaceData()` e pela RLS. Use o cliente admin (`service role`) apenas onde ele já é usado, nos convites.
- Evite consultas em sequência dentro das páginas: use `Promise.all` e paginação (`fetchAll`, como em `desempenho`) e adicione `loading.tsx` nas rotas novas. O app roda no Render, longe do banco, e cada ida ao banco custa caro.
- As migrações precisam rodar tanto num banco vazio quanto num banco com dados. Faça o backfill de `class_teachers` a partir de `classes.created_by`.
- O texto da interface fica em português do Brasil, como no resto do app.

## Plano de entrega (um commit por etapa, todas verdes)

1. **Migração e RLS:** `class_teachers`, as novas políticas de visibilidade e a view ou RPC de agregação. Inclua testes de RLS com duas instituições, um professor vinculado, um professor não vinculado, a coordenação e uma conta pessoal.
2. **Funções puras do mapa de dificuldades**, com testes.
3. **Seletor de habilidades e importação da BNCC** na página do gabarito.
4. **Painel:** visão geral, turma (heatmap), aluno e escola, mais a exportação.
5. **Cadastro e gestão de professores** na página Escola e equipe.
6. **Revisão final:** `pnpm lint`, `pnpm typecheck` e `pnpm test` passando, e um roteiro manual de verificação no README ou na spec.

Antes de codar, escreva a spec em `docs/superpowers/specs/AAAA-MM-DD-habilidades-dificuldades-painel-escola-design.md`, com as decisões de modelo de dados, a matriz de permissões (papel × recurso × ação) e os limites de classificação. **Mostre a spec e espere aprovação.** A visibilidade dos dados individuais já está decidida (veja a seção 4). Pergunte antes de decidir qualquer outro ponto ambíguo.
