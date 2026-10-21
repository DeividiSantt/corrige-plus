# Plano de intervenção da turma a partir de PDF — desenho

Data: 2026-10-21

Status: desenho aprovado em conversa; aguardando revisão deste documento antes da implementação.

## Objetivo

Permitir que o professor envie um relatório pedagógico da turma em PDF e receba da OpenAI um plano de intervenção baseado no texto revisado pelo professor e no desempenho agregado das provas confirmadas da turma. O resultado orienta onde investir o trabalho pedagógico; não é diagnóstico nem decisão automática sobre domínio de alunos.

Este fluxo substitui, em `/dashboard/acompanhamento`, o formulário local de observações individuais que ainda não foi aplicado ao banco. Não substitui o histórico numérico das provas nem implementa, nesta etapa, a geração de atividades ou sequências didáticas.

## Decisões aprovadas

- A unidade do relatório e do plano é a turma, não um aluno nem um grupo individual.
- O professor escolhe a turma e fornece um PDF sem nomes ou outros identificadores de estudantes.
- O PDF é lido no navegador com `pdfjs-dist`, que já existe no projeto. O Corrige+ mostra o texto extraído numa prévia editável; o professor revisa e confirma que não há nomes antes de solicitar o plano.
- O arquivo original não é enviado ao servidor nem armazenado. Apenas o texto revisado é enviado temporariamente ao endpoint autenticado para a chamada da OpenAI; não deve ser persistido em banco, storage, logs ou telemetria.
- O MVP aceita PDF com texto selecionável. Arquivos digitalizados sem camada textual recebem uma mensagem explicando a limitação; OCR fica para uma etapa futura.
- A análise usa também métricas agregadas das provas confirmadas da turma, calculadas no servidor a partir dos dados oficiais. Não enviar nomes, matrículas, IDs de alunos, resultados por aluno, respostas individuais ou imagens.
- A IA retorna um plano estruturado e editável: resumo, prioridades, evidências agregadas, objetivos, estratégias/apoios, indicador de acompanhamento e prazo sugerido para reavaliar.
- O professor revisa e salva o plano. Podem existir vários planos históricos por turma; editar um plano altera seu conteúdo e `updated_at`, sem guardar o PDF ou o texto de origem.
- O banco persiste somente o plano final estruturado, turma, instituição, autoria e datas. O relatório textual original, ainda que editado, não é persistido.
- O acesso aos planos segue as regras atuais: criador da turma e administradores autorizados da instituição. Atribuição colaborativa de turma a outros professores não faz parte deste fluxo.
- A OpenAI é chamada exclusivamente no servidor usando a integração já existente (`OPENAI_API_KEY`, `OPENAI_MODEL` e Responses API). Não expor segredos no navegador nem reutilizar o endpoint/leitor de cartões como rota de geração.

## Fluxo principal

1. O professor abre Acompanhamento, seleciona uma turma autorizada e anexa um PDF.
2. O navegador valida tipo/tamanho básico e extrai texto. Se não houver conteúdo textual suficiente, explica que o arquivo parece escaneado e pede outro PDF textual.
3. O texto aparece em editor de prévia. O professor pode corrigir a extração e deve confirmar que não incluiu nomes, matrículas ou outros dados que identifiquem estudantes.
4. O servidor autentica a sessão, valida novamente a turma e o tamanho/formato do conteúdo. Rejeita padrões evidentes de dados pessoais (por exemplo e-mail, telefone ou CPF); essa verificação não é apresentada como detecção garantida de nomes.
5. O servidor consulta resultados de provas confirmadas e questões/habilidades vinculadas para aquela turma, aplica as regras já definidas para anuladas, respostas elegíveis, denominadores e peso igual de questões com várias habilidades e monta somente agregados.
6. O servidor envia à OpenAI o texto revisado e minimizado, metadados pedagógicos não identificáveis da turma e os agregados. O endpoint não aceita métricas nem escopo institucional definidos pelo navegador.
7. A resposta estruturada é validada localmente. Conteúdo inválido ou sem evidência suficiente não é salvo como plano confiável; mostra-se erro e não há retry automático com custo oculto.
8. O professor revisa/edita e salva. O plano aparece no histórico da turma e pode ser reaberto para consulta/edição.

## Estrutura do plano gerado

- **Síntese:** leitura geral do relatório e dos dados disponíveis, sem citar pessoas.
- **Prioridades:** temas/habilidades a trabalhar, com evidência que indique se veio do PDF ou dos agregados de prova e, quando disponível, quantidade e denominador.
- **Objetivos:** resultados de aprendizagem observáveis para a turma.
- **Ações e apoios:** estratégias concretas que o professor pode executar, inclusive apoios pedagógicos gerais.
- **Acompanhamento:** evidências que o professor pode observar/registrar e prazo sugerido para reavaliar.

