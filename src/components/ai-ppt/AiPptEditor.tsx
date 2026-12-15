import { useEffect, useRef, useState } from "react";
import { useServerFn } from "@tanstack/react-start";
import {
  ArrowDown,
  ArrowLeft,
  ArrowRight,
  ArrowUp,
  Copy,
  Download,
  Eye,
  FileImage,
  Loader2,
  Plus,
  RefreshCw,
  Save,
  Trash2,
  X,
} from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { Badge } from "@/components/ui/badge";
import { SettingSelect, TypographySettings } from "./AiPptSettings";
import {
  customizationSchema,
  defaultCustomization,
  slideTypes,
  typeLayouts,
  backgroundStyles,
  contentElements,
  layoutNames,
  layoutChoices,
  type SlideCustomization,
  type SlideType,
} from "@/lib/ai-ppt-customization";
import { AiPptThemeStudio } from "./AiPptThemeStudio";
import { applyPresentationDesign } from "@/lib/ai-ppt-templates";
import { AiPptSlidePreview } from "./AiPptSlidePreview";
import {
  emptyAiSlide,
  type AiPresentationDocument,
  type AiSlide,
  type AiSlideLayout,
} from "@/lib/ai-ppt-model";
import { regenerateAiPresentationSlide, generateAiSlideImage } from "@/lib/ai-ppt.functions";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { AiPptAssistant } from "./AiPptAssistant";
import { AiPptSourceReview, ReviewSummary } from "./AiPptSourceReview";
import { reviewPresentation } from "@/lib/ai-ppt-source";

type Props = {
  value: AiPresentationDocument;
  onChange: (value: AiPresentationDocument) => void;
  onBack: () => void;
  onSave: () => Promise<void>;
  onDownload: () => Promise<void>;
  onDownloadPdf: () => Promise<void>;
  saveStatus: string;
  saving: boolean;
  downloading: boolean;
};

