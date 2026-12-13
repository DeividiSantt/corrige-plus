# Atividades personalizadas e evolução da aprendizagem — desenho

Data: 2026-10-19

Status: revisão solicitada pela usuária incorporada; aguardando revisão da versão atualizada

## Objetivo

Adicionar ao Corrige+ um fluxo para o professor identificar habilidades e dificuldades de um grupo de alunos, gerar atividades adequadas a essas necessidades e acompanhar a evolução ao longo do tempo. A avaliação formal continua sendo feita por provas; registros opcionais do trabalho cotidiano complementam a trajetória do aluno, mas não viram notas automaticamente.

Esta etapa é somente a especificação do MVP. Não inclui implementação, migrações, configuração de serviços externos nem deploy.

## Decisões aprovadas

- Gerar atividades para um grupo de alunos com dificuldade semelhante, e não individualizar uma atividade diferente para cada estudante no MVP.
- Permitir identificar a necessidade a partir dos relatórios de provas e também por informação manual do professor, inclusive com referência a uma prova específica.
- Associar questões de prova a habilidades. O professor pode informar a habilidade diretamente; o código BNCC é opcional. Habilidades também podem ser registradas por descrição livre.
- Usar resultados de prova confirmados para relatórios e curva de aprendizagem. Guardar o resultado por aluno e questão, ligado à habilidade quando essa associação existir.
- Se um resultado confirmado for corrigido novamente, atualizar o mesmo resultado por cartão/questão, recalcular os indicadores afetados e preservar a alteração no histórico, sem duplicar observações de resultado.
- Quando uma questão estiver ligada a mais de uma habilidade, dividir igualmente o peso daquela questão entre as habilidades no relatório por habilidade.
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
- Textos livres são tratados como dados não confiáveis: limitar tamanho, filtrar identificadores evidentes, mostrar o conteúdo final que será enviado e exigir conferência do professor. Anotações pessoais individuais nunca são enviadas como prompt bruto.
- Manter um vector store separado por instituição. O servidor escolhe o índice exclusivamente a partir da instituição validada na sessão e do vínculo local do documento; IDs de vector store ou instituição enviados pelo navegador não definem o escopo da busca.
- Documento removido é desativado localmente antes de chamar a exclusão na OpenAI. Como a remoção do índice pode levar um curto período para refletir nas buscas, qualquer resultado retornado para um documento que não esteja ativo no registro local é descartado.
- A biblioteca apresenta estados de upload/indexação, pronto, falha, remoção pendente e removido. Somente documentos prontos e ativos podem ser selecionados. Falha de indexação não pode parecer uma fonte disponível.
- Verificar estrutura e coerência da saída da OpenAI antes de exibir a prévia: quantidade e tipos de questões, alternativas permitidas, referências existentes, chave/rubrica correspondente e ausência de questão sem gabarito/rubrica. Saída inválida fica bloqueada para uso até correção ou regeneração explícita.
- Aplicar limite de requisições por professor e orçamento/limite de uso por instituição, configurável antes do piloto; ao atingir o limite, impedir nova geração e informar o administrador, em vez de continuar acumulando custo.
- Antes de uso com dados reais, a instituição deve definir e documentar finalidade, base legal aplicável, responsabilidades de controlador/operador, transparência, retenção e procedimento de exclusão, considerando o melhor interesse de crianças e adolescentes. O Corrige+ não presume uma base legal nem substitui análise jurídica.

## Fluxo principal

