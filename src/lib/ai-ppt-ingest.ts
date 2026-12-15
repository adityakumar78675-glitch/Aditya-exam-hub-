import type { SourcePage } from "./ai-ppt-source";

export const MAX_SOURCE_FILE_BYTES = 100 * 1024 * 1024;
export const MAX_SOURCE_PAGES = 400;
export const PPTX_SOURCE_MIME =
  "application/vnd.openxmlformats-officedocument.presentationml.presentation";

export type OcrResult = {
  printedText: string;
  handwrittenText: string;
  markings: string;
  hasTable: boolean;
  hasDiagram: boolean;
  confidence: "high" | "medium" | "low";
  uncertain: string[];
};
export type IngestOptions = {
  /** Read handwriting too, so pages with pictures or pen annotations are scanned visually. */
  includeHandwriting: boolean;
  /** Scan every page visually, for handwriting that was flattened into the page. */
  deepScan: boolean;
  ocr: (input: { image: string; embeddedText: string; page: number }) => Promise<OcrResult>;
  onReadPage: (page: number, total: number) => void;
  onOcrPage: (done: number, total: number, page: number) => void;
  /** Pages finished in an earlier attempt; filled as pages complete so a retry resumes. */
  cache: Map<number, SourcePage>;
};
export type IngestResult = { pages: SourcePage[]; images: Map<number, string> };

export function sourceKind(file: File): "pdf" | "pptx" {
  const name = file.name.toLowerCase();
  if (file.type === "application/pdf" || name.endsWith(".pdf")) return "pdf";
  if (file.type === PPTX_SOURCE_MIME || name.endsWith(".pptx")) return "pptx";
  if (name.endsWith(".ppt"))
    throw new Error(
      "Old .ppt files cannot be read. Open it in PowerPoint, choose Save As → .pptx, and upload that file.",
    );
  throw new Error("Choose a PDF or PowerPoint (.pptx) file.");
}

function checkFile(file: File) {
  if (!file.size) throw new Error("The selected file is empty.");
  if (file.size > MAX_SOURCE_FILE_BYTES) throw new Error("Files must be 100 MB or smaller.");
}

function fromOcr(page: number, embedded: string, result: OcrResult): SourcePage {
  const text = embedded.length >= 60 ? embedded : result.printedText.trim();
  const warnings = result.uncertain.map((note) => note.trim()).filter(Boolean);
  if (/\[unclear\]/i.test(`${result.printedText} ${result.handwrittenText}`) && !warnings.length)
    warnings.push("Some text on this page could not be read with confidence.");
  return {
    page,
    text,
    handwritten: result.handwrittenText.trim(),
    markings: result.markings.trim(),
    method: embedded.length >= 60 ? "text" : "ocr",
    confidence: result.confidence,
    warnings,
    hasTable: result.hasTable,
    hasDiagram: result.hasDiagram,
  };
}

async function ocrWithRetry(
  options: IngestOptions,
  input: { image: string; embeddedText: string; page: number },
) {
  try {
    return await options.ocr(input);
  } catch (first) {
    if (first instanceof Error && /credits|not currently permitted|sign in/i.test(first.message))
      throw first;
    return await options.ocr(input);
  }
}

function canvasToJpeg(canvas: HTMLCanvasElement) {
  let quality = 0.82;
  let data = canvas.toDataURL("image/jpeg", quality);
  while (data.length > 2_600_000 && quality > 0.4) {
    quality -= 0.14;
    data = canvas.toDataURL("image/jpeg", quality);
  }
  return data;
}

