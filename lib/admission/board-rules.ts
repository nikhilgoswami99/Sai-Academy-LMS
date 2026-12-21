export type BoardKind = "CBSE" | "ICSE" | "ISC";

export const BOARD_RULES: Record<"primaryAndSecondary" | "seniorSecondary", readonly BoardKind[]> = {
  primaryAndSecondary: ["CBSE", "ICSE"],
  seniorSecondary: ["CBSE", "ISC"],
};

export function classNumberFromLabel(label: string): number | null {
  const numeric = label.match(/\b(?:class|grade)?\s*(1[0-2]|[1-9])\b/i)?.[1];
  if (numeric) return Number(numeric);
  const roman = label.match(/\b(?:class|grade)\s*(XI|XII)\b/i)?.[1]?.toUpperCase();
  if (roman === "XI") return 11;
  if (roman === "XII") return 12;
  return null;
}

export function boardKindFromLabel(label: string): BoardKind | null {
  const normalized = label.toUpperCase();
  if (/\bCBSE\b|CENTRAL BOARD OF SECONDARY EDUCATION/.test(normalized)) return "CBSE";
  if (/\bICSE\b|INDIAN CERTIFICATE OF SECONDARY EDUCATION/.test(normalized)) return "ICSE";
  if (/\bISC\b|INDIAN SCHOOL CERTIFICATE/.test(normalized)) return "ISC";
  return null;
}

export function allowedBoardsForClass(classLabel: string): readonly BoardKind[] {
  const classNumber = classNumberFromLabel(classLabel);
  if (classNumber === null) return [];
  return classNumber <= 10 ? BOARD_RULES.primaryAndSecondary : BOARD_RULES.seniorSecondary;
}

export function isBoardAllowedForClass(classLabel: string, boardLabel: string): boolean {
  const kind = boardKindFromLabel(boardLabel);
  return kind !== null && allowedBoardsForClass(classLabel).includes(kind);
}
