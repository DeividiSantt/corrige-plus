"use client";

import { useActionState } from "react";
import { UploadSimpleIcon } from "@phosphor-icons/react";
import { Button } from "@/components/ui/button";
import { importSkillsCsvAction, type SkillImportState } from "@/features/learning/skill-actions";

const initialState: SkillImportState = { status: "idle" };

export function SkillImportForm() {
  const [state, formAction, pending] = useActionState(importSkillsCsvAction, initialState);
  return (
    <section className="rounded-xl border border-border bg-background p-5" aria-labelledby="import-title">
      <h2 id="import-title" className="font-bold">Importar lista (BNCC)</h2>
      <p className="mt-1 text-sm text-muted-foreground">
        Envie um CSV com as colunas <code>codigo</code> e <code>descricao</code>, usando a lista oficial da BNCC do seu componente e ano. Códigos que já estão no catálogo são ignorados.
      </p>
      {state.message && (
        <div role={state.status === "error" ? "alert" : "status"} className={`mt-4 rounded-lg p-3 text-sm ${state.status === "error" ? "bg-danger-soft" : "bg-success-soft"}`}>
          <p>{state.message}</p>
          {state.errors?.length ? (
            <ul className="mt-2 list-disc pl-5 text-xs">{state.errors.map((error) => <li key={error}>{error}</li>)}</ul>
          ) : null}
        </div>
      )}
      <form action={formAction} className="mt-4 grid gap-3">
        <label className="text-sm font-medium">
          Arquivo CSV
          <input name="file" type="file" accept=".csv,text/csv" required className="mt-1 block w-full text-sm file:mr-3 file:min-h-11 file:rounded-lg file:border file:border-border file:bg-background file:px-3 file:font-semibold" />
        </label>
        <Button type="submit" disabled={pending}>
          <UploadSimpleIcon weight="bold" aria-hidden="true" />
          {pending ? "Importando…" : "Importar habilidades"}
        </Button>
      </form>
    </section>
  );
}
