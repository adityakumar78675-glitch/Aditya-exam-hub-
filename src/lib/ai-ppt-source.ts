import { z } from "zod";
import {
  backgroundStyles,
  customizationSchema,
  fontFamilies,
  type SlideCustomization,
} from "./ai-ppt-customization";
import { presentationTemplates, selectPresentationTemplate } from "./ai-ppt-templates";
import type { AiPresentationDocument, AiSlide } from "./ai-ppt-model";

export const annotationModes = ["printed", "printed_handwritten", "all"] as const;
export type AnnotationMode = (typeof annotationModes)[number];
export const annotationLabels: Record<AnnotationMode, string> = {
  printed: "Printed/Digital Text Only (ignore handwritten annotations)",
  printed_handwritten: "Printed Text + Handwritten Notes",
  all: "Extract All Visible Content",
};
export const preservationModes = ["faithful", "smart", "explain", "revision"] as const;
export type PreservationMode = (typeof preservationModes)[number];
export const preservationLabels: Record<PreservationMode, string> = {
  faithful: "Faithful Conversion",
  smart: "Smart Notes",
  explain: "Detailed Explanation",
  revision: "Revision Mode",
};
export const preservationHelp: Record<PreservationMode, string> = {
  faithful:
    "Keeps the source's wording, terminology and order. Long content is split across slides instead of being shortened.",
  smart: "Organized educational notes that keep important facts and definitions, without repetition.",
  explain:
    "Source content slide by slide, each followed by clearly labelled AI explanation slides with examples.",
  revision: "Important points, short definitions, key formulas and exam-focused revision notes.",
};
export const explanationLevels = ["Short", "Medium", "Detailed"] as const;
export type ExplanationLevel = (typeof explanationLevels)[number];

export type SourcePage = {
  page: number;
  text: string;
  handwritten: string;
  markings: string;
  method: "text" | "ocr" | "pptx";
  confidence: "high" | "medium" | "low";
  warnings: string[];
  hasTable: boolean;
  hasDiagram: boolean;
};
export type AssistantMessage = { role: "user" | "assistant"; text: string };
export type SourceData = {
  kind: "pdf" | "pptx" | "none";
  fileName: string;
  path?: string | null;
  pages: SourcePage[];
  annotationMode: AnnotationMode;
  preservation: PreservationMode;
  explanationLevel: ExplanationLevel;
  instructions: string;
  /** Source content the AI reported it could not place on slides. Never treated as verified. */
  omitted: string[];
  chat: AssistantMessage[];
};

export function emptySourceData(patch: Partial<SourceData> = {}): SourceData {
  return {
    kind: "none",
    fileName: "",
    path: null,
    pages: [],
    annotationMode: "printed",
    preservation: "smart",
    explanationLevel: "Medium",
    instructions: "",
    omitted: [],
    chat: [],
    ...patch,
  };
}

/** Tolerant reader for saved JSON so older presentations keep opening. */
export function parseSourceData(input: unknown): SourceData | undefined {
  if (!input || typeof input !== "object" || Array.isArray(input)) return undefined;
  const raw = input as Partial<SourceData>;
  return emptySourceData({
    ...raw,
    kind: raw.kind === "pdf" || raw.kind === "pptx" ? raw.kind : "none",
    pages: Array.isArray(raw.pages) ? raw.pages : [],
    omitted: Array.isArray(raw.omitted) ? raw.omitted : [],
    chat: Array.isArray(raw.chat) ? raw.chat : [],
    annotationMode: annotationModes.includes(raw.annotationMode as AnnotationMode)
      ? (raw.annotationMode as AnnotationMode)
      : "printed",
    preservation: preservationModes.includes(raw.preservation as PreservationMode)
      ? (raw.preservation as PreservationMode)
      : "smart",
    explanationLevel: explanationLevels.includes(raw.explanationLevel as ExplanationLevel)
      ? (raw.explanationLevel as ExplanationLevel)
      : "Medium",
  });
}

/** Printed text always survives; handwriting and markings are added only when the admin asks. */
export function pageTextForMode(page: SourcePage, mode: AnnotationMode): string {
  const parts = [page.text.trim()];
  if (mode !== "printed" && page.handwritten.trim())
    parts.push(`[Handwritten notes]\n${page.handwritten.trim()}`);
  if (mode === "all" && page.markings.trim()) parts.push(`[Markings]\n${page.markings.trim()}`);
  return parts.filter(Boolean).join("\n\n");
}

