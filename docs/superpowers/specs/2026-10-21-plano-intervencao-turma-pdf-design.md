# Plano de intervenção da turma a partir de PDF — desenho

Data: 2026-10-21

Status: revisão técnica aprovada com ajustes; aguardando nova revisão deste documento antes da implementação.

## Objetivo

Permitir que o professor envie um relatório pedagógico da turma em PDF e receba da OpenAI um plano de intervenção baseado no texto revisado pelo professor e no desempenho agregado das provas confirmadas da turma. O resultado orienta onde investir o trabalho pedagógico; não é diagnóstico nem decisão automática sobre domínio de alunos.

Este fluxo substitui, em `/dashboard/acompanhamento`, o formulário local de observações individuais que ainda não foi aplicado ao banco. Não substitui o histórico numérico das provas nem implementa, nesta etapa, a geração de atividades ou sequências didáticas.

## Decisões aprovadas

- A unidade do relatório e do plano é a turma, não um aluno nem um grupo individual.
- O professor escolhe a turma e fornece um PDF sem nomes ou outros identificadores de estudantes.
- O PDF é lido no navegador com `pdfjs-dist`, que já existe no projeto. O Corrige+ mostra o texto extraído numa prévia editável; o professor revisa e confirma que não há nomes antes de solicitar o plano.
- O arquivo original não é enviado ao servidor nem armazenado. Apenas o texto revisado é enviado temporariamente ao endpoint autenticado para a chamada da OpenAI; não deve ser persistido em banco, storage, logs ou telemetria.
- O MVP aceita PDF com texto selecionável, com limite inicial configurável de 20 páginas e 5 MB. Arquivos digitalizados sem camada textual recebem uma mensagem explicando a limitação; OCR fica para uma etapa futura. A extração deve validar conteúdo útil (mínimo inicial de 300 caracteres no total e texto em pelo menos metade das páginas não vazias); se não passar, não chama a IA e pede outro arquivo ou revisão do texto extraído. Esses limites são parâmetros de produto e devem ser calibrados com PDFs sintéticos e reais autorizados antes do piloto.
- A análise usa também métricas agregadas das provas confirmadas da turma, calculadas no servidor a partir dos dados oficiais. Não enviar nomes, matrículas, IDs de alunos, resultados por aluno, respostas individuais ou imagens.
- A IA retorna um plano estruturado e editável: resumo, prioridades, evidências agregadas, objetivos, estratégias/apoios, indicador de acompanhamento e prazo sugerido para reavaliar.
- O professor revisa e salva o plano. Podem existir vários planos históricos por turma; editar um plano altera seu conteúdo e `updated_at`, sem guardar o PDF ou o texto de origem.
- O banco persiste somente o plano final estruturado, turma, instituição, autoria e datas. O relatório textual original, ainda que editado, não é persistido.
- O acesso aos planos segue as regras atuais: criador da turma e administradores autorizados da instituição. Atribuição colaborativa de turma a outros professores não faz parte deste fluxo.
- A OpenAI é chamada exclusivamente no servidor usando a integração já existente (`OPENAI_API_KEY`, `OPENAI_MODEL` e Responses API). Não expor segredos no navegador nem reutilizar o endpoint/leitor de cartões como rota de geração.

## Fluxo principal

1. O professor abre Acompanhamento, seleciona uma turma autorizada e anexa um PDF.
2. O navegador valida tipo, tamanho (até 5 MB) e páginas (até 20) e extrai texto por página. Se o PDF ultrapassar os limites ou não atingir o mínimo inicial de 300 caracteres totais e texto em ao menos metade das páginas não vazias, explica que o arquivo parece escaneado ou pouco legível e pede outro PDF textual. Não faz chamada à IA nessa situação.
3. O texto aparece em editor de prévia. O professor pode corrigir a extração e deve confirmar que não incluiu nomes, matrículas ou outros dados que identifiquem estudantes.
4. O servidor autentica a sessão, valida novamente a turma e o tamanho/formato do conteúdo. Rejeita padrões evidentes de dados pessoais (por exemplo e-mail, telefone ou CPF); essa verificação não é apresentada como detecção garantida de nomes.
5. O servidor consulta a versão atualmente confirmada dos resultados e as questões/habilidades vinculadas à turma, aplica as regras de denominador e peso igual de questões com várias habilidades e monta somente agregados. Uma correção/reconfirmação substitui o resultado vigente da mesma resposta e não cria uma segunda observação na série. O servidor informa amostra e limitações; não compara provas diferentes como se tivessem dificuldade equivalente.
6. O servidor envia à OpenAI o texto revisado e minimizado, metadados pedagógicos não identificáveis da turma e os agregados. O endpoint não aceita métricas nem escopo institucional definidos pelo navegador.
7. A resposta estruturada é validada no servidor, incluindo a origem das evidências. Conteúdo inválido, sem evidência suficiente ou que cite fonte inexistente não é apresentado como fato; mostra-se erro/limitação e não há retry automático com custo oculto.
8. O professor revisa/edita e salva. O rascunho permanece na tela em caso de falha de geração ou salvamento, sem gravar relatório/texto no armazenamento do navegador. O plano aparece no histórico da turma e pode ser reaberto para consulta/edição.

