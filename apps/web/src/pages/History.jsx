import { useInfiniteQuery } from '@tanstack/react-query';
import { ChevronRight, History as HistoryIcon, Image as ImageIcon, Link2, Type } from 'lucide-react';
import { useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { VerdictBadge } from '../components/Verdict.jsx';
import { EmptyState, ErrorBanner, FullPageSpinner, PageHeader, Spinner } from '../components/ui.jsx';
import { api, errorMessage } from '../lib/api.js';
import { pct, timeAgo } from '../lib/format.js';

function TypeIcon({ item }) {
  const Icon = item.modality === 'image' ? ImageIcon : item.source === 'url' ? Link2 : Type;
  return (
    <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-slate-100 text-slate-500">
      <Icon className="h-4 w-4" />
    </span>
  );
}

export default function History() {
  const [modality, setModality] = useState('');
  const [verdict, setVerdict] = useState('');
  const navigate = useNavigate();
  const query = useInfiniteQuery({
    queryKey: ['submissions', { modality, verdict }],
    queryFn: ({ pageParam }) => {
      const qs = new URLSearchParams({ limit: '20' });
      if (pageParam) qs.set('cursor', pageParam);
      if (modality) qs.set('modality', modality);
      if (verdict) qs.set('verdict', verdict);
      return api(`/v1/submissions?${qs}`);
    },
    initialPageParam: null,
    getNextPageParam: (last) => last.nextCursor,
    refetchInterval: (q) =>
      q.state.data?.pages.some((p) => p.items.some((i) => i.status === 'queued' || i.status === 'processing')) ? 2000 : false,
  });
  const items = query.data?.pages.flatMap((p) => p.items) || [];
  const filtered = modality || verdict;

  return (
    <>
      <PageHeader
        title="History"
        subtitle="Everything you have analyzed. Media is removed automatically after the retention period."
        actions={
          <>
            <select className="input w-auto" value={modality} onChange={(e) => setModality(e.target.value)} aria-label="Filter by type">
              <option value="">All types</option>
              <option value="text">Text</option>
              <option value="image">Images</option>
            </select>
            <select className="input w-auto" value={verdict} onChange={(e) => setVerdict(e.target.value)} aria-label="Filter by verdict">
              <option value="">All verdicts</option>
              <option value="ai_generated">AI-generated</option>
              <option value="real">Human / real</option>
              <option value="uncertain">Uncertain</option>
            </select>
          </>
        }
      />
      <ErrorBanner error={query.error && errorMessage(query.error)} className="mb-4" />
      <div className="card overflow-hidden">
        {query.isLoading ? (
          <FullPageSpinner />
        ) : items.length === 0 ? (
          <EmptyState
            icon={HistoryIcon}
            title={filtered ? 'No matching results' : 'Nothing analyzed yet'}
            body={filtered ? 'Try clearing the filters.' : 'Submit some text or an image to see the results here.'}
            action={!filtered && <Link to="/analyze" className="btn-primary">Analyze content</Link>}
          />
        ) : (
          <>
            {/* table on wide screens */}
            <table className="hidden w-full text-left text-sm md:table">
              <thead className="border-b border-slate-200 bg-slate-50 text-xs font-medium uppercase tracking-wide text-slate-500">
                <tr>
                  <th className="px-5 py-3">Content</th>
                  <th className="px-5 py-3">Verdict</th>
                  <th className="px-5 py-3 text-right">AI prob.</th>
                  <th className="px-5 py-3 text-right">Submitted</th>
                  <th className="w-10" />
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {items.map((item) => (
                  <tr key={item.id} className="cursor-pointer transition hover:bg-slate-50" onClick={() => navigate(`/reports/${item.id}`)}>
                    <td className="max-w-0 px-5 py-3">
                      <div className="flex items-center gap-3">
                        <TypeIcon item={item} />
                        <Link to={`/reports/${item.id}`} className="truncate text-slate-800 hover:text-brand-700" onClick={(e) => e.stopPropagation()}>
                          {item.preview || item.filename || 'Untitled'}
                        </Link>
                      </div>
                    </td>
                    <td className="px-5 py-3"><VerdictBadge verdict={item.verdict} status={item.status} /></td>
                    <td className="px-5 py-3 text-right font-mono text-xs text-slate-600">{pct(item.aiProbability)}</td>
                    <td className="whitespace-nowrap px-5 py-3 text-right text-slate-500">{timeAgo(item.createdAt)}</td>
                    <td className="pr-4 text-slate-300"><ChevronRight className="h-4 w-4" /></td>
                  </tr>
                ))}
              </tbody>
            </table>
            {/* list on phones */}
            <ul className="divide-y divide-slate-100 md:hidden">
              {items.map((item) => (
                <li key={item.id}>
                  <Link to={`/reports/${item.id}`} className="flex items-center gap-3 px-4 py-3">
                    <TypeIcon item={item} />
                    <div className="min-w-0 flex-1">
                      <p className="truncate text-sm text-slate-800">{item.preview || item.filename || 'Untitled'}</p>
                      <p className="text-xs text-slate-500">{timeAgo(item.createdAt)} · {pct(item.aiProbability)}</p>
                    </div>
                    <VerdictBadge verdict={item.verdict} status={item.status} />
                  </Link>
                </li>
              ))}
            </ul>
          </>
        )}
      </div>
      {query.hasNextPage && (
        <div className="mt-4 flex justify-center">
          <button className="btn-secondary" onClick={() => query.fetchNextPage()} disabled={query.isFetchingNextPage}>
            {query.isFetchingNextPage && <Spinner className="h-4 w-4" />} Load more
          </button>
        </div>
      )}
    </>
  );
}
