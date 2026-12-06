import { useMemo, useState } from 'react';
import { pct } from '../lib/format.js';

/** Background for a sentence by AI likelihood; neutral below 0.5. */
function shade(score) {
  if (score < 0.5) return undefined;
  const alpha = Math.min(0.55, (score - 0.5) * 1.1);
  return `rgba(244, 63, 94, ${alpha.toFixed(3)})`;
}

/** Splits the text into plain and highlighted segments using span offsets. */
function segment(text, spans) {
  const sorted = [...(spans || [])].filter((s) => s.end > s.start).sort((a, b) => a.start - b.start);
  const out = [];
  let pos = 0;
  for (const s of sorted) {
    const start = Math.max(s.start, pos);
    if (start >= s.end || start >= text.length) continue;
    if (start > pos) out.push({ text: text.slice(pos, start) });
    out.push({ text: text.slice(start, s.end), score: s.score });
    pos = s.end;
  }
  if (pos < text.length) out.push({ text: text.slice(pos) });
  return out;
}

export default function TextEvidence({ text, evidence }) {
  const [show, setShow] = useState(true);
  const parts = useMemo(() => segment(text || '', evidence?.spans), [text, evidence]);
  // The service decides which sentences count as AI, at the same threshold it
  // uses to call a document mixed, and reports the count in evidence.segments.
  // Counting here against a different threshold let this line contradict the
  // note below it ("2 of 4 sentences score as AI-generated" over "1 of 4
  // sentences look machine-written"). Older results have no segments field.
  const seg = evidence?.segments;
  const total = seg?.n_sentences ?? evidence?.spans?.length ?? 0;
  const flagged = seg?.n_ai_sentences ?? (evidence?.spans || []).filter((s) => s.score >= 0.65).length;
  const mixed = Boolean(seg?.mixed);

  return (
    <div>
      <div className="mb-3 flex flex-wrap items-center justify-between gap-3">
        <p className="text-sm text-slate-600">
          <span className="font-semibold text-slate-900">{flagged}</span> of {total} sentences look machine-written
          {mixed && <span className="ml-2 rounded-full bg-amber-100 px-2 py-0.5 text-xs font-medium text-amber-800">mixed authorship</span>}
        </p>
        <div className="flex items-center gap-4">
          <div className="hidden items-center gap-2 text-xs text-slate-500 sm:flex">
            <span>Less likely</span>
            <span className="h-2.5 w-24 rounded-full bg-gradient-to-r from-rose-500/0 via-rose-500/25 to-rose-500/55 ring-1 ring-inset ring-slate-200" />
            <span>More likely AI</span>
          </div>
          <label className="flex cursor-pointer items-center gap-2 text-sm text-slate-600">
            <input type="checkbox" className="h-4 w-4 rounded border-slate-300 text-brand-600" checked={show} onChange={(e) => setShow(e.target.checked)} />
            Highlights
          </label>
        </div>
      </div>
      <div className="max-h-[32rem] overflow-y-auto whitespace-pre-wrap rounded-lg border border-slate-200 bg-slate-50/60 p-4 text-[15px] leading-7 text-slate-800">
        {parts.map((part, i) =>
          part.score === undefined || !show ? (
            <span key={i}>{part.text}</span>
          ) : (
            <span key={i} className="rounded-sm transition-colors" style={{ backgroundColor: shade(part.score) }} title={`AI likelihood ${pct(part.score)}`}>
              {part.text}
            </span>
          ),
        )}
      </div>
    </div>
  );
}
