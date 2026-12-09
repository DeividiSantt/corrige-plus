import Link from "next/link";
import Image from "next/image";
import { notFound } from "next/navigation";
import { ManualReviewDecision } from "@/features/workspace/manual-review-decision";
import { workspaceData } from "@/features/workspace/data";

type Relation<T> = T | T[] | null;
function one<T>(value: Relation<T>): T | null { return Array.isArray(value) ? value[0] || null : value; }

function reviewExplanation(issueType: string, reason: string | null) {
  if (issueType === "low_confidence") {
    return "A leitura automática não conseguiu distinguir com segurança qual alternativa está marcada. Confira a foto e selecione a resposta do aluno.";
  }
  if (issueType === "multiple") {
    return "A leitura automática encontrou preenchimento em mais de uma alternativa. Confira a foto e indique o que o aluno marcou.";
  }
  if (issueType === "unreadable" || issueType === "openai_review") {
    return reason || "A resposta precisa ser conferida. Veja a foto e selecione a alternativa marcada pelo aluno.";
  }
  return reason || "Confira a foto desta questão e indique a alternativa marcada pelo aluno.";
}

const issueLabels: Record<string, string> = {
  multiple: "Mais de uma alternativa detectada",
  low_confidence: "Alternativa não identificada com segurança",
  unreadable: "Não foi possível ler a resposta",
  openai_review: "Conferir resposta da IA",
};

export default async function ReviewItemPage({ params }: { params: Promise<{ reviewItemId: string }> }) {
  const { reviewItemId } = await params;
  const { supabase, organizationId } = await workspaceData();
  const { data: item } = await supabase
    .from("review_items")
    .select("id,answer_sheet_id,processing_file_id,question_number,issue_type,reason,students(full_name),exams(title)")
    .eq("id", reviewItemId)
    .eq("organization_id", organizationId)
    .eq("status", "pending")
    .maybeSingle();
  if (!item) notFound();
  const [{ data: file }, { data: answer }] = await Promise.all([
    supabase.from("processing_files").select("file_name,storage_key").eq("id", item.processing_file_id).maybeSingle(),
    item.answer_sheet_id && item.question_number
      ? supabase.from("detected_answers").select("id,detected_answer,correct_answer,result").eq("answer_sheet_id", item.answer_sheet_id).eq("question_number", item.question_number).maybeSingle()
      : Promise.resolve({ data: null }),
  ]);
  const student = one(item.students as Relation<{ full_name: string }>);
  const exam = one(item.exams as Relation<{ title: string }>);
  const { data: signed } = file?.storage_key
    ? await supabase.storage.from("answer-sheet-uploads").createSignedUrl(file.storage_key, 300)
    : { data: null };
  const explanation = reviewExplanation(item.issue_type, item.reason);
  const questionTitle = item.question_number ? `Questão ${item.question_number}` : "Cartão em revisão";
  return <main className="mx-auto max-w-6xl p-5 sm:p-8 lg:p-10">
    <Link href="/dashboard/revisao" className="text-sm font-semibold text-primary">← Revisão manual</Link>
    <div className="mt-5 rounded-xl border border-warning/30 bg-warning-soft p-5 sm:p-6">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <p className="text-sm font-semibold text-muted-foreground">Esta questão precisa da sua conferência</p>
          <h1 className="mt-1 text-3xl font-bold">{questionTitle}</h1>
          <p className="mt-2 text-sm text-muted-foreground">{student?.full_name || "Aluno não identificado"} · {exam?.title || "Avaliação"}</p>
        </div>
        <span className="rounded-full border border-warning/40 bg-background px-3 py-1 text-sm font-semibold">{issueLabels[item.issue_type] || "Conferência manual"}</span>
      </div>
      <p className="mt-4 max-w-2xl text-sm leading-6">{explanation}</p>
    </div>
    <div className="mt-8 grid gap-6 lg:grid-cols-[minmax(0,1fr)_22rem]">
      <section className="overflow-hidden rounded-xl border border-border bg-surface"><div className="border-b border-border bg-background px-4 py-3"><h2 className="font-bold">Foto enviada pelo professor</h2><p className="mt-1 text-sm text-muted-foreground">{file?.file_name || "Arquivo temporário"}</p></div>{signed?.signedUrl ? <Image src={signed.signedUrl} width={1200} height={1600} unoptimized alt={`Cartão enviado por ${student?.full_name || "aluno"}`} className="h-auto w-full bg-background" /> : <div className="p-8 text-sm text-muted-foreground">A foto temporária não está mais disponível. Você ainda pode consultar os dados da leitura, mas não confirmar visualmente este cartão.</div>}</section>
      <aside className="rounded-xl border border-border bg-background p-5"><h2 className="text-lg font-bold">{item.question_number ? `Resposta da questão ${item.question_number}` : "Resultado da questão"}</h2>{item.question_number && answer ? <><dl className="mt-4 space-y-3 text-sm"><div className="flex justify-between gap-4"><dt className="text-muted-foreground">Leitura automática</dt><dd className="font-semibold">{answer.detected_answer || "Não identificada"}</dd></div><div className="flex justify-between gap-4"><dt className="text-muted-foreground">Gabarito</dt><dd className="font-semibold">{answer.correct_answer || "—"}</dd></div><div className="flex justify-between gap-4"><dt className="text-muted-foreground">Resultado atual</dt><dd className="font-semibold">{answer.result}</dd></div></dl><ManualReviewDecision reviewItemId={item.id} detectedAnswerId={answer.id} detectedAnswer={answer.detected_answer} /></> : <p className="mt-3 text-sm text-muted-foreground">Este caso exige uma ação diferente da conferência de alternativa; reenvie ou identifique o cartão pela tela de correção.</p>}</aside>
    </div>
  </main>;
}
