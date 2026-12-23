"use server";

import { revalidatePath } from "next/cache";
import { getSuperAdminContext } from "@/lib/auth/super-admin";
import { teacherAssignmentSchema, teacherCreateSchema, teacherUpdateSchema } from "@/lib/validation/teacher";

const TEACHER_ROLE_ID = "e9893d00-02a7-4815-8e11-0cc83661650d";
type Row = Record<string, unknown>;
const rows = (value: unknown): Row[] => Array.isArray(value) ? value as Row[] : [];
const str = (row: Row, key: string) => typeof row[key] === "string" ? row[key] as string : "";
function optionLabel(row: Row, candidates: string[], fallback: string) {
  for (const key of candidates) {
    const value = row[key];
    if ((typeof value === "string" || typeof value === "number") && String(value).trim()) return String(value).trim();
  }
  const start = row.start_year ?? row.start_date;
  const end = row.end_year ?? row.end_date;
  if (start != null && end != null) return `${String(start)}–${String(end)}`;
  return fallback;
}

export async function listTeachers() {
  const auth = await getSuperAdminContext();
  if (!auth.success) return { success: false as const, message: auth.message, teachers: [] };
  const { data, error } = await auth.admin.from("teachers").select("id,full_name,email,phone,qualification,specialization,joining_date,status,profile_id,profile_picture_url").order("full_name");
  if (error) return { success: false as const, message: "Teacher records could not be loaded.", teachers: [] };
  const teachers = rows(data);
  const ids = teachers.map((t) => t.id).filter((id): id is string => typeof id === "string");
  const [yearResult, classResult, batchResult] = await Promise.all([
    auth.admin.from("academic_years").select("id,name,is_current"),
    auth.supabase.from("classes").select("*"),
    auth.supabase.from("batches").select("*"),
  ]);
  const assignmentResult = ids.length
    ? await auth.supabase.from("teacher_assignments").select("id,teacher_id,class_id,batch_id,academic_year_id,assigned_at,unassigned_at,status").in("teacher_id", ids).order("assigned_at", { ascending: false })
    : null;
  const assignments = assignmentResult?.data ?? [];
  const classRows = classResult.data;
  if (assignmentResult?.error || classResult.error || batchResult.error) return { success: false as const, message: "Teacher assignments could not be loaded.", teachers: [] };
  const assignmentRows = rows(assignments);
  const classes = rows(classRows);
  const batches = rows(batchResult.data);
  const years = rows(yearResult.data);
  const assignmentIds = assignmentRows.map((a) => a.id).filter((id): id is string => typeof id === "string");
  const subjectResult = assignmentIds.length ? await auth.supabase.from("teacher_subject_assignments").select("teacher_assignment_id,class_subjects!inner(subjects!inner(name),boards(name,board_name))").in("teacher_assignment_id", assignmentIds).eq("status", "active") : { data: [], error: null };
  if (subjectResult.error) return { success: false as const, message: "Teacher subject assignments could not be loaded.", teachers: [] };
  const subjectNameByAssignment = new Map<string, string[]>();
  for (const item of rows(subjectResult.data)) {
    const cs = Array.isArray(item.class_subjects) ? item.class_subjects[0] as Row : item.class_subjects as Row;
    const subject = Array.isArray(cs?.subjects) ? cs.subjects[0] as Row : cs?.subjects as Row;
    const board = Array.isArray(cs?.boards) ? cs.boards[0] as Row : cs?.boards as Row;
    const name = str(subject ?? {}, "name");
    const boardName = typeof board?.name === "string" ? board.name : typeof board?.board_name === "string" ? board.board_name : "";
    const assignmentId = str(item, "teacher_assignment_id");
    if (!assignmentId || !name) continue;
    const value = boardName ? `${name} (${boardName})` : name;
    subjectNameByAssignment.set(assignmentId, [...(subjectNameByAssignment.get(assignmentId) ?? []), value]);
  }
  return { success: true as const, teachers: teachers.map((t) => ({
    id: str(t, "id"), fullName: str(t, "full_name"), email: str(t, "email"), phone: str(t, "phone"),
    qualification: str(t, "qualification"), specialization: str(t, "specialization"), joiningDate: str(t, "joining_date"), status: str(t, "status"), profilePictureUrl: str(t, "profile_picture_url"),
    assignments: assignmentRows.filter((a) => a.teacher_id === t.id).length,
    assignmentRows: assignmentRows.filter((a) => a.teacher_id === t.id).map((a) => ({
      id: str(a, "id"), classId: str(a, "class_id"), batchId: str(a, "batch_id"), status: str(a, "status"), assignedAt: str(a, "assigned_at"), unassignedAt: str(a, "unassigned_at"),
      className: a.batch_id ? optionLabel(batches.find((b) => b.id === a.batch_id) ?? {}, ["batch_name", "name", "label"], "Batch") : optionLabel(classes.find((c) => c.id === a.class_id) ?? {}, ["name", "class_code"], "Class"),
      yearName: optionLabel(years.find((y) => y.id === a.academic_year_id) ?? {}, ["name", "academic_year", "year_name", "label"], "Academic year"),
      subjects: subjectNameByAssignment.get(str(a, "id")) ?? [],
    })),
  })), years: rows(yearResult.data).map((y) => ({ id: str(y, "id"), label: str(y, "name"), current: y.is_current === true })),
    classes: [], batches: [],
  };
}

