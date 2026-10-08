import { createClient } from "@supabase/supabase-js";

const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
const key = process.env.SUPABASE_SERVICE_ROLE_KEY;
if (!url || !key)
  throw new Error(
    "Set NEXT_PUBLIC_SUPABASE_URL and SUPABASE_SERVICE_ROLE_KEY in .env.local first.",
  );

const supabase = createClient(url, key, {
  auth: { autoRefreshToken: false, persistSession: false },
});
const email = "admin@gmail.com";
let user = null;
for (let page = 1; !user; page += 1) {
  const { data, error } = await supabase.auth.admin.listUsers({
    page,
    perPage: 1000,
  });
  if (error) throw error;
  user = data.users.find(
    (candidate) => candidate.email?.toLowerCase() === email,
  );
  if (user || data.users.length < 1000) break;
}

if (!user) {
  const { data, error } = await supabase.auth.admin.createUser({
    email,
    password: "Admin@123",
    email_confirm: true,
    app_metadata: { erp_managed: "true" },
    user_metadata: { display_name: "Quản trị viên" },
  });
  if (error) throw error;
  user = data.user;
  console.log(
    "Created the first admin account. Change its temporary password after signing in.",
  );
} else {
  console.log(
    "Admin account already exists; its current password was not changed.",
  );
  const { error } = await supabase.auth.admin.updateUserById(user.id, {
    app_metadata: { ...user.app_metadata, erp_managed: "true" },
  });
  if (error) throw error;
}

const { data: role, error: roleError } = await supabase
  .from("roles")
  .select("id")
  .eq("name", "Admin")
  .single();
if (roleError) throw roleError;
const { error: profileError } = await supabase.from("profiles").upsert(
  {
    id: user.id,
    display_name: user.user_metadata?.display_name || "Quản trị viên",
    role_id: role.id,
    is_active: true,
  },
  { onConflict: "id" },
);
if (profileError) throw profileError;
console.log("Admin profile is ready for admin@gmail.com.");
