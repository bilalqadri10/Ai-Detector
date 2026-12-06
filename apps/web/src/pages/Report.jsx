import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import clsx from 'clsx';
import { AlertTriangle, ArrowLeft, FlaskConical, Image as ImageIcon, Info, Link2, Trash2, Type } from 'lucide-react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import ImageEvidence from '../components/ImageEvidence.jsx';
import TextEvidence from '../components/TextEvidence.jsx';
import { ComponentScores, ProbabilityMeter, VERDICTS, VerdictBadge, toneOf } from '../components/Verdict.jsx';
import { Card, EmptyState, ErrorBanner, FullPageSpinner, Spinner } from '../components/ui.jsx';
import { api, errorMessage } from '../lib/api.js';
import { formatBytes, formatDate, pct } from '../lib/format.js';

const PENDING = new Set(['queued', 'processing']);

function Detail({ label, children, mono }) {
  return (
    <div className="flex justify-between gap-4 py-2 text-sm">
      <dt className="shrink-0 text-slate-500">{label}</dt>
      <dd className={clsx('min-w-0 truncate text-right text-slate-800', mono && 'font-mono text-xs leading-5')} title={typeof children === 'string' ? children : undefined}>
        {children}
      </dd>
    </div>
  );
}

function VerdictCard({ result }) {
  const meta = VERDICTS[result.verdict] || VERDICTS.uncertain;
  const tone = toneOf(result.verdict);
  return (
    <section className="card overflow-hidden">
      <div className="p-5">
        <p className="text-xs font-medium uppercase tracking-wide text-slate-500">Verdict</p>
        <p className={clsx('mt-1 text-2xl font-semibold tracking-tight', tone.text)}>{meta.label}</p>
        <p className="mt-1 text-sm text-slate-500">
          AI probability <span className="font-semibold text-slate-800">{pct(result.ai_probability)}</span>
          <span className="mx-1.5 text-slate-300">·</span>
          confidence {pct(result.confidence)}
        </p>
        <div className="mt-5">
          <ProbabilityMeter p={result.ai_probability} low={result.thresholds?.low} high={result.thresholds?.high} />
        </div>
      </div>
      {result.verdict === 'uncertain' && (
        <div className="flex gap-2 border-t border-amber-100 bg-amber-50 px-5 py-3 text-xs text-amber-800">
          <Info className="mt-0.5 h-3.5 w-3.5 shrink-0" />
          The detectors could not separate this content confidently. Treat the result as inconclusive.
        </div>
      )}
    </section>
  );
}

function SourceLabel({ sub }) {
  const Icon = sub.modality === 'image' ? ImageIcon : sub.source === 'url' ? Link2 : Type;
  const label = sub.source === 'url' ? sub.url : sub.filename || (sub.modality === 'text' ? 'Pasted text' : 'Upload');
  return (
    <span className="flex min-w-0 items-center gap-2">
      <Icon className="h-4 w-4 shrink-0 text-slate-400" />
      <span className="truncate">{label}</span>
    </span>
  );
}

