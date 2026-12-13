const MAX_PDF_BYTES = 25 * 1024 * 1024;
const MAX_PDF_PAGES = 80;
export const MAX_SOURCE_CHARACTERS = 120_000;

export async function extractPdfForPresentation(
  file: File,
  onPage?: (page: number, total: number) => void,
): Promise<{ text: string; pages: number }> {
  if (file.type !== "application/pdf" && !file.name.toLowerCase().endsWith(".pdf")) {
    throw new Error("Choose a PDF file.");
  }
  if (!file.size) throw new Error("The selected PDF is empty.");
  if (file.size > MAX_PDF_BYTES) throw new Error("PDF files must be 25 MB or smaller.");

  const pdfjs = await import("pdfjs-dist");
  const workerUrl = (await import("pdfjs-dist/build/pdf.worker.min.mjs?url")).default;
  pdfjs.GlobalWorkerOptions.workerSrc = workerUrl;
  const data = new Uint8Array(await file.arrayBuffer());
  const document = await pdfjs.getDocument({ data }).promise;
  try {
    if (document.numPages > MAX_PDF_PAGES) {
      throw new Error(
        `This PDF has ${document.numPages} pages. Use a PDF with at most ${MAX_PDF_PAGES} pages.`,
      );
    }
    const chunks: string[] = [];
    let length = 0;
    for (let pageNumber = 1; pageNumber <= document.numPages; pageNumber++) {
      onPage?.(pageNumber, document.numPages);
      const page = await document.getPage(pageNumber);
      const content = await page.getTextContent();
      const text = content.items
        .map((item) => ("str" in item ? item.str : ""))
        .join(" ")
        .replace(/[ \t]+/g, " ")
        .trim();
      if (text) {
        const chunk = `\n\n[Page ${pageNumber}]\n${text}`;
        if (length + chunk.length > MAX_SOURCE_CHARACTERS) {
          const remaining = MAX_SOURCE_CHARACTERS - length;
          if (remaining > 100) chunks.push(chunk.slice(0, remaining));
          length = MAX_SOURCE_CHARACTERS;
          break;
        }
        chunks.push(chunk);
        length += chunk.length;
      }
      page.cleanup();
    }
    const text = chunks.join("").trim();
    if (text.length < 40) {
      throw new Error(
        "No readable text was found. Use a text-based PDF rather than a scanned image PDF.",
      );
    }
    return { text, pages: document.numPages };
  } finally {
    await (document as unknown as { destroy?: () => Promise<void> }).destroy?.();
  }
}
