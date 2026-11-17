export function getSupabaseEnv() {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const anonKey = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;
  if (!url || !anonKey) {
    throw new Error("NEXT_PUBLIC_SUPABASE_URL dan NEXT_PUBLIC_SUPABASE_ANON_KEY belum diatur");
  }
  return { url, anonKey };
}

export const hospital = {
  name: process.env.NEXT_PUBLIC_HOSPITAL_NAME ?? "Rumah Sakit Contoh",
  address: process.env.NEXT_PUBLIC_HOSPITAL_ADDRESS ?? "",
};
