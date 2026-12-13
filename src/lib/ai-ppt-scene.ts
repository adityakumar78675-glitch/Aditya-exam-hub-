import { correctScientific } from "./sci-symbols";
import type { QuestionLayout } from "./mcq-ppt-model";
import {
  AI_PPT_HEIGHT,
  AI_PPT_WIDTH,
  wrapAiText,
  type AiSlide,
  type AiTextMeasurement,
} from "./ai-ppt-model";
import { defaultCustomization, type SlideCustomization } from "./ai-ppt-customization";

type Box = { x: number; y: number; w: number; h: number };
export type SceneText = Box & {
  kind: "text";
  text: string;
  size: number;
  color: string;
  bold: boolean;
  align: "left" | "center" | "right";
  font: string;
};
export type SceneShape = Box & {
  kind: "shape";
  shape: "rect" | "roundRect" | "ellipse" | "line";
  fill: string;
  stroke: string;
  transparency?: number;
};
export type SceneImage = Box & { kind: "image"; data: string };
export type SlideScene = { background: string; items: (SceneText | SceneShape | SceneImage)[] };

function mix(a: string, b: string, amount: number) {
  return [0, 2, 4]
    .map((offset) =>
      Math.round(
        parseInt(a.slice(offset, offset + 2), 16) * (1 - amount) +
          parseInt(b.slice(offset, offset + 2), 16) * amount,
      )
        .toString(16)
        .padStart(2, "0"),
    )
    .join("");
}
function customizedMcqLayout(
  source: AiSlide,
  settings: SlideCustomization,
  measure: AiTextMeasurement,
): QuestionLayout {
  const options = source.options ?? [];
  if (options.length !== 4 || options.some((option) => !option.trim()))
    throw new Error("Every MCQ needs exactly four non-empty options.");
  for (let reduction = 0; reduction <= 30; reduction++) {
    const questionSize = Math.max(18, settings.questionSize - reduction);
    const bodySize = Math.max(14, settings.bodySize - reduction);
    const questionLines = wrapAiText(source.title, 11.8 * 72, questionSize, true, measure);
    const optionLines = options.map((option) =>
      wrapAiText(option, 10.65 * 72, bodySize, false, measure),
    );
    const questionH = (questionLines.length * questionSize * 1.2) / 72 + 0.2;
    const heights = optionLines.map((lines) =>
      Math.max(0.67, (lines.length * bodySize * 1.2) / 72 + 0.23),
    );
    if (1.04 + questionH + 0.24 + heights.reduce((a, b) => a + b, 0) + 0.39 > 6.7) continue;
    let y = 1.04 + questionH + 0.24;
    return {
      question: {
        text: source.title,
        lines: questionLines,
        x: 0.78,
        y: 1.04,
        w: 11.8,
        h: questionH,
        size: questionSize,
        bold: true,
      },
      options: options.map((text, index) => {
        const h = heights[index] ?? 0.67;
        const block = {
          text,
          lines: optionLines[index] ?? [],
          x: 1.8,
          y,
          w: 10.65,
          h,
          size: bodySize,
          bold: false,
        };
        y += h + 0.13;
        return block;
      }),
    };
  }
  throw new Error("This MCQ is too long to fit legibly. Shorten the question or options.");
}
/** One inch-based scene is consumed by both the browser preview and native editable PPTX shapes. */
export function createSlideScene(
  source: AiSlide,
  slideNumber: number,
  measure: AiTextMeasurement,
  supplied?: SlideCustomization,
): SlideScene {
  const settings = source.customization ?? supplied ?? defaultCustomization();
  const navy = settings.navy.slice(1),
    blue = settings.blue.slice(1),
    red = settings.red.slice(1);
  const dark = settings.background === "Dark Navy";
  const ink = dark ? "FFFFFF" : navy;
  const bodyInk = dark ? "FFFFFF" : "24344D";
  const paper = dark ? mix(navy, "FFFFFF", 0.12) : "FFFFFF";
  const mist = dark ? mix(navy, "FFFFFF", 0.18) : "F5F7FA";
  const scene: SlideScene = {
    background: dark ? navy : settings.background === "Minimal Light Grey" ? mist : "FFFFFF",
    items: [],
  };
  const shape = (
    shape: SceneShape["shape"],
    box: Box,
    fill: string,
    stroke = fill,
    transparency = 0,
  ) => scene.items.push({ kind: "shape", shape, ...box, fill, stroke, transparency });
  const text = (
    raw: string,
    box: Box,
    wanted = settings.bodySize,
    bold = settings.weight === "bold",
    color = bodyInk,
    align = settings.alignment,
  ) => {
    const corrected = correctScientific(raw).trim();
    if (!corrected) return;
    const font = /[\u0900-\u097f]/.test(corrected) ? "Noto Sans Devanagari" : settings.fontFamily;
    let size = wanted;
    let lines: string[] = [];
    for (; size >= 12; size--) {
      lines = wrapAiText(corrected, box.w * 72, size, bold, measure);
      if ((lines.length * size * 1.2) / 72 <= box.h - 0.03) break;
    }
    if (size < 12)
      throw new Error(
        `“${corrected.slice(0, 50)}” is too long to fit. Shorten it or split this slide.`,
      );
    scene.items.push({
      kind: "text",
      ...box,
      text: lines.join("\n"),
      size,
      bold,
      color,
      align,
      font,
    });
  };
  if (settings.background === "Premium Gradient" || settings.background === "Glassmorphism") {
    // Native small color bands reproduce the same gradient in preview and PPTX.
    for (let index = 0; index < 60; index++)
      shape(
        "rect",
        { x: 0, y: (index * AI_PPT_HEIGHT) / 60, w: AI_PPT_WIDTH, h: AI_PPT_HEIGHT / 60 + 0.003 },
        mix("FFFFFF", blue, 0.03 + index / 600),
      );
    if (settings.background === "Glassmorphism")
      shape(
        "roundRect",
        { x: 0.45, y: 0.4, w: 12.4, h: 6.65 },
        "FFFFFF",
        mix(blue, "FFFFFF", 0.8),
        30,
      );
  }
  if (settings.decorations) {
    if (settings.background.includes("Waves")) {
      shape("ellipse", { x: 10.5, y: 6.8, w: 2.8, h: 0.65 }, blue);
      shape("ellipse", { x: 11.4, y: 6.94, w: 1.85, h: 0.48 }, red);
      shape("ellipse", { x: 0.05, y: 0.02, w: 1.9, h: 0.23 }, blue);
    } else if (
      settings.background === "Modern Geometric" ||
      settings.background === "Educational Infographic"
    ) {
      [0, 1, 2].forEach((i) =>
        shape(
          "roundRect",
          { x: 11.8 + i * 0.32, y: 0.22 + i * 0.13, w: 0.3, h: 0.3 },
          i === 1 ? red : blue,
        ),
      );
    } else if (settings.background === "Blue & White" || settings.background === "Red & White") {
      shape(
        "rect",
        { x: 0, y: 0, w: 0.23, h: AI_PPT_HEIGHT },
        settings.background === "Blue & White" ? blue : red,
      );
    }
  }
  const layout = source.layout === "content" ? "educational" : source.layout;
  if (layout === "mcq") {
    const q = customizedMcqLayout(source, settings, measure);
    text(
      `Q.${source.questionNumber ?? slideNumber}`,
      { x: 0.78, y: 0.42, w: 3.2, h: 0.58 },
      settings.headingSize,
      true,
      ink,
    );
    text(
      source.title,
      { x: q.question.x, y: q.question.y + 0.07, w: q.question.w, h: q.question.h - 0.08 },
      q.question.size,
      true,
      ink,
    );
    q.options.forEach((option, index) => {
      shape("roundRect", { x: 0.78, y: option.y, w: 11.8, h: option.h }, paper, blue);
      shape("roundRect", { x: 0.78, y: option.y, w: 0.8, h: option.h }, blue);
      text(
        String.fromCharCode(65 + index),
        { x: 0.99, y: option.y + 0.13, w: 0.35, h: option.h - 0.16 },
        24,
        true,
        "FFFFFF",
        "center",
      );
      text(
        (source.options?.[index] ?? "").replace(
          new RegExp(`^\\s*${String.fromCharCode(65 + index)}[.)]\\s+`),
          "",
        ),
        { x: option.x, y: option.y + 0.07, w: option.w, h: option.h - 0.08 },
        option.size,
        false,
        bodyInk,
      );
    });
    return scene; // Never render other fields, images, notes or answers on MCQs.
  }
  const showTitle =
    (!source.customization && !supplied) || settings.elements.includes("Slide Title");
  const titleBox =
    layout === "cover"
      ? { x: 0.85, y: 1.45, w: 11.55, h: 1.8 }
      : { x: 0.78, y: 0.5, w: 11.7, h: 1.08 };
  if (showTitle)
    text(
      source.title,
      titleBox,
      layout === "cover" ? Math.max(40, settings.headingSize) : settings.headingSize,
      true,
      ink,
    );
  const label = source.slideType ?? "";
  if (label)
    text(
      label.replace(/ Slide$/, "").toUpperCase(),
      { x: 0.8, y: layout === "cover" ? 0.8 : 1.53, w: 10.5, h: 0.3 },
      12,
      true,
      dark ? "FFFFFF" : blue,
    );
  if (source.subtitle && settings.elements.includes("Subtitle"))
    text(
      source.subtitle,
      { x: 0.8, y: layout === "cover" ? 3.4 : 1.88, w: 11.7, h: 0.52 },
      settings.bodySize,
      false,
      bodyInk,
    );
  text(
    String(slideNumber).padStart(2, "0"),
    { x: 12.0, y: 6.91, w: 0.55, h: 0.32 },
    12,
    true,
    dark ? "FFFFFF" : blue,
    "right",
  );
  const blocks = [
    ...(source.blocks ?? []).filter(
      (block) => settings.elements.includes(block.element) && block.element !== "Slide Title",
    ),
    ...source.bullets.map((text) => ({ element: "Key Points" as const, text })),
  ].filter(
    (block) =>
      block.text.trim() &&
      (settings.renderFormulas || !["Formulas", "Mathematical Equations"].includes(block.element)),
  );
  if (
    !showTitle &&
    !blocks.length &&
    !source.subtitle?.trim() &&
    !source.table?.some((row) => row.some((cell) => cell.trim())) &&
    !source.diagram.some((label) => label.trim()) &&
    !source.imageData
  )
    throw new Error(
      "This slide has no visible educational content. Enable a title or add content.",
    );
  const y =
    layout === "cover"
      ? 4.15
      : source.subtitle && settings.elements.includes("Subtitle")
        ? 2.52
        : 2.05;
  const height = 6.58 - y;
  const boxText = (block: (typeof blocks)[number], box: Box, card = false) => {
    if (card) shape("roundRect", box, mist, dark ? mist : mix(blue, "FFFFFF", 0.8));
    const pad = card ? 0.12 : 0.02;
    const isFormula = block.element === "Formulas" || block.element === "Mathematical Equations";
    const showLabel =
      !!source.blocks?.length &&
      card &&
      box.h >= 1.2 &&
      (wrapAiText(
        block.text,
        (box.w - pad * 2) * 72,
        14,
        isFormula || settings.weight === "bold",
        measure,
      ).length *
        14 *
        1.2) /
        72 <=
        box.h - 0.58;
    if (showLabel)
      text(
        block.element,
        { x: box.x + pad, y: box.y + 0.1, w: box.w - pad * 2, h: 0.3 },
        12,
        true,
        dark ? "FFFFFF" : blue,
      );
    text(
      block.text,
      {
        x: box.x + pad,
        y: box.y + (showLabel ? 0.45 : 0.08),
        w: box.w - pad * 2,
        h: box.h - (showLabel ? 0.55 : 0.16),
      },
      isFormula ? settings.formulaSize : settings.bodySize,
      isFormula || settings.weight === "bold",
      bodyInk,
    );
  };
  const list = (entries: typeof blocks, box: Box, cards = false) => {
    const gap = 0.14;
    const available = box.h - gap * Math.max(0, entries.length - 1);
    const weights = entries.map((block) =>
      Math.max(
        0.5,
        (wrapAiText(
          block.text,
          (box.w - 0.3) * 72,
          14,
          ["Formulas", "Mathematical Equations"].includes(block.element) ||
            settings.weight === "bold",
          measure,
        ).length *
          14 *
          1.2) /
          72 +
          0.2,
      ),
    );
    const total = weights.reduce((a, b) => a + b, 0);
    let top = box.y;
    entries.forEach((block, index) => {
      const h =
        total <= available
          ? (weights[index] ?? 0.5) + (available - total) / entries.length
          : (available * (weights[index] ?? 0.5)) / total;
      boxText(block, { x: box.x, y: top, w: box.w, h }, cards);
      top += h + gap;
    });
  };
  const diagram = (box: Box) => {
    const labels = source.diagram.filter(Boolean);
    if (!labels.length) return;
    const h = (box.h - 0.16 * (labels.length - 1)) / labels.length;
    labels.forEach((label, index) => {
      const cy = box.y + index * (h + 0.16);
      if (index) shape("line", { x: box.x + box.w / 2, y: cy - 0.16, w: 0, h: 0.16 }, blue, blue);
      shape("roundRect", { x: box.x, y: cy, w: box.w, h }, paper, index === 0 ? red : blue);
      text(
        `${index + 1}. ${label}`,
        { x: box.x + 0.18, y: cy + 0.12, w: box.w - 0.36, h: h - 0.24 },
        Math.min(settings.bodySize, 22),
        true,
        ink,
        "center",
      );
    });
  };
  const image = (box: Box) => {
    if (source.imageData) scene.items.push({ kind: "image", data: source.imageData, ...box });
  };
  if (source.table?.length) {
    const rows = source.table,
      cols = Math.max(...rows.map((row) => row.length));
    const tableH = blocks.length
      ? height - Math.min(height * 0.6, Math.max(height * 0.35, blocks.length * 0.7)) - 0.2
      : height;
    rows.forEach((row, ri) =>
      row.forEach((cell, ci) => {
        const box = {
          x: 0.8 + (ci * 11.7) / cols,
          y: y + (ri * tableH) / rows.length,
          w: 11.7 / cols,
          h: tableH / rows.length,
        };
        shape("rect", box, ri === 0 ? blue : ri % 2 ? mist : paper, mix(blue, "FFFFFF", 0.7));
        text(
          cell,
          { x: box.x + 0.14, y: box.y + 0.12, w: box.w - 0.28, h: box.h - 0.24 },
          settings.bodySize,
          ri === 0,
          ri === 0 ? "FFFFFF" : bodyInk,
        );
      }),
    );
    if (blocks.length)
      list(blocks, { x: 0.8, y: y + tableH + 0.2, w: 11.7, h: height - tableH - 0.2 });
  } else if (layout === "timeline") {
    const entries = blocks.length
      ? blocks
      : source.diagram.map((text) => ({ element: "Key Points" as const, text }));
    const stepH = (height - 0.14 * Math.max(0, entries.length - 1)) / Math.max(1, entries.length);
    entries.forEach((block, index) => {
      const cy = y + index * (stepH + 0.14);
      if (index) shape("line", { x: 1.12, y: cy - 0.14, w: 0, h: 0.14 }, blue, blue);
      shape("ellipse", { x: 0.8, y: cy + 0.07, w: 0.64, h: 0.64 }, index % 2 ? red : blue);
      text(
        String(index + 1),
        { x: 0.98, y: cy + 0.16, w: 0.29, h: 0.35 },
        18,
        true,
        "FFFFFF",
        "center",
      );
      boxText(block, { x: 1.7, y: cy, w: 10.8, h: stepH }, true);
    });
  } else if (layout === "comparison" || layout === "infographic" || layout === "summary") {
    const columns = layout === "summary" ? 1 : 2;
    for (let col = 0; col < columns; col++)
      list(
        blocks.filter((_, index) => index % columns === col),
        { x: 0.8 + col * 6, y, w: columns === 1 ? 11.7 : 5.7, h: height },
        true,
      );
  } else if (layout === "formula") {
    const formulas = blocks.filter((b) =>
      ["Formulas", "Mathematical Equations"].includes(b.element),
    );
    const others = blocks.filter((b) => !formulas.includes(b));
    const formulaH = !formulas.length
      ? 0
      : !others.length
        ? height
        : ((height - 0.2) * formulas.length) / blocks.length;
    list(formulas, { x: 0.8, y, w: 11.7, h: formulaH }, true);
    if (others.length)
      list(others, {
        x: 0.8,
        y: y + formulaH + (formulas.length ? 0.2 : 0),
        w: 11.7,
        h: height - formulaH - (formulas.length ? 0.2 : 0),
      });
  } else if (layout === "diagram") {
    if (blocks.length >= 3) {
      list(blocks, { x: 0.8, y, w: 6.3, h: height });
      if (source.imageData) image({ x: 7.4, y, w: 5.1, h: height });
      else diagram({ x: 7.4, y, w: 5.1, h: height });
    } else {
      const captionH = blocks.length
        ? Math.min(height * 0.6, Math.max(height * 0.3, blocks.length * 0.7))
        : 0;
      const visualH = blocks.length ? height - captionH - 0.2 : height;
      if (source.imageData) image({ x: 3.1, y, w: 7.1, h: visualH });
      else diagram({ x: 3.1, y, w: 7.1, h: visualH });
      if (blocks.length) list(blocks, { x: 0.8, y: y + visualH + 0.2, w: 11.7, h: captionH });
    }
  } else if (layout === "split" || source.imageData) {
    list(blocks, { x: 0.8, y, w: 5.6, h: height });
    if (source.imageData) image({ x: 7.0, y, w: 5.5, h: height });
    else diagram({ x: 7.0, y, w: 5.5, h: height });
  } else {
    list(
      blocks,
      { x: 0.8, y, w: source.diagram.length ? 5.6 : 11.7, h: height },
      layout === "educational",
    );
    if (source.diagram.length) diagram({ x: 7.0, y, w: 5.5, h: height });
  }
  for (const item of scene.items)
    if (
      item.x < 0 ||
      item.y < 0 ||
      item.x + item.w > AI_PPT_WIDTH + 0.01 ||
      item.y + item.h > AI_PPT_HEIGHT + 0.01
    )
      throw new Error("Slide element exceeds the widescreen bounds.");
  if (!scene.items.some((item) => item.kind === "text"))
    throw new Error("This slide has no visible content. Enable a title or add content.");
  return scene;
}
