import { describe, expect, it } from "vitest";
import {
  backgroundStyles,
  customizationPrompt,
  customizationSchema,
  defaultCustomization,
  layoutChoices,
  slideTypes,
  typeLayouts,
  validateCustomization,
} from "./ai-ppt-customization";
import { normalizeGeneratedPresentation, questionToAiSlide, type AiSlide } from "./ai-ppt-model";
import { createSlideScene } from "./ai-ppt-scene";
const measure = (text: string, size: number) => [...text].length * size * 0.6;
function example(layout: AiSlide["layout"] = "educational"): AiSlide {
  return {
    id: "test",
    title: "Electric field",
    layout,
    bullets: [],
    diagram: ["Charge", "Field", "Force"],
    blocks: [
      { element: "Main Explanation", text: "Force per unit positive test charge." },
      { element: "Formulas", text: "E = F/q" },
      { element: "Key Points", text: "Direction follows the force on a positive test charge." },
    ],
    customization: {
      ...defaultCustomization(),
      elements: ["Slide Title", "Main Explanation", "Key Points", "Formulas", "Diagrams", "Tables"],
    },
  };
}
function texts(slide: AiSlide) {
  return createSlideScene(slide, 1, measure)
    .items.filter((item) => item.kind === "text")
    .map((item) => item.text)
    .join("\n");
}
describe("slide customization", () => {
  it("uses balanced density and the requested theme by default", () => {
    const s = defaultCustomization();
    expect(s.density).toBe("Balanced");
    expect([s.navy, s.blue, s.red]).toEqual(["#073B8C", "#1261C0", "#E51B23"]);
  });
  it("requires a preferred type when automatic selection is off", () => {
    expect(() =>
      validateCustomization({ ...defaultCustomization(), automaticTypes: false }),
    ).toThrow("Choose at least one");
  });
  it("rejects unsafe font sizes and invalid colors", () => {
    expect(customizationSchema.safeParse({ bodySize: -1 }).success).toBe(false);
    expect(customizationSchema.safeParse({ navy: "not-a-color" }).success).toBe(false);
  });
  for (const type of slideTypes)
    it(`renders a suitable ${type}`, () => {
      const slide = example(typeLayouts[type]);
      slide.slideType = type;
      if (type === "MCQ Slide") {
        slide.questionNumber = 7;
        slide.options = ["N/C", "C/N", "J", "W"];
      }
      if (type === "Table Slide")
        slide.table = [
          ["Quantity", "Unit"],
          ["Field", "N/C"],
        ];
      const scene = createSlideScene(slide, 1, measure);
      expect(scene.items.some((i) => i.kind === "text" && i.text.includes("Electric field"))).toBe(
        true,
      );
      expect(
        scene.items.every((i) => i.x >= 0 && i.y >= 0 && i.x + i.w <= 13.334 && i.y + i.h <= 7.51),
      ).toBe(true);
    });
  for (const layout of layoutChoices)
    it(`renders ${layout} inside the slide`, () => {
      const slide = example(layout);
      if (layout === "mcq") {
        slide.questionNumber = 1;
        slide.options = ["A", "B", "C", "D"];
      }
      expect(createSlideScene(slide, 1, measure).items.length).toBeGreaterThan(3);
    });
  for (const background of backgroundStyles)
    it(`applies ${background}`, () => {
      const slide = example();
      slide.customization = { ...defaultCustomization(), background };
      const scene = createSlideScene(slide, 1, measure);
      expect(scene.background).toBe(
        background === "Dark Navy"
          ? "073B8C"
          : background === "Minimal Light Grey"
            ? "F5F7FA"
            : "FFFFFF",
      );
      if (background === "Dark Navy")
        expect(
          scene.items.filter((i) => i.kind === "text").every((i) => i.color === "FFFFFF"),
        ).toBe(true);
    });
  for (const subject of [
    "Class 12 Physics",
    "Class 12 Chemistry",
    "Class 12 Mathematics",
    "Biology",
    "GK",
    "English",
  ])
    it(`includes subject-aware constraints for ${subject}`, () => {
      const prompt = customizationPrompt(
        {
          ...defaultCustomization(),
          density: "Detailed",
          detail: "Comprehensive",
          layout: "comparison",
        },
        subject,
      );
      expect(prompt).toContain("Detailed");
      expect(prompt).toContain("Comprehensive");
      expect(prompt).toContain("comparison on all non-MCQ slides");
      expect(prompt).not.toBe(customizationPrompt(defaultCustomization(), subject));
    });
  it("omits disabled elements and formulas", () => {
    const slide = example();
    slide.customization = {
      ...defaultCustomization(),
      elements: ["Slide Title", "Main Explanation"],
      renderFormulas: false,
    };
    expect(texts(slide)).toContain("Force per unit");
    expect(texts(slide)).not.toContain("E = F/q");
    expect(texts(slide)).not.toContain("Direction follows");
  });
  it("fits long English and Hindi text or rejects rather than clipping", () => {
    const slide = example("minimal");
    slide.blocks = [
      {
        element: "Main Explanation",
        text: "विद्युत क्षेत्र की दिशा धनात्मक परीक्षण आवेश पर लगने वाले बल की दिशा है। Electric field direction is the direction of force on a positive test charge.",
      },
    ];
    const text = createSlideScene(slide, 1, measure).items.find(
      (i) => i.kind === "text" && i.text.includes("विद्युत"),
    );
    expect(text?.kind === "text" && text.font).toBe("Noto Sans Devanagari");
    slide.blocks[0]!.text = "Unreasonably dense content ".repeat(2000);
    expect(() => createSlideScene(slide, 1, measure)).toThrow("too long to fit");
  });
  it("changes actual scene font sizes, alignment and backgrounds with isolated overrides", () => {
    const original = example();
    const changed = {
      ...original,
      customization: {
        ...defaultCustomization(),
        alignment: "right" as const,
        headingSize: 48,
        background: "Dark Navy" as const,
      },
    };
    const a = createSlideScene(original, 1, measure),
      b = createSlideScene(changed, 1, measure);
    const title = b.items.find((i) => i.kind === "text" && i.text.includes("Electric field"));
    expect(title?.kind === "text" && title.align).toBe("right");
    expect(title?.kind === "text" && title.size).toBe(48);
    expect(a.background).not.toBe(b.background);
    expect(JSON.parse(JSON.stringify(changed)).customization.headingSize).toBe(48);
  });
  it("excludes every non-question field from MCQ scenes, including injected answers", () => {
    const slide = questionToAiSlide({
      id: "q",
      number: 17,
      question: "Unit of electric field?",
      options: ["N/C", "C/N", "J", "W"],
    });
    slide.bullets = ["SECRET answer key"];
    slide.blocks = [{ element: "Examples", text: "SECRET explanation" }];
    slide.diagram = ["SECRET"];
    slide.table = [["SECRET"]];
    const serialized = JSON.stringify(createSlideScene(slide, 1, measure));
    expect(serialized).not.toContain("SECRET");
    expect(serialized).toContain("Q.17");
  });
  it("normalizes customized AI output without forcing a cover and strips disabled elements", () => {
    const settings = {
      ...defaultCustomization(),
      automaticTypes: false,
      preferredTypes: ["Definition Slide" as const],
      layout: "minimal" as const,
      elements: ["Main Explanation" as const],
    };
    const result = normalizeGeneratedPresentation(
      {
        title: "Lesson",
        slides: [
          {
            title: "Definition",
            bullets: [],
            layout: "educational",
            slideType: "Definition Slide",
            diagram: [],
            blocks: [
              { element: "Main Explanation", text: "A supported definition." },
              { element: "Examples", text: "Disabled example" },
            ],
          },
        ],
      },
      1,
      1,
      settings,
    );
    expect(result.slides[0]?.layout).toBe("minimal");
    expect(result.slides[0]?.blocks).toHaveLength(1);
    expect(result.slides[0]?.customization).toEqual(settings);
  });
  it("renders genuine editable table cells and flowchart connectors", () => {
    const slide = example("comparison");
    slide.table = [
      ["Quantity", "Unit"],
      ["Force", "N"],
    ];
    const scene = createSlideScene(slide, 1, measure);
    expect(scene.items.some((i) => i.kind === "text" && i.text === "Force")).toBe(true);
    expect(
      createSlideScene(example("diagram"), 1, measure).items.some(
        (i) => i.kind === "shape" && i.shape === "line",
      ),
    ).toBe(true);
  });
  it("keeps legacy content slides readable", () => {
    expect(
      texts({
        id: "old",
        title: "Legacy",
        bullets: ["Original content"],
        layout: "content",
        diagram: [],
      }),
    ).toContain("Original content");
  });
});