1. O professor abre a área de atividades e escolhe uma turma.
2. O Corrige+ sugere habilidades e dificuldades com base em resultados confirmados de provas. O professor pode, em vez disso ou além disso, escolher uma habilidade e uma prova e descrever manualmente o que precisa ser trabalhado.
3. O professor monta um grupo com dificuldade semelhante, usando sugestões do sistema e confirmando manualmente os alunos participantes. O grupo pode ser criado a partir dos resultados por habilidade, mas a seleção final é sempre do professor.
4. O sistema mostra os resultados de prova relevantes e a habilidade associada às questões. Quando não houver associação, o professor pode acrescentar ou corrigir o vínculo.
5. O professor escolhe o tipo de atividade, os apoios/adaptações desejados e acrescenta instruções livres se necessário.
6. O sistema sugere documentos curriculares da biblioteca compartilhada por etapa/série e disciplina. O professor confere as fontes e pode removê-las antes de prosseguir.
7. Antes da chamada, o professor confere uma prévia do contexto textual a enviar. O backend valida tamanho e remove ou bloqueia identificadores evidentes; envia à OpenAI somente o contexto pedagógico minimizado, sem identidade dos estudantes.
8. A saída estruturada passa por validação local de esquema e coerência antes de ser apresentada como prévia. O professor revisa e edita a atividade, as referências e o gabarito. Pode salvar, reutilizar ou exportar PDF para impressão; o gabarito é separado do material dos alunos.
9. A atividade salva mantém os alunos vinculados e pode ser marcada como aplicada. O professor pode inserir uma anotação e, se desejar, criar registros individuais de observação para cada aluno.
10. Os relatórios do aluno mostram numa trajetória comum os resultados formais das provas e as observações qualitativas, visualmente diferenciados. Apenas resultados confirmados de prova compõem métricas quantitativas.

## Dados e relações conceituais

- **Habilidade:** organização, descrição/nome livre e código BNCC opcional.
- **Vínculo questão-habilidade:** associa uma questão de avaliação a uma ou mais habilidades, com autoria do vínculo. A associação pode ser feita ou revista pelo professor.
- **Resultado confirmado por questão:** aluno, prova, questão, resultado (correta, incorreta, em branco, múltipla ou anulada), data/avaliação e habilidade(s) associada(s). Só é persistido para acompanhamento após confirmação pelo fluxo oficial; não manter foto ou alternativa bruta como parte da curva. Chave lógica única: cartão/folha de respostas e número da questão. Uma nova correção faz upsert desse registro, recalcula as métricas afetadas e registra valores anterior/novo e autor no histórico.
- **Registro pedagógico:** aluno, turma, autor, data, habilidade opcional, atividade opcional e texto livre do professor. A interface oferece campos orientadores para “realizou”, “não realizou”, “demonstrou saber” e “precisou de apoio”, sem transformar esses campos em nota.
- **Atividade:** conteúdo editável, tipo, adaptações, instruções, fontes usadas, gabarito/rubrica do professor, histórico de edição, autor e data.
- **Vínculo de atividade com aluno:** mantém a lista de estudantes selecionados, status (planejada/aplicada) e anotação de aplicação quando existente.
- **Documento curricular:** arquivo e metadados da instituição, incluindo etapa/série e disciplina, com estado de indexação e referência ao recurso de busca da OpenAI.

Os nomes são conceituais, não uma determinação final de nomes de tabelas ou APIs. A implementação deverá respeitar o schema existente, preferir relações normalizadas e evitar duplicar cadastros acadêmicos já disponíveis.

## Relatórios e interpretação

- Relatórios quantitativos usam somente resultados oficiais confirmados.
- Percentual de acerto por questão/prova = respostas corretas ÷ respostas confirmadas elegíveis. Questões anuladas e respostas ausentes/não confirmadas não entram no denominador; respostas em branco ou múltiplas entram como não corretas. Mostrar sempre numerador, denominador e quantidade de alunos/itens considerados.
- Percentual por habilidade = soma dos pesos fracionários das questões corretas ÷ soma dos pesos fracionários de questões com resultado confirmado. Cada questão tem peso-base 1; se vinculada a `n` habilidades, contribui com `1/n` para cada uma. Questões anuladas e não confirmadas são excluídas; em branco/múltiplas permanecem no denominador como não corretas.
- O professor pode consultar resultados por aluno/habilidade em cada avaliação e desempenho da turma por prova, questão e habilidade. Para evolução entre provas, mostrar série cronológica por habilidade, taxa e denominador de cada avaliação; não fundir provas diferentes num único percentual, nem afirmar equivalência de dificuldade/cobertura entre elas.
- Respostas preliminares de leitura de cartão, itens incertos, imagens e cartões ainda não confirmados não entram automaticamente nos indicadores.
- O sistema não rotula automaticamente domínio, dificuldade clínica ou diagnóstico. Exibe valores, datas, distribuição e tendência; a interpretação cabe ao professor.
- Observações qualitativas aparecem em seção/linha do tempo distinguível, com fonte, autor e data. Não são somadas a acertos nem convertidas em nota.
- A seleção de grupo para geração considera evidências relevantes, mas sempre exige conferência do professor antes do envio à IA.

