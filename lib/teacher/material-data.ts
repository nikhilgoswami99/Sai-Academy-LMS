import "server-only";
import { getTeacherContext } from "@/lib/auth/teacher";
import type { TeacherRow } from "@/lib/teacher/assigned-data";

export type MaterialSubjectOption = { id: string; label: string; classWideAllowed: boolean; batches: { id: string; label: string }[] };
export type MaterialClassOption = { id: string; label: string; subjects: MaterialSubjectOption[] };

const rows = (value: unknown): TeacherRow[] => Array.isArray(value) ? value as TeacherRow[] : [];
const relation = (value: unknown): TeacherRow | undefined => Array.isArray(value) ? value[0] as TeacherRow | undefined : value as TeacherRow | undefined;
const id = (value: unknown) => typeof value === "string" ? value : null;
const label = (row: TeacherRow, fallback: string, ...keys: string[]) => {
  for (const key of keys) if (typeof row[key] === "string" && row[key]) return row[key] as string;
  return fallback;
};

export async function getTeacherMaterialOptions() {
  const context = await getTeacherContext();
  if (!context) return { success: false as const, kind: "unauthorized" as const, message: "Your teacher account could not be verified. Sign in again or contact the academy administrator." };

  const { supabase, teacher } = context;
  const yearResult = await supabase.from("academic_years").select("id").eq("is_current", true).maybeSingle();
  if (yearResult.error) {
    console.error("[teacher-materials] current academic year lookup failed", yearResult.error);
    return { success: false as const, kind: "error" as const, message: "The current academic year could not be loaded. Try again later." };
  }
  if (!yearResult.data) return { success: true as const, yearMissing: true, classes: [] as MaterialClassOption[] };
  const yearId = yearResult.data.id;

  const assignmentsResult = await supabase
    .from("teacher_subject_assignments")
    .select("id, status, class_subjects!inner(id, status, academic_year_id, class_id, subject_id, subjects!inner(*), classes!inner(*)), teacher_assignments!inner(id, teacher_id, status, unassigned_at, academic_year_id, class_id, batch_id, batches(*))")
    .eq("status", "active")
    .eq("class_subjects.status", "active")
    .eq("class_subjects.academic_year_id", yearId)
    .eq("teacher_assignments.teacher_id", teacher.id)
    .eq("teacher_assignments.status", "active")
    .is("teacher_assignments.unassigned_at", null)
    .eq("teacher_assignments.academic_year_id", yearId);

  if (assignmentsResult.error) {
    console.error("[teacher-materials] subject assignment lookup failed", assignmentsResult.error);
    return { success: false as const, kind: "error" as const, message: "Your assigned subjects and classes could not be loaded. Check your access and try again." };
  }

  const classMap = new Map<string, { label: string; subjects: Map<string, { label: string; classWideAllowed: boolean; batches: Map<string, string> }> }>();
  for (const item of rows(assignmentsResult.data)) {
    const classSubject = relation(item.class_subjects);
    const assignment = relation(item.teacher_assignments);
    const subject = relation(classSubject?.subjects);
    const classRecord = relation(classSubject?.classes);
    const batch = relation(assignment?.batches);
    const classId = id(classSubject?.class_id);
    const subjectId = id(classSubject?.subject_id) ?? id(subject?.id);
    if (!classId || !subjectId || !classSubject || !assignment || !subject || !classRecord) continue;

    const assignmentClassId = id(assignment.class_id) ?? id(batch?.class_id);
    if (assignmentClassId !== classId) continue;

    const classOption = classMap.get(classId) ?? { label: label(classRecord, "Assigned class", "name", "class_name", "label"), subjects: new Map() };
    const subjectOption = classOption.subjects.get(subjectId) ?? { label: label(subject, "Assigned subject", "name", "subject_name", "label"), classWideAllowed: false, batches: new Map<string, string>() };
    if (id(assignment.class_id) === classId) subjectOption.classWideAllowed = true;
    const batchId = id(assignment.batch_id);
    if (batchId && batch) subjectOption.batches.set(batchId, label(batch, "Assigned batch", "name", "batch_name", "label"));
    classOption.subjects.set(subjectId, subjectOption);
    classMap.set(classId, classOption);
  }

  const classes = [...classMap.entries()].map(([classId, item]) => ({
    id: classId,
    label: item.label,
    subjects: [...item.subjects.entries()].map(([subjectId, subject]) => ({
      id: subjectId,
      label: subject.label,
      classWideAllowed: subject.classWideAllowed,
      batches: [...subject.batches.entries()].map(([batchId, label]) => ({ id: batchId, label })),
    })),
  }));
  return { success: true as const, yearMissing: false, classes };
}
