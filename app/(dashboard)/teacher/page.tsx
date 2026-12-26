// The teacher dashboard loads current assignments and related class, batch, and student records to build its overview.
import { PageHeader } from "@/components/dashboard/pageHeader";
import { StatCard } from "@/components/dashboard/statCard";
import { getTeacherContext } from "@/lib/auth/teacher";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { BookOpen, Layers, Users, CalendarDays } from "lucide-react";
import { ProfilePictureUpload } from "@/components/dashboard/profile-picture-upload";
import { Avatar, AvatarFallback, AvatarImage } from "@/components/ui/avatar";
import { getTeacherSubjectStudentGroups } from "@/lib/teacher/assigned-data";

type Row = Record<string, unknown>;
const rows = (x: unknown): Row[] => Array.isArray(x) ? x as Row[] : [];
const value = (r: Row | undefined, ...keys: string[]) => { for (const k of keys) if (typeof r?.[k] === "string") return r[k] as string; return "â€”"; };
function DataTable({ title, headers, data }: { title: string; headers: string[]; data: string[][] }) {
  return <section className="space-y-3 rounded-xl border bg-card p-4"><h2 className="font-semibold">{title}</h2>{!data.length ? <p className="py-4 text-sm text-muted-foreground">No records to show.</p> : <Table><TableHeader><TableRow>{headers.map((h) => <TableHead key={h}>{h}</TableHead>)}</TableRow></TableHeader><TableBody>{data.map((row, i) => <TableRow key={i}>{row.map((cell, j) => <TableCell key={j}>{cell}</TableCell>)}</TableRow>)}</TableBody></Table>}</section>;
}
export default async function TeacherPage() {
  const context = await getTeacherContext();
  if (!context) return null;
  const { supabase, teacher } = context;
  const [yearsResult, assignmentsResult, subjectRosterResult] = await Promise.all([
    supabase.from("academic_years").select("id,name,is_current").eq("is_current", true),
    supabase.from("teacher_assignments").select("id,teacher_id,batch_id,class_id,academic_year_id,assigned_at,unassigned_at,status").eq("teacher_id", teacher.id).order("assigned_at", { ascending: false }),
    getTeacherSubjectStudentGroups(),
  ]);
  const years = rows(yearsResult.data);
  const assignments = rows(assignmentsResult.data);
  // Only active assignments for the current academic year belong in the live
  // overview; the full assignment list is still shown later as history.
  const currentYear = years[0];
  const active = assignments.filter((a) => a.status === "active" && !a.unassigned_at && (!currentYear || a.academic_year_id === currentYear.id));
  const classIds = [...new Set(active.map((a) => a.class_id).filter((id): id is string => typeof id === "string"))];
  const batchIds = [...new Set(active.map((a) => a.batch_id).filter((id): id is string => typeof id === "string"))];
  const [classesResult, batchesResult] = await Promise.all([
    classIds.length ? supabase.from("classes").select("id,name").in("id", classIds) : Promise.resolve({ data: [] }),
    batchIds.length ? supabase.from("batches").select("id,name,batch_name,class_id").in("id", batchIds) : Promise.resolve({ data: [] }),
  ]);
  const classes = rows(classesResult.data), batches = rows(batchesResult.data);
  const subjectGroups = subjectRosterResult.success ? subjectRosterResult.groups : [];
  const studentIds = [...new Set(subjectGroups.flatMap((group) => group.students.map((student) => student.id)))];
  const classData = classes.map((c) => [value(c, "name"), "Class"]);
  const batchData = batches.map((b) => [value(b, "name", "batch_name"), "Batch"]);
  const yearsLabel = value(currentYear, "name");
  return <div className="space-y-6 p-4 sm:p-6"><PageHeader title={`Welcome, ${value(teacher as Row, "full_name")}`} description={`Teacher dashboard Â· ${yearsLabel === "â€”" ? "Current academic year unavailable" : yearsLabel}`} />
    <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4"><StatCard title="Assigned classes" value={classIds.length} icon={BookOpen} /><StatCard title="Assigned batches" value={batchIds.length} icon={Layers} /><StatCard title="Accessible students" value={subjectRosterResult.success ? studentIds.length : "Unavailable"} icon={Users} /><StatCard title="Academic year" value={yearsLabel} icon={CalendarDays} /></div>
    <div className="grid gap-6 xl:grid-cols-2"><DataTable title="My Classes and Batches" headers={["Assignment", "Type"]} data={[...classData, ...batchData]} /><section className="space-y-4 rounded-xl border bg-card p-4"><div><h2 className="font-semibold">Students by Assigned Subject</h2><p className="mt-1 text-sm text-muted-foreground">Only students actively enrolled in your assigned subjects are shown.</p></div>
      {!subjectRosterResult.success ? <p className="rounded-lg border border-destructive/30 bg-destructive/5 p-3 text-sm text-destructive" role="alert">{subjectRosterResult.message}</p>
        : subjectRosterResult.yearMissing ? <p className="py-4 text-sm text-muted-foreground">There is no current academic year. Subject rosters are unavailable.</p>
        : !subjectGroups.length ? <p className="py-4 text-sm text-muted-foreground">No active subject assignments were found for the current academic year.</p>
        : <div className="space-y-4">{subjectGroups.map((group) => <section key={group.classSubjectId} className="rounded-lg border p-4"><div className="mb-3 flex items-center justify-between gap-3"><div><h3 className="font-medium">{group.className} Â· {group.subjectName}</h3><p className="text-sm text-muted-foreground">{group.students.length} {group.students.length === 1 ? "student" : "students"}</p></div></div>
          {!group.students.length ? <p className="py-3 text-sm text-muted-foreground">No students are enrolled in this subject.</p> : <ul className="divide-y">{group.students.map((student) => <li key={student.id} className="flex items-center gap-3 py-3"><Avatar><AvatarImage src={student.profilePictureUrl ?? undefined} alt="" /><AvatarFallback>{student.name.slice(0, 1).toUpperCase()}</AvatarFallback></Avatar><div className="min-w-0 flex-1"><p className="truncate text-sm font-medium">{student.name}</p><p className="text-xs text-muted-foreground">Roll number: {student.rollNumber}</p></div>{student.schoolName && <p className="max-w-32 truncate text-xs text-muted-foreground">{student.schoolName}</p>}</li>)}</ul>}
        </section>)}</div>}
    </section></div>
    <div className="grid gap-6 xl:grid-cols-2"><DataTable title="My Assignments Â· active and history" headers={["Type", "Assigned", "Unassigned", "Status"]} data={assignments.map((a) => { const target = classes.find((c) => c.id === a.class_id) ?? batches.find((b) => b.id === a.batch_id); return [value(target, "name", "batch_name"), value(a, "assigned_at"), value(a, "unassigned_at"), value(a, "status")]; })} /><section className="space-y-4 rounded-xl border bg-card p-4"><h2 className="font-semibold">My Profile</h2><ProfilePictureUpload name={value(teacher as Row, "full_name")} imageUrl={value(teacher as Row, "profile_picture_url")} maxSizeMB={1} /><dl className="grid grid-cols-2 gap-3 text-sm"><dt className="text-muted-foreground">Name</dt><dd>{value(teacher as Row, "full_name")}</dd><dt className="text-muted-foreground">Email</dt><dd>{value(teacher as Row, "email")}</dd><dt className="text-muted-foreground">Phone</dt><dd>{value(teacher as Row, "phone")}</dd><dt className="text-muted-foreground">Qualification</dt><dd>{value(teacher as Row, "qualification")}</dd><dt className="text-muted-foreground">Specialization</dt><dd>{value(teacher as Row, "specialization")}</dd></dl></section></div>
  </div>;
}

