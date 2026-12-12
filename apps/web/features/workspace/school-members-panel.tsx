import { XIcon } from "@phosphor-icons/react/dist/ssr";
import { setClassTeacherAction, setMemberAccessAction } from "@/features/workspace/school-actions";

export type SchoolMember = {
  id: string;
  user_id: string;
  full_name: string;
  role: string;
  status: string;
  created_at: string;
};

type ClassOption = { id: string; name: string; grade: string };
type ClassLink = { class_id: string; user_id: string; subject: string | null };

function formatDate(value: string) {
  return new Intl.DateTimeFormat("pt-BR", { day: "2-digit", month: "short", year: "numeric" }).format(new Date(value));
}

const selectClass = "min-h-10 rounded-lg border border-border bg-background px-2 text-sm";
const buttonClass = "min-h-10 rounded-lg border border-border px-3 text-sm font-semibold hover:bg-surface focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary";

/** Lista da equipe com gestão de papel, status e turmas (somente coordenação). */
export function SchoolMembersPanel({
  members,
  classes,
  links,
  currentUserId,
}: {
  members: SchoolMember[];
  classes: ClassOption[];
  links: ClassLink[];
  currentUserId: string;
}) {
  const classById = new Map(classes.map((item) => [item.id, item]));
  return (
    <div className="divide-y divide-border">
      {members.map((member) => {
        const isAdmin = member.role === "organization_admin" || member.role === "platform_admin";
        const inactive = member.status === "inactive";
        const isSelf = member.user_id === currentUserId;
        const memberLinks = links.filter((link) => link.user_id === member.user_id);
        const linkedIds = new Set(memberLinks.map((link) => link.class_id));
        const available = classes.filter((item) => !linkedIds.has(item.id));
        return (
          <div key={member.id} className={`space-y-4 p-5 ${inactive ? "bg-surface" : ""}`}>
            <div className="flex flex-wrap items-start justify-between gap-3">
              <div className="min-w-0">
                <p className="truncate font-semibold">{member.full_name}{isSelf ? " (você)" : ""}</p>
                <p className="mt-1 text-sm text-muted-foreground">Entrou em {formatDate(member.created_at)}</p>
              </div>
              <div className="flex flex-wrap gap-2">
                <span className={`rounded-full px-3 py-1 text-xs font-bold ${isAdmin ? "bg-primary-soft text-primary" : "bg-surface text-muted-foreground"}`}>{isAdmin ? "Coordenação" : "Professor"}</span>
                {inactive && <span className="rounded-full bg-danger-soft px-3 py-1 text-xs font-bold text-danger">Acesso desativado</span>}
              </div>
            </div>

            {!isSelf && member.role !== "platform_admin" && (
              <form action={setMemberAccessAction} className="flex flex-wrap items-end gap-2" aria-label={`Acesso de ${member.full_name}`}>
                <input type="hidden" name="userId" value={member.user_id} />
                <label className="text-xs font-medium">Papel
                  <select name="role" defaultValue={member.role} className={`mt-1 block ${selectClass}`}>
                    <option value="teacher">Professor</option>
                    <option value="organization_admin">Coordenação</option>
                  </select>
                </label>
                <label className="text-xs font-medium">Acesso
                  <select name="status" defaultValue={member.status} className={`mt-1 block ${selectClass}`}>
                    <option value="active">Ativo</option>
                    <option value="inactive">Desativado</option>
                  </select>
                </label>
                <button type="submit" className={buttonClass}>Salvar acesso</button>
              </form>
            )}

            {!isAdmin && (
              <div>
                <p className="text-xs font-semibold uppercase tracking-wide text-muted-foreground">Turmas vinculadas</p>
                {memberLinks.length ? (
                  <ul className="mt-2 flex flex-wrap gap-2">
                    {memberLinks.map((link) => {
                      const info = classById.get(link.class_id);
                      return (
                        <li key={link.class_id}>
                          <form action={setClassTeacherAction} className="inline-flex items-center gap-1 rounded-full bg-surface py-1 pl-3 pr-1 text-sm">
                            <input type="hidden" name="classId" value={link.class_id} />
                            <input type="hidden" name="userId" value={member.user_id} />
                            <input type="hidden" name="operation" value="unlink" />
                            <span>{info?.name ?? "Turma"}{link.subject ? ` · ${link.subject}` : ""}</span>
                            <button type="submit" className="grid size-7 place-items-center rounded-full hover:bg-background focus-visible:outline-2 focus-visible:outline-primary" aria-label={`Desvincular ${member.full_name} de ${info?.name ?? "turma"}`}>
                              <XIcon size={14} weight="bold" aria-hidden="true" />
                            </button>
                          </form>
                        </li>
                      );
                    })}
                  </ul>
                ) : (
                  <p className="mt-2 text-sm text-muted-foreground">Nenhuma turma vinculada.</p>
                )}
                {!inactive && available.length > 0 && (
                  <form action={setClassTeacherAction} className="mt-3 flex flex-wrap items-end gap-2" aria-label={`Vincular ${member.full_name} a uma turma`}>
                    <input type="hidden" name="userId" value={member.user_id} />
                    <input type="hidden" name="operation" value="link" />
                    <label className="text-xs font-medium">Turma
                      <select name="classId" required defaultValue="" className={`mt-1 block min-w-44 ${selectClass}`}>
                        <option value="" disabled>Selecione</option>
                        {available.map((item) => <option key={item.id} value={item.id}>{item.name} · {item.grade}</option>)}
                      </select>
                    </label>
                    <label className="text-xs font-medium">Matéria (opcional)
                      <input name="subject" maxLength={120} className={`mt-1 block w-40 ${selectClass}`} />
                    </label>
                    <button type="submit" className={buttonClass}>Vincular</button>
                  </form>
                )}
              </div>
            )}
          </div>
        );
      })}
    </div>
  );
}
