// This layout verifies the student session and active enrollment on the server, loads account details, then shares them with student pages.
import type { ReactNode } from "react";
import { redirect } from "next/navigation";
import { connection } from "next/server";
import { AppShell } from "@/components/layout/appShell";
import { StudentAccountProvider } from "@/components/students/studentPages";
import { createAdminClient } from "@/lib/supabase/admin";
import { createClient } from "@/lib/supabase/server";

type Row = Record<string, unknown>;
function value(row: Row | null | undefined, ...keys: string[]): string {
  if (!row) return "";
  for (const key of keys) if (typeof row[key] === "string" || typeof row[key] === "number") return String(row[key]);
  return "";
}
function relatedLabel(row: Row | null, ...keys: string[]) {
  return value(row, ...keys);
}
function denyStudentDashboard(reason: string): never {
  console.warn(`[student-dashboard] Redirecting home: ${reason}`);
  redirect("/");
}

export default async function StudentLayout({ children }: { children: ReactNode }) {
  await connection();
  const supabase = await createClient();
  const { data: { user }, error } = await supabase.auth.getUser();
  if (error || !user) redirect("/login");

  // Use the admin client for the server-side role and enrollment checks because
  // row-level security can hide these records from a freshly authenticated user.
  // Authenticated table reads here can be hidden by RLS even after login has
  // verified the student with the Admin API. Keep this lookup server-side and
  // explicitly authorize the session before loading the dashboard data.
  const admin = createAdminClient();
  const { data: assignments, error: assignmentError } = await admin
    .from("user_roles").select("role_id").eq("user_id", user.id);
  if (assignmentError || !assignments?.length) denyStudentDashboard("student role assignments unavailable");
  const { data: roles, error: roleError } = await admin
    .from("roles").select("name").in("id", assignments.map(({ role_id }) => role_id));
  if (roleError || !roles?.some(({ name }) => name === "student")) denyStudentDashboard("student role not verified");

  // A student dashboard is only available when both the account and current
  // academic enrollment are active; incomplete records return to the home page.
  const [{ data: profile }, { data: studentData, error: studentError }, { data: currentYears, error: yearsError }] = await Promise.all([
    admin.from("profiles").select("id,status,must_change_password,full_name").eq("id", user.id).maybeSingle(),
    admin.from("students").select("id,profile_id,full_name,school_name,student_contact,profile_picture_url,date_of_birth,father_name,mother_name,parent_occupation,parent_education,parent_contact,email,address").eq("profile_id", user.id).maybeSingle(),
    admin.from("academic_years").select("id,name,is_current").eq("is_current", true),
  ]);
  if (!profile || profile.status !== "active" || studentError || !studentData) denyStudentDashboard("active profile or linked student record not verified");
  if (profile.must_change_password === true) redirect("/student/change-password");
  if (yearsError) {
    console.error("[student-dashboard] Current academic year query failed", {
      code: yearsError.code,
      message: yearsError.message,
    });
    denyStudentDashboard("current academic year query failed");
  }
  if (!currentYears?.length) {
    console.warn("[student-dashboard] No current academic year row matched is_current=true");
    denyStudentDashboard("current academic year unavailable");
  }

  const student = studentData as Row;
  const currentYearIds = currentYears.map(({ id }) => id);
  const { data: enrollments, error: enrollmentError } = await admin
    .from("student_enrollments")
    .select("id,student_id,academic_year_id,status,class_id,board_id,roll_number,admission_date,learning_mode")
    .eq("student_id", student.id)
    .in("academic_year_id", currentYearIds);
  const enrollment = (enrollments as Row[] | null)?.find((item) => String(item.status ?? "active").toLowerCase() === "active");
  if (enrollmentError || !enrollment) denyStudentDashboard("active current-year enrollment not found");

  const currentYear = (currentYears as Row[]).find(({ id }) => id === enrollment.academic_year_id) as Row | undefined;
  const [classResult, boardResult, courseEnrollmentsResult] = await Promise.all([
    enrollment.class_id ? admin.from("classes").select("id,name").eq("id", enrollment.class_id).maybeSingle() : Promise.resolve({ data: null }),
    enrollment.board_id ? admin.from("boards").select("id,name").eq("id", enrollment.board_id).maybeSingle() : Promise.resolve({ data: null }),
    admin.from("course_enrollments").select("student_id,course_id,academic_year_id,status").eq("student_id", student.id).eq("academic_year_id", enrollment.academic_year_id).eq("status", "active").limit(1),
  ]);
  const courseEnrollments = (courseEnrollmentsResult.data as Row[] | null) ?? [];
  // Course enrollments link directly to a student and academic year.
  const courseEnrollment = courseEnrollments.find((row) =>
    row.student_id === student.id && row.academic_year_id === enrollment.academic_year_id,
  );
  const courseId = courseEnrollment?.course_id;
  const { data: course } = courseId
    ? await admin.from("courses").select("id,name,course_name,title").eq("id", courseId).maybeSingle()
    : { data: null };

  const name = value(student, "full_name", "name", "student_name") || value(profile as Row, "display_name", "full_name", "name") || "Student";
  const avatar = value(student, "profile_picture_url") || value(profile as Row, "avatar_url", "profile_picture", "photo_url");
  const personalFields = ["date_of_birth", "profile_picture_url", "father_name", "mother_name", "parent_occupation", "parent_education", "parent_contact", "email", "address"] as const;
  const personalProfile = Object.fromEntries(personalFields.map((field) => [field, student[field] == null ? "" : String(student[field])]));
  // Auth email is an internal login identifier and must never be sent to the browser.
  const academic = {
    rollNumber: value(enrollment as Row, "roll_number", "student_roll_number"),
    className: relatedLabel(classResult.data as Row | null, "name"),
    boardName: relatedLabel(boardResult.data as Row | null, "name", "board_name", "code", "label"),
    schoolName: value(student, "school_name"),
    academicYear: value(currentYear, "name"),
    admissionDate: value(enrollment as Row, "admission_date"),
    learningMode: value(enrollment as Row, "learning_mode"),
    courseName: value(course as Row | null, "name", "course_name", "title"),
    enrollmentStatus: value(enrollment as Row, "status") || "Active",
  };

  return <AppShell role="student"><StudentAccountProvider name={name} avatar={avatar} email="" studentContact={value(student, "student_contact", "phone", "contact")} personalProfile={personalProfile} academic={academic}>{children}</StudentAccountProvider></AppShell>;
}
