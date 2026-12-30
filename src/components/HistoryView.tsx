import { useCallback, useEffect, useState } from 'react';
import {
  ArrowUpRight,
  Bookmark,
  Check,
  Copy,
  Loader2,
  Search,
  Trash2,
} from 'lucide-react';
import { api, ApiError, formatDateTime } from '../lib/api';
import { CAPTION_CATEGORIES, type CaptionRecord } from '../types';

interface HistoryViewProps {
  refreshSignal: number;
  onLoadIntoStudio: (caption: CaptionRecord) => void;
  onNotify: (message: string, tone?: 'success' | 'error') => void;
  onNavigateStudio: () => void;
}

export function HistoryView({
  refreshSignal,
  onLoadIntoStudio,
  onNotify,
  onNavigateStudio,
}: HistoryViewProps) {
  const [items, setItems] = useState<CaptionRecord[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [savedOnly, setSavedOnly] = useState(false);
  const [category, setCategory] = useState<string>('All');
  const [search, setSearch] = useState('');
  const [copiedId, setCopiedId] = useState<string | null>(null);
  const [busyId, setBusyId] = useState<string | null>(null);

  const loadHistory = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const res = await api.listCaptions({
        savedOnly,
        category,
        q: search,
      });
      setItems(res.captions);
    } catch (err) {
      setError(err instanceof ApiError ? err.message : 'Unable to load caption history.');
    } finally {
      setLoading(false);
    }
  }, [savedOnly, category, search]);

  useEffect(() => {
    const timer = window.setTimeout(() => {
      void loadHistory();
    }, 150);
    return () => window.clearTimeout(timer);
  }, [loadHistory, refreshSignal]);

  async function handleToggleSave(item: CaptionRecord) {
    setBusyId(item.id);
    try {
      const res = await api.toggleSaveCaption(item.id, !item.saved);
      setItems((prev) =>
        prev
          .map((row) => (row.id === item.id ? res.caption : row))
          .filter((row) => (savedOnly ? row.saved : true)),
      );
      onNotify(res.caption.saved ? 'Saved caption.' : 'Removed from saved captions.');
    } catch (err) {
      onNotify(err instanceof ApiError ? err.message : 'Could not update bookmark.', 'error');
    } finally {
      setBusyId(null);
    }
  }

  async function handleDelete(item: CaptionRecord) {
    setBusyId(item.id);
    try {
      await api.deleteCaption(item.id);
      setItems((prev) => prev.filter((row) => row.id !== item.id));
      onNotify('Caption deleted from history.');
    } catch (err) {
      onNotify(err instanceof ApiError ? err.message : 'Could not delete caption.', 'error');
    } finally {
      setBusyId(null);
    }
  }

  async function handleCopy(item: CaptionRecord) {
    const text = item.hashtags.length
      ? `${item.caption}\n\n${item.hashtags.join(' ')}`
      : item.caption;
    try {
      await navigator.clipboard.writeText(text);
      setCopiedId(item.id);
      onNotify('Caption and hashtags copied.');
      window.setTimeout(() => setCopiedId((prev) => (prev === item.id ? null : prev)), 2000);
    } catch {
      onNotify('Unable to copy automatically.', 'error');
    }
  }

  return (
    <div className="space-y-7">
      <div className="border-b border-[#262626] pb-5 flex flex-col sm:flex-row sm:items-end justify-between gap-4">
        <div>
          <h1 className="font-display text-[36px] font-bold tracking-tight text-white leading-[1.16]">
            Caption History
          </h1>
          <p className="mt-2 text-[16px] text-[#A3A3A3]">
            Browse, search, copy, and reuse captions generated in your studio.
          </p>
        </div>

        <div className="flex items-center p-1 bg-[#171717] border border-[#262626] rounded-xl self-start">
          <button
            type="button"
            onClick={() => setSavedOnly(false)}
            className={`px-3.5 py-2 text-xs font-semibold rounded-lg transition-colors whitespace-nowrap ${
              !savedOnly
                ? 'bg-[#262626] text-white border border-[#3B82F6]/60'
                : 'text-[#A3A3A3] hover:text-white border border-transparent'
            }`}
          >
            All Captions
          </button>
          <button
            type="button"
            onClick={() => setSavedOnly(true)}
            className={`px-3.5 py-2 text-xs font-semibold rounded-lg transition-colors whitespace-nowrap ${
              savedOnly
                ? 'bg-[#262626] text-white border border-[#3B82F6]/60'
                : 'text-[#A3A3A3] hover:text-white border border-transparent'
            }`}
          >
            Saved Only
          </button>
        </div>
      </div>

      {/* Filters */}
      <div className="grid grid-cols-1 sm:grid-cols-12 gap-3">
        <div className="sm:col-span-8 relative">
          <Search className="w-4 h-4 text-[#A3A3A3] absolute left-4 top-1/2 -translate-y-1/2" />
          <input
            type="text"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search by topic, text, or hashtag..."
            className="w-full h-11 pl-11 pr-4 rounded-xl border border-[#262626] bg-[#171717] text-[16px] text-white placeholder:text-[#737373] focus:outline-none focus:border-[#3B82F6] focus:ring-2 focus:ring-[#3B82F6]/25 transition-colors"
          />
        </div>
        <div className="sm:col-span-4">
          <select
            aria-label="Filter by category"
            value={category}
            onChange={(e) => setCategory(e.target.value)}
            className="w-full h-11 px-4 rounded-xl border border-[#262626] bg-[#171717] text-sm text-white focus:outline-none focus:border-[#3B82F6]"
          >
            <option value="All">All Categories</option>
            {CAPTION_CATEGORIES.map((c) => (
              <option key={c} value={c}>
                {c}
              </option>
            ))}
          </select>
        </div>
      </div>

      {error && (
        <div
          role="alert"
          className="p-4 rounded-xl bg-[#2A1215] border border-[#7F1D1D] text-sm text-[#FCA5A5]"
        >
          {error}
        </div>
      )}

      {loading ? (
        <div className="p-12 text-center border border-[#262626] rounded-2xl bg-[#171717]">
          <Loader2 className="w-5 h-5 animate-spin text-[#3B82F6] mx-auto" />
          <p className="mt-2.5 text-sm text-[#A3A3A3]">Loading your caption history...</p>
        </div>
      ) : items.length === 0 ? (
        <div className="p-12 text-center border border-[#262626] rounded-2xl bg-[#171717]">
          <h3 className="font-display text-xl font-bold text-white">
            {savedOnly ? 'No saved captions yet' : 'No captions generated yet'}
          </h3>
          <p className="mt-2 text-[16px] text-[#A3A3A3] max-w-md mx-auto">
            {savedOnly
              ? 'Bookmark your favourite LinkedIn drafts inside the studio so they are easy to find here.'
              : 'Generate your first LinkedIn caption in the studio to build your personal content library.'}
          </p>
          <button
            type="button"
            onClick={onNavigateStudio}
            className="btn-blue-gradient mt-6 h-11 px-6 rounded-xl text-sm font-semibold"
          >
            Open Caption Studio
          </button>
        </div>
      ) : (
        <div className="space-y-4">
          {items.map((item) => (
            <article
              key={item.id}
              className="p-6 space-y-3.5 rounded-2xl bg-[#171717] border border-[#262626] card-hover"
            >
              <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-3">
                <div className="min-w-0">
                  <div className="text-xs text-[#A3A3A3] flex items-center flex-wrap gap-1.5">
                    <span className="font-semibold text-[#60A5FA]">{item.category}</span>
                    <span aria-hidden="true">·</span>
                    <span>{item.tone}</span>
                    <span aria-hidden="true">·</span>
                    <span>{item.language}</span>
                    <span aria-hidden="true">·</span>
                    <span>{item.length}</span>
                    <span aria-hidden="true">·</span>
                    <span className="font-mono tabular-nums">{formatDateTime(item.createdAt)}</span>
                  </div>
                  <h3 className="mt-1.5 font-display text-lg font-bold text-white">
                    {item.topic}
                  </h3>
                </div>

                <div className="flex items-center gap-2 shrink-0">
                  <button
                    type="button"
                    onClick={() => void handleCopy(item)}
                    className="h-9 px-3 rounded-xl border border-[#262626] bg-[#0A0A0A] hover:bg-[#1F1F1F] hover:border-[#3B82F6] text-xs font-medium text-white flex items-center gap-1.5 transition-colors whitespace-nowrap"
                  >
                    {copiedId === item.id ? (
                      <Check className="w-3.5 h-3.5 text-[#60A5FA]" />
                    ) : (
                      <Copy className="w-3.5 h-3.5" />
                    )}
                    <span>{copiedId === item.id ? 'Copied' : 'Copy'}</span>
                  </button>

                  <button
                    type="button"
                    disabled={busyId === item.id}
                    onClick={() => void handleToggleSave(item)}
                    aria-label={item.saved ? 'Remove bookmark' : 'Save caption'}
                    className={`h-9 w-9 rounded-xl border flex items-center justify-center transition-all duration-200 ${
                      item.saved
                        ? 'btn-blue-gradient border-transparent'
                        : 'bg-[#0A0A0A] border-[#262626] text-[#A3A3A3] hover:text-white hover:border-[#3B82F6]'
                    }`}
                  >
                    <Bookmark className="w-4 h-4" fill={item.saved ? 'currentColor' : 'none'} />
                  </button>

                  <button
                    type="button"
                    onClick={() => onLoadIntoStudio(item)}
                    title="Load into Studio"
                    aria-label="Load into Studio"
                    className="h-9 w-9 rounded-xl border border-[#262626] bg-[#0A0A0A] hover:bg-[#1F1F1F] hover:border-[#3B82F6] text-white flex items-center justify-center transition-colors"
                  >
                    <ArrowUpRight className="w-4 h-4" />
                  </button>

                  <button
                    type="button"
                    disabled={busyId === item.id}
                    onClick={() => void handleDelete(item)}
                    aria-label="Delete caption"
                    className="h-9 w-9 rounded-xl border border-[#262626] bg-[#0A0A0A] hover:border-[#7F1D1D] hover:text-[#FCA5A5] text-[#A3A3A3] flex items-center justify-center transition-colors"
                  >
                    <Trash2 className="w-4 h-4" />
                  </button>
                </div>
              </div>

              <p className="text-[16px] leading-relaxed text-[#E5E5E5] whitespace-pre-line">
                {item.caption}
              </p>

              {item.hashtags.length > 0 && (
                <p className="text-sm text-[#60A5FA] font-medium pt-1">
                  {item.hashtags.join('  ')}
                </p>
              )}
            </article>
          ))}
        </div>
      )}
    </div>
  );
}
