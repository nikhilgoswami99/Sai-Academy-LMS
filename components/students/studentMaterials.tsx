"use client";

import { useState } from "react";
import { Download, Eye, FileText, LoaderCircle } from "lucide-react";
import { Button } from "@/components/ui/button";
import { PageHeader } from "@/components/dashboard/pageHeader";
import { Empty, Panel } from "@/components/students/studentPages";
import { getStudentMaterialUrl } from "@/app/(dashboard)/student/materials/actions";
import type { StudentSubjectMaterials } from "@/lib/student/material-data";

export function StudentMaterials({ hasSubjects, groups }: { hasSubjects: boolean; groups: StudentSubjectMaterials[] }) {
  const [processingId, setProcessingId] = useState<string | null>(null);
  const [error, setError] = useState("");

  async function openMaterial(id: string, download: boolean) {
    if (processingId) return;
    const tab = download ? null : window.open("about:blank", "_blank");
    if (!download && !tab) {
      setError("Allow pop-ups for this site to open the material in a new tab.");
      return;
    }
    if (tab) tab.opener = null;
    setProcessingId(id);
    setError("");
    try {
      const result = await getStudentMaterialUrl(id, download);
      if (!result.success) {
        tab?.close();
        setError(result.message);
        return;
      }
      if (download) {
        const link = document.createElement("a");
        link.href = result.url;
        link.rel = "noopener noreferrer";
        link.click();
      } else if (tab) {
        tab.location.replace(result.url);
      }
    } catch {
      tab?.close();
      setError("This material could not be opened. Try again later.");
    } finally {
      setProcessingId(null);
    }
  }

  return <div className="mx-auto w-full max-w-7xl space-y-6 p-4 sm:p-6 lg:p-8">
    <PageHeader title="Study materials" description="Materials shared for your currently enrolled subjects." />
    {error && <p role="alert" className="rounded-lg border border-destructive/40 p-3 text-sm text-destructive">{error}</p>}
    {!hasSubjects ? <Panel><Empty title="No active subject enrollments" detail="Your active subjects will appear here once they are added to your current enrollment." /></Panel> : groups.map((group) => <Panel key={group.id}>
      <div className="mb-4 flex items-center gap-3"><span className="flex size-10 items-center justify-center rounded-xl bg-secondary text-primary"><FileText className="size-5" /></span><h2 className="text-lg font-semibold">{group.name}</h2></div>
      {!group.materials.length ? <Empty title="No materials for this subject yet" detail="New materials shared for this subject will appear here." /> : <ul className="divide-y rounded-xl border">
        {group.materials.map((material) => {
          const pending = processingId === material.id;
          return <li key={material.id} className="flex flex-col gap-3 p-4 sm:flex-row sm:items-center sm:justify-between">
            <div className="min-w-0"><h3 className="font-medium">{material.title}</h3>{material.description && <p className="mt-1 whitespace-pre-wrap text-sm text-muted-foreground">{material.description}</p>}<p className="mt-2 text-xs text-muted-foreground"><span className="capitalize">{material.type}</span>{material.uploadedAt && <> · Uploaded {material.uploadedAt}</>}</p></div>
            <div className="flex shrink-0 gap-2"><Button type="button" variant="outline" size="sm" disabled={Boolean(processingId)} onClick={() => void openMaterial(material.id, false)}>{pending ? <LoaderCircle className="animate-spin" /> : <Eye />}View</Button><Button type="button" variant="outline" size="sm" disabled={Boolean(processingId)} onClick={() => void openMaterial(material.id, true)}>{pending ? <LoaderCircle className="animate-spin" /> : <Download />}Download</Button></div>
          </li>;
        })}
      </ul>}
    </Panel>)}
  </div>;
}
