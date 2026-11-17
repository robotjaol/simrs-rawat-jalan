// Create the first administrator account
// Usage: npm run create:admin  (reads .env.local)
import { createClient } from "@supabase/supabase-js";

const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
const serviceKey = process.env.SUPABASE_SERVICE_ROLE_KEY;
const email = process.env.ADMIN_EMAIL;
const password = process.env.ADMIN_PASSWORD;
const fullName = process.env.ADMIN_NAME || "Administrator";

function stop(message) {
  console.error(`Gagal: ${message}`);
  process.exit(1);
}

if (!url || !serviceKey) stop("NEXT_PUBLIC_SUPABASE_URL dan SUPABASE_SERVICE_ROLE_KEY wajib diisi di .env.local");
if (!email || !password) stop("ADMIN_EMAIL dan ADMIN_PASSWORD wajib diisi di .env.local");
if (password.length < 10) stop("ADMIN_PASSWORD minimal 10 karakter");

const supabase = createClient(url, serviceKey, { auth: { autoRefreshToken: false, persistSession: false } });

async function findUserByEmail(target) {
  let page = 1;
  for (;;) {
    const { data, error } = await supabase.auth.admin.listUsers({ page, perPage: 200 });
    if (error) stop(error.message);
    const hit = data.users.find((user) => user.email?.toLowerCase() === target.toLowerCase());
    if (hit) return hit;
    if (data.users.length < 200) return null;
    page += 1;
  }
}

let user = await findUserByEmail(email);
if (!user) {
  const created = await supabase.auth.admin.createUser({ email, password, email_confirm: true });
  if (created.error) stop(created.error.message);
  user = created.data.user;
  console.log(`Akun auth dibuat untuk ${email}`);
} else {
  console.log(`Akun auth sudah ada untuk ${email}, profil akan diperbarui`);
}

const { error } = await supabase
  .from("profiles")
  .upsert({ id: user.id, full_name: fullName, email, role: "admin", is_active: true }, { onConflict: "id" });
if (error) stop(error.message);
console.log(`Selesai. ${email} dapat masuk sebagai administrator.`);
