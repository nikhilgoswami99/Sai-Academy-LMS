"use server";

import { revalidatePath } from "next/cache";
import { createClient } from "@/lib/supabase/server";
import { createAdminClient } from "@/lib/supabase/admin";

export async function uploadProfilePicture(formData: FormData) {
  const file = formData.get("picture");
  if (!(file instanceof File) || !file.size || file.size > 5 * 1024 * 1024 || !["image/jpeg", "image/png", "image/webp"].includes(file.type)) {
    return { success: false as const, message: "Choose a JPG, PNG, or WebP image under 5 MB." };
  }
  const supabase = await createClient();
  const { data: { user }, error } = await supabase.auth.getUser();
  if (error || !user) return { success: false as const, message: "Sign in to update your photo." };

  try {
    const admin = createAdminClient();
    const { data: profile, error: profileError } = await admin.from("profiles").select("status,must_change_password").eq("id", user.id).maybeSingle();
    if (profileError || profile?.status !== "active") return { success: false as const, message: "Your account is not authorized to update a profile photo." };
    const { data: roleLinks, error: roleLinksError } = await admin.from("user_roles").select("role_id").eq("user_id", user.id);
    if (roleLinksError || !roleLinks?.length) return { success: false as const, message: "Your account is not authorized to update a profile photo." };
    const { data: roles, error: rolesError } = await admin.from("roles").select("name").in("id", roleLinks.map((r) => r.role_id));
    const role = roles?.find((r) => r.name === "student" || r.name === "teacher")?.name;
    if (rolesError || !role) return { success: false as const, message: "Your account is not authorized to update a profile photo." };
    if (role === "teacher" && file.size > 1024 * 1024) return { success: false as const, message: "Choose a JPG, PNG, or WebP image up to 1 MB." };
    if (role === "teacher" && profile.must_change_password === true) return { success: false as const, message: "Change your password before using teacher account features." };
    const table = role === "student" ? "students" : "teachers";
    const { data: record, error: recordError } = await admin.from(table).select("id,status").eq("profile_id", user.id).maybeSingle();
    if (recordError || !record || record.status !== "active") return { success: false as const, message: "Your active profile could not be found." };
    const extension = file.type === "image/jpeg" ? "jpg" : file.type.split("/")[1];
    const path = `${role}/${user.id}/${crypto.randomUUID()}.${extension}`;
    const { error: uploadError } = await admin.storage.from("profile-pictures").upload(path, file, { contentType: file.type, upsert: true });
    if (uploadError) return { success: false as const, message: "Photo upload failed. Check that the profile-pictures bucket is set up." };
    const { data: publicData } = admin.storage.from("profile-pictures").getPublicUrl(path);
    const { error: updateError } = await admin.from(table).update({ profile_picture_url: publicData.publicUrl }).eq("id", record.id);
    if (updateError) return { success: false as const, message: "Photo uploaded, but your profile could not be updated." };
    revalidatePath(role === "student" ? "/student" : "/teacher");
    revalidatePath(role === "student" ? "/student/profile" : "/teacher");
    return { success: true as const, url: publicData.publicUrl };
  } catch {
    return { success: false as const, message: "Photo upload failed. Please try again." };
  }
}
