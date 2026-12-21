"use server";

import { revalidatePath } from "next/cache";
import { getTeacherContext } from "@/lib/auth/teacher";
import { getTeacherMaterialOptions } from "@/lib/teacher/material-data";
import { MATERIAL_MAX_BYTES, materialMetadataSchema } from "@/lib/validation/material";

const BUCKET = "subject-materials";
const MATERIAL_TYPES = new Set(["note", "assignment", "resource", "recording"]);
const MIME_BY_EXTENSION: Record<string, string> = {
  pdf: "application/pdf", jpg: "image/jpeg", jpeg: "image/jpeg", png: "image/png", webp: "image/webp",
  xls: "application/vnd.ms-excel", xlsx: "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet", txt: "text/plain",
};
type Row = Record<string, unknown>;
const rows = (value: unknown): Row[] => Array.isArray(value) ? value as Row[] : [];
const label = (row: Row | undefined, fallback: string, ...keys: string[]) => {
  for (const key of keys) if (typeof row?.[key] === "string" && row[key]) return row[key] as string;
  return fallback;
};
function logMaterialQueryError(operation: string, error: unknown) {
  const fields = error && typeof error === "object" ? error as Record<string, unknown> : {};
  const read = (key: string) => {
    try {
      const value = fields[key];
      return typeof value === "string" ? value : null;
    } catch {
      return null;
    }
  };
  console.error(`[teacher-materials] ${operation} failed`, {
    message: read("message"),
    code: read("code"),
    details: read("details"),
    hint: read("hint"),
    stack: read("stack"),
  });
}
const uuid = (value: unknown): value is string => typeof value === "string" && /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(value);

export async function uploadTeacherMaterial(formData: FormData) {
  const context = await getTeacherContext();
  if (!context) return { success: false as const, message: "Your teacher account could not be verified. Sign in again and try again." };

  const parsed = materialMetadataSchema.safeParse({
    classSubjectId: formData.get("classSubjectId"), batchId: formData.get("batchId") || "",
    title: formData.get("title"), description: formData.get("description") || "", type: formData.get("type"),
  });
  if (!parsed.success) return { success: false as const, message: parsed.error.issues[0]?.message ?? "Check the material details and try again." };
  const { classSubjectId, title, description, type } = parsed.data;
  const batchId = parsed.data.batchId || null;
  if (batchId && !uuid(batchId)) return { success: false as const, message: "Select a valid batch or leave the batch field empty." };
  const file = formData.get("file");
  if (!(file instanceof File) || !file.size) return { success: false as const, message: "Choose a file to upload." };
  if (file.size > MATERIAL_MAX_BYTES) return { success: false as const, message: "The file must be 25 MB or smaller." };
  const extension = file.name.split(".").pop()?.toLowerCase() ?? "";
  const expectedMime = MIME_BY_EXTENSION[extension];
  if (!expectedMime || file.type !== expectedMime) return { success: false as const, message: "File type and extension must match an allowed PDF, image, Excel or text format." };

  const options = await getTeacherMaterialOptions();
  if (!options.success) return { success: false as const, message: options.message };
  const subject = options.classes.flatMap((item) => item.subjects).find((item) => item.classSubjectId === classSubjectId);
  if (!subject) return { success: false as const, message: "You no longer have an active assignment for that class subject. Refresh the page and try again." };
  if (batchId && !subject.batches.some((item) => item.id === batchId)) return { success: false as const, message: "That batch is not assigned to you for this class subject and academic year." };

  const safeFileName = `${crypto.randomUUID()}.${extension}`;
  const objectPath = `${context.userId}/${classSubjectId}/${safeFileName}`;
  const { error: uploadError } = await context.supabase.storage.from(BUCKET).upload(objectPath, file, { contentType: expectedMime, upsert: false });
  if (uploadError) {
    console.error("[teacher-materials] storage upload failed", { code: uploadError.name, path: objectPath });
    return { success: false as const, message: "The file could not be uploaded. Check the file and your access, then try again." };
  }

  const { error: insertError } = await context.supabase.from("subject_materials").insert({
    class_subject_id: classSubjectId, batch_id: batchId, title, description: description || null,
    file_url: objectPath, material_type: type, uploaded_by: context.userId,
  });
  if (insertError) {
    const { error: cleanupError } = await context.supabase.storage.from(BUCKET).remove([objectPath]);
    if (cleanupError) console.error("[teacher-materials] uploaded object cleanup failed", { code: cleanupError.name, path: objectPath });
    console.error("[teacher-materials] database insert failed", { code: insertError.code });
    return { success: false as const, message: "The material record could not be saved. The upload was not completed; please try again." };
  }

  revalidatePath("/teacher/materials");
  return { success: true as const };
}

