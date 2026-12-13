import { useEffect, useRef, useState } from "react";
import { makePptBackground, pptFont } from "@/lib/mcq-ppt";
import type { QuestionLayout } from "@/lib/mcq-ppt-model";
import { prepareAiSlide, type PreparedAiSlide } from "@/lib/ai-ppt";
import type { AiPresentationDocument, AiSlide } from "@/lib/ai-ppt-model";

const WIDTH = 1280;
const HEIGHT = 720;
const PX = WIDTH / 13.333333;

export function AiPptSlidePreview({
  slide,
  document,
  slideNumber,
}: {
  slide: AiSlide;
  document: AiPresentationDocument;
  slideNumber: number;
}) {
  const container = useRef<HTMLDivElement>(null);
  const [scale, setScale] = useState(0.5);
  const [prepared, setPrepared] = useState<PreparedAiSlide | null>(null);
  const [error, setError] = useState("");
  const [background] = useState(() => makePptBackground());

  useEffect(() => {
    const node = container.current;
    if (!node) return;
    const observer = new ResizeObserver(([entry]) => {
      if (entry) setScale(entry.contentRect.width / WIDTH);
    });
    observer.observe(node);
    return () => observer.disconnect();
  }, []);

  useEffect(() => {
    let active = true;
    setError("");
    prepareAiSlide(slide)
      .then((result) => {
        if (active) setPrepared(result);
      })
      .catch((reason: unknown) => {
        if (active) setError(reason instanceof Error ? reason.message : "This slide cannot fit.");
      });
    return () => {
      active = false;
    };
  }, [slide]);

  const metrics = prepared?.metrics;
  return (
    <div
      ref={container}
      className="relative w-full aspect-video overflow-hidden rounded-xl border border-border bg-card shadow-sm"
    >
      <div
        className="absolute left-0 top-0 origin-top-left ppt-slide"
        style={{
          width: WIDTH,
          height: HEIGHT,
          transform: `scale(${scale})`,
          backgroundImage: `url(${background})`,
          backgroundSize: "100% 100%",
        }}
      >
        {slide.layout === "mcq" && prepared?.mcq ? (
          <McqPreview slide={slide} layout={prepared.mcq} />
        ) : (
          <>
            {slide.layout === "cover" ? (
              <div
                className="absolute"
                style={{ left: 0.85 * PX, top: 1.15 * PX, width: 11.45 * PX }}
              >
                <span
                  className="inline-block rounded-md px-5 py-2 text-xs font-bold uppercase"
                  style={{
                    color: "var(--ppt-paper)",
                    background: "var(--ppt-red)",
                    fontSize: (12 * PX) / 72,
                  }}
                >
                  {document.subject || "Presentation"}
                </span>
                <h2
                  className="mt-8 font-bold whitespace-pre-wrap break-words ppt-heading"
                  style={{
                    width: 11.45 * PX,
                    maxHeight: 2 * PX,
                    fontSize: ((metrics?.titleSize ?? 38) * PX) / 72,
                    lineHeight: 1.12,
                    fontFamily: pptFont(slide.title),
                    overflow: "hidden",
                  }}
                >
                  {slide.title}
                </h2>
                <p
                  className="mt-9 whitespace-pre-wrap break-words ppt-ink"
                  style={{
                    width: 10.9 * PX,
                    maxHeight: 1.15 * PX,
                    fontSize: (Math.min(24, metrics?.bodySize ?? 22) * PX) / 72,
                    lineHeight: 1.3,
                    overflow: "hidden",
                  }}
                >
                  {slide.bullets.filter(Boolean).join("  •  ") ||
                    [document.classLevel, document.language].filter(Boolean).join("  •  ")}
                </p>
              </div>
            ) : (
              <>
                <div
                  className="absolute"
                  style={{
                    left: 0.72 * PX,
                    top: 0.61 * PX,
                    width: 0.08 * PX,
                    height: 0.66 * PX,
                    background: "var(--ppt-red)",
                  }}
                />
                <h2
                  className="absolute flex items-center font-bold whitespace-pre-wrap break-words ppt-heading"
                  style={{
                    left: 0.96 * PX,
                    top: 0.53 * PX,
                    width: 10.85 * PX,
                    height: 0.98 * PX,
                    fontSize: ((metrics?.titleSize ?? 30) * PX) / 72,
                    lineHeight: 1.12,
                    fontFamily: pptFont(slide.title),
                    overflow: "hidden",
                  }}
                >
                  {slide.title}
                </h2>
                <span
                  className="absolute font-bold"
                  style={{
                    left: 12 * PX,
                    top: 0.68 * PX,
                    width: 0.55 * PX,
                    color: "var(--ppt-blue)",
                    fontSize: (14 * PX) / 72,
                  }}
                >
                  {String(slideNumber).padStart(2, "0")}
                </span>
                <ul
                  className="absolute list-disc pl-8 whitespace-pre-wrap break-words ppt-ink"
                  style={{
                    left: 0.83 * PX,
                    top: 1.78 * PX,
                    width:
                      (slide.layout === "split" || slide.layout === "diagram" || slide.imageData
                        ? 5.72
                        : 11.3) * PX,
                    height: 4.72 * PX,
                    fontSize: ((metrics?.bodySize ?? 20) * PX) / 72,
                    lineHeight: 1.25,
                    fontFamily: pptFont(slide.bullets.join(" ")),
                    overflow: "hidden",
                  }}
                >
                  {slide.bullets.filter(Boolean).map((point, index) => (
                    <li key={index} className="mb-3">
                      {point}
                    </li>
                  ))}
                </ul>
                {slide.imageData ? (
                  <div
                    className="absolute rounded-xl border bg-card p-3 shadow-sm"
                    style={{
                      left: 7.12 * PX,
                      top: 1.72 * PX,
                      width: 5.35 * PX,
                      height: 4.78 * PX,
                      borderColor: "var(--ppt-blue)",
                    }}
                  >
                    <img
                      src={slide.imageData}
                      alt="Slide visual"
                      className="w-full h-full object-contain"
                    />
                  </div>
                ) : slide.layout === "split" || slide.layout === "diagram" ? (
                  <DiagramPreview labels={slide.diagram} />
                ) : null}
              </>
            )}
          </>
        )}
        {error && (
          <div
            className="absolute inset-x-16 bottom-10 rounded-lg bg-destructive/10 px-5 py-3 text-destructive"
            style={{ fontSize: (16 * PX) / 72 }}
          >
            {error}
          </div>
        )}
      </div>
    </div>
  );
}

