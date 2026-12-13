# Habilidades por questão, mapa de dificuldades e painel da escola

Data: 2026-12-12 · Origem: `docs/prompts/2026-12-09-habilidades-dificuldades-painel-escola.md`

## Decisões

- **Visibilidade (confirmada pelo usuário):** toda a escola vê agregados por turma e habilidade, sem nomes de alunos. O detalhe por aluno é visível apenas para a coordenação e para professores vinculados à turma. Contas pessoais continuam privadas.
- **Vínculo professor–turma:** a nova tabela `class_teachers` complementa `classes.created_by`. O criador da turma continua com acesso total, e o vínculo dá **leitura** dos dados da turma (alunos, folhas, resultados confirmados e avaliações aplicadas a ela). A edição continua restrita ao criador da avaliação e à coordenação.
- **Acesso desativado:** `organization_memberships.status` (`active` ou `inactive`). Membros inativos perdem o acesso pela RLS (`has_organization_access` e `has_organization_role` passam a exigir `active`), e o histórico é mantido.
- **Agregados da escola:** a RPC `school_learning_overview(org)` é `security definer` e retorna apenas números por turma e habilidade, sem identificar alunos. Exige ser membro ativo de uma organização `kind = 'school'`. O número de alunos em dificuldade é contado, nunca listado.
- **Matriz da turma:** a RPC `class_skill_results(class_id)` é `security invoker`, então a RLS limita a quem pode ver a turma. Ela devolve uma linha por aluno × habilidade × avaliação, com acertos ponderados. A classificação e a tendência são calculadas em TypeScript (`features/learning/difficulty-map.ts`).
- **BNCC:** não versionamos a lista oficial (evita códigos inventados ou desatualizados). A coordenação importa um CSV `codigo;descricao` com a lista oficial, e as habilidades vão para o catálogo `learning_skills`.

## Classificação

Os limites ficam em `DIFFICULTY_THRESHOLDS`:

| Situação | Regra |
|---|---|
| Dados insuficientes | menos de 3 questões avaliadas |
| Dificuldade | abaixo de 50% |
| Em desenvolvimento | de 50% a 74% |
| Dominada | 75% ou mais |

Questões anuladas não contam. Uma questão com *n* habilidades vale 1/*n* para cada uma (mesma regra de `calculateSkillAccuracy`). A tendência compara a avaliação mais recente com a média das anteriores, com tolerância de ±10 pontos percentuais.

## Matriz de permissões

| Recurso | Criador | Professor vinculado | Outro professor da escola | Coordenação |
|---|---|---|---|---|
| Turma, alunos, folhas e resultados (leitura) | ✔ | ✔ | — | ✔ |
| Editar resultados e habilidades da avaliação | ✔ (criador da avaliação) | — | — | ✔ |
| Agregados da escola | ✔ | ✔ | ✔ | ✔ |
| Vincular professores, mudar papel, desativar | — | — | — | ✔ |

## Telas

- `/dashboard/habilidades`: visão geral com as turmas visíveis, a média de cada uma, as habilidades mais críticas e os alunos em dificuldade.
- `/dashboard/habilidades/turma/[classId]`: heatmap de alunos × habilidades, com filtros, ordenação e exportação XLSX.
- `/dashboard/habilidades/aluno/[studentId]`: histórico, perfil de habilidades e evolução.
- `/dashboard/habilidades/escola`: comparação entre turmas e habilidades críticas da escola (somente agregados).
- `/dashboard/escola`: convite com turmas, vínculo e desvínculo de professores, papel e desativação.
- Gabarito: seletor de habilidades com busca no catálogo, aviso de questões sem habilidade, cópia de mapeamento e importação de CSV da BNCC.

## Verificação manual

1. Como coordenação, importe o CSV da BNCC e vincule as habilidades a uma prova pelo seletor.
2. Confirme as provas e abra `/dashboard/habilidades/turma/...`. A matriz deve aparecer com as classificações.
3. Vincule o professor B à turma. B vê a turma e os alunos, mas não consegue editar o gabarito.
4. O professor C, sem vínculo, vê só `/dashboard/habilidades/escola`, sem nomes de alunos.
5. Desative C. Ele perde o acesso à escola, e o histórico continua.
