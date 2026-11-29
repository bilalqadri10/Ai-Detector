import clsx from 'clsx';
import { pct } from '../lib/format.js';

export const VERDICTS = {
  ai_generated: { label: 'Likely AI-generated', short: 'AI-generated', tone: 'rose' },
  manipulated: { label: 'Likely manipulated', short: 'Manipulated', tone: 'rose' },
  real: { label: 'Likely human / authentic', short: 'Human / real', tone: 'emerald' },
  uncertain: { label: 'Uncertain', short: 'Uncertain', tone: 'amber' },
};

const TONES = {
  rose: { badge: 'bg-rose-50 text-rose-700 ring-rose-600/20', dot: 'bg-rose-500', text: 'text-rose-700' },
  emerald: { badge: 'bg-emerald-50 text-emerald-700 ring-emerald-600/20', dot: 'bg-emerald-500', text: 'text-emerald-700' },
  amber: { badge: 'bg-amber-50 text-amber-800 ring-amber-600/20', dot: 'bg-amber-500', text: 'text-amber-700' },
  slate: { badge: 'bg-slate-100 text-slate-600 ring-slate-500/20', dot: 'bg-slate-400', text: 'text-slate-600' },
};

export function toneOf(verdict) {
  return TONES[VERDICTS[verdict]?.tone || 'slate'];
}

export function VerdictBadge({ verdict, status, size = 'sm' }) {
  let label = VERDICTS[verdict]?.short;
  if (!label) label = status === 'failed' ? 'Failed' : status === 'done' ? 'Unknown' : 'Analyzing';
  const tone = status === 'failed' ? TONES.rose : toneOf(verdict);
  return (
    <span
      className={clsx(
        'inline-flex items-center gap-1.5 whitespace-nowrap rounded-full font-medium ring-1 ring-inset',
        tone.badge,
        size === 'lg' ? 'px-3 py-1 text-sm' : 'px-2 py-0.5 text-xs',
      )}
    >
      <span className={clsx('h-1.5 w-1.5 rounded-full', tone.dot, !verdict && status !== 'failed' && 'animate-pulse')} />
      {label}
    </span>
  );
}

/** Horizontal 0-100% meter with the real / uncertain / AI decision bands. */
export function ProbabilityMeter({ p, low = 0.35, high = 0.65 }) {
  return (
    <div>
      <div className="relative py-1">
        <div className="relative h-3 w-full overflow-hidden rounded-full bg-slate-100">
          <div className="absolute inset-y-0 left-0 bg-emerald-200" style={{ width: `${low * 100}%` }} />
          <div className="absolute inset-y-0 bg-amber-200" style={{ left: `${low * 100}%`, width: `${(high - low) * 100}%` }} />
          <div className="absolute inset-y-0 right-0 bg-rose-200" style={{ width: `${(1 - high) * 100}%` }} />
        </div>
        <div
          className="absolute top-0 h-5 w-1.5 -translate-x-1/2 rounded-full bg-slate-900 ring-2 ring-white"
          style={{ left: `${Math.min(99, Math.max(1, p * 100))}%` }}
          aria-label={`AI probability ${pct(p)}`}
        />
      </div>
      <div className="mt-1.5 flex justify-between text-[11px] font-medium uppercase tracking-wide text-slate-400">
        <span>Human</span>
        <span>Uncertain</span>
        <span>AI</span>
      </div>
    </div>
  );
}

const COMPONENT_NAMES = {
  roberta: { name: 'RoBERTa classifier', kind: 'Supervised' },
  binoculars: { name: 'Binoculars score', kind: 'Zero-shot' },
  effnet: { name: 'EfficientNet-B4', kind: 'Supervised' },
  univfd: { name: 'CLIP UnivFD', kind: 'Generator-agnostic' },
};

export function ComponentScores({ components }) {
  const entries = Object.entries(components || {});
  if (!entries.length) return <p className="text-sm text-slate-500">No component scores.</p>;
  return (
    <ul className="space-y-3">
      {entries.map(([key, p]) => {
        const meta = COMPONENT_NAMES[key] || { name: key, kind: '' };
        return (
          <li key={key}>
            <div className="mb-1 flex items-baseline justify-between gap-2 text-sm">
              <span className="font-medium text-slate-700">
                {meta.name}
                {meta.kind && <span className="ml-2 text-xs font-normal text-slate-400">{meta.kind}</span>}
              </span>
              <span className="font-mono text-xs text-slate-600">{pct(p)}</span>
            </div>
            <div className="h-1.5 w-full overflow-hidden rounded-full bg-slate-100">
              <div
                className={clsx('h-full rounded-full', p >= 0.65 ? 'bg-rose-500' : p <= 0.35 ? 'bg-emerald-500' : 'bg-amber-500')}
                style={{ width: `${Math.max(2, p * 100)}%` }}
              />
            </div>
          </li>
        );
      })}
    </ul>
  );
}
