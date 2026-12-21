"use client";

import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { Download, Eye, FileText, Pencil, Trash2 } from "lucide-react";
import { PageHeader } from "@/components/dashboard/pageHeader";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { UploadMaterialDialog } from "@/components/materials/uploadMaterialDialog";
import type { MaterialClassOption } from "@/lib/teacher/material-data";
import { deleteTeacherMaterial, getTeacherMaterialUrl, updateTeacherMaterial } from "@/app/(dashboard)/teacher/materials/actions";
import { runWithToast } from "@/lib/notifications";

export type StudyMaterial = {
  id: string; title: string; description: string; className: string; subjectName: string; batchName: string;
  type: string; uploadedAt: string; fileName: string;
};

export function TeacherMaterialsPage({ classes, emptyMessage, materials = [], materialsError = "" }: { classes: MaterialClassOption[]; emptyMessage: string; materials?: StudyMaterial[]; materialsError?: string }) {
  const [deleteTarget, setDeleteTarget] = useState<StudyMaterial | null>(null);
  const [editTarget, setEditTarget] = useState<StudyMaterial | null>(null);
  const [editTitle, setEditTitle] = useState("");
  const [editDescription, setEditDescription] = useState("");
  const [editType, setEditType] = useState("resource");
  const [pending, startTransition] = useTransition();
  const router = useRouter();

  function openMaterial(material: StudyMaterial, download: boolean) {
    startTransition(async () => {
      const result = await runWithToast(() => getTeacherMaterialUrl(material.id, download), {
        loading: download ? "Preparing download…" : "Opening material…", success: download ? "Download ready." : "Material ready to open.", failure: "The material could not be opened.",
      });
      if (result?.success && "url" in result) {
        const link = document.createElement("a");
        link.href = result.url; link.target = "_blank"; link.rel = "noopener noreferrer"; link.download = download ? material.fileName : "";
        document.body.append(link); link.click(); link.remove();
      }
    });
  }

  function saveEdit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!editTarget) return;
    startTransition(async () => {
      const result = await runWithToast(() => updateTeacherMaterial({ id: editTarget.id, title: editTitle, description: editDescription, type: editType }), {
        loading: "Saving material details…", success: "Material details updated.", failure: "Material details could not be updated.",
      });
      if (result?.success) { setEditTarget(null); router.refresh(); }
    });
  }

  function confirmDelete() {
    if (!deleteTarget) return;
    startTransition(async () => {
      const result = await runWithToast(() => deleteTeacherMaterial(deleteTarget.id), {
        loading: "Deleting material…", success: (value) => value.message ?? "Material deleted.", failure: "The material could not be deleted.",
      });
      if (result?.success) { setDeleteTarget(null); router.refresh(); }
    });
  }

  return <main className="space-y-6 p-4 sm:p-6">
    <div className="flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between"><PageHeader title="Study Materials" description="Manage materials for your assigned classes and batches." /><UploadMaterialDialog classes={classes} /></div>
    {!classes.length && <p role="status" className="rounded-lg border p-4 text-sm text-muted-foreground">{emptyMessage}</p>}
    {materialsError && <p role="alert" className="rounded-lg border border-destructive/40 p-4 text-sm text-destructive">{materialsError}</p>}
    <section aria-label="Study materials" className="overflow-hidden rounded-xl border bg-card">
      <div className="overflow-x-auto"><Table className="min-w-[1100px]">
        <TableHeader><TableRow><TableHead>Material</TableHead><TableHead>Class</TableHead><TableHead>Subject</TableHead><TableHead>Batch</TableHead><TableHead>Type</TableHead><TableHead>File</TableHead><TableHead>Upload date</TableHead><TableHead className="text-right">Actions</TableHead></TableRow></TableHeader>
        <TableBody>{materials.length ? materials.map((material) => <TableRow key={material.id}>
          <TableCell className="max-w-64"><div className="flex items-start gap-2"><FileText className="mt-0.5 size-4 shrink-0 text-muted-foreground" /><div><p className="font-medium">{material.title}</p>{material.description && <p className="mt-1 line-clamp-2 text-xs text-muted-foreground">{material.description}</p>}</div></div></TableCell>
          <TableCell>{material.className}</TableCell><TableCell>{material.subjectName}</TableCell><TableCell>{material.batchName || "All assigned students"}</TableCell><TableCell className="capitalize">{material.type}</TableCell><TableCell className="max-w-48 truncate" title={material.fileName}>{material.fileName}</TableCell><TableCell>{material.uploadedAt}</TableCell>
          <TableCell><div className="flex justify-end gap-1"><Button variant="ghost" size="icon" aria-label={`Open ${material.title}`} title="Open" disabled={pending} onClick={() => openMaterial(material, false)}><Eye /></Button><Button variant="ghost" size="icon" aria-label={`Download ${material.title}`} title="Download" disabled={pending} onClick={() => openMaterial(material, true)}><Download /></Button><Button variant="ghost" size="icon" aria-label={`Edit ${material.title}`} title="Edit" disabled={pending} onClick={() => { setEditTarget(material); setEditTitle(material.title); setEditDescription(material.description); setEditType(material.type); }}><Pencil /></Button><Button variant="ghost" size="icon" aria-label={`Delete ${material.title}`} title="Delete" disabled={pending} onClick={() => setDeleteTarget(material)}><Trash2 /></Button></div></TableCell>
        </TableRow>) : <TableRow><TableCell colSpan={8} className="h-36 text-center"><div className="mx-auto flex max-w-sm flex-col items-center gap-2 text-muted-foreground"><FileText className="size-5" /><p className="font-medium text-foreground">{materialsError ? "Materials unavailable" : "No study materials yet"}</p><p className="text-sm">{materialsError ? "Try refreshing the page." : "Materials you upload for your assigned subjects will appear here."}</p></div></TableCell></TableRow>}</TableBody>
      </Table></div>
    </section>
    <Dialog open={Boolean(editTarget)} onOpenChange={(open) => { if (!pending && !open) setEditTarget(null); }}><DialogContent><DialogHeader><DialogTitle>Edit material</DialogTitle><DialogDescription>Update the title, description or material type for “{editTarget?.title}”.</DialogDescription></DialogHeader><form onSubmit={saveEdit} className="space-y-4"><label className="block space-y-2 text-sm font-medium">Title<Input value={editTitle} onChange={(event) => setEditTitle(event.target.value)} maxLength={200} required disabled={pending} /></label><label className="block space-y-2 text-sm font-medium">Description<textarea value={editDescription} onChange={(event) => setEditDescription(event.target.value)} maxLength={2000} rows={3} disabled={pending} className="w-full rounded-lg border border-input bg-transparent px-3 py-2 text-sm font-normal" /></label><label className="block space-y-2 text-sm font-medium">Material type<Select value={editType} onValueChange={(value) => setEditType(value ?? "resource")}><SelectTrigger className="w-full" disabled={pending}><SelectValue /></SelectTrigger><SelectContent>{(["note", "assignment", "resource", "recording"] as const).map((item) => <SelectItem key={item} value={item}>{item[0].toUpperCase() + item.slice(1)}</SelectItem>)}</SelectContent></Select></label><DialogFooter><Button type="button" variant="outline" disabled={pending} onClick={() => setEditTarget(null)}>Cancel</Button><Button type="submit" disabled={pending || !editTitle.trim()}>{pending ? "Saving…" : "Save changes"}</Button></DialogFooter></form></DialogContent></Dialog>
    <Dialog open={Boolean(deleteTarget)} onOpenChange={(open) => { if (!pending && !open) setDeleteTarget(null); }}><DialogContent><DialogHeader><DialogTitle>Delete material?</DialogTitle><DialogDescription>Delete “{deleteTarget?.title}” and remove its private file from storage. This cannot be undone.</DialogDescription></DialogHeader><DialogFooter><Button variant="outline" disabled={pending} onClick={() => setDeleteTarget(null)}>Cancel</Button><Button variant="destructive" disabled={pending || !deleteTarget} onClick={confirmDelete}>{pending ? "Deleting…" : "Delete material"}</Button></DialogFooter></DialogContent></Dialog>
  </main>;
}
