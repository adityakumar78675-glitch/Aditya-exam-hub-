import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";
import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";
import {
  handleAiFailure,
  readStructuredStream,
  slideJsonSchema,
  verifyAdmin,
} from "./ai-ppt-ai.server";
import {
  aiSlideLayouts,
  normalizeGeneratedPresentation,
  normalizeRegeneratedSlide,
} from "./ai-ppt-model";
import {
  backgroundStyles,
  contentElements,
  customizationPrompt,
  customizationSchema,
  fontFamilies,
  slideTypes,
} from "./ai-ppt-customization";
import {
  assistantPlanSchema,
  explanationLevels,
  preservationModes,
  templateNames,
  MAX_GROUP_SLIDES,
} from "./ai-ppt-source";

const languages = ["English", "Hindi", "Hinglish"] as const;
const MODEL = "openai/gpt-6.1-sol" as const;

const ocrInput = z.object({
  image: z.string().startsWith("data:image/jpeg;base64,").max(3_600_000),
  embeddedText: z.string().max(30_000).default(""),
  page: z.number().int().positive(),
});

export const extractSourcePageWithAi = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((input) => ocrInput.parse(input))
  .handler(async ({ data, context }) => {
    await verifyAdmin(context);
    try {
      const raw = await readStructuredStream({
        model: MODEL,
        instructions:
          "You are a meticulous OCR and document layout analyst for educational pages in Hindi and English. You transcribe exactly what is visible and never guess, translate, correct, summarise or complete text.",
        input: [
          {
            role: "user",
            content: [
              {
                type: "input_text",
                text: `Transcribe page ${data.page} of an uploaded document or class presentation.
printedText: the ORIGINAL printed, typeset or digital text, in reading order. Put each heading on its own line starting with "# ". Write tables as one row per line with cells separated by " | ". Write formulas with Unicode symbols, subscripts and superscripts. Printed text that is highlighted, underlined, circled or ticked is STILL printed text: keep it.
handwrittenText: only words, numbers and answers written by hand (pen, pencil, stylus, teacher or student notes, handwritten labels). Empty if none.
markings: one short sentence describing non-text marks (circles, ticks, arrows, underlines, highlights) and which printed words they mark. Empty if none.
hasTable / hasDiagram: whether the printed page contains a table or a diagram, figure or graph.
If any text is unreadable, cut off, or handwriting overlaps printed text so you cannot be certain, do NOT guess: write [unclear] at that spot and add a short description of the region to uncertain.
confidence: "high" only if all printed text was clearly legible; "medium" if a few words were doubtful; "low" if substantial parts were unclear.
${data.embeddedText ? `The file's digital text layer for this page (reliable for printed text; use it to confirm spelling, but it contains no handwriting):\n${data.embeddedText}` : "This page has no digital text layer; rely on the image."}`,
              },
              { type: "input_image", image_url: data.image, detail: "high" },
            ],
          },
        ],
        max_output_tokens: 12_000,
        text: {
          format: {
            type: "json_schema",
            name: "page_transcription",
            strict: true,
            schema: {
              type: "object",
              properties: {
                printedText: { type: "string" },
                handwrittenText: { type: "string" },
                markings: { type: "string" },
                hasTable: { type: "boolean" },
                hasDiagram: { type: "boolean" },
                confidence: { type: "string", enum: ["high", "medium", "low"] },
                uncertain: { type: "array", items: { type: "string" }, maxItems: 12 },
              },
              required: [
                "printedText",
                "handwrittenText",
                "markings",
                "hasTable",
                "hasDiagram",
                "confidence",
                "uncertain",
              ],
              additionalProperties: false,
            },
          },
        },
      });
      return z
        .object({
          printedText: z.string(),
          handwrittenText: z.string(),
          markings: z.string(),
          hasTable: z.boolean(),
          hasDiagram: z.boolean(),
          confidence: z.enum(["high", "medium", "low"]),
          uncertain: z.array(z.string()),
        })
        .parse(raw);
    } catch (error) {
      handleAiFailure(error);
    }
  });

