import "server-only";

import { createClient } from "@/lib/supabase/server";

type Row = Record<string, unknown>;
const rows = (value: unknown): Row[] => Array.isArray(value) ? value as Row[] : [];
const relation = (value: unknown): Row | undefined => Array.isArray(value) ? value[0] as Row | undefined : value as Row | undefined;

export type StudentMaterial = {
  id: string;
  title: string;
  description: string;
  type: string;
  uploadedAt: string;
};
export type StudentSubjectMaterials = {
  id: string;
  name: string;
  materials: StudentMaterial[];
};
export type StudentMaterialsResult =
  | { success: true; hasSubjects: boolean; groups: StudentSubjectMaterials[] }
  | { success: false; message: string };

function logQueryError(operation: string, error: { code?: string; message?: string }) {
  console.error(`[student-materials] ${operation} failed`, {
    code: error.code,
    message: error.message,
  });
}

export async function getStudentSubjectMaterials(): Promise<StudentMaterialsResult> {
  const supabase = await createClient();
  const { data: { user }, error: authError } = await supabase.auth.getUser();
  if (authError || !user) return { success: false, message: "Sign in again to view your study materials." };

  const { data: student, error: studentError } = await supabase
    .from("students").select("id").eq("profile_id", user.id).maybeSingle();
  if (studentError || !student || typeof student.id !== "string") {
    if (studentError) logQueryError("student lookup", studentError);
    return { success: false, message: "Your student record could not be loaded. Sign in again or contact the academy." };
  }

  const { data: years, error: yearsError } = await supabase
    .from("academic_years").select("id").eq("is_current", true);
  if (yearsError) {
    logQueryError("current academic year lookup", yearsError);
    return { success: false, message: "The current academic year could not be loaded. Try again later." };
  }
  const yearIds = rows(years).flatMap((year) => typeof year.id === "string" ? [year.id] : []);
  if (!yearIds.length) return { success: true, hasSubjects: false, groups: [] };

  const { data: enrollments, error: enrollmentError } = await supabase
    .from("student_enrollments").select("id,academic_year_id,class_id,board_id,status")
    .eq("student_id", student.id).in("academic_year_id", yearIds).eq("status", "active");
  if (enrollmentError) {
    logQueryError("current student enrollment lookup", enrollmentError);
    return { success: false, message: "Your current enrollment could not be loaded. Try again later." };
  }
  const enrollment = rows(enrollments)[0];
  if (!enrollment || typeof enrollment.id !== "string" || typeof enrollment.academic_year_id !== "string") {
    return { success: true, hasSubjects: false, groups: [] };
  }

  const { data: subjectEnrollmentData, error: subjectEnrollmentError } = await supabase
    .from("student_subject_enrollments")
    .select("id,class_subject_id,status")
    .eq("student_enrollment_id", enrollment.id)
    .eq("status", "active");
  if (subjectEnrollmentError) {
    logQueryError("active subject enrollment lookup", subjectEnrollmentError);
    return { success: false, message: "Your enrolled subjects could not be loaded. Try again later." };
  }
  const classSubjectIds = [...new Set(rows(subjectEnrollmentData).flatMap((item) =>
    typeof item.class_subject_id === "string" ? [item.class_subject_id] : [],
  ))];
  if (!classSubjectIds.length) return { success: true, hasSubjects: false, groups: [] };

  const { data: classSubjectData, error: classSubjectError } = await supabase
    .from("class_subjects")
    .select("id,class_id,subject_id,academic_year_id,board_id,status,subjects!inner(id,name,status)")
    .in("id", classSubjectIds)
    .eq("academic_year_id", enrollment.academic_year_id)
    .eq("status", "active")
    .eq("subjects.status", "active");
  if (classSubjectError) {
    logQueryError("active class subject lookup", classSubjectError);
    return { success: false, message: "Subject details could not be loaded. Try again later." };
  }

  const classSubjects = rows(classSubjectData).flatMap((item) => {
    const subject = relation(item.subjects);
    if (typeof item.id !== "string" || typeof item.class_id !== "string" ||
      item.class_id !== enrollment.class_id || item.board_id !== enrollment.board_id ||
      typeof subject?.id !== "string" || typeof subject.name !== "string") return [];
    return [{ id: item.id, subjectId: subject.id, subjectName: subject.name }];
  });
  const groups: StudentSubjectMaterials[] = classSubjects.map((item) => ({ id: item.id, name: item.subjectName, materials: [] }));
  const visibleClassSubjectIds = classSubjects.map((item) => item.id);
  if (!visibleClassSubjectIds.length) return { success: true, hasSubjects: false, groups: [] };

  // The authenticated client and existing material RLS determine which rows,
  // including batch-restricted rows, are visible to this student.
  const { data: materialData, error: materialError } = await supabase
    .from("subject_materials")
    .select("id,class_subject_id,title,description,material_type,created_at")
    .in("class_subject_id", visibleClassSubjectIds)
    .order("created_at", { ascending: false });
  if (materialError) {
    logQueryError("visible study material lookup", materialError);
    return { success: false, message: "Study materials could not be loaded. Try again later." };
  }

  for (const item of rows(materialData)) {
    if (typeof item.id !== "string" || typeof item.class_subject_id !== "string" || typeof item.title !== "string") continue;
    const group = groups.find((entry) => entry.id === item.class_subject_id);
    if (!group) continue;
    group.materials.push({
      id: item.id,
      title: item.title,
      description: typeof item.description === "string" ? item.description : "",
      type: typeof item.material_type === "string" ? item.material_type : "Resource",
      uploadedAt: typeof item.created_at === "string" ? item.created_at.slice(0, 10) : "",
    });
  }

  return { success: true, hasSubjects: groups.length > 0, groups };
}
