import { notFound } from "next/navigation";
import Link from "next/link";
import { BatchStatus } from "@/features/correction/batch-status";
import { workspaceData } from "@/features/workspace/data";

export default async function BatchPage({ params }: { params: Promise<{ batchId: string }> }) {
  const { batchId } = await params;
  const { supabase, organizationId } = await workspaceData();
  const { data: batch } = await supabase
    .from("processing_batches")
    .select("id,exam_id,class_id,created_by,exams(title),classes(name)")
    .eq("id", batchId)
    .eq("organization_id", organizationId)
    .single();
  if (!batch) notFound();
  const { data: files } = await supabase
    .from("processing_files")
    .select("id,file_name,status,error_code,error_message,confidence,algorithm_version,qr_status,qr_strategy,attempt_count,processing_started_at,processed_at,ai_read_result")
    .eq("batch_id", batchId)
    .order("created_at");
  return (
    <main className="mx-auto max-w-5xl p-5 sm:p-8 lg:p-10">
      <div className="flex flex-wrap items-start justify-between gap-4">
        <div>
          <Link href="/dashboard/corrigir-provas" className="text-sm font-semibold text-primary">← Corrigir provas</Link>
          <h1 className="mt-4 text-3xl font-bold">Acompanhamento do lote</h1>
          <p className="mt-2 text-muted-foreground">{batch.classes?.[0]?.name} · {batch.exams?.[0]?.title}</p>
        </div>
      </div>
      <p className="mt-5 max-w-2xl rounded-lg bg-primary-soft px-4 py-3 text-sm text-foreground">
        A leitura da IA fica separada das notas oficiais e não é vinculada ao cadastro de alunos. Confira os cartões com avisos antes de usar os resultados.
      </p>
      <div className="mt-8">
        <BatchStatus batchId={batchId} initialFiles={(files || []) as never[]} />
      </div>
    </main>
  );
}
