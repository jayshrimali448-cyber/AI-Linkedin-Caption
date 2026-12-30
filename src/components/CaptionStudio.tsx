import { useRef, useState, type ChangeEvent, type DragEvent, type FormEvent } from 'react';
import {
  Bookmark,
  Check,
  Copy,
  ImagePlus,
  Loader2,
  Lock,
  RefreshCw,
  Trash2,
} from 'lucide-react';
import { api, ApiError, formatDate } from '../lib/api';
import {
  CAPTION_CATEGORIES,
  CAPTION_LANGUAGES,
  CAPTION_LENGTHS,
  CAPTION_TONES,
  type CaptionCategory,
  type CaptionLanguage,
  type CaptionLength,
  type CaptionRecord,
  type CaptionTone,
  type UserProfile,
} from '../types';

interface CaptionStudioProps {
  user: UserProfile;
  initialDraft?: CaptionRecord | null;
  onClearInitialDraft: () => void;
  onUserUpdated: (user: UserProfile) => void;
  onCaptionSaved: () => void;
  onNavigateBilling: () => void;
  onNotify: (message: string, tone?: 'success' | 'error') => void;
}

const MAX_IMAGE_BYTES = 5 * 1024 * 1024;
const ALLOWED_TYPES = new Set(['image/jpeg', 'image/png', 'image/webp']);

