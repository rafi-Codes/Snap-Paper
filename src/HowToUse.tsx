import { useState } from 'react'

type GuideMode = 'manual' | 'image'

export default function HowToUse({ hasQuestions, onStartEditing }: {
  hasQuestions: boolean
  onStartEditing: () => void
}) {
  const [mode, setMode] = useState<GuideMode>('manual')

  return (
    <section className="howto-page no-print" aria-labelledby="howto-title">
      <div className="howto-content">
        <header className="howto-hero">
          <div>
            <p className="howto-eyebrow">SNAPPAPER · QUICK GUIDE</p>
            <h1 id="howto-title">Make a question paper, your way</h1>
            <p>Write questions yourself or start with an image. You can review and edit everything before exporting.</p>
          </div>
          <div className="howto-hero-badge" aria-hidden="true">
            <strong>2</strong>
            <span>ways to get<br />started</span>
          </div>
        </header>

        <div className="howto-tabs" role="group" aria-label="Choose a workflow">
          <button type="button" aria-pressed={mode === 'manual'} onClick={() => setMode('manual')}>Write it yourself</button>
          <button type="button" aria-pressed={mode === 'image'} onClick={() => setMode('image')}>Transcribe an image</button>
        </div>

        {mode === 'manual' ? (
          <section className="howto-panel" aria-label="Manual question paper creation">
            <div className="howto-step-grid">
              <article className="howto-step-card">
                <span className="howto-step-number">01</span>
                <div>
                  <h2>Set up your paper</h2>
                  <p>Open <strong>Paper header</strong> to add your school, exam, class, subject, time, and optional logo.</p>
                  <span className="howto-example">Paper header</span>
                </div>
              </article>
              <article className="howto-step-card">
                <span className="howto-step-number">02</span>
                <div>
                  <h2>Add and arrange questions</h2>
                  <p>Add a question, then enter its instruction, text, and marks. Group questions into parts, add MCQs, tables or diagrams, and drag to reorder.</p>
                  <span className="howto-example">Edit · Duplicate · Undo</span>
                </div>
              </article>
              <article className="howto-step-card">
                <span className="howto-step-number">03</span>
                <div>
                  <h2>Preview and export</h2>
                  <p>Check the live A4 pages and marks total. Choose <strong>Export</strong>, then PDF to print or save as PDF, or DOCX to download an editable document.</p>
                  <span className="howto-example">Preview → Export</span>
                </div>
              </article>
            </div>
            <aside className="howto-note">
              <span className="howto-note-mark" aria-hidden="true">i</span>
              <p><strong>Tip:</strong> Drafts save automatically. Marks can use Bangla or English digits and simple sums or products.</p>
            </aside>
          </section>
        ) : (
          <section className="howto-panel" aria-label="Image transcription">
            <div className="howto-step-grid">
              <article className="howto-step-card">
                <span className="howto-step-number">01</span>
                <div>
                  <h2>Choose a question</h2>
                  <p>Add or select a question, then find <strong>Image to question</strong> in its editor. Choose a clear JPG, PNG, or WebP image.</p>
                  <span className="howto-example">Image to question → Choose image</span>
                </div>
              </article>
              <article className="howto-step-card">
                <span className="howto-step-number">02</span>
                <div>
                  <h2>Transcribe it</h2>
                  <p>Read and accept the image-sharing notice, then choose <strong>Transcribe this image</strong>. An internet connection is required.</p>
                  <span className="howto-example">Your image is sent to Google Gemini</span>
                </div>
              </article>
              <article className="howto-step-card">
                <span className="howto-step-number">03</span>
                <div>
                  <h2>Review before adding</h2>
                  <p>Correct unclear text, marks, or choices, then select <strong>Add reviewed content</strong>. You can stage another image before applying the results.</p>
                  <span className="howto-example">Review → Add reviewed content</span>
                </div>
              </article>
            </div>
            <aside className="howto-note">
              <span className="howto-note-mark" aria-hidden="true">!</span>
              <p><strong>Privacy reminder:</strong> Images are sent to Google Gemini for transcription. Avoid images with student personal or sensitive information. Review Google's terms in the transcription panel.</p>
            </aside>
          </section>
        )}

        <div className="howto-actions">
          <span>Questions? You can return to this guide any time.</span>
          <button type="button" className="primary" onClick={onStartEditing}>
            {hasQuestions ? 'Go to the editor' : 'Add your first question'}
          </button>
        </div>
      </div>
    </section>
  )
}
