# Plano de implementação: leitura de cartões somente pela OpenAI

Design aprovado: `docs/superpowers/specs/2026-10-02-openai-only-card-reading-design.md`
Snapshot de recuperação: branch `backup/pre-openai-reader-20261002`, commit `8fc7f28`.

## Tarefas

1. [x] **Leitor visual server-side**
   - Criar módulo TypeScript isolado que envia a foto original à Responses API.
   - Solicitar nome impresso e um estado/alternativa por questão, sem ler QR como identidade.
   - Validar estritamente número de questões, alternativa permitida, enum de estado e ausência/ambiguidade; nunca completar lacunas por suposição.
   - Ler `OPENAI_API_KEY` e `OPENAI_MODEL` apenas no servidor e usar `store: false`.
   - Testar construção da chamada e parser com mocks, sem chamada faturada.

2. [x] **Persistência temporária e cálculo preliminar**
   - Adicionar `ai_read_result` (JSONB, nullable) a `processing_files` em nova migração.
   - Persistir nome, respostas, estado e nota preliminar somente no arquivo/lote.
   - Calcular a nota localmente pelo gabarito apenas quando a leitura necessária estiver completa; não gravar em `answer_sheets` ou `detected_answers`.
   - Ajustar a rotina de limpeza para apagar também `ai_read_result` ao expirar o arquivo.
   - Testar gabaritos, estados incertos e limpeza/retention.

3. [x] **Despacho e erro de turma**
   - Refatorar `apps/web/app/api/correction/dispatch/route.ts` para manter sessão, organização, propriedade e claim, mas enviar a imagem original direto ao leitor OpenAI.
   - Não chamar leitor OpenCV/QR, nem fazer lookup de aluno/cartão; salvar resultado e estado do arquivo.
   - Corrigir a validação de turma: aceitar vínculo legado quando `batch.class_id === exams.class_id`, consultar `exam_classes` para multiturma e distinguir erro de banco/migração de incompatibilidade real.
   - Adicionar testes unitários para turma legada, multiturma e falha da relação.

4. [x] **Relatório PDF do lote**
   - Expor `ai_read_result` somente no carregamento autorizado dos arquivos do lote.
   - Adicionar ação separada de exportação em PDF, sem alterar a exportação oficial.
   - Incluir nome lido (ou não identificado), alternativas por questão, nota preliminar quando válida e avisos de incerteza/erro.
   - Testar geração/conteúdo de múltiplos cartões e ausência de vínculo a aluno.

5. [x] **Retirar serviço antigo do repositório**
   - Após testes da rota e PDF, remover `services/correction-api` versionado e referências de runtime OpenCV nos scripts, Docker Compose, configuração de ambiente e documentação.
   - Manter backend Next.js e não remover dados/telas/tabelas de alunos, cartões ou exportação oficial.
   - Atualizar instruções para a chave OpenAI no ambiente do Next. Durante a transição, não apagar o `.env` local ignorado do usuário; preservar possibilidade de importar a configuração sem exibir a chave ou adicionar segredos ao Git.
   - Não fazer deploy nem aplicar migração em banco remoto.

6. [x] **Verificação local**
   - Executar testes novos e existentes, typecheck, lint e build do app web.
   - Fazer smoke test local somente com imagem autorizada pelo usuário e chave já configurada; não usar fotos da conversa como fixture nem enviar para fora como parte de testes automatizados.
   - Registrar limitações quando não for possível comprovar acurácia real sem um conjunto anotado manualmente.

## Resultado desta implementação

- `pnpm test`: 17 arquivos e 103 testes aprovados; as chamadas OpenAI são mockadas.
- `pnpm lint`, `pnpm typecheck` e `pnpm build`: aprovados.
- A configuração local antiga em `services/correction-api/.env` e artefatos ignorados foram preservados; `pnpm dev` reutiliza as variáveis sem copiá-las ao Git ou imprimi-las.
- Nenhuma chamada faturada à OpenAI, migração remota ou deploy foi executado. A migration `202610020019_ai_read_result.sql` precisa ser aplicada no banco do ambiente antes de processar lotes nele.
- A acurácia com fotos reais ainda depende de comparação humana e autorização de privacidade para enviar essas fotos à OpenAI.
