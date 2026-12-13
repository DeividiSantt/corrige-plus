# Plano: leitura de cartões com OpenAI

Especificação aprovada: `docs/superpowers/specs/2026-10-02-leitura-de-cartoes-com-openai-design.md`.

## Etapas

1. [x] **Mapear contratos atuais e evitar colisões** — rever diffs já existentes em pipeline, rota web e migrações; preservar trabalhos anteriores.
2. [x] **Adicionar leitor OpenAI isolado** — Responses API server-side, Structured Outputs estrito e configuração por ambiente; mocks sem chamadas pagas.
3. [x] **Preparar recortes anônimos** — usar somente a grade de respostas alinhada, excluindo cabeçalho e QR; validar geometria, dimensões e limites.
4. [x] **Ligar o leitor ao pipeline por modo configurável** — manter OpenCV como padrão/rollback; QR local; falha de QR não bloqueia respostas nem inventa identidade.
5. [x] **Persistência e revisão** — rastrear origem; confiança nullable; toda resposta OpenAI fica candidata `uncertain`, sem nota até revisão humana; exportações suprimem notas e estatísticas de cartões não finalizados.
6. [x] **Avaliação e regressão local** — 37 testes Python passam; TypeScript passa; testes web completos têm 4 falhas preexistentes de mock de router no importador de alunos. Sem chave, não foram feitas chamadas pagas nem avaliação de acurácia/custo real.
7. [x] **Entrega segura** — configuração e migration documentadas; leitor OpenCV continua padrão; nenhum deploy executado.

## Critérios de saída

- Sem chave OpenAI ou com modo legado, o leitor OpenCV atual continua funcionando.
- Com modo OpenAI, somente recortes de respostas de geometria válida podem ser enviados; nenhum token QR ou identificador é enviado.
- Saídas são estruturalmente validadas; estados ambíguos e erros ficam para revisão.
- QR válido/ausente não altera o processo visual de leitura; ausência de QR exige seleção manual.
- Gabarito e nota permanecem sob cálculo determinístico do app.
- Testes existentes e novos passam; nenhum teste automatizado chama serviço pago.
