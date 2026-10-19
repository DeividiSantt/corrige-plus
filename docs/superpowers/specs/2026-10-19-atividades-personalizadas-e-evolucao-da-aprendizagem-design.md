# Atividades personalizadas e evolução da aprendizagem — desenho

Data: 2026-10-19

Status: desenho aprovado; aguardando revisão da especificação

## Objetivo

Adicionar ao Corrige+ um fluxo para o professor identificar habilidades e dificuldades de um grupo de alunos, gerar atividades adequadas a essas necessidades e acompanhar a evolução ao longo do tempo. A avaliação formal continua sendo feita por provas; registros opcionais do trabalho cotidiano complementam a trajetória do aluno, mas não viram notas automaticamente.

Esta etapa é somente a especificação do MVP. Não inclui implementação, migrações, configuração de serviços externos nem deploy.

## Decisões aprovadas

- Gerar atividades para um grupo de alunos com dificuldade semelhante, e não individualizar uma atividade diferente para cada estudante no MVP.
- Permitir identificar a necessidade a partir dos relatórios de provas e também por informação manual do professor, inclusive com referência a uma prova específica.
- Associar questões de prova a habilidades. O professor pode informar a habilidade diretamente; o código BNCC é opcional. Habilidades também podem ser registradas por descrição livre.
- Usar resultados de prova confirmados para relatórios e curva de aprendizagem. Guardar o resultado por aluno e questão, ligado à habilidade quando essa associação existir.
- Mostrar evolução do aluno por habilidade e desempenho da turma por prova, questão e habilidade. Relatórios apresentam dados e tendências, sem declarar automaticamente domínio ou não domínio.
- Permitir registros pedagógicos opcionais do professor sobre o que o aluno realizou, não realizou, demonstrou saber ou onde precisou de apoio. Esses registros aparecem na trajetória do aluno separados dos resultados numéricos das provas.
- Restringir registros pedagógicos a professores autorizados da turma e administradores da instituição, sem acesso entre instituições.
- Manter resultados e registros enquanto a instituição usar o Corrige+, com opção de exportação ou exclusão pelo administrador. As fotos dos cartões e leituras ainda não confirmadas permanecem no fluxo temporário existente e não alimentam a curva.
- Oferecer atividades objetivas, discursivas ou mistas; adaptações por opções práticas e instruções livres; prévia editável no sistema e PDF para impressão, com gabarito do professor separado.
- Salvar histórico de atividades para editar e reutilizar, mantendo alunos vinculados. O professor pode marcar a atividade como aplicada e acrescentar anotação opcional.
- Não corrigir nem pontuar automaticamente as respostas às atividades no MVP. O status de aplicação e as anotações ficam separados da avaliação formal; o professor pode registrar observações de aprendizagem como evidências qualitativas.
- Disponibilizar documentos curriculares numa biblioteca compartilhada da escola/rede. Administradores da instituição mantêm a biblioteca; professores consultam documentos autorizados.
- Filtrar automaticamente fontes por etapa/série e disciplina, permitir que o professor confira e remova fontes antes da geração e exibir referências/passagens usadas na prévia.
- Usar OpenAI como único provedor de geração no MVP e File Search hospedado pela OpenAI para recuperar documentos. Comparação com Gemini fica para uma etapa posterior.
- Não enviar à OpenAI nomes, matrículas ou identificadores de alunos. A geração usa série/etapa, disciplina, habilidade, adaptações, fontes selecionadas e resumo agregado de dificuldades necessário para a atividade. A seleção e os vínculos dos alunos permanecem no Corrige+.

## Fluxo principal

1. O professor abre a área de atividades e escolhe uma turma.
2. O Corrige+ sugere habilidades e dificuldades com base em resultados confirmados de provas. O professor pode, em vez disso ou além disso, escolher uma habilidade e uma prova e descrever manualmente o que precisa ser trabalhado.
3. O professor monta um grupo com dificuldade semelhante, usando sugestões do sistema e confirmando manualmente os alunos participantes.
4. O sistema mostra os resultados de prova relevantes e a habilidade associada às questões. Quando não houver associação, o professor pode acrescentar ou corrigir o vínculo.
5. O professor escolhe o tipo de atividade, os apoios/adaptações desejados e acrescenta instruções livres se necessário.
6. O sistema sugere documentos curriculares da biblioteca compartilhada por etapa/série e disciplina. O professor confere as fontes e pode removê-las antes de prosseguir.
7. O backend envia à OpenAI apenas o contexto pedagógico minimizado, sem identidade dos estudantes, e solicita a atividade e o gabarito/rubrica.
8. O professor revisa e edita a prévia, as referências e o gabarito. Pode salvar, reutilizar ou exportar PDF para impressão; o gabarito é separado do material dos alunos.
9. A atividade salva mantém os alunos vinculados e pode ser marcada como aplicada. O professor pode inserir uma anotação e, se desejar, criar registros individuais de observação para cada aluno.
10. Os relatórios do aluno mostram numa trajetória comum os resultados formais das provas e as observações qualitativas, visualmente diferenciados. Apenas resultados confirmados de prova compõem métricas quantitativas.

