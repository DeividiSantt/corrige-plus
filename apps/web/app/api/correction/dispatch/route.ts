import { NextResponse } from "next/server";
import { z } from "zod";
import { workspaceData } from "@/features/workspace/data";
import { ANSWER_SHEET_BUCKET } from "@/features/correction/config";
import { validateExamClassAssignment } from "@/features/correction/exam-class-assignment";
import { configuredAnswerReader, OpenAIReaderError, readAnswerSheet } from "@/features/correction/openai-reader.server";

export const runtime = "nodejs";
export const maxDuration = 240;

const requestSchema = z.object({
  processingFileId: z.string().uuid(),
  reprocess: z.boolean().default(false),
});

function safeMimeType(contentType: string | null, fileName: string) {
  const fromHeader = contentType?.split(";")[0]?.trim().toLowerCase();
  if (["image/jpeg", "image/png", "image/webp", "image/gif"].includes(fromHeader || "")) return fromHeader!;
  const extension = fileName.split(".").pop()?.toLowerCase();
  return extension === "png" ? "image/png" : extension === "webp" ? "image/webp" : "image/jpeg";
}

export async function POST(request: Request) {
  const parsed = requestSchema.safeParse(await request.json().catch(() => null));
  if (!parsed.success) return NextResponse.json({ error: "Requisição inválida." }, { status: 400 });

  let workspace;
  try { workspace = await workspaceData(); } catch {
    return NextResponse.json({ error: "Sessão expirada." }, { status: 401 });
  }
  const { supabase, userId, organizationId } = workspace;
  let readerSource;
  try {
    readerSource = configuredAnswerReader();
  } catch (error) {
    const readerError = error instanceof OpenAIReaderError
      ? error
      : new OpenAIReaderError("ANSWER_READER_INVALID", "O leitor de respostas não está configurado corretamente.", 503);
    return NextResponse.json({ error: readerError.message, code: readerError.code }, { status: readerError.httpStatus });
  }
  const { data: file, error: fileError } = await supabase
    .from("processing_files")
    .select("id,batch_id,storage_key,status,attempt_count")
    .eq("id", parsed.data.processingFileId)
    .single();
  if (fileError || !file?.storage_key) {
    return NextResponse.json({ error: "Arquivo não encontrado ou expirado." }, { status: 404 });
  }
  const { data: batch, error: batchError } = await supabase
    .from("processing_batches")
    .select("id,organization_id,exam_id,class_id,created_by")
    .eq("id", file.batch_id)
    .eq("organization_id", organizationId)
    .single();
  if (batchError || !batch || batch.created_by !== userId) {
    return NextResponse.json({ error: "Acesso negado." }, { status: 403 });
  }

  const { data: exam, error: examError } = await supabase
    .from("exams")
    .select("id,class_id,total_questions,alternatives_count")
    .eq("id", batch.exam_id)
    .eq("organization_id", organizationId)
    .single();
  if (examError || !exam) return NextResponse.json({ error: "Avaliação não encontrada." }, { status: 404 });

  // Older single-class evaluations use exams.class_id and may predate
  // exam_classes. Multi-class evaluations must have an explicit assignment.
  let hasClassAssignment = false;
  let classAssignmentError: unknown = null;
  if (exam.class_id !== batch.class_id) {
    const { data: explicitClassAssignment, error: assignmentError } = await supabase
      .from("exam_classes")
      .select("class_id")
      .eq("exam_id", batch.exam_id)
      .eq("class_id", batch.class_id)
      .maybeSingle();
    classAssignmentError = assignmentError;
    hasClassAssignment = Boolean(explicitClassAssignment);
  }
  const classValidation = validateExamClassAssignment({
    examClassId: exam.class_id,
    batchClassId: batch.class_id,
    hasExplicitAssignment: hasClassAssignment,
    lookupFailed: Boolean(classAssignmentError),
  });
  if (classValidation === "database_error") {
    console.error("Correction class assignment lookup failed", { processingFileId: file.id, code: "CLASS_ASSIGNMENT_LOOKUP_FAILED" });
    return NextResponse.json({ error: "Não foi possível validar a turma desta avaliação. Verifique a configuração do banco de dados.", code: "CLASS_ASSIGNMENT_LOOKUP_FAILED" }, { status: 503 });
  }
  if (classValidation === "not_assigned") {
    return NextResponse.json({ error: "Esta turma não está associada à avaliação deste lote.", code: "CLASS_NOT_ASSIGNED" }, { status: 409 });
  }

  const { data: examVersion, error: versionError } = await supabase
    .from("exam_versions")
    .select("id")
    .eq("exam_id", batch.exam_id)
    .eq("code", "A")
    .maybeSingle();
  if (versionError) {
    return NextResponse.json({ error: "Não foi possível consultar o gabarito desta avaliação.", code: "QUESTION_DATABASE_ERROR" }, { status: 503 });
  }
  const { data: questions, error: questionsError } = examVersion
    ? await supabase.from("exam_questions")
        .select("question_number,correct_answer,score_value,is_cancelled")
        .eq("exam_version_id", examVersion.id)
    : { data: [], error: null };
  if (questionsError) {
    return NextResponse.json({ error: "Não foi possível consultar o gabarito desta avaliação.", code: "QUESTION_DATABASE_ERROR" }, { status: 503 });
  }

  const { data: signed, error: signedError } = await supabase.storage
    .from(ANSWER_SHEET_BUCKET)
    .createSignedUrl(file.storage_key, 300);
  if (signedError || !signed?.signedUrl) {
    return NextResponse.json({ error: "A imagem temporária não está mais disponível. Envie uma nova foto.", code: "STORED_FILE_NOT_FOUND" }, { status: 410 });
  }
  const { data: claimRows, error: claimError } = await supabase.rpc("claim_processing_file", {
    p_processing_file_id: file.id,
    p_retry: parsed.data.reprocess,
    p_algorithm_version: `${readerSource}-visual-v1`,
  });
  if (claimError) {
    return NextResponse.json({ error: "Não foi possível reservar este cartão para processamento.", code: "PROCESSING_CLAIM_ERROR" }, { status: 503 });
  }
  const claim = claimRows?.[0];
  if (!claim || claim.claim_status !== "claimed") {
    const code = claim?.claim_status || "processing_claim_failed";
    const message = code === "processing_already_completed" ? "Este cartão já foi processado."
      : code === "processing_already_started" ? "Este cartão já está sendo processado."
        : code === "retry_not_allowed" ? "Este cartão não está disponível para reprocessamento."
          : "Não foi possível iniciar este processamento.";
    return NextResponse.json({ error: message, code }, { status: code === "not_found" ? 404 : 409 });
  }

  const { error: clearPreviousReadError } = await supabase
    .from("processing_files")
    .update({ ai_read_result: null })
    .eq("id", file.id);
  if (clearPreviousReadError) {
    await supabase.from("processing_files").update({
      status: "failed",
      processed_at: new Date().toISOString(),
      error_code: "RESULT_DATABASE_ERROR",
      error_message: "Não foi possível preparar o cartão para uma nova leitura.",
    }).eq("id", file.id);
    return NextResponse.json({ error: "Não foi possível preparar o cartão para uma nova leitura.", code: "RESULT_DATABASE_ERROR" }, { status: 503 });
  }

  try {
    const imageResponse = await fetch(signed.signedUrl, { cache: "no-store", signal: AbortSignal.timeout(30_000) });
    if (!imageResponse.ok) throw new OpenAIReaderError("STORED_FILE_NOT_FOUND", "A imagem temporária não está mais disponível. Envie uma nova foto.", 410);
    const image = new Uint8Array(await imageResponse.arrayBuffer());
    const result = await readAnswerSheet({
      image,
      mimeType: safeMimeType(imageResponse.headers.get("content-type"), file.storage_key),
      totalQuestions: exam.total_questions,
      alternativesCount: exam.alternatives_count,
      answerKey: (questions || []).map((question) => ({
        question_number: question.question_number,
        correct_answer: question.correct_answer,
        score_value: Number(question.score_value || 0),
        is_cancelled: Boolean(question.is_cancelled),
      })),
    });
    const status = result.status === "review_required" ? "review_required" : "completed";
    const { error: updateError } = await supabase
      .from("processing_files")
      .update({
        status,
        ai_read_result: result,
        processed_at: new Date().toISOString(),
        algorithm_version: `${result.reader_source}-visual-v1`,
        reader_source: result.reader_source,
        qr_status: "not_used",
        qr_strategy: null,
        error_code: null,
        error_message: null,
        answer_sheet_id: null,
      })
      .eq("id", file.id);
    if (updateError) {
      throw new OpenAIReaderError("RESULT_DATABASE_ERROR", "A leitura terminou, mas não foi possível salvar o resultado. Verifique se as migrações do leitor de IA foram aplicadas.", 503);
    }
    return NextResponse.json({
      ...result,
      processing_file_id: file.id,
      attempt_count: claim.new_attempt_count,
    });
  } catch (error) {
    const readerError = error instanceof OpenAIReaderError
      ? error
      : new OpenAIReaderError("PROCESSING_ERROR", "Não foi possível concluir a leitura. Tente novamente.", 502);
    console.error("AI answer-sheet reading failed", { processingFileId: file.id, readerSource, code: readerError.code });
    await supabase.from("processing_files").update({
      status: "failed",
      processed_at: new Date().toISOString(),
      error_code: readerError.code,
      error_message: readerError.message,
      reader_source: readerSource,
    }).eq("id", file.id);
    return NextResponse.json({ error: readerError.message, code: readerError.code }, { status: readerError.httpStatus });
  }
}
