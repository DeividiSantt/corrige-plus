import { NextResponse } from "next/server";
import { z } from "zod";
import { workspaceData } from "@/features/workspace/data";
import { ANSWER_SHEET_BUCKET } from "@/features/correction/config";

export const runtime = "nodejs";

const querySchema = z.string().uuid();

// Link temporário da foto de um cartão, para o professor ver o nome escrito
// pelo aluno ao identificá-lo manualmente. O RLS garante o acesso ao arquivo.
export async function GET(request: Request) {
  const parsed = querySchema.safeParse(new URL(request.url).searchParams.get("processingFileId"));
  if (!parsed.success) return NextResponse.json({ error: "Requisição inválida." }, { status: 400 });
  let workspace;
  try { workspace = await workspaceData(); } catch {
    return NextResponse.json({ error: "Sessão expirada." }, { status: 401 });
  }
  const { supabase } = workspace;
  const { data: file } = await supabase
    .from("processing_files")
    .select("storage_key")
    .eq("id", parsed.data)
    .maybeSingle();
  if (!file?.storage_key) {
    return NextResponse.json({ error: "A foto deste cartão não está mais disponível." }, { status: 404 });
  }
  const { data: signed } = await supabase.storage.from(ANSWER_SHEET_BUCKET).createSignedUrl(file.storage_key, 600);
  if (!signed?.signedUrl) {
    return NextResponse.json({ error: "A foto deste cartão não está mais disponível." }, { status: 404 });
  }
  return NextResponse.json({ url: signed.signedUrl }, { headers: { "cache-control": "no-store" } });
}
