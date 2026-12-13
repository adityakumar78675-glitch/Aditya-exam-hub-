import { correctScientific } from "./sci-symbols";
import {
  AI_PPT_HEIGHT,
  AI_PPT_WIDTH,
  wrapAiText,
  type AiSlide,
  type AiTextMeasurement,
} from "./ai-ppt-model";
import {
  customizationSchema,
  defaultCustomization,
  type SlideCustomization,
} from "./ai-ppt-customization";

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
/** One inch-based scene is consumed by both the browser preview and native editable PPTX shapes. */
export function createSlideScene(
  source: AiSlide,
  slideNumber: number,
  measure: AiTextMeasurement,
  supplied?: SlideCustomization,
): SlideScene {
  const settings = customizationSchema.parse(
    source.customization ?? supplied ?? defaultCustomization(),
  );
  const navy = settings.navy.slice(1),
    blue = settings.blue.slice(1),
    red = settings.red.slice(1);
  const dark = settings.background === "Dark Navy";
  const ink = dark ? "FFFFFF" : navy;
  const bodyInk = dark ? "FFFFFF" : settings.textColor.slice(1);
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
    chosenFont = settings.fontFamily,
  ) => {
    const corrected = correctScientific(raw).trim();
    if (!corrected) return;
    const font =
      /[\u0900-\u097f]/.test(corrected) &&
      !["Mukta", "Hind", "Noto Sans Devanagari"].includes(chosenFont)
        ? "Noto Sans Devanagari"
        : chosenFont;
    let size = wanted;
    let lines: string[] = [];
    const minimum = Math.min(12, wanted);
    for (; size >= minimum; size--) {
      lines = wrapAiText(corrected, box.w * 72, size, bold, (t, n, b) => measure(t, n, b, font));
      if ((lines.length * size * 1.2) / 72 <= box.h - 0.03) break;
    }
    if (size < minimum)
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
    if (settings.background.includes("Waves") && settings.curvedLines) {
      shape("ellipse", { x: 10.5, y: 6.8, w: 2.8, h: 0.65 }, blue);
      shape("ellipse", { x: 11.4, y: 6.94, w: 1.85, h: 0.48 }, red);
      shape("ellipse", { x: 0.05, y: 0.02, w: 1.9, h: 0.23 }, blue);
    } else if (
      settings.cornerShapes &&
      (settings.background === "Modern Geometric" ||
        settings.background === "Educational Infographic")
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
  if (
    settings.decorations &&
    ["Modern Diagonal Patterns", "Abstract Educational"].includes(settings.background)
  ) {
    for (let i = 0; i < 7; i++) {
      if (settings.background === "Modern Diagonal Patterns")
        shape("line", { x: 9.8 + i * 0.42, y: 0.1, w: 0.8, h: 0.65 }, mix(blue, "FFFFFF", 0.7));
      else
        shape(
          "ellipse",
          { x: 10.2 + (i % 3) * 0.85, y: 0.1 + Math.floor(i / 3) * 0.2, w: 0.5, h: 0.18 },
          mix(i % 2 ? red : blue, "FFFFFF", 0.65),
        );
    }
  }
  if (settings.template === "Notebook Study Style" && settings.decorations) {
    for (let y = 0.6; y < 7; y += 0.34) shape("line", { x: 0.32, y, w: 12.65, h: 0 }, "DBEAFE");
    shape("line", { x: 0.55, y: 0.3, w: 0, h: 6.8 }, red);
  }
  if (settings.backgroundImage) {
    scene.items.push({
      kind: "image",
      data: settings.backgroundImage,
      x: 0,
      y: 0,
      w: AI_PPT_WIDTH,
      h: AI_PPT_HEIGHT,
    });
    // A consistent opaque reading surface keeps uploaded backgrounds from reducing contrast.
    shape(
      "roundRect",
      { x: 0.55, y: 0.32, w: 12.25, h: 6.45 },
      dark ? navy : "FFFFFF",
      dark ? navy : "FFFFFF",
      0,
    );
  }
  if (settings.addedShape !== "none")
    shape(settings.addedShape, { x: 11.8, y: 0.18, w: 0.6, h: 0.22 }, red);
  if (settings.dividers) shape("line", { x: 0.78, y: 6.78, w: 11.8, h: 0 }, dark ? blue : "D7DFEB");
  if (settings.footerVisible && settings.footer)
    text(settings.footer, { x: 0.8, y: 6.88, w: 5.7, h: 0.36 }, 11, false, ink);
  if (settings.watermarkVisible)
    text(
      settings.watermarkText,
      { x: settings.footer ? 5.8 : 0.8, y: 6.88, w: 4.8, h: 0.36 },
      11,
      false,
      ink,
      settings.footer ? "right" : "left",
    );
  if (settings.slideNumberVisible)
    text(
      String(slideNumber).padStart(2, "0"),
      { x: 12, y: 6.88, w: 0.55, h: 0.36 },
      11,
      true,
      ink,
      "right",
    );
  const contextLabel = [settings.subjectLabel, settings.chapterName, settings.sectionTitle]
    .filter(Boolean)
    .join(" · ");
  if (contextLabel)
    text(contextLabel, { x: 3.5, y: 0.35, w: 8.7, h: 0.35 }, 12, true, ink, "right");
  const layout = source.layout === "content" ? "educational" : source.layout;
  const heading = (box: Box, title: string, size: number) => {
    const filled = settings.headingStyle === "banner" || settings.headingStyle === "pill";
    if (filled) shape(settings.headingStyle === "pill" ? "roundRect" : "rect", box, navy);
    if (settings.headingStyle === "underline")
      shape("line", { x: box.x, y: box.y + box.h + 0.04, w: box.w, h: 0 }, red);
    text(
      title,
      {
        x: box.x + (filled ? 0.15 : 0),
        y: box.y + 0.06,
        w: box.w - (filled ? 0.3 : 0),
        h: box.h - 0.12,
      },
      size,
      settings.headingWeight === "bold",
      filled ? "FFFFFF" : ink,
      settings.alignment,
      settings.headingFont,
    );
  };
  if (layout === "mcq") {
    const options = source.options ?? [];
    if (options.length !== 4 || options.some((option) => !option.trim()))
      throw new Error("Every MCQ needs exactly four non-empty options.");
    const kind = settings.mcqLayout;
    const split = kind === "C",
      grid = kind === "D";
    const questionW = split ? 5.2 : 11.5;
    const optionW = split || grid ? 5.65 : 11.5;
    let qs = settings.questionSize,
      os = settings.optionSize,
      qh = 0,
      heights: number[] = [];
    for (let reduction = 0; reduction <= 34; reduction++) {
      qs = Math.max(18, settings.questionSize - reduction);
      os = Math.max(14, settings.optionSize - reduction);
      qh =
        (wrapAiText(
          source.title,
          (questionW - 0.3) * 72,
          qs,
          settings.questionWeight === "bold",
          (t, n, b) => measure(t, n, b, settings.questionFont),
        ).length *
          qs *
          1.35) /
          72 +
        0.5;
      heights = options.map((option) =>
        Math.max(
          0.62,
          (wrapAiText(
            option,
            (optionW - 1.05) * 72,
            os,
            settings.optionWeight === "bold",
            (t, n, b) => measure(t, n, b, settings.optionFont),
          ).length *
            os *
            1.35) /
            72 +
            0.4,
        ),
      );
      const available = split ? 5.25 : 5.25 - qh - 0.23;
      const required = grid
        ? Math.max(heights[0] ?? 0, heights[1] ?? 0) +
          Math.max(heights[2] ?? 0, heights[3] ?? 0) +
          0.16
        : heights.reduce((a, b) => a + b, 0) + 0.36;
      if (required <= available && qh <= (split ? 5.25 : 4)) break;
      if (reduction === 34)
        throw new Error("This MCQ is too long to fit legibly. Shorten the question or options.");
    }
    if (settings.numberBadge)
      heading(
        { x: 0.78, y: 0.42, w: grid ? 2.5 : 2, h: 0.62 },
        `Q.${source.questionNumber ?? slideNumber}`,
        settings.headingSize,
      );
    const questionPanel = kind === "B" || split || settings.template === "Classic Aditya Exam Edge";
    const questionBox = { x: 0.78, y: 1.18, w: questionW, h: split ? Math.max(qh, 4.8) : qh };
    if (questionPanel) shape("roundRect", questionBox, dark ? paper : navy);
    text(
      source.title,
      {
        x: questionBox.x + 0.15,
        y: questionBox.y + 0.12,
        w: questionBox.w - 0.3,
        h: questionBox.h - 0.23,
      },
      qs,
      settings.questionWeight === "bold",
      questionPanel ? "FFFFFF" : ink,
      settings.alignment,
      settings.questionFont,
    );
    let y = split ? 1.18 : 1.18 + qh + 0.23;
    options.forEach((raw, index) => {
      const h = grid
        ? Math.max(heights[index - (index % 2)] ?? 0.62, heights[index - (index % 2) + 1] ?? 0.62)
        : (heights[index] ?? 0.62);
      const x = split ? 6.65 : grid ? 0.78 + (index % 2) * 5.95 : 0.78;
      const filled = settings.optionDesign === "filled";
      const line = settings.optionDesign === "line";
      if (!line) {
        if (settings.optionDesign === "cards")
          shape("roundRect", { x: x + 0.035, y: y + 0.04, w: optionW, h }, dark ? navy : "E2E8F0");
        shape(
          settings.optionDesign === "outline" ? "rect" : "roundRect",
          { x, y, w: optionW, h },
          filled ? (dark ? paper : blue) : paper,
          blue,
        );
        shape("roundRect", { x: x + 0.1, y: y + 0.1, w: 0.58, h: h - 0.2 }, dark ? blue : navy);
      } else if (settings.dividers)
        shape("line", { x, y: y + h, w: optionW, h: 0 }, dark ? blue : "C7D7EE");
      text(
        `${String.fromCharCode(65 + index)}${line ? "." : ""}`,
        { x: x + 0.18, y: y + 0.12, w: 0.42, h: h - 0.22 },
        Math.min(os, 24),
        true,
        line ? ink : dark ? navy : "FFFFFF",
        "center",
        settings.optionFont,
      );
      text(
        raw.replace(new RegExp(`^\\s*${String.fromCharCode(65 + index)}[.)]\\s+`), ""),
        { x: x + 0.84, y: y + 0.12, w: optionW - 1, h: h - 0.22 },
        os,
        settings.optionWeight === "bold",
        filled ? "FFFFFF" : bodyInk,
        settings.alignment,
        settings.optionFont,
      );
      if (!grid || index % 2 === 1) y += h + 0.12;
    });
    return scene; // Only the original question and four options, plus explicit design elements.
  }
  const showTitle =
    (!source.customization && !supplied) || settings.elements.includes("Slide Title");
  const titleBox =
    layout === "cover"
      ? { x: 0.85, y: 1.45, w: 11.55, h: 1.8 }
      : { x: 0.78, y: 0.5, w: 11.7, h: 1.08 };
  if (showTitle)
    heading(
      titleBox,
      source.title,
      layout === "cover" ? Math.max(40, settings.headingSize) : settings.headingSize,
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
    if (card && settings.highlightedContainers)
      shape("roundRect", box, mist, dark ? mist : mix(blue, "FFFFFF", 0.8));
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