export async function resetTeacherPassword(input: { teacherId: unknown; password: unknown; confirmation: unknown }) {
  const auth = await getSuperAdminContext();
  if (!auth.success) return { success: false as const, message: auth.message };
  if (typeof input.teacherId !== "string" || typeof input.password !== "string" || typeof input.confirmation !== "string" || input.password.length < 8 || input.password !== input.confirmation) {
    return { success: false as const, message: "Enter matching passwords with at least 8 characters." };
  }
  const { data: teacher, error } = await auth.admin.from("teachers").select("profile_id").eq("id", input.teacherId).maybeSingle();
  if (error || !teacher || typeof teacher.profile_id !== "string") return { success: false as const, message: "The teacher account could not be verified." };
  const profileId = teacher.profile_id;
  const { data: profile, error: profileError } = await auth.admin.from("profiles").select("id").eq("id", profileId).maybeSingle();
  if (profileError || profile?.id !== profileId) return { success: false as const, message: "The linked teacher profile could not be verified." };
  const { error: passwordError } = await auth.admin.auth.admin.updateUserById(profileId, { password: input.password });
  if (passwordError) return { success: false as const, message: "The password could not be reset." };
  const { error: flagError } = await auth.admin.from("profiles").update({ must_change_password: true }).eq("id", profileId);
  if (flagError) return { success: false as const, passwordChanged: true as const, message: "The password was changed, but the required password-change flag could not be confirmed. Contact support before the teacher signs in." };
  revalidatePath("/admin/teachers");
  return { success: true as const, message: "Password reset. The teacher must change it at next sign-in." };
}

type ProvisioningFailure = { code?: unknown; status?: unknown };
function provisioningError(operation: string, error: unknown) {
  const value = error && typeof error === "object" ? error as ProvisioningFailure : {};
  const diagnostic = {
    operation,
    code: typeof value.code === "string" ? value.code : undefined,
    status: typeof value.status === "number" ? value.status : undefined,
  };
  console.error("[teacher-provisioning] operation failed", diagnostic);
  const message = operation.includes("teacher")
    ? "Teacher account changes could not be completed. Check the server logs or try again."
    : "Teacher account setup could not be completed. Check the server logs or try again.";
  return { success: false as const, message };
}

async function removeTeacherProvisioningRows(
  admin: ReturnType<typeof import("@/lib/supabase/admin").createAdminClient>,
  userId: string,
  teacherId?: string,
) {
  let ok = true;
  if (teacherId) {
    const result = await admin.from("teachers").delete().eq("id", teacherId);
    if (result.error) { ok = false; provisioningError("rollback teacher row", result.error); }
  }
  const profile = await admin.from("profiles").delete().eq("id", userId);
  if (profile.error) { ok = false; provisioningError("rollback profile row", profile.error); }
  if (ok) {
    const authResult = await admin.auth.admin.deleteUser(userId);
    if (authResult.error) provisioningError("rollback Auth user", authResult.error);
  }
  return ok;
}

