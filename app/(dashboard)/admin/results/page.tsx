// This route lets admins open the result upload flow and review saved results in the shared table.
import { PageHeader } from "@/components/dashboard/pageHeader";
import { ResultTable } from "@/components/results/resultTable";
import { UploadResultsDialog } from "@/components/results/uploadResultsDialog";

export default function ResultsPage() {
  return (
    <div className="space-y-6 p-4 sm:p-6">
      <PageHeader
        title="Results"
        description="Manage and upload student exam results"
        action={<UploadResultsDialog />}
      />

      <ResultTable />
    </div>
  );
}
