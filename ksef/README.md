# Learnova: KSEF 2026 project package

**Project:** Learnova: an intelligent academic workload and assignment prioritisation system
**Students:** Hope Omuka and Emmanuel Kiptoo
**Category:** Computer Science / Software Engineering
**Fair:** Kenya Science and Engineering Fair 2026

This folder contains everything submitted with the project: the report, the
standalone abstract, the research logbook, the user guide, the presentation,
the display board, and the raw evaluation data. The application itself lives
in the repository root (`server/`, `shared/`, `src/`).

## Modes

- **Personal mode:** private homework management on one device (no school/teacher required).
- **School mode:** school ecosystem. School admin sets up the school; students/teachers request to join; admin approves. Join requests create an email/outbox record for the school.

## Package index

| File | What it is |
| --- | --- |
| `01_project_report.docx` / `01_project_report.pdf` | Full report: cover, declarations, abstract, Chapters 1-5, references, appendices. PDF is the print copy. |
| `02_abstract.docx` | Standalone abstract (291 words) for the abstract book. |
| `03_research_logbook.docx` | Research logbook, 14 weekly entries starting **Monday 21 September 2026** (Term Three midterm, Grade 10 CBE calendar) through 18 December 2026, with a summary table and final reflection. |
| `04_user_guide.docx` | How to install and run Learnova, demo accounts, the plain-language student overview and reason panels, student and teacher walkthroughs, a 10-minute demo script, troubleshooting and data care. |
| `08_project_explanation_and_presentation_script.docx` / `.md` | One-document project explanation + 10-minute presentation script + judge Q&A + physical-diary copy section. |
| `05_presentation.pptx` | 15-slide 16:9 presentation with speaker notes. Converted previews in `/tmp` are temporary; the PPTX is the deliverable. |
| `06_display_board.pdf` | Three-panel display board, exact sizes: left 40 x 100 cm, centre 80 x 100 cm, right 40 x 100 cm. Print at 100%. |
| `06_display_board_pages.pptx` | The same topics as ten printable 16:9 PowerPoint pages for mounting on the foundation. |
| `07_evaluation_data/evaluation_results.json` / `.csv` | Every run from `npm run evaluate`: per-scenario results, comparison statistics, weight sensitivity, scalability, and the deep closed-loop and calibration results. |
| `07_evaluation_data/evaluation_summary.md` | Plain-language summary of the evaluation. |
| `07_evaluation_data/weight_sensitivity.csv` | On-time completion under five weight profiles. |
| `07_evaluation_data/scalability.csv` | Analysis time for 10 to 160 active tasks. |
| `assets/fig*.png` | Report figures (architecture, pipeline, fixed scenarios, main metrics, scalability, sensitivity). |
| `assets/screenshots/*.jpeg` | App screenshots used on the board and in the presentation. |
| `assets/dev_stages/stage*.png` | Development diary screenshots (stages 1-58, including lettered variants) referenced by Appendix D in the logbook. |

## Headline results (all from actual runs)

40 randomised runs plus fixed scenarios, paired t-tests:

- On-time completion: **93.48%** Learnova vs **92.69%** EDF (p = 0.337, not significant)
- Blocked first recommendation: **0%** vs **47.73%** (p < 0.001)
- Fixed dependency scenario: **75%** vs **50%** on time
- Tardiness: 1.261 h vs 1.273 h; analysis time 3.3 ms vs 2.8 ms
- 160-task workload analysed in ~45 ms

Closed-loop term simulation (3 seeds x 12 students per policy; the
blocked-pick cost is an explicit assumption):

| Blocked-pick cost | Learnova on-time | EDF on-time | p | Blocked recs (LV / EDF) |
| --- | --- | --- | --- | --- |
| 0 min | 89.0% | 90.2% | 0.002 | 0% / 5.1% |
| 30 min | 89.0% | 88.4% | 0.214 | 0% / 5.7% |
| 60 min | 89.0% | 87.4% | 0.073 | 0% / 5.9% |

Calibration under a harsher-than-assumed reality: Brier score **0.035** over
61 forecasts, with no bin overconfident.

The evaluation measures the scheduling rule on synthetic workloads. It does
not claim changes in real grades, stress or learning; a term-long pilot with
real classes is the stated next step.

## Reproducing the documents

All documents are generated from scripts in this folder (Python 3 with
`python-docx`, `python-pptx`, `matplotlib`):

```bash
cd ksef
python3 make_figures.py        # report figures
python3 build_report.py        # 01_project_report.docx  (+ PDF via LibreOffice)
python3 build_abstract.py     # 02_abstract.docx
python3 build_logbook.py      # 03_research_logbook.docx
python3 build_user_guide.py   # 04_user_guide.docx
python3 make_slide_figures.py # slide charts
python3 build_slides.py       # 05_presentation.pptx
python3 build_board.py        # 06_display_board.pdf
python3 build_board_pages.py  # 06_display_board_pages.pptx
python3 build_explanation.py  # 08_project_explanation_and_presentation_script.docx
```

Evaluation data is regenerated from the repository root with
`npm run evaluate` (the engine is deterministic under fixed seeds and a fixed
clock, so the numbers reproduce). The deep part of the run also writes
`data/evaluation-deep.json`, which the app serves at `/api/evaluation/deep`.

## Before submitting: replace the placeholders

Most school details are filled in (Starehe Boys Centre, Starehe, Nairobi). Two
fields still need the school's own information before printing:

| Placeholder / value to confirm | Appears in | Status |
| --- | --- | --- |
| `[Venue]` | report cover | **TODO** |
| `[Patron Name]` | report cover, logbook | **TODO** |
| `Fred Okono` (Principal) | report cover | Confirmed (replace if needed) |

Checklist:

- [x] School, district and region replaced everywhere (report, abstract, logbook, board, slides)
- [ ] Venue filled in on the report cover
- [ ] Patron name filled in on the report cover and logbook
- [x] Principal name set (Fred Okono) — confirm
- [x] Cover year confirmed (2026)
- [ ] Board printed at 100% and mounted on 40 + 80 + 40 x 100 cm panels
- [ ] `06_display_board_pages.pptx` printed (ten pages) if the topics are mounted separately
- [ ] `01_project_report.pdf` matches the final DOCX after edits
- [ ] Demo database seeded (`npm run seed:reset`) before the live demo
- [ ] `05_presentation.pptx` opened once in PowerPoint/LibreOffice to confirm notes

## Demo accounts (password `password123`)

- Teacher: `teacher@learnova.local`
- Students: `hope@learnova.local`, `emmanuel@learnova.local`, `amina@learnova.local`

Start the app with `start.cmd` (Windows) or `npm start` (Linux/macOS), then
open <http://localhost:4000>.
