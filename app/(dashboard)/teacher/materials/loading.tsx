import { PageHeader } from "@/components/dashboard/pageHeader";

export default function LoadingTeacherMaterials() {
  return <main className="space-y-6 p-4 sm:p-6" aria-busy="true">
    <PageHeader title="Study Materials" description="Manage materials for your assigned classes and batches." />
    <p role="status" className="rounded-lg border p-4 text-sm text-muted-foreground">Loading your assigned classes and subjects…</p>
  </main>;
}
