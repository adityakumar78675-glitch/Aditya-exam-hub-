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
import { AiPptSlidePreview } from "./AiPptSlidePreview";
import {
  emptyAiSlide,
  type AiPresentationDocument,
  type AiSlide,
  type AiSlideLayout,
} from "@/lib/ai-ppt-model";
import { regenerateAiPresentationSlide } from "@/lib/ai-ppt.functions";

type Props = {
  value: AiPresentationDocument;
  onChange: (value: AiPresentationDocument) => void;
  onBack: () => void;
  onSave: () => Promise<void>;
  onDownload: () => Promise<void>;
  saving: boolean;
  downloading: boolean;
};

export function AiPptEditor({
  value,
  onChange,
  onBack,
  onSave,
  onDownload,
  saving,
  downloading,
}: Props) {
  const [selectedId, setSelectedId] = useState(value.slides[0]?.id ?? "");
  const [previewOnly, setPreviewOnly] = useState(false);
  const [regenerating, setRegenerating] = useState(false);
  const [instruction, setInstruction] = useState("");
  const regenerate = useServerFn(regenerateAiPresentationSlide);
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
  const busy = saving || downloading || regenerating;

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
    if (!selected || selected.layout === "mcq") return;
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
          slide: {
            title: selected.title,
            bullets: selected.bullets,
            layout: selected.layout,
            diagram: selected.diagram,
          },
        },
      });
      updateSelected(result);
      setInstruction("");
      toast.success("Slide regenerated with AI");
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "Slide regeneration failed.");
    } finally {
      setRegenerating(false);
    }
  }

  async function replaceImage(file?: File) {
    if (!file) return;
    if (!/^image\/(jpeg|png|webp)$/.test(file.type)) {
      toast.error("Choose a JPG, PNG or WebP image.");
      return;
    }
    if (file.size > 3 * 1024 * 1024) {
      toast.error("Slide images must be 3 MB or smaller.");
      return;
    }
    const reader = new FileReader();
    reader.onload = () => {
      updateSelected({
        imageData: String(reader.result),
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
          <Button disabled={busy} onClick={() => void onDownload()}>
            {downloading ? (
              <Loader2 className="size-4 animate-spin" />
            ) : (
              <Download className="size-4" />
            )}
            Download PPTX
          </Button>
        </div>
      </div>

      <div className="grid gap-5 xl:grid-cols-[220px_minmax(0,1fr)_360px] lg:grid-cols-[180px_minmax(0,1fr)]">
        <aside className="order-2 lg:order-1 rounded-2xl border border-border bg-card p-3 lg:max-h-[720px] lg:overflow-y-auto">
          <div className="flex items-center justify-between mb-3">
            <span className="text-xs font-bold uppercase text-muted-foreground">Slides</span>
            <Button size="icon" variant="ghost" aria-label="Add slide" onClick={addSlide}>
              <Plus className="size-4" />
            </Button>
          </div>
          <div className="grid grid-cols-2 gap-2 lg:grid-cols-1">
            {value.slides.map((slide, index) => (
              <button
                key={slide.id}
                type="button"
                onClick={() => setSelectedId(slide.id)}
                className={`rounded-lg border p-2 text-left transition-colors ${slide.id === selected.id ? "border-primary bg-primary/5" : "border-border hover:bg-muted"}`}
              >
                <span className="text-[10px] font-bold text-primary">
                  {slide.layout === "mcq" ? `Q.${slide.questionNumber}` : `SLIDE ${index + 1}`}
                </span>
                <span className="mt-1 line-clamp-2 text-xs font-medium">{slide.title}</span>
              </button>
            ))}
          </div>
        </aside>

        <div className="order-1 lg:order-2 min-w-0 space-y-3">
          <AiPptSlidePreview slide={selected} document={value} slideNumber={selectedIndex + 1} />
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
            <span className="text-sm text-muted-foreground">
              Slide {selectedIndex + 1} of {value.slides.length}
            </span>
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
                <div className="space-y-2">
                  <Label htmlFor="slide-layout">Layout</Label>
                  <Select
                    value={selected.layout}
                    onValueChange={(layout) => updateSelected({ layout: layout as AiSlideLayout })}
                  >
                    <SelectTrigger id="slide-layout">
                      <SelectValue />
                    </SelectTrigger>
                    <SelectContent>
                      <SelectItem value="cover" disabled={selectedIndex !== 0}>
                        Cover
                      </SelectItem>
                      <SelectItem value="content">Title + content</SelectItem>
                      <SelectItem value="split">Text + visual</SelectItem>
                      <SelectItem value="diagram">Process diagram</SelectItem>
                    </SelectContent>
                  </Select>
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
                {(selected.layout === "split" || selected.layout === "diagram") && (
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
