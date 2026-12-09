export type DemoSkillId = "ideia-principal" | "causa-efeito" | "localizar-informacao" | "aprofundamento";
export type DemoOption = "A" | "B" | "C";

export type DemoQuestion = {
  id: string;
  skillId: Exclude<DemoSkillId, "aprofundamento">;
  prompt: string;
  options: Record<DemoOption, string>;
  correctOption: DemoOption;
  explanation: string;
};

export type StudyCard = {
  skillId: DemoSkillId;
  title: string;
  reason: string;
  text: string;
  prompt: string;
  options: Record<DemoOption, string>;
  correctOption: DemoOption;
  explanation: string;
};

export const demoReading = {
  title: "A horta depois da chuva",
  subject: "Língua Portuguesa",
  grade: "5º ano",
  paragraphs: [
    "Na segunda-feira, a turma encontrou a horta da escola com a terra úmida. A chuva do fim de semana tinha enchido o pequeno reservatório ao lado dos canteiros.",
    "Lia percebeu que as folhas das alfaces estavam firmes. O professor explicou que a água ajuda as plantas a transportar nutrientes. Mesmo assim, a turma combinou de regar apenas quando a terra estivesse seca, para não desperdiçar água.",
  ],
} as const;

export const demoQuestions: DemoQuestion[] = [
  {
    id: "q-ideia",
    skillId: "ideia-principal",
    prompt: "Qual é a ideia principal do texto?",
    options: {
      A: "A turma vai construir uma nova escola.",
      B: "A turma observa a horta e aprende a cuidar da água.",
      C: "Lia leva as alfaces para casa.",
    },
    correctOption: "B",
    explanation: "O texto acompanha a observação da horta e a decisão de usar a água com cuidado.",
  },
  {
    id: "q-causa",
    skillId: "causa-efeito",
    prompt: "Por que a turma decidiu não regar a horta todos os dias?",
    options: {
      A: "Porque as plantas não precisam de água.",
      B: "Porque o reservatório estava vazio.",
      C: "Para evitar desperdício quando a terra ainda estiver úmida.",
    },
    correctOption: "C",
    explanation: "A decisão depende do estado da terra: se ainda está úmida, não é preciso regar.",
  },
  {
    id: "q-detalhe",
    skillId: "localizar-informacao",
    prompt: "O que estava ao lado dos canteiros?",
    options: {
      A: "Um pequeno reservatório.",
      B: "Uma caixa de ferramentas.",
      C: "Uma estufa de vidro.",
    },
    correctOption: "A",
    explanation: "O primeiro parágrafo informa que o reservatório ficava ao lado dos canteiros.",
  },
];

export const studyCards: Record<DemoSkillId, StudyCard> = {
  "ideia-principal": {
    skillId: "ideia-principal",
    title: "Encontre o assunto principal",
    reason: "Vale praticar a ideia que reúne todo o texto.",
    text: "Na biblioteca, Pedro separou livros de aventura. Depois, convidou os colegas a escolher uma história para ler em grupo.",
    prompt: "Qual é o assunto principal desse trecho?",
    options: { A: "Uma leitura em grupo na biblioteca.", B: "Uma viagem de Pedro.", C: "A construção de uma biblioteca." },
    correctOption: "A",
    explanation: "As duas frases falam da escolha de livros para ler com os colegas.",
  },
  "causa-efeito": {
    skillId: "causa-efeito",
    title: "Ligue a causa à consequência",
    reason: "Releia pistas como “porque” e “para” para entender uma decisão.",
    text: "O céu escureceu antes da saída. Por isso, Ana guardou o desenho na mochila para que ele não molhasse.",
    prompt: "Por que Ana guardou o desenho?",
    options: { A: "Porque tinha terminado a aula de artes.", B: "Para protegê-lo da chuva.", C: "Para mostrá-lo ao professor." },
    correctOption: "B",
    explanation: "O céu escuro indica chuva, e Ana queria evitar que o desenho molhasse.",
  },
  "localizar-informacao": {
    skillId: "localizar-informacao",
    title: "Volte ao trecho e encontre a pista",
    reason: "Uma informação explícita pode ser confirmada relendo a frase certa.",
    text: "Às oito horas, a turma colocou sementes de feijão em três vasos azuis perto da janela.",
    prompt: "Onde ficaram os vasos?",
    options: { A: "No corredor.", B: "No pátio.", C: "Perto da janela." },
    correctOption: "C",
    explanation: "O lugar aparece diretamente no final da frase.",
  },
  aprofundamento: {
    skillId: "aprofundamento",
    title: "Desafio: pense além do texto",
    reason: "Você acertou as questões; experimente justificar uma escolha.",
    text: "A turma recolheu água da chuva para regar a horta em dias secos. Assim, usou menos água da torneira.",
    prompt: "Qual conclusão combina melhor com o trecho?",
    options: { A: "A turma deixou de cuidar da horta.", B: "A água da chuva pode ajudar a evitar desperdício.", C: "Toda chuva acontece em dias secos." },
    correctOption: "B",
    explanation: "A água recolhida substituiu parte da água da torneira nos dias secos.",
  },
};

export function evaluateDemoAnswers(answers: Record<string, string>) {
  if (demoQuestions.some((question) => !Object.keys(question.options).includes(answers[question.id]))) return null;
  const results = demoQuestions.map((question) => ({
    questionId: question.id,
    skillId: question.skillId,
    correct: answers[question.id] === question.correctOption,
    explanation: question.explanation,
  }));
  const missedSkills = [...new Set(results.filter((result) => !result.correct).map((result) => result.skillId))];
  return {
    correct: results.filter((result) => result.correct).length,
    total: demoQuestions.length,
    results,
    recommendations: (missedSkills.length ? missedSkills : ["aprofundamento" as const]).map((skillId) => studyCards[skillId]),
  };
}
