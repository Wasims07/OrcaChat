export type DocumentTheme = "professional" | "modern" | "academic" | "resume" | "letter";

export const THEMES: Record<DocumentTheme, { font: string; baseSize: number; lineHeight: number; accent: string; headingColor: string }> = {
  professional: { font: "Calibri", baseSize: 11, lineHeight: 1.15, accent: "#2563EB", headingColor: "#111827" },
  modern: { font: "Calibri", baseSize: 11, lineHeight: 1.2, accent: "#2563EB", headingColor: "#0F172A" },
  academic: { font: "Times New Roman", baseSize: 11, lineHeight: 1.5, accent: "#1E3A8A", headingColor: "#111827" },
  resume: { font: "Calibri", baseSize: 10, lineHeight: 1.1, accent: "#2563EB", headingColor: "#111827" },
  letter: { font: "Calibri", baseSize: 11, lineHeight: 1.15, accent: "#2563EB", headingColor: "#111827" },
};