# Arquitetura atual

```text
Navegador ── sessão Supabase ──► Next.js (apps/web)
                                      ├── Supabase Auth/PostgreSQL/Storage
                                      └── OpenAI Responses API (visão)
```

O servidor Next.js autentica o professor, valida organização e turma, cria uma URL assinada curta para a imagem no bucket privado, baixa o original e o envia à Responses API. A chave OpenAI só existe no servidor. A chamada usa `store: false`.

## Leitura e identidade

- A OpenAI lê visualmente o cabeçalho e as marcações das questões; QR, token e cadastro de aluno não participam da identificação.
- A leitura, o nome transcrito e a nota preliminar ficam em `processing_files.ai_read_result`, sujeita à mesma política RLS da organização.
- O relatório PDF é próprio do lote e não é a exportação oficial.
- O fluxo não lê nem altera `answer_sheets`, `detected_answers`, cadastro de alunos, resultados oficiais ou histórico de notas.
- Questões apagadas, múltiplas ou incertas ficam sinalizadas. A nota preliminar só é calculada localmente quando o gabarito está disponível e não há respostas incertas; sempre requer conferência humana.
- Sem nome claramente legível, o sistema indica “não identificado” ou “nome ambíguo”; nunca associa uma pessoa automaticamente.

## Privacidade e segurança

As fotos podem conter dados pessoais. Quando o usuário processa um lote, a imagem original é enviada do servidor do app ao serviço OpenAI configurado. Testes automatizados não fazem chamadas externas. Confirme a permissão para esse tratamento antes de usar imagens reais. Tokens QR e URLs assinadas não são incluídos nos logs.

O banco aplica isolamento por `organization_id` via RLS; a rota também valida propriedade do lote e avaliação/turma antes de buscar a imagem. Imagens e resultados são temporários, conforme a política de retenção e a rotina de limpeza. `ai_read_result` é apagado junto com o arquivo vencido ou removido.

## Rollback

A antiga API OpenCV não está mais no caminho de execução. Seu estado anterior está preservado em `backup/pre-openai-reader-20261002` no commit `8fc7f28`. A restauração deve ser feita como uma operação Git explícita; não descartar alterações do branch atual.
