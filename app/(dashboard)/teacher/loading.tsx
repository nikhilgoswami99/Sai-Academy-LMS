import { PageHeader } from "@/components/dashboard/pageHeader";

export default function LoadingTeacherDashboard() {
  return <main className="space-y-6 p-4 sm:p-6" aria-busy="true">
    <PageHeader title="Teacher Dashboard" description="Loading your current classes, subjects, and student rosters." />
    <p role="status" className="rounded-lg border p-4 text-sm text-muted-foreground">Loading your assigned subject rostersâ€¦</p>
  </main>;
}