export async function readPdfSource(file: File, options: IngestOptions): Promise<IngestResult> {
  checkFile(file);
  const pdfjs = await import("pdfjs-dist");
  const workerUrl = (await import("pdfjs-dist/build/pdf.worker.min.mjs?url")).default;
  pdfjs.GlobalWorkerOptions.workerSrc = workerUrl;
  const document = await pdfjs.getDocument({ data: new Uint8Array(await file.arrayBuffer()) })
    .promise;
  try {
    if (document.numPages > MAX_SOURCE_PAGES)
      throw new Error(
        `This PDF has ${document.numPages} pages. Split it into parts of at most ${MAX_SOURCE_PAGES} pages.`,
      );
    const embedded = new Map<number, string>();
    const visual: number[] = [];
    for (let number = 1; number <= document.numPages; number++) {
      options.onReadPage(number, document.numPages);
      if (options.cache.has(number)) continue;
      const page = await document.getPage(number);
      const content = await page.getTextContent();
      let text = "";
      for (const item of content.items) {
        if (!("str" in item)) continue;
        text += item.str + (item.hasEOL ? "\n" : " ");
      }
      text = text
        .replace(/[ \t]+/g, " ")
        .replace(/ ?\n ?/g, "\n")
        .trim();
      embedded.set(number, text);
      let needsVision = text.length < 60 || options.deepScan;
      if (!needsVision && options.includeHandwriting) {
        const annotations = await page.getAnnotations();
        const inked = annotations.some((a: { subtype?: string }) =>
          ["Ink", "FreeText", "Stamp"].includes(a.subtype ?? ""),
        );
        const operators = await page.getOperatorList();
        needsVision = inked || operators.fnArray.includes(pdfjs.OPS.paintImageXObject);
      }
      if (needsVision) visual.push(number);
      else
        options.cache.set(number, {
          page: number,
          text,
          handwritten: "",
          markings: "",
          method: "text",
          confidence: "high",
          warnings: [],
          hasTable: false,
          hasDiagram: false,
        });
      page.cleanup();
    }
    let done = 0;
    for (const number of visual) {
      options.onOcrPage(done, visual.length, number);
      const page = await document.getPage(number);
      const base = page.getViewport({ scale: 1 });
      const scale = Math.min(2.5, 1700 / Math.max(base.width, base.height));
      const viewport = page.getViewport({ scale });
      const canvas = window.document.createElement("canvas");
      canvas.width = Math.ceil(viewport.width);
      canvas.height = Math.ceil(viewport.height);
      const context = canvas.getContext("2d");
      if (!context) throw new Error("This browser cannot render PDF pages for text recognition.");
      await page.render({ canvas, canvasContext: context, viewport }).promise;
      const image = canvasToJpeg(canvas);
      canvas.width = canvas.height = 0;
      page.cleanup();
      const text = embedded.get(number) ?? "";
      const result = await ocrWithRetry(options, { image, embeddedText: text, page: number });
      options.cache.set(number, fromOcr(number, text, result));
      done++;
      options.onOcrPage(done, visual.length, number);
    }
    const pages: SourcePage[] = [];
    for (let number = 1; number <= document.numPages; number++) {
      const page = options.cache.get(number);
      if (page) pages.push(page);
    }
    return { pages, images: new Map() };
  } finally {
    await (document as unknown as { destroy?: () => Promise<void> }).destroy?.();
  }
}

const tags = (node: Element | Document, name: string) => Array.from(node.getElementsByTagName(name));
function paragraphText(paragraph: Element) {
  let text = "";
  for (const node of Array.from(paragraph.getElementsByTagName("*"))) {
    if (node.tagName === "a:t" || node.tagName === "m:t") text += node.textContent ?? "";
    else if (node.tagName === "a:br") text += " ";
  }
  return text.replace(/\s+/g, " ").trim();
}

async function pictureToJpeg(bytes: Uint8Array, mime: string, maxSide: number) {
  const url = URL.createObjectURL(new Blob([bytes.slice().buffer], { type: mime }));
  try {
    const image = new Image();
    image.src = url;
    await image.decode();
    const scale = Math.min(1, maxSide / Math.max(image.naturalWidth, image.naturalHeight));
    const canvas = window.document.createElement("canvas");
    canvas.width = Math.max(1, Math.round(image.naturalWidth * scale));
    canvas.height = Math.max(1, Math.round(image.naturalHeight * scale));
    const context = canvas.getContext("2d");
    if (!context) throw new Error("Image conversion unavailable.");
    context.fillStyle = "#ffffff";
    context.fillRect(0, 0, canvas.width, canvas.height);
    context.drawImage(image, 0, 0, canvas.width, canvas.height);
    return canvasToJpeg(canvas);
  } finally {
    URL.revokeObjectURL(url);
  }
}

function resolveTarget(base: string, target: string) {
  const parts = base.split("/").slice(0, -1);
  for (const part of target.split("/")) {
    if (part === "..") parts.pop();
    else if (part !== ".") parts.push(part);
  }
  return parts.join("/");
}

