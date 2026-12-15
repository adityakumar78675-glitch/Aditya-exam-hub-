import { useState } from "react";
import { AlertTriangle, ExternalLink, FileSearch } from "lucide-react";
import { toast } from "sonner";
import { supabase } from "@/integrations/supabase/client";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import type { AiPresentationDocument } from "@/lib/ai-ppt-model";
import { annotationLabels, preservationLabels, reviewPresentation } from "@/lib/ai-ppt-source";
import { AiPptSlidePreview } from "./AiPptSlidePreview";

export function ReviewSummary({ value }: { value: AiPresentationDocument }) {
  const review = reviewPresentation(value);
  const hasSource = review.totalPages > 0;
  const stats: [string, string | number][] = [
    ["Total source pages", hasSource ? review.totalPages : "No document"],
    [
      "Extracted text status",
      hasSource ? `${review.extractedPages} of ${review.totalPages} pages have text` : "—",
    ],
    ["Generated slides", review.slideCount],
    ["Reviewed slides", `${review.reviewedCount} of ${review.slideCount}`],
    ["OCR warnings", review.warningCount + review.lowConfidencePages.length],
    ["Missing or uncertain text", review.unmappedPages.length + review.omittedCount],
  ];
  return (
    <div className="space-y-3">
      <dl className="grid grid-cols-2 gap-2 sm:grid-cols-3">
        {stats.map(([label, stat]) => (
          <div key={label} className="rounded-lg border border-border p-3">
            <dt className="text-xs text-muted-foreground">{label}</dt>
            <dd className="mt-1 text-sm font-semibold" data-testid={`review-${label}`}>
              {stat}
            </dd>
          </div>
        ))}
      </dl>
      {review.ocrPages > 0 && (
        <p className="text-xs text-muted-foreground">
          {review.ocrPages} page{review.ocrPages === 1 ? " was" : "s were"} read from images by AI
          text recognition. Recognition is not guaranteed to be exact — compare those pages with
          the original before relying on them.
        </p>
      )}
      {review.aiSlideCount > 0 && (
        <p className="text-xs text-muted-foreground">
          {review.aiSlideCount} slide{review.aiSlideCount === 1 ? " is" : "s are"} AI-added
          explanation and {review.aiSlideCount === 1 ? "is" : "are"} labelled as such on the slide.
        </p>
      )}
    </div>
  );
}

