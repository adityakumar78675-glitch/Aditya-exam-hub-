import { useEffect, useRef, useState } from "react";
import { Loader2, Send, Upload } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import {
  annotationLabels,
  annotationModes,
  explanationLevels,
  preservationHelp,
  preservationLabels,
  preservationModes,
  type AnnotationMode,
  type AssistantMessage,
  type ExplanationLevel,
  type PreservationMode,
} from "@/lib/ai-ppt-source";

export type DocumentSettings = {
  annotationMode: AnnotationMode;
  preservation: PreservationMode;
  explanationLevel: ExplanationLevel;
  rightsConfirmed: boolean;
  autoCount: boolean;
  deepScan: boolean;
};

export function SourceFilePicker({
  id,
  file,
  accept,
  title,
  hint,
  disabled,
  onFile,
}: {
  id: string;
  file: File | null;
  accept: string;
  title: string;
  hint: string;
  disabled: boolean;
  onFile: (file: File | null) => void;
}) {
  return (
    <div className="space-y-2">
      <label
        htmlFor={id}
        className={`flex flex-col items-center justify-center rounded-xl border border-dashed border-primary/40 bg-primary/5 px-5 py-7 text-center ${disabled ? "opacity-60" : "cursor-pointer hover:bg-primary/10"}`}
      >
        <Upload className="size-7 text-primary" />
        <span className="mt-2 font-medium break-all">{file ? file.name : title}</span>
        <span className="mt-1 text-xs text-muted-foreground">{hint}</span>
      </label>
      <input
        id={id}
        aria-label={title}
        type="file"
        accept={accept}
        disabled={disabled}
        className="hidden"
        onChange={(event) => {
          onFile(event.target.files?.[0] ?? null);
          event.target.value = "";
        }}
      />
      {file && (
        <Button size="sm" variant="ghost" disabled={disabled} onClick={() => onFile(null)}>
          Remove file
        </Button>
      )}
    </div>
  );
}

export function DocumentOptions({
  value,
  onChange,
  book,
  lockPreservation,
  disabled,
}: {
  value: DocumentSettings;
  onChange: (value: DocumentSettings) => void;
  book: boolean;
  lockPreservation: boolean;
  disabled: boolean;
}) {
  const faithfulBlocked = book && !value.rightsConfirmed;
  return (
    <div className="space-y-5 rounded-xl border border-border p-4">
      <fieldset disabled={disabled} className="space-y-2">
        <legend className="text-sm font-semibold">Handwritten annotation filter</legend>
        {annotationModes.map((mode) => (
          <label key={mode} className="flex items-start gap-2 text-sm">
            <input
              type="radio"
              name="annotation-mode"
              className="mt-1"
              checked={value.annotationMode === mode}
              onChange={() => onChange({ ...value, annotationMode: mode })}
            />
            {annotationLabels[mode]}
          </label>
        ))}
        <p className="text-xs text-muted-foreground">
          Printed text that is highlighted or underlined is always kept. Where handwriting overlaps
          print or cannot be read with confidence, the page is flagged for your review instead of
          guessed.
        </p>
        <label className="flex items-start gap-2 text-sm">
          <input
            type="checkbox"
            className="mt-1"
            checked={value.deepScan}
            onChange={(event) => onChange({ ...value, deepScan: event.target.checked })}
          />
          Scan every PDF page visually (slower; use for PDFs where pen marks were saved into the
          page)
        </label>
      </fieldset>
      {!lockPreservation && (
        <fieldset disabled={disabled} className="space-y-2">
          <legend className="text-sm font-semibold">Content preservation mode</legend>
          {book && (
            <label className="flex items-start gap-2 rounded-lg bg-muted p-3 text-sm">
              <input
                type="checkbox"
                className="mt-1"
                checked={value.rightsConfirmed}
                onChange={(event) =>
                  onChange({
                    ...value,
                    rightsConfirmed: event.target.checked,
                    preservation:
                      !event.target.checked && value.preservation === "faithful"
                        ? "smart"
                        : value.preservation,
                  })
                }
              />
              I own this book or have permission to reproduce its text. (Without this, the AI
              writes faithful summaries and original study notes instead of copying the book.)
            </label>
          )}
          {preservationModes.map((mode) => (
            <label
              key={mode}
              className={`flex items-start gap-2 text-sm ${mode === "faithful" && faithfulBlocked ? "opacity-50" : ""}`}
            >
              <input
                type="radio"
                name="preservation-mode"
                className="mt-1"
                disabled={mode === "faithful" && faithfulBlocked}
                checked={value.preservation === mode}
                onChange={() =>
                  onChange({
                    ...value,
                    preservation: mode,
                    autoCount: mode === "faithful" ? true : value.autoCount,
                  })
                }
              />
              <span>
                <span className="font-medium">{preservationLabels[mode]}</span>
                <span className="block text-xs text-muted-foreground">{preservationHelp[mode]}</span>
              </span>
            </label>
          ))}
        </fieldset>
      )}
      {(lockPreservation || value.preservation === "explain") && (
        <label className="block space-y-2 text-sm font-medium">
          <span>Explanation level</span>
          <select
            aria-label="Explanation level"
            disabled={disabled}
            value={value.explanationLevel}
            onChange={(event) =>
              onChange({ ...value, explanationLevel: event.target.value as ExplanationLevel })
            }
            className="h-10 w-full rounded-lg border border-input bg-background px-3 text-sm"
          >
            {explanationLevels.map((level) => (
              <option key={level} value={level}>
                {level} Explanation
              </option>
            ))}
          </select>
        </label>
      )}
      <label className="flex items-start gap-2 text-sm">
        <input
          type="checkbox"
          className="mt-1"
          disabled={disabled}
          checked={value.autoCount}
          onChange={(event) => onChange({ ...value, autoCount: event.target.checked })}
        />
        Let the document decide the number of slides (recommended for faithful conversion, so
        nothing is squeezed out)
      </label>
    </div>
  );
}

