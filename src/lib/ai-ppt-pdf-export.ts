import { createAiScenes } from "./ai-ppt";
import { AI_PPT_HEIGHT, AI_PPT_WIDTH, aiPptFilename, type AiPresentationDocument } from "./ai-ppt-model";

const PX = 132;

function loadImage(data: string) {
  return new Promise<HTMLImageElement>((resolve, reject) => {
    const image = new Image();
    image.onload = () => resolve(image);
    image.onerror = () => reject(new Error("A slide image could not be loaded for the PDF."));
    image.src = data;
  });
}

/** Draws the same fitted scenes as the PowerPoint export, one slide per 16:9 PDF page. */
export async function buildAiPdf(
  document: AiPresentationDocument,
  onProgress?: (done: number, total: number) => void,
) {
  const scenes = await createAiScenes(document);
  const { jsPDF } = await import("jspdf");
  const pdf = new jsPDF({
    orientation: "landscape",
    unit: "in",
    format: [AI_PPT_WIDTH, AI_PPT_HEIGHT],
    compress: true,
  });
  const canvas = window.document.createElement("canvas");
  canvas.width = Math.round(AI_PPT_WIDTH * PX);
  canvas.height = Math.round(AI_PPT_HEIGHT * PX);
  const context = canvas.getContext("2d");
  if (!context) throw new Error("This browser cannot draw slides for the PDF.");
  for (const [index, scene] of scenes.entries()) {
    context.globalAlpha = 1;
    context.fillStyle = `#${scene.background}`;
    context.fillRect(0, 0, canvas.width, canvas.height);
    for (const item of scene.items) {
      const x = item.x * PX,
        y = item.y * PX,
        w = item.w * PX,
        h = item.h * PX;
      if (item.kind === "image") {
        const image = await loadImage(item.data);
        const scale = Math.min(w / image.naturalWidth, h / image.naturalHeight);
        const dw = image.naturalWidth * scale,
          dh = image.naturalHeight * scale;
        context.drawImage(image, x + (w - dw) / 2, y + (h - dh) / 2, dw, dh);
      } else if (item.kind === "shape") {
        context.strokeStyle = `#${item.stroke}`;
        context.fillStyle = `#${item.fill}`;
        context.lineWidth = ((item.shape === "line" ? 2.67 : 1.07) * PX) / 96;
        context.beginPath();
        if (item.shape === "line") {
          context.moveTo(x, y);
          context.lineTo(x + w, y + h);
          context.stroke();
          continue;
        }
        if (item.shape === "ellipse")
          context.ellipse(x + w / 2, y + h / 2, w / 2, h / 2, 0, 0, Math.PI * 2);
        else if (item.shape === "roundRect") context.roundRect(x, y, w, h, (8 * PX) / 96);
        else context.rect(x, y, w, h);
        context.globalAlpha = 1 - (item.transparency ?? 0) / 100;
        context.fill();
        context.globalAlpha = 1;
        context.stroke();
      } else {
        const size = (item.size * PX) / 72;
        context.font = `${item.bold ? "bold " : ""}${size}px "${item.font}", "Noto Sans Devanagari", sans-serif`;
        context.fillStyle = `#${item.color}`;
        context.textBaseline = "alphabetic";
        context.textAlign =
          item.align === "center" ? "center" : item.align === "right" ? "right" : "left";
        const tx = item.align === "center" ? x + w / 2 : item.align === "right" ? x + w : x;
        item.text
          .split("\n")
          .forEach((line, li) => context.fillText(line, tx, y + size * (1 + li * 1.2)));
      }
    }
    if (index) pdf.addPage([AI_PPT_WIDTH, AI_PPT_HEIGHT], "landscape");
    pdf.addImage(canvas.toDataURL("image/jpeg", 0.9), "JPEG", 0, 0, AI_PPT_WIDTH, AI_PPT_HEIGHT);
    onProgress?.(index + 1, scenes.length);
  }
  return pdf.output("blob");
}

export function downloadAiPdf(blob: Blob, title: string) {
  const file = new File([blob], aiPptFilename(title).replace(/\.pptx$/, ".pdf"), {
    type: "application/pdf",
  });
  const url = URL.createObjectURL(file);
  const anchor = window.document.createElement("a");
  anchor.href = url;
  anchor.download = file.name;
  window.document.body.appendChild(anchor);
  anchor.click();
  anchor.remove();
  setTimeout(() => URL.revokeObjectURL(url), 30_000);
}
