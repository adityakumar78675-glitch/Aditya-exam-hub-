import { z } from "zod";
import { correctScientific } from "./sci-symbols";
import { PPT_HEIGHT, PPT_WIDTH, type PptQuestion } from "./mcq-ppt-model";

export const AI_PPT_WIDTH = PPT_WIDTH;
export const AI_PPT_HEIGHT = PPT_HEIGHT;
// Bound each AI response, not the final presentation, to fit the output budget.
export const AI_PPT_BATCH_SIZE = 10;

export function parseAiSlideCount(value: string): number {
  if (!value.trim()) throw new Error("Please enter the number of slides.");
  if (!/^\d+$/.test(value)) throw new Error("Please enter a positive whole number.");
  const count = Number(value);
  if (count === 0) throw new Error("Please enter a number greater than zero.");
  if (!Number.isSafeInteger(count))
    throw new Error("This number is too large to represent accurately. Enter a smaller whole number.");
  return count;
}

export const aiSlideLayouts = ["cover", "content", "split", "diagram", "mcq"] as const;
export type AiSlideLayout = (typeof aiSlideLayouts)[number];

export type AiSlide = {
  id: string;
  title: string;
  bullets: string[];
  layout: AiSlideLayout;
  diagram: string[];
  imageData?: string;
  questionNumber?: number;
  options?: string[];
};

export type AiPresentationDocument = {
  id?: string;
  title: string;
  subject: string;
  classLevel: string;
  language: "English" | "Hindi";
  sourceMode: "topic" | "pdf" | "text" | "test";
  sourceName?: string;
  slides: AiSlide[];
  status: "draft" | "ready";
  pptxPath?: string | null;
  downloadCount: number;
};

export function createSlideId() {
  return (
    globalThis.crypto?.randomUUID?.() ??
    `slide-${Date.now()}-${Math.random().toString(36).slice(2)}`
  );
}

export function emptyAiSlide(layout: AiSlideLayout = "content"): AiSlide {
  return {
    id: createSlideId(),
    title: "New slide",
    bullets: ["Add the key learning point here."],
    layout,
    diagram: [],
  };
}

const generatedSlideSchema = z.object({
  title: z.string().trim().min(1).max(240),
  bullets: z.array(z.string().trim().min(1).max(700)).max(6),
  layout: z.enum(["cover", "content", "split", "diagram"]),
  diagram: z.array(z.string().trim().min(1).max(100)).max(5),
});

const generatedSchema = z.object({
  title: z.string().trim().min(1).max(200),
  slides: z.array(generatedSlideSchema).min(1),
});

export function normalizeGeneratedPresentation(input: unknown, expectedSlides: number, startSlide = 1) {
  const parsed = generatedSchema.parse(input);
  if (parsed.slides.length !== expectedSlides) {
    throw new Error(
      `AI returned ${parsed.slides.length} slides instead of ${expectedSlides}. Please generate again.`,
    );
  }
  return {
    title: correctScientific(parsed.title),
    slides: parsed.slides.map(
      (slide, index): AiSlide => ({
        id: createSlideId(),
        title: correctScientific(slide.title),
        bullets: slide.bullets.map(correctScientific),
        layout: index === 0 && startSlide === 1 ? "cover" : slide.layout === "cover" ? "content" : slide.layout,
        diagram: slide.diagram.map(correctScientific),
      }),
    ),
  };
}

export type AiGenerationBatch = {
  slideCount: number;
  totalSlides: number;
  startSlide: number;
  presentationTitle: string;
  previousTitles: string[];
};

/** Separate authenticated requests keep large decks out of a single long-running invocation. */
export async function generateAiPresentationBatches(
  totalSlides: number,
  generateBatch: (batch: AiGenerationBatch) => Promise<{ title: string; slides: AiSlide[] }>,
  onProgress: (completed: number, total: number) => void,
) {
  parseAiSlideCount(String(totalSlides));
  const slides: AiSlide[] = [];
  let title = "";
  while (slides.length < totalSlides) {
    const slideCount = Math.min(AI_PPT_BATCH_SIZE, totalSlides - slides.length);
    onProgress(slides.length, totalSlides);
    const result = await generateBatch({
      slideCount,
      totalSlides,
      startSlide: slides.length + 1,
      presentationTitle: title,
      previousTitles: slides.slice(-20).map((slide) => slide.title),
    });
    if (result.slides.length !== slideCount)
      throw new Error(`AI returned ${result.slides.length} slides instead of ${slideCount}. Please generate again.`);
    if (!title) title = result.title;
    slides.push(...result.slides);
    onProgress(slides.length, totalSlides);
  }
  return { title, slides };
}