export async function getTeacherMaterials() {
  const context = await getTeacherContext();
  if (!context) return { success: false as const, message: "Your teacher account could not be verified. Sign in again or contact the administrator.", materials: [] };
  const { data, error } = await context.supabase.from("subject_materials")
    .select("id,title,description,file_url,material_type,batch_id,created_at,class_subject_id")
    .order("created_at", { ascending: false }).limit(100);
  if (error) {
    logMaterialQueryError("materials listing query", error);
    return { success: false as const, message: "Study materials could not be loaded. Check your access and try again.", materials: [] };
  }
  const materialRows = rows(data);
  const classSubjectIds = [...new Set(materialRows.flatMap((item) => typeof item.class_subject_id === "string" ? [item.class_subject_id] : []))];
  const batchIds = [...new Set(materialRows.flatMap((item) => typeof item.batch_id === "string" ? [item.batch_id] : []))];
  const [classSubjectsResult, batchesResult] = await Promise.all([
    classSubjectIds.length ? context.supabase.from("class_subjects").select("id,class_id,subject_id").in("id", classSubjectIds) : Promise.resolve({ data: [], error: null }),
    batchIds.length ? context.supabase.from("batches").select("*").in("id", batchIds) : Promise.resolve({ data: [], error: null }),
  ]);
  if (classSubjectsResult.error || batchesResult.error) {
    if (classSubjectsResult.error) logMaterialQueryError("class subject details query", classSubjectsResult.error);
    if (batchesResult.error) logMaterialQueryError("batch details query", batchesResult.error);
    return { success: false as const, message: "Class, subject or batch details could not be loaded. Check your access and try again.", materials: [] };
  }
  const classSubjects = rows(classSubjectsResult.data);
  const classIds = [...new Set(classSubjects.flatMap((item) => typeof item.class_id === "string" ? [item.class_id] : []))];
  const subjectIds = [...new Set(classSubjects.flatMap((item) => typeof item.subject_id === "string" ? [item.subject_id] : []))];
  const [classesResult, subjectsResult] = await Promise.all([
    classIds.length ? context.supabase.from("classes").select("*").in("id", classIds) : Promise.resolve({ data: [], error: null }),
    subjectIds.length ? context.supabase.from("subjects").select("*").in("id", subjectIds) : Promise.resolve({ data: [], error: null }),
  ]);
  if (classesResult.error || subjectsResult.error) {
    if (classesResult.error) logMaterialQueryError("class details query", classesResult.error);
    if (subjectsResult.error) logMaterialQueryError("subject details query", subjectsResult.error);
    return { success: false as const, message: "Class or subject details could not be loaded. Check your access and try again.", materials: [] };
  }
  const classes = rows(classesResult.data);
  const subjects = rows(subjectsResult.data);
  const batches = rows(batchesResult.data);
  const materials = materialRows.flatMap((item) => {
    if (typeof item.id !== "string" || typeof item.title !== "string") return [];
    const classSubject = classSubjects.find((row) => row.id === item.class_subject_id);
    const classRecord = classes.find((row) => row.id === classSubject?.class_id);
    const subjectRecord = subjects.find((row) => row.id === classSubject?.subject_id);
    const batchRecord = batches.find((row) => row.id === item.batch_id);
    const path = typeof item.file_url === "string" ? item.file_url : "";
    return [{
      id: item.id, title: item.title, description: typeof item.description === "string" ? item.description : "",
      className: label(classRecord, "Class", "name", "class_name", "label"),
      subjectName: label(subjectRecord, "Subject", "name", "subject_name", "label"),
      batchName: item.batch_id ? label(batchRecord, "Batch", "batch_name", "name", "label") : "",
      type: typeof item.material_type === "string" ? item.material_type : "resource",
      uploadedAt: typeof item.created_at === "string" ? item.created_at.slice(0, 10) : "—",
      fileName: path.split("/").pop() ?? "File",
    }];
  });
  return { success: true as const, materials };
}