export async function createTeacher(input: unknown) {
  const auth = await getSuperAdminContext();
  if (!auth.success) return { success: false as const, message: auth.message };
  const parsed = teacherCreateSchema.safeParse(input);
  if (!parsed.success) return { success: false as const, message: "Check the teacher details and try again.", fieldErrors: parsed.error.flatten().fieldErrors };
  const d = parsed.data;
  let userId: string;
  let teacherId: string;
  try {
    const { data, error } = await auth.admin.auth.admin.createUser({ email: d.email, password: d.password, email_confirm: true });
    if (error) return provisioningError("Auth user creation", error);
    if (!data.user) return provisioningError("Auth user creation", new Error("Supabase Auth returned no user and no error."));
    userId = data.user.id;
    // Auth deployments commonly create profiles from an auth.users trigger.
    // The newly created Auth UUID is unique, so upsert safely handles either
    // that trigger-created row or the no-trigger case without duplicating it.
    const profile = await auth.admin.from("profiles").upsert(
      { id: userId, status: "active", full_name: d.fullName },
      { onConflict: "id" },
    );
    if (profile.error) {
      if (profile.status >= 400 && profile.status < 500) {
        const rollback = await auth.admin.auth.admin.deleteUser(userId);
        if (rollback.error) provisioningError("rollback Auth user after profile rejection", rollback.error);
      }
      return provisioningError("profiles upsert", profile.error);
    }

    const teacher = await auth.admin.from("teachers").insert({ profile_id: userId, full_name: d.fullName, email: d.email, phone: d.phone, qualification: d.qualification, specialization: d.specialization, address: d.address, joining_date: d.joiningDate, status: "active" }).select("id").single();
    if (teacher.error || !teacher.data) {
      if (teacher.error && teacher.status >= 400 && teacher.status < 500) {
        await removeTeacherProvisioningRows(auth.admin, userId);
      }
      return provisioningError("teachers insert", teacher.error ?? new Error("Supabase returned no teacher row."));
    }
    teacherId = teacher.data.id;

    const verifiedProfile = await auth.admin.from("profiles").select("must_change_password").eq("id", userId).maybeSingle();
    if (verifiedProfile.error || !verifiedProfile.data || verifiedProfile.data.must_change_password !== true) {
      await removeTeacherProvisioningRows(auth.admin, userId, teacherId);
      return { success: false as const, message: "Teacher account setup failed because the required first-login password change could not be confirmed. No teacher account was kept." };
    }

    const role = await auth.admin.from("user_roles").insert({ user_id: userId, role_id: TEACHER_ROLE_ID });
    if (role.error) {
      if (role.status >= 400 && role.status < 500) {
        const removed = await auth.admin.from("user_roles").delete().eq("user_id", userId).eq("role_id", TEACHER_ROLE_ID);
        if (removed.error) provisioningError("rollback teacher role", removed.error);
        await removeTeacherProvisioningRows(auth.admin, userId, teacherId);
      }
      return provisioningError("user_roles insert", role.error);
    }

    revalidatePath("/admin/teachers");
    return { success: true as const };
  } catch (error) {
    return provisioningError("unexpected teacher provisioning error", error);
  }
}