Quando houver pouca amostra, habilidade não vinculada, relatórios contraditórios ou ausência de resultados confirmados, a interface deve declarar a limitação em vez de inventar evidência ou produzir certeza indevida. O modelo não rotula domínio/não domínio automaticamente, não diagnostica e não substitui a decisão do professor.

## Dados e autorização

Adicionar uma tabela conceitual `class_intervention_plans` com `id`, `organization_id`, `class_id`, `created_by`, `title`, `plan` (`jsonb` validado pelo servidor), `created_at` e `updated_at`. Não armazenar chave de OpenAI, arquivo PDF, texto extraído nem dados pessoais de estudantes. Cada nova geração cria um plano; edição atualiza o mesmo registro.

RLS deve permitir leitura e alteração somente quando a turma pertence à instituição indicada e o usuário é criador da turma ou administrador da instituição, seguindo `teacher_ownership_rls`. Criação exige `created_by = auth.uid()` e vínculo turma/instituição autorizado. Exclusão segue o escopo administrativo e as políticas de retenção aprovadas. Ações server-side validam os mesmos vínculos; RLS permanece como segunda barreira.

As métricas são agregadas no servidor com resultados de `confirmed_question_results` e `exam_question_skills`. O payload usa contagens e taxas por avaliação/habilidade, sem arrays por aluno. Questões anuladas não entram no denominador; respostas em branco e múltiplas contam como não corretas; habilidades múltiplas dividem o peso da questão igualmente. Provas diferentes são apresentadas como série cronológica, sem presumir equivalência de dificuldade.

## Interface e falhas

- Filtro/seleção de turma, envio de PDF, prévia textual editável e confirmação explícita de ausência de identificadores.
- Estados visíveis para leitura, texto vazio/escaneado, extração falha, dado pessoal evidente, geração em andamento, limite/serviço indisponível, saída inválida, salvamento e histórico vazio.
- Histórico lista data, autoria e título por turma; o conteúdo pode ser editado e salvo.
- Não apresentar o plano como atividade pronta para impressão. Geração de atividades, sequência didática e PDF imprimível continuam sendo fase posterior que poderá usar o plano como contexto.
- Não chamar a API se não houver chave/configuração, autorização da turma, texto revisado, confirmação do professor ou limite de uso disponível.

## Segurança, custo e retenção

- Nunca enviar o PDF original; usar somente texto revisado e confirmação explícita. Regex para padrões conhecidos complementa, mas não substitui, a conferência do professor.
- Filtrar PII conhecida no backend, limitar tamanho do texto, validar payload por allowlist e não registrar texto/payload em logs.
- Comparar texto de entrada e plano editado com nomes de estudantes conhecidos da turma; se identificar correspondência, pedir remoção antes de enviar/salvar. Essa checagem e padrões de CPF/e-mail/telefone reduzem risco, mas não garantem que todo nome seja detectado; a conferência do professor continua necessária.
- Enviar somente métricas agregadas derivadas server-side; proibir nomes, matrículas, identificadores e resultados individuais.
- Aplicar limite de chamadas por professor e teto institucional antes do piloto; a chamada deve ser explícita, sem retry automático.
- Planos permanecem enquanto a instituição usar o serviço e seguem as opções administrativas de exportação/exclusão. Não persistir o relatório-fonte. A instituição ainda deve documentar finalidade, base legal, papéis, transparência e procedimento de direitos antes do piloto com dados reais.

## Critérios de aceitação

- O professor consegue selecionar uma turma e importar PDF textual; PDF escaneado recebe orientação clara e não chama a OpenAI.
- O texto extraído pode ser revisado, editado e confirmado antes do envio.
- Sem confirmação ou com padrão identificável evidente, a geração é bloqueada.
- A IA recebe apenas texto revisado e dados agregados das provas confirmadas, sem qualquer identificador ou resultado por aluno.
- A saída cumpre o esquema do plano, distingue evidências do PDF e das avaliações, e apresenta limitações quando dados são insuficientes.
- O professor pode editar e salvar o plano; planos aparecem no histórico da turma e podem ser consultados depois.
- O PDF original e o texto extraído não são enviados, persistidos ou registrados em logs; somente o plano editado e metadados de autoria/turma/data ficam no banco.
- RLS e ações server-side impedem acesso entre instituições e por professor sem acesso à turma.
- Testes usam PDF e conteúdo sintéticos e mocks de OpenAI; não executam chamadas pagas nem dados de estudantes reais.

## Fora desta etapa

- OCR de documentos digitalizados.
- Guardar PDFs/texto-fonte, integração File Search ou biblioteca curricular.
- Gerar atividades, provas, sequências didáticas ou arquivos PDF imprimíveis.
- Observações qualitativas individuais, diagnósticos automáticos ou notas derivadas de evidências qualitativas.
- Compartilhamento de turma entre professores além do modelo de criador/admin já existente.
