import type PptxGenJS from "pptxgenjs";
import { downloadPpt, makePptBackground, pptFont, PPTX_MIME } from "./mcq-ppt";
import {
  layoutQuestion,
  PPT_COLORS as C,
  type PptQuestion,
  type QuestionLayout,
} from "./mcq-ppt-model";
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
import { correctScientific } from "./sci-symbols";

export type PreparedAiSlide = { metrics: AiSlideMetrics; mcq?: QuestionLayout };

export async function createAiMeasure(): Promise<AiTextMeasurement> {
  await Promise.all([
    document.fonts.load('24px "Noto Sans"'),
    document.fonts.load('bold 34px "Noto Sans"'),
    document.fonts.load('24px "Noto Sans Devanagari"'),
  ]);
  const canvas = document.createElement("canvas");
  const context = canvas.getContext("2d");
  if (!context) throw new Error("This browser cannot measure presentation text.");
  return (text, size, bold) => {
    context.font = `${bold ? "bold " : ""}${(size * 96) / 72}px "${pptFont(text)}", sans-serif`;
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

function addText(slide: PptxGenJS.Slide, text: string, options: PptxGenJS.TextPropsOptions) {
  const corrected = correctScientific(text);
  slide.addText(corrected, {
    fontFace: pptFont(corrected),
    lang: /[\u0900-\u097f]/.test(corrected) ? "hi-IN" : "en-US",
    margin: 0,
    breakLine: false,
    fit: "shrink",
    ...options,
  });
}

function addMcqText(slide: PptxGenJS.Slide, block: QuestionLayout["question"], color: string) {
  slide.addText(block.lines.join("\n"), {
    x: block.x,
    y: block.y + 0.07,
    w: block.w,
    h: block.h - 0.08,
    fontFace: pptFont(block.text),
    fontSize: block.size,
    bold: block.bold,
    color,
    margin: 0,
    valign: "top",
    breakLine: false,
    lineSpacingMultiple: 1.15,
    paraSpaceAfter: 0,
    lang: /[\u0900-\u097f]/.test(block.text) ? "hi-IN" : "en-US",
  });
}

function addDiagram(
  ppt: PptxGenJS,
  slide: PptxGenJS.Slide,
  labels: string[],
  x = 7.35,
  y = 1.85,
  w = 5.05,
  h = 4.55,
) {
  const items = labels.slice(0, 5);
  if (!items.length) {
    slide.addShape(ppt.ShapeType.roundRect, {
      x,
      y,
      w,
      h,
      rectRadius: 0.08,
      fill: { color: C.mist },
      line: { color: C.blue, transparency: 70 },
    });
    addText(slide, "Key idea", {
      x: x + 0.3,
      y: y + h / 2 - 0.3,
      w: w - 0.6,
      h: 0.6,
      fontSize: 24,
      bold: true,
      color: C.blue,
      align: "center",
    });
    return;
  }
  const gap = 0.16;
  const boxHeight = Math.min(0.88, (h - gap * (items.length - 1)) / items.length);
  items.forEach((label, index) => {
    const boxY = y + index * (boxHeight + gap);
    slide.addShape(ppt.ShapeType.roundRect, {
      x,
      y: boxY,
      w,
      h: boxHeight,
      rectRadius: 0.08,
      fill: { color: index % 2 ? C.mist : C.paper },
      line: { color: index === 0 ? C.red : C.blue, width: 1.2 },
      shadow: { type: "outer", color: C.navy, blur: 3, offset: 1, angle: 45, opacity: 0.1 },
    });
    slide.addShape(ppt.ShapeType.ellipse, {
      x: x + 0.18,
      y: boxY + boxHeight / 2 - 0.19,
      w: 0.38,
      h: 0.38,
      fill: { color: index === 0 ? C.red : C.blue },
      line: { color: C.paper, transparency: 100 },
    });
    addText(slide, String(index + 1), {
      x: x + 0.18,
      y: boxY + boxHeight / 2 - 0.19,
      w: 0.38,
      h: 0.38,
      fontSize: 13,
      bold: true,
      color: C.paper,
      align: "center",
      valign: "middle",
    });
    addText(slide, label, {
      x: x + 0.72,
      y: boxY + 0.08,
      w: w - 0.95,
      h: boxHeight - 0.16,
      fontSize: 18,
      bold: true,
      color: C.navy,
      valign: "middle",
    });
  });
}

function addMcqSlide(
  ppt: PptxGenJS,
  slide: PptxGenJS.Slide,
  source: AiSlide,
  layout: QuestionLayout,
) {
  addText(slide, `Q.${source.questionNumber}`, {
    x: 0.78,
    y: 0.42,
    w: 3.2,
    h: 0.58,
    fontSize: 32,
    bold: true,
    color: C.navy,
  });
  addMcqText(slide, layout.question, C.navy);
  layout.options.forEach((option, index) => {
    slide.addShape(ppt.ShapeType.roundRect, {
      x: 0.78,
      y: option.y,
      w: 11.8,
      h: option.h,
      rectRadius: 0.08,
      line: { color: C.blue, width: 1 },
      fill: { color: C.paper, transparency: 10 },
    });
    slide.addShape(ppt.ShapeType.roundRect, {
      x: 0.78,
      y: option.y,
      w: 0.8,
      h: option.h,
      rectRadius: 0.08,
      line: { color: C.blue, transparency: 100 },
      fill: { color: C.blue },
    });
    addText(slide, String.fromCharCode(65 + index), {
      x: 0.78,
      y: option.y,
      w: 0.8,
      h: option.h,
      fontSize: 28,
      bold: true,
      color: C.paper,
      align: "center",
      valign: "middle",
    });
    addMcqText(slide, option, C.ink);
  });
}

export async function buildAiPpt(document: AiPresentationDocument) {
  const prepared = await prepareAiPresentation(document);
  const { default: PptxGen } = await import("pptxgenjs");
  const ppt = new PptxGen();
  ppt.defineLayout({ name: "AI_PPT_16_9", width: AI_PPT_WIDTH, height: AI_PPT_HEIGHT });
  ppt.layout = "AI_PPT_16_9";
  ppt.author = "Aditya Exam Hub";
  ppt.company = "Aditya Exam Hub";
  ppt.subject = document.subject;
  ppt.title = document.title;
  ppt.theme = { headFontFace: "Noto Sans", bodyFontFace: "Noto Sans" };
  const background = makePptBackground();
  ppt.defineSlideMaster({
    title: "ADITYA_AI_PPT",
    background: { color: C.paper },
    objects: [{ image: { data: background, x: 0, y: 0, w: AI_PPT_WIDTH, h: AI_PPT_HEIGHT } }],
  });

  document.slides.forEach((source, index) => {
    const current = prepared[index];
    if (!current) throw new Error(`Slide ${index + 1} layout is missing.`);
    const slide = ppt.addSlide({ masterName: "ADITYA_AI_PPT" });
    if (source.layout === "mcq") {
      if (!current.mcq) throw new Error(`Question slide ${index + 1} layout is missing.`);
      addMcqSlide(ppt, slide, source, current.mcq);
      return;
    }
    const { titleSize, bodySize } = current.metrics;
    if (source.layout === "cover") {
      slide.addShape(ppt.ShapeType.roundRect, {
        x: 0.85,
        y: 1.2,
        w: 1.65,
        h: 0.42,
        rectRadius: 0.06,
        fill: { color: C.red },
        line: { color: C.red, transparency: 100 },
      });
      addText(slide, document.subject || "PRESENTATION", {
        x: 1.02,
        y: 1.25,
        w: 1.32,
        h: 0.3,
        fontSize: 12,
        bold: true,
        color: C.paper,
        align: "center",
        valign: "middle",
      });
      addText(slide, source.title, {
        x: 0.85,
        y: 1.85,
        w: 11.45,
        h: 2.0,
        fontSize: titleSize,
        bold: true,
        color: C.navy,
        valign: "middle",
      });
      const subtitle =
        source.bullets.filter(Boolean).join("  •  ") ||
        [document.classLevel, document.language].filter(Boolean).join("  •  ");
      addText(slide, subtitle, {
        x: 0.88,
        y: 4.35,
        w: 10.9,
        h: 1.15,
        fontSize: Math.min(24, bodySize),
        color: C.ink,
        valign: "top",
      });
      return;
    }

    slide.addShape(ppt.ShapeType.rect, {
      x: 0.72,
      y: 0.61,
      w: 0.08,
      h: 0.66,
      fill: { color: C.red },
      line: { color: C.red, transparency: 100 },
    });
    addText(slide, source.title, {
      x: 0.96,
      y: 0.53,
      w: 10.85,
      h: 0.98,
      fontSize: titleSize,
      bold: true,
      color: C.navy,
      valign: "middle",
    });
    addText(slide, String(index + 1).padStart(2, "0"), {
      x: 12.0,
      y: 0.62,
      w: 0.55,
      h: 0.4,
      fontSize: 14,
      bold: true,
      color: C.blue,
      align: "right",
    });

    const hasVisual =
      source.layout === "split" || source.layout === "diagram" || !!source.imageData;
    const bodyWidth = hasVisual ? 5.85 : 11.45;
    const runs = source.bullets
      .filter((point) => point.trim())
      .map((point, pointIndex, points) => ({
        text: correctScientific(point),
        options: {
          bullet: { indent: 16 },
          breakLine: pointIndex < points.length - 1,
          paraSpaceAfter: 10,
        },
      }));
    if (runs.length) {
      slide.addText(runs, {
        x: 0.83,
        y: 1.78,
        w: bodyWidth,
        h: 4.72,
        fontFace: pptFont(source.bullets.join(" ")),
        fontSize: bodySize,
        color: C.ink,
        margin: 0.04,
        valign: "top",
        breakLine: false,
        fit: "shrink",
        lang: document.language === "Hindi" ? "hi-IN" : "en-US",
        paraSpaceAfter: 10,
      });
    }
    if (source.imageData) {
      slide.addShape(ppt.ShapeType.roundRect, {
        x: 7.12,
        y: 1.72,
        w: 5.35,
        h: 4.78,
        rectRadius: 0.08,
        fill: { color: C.paper },
        line: { color: C.blue, transparency: 65 },
        shadow: { type: "outer", color: C.navy, blur: 4, offset: 2, angle: 45, opacity: 0.12 },
      });
      slide.addImage({
        data: source.imageData,
        x: 7.32,
        y: 1.92,
        w: 4.95,
        h: 4.38,
        sizing: { type: "contain", w: 4.95, h: 4.38 },
      });
    } else if (hasVisual) {
      addDiagram(ppt, slide, source.diagram);
    }
  });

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
