"use client";

import { useId, useState } from "react";
import { PlusIcon, XIcon } from "@phosphor-icons/react";

export type CatalogSkill = { name: string; bnccCode: string | null };

const MAX_SKILLS = 12;

function key(name: string) {
  return name.trim().toLocaleLowerCase("pt-BR");
}

/**
 * Seletor de habilidades de uma questão: busca no catálogo da instituição
 * (via datalist) e permite criar uma habilidade nova. Envia os campos
 * `skills_N` e `bncc_N` no mesmo formato aceito por saveExamQuestionSkillsAction.
 */
export function SkillPicker({
  questionNumber,
  catalog,
  initial,
}: {
  questionNumber: number;
  catalog: CatalogSkill[];
  initial: CatalogSkill[];
}) {
  const [selected, setSelected] = useState<CatalogSkill[]>(initial);
  const [draft, setDraft] = useState("");
  const [message, setMessage] = useState("");
  const listId = useId();
  const inputId = useId();

  function add() {
    const value = draft.trim();
    if (!value) return;
    if (value.length < 2 || value.length > 180) {
      setMessage("Use de 2 a 180 caracteres.");
      return;
    }
    if (selected.length >= MAX_SKILLS) {
      setMessage(`Limite de ${MAX_SKILLS} habilidades por questão.`);
      return;
    }
    if (selected.some((skill) => key(skill.name) === key(value))) {
      setMessage("Essa habilidade já está na questão.");
      return;
    }
    const fromCatalog = catalog.find((skill) => key(skill.name) === key(value) || (skill.bnccCode && key(skill.bnccCode) === key(value)));
    setSelected((current) => [...current, fromCatalog ?? { name: value, bnccCode: null }]);
    setDraft("");
    setMessage(fromCatalog ? "" : "Nova habilidade: será criada no catálogo ao salvar.");
  }

  return (
    <div>
      <textarea hidden readOnly name={`skills_${questionNumber}`} value={selected.map((skill) => skill.name).join("\n")} />
      <textarea hidden readOnly name={`bncc_${questionNumber}`} value={selected.map((skill) => skill.bnccCode ?? "").join("\n")} />
      {selected.length ? (
        <ul className="flex flex-wrap gap-2" aria-label={`Habilidades da questão ${questionNumber}`}>
          {selected.map((skill) => (
            <li key={skill.name} className="inline-flex max-w-full items-center gap-1 rounded-full bg-primary-soft py-1 pl-3 pr-1 text-sm text-primary">
              <span className="truncate" title={skill.name}>{skill.name}</span>
              <button
                type="button"
                onClick={() => setSelected((current) => current.filter((item) => item.name !== skill.name))}
                className="grid size-7 shrink-0 place-items-center rounded-full hover:bg-background focus-visible:outline-2 focus-visible:outline-primary"
                aria-label={`Remover ${skill.name}`}
              >
                <XIcon size={14} weight="bold" aria-hidden="true" />
              </button>
            </li>
          ))}
        </ul>
      ) : (
        <p className="text-sm text-muted-foreground">Nenhuma habilidade vinculada.</p>
      )}
      <div className="mt-3 flex gap-2">
        <label htmlFor={inputId} className="sr-only">Buscar ou criar habilidade para a questão {questionNumber}</label>
        <input
          id={inputId}
          list={listId}
          value={draft}
          onChange={(event) => setDraft(event.target.value)}
          onKeyDown={(event) => {
            if (event.key === "Enter") {
              event.preventDefault();
              add();
            }
          }}
          placeholder="Buscar no catálogo ou digitar nova habilidade"
          className="h-11 min-w-0 flex-1 rounded-lg border border-border bg-background px-3 text-sm focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary"
        />
        <datalist id={listId}>
          {catalog.map((skill) => (
            <option key={skill.name} value={skill.name} label={skill.bnccCode ?? undefined} />
          ))}
        </datalist>
        <button
          type="button"
          onClick={add}
          className="inline-flex h-11 shrink-0 items-center gap-1 rounded-lg border border-border px-3 text-sm font-semibold hover:bg-surface focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary"
        >
          <PlusIcon size={16} weight="bold" aria-hidden="true" />
          Adicionar
        </button>
      </div>
      {message && <p className="mt-2 text-xs text-muted-foreground" role="status">{message}</p>}
    </div>
  );
}