export type SourceGroup = { pages: number[]; text: string; slideCount: number | null };
const UNIT_CHARS = 1500;
export const MAX_GROUP_SLIDES = 10;

function sourceUnits(pages: SourcePage[], mode: AnnotationMode) {
  const units: { page: number; text: string }[] = [];
  for (const page of pages) {
    const text = pageTextForMode(page, mode);
    if (!text) continue;
    let current = "";
    const flush = () => {
      if (current.trim()) units.push({ page: page.page, text: current.trim() });
      current = "";
    };
    for (const paragraph of text.split(/\n+/)) {
      let rest = paragraph;
      while (rest.length > UNIT_CHARS) {
        flush();
        units.push({ page: page.page, text: rest.slice(0, UNIT_CHARS) });
        rest = rest.slice(UNIT_CHARS);
      }
      if (current.length + rest.length + 1 > UNIT_CHARS) flush();
      current += (current ? "\n" : "") + rest;
    }
    flush();
  }
  return units;
}

/**
 * Splits the source into ordered sections, each generated in its own request.
 * A null total lets the AI use as many slides as each section needs (faithful conversion).
 */
export function planSourceGroups(
  pages: SourcePage[],
  mode: AnnotationMode,
  totalSlides: number | null,
): SourceGroup[] {
  const units = sourceUnits(pages, mode);
  if (!units.length)
    throw new Error("No readable content was extracted from this document with the chosen setting.");
  const totalChars = units.reduce((sum, unit) => sum + unit.text.length, 0);
  let groupCount: number;
  if (totalSlides === null) groupCount = Math.ceil(totalChars / 6000);
  else {
    if (totalSlides > units.length * MAX_GROUP_SLIDES)
      throw new Error(
        `This document has too little content for ${totalSlides} slides without filler. Choose ${units.length * MAX_GROUP_SLIDES} or fewer.`,
      );
    groupCount = Math.max(
      Math.ceil(totalSlides / MAX_GROUP_SLIDES),
      Math.min(totalSlides, Math.ceil(totalChars / 9000)),
    );
  }
  groupCount = Math.max(1, Math.min(groupCount, units.length));
  const groups: { units: typeof units; chars: number }[] = [];
  let index = 0;
  let remainingChars = totalChars;
  for (let g = 0; g < groupCount; g++) {
    const groupsLeft = groupCount - g;
    const target = remainingChars / groupsLeft;
    const group = { units: [] as typeof units, chars: 0 };
    while (index < units.length) {
      const unit = units[index];
      if (!unit) break;
      const mustLeave = groupsLeft - 1;
      if (group.units.length && units.length - index <= mustLeave) break;
      if (group.units.length && groupsLeft > 1 && group.chars + unit.text.length / 2 > target) break;
      group.units.push(unit);
      group.chars += unit.text.length;
      index++;
    }
    remainingChars -= group.chars;
    groups.push(group);
  }
  const counts = groups.map(() => 1);
  if (totalSlides !== null) {
    for (let extra = totalSlides - groups.length; extra > 0; extra--) {
      let best = -1;
      let bestScore = -1;
      groups.forEach((group, i) => {
        const count = counts[i] ?? 1;
        if (count >= MAX_GROUP_SLIDES) return;
        const score = group.chars / count;
        if (score > bestScore) {
          bestScore = score;
          best = i;
        }
      });
      if (best < 0) throw new Error("The requested slide count cannot be distributed.");
      counts[best] = (counts[best] ?? 1) + 1;
    }
  }
  return groups.map((group, i) => {
    let text = "";
    let last = -1;
    for (const unit of group.units) {
      if (unit.page !== last) text += `${text ? "\n\n" : ""}[Page ${unit.page}]\n`;
      else text += "\n";
      text += unit.text;
      last = unit.page;
    }
    return {
      pages: [...new Set(group.units.map((unit) => unit.page))],
      text,
      slideCount: totalSlides === null ? null : (counts[i] ?? 1),
    };
  });
}

export type PresentationReview = {
  totalPages: number;
  extractedPages: number;
  ocrPages: number;
  lowConfidencePages: number[];
  warningCount: number;
  unmappedPages: number[];
  omittedCount: number;
  slideCount: number;
  reviewedCount: number;
  aiSlideCount: number;
  uncertainSlides: number[];
};

