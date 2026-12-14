"use client";

import { useState } from "react";
import Link from "next/link";
import { ForgotPasswordForm } from "@/components/auth/forgot-password-form";
import { LoginForm } from "@/components/auth/login-form";

export default function LoginPage() {
  const [showForgotPassword, setShowForgotPassword] = useState(false);
  return <main className="grid min-h-svh place-items-center bg-background p-4">
    <section className="w-full max-w-md space-y-4 rounded-xl border bg-card p-6 shadow-sm sm:p-8">
      {showForgotPassword
        ? <ForgotPasswordForm onBackToLogin={() => setShowForgotPassword(false)} />
        : <LoginForm onForgotPassword={() => setShowForgotPassword(true)} />}
      <p className="text-center text-sm"><Link href="/" className="text-primary underline-offset-4 hover:underline">Back to home</Link></p>
    </section>
  </main>;
}
