import { GatewayError, streamResponse } from "@lovable.dev/ai-gateway";
import type { SupabaseClient } from "@supabase/supabase-js";
import type { Database } from "@/integrations/supabase/types";
import { requirePptAdmin } from "./mcq-ppt-model";
import { aiSlideLayouts } from "./ai-ppt-model";
import { contentElements, slideTypes } from "./ai-ppt-customization";

export const slideJsonSchema = {
  type: "object",
  properties: {
    title: { type: "string" },
    bullets: { type: "array", items: { type: "string" }, maxItems: 6 },
    layout: { type: "string", enum: aiSlideLayouts },
    slideType: { type: "string", enum: slideTypes },
    subtitle: { type: "string" },
    blocks: {
      type: "array",
      maxItems: 8,
      items: {
        type: "object",
        properties: {
          element: { type: "string", enum: contentElements },
          text: { type: "string" },
        },
        required: ["element", "text"],
        additionalProperties: false,
      },
    },
    table: {
      type: "array",
      maxItems: 6,
      items: { type: "array", maxItems: 4, items: { type: "string" } },
    },
    options: { type: "array", maxItems: 4, items: { type: "string" } },
    imagePrompt: { type: "string" },
    diagram: { type: "array", items: { type: "string" }, maxItems: 5 },
  },
  required: [
    "title",
    "bullets",
    "layout",
    "diagram",
    "slideType",
    "subtitle",
    "blocks",
    "table",
    "options",
    "imagePrompt",
  ],
  additionalProperties: false,
} as const;

export async function verifyAdmin(context: { userId: string; supabase: SupabaseClient<Database> }) {
  const { data: allowed, error } = await context.supabase.rpc("has_role", {
    _user_id: context.userId,
    _role: "admin",
  });
  if (error) throw new Error(error.message);
  requirePptAdmin(allowed);
}

export async function readStructuredStream(
  payload: Parameters<typeof streamResponse<"openai/gpt-6.1-sol">>[0],
) {
  const stream = await streamResponse(payload);
  let output = "";
  let refusal = "";
  let completed = false;
  for await (const event of stream) {
    if (event.type === "response.output_text.delta") output += event.delta;
    else if (event.type === "response.refusal.delta") refusal += event.delta;
    else if (event.type === "response.completed") completed = true;
  }
  if (refusal)
    throw new Error("The AI declined this request. Change the topic or source and try again.");
  if (!completed || !output.trim())
    throw new Error("The AI returned an incomplete presentation. Please try again.");
  return JSON.parse(output) as unknown;
}

export function handleAiFailure(error: unknown): never {
  if (error instanceof GatewayError) {
    console.error("AI PPT Gateway error", {
      code: error.code,
      httpStatus: error.httpStatus,
      outcome: error.outcome,
      ids: error.ids,
    });
    if (error.httpStatus === 402)
      throw new Error("AI credits need attention before generating more presentations.");
    if (error.httpStatus === 429)
      throw new Error("The AI is busy right now. Please wait a moment and try again.");
    if (error.httpStatus === 403)
      throw new Error("AI presentation generation is not currently permitted for this workspace.");
    throw new Error(
      "The AI service could not generate the presentation. Your input is preserved; please try again.",
    );
  }
  if (error instanceof Error && error.name === "ZodError")
    throw new Error(
      "The AI returned slide content in an unexpected shape or length. Nothing was changed; please try again.",
    );
  throw error;
}