export function AiPptSourceReview({
  value,
  onJump,
}: {
  value: AiPresentationDocument;
  onJump: (slideId: string) => void;
}) {
  const source = value.source;
  const pages = source?.pages ?? [];
  const review = reviewPresentation(value);
  const flagged = pages.filter((page) => page.confidence === "low" || page.warnings.length);
  const [pageNumber, setPageNumber] = useState(flagged[0]?.page ?? pages[0]?.page ?? 1);
  const [onlyFlagged, setOnlyFlagged] = useState(false);
  if (!source || !pages.length)
    return (
      <div className="space-y-3">
        <ReviewSummary value={value} />
        <p className="text-sm text-muted-foreground">
          This presentation was not created from an uploaded document, so there is no source to
          compare.
        </p>
      </div>
    );
  const page = pages.find((item) => item.page === pageNumber) ?? pages[0];
  const listed = onlyFlagged ? flagged : pages;
  const slides = value.slides
    .map((slide, index) => ({ slide, index }))
    .filter(({ slide }) => page && (slide.sourcePages ?? []).includes(page.page));
  const unit = source.kind === "pptx" ? "Slide" : "Page";

  async function openOriginal() {
    if (!source?.path) return;
    const { data, error } = await supabase.storage
      .from("ai-ppt-sources")
      .createSignedUrl(source.path, 300);
    if (error || !data?.signedUrl) {
      toast.error("The original document could not be opened.");
      return;
    }
    window.open(data.signedUrl, "_blank", "noopener");
  }

  return (
    <div className="space-y-4">
      <ReviewSummary value={value} />
      <div className="flex flex-wrap items-center gap-2 text-xs text-muted-foreground">
        <Badge variant="outline">{source.fileName}</Badge>
        <Badge variant="outline">{preservationLabels[source.preservation]}</Badge>
        <Badge variant="outline">{annotationLabels[source.annotationMode]}</Badge>
        {source.path && (
          <Button size="sm" variant="outline" onClick={() => void openOriginal()}>
            <ExternalLink className="size-4" />
            {source.kind === "pdf" ? "Open original document" : "Download original PowerPoint"}
          </Button>
        )}
        <label className="flex items-center gap-2">
          <input
            type="checkbox"
            checked={onlyFlagged}
            onChange={(event) => setOnlyFlagged(event.target.checked)}
          />
          Show only uncertain {unit.toLowerCase()}s ({flagged.length})
        </label>
      </div>
      {(review.unmappedPages.length > 0 || source.omitted.length > 0) && (
        <div
          role="alert"
          className="rounded-xl border border-destructive/30 bg-destructive/5 p-3 text-sm space-y-1"
        >
          <p className="flex items-center gap-2 font-semibold text-destructive">
            <AlertTriangle className="size-4" />
            Possible missing content
          </p>
          {review.unmappedPages.length > 0 && (
            <p>
              No slide is linked to {unit.toLowerCase()}
              {review.unmappedPages.length === 1 ? "" : "s"} {review.unmappedPages.join(", ")}.
            </p>
          )}
          {source.omitted.map((item, index) => (
            <p key={index}>• The AI reported it left out: {item}</p>
          ))}
        </div>
      )}
      <div className="grid gap-4 lg:grid-cols-[150px_minmax(0,1fr)_minmax(0,1fr)]">
        <nav
          aria-label="Source pages"
          className="flex gap-1 overflow-x-auto lg:max-h-96 lg:flex-col lg:overflow-y-auto"
        >
          {listed.map((item) => (
            <button
              key={item.page}
              type="button"
              onClick={() => setPageNumber(item.page)}
              className={`shrink-0 rounded-lg border px-3 py-2 text-left text-xs ${item.page === page?.page ? "border-primary bg-primary/5 font-semibold" : "border-border hover:bg-muted"}`}
            >
              {unit} {item.page}
              {(item.confidence === "low" || item.warnings.length > 0) && (
                <AlertTriangle className="ml-1 inline size-3 text-destructive" />
              )}
            </button>
          ))}
          {!listed.length && <p className="text-xs text-muted-foreground">Nothing flagged.</p>}
        </nav>
        {page && (
          <section aria-label="Extracted source text" className="min-w-0 space-y-2">
            <h4 className="flex flex-wrap items-center gap-2 text-sm font-semibold">
              <FileSearch className="size-4 text-primary" />
              Extracted from {unit.toLowerCase()} {page.page}
              <Badge variant="outline">
                {page.method === "ocr"
                  ? "AI text recognition"
                  : page.method === "pptx"
                    ? "Slide text"
                    : "Digital text"}
              </Badge>
              <Badge variant={page.confidence === "low" ? "destructive" : "outline"}>
                {page.confidence} confidence
              </Badge>
            </h4>
            <pre className="max-h-80 overflow-auto whitespace-pre-wrap rounded-lg border border-border bg-muted/40 p-3 text-xs font-sans">
              {page.text || "No printed text was found here."}
            </pre>
            {page.handwritten && (
              <div className="rounded-lg border border-dashed border-border p-3 text-xs">
                <p className="font-semibold">
                  Handwritten notes (
                  {source.annotationMode === "printed" ? "ignored in slides" : "included as notes"})
                </p>
                <p className="mt-1 whitespace-pre-wrap">{page.handwritten}</p>
              </div>
            )}
            {page.warnings.map((warning, index) => (
              <p key={index} className="flex gap-2 text-xs text-destructive">
                <AlertTriangle className="size-3 shrink-0 mt-0.5" />
                Needs manual review: {warning}
              </p>
            ))}
          </section>
        )}
        <section aria-label="Slides from this page" className="min-w-0 space-y-2">
          <h4 className="text-sm font-semibold">
            Slides built from this {unit.toLowerCase()} ({slides.length})
          </h4>
          <div className="grid max-h-96 grid-cols-2 gap-2 overflow-y-auto">
            {slides.map(({ slide, index }) => (
              <button
                key={slide.id}
                type="button"
                onClick={() => onJump(slide.id)}
                className="rounded-lg border border-border p-1 text-left hover:border-primary"
              >
                <AiPptSlidePreview slide={slide} document={value} slideNumber={index + 1} />
                <span className="text-[10px] font-bold text-primary">
                  SLIDE {index + 1}
                  {slide.origin === "ai" ? " · AI EXPLANATION" : ""}
                </span>
              </button>
            ))}
          </div>
          {!slides.length && (
            <p className="text-xs text-muted-foreground">
              No generated slide is linked to this {unit.toLowerCase()}.
            </p>
          )}
        </section>
      </div>
    </div>
  );
}