function DiagramPreview({ labels }: { labels: string[] }) {
  const items = labels.filter(Boolean).slice(0, 5);
  return (
    <div
      className="absolute flex flex-col gap-3"
      style={{ left: 7.35 * PX, top: 1.85 * PX, width: 5.05 * PX, height: 4.55 * PX }}
    >
      {(items.length ? items : ["Key idea"]).map((label, index) => (
        <div
          key={index}
          className="flex flex-1 min-h-0 items-center gap-3 rounded-xl border bg-card px-4 shadow-sm"
          style={{ borderColor: index === 0 ? "var(--ppt-red)" : "var(--ppt-blue)" }}
        >
          <span
            className="grid size-8 shrink-0 place-items-center rounded-full font-bold"
            style={{
              color: "var(--ppt-paper)",
              background: index === 0 ? "var(--ppt-red)" : "var(--ppt-blue)",
              fontSize: (13 * PX) / 72,
            }}
          >
            {index + 1}
          </span>
          <span
            className="font-bold break-words ppt-heading"
            style={{ fontSize: (18 * PX) / 72, lineHeight: 1.15 }}
          >
            {label}
          </span>
        </div>
      ))}
    </div>
  );
}

function McqPreview({ slide, layout }: { slide: AiSlide; layout: QuestionLayout }) {
  const text = (block: QuestionLayout["question"], heading = false) => (
    <div
      className={`absolute whitespace-pre-wrap break-words ${heading ? "ppt-heading" : "ppt-ink"}`}
      style={{
        left: block.x * PX,
        top: (block.y + 0.07) * PX,
        width: block.w * PX,
        height: block.h * PX,
        fontSize: (block.size * PX) / 72,
        lineHeight: 1.15,
        fontWeight: block.bold ? 700 : 400,
        fontFamily: pptFont(block.text),
        overflow: "hidden",
      }}
    >
      {block.lines.join("\n")}
    </div>
  );
  return (
    <>
      <div
        className="absolute font-bold ppt-heading"
        style={{ left: 0.78 * PX, top: 0.42 * PX, fontSize: (32 * PX) / 72 }}
      >
        Q.{slide.questionNumber}
      </div>
      {text(layout.question, true)}
      {layout.options.map((option, index) => (
        <div key={index}>
          <div
            className="absolute ppt-option"
            style={{
              left: 0.78 * PX,
              top: option.y * PX,
              width: 11.8 * PX,
              height: option.h * PX,
              borderRadius: 10,
            }}
          />
          <div
            className="absolute ppt-label grid place-items-center font-bold"
            style={{
              left: 0.78 * PX,
              top: option.y * PX,
              width: 0.8 * PX,
              height: option.h * PX,
              fontSize: (28 * PX) / 72,
              borderRadius: 10,
            }}
          >
            {String.fromCharCode(65 + index)}
          </div>
          {text(option)}
        </div>
      ))}
    </>
  );
}