## Estrutura do plano gerado

- **Síntese:** leitura geral do relatório e dos dados disponíveis, sem citar pessoas.
- **Prioridades:** temas/habilidades a trabalhar, com evidência que indique se veio do PDF (página de origem, sem citação extensa) ou de um agregado de prova autorizado, e, quando disponível, período, quantidade, denominador e número de estudantes contribuintes.
- **Objetivos:** resultados de aprendizagem observáveis para a turma.
- **Ações e apoios:** estratégias concretas que o professor pode executar, inclusive apoios pedagógicos gerais.
- **Acompanhamento:** evidências que o professor pode observar/registrar e prazo sugerido para reavaliar.

Quando houver pouca amostra, habilidade não vinculada, relatórios contraditórios ou ausência de resultados confirmados, a interface deve declarar a limitação em vez de inventar evidência ou produzir certeza indevida. Uma métrica agregada só pode ser enviada se houver pelo menos cinco estudantes distintos contribuindo para ela; abaixo disso, omitir o agregado e indicar amostra insuficiente. Esse limiar é uma salvaguarda de produto, não garantia de anonimização nem substituto de avaliação jurídica. O modelo não rotula domínio/não domínio automaticamente, não diagnostica e não substitui a decisão do professor.

Cada evidência no retorno estruturado deve trazer `source_type` (`report_pdf` ou `confirmed_assessments`) e referência permitida: número da página para texto do PDF ou identificador interno de avaliação/habilidade fornecido pelo servidor. Antes de exibir/salvar, o servidor confere que a página existe no texto revisado e que a referência de avaliação/habilidade pertence ao conjunto agregado enviado nesta solicitação. Referência inexistente ou afirmação sem suporte é rejeitada ou removida com aviso; a IA não pode criar evidências nem IDs.

## Dados e autorização

Adicionar uma tabela conceitual `class_intervention_plans` com `id`, `organization_id`, `class_id`, `created_by`, `title`, `plan` (`jsonb` validado pelo servidor), `created_at` e `updated_at`. Não armazenar chave de OpenAI, arquivo PDF, texto extraído nem dados pessoais de estudantes. Cada nova geração cria um plano; edição atualiza o mesmo registro.

RLS deve permitir leitura e alteração somente quando a turma pertence à instituição indicada e o usuário é criador da turma ou administrador da instituição, seguindo `teacher_ownership_rls`. Criação exige `created_by = auth.uid()` e vínculo turma/instituição autorizado. Os vínculos `organization_id`, `class_id` e `created_by` são imutáveis após a criação: garantir isso por trigger de banco ou por RPC que só permita alterar colunas de conteúdo; políticas `USING`/`WITH CHECK` também validam o acesso e a relação turma/instituição, mas não substituem a regra de imutabilidade. Atualização de conteúdo não pode transferir o plano para outra turma, instituição ou autoria. Exclusão segue o escopo administrativo e as políticas de retenção aprovadas. Ações server-side validam os mesmos vínculos; RLS permanece como segunda barreira.

As métricas são agregadas no servidor com resultados de `confirmed_question_results` e `exam_question_skills`. O payload usa contagens e taxas por avaliação/habilidade, sem arrays por aluno. Questões anuladas não entram no denominador; respostas em branco e múltiplas contam como não corretas; habilidades múltiplas dividem o peso da questão igualmente. Para cada habilidade, taxa de acerto = soma dos acertos ponderados (cada questão ligada a k habilidades contribui 1/k) ÷ soma das exposições válidas ponderadas; a amostra informa estudantes distintos e exposições ponderadas. Só emitir taxa quando houver pelo menos cinco estudantes distintos contribuintes; não arredondar para sugerir precisão excessiva. Provas diferentes são apresentadas como série cronológica, sem presumir equivalência de dificuldade; comparações são descritivas e explicitam que instrumento, cobertura de habilidades e número de questões podem variar.

Questões anuladas são excluídas tanto do numerador quanto do denominador. Para resultado corrigido novamente, usar apenas a confirmação vigente por aluno/avaliação/questão; alterações substituem a versão anterior no agregado, sem duplicar exposição. A trilha de auditoria de revisão continua pertencendo ao fluxo de correção existente, não a uma nova série paralela desta funcionalidade.

## Interface e falhas

- Filtro/seleção de turma, envio de PDF, prévia textual editável e confirmação explícita de ausência de identificadores.
- Estados visíveis para leitura, excesso de páginas/tamanho, texto vazio/escaneado/insuficiente, extração falha, dado pessoal evidente, amostra insuficiente, geração em andamento, limite/serviço indisponível, saída inválida, salvamento e histórico vazio.
- Manter PDF selecionado, texto revisado e plano ainda não salvo no estado da página durante erros de extração, geração, limite ou salvamento, permitindo corrigir/tentar novamente sem redigitar. Não persistir PDF/texto em `localStorage`, `sessionStorage`, URL ou logs; se a página for fechada/recarregada, avisar que o professor precisará selecionar o arquivo novamente.
- Histórico lista data, autoria e título por turma; o conteúdo pode ser editado e salvo.
- Não apresentar o plano como atividade pronta para impressão. Geração de atividades, sequência didática e PDF imprimível continuam sendo fase posterior que poderá usar o plano como contexto.
- Não chamar a API se não houver chave/configuração, autorização da turma, texto revisado, confirmação do professor ou limite de uso disponível.

