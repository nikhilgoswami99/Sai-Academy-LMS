"use client";

import { useState, type ChangeEvent } from "react";
import { useRouter } from "next/navigation";
import { Camera, UserRound } from "lucide-react";
import { uploadProfilePicture } from "@/app/(dashboard)/profile-actions";

export function ProfilePictureUpload({ name, imageUrl, maxSizeMB = 5 }: { name: string; imageUrl: string; maxSizeMB?: number }) {
  const router = useRouter();
  const [preview, setPreview] = useState(imageUrl);
  const [message, setMessage] = useState("");
  const [busy, setBusy] = useState(false);

  async function upload(event: ChangeEvent<HTMLInputElement>) {
    const file = event.target.files?.[0];
    if (!file) return;
    if (!["image/jpeg", "image/png", "image/webp"].includes(file.type) || file.size > maxSizeMB * 1024 * 1024) {
      setMessage(`Choose a JPG, PNG, or WebP image up to ${maxSizeMB} MB.`);
      event.target.value = "";
      return;
    }
    setMessage("");
    setBusy(true);
    setPreview(URL.createObjectURL(file));
    const data = new FormData();
    data.set("picture", file);
    try {
      const result = await uploadProfilePicture(data);
      if (!result.success) {
        setMessage(result.message);
        setPreview(imageUrl);
      } else {
        setPreview(result.url);
        router.refresh();
        setMessage("Profile photo saved.");
      }
    } catch {
      setMessage("Photo upload failed. Please try again.");
      setPreview(imageUrl);
    } finally {
      setBusy(false);
      event.target.value = "";
    }
  }

  return <div className="flex items-center gap-4">
    <div className="flex size-20 shrink-0 items-center justify-center overflow-hidden rounded-full border bg-muted text-muted-foreground">
      {preview ? <img src={preview} alt={`${name} profile`} className="size-full object-cover" /> : <UserRound className="size-9" aria-hidden="true" />}
    </div>
    <div className="space-y-2">
      <label className={`inline-flex cursor-pointer items-center gap-2 rounded-md border px-3 py-2 text-sm font-medium hover:bg-muted ${busy ? "pointer-events-none opacity-60" : ""}`}>
        <Camera className="size-4" aria-hidden="true" />{busy ? "Uploading…" : "Change photo"}
        <input type="file" accept="image/jpeg,image/png,image/webp" className="sr-only" onChange={upload} disabled={busy} />
      </label>
      <p className="text-xs text-muted-foreground">JPG, PNG, or WebP · up to {maxSizeMB} MB</p>
      {message && <p role="status" className="text-xs text-muted-foreground">{message}</p>}
    </div>
  </div>;
}