export function AiPptEditor({
  value,
  onChange,
  onBack,
  onSave,
  onDownload,
  onDownloadPdf,
  saveStatus,
  saving,
  downloading,
}: Props) {
  const [selectedId, setSelectedId] = useState(value.slides[0]?.id ?? "");
  const [designSelection, setDesignSelection] = useState<string[]>([]);
  const [previewOnly, setPreviewOnly] = useState(false);
  const [assistantBusy, setAssistantBusy] = useState(false);
  const [exportOpen, setExportOpen] = useState(false);
  const [reviewOpen, setReviewOpen] = useState(false);
  const reviewRef = useRef<HTMLDetailsElement>(null);
  const [regenerating, setRegenerating] = useState(false);
  const [zoom, setZoom] = useState("100%");
  const previewRef = useRef<HTMLDivElement>(null);
  const [instruction, setInstruction] = useState("");
  const regenerate = useServerFn(regenerateAiPresentationSlide);
  const generateImage = useServerFn(generateAiSlideImage);
  const imageInput = useRef<HTMLInputElement>(null);
  const selectedIndex = Math.max(
    0,
    value.slides.findIndex((slide) => slide.id === selectedId),
  );
  const selected = value.slides[selectedIndex] ?? value.slides[0];

  useEffect(() => {
    if (!value.slides.some((slide) => slide.id === selectedId))
      setSelectedId(value.slides[0]?.id ?? "");
  }, [value.slides, selectedId]);

  if (!selected) return null;
  const settings = customizationSchema.parse(
    selected.customization ?? value.customization ?? defaultCustomization(),
  );
  const updateSettings = (customization: SlideCustomization) => updateSelected({ customization });
  const busy = saving || downloading || regenerating || assistantBusy;
  const review = reviewPresentation(value);
  const needsReview =
    review.lowConfidencePages.length +
    review.warningCount +
    review.unmappedPages.length +
    review.omittedCount;

  function updateSelected(patch: Partial<AiSlide>) {
    if (!selected) return;
    onChange({
      ...value,
      slides: value.slides.map((slide) =>
        slide.id === selected.id ? { ...slide, ...patch } : slide,
      ),
    });
  }

  function addSlide() {
    const slide = emptyAiSlide();
    const slides = [...value.slides];
    slides.splice(selectedIndex + 1, 0, slide);
    onChange({ ...value, slides });
    setSelectedId(slide.id);
  }

  function duplicateSlide() {
    if (!selected) return;
    const copy = {
      ...selected,
      id: crypto.randomUUID(),
      title: `${selected.title} (copy)`,
      bullets: [...selected.bullets],
      diagram: [...selected.diagram],
      options: selected.options ? [...selected.options] : undefined,
    };
    const slides = [...value.slides];
    slides.splice(selectedIndex + 1, 0, copy);
    onChange({ ...value, slides });
    setSelectedId(copy.id);
  }

  function deleteSlide() {
    if (!selected || value.slides.length === 1 || !window.confirm("Delete this slide?")) return;
    const slides = value.slides.filter((slide) => slide.id !== selected.id);
    onChange({ ...value, slides });
    setSelectedId(slides[Math.min(selectedIndex, slides.length - 1)]?.id ?? "");
  }

  function move(direction: -1 | 1) {
    const target = selectedIndex + direction;
    if (target < 0 || target >= value.slides.length) return;
    const slides = [...value.slides];
    const current = slides[selectedIndex];
    const other = slides[target];
    if (!current || !other) return;
    slides[selectedIndex] = other;
    slides[target] = current;
    onChange({ ...value, slides });
  }

  async function regenerateSelected() {
    if (!selected || (value.sourceMode === "test" && selected.layout === "mcq")) return;
    setRegenerating(true);
    try {
      const result = await regenerate({
        data: {
          presentationTitle: value.title,
          subject: value.subject,
          classLevel: value.classLevel,
          language: value.language,
          sourceMode: value.sourceMode === "test" ? "topic" : value.sourceMode,
          instruction,
          customization: {
            ...settings,
            layout:
              selected.layout === "cover" || selected.layout === "content"
                ? "auto"
                : selected.layout,
            mcqMode: selected.layout === "mcq",
            preferredTypes: selected.slideType ? [selected.slideType] : settings.preferredTypes,
            automaticTypes: !selected.slideType,
          },
          slide: {
            title: selected.title,
            bullets: selected.bullets,
            layout: selected.layout,
            diagram: selected.diagram,
            slideType: selected.slideType,
            blocks: selected.blocks,
            table: selected.table,
            options: selected.options,
          },
        },
      });
      updateSelected({
        ...result,
        questionNumber: selected.questionNumber,
        customization: settings,
      });
      setInstruction("");
      toast.success("Slide regenerated with AI");
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "Slide regeneration failed.");
    } finally {
      setRegenerating(false);
    }
  }

  async function replaceImage(file?: File) {
    if (!file || selected?.layout === "mcq") return;
    if (!/^image\/(jpeg|png|webp)$/.test(file.type)) {
      toast.error("Choose a JPG, PNG or WebP image.");
      return;
    }
    if (file.size > 3 * 1024 * 1024) {
      toast.error("Slide images must be 3 MB or smaller.");
      return;
    }
    const reader = new FileReader();
    reader.onload = async () => {
      let imageData = String(reader.result);
      if (file.type === "image/webp") {
        const image = new Image();
        image.src = imageData;
        try {
          await image.decode();
          const canvas = document.createElement("canvas");
          canvas.width = image.naturalWidth;
          canvas.height = image.naturalHeight;
          const context = canvas.getContext("2d");
          if (!context) throw new Error("Image conversion unavailable.");
          context.drawImage(image, 0, 0);
          imageData = canvas.toDataURL("image/png");
        } catch {
          toast.error("Could not convert this image. Choose PNG or JPG.");
          return;
        }
      }
      updateSelected({
        imageData,
        layout:
          selected?.layout === "mcq" ? "split" : selected?.layout === "cover" ? "content" : "split",
      });
      toast.success("Slide image replaced");
    };
    reader.onerror = () => toast.error("Could not read this image.");
    reader.readAsDataURL(file);
  }

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-3 min-w-0">
          <Button variant="ghost" size="icon" aria-label="Back to AI PPT Maker" onClick={onBack}>
            <ArrowLeft className="size-4" />
          </Button>
          <div className="min-w-0">
            <h2 className="text-xl font-bold truncate">{value.title}</h2>
            <p className="text-sm text-muted-foreground">
              {value.slides.length} slides · 16:9 widescreen · editable PowerPoint
              {saveStatus ? ` · ${saveStatus}` : ""}
            </p>
          </div>
        </div>
        <div className="flex flex-wrap gap-2">
          <Button variant="outline" onClick={() => setPreviewOnly((current) => !current)}>
            <Eye className="size-4" />
            {previewOnly ? "Edit slides" : "Preview all"}
          </Button>
          <Button variant="secondary" disabled={busy} onClick={() => void onSave()}>
            {saving ? <Loader2 className="size-4 animate-spin" /> : <Save className="size-4" />}Save
          </Button>
          <Button disabled={busy} onClick={() => setExportOpen(true)}>
            {downloading ? (
              <Loader2 className="size-4 animate-spin" />
            ) : (
              <Download className="size-4" />
            )}
            Review & Download
          </Button>
        </div>
      </div>

      <details className="rounded-2xl border border-border bg-card p-4">
        <summary className="cursor-pointer font-semibold">
          Presentation Templates & Global Design
        </summary>
        <div className="mt-4">
          <AiPptThemeStudio
            value={settings}
            onChange={updateSettings}
            onApply={(scope) => {
              const ids =
                scope === "all" ? undefined : scope === "current" ? [selected.id] : designSelection;
              if (scope === "selected" && !designSelection.length) {
                toast.error("Select slides using the thumbnail checkboxes.");
                return;
              }
              onChange(applyPresentationDesign(value, settings, ids));
              toast.success(
                scope === "all"
                  ? "Design applied to all slides"
                  : "Design applied to selected slides",
              );
            }}
            onCopyCurrent={() => {
              onChange(applyPresentationDesign(value, settings));
              toast.success("Current slide design applied to all slides");
            }}
          />
        </div>
      </details>
      <details open className="rounded-2xl border border-border bg-card p-4">
        <summary className="cursor-pointer font-semibold">AI Presentation Assistant</summary>
        <div className="mt-4">
          <AiPptAssistant
            value={value}
            onChange={onChange}
            currentId={selected.id}
            selection={designSelection}
            disabled={saving || downloading || regenerating}
            onBusy={setAssistantBusy}
          />
        </div>
      </details>
      <details
        ref={reviewRef}
        open={reviewOpen}
        onToggle={(event) => setReviewOpen(event.currentTarget.open)}
        className="rounded-2xl border border-border bg-card p-4"
      >
        <summary className="cursor-pointer font-semibold">
          Source comparison & review
          {needsReview > 0 && (
            <Badge variant="destructive" className="ml-2">
              {needsReview} to check
            </Badge>
          )}
        </summary>
        <div className="mt-4">
          {reviewOpen && <AiPptSourceReview value={value} onJump={setSelectedId} />}
        </div>
      </details>
      <Dialog open={exportOpen} onOpenChange={setExportOpen}>
        <DialogContent className="max-w-2xl">
          <DialogHeader>
            <DialogTitle>Review before export</DialogTitle>
            <DialogDescription>
              Check these figures before downloading. Extraction and AI organisation are not
              guaranteed to be complete — uncertain parts are listed for manual review.
            </DialogDescription>
          </DialogHeader>
          <ReviewSummary value={value} />
          <DialogFooter className="gap-2 sm:justify-between">
            <Button
              variant="outline"
              disabled={!review.totalPages}
              onClick={() => {
                setExportOpen(false);
                setReviewOpen(true);
                reviewRef.current?.scrollIntoView({ behavior: "smooth" });
              }}
            >
              Review uncertain sections
            </Button>
            <div className="flex flex-wrap gap-2">
              <Button
                variant="secondary"
                disabled={busy}
                onClick={() => {
                  setExportOpen(false);
                  void onDownloadPdf();
                }}
              >
                Download PDF
              </Button>
              <Button
                disabled={busy}
                onClick={() => {
                  setExportOpen(false);
                  void onDownload();
                }}
              >
                <Download className="size-4" />
                Download PPTX
              </Button>
            </div>
          </DialogFooter>
        </DialogContent>
      </Dialog>
      <div className="grid gap-5 xl:grid-cols-[220px_minmax(0,1fr)_360px] lg:grid-cols-[180px_minmax(0,1fr)]">
        <aside className="order-2 lg:order-1 rounded-2xl border border-border bg-card p-3 lg:max-h-[720px] lg:overflow-y-auto">
          <div className="flex items-center justify-between mb-3">
            <span className="text-xs font-bold uppercase text-muted-foreground">Slides</span>
            <Button size="icon" variant="ghost" aria-label="Add slide" onClick={addSlide}>
              <Plus className="size-4" />
            </Button>
          </div>
          <div className="mb-3 flex flex-wrap gap-1">
            <Button
              size="sm"
              variant="outline"
              className="h-7 px-2 text-xs"
              onClick={() => setDesignSelection(value.slides.map((slide) => slide.id))}
            >
              Select All
            </Button>
            <Button
              size="sm"
              variant="outline"
              className="h-7 px-2 text-xs"
              disabled={!designSelection.length}
              onClick={() => setDesignSelection([])}
            >
              Deselect All
            </Button>
            <span className="self-center text-xs text-muted-foreground">
              {designSelection.filter((id) => value.slides.some((slide) => slide.id === id)).length}{" "}
              selected
            </span>
          </div>
          <div className="grid grid-cols-2 gap-2 lg:grid-cols-1">
            {value.slides.map((slide, index) => (
              <div key={slide.id} className="space-y-1">
                <label className="flex items-center gap-2 text-xs">
                  <input
                    type="checkbox"
                    aria-label={`Select slide ${index + 1}`}
                    checked={designSelection.includes(slide.id)}
                    onChange={(e) =>
                      setDesignSelection((ids) =>
                        e.target.checked ? [...ids, slide.id] : ids.filter((id) => id !== slide.id),
                      )
                    }
                  />
                  Slide {index + 1}
                  {slide.origin === "ai" && <span className="font-semibold text-primary">AI</span>}
                  {slide.reviewed && <span className="text-success">✓</span>}
                </label>
                <button
                  key={slide.id}
                  type="button"
                  onClick={() => setSelectedId(slide.id)}
                  className={`rounded-lg border p-2 text-left transition-colors ${slide.id === selected.id ? "border-primary bg-primary/5" : "border-border hover:bg-muted"}`}
                >
                  <AiPptSlidePreview slide={slide} document={value} slideNumber={index + 1} />
                  <span className="text-[10px] font-bold text-primary">
                    {slide.layout === "mcq" ? `Q.${slide.questionNumber}` : `SLIDE ${index + 1}`}
                  </span>
                  <span className="mt-1 line-clamp-2 text-xs font-medium">{slide.title}</span>
                </button>
              </div>
            ))}
          </div>
        </aside>

        <div className="order-1 lg:order-2 min-w-0 space-y-3">
          <div className="flex flex-wrap gap-2 items-end">
            <SettingSelect
              label="Preview zoom"
              value={zoom}
              options={["75%", "100%", "125%", "150%"]}
              onChange={setZoom}
            />
            <Button
              variant="outline"
              onClick={() => {
                const node = previewRef.current;
                if (node)
                  void node
                    .requestFullscreen()
                    .catch(() => toast.error("Fullscreen is unavailable in this browser."));
              }}
            >
              Fullscreen preview
            </Button>
          </div>
          <div
            ref={previewRef}
            role="region"
            aria-label="Current slide"
            className="overflow-auto rounded-xl bg-background p-1"
          >
            <div style={{ width: zoom === "100%" ? "100%" : zoom }} className="min-w-0 mx-auto">
              <AiPptSlidePreview
                slide={selected}
                document={value}
                slideNumber={selectedIndex + 1}
              />
            </div>
          </div>
          <div className="flex items-center justify-between">
            <Button
              variant="outline"
              size="icon"
              aria-label="Previous slide"
              disabled={selectedIndex === 0}
              onClick={() => setSelectedId(value.slides[selectedIndex - 1]?.id ?? selected.id)}
            >
              <ArrowLeft className="size-4" />
            </Button>
            <div className="flex flex-wrap items-center justify-center gap-3 text-sm text-muted-foreground">
              <span>
                Slide {selectedIndex + 1} of {value.slides.length}
              </span>
              {selected.origin === "ai" && <Badge variant="secondary">AI-added explanation</Badge>}
              {!!selected.sourcePages?.length && (
                <Badge variant="outline">
                  Source {value.source?.kind === "pptx" ? "slide" : "page"}{" "}
                  {selected.sourcePages.join(", ")}
                </Badge>
              )}
              <label className="flex items-center gap-2">
                <input
                  type="checkbox"
                  checked={!!selected.reviewed}
                  onChange={(event) => updateSelected({ reviewed: event.target.checked })}
                />
                Reviewed
              </label>
            </div>
            <Button
              variant="outline"
              size="icon"
              aria-label="Next slide"
              disabled={selectedIndex === value.slides.length - 1}
              onClick={() => setSelectedId(value.slides[selectedIndex + 1]?.id ?? selected.id)}
            >
              <ArrowRight className="size-4" />
            </Button>
          </div>
        </div>

        {!previewOnly && (
          <aside className="order-3 rounded-2xl border border-border bg-card p-4 space-y-4 xl:max-h-[720px] xl:overflow-y-auto">
            <div className="flex items-center justify-between">
              <h3 className="font-semibold">Edit slide</h3>
              <Badge variant="outline">{selected.layout}</Badge>
            </div>
            <div className="flex gap-1">
              <Button
                variant="outline"
                size="icon"
                title="Move slide up"
                aria-label="Move slide up"
                disabled={selectedIndex === 0}
                onClick={() => move(-1)}
              >
                <ArrowUp className="size-4" />
              </Button>
              <Button
                variant="outline"
                size="icon"
                title="Move slide down"
                aria-label="Move slide down"
                disabled={selectedIndex === value.slides.length - 1}
                onClick={() => move(1)}
              >
                <ArrowDown className="size-4" />
              </Button>
              <Button
                variant="outline"
                size="icon"
                title="Duplicate slide"
                aria-label="Duplicate slide"
                onClick={duplicateSlide}
              >
                <Copy className="size-4" />
              </Button>
              <Button
                variant="outline"
                size="icon"
                title="Delete slide"
                aria-label="Delete slide"
                disabled={value.slides.length === 1}
                onClick={deleteSlide}
              >
                <Trash2 className="size-4 text-destructive" />
              </Button>
            </div>
            <SettingSelect
              label="Slide type"
              value={
                selected.slideType ??
                (selected.layout === "mcq"
                  ? "MCQ Slide"
                  : selected.layout === "cover"
                    ? "Title Slide"
                    : "Concept Explanation Slide")
              }
              options={slideTypes}
              onChange={(type) => {
                const layout = typeLayouts[type as SlideType];
                updateSelected({
                  slideType: type as SlideType,
                  layout,
                  ...(layout === "mcq"
                    ? {
                        options:
                          selected.options?.length === 4 ? selected.options : ["", "", "", ""],
                        questionNumber: selected.questionNumber ?? selectedIndex + 1,
                        blocks: [],
                        bullets: [],
                        diagram: [],
                        table: [],
                        imageData: undefined,
                      }
                    : {}),
                });
              }}
            />
            {selected.layout !== "mcq" && (
              <SettingSelect
                label="Slide layout"
                value={selected.layout}
                options={[
                  "cover",
                  ...layoutChoices.filter((layout) => layout !== "mcq"),
                  "content",
                ]}
                onChange={(layout) => updateSelected({ layout: layout as AiSlideLayout })}
              />
            )}
            <SettingSelect
              label="Slide background"
              value={settings.background}
              options={backgroundStyles}
              onChange={(background) =>
                updateSettings({
                  ...settings,
                  background: background as SlideCustomization["background"],
                })
              }
            />
            <div className="grid grid-cols-3 gap-2">
              {(
                [
                  ["Slide navy", "navy"],
                  ["Slide blue", "blue"],
                  ["Slide red", "red"],
                ] as const
              ).map(([label, key]) => (
                <label key={key} className="text-xs">
                  {label}
                  <input
                    aria-label={label}
                    type="color"
                    value={settings[key]}
                    onChange={(e) => updateSettings({ ...settings, [key]: e.target.value })}
                    className="mt-1 h-8 w-full"
                  />
                </label>
              ))}
            </div>
            <details>
              <summary className="cursor-pointer text-sm font-semibold">Slide typography</summary>
              <div className="mt-3">
                <TypographySettings value={settings} onChange={updateSettings} />
              </div>
            </details>
            <div className="space-y-2">
              <Label htmlFor="slide-title">
                {selected.layout === "mcq" ? "Question" : "Slide title"}
              </Label>
              <Textarea
                id="slide-title"
                rows={selected.layout === "mcq" ? 4 : 2}
                value={selected.title}
                onChange={(event) => updateSelected({ title: event.target.value })}
              />
            </div>
            {selected.layout === "mcq" ? (
              <div className="space-y-2">
                <Label>Four options (answers are never included)</Label>
                {value.sourceMode !== "test" && (
                  <Button
                    variant="secondary"
                    size="sm"
                    disabled={regenerating}
                    onClick={() => void regenerateSelected()}
                  >
                    Regenerate this slide
                  </Button>
                )}
                {value.sourceMode === "test" && (
                  <p className="text-xs text-muted-foreground">
                    Original test questions are never rewritten by AI.
                  </p>
                )}
                {selected.options?.map((option, index) => (
                  <div key={index} className="flex items-center gap-2">
                    <span className="grid size-8 shrink-0 place-items-center rounded-md bg-primary text-primary-foreground text-xs font-bold">
                      {String.fromCharCode(65 + index)}
                    </span>
                    <Input
                      aria-label={`Option ${String.fromCharCode(65 + index)}`}
                      value={option}
                      onChange={(event) => {
                        const options = [...(selected.options ?? [])];
                        options[index] = event.target.value;
                        updateSelected({ options });
                      }}
                    />
                  </div>
                ))}
              </div>
            ) : (
              <>
                <div className="space-y-3">
                  <h4 className="text-sm font-semibold">Content elements</h4>
                  {(selected.blocks ?? []).map((block, index) => (
                    <div key={index} className="rounded-lg border border-border p-3 space-y-2">
                      <SettingSelect
                        label={`Content type ${index + 1}`}
                        value={block.element}
                        options={contentElements.filter(
                          (element) =>
                            !["Slide Title", "Images", "Diagrams", "Tables", "Flowcharts"].includes(
                              element,
                            ),
                        )}
                        onChange={(element) => {
                          const blocks = [...(selected.blocks ?? [])];
                          blocks[index] = { ...block, element: element as typeof block.element };
                          updateSelected({
                            blocks,
                            customization: {
                              ...settings,
                              elements: settings.elements.includes(element as typeof block.element)
                                ? settings.elements
                                : [...settings.elements, element as typeof block.element],
                            },
                          });
                        }}
                      />
                      <Textarea
                        aria-label={`Content text ${index + 1}`}
                        rows={3}
                        value={block.text}
                        onChange={(e) => {
                          const blocks = [...(selected.blocks ?? [])];
                          blocks[index] = { ...block, text: e.target.value };
                          updateSelected({ blocks });
                        }}
                      />
                      <Button
                        size="sm"
                        variant="ghost"
                        onClick={() =>
                          updateSelected({ blocks: selected.blocks?.filter((_, i) => i !== index) })
                        }
                      >
                        Remove content {index + 1}
                      </Button>
                    </div>
                  ))}
                  <div className="flex flex-wrap gap-2">
                    <Button
                      size="sm"
                      variant="outline"
                      onClick={() =>
                        updateSelected({
                          blocks: [
                            ...(selected.blocks ?? []),
                            { element: "Main Explanation", text: "" },
                          ],
                          customization: {
                            ...settings,
                            elements: [
                              ...new Set([...settings.elements, "Main Explanation" as const]),
                            ],
                          },
                        })
                      }
                    >
                      Add content
                    </Button>
                    <Button
                      size="sm"
                      variant="outline"
                      onClick={() =>
                        updateSelected({
                          blocks: [...(selected.blocks ?? []), { element: "Formulas", text: "" }],
                          layout: "formula",
                          customization: {
                            ...settings,
                            renderFormulas: true,
                            elements: [...new Set([...settings.elements, "Formulas" as const])],
                          },
                        })
                      }
                    >
                      Add formula
                    </Button>
                  </div>
                </div>
                <div className="space-y-2">
                  <Label htmlFor="slide-subtitle">Subtitle</Label>
                  <Input
                    id="slide-subtitle"
                    value={selected.subtitle ?? ""}
                    onChange={(e) =>
                      updateSelected({
                        subtitle: e.target.value,
                        customization: {
                          ...settings,
                          elements: [...new Set([...settings.elements, "Subtitle" as const])],
                        },
                      })
                    }
                  />
                </div>
                <div className="space-y-2">
                  <Label htmlFor="slide-points">Slide text — one point per line</Label>
                  <Textarea
                    id="slide-points"
                    rows={7}
                    value={selected.bullets.join("\n")}
                    onChange={(event) =>
                      updateSelected({ bullets: event.target.value.split("\n") })
                    }
                  />
                </div>
                <Button
                  size="sm"
                  variant="outline"
                  onClick={() =>
                    updateSelected({
                      layout: "diagram",
                      diagram: selected.diagram.length ? selected.diagram : [""],
                      customization: {
                        ...settings,
                        generateDiagrams: true,
                        elements: [...new Set([...settings.elements, "Diagrams" as const])],
                      },
                    })
                  }
                >
                  Add diagram
                </Button>
                {(selected.layout === "split" ||
                  selected.layout === "diagram" ||
                  selected.diagram.length > 0) && (
                  <div className="space-y-2">
                    <Label htmlFor="diagram-labels">Diagram labels — one per line</Label>
                    <Textarea
                      id="diagram-labels"
                      rows={4}
                      maxLength={500}
                      value={selected.diagram.join("\n")}
                      onChange={(event) =>
                        updateSelected({ diagram: event.target.value.split("\n").slice(0, 5) })
                      }
                    />
                    <p className="text-xs text-muted-foreground">
                      Labels become editable PowerPoint shapes.
                    </p>
                  </div>
                )}
                <div className="space-y-2">
                  <Label htmlFor="slide-table">
                    Table — one row per line, separate cells with |
                  </Label>
                  <Textarea
                    id="slide-table"
                    rows={3}
                    value={selected.table?.map((row) => row.join(" | ")).join("\n") ?? ""}
                    onChange={(e) =>
                      updateSelected({
                        table: e.target.value
                          ? e.target.value
                              .split("\n")
                              .slice(0, 6)
                              .map((row) =>
                                row
                                  .split("|")
                                  .slice(0, 4)
                                  .map((cell) => cell.trim()),
                              )
                          : [],
                      })
                    }
                  />
                </div>
                <input
                  ref={imageInput}
                  type="file"
                  accept="image/jpeg,image/png,image/webp"
                  className="hidden"
                  onChange={(event) => {
                    void replaceImage(event.target.files?.[0]);
                    event.target.value = "";
                  }}
                />
                <div className="flex flex-wrap gap-2">
                  <Button variant="outline" size="sm" onClick={() => imageInput.current?.click()}>
                    <FileImage className="size-4" />
                    {selected.imageData ? "Replace image" : "Add image"}
                  </Button>
                  {selected.imageData && (
                    <Button
                      variant="ghost"
                      size="sm"
                      onClick={() => updateSelected({ imageData: undefined })}
                    >
                      <X className="size-4" />
                      Remove image
                    </Button>
                  )}
                </div>
                <Button
                  size="sm"
                  variant="outline"
                  disabled={regenerating}
                  onClick={async () => {
                    setRegenerating(true);
                    try {
                      const result = await generateImage({
                        data: {
                          prompt:
                            `${value.subject}: ${selected.title}. ${selected.blocks?.map((block) => block.text).join(" ") ?? selected.bullets.join(" ")}`.slice(
                              0,
                              900,
                            ),
                        },
                      });
                      updateSelected({ imageData: result.imageData, layout: "split" });
                    } catch (error) {
                      toast.error(
                        error instanceof Error ? error.message : "Image generation failed.",
                      );
                    } finally {
                      setRegenerating(false);
                    }
                  }}
                >
                  Generate slide image with AI
                </Button>
                <p className="text-xs text-muted-foreground">
                  Image generation uses additional AI credits.
                </p>
                <div className="rounded-xl bg-muted p-3 space-y-2">
                  <Label htmlFor="regenerate-instruction">AI instruction (optional)</Label>
                  <Input
                    id="regenerate-instruction"
                    placeholder="Make it simpler, add an example…"
                    value={instruction}
                    maxLength={500}
                    onChange={(event) => setInstruction(event.target.value)}
                  />
                  <Button
                    variant="secondary"
                    size="sm"
                    className="w-full"
                    disabled={regenerating}
                    onClick={() => void regenerateSelected()}
                  >
                    {regenerating ? (
                      <Loader2 className="size-4 animate-spin" />
                    ) : (
                      <RefreshCw className="size-4" />
                    )}
                    Regenerate this slide
                  </Button>
                </div>
              </>
            )}
          </aside>
        )}
      </div>
    </div>
  );
}
