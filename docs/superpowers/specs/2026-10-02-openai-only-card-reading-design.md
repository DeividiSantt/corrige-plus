# Leitura de cartões-resposta pela OpenAI — desenho

Data: 2026-10-02  
Status: aguardando revisão da usuária

## Objetivo

Trocar, para os testes atuais, a leitura do cartão-resposta baseada no serviço OpenCV por leitura visual direta da foto original pela OpenAI. A pessoa poderá exportar um PDF por lote com os nomes transcritos e as respostas reconhecidas, sem associar esses nomes aos alunos cadastrados nem lançar notas nos resultados oficiais.

O erro “Esta turma não está associada à avaliação deste lote” também precisa deixar de bloquear os testes válidos. Esse erro acontece na validação da rota web e é independente do reconhecimento visual.

## Decisões aprovadas

- Usar OpenAI Vision para ler o cartão completo; não depender de detecção de cantos, transformação de perspectiva, QR ou leitura de bolhas por OpenCV.
- Remover o serviço separado `services/correction-api` do fluxo de correção após o novo fluxo estar coberto pelos testes. Manter uma rota server-side no Next.js para autenticação, acesso ao arquivo, chamada da OpenAI e persistência; a chave da OpenAI nunca vai ao navegador.
- A OpenAI pode transcrever o nome impresso no cabeçalho. Esse texto será exibido no relatório como reconhecido pela IA, sem correspondência automática com `students`, `answer_sheets` ou QR.
- A IA reconhece as alternativas marcadas e classifica cada questão como `marked`, `blank`, `multiple` ou `uncertain`. O sistema calcula uma nota preliminar comparando respostas marcadas com o gabarito da avaliação selecionada.
- O relatório pode ser exportado mesmo com cartões ou questões incertos; esses itens serão sinalizados. Não se calcula nota numérica para um cartão quando a leitura necessária estiver incompleta ou inválida.
- A exportação é um relatório do lote, separado de “Exportar notas” oficial. Nesta fase nenhuma nota nem vínculo de estudante é criado ou atualizado.
- Não fazer deploy durante esta etapa. Usar imagens sintéticas e chamadas OpenAI simuladas nos testes; nenhuma foto real dos anexos desta conversa será enviada para serviços externos como fixture de teste.
- Preservar o estado anterior em Git antes de remover o serviço antigo. Snapshot já criado em `backup/pre-openai-reader-20261002`, commit `8fc7f28`.

## Arquitetura e fluxo

1. A tela de correção continua exigindo avaliação e turma para compor o lote e localizar seu gabarito. A turma não é usada para vincular os resultados lidos a alunos.
2. A rota server-side valida sessão, organização, propriedade do lote/arquivo, avaliação e associação de turma; cria uma URL temporária para a imagem e invoca o serviço de leitura OpenAI do próprio backend Next.js.
3. A rota baixa a imagem original e a envia à Responses API como imagem, sem normalização geométrica OpenCV. A instrução pede apenas transcrição visual: nome impresso e marcações por número de questão, ignorando o conteúdo do QR.
4. A resposta usa JSON Schema estrito e validação adicional local. Questões ausentes, duplicadas, fora da quantidade, alternativas inválidas ou estado incompatível falham como leitura inválida; nunca se completa a resposta por inferência.
5. O cálculo preliminar é determinístico no sistema, usando o gabarito e os valores de cada questão. Questões `uncertain` ou `multiple`, erros de modelo e leituras incompletas não geram nota final; o relatório indica revisão necessária.
6. O resultado da IA é salvo por `processing_file` como dado temporário do lote, respeitando as políticas de retenção existentes. O dado inclui nome transcrito, respostas por questão, estado de leitura e nota preliminar opcional. Ele não cria `answer_sheets`, `detected_answers` oficiais, associação a `student_id` ou alteração de notas cadastradas.
7. A tela de detalhes do lote oferece “Exportar leitura da IA em PDF”. O relatório é separado da exportação oficial e inclui cada cartão processado, nome exatamente como lido (ou “não identificado”), respostas, nota preliminar quando válida e sinalizações de incerteza/erro.

## Remoção e recuperação do serviço antigo

