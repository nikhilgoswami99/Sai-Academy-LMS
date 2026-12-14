import { redirect } from "next/navigation";
import { connection } from "next/server";
import { createClient } from "@/lib/supabase/server";
import { createAdminClient } from "@/lib/supabase/admin";
import { ChangeStudentPasswordForm } from "./form";

function denyStudentPasswordChange(reason: string): never {
  console.warn(`[student-password-change] Redirecting home: ${reason}`);
  redirect("/");
}

export default async function StudentChangePasswordPage() {
  await connection();
  const supabase = await createClient();
  const { data: { user }, error: authError } = await supabase.auth.getUser();
  if (authError || !user) redirect("/login");

  const admin = createAdminClient();
  const [{ data: profile, error: profileError }, { data: links, error: linksError }, { data: student, error: studentError }] = await Promise.all([
    admin.from("profiles").select("status,must_change_password").eq("id", user.id).maybeSingle(),
    admin.from("user_roles").select("role_id").eq("user_id", user.id),
    admin.from("students").select("id,profile_id").eq("profile_id", user.id).maybeSingle(),
  ]);
  if (profileError || profile?.status !== "active" || linksError || !links?.length || studentError || student?.profile_id !== user.id || !student.id) denyStudentPasswordChange("active profile, role assignment, or student link not verified");
  const { data: roles, error: rolesError } = await admin.from("roles").select("name").in("id", links.map((link) => link.role_id));
  if (rolesError || !roles?.some((role) => role.name === "student") || roles.some((role) => role.name === "teacher" || role.name === "super_admin")) denyStudentPasswordChange("student-only role check failed");
  if (profile.must_change_password !== true) redirect("/student");
  return <main className="grid min-h-svh place-items-center bg-background p-4"><section className="w-full max-w-md space-y-4 rounded-xl border bg-card p-6 shadow-sm">
    <div><h1 className="text-xl font-semibold">Set Your New Password</h1><p className="mt-2 text-sm text-muted-foreground">Your temporary password must be replaced before you can continue to your student dashboard.</p></div>
    <ChangeStudentPasswordForm />
  </section></main>;
}