describe("MCQ typography and blank-slide protection", () => {
  it("honors larger and smaller question sizes in the actual scene", () => {
    const slide = questionToAiSlide({
      id: "q",
      number: 1,
      question: "Unit of force?",
      options: ["N", "J", "W", "C"],
    });
    const a = createSlideScene(
      { ...slide, customization: { ...defaultCustomization(), questionSize: 40 } },
      1,
      measure,
    );
    const b = createSlideScene(
      { ...slide, customization: { ...defaultCustomization(), questionSize: 22 } },
      1,
      measure,
    );
    const title = (scene: typeof a) =>
      scene.items.find((i) => i.kind === "text" && i.text === "Unit of force?");
    const large = title(a),
      small = title(b);
    expect(large?.kind === "text" && large.size).toBe(40);
    expect(small?.kind === "text" && small.size).toBe(22);
  });
  it("rejects a slide with no enabled educational content", () => {
    expect(() =>
      createSlideScene(
        {
          id: "empty",
          title: "Hidden",
          bullets: [],
          diagram: [],
          layout: "minimal",
          customization: { ...defaultCustomization(), elements: ["Images"] },
        },
        1,
        measure,
      ),
    ).toThrow("no visible educational content");
  });
});

it("fits several formulas and varied explanation lengths without losing text", () => {
  const slide: AiSlide = {
    ...example("formula"),
    diagram: [],
    blocks: [
      {
        element: "Formulas",
        text: "E⃗ = lim(q₀ → 0) F⃗/q₀. E⃗: electric field; F⃗: force; q₀: positive test charge. Unit: newton per coulomb.",
      },
      {
        element: "Formulas",
        text: "F = k |q₁q₂|/r². The force decreases as the square of the distance increases.",
      },
      { element: "Formulas", text: "E = F/q" },
      {
        element: "Main Explanation",
        text: "The electric field at a point is the force per unit positive test charge placed at that point. Use a small test charge so that it does not disturb the original field.",
      },
      {
        element: "Key Points",
        text: "Like charges repel; unlike charges attract. Doubling the separation reduces the force to one-fourth.",
      },
      {
        element: "Key Points",
        text: "The field direction follows the force on a positive charge.",
      },
    ],
  };
  const content = texts(slide).replace(/\s/g, "");
  for (const block of slide.blocks ?? []) expect(content).toContain(block.text.replace(/\s/g, ""));
});

