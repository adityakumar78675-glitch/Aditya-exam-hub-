import { describe, expect, it } from "vitest";
import {
  AI_PPT_HEIGHT,
  AI_PPT_WIDTH,
  aiPptFilename,
  generateAiPresentationBatches,
  parseAiSlideCount,
  measureAiSlide,
  normalizeGeneratedPresentation,
  questionToAiSlide,
  validateAiDocument,
  type AiPresentationDocument,
  type AiSlide,
} from "./ai-ppt-model";

const measure = (text: string, size: number, bold = false) =>
  [...text].length * size * 0.55 * (bold ? 1.04 : 1);

function generated(count: number, language: "English" | "Hindi" = "English") {
  return {
    title: language === "Hindi" ? "कूलॉम का नियम" : "Coulomb's Law",
    slides: Array.from({ length: count }, (_, index) => ({
      title:
        index === 0
          ? language === "Hindi"
            ? "कूलॉम का नियम"
            : "Coulomb's Law"
          : `Concept ${index}`,
      bullets: ["Definition and meaning", "9 x 10^9 N m^2/C^2", "A useful classroom example"],
      layout: index === 0 ? "cover" : index % 3 === 0 ? "diagram" : "content",
      diagram: index % 3 === 0 ? ["Charge", "Force", "Distance"] : [],
    })),
  };
}

function documentWith(slides: AiSlide[]): AiPresentationDocument {
  return {
    title: "Test deck",
    subject: "Physics",
    classLevel: "Class 12th",
    language: "English",
    sourceMode: "topic",
    slides,
    status: "draft",
    downloadCount: 0,
  };
}

describe("AI PPT content and layout rules", () => {
  for (const count of [1, 5, 10, 20, 30, 50, 100, 150, 200, 250]) {
    it(`accepts and combines exactly ${count} requested slides`, async () => {
      expect(parseAiSlideCount(String(count))).toBe(count);
      let nextNumber = 1;
      let calls = 0;
      const progress: number[] = [];
      const result = await generateAiPresentationBatches(count, async (batch) => {
        calls++;
        expect(batch.slideCount).toBeLessThanOrEqual(10);
        expect(batch.startSlide).toBe(nextNumber);
        expect(batch.totalSlides).toBe(count);
        if (batch.startSlide > 1) {
          expect(batch.presentationTitle).toBe("Coulomb's Law");
          expect(batch.previousTitles.length).toBeGreaterThan(0);
        }
        nextNumber += batch.slideCount;
        const input = generated(batch.slideCount);
        input.slides.forEach((slide, index) => { slide.title = `Slide ${batch.startSlide + index}`; });
        return normalizeGeneratedPresentation(input, batch.slideCount, batch.startSlide);
      }, (completed) => progress.push(completed));
      expect(result.slides).toHaveLength(count);
      expect(result.slides.map((slide) => slide.title)).toEqual(
        Array.from({ length: count }, (_, index) => `Slide ${index + 1}`),
      );
      expect(calls).toBe(Math.ceil(count / 10));
      expect(result.slides.filter((slide) => slide.layout === "cover")).toHaveLength(1);
      expect(progress.at(-1)).toBe(count);
      expect(() => validateAiDocument(documentWith(result.slides))).not.toThrow();
    });
  }

  it("rejects empty counts with the requested message", () => {
    expect(() => parseAiSlideCount("")).toThrow("Please enter the number of slides.");
  });

  it("rejects zero with the requested message", () => {
    expect(() => parseAiSlideCount("0")).toThrow("Please enter a number greater than zero.");
  });

  for (const value of ["-1", "1.5", "abc", "1e2", "9007199254740992"])
    it(`rejects invalid count ${value} without a fallback`, () => {
      expect(() => parseAiSlideCount(value)).toThrow();
    });

  it("stops on a wrong batch count without silently truncating or padding", async () => {
    await expect(generateAiPresentationBatches(50, async () => ({
      title: "Wrong count", slides: [],
    }), () => {})).rejects.toThrow("instead of 10");
  });

  it("preserves exact slide count, Unicode Hindi and corrected scientific notation", () => {
    const result = normalizeGeneratedPresentation(generated(10, "Hindi"), 10);
    expect(result.slides).toHaveLength(10);
    expect(result.title).toBe("कूलॉम का नियम");
    expect(result.slides[1]?.bullets[1]).toContain("×");
    expect(result.slides[1]?.bullets[1]).toContain("²");
    expect(result.slides[0]?.layout).toBe("cover");
  });

  it("rejects missing or extra AI slides instead of inventing content", () => {
    expect(() => normalizeGeneratedPresentation(generated(9), 10)).toThrow("instead of 10");
  });

  for (const count of [10, 50, 100])
    it(`lays out ${count} normal slides inside 16:9 bounds`, () => {
      const slides = generated(count).slides.map(
        (slide, index): AiSlide => ({
          ...slide,
          id: String(index),
          layout: slide.layout as AiSlide["layout"],
        }),
      );
      for (const slide of slides) {
        const metrics = measureAiSlide(slide, measure);
        expect(metrics.bodySize).toBeGreaterThanOrEqual(18);
        expect(metrics.contentBottom).toBeLessThanOrEqual(6.65);
      }
      expect(AI_PPT_WIDTH / AI_PPT_HEIGHT).toBeCloseTo(16 / 9, 5);
    });

  it("stops overcrowded content rather than clipping it", () => {
    const slide: AiSlide = {
      id: "long",
      title: "A very long title ".repeat(100),
      bullets: ["Dense text ".repeat(500)],
      layout: "content",
      diagram: [],
    };
    expect(() => measureAiSlide(slide, measure)).toThrow("too long");
  });

  it("keeps Test to PPT answer-free with original numbering and four options", () => {
    const slide = questionToAiSlide({
      id: "q",
      number: 17,
      question: "epsilon0 unit?",
      options: ["A", "B", "C", "D"],
    });
    expect(slide.questionNumber).toBe(17);
    expect(slide.options).toHaveLength(4);
    expect(Object.keys(slide)).not.toContain("correctOption");
    expect(Object.keys(slide)).not.toContain("explanation");
    expect(JSON.stringify(slide)).not.toContain("SECRET");
    expect(() => validateAiDocument(documentWith([{ ...slide, options: ["A", "B"] }]))).toThrow(
      "four options",
    );
  });

  it("uses a genuine descriptive .pptx filename without .zip", () => {
    expect(aiPptFilename("Coulomb's Law")).toBe("AdityaExamHub_AI_PPT_Coulomb_s_Law.pptx");
    expect(aiPptFilename("प्रकाश संश्लेषण")).toBe("AdityaExamHub_AI_PPT_प्रकाश_संश्लेषण.pptx");
    expect(aiPptFilename("Hindi भौतिकी")).not.toContain(".zip");
  });
});
