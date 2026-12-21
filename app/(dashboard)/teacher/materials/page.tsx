import { PageHeader } from "@/components/dashboard/pageHeader";
import { TeacherMaterialsPage } from "@/components/materials/teacherMaterialsPage";
import { getTeacherMaterialOptions } from "@/lib/teacher/material-data";
import { getTeacherMaterials } from "./actions";

export default async function TeacherMaterialsRoute() {
  const result = await getTeacherMaterialOptions();
  if (!result.success) return <div className="space-y-6 p-4 sm:p-6"><PageHeader title="Study Materials" description="Manage materials for your assigned classes and batches." /><div role="alert" className="rounded-lg border border-destructive/40 p-4 text-sm">{result.message}</div></div>;
  const materialsResult = await getTeacherMaterials();

  return <TeacherMaterialsPage classes={result.classes} emptyMessage={result.yearMissing ? "There is no current academic year. Contact the academy administrator to set one." : "No active subject assignments were found for the current academic year."} materials={materialsResult.success ? materialsResult.materials : []} materialsError={materialsResult.success ? "" : materialsResult.message} />;
}
