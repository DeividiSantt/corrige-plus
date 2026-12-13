# Plano de implementação: atividades personalizadas e evolução da aprendizagem

Especificação aprovada: `docs/superpowers/specs/2026-10-19-atividades-personalizadas-e-evolucao-da-aprendizagem-design.md`

## Contexto do código existente

- O app é Next.js + Supabase/PostgreSQL; testes usam Vitest, validação de entrada usa Zod e PDFs já usam `jspdf`.
- `exam_questions` já guarda número, gabarito, valor e anulação, mas ainda não tem vínculo com habilidades.
- `answer_sheets` mantém cartão/aluno/prova e resultados consolidados. `detected_answers` tem unicidade por cartão e questão, mas é dado do fluxo temporário e pode ser limpo após a entrega/expiração.
- A confirmação manual em `apps/web/features/workspace/actions.ts` atualiza respostas, histórico de revisão e totais em operações sequenciais. A tabela `result_change_history` já existe e pode ser reutilizada; a nova persistência precisa ser atômica/idempotente para não deixar resultado e métricas divergentes.
- O acesso atual a turmas/provas é por criador e administrador da instituição. Não há hoje uma relação própria de professores atribuídos a uma turma; o MVP deve reutilizar o modelo existente e não abrir acesso geral a todos os professores da instituição.
- O leitor OpenAI atual usa chamadas server-side e mocks nos testes. Não adicionar uma segunda forma de chamar IA nem enviar identificadores de alunos ao provedor.
- A branch contém alterações pré-existentes do leitor de cartões. Antes de implementar, registrar baseline e preservar todos esses diffs; não formatar ou reverter arquivos sem relação.

## Etapa 1 — Fundamentos pedagógicos e resultados confiáveis

1. **Registrar baseline e delimitar integração**
   - Rever `git status` e o diff preexistente, especialmente `apps/web/features/workspace/actions.ts`, `apps/web/app/api/correction/dispatch/route.ts` e migrations recentes.
   - Executar testes/typecheck relevantes antes de editar. Evitar mudanças na rota de leitura OpenAI se não forem necessárias.

2. **Criar modelo de habilidades e vínculo com questões**
   - Adicionar migration para habilidades por instituição (descrição livre, código BNCC opcional) e relação N:N entre `exam_questions` e habilidades.
   - Incluir autoria, datas, índices e unicidade para impedir vínculos repetidos.
   - Aplicar FKs e RLS com isolamento por instituição e escopo de turma/avaliação; testar usuário de outra instituição e professor sem acesso à prova.

3. **Persistir resultados oficiais por questão**
   - Criar tabela durável de resultado confirmado, com chave lógica única `(answer_sheet_id, question_number)` e resultado elegível (`correct`, `incorrect`, `blank`, `multiple` ou `cancelled`), sem imagem nem alternativa bruta.
   - Copiar para essa tabela somente resultados do fluxo oficial finalizado/confirmado, não saída preliminar de IA, itens incertos ou revisão pendente.
   - Não depender de `detected_answers` após a purga de 24 horas. Definir FKs e comportamento de exclusão explícito para folha, aluno e instituição, compatíveis com retenção e exclusão administrativa.
   - Atualizar ou criar um RPC transacional para upsert do resultado, auditoria anterior/novo em `result_change_history` e sinalização dos agregados que precisam ser recalculados. A operação repetida deve ser idempotente.
   - Integrar a confirmação/revisão atual sem refatorar o fluxo inteiro. Permitir corrigir um resultado já confirmado pelo caminho autorizado, salvando auditoria e substituindo o mesmo registro, nunca criando uma segunda linha.

4. **Implementar cálculos puros e relatórios**
   - Criar funções TypeScript pequenas e testadas para percentual por questão, prova e habilidade.
   - Por questão/prova: `corretas / resultados confirmados elegíveis`; excluir anuladas e resultados ausentes/não confirmados; incluir em branco e múltiplas no denominador como não corretas.
   - Por habilidade: cada questão vale 1; se ligada a `n` habilidades, atribuir `1/n` a cada habilidade. Calcular percentual como peso fracionário correto dividido pelo peso fracionário confirmado; excluir anuladas e não confirmadas.
   - Retornar numerador, denominador e tamanho de amostra sempre junto ao percentual. Comparar entre provas somente em série por habilidade e data, sem colapsar avaliações diferentes num único score ou sugerir equivalência de dificuldade.
   - Criar consulta server-side filtrada por instituição/turma e páginas de evolução do aluno e desempenho da turma. Sugestões de alunos/grupo são recomendações para conferência do professor, não seleção automática definitiva.
   - Validar casos de questão sem habilidade, multi-habilidade, anulada, em branco, múltipla, resultado ausente, pequena amostra e recorreção.