## Segurança, custo e retenção

- Nunca enviar o PDF original; usar somente texto revisado e confirmação explícita. Regex para padrões conhecidos complementa, mas não substitui, a conferência do professor.
- Filtrar PII conhecida no backend, limitar tamanho do texto, páginas e conteúdo extraído, validar payload por allowlist e não registrar texto/payload em logs. A validação é uma proteção adicional, não promessa de remoção de todo dado pessoal.
- Comparar texto de entrada e plano editado com nomes de estudantes conhecidos da turma; se identificar correspondência, pedir remoção antes de enviar/salvar. Essa checagem e padrões de CPF/e-mail/telefone reduzem risco, mas não garantem que todo nome seja detectado; a conferência do professor continua necessária.
- Enviar somente métricas agregadas derivadas server-side; proibir nomes, matrículas, identificadores e resultados individuais.
- Usar Responses API somente no servidor, em modo foreground, com `store: false` obrigatório; não usar background mode, Files API, vector stores ou outros recursos que persistam estado nesta etapa. Em chamadas padrão foreground, `store: false` evita armazenamento de estado da resposta pela aplicação da API, mas não elimina os registros de monitoramento de abuso. A [documentação de controles de dados da OpenAI](https://developers.openai.com/api/docs/guides/your-data) informa retenção padrão desses registros por até 30 dias, salvo retenção maior exigida por lei ou razoavelmente necessária para proteger os serviços/terceiros; Zero Data Retention e Modified Abuse Monitoring dependem de elegibilidade e aprovação e não podem ser presumidos. O Corrige+ não guarda PDF/texto-fonte; a instituição deve ser informada de que o texto minimizado é processado pela OpenAI e das condições de retenção aplicáveis à conta/projeto antes do piloto.
- Aplicar limite de chamadas por professor e teto institucional. Reservar cotas em operação atômica no servidor antes de chamar a API; usar chave de idempotência única por solicitação para que repetição de clique/rede não dispare outra geração nem conte duas vezes. Falhas não geram retry automático; nova tentativa exige ação explícita e é submetida novamente ao limite.
- Planos permanecem enquanto a instituição usar o serviço e seguem as opções administrativas de exportação/exclusão. Não persistir o relatório-fonte. A instituição ainda deve documentar finalidade, base legal, papéis, transparência e procedimento de direitos antes do piloto com dados reais.

## Critérios de aceitação

- O professor consegue selecionar uma turma e importar PDF textual dentro dos limites iniciais de 5 MB e 20 páginas; excesso ou texto abaixo dos mínimos de extração recebe orientação clara e não chama a OpenAI.
- O texto extraído pode ser revisado, editado e confirmado antes do envio.
- Sem confirmação ou com padrão identificável evidente, a geração é bloqueada.
- A IA recebe apenas texto revisado e dados agregados das provas confirmadas com pelo menos cinco estudantes distintos contribuintes por métrica, sem identificador ou resultado por aluno; agregados menores são omitidos.
- A saída cumpre o esquema do plano, distingue e valida a origem das evidências do PDF e das avaliações, não inventa referências, e apresenta limitações quando dados são insuficientes.
- O professor pode editar e salvar o plano; planos aparecem no histórico da turma e podem ser consultados depois.
- O PDF original nunca é enviado. O texto extraído e revisado é enviado temporariamente à OpenAI com `store: false`, mas não é persistido pelo Corrige+ nem registrado em seus logs; somente o plano que o professor salvou e metadados de autoria/turma/data ficam no banco.
- RLS e ações server-side impedem acesso entre instituições e por professor sem acesso à turma; testes comprovam que atualizar conteúdo não permite alterar instituição, turma ou autoria do plano.
- `store: false` é enviado em toda chamada Responses, sem uso de endpoints/recursos com estado persistente; a configuração de idempotência e cotas impede chamadas duplicadas concorrentes.
- Falhas de geração/salvamento preservam o rascunho enquanto a página permanecer aberta e não o gravam em armazenamento persistente do navegador.
- Testes usam PDF e conteúdo sintéticos e mocks de OpenAI; não executam chamadas pagas nem dados de estudantes reais.

## Fora desta etapa

- OCR de documentos digitalizados.
- Guardar PDFs/texto-fonte, integração File Search ou biblioteca curricular.
- Gerar atividades, provas, sequências didáticas ou arquivos PDF imprimíveis.
- Observações qualitativas individuais, diagnósticos automáticos ou notas derivadas de evidências qualitativas.
- Compartilhamento de turma entre professores além do modelo de criador/admin já existente.
