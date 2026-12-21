"use client";

import { useMemo, useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { Upload, FileText, CircleAlert, CheckCircle2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle, DialogTrigger } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { runWithToast } from "@/lib/notifications";
import { MATERIAL_ACCEPT, materialMetadataSchema, validateMaterialFile } from "@/lib/validation/material";
import type { MaterialClassOption } from "@/lib/teacher/material-data";
import { uploadTeacherMaterial } from "@/app/(dashboard)/teacher/materials/actions";

function formatSize(bytes: number) {
  return bytes < 1024 * 1024 ? `${(bytes / 1024).toFixed(0)} KB` : `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
}

export function UploadMaterialDialog({ classes }: { classes: MaterialClassOption[] }) {
  const [open, setOpen] = useState(false);
  const [classId, setClassId] = useState("");
  const [subjectId, setSubjectId] = useState("");
  const [batchId, setBatchId] = useState("");
  const [title, setTitle] = useState("");
  const [description, setDescription] = useState("");
  const [type, setType] = useState<"note" | "assignment" | "resource" | "recording">("note");
  const [file, setFile] = useState<File | null>(null);
  const [fileError, setFileError] = useState("");
  const [formError, setFormError] = useState("");
  const [attempted, setAttempted] = useState(false);
  const [pending, startTransition] = useTransition();
  const router = useRouter();
  const selectedClass = useMemo(() => classes.find((item) => item.id === classId), [classes, classId]);
  const availableSubjects = selectedClass?.subjects ?? [];
  const selectedSubject = availableSubjects.find((item) => item.id === subjectId);
  const availableBatches = selectedSubject?.batches ?? [];

  function resetForm() {
    setClassId(""); setSubjectId(""); setBatchId(""); setTitle(""); setDescription("");
    setType("note"); setFile(null); setFileError(""); setFormError(""); setAttempted(false);
  }
  function selectClass(value: string | null) {
    setClassId(value ?? ""); setSubjectId(""); setBatchId(""); setFormError("");
  }
  function selectSubject(value: string | null) {
    setSubjectId(value ?? ""); setBatchId(""); setFormError("");
  }
  function selectFile(selected: File | null) {
    setFile(selected); setFileError(selected ? validateMaterialFile(selected) ?? "" : ""); setFormError("");
  }
  function submit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setAttempted(true);
    const classSubjectId = selectedSubject?.classSubjectId ?? "";
    const parsed = materialMetadataSchema.safeParse({ classSubjectId, batchId, title, description, type });
    if (!parsed.success) { setFormError(parsed.error.issues[0]?.message ?? "Check the required fields."); return; }
    if (!selectedSubject) { setFormError("Select an active subject assigned to you."); return; }
    if (batchId && !availableBatches.some((item) => item.id === batchId)) { setFormError("Select a batch assigned to you for this subject."); return; }
    if (!file) { setFormError("Choose a file to continue."); return; }
    const invalidFile = validateMaterialFile(file);
    if (invalidFile) { setFileError(invalidFile); setFormError(invalidFile); return; }

    const payload = new FormData();
    payload.set("classSubjectId", classSubjectId); payload.set("batchId", batchId);
    payload.set("title", title); payload.set("description", description); payload.set("type", type); payload.set("file", file);
    startTransition(async () => {
      const result = await runWithToast(() => uploadTeacherMaterial(payload), {
        loading: "Uploading study material…", success: "Study material uploaded.", failure: "The study material could not be uploaded.",
      });
      if (result?.success) { resetForm(); setOpen(false); router.refresh(); }
      else if (result && !result.success) setFormError(result.message);
    });
  }

  return <Dialog open={open} onOpenChange={(nextOpen) => { if (!pending) { setOpen(nextOpen); if (!nextOpen) resetForm(); } }}>
    <DialogTrigger render={<Button disabled={classes.length === 0} />}><Upload aria-hidden="true" />Upload Material</DialogTrigger>
    <DialogContent className="max-h-[90vh] overflow-y-auto sm:max-w-xl">
      <DialogHeader><DialogTitle>Upload study material</DialogTitle><DialogDescription>Share a note, assignment, resource or recording with an assigned class subject. You can optionally limit it to one of your assigned batches.</DialogDescription></DialogHeader>
      {!classes.length ? <p role="status" className="rounded-lg border p-4 text-sm text-muted-foreground">No active class subjects are assigned to you for the current academic year.</p> : <form className="space-y-4" onSubmit={submit} noValidate>
        <div className="grid gap-4 sm:grid-cols-2">
          <Field label="Class" error={attempted && !classId ? "Select a class." : ""}><Select value={classId || null} onValueChange={selectClass}><SelectTrigger className="w-full" disabled={pending}><SelectValue placeholder="Select assigned class">{selectedClass?.label}</SelectValue></SelectTrigger><SelectContent>{classes.map((item) => <SelectItem key={item.id} value={item.id}>{item.label}</SelectItem>)}</SelectContent></Select></Field>
          <Field label="Subject" error={attempted && !subjectId ? "Select a subject." : ""}><Select value={subjectId || null} onValueChange={selectSubject}><SelectTrigger className="w-full" disabled={!classId || pending}><SelectValue placeholder={classId ? "Select assigned subject" : "Select a class first"}>{selectedSubject?.label}</SelectValue></SelectTrigger><SelectContent>{availableSubjects.map((item) => <SelectItem key={item.id} value={item.id}>{item.label}</SelectItem>)}</SelectContent></Select></Field>
        </div>
        <Field label="Batch (optional)"><select value={batchId} onChange={(event) => setBatchId(event.target.value)} disabled={!selectedSubject || pending} className="h-9 w-full rounded-lg border bg-background px-2 text-sm"><option value="">No batch (class-wide)</option>{availableBatches.map((item) => <option key={item.id} value={item.id}>{item.label}</option>)}</select></Field>
        <Field label="Title" error={attempted && !title.trim() ? "Enter a title." : ""}><Input value={title} onChange={(event) => setTitle(event.target.value)} maxLength={200} required disabled={pending} /></Field>
        <Field label="Description (optional)"><textarea value={description} onChange={(event) => setDescription(event.target.value)} maxLength={2000} rows={3} disabled={pending} className="w-full rounded-lg border border-input bg-transparent px-3 py-2 text-sm outline-none focus-visible:ring-3 focus-visible:ring-ring/50" /></Field>
        <Field label="Material type"><Select value={type} onValueChange={(value) => setType((value as typeof type) ?? "note")}><SelectTrigger className="w-full" disabled={pending}><SelectValue /></SelectTrigger><SelectContent>{(["note", "assignment", "resource", "recording"] as const).map((item) => <SelectItem key={item} value={item}>{item[0].toUpperCase() + item.slice(1)}</SelectItem>)}</SelectContent></Select></Field>
        <Field label="File" error={fileError || (attempted && !file ? "Choose a file." : "")}><Input type="file" accept={MATERIAL_ACCEPT} onChange={(event) => selectFile(event.target.files?.[0] ?? null)} aria-describedby="material-file-help" disabled={pending} /><p id="material-file-help" className="text-xs text-muted-foreground">PDF, JPEG, PNG, WebP, XLS, XLSX or TXT. Maximum size 25 MB.</p>{file && !fileError && <div className="flex items-center gap-2 text-sm"><FileText className="size-4 text-muted-foreground" /><span className="truncate">{file.name}</span><span className="shrink-0 text-muted-foreground">{formatSize(file.size)}</span></div>}</Field>
        {formError && <p role="alert" className="flex gap-2 rounded-lg border border-destructive/40 p-3 text-sm text-destructive"><CircleAlert className="size-4 shrink-0" />{formError}</p>}
        <p className="flex gap-2 text-xs text-muted-foreground"><CheckCircle2 className="size-4 shrink-0" />The server verifies your assignment and file type before saving.</p>
        <div className="flex justify-end gap-2"><Button type="button" variant="outline" onClick={() => { setOpen(false); resetForm(); }} disabled={pending}>Cancel</Button><Button type="submit" disabled={pending || !selectedSubject}>{pending ? "Uploading…" : <><Upload aria-hidden="true" />Upload material</>}</Button></div>
      </form>}
    </DialogContent>
  </Dialog>;
}

function Field({ label, error, children }: { label: string; error?: string; children: React.ReactNode }) {
  return <div className="space-y-2"><label className="text-sm font-medium">{label}</label>{children}{error && <p className="text-xs text-destructive">{error}</p>}</div>;
}