export default function Report() {
  const { id } = useParams();
  const navigate = useNavigate();
  const queryClient = useQueryClient();
  const { data: sub, error, isLoading } = useQuery({
    queryKey: ['submission', id],
    queryFn: () => api(`/v1/submissions/${id}`),
    refetchInterval: (query) => (PENDING.has(query.state.data?.status) ? 1500 : false),
  });
  const del = useMutation({
    mutationFn: () => api(`/v1/submissions/${id}`, { method: 'DELETE' }),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['submissions'] });
      navigate('/history');
    },
  });

  if (isLoading) return <FullPageSpinner label="Loading report…" />;
  if (error) {
    return (
      <div className="card">
        <EmptyState icon={AlertTriangle} title="Report unavailable" body={errorMessage(error)} action={<Link className="btn-secondary" to="/history">Back to history</Link>} />
      </div>
    );
  }

  const result = sub.result;
  const isStub = result?.model_name?.startsWith('stub');
  const notes = result?.evidence?.notes?.filter((n) => !n.startsWith('Stub mode')) || [];
  // present only when more than one language detector is loaded
  const lang = result?.evidence?.language;

  return (
    <>
      <div className="mb-6 flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
        <div className="min-w-0">
          <Link to="/history" className="mb-2 inline-flex items-center gap-1 text-sm text-slate-500 hover:text-slate-800">
            <ArrowLeft className="h-4 w-4" /> History
          </Link>
          <div className="flex min-w-0 flex-wrap items-center gap-3">
            <h1 className="min-w-0 text-xl font-semibold tracking-tight text-slate-900">
              <SourceLabel sub={sub} />
            </h1>
            <VerdictBadge verdict={sub.verdict} status={sub.status} />
            {sub.cached && <span className="rounded-full bg-slate-100 px-2 py-0.5 text-xs text-slate-600">cached result</span>}
          </div>
          <p className="mt-1 text-sm text-slate-500">Submitted {formatDate(sub.createdAt)}</p>
        </div>
        <button
          type="button"
          className="btn-danger self-start"
          disabled={del.isPending}
          onClick={() => window.confirm('Delete this report and its media?') && del.mutate()}
        >
          {del.isPending ? <Spinner className="h-4 w-4" /> : <Trash2 className="h-4 w-4" />} Delete
        </button>
      </div>

      {isStub && (
        <div className="mb-6 flex gap-2 rounded-lg border border-violet-200 bg-violet-50 px-4 py-3 text-sm text-violet-800">
          <FlaskConical className="mt-0.5 h-4 w-4 shrink-0" />
          <span>
            <strong>Stub mode:</strong> the inference service is running without trained models, so this verdict is a placeholder. Start it with
            <code className="mx-1 rounded bg-violet-100 px-1 font-mono text-xs">INFERENCE_MODE=real</code>for real predictions.
          </span>
        </div>
      )}
      <ErrorBanner error={del.error && errorMessage(del.error)} className="mb-6" />

      {PENDING.has(sub.status) && (
        <div className="card flex flex-col items-center justify-center gap-3 py-20 text-center">
          <Spinner className="h-8 w-8 text-brand-600" />
          <p className="font-medium text-slate-800">{sub.status === 'queued' ? 'Waiting in queue…' : 'Running detectors…'}</p>
          <p className="text-sm text-slate-500">This page updates automatically.</p>
        </div>
      )}

      {sub.status === 'failed' && (
        <div className="card">
          <EmptyState icon={AlertTriangle} title="Analysis failed" body={sub.error || 'The detectors could not process this content.'} action={<Link to="/analyze" className="btn-primary">Try another</Link>} />
        </div>
      )}

      {sub.status === 'done' && result && (
        <div className="grid gap-6 lg:grid-cols-3">
          <div className="space-y-6 lg:col-span-2">
            <Card
              title="Evidence"
              subtitle={sub.modality === 'text' ? 'Sentence-level AI likelihood' : 'Regions that drove the detector'}
            >
              {sub.modality === 'text' ? (
                <TextEvidence text={sub.text} evidence={result.evidence} />
              ) : (
                <ImageEvidence imageUrl={sub.mediaUrl} evidence={result.evidence} />
              )}
              {notes.length > 0 && (
                <ul className="mt-4 space-y-1 border-t border-slate-100 pt-3 text-xs text-slate-500">
                  {notes.map((n) => (
                    <li key={n} className="flex gap-1.5">
                      <Info className="mt-0.5 h-3 w-3 shrink-0" /> {n}
                    </li>
                  ))}
                </ul>
              )}
            </Card>
          </div>

          <div className="space-y-6">
            <VerdictCard result={result} />
            <Card title="Detector signals" subtitle="AI probability from each model in the ensemble">
              <ComponentScores components={result.components} />
            </Card>
            <Card title="Details" bodyClassName="px-5 py-2">
              <dl className="divide-y divide-slate-100">
                <Detail label="Model">{result.model_name}</Detail>
                <Detail label="Version" mono>{result.model_version}</Detail>
                {lang && (
                  <Detail label="Language">
                    {lang.detected.toUpperCase()}
                    {lang.confidence > 0
                      ? ` (${Math.round(lang.confidence * 100)}% confident)`
                      : ' (could not tell, used the default detector)'}
                  </Detail>
                )}
                <Detail label="Inference time">{result.latency_ms} ms</Detail>
                {sub.size != null && <Detail label="Size">{formatBytes(sub.size)}</Detail>}
                <Detail label="SHA-256" mono>{sub.sha256}</Detail>
                <Detail label="Media deleted">{formatDate(sub.expiresAt)}</Detail>
              </dl>
            </Card>
          </div>
        </div>
      )}
    </>
  );
}
