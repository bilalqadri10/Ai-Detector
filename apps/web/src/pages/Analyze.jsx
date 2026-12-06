import { useMutation, useQueryClient } from '@tanstack/react-query';
import clsx from 'clsx';
import { FileText, Image as ImageIcon, Link2, Type, UploadCloud, X } from 'lucide-react';
import { useEffect, useRef, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { Card, ErrorBanner, PageHeader, Spinner } from '../components/ui.jsx';
import { api, errorMessage } from '../lib/api.js';
import { countWords, formatBytes } from '../lib/format.js';

const TABS = [
  { id: 'text', label: 'Text', icon: Type },
  { id: 'file', label: 'Upload file', icon: UploadCloud },
  { id: 'url', label: 'From URL', icon: Link2 },
];
const ACCEPT = 'image/png,image/jpeg,image/webp,image/gif,image/bmp,application/pdf,.pdf,application/vnd.openxmlformats-officedocument.wordprocessingml.document,.docx,application/vnd.oasis.opendocument.text,.odt,application/rtf,.rtf,.txt,.md';
const MIN_WORDS = 30;
const MAX_MB = 25;

function FileDrop({ file, onFile }) {
  const input = useRef(null);
  const [drag, setDrag] = useState(false);
  const [preview, setPreview] = useState(null);

  useEffect(() => {
    if (!file || !file.type.startsWith('image/')) return setPreview(null);
    const url = URL.createObjectURL(file);
    setPreview(url);
    return () => URL.revokeObjectURL(url);
  }, [file]);

  if (file) {
    return (
      <div className="flex items-center gap-4 rounded-lg border border-slate-200 p-3">
        {preview ? (
          <img src={preview} alt="" className="h-20 w-20 rounded-md object-cover" />
        ) : (
          <div className="flex h-20 w-20 items-center justify-center rounded-md bg-slate-100 text-slate-400">
            <FileText className="h-8 w-8" />
          </div>
        )}
        <div className="min-w-0 flex-1">
          <p className="truncate text-sm font-medium text-slate-800">{file.name}</p>
          <p className="text-xs text-slate-500">{formatBytes(file.size)}</p>
        </div>
        <button type="button" className="btn-ghost p-2" onClick={() => onFile(null)} aria-label="Remove file">
          <X className="h-4 w-4" />
        </button>
      </div>
    );
  }

  return (
    <button
      type="button"
      onClick={() => input.current?.click()}
      onDragOver={(e) => {
        e.preventDefault();
        setDrag(true);
      }}
      onDragLeave={() => setDrag(false)}
      onDrop={(e) => {
        e.preventDefault();
        setDrag(false);
        if (e.dataTransfer.files?.[0]) onFile(e.dataTransfer.files[0]);
      }}
      className={clsx(
        'flex w-full flex-col items-center justify-center rounded-lg border-2 border-dashed px-6 py-12 text-center transition',
        drag ? 'border-brand-500 bg-brand-50' : 'border-slate-300 hover:border-slate-400 hover:bg-slate-50',
      )}
    >
      <UploadCloud className="mb-3 h-8 w-8 text-slate-400" />
      <p className="text-sm font-medium text-slate-700">Drop a file here or click to browse</p>
      <p className="mt-1 text-xs text-slate-500">Images (PNG, JPEG, WebP, GIF, BMP) or documents (PDF, DOCX, ODT, RTF, .txt) · up to {MAX_MB} MB</p>
      <p className="mt-1 text-xs text-slate-400">Text is extracted from documents and scored by the text detector.</p>
      <input ref={input} type="file" accept={ACCEPT} className="hidden" onChange={(e) => onFile(e.target.files?.[0] || null)} />
    </button>
  );
}

export default function Analyze() {
  const [tab, setTab] = useState('text');
  const [text, setText] = useState('');
  const [file, setFile] = useState(null);
  const [url, setUrl] = useState('');
  const [localError, setLocalError] = useState(null);
  const navigate = useNavigate();
  const queryClient = useQueryClient();
  const words = countWords(text);

  const mutation = useMutation({
    mutationFn: () => {
      if (tab === 'text') return api('/v1/detect', { method: 'POST', body: { text } });
      if (tab === 'url') return api('/v1/detect', { method: 'POST', body: { url: url.trim() } });
      const form = new FormData();
      form.append('file', file);
      return api('/v1/detect', { method: 'POST', form });
    },
    onSuccess: (sub) => {
      queryClient.setQueryData(['submission', sub.id], sub);
      queryClient.invalidateQueries({ queryKey: ['submissions'] });
      navigate(`/reports/${sub.id}`);
    },
  });

  function submit(e) {
    e.preventDefault();
    setLocalError(null);
    if (tab === 'text' && !text.trim()) return setLocalError('Paste some text to analyze.');
    if (tab === 'file' && !file) return setLocalError('Choose a file to analyze.');
    if (tab === 'file' && file.size > MAX_MB * 1024 * 1024) return setLocalError(`Files must be smaller than ${MAX_MB} MB.`);
    if (tab === 'url' && !/^https?:\/\/.+/i.test(url.trim())) return setLocalError('Enter a full http(s) URL.');
    mutation.mutate();
  }

  const error = localError || (mutation.error && errorMessage(mutation.error));

  return (
    <>
      <PageHeader title="Analyze content" subtitle="Check whether text or an image was produced by a generative AI model." />
      <div className="grid gap-6 lg:grid-cols-3">
        <form onSubmit={submit} className="card lg:col-span-2">
          <div className="flex gap-1 border-b border-slate-100 px-3 pt-3" role="tablist">
            {TABS.map(({ id, label, icon: Icon }) => (
              <button
                key={id}
                type="button"
                role="tab"
                aria-selected={tab === id}
                onClick={() => {
                  setTab(id);
                  setLocalError(null);
                  mutation.reset();
                }}
                className={clsx(
                  '-mb-px flex items-center gap-2 border-b-2 px-3 py-2.5 text-sm font-medium transition',
                  tab === id ? 'border-brand-600 text-brand-700' : 'border-transparent text-slate-500 hover:text-slate-800',
                )}
              >
                <Icon className="h-4 w-4" />
                {label}
              </button>
            ))}
          </div>

          <div className="space-y-4 p-5">
            {tab === 'text' && (
              <div>
                <textarea
                  className="input min-h-[18rem] resize-y font-[inherit] leading-6"
                  placeholder="Paste an essay, article, review or any passage of text…"
                  value={text}
                  onChange={(e) => setText(e.target.value)}
                  maxLength={100000}
                />
                <div className="mt-2 flex justify-between text-xs">
                  <span className={words > 0 && words < MIN_WORDS ? 'text-amber-700' : 'text-slate-500'}>
                    {words > 0 && words < MIN_WORDS ? `At least ${MIN_WORDS} words are recommended for a reliable verdict` : 'Longer passages give more reliable results'}
                  </span>
                  <span className="font-mono text-slate-500">{words} words</span>
                </div>
              </div>
            )}
            {tab === 'file' && <FileDrop file={file} onFile={setFile} />}
            {tab === 'url' && (
              <div>
                <label className="label" htmlFor="url">Media URL</label>
                <input id="url" className="input" type="url" placeholder="https://example.com/photo.jpg" value={url} onChange={(e) => setUrl(e.target.value)} />
                <p className="mt-2 text-xs text-slate-500">Use a direct link to an image or a .txt file. Web pages are not supported.</p>
              </div>
            )}

            <ErrorBanner error={error} />

            <div className="flex items-center justify-end gap-3">
              {mutation.isPending && <span className="text-sm text-slate-500">Running detectors…</span>}
              <button className="btn-primary" disabled={mutation.isPending}>
                {mutation.isPending && <Spinner className="h-4 w-4" />}
                Analyze
              </button>
            </div>
          </div>
        </form>

        <div className="space-y-6">
          <Card title="How it works">
            <ol className="space-y-4 text-sm text-slate-600">
              {[
                ['Two independent detectors', 'A trained classifier and a generator-agnostic detector each score the content.'],
                ['Calibrated ensemble', 'Their scores are combined into one probability with real, uncertain and AI bands.'],
                ['Evidence, not just a number', 'You see which sentences or image regions drove the verdict.'],
              ].map(([title, body], i) => (
                <li key={title} className="flex gap-3">
                  <span className="flex h-6 w-6 shrink-0 items-center justify-center rounded-full bg-brand-50 text-xs font-semibold text-brand-700">{i + 1}</span>
                  <div>
                    <p className="font-medium text-slate-800">{title}</p>
                    <p className="mt-0.5">{body}</p>
                  </div>
                </li>
              ))}
            </ol>
          </Card>
          <Card title="Supported content">
            <ul className="space-y-2 text-sm text-slate-600">
              <li className="flex items-center gap-2"><Type className="h-4 w-4 text-slate-400" /> Text: essays, articles, reviews</li>
              <li className="flex items-center gap-2"><ImageIcon className="h-4 w-4 text-slate-400" /> Images: diffusion and GAN output</li>
            </ul>
            <p className="mt-3 text-xs text-slate-500">Uploads are deleted automatically after the retention period. Results are probabilistic; use them as one signal among others.</p>
          </Card>
        </div>
      </div>
    </>
  );
}
