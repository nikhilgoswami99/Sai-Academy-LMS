"use server";

import { createClient } from "@/lib/supabase/server";

const BUCKET = "subject-materials";
const uuid = (value: unknown): value is string => typeof value === "string" &&
  /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(value);

export async function getStudentMaterialUrl(idInput: unknown, download = false) {
  if (!uuid(idInput) || typeof download !== "boolean") return { success: false as const, message: "This material is unavailable." };
  const supabase = await createClient();
  const { data: { user }, error: authError } = await supabase.auth.getUser();
  if (authError || !user) return { success: false as const, message: "Sign in again to open this material." };

  const { data: student, error: studentError } = await supabase
    .from("students").select("id").eq("profile_id", user.id).maybeSingle();
  if (studentError || !student) {
    if (studentError) console.error("[student-materials] student authorization lookup failed", { code: studentError.code, message: studentError.message });
    return { success: false as const, message: "This material is unavailable or you do not have access." };
  }

  // Query the row with the student's session before signing its private path.
  // RLS remains responsible for deciding whether this student can access it.
  const { data: material, error: materialError } = await supabase
    .from("subject_materials").select("file_url").eq("id", idInput).maybeSingle();
  if (materialError || typeof material?.file_url !== "string" || !material.file_url.trim()) {
    if (materialError) console.error("[student-materials] accessible material lookup failed", { code: materialError.code, message: materialError.message });
    return { success: false as const, message: "This material is unavailable or you do not have access." };
  }

  const { data, error } = await supabase.storage.from(BUCKET).createSignedUrl(
    material.file_url,
    120,
    download ? { download: true } : undefined,
  );
  if (error || !data?.signedUrl) {
    if (error) console.error("[student-materials] signed URL creation failed", { message: error.message });
    return { success: false as const, message: "A temporary link could not be created. Try again later." };
  }
  return { success: true as const, url: data.signedUrl };
}
