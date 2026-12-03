// This layout checks that the visitor is signed in and authorized before showing admin pages.
import type { ReactNode } from "react";

import { AppShell } from "@/components/layout/appShell";
import { getCurrentUser } from "@/lib/auth/get-current-user";
import { redirect } from "next/navigation";
import { connection } from "next/server";

interface AdminLayoutProps {
  children: ReactNode;
}

export default async function AdminLayout({ children }: AdminLayoutProps) {
  await connection();
  const currentUser = await getCurrentUser();

  if (!currentUser.authenticated) redirect("/");
  if (!currentUser.authorized) redirect("/");

  return <AppShell>{children}</AppShell>;
}