export async function getTeacherSubjectAssignment(input: unknown) {
  const auth = await getSuperAdminContext();
  if (!auth.success) return { success: false as const, message: auth.message };
  if (!input || typeof input !== "object" || typeof (input as Row).assignmentId !== "string" || !zUuid((input as Row).assignmentId as string)) return { success: false as const, message: "Invalid teacher assignment." };
  const assignmentId = (input as Row).assignmentId as string;
  const { data: assignment, error } = await auth.supabase.from("teacher_assignments").select("id,teacher_id,class_id,batch_id,academic_year_id,status,unassigned_at").eq("id", assignmentId).maybeSingle();
  if (error || !assignment) return { success: false as const, message: "Teacher assignment could not be loaded." };
  const teacherResult = await auth.supabase.from("teachers").select("full_name").eq("id", assignment.teacher_id).maybeSingle();
  const yearResult = await auth.supabase.from("academic_years").select("*").eq("id", assignment.academic_year_id).maybeSingle();
  const batchResult = assignment.batch_id ? await auth.supabase.from("batches").select("*").eq("id", assignment.batch_id).maybeSingle() : null;
  const classId = assignment.class_id ?? batchResult?.data?.class_id;
  const classResult = typeof classId === "string" ? await auth.supabase.from("classes").select("*").eq("id", classId).maybeSingle() : null;
  if (teacherResult.error || yearResult.error || batchResult?.error || classResult?.error || !yearResult?.data || !classResult?.data) return { success: false as const, message: "Assignment details could not be loaded." };
  const subjectResult = await auth.supabase.from("class_subjects").select("id,board_id,class_id,academic_year_id,status,subject_id,subjects!inner(*),boards(*)").eq("class_id", classId).eq("academic_year_id", assignment.academic_year_id).eq("status", "active").eq("subjects.status", "active");
  if (subjectResult.error) return { success: false as const, message: "Available subjects could not be loaded. Check class subject access." };
  const existingResult = await auth.supabase.from("teacher_subject_assignments").select("id,class_subject_id,status,unassigned_at").eq("teacher_assignment_id", assignmentId);
  if (existingResult.error) return { success: false as const, message: "Current subject assignments could not be loaded." };
  const relationRow = (value: unknown): Row => Array.isArray(value) ? (value[0] as Row ?? {}) : value && typeof value === "object" ? value as Row : {};
  const display = (row: Row, keys: string[], fallback: string) => keys.map((key) => row[key]).find((value) => typeof value === "string" && value.trim()) as string | undefined ?? fallback;
  return { success: true as const, assignment: { id: assignment.id, active: assignment.status === "active" && !assignment.unassigned_at, teacherName: teacherResult.data?.full_name ?? "Teacher", year: display(yearResult.data as Row, ["name", "academic_year", "year_name", "label"], "Academic year"), type: assignment.batch_id ? "Batch" : "Class", targetName: assignment.batch_id ? display(batchResult!.data as Row, ["batch_name", "name", "label"], "Batch") : display(classResult!.data as Row, ["name", "class_name", "label"], "Class") }, subjects: rows(subjectResult.data).map((subject) => { const details = relationRow(subject.subjects); const board = relationRow(subject.boards); return { id: str(subject, "id"), subjectName: display(details, ["name", "subject_name", "label"], "Subject"), boardName: display(board, ["name", "board_name", "label"], "Board not specified"), assigned: rows(existingResult.data).some((item) => item.class_subject_id === subject.id && item.status === "active" && !item.unassigned_at) }; }), history: rows(existingResult.data).map((item) => ({ id: str(item, "id"), classSubjectId: str(item, "class_subject_id"), status: str(item, "status") })) };
}