it("fits four diagram nodes beside detailed Chemistry explanation", () => {
  const slide = example("diagram");
  slide.diagram = [
    "Zinc anode (−) in Zn²⁺ solution",
    "External wire: electrons flow Zn → Cu",
    "Copper cathode (+) in Cu²⁺ solution",
    "Salt bridge: ionic connection",
  ];
  slide.blocks = [
    {
      element: "Main Explanation",
      text: "A galvanic cell generates electrical energy from a spontaneous redox reaction. Zinc is oxidized and copper(II) ions are reduced.",
    },
    {
      element: "Formulas",
      text: "Anode: Zn(s) → Zn²⁺(aq) + 2e⁻. Cathode: Cu²⁺(aq) + 2e⁻ → Cu(s). Overall: Zn(s) + Cu²⁺(aq) → Zn²⁺(aq) + Cu(s).",
    },
    {
      element: "Key Points",
      text: "Electrons flow through the external circuit from the negative zinc anode to the positive copper cathode. The salt bridge maintains electrical neutrality.",
    },
  ];
  expect(texts(slide)).toContain("Zinc anode");
});

it("does not double-prefix labelled MCQ options", () => {
  const slide = questionToAiSlide({
    id: "q",
    number: 1,
    question: "Which unit measures force?",
    options: ["A. Newton", "B) Joule", "C. Watt", "D. Coulomb"],
  });
  const output = texts(slide);
  expect(output).toContain("Newton");
  expect(output).not.toContain("A. Newton");
  expect(output).not.toContain("B) Joule");
});

it("renders a manually added Subtitle content block", () => {
  const slide = example("minimal");
  slide.customization = { ...defaultCustomization(), elements: ["Slide Title", "Subtitle"] };
  slide.blocks = [{ element: "Subtitle", text: "A concise lesson introduction" }];
  expect(texts(slide).replace(/\s+/g, " ")).toContain("A concise lesson introduction");
});