const documentInput = z.object({
  sourceText: z.string().min(1).max(60_000),
  sourcePages: z.array(z.number().int().positive()).min(1).max(400),
  sourceName: z.string().trim().max(240),
  kind: z.enum(["pdf", "pptx"]),
  preservation: z.enum(preservationModes),
  explanationLevel: z.enum(explanationLevels),
  verbatimAllowed: z.boolean(),
  instructions: z.string().trim().max(3000).default(""),
  subject: z.string().trim().max(100).default(""),
  classLevel: z.string().trim().max(100).default(""),
  language: z.enum(languages),
  slideCount: z.number().int().min(1).max(MAX_GROUP_SLIDES).nullable(),
  startSlide: z.number().int().positive(),
  section: z.number().int().positive(),
  totalSections: z.number().int().positive(),
  presentationTitle: z.string().trim().max(200).default(""),
  previousTitles: z.array(z.string().max(240)).max(20).default([]),
  customization: customizationSchema.default({}),
});

const documentSlideSchema = {
  ...slideJsonSchema,
  properties: {
    ...slideJsonSchema.properties,
    sourcePages: { type: "array", items: { type: "integer" }, maxItems: 20 },
    origin: { type: "string", enum: ["source", "ai"] },
  },
  required: [...slideJsonSchema.required, "sourcePages", "origin"],
} as const;

function preservationRule(data: z.infer<typeof documentInput>) {
  const noVerbatim = data.verbatimAllowed
    ? ""
    : " The admin has not confirmed reproduction rights for this book: do NOT reproduce long passages verbatim. Write original study notes and faithful summaries in your own words, quoting only short definitions, formulas and terms.";
  if (data.preservation === "faithful")
    return `FAITHFUL CONVERSION: keep the source's own wording and terminology, in the original order. Do not summarise, do not drop paragraphs, definitions, formulas, examples, table rows or list items, and do not add facts. Split long content across consecutive slides instead of shortening it. Every slide has origin "source".`;
  if (data.preservation === "explain")
    return `DETAILED EXPLANATION (${data.explanationLevel}): for each topic, first give a slide with the source content (origin "source"), then ${data.explanationLevel === "Short" ? "one short" : data.explanationLevel === "Medium" ? "one" : "one or two detailed"} explanation slide(s) with origin "ai" that explain the heading, each important point, difficult terms, formulas and diagrams in simple language for the class level, with a relevant example, while keeping the source's terminology. Never mix AI explanation into an origin "source" slide.${noVerbatim}`;
  if (data.preservation === "revision")
    return `REVISION MODE: exam-focused revision notes: important points, short definitions, key formulas and facts taken from the source only. Every slide has origin "source".${noVerbatim}`;
  return `SMART NOTES: organised educational notes. Keep every important fact, definition, formula and example from the source, keep its terminology, and remove only repetition. Do not add facts. Every slide has origin "source".${noVerbatim}`;
}