export async function saveTeacherSubjectAssignments(input: unknown) {
  const auth = await getSuperAdminContext();
  if (!auth.success) return { success: false as const, message: auth.message };
  if (!input || typeof input !== "object") return { success: false as const, message: "Invalid subject assignment." };
  const value = input as Row;
  if (typeof value.assignmentId !== "string" || !zUuid(value.assignmentId) || !Array.isArray(value.classSubjectIds) || value.classSubjectIds.length > 200 || value.classSubjectIds.some((id) => typeof id !== "string" || !zUuid(id)) || new Set(value.classSubjectIds).size !== value.classSubjectIds.length) return { success: false as const, message: "Select valid subjects and try again." };
  const selected = value.classSubjectIds as string[];
  const { data: assignment, error: assignmentError } = await auth.supabase.from("teacher_assignments").select("id,class_id,batch_id,academic_year_id,status,unassigned_at").eq("id", value.assignmentId).maybeSingle();
  if (assignmentError || !assignment) return { success: false as const, message: "Teacher assignment could not be verified." };
  if (assignment.status !== "active" || assignment.unassigned_at) return { success: false as const, message: "This teacher assignment is inactive. Reactivate it before managing subjects." };
  const batch = assignment.batch_id ? await auth.supabase.from("batches").select("class_id,academic_year_id").eq("id", assignment.batch_id).maybeSingle() : null;
  const classId = assignment.class_id ?? batch?.data?.class_id;
  if (!classId || (batch && (batch.error || batch.data?.academic_year_id !== assignment.academic_year_id))) return { success: false as const, message: "Batch class or academic year could not be verified." };
  const available = await auth.supabase.from("class_subjects").select("id").eq("class_id", classId).eq("academic_year_id", assignment.academic_year_id).eq("status", "active");
  if (available.error) return { success: false as const, message: "Available class subjects could not be verified." };
  const allowed = new Set(rows(available.data).map((row) => row.id));
  if (selected.some((id) => !allowed.has(id))) return { success: false as const, message: "A selected subject does not belong to this class and academic year. Reload the list and try again." };
  const history = await auth.supabase.from("teacher_subject_assignments").select("id,class_subject_id,status").eq("teacher_assignment_id", value.assignmentId);
  if (history.error) return { success: false as const, message: "Subject assignment history could not be loaded." };
  const current = rows(history.data);
  const now = new Date().toISOString();
  const toReactivate = current.filter((row) => selected.includes(String(row.class_subject_id)) && row.status !== "active");
  const toDeactivate = current.filter((row) => !selected.includes(String(row.class_subject_id)) && row.status === "active");
  const known = new Set(current.map((row) => row.class_subject_id));
  const toInsert = selected.filter((id) => !known.has(id));
  if (toReactivate.length) {
    const result = await auth.supabase.from("teacher_subject_assignments").update({ status: "active", unassigned_at: null }).in("id", toReactivate.map((row) => String(row.id)));
    if (result.error) return { success: false as const, message: "An inactive subject assignment could not be reactivated." };
  }
  if (toInsert.length) {
    const result = await auth.supabase.from("teacher_subject_assignments").insert(toInsert.map((class_subject_id) => ({ teacher_assignment_id: value.assignmentId, class_subject_id, status: "active", assigned_at: now, unassigned_at: null })));
    if (result.error) return { success: false as const, message: result.error.code === "23505" ? "A subject assignment already exists. Reload and try again." : result.error.code === "42501" ? "You do not have permission to manage these subjects." : "One or more subjects were rejected. Verify class, academic year, and assignment status before retrying." };
  }
  if (toDeactivate.length) {
    const result = await auth.supabase.from("teacher_subject_assignments").update({ status: "inactive", unassigned_at: now }).in("id", toDeactivate.map((row) => String(row.id))).eq("status", "active");
    if (result.error) return { success: false as const, message: "Selected subjects were saved, but removed subjects could not be deactivated. Reload to review the assignment." };
  }
  revalidatePath("/admin/teachers");
  revalidatePath("/teacher");
  return { success: true as const, message: "Teacher subjects saved." };
}

export async function updateTeacher(input: unknown) {
  const auth = await getSuperAdminContext();
  if (!auth.success) return { success: false as const, message: auth.message };
  const parsed = teacherUpdateSchema.safeParse(input);
  if (!parsed.success) return { success: false as const, message: "Check the teacher details and try again." };
  const { id, ...d } = parsed.data;
  const { data: existing, error: lookupError } = await auth.admin.from("teachers").select("id,profile_id,full_name").eq("id", id).maybeSingle();
  if (lookupError || !existing || typeof existing.profile_id !== "string") {
    return { success: false as const, message: "Teacher profile could not be verified; no changes were saved." };
  }
  const profileUpdate = await auth.admin.from("profiles").update({ full_name: d.fullName }).eq("id", existing.profile_id).select("id").maybeSingle();
  if (profileUpdate.error || !profileUpdate.data) {
    return { success: false as const, message: "Teacher profile name could not be saved; no teacher details were changed." };
  }
  const { error, status } = await auth.admin.from("teachers").update({ full_name: d.fullName, email: d.email, phone: d.phone, qualification: d.qualification, specialization: d.specialization, address: d.address, joining_date: d.joiningDate, status: d.status }).eq("id", id);
  if (error) {
    // Roll back only when PostgREST confirms a client-side rejection. For
    // transport/5xx failures the teacher update may have committed.
    if (status >= 400 && status < 500) {
      const rollback = await auth.admin.from("profiles").update({ full_name: existing.full_name }).eq("id", existing.profile_id);
      return { success: false as const, message: rollback.error
        ? "Teacher details could not be saved and profile-name rollback failed. Review both records before retrying."
        : "Teacher details could not be saved; the profile name was restored." };
    }
    return { success: false as const, message: "The save response was uncertain. Check that the teacher and profile names match before retrying." };
  }
  revalidatePath("/admin/teachers");
  return { success: true as const };
}

