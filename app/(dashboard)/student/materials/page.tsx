import { StudentMaterials } from "@/components/students/studentMaterials";
import { PageHeader } from "@/components/dashboard/pageHeader";
import { getStudentSubjectMaterials } from "@/lib/student/material-data";

export default async function Page() {
  const result = await getStudentSubjectMaterials();
  if (!result.success) {
    return <div className="mx-auto w-full max-w-7xl space-y-6 p-4 sm:p-6 lg:p-8">
      <PageHeader title="Study materials" description="Materials shared for your currently enrolled subjects." />
      <p role="alert" className="rounded-lg border border-destructive/40 p-4 text-sm text-destructive">{result.message}</p>
    </div>;
  }
  return <StudentMaterials hasSubjects={result.hasSubjects} groups={result.groups} />;
}
