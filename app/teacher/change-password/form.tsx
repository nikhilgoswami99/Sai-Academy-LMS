"use client";
import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { changeOwnPassword } from "./actions";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { runWithToast } from "@/lib/notifications";

export function ChangePasswordForm() {
  const [password, setPassword] = useState("");
  const [confirmation, setConfirmation] = useState("");
  const [show, setShow] = useState(false);
  const [validationError, setValidationError] = useState("");
  const [pending, startTransition] = useTransition();
  const router = useRouter();

  function handleSubmit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (password.length < 8 || password !== confirmation) {
      setValidationError(password.length < 8 ? "Use a password with at least 8 characters." : "The new password and confirmation do not match.");
      return;
    }
    setValidationError("");
    startTransition(async () => {
      const result = await runWithToast(
        () => changeOwnPassword(password, confirmation),
        { loading: "Saving your new password…", success: "Your password has been changed.", failure: "The password could not be changed." },
      );
      if (result?.success) router.replace("/teacher");
    });
  }

  return (
    <main className="grid min-h-svh place-items-center bg-background p-4">
      <form className="w-full max-w-sm space-y-4 rounded-xl border bg-card p-6" onSubmit={handleSubmit}>
        <h1 className="text-xl font-semibold">Change your password</h1>
        <p className="text-sm text-muted-foreground">Choose a new password to continue to your teacher account.</p>
        <Input aria-label="New password" placeholder="New password" type={show ? "text" : "password"} minLength={8} required value={password} onChange={(event) => setPassword(event.target.value)} />
        <Input aria-label="Confirm new password" placeholder="Confirm new password" type={show ? "text" : "password"} minLength={8} required value={confirmation} onChange={(event) => setConfirmation(event.target.value)} />
        <label className="flex items-center gap-2 text-sm">
          <input type="checkbox" checked={show} onChange={(event) => setShow(event.target.checked)} />
          Show passwords
        </label>
        {validationError && <p role="alert" className="text-sm text-destructive">{validationError}</p>}
        <Button type="submit" className="w-full" disabled={pending}>{pending ? "Saving…" : "Change password"}</Button>
      </form>
    </main>
  );
}
