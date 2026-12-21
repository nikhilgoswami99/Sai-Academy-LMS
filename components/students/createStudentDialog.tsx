"use client";

import { useRef, useState, type ReactNode } from "react";
import { useRouter } from "next/navigation";
import { zodResolver } from "@hookform/resolvers/zod";
import { useForm, type FieldPath } from "react-hook-form";
import { Plus, LoaderCircle } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle, DialogTrigger } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { getStudentAdmissionOptions, getStudentAdmissionSubjects, createStudentAdmission, type AdmissionOption } from "@/app/(dashboard)/admin/students/actions";
import { studentAdmissionSchema, type StudentAdmissionFormInput, type StudentAdmissionInput } from "@/lib/validation/student";
import { allowedBoardsForClass, boardKindFromLabel } from "@/lib/admission/board-rules";

type Options = { classes: AdmissionOption[]; boards: AdmissionOption[]; academicYears: AdmissionOption[] };

function localDate() {
  const now = new Date();
  return `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, "0")}-${String(now.getDate()).padStart(2, "0")}`;
}

export function CreateStudentDialog() {
  const router = useRouter();
  const [open, setOpen] = useState(false);
  const [options, setOptions] = useState<Options | null>(null);
  const [subjectOptions, setSubjectOptions] = useState<AdmissionOption[]>([]);
  const [loadingSubjects, setLoadingSubjects] = useState(false);
  const [subjectOptionsError, setSubjectOptionsError] = useState("");
  const [optionsError, setOptionsError] = useState("");
  const [loadingOptions, setLoadingOptions] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const optionsRequest = useRef(0);
  const subjectOptionsRequest = useRef(0);
  const { register, handleSubmit, reset, setError, setValue, getValues, getFieldState, clearErrors, watch, formState: { errors } } = useForm<StudentAdmissionFormInput, unknown, StudentAdmissionInput>({
    resolver: zodResolver(studentAdmissionSchema),
    defaultValues: { fullName: "", studentContact: "", classId: "", boardId: "", academicYearId: "", classSubjectIds: [], cityCode: "", learningMode: undefined, admissionDate: localDate() },
  });
  const selectedBoardId = watch("boardId");
  const selectedClassId = watch("classId");
  const selectedAcademicYearId = watch("academicYearId");
  const selectedClassSubjectIds = watch("classSubjectIds") ?? [];
  const selectedClassLabel = options?.classes.find((item) => item.id === selectedClassId)?.label ?? "";
  const permittedBoards = allowedBoardsForClass(selectedClassLabel);
  const visibleBoards = options?.boards.filter((board) => {
    const kind = boardKindFromLabel(board.label);
    return kind !== null && permittedBoards.includes(kind);
  }) ?? [];

  async function loadSubjectOptions(boardId: string, classId: string, academicYearId: string) {
    const requestId = ++subjectOptionsRequest.current;
    setValue("classSubjectIds", [], { shouldDirty: true, shouldValidate: true });
    clearErrors("classSubjectIds");
    setSubjectOptions([]);
    setSubjectOptionsError("");
    if (!boardId || !classId || !academicYearId) {
      setLoadingSubjects(false);
      return;
    }
    setLoadingSubjects(true);
    try {
      const result = await getStudentAdmissionSubjects({ boardId, classId, academicYearId });
      if (requestId !== subjectOptionsRequest.current) return;
      if (result.success) setSubjectOptions(result.subjects);
      else setSubjectOptionsError(result.message);
    } catch {
      if (requestId === subjectOptionsRequest.current) setSubjectOptionsError("Available subjects could not be loaded. Check your connection and try again.");
    } finally {
      if (requestId === subjectOptionsRequest.current) setLoadingSubjects(false);
    }
  }

  function updateAdmissionScope(name: "boardId" | "classId" | "academicYearId", event: React.ChangeEvent<HTMLSelectElement>) {
    setValue(name, event.currentTarget.value, { shouldDirty: true, shouldTouch: true, shouldValidate: true });
    const classId = name === "classId" ? event.currentTarget.value : getValues("classId");
    let boardId = name === "boardId" ? event.currentTarget.value : getValues("boardId");
    if (name === "classId") {
      const classLabel = options?.classes.find((item) => item.id === classId)?.label ?? "";
      const permitted = allowedBoardsForClass(classLabel);
      const selectedBoardLabel = options?.boards.find((item) => item.id === boardId)?.label ?? "";
      const selectedKind = boardKindFromLabel(selectedBoardLabel);
      if (!selectedKind || !permitted.includes(selectedKind)) {
        boardId = "";
        setValue("boardId", "", { shouldDirty: true, shouldValidate: true });
        clearErrors("boardId");
      }
    }
    const academicYearId = name === "academicYearId" ? event.currentTarget.value : getValues("academicYearId");
    void loadSubjectOptions(boardId, classId, academicYearId);
  }

  function loadOptions() {
    const requestId = ++optionsRequest.current;
    setLoadingOptions(true);
    setOptionsError("");
    getStudentAdmissionOptions().then((result) => {
      if (requestId !== optionsRequest.current) return;
      if (result.success) {
        setOptions({ classes: result.classes, boards: result.boards, academicYears: result.academicYears });
        if (!result.classes.length || !result.boards.length || !result.academicYears.length) {
          setOptionsError("Classes, boards, or academic years are missing in Supabase. Add them before creating an admission.");
        }
      } else {
        setOptions(null);
        setOptionsError(result.message);
      }
    }).catch(() => {
      if (requestId === optionsRequest.current) setOptionsError("Admission options could not be loaded. Check your connection and try again.");
    }).finally(() => { if (requestId === optionsRequest.current) setLoadingOptions(false); });
  }

  async function submit(values: StudentAdmissionInput) {
    setSubmitting(true);
    const loadingToastId = toast.loading("Creating student admission…");
    let loadingToastDismissed = false;
    const dismissLoadingToast = () => {
      if (loadingToastDismissed) return;
      toast.dismiss(loadingToastId);
      loadingToastDismissed = true;
    };

    try {
      const result = await createStudentAdmission(values);
      dismissLoadingToast();
      if (!result.success) {
        if (result.fieldErrors) {
          for (const [name, messages] of Object.entries(result.fieldErrors)) {
            if (messages?.[0]) setError(name as FieldPath<StudentAdmissionInput>, { type: "server", message: messages[0] });
          }
          return;
        }
        if (result.code === "admission_outcome_uncertain") {
          toast.warning(result.message, { duration: 10000 });
        } else {
          toast.error(result.message);
        }
        return;
      }

      toast.success(result.rollNumber
        ? `Student admission completed successfully. Roll number: ${result.rollNumber}`
        : "Student admission completed successfully.");
      router.refresh();
      reset({ fullName: "", studentContact: "", classId: "", boardId: "", academicYearId: "", classSubjectIds: [], cityCode: "", learningMode: undefined, admissionDate: localDate() });
      subjectOptionsRequest.current += 1;
      setSubjectOptions([]);
      setLoadingSubjects(false);
      setSubjectOptionsError("");
    } catch {
      dismissLoadingToast();
      toast.warning("The admission result could not be confirmed. Do not submit this admission again yet. Ask the academy administrator to verify whether it completed.", { duration: 10000 });
    } finally {
      dismissLoadingToast();
      setSubmitting(false);
    }
  }

  function close(nextOpen: boolean) {
    setOpen(nextOpen);
    if (nextOpen) loadOptions();
    if (!nextOpen) {
      optionsRequest.current += 1;
      subjectOptionsRequest.current += 1;
      setLoadingOptions(false);
      setLoadingSubjects(false);
    }
  }

  const blocked = loadingOptions || submitting || !options || Boolean(optionsError);
  const field = <T extends FieldPath<StudentAdmissionInput>>(name: T) => ({
    ...register(name),
    "aria-invalid": Boolean(getFieldState(name).error),
  });
  const message = <T extends FieldPath<StudentAdmissionInput>>(name: T) => getFieldState(name).error?.message as string | undefined;
  const selectClass = "h-9 w-full rounded-md border border-input bg-background px-3 text-sm";

  return (
    <Dialog open={open} onOpenChange={close}>
      <DialogTrigger render={<Button />}><Plus aria-hidden="true" />Add Student</DialogTrigger>
      <DialogContent className="max-h-[calc(100dvh-1rem)] overflow-y-auto sm:max-h-[90dvh] sm:max-w-3xl">
        <DialogHeader>
          <DialogTitle>Add Student</DialogTitle>
        <DialogDescription>Enter the account and enrollment details. The student can complete personal and family details after signing in. The initial password will be the student contact number.</DialogDescription>
        </DialogHeader>

        {loadingOptions && <p className="rounded-lg border p-3 text-sm text-muted-foreground" role="status">Loading classes, boards, academic years, and the active Crash Course…</p>}
        {optionsError && <p className="rounded-lg border border-destructive/30 bg-destructive/5 p-3 text-sm text-destructive" role="alert">{optionsError}</p>}
        <form className="space-y-6" onSubmit={handleSubmit(submit)} noValidate>
          <Section title="Student details">
            <Field label="Full name" error={message("fullName")}><Input {...field("fullName")} autoComplete="name" placeholder="Student full name" /></Field>
            <Field label="Student contact" error={message("studentContact")}><Input {...field("studentContact")} type="tel" autoComplete="tel" placeholder="Phone number (also initial password)" /></Field>
          </Section>

          <Section title="Academic and admission details">
            <Field label="Class" error={message("classId")}><select {...register("classId", { onChange: (event) => updateAdmissionScope("classId", event) })} aria-invalid={Boolean(errors.classId)} className={selectClass}><option value="">Select class</option>{options?.classes.map((item) => <option key={item.id} value={item.id}>{item.label}</option>)}</select></Field>
            <Field label="Board" error={message("boardId")}><select {...register("boardId", { onChange: (event) => updateAdmissionScope("boardId", event) })} aria-invalid={Boolean(errors.boardId)} disabled={!selectedClassId || !visibleBoards.length || submitting} className={selectClass}><option value="">{selectedClassId ? "Select board" : "Select class first"}</option>{visibleBoards.map((item) => <option key={item.id} value={item.id}>{item.label}</option>)}</select></Field>
            <Field label="Academic year" error={message("academicYearId")}><select {...register("academicYearId", { onChange: (event) => updateAdmissionScope("academicYearId", event) })} aria-invalid={Boolean(errors.academicYearId)} className={selectClass}><option value="">Select academic year</option>{options?.academicYears.map((item) => <option key={item.id} value={item.id}>{item.label}</option>)}</select></Field>
            {selectedBoardId && selectedClassId && selectedAcademicYearId && <div className="space-y-2 sm:col-span-2">
              <p className="text-sm font-medium">Subjects</p>
              {loadingSubjects && <p className="text-sm text-muted-foreground" role="status">Loading available subjects…</p>}
              {subjectOptionsError && <p className="text-sm text-destructive" role="alert">{subjectOptionsError}</p>}
              {!loadingSubjects && !subjectOptionsError && subjectOptions.length === 0 && <p className="text-sm text-muted-foreground" role="status">No active subjects are configured for this board, class, and academic year.</p>}
              {subjectOptions.length > 0 && <div className="grid gap-2 rounded-lg border p-3 sm:grid-cols-2">{subjectOptions.map((subject) => <label key={subject.id} className="flex items-center gap-2 text-sm"><input type="checkbox" value={subject.id} checked={selectedClassSubjectIds.includes(subject.id)} onChange={(event) => {
                const next = event.target.checked ? [...selectedClassSubjectIds, subject.id] : selectedClassSubjectIds.filter((id) => id !== subject.id);
                setValue("classSubjectIds", next, { shouldDirty: true, shouldValidate: true });
                clearErrors("classSubjectIds");
              }} />{subject.label}</label>)}</div>}
              {errors.classSubjectIds?.message && <p className="text-xs text-destructive" role="alert">{errors.classSubjectIds.message}</p>}
            </div>}
            <Field label="Admission date" error={message("admissionDate")}><Input {...field("admissionDate")} type="date" /></Field>
            <Field label="City code" error={message("cityCode")}><Input {...field("cityCode")} maxLength={3} placeholder="DEL" onChange={(event) => { event.target.value = event.target.value.toUpperCase(); void field("cityCode").onChange(event); }} /></Field>
            <Field label="Learning mode" error={message("learningMode")}><select {...field("learningMode")} className={selectClass}><option value="">Select learning mode</option><option value="online">Online</option><option value="offline">Offline</option></select></Field>
            <p className="text-sm text-muted-foreground sm:col-span-2">Course: <strong>Active Crash Course</strong> (assigned automatically). Roll number is generated by the database.</p>
          </Section>

          <Button type="submit" className="w-full" disabled={blocked}>
            {submitting && <LoaderCircle aria-hidden="true" className="size-4 animate-spin" />}
            {submitting ? "Creating admission…" : "Create Student Admission"}
          </Button>
        </form>
      </DialogContent>
    </Dialog>
  );
}

function Section({ title, children }: { title: string; children: ReactNode }) {
  return <fieldset className="grid gap-4 rounded-xl border p-4 sm:grid-cols-2"><legend className="px-1 text-sm font-semibold">{title}</legend>{children}</fieldset>;
}
function Field({ label, error, children }: { label: string; error?: string; children: ReactNode }) {
  return <div className="space-y-1.5"><label className="block space-y-1.5 text-sm font-medium">{label}{children}</label>{error && <p className="text-xs font-normal text-destructive" role="alert">{error}</p>}</div>;
}