export function normalizeRegeneratedSlide(input: unknown, allowCover = false): Omit<AiSlide, "id"> {
  const slide = generatedSlideSchema.parse(input);
  if (slide.layout === "cover" && !allowCover)
    throw new Error("A regenerated content slide cannot use the cover layout.");
  return {
    title: correctScientific(slide.title),
    bullets: slide.bullets.map(correctScientific),
    layout: slide.layout,
    diagram: slide.diagram.map(correctScientific),
  };
}

export function questionToAiSlide(question: PptQuestion): AiSlide {
  return {
    id: createSlideId(),
    title: question.question,
    bullets: [],
    layout: "mcq",
    diagram: [],
    questionNumber: question.number,
    options: question.options.map((option) => correctScientific(option)),
  };
}

export function validateAiDocument(document: AiPresentationDocument) {
  if (!document.title.trim()) throw new Error("Presentation title is required.");
  if (!document.slides.length) throw new Error("Add at least one slide.");
  for (const [index, slide] of document.slides.entries()) {
    if (!slide.title.trim()) throw new Error(`Slide ${index + 1} needs a title or question.`);
    if (slide.layout === "mcq") {
      if (
        !slide.questionNumber ||
        slide.options?.length !== 4 ||
        slide.options.some((option) => !option.trim())
      ) {
        throw new Error(
          `Question slide ${index + 1} must retain its original number and four options.`,
        );
      }
    } else if (slide.bullets.length > 8 || slide.bullets.some((point) => point.length > 900)) {
      throw new Error(
        `Slide ${index + 1} is too dense. Use at most 8 points of 900 characters each.`,
      );
    }
    if (slide.title.length > 1200)
      throw new Error(`Slide ${index + 1} title is too long. Shorten it before export.`);
  }
}

export function aiPptFilename(title: string) {
  const clean =
    title
      .normalize("NFKC")
      .replace(/[^\p{L}\p{M}\p{N}]+/gu, "_")
      .replace(/^_+|_+$/g, "")
      .slice(0, 90) || "Presentation";
  return `AdityaExamHub_AI_PPT_${clean}.pptx`;
}

export type AiTextMeasurement = (text: string, size: number, bold: boolean) => number;

export function wrapAiText(
  text: string,
  widthPoints: number,
  size: number,
  bold: boolean,
  measure: AiTextMeasurement,
) {
  const lines: string[] = [];
  for (const paragraph of text.split(/\r?\n/)) {
    let line = "";
    for (const word of paragraph.split(/\s+/).filter(Boolean)) {
      const candidate = line ? `${line} ${word}` : word;
      if (measure(candidate, size, bold) <= widthPoints) {
        line = candidate;
        continue;
      }
      if (line) lines.push(line);
      line = "";
      for (const character of word) {
        if (line && measure(line + character, size, bold) > widthPoints) {
          lines.push(line);
          line = "";
        }
        line += character;
      }
    }
    lines.push(line);
  }
  return lines;
}

export type AiSlideMetrics = {
  titleSize: number;
  bodySize: number;
  titleLines: number;
  bodyLines: number;
  contentBottom: number;
};

/** Shared preview/export guard: chooses readable sizes and rejects content that cannot fit. */
export function measureAiSlide(slide: AiSlide, measure: AiTextMeasurement): AiSlideMetrics {
  if (slide.layout === "mcq")
    return { titleSize: 30, bodySize: 22, titleLines: 1, bodyLines: 4, contentBottom: 6.8 };
  const cover = slide.layout === "cover";
  const split = slide.layout === "split" || !!slide.imageData;
  const titleWidth = (cover ? 11.4 : 11.75) * 72;
  const bodyWidth = (cover ? 10.8 : split ? 5.75 : 11.2) * 72;
  for (const bodySize of [24, 23, 22, 21, 20, 19, 18]) {
    const titleSize = cover ? Math.min(44, bodySize + 18) : Math.min(34, bodySize + 10);
    const titleLines = wrapAiText(slide.title, titleWidth, titleSize, true, measure).length;
    const bodyLines = slide.bullets.reduce(
      (sum, point) => sum + wrapAiText(point, bodyWidth - 24, bodySize, false, measure).length,
      0,
    );
    const titleHeight = (titleLines * titleSize * 1.12) / 72;
    const bodyHeight =
      (bodyLines * bodySize * 1.22) / 72 + Math.max(0, slide.bullets.length - 1) * 0.14;
    const titleY = cover ? 1.75 : 0.58;
    const bodyY = cover ? titleY + titleHeight + 0.48 : 1.72;
    const contentBottom = bodyY + bodyHeight;
    const titleFits = titleHeight <= (cover ? 1.75 : 0.9);
    if (titleFits && contentBottom <= 6.65)
      return { titleSize, bodySize, titleLines, bodyLines, contentBottom };
  }
  throw new Error(
    `“${slide.title.slice(0, 60)}” is too long to fit legibly. Shorten it or divide it into two slides.`,
  );
}
