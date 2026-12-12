"use client";

import { useState, useTransition, type FormEvent } from "react";
import { useRouter } from "next/navigation";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { changeStudentPassword } from "./actions";
import { runWithToast } from "@/lib/notifications";

export function ChangeStudentPasswordForm() {
  const [password, setPassword] = useState("");
  const [confirmation, setConfirmation] = useState("");
  const [show, setShow] = useState(false);
  const [validationError, setValidationError] = useState("");
  const [pending, startTransition] = useTransition();
  const router = useRouter();

  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (password.length < 8 || password.length > 1024) { setValidationError("Use a password between 8 and 1024 characters."); return; }
    if (password !== confirmation) { setValidationError("The new password and confirmation do not match."); return; }
    setValidationError("");
    startTransition(async () => {
      const result = await runWithToast(
        () => changeStudentPassword(password, confirmation),
        { loading: "Saving your new password…", success: "Your password has been changed.", failure: "Your password could not be changed." },
      );
      if (result?.success) { router.replace("/student"); router.refresh(); }
    });
  }

  return <form className="space-y-4" onSubmit={submit}>
    <div className="space-y-1.5"><label htmlFor="student-forced-password" className="text-sm font-medium">New password</label><Input id="student-forced-password" type={show ? "text" : "password"} autoComplete="new-password" minLength={8} maxLength={1024} required value={password} onChange={(event) => setPassword(event.target.value)} /></div>
    <div className="space-y-1.5"><label htmlFor="student-forced-confirmation" className="text-sm font-medium">Confirm new password</label><Input id="student-forced-confirmation" type={show ? "text" : "password"} autoComplete="new-password" minLength={8} maxLength={1024} required value={confirmation} onChange={(event) => setConfirmation(event.target.value)} /></div>
    <p className="text-xs text-muted-foreground">Choose at least 8 characters for your permanent password.</p>
    {validationError && <p role="alert" className="text-sm text-destructive">{validationError}</p>}
    <label className="flex items-center gap-2 text-sm"><input type="checkbox" checked={show} onChange={(event) => setShow(event.target.checked)} />Show passwords</label>
    <Button type="submit" className="w-full" disabled={pending}>{pending ? "Saving…" : "Set new password"}</Button>
  </form>;
}
