import { createServerFn } from "@tanstack/react-start";
import { GatewayError, streamResponse, generateImageStream } from "@lovable.dev/ai-gateway";
import { z } from "zod";
import type { SupabaseClient } from "@supabase/supabase-js";
import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";
import type { Database } from "@/integrations/supabase/types";
import { requirePptAdmin } from "./mcq-ppt-model";
import {
  AI_PPT_BATCH_SIZE,
  aiSlideLayouts,
  normalizeGeneratedPresentation,
  normalizeRegeneratedSlide,
} from "./ai-ppt-model";
import {
  customizationSchema,
  customizationPrompt,
  slideTypes,
  contentElements,
  validateCustomization,
} from "./ai-ppt-customization";
import { MAX_SOURCE_CHARACTERS } from "./ai-ppt-pdf";

const generationInput = z
  .object({
    mode: z.enum(["topic", "pdf", "text"]),
    topic: z.string().trim().max(300).default(""),
    subject: z.string().trim().max(100).default(""),
    classLevel: z.string().trim().max(100).default(""),
    language: z.enum(["English", "Hindi", "Hinglish"]),
    slideCount: z.number().int().min(1).max(AI_PPT_BATCH_SIZE),
    totalSlides: z.number().int().positive().max(Number.MAX_SAFE_INTEGER),
    startSlide: z.number().int().positive().max(Number.MAX_SAFE_INTEGER),
    presentationTitle: z.string().trim().max(200).default(""),
    previousTitles: z.array(z.string().max(240)).max(20).default([]),
    difficulty: z.enum(["Beginner", "Intermediate", "Advanced"]),
    sourceText: z.string().max(MAX_SOURCE_CHARACTERS).default(""),
    sourceName: z.string().trim().max(240).default(""),
    customization: customizationSchema.default({}),
  })
  .refine(
    (data) =>
      data.startSlide <= data.totalSlides &&
      data.slideCount <= data.totalSlides - data.startSlide + 1,
    { message: "The requested slide batch exceeds the presentation count." },
  );

const regenerationInput = z.object({
  presentationTitle: z.string().trim().min(1).max(200),
  subject: z.string().trim().max(100),
  classLevel: z.string().trim().max(100),
  language: z.enum(["English", "Hindi", "Hinglish"]),
  sourceMode: z.enum(["topic", "pdf", "text"]),
  instruction: z.string().trim().max(500).default(""),
  customization: customizationSchema.default({}),
  slide: z.object({
    title: z.string().trim().min(1).max(1200),
    bullets: z.array(z.string().max(900)).max(8),
    layout: z.enum(aiSlideLayouts),
    slideType: z.enum(slideTypes).optional(),
    blocks: z
      .array(z.object({ element: z.enum(contentElements), text: z.string().max(900) }))
      .max(8)
      .optional(),
    table: z
      .array(z.array(z.string().max(180)).max(4))
      .max(6)
      .optional(),
    options: z.array(z.string().max(700)).max(4).optional(),
    diagram: z.array(z.string().max(100)).max(5),
  }),
});

const slideJsonSchema = {
  type: "object",
  properties: {
    title: { type: "string" },
    bullets: { type: "array", items: { type: "string" }, maxItems: 6 },
    layout: { type: "string", enum: aiSlideLayouts },
    slideType: { type: "string", enum: slideTypes },
    subtitle: { type: "string" },
    blocks: {
      type: "array",
      maxItems: 8,
      items: {
        type: "object",
        properties: {
          element: { type: "string", enum: contentElements },
          text: { type: "string" },
        },
        required: ["element", "text"],
        additionalProperties: false,
      },
    },
    table: {
      type: "array",
      maxItems: 6,
      items: { type: "array", maxItems: 4, items: { type: "string" } },
    },
    options: { type: "array", maxItems: 4, items: { type: "string" } },
    imagePrompt: { type: "string" },
    diagram: { type: "array", items: { type: "string" }, maxItems: 5 },
  },
  required: [
    "title",
    "bullets",
    "layout",
    "diagram",
    "slideType",
    "subtitle",
    "blocks",
    "table",
    "options",
    "imagePrompt",
  ],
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
Plan a logical teaching outline across the FULL ${data.totalSlides} slides and develop the portion belonging to this batch. ${data.startSlide === 1 ? "Start with the most suitable opening for the selected slide types; a cover is not mandatory." : "This is a continuation: do not restart the lesson."} Slides 2 onward must follow the teaching outline. Save final conclusions for the last batch.
${data.presentationTitle ? `Keep this presentation title: ${JSON.stringify(data.presentationTitle)}.` : "Choose an appropriate presentation title."}
Recent slide titles already covered (continue after these without repeating): ${JSON.stringify(data.previousTitles)}.
${customizationPrompt(data.customization, data.subject)}
Respect exactly ${data.totalSlides} slides without filler. If the source is limited, divide supported content into distinct concise concepts; never invent facts.
${data.customization.mcqMode ? `Optional MCQ slides INCLUDED in total count: ${data.customization.questionTitle ? "first slide is a question title cover;" : ""} ${data.customization.chapterIntro ? "opening chapter introduction;" : ""} ${data.customization.thankYou ? "last slide is a thank-you conclusion;" : ""} all other slides must be MCQs.` : ""}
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
    validateCustomization(data.customization);
    if (
      data.customization.mcqMode &&
      data.totalSlides <=
        Number(data.customization.questionTitle) +
          Number(data.customization.chapterIntro) +
          Number(data.customization.thankYou)
    )
      throw new Error("Increase the slide count to leave room for at least one MCQ.");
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
      return normalizeGeneratedPresentation(
        raw,
        data.slideCount,
        data.startSlide,
        data.customization,
      );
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
Keep the selected slide type and layout. Return structured content blocks, empty bullets, supported table cells and concise diagram labels only where useful.
${customizationPrompt(data.customization, data.subject)}
${data.slide.layout === "mcq" ? "Return exactly four options and the question ONLY, no answer/explanation. Empty blocks, diagram and table." : "Preserve the slide type and layout unless the instruction explicitly asks otherwise."}`,
        max_output_tokens: 4000,
        text: {
          format: {
            type: "json_schema",
            name: "regenerated_slide",
            strict: true,
            schema: slideJsonSchema,
          },
        },
      });
      return normalizeRegeneratedSlide(raw, data.slide.layout === "cover", data.customization);
    } catch (error) {
      handleAiFailure(error);
    }
  });

export const generateAiSlideImage = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((input) => z.object({ prompt: z.string().trim().min(5).max(900) }).parse(input))
  .handler(async ({ data, context }) => {
    await verifyAdmin(context);
    try {
      const stream = await generateImageStream({
        model: "openai/gpt-image-2.5-sunburst",
        prompt: `Educational illustration for a classroom slide. Accurate, clean, readable. No branding, logos, social handles or answer keys. ${data.prompt}`,
        size: "1024x1024",
        output_format: "jpeg",
      });
      let encoded = "";
      for await (const event of stream)
        if (event.type === "image_generation.completed") encoded = event.b64_json;
      if (!encoded)
        throw new Error("The AI did not return a complete image. Your slides are preserved.");
      if (encoded.length > 4 * 1024 * 1024)
        throw new Error("The generated image is too large. Upload a smaller image instead.");
      return { imageData: `data:image/jpeg;base64,${encoded}` };
    } catch (error) {
      handleAiFailure(error);
    }
  });
