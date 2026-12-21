import "server-only";
import { getTeacherContext } from "@/lib/auth/teacher";
import { getTeacherMaterialOptions } from "@/lib/teacher/material-data";

export type TeacherRow = Record<string, unknown>;
const asRows = (data: unknown): TeacherRow[] => Array.isArray(data) ? data as TeacherRow[] : [];
const text = (row: TeacherRow | undefined, ...keys: string[]) => {
  for (const key of keys) {
    const value = row?.[key];
    if (typeof value === "string" || typeof value === "number") return String(value);
  }
  return "—";
};
const optionName = (row: TeacherRow | undefined, fallback: string) => text(row, "name", "class_name", "batch_name", "academic_year", "year", "label", "code") === "—" ? fallback : text(row, "name", "class_name", "batch_name", "academic_year", "year", "label", "code");

export type TeacherScopeResult =
  | { success: true; supabase: Awaited<ReturnType<typeof import("@/lib/supabase/server").createClient>>; teacherName: string; teacherSubject: string | null; yearName: string; yearId: string | null; assignments: TeacherRow[]; classes: TeacherRow[]; batches: TeacherRow[]; students: TeacherRow[]; enrollments: TeacherRow[]; batchEnrollments: TeacherRow[] }
  | { success: false; message: string };

export type TeacherSubjectStudent = {
  id: string;
  name: string;
  rollNumber: string;
  profilePictureUrl: string | null;
  schoolName: string | null;
};
export type TeacherSubjectStudentGroup = {
  classId: string;
  className: string;
  subjectId: string;
  subjectName: string;
  classSubjectId: string;
  students: TeacherSubjectStudent[];
};
export type TeacherSubjectStudentGroupsResult =
  | { success: true; yearMissing: boolean; groups: TeacherSubjectStudentGroup[] }
  | { success: false; message: string };

/** Fetches only current-year students whose active subject enrollment matches
 * one of the logged-in teacher's active class-subject assignments. */
