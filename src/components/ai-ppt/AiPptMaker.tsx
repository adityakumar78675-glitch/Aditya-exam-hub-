import { useEffect, useMemo, useRef, useState } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import {
  BookOpen,
  BookText,
  MessagesSquare,
  MonitorPlay,
  Lightbulb,
  School,
  Check,
  Clock3,
  Download,
  FileText,
  Files,
  GraduationCap,
  Layers3,
  Loader2,
  Plus,
  Presentation,
  Sparkles,
  Trash2,
  Upload,
  WandSparkles,
} from "lucide-react";
import { toast } from "sonner";
import { supabase } from "@/integrations/supabase/client";
import type { Database, Json } from "@/integrations/supabase/types";
import { useAuth } from "@/lib/auth";
import { generateAiPresentation, generateAiSlideImage } from "@/lib/ai-ppt.functions";
import { getPptQuestions, listPptTests } from "@/lib/mcq-ppt.functions";
import {
  extractSourcePageWithAi,
  generateDocumentSlides,
  planPresentationChanges,
} from "@/lib/ai-ppt-doc.functions";
import { readPdfSource, readPptxSource, sourceKind } from "@/lib/ai-ppt-ingest";
import { buildAiPdf, downloadAiPdf } from "@/lib/ai-ppt-pdf-export";
import {
  AI_EXPLANATION_LABEL,
  applyDesignPatch,
  emptySourceData,
  explanationLevels,
  faithfulElements,
  parseSourceData,
  planSourceGroups,
  reviewPresentation,
  type AssistantMessage,
  type AssistantPlan,
  type ExplanationLevel,
  type PreservationMode,
  type SourcePage,
} from "@/lib/ai-ppt-source";
import {
  CreateChat,
  DocumentOptions,
  PreferencePanel,
  SourceFilePicker,
  type DocumentSettings,
} from "./AiPptSourceOptions";
import { buildAiPpt, downloadAiPresentation } from "@/lib/ai-ppt";
import { downloadPpt, PPTX_MIME } from "@/lib/mcq-ppt";
import {
  AI_PPT_BATCH_SIZE,
  generateAiPresentationBatches,
  parseAiSlideCount,
  questionToAiSlide,
  type AiPresentationDocument,
  type AiSlide,
} from "@/lib/ai-ppt-model";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { Badge } from "@/components/ui/badge";
import { AiPptThemeStudio, usePptDefaultTheme } from "./AiPptThemeStudio";
import { AiPptSettings } from "./AiPptSettings";
import {
  customizationSchema,
  defaultCustomization,
  validateCustomization,
} from "@/lib/ai-ppt-customization";
import { emptyAiSlide } from "@/lib/ai-ppt-model";
import { AiPptEditor } from "./AiPptEditor";

type PresentationRow = Omit<
  Database["public"]["Tables"]["ai_presentations"]["Row"],
  "source_data"
>;
type View = "dashboard" | "create" | "editor";
type LibraryFilter = "all" | "recent" | "draft" | "downloaded";
type CreationMode =
  | "topic"
  | "pdf"
  | "pptx"
  | "book"
  | "class"
  | "chat"
  | "explain"
  | "text"
  | "test";
const documentModes: CreationMode[] = ["pdf", "pptx", "book", "class"];
const optionalFileModes: CreationMode[] = ["chat", "explain"];
const modeTabs: { value: CreationMode; label: string; icon: typeof Files }[] = [
  { value: "topic", label: "Topic to PPT", icon: Sparkles },
  { value: "pdf", label: "PDF to PPT", icon: Upload },
  { value: "pptx", label: "Existing PPT to New PPT", icon: MonitorPlay },
  { value: "book", label: "Book PDF to PPT", icon: BookText },
  { value: "class", label: "Class Presentation to PPT", icon: School },
  { value: "chat", label: "AI Chat to PPT", icon: MessagesSquare },
  { value: "explain", label: "Detailed Explanation PPT", icon: Lightbulb },
  { value: "text", label: "Text to PPT", icon: FileText },
  { value: "test", label: "Test to PPT", icon: GraduationCap },
];
const fileAccept: Partial<Record<CreationMode, string>> = {
  pdf: "application/pdf,.pdf",
  book: "application/pdf,.pdf",
  pptx: ".pptx",
  class: "application/pdf,.pdf,.pptx",
  chat: "application/pdf,.pdf,.pptx",
  explain: "application/pdf,.pdf,.pptx",
};
const fileTitle: Partial<Record<CreationMode, string>> = {
  pdf: "Choose a PDF",
  book: "Choose a book PDF",
  pptx: "Choose an existing PowerPoint (.pptx)",
  class: "Choose a class presentation (PDF or PPTX)",
  chat: "Attach a PDF or PowerPoint (optional)",
  explain: "Attach a PDF or PowerPoint to explain (optional)",
};
const modeHelp: Partial<Record<CreationMode, string>> = {
  pdf: "Pages are read one by one. Pages without digital text are read with AI text recognition. The original stays in your private storage for comparison.",
  book: "For books and long notes. Long documents are converted section by section, in order.",
  pptx: "Slide titles, text, bullet levels, tables, equations and pictures are extracted as real content and redesigned as editable slides — never as screenshots. Pen ink is not treated as slide text.",
  class:
    "For classroom slides or annotated PDFs. By default only the original printed/digital content is used and teacher pen marks are ignored.",
  chat: "Describe what you want in your own words. Attaching a document is optional.",
  explain: "Creates a teaching deck that explains the topic or document slide by slide.",
};
const modeDefaults: Partial<Record<CreationMode, Partial<DocumentSettings>>> = {
  pdf: { preservation: "smart", autoCount: false },
  book: { preservation: "smart", autoCount: false },
  pptx: { preservation: "faithful", autoCount: true },
  class: { preservation: "faithful", autoCount: true, annotationMode: "printed" },
  explain: { preservation: "explain", autoCount: true },
  chat: { preservation: "smart", autoCount: false },
};
const documentProgressLabels = [
  "Uploading Document",
  "Reading Pages",
  "Extracting Content",
  "Detecting Handwriting",
  "Organizing Topics",
  "Generating Slides",
  "Applying Design",
  "Checking Accuracy",
  "Preparing PPTX",
  "Completed",
];
const emptyPlanContext = {
  title: "",
  subject: "",
  classLevel: "",
  language: "",
  sourceName: "",
  sourceExcerpt: "",
  totalSlides: 0,
  currentSlide: 0,
  selectedSlides: [],
  outline: [],
  template: "",
  background: "",
};
type DocumentResult = Awaited<ReturnType<typeof generateDocumentSlides>>;

