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
- [ ] Add persistent slide types, content elements, layouts, designs and typography controls.
- [ ] Connect settings to subject-aware AI generation, MCQ mode and slide regeneration.
- [ ] Share fitted slide scenes between preview and editable PPTX export; extend individual slide editing.
- [ ] Verify all types/layouts, six subjects, editing, persistence, MCQ safety and real downloads.