export const generateDocumentSlides = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((input) => documentInput.parse(input))
  .handler(async ({ data, context }) => {
    await verifyAdmin(context);
    const count = data.slideCount;
    try {
      const raw = (await readStructuredStream({
        model: MODEL,
        instructions:
          "You convert an uploaded educational document into structured JSON for editable classroom PowerPoint slides. You work only from the supplied source section and never invent content.",
        input: `Source: ${data.sourceName} (${data.kind === "pptx" ? "an existing PowerPoint; each [Page N] is original slide N, '# ' lines are its title and '- ' lines its text" : "a PDF; [Page N] marks page N"}). This is section ${data.section} of ${data.totalSections}; other sections are converted separately, in order.
${preservationRule(data)}
Create ${count === null ? `as many slides as this section needs (1 to ${MAX_GROUP_SLIDES}); do not pad and do not squeeze` : `exactly ${count} slides`} in ${data.language}. If the source is in another language, translate faithfully and keep technical terms recognisable. Subject: ${data.subject || "detect from the source"}. Class/level: ${data.classLevel || "Not specified"}.
Follow the source's headings and order. ${data.section === 1 ? "" : "This is a continuation: do not restart or add a new cover."} Each block of text must stay under 600 characters and each slide under 6 blocks: continue on the next slide rather than overfilling.
sourcePages: the [Page N] numbers each slide's content came from (only from ${JSON.stringify(data.sourcePages)}). For origin "ai" slides use the pages of the content being explained.
Text under [Handwritten notes] is handwriting the admin chose to include: keep it clearly labelled as a note (Important Notes) and never merge it into printed sentences. Text under [Markings] only describes pen marks.
Never guess at text marked [unclear]: leave it out and report it in omitted.
omitted: list, in a few words each, any source content of this section that you could not place on the slides (empty if everything is covered). Be honest: this list is shown to the admin as a missing-content warning.
${data.presentationTitle ? `Presentation title already chosen: ${JSON.stringify(data.presentationTitle)}.` : "Choose a presentation title from the document's own title or main heading."}
Recent slide titles already created: ${JSON.stringify(data.previousTitles)}.
${customizationPrompt(data.customization, data.subject)}
Do not include answer keys for MCQs, speaker notes, hidden content, branding, logos or social handles.
${data.instructions ? `ADMIN INSTRUCTIONS (follow these over default preferences, unless they conflict with the slide count, the JSON schema, source accuracy or the rules above):\n${data.instructions}` : ""}

SOURCE SECTION:
${data.sourceText}`,
        max_output_tokens: 24_000,
        text: {
          format: {
            type: "json_schema",
            name: "document_slides",
            strict: true,
            schema: {
              type: "object",
              properties: {
                title: { type: "string" },
                slides: {
                  type: "array",
                  items: documentSlideSchema,
                  minItems: count ?? 1,
                  maxItems: count ?? MAX_GROUP_SLIDES,
                },
                omitted: { type: "array", items: { type: "string" }, maxItems: 20 },
              },
              required: ["title", "slides", "omitted"],
              additionalProperties: false,
            },
          },
        },
      })) as {
        slides?: { sourcePages?: unknown; origin?: unknown }[];
        omitted?: unknown;
      };
      const rawSlides = Array.isArray(raw.slides) ? raw.slides : [];
      const normalized = normalizeGeneratedPresentation(
        raw,
        count ?? rawSlides.length,
        data.startSlide,
        data.customization,
      );
      return {
        title: normalized.title,
        slides: normalized.slides.map((slide, index) => {
          const extra = rawSlides[index];
          const pages = Array.isArray(extra?.sourcePages)
            ? extra.sourcePages.filter(
                (page): page is number =>
                  typeof page === "number" && data.sourcePages.includes(page),
              )
            : [];
          return {
            ...slide,
            layout: slide.layout === "cover" && data.section > 1 ? ("content" as const) : slide.layout,
            sourcePages: pages,
            origin: extra?.origin === "ai" ? ("ai" as const) : ("source" as const),
          };
        }),
        omitted: Array.isArray(raw.omitted)
          ? raw.omitted.filter((item): item is string => typeof item === "string").slice(0, 20)
          : [],
      };
    } catch (error) {
      handleAiFailure(error);
    }
  });

const slideInput = z.object({
  title: z.string().trim().min(1).max(1200),
  bullets: z.array(z.string().max(900)).max(8),
  layout: z.enum(aiSlideLayouts),
  slideType: z.enum(slideTypes).optional(),
  subtitle: z.string().max(300).optional(),
  blocks: z
    .array(z.object({ element: z.enum(contentElements), text: z.string().max(900) }))
    .max(8)
    .optional(),
  table: z
    .array(z.array(z.string().max(180)).max(4))
    .max(6)
    .optional(),
  diagram: z.array(z.string().max(100)).max(5),
});

const explainInput = z.object({
  presentationTitle: z.string().trim().min(1).max(200),
  subject: z.string().trim().max(100),
  classLevel: z.string().trim().max(100),
  language: z.enum(languages),
  level: z.enum(explanationLevels),
  grounded: z.boolean(),
  customization: customizationSchema.default({}),
  slide: slideInput,
});

