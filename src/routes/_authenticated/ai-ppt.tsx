import { createFileRoute, useNavigate } from "@tanstack/react-router";
import { useEffect } from "react";
import { AiPptMaker } from "@/components/ai-ppt/AiPptMaker";
import { useAuth } from "@/lib/auth";

export const Route = createFileRoute("/_authenticated/ai-ppt")({
  component: AiPptPage,
  head: () => ({
    meta: [
      { title: "AI PPT Maker — Aditya Exam Hub" },
      {
        name: "description",
        content:
          "Create private, editable educational PowerPoint presentations from topics, PDFs, notes and answer-free test questions.",
      },
      { property: "og:title", content: "AI PPT Maker — Aditya Exam Hub" },
      {
        property: "og:description",
        content:
          "Admin-only AI presentation creation, slide editing and genuine 16:9 PowerPoint downloads.",
      },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary" },
    ],
  }),
});

function AiPptPage() {
  const { role, loading } = useAuth();
  const navigate = useNavigate();
  useEffect(() => {
    if (!loading && role !== "admin") navigate({ to: "/dashboard", replace: true });
  }, [loading, role, navigate]);
  if (loading || role !== "admin")
    return <div className="p-8 text-muted-foreground">Loading AI PPT Maker…</div>;
  return <AiPptMaker />;
}