export function PreferencePanel({
  value,
  onChange,
  disabled,
}: {
  value: string;
  onChange: (value: string) => void;
  disabled: boolean;
}) {
  return (
    <section className="rounded-2xl border border-border bg-card p-5 shadow-sm space-y-2">
      <Label htmlFor="ai-preferences" className="text-base font-bold">
        Tell AI How You Want Your PPT
      </Label>
      <Textarea
        id="ai-preferences"
        className="min-h-32"
        maxLength={2500}
        disabled={disabled}
        placeholder={
          "Make this presentation in Hindi.\nUse the old Aditya Exam Edge theme.\nDo not remove any important definitions.\nMake the text large.\nKeep each topic in a separate slide.\nDo not use dark backgrounds."
        }
        value={value}
        onChange={(event) => onChange(event.target.value)}
      />
      <p className="text-xs text-muted-foreground">
        These instructions take priority over the settings below (language, theme, font size,
        density, background). They cannot override the slide format, source accuracy or the
        no-answers rule for test questions.
      </p>
    </section>
  );
}

export function CreateChat({
  messages,
  busy,
  ready,
  disabled,
  onSend,
}: {
  messages: AssistantMessage[];
  busy: boolean;
  ready: boolean;
  disabled: boolean;
  onSend: (text: string) => void;
}) {
  const [text, setText] = useState("");
  const log = useRef<HTMLDivElement>(null);
  useEffect(() => {
    log.current?.scrollTo({ top: log.current.scrollHeight });
  }, [messages.length, busy]);
  const submit = () => {
    if (!text.trim() || busy || disabled) return;
    onSend(text.trim());
    setText("");
  };
  return (
    <div className="space-y-3">
      <div
        ref={log}
        role="log"
        aria-label="AI Presentation Assistant conversation"
        className="h-64 overflow-y-auto rounded-xl border border-border bg-muted/40 p-3 space-y-2"
      >
        {!messages.length && (
          <p className="text-sm text-muted-foreground">
            Chat with the AI Presentation Assistant in English, Hindi or Hinglish. For example:
            “Class 12 Physics ke Electric Charges chapter par 15 slides ka Hindi PPT bana do, har
            topic detail mein.” You can also attach a PDF or PowerPoint above and say “Is PDF ko
            Hindi mein PPT bana do.”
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
        {busy && (
          <div className="flex items-center gap-2 text-sm text-muted-foreground" role="status">
            <Loader2 className="size-4 animate-spin" />
            Thinking…
          </div>
        )}
      </div>
      <div className="flex gap-2">
        <Textarea
          aria-label="Message the AI Presentation Assistant"
          rows={2}
          maxLength={2000}
          disabled={disabled}
          placeholder="Describe the presentation you want…"
          value={text}
          onChange={(event) => setText(event.target.value)}
          onKeyDown={(event) => {
            if (event.key === "Enter" && !event.shiftKey) {
              event.preventDefault();
              submit();
            }
          }}
        />
        <Button disabled={busy || disabled || !text.trim()} onClick={submit}>
          <Send className="size-4" />
          Send
        </Button>
      </div>
      <p className="text-xs text-muted-foreground">
        {ready
          ? "The assistant has what it needs. Press “Generate with AI” below, or keep chatting to refine."
          : "The Generate button unlocks once the assistant knows the topic or has a document."}
      </p>
    </div>
  );
}