export async function getTeacherSubjectStudentGroups(): Promise<TeacherSubjectStudentGroupsResult> {
  const options = await getTeacherMaterialOptions();
  if (!options.success) return { success: false, message: options.message };
  if (options.yearMissing || !options.yearId) return { success: true, yearMissing: true, groups: [] };

  const groups: TeacherSubjectStudentGroup[] = options.classes.flatMap((classOption) =>
    classOption.subjects.filter((subject) => Boolean(subject.classSubjectId)).map((subject) => ({
      classId: classOption.id,
      className: classOption.label,
      subjectId: subject.id,
      subjectName: subject.label,
      classSubjectId: subject.classSubjectId,
      students: [],
    })),
  );
  const classSubjectIds = [...new Set(groups.map((group) => group.classSubjectId).filter(Boolean))];
  if (!classSubjectIds.length) return { success: true, yearMissing: false, groups };

  const context = await getTeacherContext();
  if (!context) return { success: false, message: "Your teacher account could not be verified. Sign in again or contact the academy administrator." };
  const { supabase } = context;

  const subjectEnrollmentsResult = await supabase.from("student_subject_enrollments")
    .select("id,student_enrollment_id,class_subject_id,status")
    .in("class_subject_id", classSubjectIds)
    .eq("status", "active");
  if (subjectEnrollmentsResult.error) {
    console.error("[teacher-dashboard] student subject enrollment query failed", {
      code: subjectEnrollmentsResult.error.code,
      message: subjectEnrollmentsResult.error.message,
    });
    return { success: false, message: "Students enrolled in your assigned subjects could not be loaded. Check your access and try again." };
  }
  const subjectEnrollments = asRows(subjectEnrollmentsResult.data);
  const enrollmentIds = [...new Set(subjectEnrollments.flatMap((row) =>
    typeof row.student_enrollment_id === "string" ? [row.student_enrollment_id] : [],
  ))];
  if (!enrollmentIds.length) return { success: true, yearMissing: false, groups };

  const studentEnrollmentsResult = await supabase.from("student_enrollments")
    .select("id,student_id,academic_year_id,roll_number,class_id,status")
    .in("id", enrollmentIds)
    .eq("academic_year_id", options.yearId)
    .eq("status", "active");
  if (studentEnrollmentsResult.error) {
    console.error("[teacher-dashboard] current student enrollment query failed", {
      code: studentEnrollmentsResult.error.code,
      message: studentEnrollmentsResult.error.message,
    });
    return { success: false, message: "Current student enrollment records could not be loaded. Check your access and try again." };
  }
  const studentEnrollments = asRows(studentEnrollmentsResult.data);
  const activeEnrollmentById = new Map(studentEnrollments.flatMap((row) =>
    typeof row.id === "string" && typeof row.student_id === "string"
      ? [[row.id, row] as const]
      : [],
  ));
  const eligible = subjectEnrollments.flatMap((subjectEnrollment) => {
    if (typeof subjectEnrollment.student_enrollment_id !== "string" || typeof subjectEnrollment.class_subject_id !== "string") return [];
    const enrollment = activeEnrollmentById.get(subjectEnrollment.student_enrollment_id);
    if (!enrollment || typeof enrollment.student_id !== "string") return [];
    const group = groups.find((item) => item.classSubjectId === subjectEnrollment.class_subject_id);
    if (!group || enrollment.class_id !== group.classId) return [];
    return [{ group, enrollment }];
  });
  const studentIds = [...new Set(eligible.map(({ enrollment }) => enrollment.student_id as string))];
  if (!studentIds.length) return { success: true, yearMissing: false, groups };

  const studentsResult = await supabase.from("students")
    .select("id,full_name,profile_picture_url,school_name")
    .in("id", studentIds);
  if (studentsResult.error) {
    console.error("[teacher-dashboard] assigned student lookup failed", {
      code: studentsResult.error.code,
      message: studentsResult.error.message,
    });
    return { success: false, message: "Your assigned students could not be loaded. Check your access and try again." };
  }
  const studentsById = new Map(asRows(studentsResult.data).flatMap((row) =>
    typeof row.id === "string" ? [[row.id, row] as const] : [],
  ));
  const rostered = new Set<string>();
  for (const { group, enrollment } of eligible) {
    const studentId = String(enrollment.student_id);
    const student = studentsById.get(studentId);
    if (!student || rostered.has(`${group.classId}:${group.subjectId}:${studentId}`)) continue;
    rostered.add(`${group.classId}:${group.subjectId}:${studentId}`);
    group.students.push({
      id: studentId,
      name: typeof student.full_name === "string" && student.full_name.trim() ? student.full_name : "Student",
      rollNumber: typeof enrollment.roll_number === "string" && enrollment.roll_number.trim() ? enrollment.roll_number : "—",
      profilePictureUrl: typeof student.profile_picture_url === "string" ? student.profile_picture_url : null,
      schoolName: typeof student.school_name === "string" ? student.school_name : null,
    });
  }
  return { success: true, yearMissing: false, groups };
}

