import { z } from "zod";

export const MATERIAL_MAX_BYTES = 25 * 1024 * 1024;
export const MATERIAL_ACCEPT = ".pdf,.jpg,.jpeg,.png,.webp,.xls,.xlsx,.txt";
export const MATERIAL_MIME_TYPES = [
  "application/pdf",
  "image/jpeg",
  "image/png",
  "image/webp",
  "application/vnd.ms-excel",
  "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
  "text/plain",
] as const;

const allowedExtensions = new Set(["pdf", "jpg", "jpeg", "png", "webp", "xls", "xlsx", "txt"]);

export function validateMaterialFile(file: File) {
  const extension = file.name.split(".").pop()?.toLowerCase() ?? "";
  if (!allowedExtensions.has(extension) || (file.type && !MATERIAL_MIME_TYPES.includes(file.type as typeof MATERIAL_MIME_TYPES[number]))) {
    return "Choose a PDF, JPEG, PNG, WebP, XLS, XLSX or TXT file.";
  }
  if (file.size > MATERIAL_MAX_BYTES) return "The file must be 25 MB or smaller.";
  if (file.size === 0) return "The selected file is empty.";
  return null;
}

export const materialMetadataSchema = z.object({
  classSubjectId: z.uuid("Select an assigned class subject."),
  batchId: z.string().optional(),
  title: z.string().trim().min(1, "Enter a title.").max(200),
  description: z.string().trim().max(2000).optional(),
  type: z.enum(["note", "assignment", "resource", "recording"]),
});
