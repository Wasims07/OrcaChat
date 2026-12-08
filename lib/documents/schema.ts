import { z } from "zod";

export const RunSchema = z.object({
  text: z.string(),
  bold: z.boolean().optional(),
  italic: z.boolean().optional(),
  underline: z.boolean().optional(),
  code: z.boolean().optional(),
  link: z.string().url().optional(),
});

export const BlockSchema = z.discriminatedUnion("type", [
  z.object({ type: z.literal("heading"), level: z.number().int().min(1).max(3), text: z.string() }),
  z.object({ type: z.literal("paragraph"), runs: z.array(RunSchema).min(1) }),
  z.object({ type: z.literal("bullet_list"), items: z.array(z.string()).min(1) }),
  z.object({ type: z.literal("numbered_list"), items: z.array(z.string()).min(1) }),
  z.object({ type: z.literal("code"), language: z.string().optional(), text: z.string() }),
  z.object({ type: z.literal("quote"), text: z.string(), source: z.string().optional() }),
  z.object({ type: z.literal("divider") }),
  z.object({ type: z.literal("page_break") }),
  z.object({ type: z.literal("table"), columns: z.array(z.string()).min(1), rows: z.array(z.array(z.string())), caption: z.string().optional() }),
]);

export const DocumentSpecSchema = z.object({
  format: z.enum(["pdf", "docx"]),
  filename: z.string().min(1).max(60),
  title: z.string().min(1).max(200),
  subtitle: z.string().optional(),
  author: z.string().optional(),
  date: z.string().optional(),
  theme: z.enum(["professional", "modern", "academic", "resume", "letter"]).default("professional"),
  blocks: z.array(BlockSchema).min(1).max(200),
});

export type DocumentSpec = z.infer<typeof DocumentSpecSchema>;
export type Block = z.infer<typeof BlockSchema>;