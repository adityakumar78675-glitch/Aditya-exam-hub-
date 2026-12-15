import { downloadPpt, pptFont, PPTX_MIME } from "./mcq-ppt";
import { layoutQuestion, type PptQuestion, type QuestionLayout } from "./mcq-ppt-model";
import {
  AI_PPT_HEIGHT,
  AI_PPT_WIDTH,
  aiPptFilename,
  measureAiSlide,
  validateAiDocument,
  wrapAiText,
  type AiPresentationDocument,
  type AiSlide,
  type AiSlideMetrics,
  type AiTextMeasurement,
} from "./ai-ppt-model";

export type PreparedAiSlide = { metrics: AiSlideMetrics; mcq?: QuestionLayout };

export async function createAiMeasure(
  fontFamily = "Noto Sans",
  extraFonts: string[] = [],
): Promise<AiTextMeasurement> {
  await Promise.all([
    ...extraFonts.flatMap((font) => [
      document.fonts.load(`24px "${font}"`),
      document.fonts.load(`bold 34px "${font}"`),
    ]),
    document.fonts.load(`24px "${fontFamily}"`),
    document.fonts.load(`bold 34px "${fontFamily}"`),
    document.fonts.load('bold 34px "Noto Sans"'),
    document.fonts.load('24px "Noto Sans Devanagari"'),
  ]);
  const canvas = document.createElement("canvas");
  const context = canvas.getContext("2d");
  if (!context) throw new Error("This browser cannot measure presentation text.");
  return (text, size, bold, chosenFont = fontFamily) => {
    context.font = `${bold ? "bold " : ""}${(size * 96) / 72}px "${/[\u0900-\u097f]/.test(text) && !["Mukta", "Hind", "Noto Sans Devanagari"].includes(chosenFont) ? "Noto Sans Devanagari" : chosenFont}", sans-serif`;
    return ((context.measureText(text).width * 72) / 96) * 1.04;
  };
}

export async function prepareAiSlide(
  slide: AiSlide,
  suppliedMeasure?: AiTextMeasurement,
): Promise<PreparedAiSlide> {
  const measure = suppliedMeasure ?? (await createAiMeasure());
  const metrics = measureAiSlide(slide, measure);
  if (slide.layout !== "mcq") return { metrics };
  const question: PptQuestion = {
    id: slide.id,
    number: slide.questionNumber ?? 0,
    question: slide.title,
    options: slide.options ?? [],
  };
  return { metrics, mcq: layoutQuestion(question, measure) };
}

export async function prepareAiPresentation(document: AiPresentationDocument) {
  validateAiDocument(document);
  const measure = await createAiMeasure();
  const slides: PreparedAiSlide[] = [];
  for (const slide of document.slides) slides.push(await prepareAiSlide(slide, measure));
  return slides;
}

/** The one fitted scene list shared by the PowerPoint and PDF exports. */
export async function createAiScenes(document: AiPresentationDocument) {
  validateAiDocument(document);
  const { createSlideScene } = await import("./ai-ppt-scene");
  const measures = new Map<string, AiTextMeasurement>();
  const extraFonts = document.slides.flatMap((slide) => {
    const s = slide.customization ?? document.customization;
    return s ? [s.headingFont, s.questionFont, s.optionFont] : [];
  });
  for (const slide of document.slides) {
    const font =
      slide.customization?.fontFamily ?? document.customization?.fontFamily ?? "Noto Sans";
    if (!measures.has(font)) measures.set(font, await createAiMeasure(font, extraFonts));
  }
  return document.slides.map((slide, index) => {
    const font =
      slide.customization?.fontFamily ?? document.customization?.fontFamily ?? "Noto Sans";
    const measure = measures.get(font);
    if (!measure) throw new Error("Font measurement unavailable.");
    try {
      return createSlideScene(slide, index + 1, measure, document.customization);
    } catch (error) {
      throw new Error(
        `Slide ${index + 1}: ${error instanceof Error ? error.message : "cannot be laid out."}`,
      );
    }
  });
}

export async function buildAiPpt(document: AiPresentationDocument) {
  const scenes = await createAiScenes(document);
  const { default: PptxGen } = await import("pptxgenjs");
  const ppt = new PptxGen();
  ppt.defineLayout({ name: "AI_PPT_16_9", width: AI_PPT_WIDTH, height: AI_PPT_HEIGHT });
  ppt.layout = "AI_PPT_16_9";
  ppt.author = "Aditya Exam Hub";
  ppt.subject = document.subject;
  ppt.title = document.title;
  ppt.theme = { headFontFace: "Noto Sans", bodyFontFace: "Noto Sans" };
  for (const scene of scenes) {
    const slide = ppt.addSlide();
    slide.background = { color: scene.background };
    for (const item of scene.items) {
      const { x, y, w, h } = item;
      if (item.kind === "text")
        slide.addText(item.text, {
          x,
          y,
          w,
          h,
          fontFace: item.font,
          fontSize: item.size,
          bold: item.bold,
          color: item.color,
          align: item.align,
          margin: 0,
          valign: "top",
          breakLine: false,
          lineSpacingMultiple: 1.2,
          paraSpaceAfter: 0,
          lang: /[\u0900-\u097f]/.test(item.text) ? "hi-IN" : "en-US",
        });
      else if (item.kind === "shape")
        slide.addShape(ppt.ShapeType[item.shape], {
          x,
          y,
          w,
          h,
          rectRadius: 0.08,
          fill: { color: item.fill, transparency: item.transparency ?? 0 },
          line: { color: item.stroke, width: item.shape === "line" ? 2 : 0.8 },
        });
      else slide.addImage({ data: item.data, x, y, w, h, sizing: { type: "contain", w, h } });
    }
  }
  const output = await ppt.write({ outputType: "blob", compression: true });
  if (!(output instanceof Blob) || !output.size)
    throw new Error("PowerPoint generation did not return a complete file.");
  return new Blob([await output.arrayBuffer()], { type: PPTX_MIME });
}

export function downloadAiPresentation(blob: Blob, title: string) {
  downloadPpt(blob, aiPptFilename(title));
}

export function approximateAiMeasure(text: string, size: number, bold = false) {
  return (
    [...text].reduce(
      (width, character) =>
        width + (/^[\u0900-\u097f]$/.test(character) ? 0.72 : /\s/.test(character) ? 0.32 : 0.56),
      0,
    ) *
    size *
    (bold ? 1.05 : 1)
  );
}

export function aiSlideTextLines(slide: AiSlide, point: string, size: number, widthInches: number) {
  return wrapAiText(point, widthInches * 72, size, false, approximateAiMeasure);
}