export function CaptionStudio({
  user,
  initialDraft,
  onClearInitialDraft,
  onUserUpdated,
  onCaptionSaved,
  onNavigateBilling,
  onNotify,
}: CaptionStudioProps) {
  const [topic, setTopic] = useState(initialDraft?.topic ?? '');
  const [details, setDetails] = useState(initialDraft?.details ?? '');
  const [category, setCategory] = useState<CaptionCategory>(initialDraft?.category ?? 'Project');
  const [tone, setTone] = useState<CaptionTone>(initialDraft?.tone ?? 'Professional');
  const [language, setLanguage] = useState<CaptionLanguage>(initialDraft?.language ?? 'English');
  const [length, setLength] = useState<CaptionLength>(initialDraft?.length ?? 'Medium');

  const [imagePreviewUrl, setImagePreviewUrl] = useState<string | null>(null);
  const [imageBase64, setImageBase64] = useState<string | null>(null);
  const [imageMimeType, setImageMimeType] = useState<string | null>(null);
  const [imageName, setImageName] = useState<string | null>(null);
  const [isDragging, setIsDragging] = useState(false);

  const [result, setResult] = useState<CaptionRecord | null>(initialDraft ?? null);
  const [editedCaption, setEditedCaption] = useState<string>(initialDraft?.caption ?? '');
  const [generating, setGenerating] = useState(false);
  const [saving, setSaving] = useState(false);
  const [copiedMode, setCopiedMode] = useState<'caption' | 'all' | 'tags' | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [bannerImgFailed, setBannerImgFailed] = useState(false);

  const fileInputRef = useRef<HTMLInputElement>(null);

  function processImageFile(file: File) {
    setError(null);
    if (!ALLOWED_TYPES.has(file.type)) {
      setError('Please upload a PNG, JPG, or WebP image.');
      return;
    }
    if (file.size > MAX_IMAGE_BYTES) {
      setError('Image size must be 5 MB or smaller.');
      return;
    }
    const reader = new FileReader();
    reader.onload = () => {
      const dataUrl = typeof reader.result === 'string' ? reader.result : '';
      if (!dataUrl) {
        setError('Could not read the selected image file.');
        return;
      }
      setImagePreviewUrl(dataUrl);
      setImageBase64(dataUrl);
      setImageMimeType(file.type);
      setImageName(file.name);
    };
    reader.onerror = () => {
      setError('Failed to load the selected image.');
    };
    reader.readAsDataURL(file);
  }

  function handleFileChange(e: ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    if (file) processImageFile(file);
  }

  function handleDrop(e: DragEvent<HTMLDivElement>) {
    e.preventDefault();
    setIsDragging(false);
    const file = e.dataTransfer.files?.[0];
    if (file) processImageFile(file);
  }

  function clearImage() {
    setImagePreviewUrl(null);
    setImageBase64(null);
    setImageMimeType(null);
    setImageName(null);
    if (fileInputRef.current) fileInputRef.current.value = '';
  }

  async function runGeneration() {
    setError(null);
    if (!user.canGenerate) {
      setError(
        'Your 30-day free trial has ended. Subscribe to Studio Pro (₹99/month) to generate captions.',
      );
      return;
    }
    if (topic.trim().length < 3) {
      setError('Enter a clear topic or milestone (at least 3 characters).');
      return;
    }
    if (details.trim().length < 10) {
      setError('Share a few activity details (at least 10 characters) so Gemini can tailor the post.');
      return;
    }

    setGenerating(true);
    try {
      const response = await api.generateCaption({
        topic: topic.trim(),
        details: details.trim(),
        category,
        tone,
        language,
        length,
        imageBase64: imageBase64 ?? undefined,
        imageMimeType: imageMimeType ?? undefined,
        imageName: imageName ?? undefined,
      });
      setResult(response.caption);
      setEditedCaption(response.caption.caption);
      onUserUpdated(response.user);
      onClearInitialDraft();
      onCaptionSaved();
      onNotify('Caption generated and added to your history.');
    } catch (err) {
      const msg =
        err instanceof ApiError ? err.message : 'Unable to generate caption right now. Please try again.';
      setError(msg);
      if (err instanceof ApiError && err.status === 402) {
        onNavigateBilling();
      }
    } finally {
      setGenerating(false);
    }
  }

  function handleSubmit(e: FormEvent) {
    e.preventDefault();
    void runGeneration();
  }

  async function handleCopy(mode: 'caption' | 'all' | 'tags') {
    if (!result) return;
    const tagLine = result.hashtags.join(' ');
    const text =
      mode === 'caption'
        ? editedCaption
        : mode === 'tags'
          ? tagLine
          : `${editedCaption}\n\n${tagLine}`;
    try {
      await navigator.clipboard.writeText(text);
      setCopiedMode(mode);
      onNotify(
        mode === 'tags'
          ? 'Hashtags copied to clipboard.'
          : mode === 'all'
            ? 'Caption and hashtags copied.'
            : 'Caption copied to clipboard.',
      );
      window.setTimeout(() => setCopiedMode((prev) => (prev === mode ? null : prev)), 2000);
    } catch {
      setError('Clipboard copy failed. Please select and copy the text manually.');
    }
  }

  async function handleToggleSave() {
    if (!result) return;
    setSaving(true);
    setError(null);
    try {
      const nextSaved = !result.saved;
      const res = await api.toggleSaveCaption(result.id, nextSaved);
      setResult(res.caption);
      onCaptionSaved();
      onNotify(nextSaved ? 'Caption saved to bookmarks.' : 'Removed from saved captions.');
    } catch (err) {
      setError(err instanceof ApiError ? err.message : 'Could not update saved state.');
    } finally {
      setSaving(false);
    }
  }

  function applyHookAlternative(hook: string) {
    const paragraphs = editedCaption.split(/\n{2,}/);
    if (paragraphs.length > 1) {
      paragraphs[0] = hook;
      setEditedCaption(paragraphs.join('\n\n'));
    } else {
      setEditedCaption(`${hook}\n\n${editedCaption}`);
    }
    onNotify('Opening hook applied to preview.');
  }

  const wordCount = editedCaption.trim() ? editedCaption.trim().split(/\s+/).length : 0;

  return (
    <div className="space-y-7">
      {/* Main Studio heading */}
      <div className="pb-5 border-b border-[#262626] flex flex-col sm:flex-row sm:items-end justify-between gap-4">
        <div>
          <h1 className="font-display text-[36px] font-bold tracking-tight text-white leading-[1.16] text-balance">
            AI LinkedIn Caption Studio
          </h1>
          <p className="mt-2 text-[16px] text-[#A3A3A3] max-w-2xl">
            Upload an optional photo, describe your milestone, and generate polished LinkedIn
            captions and hashtags in English, Marathi, or Hindi.
          </p>
        </div>
        {user.accessTier === 'trial' && (
          <div className="font-mono text-sm text-[#60A5FA] tabular-nums whitespace-nowrap shrink-0">
            {user.trialDaysRemaining} {user.trialDaysRemaining === 1 ? 'day' : 'days'} left in free
            trial
          </div>
        )}
        {user.accessTier === 'subscribed' && (
          <div className="font-mono text-sm text-[#4ADE80] tabular-nums whitespace-nowrap shrink-0">
            Expires {formatDate(user.subscriptionExpiresAt)}
          </div>
        )}
      </div>

      {/* Access restriction banner when expired */}
      {!user.canGenerate && (
        <div className="p-5 rounded-2xl bg-[#171717] border border-[#3B82F6]/40 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div className="flex items-start gap-3">
            <Lock className="w-5 h-5 text-[#60A5FA] shrink-0 mt-0.5" />
            <div>
              <h3 className="font-display text-base font-bold text-white">
                Your Free Trial Has Ended
              </h3>
              <p className="mt-1 text-sm leading-relaxed text-[#A3A3A3]">
                Your 30-day free trial ended on {formatDate(user.trialEndsAt)}. Subscribe for ₹99
                for 1 month to unlock caption generation again.
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onNavigateBilling}
            className="btn-blue-gradient px-5 py-2.5 rounded-xl text-sm font-semibold whitespace-nowrap shrink-0"
          >
            Subscribe Now – ₹99
          </button>
        </div>
      )}

      {/* Main 2-column studio split */}
      <div className="grid grid-cols-1 xl:grid-cols-12 gap-7 items-start">
        {/* Composer card */}
        <form
          onSubmit={handleSubmit}
          className="xl:col-span-6 p-6 sm:p-7 rounded-2xl bg-[#171717] border border-[#262626] space-y-6 card-hover"
        >
          <div className="border-b border-[#262626] pb-4">
            <h2 className="font-display text-xl font-bold tracking-tight text-white">
              Compose LinkedIn Post
            </h2>
            <p className="mt-1 text-sm text-[#A3A3A3]">
              Tailor category, tone, language, and caption length.
            </p>
          </div>

          {/* Image Upload */}
          <div>
            <label className="block text-sm font-medium text-white mb-2">
              Post Image{' '}
              <span className="text-[#A3A3A3] font-normal">(optional · PNG, JPG, WebP up to 5 MB)</span>
            </label>
            <input
              ref={fileInputRef}
              type="file"
              accept="image/png,image/jpeg,image/webp"
              onChange={handleFileChange}
              className="hidden"
            />
            {!imagePreviewUrl ? (
              <div
                role="button"
                tabIndex={0}
                onClick={() => fileInputRef.current?.click()}
                onKeyDown={(e) => {
                  if (e.key === 'Enter' || e.key === ' ') {
                    e.preventDefault();
                    fileInputRef.current?.click();
                  }
                }}
                onDragOver={(e) => {
                  e.preventDefault();
                  setIsDragging(true);
                }}
                onDragLeave={() => setIsDragging(false)}
                onDrop={handleDrop}
                className={`p-6 rounded-xl border border-dashed transition-all duration-200 cursor-pointer text-center ${
                  isDragging
                    ? 'border-[#3B82F6] bg-[#1E293B]/30'
                    : 'border-[#333333] bg-[#0A0A0A] hover:border-[#3B82F6]'
                }`}
              >
                <ImagePlus className="w-5 h-5 mx-auto text-[#60A5FA]" />
                <p className="mt-2 text-sm font-medium text-white">
                  Click to upload an image or drag it here
                </p>
                <p className="mt-1 text-xs text-[#A3A3A3]">
                  Certificates, event photos, project screenshots, or team milestones
                </p>
              </div>
            ) : (
              <div className="rounded-xl border border-[#262626] bg-[#0A0A0A] overflow-hidden">
                <div className="aspect-[16/9] bg-[#0A0A0A] relative">
                  <img
                    src={imagePreviewUrl}
                    alt={imageName || 'Uploaded post preview'}
                    className="w-full h-full object-contain"
                  />
                </div>
                <div className="px-4 py-3 flex items-center justify-between gap-4 border-t border-[#262626] bg-[#171717]">
                  <span className="text-sm text-white truncate">{imageName}</span>
                  <button
                    type="button"
                    onClick={clearImage}
                    className="text-xs font-medium text-[#FCA5A5] hover:underline flex items-center gap-1 whitespace-nowrap shrink-0"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                    <span>Remove</span>
                  </button>
                </div>
              </div>
            )}
          </div>

          {/* Topic */}
          <div>
            <label htmlFor="studio-topic" className="block text-sm font-medium text-white mb-1.5">
              Topic or Milestone Title
            </label>
            <input
              id="studio-topic"
              type="text"
              required
              maxLength={200}
              value={topic}
              onChange={(e) => setTopic(e.target.value)}
              placeholder="e.g., Completed Data Analytics Internship at Aspireya Consulting"
              className="w-full h-12 px-4 rounded-xl border border-[#262626] bg-[#0A0A0A] text-[16px] text-white placeholder:text-[#737373] focus:outline-none focus:border-[#3B82F6] focus:ring-2 focus:ring-[#3B82F6]/25 transition-colors"
            />
          </div>

          {/* Details */}
          <div>
            <div className="flex items-center justify-between mb-1.5">
              <label htmlFor="studio-details" className="text-sm font-medium text-white">
                Activity Details & Takeaways
              </label>
              <span className="font-mono text-xs text-[#A3A3A3] tabular-nums">
                {details.length}/3000
              </span>
            </div>
            <textarea
              id="studio-details"
              rows={5}
              required
              maxLength={3000}
              value={details}
              onChange={(e) => setDetails(e.target.value)}
              placeholder="Share what you built or learned, key outcomes, mentors or teammates to thank, and your next step..."
              className="w-full p-4 rounded-xl border border-[#262626] bg-[#0A0A0A] text-[16px] leading-relaxed text-white placeholder:text-[#737373] focus:outline-none focus:border-[#3B82F6] focus:ring-2 focus:ring-[#3B82F6]/25 resize-y transition-colors"
            />
          </div>

          {/* Category */}
          <div>
            <div className="text-sm font-medium text-white mb-2">Category</div>
            <div className="flex flex-wrap gap-2">
              {CAPTION_CATEGORIES.map((item) => (
                <button
                  key={item}
                  type="button"
                  onClick={() => setCategory(item)}
                  className={`px-3.5 py-2 text-xs font-medium rounded-xl border transition-all duration-200 whitespace-nowrap shrink-0 ${
                    category === item
                      ? 'btn-blue-gradient border-transparent'
                      : 'bg-[#0A0A0A] text-[#A3A3A3] border-[#262626] hover:border-[#3B82F6] hover:text-white'
                  }`}
                >
                  {item}
                </button>
              ))}
            </div>
          </div>

          {/* Tone & Language */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-5">
            <div>
              <div className="text-sm font-medium text-white mb-2">Tone</div>
              <div className="grid grid-cols-2 gap-1.5 p-1 bg-[#0A0A0A] border border-[#262626] rounded-xl">
                {CAPTION_TONES.map((item) => (
                  <button
                    key={item}
                    type="button"
                    onClick={() => setTone(item)}
                    className={`py-2 px-2 text-xs font-medium rounded-lg transition-colors whitespace-nowrap ${
                      tone === item
                        ? 'bg-[#262626] text-white border border-[#3B82F6]/60'
                        : 'text-[#A3A3A3] hover:text-white border border-transparent'
                    }`}
                  >
                    {item}
                  </button>
                ))}
              </div>
            </div>

            <div>
              <div className="text-sm font-medium text-white mb-2">Language</div>
              <div className="grid grid-cols-3 gap-1 p-1 bg-[#0A0A0A] border border-[#262626] rounded-xl">
                {CAPTION_LANGUAGES.map((item) => (
                  <button
                    key={item}
                    type="button"
                    onClick={() => setLanguage(item)}
                    className={`py-2 px-2 text-xs font-medium rounded-lg transition-colors whitespace-nowrap ${
                      language === item
                        ? 'bg-[#262626] text-white border border-[#3B82F6]/60'
                        : 'text-[#A3A3A3] hover:text-white border border-transparent'
                    }`}
                  >
                    {item}
                  </button>
                ))}
              </div>
            </div>
          </div>

          {/* Length */}
          <div>
            <div className="text-sm font-medium text-white mb-2">Caption Length</div>
            <div className="grid grid-cols-3 gap-1.5 p-1 bg-[#0A0A0A] border border-[#262626] rounded-xl">
              {CAPTION_LENGTHS.map((item) => (
                <button
                  key={item.value}
                  type="button"
                  onClick={() => setLength(item.value)}
                  className={`py-2.5 px-2 rounded-lg transition-colors text-center ${
                    length === item.value
                      ? 'bg-[#262626] text-white border border-[#3B82F6]/60'
                      : 'text-[#A3A3A3] hover:text-white border border-transparent'
                  }`}
                >
                  <div className="text-xs font-semibold whitespace-nowrap">{item.label}</div>
                  <div className="text-[11px] font-mono text-[#A3A3A3] mt-0.5 tabular-nums whitespace-nowrap">
                    {item.hint}
                  </div>
                </button>
              ))}
            </div>
          </div>

          {error && (
            <div
              role="alert"
              className="p-3.5 rounded-xl bg-[#2A1215] border border-[#7F1D1D] text-sm leading-relaxed text-[#FCA5A5]"
            >
              {error}
            </div>
          )}

          <div className="pt-1 flex flex-wrap items-center gap-3">
            <button
              type="submit"
              disabled={generating || !user.canGenerate}
              className="btn-blue-gradient h-12 px-6 rounded-xl text-[16px] font-semibold flex items-center justify-center gap-2 disabled:opacity-55 whitespace-nowrap"
            >
              {generating ? (
                <>
                  <Loader2 className="w-4 h-4 animate-spin" />
                  <span>Generating caption...</span>
                </>
              ) : !user.canGenerate ? (
                <>
                  <Lock className="w-4 h-4" />
                  <span>Upgrade Required</span>
                </>
              ) : (
                <span>Generate Caption</span>
              )}
            </button>

            {result && user.canGenerate && (
              <button
                type="button"
                disabled={generating}
                onClick={() => void runGeneration()}
                className="h-12 px-4 rounded-xl border border-[#262626] bg-[#0A0A0A] hover:bg-[#1F1F1F] hover:border-[#3A3A3A] text-sm font-medium text-white flex items-center gap-2 transition-all duration-200 disabled:opacity-50 whitespace-nowrap"
              >
                <RefreshCw className={`w-4 h-4 ${generating ? 'animate-spin' : ''}`} />
                <span>Regenerate</span>
              </button>
            )}
          </div>
        </form>

        {/* Generated preview column */}
        <div className="xl:col-span-6 space-y-6">
          <div className="p-6 sm:p-7 rounded-2xl bg-[#171717] border border-[#262626] card-hover space-y-6">
            <div className="border-b border-[#262626] pb-4 flex items-end justify-between gap-4">
              <div>
                <h2 className="font-display text-xl font-bold tracking-tight text-white">
                  LinkedIn Preview
                </h2>
                <p className="mt-1 text-sm text-[#A3A3A3]">
                  Edit directly before copying or saving to your history.
                </p>
              </div>
              {result && (
                <span className="font-mono text-xs text-[#A3A3A3] tabular-nums whitespace-nowrap">
                  {wordCount} words
                </span>
              )}
            </div>

            {!result && !generating && (
              <div className="rounded-xl border border-[#262626] bg-[#0A0A0A] overflow-hidden">
                <div className="aspect-[16/9] bg-[#111111] relative overflow-hidden">
                  {!bannerImgFailed ? (
                    <img
                      src="/src/assets/images/studio_workspace_banner_1798557062010.jpg"
                      alt="Minimalist consulting desk preview"
                      referrerPolicy="no-referrer"
                      onError={() => setBannerImgFailed(true)}
                      className="w-full h-full object-cover opacity-70"
                    />
                  ) : (
                    <div className="w-full h-full bg-gradient-to-br from-[#171717] to-[#0F172A]" />
                  )}
                  <div className="absolute inset-0 bg-gradient-to-t from-[#0A0A0A] via-transparent to-transparent" />
                </div>
                <div className="p-6">
                  <h3 className="font-display text-lg font-bold text-white">
                    Your generated post will appear here
                  </h3>
                  <p className="mt-2 text-[16px] leading-relaxed text-[#A3A3A3]">
                    Enter your topic and details on the left, then click Generate Caption. Gemini
                    writes a tailored LinkedIn post with relevant hashtags and opening hook ideas.
                  </p>
                </div>
              </div>
            )}

            {generating && (
              <div className="p-6 rounded-xl border border-[#262626] bg-[#0A0A0A] space-y-4">
                <div className="flex items-center gap-3 text-sm text-[#60A5FA] font-medium">
                  <Loader2 className="w-4 h-4 animate-spin" />
                  <span>Crafting your {language} LinkedIn caption...</span>
                </div>
                <div className="space-y-3 animate-pulse">
                  <div className="h-4 bg-[#1F1F1F] rounded w-3/4" />
                  <div className="h-4 bg-[#1F1F1F] rounded w-full" />
                  <div className="h-4 bg-[#1F1F1F] rounded w-5/6" />
                  <div className="h-4 bg-[#1F1F1F] rounded w-2/3" />
                  <div className="h-4 bg-[#1F1F1F] rounded w-4/5 mt-4" />
                  <div className="h-4 bg-[#1F1F1F] rounded w-1/2" />
                </div>
              </div>
            )}

            {result && !generating && (
              <div className="rounded-xl border border-[#262626] bg-[#0A0A0A] overflow-hidden">
                {/* Author bar */}
                <div className="px-5 py-4 border-b border-[#262626] flex items-center justify-between gap-4">
                  <div className="flex items-center gap-3 min-w-0">
                    <div className="w-10 h-10 rounded-full bg-gradient-to-br from-[#2563EB] to-[#0EA5E9] text-white flex items-center justify-center font-display text-sm font-bold shrink-0">
                      {user.name.slice(0, 1).toUpperCase()}
                    </div>
                    <div className="min-w-0">
                      <div className="text-sm font-semibold text-white truncate">
                        {user.name}
                      </div>
                      <div className="text-xs text-[#A3A3A3] flex items-center gap-1.5 flex-wrap">
                        <span>{result.category}</span>
                        <span aria-hidden="true">·</span>
                        <span>{result.tone}</span>
                        <span aria-hidden="true">·</span>
                        <span>{result.language}</span>
                      </div>
                    </div>
                  </div>

                  <button
                    type="button"
                    disabled={saving}
                    onClick={() => void handleToggleSave()}
                    className={`h-9 px-3.5 rounded-xl border text-xs font-semibold flex items-center gap-1.5 transition-all duration-200 whitespace-nowrap shrink-0 ${
                      result.saved
                        ? 'btn-blue-gradient border-transparent'
                        : 'bg-[#171717] border-[#262626] text-white hover:border-[#3B82F6]'
                    }`}
                  >
                    <Bookmark className="w-3.5 h-3.5" fill={result.saved ? 'currentColor' : 'none'} />
                    <span>{result.saved ? 'Saved' : 'Save'}</span>
                  </button>
                </div>

                {/* Editable caption body */}
                <div className="p-5 space-y-4">
                  <textarea
                    aria-label="Generated LinkedIn caption"
                    rows={10}
                    value={editedCaption}
                    onChange={(e) => setEditedCaption(e.target.value)}
                    className="w-full p-0 border-0 bg-transparent text-[16px] leading-relaxed text-white focus:outline-none resize-y"
                  />

                  {imagePreviewUrl && (
                    <div className="rounded-xl border border-[#262626] overflow-hidden bg-[#171717]">
                      <img
                        src={imagePreviewUrl}
                        alt={imageName || 'Post attachment'}
                        className="w-full max-h-72 object-contain"
                      />
                    </div>
                  )}

                  {/* Hashtags */}
                  {result.hashtags.length > 0 && (
                    <div className="pt-4 border-t border-[#262626]">
                      <div className="flex items-center justify-between gap-2 mb-2">
                        <span className="text-xs font-medium text-[#A3A3A3]">Relevant Hashtags</span>
                        <button
                          type="button"
                          onClick={() => void handleCopy('tags')}
                          className="text-xs font-medium text-[#60A5FA] hover:underline flex items-center gap-1 whitespace-nowrap"
                        >
                          {copiedMode === 'tags' ? (
                            <Check className="w-3.5 h-3.5" />
                          ) : (
                            <Copy className="w-3.5 h-3.5" />
                          )}
                          <span>{copiedMode === 'tags' ? 'Copied' : 'Copy Hashtags'}</span>
                        </button>
                      </div>
                      <p className="text-sm leading-relaxed text-[#60A5FA] font-medium">
                        {result.hashtags.join('  ')}
                      </p>
                    </div>
                  )}
                </div>

                {/* Action bar */}
                <div className="px-5 py-4 bg-[#171717] border-t border-[#262626] flex flex-wrap items-center justify-between gap-3">
                  <div className="flex flex-wrap items-center gap-2.5">
                    <button
                      type="button"
                      onClick={() => void handleCopy('all')}
                      className="btn-blue-gradient h-10 px-4 rounded-xl text-xs font-semibold flex items-center gap-1.5 whitespace-nowrap"
                    >
                      {copiedMode === 'all' ? (
                        <Check className="w-3.5 h-3.5" />
                      ) : (
                        <Copy className="w-3.5 h-3.5" />
                      )}
                      <span>{copiedMode === 'all' ? 'Copied Post' : 'Copy Caption + Hashtags'}</span>
                    </button>

                    <button
                      type="button"
                      onClick={() => void handleCopy('caption')}
                      className="h-10 px-4 rounded-xl border border-[#262626] bg-[#0A0A0A] hover:bg-[#1F1F1F] hover:border-[#3A3A3A] text-xs font-medium text-white flex items-center gap-1.5 transition-colors whitespace-nowrap"
                    >
                      {copiedMode === 'caption' ? (
                        <Check className="w-3.5 h-3.5 text-[#60A5FA]" />
                      ) : (
                        <Copy className="w-3.5 h-3.5" />
                      )}
                      <span>{copiedMode === 'caption' ? 'Copied' : 'Copy Text Only'}</span>
                    </button>
                  </div>

                  <span className="text-xs text-[#A3A3A3] font-mono tabular-nums">
                    {formatDate(result.createdAt)}
                  </span>
                </div>
              </div>
            )}
          </div>

          {/* Alternative hooks */}
          {result && !generating && result.hookAlternatives.length > 0 && (
            <div className="p-6 rounded-2xl bg-[#171717] border border-[#262626] space-y-3">
              <div className="font-display text-base font-bold text-white">
                Alternative Opening Hooks
              </div>
              <div className="divide-y divide-[#262626] border border-[#262626] rounded-xl bg-[#0A0A0A]">
                {result.hookAlternatives.map((hook, idx) => (
                  <div
                    key={`${result.id}-hook-${idx}`}
                    className="p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3 hover:bg-[#171717]/60 transition-colors"
                  >
                    <p className="text-sm leading-relaxed text-[#E5E5E5]">{hook}</p>
                    <button
                      type="button"
                      onClick={() => applyHookAlternative(hook)}
                      className="text-xs font-semibold text-[#60A5FA] hover:text-white whitespace-nowrap shrink-0 transition-colors"
                    >
                      Use hook
                    </button>
                  </div>
                ))}
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
