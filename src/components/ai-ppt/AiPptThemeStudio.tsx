import { useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { supabase } from "@/integrations/supabase/client";
import { useAuth } from "@/lib/auth";
import type { Json } from "@/integrations/supabase/types";
import {
  customizationSchema,
  fontFamilies,
  backgroundStyles,
  type SlideCustomization,
} from "@/lib/ai-ppt-customization";
import { presentationTemplates, selectPresentationTemplate } from "@/lib/ai-ppt-templates";
import { AiPptSlidePreview } from "./AiPptSlidePreview";
import { SettingSelect, SettingToggle } from "./AiPptSettings";

export function usePptDefaultTheme() {
  const { user, role } = useAuth();
  return useQuery({
    queryKey: ["ai-ppt-default-theme", user?.id],
    enabled: !!user && role === "admin",
    queryFn: async () => {
      const { data, error } = await supabase
        .from("ai_ppt_themes")
        .select("settings")
        .eq("user_id", user!.id)
        .maybeSingle();
      if (error) throw error;
      return data ? customizationSchema.parse(data.settings) : null;
    },
  });
}

export function AiPptThemeStudio({
  value,
  onChange,
  onApply,
  onCopyCurrent,
}: {
  value: SlideCustomization;
  onChange: (value: SlideCustomization) => void;
  onApply?: (scope: "all" | "selected" | "current") => void;
  onCopyCurrent?: () => void;
}) {
  const { user } = useAuth();
  const queryClient = useQueryClient();
  const saved = usePptDefaultTheme();
  const [uploading, setUploading] = useState(false);
  const patch = (part: Partial<SlideCustomization>) => onChange({ ...value, ...part });
  const save = useMutation({
    mutationFn: async () => {
      if (!user) throw new Error("Sign in as an admin to save a theme.");
      const { error } = await supabase
        .from("ai_ppt_themes")
        .upsert({
          user_id: user.id,
          settings: customizationSchema.parse(value) as unknown as NonNullable<Json>,
          updated_at: new Date().toISOString(),
        });
      if (error) throw error;
    },
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: ["ai-ppt-default-theme"] });
      toast.success("Default theme saved for future presentations");
    },
    onError: (error) => toast.error(error.message),
  });
  async function upload(file?: File) {
    if (!file) return;
    if (!/^image\/(png|jpeg|webp)$/.test(file.type) || file.size > 3 * 1024 * 1024) {
      toast.error("Choose a PNG, JPG or WebP background up to 3 MB.");
      return;
    }
    setUploading(true);
    try {
      const image = new Image();
      const url = URL.createObjectURL(file);
      try {
        image.src = url;
        await image.decode();
        const canvas = document.createElement("canvas");
        canvas.width = 1600;
        canvas.height = 900;
        const context = canvas.getContext("2d");
        if (!context) throw new Error("Background conversion unavailable.");
        const scale = Math.max(1600 / image.naturalWidth, 900 / image.naturalHeight);
        context.drawImage(
          image,
          (1600 - image.naturalWidth * scale) / 2,
          (900 - image.naturalHeight * scale) / 2,
          image.naturalWidth * scale,
          image.naturalHeight * scale,
        );
        patch({ backgroundImage: canvas.toDataURL("image/jpeg", 0.82) });
      } finally {
        URL.revokeObjectURL(url);
      }
    } catch {
      toast.error("Could not read the background image.");
    } finally {
      setUploading(false);
    }
  }
  return (
    <section className="space-y-4" aria-label="Presentation theme studio">
      <div className="flex flex-wrap justify-between gap-3 items-center">
        <div>
          <h2 className="text-xl font-bold">Choose Your Presentation Template</h2>
          <p className="text-sm text-muted-foreground">
            Twelve editable designs. Preview and PowerPoint use the same design.
          </p>
        </div>
        {saved.data && (
          <Button variant="outline" onClick={() => onChange(saved.data!)}>
            Use My Default Theme
          </Button>
        )}
      </div>
      <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
        {presentationTemplates.map((template) => {
          const settings = selectPresentationTemplate(value, template.name);
          const slide = {
            id: template.name,
            title: "Which principle explains this concept?",
            bullets: [],
            diagram: [],
            layout: "mcq" as const,
            options: [
              "Observe the relationship",
              "Compare the evidence",
              "Apply the formula",
              "Review the concept",
            ],
            questionNumber: 1,
            customization: settings,
          };
          const document = {
            title: "Template preview",
            subject: "",
            classLevel: "",
            language: "English" as const,
            sourceMode: "test" as const,
            status: "draft" as const,
            downloadCount: 0,
            slides: [slide],
          };
          return (
            <button
              type="button"
              key={template.name}
              aria-label={`Choose ${template.name}`}
              aria-pressed={value.template === template.name}
              onClick={() => onChange(settings)}
              className={`rounded-xl border p-2 text-left ${value.template === template.name ? "border-primary ring-2 ring-primary bg-primary/5" : "border-border bg-card"}`}
            >
              <AiPptSlidePreview slide={slide} document={document} slideNumber={1} />
              <span className="mt-2 block text-sm font-semibold">
                {template.name}
                {template.name === "Classic Aditya Exam Edge" ? " · Default" : ""}
              </span>
              <span className="block text-xs text-muted-foreground">{template.description}</span>
            </button>
          );
        })}
      </div>
      {onApply && (
        <div className="rounded-xl border bg-card p-4 space-y-3">
          <h3 className="font-semibold">Apply Design to All Slides</h3>
          <p className="text-xs text-muted-foreground">
            Design changes only. Questions and options stay unchanged. Select slides with the
            thumbnail checkboxes.
          </p>
          <div className="flex flex-wrap gap-2">
            <Button onClick={() => onApply("all")}>Apply to All Slides</Button>
            <Button variant="outline" onClick={() => onApply("selected")}>
              Apply to Selected Slides
            </Button>
            <Button variant="outline" onClick={() => onApply("current")}>
              Apply Only to Current Slide
            </Button>
            {onCopyCurrent && (
              <Button variant="secondary" onClick={onCopyCurrent}>
                Apply Current Slide Design to All Slides
              </Button>
            )}
          </div>
        </div>
      )}
      <details className="rounded-xl border bg-card p-4">
        <summary className="cursor-pointer font-semibold">Theme Settings</summary>
        <div className="mt-4 space-y-4">
          <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
            <SettingSelect
              label="Background"
              value={value.background}
              options={backgroundStyles}
              onChange={(background) =>
                patch({
                  background: background as SlideCustomization["background"],
                  backgroundImage: "",
                })
              }
            />
            <SettingSelect
              label="MCQ design layout"
              value={value.mcqLayout}
              options={["A", "B", "C", "D", "E"]}
              onChange={(mcqLayout) =>
                patch({ mcqLayout: mcqLayout as SlideCustomization["mcqLayout"] })
              }
            />
            <SettingSelect
              label="Heading style"
              value={value.headingStyle}
              options={["plain", "banner", "underline", "pill"]}
              onChange={(headingStyle) =>
                patch({ headingStyle: headingStyle as SlideCustomization["headingStyle"] })
              }
            />
            <SettingSelect
              label="Option design"
              value={value.optionDesign}
              options={["outline", "filled", "line", "cards"]}
              onChange={(optionDesign) =>
                patch({ optionDesign: optionDesign as SlideCustomization["optionDesign"] })
              }
            />
            {(
              [
                ["Heading font", "headingFont"],
                ["Question font", "questionFont"],
                ["Option font", "optionFont"],
                ["Font family", "fontFamily"],
              ] as const
            ).map(([label, key]) => (
              <SettingSelect
                key={key}
                label={label}
                value={value[key]}
                options={fontFamilies}
                onChange={(font) => patch({ [key]: font })}
              />
            ))}
            {(
              [
                ["Heading size", "headingSize", 18, 64],
                ["Question size", "questionSize", 18, 48],
                ["Option size", "optionSize", 14, 40],
              ] as const
            ).map(([label, key, min, max]) => (
              <label key={key} className="text-sm space-y-2">
                {label} (pt)
                <Input
                  aria-label={label}
                  type="number"
                  min={min}
                  max={max}
                  value={value[key]}
                  onChange={(e) => {
                    const n = Number(e.target.value);
                    if (n >= min && n <= max) patch({ [key]: n });
                  }}
                />
              </label>
            ))}
            {(
              [
                ["Heading weight", "headingWeight"],
                ["Question weight", "questionWeight"],
                ["Option weight", "optionWeight"],
              ] as const
            ).map(([label, key]) => (
              <SettingSelect
                key={key}
                label={label}
                value={value[key]}
                options={["normal", "bold"]}
                onChange={(weight) => patch({ [key]: weight })}
              />
            ))}
            <SettingSelect
              label="Design font weight"
              value={value.weight}
              options={["normal", "bold"]}
              onChange={(weight) => patch({ weight: weight as SlideCustomization["weight"] })}
            />
            <SettingSelect
              label="Design text alignment"
              value={value.alignment}
              options={["left", "center", "right"]}
              onChange={(alignment) =>
                patch({ alignment: alignment as SlideCustomization["alignment"] })
              }
            />
            <SettingSelect
              label="Add shape"
              value={value.addedShape}
              options={["none", "rect", "ellipse", "line"]}
              onChange={(addedShape) =>
                patch({ addedShape: addedShape as SlideCustomization["addedShape"] })
              }
            />
            {(
              [
                ["Primary color", "navy"],
                ["Secondary color", "blue"],
                ["Accent color", "red"],
                ["Text color", "textColor"],
              ] as const
            ).map(([label, key]) => (
              <label key={key} className="text-sm">
                {label}
                <input
                  aria-label={label}
                  className="block w-full h-10"
                  type="color"
                  value={value[key]}
                  onChange={(e) => patch({ [key]: e.target.value })}
                />
              </label>
            ))}
          </div>
          <p className="text-xs text-muted-foreground">
            A: horizontal boxes · B: question panel · C: split · D: two-column · E: classic A–D
            lines. Long text fits automatically. Hindi uses a Devanagari-capable font; recipients
            need the selected font installed.
          </p>
          <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
            {(
              [
                ["Footer visibility", "footerVisible"],
                ["Watermark visibility", "watermarkVisible"],
                ["Slide number visibility", "slideNumberVisible"],
                ["Question number badge", "numberBadge"],
                ["Decorative elements", "decorations"],
                ["Corner shapes", "cornerShapes"],
                ["Curved lines", "curvedLines"],
                ["Thin dividers", "dividers"],
                ["Highlighted text containers", "highlightedContainers"],
              ] as const
            ).map(([label, key]) => (
              <SettingToggle
                key={key}
                label={label}
                checked={value[key]}
                onChange={(enabled) => patch({ [key]: enabled })}
              />
            ))}
            {(
              [
                ["Edit footer", "footer"],
                ["Watermark text", "watermarkText"],
                ["Section title", "sectionTitle"],
                ["Chapter name", "chapterName"],
                ["Subject label", "subjectLabel"],
              ] as const
            ).map(([label, key]) => (
              <label key={key} className="text-sm">
                {label}
                <Input
                  aria-label={label}
                  maxLength={100}
                  value={value[key]}
                  onChange={(e) => patch({ [key]: e.target.value })}
                />
              </label>
            ))}
          </div>
          <label className="block text-sm font-medium">
            Upload Background
            <input
              aria-label="Upload Background"
              type="file"
              accept="image/png,image/jpeg,image/webp"
              disabled={uploading}
              onChange={(e) => void upload(e.target.files?.[0])}
              className="mt-2 block w-full"
            />
          </label>
          {value.backgroundImage && (
            <div className="space-y-2">
              <img
                src={value.backgroundImage}
                alt="Preview Background"
                width={320}
                height={180}
                className="aspect-video w-80 rounded-lg object-cover"
              />
              <Button variant="outline" onClick={() => patch({ backgroundImage: "" })}>
                Remove Background
              </Button>
              <p className="text-xs text-muted-foreground">
                An opaque reading surface protects text contrast. Use the application buttons to
                copy this background.
              </p>
            </div>
          )}
          <Button disabled={save.isPending} onClick={() => save.mutate()}>
            Save as My Default Theme
          </Button>
          {saved.error && (
            <p role="alert" className="text-sm text-destructive">
              Could not load your saved default theme.
            </p>
          )}
        </div>
      </details>
    </section>
  );
}
