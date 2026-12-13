# Operação e validação

## Comandos

| Comando | Resultado esperado |
| --- | --- |
| `pnpm dev` | Next.js em `localhost:3000` |
| `pnpm dev:correction` | Alias do servidor web Next.js |
| `pnpm lint` | Nenhum erro ou warning |
| `pnpm typecheck` | `tsc --noEmit` sem diagnóstico |
| `pnpm test` | Testes web aprovados; OpenAI mockada |
| `pnpm build` | Bundle de produção criado |

## Falhas de leitura

1. Verifique se o processamento retornou `completed`, `review_required` ou uma falha técnica.
2. Revise nome e alternativas no lote; nomes ambíguos e bolhas incertas não devem ser usados sem conferência.
3. O botão de PDF exporta a leitura experimental do lote. Para não misturar com notas oficiais, ele não usa as páginas/tabelas de exportação de resultados cadastrados.
4. Se a falha for de configuração, confira `OPENAI_API_KEY` e `OPENAI_MODEL` no ambiente do servidor; nunca copie a chave para mensagens ou logs.
5. Testes automatizados usam mocks e não medem acurácia real. Compare as leituras com anotações humanas conferidas antes de usar em produção.

## Checklist antes de hospedar

Confirme migrações em banco de desenvolvimento, RLS entre organizações, chave secreta apenas no servidor, política de envio das imagens ao provedor externo, rotina de retenção e rollback pelo snapshot Git. Este projeto não executa deploy nem migração remota automaticamente.
