import { createServerFn } from "@tanstack/react-start";
import { GatewayError, streamResponse } from "@lovable.dev/ai-gateway";
import { z } from "zod";
import type { SupabaseClient } from "@supabase/supabase-js";
import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";
import type { Database } from "@/integrations/supabase/types";
import { requirePptAdmin } from "./mcq-ppt-model";
import {
  AI_PPT_BATCH_SIZE,
  normalizeGeneratedPresentation,
  normalizeRegeneratedSlide,
} from "./ai-ppt-model";
import { MAX_SOURCE_CHARACTERS } from "./ai-ppt-pdf";

const generationInput = z.object({
  mode: z.enum(["topic", "pdf", "text"]),
  topic: z.string().trim().max(300).default(""),
  subject: z.string().trim().max(100).default(""),
  classLevel: z.string().trim().max(100).default(""),
  language: z.enum(["English", "Hindi"]),
  slideCount: z.number().int().min(1).max(AI_PPT_BATCH_SIZE),
  totalSlides: z.number().int().positive().max(Number.MAX_SAFE_INTEGER),
  startSlide: z.number().int().positive().max(Number.MAX_SAFE_INTEGER),
  presentationTitle: z.string().trim().max(200).default(""),
  previousTitles: z.array(z.string().max(240)).max(20).default([]),
  difficulty: z.enum(["Beginner", "Intermediate", "Advanced"]),
  sourceText: z.string().max(MAX_SOURCE_CHARACTERS).default(""),
  sourceName: z.string().trim().max(240).default(""),
}).refine(
  (data) => data.startSlide <= data.totalSlides && data.slideCount <= data.totalSlides - data.startSlide + 1,
  { message: "The requested slide batch exceeds the presentation count." },
);

const regenerationInput = z.object({
  presentationTitle: z.string().trim().min(1).max(200),
  subject: z.string().trim().max(100),
  classLevel: z.string().trim().max(100),
  language: z.enum(["English", "Hindi"]),
  sourceMode: z.enum(["topic", "pdf", "text"]),
  instruction: z.string().trim().max(500).default(""),
  slide: z.object({
    title: z.string().trim().min(1).max(1200),
    bullets: z.array(z.string().max(900)).max(8),
    layout: z.enum(["cover", "content", "split", "diagram"]),
    diagram: z.array(z.string().max(100)).max(5),
  }),
});

const slideJsonSchema = {
  type: "object",
  properties: {
    title: { type: "string" },
    bullets: { type: "array", items: { type: "string" }, maxItems: 6 },
    layout: { type: "string", enum: ["cover", "content", "split", "diagram"] },
    diagram: { type: "array", items: { type: "string" }, maxItems: 5 },
  },
  required: ["title", "bullets", "layout", "diagram"],
  additionalProperties: false,
} as const;

async function verifyAdmin(context: { userId: string; supabase: SupabaseClient<Database> }) {
  const { data: allowed, error } = await context.supabase.rpc("has_role", {
    _user_id: context.userId,
    _role: "admin",
  });
  if (error) throw new Error(error.message);
  requirePptAdmin(allowed);
}

function buildGenerationPrompt(data: z.infer<typeof generationInput>) {
  const sourceRule =
    data.mode === "topic"
      ? "Create accurate educational content for the requested topic. Check factual and spelling consistency."
      : "Use only facts, terminology, formulas and examples supported by the supplied source. Do not invent facts, citations, numbers or answers. If the source lacks enough material, use fewer points per slide rather than padding.";
  const source =
    data.mode === "topic"
      ? `Topic: ${data.topic}`
      : `Source name: ${data.sourceName || (data.mode === "pdf" ? "Uploaded PDF" : "Pasted notes")}\nSOURCE CONTENT:\n${data.sourceText}`;
  return `${sourceRule}

The complete presentation has exactly ${data.totalSlides} slides. Generate ONLY slides ${data.startSlide}–${data.startSlide + data.slideCount - 1}: exactly ${data.slideCount} slides in ${data.language}. Subject: ${data.subject || "General"}. Class/level: ${data.classLevel || "Not specified"}. Difficulty: ${data.difficulty}.
Plan a logical teaching outline across the FULL ${data.totalSlides} slides and develop the portion belonging to this batch. ${data.startSlide === 1 ? "Slide 1 must be a concise cover with the presentation title and at most two subtitle points." : "This is a continuation: do not add another cover or restart the lesson."} Slides 2 onward must follow the teaching outline. Save final conclusions for the last batch.
${data.presentationTitle ? `Keep this presentation title: ${JSON.stringify(data.presentationTitle)}.` : "Choose an appropriate presentation title."}
Recent slide titles already covered (continue after these without repeating): ${JSON.stringify(data.previousTitles)}.
Every content slide needs a clear title and 2–5 concise bullets (maximum 6 when essential). Include definitions, relevant formulas in Unicode notation, and useful examples only when supported. Avoid overcrowding and repetition.
Use layout "split" for text beside a simple visual, "diagram" for a process/comparison with 2–5 short editable diagram labels, and "content" otherwise. Use an empty diagram array when no diagram is useful. Never use cover after slide 1.
Do not include answer keys, speaker notes, hidden content, branding, logos, social handles, or explanations of your process.

${source}`;
}

