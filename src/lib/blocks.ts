import { z } from "zod";

// Typed block registry: every block is a discriminated-union member.
// Add a new block type by adding a schema here and a component in components/blocks.
const base = { id: z.string() };

export const textBlock = z.object({ ...base, type: z.literal("text"), value: z.string().default("") });
export const linkBlock = z.object({ ...base, type: z.literal("link"), url: z.string().url(), label: z.string().optional() });
export const imageBlock = z.object({ ...base, type: z.literal("image"), src: z.string(), alt: z.string().default("") });
export const keywordsBlock = z.object({ ...base, type: z.literal("keywords"), keywords: z.array(z.string()).default([]) });
export const eventBlock = z.object({
  ...base,
  type: z.literal("event"),
  title: z.string(),
  start: z.coerce.date(),
  end: z.coerce.date(),
});
export const scriptureBlock = z.object({
  ...base,
  type: z.literal("scripture"),
  version: z.string().default("KJV"),
  passageId: z.string(),
});
export const quoteBlock = z.object({
  ...base,
  type: z.literal("quote"),
  quote: z.string(),
  author: z.string().default(""),
  work: z.string().default(""),
});
export const locationBlock = z.object({
  ...base,
  type: z.literal("location"),
  label: z.string().default(""),
  lat: z.number().optional(),
  lng: z.number().optional(),
});
export const surveyBlock = z.object({
  ...base,
  type: z.literal("survey"),
  questions: z
    .array(z.object({ id: z.string(), prompt: z.string(), kind: z.enum(["text", "choice"]), options: z.array(z.string()).optional() }))
    .default([]),
});

export const blockSchema = z.discriminatedUnion("type", [
  textBlock, linkBlock, imageBlock, keywordsBlock, eventBlock,
  scriptureBlock, quoteBlock, locationBlock, surveyBlock,
]);

export type Block = z.infer<typeof blockSchema>;
export type BlockType = Block["type"];
export const blocksSchema = z.array(blockSchema);

export const parseBlocks = (json: string): Block[] => {
  const result = blocksSchema.safeParse(JSON.parse(json || "[]"));
  return result.success ? result.data : [];
};