`services/correction-api` é o serviço OpenCV que será removido do caminho de execução e, após a substituição verificada, de seu diretório versionado. A rota Next.js permanece como backend mínimo seguro. A remoção não inclui tabelas de alunos/cartões existentes nem exportações oficiais. A recuperação do estado anterior deve usar o snapshot nomeado, nunca `git reset --hard` nem descarte amplo de mudanças.

## Correção da validação da turma

A rota atual consulta `exam_classes`, mas ignora o erro da consulta e devolve a mesma mensagem quando não encontra linha. A migração `202610010017_exam_classes.sql` cria e preenche essa relação; o ambiente publicado já apresentou ausência da relação. A correção deve:

- tratar erro de banco/esquema como falha técnica explícita, não como turma incompatível;
- aceitar a turma legada quando `processing_batches.class_id` corresponde a `exams.class_id`;
- para avaliações com múltiplas turmas, validar a relação `exam_classes` e exigir a migração aplicada;
- preservar a validação de organização e não permitir associação cruzada de avaliação/turma.

Aplicar migrações no banco remoto e fazer deploy são passos separados e ficam fora deste desenho/etapa local até solicitação explícita.

## Dados, privacidade e falhas

- A imagem integral pode conter nome de aluno e QR. Ela será enviada pelo servidor à API OpenAI somente como parte do fluxo de correção solicitado; não registrar imagem, chave, token QR, URL assinada, nome ou resposta pessoal em logs.
- Não tentar decodificar, persistir ou usar o conteúdo do QR. Não usar o texto visual do QR como identidade.
- Usar `store: false` na chamada, limitar timeout/tamanho já aceito pelo upload e não repetir automaticamente chamadas que possam duplicar custo, exceto em falhas transitórias claramente seguras.
- Falha de configuração, indisponibilidade, recusa, resposta inválida e leitura incerta devem produzir estados distintos e não gerar relatório com nota inventada.
- A OpenAI pode errar em imagem inclinada, texto pequeno, baixo contraste ou bolhas parcialmente preenchidas. A exportação identifica a leitura como preliminar e torna a incerteza visível; não promete acerto perfeito.

## Avaliação e testes

Antes de desativar o serviço antigo:

- adicionar testes unitários para parser/validador do JSON, respostas incompletas, nome ausente, marcações múltiplas, questão em branco e questão incerta;
- testar a rota com chamadas OpenAI simuladas: imagem original enviada, chave só server-side, nenhum uso de `student_id` e resultado salvo por arquivo;
- testar cálculo preliminar contra gabaritos sintéticos e PDF com vários nomes, sem nome legível, respostas incertas e nota não calculável;
- cobrir a validação de turma para avaliação legada, avaliação multi-turma, linha ausente e erro de consulta/migração;
- executar os testes da API web e o type-check/build do projeto local.

Para estimar a qualidade do modelo, preparar depois um conjunto autorizado e conferido manualmente, separado por condições de imagem (nítida, inclinada, escura, apagada, colorida). Medir acurácia por questão, acurácia de cartão completo, taxa de nome transcrito corretamente, taxa de abstenção em cartões incertos e custo médio. Não usar respostas de correções automáticas anteriores como ground truth.

## Critérios de aceitação

- Um lote válido pode ser processado sem chamar o serviço OpenCV.
- Nome e respostas da OpenAI ficam disponíveis para o PDF mesmo sem QR e sem cadastro correspondente.
- Nenhum resultado da IA é gravado como nota oficial nem vinculado a estudante.
- Conteúdo inválido ou incerto não é convertido em uma resposta ou nota aparentemente segura.
- O erro de turma distingue incompatibilidade real de migração/consulta indisponível.
- O PDF de lote não mistura resultados preliminares com a exportação oficial.
- O estado anterior pode ser recuperado da branch/commit de snapshot.

## Fora de escopo

- Associação automática ou manual dos nomes transcritos aos alunos cadastrados.
- Decodificação do QR.
- Revisão humana por questão e publicação oficial de nota.
- Remoção das telas/tabelas de alunos, cartões ou exportação oficial.
- Deploy ou aplicação de migrações no banco publicado.
