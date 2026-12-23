"use client";

import { useEffect, useState, useTransition } from "react";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { getTeacherSubjectAssignment, saveTeacherSubjectAssignments } from "@/app/(dashboard)/admin/teachers/actions";
import { toast } from "sonner";

type SubjectData = { id: string; subjectName: string; boardName: string; assigned: boolean };
type Details = { teacherName: string; year: string; type: string; targetName: string; active: boolean };

export function ManageTeacherSubjectsDialog({ assignmentId, onClose, onSaved }: { assignmentId: string; onClose: () => void; onSaved: () => void }) {
  const [details, setDetails] = useState<Details | null>(null);
  const [subjects, setSubjects] = useState<SubjectData[]>([]);
  const [selected, setSelected] = useState<string[]>([]);
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(true);
  const [pending, startTransition] = useTransition();
  useEffect(() => {
    let active = true;
    void getTeacherSubjectAssignment({ assignmentId }).then((result) => {
      if (!active) return;
      if (!result.success) { setError(result.message); setLoading(false); return; }
      setDetails(result.assignment); setSubjects(result.subjects); setSelected(result.subjects.filter((s) => s.assigned).map((s) => s.id));
      setLoading(false);
    }).catch(() => { if (active) { setError("Assignment subjects could not be loaded. Try again."); setLoading(false); } });
    return () => { active = false; };
  }, [assignmentId]);
  const save = () => {
    if (loading || !details?.active || error) return;
    startTransition(async () => {
      try {
        const result = await saveTeacherSubjectAssignments({ assignmentId, classSubjectIds: selected });
        if (!result.success) { setError(result.message); toast.error(result.message); return; }
        toast.success(result.message); onSaved(); onClose();
      } catch { const message = "Subjects could not be saved. Check your connection and try again."; setError(message); toast.error(message); }
    });
  };
  return <Dialog open onOpenChange={(open) => { if (!open && !pending) onClose(); }}><DialogContent className="max-h-[90vh] overflow-y-auto"><DialogHeader><DialogTitle>Manage Subjects</DialogTitle><DialogDescription>{details ? `${details.teacherName} · ${details.year} · ${details.type}: ${details.targetName}` : loading ? "Loading assignment details…" : "Assignment details unavailable."}</DialogDescription></DialogHeader>
    {loading && <p role="status" className="rounded-md border p-3 text-sm text-muted-foreground">Loading available subjects…</p>}
    {error && <p role="alert" className="rounded-md border border-destructive/40 p-3 text-sm text-destructive">{error}</p>}
    {details && !details.active && <p role="alert" className="text-sm text-destructive">This assignment is inactive. Reactivate it before managing subjects.</p>}
    {details && details.active && !error && !subjects.length && <p className="rounded-md border p-3 text-sm text-muted-foreground">No active subjects are configured for this class and academic year.</p>}
    {details?.active && subjects.length > 0 && <fieldset className="space-y-2"><legend className="mb-2 text-sm font-medium">Available subjects</legend>{subjects.map((subject) => <label key={subject.id} className="flex cursor-pointer items-center gap-3 rounded-lg border p-3 text-sm"><input type="checkbox" checked={selected.includes(subject.id)} onChange={(event) => setSelected((current) => event.target.checked ? [...current, subject.id] : current.filter((id) => id !== subject.id))} /><span>{subject.subjectName}<span className="ml-2 text-muted-foreground">· {subject.boardName}</span></span>{subject.assigned && <span className="ml-auto text-xs text-muted-foreground">Assigned</span>}</label>)}</fieldset>}
    <DialogFooter><Button type="button" variant="outline" disabled={pending} onClick={onClose}>Close</Button><Button type="button" disabled={loading || Boolean(error) || !details?.active || pending || !details} onClick={save}>{pending ? "Saving…" : "Save subjects"}</Button></DialogFooter>
  </DialogContent></Dialog>;
}
