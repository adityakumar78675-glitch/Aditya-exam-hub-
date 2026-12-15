import { useEffect, useRef, useState } from "react";
import { useServerFn } from "@tanstack/react-start";
import { Bot, Loader2, Send, Sparkles } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Textarea } from "@/components/ui/textarea";
import { regenerateAiPresentationSlide } from "@/lib/ai-ppt.functions";
import { explainAiPresentationSlide, planPresentationChanges } from "@/lib/ai-ppt-doc.functions";
import { customizationSchema, defaultCustomization } from "@/lib/ai-ppt-customization";
import { createSlideId, type AiPresentationDocument, type AiSlide } from "@/lib/ai-ppt-model";
import {
  AI_EXPLANATION_LABEL,
  applyAssistantDesign,
  designHasChanges,
  emptySourceData,
  explanationLevels,
  pageTextForMode,
  replaceSlideContent,
  resolveAssistantTargets,
  type AssistantMessage,
  type AssistantScope,
  type ExplanationLevel,
} from "@/lib/ai-ppt-source";
import { SettingSelect } from "./AiPptSettings";

type Props = {
  value: AiPresentationDocument;
  onChange: (value: AiPresentationDocument) => void;
  currentId: string;
  selection: readonly string[];
  disabled: boolean;
  onBusy: (busy: boolean) => void;
};

const numbersOf = (document: AiPresentationDocument, ids: readonly string[]) =>
  document.slides.map((slide, index) => (ids.includes(slide.id) ? index + 1 : 0)).filter(Boolean);

