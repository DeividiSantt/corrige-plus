import { createClient } from "https://esm.sh/@supabase/supabase-js@2";

// Apaga do storage as fotos de cartões cujo prazo de retenção venceu,
// qualquer que seja o estado do processamento, e marca o registro como
// "purged". Roda em lotes para caber no tempo máximo da função; chamadas
// seguintes continuam de onde parou (resposta traz `remaining`).
const BATCH_SIZE = 100;
const MAX_BATCHES_PER_CALL = 8;

Deno.serve(async (request) => {
  const expected = Deno.env.get("CLEANUP_SECRET");
  if (!expected || request.headers.get("authorization") !== `Bearer ${expected}`) {
    return new Response("Unauthorized", { status: 401 });
  }
  const supabase = createClient(
    Deno.env.get("SUPABASE_URL")!,
    Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!,
  );

  let checked = 0;
  let removed = 0;
  const failures: string[] = [];

  for (let batch = 0; batch < MAX_BATCHES_PER_CALL; batch += 1) {
    const now = new Date().toISOString();
    const { data: files, error } = await supabase
      .from("processing_files")
      .select("id,storage_key,status")
      .lt("expires_at", now)
      .not("storage_key", "is", null)
      .neq("status", "purged")
      .order("expires_at")
      .limit(BATCH_SIZE);
    if (error) return Response.json({ error: error.message, checked, removed }, { status: 500 });
    if (!files?.length) break;
    checked += files.length;

    const { error: storageError } = await supabase.storage
      .from("answer-sheet-uploads")
      .remove(files.map((file) => file.storage_key as string));
    if (storageError) {
      failures.push(storageError.message);
      break;
    }

    for (const status of new Set(files.map((file) => file.status as string))) {
      const ids = files.filter((file) => file.status === status).map((file) => file.id);
      const { error: updateError } = await supabase
        .from("processing_files")
        .update({
          storage_key: null,
          ai_read_result: null,
          deleted_at: now,
          deletion_reason: "retention_expired",
          final_status_before_deletion: status,
          status: "purged",
          purged_at: now,
        })
        .in("id", ids);
      if (updateError) failures.push(updateError.message);
      else removed += ids.length;
    }
    if (files.length < BATCH_SIZE) break;
  }

  const { count: remaining } = await supabase
    .from("processing_files")
    .select("id", { count: "exact", head: true })
    .lt("expires_at", new Date().toISOString())
    .not("storage_key", "is", null)
    .neq("status", "purged");

  return Response.json({ checked, removed, remaining: remaining ?? null, failures });
});
