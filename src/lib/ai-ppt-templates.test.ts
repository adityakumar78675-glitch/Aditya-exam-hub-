import { describe, expect, it } from "vitest";
import { defaultCustomization } from "./ai-ppt-customization";
import {
  applyPresentationDesign,
  presentationTemplates,
  selectPresentationTemplate,
} from "./ai-ppt-templates";
import { createSlideScene } from "./ai-ppt-scene";
import { approximateAiMeasure } from "./ai-ppt";
import { questionToAiSlide, type AiPresentationDocument } from "./ai-ppt-model";

function deck(): AiPresentationDocument {
  return {
    title: "Design verification",
    subject: "Physics",
    classLevel: "12",
    language: "English",
    sourceMode: "test",
    status: "draft",
    downloadCount: 0,
    slides: [1, 2, 3].map((number) =>
      questionToAiSlide({
        id: String(number),
        number,
        question: "What is the SI unit of electric field?",
        options: ["N/C", "C/N", "J", "W"],
      }),
    ),
  };
}
describe("presentation design application", () => {
  it("defaults to Classic Aditya Exam Edge with the requested small watermark", () => {
    const settings = defaultCustomization();
    expect(settings.template).toBe("Classic Aditya Exam Edge");
    expect(settings.mcqLayout).toBe("E");
    expect(settings.watermarkText).toBe("YouTube: Aditya Exam Edge");
  });
  it("applies globally without changing questions, options or numbering", () => {
    const original = deck();
    const changed = applyPresentationDesign(
      original,
      selectPresentationTemplate(defaultCustomization(), "Dark Premium"),
    );
    expect(changed.slides.every((slide) => slide.customization?.template === "Dark Premium")).toBe(
      true,
    );
    expect(
      changed.slides.map(({ title, options, questionNumber }) => ({
        title,
        options,
        questionNumber,
      })),
    ).toEqual(
      original.slides.map(({ title, options, questionNumber }) => ({
        title,
        options,
        questionNumber,
      })),
    );
  });
  it("changes selected slides only", () => {
    const original = deck();
    const id = original.slides[1]!.id;
    const changed = applyPresentationDesign(
      original,
      selectPresentationTemplate(defaultCustomization(), "Notebook Study Style"),
      [id],
    );
    expect(changed.slides[1]?.customization?.template).toBe("Notebook Study Style");
    expect(changed.slides[0]).toBe(original.slides[0]);
    expect(changed.slides[2]).toBe(original.slides[2]);
  });
  it("changes the current slide only and retains content constraints", () => {
    const original = deck();
    original.slides[0]!.customization = {
      ...defaultCustomization(),
      elements: ["Slide Title"],
      density: "Detailed",
    };
    const changed = applyPresentationDesign(
      original,
      selectPresentationTemplate(defaultCustomization(), "Modern Gradient"),
      [original.slides[0]!.id],
    );
    expect(changed.slides[0]?.customization?.elements).toEqual(["Slide Title"]);
    expect(changed.slides[0]?.customization?.density).toBe("Detailed");
    expect(changed.slides[1]).toBe(original.slides[1]);
  });
  for (const template of presentationTemplates)
    it(`renders ${template.name} with four options and no answer leakage`, () => {
      const slide = deck().slides[0]!;
      slide.customization = selectPresentationTemplate(defaultCustomization(), template.name);
      slide.bullets = ["SECRET_ANSWER"];
      slide.diagram = ["SECRET_ANSWER"];
      const scene = createSlideScene(slide, 1, approximateAiMeasure);
      const content = scene.items
        .filter((item) => item.kind === "text")
        .map((item) => item.text)
        .join(" ");
      for (const option of slide.options!) expect(content).toContain(option);
      expect(content).not.toContain("SECRET_ANSWER");
      for (const item of scene.items) {
        expect(item.x + item.w).toBeLessThanOrEqual(13.334);
        expect(item.y + item.h).toBeLessThanOrEqual(7.51);
      }
    });
  for (const layout of ["A", "B", "C", "D", "E"] as const)
    for (const language of ["Hindi", "English"])
      it(`fits long ${language} MCQs in layout ${layout}`, () => {
        const slide = deck().slides[0]!;
        slide.title =
          language === "Hindi"
            ? "विद्युत क्षेत्र में रखे गए आवेश पर लगने वाले बल तथा विद्युत क्षेत्र की तीव्रता के बीच संबंध को ध्यान में रखते हुए सही मात्रक का चयन कीजिए।"
            : "Considering the relationship between the force acting on a charged particle and the electric field strength, which of the following expressions represents the correct SI unit?";
        slide.customization = { ...defaultCustomization(), mcqLayout: layout };
        const scene = createSlideScene(slide, 1, approximateAiMeasure);
        expect(
          scene.items.some(
            (item) =>
              item.kind === "text" &&
              item.text
                .replaceAll("\n", " ")
                .includes(language === "Hindi" ? "विद्युत" : "Considering"),
          ),
        ).toBe(true);
        expect(
          scene.items.filter((item) => item.kind === "text").every((item) => item.size >= 11),
        ).toBe(true);
      });
  it("exports custom background as image plus editable text, and respects footer switches", () => {
    const slide = deck().slides[0]!;
    slide.customization = {
      ...defaultCustomization(),
      backgroundImage: "data:image/png;base64,AA==",
      watermarkVisible: false,
      slideNumberVisible: false,
      footer: "Physics chapter",
      footerVisible: true,
    };
    const scene = createSlideScene(slide, 9, approximateAiMeasure);
    expect(scene.items.some((item) => item.kind === "image")).toBe(true);
    const text = scene.items.filter((item) => item.kind === "text").map((item) => item.text);
    expect(text).toContain("Physics chapter");
    expect(text).not.toContain("09");
    expect(text.join(" ")).not.toContain("YouTube:");
  });
  it("uses independent question and option fonts in the editable scene", () => {
    const slide = deck().slides[0]!;
    slide.customization = {
      ...defaultCustomization(),
      questionFont: "Poppins",
      optionFont: "Arial",
      questionSize: 28,
      optionSize: 18,
    };
    const scene = createSlideScene(slide, 1, approximateAiMeasure);
    expect(
      scene.items.some(
        (item) => item.kind === "text" && item.font === "Poppins" && item.size === 28,
      ),
    ).toBe(true);
    expect(
      scene.items.some((item) => item.kind === "text" && item.font === "Arial" && item.size === 18),
    ).toBe(true);
  });
});
