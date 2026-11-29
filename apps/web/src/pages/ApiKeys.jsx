import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Check, Copy, KeyRound } from 'lucide-react';
import { useState } from 'react';
import { Card, EmptyState, ErrorBanner, FullPageSpinner, PageHeader, Spinner } from '../components/ui.jsx';
import { api, errorMessage } from '../lib/api.js';
import { formatDate, timeAgo } from '../lib/format.js';

function NewKey({ value, onDone }) {
  const [copied, setCopied] = useState(false);
  return (
    <div className="mb-6 rounded-xl border border-emerald-200 bg-emerald-50 p-4">
      <p className="text-sm font-medium text-emerald-900">Your new API key</p>
      <p className="mt-0.5 text-xs text-emerald-800">Copy it now. For security it will not be shown again.</p>
      <div className="mt-3 flex flex-col gap-2 sm:flex-row">
        <code className="flex-1 overflow-x-auto rounded-lg border border-emerald-200 bg-white px-3 py-2 font-mono text-sm text-slate-800">{value}</code>
        <button
          type="button"
          className="btn-secondary"
          onClick={async () => {
            try {
              await navigator.clipboard.writeText(value);
              setCopied(true);
            } catch {
              setCopied(false);
            }
          }}
        >
          {copied ? <Check className="h-4 w-4 text-emerald-600" /> : <Copy className="h-4 w-4" />} {copied ? 'Copied' : 'Copy'}
        </button>
        <button type="button" className="btn-ghost" onClick={onDone}>Done</button>
      </div>
    </div>
  );
}

export default function ApiKeys() {
  const queryClient = useQueryClient();
  const [name, setName] = useState('');
  const [created, setCreated] = useState(null);
  const keys = useQuery({ queryKey: ['keys'], queryFn: () => api('/v1/keys') });
  const create = useMutation({
    mutationFn: () => api('/v1/keys', { method: 'POST', body: { name: name.trim() } }),
    onSuccess: (data) => {
      setCreated(data.key);
      setName('');
      queryClient.invalidateQueries({ queryKey: ['keys'] });
    },
  });
  const revoke = useMutation({
    mutationFn: (id) => api(`/v1/keys/${id}`, { method: 'DELETE' }),
    onSuccess: () => queryClient.invalidateQueries({ queryKey: ['keys'] }),
  });

  return (
    <>
      <PageHeader title="API keys" subtitle="Use keys for the browser extension or your own scripts (send them in the X-API-Key header)." />
      {created && <NewKey value={created} onDone={() => setCreated(null)} />}
      <div className="grid gap-6 lg:grid-cols-3">
        <Card title="Create a key" className="h-fit">
          <form
            className="space-y-3"
            onSubmit={(e) => {
              e.preventDefault();
              if (name.trim()) create.mutate();
            }}
          >
            <div>
              <label className="label" htmlFor="key-name">Name</label>
              <input id="key-name" className="input" placeholder="e.g. Chrome extension" value={name} maxLength={60} onChange={(e) => setName(e.target.value)} />
            </div>
            <ErrorBanner error={create.error && errorMessage(create.error)} />
            <button className="btn-primary w-full" disabled={!name.trim() || create.isPending}>
              {create.isPending && <Spinner className="h-4 w-4" />} Create key
            </button>
          </form>
        </Card>

        <section className="card overflow-hidden lg:col-span-2">
          <ErrorBanner error={(keys.error || revoke.error) && errorMessage(keys.error || revoke.error)} className="m-4" />
          {keys.isLoading ? (
            <FullPageSpinner />
          ) : !keys.data?.items.length ? (
            <EmptyState icon={KeyRound} title="No API keys yet" body="Create a key to connect the browser extension." />
          ) : (
            <ul className="divide-y divide-slate-100">
              {keys.data.items.map((k) => (
                <li key={k.id} className="flex flex-col gap-2 px-5 py-4 sm:flex-row sm:items-center sm:justify-between">
                  <div className="min-w-0">
                    <p className="flex items-center gap-2 text-sm font-medium text-slate-800">
                      {k.name}
                      {k.revokedAt && <span className="rounded-full bg-slate-100 px-2 py-0.5 text-xs font-normal text-slate-500">revoked</span>}
                    </p>
                    <p className="mt-0.5 text-xs text-slate-500">
                      <code className="font-mono">{k.prefix}…</code> · created {formatDate(k.createdAt)} · {k.lastUsedAt ? `last used ${timeAgo(k.lastUsedAt)}` : 'never used'}
                    </p>
                  </div>
                  {!k.revokedAt && (
                    <button
                      type="button"
                      className="btn-danger self-start sm:self-auto"
                      disabled={revoke.isPending}
                      onClick={() => window.confirm(`Revoke "${k.name}"? Clients using it will stop working.`) && revoke.mutate(k.id)}
                    >
                      Revoke
                    </button>
                  )}
                </li>
              ))}
            </ul>
          )}
        </section>
      </div>
    </>
  );
}
