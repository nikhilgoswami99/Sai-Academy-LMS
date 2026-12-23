"use server";
import { createClient } from "@/lib/supabase/server";
import { createAdminClient } from "@/lib/supabase/admin";
export async function changeOwnPassword(password: unknown, confirmation: unknown) {
  if (typeof password !== "string" || typeof confirmation !== "string" || password.length < 8 || password.length > 128 || password !== confirmation) return { success: false, message: "Enter matching passwords with at least 8 characters." };
  const supabase = await createClient();
  const { data: { user }, error } = await supabase.auth.getUser();
  if (error || !user) return { success: false, message: "Sign in again to change your password." };
  const admin = createAdminClient();
  const { data: profile, error: profileError } = await admin.from("profiles").select("status,must_change_password").eq("id", user.id).maybeSingle();
  if (profileError || profile?.status !== "active" || profile.must_change_password !== true) return { success: false, message: "This password-change request could not be verified." };
  const { data: links, error: linksError } = await admin.from("user_roles").select("role_id").eq("user_id", user.id);
  if (linksError || !links?.length) return { success: false, message: "This password-change request could not be verified." };
  const { data: roles, error: rolesError } = await admin.from("roles").select("name").in("id", links.map((link) => link.role_id));
  if (rolesError || !roles?.some((role) => role.name === "teacher")) return { success: false, message: "This password-change request could not be verified." };
  const { data: teacher, error: teacherError } = await admin.from("teachers").select("id").eq("profile_id", user.id).eq("status", "active").maybeSingle();
  if (teacherError || !teacher) return { success: false, message: "This password-change request could not be verified." };
  const { error: updateError } = await supabase.auth.updateUser({ password });
  if (updateError) return { success: false, message: "Your password could not be changed." };
  const { error: flagError } = await admin.from("profiles").update({ must_change_password: false }).eq("id", user.id);
  if (flagError) return { success: false, changed: true, message: "Your password changed, but account access is still restricted because the change could not be confirmed. Contact the academy administrator." };
  return { success: true, message: "Password changed successfully." };
}
