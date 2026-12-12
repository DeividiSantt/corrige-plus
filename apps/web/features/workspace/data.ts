import { createClient } from "@/lib/supabase/server";
import { cookies } from "next/headers";
import { cache } from "react";

export const ACTIVE_ORGANIZATION_COOKIE = "corrige-active-organization";

// Cached per request: layout, page and nested components share one session check
// and one profile/membership lookup instead of repeating network round-trips.
export const workspaceData = cache(async function workspaceData() {
  const supabase = await createClient();
  // getClaims verifies the JWT signature (locally when the project uses asymmetric
  // signing keys) instead of always calling the Auth server like getUser does.
  const { data: claimsData } = await supabase.auth.getClaims();
  const claims = claimsData?.claims;
  if (!claims?.sub) throw new Error("Sessão inválida.");
  const userId = claims.sub;
  const email = typeof claims.email === "string" ? claims.email : null;
  const [{ data: profile }, { data: memberships }] = await Promise.all([
    supabase
    .from("profiles")
    .select("organization_id,full_name,role")
    .eq("user_id", userId)
    .single(),
    supabase
      .from("organization_memberships")
      .select("organization_id,full_name,role,organizations(name,kind)")
      .eq("user_id", userId)
      .eq("status", "active")
      .order("created_at"),
  ]);
  if (!profile) throw new Error("Instituição não encontrada.");
  const cookieStore = await cookies();
  const requestedOrganizationId = cookieStore.get(ACTIVE_ORGANIZATION_COOKIE)?.value;
  const activeMembership = memberships?.find((membership) => membership.organization_id === requestedOrganizationId)
    ?? memberships?.find((membership) => membership.organization_id === profile.organization_id)
    ?? memberships?.[0];
  if (!activeMembership) throw new Error("Nenhuma instituição disponível para esta conta.");
  return {
    supabase,
    userId,
    email,
    organizationId: activeMembership.organization_id,
    profile: { full_name: profile.full_name, role: activeMembership.role },
    memberships: memberships ?? [],
  };
});