## Arquitetura e privacidade

- A interface Next.js usa o backend server-side para autenticação, autorização, busca documental, geração pela OpenAI e persistência. Segredos OpenAI nunca são enviados ao navegador.
- O banco institucional continua no Supabase/PostgreSQL existente, com `organization_id` e políticas RLS. Resultados persistentes precisam ser separados dos dados temporários de processamento de cartões que expiram em 24 horas.
- Usar as relações e regras atuais do Corrige+ para autorização por organização, turma, avaliação e propriedade docente; validar novamente no backend cada leitura/escrita. Criar testes negativos de acesso entre instituições e entre professores sem acesso à turma.
- Arquivos originais da biblioteca ficam em armazenamento privado do Corrige+; cada instituição usa seu próprio vector store da OpenAI. Metadados e estados locais são a fonte de autorização. O filtro de metadados do provedor é defesa adicional, não substituto da separação por índice nem da validação local.
- Remoção solicitada pelo administrador primeiro marca o documento local como indisponível, impedindo novas buscas/uso; depois remove o arquivo do vector store e o arquivo enviado ao provedor, e apaga o objeto privado/metadados locais conforme política. A operação é idempotente, retentável e auditável. O estado só é “removido” depois de verificar sucesso no provedor; até lá permanece “remoção pendente” e bloqueado para uso.
- A chamada de geração não recebe nomes, matrículas, IDs, respostas individuais identificáveis, notas nominais ou anotações individuais. Enviar somente campos pedagógicos necessários e agregados; para grupos pequenos, reduzir o detalhe. O professor confere a mensagem final. Correspondência de nomes e detecção de e-mail/telefone são guardas de minimização, não garantia de anonimização; se o texto indicar dado identificável, bloquear e pedir edição.
- Registros e documentos são isolados por instituição. Políticas de RLS devem verificar organização e autorização de turma nas operações de leitura, criação, alteração e exclusão.
- Exportação e exclusão por administrador precisam ser autenticadas, auditáveis e respeitar os limites da instituição. A política de retenção e backups deve ser atualizada antes de persistir resultados de aprendizagem além da janela temporária atual.
- A instituição deve documentar, antes do piloto real, finalidade, base legal, papéis de controlador/operador, transparência e direitos dos titulares, retenção e procedimento de exclusão. Em dados de crianças e adolescentes, o melhor interesse deve prevalecer e ser avaliado no caso concreto; isso não é resolvido apenas removendo nomes do prompt.
- A integração com OpenAI tem custos variáveis de geração e busca documental. Aplicar rate limit por professor e teto por instituição, monitorar consumo e informar bloqueio ao chegar ao limite. Valores iniciais devem ser configurados a partir do orçamento aprovado para o piloto; este documento não fixa preço ou quota numérica.

## Abordagens consideradas

### Histórico de resultados

1. **Guardar apenas agregados da turma:** minimiza dados, mas não permite acompanhar a curva individual de aprendizagem. Não atende ao objetivo aprovado.
2. **Guardar o resultado confirmado por aluno e questão:** permite tendências individuais e coletivas ligadas a habilidades, sem armazenar imagem ou marcação bruta. Escolhida, com isolamento institucional, retenção definida e exclusão pelo administrador.
3. **Guardar permanentemente fotos e respostas brutas:** aumenta exposição de dados e não é necessário para os relatórios. Fora do escopo.

Alterar uma resposta já confirmada atualiza o resultado canônico da mesma questão e deixa rastro de auditoria. Métricas são recalculadas a partir dos resultados atuais, não somadas como eventos duplicados.

### Recuperação documental

1. **Busca local/gerenciada pelo Corrige+:** oferece controle próprio do índice, mas exige operação e manutenção de embeddings/infraestrutura no MVP.
2. **File Search hospedado pela OpenAI:** acelera a entrega inicial e foi escolhido. Exige vector store separado por instituição, controlar upload/indexação, custo e estado local. A remoção do arquivo no provedor é eventualmente consistente; o Corrige+ bloqueia localmente qualquer documento não ativo e descarta resultado obsoleto.