export async function getTeacherOptions() {
  const auth = await getSuperAdminContext();
  if (!auth.success) return { success: false as const, message: auth.message };
  // Read through the authenticated Super Admin session so the existing RLS
  // policies remain in force; these option reads do not need service-role access.
  // Select the rows rather than guessing display-column names: the confirmed
  // contract guarantees the keys used below, but doesn't define label columns.
  const [years, classes, batches] = await Promise.all([
    auth.supabase.from("academic_years").select("*"),
    auth.supabase.from("classes").select("*"),
    auth.supabase.from("batches").select("*"),
  ]);
  const queryErrors = [
    ["academic_years", years.error],
    ["classes", classes.error],
    ["batches", batches.error],
  ] as const;
  for (const [table, error] of queryErrors) {
    if (error) {
      console.error(`[teacher-options] ${table} query failed`, {
        message: error.message,
        code: error.code,
        details: error.details,
        hint: error.hint,
      });
    }
  }
  if (years.error || classes.error || batches.error) {
    const failedTable = queryErrors.find(([, error]) => error)?.[0];
    const resourceName = failedTable === "academic_years" ? "academic years" : failedTable;
    return { success: false as const, message: `Could not load ${resourceName}. Check its access and try again.` };
  }
  return {
    success: true as const,
    years: rows(years.data).map((year, index) => ({
      id: str(year, "id"),
      label: optionLabel(year, ["academic_year", "academic_year_name", "year_name", "name", "label", "year"], `Academic year ${index + 1}`),
      current: year.is_current === true,
    })),
    classes: rows(classes.data).map((row, index) => ({
      id: str(row, "id"),
      label: optionLabel(row, ["name", "class_code"], `Class ${index + 1}`),
    })),
    batches: rows(batches.data).map((row, index) => ({
      id: str(row, "id"),
      label: optionLabel(row, ["batch_name", "name", "title", "label", "code"], `Batch ${index + 1}`),
      academicYearId: str(row, "academic_year_id"),
    })),
  };
}

export async function assignTeacher(input: unknown) {
  const auth = await getSuperAdminContext();
  if (!auth.success) return { success: false as const, message: auth.message };
  const parsed = teacherAssignmentSchema.safeParse(input);
  if (!parsed.success) return { success: false as const, message: "Select a teacher, academic year, and class or batch." };
  const d = parsed.data;
  const assignment = { teacher_id: d.teacherId, academic_year_id: d.academicYearId, class_id: d.targetType === "class" ? d.targetId : null, batch_id: d.targetType === "batch" ? d.targetId : null, assigned_at: new Date().toISOString().slice(0, 10), status: "active" };
  const { error } = await auth.admin.from("teacher_assignments").insert(assignment);
  if (error) return { success: false as const, message: "Assignment could not be saved. Check for a duplicate active assignment or academic year mismatch." };
  revalidatePath("/admin/teachers");
  return { success: true as const };
}

export async function setTeacherAssignmentStatus(idInput: unknown, statusInput: unknown) {
  const auth = await getSuperAdminContext();
  if (!auth.success) return { success: false as const, message: auth.message };
  if (typeof idInput !== "string" || !zUuid(idInput) || !["active", "inactive"].includes(String(statusInput))) return { success: false as const, message: "Invalid assignment." };
  const status = String(statusInput);
  const { error } = await auth.admin.from("teacher_assignments").update({ status, unassigned_at: status === "inactive" ? new Date().toISOString().slice(0, 10) : null }).eq("id", idInput);
  if (error) return { success: false as const, message: "Assignment status could not be updated." };
  revalidatePath("/admin/teachers");
  return { success: true as const };
}

