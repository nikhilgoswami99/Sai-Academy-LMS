"use client";

import { useState } from "react";
import { Download, Eye, FileText, Pencil, Trash2 } from "lucide-react";
import { PageHeader } from "@/components/dashboard/pageHeader";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { UploadMaterialDialog } from "@/components/materials/uploadMaterialDialog";
import type { MaterialClassOption } from "@/lib/teacher/material-data";

export type StudyMaterial = {
  id: string; title: string; className: string; subject: string; visibility: string;
  type: string; uploadedAt: string; fileName?: string;
};

export function TeacherMaterialsPage({ classes, emptyMessage, materials = [] }: { classes: MaterialClassOption[]; emptyMessage: string; materials?: StudyMaterial[] }) {
  const [deleteTarget, setDeleteTarget] = useState<StudyMaterial | null>(null);
  return <main className="space-y-6 p-4 sm:p-6">
    <div className="flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between"><PageHeader title="Study Materials" description="Manage materials for your assigned classes and batches." /><UploadMaterialDialog classes={classes} /></div>
    {!classes.length && <p role="status" className="rounded-lg border p-4 text-sm text-muted-foreground">{emptyMessage}</p>}
    <section aria-label="Study materials" className="overflow-hidden rounded-xl border bg-card">
      <div className="overflow-x-auto"><Table className="min-w-[850px]">
        <TableHeader><TableRow><TableHead>Material title</TableHead><TableHead>Class</TableHead><TableHead>Subject</TableHead><TableHead>Visibility</TableHead><TableHead>Material type</TableHead><TableHead>Upload date</TableHead><TableHead className="text-right">Actions</TableHead></TableRow></TableHeader>
        <TableBody>{materials.length ? materials.map((material) => <TableRow key={material.id}>
          <TableCell className="font-medium"><div className="flex items-center gap-2"><FileText className="size-4 text-muted-foreground" />{material.title}</div></TableCell><TableCell>{material.className}</TableCell><TableCell>{material.subject}</TableCell><TableCell>{material.visibility}</TableCell><TableCell>{material.type}</TableCell><TableCell>{material.uploadedAt}</TableCell>
          <TableCell><div className="flex justify-end gap-1"><Button variant="ghost" size="icon" aria-label={`View ${material.title}`} disabled title="Secure material access is not connected"><Eye /></Button><Button variant="ghost" size="icon" aria-label={`Download ${material.title}`} disabled title="Secure material access is not connected"><Download /></Button><Button variant="ghost" size="icon" aria-label={`Edit ${material.title}`} disabled title="Material metadata actions are not connected"><Pencil /></Button><Button variant="ghost" size="icon" aria-label={`Delete ${material.title}`} onClick={() => setDeleteTarget(material)}><Trash2 /></Button></div></TableCell>
        </TableRow>) : <TableRow><TableCell colSpan={7} className="h-36 text-center"><div className="mx-auto flex max-w-sm flex-col items-center gap-2 text-muted-foreground"><FileText className="size-5" /><p className="font-medium text-foreground">No study materials yet</p><p className="text-sm">Materials will appear here when the secure materials service is connected.</p></div></TableCell></TableRow>}</TableBody>
      </Table></div>
    </section>
    <Dialog open={Boolean(deleteTarget)} onOpenChange={(open) => !open && setDeleteTarget(null)}><DialogContent><DialogHeader><DialogTitle>Delete material?</DialogTitle><DialogDescription>Deletion is unavailable until the secure materials service is connected. “{deleteTarget?.title}”</DialogDescription></DialogHeader><DialogFooter><Button variant="outline" onClick={() => setDeleteTarget(null)}>Close</Button><Button variant="destructive" disabled>Delete material</Button></DialogFooter></DialogContent></Dialog>
  </main>;
}
