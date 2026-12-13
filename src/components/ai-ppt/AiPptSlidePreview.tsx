import { useEffect, useState } from "react";
import { createAiMeasure } from "@/lib/ai-ppt";
import { createSlideScene, type SlideScene } from "@/lib/ai-ppt-scene";
import {
  AI_PPT_HEIGHT,
  AI_PPT_WIDTH,
  type AiPresentationDocument,
  type AiSlide,
} from "@/lib/ai-ppt-model";

export function AiPptSlidePreview({
  slide,
  document,
  slideNumber,
}: {
  slide: AiSlide;
  document: AiPresentationDocument;
  slideNumber: number;
}) {
  const [scene, setScene] = useState<SlideScene | null>(null);
  const [error, setError] = useState("");
  useEffect(() => {
    let active = true;
    setError("");
    const settings = slide.customization ?? document.customization;
    createAiMeasure(
      settings?.fontFamily,
      settings ? [settings.headingFont, settings.questionFont, settings.optionFont] : [],
    )
      .then((measure) => createSlideScene(slide, slideNumber, measure, document.customization))
      .then((result) => {
        if (active) setScene(result);
      })
      .catch((reason: unknown) => {
        if (active) setError(reason instanceof Error ? reason.message : "Cannot fit this slide.");
      });
    return () => {
      active = false;
    };
  }, [slide, slideNumber, document.customization]);
  const px = 96;
  return (
    <div
      className="relative aspect-video w-full overflow-hidden rounded-xl border border-border bg-card shadow-sm"
      data-testid="slide-preview"
    >
      {scene && (
        <svg
          role="img"
          aria-label={`Slide ${slideNumber}: ${slide.title}`}
          viewBox={`0 0 ${AI_PPT_WIDTH * px} ${AI_PPT_HEIGHT * px}`}
          className="h-full w-full"
        >
          <rect width="100%" height="100%" fill={`#${scene.background}`} />
          {scene.items.map((item, index) => {
            const x = item.x * px,
              y = item.y * px,
              w = item.w * px,
              h = item.h * px;
            if (item.kind === "image")
              return (
                <image
                  key={index}
                  href={item.data}
                  x={x}
                  y={y}
                  width={w}
                  height={h}
                  preserveAspectRatio="xMidYMid meet"
                />
              );
            if (item.kind === "shape") {
              const props = {
                fill: `#${item.fill}`,
                stroke: `#${item.stroke}`,
                strokeWidth: item.shape === "line" ? 2.67 : 1.07,
                fillOpacity: 1 - (item.transparency ?? 0) / 100,
              };
              if (item.shape === "line")
                return <line key={index} x1={x} y1={y} x2={x + w} y2={y + h} {...props} />;
              if (item.shape === "ellipse")
                return (
                  <ellipse
                    key={index}
                    cx={x + w / 2}
                    cy={y + h / 2}
                    rx={w / 2}
                    ry={h / 2}
                    {...props}
                  />
                );
              return (
                <rect
                  key={index}
                  x={x}
                  y={y}
                  width={w}
                  height={h}
                  rx={item.shape === "roundRect" ? 8 : 0}
                  {...props}
                />
              );
            }
            const fontSize = (item.size * px) / 72;
            const tx = item.align === "center" ? x + w / 2 : item.align === "right" ? x + w : x;
            return (
              <text
                key={index}
                x={tx}
                y={y}
                fill={`#${item.color}`}
                fontSize={fontSize}
                fontFamily={item.font}
                fontWeight={item.bold ? 700 : 400}
                textAnchor={
                  item.align === "center" ? "middle" : item.align === "right" ? "end" : "start"
                }
              >
                {item.text.split("\n").map((line, li) => (
                  <tspan key={li} x={tx} y={y + fontSize * (1 + li * 1.2)}>
                    {line}
                  </tspan>
                ))}
              </text>
            );
          })}
        </svg>
      )}
      {error && (
        <div
          role="alert"
          className="absolute inset-x-3 bottom-3 rounded-lg bg-destructive p-3 text-sm text-destructive-foreground"
        >
          {error}
        </div>
      )}
    </div>
  );
}