export function reviewPresentation(document: AiPresentationDocument): PresentationReview {
  const source = document.source;
  const pages = source?.pages ?? [];
  const mode = source?.annotationMode ?? "printed";
  const mapped = new Set(document.slides.flatMap((slide) => slide.sourcePages ?? []));
  const low = pages.filter((page) => page.confidence === "low").map((page) => page.page);
  const flagged = new Set(
    pages.filter((page) => page.confidence === "low" || page.warnings.length).map((p) => p.page),
  );
  return {
    totalPages: pages.length,
    extractedPages: pages.filter((page) => pageTextForMode(page, mode).length > 0).length,
    ocrPages: pages.filter((page) => page.method === "ocr").length,
    lowConfidencePages: low,
    warningCount: pages.reduce((sum, page) => sum + page.warnings.length, 0),
    unmappedPages:
      source?.preservation === "faithful"
        ? pages
            .filter((page) => pageTextForMode(page, mode).length > 40 && !mapped.has(page.page))
            .map((page) => page.page)
        : [],
    omittedCount: source?.omitted.length ?? 0,
    slideCount: document.slides.length,
    reviewedCount: document.slides.filter((slide) => slide.reviewed).length,
    aiSlideCount: document.slides.filter((slide) => slide.origin === "ai").length,
    uncertainSlides: document.slides
      .map((slide, index) => ((slide.sourcePages ?? []).some((p) => flagged.has(p)) ? index + 1 : 0))
      .filter(Boolean),
  };
}

export const templateNames = presentationTemplates.map((template) => template.name);
const unchanged = "unchanged" as const;
export const assistantDesignSchema = z.object({
  template: z.string(),
  background: z.string(),
  fontFamily: z.string(),
  headingColor: z.string(),
  textColor: z.string(),
  fontScale: z.number(),
  alignment: z.enum(["left", "center", "right", unchanged]),
  watermark: z.enum(["show", "hide", unchanged]),
});
export type AssistantDesign = z.infer<typeof assistantDesignSchema>;
export const assistantPlanSchema = z.object({
  reply: z.string().max(2000),
  scope: z.enum(["current", "selected", "all", "specific", "unclear", "none"]),
  slideNumbers: z.array(z.number().int().positive()).max(1000),
  design: assistantDesignSchema,
  contentInstruction: z.string().max(2000),
  restructure: z.boolean(),
  explanations: z.enum(["none", ...explanationLevels]),
  brief: z.object({
    topic: z.string().max(300),
    subject: z.string().max(100),
    classLevel: z.string().max(100),
    language: z.enum(["English", "Hindi", "Hinglish", unchanged]),
    slideCount: z.number().int().min(0),
    density: z.enum(["Minimal", "Balanced", "Detailed", unchanged]),
    preservation: z.enum([...preservationModes, unchanged]),
    ready: z.boolean(),
  }),
});
export type AssistantPlan = z.infer<typeof assistantPlanSchema>;

const isHex = (value: string) => /^#[0-9a-fA-F]{6}$/.test(value);
const clamp = (value: number, min: number, max: number) =>
  Math.round(Math.min(max, Math.max(min, value)));

export function designHasChanges(design: AssistantDesign) {
  return (
    design.template !== unchanged ||
    design.background !== unchanged ||
    design.fontFamily !== unchanged ||
    isHex(design.headingColor) ||
    isHex(design.textColor) ||
    Math.abs(design.fontScale - 1) > 0.01 ||
    design.alignment !== unchanged ||
    design.watermark !== unchanged
  );
}

