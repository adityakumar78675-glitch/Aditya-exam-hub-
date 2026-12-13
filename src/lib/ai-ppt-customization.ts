import { z } from "zod";

export const slideTypes = [
  "Title Slide",
  "Introduction Slide",
  "Definition Slide",
  "Concept Explanation Slide",
  "Important Points Slide",
  "Question & Answer Slide",
  "MCQ Slide",
  "Formula Slide",
  "Mathematical Derivation Slide",
  "Numerical Problem Slide",
  "Solved Example Slide",
  "Diagram Explanation Slide",
  "Flowchart Slide",
  "Comparison Slide",
  "Table Slide",
  "Timeline Slide",
  "Important Facts Slide",
  "Short Notes Slide",
  "Chapter Summary Slide",
  "Revision Slide",
  "Practice Questions Slide",
  "Conclusion Slide",
] as const;
export type SlideType = (typeof slideTypes)[number];
export const contentElements = [
  "Slide Title",
  "Subtitle",
  "Main Explanation",
  "Important Definitions",
  "Key Points",
  "Examples",
  "Formulas",
  "Mathematical Equations",
  "Diagrams",
  "Images",
  "Tables",
  "Flowcharts",
  "Important Notes",
  "Tips & Tricks",
  "Real-Life Applications",
  "Exam-Oriented Facts",
  "Summary",
  "Source/Reference",
] as const;
export type ContentElement = (typeof contentElements)[number];
export const layoutChoices = [
  "minimal",
  "educational",
  "split",
  "diagram",
  "comparison",
  "mcq",
  "formula",
  "infographic",
  "timeline",
  "summary",
] as const;
export const layoutNames: Record<(typeof layoutChoices)[number], string> = {
  minimal: "Minimal Layout",
  educational: "Modern Educational Layout",
  split: "Split Layout",
  diagram: "Full Diagram Layout",
  comparison: "Comparison Layout",
  mcq: "Question Layout",
  formula: "Formula Layout",
  infographic: "Infographic Layout",
  timeline: "Timeline Layout",
  summary: "Summary Layout",
};
export const backgroundStyles = [
  "Clean White",
  "Premium Gradient",
  "Modern Geometric",
  "Blue & White",
  "Red & White",
  "Red, Blue & White Waves",
  "Minimal Light Grey",
  "Dark Navy",
  "Glassmorphism",
  "Educational Infographic",
  "Modern Diagonal Patterns",
  "Abstract Educational",
] as const;
export const fontFamilies = [
  "Noto Sans",
  "Noto Sans Devanagari",
  "Arial",
  "Mukta",
  "Hind",
  "Poppins",
  "Inter",
  "Calibri",
  "Georgia",
  "Cambria",
] as const;
const hex = z.string().regex(/^#[0-9a-fA-F]{6}$/);
export const customizationSchema = z.object({
  template: z
    .enum([
      "Classic Aditya Exam Edge",
      "Premium Blue & White",
      "Red & Blue Professional",
      "Modern Gradient",
      "Dark Premium",
      "Black & Yellow Education",
      "Minimal Professional",
      "Modern Geometric",
      "Glassmorphism",
      "Notebook Study Style",
      "Corporate Education",
      "Creative Infographic",
    ])
    .default("Classic Aditya Exam Edge"),
  mcqLayout: z.enum(["A", "B", "C", "D", "E"]).default("E"),
  headingStyle: z.enum(["plain", "banner", "underline", "pill"]).default("banner"),
  optionDesign: z.enum(["outline", "filled", "line", "cards"]).default("outline"),
  headingWeight: z.enum(["normal", "bold"]).default("bold"),
  questionWeight: z.enum(["normal", "bold"]).default("bold"),
  optionWeight: z.enum(["normal", "bold"]).default("normal"),
  cornerShapes: z.boolean().default(true),
  curvedLines: z.boolean().default(true),
  headingFont: z.enum(fontFamilies).default("Noto Sans"),
  questionFont: z.enum(fontFamilies).default("Noto Sans Devanagari"),
  optionFont: z.enum(fontFamilies).default("Noto Sans Devanagari"),
  optionSize: z.number().min(14).max(40).default(24),
  textColor: hex.default("#24344D"),
  footer: z.string().max(120).default(""),
  watermarkText: z.string().max(120).default("YouTube: Aditya Exam Edge"),
  footerVisible: z.boolean().default(true),
  watermarkVisible: z.boolean().default(true),
  slideNumberVisible: z.boolean().default(true),
  numberBadge: z.boolean().default(true),
  dividers: z.boolean().default(true),
  highlightedContainers: z.boolean().default(true),
  sectionTitle: z.string().max(100).default(""),
  chapterName: z.string().max(100).default(""),
  subjectLabel: z.string().max(100).default(""),
  backgroundImage: z.string().max(4500000).default(""),
  addedShape: z.enum(["none", "rect", "ellipse", "line"]).default("none"),
  automaticTypes: z.boolean().default(true),
  preferredTypes: z.array(z.enum(slideTypes)).default([]),
  elements: z
    .array(z.enum(contentElements))
    .default(["Slide Title", "Main Explanation", "Key Points", "Examples", "Formulas", "Diagrams"]),
  layout: z.enum(["auto", ...layoutChoices]).default("auto"),
  background: z.enum(backgroundStyles).default("Red, Blue & White Waves"),
  navy: hex.default("#073B8C"),
  blue: hex.default("#1261C0"),
  red: hex.default("#E51B23"),
  fontFamily: z.enum(fontFamilies).default("Noto Sans"),
  headingSize: z.number().min(18).max(64).default(34),
  bodySize: z.number().min(14).max(40).default(24),
  questionSize: z.number().min(18).max(48).default(30),
  formulaSize: z.number().min(18).max(64).default(36),
  weight: z.enum(["normal", "bold"]).default("normal"),
  alignment: z.enum(["left", "center", "right"]).default("left"),
  decorations: z.boolean().default(true),
  generateImages: z.boolean().default(false),
  generateDiagrams: z.boolean().default(true),
  renderFormulas: z.boolean().default(true),
  density: z.enum(["Minimal", "Balanced", "Detailed"]).default("Balanced"),
  detail: z.enum(["Concise", "Standard", "Comprehensive"]).default("Standard"),
  mcqMode: z.boolean().default(false),
  questionTitle: z.boolean().default(false),
  chapterIntro: z.boolean().default(false),
  thankYou: z.boolean().default(false),
});
export type SlideCustomization = z.infer<typeof customizationSchema>;
export function defaultCustomization(): SlideCustomization {
  return customizationSchema.parse({});
}
export const typeLayouts: Record<SlideType, (typeof layoutChoices)[number] | "cover"> = {
  "Title Slide": "cover",
  "Introduction Slide": "minimal",
  "Definition Slide": "educational",
  "Concept Explanation Slide": "split",
  "Important Points Slide": "infographic",
  "Question & Answer Slide": "comparison",
  "MCQ Slide": "mcq",
  "Formula Slide": "formula",
  "Mathematical Derivation Slide": "timeline",
  "Numerical Problem Slide": "educational",
  "Solved Example Slide": "split",
  "Diagram Explanation Slide": "diagram",
  "Flowchart Slide": "diagram",
  "Comparison Slide": "comparison",
  "Table Slide": "comparison",
  "Timeline Slide": "timeline",
  "Important Facts Slide": "infographic",
  "Short Notes Slide": "minimal",
  "Chapter Summary Slide": "summary",
  "Revision Slide": "summary",
  "Practice Questions Slide": "educational",
  "Conclusion Slide": "minimal",
};
export function validateCustomization(settings: SlideCustomization) {
  if (!settings.automaticTypes && !settings.preferredTypes.length && !settings.mcqMode)
    throw new Error("Choose at least one slide type or turn on automatic selection.");
  if (!settings.elements.length && !settings.mcqMode)
    throw new Error("Enable at least one content element.");
}
export function customizationPrompt(settings: SlideCustomization, subject: string) {
  const subjectRule = /phys/i.test(subject)
    ? "Use appropriate laws, formula definitions, derivation steps, numerical problems; ray/circuit diagrams or graphs only when supported."
    : /chem/i.test(subject)
      ? "Use balanced chemical equations, reaction steps, molecular structure descriptions and comparison tables where supported."
      : /math/i.test(subject)
        ? "Use theorems, step-by-step derivations, formulas, solved examples and graph interpretations where relevant."
        : /bio/i.test(subject)
          ? "Use labelled biological processes, anatomy descriptions, flowcharts and comparisons where relevant."
          : /english/i.test(subject)
            ? "Use chapter/author introductions, character analysis, vocabulary, summaries and important questions where relevant."
            : "Use accurate facts, chronological events, tables, MCQs and revision points where relevant.";
  return `CUSTOMIZATION (these are constraints, not content):\n${subjectRule}
Slide types: ${settings.automaticTypes ? `Automatically assign suitable types, preferring ${JSON.stringify(settings.preferredTypes)} when useful` : `Use ONLY ${JSON.stringify(settings.preferredTypes)}`}. All available types: ${JSON.stringify(slideTypes)}.
Layout: ${settings.layout === "auto" ? "Choose suitable layouts by slide type; vary them rather than repeating one" : `Use ${settings.layout} on all non-MCQ slides`}. Type/layout recommendations: ${JSON.stringify(typeLayouts)}.
Enabled elements ONLY: ${JSON.stringify(settings.elements)}. Store text in blocks with its element label. Use the subtitle field only for enabled Subtitle; never repeat it in blocks. Use empty bullets; never duplicate blocks in bullets. Omit irrelevant elements; never force all enabled elements onto every slide. Title is metadata when Slide Title is disabled. Never invent references.
Density: ${settings.density} (${settings.density === "Minimal" ? "1–3 short points, large text" : settings.density === "Detailed" ? "up to 6 concise points with additional supported examples" : "2–5 concise points"}). Detail level: ${settings.detail}. Keep content inside a 16:9 slide; prioritize importance without filler.
Diagrams ${settings.generateDiagrams && settings.elements.includes("Diagrams") ? "may use 2–5 concise labels" : "OFF: diagram must be empty"}. Flowcharts require enabled Flowcharts. Formulas/equations ${settings.renderFormulas ? "use Unicode scientific notation" : "OFF: do not include formulas or equations"}.
Tables: enabled Tables may use 2–4 columns and at most 6 rows, including a header row. Never invent values. Image prompt: ${settings.generateImages && settings.elements.includes("Images") ? "provide a concise relevant illustration prompt only when useful; no branding or answers" : "empty: images OFF"}.
${settings.mcqMode ? "MCQ MODE: one question per slide, exactly four options A–D, no answers, explanations, highlights, solution blocks, answer key or notes. Put the COMPLETE question stem in title, not a topic heading. Options must be plain text without A–D prefixes because the renderer adds labels. Use MCQ Slide type and mcq layout, except explicitly requested opening/final slides." : "MCQ Slide requires the complete question stem as title, exactly four plain-text options without letter prefixes, and no explanation or answer. Other slides use an empty options array."}`;
}
