"use server";

import { revalidatePath } from "next/cache";
import { createClient } from "@/lib/supabase/server";
import { createAdminClient } from "@/lib/supabase/admin";

export async function changeStudentPassword(password: unknown, confirmation: unknown) {
  if (typeof password !== "string" || typeof confirmation !== "string") return { success: false as const, message: "Enter a valid new password and confirmation." };
  if (password.length < 8 || password.length > 1024) return { success: false as const, message: "Your password must be between 8 and 1024 characters." };
  if (password !== confirmation) return { success: false as const, message: "The new password and confirmation do not match." };

  try {
    const supabase = await createClient();
    const { data: { user }, error: authError } = await supabase.auth.getUser();
    if (authError || !user) return { success: false as const, message: "Sign in again to change your password." };

    const admin = createAdminClient();
    const [{ data: profile, error: profileError }, { data: links, error: linksError }, { data: student, error: studentError }] = await Promise.all([
      admin.from("profiles").select("status,must_change_password").eq("id", user.id).maybeSingle(),
      admin.from("user_roles").select("role_id").eq("user_id", user.id),
      admin.from("students").select("id,profile_id").eq("profile_id", user.id).maybeSingle(),
    ]);
    if (profileError || profile?.status !== "active" || profile.must_change_password !== true || linksError || !links?.length || studentError || student?.profile_id !== user.id || !student.id) {
      return { success: false as const, message: "This password-change request could not be verified." };
    }
    const { data: roles, error: rolesError } = await admin.from("roles").select("name").in("id", links.map((link) => link.role_id));
    if (rolesError || !roles?.some((role) => role.name === "student") || roles.some((role) => role.name === "teacher" || role.name === "super_admin")) return { success: false as const, message: "This password-change request could not be verified." };

    const { error: updateError } = await supabase.auth.updateUser({ password });
    if (updateError) return { success: false as const, message: "Your password could not be changed. Please try again." };
    const { data: updatedProfile, error: flagError } = await admin.from("profiles").update({ must_change_password: false }).eq("id", user.id).select("id").maybeSingle();
    if (flagError || updatedProfile?.id !== user.id) return { success: false as const, changed: true as const, message: "Your password was changed, but the account still requires password-change completion. You can safely retry this step." };
    revalidatePath("/student");
    revalidatePath("/student/change-password");
    return { success: true as const, message: "Your password has been changed." };
  } catch {
    return { success: false as const, message: "Your password could not be changed. Please try again." };
  }
}