## Dados e relações conceituais

- **Habilidade:** organização, descrição/nome livre e código BNCC opcional.
- **Vínculo questão-habilidade:** associa uma questão de avaliação a uma ou mais habilidades, com autoria do vínculo. A associação pode ser feita ou revista pelo professor.
- **Resultado confirmado por questão:** aluno, prova, questão, resultado (correta, incorreta, em branco ou anulada), data/avaliação e habilidade(s) associada(s). Só é persistido para acompanhamento após confirmação pelo fluxo oficial; não manter foto ou alternativa bruta como parte da curva.
- **Registro pedagógico:** aluno, turma, autor, data, habilidade opcional, atividade opcional e texto livre do professor. A interface oferece campos orientadores para “realizou”, “não realizou”, “demonstrou saber” e “precisou de apoio”, sem transformar esses campos em nota.
- **Atividade:** conteúdo editável, tipo, adaptações, instruções, fontes usadas, gabarito/rubrica do professor, histórico de edição, autor e data.
- **Vínculo de atividade com aluno:** mantém a lista de estudantes selecionados, status (planejada/aplicada) e anotação de aplicação quando existente.
- **Documento curricular:** arquivo e metadados da instituição, incluindo etapa/série e disciplina, com estado de indexação e referência ao recurso de busca da OpenAI.

Os nomes são conceituais, não uma determinação final de nomes de tabelas ou APIs. A implementação deverá respeitar o schema existente, preferir relações normalizadas e evitar duplicar cadastros acadêmicos já disponíveis.

## Relatórios e interpretação

- Relatórios quantitativos usam somente resultados oficiais confirmados.
- O professor pode consultar resultados por aluno/habilidade ao longo de avaliações, e desempenho da turma por prova, questão e habilidade.
- Respostas preliminares de leitura de cartão, itens incertos, imagens e cartões ainda não confirmados não entram automaticamente nos indicadores.
- O sistema não rotula automaticamente domínio, dificuldade clínica ou diagnóstico. Exibe valores, datas, distribuição e tendência; a interpretação cabe ao professor.
- Observações qualitativas aparecem em seção/linha do tempo distinguível, com fonte, autor e data. Não são somadas a acertos nem convertidas em nota.
- A seleção de grupo para geração considera evidências relevantes, mas sempre exige conferência do professor antes do envio à IA.

## Arquitetura e privacidade

- A interface Next.js usa o backend server-side para autenticação, autorização, busca documental, geração pela OpenAI e persistência. Segredos OpenAI nunca são enviados ao navegador.
- O banco institucional continua no Supabase/PostgreSQL existente, com `organization_id` e políticas RLS. Resultados persistentes precisam ser separados dos dados temporários de processamento de cartões que expiram em 24 horas.
- Arquivos originais da biblioteca ficam em armazenamento privado do Corrige+; os documentos necessários à busca são enviados/indexados no File Search da OpenAI. Remoção solicitada pelo administrador deve remover o arquivo e sua cópia/indexação no provedor, além dos metadados locais.
- A chamada de geração não recebe nomes, matrículas, IDs, respostas individuais identificáveis ou notas nominais. Enviar apenas agregados adequados à tarefa; para grupos pequenos, minimizar os detalhes para reduzir risco de reidentificação indireta.
- Registros e documentos são isolados por instituição. Políticas de RLS devem verificar organização e autorização de turma nas operações de leitura, criação, alteração e exclusão.
- Exportação e exclusão por administrador precisam ser autenticadas, auditáveis e respeitar os limites da instituição. A política de retenção e backups deve ser atualizada antes de persistir resultados de aprendizagem além da janela temporária atual.
- A integração com OpenAI tem custos variáveis de geração e busca documental. Limites de uso, monitoramento e apresentação de erros/custos precisam ser definidos na implementação; este documento não fixa preços.