export const explainAiPresentationSlide = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((input) => explainInput.parse(input))
  .handler(async ({ data, context }) => {
    await verifyAdmin(context);
    if (data.slide.layout === "mcq")
      throw new Error("Question slides never receive explanations or answers.");
    const settings = customizationSchema.parse({
      ...data.customization,
      automaticTypes: true,
      layout: "auto",
      mcqMode: false,
      elements: [
        ...new Set([
          ...data.customization.elements,
          "Slide Title" as const,
          "Main Explanation" as const,
          "Key Points" as const,
          "Examples" as const,
          "Formulas" as const,
        ]),
      ],
    });
    try {
      const raw = await readStructuredStream({
        model: MODEL,
        instructions:
          "You are a patient teacher. You write one explanation slide as structured JSON for a given classroom slide. Return only data matching the schema.",
        input: `Write ONE explanation slide (${data.level}) in ${data.language} for the slide below from “${data.presentationTitle}”. Subject: ${data.subject || "General"}. Class/level: ${data.classLevel || "Not specified"}.
Explain: the heading; every important point; difficult terms; each formula and what its symbols mean; any diagram or table; and give ${data.level === "Short" ? "one brief" : "a relevant"} example. Use simple language suitable for the class level and keep the slide's own terminology.
Length: ${data.level === "Short" ? "2–3 short blocks" : data.level === "Medium" ? "3–4 blocks" : "4–6 blocks with step-by-step reasoning"}; each block under 500 characters.
${data.grounded ? "The slide comes from an uploaded document: explain what is on the slide without contradicting it. General background knowledge may be used to explain, but do not invent document-specific facts, numbers or quotations." : "Use accurate, well-established facts."}
Title: start with "Explanation:" (or its ${data.language} equivalent) followed by the slide's topic. Use a Concept Explanation Slide with an educational, split or minimal layout. Leave subtitle empty, options empty and imagePrompt empty.
${customizationPrompt(settings, data.subject)}
SLIDE TO EXPLAIN: ${JSON.stringify(data.slide)}`,
        max_output_tokens: 6000,
        text: {
          format: {
            type: "json_schema",
            name: "explanation_slide",
            strict: true,
            schema: slideJsonSchema,
          },
        },
      });
      return normalizeRegeneratedSlide(raw, false, settings);
    } catch (error) {
      handleAiFailure(error);
    }
  });

const assistantInput = z.object({
  context: z.enum(["create", "edit"]),
  messages: z
    .array(z.object({ role: z.enum(["user", "assistant"]), text: z.string().max(3000) }))
    .min(1)
    .max(24),
  presentation: z.object({
    title: z.string().max(200),
    subject: z.string().max(100),
    classLevel: z.string().max(100),
    language: z.string().max(40),
    sourceName: z.string().max(240),
    sourceExcerpt: z.string().max(4000),
    totalSlides: z.number().int().min(0),
    currentSlide: z.number().int().min(0),
    selectedSlides: z.array(z.number().int().positive()).max(1000),
    outline: z
      .array(z.object({ n: z.number().int(), title: z.string().max(140), type: z.string().max(60) }))
      .max(400),
    template: z.string().max(60),
    background: z.string().max(60),
  }),
});

const withUnchanged = (values: readonly string[]) => [...values, "unchanged"];