export async function getTeacherMaterialUrl(idInput: unknown, download = false) {
  const context = await getTeacherContext();
  if (!context) return { success: false as const, message: "Your teacher account could not be verified." };
  if (!uuid(idInput)) return { success: false as const, message: "Invalid material." };
  const { data: material, error } = await context.supabase.from("subject_materials").select("file_url,class_subject_id")
    .eq("id", idInput).maybeSingle();
  if (error || typeof material?.file_url !== "string") return { success: false as const, message: "This material is unavailable or you do not have access." };
  const path = material.file_url;
  if (typeof material.class_subject_id !== "string" || path.split("/").length !== 3 || !path.startsWith(`${context.userId}/${material.class_subject_id}/`)) return { success: false as const, message: "This material file path could not be verified." };
  const { data, error: signedError } = await context.supabase.storage.from(BUCKET).createSignedUrl(path, 120, download ? { download: true } : undefined);
  if (signedError || !data?.signedUrl) return { success: false as const, message: "A temporary file link could not be created. Check your access and try again." };
  return { success: true as const, url: data.signedUrl };
}

export async function updateTeacherMaterial(input: unknown) {
  const context = await getTeacherContext();
  if (!context) return { success: false as const, message: "Your teacher account could not be verified." };
  if (!input || typeof input !== "object") return { success: false as const, message: "Invalid material details." };
  const value = input as Row;
  if (!uuid(value.id) || typeof value.title !== "string" || typeof value.description !== "string" || !MATERIAL_TYPES.has(String(value.type))) {
    return { success: false as const, message: "Enter a title, description and valid material type." };
  }
  const title = value.title.trim();
  const description = value.description.trim();
  if (!title || title.length > 200 || description.length > 2000) return { success: false as const, message: "Title must be 1–200 characters and description no more than 2,000 characters." };
  const { data, error } = await context.supabase.from("subject_materials")
    .update({ title, description: description || null, material_type: value.type, updated_at: new Date().toISOString() })
    .eq("id", value.id).eq("uploaded_by", context.userId).select("id").maybeSingle();
  if (error || !data) return { success: false as const, message: "Material details could not be updated. Check that it is still assigned to you and try again." };
  revalidatePath("/teacher/materials");
  return { success: true as const };
}

export async function deleteTeacherMaterial(idInput: unknown) {
  const context = await getTeacherContext();
  if (!context) return { success: false as const, message: "Your teacher account could not be verified." };
  if (!uuid(idInput)) return { success: false as const, message: "Invalid material." };
  const { data: material, error: lookupError } = await context.supabase.from("subject_materials")
    .select("id,file_url").eq("id", idInput).eq("uploaded_by", context.userId).maybeSingle();
  if (lookupError || !material) return { success: false as const, message: "Material not found or you do not have permission to delete it." };
  if (typeof material.file_url !== "string" || material.file_url.split("/").length !== 3 || !material.file_url.startsWith(`${context.userId}/`)) return { success: false as const, message: "The material file path could not be verified." };
  const { error: deleteError } = await context.supabase.from("subject_materials").delete().eq("id", idInput).eq("uploaded_by", context.userId);
  if (deleteError) return { success: false as const, message: "The material could not be deleted. Check your access and try again." };
  const { error: storageError } = await context.supabase.storage.from(BUCKET).remove([material.file_url]);
  if (storageError) console.error("[teacher-materials] deleted row has an orphaned storage object", { code: storageError.name, path: material.file_url });
  revalidatePath("/teacher/materials");
  return { success: true as const, message: storageError ? "Material removed. Its stored file could not be cleaned up and was logged for review." : undefined };
}
