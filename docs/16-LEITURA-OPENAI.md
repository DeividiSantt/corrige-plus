# Upload e leitura experimental OpenAI

## Fluxo

1. O professor envia uma foto ao storage privado e cria um registro temporário no lote.
2. A rota autenticada confirma a organização, o autor do lote e a turma da avaliação. Avaliações de turma única continuam compatíveis; relações multiturma usam `exam_classes`.
3. O servidor baixa a foto por URL assinada curta e envia a imagem original à OpenAI Responses API. O navegador nunca recebe a chave da OpenAI.
4. A saída estruturada é validada; nome e respostas são guardados somente em `processing_files.ai_read_result`.
5. Uma nota preliminar pode ser calculada localmente pelo gabarito se todas as respostas estiverem claras e o gabarito completo. Nenhuma nota oficial ou cadastro de aluno é alterado.
6. O lote gera um PDF experimental separado. Questões incertas e nome não identificado aparecem com avisos para conferência.
7. A limpeza remove a foto e o resultado temporário depois da retenção configurada.

## Configuração

No `apps/web/.env.local` ou nas variáveis do serviço web hospedado:

```dotenv
OPENAI_API_KEY=...
OPENAI_MODEL=gpt-6-luna
```

Não prefixe a chave com `NEXT_PUBLIC_`. O modelo pode ser trocado por configuração server-side após validação de compatibilidade/custo. `gpt-6-luna` é a configuração atual do projeto.

## Limites

A leitura visual não garante acerto, especialmente em nomes manuscritos, sombra, marcações apagadas, rotação ou foto parcial. O resultado deve ser conferido antes do uso. Uma resposta marcada como ambígua/incerta não recebe alternativa inventada e impede a nota preliminar.

Fotos reais podem conter dados pessoais e são transmitidas à OpenAI quando o professor inicia a leitura. Confirme que esse tratamento é permitido. Testes automatizados usam mock, não enviam arquivos e não consomem créditos.