export const planPresentationChanges = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((input) => assistantInput.parse(input))
  .handler(async ({ data, context }) => {
    await verifyAdmin(context);
    const p = data.presentation;
    try {
      const raw = await readStructuredStream({
        model: MODEL,
        instructions: `You are the "AI Presentation Assistant" inside an admin PowerPoint maker for a coaching institute. The admin writes in English, Hindi or Hinglish. You do not edit slides yourself: you return a structured plan that the app applies, plus a short friendly reply (1–3 sentences, in the admin's language and script) saying exactly what will be changed. Never claim something was done that the plan does not contain.`,
        input: `${
          data.context === "create"
            ? `STAGE: planning a NEW presentation (nothing generated yet). Use scope "none". Collect the brief: topic (or rely on the uploaded source), subject, class level, language, number of slides, text density and content preservation. Put every content/teaching instruction the admin has given so far, consolidated, into contentInstruction. Set brief.ready true as soon as there is a topic or an uploaded source; ask at most one short question when something essential is missing. Uploaded source: ${p.sourceName || "none"}.`
            : `STAGE: editing an existing presentation "${p.title}" (${p.totalSlides} slides, ${p.language}, subject ${p.subject || "n/a"}, class ${p.classLevel || "n/a"}). Source document: ${p.sourceName || "none"}. Current slide: ${p.currentSlide}. Slides ticked by the admin: ${JSON.stringify(p.selectedSlides)}. Current template: ${p.template}; background: ${p.background}.
Slide outline: ${JSON.stringify(p.outline)}
Beginning of the source text (for context only): ${p.sourceExcerpt || "n/a"}
SCOPE RULES: "all" only when the admin clearly says all/every/sabhi/saari/poori/whole presentation. "specific" with slideNumbers when slide numbers are named ("slide 5", "slides 5, 6 and 7", "5 se 7"). "current" for this/is/current slide. "selected" when the admin says selected/chuni hui/ticked slides. If a change is requested but it is not clear which slides it applies to, use "unclear", change nothing, and ask which slides (current, selected or all). Use "none" for questions or chat that change nothing; answer from the outline and source context.
brief: leave strings empty, slideCount 0, enums "unchanged", ready false.`
        }
DESIGN (change only what was asked, otherwise "unchanged", empty string, or 1):
- template: one of ${JSON.stringify(templateNames)}. "old/purana Aditya Exam Edge style/theme" means "Classic Aditya Exam Edge".
- background: one of ${JSON.stringify(backgroundStyles)}. "No dark backgrounds" means: if the current background is Dark Navy choose "Clean White", otherwise unchanged.
- fontFamily: one of ${JSON.stringify(fontFamilies)}.
- headingColor / textColor: a #RRGGBB hex or "". Brand colours: navy #073B8C, blue #1261C0, red #E51B23.
- fontScale: 1 = unchanged; bigger ≈ 1.2, much bigger ≈ 1.4, smaller ≈ 0.85.
- alignment, watermark.
CONTENT: contentInstruction is a clear instruction, in English, for rewriting EACH targeted slide on its own (e.g. "Translate this slide into Hindi", "Explain the concept in more detail with an example", "Present this content as a comparison table", "Make this slide diagram-based with labelled steps"). Leave it empty for design-only requests. restructure is true when the slide type or layout must change (table, comparison, diagram, timeline, more visual).
explanations: "Short", "Medium" or "Detailed" only when the admin asks to add explanation slides for the targeted slides; otherwise "none".
Never add answers or explanations to MCQ question slides.

CONVERSATION:
${data.messages.map((m) => `${m.role === "user" ? "ADMIN" : "ASSISTANT"}: ${m.text}`).join("\n")}`,
        max_output_tokens: 3000,
        text: {
          format: {
            type: "json_schema",
            name: "assistant_plan",
            strict: true,
            schema: {
              type: "object",
              properties: {
                reply: { type: "string" },
                scope: {
                  type: "string",
                  enum: ["current", "selected", "all", "specific", "unclear", "none"],
                },
                slideNumbers: { type: "array", items: { type: "integer" } },
                design: {
                  type: "object",
                  properties: {
                    template: { type: "string", enum: withUnchanged(templateNames) },
                    background: { type: "string", enum: withUnchanged(backgroundStyles) },
                    fontFamily: { type: "string", enum: withUnchanged(fontFamilies) },
                    headingColor: { type: "string" },
                    textColor: { type: "string" },
                    fontScale: { type: "number" },
                    alignment: { type: "string", enum: ["left", "center", "right", "unchanged"] },
                    watermark: { type: "string", enum: ["show", "hide", "unchanged"] },
                  },
                  required: [
                    "template",
                    "background",
                    "fontFamily",
                    "headingColor",
                    "textColor",
                    "fontScale",
                    "alignment",
                    "watermark",
                  ],
                  additionalProperties: false,
                },
                contentInstruction: { type: "string" },
                restructure: { type: "boolean" },
                explanations: { type: "string", enum: ["none", ...explanationLevels] },
                brief: {
                  type: "object",
                  properties: {
                    topic: { type: "string" },
                    subject: { type: "string" },
                    classLevel: { type: "string" },
                    language: { type: "string", enum: withUnchanged(languages) },
                    slideCount: { type: "integer" },
                    density: {
                      type: "string",
                      enum: ["Minimal", "Balanced", "Detailed", "unchanged"],
                    },
                    preservation: { type: "string", enum: withUnchanged(preservationModes) },
                    ready: { type: "boolean" },
                  },
                  required: [
                    "topic",
                    "subject",
                    "classLevel",
                    "language",
                    "slideCount",
                    "density",
                    "preservation",
                    "ready",
                  ],
                  additionalProperties: false,
                },
              },
              required: [
                "reply",
                "scope",
                "slideNumbers",
                "design",
                "contentInstruction",
                "restructure",
                "explanations",
                "brief",
              ],
              additionalProperties: false,
            },
          },
        },
      });
      const plan = assistantPlanSchema.parse(raw);
      return {
        ...plan,
        brief: { ...plan.brief, slideCount: Math.max(0, plan.brief.slideCount) },
      };
    } catch (error) {
      handleAiFailure(error);
    }
  });
