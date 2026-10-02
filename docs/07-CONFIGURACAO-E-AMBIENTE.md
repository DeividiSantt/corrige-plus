# Configuração e ambientes

Para desenvolvimento, copie `apps/web/.env.example` para `apps/web/.env.local`. Nunca coloque segredos em arquivos versionados ou em variáveis com prefixo `NEXT_PUBLIC_`.

| Variável | Consumidor | Sensível | Finalidade |
| --- | --- | --- | --- |
| `NEXT_PUBLIC_APP_URL` | Web | Não | URL canônica usada em callbacks |
| `NEXT_PUBLIC_SUPABASE_URL` | Web | Não | Endpoint do Supabase |
| `NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY` | Navegador/Web | Não | Chave pública protegida por RLS |
| `SUPABASE_SERVICE_ROLE_KEY` | Servidor | Sim | Operações administrativas do servidor, quando necessárias |
| `OPENAI_API_KEY` | Servidor | Sim | Chamada visual à OpenAI |
| `OPENAI_MODEL` | Servidor | Não | Modelo de visão; padrão `gpt-6-luna` |

A chave OpenAI não pode ser exposta ao cliente nem registrada em logs. Em hospedagem, configure-a pelo painel de variáveis secretas do serviço web. No Render, `render.yaml` declara `OPENAI_API_KEY` como valor a preencher manualmente (`sync: false`).

As chamadas que processam imagens reais enviam o arquivo original ao serviço OpenAI. Verifique a política de privacidade/consentimento aplicável antes de processar dados de alunos. `store: false` é usado na Responses API, mas não substitui a avaliação de privacidade do provedor.

Para Supabase hospedado, use projeto separado por ambiente e aplique migrações de forma deliberada. Não vincule nem altere um projeto remoto sem conferir o `project-ref`.