export async function deassignTeacherClass(idInput: unknown) {
  const auth = await getSuperAdminContext();
  if (!auth.success) return { success: false as const, message: auth.message };
  if (typeof idInput !== "string" || !zUuid(idInput)) return { success: false as const, message: "Invalid assignment." };

  const { data: assignment, error: lookupError } = await auth.supabase.from("teacher_assignments")
    .select("id,class_id,batch_id,status").eq("id", idInput).maybeSingle();
  if (lookupError) return { success: false as const, message: "The assignment could not be verified. No changes were made." };
  if (!assignment) return { success: false as const, message: "Assignment not found." };
  if (!assignment.class_id || assignment.batch_id !== null) return { success: false as const, message: "Only class assignments can be deassigned here." };
  if (assignment.status !== "active") return { success: false as const, message: "This assignment is already inactive." };

  const now = new Date();
  const timestamp = now.toISOString();
  const today = timestamp.slice(0, 10);
  const { data: activeSubjects, error: subjectLookupError } = await auth.supabase.from("teacher_subject_assignments")
    .select("id").eq("teacher_assignment_id", assignment.id).eq("status", "active");
  if (subjectLookupError) return { success: false as const, message: "Linked subject assignments could not be verified. No changes were made." };
  const subjectIds = (activeSubjects ?? []).map(({ id }) => id);

  if (subjectIds.length) {
    const { error } = await auth.supabase.from("teacher_subject_assignments")
      .update({ status: "inactive", unassigned_at: timestamp }).in("id", subjectIds).eq("status", "active");
    if (error) return { success: false as const, message: "Linked subject assignments could not be deassigned. No class assignment changes were made." };
  }

  const { data: updated, error: parentError } = await auth.supabase.from("teacher_assignments")
    .update({ status: "inactive", unassigned_at: today, updated_at: timestamp })
    .eq("id", assignment.id).eq("status", "active").not("class_id", "is", null).is("batch_id", null).select("id").maybeSingle();
  if (parentError || !updated) {
    // PostgREST can return an uncertain transport error after the database has
    // committed. Re-read before compensating so an inactive parent is never
    // left with reactivated subject assignments.
    const { data: currentParent, error: verifyError } = await auth.supabase.from("teacher_assignments")
      .select("status").eq("id", assignment.id).maybeSingle();
    if (currentParent?.status === "inactive") {
      revalidatePath("/admin/teachers");
      return { success: true as const };
    }
    if (verifyError) {
      return { success: false as const, message: "The update result could not be confirmed. Refresh the page and check this assignment before retrying." };
    }
    // Compensate only the subject rows captured as active before this operation.
    if (subjectIds.length) {
      const rollback = await auth.supabase.from("teacher_subject_assignments")
        .update({ status: "active", unassigned_at: null }).in("id", subjectIds).eq("status", "inactive");
      if (rollback.error) {
        console.error("[teacher-deassignment] subject rollback failed", { assignmentId: assignment.id, code: rollback.error.code });
        return { success: false as const, message: "The class assignment could not be updated and subject rollback failed. Please have an administrator review this assignment." };
      }
    }
    return { success: false as const, message: "Assignment could not be deassigned. It may have already been changed; refresh and try again." };
  }

  revalidatePath("/admin/teachers");
  return { success: true as const };
}

export async function removeMistakenTeacherClassAssignment(idInput: unknown) {
  const auth = await getSuperAdminContext();
  if (!auth.success) return { success: false as const, message: auth.message };
  if (typeof idInput !== "string" || !zUuid(idInput)) return { success: false as const, message: "Invalid assignment." };

  const { error } = await auth.supabase.rpc("remove_mistaken_teacher_class_assignment", {
    p_teacher_assignment_id: idInput,
  });
  if (error) {
    console.error("[teacher-assignment-removal] RPC failed", { code: error.code });
    const message = error.code === "P0002"
      ? "Assignment not found. It may already have been removed."
      : error.code === "22023"
        ? "Only class assignments can be permanently removed."
        : error.code === "42501" || error.code === "28000"
          ? "Your account is not authorized to remove this assignment."
          : "The assignment could not be permanently removed. Refresh the page and try again.";
    return { success: false as const, message };
  }

  revalidatePath("/admin/teachers");
  return { success: true as const };
}
function zUuid(value: string) { return /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(value); }
