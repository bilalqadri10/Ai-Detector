import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import clsx from 'clsx';
import { useEffect, useState } from 'react';
import { Card, ErrorBanner, FullPageSpinner, PageHeader, Spinner } from '../components/ui.jsx';
import { api, errorMessage } from '../lib/api.js';

function Stat({ label, value, hint }) {
  return (
    <div className="card p-4">
      <p className="text-xs font-medium uppercase tracking-wide text-slate-500">{label}</p>
      <p className="mt-1 text-2xl font-semibold tabular-nums text-slate-900">{value ?? '-'}</p>
      {hint && <p className="mt-0.5 text-xs text-slate-500">{hint}</p>}
    </div>
  );
}

function NumberField({ id, label, hint, value, onChange, min, max }) {
  return (
    <div>
      <label className="label" htmlFor={id}>{label}</label>
      <input id={id} type="number" className="input" min={min} max={max} value={value} onChange={(e) => onChange(e.target.value === '' ? '' : Number(e.target.value))} />
      {hint && <p className="mt-1 text-xs text-slate-500">{hint}</p>}
    </div>
  );
}

function SettingsForm({ initial }) {
  const queryClient = useQueryClient();
  const [form, setForm] = useState(initial);
  const [saved, setSaved] = useState(false);
  useEffect(() => setForm(initial), [initial]);
  const save = useMutation({
    mutationFn: () =>
      api('/v1/admin/settings', {
        method: 'PATCH',
        body: { retentionHours: form.retentionHours, dedupHours: form.dedupHours, rateLimits: { free: form.rateLimits.free, pro: form.rateLimits.pro } },
      }),
    onSuccess: (data) => {
      queryClient.setQueryData(['admin', 'settings'], data);
      setSaved(true);
      setTimeout(() => setSaved(false), 2000);
    },
  });
  const set = (patch) => setForm((f) => ({ ...f, ...patch }));
  return (
    <form
      className="space-y-4"
      onSubmit={(e) => {
        e.preventDefault();
        save.mutate();
      }}
    >
      <div className="grid gap-4 sm:grid-cols-2">
        <NumberField id="ret" label="Media retention (hours)" hint="Uploads and heatmaps are deleted after this." min={1} max={2160} value={form.retentionHours} onChange={(v) => set({ retentionHours: v })} />
        <NumberField id="dedup" label="Deduplication window (hours)" hint="Identical content reuses the cached verdict." min={0} max={720} value={form.dedupHours} onChange={(v) => set({ dedupHours: v })} />
        <NumberField id="free" label="Free tier (requests / min)" min={1} max={10000} value={form.rateLimits.free} onChange={(v) => set({ rateLimits: { ...form.rateLimits, free: v } })} />
        <NumberField id="pro" label="Pro tier (requests / min)" min={1} max={10000} value={form.rateLimits.pro} onChange={(v) => set({ rateLimits: { ...form.rateLimits, pro: v } })} />
      </div>
      <ErrorBanner error={save.error && errorMessage(save.error)} />
      <div className="flex items-center justify-end gap-3">
        {saved && <span className="text-sm text-emerald-600">Saved</span>}
        <button className="btn-primary" disabled={save.isPending}>
          {save.isPending && <Spinner className="h-4 w-4" />} Save settings
        </button>
      </div>
    </form>
  );
}

export default function Admin() {
  const stats = useQuery({ queryKey: ['admin', 'stats'], queryFn: () => api('/v1/admin/stats'), refetchInterval: 10000 });
  const settings = useQuery({ queryKey: ['admin', 'settings'], queryFn: () => api('/v1/admin/settings') });
  const s = stats.data;
  const inf = s?.inference;
  const status = s?.submissions?.byStatus || {};
  const total = Object.values(status).reduce((a, b) => a + b, 0);

  return (
    <>
      <PageHeader title="Administration" subtitle="Platform health, usage and configuration." />
      <ErrorBanner error={(stats.error || settings.error) && errorMessage(stats.error || settings.error)} className="mb-4" />
      <div className="mb-6 grid grid-cols-2 gap-4 lg:grid-cols-4">
        <Stat label="Users" value={s?.users} />
        <Stat label="Submissions" value={s ? total : undefined} hint={s && `${status.failed || 0} failed`} />
        <Stat label="AI-generated" value={s?.submissions?.byVerdict?.ai_generated ?? (s ? 0 : undefined)} hint="verdicts" />
        <Stat label="Queue" value={s ? (s.queue.waiting ?? 0) + (s.queue.active ?? 0) : undefined} hint={s && `${s.queue.kind} · waiting + active`} />
      </div>
      <div className="grid gap-6 lg:grid-cols-3">
        <Card title="Settings" className="lg:col-span-2">
          {settings.isLoading ? <FullPageSpinner /> : settings.data && <SettingsForm initial={settings.data} />}
        </Card>
        <Card title="Inference service">
          {!inf ? (
            <FullPageSpinner />
          ) : (
            <div className="space-y-3 text-sm">
              <p className="flex items-center gap-2">
                <span className={clsx('h-2 w-2 rounded-full', inf.status === 'ok' ? 'bg-emerald-500' : 'bg-rose-500')} />
                <span className="font-medium text-slate-800">{inf.status === 'ok' ? 'Online' : 'Unreachable'}</span>
                {inf.mode && <span className="rounded bg-slate-100 px-1.5 py-0.5 font-mono text-xs text-slate-600">{inf.mode}</span>}
              </p>
              {['text', 'image'].map((m) => (
                <div key={m} className="rounded-lg border border-slate-200 p-3">
                  <p className="font-medium capitalize text-slate-800">{m}</p>
                  {inf[m] ? (
                    <p className="mt-0.5 text-xs text-slate-500">
                      {inf[m].model_name} v{inf[m].version}
                      {inf[m].combiner && ` · ${inf[m].combiner}`}
                    </p>
                  ) : (
                    <p className="mt-0.5 text-xs text-rose-600">not loaded</p>
                  )}
                </div>
              ))}
              {inf.errors && Object.keys(inf.errors).length > 0 && (
                <ul className="space-y-1 text-xs text-rose-600">
                  {Object.entries(inf.errors).map(([k, v]) => (
                    <li key={k}><span className="font-mono">{k}</span>: {v}</li>
                  ))}
                </ul>
              )}
              {inf.error && <p className="text-xs text-rose-600">{inf.error}</p>}
            </div>
          )}
        </Card>
      </div>
    </>
  );
}
