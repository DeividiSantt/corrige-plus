# CORRIGE+

Aplicação para organizar avaliações e fazer uma leitura experimental de cartões-resposta fotografados. No fluxo atual, o backend Next.js envia a imagem original à OpenAI, apresenta as respostas e o nome que a visão conseguiu ler e permite exportar um PDF por lote. Essa leitura é preliminar: não identifica o aluno cadastrado e não altera notas oficiais.

## Arquitetura

- `apps/web`: Next.js, interface e rota server-side que acessa Supabase e OpenAI.
- `packages/config` e `packages/shared-types`: contratos compartilhados.
- `supabase`: esquema, políticas RLS, migrações e funções de limpeza.
- `docs`: arquitetura, operação, privacidade e decisões do produto.

O leitor OpenCV/API separada foi retirado do fluxo atual. O ponto de recuperação está na branch `backup/pre-openai-reader-20261002` (commit `8fc7f28`).

## Configuração local

Use Node.js 22+ e pnpm 11. Copie `apps/web/.env.example` para `apps/web/.env.local` e configure Supabase e `OPENAI_API_KEY`. `OPENAI_API_KEY` é segredo de servidor; nunca use o prefixo `NEXT_PUBLIC_`. O modelo pode ser definido em `OPENAI_MODEL` (padrão `gpt-6-luna`).

Instale as dependências e inicie a aplicação:

```bash
pnpm install
pnpm dev
```

O app abre em `http://localhost:3000`. O comando `pnpm dev:correction` agora é um alias do servidor Next.js; não há serviço Python separado.

## Migrações

O novo relatório salva a leitura em `processing_files.ai_read_result`, separada das tabelas oficiais de resultados. Antes de testar com um banco Supabase, aplique as migrações pendentes no ambiente escolhido, começando por desenvolvimento. Nenhuma migração remota é aplicada automaticamente por este repositório.

## Verificação

```bash
pnpm lint
pnpm typecheck
pnpm test
pnpm build
```

Os testes automatizados usam respostas simuladas e não consomem créditos da OpenAI. Imagens reais enviadas pelo professor são transmitidas ao serviço OpenAI pelo backend; confirme que isso é permitido para os dados dos alunos antes de usá-las. A visão pode errar, principalmente em fotos inclinadas, apagadas ou com sombra: confira avisos no PDF.

## Recuperação

Para voltar à versão anterior, consulte a branch de snapshot acima. Não aplique `git reset --hard` no estado atual; use uma operação Git controlada após avaliar as alterações.

Consulte [`docs/README.md`](./docs/README.md) para a documentação técnica.