const progressLabels = [
  "Understanding content",
  "Creating outline",
  "Generating slides",
  "Designing presentation",
  "Preparing PowerPoint",
  "Completed",
];
const selectColumns =
  "id,user_id,title,subject,class_level,language,source_mode,source_name,source_path,slides,slide_count,status,generation_status,pptx_path,download_count,downloaded_at,error_message,created_at,updated_at" as const;

function rowToDocument(row: PresentationRow): AiPresentationDocument {
  return {
    id: row.id,
    title: row.title,
    subject: row.subject ?? "",
    classLevel: row.class_level ?? "",
    language:
      row.language === "Hindi" ? "Hindi" : row.language === "Hinglish" ? "Hinglish" : "English",
    customization: customizationSchema.parse(
      Array.isArray(row.slides)
        ? ((row.slides as unknown as AiSlide[])[0]?.customization ?? {})
        : {},
    ),
    sourceMode: (["topic", "pdf", "text", "test"].includes(row.source_mode)
      ? row.source_mode
      : "topic") as AiPresentationDocument["sourceMode"],
    sourceName: row.source_name ?? undefined,
    slides: Array.isArray(row.slides) ? (row.slides as unknown as AiSlide[]) : [],
    status: row.status === "ready" ? "ready" : "draft",
    pptxPath: row.pptx_path,
    downloadCount: row.download_count,
  };
}