## Etapa 2 — Biblioteca curricular e geração de atividades

1. **Biblioteca institucional e ciclo de vida do documento**
   - Criar metadados locais de documento curricular (instituição, título, etapa/série, disciplina, storage key, IDs OpenAI, estado, erro e datas) e bucket privado; permitir gestão por administrador e consulta por professores autorizados.
   - Manter um vector store por instituição. Guardar os IDs do provedor somente no backend; o navegador nunca escolhe `organization_id`, vector store ou documento sem validação local.
   - Implementar estados visíveis: `uploading`, `indexing`, `ready`, `failed`, `deletion_pending`, `deleted`. Somente `ready` e localmente `active` podem ser selecionados.
   - Em exclusão, primeiro marcar como indisponível localmente; depois remover da store e do Files API, e limpar armazenamento/metadados locais segundo política. Operação retentável/idempotente; se a API retornar conteúdo de documento inativo durante consistência eventual, descartar o trecho antes de construir o prompt. Não marcar como removido até confirmar a remoção no provedor.
   - Cobrir falha e retomada de upload/indexação/exclusão sem expor conteúdo de outras instituições.

2. **Payload privado e limite de custo**
   - Criar construtor server-side de contexto por allowlist: série/etapa, disciplina, habilidade, resumo agregado e adaptações; não passar IDs, nomes, matrículas, notas nominais, respostas individuais ou anotações individuais.
   - Limitar o tamanho de texto livre, comparar com identificadores conhecidos do grupo e detectar padrões óbvios (e-mail/telefone); bloquear conteúdo suspeito para edição, mostrar a prévia exata do payload e exigir confirmação do professor. Não chamar esse processo de anonimização garantida.
   - Definir com o responsável do piloto o teto mensal inicial por instituição e limite de requisições por professor antes de ligar a geração. Persistir uso de forma server-side e fazer verificação atômica antes da chamada; no limite, bloquear a chamada e informar o professor/administrador. Registrar consumo sem conteúdo de aluno.
   - Testar payload em modo offline/mocks e provar que dados pessoais e registros individuais não chegam à chamada OpenAI.

3. **Busca, geração e validação local**
   - Filtrar a biblioteca localmente por instituição, etapa/série, disciplina e estado; chamar File Search apenas no vector store da instituição validada.
   - Confirmar que cada fonte retornada ainda está ativa no banco antes de mostrar ou enviar seus trechos ao modelo. Exibir título e referência dos trechos efetivamente usados.
   - Adicionar rota server-side de geração, mantendo segredo OpenAI só no backend e reaproveitando o padrão de chamada HTTP/mock existente; não instalar SDK/dependência se o fluxo atual já cobre o necessário.
   - Usar schema Zod estrito para tipos de atividade, perguntas, alternativas, resposta correta/rubrica e IDs de fontes. Validar localmente contagem, opções A–E, chave correspondente, texto/rubrica discursiva e fonte ativa antes de liberar prévia/PDF.
   - Não fazer retry automático que gere cobrança oculta. Conteúdo inválido fica sinalizado e requer correção ou nova tentativa explícita.

4. **Interface de criação e exportação**
   - Adicionar área de atividades no dashboard com fluxo: turma → habilidade/prova e grupo confirmado pelo professor → tipos de questão e apoios → conferência/seleção de fontes → prévia do payload → geração → edição da atividade e gabarito → salvar/PDF.
   - Criar formulário com presets de adaptação e campo livre; não adicionar individualização por aluno nem correção das respostas das atividades.
   - Reutilizar componentes e `jspdf` já instalados. PDF do aluno não inclui gabarito; gabarito/rubrica é exportação separada para o professor.
   - Incluir estados de carregamento, limite de uso atingido, fonte indexando/indisponível, falha OpenAI, saída inválida e tentativa de exclusão pendente.

## Etapa 3 — Histórico e acompanhamento qualitativo

1. **Salvar e reutilizar atividade**
   - Persistir atividade, versões editáveis, parâmetros pedagógicos, referências, autoria e vínculos aos alunos selecionados.
   - Permitir reabrir, editar e reutilizar sem repetir a geração OpenAI quando o professor só estiver revisando conteúdo já salvo.
   - Marcar vínculo/aluno como planejado ou aplicado e aceitar anotação opcional de aplicação.