async function readStructuredStream(
  payload: Parameters<typeof streamResponse<"openai/gpt-6.1-sol">>[0],
) {
  const stream = await streamResponse(payload);
  let output = "";
  let refusal = "";
  let completed = false;
  for await (const event of stream) {
    if (event.type === "response.output_text.delta") output += event.delta;
    else if (event.type === "response.refusal.delta") refusal += event.delta;
    else if (event.type === "response.completed") completed = true;
  }
  if (refusal)
    throw new Error("The AI declined this request. Change the topic or source and try again.");
  if (!completed || !output.trim())
    throw new Error("The AI returned an incomplete presentation. Please try again.");
  return JSON.parse(output) as unknown;
}

function handleAiFailure(error: unknown): never {
  if (error instanceof GatewayError) {
    console.error("AI PPT Gateway error", {
      code: error.code,
      httpStatus: error.httpStatus,
      outcome: error.outcome,
      ids: error.ids,
    });
    if (error.httpStatus === 402)
      throw new Error("AI credits need attention before generating more presentations.");
    if (error.httpStatus === 429)
      throw new Error("The AI is busy right now. Please wait a moment and try again.");
    if (error.httpStatus === 403)
      throw new Error("AI presentation generation is not currently permitted for this workspace.");
    throw new Error(
      "The AI service could not generate the presentation. Your input is preserved; please try again.",
    );
  }
  throw error;
}

export const generateAiPresentation = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((input) => generationInput.parse(input))
  .handler(async ({ data, context }) => {
    await verifyAdmin(context);
    if (data.mode === "topic" && data.topic.length < 2)
      throw new Error("Enter a presentation topic.");
    if (data.mode !== "topic" && data.sourceText.trim().length < 40)
      throw new Error("Add enough source content to create a presentation.");
    try {
      const raw = await readStructuredStream({
        model: "openai/gpt-6.1-sol",
        instructions:
          "You are an expert instructional designer creating structured JSON for editable classroom PowerPoint slides. Return only data matching the schema.",
        input: buildGenerationPrompt(data),
        max_output_tokens: 20_000,
        text: {
          format: {
            type: "json_schema",
            name: "educational_presentation",
            strict: true,
            schema: {
              type: "object",
              properties: {
                title: { type: "string" },
                slides: {
                  type: "array",
                  items: slideJsonSchema,
                  minItems: data.slideCount,
                  maxItems: data.slideCount,
                },
              },
              required: ["title", "slides"],
              additionalProperties: false,
            },
          },
        },
      });
      return normalizeGeneratedPresentation(raw, data.slideCount, data.startSlide);
    } catch (error) {
      handleAiFailure(error);
    }
  });

export const regenerateAiPresentationSlide = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((input) => regenerationInput.parse(input))
  .handler(async ({ data, context }) => {
    await verifyAdmin(context);
    try {
      const raw = await readStructuredStream({
        model: "openai/gpt-6.1-sol",
        instructions:
          "You redesign one educational PowerPoint slide as structured JSON. Preserve accurate facts and never add answer keys or branding.",
        input: `Regenerate this slide for “${data.presentationTitle}”. Subject: ${data.subject || "General"}. Level: ${data.classLevel || "Not specified"}. Language: ${data.language}. Source mode: ${data.sourceMode}.
${data.sourceMode === "topic" ? "You may improve the explanation with accurate relevant facts." : "Do not introduce facts that are not already supported by the current slide content."}
Admin instruction: ${data.instruction || "Improve clarity and visual organization without changing the meaning."}
Current slide JSON: ${JSON.stringify(data.slide)}
Return one slide with a title, concise bullets, and up to five short diagram labels. ${data.slide.layout === "cover" ? "Keep the cover layout and use at most two subtitle points." : "Use a suitable non-cover content/split/diagram layout."}`,
        max_output_tokens: 2500,
        text: {
          format: {
            type: "json_schema",
            name: "regenerated_slide",
            strict: true,
            schema: slideJsonSchema,
          },
        },
      });
      return normalizeRegeneratedSlide(raw, data.slide.layout === "cover");
    } catch (error) {
      handleAiFailure(error);
    }
  });