export function AiPptMaker() {
  const { user, role, loading } = useAuth();
  const queryClient = useQueryClient();
  const generate = useServerFn(generateAiPresentation);
  const generateImage = useServerFn(generateAiSlideImage);
  const [customization, setCustomization] = useState(defaultCustomization);
  const defaultTheme = usePptDefaultTheme();
  const [themeTouched, setThemeTouched] = useState(false);
  useEffect(() => {
    if (defaultTheme.data && !themeTouched) setCustomization(defaultTheme.data);
  }, [defaultTheme.data, themeTouched]);
  const changeCustomization = (value: ReturnType<typeof defaultCustomization>) => {
    setThemeTouched(true);
    setCustomization(value);
  };
  const listTests = useServerFn(listPptTests);
  const getQuestions = useServerFn(getPptQuestions);
  const [view, setView] = useState<View>("dashboard");
  const [document, setDocument] = useState<AiPresentationDocument | null>(null);
  const [filter, setFilter] = useState<LibraryFilter>("all");
  const [mode, setMode] = useState<CreationMode>("topic");
  const [topic, setTopic] = useState("");
  const [subject, setSubject] = useState("Physics");
  const [classLevel, setClassLevel] = useState("Class 12th");
  const [language, setLanguage] = useState<"English" | "Hindi" | "Hinglish">("English");
  const [slideCount, setSlideCount] = useState("10");
  const [difficulty, setDifficulty] = useState<"Beginner" | "Intermediate" | "Advanced">(
    "Intermediate",
  );
  const planChanges = useServerFn(planPresentationChanges);
  const ocrPage = useServerFn(extractSourcePageWithAi);
  const generateDocument = useServerFn(generateDocumentSlides);
  const [sourceFile, setSourceFile] = useState<File | null>(null);
  const [documentSettings, setDocumentSettings] = useState<DocumentSettings>({
    annotationMode: "printed",
    preservation: "smart",
    explanationLevel: "Medium",
    rightsConfirmed: false,
    autoCount: false,
    deepScan: false,
  });
  const [instructions, setInstructions] = useState("");
  const [createChat, setCreateChat] = useState<AssistantMessage[]>([]);
  const [chatPlan, setChatPlan] = useState<AssistantPlan | null>(null);
  const [chatBusy, setChatBusy] = useState(false);
  const [documentProgress, setDocumentProgress] = useState(false);
  const [saveStatus, setSaveStatus] = useState("");
  const dirty = useRef(false);
  const resume = useRef<{
    key: string;
    path: string;
    pages: Map<number, SourcePage>;
    runKey: string;
    results: NonNullable<DocumentResult>[];
  }>({ key: "", path: "", pages: new Map(), runKey: "", results: [] });
  const [sourceText, setSourceText] = useState("");
  const [testId, setTestId] = useState("");
  const [testLanguage, setTestLanguage] = useState<"en" | "hi">("en");
  const [generating, setGenerating] = useState(false);
  const [generationStage, setGenerationStage] = useState(0);
  const [generationDetail, setGenerationDetail] = useState("");
  const [generationError, setGenerationError] = useState("");
  const [saving, setSaving] = useState(false);
  const [downloading, setDownloading] = useState(false);
  const [libraryBusy, setLibraryBusy] = useState("");

  const presentations = useQuery({
    queryKey: ["ai-presentations", user?.id],
    enabled: role === "admin" && !!user,
    queryFn: async () => {
      const { data, error } = await supabase
        .from("ai_presentations")
        .select(selectColumns)
        .order("updated_at", { ascending: false })
        .limit(100);
      if (error) throw error;
      return data ?? [];
    },
  });
  const tests = useQuery({
    queryKey: ["ai-ppt-tests"],
    enabled: role === "admin" && view === "create" && mode === "test",
    queryFn: () => listTests(),
  });

  const rows = useMemo(() => presentations.data ?? [], [presentations.data]);
  const filteredRows = useMemo(
    () =>
      rows.filter((row) => {
        if (filter === "draft") return row.status === "draft";
        if (filter === "downloaded") return row.download_count > 0;
        if (filter === "recent")
          return Date.now() - new Date(row.updated_at).getTime() < 7 * 24 * 60 * 60 * 1000;
        return true;
      }),
    [rows, filter],
  );

  // Automatic draft saving: every editor change is stored a moment after the admin stops.
  useEffect(() => {
    if (view !== "editor" || !document?.id || !dirty.current) return;
    const timer = setTimeout(() => {
      dirty.current = false;
      setSaveStatus("Saving draft…");
      persistDocument(document)
        .then(() => setSaveStatus("Draft saved automatically"))
        .catch(() => {
          dirty.current = true;
          setSaveStatus("Autosave failed — press Save");
        });
    }, 2500);
    return () => clearTimeout(timer);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [document, view]);

  if (loading) return <div className="p-8 text-muted-foreground">Loading AI PPT Maker…</div>;
  if (role !== "admin" || !user) return null;

  async function persistDocument(value: AiPresentationDocument) {
    if (!user) throw new Error("Please sign in as an admin.");
    const payload = {
      user_id: user.id,
      title: value.title.trim(),
      subject: value.subject.trim() || null,
      class_level: value.classLevel.trim() || null,
      language: value.language,
      source_mode: value.sourceMode,
      source_name: value.sourceName || null,
      slides: JSON.parse(
        JSON.stringify(
          value.slides.map((slide) => ({
            ...slide,
            customization: slide.customization ?? value.customization ?? defaultCustomization(),
          })),
        ),
      ) as NonNullable<Json>,
      slide_count: value.slides.length,
      status: value.status,
      generation_status: "completed",
      pptx_path: value.pptxPath || null,
      download_count: value.downloadCount,
      error_message: null,
      source_path: value.source?.path || null,
      source_data: (value.source
        ? JSON.parse(JSON.stringify(value.source))
        : null) as Json,
    };
    const query = value.id
      ? supabase.from("ai_presentations").update(payload).eq("id", value.id).eq("user_id", user.id)
      : supabase.from("ai_presentations").insert(payload);
    const { data, error } = await query.select("id").single();
    if (error) throw error;
    return { ...value, id: data.id };
  }

  async function saveCurrent() {
    if (!document) return;
    setSaving(true);
    try {
      const saved = await persistDocument(document);
      setDocument(saved);
      await presentations.refetch();
      toast.success("Presentation saved");
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "Could not save this presentation.");
    } finally {
      setSaving(false);
    }
  }

  async function sendCreateChat(text: string) {
    const messages = [...createChat, { role: "user" as const, text }];
    setCreateChat(messages);
    setChatBusy(true);
    try {
      const result = await planChanges({
        data: {
          context: "create",
          messages: messages.slice(-16),
          presentation: {
            ...emptyPlanContext,
            sourceName: sourceFile?.name.slice(0, 240) ?? "",
            template: customization.template,
            background: customization.background,
          },
        },
      });
      setChatPlan(result);
      setCreateChat([...messages, { role: "assistant", text: result.reply }]);
    } catch (error) {
      const message = error instanceof Error ? error.message : "The assistant is unavailable.";
      setCreateChat([...messages, { role: "assistant", text: message }]);
      toast.error(message);
    } finally {
      setChatBusy(false);
    }
  }

  async function createPresentation() {
    setGenerating(true);
    setGenerationError("");
    setGenerationDetail("");
    setGenerationStage(0);
    const usesDocument = documentModes.includes(mode) || (!!sourceFile && optionalFileModes.includes(mode));
    setDocumentProgress(usesDocument);
    try {
      validateCustomization({
        ...customization,
        mcqMode: mode === "test" || customization.mcqMode,
      });
      let next: AiPresentationDocument;
      let settings = customization;
      if (mode === "test") {
        if (!testId) throw new Error("Select an existing test.");
        setGenerationDetail("Loading original questions and four options…");
        const result = await getQuestions({ data: { testId, language: testLanguage } });
        if (!result.questions.length)
          throw new Error("This test has no four-option MCQs to export.");
        setGenerationStage(1);
        next = {
          title: result.test.title,
          subject: result.test.subject ?? "",
          classLevel: "",
          language: testLanguage === "hi" ? "Hindi" : "English",
          sourceMode: "test",
          sourceName: result.test.title,
          slides: result.questions.map((question) => ({
            ...questionToAiSlide(question),
            customization,
          })),
          customization,
          status: "draft",
          downloadCount: 0,
        };
      } else {
        // 1. Admin preferences: free-text instructions (or the creation chat) override the form.
        let effTopic = topic.trim();
        let effSubject = subject.trim();
        let effClass = classLevel.trim();
        let effLanguage = language;
        let effCount = slideCount;
        let effPreservation: PreservationMode =
          mode === "explain" ? "explain" : documentSettings.preservation;
        let extraInstruction = "";
        let auto = usesDocument && documentSettings.autoCount;
        let plan: AssistantPlan | null = null;
        if (mode === "chat") {
          if (!chatPlan?.brief.ready)
            throw new Error("Chat with the assistant first so it knows what to create.");
          plan = chatPlan;
        } else if (instructions.trim()) {
          setGenerationDetail("Reading your instructions…");
          try {
            plan = await planChanges({
              data: {
                context: "create",
                messages: [{ role: "user", text: instructions.trim() }],
                presentation: {
                  ...emptyPlanContext,
                  sourceName: sourceFile?.name.slice(0, 240) ?? "",
                  template: customization.template,
                  background: customization.background,
                },
              },
            });
          } catch {
            toast.message(
              "Your instructions will still guide the content, but design preferences in them could not be applied automatically.",
            );
          }
        }
        if (plan) {
          settings = applyDesignPatch(settings, plan.design);
          if (plan.brief.density !== "unchanged")
            settings = { ...settings, density: plan.brief.density };
          if (plan.brief.language !== "unchanged") effLanguage = plan.brief.language;
          if (plan.brief.slideCount > 0) {
            effCount = String(plan.brief.slideCount);
            auto = false;
          }
          if (plan.brief.preservation !== "unchanged" && mode !== "explain")
            effPreservation = plan.brief.preservation;
          if (mode === "chat") {
            effTopic = plan.brief.topic.trim();
            effSubject = plan.brief.subject.trim() || effSubject;
            effClass = plan.brief.classLevel.trim() || effClass;
          }
          extraInstruction = plan.contentInstruction.trim();
          setLanguage(effLanguage);
          if (!auto) setSlideCount(effCount);
        }
        if (mode === "book" && effPreservation === "faithful" && !documentSettings.rightsConfirmed)
          effPreservation = "smart";
        const allInstructions = [mode === "chat" ? "" : instructions.trim(), extraInstruction]
          .filter(Boolean)
          .join("\n")
          .slice(0, 3000);

        if (usesDocument) {
          if (!sourceFile) throw new Error("Choose a file to upload.");
          const kind = sourceKind(sourceFile);
          if (mode === "pptx" && kind !== "pptx")
            throw new Error("Choose a PowerPoint (.pptx) file for this mode.");
          if ((mode === "pdf" || mode === "book") && kind !== "pdf")
            throw new Error("Choose a PDF file for this mode.");
          const total = auto ? null : parseAiSlideCount(effCount);
          const key = `${sourceFile.name}:${sourceFile.size}:${sourceFile.lastModified}:${documentSettings.deepScan}:${documentSettings.annotationMode !== "printed"}`;
          if (resume.current.key !== key)
            resume.current = { key, path: "", pages: new Map(), runKey: "", results: [] };
          const state = resume.current;

          // 2. Private upload of the original, kept for the source comparison.
          setGenerationStage(0);
          if (!state.path) {
            setGenerationDetail(
              `Uploading ${sourceFile.name} (${(sourceFile.size / 1048576).toFixed(1)} MB) to private storage…`,
            );
            const path = `${user!.id}/${crypto.randomUUID()}.${kind}`;
            const { error } = await supabase.storage.from("ai-ppt-sources").upload(path, sourceFile, {
              contentType: kind === "pdf" ? "application/pdf" : PPTX_MIME,
            });
            if (error) throw new Error(`Upload failed: ${error.message}`);
            state.path = path;
          }

          // 3. Page-by-page reading; pictures of pages go to AI text recognition one at a time.
          setGenerationStage(1);
          const unit = kind === "pdf" ? "page" : "slide";
          const read = kind === "pdf" ? readPdfSource : readPptxSource;
          const extracted = await read(sourceFile, {
            includeHandwriting: documentSettings.annotationMode !== "printed",
            deepScan: documentSettings.deepScan,
            cache: state.pages,
            ocr: (input) => ocrPage({ data: input }),
            onReadPage: (page, count) =>
              setGenerationDetail(`Reading ${unit} ${page} of ${count}…`),
            onOcrPage: (done, count, page) => {
              setGenerationStage(2);
              setGenerationDetail(
                `Recognising text on ${unit} ${page} (${done} of ${count} scanned ${unit}s done)…`,
              );
            },
          });
          setGenerationStage(3);
          const handwritten = extracted.pages.filter((page) => page.handwritten.trim()).length;
          const flagged = extracted.pages.filter(
            (page) => page.confidence === "low" || page.warnings.length,
          ).length;
          setGenerationDetail(
            `Handwriting found on ${handwritten} of ${extracted.pages.length} ${unit}s (${documentSettings.annotationMode === "printed" ? "ignored" : "included as notes"}); ${flagged} flagged for manual review.`,
          );

          // 4. Ordered sections, each generated in its own request so nothing is dropped.
          setGenerationStage(4);
          const groups = planSourceGroups(extracted.pages, documentSettings.annotationMode, total);
          const docSettings = customizationSchema.parse({
            ...settings,
            elements:
              effPreservation === "faithful"
                ? [...new Set([...settings.elements, ...faithfulElements])]
                : settings.elements,
          });
          const runKey = JSON.stringify([
            total,
            effPreservation,
            documentSettings,
            effLanguage,
            allInstructions,
            effSubject,
            effClass,
            docSettings.elements,
            docSettings.density,
          ]);
          if (state.runKey !== runKey) {
            state.runKey = runKey;
            state.results = [];
          }
          setGenerationStage(5);
          for (let index = state.results.length; index < groups.length; index++) {
            const group = groups[index];
            if (!group) break;
            const made = state.results.flatMap((result) => result.slides);
            setGenerationDetail(
              `Section ${index + 1} of ${groups.length} (${unit}s ${group.pages[0]}–${group.pages.at(-1)}) · ${made.length} slides created so far…`,
            );
            state.results.push(
              await generateDocument({
                data: {
                  sourceText: group.text,
                  sourcePages: group.pages,
                  sourceName: sourceFile.name.slice(0, 240),
                  kind,
                  preservation: effPreservation,
                  explanationLevel: documentSettings.explanationLevel,
                  verbatimAllowed: mode !== "book" || documentSettings.rightsConfirmed,
                  instructions: allInstructions,
                  subject: effSubject,
                  classLevel: effClass,
                  language: effLanguage,
                  slideCount: group.slideCount,
                  startSlide: made.length + 1,
                  section: index + 1,
                  totalSections: groups.length,
                  presentationTitle: state.results[0]?.title ?? "",
                  previousTitles: made.slice(-20).map((slide) => slide.title.slice(0, 240)),
                  customization: docSettings,
                },
              }),
            );
          }
          const usedImages = new Set<number>();
          const slides = state.results
            .flatMap((result) => result.slides)
            .map((slide): AiSlide => {
              const ai = slide.origin === "ai";
              const only = slide.sourcePages.length === 1 ? slide.sourcePages[0] : undefined;
              const picture =
                !ai && only && !usedImages.has(only) && slide.layout !== "mcq"
                  ? extracted.images.get(only)
                  : undefined;
              if (picture && only && (slide.blocks?.length ?? 0) <= 4) usedImages.add(only);
              else if (picture) return { ...slide, customization: docSettings };
              return {
                ...slide,
                subtitle: ai ? AI_EXPLANATION_LABEL : slide.subtitle,
                customization: ai
                  ? {
                      ...docSettings,
                      elements: [...new Set([...docSettings.elements, "Subtitle" as const])],
                    }
                  : docSettings,
                ...(picture
                  ? {
                      imageData: picture,
                      layout: slide.layout === "diagram" ? slide.layout : ("split" as const),
                    }
                  : {}),
              };
            });
          settings = docSettings;
          next = {
            title: state.results[0]?.title || sourceFile.name.replace(/\.[^.]+$/, ""),
            subject: effSubject,
            classLevel: effClass,
            language: effLanguage,
            sourceMode: "pdf",
            sourceName: sourceFile.name,
            slides,
            customization: docSettings,
            status: "draft",
            downloadCount: 0,
            source: emptySourceData({
              kind,
              fileName: sourceFile.name,
              path: state.path,
              pages: extracted.pages,
              annotationMode: documentSettings.annotationMode,
              preservation: effPreservation,
              explanationLevel: documentSettings.explanationLevel,
              instructions: allInstructions,
              omitted: state.results.flatMap((result) => result.omitted),
              chat: mode === "chat" ? createChat.slice(-40) : [],
            }),
          };
        } else {
          const requestedSlides = parseAiSlideCount(effCount);
          const text = sourceText.trim();
          const sourceName = mode === "text" ? "Pasted notes" : "";
          const aiMode = mode === "text" ? "text" : "topic";
          if (aiMode === "topic" && effTopic.length < 2)
            throw new Error(
              mode === "chat"
                ? "Tell the assistant which topic the presentation is about, or attach a document."
                : "Enter a topic for your presentation.",
            );
          if (mode === "text" && text.length < 40)
            throw new Error("Paste at least 40 characters of educational content.");
          const explainRule =
            mode === "explain"
              ? `DETAILED EXPLANATION PPT (${documentSettings.explanationLevel}): teach the topic slide by slide. Explain every heading, each important point, difficult terms, every formula and its symbols, and diagrams, with relevant examples and step-by-step reasoning in simple language for the class level.`
              : "";
          setGenerationStage(1);
          const result = await generateAiPresentationBatches(
            requestedSlides,
            (batch) =>
              generate({
                data: {
                  mode: aiMode,
                  topic: effTopic,
                  subject: effSubject,
                  classLevel: effClass,
                  language: effLanguage,
                  ...batch,
                  difficulty,
                  sourceText: text,
                  sourceName,
                  instructions: [explainRule, allInstructions].filter(Boolean).join("\n").slice(0, 3000),
                  customization: settings,
                },
              }),
            (completed, total) => {
              setGenerationStage(2);
              setGenerationDetail(
                `${completed} of ${total} slides generated${completed < total ? ` · Creating slides ${completed + 1}–${Math.min(completed + AI_PPT_BATCH_SIZE, total)}…` : "."}`,
              );
            },
          );
          setGenerationStage(2);
          next = {
            title: result.title,
            subject: effSubject,
            classLevel: effClass,
            language: effLanguage,
            sourceMode: aiMode,
            sourceName: sourceName || undefined,
            slides: result.slides,
            customization: settings,
            status: "draft",
            downloadCount: 0,
            source: emptySourceData({
              instructions: allInstructions,
              chat: mode === "chat" ? createChat.slice(-40) : [],
            }),
          };
        }
      }
      if (mode === "test") {
        const additions: AiSlide[] = [];
        if (customization.questionTitle)
          additions.push({
            ...emptyAiSlide("cover"),
            title: next.title,
            bullets: [],
            slideType: "Title Slide",
            customization,
          });
        if (customization.chapterIntro)
          additions.push({
            ...emptyAiSlide("minimal"),
            title: next.subject || next.title,
            bullets: [next.title],
            slideType: "Introduction Slide",
            customization,
          });
        next.slides = [...additions, ...next.slides];
        if (customization.thankYou)
          next.slides.push({
            ...emptyAiSlide("minimal"),
            title: "Thank you",
            bullets: [],
            slideType: "Conclusion Slide",
            customization,
          });
      }
      if (mode !== "test" && settings.generateImages) {
        for (const slide of next.slides) {
          if (!slide.imagePrompt || slide.layout === "mcq" || slide.imageData) continue;
          setGenerationDetail(`Generating illustration for “${slide.title}”…`);
          try {
            const image = await generateImage({ data: { prompt: slide.imagePrompt } });
            slide.imageData = image.imageData;
            if (!["split", "diagram"].includes(slide.layout)) slide.layout = "split";
          } catch (error) {
            toast.error(
              error instanceof Error
                ? error.message
                : "Illustration generation failed; slides are preserved.",
            );
            break;
          }
        }
      }
      if (usesDocument) {
        setGenerationStage(6);
        setGenerationDetail(`Applying the ${settings.template} design to ${next.slides.length} slides…`);
        setGenerationStage(7);
        const review = reviewPresentation(next);
        setGenerationDetail(
          `${review.extractedPages} of ${review.totalPages} source pages have text · ${review.lowConfidencePages.length + review.warningCount} recognition warnings · ${review.unmappedPages.length + review.omittedCount} possible omissions to review.`,
        );
        setGenerationStage(8);
        try {
          await buildAiPpt(next);
        } catch (error) {
          toast.message(
            `Saved as a draft. Before export, fix: ${error instanceof Error ? error.message : "a slide that does not fit."}`,
          );
        }
      } else {
        setGenerationStage(3);
        setGenerationDetail(`Applying the ${settings.template} widescreen design…`);
        setGenerationStage(4);
      }
      const saved = await persistDocument(next);
      setGenerationStage(usesDocument ? 9 : 5);
      resume.current = { key: "", path: "", pages: new Map(), runKey: "", results: [] };
      setDocument(saved);
      setSaveStatus("Draft saved automatically");
      setView("editor");
      await presentations.refetch();
      toast.success(`${saved.slides.length} slides generated and saved as a draft`);
    } catch (error) {
      const message = error instanceof Error ? error.message : "Presentation generation failed.";
      setGenerationError(message);
      toast.error(message);
    } finally {
      setGenerating(false);
    }
  }

  async function downloadPdfCurrent() {
    if (!document) return;
    setDownloading(true);
    try {
      const saved = await persistDocument(document);
      setDocument(saved);
      downloadAiPdf(await buildAiPdf(saved), saved.title);
      toast.success("PDF version downloaded");
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "PDF download failed.");
    } finally {
      setDownloading(false);
    }
  }

  async function downloadCurrent() {
    if (!document || !user) return;
    setDownloading(true);
    try {
      const saved = await persistDocument(document);
      setDocument(saved);
      const blob = await buildAiPpt(saved);
      if (blob.size > 50 * 1024 * 1024)
        throw new Error(
          "This PowerPoint exceeds the 50 MB storage limit. Reduce image sizes and try again.",
        );
      const path = `${user.id}/${saved.id}.pptx`;
      const { error: uploadError } = await supabase.storage
        .from("ai-presentations")
        .upload(path, blob, { contentType: PPTX_MIME, upsert: true });
      if (uploadError) throw uploadError;
      const downloadedAt = new Date().toISOString();
      const { error: updateError } = await supabase
        .from("ai_presentations")
        .update({
          pptx_path: path,
          status: "ready",
          download_count: saved.downloadCount + 1,
          downloaded_at: downloadedAt,
        })
        .eq("id", saved.id!)
        .eq("user_id", user.id);
      if (updateError) throw updateError;
      setDocument({
        ...saved,
        pptxPath: path,
        status: "ready",
        downloadCount: saved.downloadCount + 1,
      });
      downloadAiPresentation(blob, saved.title);
      await presentations.refetch();
      toast.success("Editable PowerPoint downloaded and saved privately");
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "PowerPoint download failed.");
    } finally {
      setDownloading(false);
    }
  }

  async function openRow(row: PresentationRow) {
    const { data, error } = await supabase
      .from("ai_presentations")
      .select("source_data")
      .eq("id", row.id)
      .single();
    if (error) {
      toast.error("Could not open this presentation. Please try again.");
      return;
    }
    dirty.current = false;
    setSaveStatus("");
    setDocument({ ...rowToDocument(row), source: parseSourceData(data.source_data) });
    setView("editor");
  }

  async function downloadRow(row: PresentationRow) {
    if (!user) return;
    setLibraryBusy(row.id);
    try {
      if (!row.pptx_path) {
        await openRow(row);
        toast.message("Open Download PPTX to generate the latest editable file.");
        return;
      }
      const { data, error } = await supabase.storage
        .from("ai-presentations")
        .createSignedUrl(row.pptx_path, 60);
      if (error || !data?.signedUrl)
        throw error ?? new Error("Could not create a private download link.");
      const response = await fetch(data.signedUrl);
      if (!response.ok)
        throw new Error(
          "The saved PowerPoint could not be downloaded. Generate it again from the editor.",
        );
      const bytes = await response.arrayBuffer();
      downloadPpt(
        new Blob([bytes], { type: PPTX_MIME }),
        `AdityaExamHub_AI_PPT_${row.title.replace(/[^\p{L}\p{M}\p{N}]+/gu, "_")}.pptx`,
      );
      const { error: updateError } = await supabase
        .from("ai_presentations")
        .update({
          download_count: row.download_count + 1,
          downloaded_at: new Date().toISOString(),
          status: "ready",
        })
        .eq("id", row.id)
        .eq("user_id", user.id);
      if (updateError) throw updateError;
      await presentations.refetch();
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "Download failed.");
    } finally {
      setLibraryBusy("");
    }
  }

  async function deleteRow(row: PresentationRow) {
    if (!user || !window.confirm(`Delete “${row.title}”? This also removes its saved PowerPoint.`))
      return;
    setLibraryBusy(row.id);
    try {
      if (row.pptx_path) {
        const { error } = await supabase.storage.from("ai-presentations").remove([row.pptx_path]);
        if (error) throw error;
      }
      if (row.source_path) {
        const { error } = await supabase.storage.from("ai-ppt-sources").remove([row.source_path]);
        if (error) throw error;
      }
      const { error } = await supabase
        .from("ai_presentations")
        .delete()
        .eq("id", row.id)
        .eq("user_id", user.id);
      if (error) throw error;
      await presentations.refetch();
      toast.success("Presentation deleted");
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "Could not delete this presentation.");
    } finally {
      setLibraryBusy("");
    }
  }

  if (view === "editor" && document)
    return (
      <div className="p-4 sm:p-6 lg:p-8">
        <AiPptEditor
          value={document}
          onChange={(value) => {
            dirty.current = true;
            setDocument({ ...value, pptxPath: null, status: "draft" });
          }}
          onDownloadPdf={downloadPdfCurrent}
          saveStatus={saveStatus}
          onBack={() => {
            setView("dashboard");
            void presentations.refetch();
          }}
          onSave={saveCurrent}
          onDownload={downloadCurrent}
          saving={saving}
          downloading={downloading}
        />
      </div>
    );

  return (
    <div className="min-h-full bg-surface">
      <section className="relative overflow-hidden border-b border-border bg-primary text-primary-foreground">
        <div className="absolute -right-20 -top-24 size-72 rounded-full border-[38px] border-primary-foreground/10" />
        <div className="absolute right-24 -bottom-28 size-56 rounded-full bg-secondary/30 blur-2xl" />
        <div className="relative max-w-7xl mx-auto px-5 py-9 sm:px-8">
          <div className="flex flex-wrap items-center justify-between gap-5">
            <div>
              <div className="flex items-center gap-2 text-xs font-bold uppercase tracking-[0.2em] text-primary-foreground/75">
                <WandSparkles className="size-4" />
                Admin creative studio
              </div>
              <h1 className="mt-2 text-3xl sm:text-4xl font-extrabold tracking-tight">
                AI PPT MAKER
              </h1>
              <p className="mt-2 max-w-2xl text-sm sm:text-base text-primary-foreground/80">
                Turn a topic, PDF, book, existing PowerPoint, class presentation, notes or test
                into an editable, beautifully designed classroom presentation.
              </p>
            </div>
            {view === "create" ? (
              <Button variant="secondary" onClick={() => setView("dashboard")}>
                Back to dashboard
              </Button>
            ) : (
              <Button
                variant="secondary"
                size="lg"
                onClick={() => {
                  setView("create");
                  setGenerationError("");
                  setGenerationStage(0);
                }}
              >
                <Plus className="size-5" />
                Create New PPT
              </Button>
            )}
          </div>
        </div>
      </section>

      {view === "create" ? (
        <main className="max-w-5xl mx-auto p-5 sm:p-8 space-y-6">
          <div>
            <h2 className="text-2xl font-bold">Create a new presentation</h2>
            <p className="text-sm text-muted-foreground mt-1">
              Choose a source. You can edit every slide before downloading.
            </p>
          </div>
          <Tabs
            value={mode}
            onValueChange={(value) => {
              const nextMode = value as CreationMode;
              setMode(nextMode);
              setGenerationError("");
              setGenerationStage(0);
              setDocumentSettings((current) => ({ ...current, ...modeDefaults[nextMode] }));
              const accept = fileAccept[nextMode] ?? "";
              if (
                sourceFile &&
                !accept.includes(sourceFile.name.toLowerCase().endsWith(".pptx") ? "pptx" : "pdf")
              )
                setSourceFile(null);
            }}
          >
            <TabsList className="grid grid-cols-2 sm:grid-cols-3 h-auto gap-2 bg-transparent p-0">
              {modeTabs.map((tab) => (
                <TabsTrigger
                  key={tab.value}
                  value={tab.value}
                  className="data-[state=active]:bg-primary data-[state=active]:text-primary-foreground border border-border py-3"
                >
                  <tab.icon className="size-4" />
                  {tab.label}
                </TabsTrigger>
              ))}
            </TabsList>
            <div className="mt-5 rounded-2xl border border-border bg-card p-5 sm:p-6 shadow-sm">
              <TabsContent value="topic" className="mt-0 space-y-2">
                <Label htmlFor="ai-topic">Topic</Label>
                <Input
                  id="ai-topic"
                  placeholder="e.g. Coulomb’s Law and Electric Field"
                  value={topic}
                  maxLength={300}
                  onChange={(event) => setTopic(event.target.value)}
                />
                <p className="text-xs text-muted-foreground">
                  AI creates a logical outline, teaching points, relevant formulas, examples and
                  diagrams.
                </p>
              </TabsContent>
              {(documentModes.includes(mode) || optionalFileModes.includes(mode)) && (
                <div className="space-y-4">
                  {mode === "chat" && (
                    <CreateChat
                      messages={createChat}
                      busy={chatBusy}
                      ready={!!chatPlan?.brief.ready}
                      disabled={generating}
                      onSend={(text) => void sendCreateChat(text)}
                    />
                  )}
                  {mode === "explain" && (
                    <div className="space-y-2">
                      <Label htmlFor="ai-explain-topic">Topic to explain (or upload a document below)</Label>
                      <Input
                        id="ai-explain-topic"
                        placeholder="e.g. Electromagnetic Induction"
                        value={topic}
                        maxLength={300}
                        onChange={(event) => setTopic(event.target.value)}
                      />
                    </div>
                  )}
                  <SourceFilePicker
                    id="ai-source-file"
                    file={sourceFile}
                    accept={fileAccept[mode] ?? ".pdf"}
                    disabled={generating}
                    title={fileTitle[mode] ?? "Choose a file"}
                    hint={`${(fileAccept[mode] ?? "").includes("pptx") ? ((fileAccept[mode] ?? "").includes("pdf") ? "PDF or PPTX" : "PPTX") : "PDF"} · up to 100 MB · up to 400 pages · text, scanned and image-based pages · Hindi and English`}
                    onFile={setSourceFile}
                  />
                  <p className="text-xs text-muted-foreground">{modeHelp[mode]}</p>
                  {(documentModes.includes(mode) || sourceFile) && (
                    <DocumentOptions
                      value={documentSettings}
                      onChange={setDocumentSettings}
                      book={mode === "book"}
                      lockPreservation={mode === "explain"}
                      disabled={generating}
                    />
                  )}
                  {mode === "explain" && !sourceFile && (
                    <label className="block space-y-2 text-sm font-medium">
                      <span>Explanation level</span>
                      <select
                        aria-label="Explanation level"
                        disabled={generating}
                        value={documentSettings.explanationLevel}
                        onChange={(event) =>
                          setDocumentSettings({
                            ...documentSettings,
                            explanationLevel: event.target.value as ExplanationLevel,
                          })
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
                </div>
              )}
              <TabsContent value="text" className="mt-0 space-y-2">
                <Label htmlFor="ai-notes">Paste notes or educational content</Label>
                <Textarea
                  id="ai-notes"
                  className="min-h-52"
                  placeholder="Paste chapter notes, definitions, formulas and examples…"
                  value={sourceText}
                  maxLength={120000}
                  onChange={(event) => setSourceText(event.target.value)}
                />
                <p className="text-xs text-muted-foreground text-right">
                  {sourceText.length.toLocaleString()} / 120,000 characters
                </p>
              </TabsContent>
              <TabsContent value="test" className="mt-0 space-y-4">
                <div className="space-y-2">
                  <Label>Select existing test</Label>
                  <Select value={testId} onValueChange={setTestId}>
                    <SelectTrigger aria-label="Select existing test">
                      <SelectValue
                        placeholder={tests.isLoading ? "Loading tests…" : "Choose a test"}
                      />
                    </SelectTrigger>
                    <SelectContent>
                      {tests.data?.map((test) => (
                        <SelectItem key={test.id} value={test.id}>
                          {test.title}
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                </div>
                <div className="space-y-2">
                  <Label>Question language</Label>
                  <Select
                    value={testLanguage}
                    onValueChange={(value) => setTestLanguage(value === "hi" ? "hi" : "en")}
                  >
                    <SelectTrigger>
                      <SelectValue />
                    </SelectTrigger>
                    <SelectContent>
                      <SelectItem value="en">English</SelectItem>
                      <SelectItem value="hi">Hindi (English if unavailable)</SelectItem>
                    </SelectContent>
                  </Select>
                </div>
                <div className="rounded-lg bg-muted p-3 text-sm text-muted-foreground">
                  One original question per slide with exactly four options. Correct answers,
                  explanations and answer keys are never read or included.
                </div>
              </TabsContent>
              {mode !== "test" && (
                <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3 mt-5 pt-5 border-t border-border">
                  <div className="space-y-2">
                    <Label htmlFor="ai-subject">Subject</Label>
                    <Input
                      id="ai-subject"
                      value={subject}
                      maxLength={100}
                      onChange={(event) => setSubject(event.target.value)}
                    />
                  </div>
                  <div className="space-y-2">
                    <Label htmlFor="ai-class">Class / level</Label>
                    <Input
                      id="ai-class"
                      value={classLevel}
                      maxLength={100}
                      onChange={(event) => setClassLevel(event.target.value)}
                    />
                  </div>
                  <div className="space-y-2">
                    <Label>Language</Label>
                    <Select
                      value={language}
                      onValueChange={(value) =>
                        setLanguage(
                          value === "Hindi"
                            ? "Hindi"
                            : value === "Hinglish"
                              ? "Hinglish"
                              : "English",
                        )
                      }
                    >
                      <SelectTrigger>
                        <SelectValue />
                      </SelectTrigger>
                      <SelectContent>
                        <SelectItem value="English">English</SelectItem>
                        <SelectItem value="Hindi">Hindi</SelectItem>
                        <SelectItem value="Hinglish">Hinglish</SelectItem>
                      </SelectContent>
                    </Select>
                  </div>
                  <div className="space-y-2">
                    <Label htmlFor="ai-count">Number of slides</Label>
                    <Input
                      id="ai-count"
                      type="text"
                      inputMode="numeric"
                      value={slideCount}
                      disabled={
                        generating ||
                        (documentSettings.autoCount &&
                          (documentModes.includes(mode) ||
                            (!!sourceFile && optionalFileModes.includes(mode))))
                      }
                      onChange={(event) => {
                        const value = event.target.value;
                        if (/^\d*$/.test(value)) setSlideCount(value);
                      }}
                    />
                    <p className="text-xs text-muted-foreground">
                      Enter any positive whole number. Large presentations are generated in batches.
                    </p>
                  </div>
                  <div className="space-y-2">
                    <Label>Difficulty level</Label>
                    <Select
                      value={difficulty}
                      onValueChange={(value) => setDifficulty(value as typeof difficulty)}
                    >
                      <SelectTrigger>
                        <SelectValue />
                      </SelectTrigger>
                      <SelectContent>
                        <SelectItem value="Beginner">Beginner</SelectItem>
                        <SelectItem value="Intermediate">Intermediate</SelectItem>
                        <SelectItem value="Advanced">Advanced</SelectItem>
                      </SelectContent>
                    </Select>
                  </div>
                </div>
              )}
            </div>
          </Tabs>
          {mode !== "test" && mode !== "chat" && (
            <PreferencePanel value={instructions} onChange={setInstructions} disabled={generating} />
          )}
          <AiPptThemeStudio value={customization} onChange={changeCustomization} />
          <AiPptSettings
            value={customization}
            onChange={changeCustomization}
            testMode={mode === "test"}
          />
          {(generating || generationStage > 0) && (
            <div className="rounded-2xl border border-border bg-card p-5">
              <div className="grid gap-3 sm:grid-cols-3">
                {(documentProgress ? documentProgressLabels : progressLabels).map((label, index) => (
                  <div
                    key={label}
                    className={`flex items-center gap-2 text-sm ${index < generationStage ? "text-success" : index === generationStage ? "font-semibold text-primary" : "text-muted-foreground"}`}
                  >
                    {index < generationStage ? (
                      <Check className="size-4" />
                    ) : index === generationStage && generating ? (
                      <Loader2 className="size-4 animate-spin" />
                    ) : (
                      <span className="grid size-4 place-items-center rounded-full border border-current text-[9px]">
                        {index + 1}
                      </span>
                    )}
                    {label}
                  </div>
                ))}
              </div>
              {generationDetail && (
                <p className="mt-4 text-sm text-muted-foreground">{generationDetail}</p>
              )}
            </div>
          )}
          {generationError && (
            <div
              role="alert"
              className="rounded-xl border border-destructive/30 bg-destructive/5 p-4 text-sm text-destructive"
            >
              {generationError}
              <p className="mt-1 text-muted-foreground">
                Your topic, file, notes and settings are preserved. Pressing Generate again
                continues from the pages and sections that already finished.
              </p>
            </div>
          )}
          <div className="flex justify-end">
            <Button
              size="lg"
              disabled={
                generating ||
                (mode === "test" && tests.isLoading) ||
                (mode === "chat" && !chatPlan?.brief.ready)
              }
              onClick={() => void createPresentation()}
            >
              {generating ? (
                <Loader2 className="size-5 animate-spin" />
              ) : (
                <Sparkles className="size-5" />
              )}
              {generating
                ? "Generating presentation…"
                : mode === "test"
                  ? "Create answer-free Test PPT"
                  : "Generate with AI"}
            </Button>
          </div>
        </main>
      ) : (
        <main className="max-w-7xl mx-auto p-5 sm:p-8 space-y-7">
          <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
            <DashboardStat
              label="My Presentations"
              value={rows.length}
              icon={Files}
              active={filter === "all"}
              onClick={() => setFilter("all")}
            />
            <DashboardStat
              label="Recent PPTs"
              value={
                rows.filter((row) => Date.now() - new Date(row.updated_at).getTime() < 7 * 86400000)
                  .length
              }
              icon={Clock3}
              active={filter === "recent"}
              onClick={() => setFilter("recent")}
            />
            <DashboardStat
              label="Draft Presentations"
              value={rows.filter((row) => row.status === "draft").length}
              icon={Layers3}
              active={filter === "draft"}
              onClick={() => setFilter("draft")}
            />
            <DashboardStat
              label="Downloaded Presentations"
              value={rows.filter((row) => row.download_count > 0).length}
              icon={Download}
              active={filter === "downloaded"}
              onClick={() => setFilter("downloaded")}
            />
          </div>
          <section className="rounded-2xl border border-border bg-card overflow-hidden shadow-sm">
            <div className="flex flex-wrap items-center justify-between gap-3 p-5 border-b border-border">
              <div>
                <h2 className="text-lg font-bold">
                  {filter === "all"
                    ? "My Presentations"
                    : filter === "recent"
                      ? "Recent PPTs"
                      : filter === "draft"
                        ? "Draft Presentations"
                        : "Downloaded Presentations"}
                </h2>
                <p className="text-sm text-muted-foreground">
                  Private to your admin account · reopen, edit or download anytime
                </p>
              </div>
              <Button onClick={() => setView("create")}>
                <Plus className="size-4" />
                Create New PPT
              </Button>
            </div>
            {presentations.isLoading ? (
              <div className="p-10 text-center text-muted-foreground">
                <Loader2 className="size-5 animate-spin inline mr-2" />
                Loading your library…
              </div>
            ) : presentations.error ? (
              <div className="p-8 text-destructive">{presentations.error.message}</div>
            ) : filteredRows.length === 0 ? (
              <div className="p-12 text-center">
                <Presentation className="size-10 mx-auto text-muted-foreground" />
                <h3 className="mt-3 font-semibold">No presentations here yet</h3>
                <p className="mt-1 text-sm text-muted-foreground">
                  Create a deck from a topic, PDF, notes or an existing test.
                </p>
                <Button className="mt-4" onClick={() => setView("create")}>
                  Create your first PPT
                </Button>
              </div>
            ) : (
              <div className="divide-y divide-border">
                {filteredRows.map((row) => (
                  <article
                    key={row.id}
                    data-testid={`presentation-${row.id}`}
                    className="grid gap-4 p-4 sm:grid-cols-[minmax(0,1fr)_auto] sm:items-center sm:p-5"
                  >
                    <div className="flex gap-3 min-w-0">
                      <div className="grid size-11 shrink-0 place-items-center rounded-xl bg-primary/10 text-primary">
                        <Presentation className="size-5" />
                      </div>
                      <div className="min-w-0">
                        <div className="flex flex-wrap items-center gap-2">
                          <h3 className="font-semibold truncate">{row.title}</h3>
                          <Badge variant={row.status === "ready" ? "secondary" : "outline"}>
                            {row.status}
                          </Badge>
                        </div>
                        <p className="mt-1 text-sm text-muted-foreground">
                          {[row.subject, row.class_level, row.language]
                            .filter(Boolean)
                            .join(" · ") || "General presentation"}
                        </p>
                        <p className="mt-1 text-xs text-muted-foreground">
                          {row.slide_count} slides · {row.source_mode.toUpperCase()} · Updated{" "}
                          {new Date(row.updated_at).toLocaleDateString()}{" "}
                          {row.download_count
                            ? `· ${row.download_count} download${row.download_count === 1 ? "" : "s"}`
                            : ""}
                        </p>
                      </div>
                    </div>
                    <div className="flex flex-wrap gap-2 sm:justify-end">
                      <Button variant="outline" size="sm" onClick={() => void openRow(row)}>
                        <BookOpen className="size-4" />
                        Open & edit
                      </Button>
                      <Button
                        variant="secondary"
                        size="sm"
                        disabled={libraryBusy === row.id}
                        onClick={() => void downloadRow(row)}
                      >
                        {libraryBusy === row.id ? (
                          <Loader2 className="size-4 animate-spin" />
                        ) : (
                          <Download className="size-4" />
                        )}
                        Download
                      </Button>
                      <Button
                        variant="ghost"
                        size="icon"
                        aria-label={`Delete ${row.title}`}
                        disabled={libraryBusy === row.id}
                        onClick={() => void deleteRow(row)}
                      >
                        <Trash2 className="size-4 text-destructive" />
                      </Button>
                    </div>
                  </article>
                ))}
              </div>
            )}
          </section>
        </main>
      )}
    </div>
  );
}

function DashboardStat({
  label,
  value,
  icon: Icon,
  active,
  onClick,
}: {
  label: string;
  value: number;
  icon: typeof Files;
  active: boolean;
  onClick: () => void;
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      className={`rounded-2xl border bg-card p-4 text-left shadow-sm transition-colors ${active ? "border-primary ring-1 ring-primary/20" : "border-border hover:border-primary/40"}`}
    >
      <div className="flex items-center justify-between gap-2">
        <span className="text-xs sm:text-sm text-muted-foreground">{label}</span>
        <Icon className="size-4 text-primary" />
      </div>
      <p className="mt-2 text-2xl sm:text-3xl font-extrabold">{value}</p>
    </button>
  );
}