2. **Observações pedagógicas do aluno**
   - Adicionar registro opcional do professor ligado a aluno/turma, com habilidade e atividade opcionais, data/autor e campos livres orientadores: realizou, não realizou, demonstrou saber e precisou de apoio.
   - Aplicar escopo de classe existente (professor criador e administrador institucional) e RLS; não tornar visível a outros professores sem autorização da turma.
   - Exibir registros na trajetória do aluno separados visualmente e numericamente dos resultados de prova. Nunca converter uma observação em nota, acerto ou domínio automático.

3. **Retenção, exportação e remoção**
   - Persistir resultados e observações enquanto a instituição utilizar o serviço, seguindo a política institucional documentada; fornecer exportação e exclusão autenticadas/auditáveis para administradores.
   - Atualizar `docs/09-SEGURANCA-E-LGPD.md` e `docs/13-RETENCAO-E-ENTREGA-DE-RESULTADOS.md` antes de ativar persistência real, alinhando exclusão de dados, backups e arquivos externos.
   - Não habilitar piloto com dados reais até a instituição documentar finalidade, base legal, papéis, transparência, retenção e procedimento de direitos/exclusão, avaliando melhor interesse de crianças/adolescentes.

## Testes e verificação por etapa

- **Banco/RLS:** migrations aplicam em banco local limpo; `supabase db reset` + seed; leituras/escritas válidas para criador/admin e negadas para outra instituição e professor sem escopo.
- **Resultados:** confirmação persistida além da purga de imagem; repetir confirmação não duplica; recorreção atualiza o mesmo resultado, recalcula métricas e preserva anterior/novo; rollback atômico em falha.
- **Métricas:** validar fórmulas, denominadores, anuladas, em branco/múltipla, vínculos sem habilidade e distribuição igual de multi-habilidade.
- **Busca/privacidade:** índice separado por instituição, servidor ignora IDs de tenant do cliente, filtro de documento ativo descarta trecho stale, prompt não contém nome/matrícula/ID/anotação individual, limites são atômicos.
- **Geração:** respostas da API são mockadas; testar schema inválido, gabarito inconsistente, referência excluída, documento com falha, limite atingido, saída discursiva sem rubrica e edição sem regenerar.
- **Interface/PDF:** confirmar prévia editável, gabarito separado, atividade salva/reaberta, estado aplicada e observação sem efeito na nota.
- Em cada etapa executar testes relevantes; ao final rodar `pnpm test`, `pnpm lint`, `pnpm typecheck`, `pnpm build` e `pnpm supabase:reset` (ou o comando equivalente de banco local se a versão instalada exigir).
- Usar dados/documentos sintéticos e mocks. Não chamar OpenAI faturada nem testar com nomes, fotos ou resultados reais de alunos em suite automatizada.

## Riscos, decisões operacionais e limites

- **Revisão de resultado já confirmado:** a UI atual de revisão é centrada em itens pendentes. A implementação deve criar o caminho autorizado de reabertura/recorreção sem alterar silenciosamente a nota oficial e registrar o motivo conforme as regras atuais de auditoria.
- **Acesso por professor:** hoje o escopo de turma é criador/admin, não atribuição colaborativa a vários professores. O plano preserva isso; compartilhar turmas entre professores é um incremento separado caso seja requisito do piloto.
- **Quota:** valores concretos por instituição/professor dependem do orçamento do piloto e precisam ser definidos antes de liberar geração para professores.
- **OpenAI File Search:** remoção do índice é eventualmente consistente; a autorização e o estado local são sempre a barreira final, não o estado do provedor.
- **Privacidade/legal:** remoção de nomes não determina base legal nem garante anonimização; a instituição precisa documentar as responsabilidades e a avaliação aplicável antes do piloto com estudantes.
- **Deploy e serviços remotos:** não aplicar migrations remotas, não configurar chaves de produção e não fazer deploy sem pedido explícito separado.

## Ordem e gates

1. Revisar e aprovar este plano técnico.
2. Implementar a Etapa 1, validar migrations locais e segurança antes de criar histórico pedagógico permanente.
3. Revisar limites/custo do piloto e implementar Etapa 2 com OpenAI mockada nos testes.
4. Implementar Etapa 3, retenção, exportação, remoção e documentação de privacidade.
5. Rodar a verificação completa e revisar o diff para preservar alterações preexistentes. Deploy e migração remota continuam fora do escopo sem autorização separada.
