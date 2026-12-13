import { customizationSchema, type SlideCustomization } from "./ai-ppt-customization";
import type { AiPresentationDocument } from "./ai-ppt-model";

export const presentationTemplates = [
  {
    name: "Classic Aditya Exam Edge",
    description: "Teaching banner · curved corners · clear A–D rows",
    background: "Red, Blue & White Waves",
    navy: "#073B8C",
    blue: "#1261C0",
    red: "#E51B23",
    headingStyle: "banner",
    optionDesign: "outline",
    mcqLayout: "E",
  },
  {
    name: "Premium Blue & White",
    description: "Blue rail · spacious vertical cards",
    background: "Blue & White",
    navy: "#10305B",
    blue: "#2563EB",
    red: "#60A5FA",
    headingStyle: "underline",
    optionDesign: "cards",
    mcqLayout: "A",
  },
  {
    name: "Red & Blue Professional",
    description: "Bold question panel · structured choices",
    background: "Red & White",
    navy: "#102D59",
    blue: "#1261C0",
    red: "#E51B23",
    headingStyle: "banner",
    optionDesign: "filled",
    mcqLayout: "B",
  },
  {
    name: "Modern Gradient",
    description: "Soft gradient · split question and answers",
    background: "Premium Gradient",
    navy: "#312E81",
    blue: "#6366F1",
    red: "#EC4899",
    headingStyle: "pill",
    optionDesign: "cards",
    mcqLayout: "C",
  },
  {
    name: "Dark Premium",
    description: "Midnight canvas · luminous outline rows",
    background: "Dark Navy",
    navy: "#0B1631",
    blue: "#60A5FA",
    red: "#F472B6",
    headingStyle: "underline",
    optionDesign: "outline",
    mcqLayout: "A",
  },
  {
    name: "Black & Yellow Education",
    description: "Blackboard · golden number · two-column answers",
    background: "Dark Navy",
    navy: "#171717",
    blue: "#FACC15",
    red: "#F59E0B",
    headingStyle: "pill",
    optionDesign: "cards",
    mcqLayout: "D",
  },
  {
    name: "Minimal Professional",
    description: "Quiet grey · typographic heading · ruled options",
    background: "Minimal Light Grey",
    navy: "#334155",
    blue: "#475569",
    red: "#0F766E",
    headingStyle: "plain",
    optionDesign: "line",
    mcqLayout: "E",
  },
  {
    name: "Modern Geometric",
    description: "Stepped geometry · grid answers · strong number",
    background: "Modern Geometric",
    navy: "#164E63",
    blue: "#0891B2",
    red: "#F97316",
    headingStyle: "banner",
    optionDesign: "cards",
    mcqLayout: "D",
  },
  {
    name: "Glassmorphism",
    description: "Layered translucent frame · split layout",
    background: "Glassmorphism",
    navy: "#4C1D95",
    blue: "#8B5CF6",
    red: "#06B6D4",
    headingStyle: "pill",
    optionDesign: "outline",
    mcqLayout: "C",
  },
  {
    name: "Notebook Study Style",
    description: "Ruled paper · red margin · handwritten-study rhythm",
    background: "Clean White",
    navy: "#1E3A5F",
    blue: "#3B82F6",
    red: "#DC2626",
    headingStyle: "underline",
    optionDesign: "line",
    mcqLayout: "E",
  },
  {
    name: "Corporate Education",
    description: "Formal rail · restrained panel · numbered footer",
    background: "Blue & White",
    navy: "#1F2937",
    blue: "#1D4ED8",
    red: "#94A3B8",
    headingStyle: "plain",
    optionDesign: "outline",
    mcqLayout: "B",
  },
  {
    name: "Creative Infographic",
    description: "Color blocks · badge hierarchy · two-column cards",
    background: "Educational Infographic",
    navy: "#134E4A",
    blue: "#0D9488",
    red: "#FB7185",
    headingStyle: "pill",
    optionDesign: "filled",
    mcqLayout: "D",
  },
] as const;

export function selectPresentationTemplate(
  settings: SlideCustomization,
  name: string,
): SlideCustomization {
  const template = presentationTemplates.find((item) => item.name === name);
  if (!template) throw new Error("Choose an available presentation template.");
  return customizationSchema.parse({
    ...settings,
    ...template,
    template: name,
    backgroundImage: "",
    decorations: true,
    headingFont: name === "Corporate Education" ? "Arial" : "Noto Sans",
    questionFont: "Noto Sans Devanagari",
    optionFont: "Noto Sans Devanagari",
    fontFamily: name === "Corporate Education" ? "Arial" : "Noto Sans",
    watermarkVisible: name === "Classic Aditya Exam Edge",
    headingSize: 34,
    questionSize: 30,
    optionSize: 24,
  });
}

/** Copy design keys only: never replace content constraints, layout, questions or options. */
export function copySlideDesign(
  target: SlideCustomization,
  design: SlideCustomization,
): SlideCustomization {
  const {
    automaticTypes,
    preferredTypes,
    elements,
    layout,
    generateImages,
    generateDiagrams,
    renderFormulas,
    density,
    detail,
    mcqMode,
    questionTitle,
    chapterIntro,
    thankYou,
    ...visual
  } = design;
  return customizationSchema.parse({ ...target, ...visual });
}

export function applyPresentationDesign(
  document: AiPresentationDocument,
  design: SlideCustomization,
  ids?: readonly string[],
): AiPresentationDocument {
  return {
    ...document,
    ...(ids
      ? {}
      : {
          customization: copySlideDesign(
            document.customization ?? customizationSchema.parse({}),
            design,
          ),
        }),
    slides: document.slides.map((slide) =>
      !ids || ids.includes(slide.id)
        ? {
            ...slide,
            customization: copySlideDesign(
              slide.customization ?? document.customization ?? customizationSchema.parse({}),
              design,
            ),
          }
        : slide,
    ),
  };
}
