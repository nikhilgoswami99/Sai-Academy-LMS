import "server-only";
import { getTeacherContext } from "@/lib/auth/teacher";
import type { TeacherRow } from "@/lib/teacher/assigned-data";

export type MaterialSubjectOption = { id: string; label: string; classSubjectId: string; classWideAllowed: boolean; batches: { id: string; label: string }[] };
export type MaterialClassOption = { id: string; label: string; subjects: MaterialSubjectOption[] };

const rows = (value: unknown): TeacherRow[] => Array.isArray(value) ? value as TeacherRow[] : [];
const relation = (value: unknown): TeacherRow | undefined => Array.isArray(value) ? value[0] as TeacherRow | undefined : value as TeacherRow | undefined;
const id = (value: unknown) => typeof value === "string" ? value : null;
const label = (row: TeacherRow, fallback: string, ...keys: string[]) => {
  for (const key of keys) if (typeof row[key] === "string" && row[key]) return row[key] as string;
  return fallback;
};

function logMaterialDataError(operation: string, error: unknown) {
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

export async function getTeacherMaterialOptions() {
  const diagnose = (event: string, details: Record<string, number | boolean>) => {
    if (process.env.NODE_ENV !== "production") console.info(`[teacher-materials] ${event}`, details);
  };
  const context = await getTeacherContext();
  if (!context) return { success: false as const, kind: "unauthorized" as const, message: "Your teacher account could not be verified. Sign in again or contact the academy administrator." };

  const { supabase, teacher } = context;
  const yearResult = await supabase.from("academic_years").select("id").eq("is_current", true).maybeSingle();
  if (yearResult.error) {
    logMaterialDataError("current academic year lookup", yearResult.error);
    return { success: false as const, kind: "error" as const, message: "The current academic year could not be loaded. Try again later." };
  }
  if (!yearResult.data) {
    diagnose("upload options unavailable: no visible current academic year", { hasCurrentYear: false });
    return { success: true as const, yearMissing: true, yearId: null, classes: [] as MaterialClassOption[] };
  }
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
    logMaterialDataError("subject assignment lookup", assignmentsResult.error);
    return { success: false as const, kind: "error" as const, message: "Your assigned subjects and classes could not be loaded. Check your access and try again." };
  }

  const assignmentRows = rows(assignmentsResult.data);
  let incompleteRows = 0;
  let classMismatchRows = 0;
  const classMap = new Map<string, { label: string; subjects: Map<string, { id: string; label: string; classSubjectId: string; classWideAllowed: boolean; batches: Map<string, string> }> }>();
  for (const item of assignmentRows) {
    const classSubject = relation(item.class_subjects);
    const assignment = relation(item.teacher_assignments);
    const subject = relation(classSubject?.subjects);
    const classRecord = relation(classSubject?.classes);
    const batch = relation(assignment?.batches);
    const classId = id(classSubject?.class_id);
    const subjectId = id(classSubject?.subject_id) ?? id(subject?.id);
    if (!classId || !subjectId || !classSubject || !assignment || !subject || !classRecord || !id(classSubject.id)) {
      incompleteRows += 1;
      continue;
    }

    const assignmentClassId = id(assignment.class_id) ?? id(batch?.class_id);
    if (assignmentClassId !== classId) {
      classMismatchRows += 1;
      continue;
    }

    const classOption = classMap.get(classId) ?? { label: label(classRecord, "Assigned class", "name", "class_name", "label"), subjects: new Map() };
    const classSubjectId = id(classSubject.id) ?? "";
    // Keep board-specific class_subject rows separate even when they point to
    // the same subject record. The class_subject id is the assignment unit.
    const subjectOption = classOption.subjects.get(classSubjectId) ?? { id: subjectId, label: label(subject, "Assigned subject", "name", "subject_name", "label"), classSubjectId, classWideAllowed: false, batches: new Map<string, string>() };
    if (id(assignment.class_id) === classId) subjectOption.classWideAllowed = true;
    const batchId = id(assignment.batch_id);
    if (batchId && batch) subjectOption.batches.set(batchId, label(batch, "Assigned batch", "name", "batch_name", "label"));
    classOption.subjects.set(classSubjectId, subjectOption);
    classMap.set(classId, classOption);
  }

  const classes = [...classMap.entries()].map(([classId, item]) => ({
    id: classId,
    label: item.label,
    subjects: [...item.subjects.values()].map((subject) => ({
      id: subject.id,
      label: subject.label,
      classSubjectId: subject.classSubjectId,
      classWideAllowed: subject.classWideAllowed,
      batches: [...subject.batches.entries()].map(([batchId, label]) => ({ id: batchId, label })),
    })),
  }));
  if (!classes.length) {
    diagnose("upload options empty after assignment lookup", {
      hasCurrentYear: true,
      assignmentRows: assignmentRows.length,
      incompleteRows,
      classMismatchRows,
      eligibleClasses: classes.length,
      eligibleSubjects: 0,
    });
  }
  return { success: true as const, yearMissing: false, yearId, classes };
}
