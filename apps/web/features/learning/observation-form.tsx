"use client";

import { useActionState } from "react";
import { createLearningObservationAction, type ObservationActionState } from "./observation-actions";

const initialState: ObservationActionState = { status: "idle" };

export function LearningObservationForm({
  classId,
  students,
}: {
  classId: string;
  students: { id: string; full_name: string }[];
}) {
  const [state, formAction, pending] = useActionState(createLearningObservationAction, initialState);

  return (
    <form action={formAction} className="space-y-4 rounded-xl border border-border bg-background p-5">
      <div>
        <h2 className="text-lg font-bold">Novo registro pedagógico</h2>
        <p className="mt-1 text-sm text-muted-foreground">Registre evidências do cotidiano. Elas ficam separadas das notas das provas.</p>
      </div>
      <input type="hidden" name="classId" value={classId} />
      <div className="grid gap-3 sm:grid-cols-2">
        <label className="text-sm font-medium">Aluno
          <select name="studentId" required defaultValue="" className="mt-1 block min-h-11 w-full rounded-lg border border-border bg-background px-3">
            <option value="" disabled>Selecione um aluno</option>
            {students.map((student) => <option key={student.id} value={student.id}>{student.full_name}</option>)}
          </select>
        </label>
        <label className="text-sm font-medium">Data
          <input name="occurredOn" type="date" required defaultValue={new Date().toISOString().slice(0, 10)} className="mt-1 block min-h-11 w-full rounded-lg border border-border bg-background px-3" />
        </label>
        <label className="text-sm font-medium">Atividade (opcional)
          <input name="activityTitle" maxLength={160} placeholder="Ex.: leitura em dupla" className="mt-1 block min-h-11 w-full rounded-lg border border-border bg-background px-3" />
        </label>
        <label className="text-sm font-medium">Habilidade trabalhada (opcional)
          <input name="skillName" maxLength={180} placeholder="Ex.: identificar ideia principal" className="mt-1 block min-h-11 w-full rounded-lg border border-border bg-background px-3" />
        </label>
      </div>
      <div className="grid gap-3 sm:grid-cols-2">
        {[
          ["completed", "O que realizou?", "Descreva o que o aluno conseguiu fazer."],
          ["notCompleted", "O que não realizou ainda?", "Registre o que ficou pendente, sem julgamento."],
          ["demonstrated", "O que demonstrou saber?", "Anote conhecimentos ou estratégias observados."],
          ["supportNeeded", "Onde precisou de apoio?", "Que apoio ou orientação foi necessário?"],
        ].map(([name, label, placeholder]) => (
          <label key={name} className="text-sm font-medium">{label}
            <textarea name={name} maxLength={1000} rows={3} placeholder={placeholder} className="mt-1 block w-full resize-y rounded-lg border border-border bg-background p-3 font-normal" />
          </label>
        ))}
      </div>
      {state.status !== "idle" ? <p role={state.status === "error" ? "alert" : "status"} className={`text-sm ${state.status === "error" ? "text-destructive" : "text-primary"}`}>{state.message}</p> : null}
      <button disabled={pending || !students.length} className="min-h-11 rounded-lg bg-primary px-4 text-sm font-semibold text-white hover:bg-primary-hover disabled:cursor-not-allowed disabled:opacity-50">
        {pending ? "Salvando…" : "Salvar observação"}
      </button>
    </form>
  );
}