/** Reads real slide text, tables, equations and pictures from a .pptx; pen ink is never treated as text. */
export async function readPptxSource(file: File, options: IngestOptions): Promise<IngestResult> {
  checkFile(file);
  const { default: JSZip } = await import("jszip");
  let zip: Awaited<ReturnType<typeof JSZip.loadAsync>>;
  try {
    zip = await JSZip.loadAsync(await file.arrayBuffer());
  } catch {
    throw new Error("This file is not a valid PowerPoint (.pptx) presentation.");
  }
  const parser = new DOMParser();
  const xml = async (path: string) => {
    const entry = zip.file(path);
    return entry ? parser.parseFromString(await entry.async("string"), "application/xml") : null;
  };
  const presentation = await xml("ppt/presentation.xml");
  const rels = await xml("ppt/_rels/presentation.xml.rels");
  if (!presentation || !rels)
    throw new Error("This file is not a valid PowerPoint (.pptx) presentation.");
  const targets = new Map(
    tags(rels, "Relationship").map((rel) => [
      rel.getAttribute("Id") ?? "",
      rel.getAttribute("Target") ?? "",
    ]),
  );
  const slidePaths = tags(presentation, "p:sldId")
    .map((node) => targets.get(node.getAttribute("r:id") ?? "") ?? "")
    .filter(Boolean)
    .map((target) => (target.startsWith("/") ? target.slice(1) : `ppt/${target}`));
  if (!slidePaths.length) throw new Error("This PowerPoint has no slides.");
  if (slidePaths.length > MAX_SOURCE_PAGES)
    throw new Error(`Presentations can have at most ${MAX_SOURCE_PAGES} slides.`);
  const images = new Map<number, string>();
  const pending: { page: number; image: string; text: string }[] = [];
  for (const [index, path] of slidePaths.entries()) {
    const number = index + 1;
    options.onReadPage(number, slidePaths.length);
    if (options.cache.has(number)) continue;
    const slide = await xml(path);
    if (!slide) continue;
    const lines: string[] = [];
    for (const shape of tags(slide, "p:sp")) {
      const kind = shape.getElementsByTagName("p:ph")[0]?.getAttribute("type") ?? "";
      for (const paragraph of tags(shape, "a:p")) {
        const text = paragraphText(paragraph);
        if (!text) continue;
        const level = Number(
          paragraph.getElementsByTagName("a:pPr")[0]?.getAttribute("lvl") ?? "0",
        );
        if (kind === "title" || kind === "ctrTitle") lines.unshift(`# ${text}`);
        else if (kind === "subTitle") lines.push(`## ${text}`);
        else if (kind === "sldNum" || kind === "ftr" || kind === "dt") continue;
        else lines.push(`${"  ".repeat(Math.min(level, 4))}- ${text}`);
      }
    }
    let hasTable = false;
    for (const table of tags(slide, "a:tbl")) {
      hasTable = true;
      lines.push("[Table]");
      for (const row of tags(table, "a:tr"))
        lines.push(
          tags(row, "a:tc")
            .map((cell) => tags(cell, "a:p").map(paragraphText).filter(Boolean).join(" "))
            .join(" | "),
        );
    }
    const text = lines.join("\n").trim();
    const ink =
      tags(slide, "p:contentPart").length +
      tags(slide, "p14:contentPart").length +
      tags(slide, "aink:inkPart").length;
    const slideRels = await xml(path.replace(/slides\/([^/]+)$/, "slides/_rels/$1.rels"));
    const relTargets = new Map(
      (slideRels ? tags(slideRels, "Relationship") : []).map((rel) => [
        rel.getAttribute("Id") ?? "",
        rel.getAttribute("Target") ?? "",
      ]),
    );
    let picture: { bytes: Uint8Array; mime: string } | null = null;
    for (const blip of tags(slide, "a:blip")) {
      const target = relTargets.get(blip.getAttribute("r:embed") ?? "");
      if (!target || !/\.(png|jpe?g)$/i.test(target)) continue;
      const entry = zip.file(resolveTarget(path, target));
      if (!entry) continue;
      const bytes = await entry.async("uint8array");
      if (bytes.length > 12 * 1024 * 1024) continue;
      if (!picture || bytes.length > picture.bytes.length)
        picture = { bytes, mime: /\.png$/i.test(target) ? "image/png" : "image/jpeg" };
    }
    const warnings: string[] = [];
    if (ink && options.includeHandwriting)
      warnings.push(
        `${ink} pen annotation${ink === 1 ? "" : "s"} on this slide are drawings and could not be read as text.`,
      );
    if (text.length < 20 && picture) {
      pending.push({ page: number, image: await pictureToJpeg(picture.bytes, picture.mime, 1700), text });
      continue;
    }
    if (picture && picture.bytes.length > 4000)
      images.set(number, await pictureToJpeg(picture.bytes, picture.mime, 1100));
    options.cache.set(number, {
      page: number,
      text,
      handwritten: "",
      markings: ink ? `${ink} pen annotation(s) drawn on the slide` : "",
      method: "pptx",
      confidence: "high",
      warnings,
      hasTable,
      hasDiagram: !!picture,
    });
  }
  let done = 0;
  for (const item of pending) {
    options.onOcrPage(done, pending.length, item.page);
    const result = await ocrWithRetry(options, {
      image: item.image,
      embeddedText: item.text,
      page: item.page,
    });
    options.cache.set(item.page, fromOcr(item.page, "", result));
    done++;
    options.onOcrPage(done, pending.length, item.page);
  }
  const pages: SourcePage[] = [];
  for (let number = 1; number <= slidePaths.length; number++) {
    const page = options.cache.get(number);
    if (page) pages.push(page);
  }
  return { pages, images };
}
