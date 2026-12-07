import { PageHeader } from "@/components/dashboard/pageHeader";
import { TeacherMaterialsPage } from "@/components/materials/teacherMaterialsPage";
import { getTeacherScope, teacherLabel } from "@/lib/teacher/assigned-data";

export default async function TeacherMaterialsRoute() {
  const scope = await getTeacherScope();
  if (!scope.success) return <div className="space-y-6 p-4 sm:p-6"><PageHeader title="Study Materials" description="Manage materials for your assigned classes and batches." /><div role="alert" className="rounded-lg border border-destructive/40 p-4 text-sm">{scope.message}</div></div>;

  const allowedClassIds = new Set(scope.assignments.filter((row) => row.status === "active" && !row.unassigned_at).flatMap((row) => {
    const ids = [row.class_id, scope.batches.find((batch) => batch.id === row.batch_id)?.class_id];
    return ids.filter((id): id is string => typeof id === "string");
  }));
  const classes = scope.classes.filter((row) => allowedClassIds.has(String(row.id))).map((row) => ({
    id: String(row.id),
    label: teacherLabel(row, "Assigned class"),
    batches: scope.batches.filter((batch) => batch.class_id === row.id).map((batch) => ({ id: String(batch.id), label: teacherLabel(batch, "Assigned batch") })),
  }));
  const subjects = scope.teacherSubject ? [scope.teacherSubject] : [];
  return <TeacherMaterialsPage classes={classes} subjects={subjects} />;
}
