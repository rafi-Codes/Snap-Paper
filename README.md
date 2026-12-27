# SnapPaper

Create question papers in Bangla or English, preview the paginated A4 output, and print or save it as a PDF. Drafts autosave in the browser, including uploaded images. Add a single logo and drag or select multiple JPEG, PNG, or WebP images (up to 8 MB each) for questions; each diagram can have a subtitle and be removed individually.

Questions can include standalone multiple-choice options or grouped lettered MCQs under a shared instruction. Image transcription can extract one MCQ, multiple numbered MCQs, or a grouped set; review results and add more images before appending them without replacing earlier MCQs. Diagrams appear above their question instructions in the preview, printout, and DOCX export, arranged two per row and sized to fit with their subtitles.

The current Cloudflare Pages site is [snap-paper.pages.dev](https://snap-paper.pages.dev). The previous `question-paper-maker.pages.dev` project is retained as a rollback option. Browser drafts and installed PWAs are tied to their origin and do not move automatically to the new URL.

Use **Add part** in the question list to create titled groups such as "Part A - Grammar". Add questions directly to a part, drag existing questions onto a part heading, or use the **Part group** selector.

Use **Export DOCX** to download an editable Word document containing the paper header, questions, marks, diagrams, and multiple-choice options.

## Run locally

```sh
npm install
npm run dev
```

## Check a production build

```sh
npm test
npm run build
npm run preview
```

The production preview is installable and available offline after its first visit. PWA installation and service-worker caching require HTTPS or `localhost`; drafts can also be saved over plain HTTP on a local network.

On iPhone or iPad, open the app in Safari, tap **Share**, then choose **Add to Home Screen**. The app asks before applying an available update.

On Android, use the install card to open the browser's native install prompt. Install suggestions can be dismissed and stay dismissed in that browser.

When printing, keep scale at 100%.

## Image-to-question transcription

The image transcription endpoint runs as a Cloudflare Pages Function and calls the Google Gemini API. It accepts JPEG, PNG, and WebP files up to 8 MB. The browser only receives the extracted fields; the Gemini API key stays in the server-side function. Transcription requires an internet connection and is not available offline.

Before using this feature, the app explains that the image is sent to Google and requires confirmation. Google's Gemini API free-tier terms may allow submitted prompts and responses to be used to improve its products. Avoid sending student personal or sensitive information. Free-tier availability and limits can change. If you require a strict no-paid-usage setup, keep billing disabled for the Google Cloud project associated with the API key.

### Local development

1. Create a Gemini API key in [Google AI Studio](https://aistudio.google.com/apikey).
2. Copy `.dev.vars.example` to `.dev.vars` and put the key after `GEMINI_API_KEY=`. `.dev.vars` is git-ignored; never commit or expose the key.
3. Run `npm run dev:pages`. This builds the app and runs it with Wrangler Pages Dev, including the `/api/ocr` function.

### Cloudflare Pages deployment

Deploy this project as the `snap-paper` Cloudflare Pages project with build command `npm run build` and output directory `dist`. Pages automatically deploys the function in `functions/api/ocr.ts` as `/api/ocr`.

In the Pages project's **Settings → Variables and Secrets**, add `GEMINI_API_KEY` as an encrypted secret for every deployed environment. The function is pinned to `gemini-3.5-flash-lite`; it does not accept a model override or fall back to another model. Google's current pricing lists free input and output for this model on the Free tier, but the same model is billable when the Google project uses a paid tier. To prevent paid usage, keep billing disabled for the Google project associated with the API key; when free-tier limits are reached, requests should fail instead of switching to another model. Never put the key in Vite environment variables or frontend code. The function also applies a best-effort limit of five requests per visitor per minute in each running isolate. Before sharing a public deployment, configure an edge rate-limiting rule for `/api/ocr` for stronger protection; check whether that feature is included in the account's plan.

The extraction prompt and response validation are in `src/ocrPrompt.ts` and `src/ocrTypes.ts`. Extracted text and MCQs stay in a review form until the user explicitly adds them. Single MCQs retain the existing selected-question workflow; independent batches are inserted in order and grouped MCQs append under the selected shared instruction. The transcription never infers or adds a correct answer.
