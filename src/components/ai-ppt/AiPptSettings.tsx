import { Check, SlidersHorizontal, Sparkles } from "lucide-react";
import { Input } from "@/components/ui/input";
import { Button } from "@/components/ui/button";
import {
  backgroundStyles,
  contentElements,
  fontFamilies,
  layoutChoices,
  layoutNames,
  slideTypes,
  typeLayouts,
  type SlideCustomization,
} from "@/lib/ai-ppt-customization";

export function SettingSelect({
  label,
  value,
  options,
  onChange,
  disabled = false,
}: {
  label: string;
  value: string;
  options: readonly string[];
  onChange: (value: string) => void;
  disabled?: boolean;
}) {
  return (
    <label className="block space-y-2 text-sm font-medium">
      <span>{label}</span>
      <select
        aria-label={label}
        disabled={disabled}
        value={value}
        onChange={(e) => onChange(e.target.value)}
        className="h-10 w-full rounded-lg border border-input bg-background px-3 text-sm"
      >
        {options.map((option) => (
          <option key={option} value={option}>
            {option}
          </option>
        ))}
      </select>
    </label>
  );
}
export function SettingToggle({
  label,
  checked,
  onChange,
  disabled = false,
}: {
  label: string;
  checked: boolean;
  onChange: (checked: boolean) => void;
  disabled?: boolean;
}) {
  return (
    <label
      className={`flex items-center gap-2 text-sm ${disabled ? "opacity-50" : "cursor-pointer"}`}
    >
      <input
        type="checkbox"
        checked={checked}
        disabled={disabled}
        onChange={(e) => onChange(e.target.checked)}
        className="size-4 accent-primary"
      />
      {label}
    </label>
  );
}
export function LayoutMiniature({ layout }: { layout: string }) {
  const split = ["split", "comparison"].includes(layout),
    grid = ["infographic", "summary", "educational"].includes(layout);
  return (
    <svg
      viewBox="0 0 160 90"
      aria-hidden="true"
      className="aspect-video w-full rounded-md bg-muted"
    >
      <rect x="8" y="9" width="95" height="7" rx="2" fill="var(--ppt-navy)" />
      {layout === "formula" ? (
        <text x="80" y="49" fontSize="18" textAnchor="middle" fill="var(--ppt-blue)">
          E = mc²
        </text>
      ) : layout === "diagram" || layout === "timeline" ? (
        [0, 1, 2].map((i) => (
          <g key={i}>
            <rect
              x={layout === "timeline" ? 15 + i * 46 : 43}
              y={layout === "timeline" ? 40 : 26 + i * 19}
              width={layout === "timeline" ? 37 : 74}
              height="14"
              rx="3"
              fill="var(--ppt-blue)"
              opacity={0.35 + i * 0.2}
            />
            {i < 2 && (
              <path
                d={layout === "timeline" ? `M${52 + i * 46} 47h9` : `M80 ${40 + i * 19}v5`}
                stroke="var(--ppt-red)"
              />
            )}
          </g>
        ))
      ) : (
        [0, 1, 2, 3].map((i) => (
          <rect
            key={i}
            x={split || grid ? 10 + (i % 2) * 75 : 10}
            y={split || grid ? 28 + Math.floor(i / 2) * 25 : 27 + i * 13}
            width={split || grid ? 65 : 140 - (layout === "minimal" ? i * 15 : 0)}
            height={grid || split ? 20 : 8}
            rx="3"
            fill={i === 0 ? "var(--ppt-blue)" : "var(--ppt-navy)"}
            opacity={i === 0 ? 0.5 : 0.13}
          />
        ))
      )}
      <path d="M128 88q18-14 32-9v11h-32z" fill="var(--ppt-red)" />
    </svg>
  );
}
export function TypographySettings({
  value,
  onChange,
}: {
  value: SlideCustomization;
  onChange: (value: SlideCustomization) => void;
}) {
  const patch = (part: Partial<SlideCustomization>) => onChange({ ...value, ...part });
  return (
    <div className="grid gap-3 sm:grid-cols-2">
      <SettingSelect
        label="Font family"
        value={value.fontFamily}
        options={fontFamilies}
        onChange={(fontFamily) =>
          patch({ fontFamily: fontFamily as SlideCustomization["fontFamily"] })
        }
      />
      <SettingSelect
        label="Font weight"
        value={value.weight}
        options={["normal", "bold"]}
        onChange={(weight) => patch({ weight: weight as SlideCustomization["weight"] })}
      />
      {(
        [
          ["Heading size", "headingSize", 18, 64],
          ["Body text size", "bodySize", 14, 40],
          ["Question text size", "questionSize", 18, 48],
          ["Formula size", "formulaSize", 18, 64],
        ] as const
      ).map(([label, key, min, max]) => (
        <label key={key} className="space-y-2 text-sm font-medium">
          <span>{label} (pt)</span>
          <Input
            aria-label={label}
            type="number"
            min={min}
            max={max}
            value={value[key]}
            onChange={(e) => {
              const n = Number(e.target.value);
              if (Number.isFinite(n) && n >= min && n <= max) patch({ [key]: n });
            }}
          />
        </label>
      ))}
      <SettingSelect
        label="Text alignment"
        value={value.alignment}
        options={["left", "center", "right"]}
        onChange={(alignment) => patch({ alignment: alignment as SlideCustomization["alignment"] })}
      />
      <p className="self-end text-xs text-muted-foreground">
        Hindi automatically uses Noto Sans Devanagari. Text shrinks safely to fit; oversized content
        requires editing.
      </p>
    </div>
  );
}
export function AiPptSettings({
  value,
  onChange,
  testMode = false,
}: {
  value: SlideCustomization;
  onChange: (value: SlideCustomization) => void;
  testMode?: boolean;
}) {
  const patch = (part: Partial<SlideCustomization>) => onChange({ ...value, ...part });
  return (
    <section className="space-y-4" aria-label="Slide settings">
      <div className="flex items-center gap-3">
        <div className="rounded-xl bg-primary/10 p-2 text-primary">
          <SlidersHorizontal className="size-5" />
        </div>
        <div>
          <h2 className="text-xl font-bold">Slide customization studio</h2>
          <p className="text-sm text-muted-foreground">
            Your choices shape the AI content and the downloaded PowerPoint.
          </p>
        </div>
      </div>
      {!testMode && (
        <details open className="rounded-2xl border border-border bg-card p-5">
          <summary className="cursor-pointer font-semibold">Choose Your Slide Type</summary>
          <div className="mt-4 flex flex-wrap items-center justify-between gap-3">
            <SettingToggle
              label="Automatic slide type selection"
              checked={value.automaticTypes}
              onChange={(automaticTypes) => patch({ automaticTypes })}
            />
            <Button
              variant="ghost"
              size="sm"
              onClick={() =>
                patch({
                  preferredTypes:
                    value.preferredTypes.length === slideTypes.length ? [] : [...slideTypes],
                })
              }
            >
              {value.preferredTypes.length === slideTypes.length
                ? "Clear types"
                : "Select all types"}
            </Button>
          </div>
          <p className="mt-2 text-xs text-muted-foreground">
            Select one or several preferred types. With automatic selection off, AI uses only your
            selection.
          </p>
          <div className="mt-4 grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-4">
            {slideTypes.map((type) => (
              <button
                key={type}
                type="button"
                aria-pressed={value.preferredTypes.includes(type)}
                onClick={() =>
                  patch({
                    preferredTypes: value.preferredTypes.includes(type)
                      ? value.preferredTypes.filter((t) => t !== type)
                      : [...value.preferredTypes, type],
                  })
                }
                className={`relative rounded-xl border p-2 text-left transition-colors ${value.preferredTypes.includes(type) ? "border-primary bg-primary/5 ring-1 ring-primary" : "border-border hover:bg-muted"}`}
              >
                <LayoutMiniature layout={typeLayouts[type]} />
                <span className="mt-2 block text-xs font-semibold">{type}</span>
                {value.preferredTypes.includes(type) && (
                  <Check className="absolute right-3 top-3 size-4 rounded-full bg-primary text-primary-foreground" />
                )}
              </button>
            ))}
          </div>
        </details>
      )}
      {!testMode && (
        <details className="rounded-2xl border border-border bg-card p-5">
          <summary className="cursor-pointer font-semibold">
            What should each slide contain?
          </summary>
          <p className="mt-3 text-xs text-muted-foreground">
            Only relevant enabled elements are included. References are never invented.
          </p>
          <div className="mt-4 grid gap-3 sm:grid-cols-3">
            {contentElements.map((element) => (
              <SettingToggle
                key={element}
                label={element}
                checked={value.elements.includes(element)}
                onChange={(enabled) =>
                  patch({
                    elements: enabled
                      ? [...value.elements, element]
                      : value.elements.filter((e) => e !== element),
                  })
                }
              />
            ))}
          </div>
        </details>
      )}
      <details className="rounded-2xl border border-border bg-card p-5">
        <summary className="cursor-pointer font-semibold">Layout</summary>
        <div className="mt-4">
          <SettingToggle
            label="Automatic layout selection by AI"
            checked={value.layout === "auto"}
            onChange={(enabled) => patch({ layout: enabled ? "auto" : "educational" })}
          />
          <p className="mt-2 text-xs text-muted-foreground">
            Choose one layout for all slides or automatic selection. Override individual slides
            later. MCQs always retain their four-option layout.
          </p>
          <div className="mt-4 grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-5">
            {layoutChoices.map((layout) => (
              <button
                key={layout}
                aria-pressed={value.layout === layout}
                type="button"
                onClick={() => patch({ layout, ...(layout === "mcq" ? { mcqMode: true } : {}) })}
                className={`rounded-xl border p-2 text-left ${value.layout === layout ? "border-primary bg-primary/5" : "border-border"}`}
              >
                <LayoutMiniature layout={layout} />
                <span className="mt-2 block text-xs font-medium">{layoutNames[layout]}</span>
              </button>
            ))}
          </div>
        </div>
      </details>
      <details className="rounded-2xl border border-border bg-card p-5">
        <summary className="cursor-pointer font-semibold">Design & typography</summary>
        <div className="mt-4 space-y-5">
          <SettingSelect
            label="Background style"
            value={value.background}
            options={backgroundStyles}
            onChange={(background) =>
              patch({ background: background as SlideCustomization["background"] })
            }
          />
          <div className="grid grid-cols-3 gap-3">
            {(
              [
                ["Navy blue", "navy"],
                ["Royal blue", "blue"],
                ["Red accent", "red"],
              ] as const
            ).map(([label, key]) => (
              <label key={key} className="text-xs font-medium">
                {label}
                <input
                  aria-label={label}
                  type="color"
                  value={value[key]}
                  onChange={(e) => patch({ [key]: e.target.value })}
                  className="mt-2 h-9 w-full rounded border border-input"
                />
              </label>
            ))}
          </div>
          <SettingToggle
            label="Subtle decorative elements"
            checked={value.decorations}
            onChange={(decorations) => patch({ decorations })}
          />
          <TypographySettings value={value} onChange={onChange} />
        </div>
      </details>
      <details className="rounded-2xl border border-border bg-card p-5">
        <summary className="cursor-pointer font-semibold">Advanced settings</summary>
        <div className="mt-4 grid gap-4 sm:grid-cols-2">
          <SettingSelect
            label="Text density"
            disabled={testMode}
            value={value.density}
            options={["Minimal", "Balanced", "Detailed"]}
            onChange={(density) => patch({ density: density as SlideCustomization["density"] })}
          />
          <SettingSelect
            label="Content detail level"
            disabled={testMode}
            value={value.detail}
            options={["Concise", "Standard", "Comprehensive"]}
            onChange={(detail) => patch({ detail: detail as SlideCustomization["detail"] })}
          />
          <SettingToggle
            label="Generate relevant images with AI"
            checked={value.generateImages}
            onChange={(generateImages) =>
              patch({
                generateImages,
                elements:
                  generateImages && !value.elements.includes("Images")
                    ? [...value.elements, "Images"]
                    : value.elements,
              })
            }
            disabled={testMode}
          />
          <SettingToggle
            label="Generate editable diagrams"
            checked={value.generateDiagrams}
            onChange={(generateDiagrams) => patch({ generateDiagrams })}
          />
          <SettingToggle
            label="Render formulas and equations"
            checked={value.renderFormulas}
            onChange={(renderFormulas) => patch({ renderFormulas })}
          />
          <p className="text-xs text-muted-foreground">
            AI images use additional credits and are generated only when relevant. Uploaded images
            can always be added in the editor.
          </p>
        </div>
      </details>
      <div className="rounded-2xl border border-primary/20 bg-primary/5 p-5 space-y-3">
        <div className="flex items-center gap-2 font-semibold">
          <Sparkles className="size-4 text-primary" />
          MCQ Presentation Mode
        </div>
        <SettingToggle
          label="Enable MCQ Presentation Mode"
          checked={testMode || value.mcqMode}
          disabled={testMode}
          onChange={(mcqMode) => patch({ mcqMode })}
        />
        <p className="text-xs text-muted-foreground">
          One question, four options, no answers, explanations, highlights or answer keys. In AI
          modes, optional opening/final slides are included within the requested total; Test mode
          adds them around the original questions.
        </p>
        <div className="grid gap-3 sm:grid-cols-3">
          <SettingToggle
            label="Add separate question title slide"
            disabled={!testMode && !value.mcqMode}
            checked={value.questionTitle}
            onChange={(questionTitle) => patch({ questionTitle })}
          />
          <SettingToggle
            label="Add chapter introduction slide"
            disabled={!testMode && !value.mcqMode}
            checked={value.chapterIntro}
            onChange={(chapterIntro) => patch({ chapterIntro })}
          />
          <SettingToggle
            label="Add final thank-you slide"
            disabled={!testMode && !value.mcqMode}
            checked={value.thankYou}
            onChange={(thankYou) => patch({ thankYou })}
          />
        </div>
      </div>
    </section>
  );
}
