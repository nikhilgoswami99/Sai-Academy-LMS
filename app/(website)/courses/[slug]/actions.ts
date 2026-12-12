"use server";

import { z } from "zod";

const enrollmentRequestSchema = z.object({
  tokenId: z.number().int().min(1).max(6),
  classGroup: z.string().trim().min(1).max(30),
  subjectCount: z.number().int().min(1).max(6),
  fullName: z.string().trim().min(1).max(200),
  phone: z.string().trim().min(7).max(20).regex(/^\+?[0-9][0-9\s().-]*$/),
  school: z.string().trim().min(1).max(200),
  subjectNames: z.string().trim().min(1).max(500),
  referralSource: z.string().trim().min(1).max(500),
  board: z.string().trim().min(1).max(100),
  academicYear: z.string().trim().min(1).max(30),
  cityCode: z.string().trim().toUpperCase().regex(/^[A-Z]{3}$/),
  learningMode: z.enum(["online", "offline"]),
  consent: z.literal(true),
});

export async function saveEnrollmentRequest(input: unknown) {
  const parsed = enrollmentRequestSchema.safeParse(input);
  if (!parsed.success) {
    return { success: false as const, message: "Please check the student details and try again." };
  }

  const classNumberByRoman: Record<string, number> = {
    III: 3,
    IV: 4,
    V: 5,
    VI: 6,
    VII: 7,
    VIII: 8,
    IX: 9,
    X: 10,
    XI: 11,
    XII: 12,
  };
  const classNumber = classNumberByRoman[parsed.data.classGroup.toUpperCase()];
  if (classNumber !== undefined && classNumber <= 10 && parsed.data.subjectCount < 2) {
    return { success: false as const, message: "Enroll for minimum 2 subjects" };
  }

  const endpoint = process.env.GOOGLE_SHEETS_WEB_APP_URL;
  const secret = process.env.GOOGLE_SHEETS_SHARED_SECRET;
  if (!endpoint || !secret) {
    return { success: false as const, message: "Online enrollment is not connected yet. Please contact the academy to complete enrollment." };
  }

  try {
    const response = await fetch(endpoint, {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({
        ...parsed.data,
        // All six class cards are part of Gift Token 2.
        tokenId: 2,
        paymentStatus: "Pending",
        submittedAt: new Date().toISOString(),
        secret,
      }),
      cache: "no-store",
      signal: AbortSignal.timeout(12_000),
    });
    const result: unknown = await response.json();
    if (!response.ok) {
      return response.status >= 500
        ? { success: false as const, code: "outcome_uncertain" as const, message: "We couldn't confirm whether the enrollment details were saved. Contact the academy before submitting them again." }
        : { success: false as const, message: "The enrollment service rejected the details. Check them and contact the academy if the problem continues." };
    }
    if (!result || typeof result !== "object" || typeof (result as { ok?: unknown }).ok !== "boolean") {
      return { success: false as const, code: "outcome_uncertain" as const, message: "We couldn't confirm whether the enrollment details were saved. Contact the academy before submitting them again." };
    }
    if ((result as { ok: boolean }).ok !== true) {
      return { success: false as const, message: "We couldn't save the enrollment details. Please retry or contact the academy." };
    }
    return { success: true as const };
  } catch {
    return { success: false as const, code: "outcome_uncertain" as const, message: "We couldn't confirm whether the enrollment details were saved. Contact the academy before submitting them again." };
  }
}
