// The exam table component owns the exam list and its related interactions for this route.
import { ExamTable } from "@/components/exams/examTable";

export default function ExamsPage() {
  return (
    <div className="space-y-6 p-4 sm:p-6">
      <ExamTable />
    </div>
  );
}
