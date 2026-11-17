import { cache } from "react";
import { redirect } from "next/navigation";
import { createClient } from "@/lib/supabase/server";
import type { Role } from "@/lib/rbac";
import type { Profile } from "@/lib/types";

export const getSession = cache(async () => {
  const supabase = await createClient();
  const { data } = await supabase.auth.getUser();
  if (!data.user) return null;
  const { data: profile } = await supabase.from("profiles").select("*").eq("id", data.user.id).maybeSingle();
  if (!profile || !profile.is_active) return null;
  return { user: data.user, profile: profile as Profile };
});

export async function requireSession(roles?: readonly Role[]) {
  const session = await getSession();
  if (!session) redirect("/login?error=profil");
  if (roles && !roles.includes(session.profile.role)) redirect("/dashboard?denied=1");
  return session;
}