/** Applies only recognised visual keys; unknown names from the AI are ignored, never guessed. */
export function applyDesignPatch(
  settings: SlideCustomization,
  design: AssistantDesign,
): SlideCustomization {
  let next = { ...settings };
  if ((templateNames as readonly string[]).includes(design.template))
    next = selectPresentationTemplate(next, design.template);
  if ((backgroundStyles as readonly string[]).includes(design.background))
    next = {
      ...next,
      background: design.background as SlideCustomization["background"],
      backgroundImage: "",
    };
  if ((fontFamilies as readonly string[]).includes(design.fontFamily)) {
    const font = design.fontFamily as SlideCustomization["fontFamily"];
    next = { ...next, fontFamily: font, headingFont: font };
  }
  if (isHex(design.headingColor)) next.navy = design.headingColor;
  if (isHex(design.textColor)) next.textColor = design.textColor;
  if (Number.isFinite(design.fontScale) && Math.abs(design.fontScale - 1) > 0.01) {
    const scale = Math.min(1.6, Math.max(0.6, design.fontScale));
    next.headingSize = clamp(next.headingSize * scale, 18, 64);
    next.bodySize = clamp(next.bodySize * scale, 14, 40);
    next.questionSize = clamp(next.questionSize * scale, 18, 48);
    next.optionSize = clamp(next.optionSize * scale, 14, 40);
    next.formulaSize = clamp(next.formulaSize * scale, 18, 64);
  }
  if (design.alignment !== unchanged) next.alignment = design.alignment;
  if (design.watermark !== unchanged) next.watermarkVisible = design.watermark === "show";
  return customizationSchema.parse(next);
}

export type AssistantScope = "current" | "selected" | "all";

/** Turns an AI-understood scope into concrete slide ids; unclear scopes change nothing. */
export function resolveAssistantTargets(
  plan: Pick<AssistantPlan, "scope" | "slideNumbers">,
  slides: readonly AiSlide[],
  currentId: string,
  selectedIds: readonly string[],
  forced?: AssistantScope,
): { ids: string[]; problem?: string } {
  const scope = forced ?? plan.scope;
  if (scope === "all") return { ids: slides.map((slide) => slide.id) };
  if (scope === "current")
    return slides.some((slide) => slide.id === currentId)
      ? { ids: [currentId] }
      : { ids: [], problem: "Open a slide first." };
  if (scope === "selected") {
    const ids = slides.filter((slide) => selectedIds.includes(slide.id)).map((slide) => slide.id);
    return ids.length
      ? { ids }
      : { ids: [], problem: "Tick the checkboxes of the slides you want to update first." };
  }
  if (scope === "specific") {
    const invalid = plan.slideNumbers.filter((n) => n > slides.length);
    if (invalid.length || !plan.slideNumbers.length)
      return {
        ids: [],
        problem: `This presentation has ${slides.length} slides; slide ${invalid.join(", ") || "number"} does not exist.`,
      };
    return {
      ids: [...new Set(plan.slideNumbers)]
        .sort((a, b) => a - b)
        .map((n) => slides[n - 1]?.id ?? "")
        .filter(Boolean),
    };
  }
  return { ids: [] };
}

/** Design-only update. Slides outside `ids` are returned as the very same objects. */
export function applyAssistantDesign(
  document: AiPresentationDocument,
  ids: readonly string[],
  design: AssistantDesign,
): AiPresentationDocument {
  if (!designHasChanges(design) || !ids.length) return document;
  const base = document.customization ?? customizationSchema.parse({});
  const everySlide = document.slides.every((slide) => ids.includes(slide.id));
  return {
    ...document,
    customization: everySlide ? applyDesignPatch(base, design) : document.customization,
    slides: document.slides.map((slide) =>
      ids.includes(slide.id)
        ? {
            ...slide,
            customization: applyDesignPatch(
              customizationSchema.parse(slide.customization ?? base),
              design,
            ),
          }
        : slide,
    ),
  };
}

/** Replaces exactly one slide by id, keeping its identity, numbering, design and source mapping. */
export function replaceSlideContent(
  document: AiPresentationDocument,
  id: string,
  content: Omit<AiSlide, "id">,
): AiPresentationDocument {
  return {
    ...document,
    slides: document.slides.map((slide) =>
      slide.id === id
        ? {
            ...slide,
            ...content,
            id: slide.id,
            questionNumber: slide.questionNumber,
            customization: {
              ...(slide.customization ?? content.customization ?? customizationSchema.parse({})),
              elements: [
                ...new Set([
                  ...(slide.customization?.elements ?? []),
                  ...(content.customization?.elements ?? []),
                ]),
              ],
            } as SlideCustomization,
            imageData: slide.imageData,
            sourcePages: slide.sourcePages,
            origin: slide.origin,
            reviewed: false,
          }
        : slide,
    ),
  };
}

export const faithfulElements = [
  "Slide Title",
  "Main Explanation",
  "Key Points",
  "Important Definitions",
  "Formulas",
  "Mathematical Equations",
  "Examples",
  "Tables",
  "Important Notes",
] as const;

export const AI_EXPLANATION_LABEL = "AI-added explanation";
