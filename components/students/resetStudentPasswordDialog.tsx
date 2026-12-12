"use client";

import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { resetStudentPassword } from "@/app/(dashboard)/admin/students/actions";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { runWithToast } from "@/lib/notifications";

type Props = { open: boolean; onOpenChange: (open: boolean) => void; studentId: string; studentName: string };

export function ResetStudentPasswordDialog({ open, onOpenChange, studentId, studentName }: Props) {
  const router = useRouter();
  const [password, setPassword] = useState("");
  const [confirmation, setConfirmation] = useState("");
  const [showPassword, setShowPassword] = useState(false);
  const [notice, setNotice] = useState("");
  const [pending, startTransition] = useTransition();
  if (!open) return null;

  function close() {
    if (pending) return;
    setPassword(""); setConfirmation(""); setNotice(""); setShowPassword(false);
    onOpenChange(false);
  }

  function submit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setNotice("");
    if (password.length < 8 || password.length > 1024) { setNotice("Use a temporary password between 8 and 1024 characters."); return; }
    if (password !== confirmation) { setNotice("The temporary password and confirmation do not match."); return; }
    startTransition(async () => {
      try {
        const result = await runWithToast(
          () => resetStudentPassword({ studentId, password, confirmation }),
          { loading: "Resetting student password…", success: "Student password reset. They must change it at next sign-in.", failure: "The student password could not be reset." },
        );
        if (!result?.success) return;
        setPassword(""); setConfirmation(""); setNotice("");
        onOpenChange(false);
        router.refresh();
      } catch { setNotice("The student password could not be reset. Please try again."); }
    });
  }

  return <div className="fixed inset-0 z-50 grid place-items-center bg-black/50 p-4" role="dialog" aria-modal="true" aria-labelledby="student-reset-title">
    <form className="w-full max-w-md space-y-4 rounded-xl border bg-background p-6 shadow-xl" onSubmit={submit}>
      <div><h2 id="student-reset-title" className="text-lg font-semibold">Reset student password</h2><p className="text-sm text-muted-foreground">Set a temporary password for {studentName}. They will be required to change it at next sign-in.</p></div>
      <label className="block space-y-1 text-sm">Temporary password<Input type={showPassword ? "text" : "password"} autoComplete="new-password" minLength={8} maxLength={1024} required value={password} onChange={(event) => setPassword(event.target.value)} /></label>
      <label className="block space-y-1 text-sm">Confirm temporary password<Input type={showPassword ? "text" : "password"} autoComplete="new-password" minLength={8} maxLength={1024} required value={confirmation} onChange={(event) => setConfirmation(event.target.value)} /></label>
      <p className="text-xs text-muted-foreground">Use at least 8 characters.</p>
      <label className="flex items-center gap-2 text-sm"><input type="checkbox" checked={showPassword} onChange={(event) => setShowPassword(event.target.checked)} />Show passwords</label>
      {notice && <p role="alert" className="text-sm text-destructive">{notice}</p>}
      <div className="flex justify-end gap-2"><Button type="button" variant="outline" onClick={close} disabled={pending}>Cancel</Button><Button type="submit" disabled={pending}>{pending ? "Resetting…" : "Reset Password"}</Button></div>
    </form>
  </div>;
}