export function AiPptAssistant({ value, onChange, currentId, selection, disabled, onBusy }: Props) {
  const plan = useServerFn(planPresentationChanges);
  const regenerate = useServerFn(regenerateAiPresentationSlide);
  const explain = useServerFn(explainAiPresentationSlide);
  const latest = useRef(value);
  latest.current = value;
  const [text, setText] = useState("");
  const [working, setWorking] = useState("");
  const [level, setLevel] = useState<ExplanationLevel>(value.source?.explanationLevel ?? "Medium");
  const log = useRef<HTMLDivElement>(null);
  const messages = value.source?.chat ?? [];
  useEffect(() => {
    log.current?.scrollTo({ top: log.current.scrollHeight });
  }, [messages.length, working]);

  const commit = (next: AiPresentationDocument) => {
    latest.current = next;
    onChange(next);
  };
  const say = (message: AssistantMessage) => {
    const document = latest.current;
    const source = document.source ?? emptySourceData();
    commit({ ...document, source: { ...source, chat: [...source.chat, message].slice(-40) } });
  };

  async function rewriteSlides(ids: readonly string[], instruction: string, restructure: boolean) {
    const done: number[] = [];
    const skipped: number[] = [];
    for (const [position, id] of ids.entries()) {
      const document = latest.current;
      const index = document.slides.findIndex((slide) => slide.id === id);
      const slide = document.slides[index];
      if (!slide) continue;
      if (document.sourceMode === "test" && slide.layout === "mcq") {
        skipped.push(index + 1);
        continue;
      }
      setWorking(`Updating slide ${index + 1} (${position + 1} of ${ids.length})…`);
      const settings = customizationSchema.parse(
        slide.customization ?? document.customization ?? defaultCustomization(),
      );
      const mcq = slide.layout === "mcq";
      const free = restructure && !mcq;
      const result = await regenerate({
        data: {
          presentationTitle: document.title,
          subject: document.subject,
          classLevel: document.classLevel,
          language: document.language,
          sourceMode: document.sourceMode === "test" ? "topic" : document.sourceMode,
          instruction,
          allowRestructure: free,
          customization: {
            ...settings,
            layout:
              free || slide.layout === "cover" || slide.layout === "content"
                ? "auto"
                : slide.layout,
            mcqMode: mcq,
            preferredTypes: free ? [] : slide.slideType ? [slide.slideType] : settings.preferredTypes,
            automaticTypes: free || !slide.slideType,
            generateDiagrams: free ? true : settings.generateDiagrams,
            elements: free
              ? [
                  ...new Set([
                    ...settings.elements,
                    "Main Explanation" as const,
                    "Key Points" as const,
                    "Tables" as const,
                    "Diagrams" as const,
                    "Flowcharts" as const,
                  ]),
                ]
              : settings.elements,
          },
          slide: {
            title: slide.title,
            bullets: slide.bullets.slice(0, 8),
            layout: slide.layout,
            diagram: slide.diagram.slice(0, 5),
            slideType: slide.slideType,
            blocks: slide.blocks?.slice(0, 8),
            table: slide.table,
            options: slide.options,
          },
        },
      });
      commit(replaceSlideContent(latest.current, id, result));
      done.push(index + 1);
    }
    return { done, skipped };
  }

  async function addExplanations(ids: readonly string[], explanationLevel: ExplanationLevel) {
    const done: number[] = [];
    const skipped: number[] = [];
    for (const [position, id] of ids.entries()) {
      const document = latest.current;
      const index = document.slides.findIndex((slide) => slide.id === id);
      const slide = document.slides[index];
      if (!slide) continue;
      if (slide.layout === "mcq" || slide.layout === "cover" || slide.origin === "ai") {
        skipped.push(index + 1);
        continue;
      }
      setWorking(`Explaining slide ${index + 1} (${position + 1} of ${ids.length})…`);
      const settings = customizationSchema.parse(
        slide.customization ?? document.customization ?? defaultCustomization(),
      );
      const result = await explain({
        data: {
          presentationTitle: document.title,
          subject: document.subject,
          classLevel: document.classLevel,
          language: document.language,
          level: explanationLevel,
          grounded: document.sourceMode !== "topic",
          customization: settings,
          slide: {
            title: slide.title,
            bullets: slide.bullets.slice(0, 8),
            layout: slide.layout,
            slideType: slide.slideType,
            subtitle: slide.subtitle,
            blocks: slide.blocks?.slice(0, 8),
            table: slide.table,
            diagram: slide.diagram.slice(0, 5),
          },
        },
      });
      const explanation: AiSlide = {
        ...result,
        id: createSlideId(),
        subtitle: AI_EXPLANATION_LABEL,
        origin: "ai",
        sourcePages: slide.sourcePages,
        customization: {
          ...settings,
          elements: [
            ...new Set([...(result.customization?.elements ?? settings.elements), "Subtitle" as const]),
          ],
        },
      };
      const current = latest.current;
      const at = current.slides.findIndex((item) => item.id === id);
      const slides = [...current.slides];
      slides.splice(at + 1, 0, explanation);
      commit({ ...current, slides });
      done.push(index + 1);
    }
    return { done, skipped };
  }

  async function guarded(task: () => Promise<void>) {
    setWorking("Thinking…");
    onBusy(true);
    try {
      await task();
    } catch (error) {
      const message = error instanceof Error ? error.message : "The assistant could not finish.";
      say({
        role: "assistant",
        text: `${message} Slides already updated were kept; nothing else was changed.`,
      });
      toast.error(message);
    } finally {
      setWorking("");
      onBusy(false);
    }
  }

  function send(forced?: AssistantScope) {
    const request = text.trim();
    if (!request || working) return;
    setText("");
    say({ role: "user", text: forced ? `[${forced} slide${forced === "current" ? "" : "s"}] ${request}` : request });
    void guarded(async () => {
      const document = latest.current;
      const settings = customizationSchema.parse(
        document.slides.find((slide) => slide.id === currentId)?.customization ??
          document.customization ??
          defaultCustomization(),
      );
      const result = await plan({
        data: {
          context: "edit",
          messages: (document.source?.chat ?? []).slice(-12).map((message) => ({
            role: message.role,
            text: message.text.slice(0, 3000),
          })),
          presentation: {
            title: document.title.slice(0, 200),
            subject: document.subject.slice(0, 100),
            classLevel: document.classLevel.slice(0, 100),
            language: document.language,
            sourceName: (document.sourceName ?? "").slice(0, 240),
            sourceExcerpt: (document.source?.pages ?? [])
              .map((page) => pageTextForMode(page, document.source?.annotationMode ?? "printed"))
              .join("\n")
              .slice(0, 4000),
            totalSlides: document.slides.length,
            currentSlide: document.slides.findIndex((slide) => slide.id === currentId) + 1,
            selectedSlides: numbersOf(document, selection),
            outline: document.slides.slice(0, 400).map((slide, index) => ({
              n: index + 1,
              title: slide.title.slice(0, 140),
              type: (slide.slideType ?? slide.layout).slice(0, 60),
            })),
            template: settings.template,
            background: settings.background,
          },
        },
      });
      const wantsChange =
        designHasChanges(result.design) ||
        !!result.contentInstruction.trim() ||
        result.explanations !== "none";
      const target = resolveAssistantTargets(
        result,
        latest.current.slides,
        currentId,
        selection,
        forced,
      );
      if (!wantsChange || !target.ids.length) {
        say({
          role: "assistant",
          text: [result.reply, wantsChange ? target.problem : ""].filter(Boolean).join(" "),
        });
        return;
      }
      const notes: string[] = [];
      const numbers = numbersOf(latest.current, target.ids);
      if (designHasChanges(result.design)) {
        commit(applyAssistantDesign(latest.current, target.ids, result.design));
        notes.push(`Design updated on slide${numbers.length === 1 ? "" : "s"} ${numbers.join(", ")}.`);
      }
      if (result.contentInstruction.trim()) {
        const outcome = await rewriteSlides(
          target.ids,
          result.contentInstruction.trim(),
          result.restructure,
        );
        if (outcome.done.length) notes.push(`Content rewritten on slide${outcome.done.length === 1 ? "" : "s"} ${outcome.done.join(", ")}.`);
        if (outcome.skipped.length)
          notes.push(`Original test questions on slide${outcome.skipped.length === 1 ? "" : "s"} ${outcome.skipped.join(", ")} were not rewritten.`);
      }
      if (result.explanations !== "none") {
        const outcome = await addExplanations(target.ids, result.explanations);
        if (outcome.done.length) notes.push(`Explanation slides added after slide${outcome.done.length === 1 ? "" : "s"} ${outcome.done.join(", ")}.`);
      }
      const untouched = latest.current.slides.length - target.ids.length;
      say({
        role: "assistant",
        text: `${result.reply} ${notes.join(" ")}${untouched > 0 && !notes.some((n) => n.startsWith("Explanation")) ? ` No other slides were changed.` : ""}`,
      });
    });
  }

  function explainScope(scope: AssistantScope) {
    if (working) return;
    const target = resolveAssistantTargets(
      { scope, slideNumbers: [] },
      latest.current.slides,
      currentId,
      selection,
    );
    if (!target.ids.length) {
      toast.error(target.problem ?? "No slides to explain.");
      return;
    }
    void guarded(async () => {
      const outcome = await addExplanations(target.ids, level);
      say({
        role: "assistant",
        text: outcome.done.length
          ? `${level} explanation slides, labelled “${AI_EXPLANATION_LABEL}”, were added after slide${outcome.done.length === 1 ? "" : "s"} ${outcome.done.join(", ")}. The original slides were not changed.${outcome.skipped.length ? ` Skipped (question, cover or explanation slides): ${outcome.skipped.join(", ")}.` : ""}`
          : "Question slides, covers and explanation slides are not explained, so nothing was added.",
      });
    });
  }

  const blocked = disabled || !!working;
  return (
    <div className="grid gap-4 lg:grid-cols-[minmax(0,1fr)_300px]">
      <div className="space-y-3">
        <div
          ref={log}
          role="log"
          aria-label="AI Presentation Assistant conversation"
          className="h-56 overflow-y-auto rounded-xl border border-border bg-muted/40 p-3 space-y-2"
        >
          {!messages.length && (
            <p className="text-sm text-muted-foreground">
              Tell me what to change in English, Hindi or Hinglish — for example “Sabhi slides ka
              font bada kar do”, “Slide 5 ko diagram-based bana do” or “Make all headings blue”. I
              already know this presentation and its source document.
            </p>
          )}
          {messages.map((message, index) => (
            <div
              key={index}
              className={`max-w-[85%] rounded-xl px-3 py-2 text-sm whitespace-pre-wrap ${message.role === "user" ? "ml-auto bg-primary text-primary-foreground" : "bg-card border border-border"}`}
            >
              {message.text}
            </div>
          ))}
          {working && (
            <div className="flex items-center gap-2 text-sm text-muted-foreground" role="status">
              <Loader2 className="size-4 animate-spin" />
              {working}
            </div>
          )}
        </div>
        <Textarea
          aria-label="Message the AI Presentation Assistant"
          rows={2}
          maxLength={2000}
          placeholder="Describe the change you want…"
          value={text}
          disabled={blocked}
          onChange={(event) => setText(event.target.value)}
          onKeyDown={(event) => {
            if (event.key === "Enter" && !event.shiftKey) {
              event.preventDefault();
              send();
            }
          }}
        />
        <div className="flex flex-wrap gap-2">
          <Button size="sm" disabled={blocked || !text.trim()} onClick={() => send()}>
            <Send className="size-4" />
            Send
          </Button>
          <Button
            size="sm"
            variant="outline"
            disabled={blocked || !text.trim()}
            onClick={() => send("current")}
          >
            Update Current Slide Only
          </Button>
          <Button
            size="sm"
            variant="outline"
            disabled={blocked || !text.trim() || !selection.length}
            onClick={() => send("selected")}
          >
            Update Selected Slides ({selection.length})
          </Button>
          <Button
            size="sm"
            variant="outline"
            disabled={blocked || !text.trim()}
            onClick={() => send("all")}
          >
            Update All Slides
          </Button>
        </div>
        <p className="text-xs text-muted-foreground">
          Send lets the assistant work out which slides you mean and asks if it is unclear. The
          three Update buttons apply your message to exactly those slides and nothing else.
        </p>
      </div>
      <div className="rounded-xl border border-border p-3 space-y-3">
        <h4 className="flex items-center gap-2 text-sm font-semibold">
          <Sparkles className="size-4 text-primary" />
          Generate Detailed Explanation
        </h4>
        <p className="text-xs text-muted-foreground">
          Adds a separate, clearly labelled AI explanation slide after each chosen slide. Original
          slides stay untouched.
        </p>
        <SettingSelect
          label="Explanation length"
          value={level}
          options={explanationLevels}
          onChange={(next) => setLevel(next as ExplanationLevel)}
          disabled={blocked}
        />
        <div className="grid gap-2">
          <Button size="sm" variant="secondary" disabled={blocked} onClick={() => explainScope("current")}>
            <Bot className="size-4" />
            Explain current slide
          </Button>
          <Button
            size="sm"
            variant="secondary"
            disabled={blocked || !selection.length}
            onClick={() => explainScope("selected")}
          >
            Explain selected slides ({selection.length})
          </Button>
          <Button size="sm" variant="secondary" disabled={blocked} onClick={() => explainScope("all")}>
            Explain all slides
          </Button>
        </div>
      </div>
    </div>
  );
}
