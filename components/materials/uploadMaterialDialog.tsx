"use client";

import { useMemo, useState } from "react";
import { Upload, FileText, CircleAlert, CheckCircle2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle, DialogTrigger } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { MATERIAL_ACCEPT, materialMetadataSchema, validateMaterialFile } from "@/lib/validation/material";
import type { MaterialClassOption } from "@/lib/teacher/material-data";

function formatSize(bytes: number) {
  return bytes < 1024 * 1024 ? `${(bytes / 1024).toFixed(0)} KB` : `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
}

export function UploadMaterialDialog({ classes }: { classes: MaterialClassOption[] }) {
  const [open, setOpen] = useState(false);
  const [classId, setClassId] = useState("");
  const [subjectId, setSubjectId] = useState("");
  const [visibility, setVisibility] = useState<"class" | "batch">("class");
  const [batchId, setBatchId] = useState("");
  const [title, setTitle] = useState("");
  const [description, setDescription] = useState("");
  const [type, setType] = useState<"Note" | "Assignment" | "Resource" | "Recording">("Note");
  const [file, setFile] = useState<File | null>(null);
  const [fileError, setFileError] = useState("");
  const [formError, setFormError] = useState("");
  const [attempted, setAttempted] = useState(false);
  const selectedClass = useMemo(() => classes.find((item) => item.id === classId), [classes, classId]);
  const availableSubjects = selectedClass?.subjects ?? [];
  const selectedSubject = availableSubjects.find((item) => item.id === subjectId);
  const availableBatches = selectedSubject?.batches ?? [];
  const availableVisibilities = [
    ...(selectedSubject?.classWideAllowed ? ["class"] : []),
    ...(availableBatches.length ? ["batch"] : []),
  ] as ("class" | "batch")[];

  function selectClass(value: string | null) {
    setClassId(value ?? "");
    setSubjectId("");
    setBatchId("");
    setVisibility("class");
  }
  function selectSubject(value: string | null) {
    const nextId = value ?? "";
    const nextSubject = availableSubjects.find((item) => item.id === nextId);
    setSubjectId(nextId);
    setBatchId("");
    setVisibility(nextSubject?.classWideAllowed ? "class" : "batch");
  }
  function selectFile(selected: File | null) {
    setFile(selected);
    setFileError(selected ? validateMaterialFile(selected) ?? "" : "");
    setFormError("");
  }
  function submit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setAttempted(true);
    const parsed = materialMetadataSchema.safeParse({ classId, subject: subjectId, visibility, batchId, title, description, type });
    if (!parsed.success) {
      setFormError(parsed.error.issues[0]?.message ?? "Check the required fields.");
      return;
    }
    if (!selectedClass || !selectedSubject) { setFormError("Select a subject assigned to this class."); return; }
    if (visibility === "class" && !selectedSubject.classWideAllowed) { setFormError("Class-wide materials require a direct class assignment."); return; }
    if (visibility === "batch" && !availableBatches.some((item) => item.id === batchId)) { setFormError("Select a batch assigned to teach this subject."); return; }
    if (!file) { setFormError("Choose a file to continue."); return; }
    const invalidFile = validateMaterialFile(file);
    if (invalidFile) { setFileError(invalidFile); setFormError(invalidFile); return; }
    setFormError("Secure upload is not connected yet. Your file has not been uploaded.");
  }

  return <Dialog open={open} onOpenChange={setOpen}>
    <DialogTrigger render={<Button disabled={classes.length === 0} />}><Upload aria-hidden="true" />Upload Material</DialogTrigger>
    <DialogContent className="max-h-[90vh] overflow-y-auto sm:max-w-xl">
      <DialogHeader><DialogTitle>Upload study material</DialogTitle><DialogDescription>Share a file with one of your assigned classes or batches. Secure upload will be enabled when the server action is available.</DialogDescription></DialogHeader>
      <form className="space-y-4" onSubmit={submit} noValidate>
        <div className="grid gap-4 sm:grid-cols-2">
          <Field label="Class" error={attempted && !classId ? "Select a class." : ""}><Select value={classId || null} onValueChange={selectClass}><SelectTrigger className="w-full"><SelectValue placeholder="Select assigned class" /></SelectTrigger><SelectContent>{classes.map((item) => <SelectItem key={item.id} value={item.id}>{item.label}</SelectItem>)}</SelectContent></Select></Field>
          <Field label="Subject" error={attempted && !subjectId ? "Select a subject." : ""}><Select value={subjectId || null} onValueChange={selectSubject}><SelectTrigger className="w-full" disabled={!classId}><SelectValue placeholder={classId ? "Select assigned subject" : "Select a class first"} /></SelectTrigger><SelectContent>{availableSubjects.map((item) => <SelectItem key={item.id} value={item.id}>{item.label}</SelectItem>)}</SelectContent></Select></Field>
        </div>
        <div className="grid gap-4 sm:grid-cols-2">
          <Field label="Visibility"><Select value={availableVisibilities.includes(visibility) ? visibility : null} onValueChange={(value) => { const next = value === "batch" ? "batch" : "class"; setVisibility(next); if (next === "class") setBatchId(""); }}><SelectTrigger className="w-full" disabled={!selectedSubject || availableVisibilities.length === 0}><SelectValue placeholder="Select visibility" /></SelectTrigger><SelectContent>{availableVisibilities.map((item) => <SelectItem key={item} value={item}>{item === "class" ? "Class-wide" : "Specific batch"}</SelectItem>)}</SelectContent></Select></Field>
          {visibility === "batch" && <Field label="Batch" error={attempted && !batchId ? "Select a batch." : ""}><Select value={batchId || null} onValueChange={(value) => setBatchId(value ?? "")}><SelectTrigger className="w-full"><SelectValue placeholder="Select assigned batch" /></SelectTrigger><SelectContent>{availableBatches.map((item) => <SelectItem key={item.id} value={item.id}>{item.label}</SelectItem>)}</SelectContent></Select></Field>}
        </div>
        {classId && availableSubjects.length === 0 && <p role="status" className="text-sm text-muted-foreground">No active subjects are assigned to you for this class and academic year.</p>}
        {visibility === "batch" && availableBatches.length === 0 && <p className="text-sm text-muted-foreground">No assigned batches are available for this class.</p>}
        <Field label="Title" error={attempted && !title.trim() ? "Enter a title." : ""}><Input value={title} onChange={(event) => setTitle(event.target.value)} maxLength={200} required /></Field>
        <Field label="Description (optional)"><textarea value={description} onChange={(event) => setDescription(event.target.value)} maxLength={2000} rows={3} className="w-full rounded-lg border border-input bg-transparent px-3 py-2 text-sm outline-none focus-visible:ring-3 focus-visible:ring-ring/50" /></Field>
        <Field label="Material type"><Select value={type} onValueChange={(value) => setType((value as typeof type) ?? "Note")}><SelectTrigger className="w-full"><SelectValue /></SelectTrigger><SelectContent>{(["Note", "Assignment", "Resource", "Recording"] as const).map((item) => <SelectItem key={item} value={item}>{item}</SelectItem>)}</SelectContent></Select></Field>
        <Field label="File" error={fileError || (attempted && !file ? "Choose a file." : "")}><Input type="file" accept={MATERIAL_ACCEPT} onChange={(event) => selectFile(event.target.files?.[0] ?? null)} aria-describedby="material-file-help" /><p id="material-file-help" className="text-xs text-muted-foreground">PDF, JPEG, PNG, WebP, XLS, XLSX or TXT. Maximum size 25 MB.</p>{file && !fileError && <div className="flex items-center gap-2 text-sm"><FileText className="size-4 text-muted-foreground" /><span className="truncate">{file.name}</span><span className="shrink-0 text-muted-foreground">{formatSize(file.size)}</span></div>}</Field>
        {formError && <p role="alert" className="flex gap-2 rounded-lg border border-destructive/40 p-3 text-sm text-destructive"><CircleAlert className="size-4 shrink-0" />{formError}</p>}
        <p className="flex gap-2 text-xs text-muted-foreground"><CheckCircle2 className="size-4 shrink-0" />File type and size are checked in your browser. No file is sent or stored by this form yet.</p>
        <div className="flex justify-end gap-2"><Button type="button" variant="outline" onClick={() => setOpen(false)}>Cancel</Button><Button type="submit"><Upload aria-hidden="true" />Validate material</Button></div>
      </form>
    </DialogContent>
  </Dialog>;
}

function Field({ label, error, children }: { label: string; error?: string; children: React.ReactNode }) {
  return <div className="space-y-2"><label className="text-sm font-medium">{label}</label>{children}{error && <p className="text-xs text-destructive">{error}</p>}</div>;
}
