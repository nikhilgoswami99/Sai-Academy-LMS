"use client";

import { useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { Bell, LoaderCircle, LogOut } from "lucide-react";

import { Button } from "@/components/ui/button";
import { Separator } from "@/components/ui/separator";
import { SidebarTrigger } from "@/components/ui/sidebar";
import { signOut } from "@/lib/auth/logout";
import { toast } from "sonner";

export function AppHeader() {
  const router = useRouter();
  const logoutInProgress = useRef(false);
  const [loggingOut, setLoggingOut] = useState(false);

  async function handleLogout() {
    if (logoutInProgress.current) return;

    logoutInProgress.current = true;
    setLoggingOut(true);
    const loadingToastId = toast.loading("Signing out…");

    try {
      const result = await signOut();
      if (!result.success) {
        toast.error(result.message);
        return;
      }

      toast.dismiss(loadingToastId);
      toast.success("Signed out successfully.");
      router.replace("/");
      router.refresh();
    } catch {
      toast.error("We could not sign you out. Please try again.");
    } finally {
      toast.dismiss(loadingToastId);
      logoutInProgress.current = false;
      setLoggingOut(false);
    }
  }

  return (
    <header className="flex h-14 shrink-0 items-center gap-2 border-b px-3 sm:h-16 sm:gap-3 sm:px-4">
      <SidebarTrigger aria-label="Toggle navigation menu" className="size-11 shrink-0 cursor-pointer" />

      <Separator orientation="vertical" className="h-6" />

      <div className="flex flex-1 items-center">
        <h1 className="brand-wordmark truncate text-sm font-semibold">SAI ACADEMY</h1>
      </div>

      <Button variant="ghost" size="icon" aria-label="Notifications" className="hidden sm:inline-flex">
        <Bell className="h-4 w-4" />
      </Button>

      <Button
        variant="destructive"
        className="min-h-11 shrink-0 gap-2 px-3 font-medium sm:min-h-9"
        onClick={handleLogout}
        disabled={loggingOut}
        aria-label="Log out of SAI ACADEMY"
      >
        {loggingOut ? (
          <LoaderCircle aria-hidden="true" className="size-4 animate-spin" />
        ) : (
          <LogOut aria-hidden="true" className="size-4" />
        )}
        <span className="hidden sm:inline">{loggingOut ? "Signing out…" : "Log out"}</span>
      </Button>
    </header>
  );
}
