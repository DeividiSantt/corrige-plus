export type LearningProgressPoint = {
  id: string;
  label: string;
  title: string;
  score: number;
  classAverage: number | null;
};

export function LearningProgressChart({ points, studentName, subject }: {
  points: LearningProgressPoint[];
  studentName: string;
  subject: string;
}) {
  if (!points.length) return <p className="mt-2 text-sm text-muted-foreground">Ainda não há notas confirmadas dessa matéria para este aluno.</p>;

  const step = 88;
  const width = Math.max(640, 96 + (points.length - 1) * step);
  const x = (index: number) => points.length === 1 ? width / 2 : 48 + index * ((width - 96) / (points.length - 1));
  const y = (value: number) => 154 - (Math.max(0, Math.min(10, value)) / 10) * 120;
  const studentLine = points.map((point, index) => `${x(index)},${y(point.score)}`).join(" ");
  const averagePoints = points.flatMap((point, index) => point.classAverage === null ? [] : [`${x(index)},${y(point.classAverage)}`]);

  return <div className="mt-4 rounded-lg border border-border bg-background p-3 sm:p-4">
    <div className="flex flex-wrap items-center justify-between gap-2">
      <h4 className="text-sm font-bold">Evolução em {subject}</h4>
      <div className="flex flex-wrap gap-4 text-xs text-muted-foreground">
        <span className="inline-flex items-center gap-1.5"><span className="h-0.5 w-4 bg-primary" aria-hidden="true" />{studentName}</span>
        <span className="inline-flex items-center gap-1.5"><span className="h-0.5 w-4 border-t-2 border-dashed border-muted-foreground" aria-hidden="true" />Média da turma</span>
      </div>
    </div>
    <div className="mt-3 overflow-x-auto" role="img" aria-label={`Gráfico de notas de ${studentName} e média da turma em ${subject}`}>
      <svg width={width} height="205" viewBox={`0 0 ${width} 205`} className="max-w-none" aria-hidden="true">
        {[0, 2.5, 5, 7.5, 10].map((value) => <g key={value}>
          <line x1="40" x2={width - 16} y1={y(value)} y2={y(value)} stroke="currentColor" className="text-border" strokeDasharray={value === 0 ? undefined : "3 5"} />
          <text x="34" y={y(value) + 4} textAnchor="end" className="fill-muted-foreground" fontSize="11">{value}</text>
        </g>)}
        {averagePoints.length > 1 ? <polyline points={points.flatMap((point, index) => point.classAverage === null ? [] : [`${x(index)},${y(point.classAverage)}`]).join(" ")} fill="none" stroke="currentColor" strokeDasharray="5 5" strokeWidth="2" className="text-muted-foreground" /> : null}
        <polyline points={studentLine} fill="none" stroke="currentColor" strokeWidth="3" strokeLinejoin="round" strokeLinecap="round" className="text-primary" />
        {points.map((point, index) => <g key={point.id}>
          {point.classAverage !== null ? <circle cx={x(index)} cy={y(point.classAverage)} r="4" fill="currentColor" className="text-muted-foreground"><title>Média da turma: {point.classAverage.toFixed(1)} de 10</title></circle> : null}
          <circle cx={x(index)} cy={y(point.score)} r="5" fill="currentColor" className="text-primary"><title>{point.title}: {point.score.toFixed(1)} de 10</title></circle>
          <text x={x(index)} y="179" textAnchor="middle" className="fill-muted-foreground" fontSize="11">{point.label}</text>
        </g>)}
      </svg>
    </div>
    <ul className="mt-2 grid gap-1 border-t border-border pt-3 text-xs text-muted-foreground sm:grid-cols-2">
      {points.map((point) => <li key={point.id} className="flex flex-wrap justify-between gap-x-3 gap-y-0.5"><span>{point.title}</span><span className="font-medium tabular-nums">{point.score.toFixed(1)}/10{point.classAverage === null ? "" : ` · turma ${point.classAverage.toFixed(1)}`}</span></li>)}
    </ul>
    {points.length === 1 ? <p className="mt-2 text-xs text-muted-foreground">Uma prova confirmada disponível; a evolução ficará visível quando houver novas avaliações da matéria.</p> : null}
  </div>;
}
