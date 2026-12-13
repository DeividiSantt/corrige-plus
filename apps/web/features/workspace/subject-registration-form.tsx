"use client";

import { useActionState } from "react";
import { createSubjectAction, type SubjectActionState } from "@/features/workspace/actions";

const initialState: SubjectActionState = { status: "idle" };

export function SubjectRegistrationForm() {
  const [state, formAction, pending] = useActionState(createSubjectAction, initialState);

  return (
    <form action={formAction} className="space-y-3">
      <label className="block text-sm font-semibold">
        Nome da matéria
        <input name="name" required minLength={2} maxLength={120} placeholder="Ex.: Robótica" className="mt-2 h-11 w-full rounded-lg border border-border bg-background px-3 font-normal" />
      </label>
      <button type="submit" disabled={pending} className="min-h-11 rounded-lg bg-primary px-4 text-sm font-semibold text-white hover:bg-primary-hover disabled:opacity-50">
        {pending ? "Salvando…" : "Cadastrar matéria"}
      </button>
      {state.message && <p role={state.status === "error" ? "alert" : "status"} className={`text-sm ${state.status === "error" ? "text-danger" : "text-success"}`}>{state.message}</p>}
    </form>
  );
}