export async function getTeacherScope(): Promise<TeacherScopeResult> {
  const context = await getTeacherContext();
  if (!context) return { success: false, message: "Your teacher account could not be verified. Sign in again or contact the academy administrator." };
  const { supabase, teacher } = context;
  const [yearResult, assignmentsResult] = await Promise.all([
    supabase.from("academic_years").select("id,name,is_current").eq("is_current", true),
    supabase.from("teacher_assignments").select("id,teacher_id,class_id,batch_id,academic_year_id,assigned_at,unassigned_at,status").eq("teacher_id", teacher.id).order("assigned_at", { ascending: false }),
  ]);
  if (yearResult.error || assignmentsResult.error) {
    console.error("[teacher-pages] assignment scope query failed", yearResult.error ?? assignmentsResult.error);
    return { success: false, message: "Your assigned classes and batches could not be loaded. Check your access and try again." };
  }
  const year = asRows(yearResult.data)[0];
  const teacherSubjectValue = (teacher as TeacherRow).specialization;
  const yearId = typeof year?.id === "string" ? year.id : null;
  const allAssignments = asRows(assignmentsResult.data);
  const assignments = allAssignments.filter((row) => row.status === "active" && !row.unassigned_at && (!yearId || row.academic_year_id === yearId));
  const classIds = [...new Set(assignments.map((row) => row.class_id).filter((id): id is string => typeof id === "string"))];
  const batchIds = [...new Set(assignments.map((row) => row.batch_id).filter((id): id is string => typeof id === "string"))];
  const [classesResult, batchesResult] = await Promise.all([
    classIds.length ? supabase.from("classes").select("*").in("id", classIds) : Promise.resolve({ data: [], error: null }),
    batchIds.length ? supabase.from("batches").select("*").in("id", batchIds) : Promise.resolve({ data: [], error: null }),
  ]);
  if (classesResult.error || batchesResult.error) {
    console.error("[teacher-pages] assigned class/batch query failed", classesResult.error ?? batchesResult.error);
    return { success: false, message: "Your assigned classes or batches could not be loaded. Check your access and try again." };
  }
  let classes = asRows(classesResult.data);
  const batches = asRows(batchesResult.data);
  const assignedClassIds = [...new Set([...classIds, ...batches.map((row) => row.class_id).filter((id): id is string => typeof id === "string")])];
  const linkedClassIds = assignedClassIds.filter((id) => !classes.some((row) => row.id === id));
  if (linkedClassIds.length) {
    const linkedClasses = await supabase.from("classes").select("*").in("id", linkedClassIds);
    if (linkedClasses.error) {
      console.error("[teacher-pages] batch class lookup failed", linkedClasses.error);
      return { success: false, message: "Classes associated with your assigned batches could not be loaded." };
    }
    classes = [...classes, ...asRows(linkedClasses.data)];
  }
  const [classEnrollmentsResult, batchEnrollmentsResult] = await Promise.all([
    assignedClassIds.length && yearId
      ? supabase.from("student_enrollments").select("student_id,class_id,academic_year_id,roll_number,status").in("class_id", assignedClassIds).eq("academic_year_id", yearId).eq("status", "active")
      : Promise.resolve({ data: [], error: null }),
    batchIds.length
      ? supabase.from("student_batch_enrollments").select("student_id,batch_id,status,left_at").in("batch_id", batchIds).eq("status", "active")
      : Promise.resolve({ data: [], error: null }),
  ]);
  if (classEnrollmentsResult.error || batchEnrollmentsResult.error) {
    console.error("[teacher-pages] assigned student enrollment query failed", classEnrollmentsResult.error ?? batchEnrollmentsResult.error);
    return { success: false, message: "Students in your current assignments could not be loaded. Check your access and try again." };
  }
  const classEnrollments = asRows(classEnrollmentsResult.data);
  const batchEnrollments = asRows(batchEnrollmentsResult.data).filter((row) => !row.left_at);
  const studentIds = [...new Set([...classEnrollments, ...batchEnrollments].map((row) => row.student_id).filter((id): id is string => typeof id === "string"))];
  const studentsResult = studentIds.length
    ? await supabase.from("students").select("*").in("id", studentIds)
    : { data: [], error: null };
  if (studentsResult.error) {
    console.error("[teacher-pages] assigned student query failed", studentsResult.error);
    return { success: false, message: "Your assigned students could not be loaded. Check your access and try again." };
  }
  return {
    success: true,
    supabase,
    teacherName: text(teacher as TeacherRow, "full_name"),
    teacherSubject: typeof teacherSubjectValue === "string" && teacherSubjectValue.trim() ? teacherSubjectValue.trim() : null,
    yearName: yearId ? optionName(year, "Current academic year") : "No current academic year",
    yearId,
    assignments: allAssignments,
    classes,
    batches,
    students: asRows(studentsResult.data),
    enrollments: classEnrollments,
    batchEnrollments,
  };
}

export function teacherText(row: TeacherRow | undefined, ...keys: string[]) { return text(row, ...keys); }
export function teacherLabel(row: TeacherRow | undefined, fallback: string) { return optionName(row, fallback); }
