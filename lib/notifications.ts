"use client";

import { toast } from "sonner";

type ActionResult = { success: boolean; message?: string };

/** Runs a server action and emits one toast only after its result is known. */
export async function runWithToast<T extends ActionResult>(
  action: () => Promise<T>,
  messages: {
    loading: string;
    success: string | ((result: T) => string);
    failure: string;
  },
): Promise<T | null> {
  const loadingId = toast.loading(messages.loading);
  try {
    const result = await action();
    if (result.success) {
      toast.success(typeof messages.success === "function" ? messages.success(result) : messages.success);
    } else {
      toast.error(result.message || messages.failure);
    }
    return result;
  } catch {
    toast.error(messages.failure);
    return null;
  } finally {
    toast.dismiss(loadingId);
  }
}
