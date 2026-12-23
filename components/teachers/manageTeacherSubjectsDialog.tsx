"use client";

import { useEffect, useMemo, useState, useTransition } from "react";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { getTeacherSubjectAssignment, saveTeacherSubjectAssignments } from "@/app/(dashboard)/admin/teachers/actions";
import { toast } from "sonner";

type SubjectData = { id: string; subjectName: string; boardName: string; assigned: boolean };
type Details = { teacherName: string; year: string; type: string; targetName: string; active: boolean };
type AssignmentView = { requestKey: object; details: Details | null; subjects: SubjectData[]; selected: string[]; loadError: string; saveError: string; loading: boolean };

export function ManageTeacherSubjectsDialog({ assignmentId, onClose, onSaved }: { assignmentId: string; onClose: () => void; onSaved: () => void }) {
  const requestKey = useMemo(() => ({ assignmentId }), [assignmentId]);
  const [viewState, setViewState] = useState<AssignmentView>(() => ({ requestKey, details: null, subjects: [], selected: [], loadError: "", saveError: "", loading: true }));
  // Derive the empty loading view on prop changes before effects run, so data
  // from the previous assignment is never rendered for the new id.
  const view = viewState.requestKey === requestKey
    ? viewState
    : { requestKey, details: null, subjects: [], selected: [], loadError: "", saveError: "", loading: true } satisfies AssignmentView;
  const [pending, startTransition] = useTransition();

  useEffect(() => {
    let active = true;
    void getTeacherSubjectAssignment({ assignmentId }).then((result) => {
      if (!active) return;
      if (!result.success) {
        setViewState({ requestKey, details: null, subjects: [], selected: [], loadError: result.message, saveError: "", loading: false });
        return;
      }
      setViewState({
        requestKey,
        details: result.assignment,
        subjects: result.subjects,
        selected: result.subjects.filter((subject) => subject.assigned).map((subject) => subject.id),
        loadError: "",
        saveError: "",
        loading: false,
      });
    }).catch(() => {
      if (active) setViewState({ requestKey, details: null, subjects: [], selected: [], loadError: "Assignment subjects could not be loaded. Try again.", saveError: "", loading: false });
    });
    return () => { active = false; };
  }, [assignmentId, requestKey]);

  const save = () => {
    if (view.loading || view.loadError || !view.details?.active) return;
    setViewState((current) => current.requestKey === requestKey ? { ...current, saveError: "" } : current);
    startTransition(async () => {
      try {
        const result = await saveTeacherSubjectAssignments({ assignmentId, classSubjectIds: view.selected });
        if (!result.success) {
          setViewState((current) => current.requestKey === requestKey ? { ...current, saveError: result.message } : current);
          toast.error(result.message);
          return;
        }
        toast.success(result.message);
        onSaved();
        onClose();
      } catch {
        const message = "Subjects could not be saved. Check your connection and try again.";
        setViewState((current) => current.requestKey === requestKey ? { ...current, saveError: message } : current);
        toast.error(message);
      }
    });
  };

  return <Dialog open onOpenChange={(open) => { if (!open && !pending) onClose(); }}>
    <DialogContent className="max-h-[90vh] overflow-y-auto">
      <DialogHeader>
        <DialogTitle>Manage Subjects</DialogTitle>
        <DialogDescription>{view.details ? `${view.details.teacherName} · ${view.details.year} · ${view.details.type}: ${view.details.targetName}` : view.loading ? "Loading assignment details…" : "Assignment details unavailable."}</DialogDescription>
      </DialogHeader>
      {view.loading && <p role="status" className="rounded-md border p-3 text-sm text-muted-foreground">Loading available subjects…</p>}
      {view.loadError && <p role="alert" className="rounded-md border border-destructive/40 p-3 text-sm text-destructive">{view.loadError}</p>}
      {view.saveError && <p role="alert" className="rounded-md border border-destructive/40 p-3 text-sm text-destructive">{view.saveError}</p>}
      {view.details && !view.details.active && <p role="alert" className="text-sm text-destructive">This assignment is inactive. Reactivate it before managing subjects.</p>}
      {view.details?.active && !view.loadError && !view.subjects.length && <p className="rounded-md border p-3 text-sm text-muted-foreground">No active subjects are configured for this class and academic year.</p>}
      {view.details?.active && view.subjects.length > 0 && <fieldset className="space-y-2">
        <legend className="mb-2 text-sm font-medium">Available subjects</legend>
        {view.subjects.map((subject) => <label key={subject.id} className="flex cursor-pointer items-center gap-3 rounded-lg border p-3 text-sm">
          <input type="checkbox" checked={view.selected.includes(subject.id)} onChange={(event) => setViewState((current) => current.requestKey === requestKey
            ? { ...current, selected: event.target.checked ? [...current.selected, subject.id] : current.selected.filter((id) => id !== subject.id), saveError: "" }
            : current)} />
          <span>{subject.subjectName}<span className="ml-2 text-muted-foreground">· {subject.boardName}</span></span>
          {subject.assigned && <span className="ml-auto text-xs text-muted-foreground">Assigned</span>}
        </label>)}
      </fieldset>}
      <DialogFooter>
        <Button type="button" variant="outline" disabled={pending} onClick={onClose}>Close</Button>
        <Button type="button" disabled={view.loading || Boolean(view.loadError) || !view.details?.active || pending} onClick={save}>{pending ? "Saving…" : "Save subjects"}</Button>
      </DialogFooter>
    </DialogContent>
  </Dialog>;
}
