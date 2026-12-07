"use client";

import { useRef, useState, type ChangeEvent } from "react";
import { useRouter } from "next/navigation";
import { Camera, UserRound } from "lucide-react";
import { uploadProfilePicture } from "@/app/(dashboard)/profile-actions";
import { Button } from "@/components/ui/button";

export function ProfilePictureUpload({ name, imageUrl, maxSizeMB = 5 }: { name: string; imageUrl: string; maxSizeMB?: number }) {
  const router = useRouter();
  const inputRef = useRef<HTMLInputElement>(null);
  const savedImageUrl = imageUrl === "—" || imageUrl === "â€”" ? "" : imageUrl;
  const [preview, setPreview] = useState(savedImageUrl);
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
        setPreview(savedImageUrl);
      } else {
        setPreview(result.url);
        router.refresh();
        setMessage("Profile photo saved.");
      }
    } catch {
      setMessage("Photo upload failed. Please try again.");
      setPreview(savedImageUrl);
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
      <Button type="button" variant="outline" onClick={() => inputRef.current?.click()} disabled={busy}>
        <Camera className="size-4" aria-hidden="true" />{busy ? "Uploading…" : "Change photo"}
      </Button>
      <input ref={inputRef} type="file" accept="image/jpeg,image/png,image/webp" className="hidden" onChange={upload} disabled={busy} aria-label="Choose a profile photo" />
      <p className="text-xs text-muted-foreground">JPG, PNG, or WebP · up to {maxSizeMB} MB</p>
      {message && <p role="status" className="text-xs text-muted-foreground">{message}</p>}
    </div>
  </div>;
}