### Provedor de geração

1. **OpenAI no MVP:** escolhido para manter um único fluxo e validar o produto; a qualidade e o custo serão medidos no piloto.
2. **OpenAI e Gemini em comparação desde o MVP:** aumenta integrações e superfície de avaliação antes de validar o fluxo principal. Adiado para etapa posterior.

## Segurança e falhas

- Um usuário de outra instituição não pode ver alunos, resultados, observações, atividades, documentos ou fontes da instituição.
- Um professor só pode acessar turmas para as quais esteja autorizado; administradores seguem o escopo de sua instituição.
- Erro de busca documental, fonte não disponível, falha da OpenAI, saída malformada ou conteúdo sem suporte documental não pode resultar em atividade apresentada como confiável sem sinalização.
- Documento em indexação, falha ou remoção pendente nunca é selecionável nem usado; somente status ativo/pronto pode entrar na geração.
- A saída gerada precisa satisfazer schema e validações cruzadas; inconsistência bloqueia impressão/salvamento como material pronto e oferece correção ou regeneração explícita, sem retry automático que gere custo oculto.
- Atingir o rate limit ou o teto de uso institucional bloqueia novas chamadas antes de enviá-las à OpenAI e explica ao professor/admin o próximo passo.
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
- Percentuais por questão/habilidade exibem denominador, excluem questões anuladas/não confirmadas e contam em branco/múltipla como não correta; multi-habilidade divide o peso da questão igualmente.
- Recorreção de prova confirmada atualiza resultado e relatórios sem duplicação e preserva auditoria de antes/depois.
- Resultados preliminares e fotos temporárias não são promovidos silenciosamente para o histórico.
- Texto livre passa por limite, detecção de identificadores evidentes e conferência do payload; dados pessoais e observações individuais não são enviados à OpenAI.
- Vector stores são separados por instituição; busca valida estado e organização no Corrige+ e descarta resultados de documentos não ativos, mesmo que o provedor os retorne durante a janela de consistência eventual.
- Estados de upload/indexação/pronto/falha/remoção pendente/removido são visíveis e só fontes prontas/ativas entram na geração.
- Atividade com estrutura incoerente (opções/gabarito/rubrica/fontes) não chega como prévia pronta nem é liberada para impressão.
- Limites por professor e instituição bloqueiam geração antes da chamada quando atingidos e registram consumo sem expor dados dos alunos.
- Testes verificam RLS para duas instituições, autorização por turma, recálculo idempotente e auditoria, percentuais e denominadores, privacidade do payload, limite de uso, estados documentais e fonte excluída retornada pelo provedor.
- Antes do piloto, a instituição registra sua definição de finalidade, base legal, papéis de controlador/operador, transparência, retenção e processo de exclusão, com avaliação do melhor interesse de crianças e adolescentes.

## Fora de escopo do MVP

- Individualização de uma atividade diferente para cada aluno.
- Correção automática das respostas às atividades geradas ou cálculo de nota delas.
- Classificação automática de domínio, diagnóstico ou recomendação determinística de promoção/intervenção.
- Envio de nomes, matrículas, notas nominais, IDs ou respostas identificáveis dos alunos à IA.
- Comparação de modelos com Gemini; geração de planos/sequências didáticas abrangentes; tutoria direta ao aluno.
- Armazenamento histórico de fotografias de cartões ou promoção automática de leitura preliminar.
- Construção de uma infraestrutura própria de busca semântica no lugar do File Search durante o MVP.
- Definir valores de preço, quotas contratuais ou prazos legais de retenção neste documento.

## Referências técnicas e de privacidade

- OpenAI, [Retrieval guide](https://developers.openai.com/api/docs/guides/retrieval): operações assíncronas de indexação, filtros e consistência eventual na remoção.
- OpenAI, [Vector store search API](https://developers.openai.com/api/reference/resources/vector_stores/methods/search): busca e filtros de atributos.
- ANPD, [Enunciado sobre tratamento de dados de crianças e adolescentes](https://www.gov.br/anpd/pt-br/assuntos/noticias/anpd-divulga-enunciado-sobre-o-tratamento-de-dados-pessoais-de-criancas-e-adolescentes): melhor interesse como critério prioritário, a ser avaliado no caso concreto.