## Abordagens consideradas

### Histórico de resultados

1. **Guardar apenas agregados da turma:** minimiza dados, mas não permite acompanhar a curva individual de aprendizagem. Não atende ao objetivo aprovado.
2. **Guardar o resultado confirmado por aluno e questão:** permite tendências individuais e coletivas ligadas a habilidades, sem armazenar imagem ou marcação bruta. Escolhida, com isolamento institucional, retenção definida e exclusão pelo administrador.
3. **Guardar permanentemente fotos e respostas brutas:** aumenta exposição de dados e não é necessário para os relatórios. Fora do escopo.

### Recuperação documental

1. **Busca local/gerenciada pelo Corrige+:** oferece controle próprio do índice, mas exige operação e manutenção de embeddings/infraestrutura no MVP.
2. **File Search hospedado pela OpenAI:** acelera a entrega inicial e foi escolhido. Exige controlar upload, indexação, custo, isolamento lógico e exclusão sincronizada de documentos.

### Provedor de geração

1. **OpenAI no MVP:** escolhido para manter um único fluxo e validar o produto; a qualidade e o custo serão medidos no piloto.
2. **OpenAI e Gemini em comparação desde o MVP:** aumenta integrações e superfície de avaliação antes de validar o fluxo principal. Adiado para etapa posterior.

## Segurança e falhas

- Um usuário de outra instituição não pode ver alunos, resultados, observações, atividades, documentos ou fontes da instituição.
- Um professor só pode acessar turmas para as quais esteja autorizado; administradores seguem o escopo de sua instituição.
- Erro de busca documental, fonte não disponível, falha da OpenAI, saída malformada ou conteúdo sem suporte documental não pode resultar em atividade apresentada como confiável sem sinalização.
- A prévia identifica documentos e passagens recuperadas; o professor pode revisar o material e as fontes antes de salvar ou imprimir.
- Não enviar fotos reais, nomes nem registros individuais ao provedor em testes automatizados. Usar respostas simuladas e documentos sintéticos.
- Não gravar conteúdo pedagógico ou dados pessoais em logs de aplicação, telemetria ou mensagens de erro.

## Critérios de aceitação

- O professor consegue criar uma atividade para um grupo selecionado a partir de uma necessidade sugerida pelos resultados ou informada manualmente.
- Questões podem ser vinculadas a habilidades descritas livremente e, opcionalmente, a códigos BNCC.
- O professor consegue escolher tipo de atividade, apoios práticos e instruções livres, revisar/editar a geração e exportar PDF com gabarito separado.
- Fontes curriculares compartilhadas são filtradas, conferíveis e editáveis antes da geração; a prévia mostra referências usadas.
- A atividade pode ser salva, reaberta, editada, reutilizada, vinculada aos alunos participantes e marcada como aplicada com anotação opcional.
- O professor consegue registrar uma observação qualitativa vinculada a aluno, turma e opcionalmente habilidade/atividade, sem gerar nota automaticamente.
- Relatórios refletem resultados oficiais confirmados por questão e habilidade; observações ficam separadas e não afetam métricas numéricas.
- Resultados preliminares e fotos temporárias não são promovidos silenciosamente para o histórico.
- Nenhum dado identificável de estudante é incluído na solicitação enviada à OpenAI.
- Testes verificam RLS para duas instituições, autorização por turma, persistência de resultados confirmados, exclusão/exportação e sincronização da remoção documental.

## Fora de escopo do MVP

- Individualização de uma atividade diferente para cada aluno.
- Correção automática das respostas às atividades geradas ou cálculo de nota delas.
- Classificação automática de domínio, diagnóstico ou recomendação determinística de promoção/intervenção.
- Envio de nomes, matrículas, notas nominais, IDs ou respostas identificáveis dos alunos à IA.
- Comparação de modelos com Gemini; geração de planos/sequências didáticas abrangentes; tutoria direta ao aluno.
- Armazenamento histórico de fotografias de cartões ou promoção automática de leitura preliminar.
- Construção de uma infraestrutura própria de busca semântica no lugar do File Search durante o MVP.
- Definir valores de preço, quotas contratuais ou prazos legais de retenção neste documento.
