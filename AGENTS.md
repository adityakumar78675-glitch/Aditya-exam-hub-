# Architecture
- PowerPoint exports use a dedicated admin-authenticated server read that projects question text and four options only; answer fields never enter the export workflow.
- Generate PowerPoint files in the browser from that authorized payload using a shared layout model and editable PptxGenJS shapes/text; this avoids Worker-only package incompatibilities and keeps preview/export consistent.
- Prebundle PptxGenJS but exclude its optional npm https dependency from Vite optimization; that package otherwise shadows Node HTTPS in unrelated server dependencies.
- AI PPT Maker uses admin-verified streamed Responses with strict JSON schemas; PDF/text generation must remain source-grounded and API credentials stay server-side.
- AI presentation slides and downloads are owner-scoped in `ai_presentations` and the private `ai-presentations` bucket; Test to PPT reuses the explicit answer-free question projection.
- AI PPT count stays a controlled digit string until Generate validates it; sequential admin-authenticated batches bound each AI response, not deck length, and preserve continuation context and slide order.
- Slide customization is validated centrally and persisted with each slide in the existing JSON payload; this keeps legacy decks compatible without new ownership rules.
- Preview and PPTX consume the same fitted inch-based scene; editable text, cells, diagram nodes and decorations must never use separate layout calculations.
- MCQ scenes are an allowlist of question/number/four options only; ignore all other fields and never regenerate imported test questions through AI.
