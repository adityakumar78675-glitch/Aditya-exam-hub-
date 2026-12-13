# AI PPT Maker
- [x] Remove Movies navigation, admin tools, upload UI and student routes while preserving existing movie data/files.
- [x] Add admin-only AI PPT Maker dashboard and private presentation library.
- [x] Connect Topic, PDF and Text modes to server-side AI; add answer-safe Test to PPT.
- [x] Add editable slide preview/editor, regeneration, layouts, image replacement and genuine PPTX downloads.
- [x] Add focused automated tests and verify admin flows, PDF extraction, Hindi/English, 16:9 output and saved downloads.
- [x] Address the three active storage security findings without weakening authorized note access.

# External verification
- [ ] Microsoft PowerPoint and Google Slides are unavailable in this environment; downloaded decks were validated as complete packages and opened/rendered with LibreOffice.

# Editable slide count
- [x] Replace clamped numeric input with clearable string state and submit-time validation.
- [x] Generate exact counts in bounded batches without arbitrary deck limits.
- [x] Test 1/5/10/30/50/100/150 input values, clearing, Backspace/Delete and field/mode preservation in the running app; 48 focused tests passed. Real AI 1/31-slide downloads opened in LibreOffice; export fixtures verified through 250 slides.

# Slide customization upgrade
- [x] Add persistent slide types, content elements, layouts, designs and typography controls.
- [x] Connect settings to subject-aware AI generation, MCQ mode and slide regeneration.
- [x] Share fitted slide scenes between preview and editable PPTX export; extend individual slide editing.
- [x] Verify all types/layouts and backgrounds, six real subject downloads, editing, persistence, MCQ safety and real downloads. 112 focused tests passed; a 23-slide fixture including Hindi, six subject decks and an AI-illustrated regenerated slide opened in LibreOffice. Student access was denied in the running app. Verification-created decks and storage files were removed.

# Template gallery and global design
- [x] Add twelve distinct templates, Classic default, five MCQ layouts and shared editable scene rendering.
- [x] Add gallery, theme settings, scoped application, background upload and reusable private defaults.
- [x] Verify template exports, Hindi/English fitting, editor application and saved defaults. 142 focused tests passed; all twelve templates downloaded in a genuine 16:9 deck and rendered in LibreOffice. Live current/selected/all application, current-design copying, independent fonts, background upload, private save/reusable default and editor download passed; verification rows/files were removed.
