# Leitura experimental por IA

O processamento atual é uma rota server-side do Next.js, não um serviço OpenCV separado. Ela verifica sessão, organização, turma e arquivo temporário; então envia a imagem original para a OpenAI Responses API usando `OPENAI_API_KEY` e `OPENAI_MODEL` no servidor.

A resposta estruturada é validada antes de persistir. Questões legíveis recebem uma alternativa; questões em branco, múltiplas ou incertas têm estados explícitos. O QR é ignorado para identidade. O modelo nunca associa um nome transcrito ao cadastro de alunos.

A pontuação é calculada localmente pelo gabarito da avaliação, fica marcada como preliminar e não altera `answer_sheets` ou `detected_answers`. O PDF do lote é distinto da exportação oficial.

O endpoint usa `store: false`; ainda assim, o arquivo original é transmitido ao provedor OpenAI para análise. Considere privacidade e autorização dos dados antes de processar fotos reais. Não registre chaves, tokens QR, URLs assinadas, nomes ou imagens em logs.

Os testes de contrato mockam a Responses API. A qualidade deve ser medida com cartões anotados manualmente, estratificados por imagem nítida, inclinada, apagada, sombra e rotação. Não use resultados automáticos prévios como gabarito de avaliação.
