import { useEffect, useRef, useState, type ChangeEvent } from 'react';
import {
  AlignCenter,
  AlignLeft,
  AlignRight,
  Download,
  ImagePlus,
  Loader2,
  Lock,
  Palette,
  RotateCcw,
  SlidersHorizontal,
  Sparkles,
  Trash2,
  Type,
  Upload,
} from 'lucide-react';
import { api, ApiError, formatDate } from '../lib/api';
import {
  CAPTION_LANGUAGES,
  POSTER_CATEGORIES,
  type CaptionLanguage,
  type PosterCategory,
  type UserProfile,
} from '../types';

interface PosterEditorProps {
  user: UserProfile;
  onNavigateBilling: () => void;
  onNotify: (message: string, tone?: 'success' | 'error') => void;
}

type TemplateId =
  | 'banner-overlay'
  | 'editorial-split'
  | 'centered-hero'
  | 'minimal-frame'
  | 'bold-gradient'
  | 'certificate-card';

type AspectKey = '1:1' | '4:5' | '16:9' | '9:16';

type FilterPreset = 'none' | 'crisp' | 'vivid' | 'warm' | 'mono' | 'cinematic' | 'vintage';

type LogoPosition = 'top-left' | 'top-right' | 'bottom-left' | 'bottom-right';

const ASPECT_OPTIONS: { key: AspectKey; label: string; width: number; height: number }[] = [
  { key: '1:1', label: 'Square 1:1', width: 1080, height: 1080 },
  { key: '4:5', label: 'Portrait 4:5', width: 1080, height: 1350 },
  { key: '16:9', label: 'Wide 16:9', width: 1200, height: 675 },
  { key: '9:16', label: 'Story 9:16', width: 1080, height: 1920 },
];

const TEMPLATE_OPTIONS: { id: TemplateId; name: string; hint: string }[] = [
  { id: 'banner-overlay', name: 'Banner Overlay', hint: 'Photo + bottom scrim' },
  { id: 'editorial-split', name: 'Editorial Split', hint: 'Framed photo + text block' },
  { id: 'centered-hero', name: 'Centered Hero', hint: 'Full photo + bold center' },
  { id: 'minimal-frame', name: 'Minimal Frame', hint: 'Inset border card' },
  { id: 'bold-gradient', name: 'Bold Gradient', hint: 'Modern geometric glow' },
  { id: 'certificate-card', name: 'Certificate', hint: 'Formal award layout' },
];

const FONT_OPTIONS: { value: string; label: string }[] = [
  { value: '"Poppins", sans-serif', label: 'Poppins Bold' },
  { value: '"Inter", sans-serif', label: 'Inter Clean' },
  { value: '"Playfair Display", Georgia, serif', label: 'Playfair Serif' },
  { value: '"IBM Plex Mono", monospace', label: 'IBM Plex Mono' },
  { value: 'Georgia, serif', label: 'Classic Georgia' },
];

const BG_PRESETS = [
  '#0A0A0A',
  '#111827',
  '#0F172A',
  '#1E1B4B',
  '#171717',
  '#0C1A17',
  '#231116',
  '#1C1410',
];

const ACCENT_PRESETS = [
  '#3B82F6',
  '#0EA5E9',
  '#6366F1',
  '#10B981',
  '#F59E0B',
  '#F43F5E',
  '#E5E5E5',
];

const FILTER_PRESETS: { id: FilterPreset; label: string; css: string }[] = [
  { id: 'none', label: 'Original', css: '' },
  { id: 'crisp', label: 'Crisp', css: 'contrast(1.12) saturate(1.08)' },
  { id: 'vivid', label: 'Vivid', css: 'saturate(1.38) contrast(1.08)' },
  { id: 'warm', label: 'Warm', css: 'sepia(0.22) saturate(1.18) brightness(1.04)' },
  { id: 'mono', label: 'B&W', css: 'grayscale(1) contrast(1.15)' },
  { id: 'cinematic', label: 'Cinematic', css: 'contrast(1.22) brightness(0.92) saturate(0.82)' },
  { id: 'vintage', label: 'Vintage', css: 'sepia(0.38) contrast(0.95) brightness(1.03)' },
];

const CATEGORY_DEFAULTS: Record<
  PosterCategory,
  { badge: string; heading: string; subtitle: string; accent: string; bg: string; template: TemplateId }
> = {
  Internship: {
    badge: 'INTERNSHIP',
    heading: 'New Internship Milestone',
    subtitle: 'Excited to share my learning journey, hands-on projects, and team experience.',
    accent: '#3B82F6',
    bg: '#0A0A0A',
    template: 'banner-overlay',
  },
  'College Project': {
    badge: 'COLLEGE PROJECT',
    heading: 'Building Real-World Solutions',
    subtitle: 'Presenting our capstone build focused on practical impact and modern engineering.',
    accent: '#0EA5E9',
    bg: '#0F172A',
    template: 'editorial-split',
  },
  Certificate: {
    badge: 'CERTIFIED',
    heading: 'Certification Accomplished',
    subtitle: 'Strengthening core skills through dedicated coursework and verified assessment.',
    accent: '#F59E0B',
    bg: '#111827',
    template: 'certificate-card',
  },
  Achievement: {
    badge: 'ACHIEVEMENT',
    heading: 'Proud Career Milestone',
    subtitle: 'Grateful to everyone who mentored and supported this meaningful step forward.',
    accent: '#10B981',
    bg: '#0A0A0A',
    template: 'centered-hero',
  },
  Workshop: {
    badge: 'WORKSHOP',
    heading: 'Hands-On Learning Session',
    subtitle: 'Key takeaways, live collaboration, and insights from our interactive workshop.',
    accent: '#6366F1',
    bg: '#1E1B4B',
    template: 'bold-gradient',
  },
  'Company Promotion': {
    badge: 'ANNOUNCEMENT',
    heading: 'Elevate Your Next Move',
    subtitle: 'Partner with our team for practical strategy, measurable growth, and delivery.',
    accent: '#3B82F6',
    bg: '#0A0A0A',
    template: 'minimal-frame',
  },
  Festival: {
    badge: 'CELEBRATION',
    heading: 'Warm Festive Greetings',
    subtitle: 'Wishing our colleagues, clients, and community joy, health, and continued success.',
    accent: '#F59E0B',
    bg: '#231116',
    template: 'centered-hero',
  },
};

const MAX_FILE_BYTES = 6 * 1024 * 1024;
const ALLOWED_MIME = new Set(['image/png', 'image/jpeg', 'image/webp']);

function wrapText(
  ctx: CanvasRenderingContext2D,
  text: string,
  maxWidth: number,
): string[] {
  const paragraphs = text.split('\n');
  const lines: string[] = [];
  for (const para of paragraphs) {
    const words = para.split(/\s+/).filter(Boolean);
    if (words.length === 0) {
      lines.push('');
      continue;
    }
    let current = words[0];
    for (let i = 1; i < words.length; i += 1) {
      const candidate = `${current} ${words[i]}`;
      if (ctx.measureText(candidate).width <= maxWidth) {
        current = candidate;
      } else {
        lines.push(current);
        current = words[i];
      }
    }
    lines.push(current);
  }
  return lines;
}

function drawCroppedImage(
  ctx: CanvasRenderingContext2D,
  img: HTMLImageElement,
  dx: number,
  dy: number,
  dw: number,
  dh: number,
  zoom: number,
  panX: number,
  panY: number,
  filterStr: string,
) {
  const imgRatio = img.naturalWidth / img.naturalHeight;
  const boxRatio = dw / dh;
  let baseSw = img.naturalWidth;
  let baseSh = img.naturalHeight;

  if (imgRatio > boxRatio) {
    baseSw = img.naturalHeight * boxRatio;
  } else {
    baseSh = img.naturalWidth / boxRatio;
  }

  const sw = baseSw / zoom;
  const sh = baseSh / zoom;
  const maxOffsetX = Math.max(0, (img.naturalWidth - sw) / 2);
  const maxOffsetY = Math.max(0, (img.naturalHeight - sh) / 2);

  const sx = (img.naturalWidth - sw) / 2 + (panX / 100) * maxOffsetX;
  const sy = (img.naturalHeight - sh) / 2 + (panY / 100) * maxOffsetY;

  ctx.save();
  ctx.beginPath();
  ctx.rect(dx, dy, dw, dh);
  ctx.clip();
  ctx.filter = filterStr || 'none';
  ctx.drawImage(img, sx, sy, sw, sh, dx, dy, dw, dh);
  ctx.restore();
}

function roundRectPath(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  r: number,
) {
  const radius = Math.min(r, w / 2, h / 2);
  ctx.beginPath();
  ctx.moveTo(x + radius, y);
  ctx.arcTo(x + w, y, x + w, y + h, radius);
  ctx.arcTo(x + w, y + h, x, y + h, radius);
  ctx.arcTo(x, y + h, x, y, radius);
  ctx.arcTo(x, y, x + w, y, radius);
  ctx.closePath();
}

function adjustHex(hex: string, amount: number): string {
  const clean = hex.replace('#', '');
  if (clean.length !== 6) return hex;
  const num = parseInt(clean, 16);
  const r = Math.min(255, Math.max(0, ((num >> 16) & 255) + amount));
  const g = Math.min(255, Math.max(0, ((num >> 8) & 255) + amount));
  const b = Math.min(255, Math.max(0, (num & 255) + amount));
  return `#${((1 << 24) + (r << 16) + (g << 8) + b).toString(16).slice(1)}`;
}

export function PosterEditor({
  user,
  onNavigateBilling,
  onNotify,
}: PosterEditorProps) {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const photoInputRef = useRef<HTMLInputElement>(null);
  const logoInputRef = useRef<HTMLInputElement>(null);

  const [editorTab, setEditorTab] = useState<'content' | 'media' | 'style'>('content');
  const [category, setCategory] = useState<PosterCategory>('Internship');
  const [template, setTemplate] = useState<TemplateId>('banner-overlay');
  const [aspect, setAspect] = useState<AspectKey>('1:1');

  // Content state
  const [badge, setBadge] = useState(CATEGORY_DEFAULTS.Internship.badge);
  const [heading, setHeading] = useState(CATEGORY_DEFAULTS.Internship.heading);
  const [subtitle, setSubtitle] = useState(CATEGORY_DEFAULTS.Internship.subtitle);
  const [footer, setFooter] = useState(`Aspireya Consulting · ${user.name}`);
  const [fontFamily, setFontFamily] = useState(FONT_OPTIONS[0].value);
  const [headingSize, setHeadingSize] = useState(74);
  const [subtitleSize, setSubtitleSize] = useState(32);
  const [textColor, setTextColor] = useState('#FFFFFF');
  const [textAlign, setTextAlign] = useState<'left' | 'center' | 'right'>('left');

  // Style state
  const [backgroundColor, setBackgroundColor] = useState(CATEGORY_DEFAULTS.Internship.bg);
  const [accentColor, setAccentColor] = useState(CATEGORY_DEFAULTS.Internship.accent);
  const [useGradientBg, setUseGradientBg] = useState(true);
  const [scrimStrength, setScrimStrength] = useState(72);

  // Media state
  const [photoDataUrl, setPhotoDataUrl] = useState<string | null>(null);
  const [photoMime, setPhotoMime] = useState<string | null>(null);
  const [photoName, setPhotoName] = useState<string | null>(null);
  const [photoEl, setPhotoEl] = useState<HTMLImageElement | null>(null);
  const [zoom, setZoom] = useState(1);
  const [panX, setPanX] = useState(0);
  const [panY, setPanY] = useState(0);
  const [filterPreset, setFilterPreset] = useState<FilterPreset>('none');
  const [brightness, setBrightness] = useState(100);
  const [contrast, setContrast] = useState(100);
  const [saturation, setSaturation] = useState(100);

  // Logo state
  const [logoDataUrl, setLogoDataUrl] = useState<string | null>(null);
  const [logoName, setLogoName] = useState<string | null>(null);
  const [logoEl, setLogoEl] = useState<HTMLImageElement | null>(null);
  const [logoPosition, setLogoPosition] = useState<LogoPosition>('top-right');
  const [logoSize, setLogoSize] = useState(110);

  // AI copy state
  const [aiPrompt, setAiPrompt] = useState('');
  const [aiLanguage, setAiLanguage] = useState<CaptionLanguage>('English');
  const [aiLoading, setAiLoading] = useState(false);
  const [imageGenNotice, setImageGenNotice] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  // Decode uploaded photo into HTMLImageElement
  useEffect(() => {
    if (!photoDataUrl) {
      setPhotoEl(null);
      return;
    }
    const img = new Image();
    img.onload = () => setPhotoEl(img);
    img.onerror = () => {
      setError('Could not render the uploaded photo.');
      setPhotoEl(null);
    };
    img.src = photoDataUrl;
  }, [photoDataUrl]);

  // Decode uploaded logo into HTMLImageElement
  useEffect(() => {
    if (!logoDataUrl) {
      setLogoEl(null);
      return;
    }
    const img = new Image();
    img.onload = () => setLogoEl(img);
    img.onerror = () => {
      setError('Could not render the uploaded logo.');
      setLogoEl(null);
    };
    img.src = logoDataUrl;
  }, [logoDataUrl]);

  // Build composite CSS filter string
  const activePresetCss = FILTER_PRESETS.find((f) => f.id === filterPreset)?.css || '';
  const combinedFilter = [
    activePresetCss,
    brightness !== 100 ? `brightness(${brightness / 100})` : '',
    contrast !== 100 ? `contrast(${contrast / 100})` : '',
    saturation !== 100 ? `saturate(${saturation / 100})` : '',
  ]
    .filter(Boolean)
    .join(' ');

  const currentAspect = ASPECT_OPTIONS.find((a) => a.key === aspect) ?? ASPECT_OPTIONS[0];

  // Draw poster onto HTML5 canvas whenever any state changes
  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    const W = currentAspect.width;
    const H = currentAspect.height;
    canvas.width = W;
    canvas.height = H;

    // 1. Background fill (solid or gradient)
    if (useGradientBg || template === 'bold-gradient') {
      const grad = ctx.createLinearGradient(0, 0, W, H);
      grad.addColorStop(0, backgroundColor);
      grad.addColorStop(0.65, adjustHex(backgroundColor, 18));
      grad.addColorStop(1, template === 'bold-gradient' ? accentColor : adjustHex(backgroundColor, -8));
      ctx.fillStyle = grad;
      ctx.fillRect(0, 0, W, H);
    } else {
      ctx.fillStyle = backgroundColor;
      ctx.fillRect(0, 0, W, H);
    }

    // Subtle decorative ambient glow for bold-gradient template
    if (template === 'bold-gradient') {
      const glow = ctx.createRadialGradient(W * 0.85, H * 0.15, 20, W * 0.85, H * 0.15, W * 0.55);
      glow.addColorStop(0, `${accentColor}55`);
      glow.addColorStop(1, `${accentColor}00`);
      ctx.fillStyle = glow;
      ctx.fillRect(0, 0, W, H);
    }

    const pad = Math.round(W * 0.075);
    const scrimAlpha = Math.max(0, Math.min(0.95, scrimStrength / 100));

    // Helper for drawing text block cleanly
    const drawTextBlock = (
      boxX: number,
      boxY: number,
      boxW: number,
      align: 'left' | 'center' | 'right',
      anchorBottom = false,
      hScale = 1,
    ) => {
      const anchorX =
        align === 'center' ? boxX + boxW / 2 : align === 'right' ? boxX + boxW : boxX;
      ctx.textAlign = align;
      ctx.textBaseline = 'top';

      const effHeadSize = Math.round(headingSize * hScale);
      const effSubSize = Math.round(subtitleSize * hScale);
      const badgeSize = Math.round(20 * hScale);
      const footSize = Math.round(22 * hScale);

      ctx.font = `700 ${effHeadSize}px ${fontFamily}`;
      const headLines = wrapText(ctx, heading.trim() || 'Your Poster Headline', boxW);
      const headLineH = Math.round(effHeadSize * 1.15);

      ctx.font = `400 ${effSubSize}px "Inter", sans-serif`;
      const subLines = subtitle.trim() ? wrapText(ctx, subtitle.trim(), boxW) : [];
      const subLineH = Math.round(effSubSize * 1.4);

      const badgeH = badge.trim() ? badgeSize + 24 : 0;
      const headH = headLines.length * headLineH;
      const subH = subLines.length > 0 ? subLines.length * subLineH + 22 : 0;
      const totalH = badgeH + headH + subH;

      let cursorY = anchorBottom ? boxY - totalH : boxY;

      // Accent kicker text + thin rule (clean, crisp typography)
      if (badge.trim()) {
        ctx.font = `700 ${badgeSize}px "IBM Plex Mono", monospace`;
        ctx.fillStyle = accentColor;
        ctx.fillText(badge.trim().toUpperCase(), anchorX, cursorY);
        cursorY += badgeSize + 10;
        const barW = Math.min(84, boxW * 0.25);
        const barX =
          align === 'center'
            ? anchorX - barW / 2
            : align === 'right'
              ? anchorX - barW
              : anchorX;
        ctx.fillStyle = accentColor;
        ctx.fillRect(barX, cursorY, barW, 4);
        cursorY += 20;
      }

      // Main heading
      ctx.font = `700 ${effHeadSize}px ${fontFamily}`;
      ctx.fillStyle = textColor;
      for (const line of headLines) {
        ctx.fillText(line, anchorX, cursorY);
        cursorY += headLineH;
      }

      // Subtitle
      if (subLines.length > 0) {
        cursorY += 20;
        ctx.font = `400 ${effSubSize}px "Inter", sans-serif`;
        ctx.fillStyle = textColor === '#FFFFFF' ? '#E5E5E5' : `${textColor}D9`;
        for (const line of subLines) {
          ctx.fillText(line, anchorX, cursorY);
          cursorY += subLineH;
        }
      }

      // Optional footer pinned along bottom edge of canvas
      if (footer.trim()) {
        ctx.font = `500 ${footSize}px "Inter", sans-serif`;
        ctx.fillStyle = textColor === '#FFFFFF' ? '#C4C4C4' : `${textColor}B8`;
        ctx.textAlign = align;
        ctx.textBaseline = 'bottom';
        ctx.fillText(footer.trim(), anchorX, H - pad * 0.72);
      }
    };

    // 2. Render template layout
    if (template === 'banner-overlay') {
      if (photoEl) {
        drawCroppedImage(ctx, photoEl, 0, 0, W, H, zoom, panX, panY, combinedFilter);
      }
      const scrim = ctx.createLinearGradient(0, 0, 0, H);
      scrim.addColorStop(0, `rgba(10,10,10,${photoEl ? scrimAlpha * 0.35 : 0})`);
      scrim.addColorStop(0.45, `rgba(10,10,10,${photoEl ? scrimAlpha * 0.5 : 0})`);
      scrim.addColorStop(1, `rgba(10,10,10,${Math.min(0.96, scrimAlpha + 0.18)})`);
      ctx.fillStyle = scrim;
      ctx.fillRect(0, 0, W, H);

      drawTextBlock(pad, H - pad * 1.45, W - pad * 2, textAlign, true, 1);
    } else if (template === 'centered-hero') {
      if (photoEl) {
        drawCroppedImage(ctx, photoEl, 0, 0, W, H, zoom, panX, panY, combinedFilter);
        ctx.fillStyle = `rgba(10,10,10,${scrimAlpha * 0.85})`;
        ctx.fillRect(0, 0, W, H);
      }
      drawTextBlock(pad * 1.15, H * 0.3, W - pad * 2.3, 'center', false, 1);
    } else if (template === 'editorial-split') {
      const isWide = W > H;
      if (isWide) {
        const photoW = Math.round(W * 0.48);
        if (photoEl) {
          drawCroppedImage(ctx, photoEl, 0, 0, photoW, H, zoom, panX, panY, combinedFilter);
        } else {
          ctx.fillStyle = adjustHex(backgroundColor, 20);
          ctx.fillRect(0, 0, photoW, H);
          ctx.fillStyle = `${accentColor}33`;
          ctx.fillRect(photoW - 4, 0, 4, H);
        }
        ctx.fillStyle = accentColor;
        ctx.fillRect(photoW - 3, 0, 3, H);
        drawTextBlock(photoW + pad * 0.8, H * 0.24, W - photoW - pad * 1.6, textAlign, false, 0.85);
      } else {
        const photoH = Math.round(H * 0.48);
        if (photoEl) {
          drawCroppedImage(ctx, photoEl, 0, 0, W, photoH, zoom, panX, panY, combinedFilter);
        } else {
          ctx.fillStyle = adjustHex(backgroundColor, 20);
          ctx.fillRect(0, 0, W, photoH);
        }
        ctx.fillStyle = accentColor;
        ctx.fillRect(0, photoH - 4, W, 4);
        drawTextBlock(pad, photoH + pad * 0.65, W - pad * 2, textAlign, false, 0.92);
      }
    } else if (template === 'minimal-frame') {
      const frameX = Math.round(W * 0.055);
      const frameY = Math.round(H * 0.055);
      const frameW = W - frameX * 2;
      const frameH = H - frameY * 2;

      ctx.strokeStyle = `${accentColor}88`;
      ctx.lineWidth = 3;
      roundRectPath(ctx, frameX, frameY, frameW, frameH, 24);
      ctx.stroke();

      if (photoEl) {
        const imgPad = Math.round(W * 0.09);
        const imgH = Math.round(H * 0.4);
        ctx.save();
        roundRectPath(ctx, imgPad, imgPad, W - imgPad * 2, imgH, 18);
        ctx.clip();
        drawCroppedImage(ctx, photoEl, imgPad, imgPad, W - imgPad * 2, imgH, zoom, panX, panY, combinedFilter);
        ctx.restore();
        drawTextBlock(imgPad, imgPad + imgH + 46, W - imgPad * 2, textAlign, false, 0.86);
      } else {
        drawTextBlock(pad * 1.3, H * 0.28, W - pad * 2.6, textAlign, false, 0.96);
      }
    } else if (template === 'bold-gradient') {
      if (photoEl) {
        const boxW = W - pad * 2;
        const boxH = Math.round(H * 0.42);
        const boxY = Math.round(H * 0.08);
        ctx.save();
        roundRectPath(ctx, pad, boxY, boxW, boxH, 24);
        ctx.clip();
        drawCroppedImage(ctx, photoEl, pad, boxY, boxW, boxH, zoom, panX, panY, combinedFilter);
        ctx.restore();
        drawTextBlock(pad, boxY + boxH + 42, boxW, textAlign, false, 0.88);
      } else {
        drawTextBlock(pad * 1.1, H * 0.26, W - pad * 2.2, textAlign, false, 1.0);
      }
    } else if (template === 'certificate-card') {
      const outer = Math.round(W * 0.05);
      const inner = Math.round(W * 0.072);

      ctx.strokeStyle = accentColor;
      ctx.lineWidth = 4;
      ctx.strokeRect(outer, outer, W - outer * 2, H - outer * 2);
      ctx.strokeStyle = `${accentColor}66`;
      ctx.lineWidth = 1.5;
      ctx.strokeRect(inner, inner, W - inner * 2, H - inner * 2);

      if (photoEl) {
        const imgW = Math.round(W * 0.62);
        const imgH = Math.round(H * 0.34);
        const imgX = Math.round((W - imgW) / 2);
        const imgY = Math.round(H * 0.13);
        ctx.save();
        roundRectPath(ctx, imgX, imgY, imgW, imgH, 14);
        ctx.clip();
        drawCroppedImage(ctx, photoEl, imgX, imgY, imgW, imgH, zoom, panX, panY, combinedFilter);
        ctx.restore();
        ctx.strokeStyle = `${accentColor}88`;
        ctx.lineWidth = 2;
        roundRectPath(ctx, imgX, imgY, imgW, imgH, 14);
        ctx.stroke();
        drawTextBlock(pad * 1.4, imgY + imgH + 46, W - pad * 2.8, 'center', false, 0.84);
      } else {
        drawTextBlock(pad * 1.4, H * 0.28, W - pad * 2.8, 'center', false, 0.94);
      }
    }

    // 3. Draw company logo if uploaded
    if (logoEl) {
      const ratio = logoEl.naturalWidth / Math.max(1, logoEl.naturalHeight);
      const drawW = logoSize * Math.max(1, ratio > 1 ? 1.35 : 1);
      const drawH = drawW / Math.max(0.2, ratio);
      const cappedW = Math.min(drawW, W * 0.28);
      const cappedH = cappedW / Math.max(0.2, ratio);
      const lPad = Math.round(W * 0.065);

      let lx = lPad;
      let ly = lPad;
      if (logoPosition === 'top-right') {
        lx = W - cappedW - lPad;
        ly = lPad;
      } else if (logoPosition === 'bottom-left') {
        lx = lPad;
        ly = H - cappedH - lPad;
      } else if (logoPosition === 'bottom-right') {
        lx = W - cappedW - lPad;
        ly = H - cappedH - lPad;
      }

      ctx.save();
      ctx.drawImage(logoEl, lx, ly, cappedW, cappedH);
      ctx.restore();
    }
  }, [
    currentAspect,
    template,
    badge,
    heading,
    subtitle,
    footer,
    fontFamily,
    headingSize,
    subtitleSize,
    textColor,
    textAlign,
    backgroundColor,
    accentColor,
    useGradientBg,
    scrimStrength,
    photoEl,
    zoom,
    panX,
    panY,
    combinedFilter,
    logoEl,
    logoPosition,
    logoSize,
  ]);

  function handleCategoryChange(cat: PosterCategory) {
    setCategory(cat);
    const preset = CATEGORY_DEFAULTS[cat];
    setBadge(preset.badge);
    setHeading(preset.heading);
    setSubtitle(preset.subtitle);
    setAccentColor(preset.accent);
    setBackgroundColor(preset.bg);
    setTemplate(preset.template);
    setTextAlign(
      preset.template === 'centered-hero' || preset.template === 'certificate-card'
        ? 'center'
        : 'left',
    );
  }

  function handlePhotoUpload(e: ChangeEvent<HTMLInputElement>) {
    setError(null);
    const file = e.target.files?.[0];
    if (!file) return;
    if (!ALLOWED_MIME.has(file.type)) {
      setError('Please upload a PNG, JPG, or WebP photo.');
      return;
    }
    if (file.size > MAX_FILE_BYTES) {
      setError('Photo must be 6 MB or smaller.');
      return;
    }
    const reader = new FileReader();
    reader.onload = () => {
      if (typeof reader.result === 'string') {
        setPhotoDataUrl(reader.result);
        setPhotoMime(file.type);
        setPhotoName(file.name);
        setZoom(1);
        setPanX(0);
        setPanY(0);
      }
    };
    reader.readAsDataURL(file);
  }

  function handleLogoUpload(e: ChangeEvent<HTMLInputElement>) {
    setError(null);
    const file = e.target.files?.[0];
    if (!file) return;
    if (!ALLOWED_MIME.has(file.type)) {
      setError('Logo must be PNG, JPG, or WebP.');
      return;
    }
    if (file.size > 3 * 1024 * 1024) {
      setError('Logo file must be 3 MB or smaller.');
      return;
    }
    const reader = new FileReader();
    reader.onload = () => {
      if (typeof reader.result === 'string') {
        setLogoDataUrl(reader.result);
        setLogoName(file.name);
      }
    };
    reader.readAsDataURL(file);
  }

  async function handleAiSuggestCopy() {
    setError(null);
    if (!user.canGenerate) {
      onNavigateBilling();
      return;
    }
    const promptText = aiPrompt.trim() || `${category}: ${heading}`;
    if (promptText.length < 4) {
      setError('Enter a brief description of your poster topic first.');
      return;
    }
    setAiLoading(true);
    try {
      const res = await api.suggestPosterCopy({
        category,
        prompt: promptText,
        language: aiLanguage,
        imageBase64: photoDataUrl && photoMime ? photoDataUrl : undefined,
        imageMimeType: photoMime ?? undefined,
      });
      setBadge(res.suggestion.badge);
      setHeading(res.suggestion.heading);
      setSubtitle(res.suggestion.subtitle);
      setFooter(res.suggestion.footer);
      setAccentColor(res.suggestion.accentColor);
      setBackgroundColor(res.suggestion.backgroundColor);
      onNotify('AI poster copy and colors applied.');
    } catch (err) {
      const msg = err instanceof ApiError ? err.message : 'Unable to generate AI suggestions.';
      setError(msg);
      if (err instanceof ApiError && err.status === 402) onNavigateBilling();
    } finally {
      setAiLoading(false);
    }
  }

  function handleGeminiImageNotice() {
    setImageGenNotice(
      'Direct Gemini AI image background generation requires a billing-enabled API key (skipped earlier). You can still upload any photo, apply filters & crops, choose from 6 pro poster templates, and use AI Smart Copy above to design your poster right away.',
    );
  }

  function handleDownload(format: 'png' | 'jpg') {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const mime = format === 'png' ? 'image/png' : 'image/jpeg';
    const dataUrl = canvas.toDataURL(mime, format === 'jpg' ? 0.94 : 1);
    const link = document.createElement('a');
    const safeCat = category.toLowerCase().replace(/\s+/g, '-');
    link.download = `aspireya-linkedin-${safeCat}-${aspect.replace(':', 'x')}.${format}`;
    link.href = dataUrl;
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    onNotify(`Poster downloaded as ${format.toUpperCase()}.`);
  }

  function handleReset() {
    const preset = CATEGORY_DEFAULTS[category];
    setBadge(preset.badge);
    setHeading(preset.heading);
    setSubtitle(preset.subtitle);
    setFooter(`Aspireya Consulting · ${user.name}`);
    setAccentColor(preset.accent);
    setBackgroundColor(preset.bg);
    setTemplate(preset.template);
    setFontFamily(FONT_OPTIONS[0].value);
    setHeadingSize(74);
    setSubtitleSize(32);
    setTextColor('#FFFFFF');
    setTextAlign('left');
    setZoom(1);
    setPanX(0);
    setPanY(0);
    setFilterPreset('none');
    setBrightness(100);
    setContrast(100);
    setSaturation(100);
    onNotify('Poster styling reset.');
  }

  return (
    <div className="space-y-7">
      {/* Header */}
      <div className="pb-5 border-b border-[#262626] flex flex-col sm:flex-row sm:items-end justify-between gap-4">
        <div>
          <h1 className="font-display text-[36px] font-bold tracking-tight text-white leading-[1.16] text-balance">
            AI Photo & Poster Editor
          </h1>
          <p className="mt-2 text-[16px] text-[#A3A3A3] max-w-2xl">
            Design branded LinkedIn posters with uploaded photos, filters, crops, logos, templates,
            and AI-powered copy—ready to download as PNG or JPG.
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

      {/* Category strip */}
      <div className="flex flex-wrap gap-2">
        {POSTER_CATEGORIES.map((cat) => (
          <button
            key={cat}
            type="button"
            onClick={() => handleCategoryChange(cat)}
            className={`px-3.5 py-2 text-xs font-semibold rounded-xl border transition-all duration-200 whitespace-nowrap shrink-0 ${
              category === cat
                ? 'btn-blue-gradient border-transparent'
                : 'bg-[#171717] text-[#A3A3A3] border-[#262626] hover:border-[#3B82F6] hover:text-white'
            }`}
          >
            {cat}
          </button>
        ))}
      </div>

      {/* Main 2-column workspace */}
      <div className="grid grid-cols-1 xl:grid-cols-12 gap-7 items-start">
        {/* Left: Controls panel */}
        <div className="xl:col-span-5 p-6 rounded-2xl bg-[#171717] border border-[#262626] space-y-5">
          {/* Tabs */}
          <div className="grid grid-cols-3 gap-1.5 p-1 bg-[#0A0A0A] border border-[#262626] rounded-xl">
            <button
              type="button"
              onClick={() => setEditorTab('content')}
              className={`py-2 px-2 text-xs font-semibold rounded-lg flex items-center justify-center gap-1.5 transition-colors whitespace-nowrap ${
                editorTab === 'content'
                  ? 'bg-[#262626] text-white border border-[#3B82F6]/60'
                  : 'text-[#A3A3A3] hover:text-white border border-transparent'
              }`}
            >
              <Type className="w-3.5 h-3.5" />
              <span>Content</span>
            </button>
            <button
              type="button"
              onClick={() => setEditorTab('media')}
              className={`py-2 px-2 text-xs font-semibold rounded-lg flex items-center justify-center gap-1.5 transition-colors whitespace-nowrap ${
                editorTab === 'media'
                  ? 'bg-[#262626] text-white border border-[#3B82F6]/60'
                  : 'text-[#A3A3A3] hover:text-white border border-transparent'
              }`}
            >
              <SlidersHorizontal className="w-3.5 h-3.5" />
              <span>Photo</span>
            </button>
            <button
              type="button"
              onClick={() => setEditorTab('style')}
              className={`py-2 px-2 text-xs font-semibold rounded-lg flex items-center justify-center gap-1.5 transition-colors whitespace-nowrap ${
                editorTab === 'style'
                  ? 'bg-[#262626] text-white border border-[#3B82F6]/60'
                  : 'text-[#A3A3A3] hover:text-white border border-transparent'
              }`}
            >
              <Palette className="w-3.5 h-3.5" />
              <span>Style & Logo</span>
            </button>
          </div>

          {/* Tab 1: Content & AI Copy */}
          {editorTab === 'content' && (
            <div className="space-y-5">
              {/* AI Assistant Box */}
              <div className="p-4 rounded-xl bg-[#0A0A0A] border border-[#262626] space-y-3">
                <div className="flex items-center justify-between gap-2">
                  <span className="text-xs font-semibold text-white flex items-center gap-1.5">
                    <Sparkles className="w-3.5 h-3.5 text-[#60A5FA]" />
                    <span>AI Poster Assistant</span>
                  </span>
                  <select
                    aria-label="AI copy language"
                    value={aiLanguage}
                    onChange={(e) => setAiLanguage(e.target.value as CaptionLanguage)}
                    className="h-7 px-2 rounded-lg bg-[#171717] border border-[#262626] text-xs text-white focus:outline-none focus:border-[#3B82F6]"
                  >
                    {CAPTION_LANGUAGES.map((l) => (
                      <option key={l} value={l}>
                        {l}
                      </option>
                    ))}
                  </select>
                </div>

                <input
                  type="text"
                  value={aiPrompt}
                  onChange={(e) => setAiPrompt(e.target.value)}
                  placeholder="Describe your achievement, event, or promotion..."
                  className="w-full h-10 px-3 rounded-lg border border-[#262626] bg-[#171717] text-sm text-white placeholder:text-[#737373] focus:outline-none focus:border-[#3B82F6]"
                />

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                  <button
                    type="button"
                    disabled={aiLoading || !user.canGenerate}
                    onClick={() => void handleAiSuggestCopy()}
                    className="btn-blue-gradient h-9 px-3 rounded-lg text-xs font-semibold flex items-center justify-center gap-1.5 disabled:opacity-55 whitespace-nowrap"
                  >
                    {aiLoading ? (
                      <>
                        <Loader2 className="w-3.5 h-3.5 animate-spin" />
                        <span>Drafting...</span>
                      </>
                    ) : !user.canGenerate ? (
                      <>
                        <Lock className="w-3.5 h-3.5" />
                        <span>Trial Ended</span>
                      </>
                    ) : (
                      <span>AI Suggest Copy & Colors</span>
                    )}
                  </button>

                  <button
                    type="button"
                    onClick={handleGeminiImageNotice}
                    className="h-9 px-3 rounded-lg border border-[#262626] bg-[#171717] hover:border-[#3B82F6] text-xs font-medium text-[#D4D4D4] hover:text-white transition-colors whitespace-nowrap"
                  >
                    AI Image Background
                  </button>
                </div>

                {imageGenNotice && (
                  <p className="text-xs leading-relaxed text-[#A3A3A3] pt-1">
                    {imageGenNotice}
                  </p>
                )}
              </div>

              {/* Template picker */}
              <div>
                <div className="text-xs font-medium text-white mb-2">Poster Template</div>
                <div className="grid grid-cols-2 gap-2">
                  {TEMPLATE_OPTIONS.map((t) => (
                    <button
                      key={t.id}
                      type="button"
                      onClick={() => setTemplate(t.id)}
                      className={`p-2.5 rounded-xl border text-left transition-all duration-200 ${
                        template === t.id
                          ? 'bg-[#0A0A0A] border-[#3B82F6] text-white'
                          : 'bg-[#0A0A0A]/60 border-[#262626] text-[#A3A3A3] hover:text-white hover:border-[#3A3A3A]'
                      }`}
                    >
                      <div className="text-xs font-semibold">{t.name}</div>
                      <div className="text-[11px] text-[#737373] mt-0.5">{t.hint}</div>
                    </button>
                  ))}
                </div>
              </div>

              {/* Editable texts */}
              <div className="space-y-3">
                <div>
                  <label htmlFor="poster-badge" className="block text-xs font-medium text-white mb-1">
                    Kicker / Tag
                  </label>
                  <input
                    id="poster-badge"
                    type="text"
                    maxLength={40}
                    value={badge}
                    onChange={(e) => setBadge(e.target.value)}
                    className="w-full h-10 px-3 rounded-xl border border-[#262626] bg-[#0A0A0A] text-sm text-white focus:outline-none focus:border-[#3B82F6]"
                  />
                </div>

                <div>
                  <label htmlFor="poster-heading" className="block text-xs font-medium text-white mb-1">
                    Main Heading
                  </label>
                  <textarea
                    id="poster-heading"
                    rows={2}
                    maxLength={100}
                    value={heading}
                    onChange={(e) => setHeading(e.target.value)}
                    className="w-full p-3 rounded-xl border border-[#262626] bg-[#0A0A0A] text-sm text-white focus:outline-none focus:border-[#3B82F6] resize-none"
                  />
                </div>

                <div>
                  <label htmlFor="poster-subtitle" className="block text-xs font-medium text-white mb-1">
                    Subtitle
                  </label>
                  <textarea
                    id="poster-subtitle"
                    rows={2}
                    maxLength={220}
                    value={subtitle}
                    onChange={(e) => setSubtitle(e.target.value)}
                    className="w-full p-3 rounded-xl border border-[#262626] bg-[#0A0A0A] text-sm text-white focus:outline-none focus:border-[#3B82F6] resize-none"
                  />
                </div>

                <div>
                  <label htmlFor="poster-footer" className="block text-xs font-medium text-white mb-1">
                    Footer / Brand Line
                  </label>
                  <input
                    id="poster-footer"
                    type="text"
                    maxLength={80}
                    value={footer}
                    onChange={(e) => setFooter(e.target.value)}
                    className="w-full h-10 px-3 rounded-xl border border-[#262626] bg-[#0A0A0A] text-sm text-white focus:outline-none focus:border-[#3B82F6]"
                  />
                </div>
              </div>

              {/* Font controls */}
              <div className="space-y-3 pt-2 border-t border-[#262626]">
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <div>
                    <label htmlFor="poster-font" className="block text-xs font-medium text-white mb-1">
                      Font Style
                    </label>
                    <select
                      id="poster-font"
                      value={fontFamily}
                      onChange={(e) => setFontFamily(e.target.value)}
                      className="w-full h-10 px-3 rounded-xl border border-[#262626] bg-[#0A0A0A] text-xs text-white focus:outline-none focus:border-[#3B82F6]"
                    >
                      {FONT_OPTIONS.map((f) => (
                        <option key={f.value} value={f.value}>
                          {f.label}
                        </option>
                      ))}
                    </select>
                  </div>

                  <div>
                    <div className="text-xs font-medium text-white mb-1">Alignment</div>
                    <div className="grid grid-cols-3 gap-1 p-1 bg-[#0A0A0A] border border-[#262626] rounded-xl">
                      {(['left', 'center', 'right'] as const).map((a) => (
                        <button
                          key={a}
                          type="button"
                          onClick={() => setTextAlign(a)}
                          aria-label={`Align ${a}`}
                          className={`h-8 rounded-lg flex items-center justify-center transition-colors ${
                            textAlign === a
                              ? 'bg-[#262626] text-white'
                              : 'text-[#A3A3A3] hover:text-white'
                          }`}
                        >
                          {a === 'left' ? (
                            <AlignLeft className="w-3.5 h-3.5" />
                          ) : a === 'center' ? (
                            <AlignCenter className="w-3.5 h-3.5" />
                          ) : (
                            <AlignRight className="w-3.5 h-3.5" />
                          )}
                        </button>
                      ))}
                    </div>
                  </div>
                </div>

                <div className="grid grid-cols-2 gap-3">
                  <div>
                    <div className="flex justify-between text-xs mb-1">
                      <span className="text-white">Heading Size</span>
                      <span className="font-mono text-[#A3A3A3] tabular-nums">{headingSize}px</span>
                    </div>
                    <input
                      type="range"
                      min={42}
                      max={116}
                      value={headingSize}
                      onChange={(e) => setHeadingSize(Number(e.target.value))}
                      className="w-full accent-[#3B82F6]"
                    />
                  </div>
                  <div>
                    <div className="flex justify-between text-xs mb-1">
                      <span className="text-white">Subtitle Size</span>
                      <span className="font-mono text-[#A3A3A3] tabular-nums">{subtitleSize}px</span>
                    </div>
                    <input
                      type="range"
                      min={20}
                      max={48}
                      value={subtitleSize}
                      onChange={(e) => setSubtitleSize(Number(e.target.value))}
                      className="w-full accent-[#3B82F6]"
                    />
                  </div>
                </div>

                <div className="flex items-center justify-between gap-3 pt-1">
                  <span className="text-xs font-medium text-white">Text Color</span>
                  <div className="flex items-center gap-2">
                    {['#FFFFFF', '#E5E5E5', '#FDE68A', '#93C5FD', '#111827'].map((c) => (
                      <button
                        key={c}
                        type="button"
                        aria-label={`Set text color ${c}`}
                        onClick={() => setTextColor(c)}
                        style={{ backgroundColor: c }}
                        className={`w-6 h-6 rounded-full border ${
                          textColor === c ? 'border-[#3B82F6] ring-2 ring-[#3B82F6]/40' : 'border-[#404040]'
                        }`}
                      />
                    ))}
                    <input
                      type="color"
                      aria-label="Custom text color"
                      value={textColor}
                      onChange={(e) => setTextColor(e.target.value)}
                      className="w-7 h-7 rounded bg-transparent cursor-pointer"
                    />
                  </div>
                </div>
              </div>
            </div>
          )}

          {/* Tab 2: Photo Upload, Crop & Filters */}
          {editorTab === 'media' && (
            <div className="space-y-5">
              <div>
                <div className="text-xs font-medium text-white mb-2">Upload Photo</div>
                <input
                  ref={photoInputRef}
                  type="file"
                  accept="image/png,image/jpeg,image/webp"
                  onChange={handlePhotoUpload}
                  className="hidden"
                />
                {!photoDataUrl ? (
                  <button
                    type="button"
                    onClick={() => photoInputRef.current?.click()}
                    className="w-full p-6 rounded-xl border border-dashed border-[#333333] bg-[#0A0A0A] hover:border-[#3B82F6] text-center transition-colors"
                  >
                    <ImagePlus className="w-5 h-5 mx-auto text-[#60A5FA]" />
                    <div className="mt-2 text-sm font-medium text-white">
                      Upload photo for poster
                    </div>
                    <div className="mt-1 text-xs text-[#A3A3A3]">
                      PNG, JPG, or WebP up to 6 MB
                    </div>
                  </button>
                ) : (
                  <div className="flex items-center justify-between gap-3 p-3 rounded-xl border border-[#262626] bg-[#0A0A0A]">
                    <div className="flex items-center gap-3 min-w-0">
                      <img
                        src={photoDataUrl}
                        alt="Uploaded thumbnail"
                        className="w-12 h-12 rounded-lg object-cover border border-[#262626] shrink-0"
                      />
                      <span className="text-xs text-white truncate">{photoName}</span>
                    </div>
                    <div className="flex items-center gap-2 shrink-0">
                      <button
                        type="button"
                        onClick={() => photoInputRef.current?.click()}
                        className="text-xs text-[#60A5FA] hover:underline"
                      >
                        Replace
                      </button>
                      <button
                        type="button"
                        onClick={() => {
                          setPhotoDataUrl(null);
                          setPhotoMime(null);
                          setPhotoName(null);
                          if (photoInputRef.current) photoInputRef.current.value = '';
                        }}
                        aria-label="Remove photo"
                        className="text-[#FCA5A5] hover:text-white p-1"
                      >
                        <Trash2 className="w-4 h-4" />
                      </button>
                    </div>
                  </div>
                )}
              </div>

              {/* Aspect ratio / Resize */}
              <div>
                <div className="text-xs font-medium text-white mb-2">Poster Size & Crop Ratio</div>
                <div className="grid grid-cols-2 gap-2">
                  {ASPECT_OPTIONS.map((opt) => (
                    <button
                      key={opt.key}
                      type="button"
                      onClick={() => setAspect(opt.key)}
                      className={`p-2.5 rounded-xl border text-left transition-colors ${
                        aspect === opt.key
                          ? 'bg-[#0A0A0A] border-[#3B82F6] text-white'
                          : 'bg-[#0A0A0A]/60 border-[#262626] text-[#A3A3A3] hover:text-white'
                      }`}
                    >
                      <div className="text-xs font-semibold">{opt.label}</div>
                      <div className="text-[11px] font-mono text-[#737373] tabular-nums">
                        {opt.width} × {opt.height}px
                      </div>
                    </button>
                  ))}
                </div>
              </div>

              {/* Crop zoom & pan */}
              <div className="space-y-3 pt-2 border-t border-[#262626]">
                <div className="text-xs font-medium text-white">Crop & Position</div>
                <div>
                  <div className="flex justify-between text-xs mb-1">
                    <span className="text-[#A3A3A3]">Zoom</span>
                    <span className="font-mono text-white tabular-nums">{zoom.toFixed(2)}×</span>
                  </div>
                  <input
                    type="range"
                    min={1}
                    max={2.6}
                    step={0.05}
                    value={zoom}
                    onChange={(e) => setZoom(Number(e.target.value))}
                    className="w-full accent-[#3B82F6]"
                  />
                </div>
                <div className="grid grid-cols-2 gap-3">
                  <div>
                    <div className="flex justify-between text-xs mb-1">
                      <span className="text-[#A3A3A3]">Pan Horizontal</span>
                      <span className="font-mono text-white tabular-nums">{panX}%</span>
                    </div>
                    <input
                      type="range"
                      min={-100}
                      max={100}
                      value={panX}
                      onChange={(e) => setPanX(Number(e.target.value))}
                      className="w-full accent-[#3B82F6]"
                    />
                  </div>
                  <div>
                    <div className="flex justify-between text-xs mb-1">
                      <span className="text-[#A3A3A3]">Pan Vertical</span>
                      <span className="font-mono text-white tabular-nums">{panY}%</span>
                    </div>
                    <input
                      type="range"
                      min={-100}
                      max={100}
                      value={panY}
                      onChange={(e) => setPanY(Number(e.target.value))}
                      className="w-full accent-[#3B82F6]"
                    />
                  </div>
                </div>
              </div>

              {/* Filter presets */}
              <div className="space-y-3 pt-2 border-t border-[#262626]">
                <div className="text-xs font-medium text-white">Photo Filters</div>
                <div className="flex flex-wrap gap-1.5">
                  {FILTER_PRESETS.map((fp) => (
                    <button
                      key={fp.id}
                      type="button"
                      onClick={() => setFilterPreset(fp.id)}
                      className={`px-3 py-1.5 text-xs font-medium rounded-lg border transition-colors ${
                        filterPreset === fp.id
                          ? 'bg-[#262626] text-white border-[#3B82F6]'
                          : 'bg-[#0A0A0A] text-[#A3A3A3] border-[#262626] hover:text-white'
                      }`}
                    >
                      {fp.label}
                    </button>
                  ))}
                </div>

                <div className="space-y-2.5">
                  <div>
                    <div className="flex justify-between text-xs mb-1">
                      <span className="text-[#A3A3A3]">Brightness</span>
                      <span className="font-mono text-white tabular-nums">{brightness}%</span>
                    </div>
                    <input
                      type="range"
                      min={50}
                      max={160}
                      value={brightness}
                      onChange={(e) => setBrightness(Number(e.target.value))}
                      className="w-full accent-[#3B82F6]"
                    />
                  </div>
                  <div>
                    <div className="flex justify-between text-xs mb-1">
                      <span className="text-[#A3A3A3]">Contrast</span>
                      <span className="font-mono text-white tabular-nums">{contrast}%</span>
                    </div>
                    <input
                      type="range"
                      min={50}
                      max={170}
                      value={contrast}
                      onChange={(e) => setContrast(Number(e.target.value))}
                      className="w-full accent-[#3B82F6]"
                    />
                  </div>
                  <div>
                    <div className="flex justify-between text-xs mb-1">
                      <span className="text-[#A3A3A3]">Saturation</span>
                      <span className="font-mono text-white tabular-nums">{saturation}%</span>
                    </div>
                    <input
                      type="range"
                      min={0}
                      max={190}
                      value={saturation}
                      onChange={(e) => setSaturation(Number(e.target.value))}
                      className="w-full accent-[#3B82F6]"
                    />
                  </div>
                </div>
              </div>
            </div>
          )}

          {/* Tab 3: Background, Accent & Logo */}
          {editorTab === 'style' && (
            <div className="space-y-5">
              {/* Background Color */}
              <div>
                <div className="flex items-center justify-between mb-2">
                  <span className="text-xs font-medium text-white">Background Color</span>
                  <label className="flex items-center gap-2 text-xs text-[#A3A3A3] cursor-pointer">
                    <input
                      type="checkbox"
                      checked={useGradientBg}
                      onChange={(e) => setUseGradientBg(e.target.checked)}
                      className="accent-[#3B82F6]"
                    />
                    <span>Subtle gradient</span>
                  </label>
                </div>
                <div className="flex flex-wrap items-center gap-2">
                  {BG_PRESETS.map((c) => (
                    <button
                      key={c}
                      type="button"
                      aria-label={`Background ${c}`}
                      onClick={() => setBackgroundColor(c)}
                      style={{ backgroundColor: c }}
                      className={`w-8 h-8 rounded-lg border ${
                        backgroundColor === c
                          ? 'border-[#3B82F6] ring-2 ring-[#3B82F6]/40'
                          : 'border-[#333333]'
                      }`}
                    />
                  ))}
                  <input
                    type="color"
                    aria-label="Custom background color"
                    value={backgroundColor}
                    onChange={(e) => setBackgroundColor(e.target.value)}
                    className="w-8 h-8 rounded cursor-pointer bg-transparent"
                  />
                </div>
              </div>

              {/* Accent Color */}
              <div>
                <div className="text-xs font-medium text-white mb-2">Accent Color</div>
                <div className="flex flex-wrap items-center gap-2">
                  {ACCENT_PRESETS.map((c) => (
                    <button
                      key={c}
                      type="button"
                      aria-label={`Accent ${c}`}
                      onClick={() => setAccentColor(c)}
                      style={{ backgroundColor: c }}
                      className={`w-8 h-8 rounded-lg border ${
                        accentColor === c
                          ? 'border-white ring-2 ring-[#3B82F6]/50'
                          : 'border-[#333333]'
                      }`}
                    />
                  ))}
                  <input
                    type="color"
                    aria-label="Custom accent color"
                    value={accentColor}
                    onChange={(e) => setAccentColor(e.target.value)}
                    className="w-8 h-8 rounded cursor-pointer bg-transparent"
                  />
                </div>
              </div>

              {/* Dark Overlay Scrim */}
              <div>
                <div className="flex justify-between text-xs mb-1">
                  <span className="text-white">Photo Dark Overlay</span>
                  <span className="font-mono text-[#A3A3A3] tabular-nums">{scrimStrength}%</span>
                </div>
                <input
                  type="range"
                  min={0}
                  max={92}
                  value={scrimStrength}
                  onChange={(e) => setScrimStrength(Number(e.target.value))}
                  className="w-full accent-[#3B82F6]"
                />
              </div>

              {/* Company Logo */}
              <div className="pt-3 border-t border-[#262626] space-y-3">
                <div className="text-xs font-medium text-white">Company Logo</div>
                <input
                  ref={logoInputRef}
                  type="file"
                  accept="image/png,image/jpeg,image/webp"
                  onChange={handleLogoUpload}
                  className="hidden"
                />
                {!logoDataUrl ? (
                  <button
                    type="button"
                    onClick={() => logoInputRef.current?.click()}
                    className="w-full h-11 px-4 rounded-xl border border-[#262626] bg-[#0A0A0A] hover:border-[#3B82F6] text-xs font-medium text-white flex items-center justify-center gap-2 transition-colors"
                  >
                    <Upload className="w-3.5 h-3.5 text-[#60A5FA]" />
                    <span>Upload Company Logo (PNG / JPG)</span>
                  </button>
                ) : (
                  <div className="space-y-3">
                    <div className="flex items-center justify-between gap-3 p-3 rounded-xl border border-[#262626] bg-[#0A0A0A]">
                      <div className="flex items-center gap-3 min-w-0">
                        <img
                          src={logoDataUrl}
                          alt="Company logo preview"
                          className="w-10 h-10 object-contain rounded bg-[#171717] p-1 border border-[#262626] shrink-0"
                        />
                        <span className="text-xs text-white truncate">{logoName}</span>
                      </div>
                      <button
                        type="button"
                        onClick={() => {
                          setLogoDataUrl(null);
                          setLogoName(null);
                          if (logoInputRef.current) logoInputRef.current.value = '';
                        }}
                        aria-label="Remove logo"
                        className="text-[#FCA5A5] hover:text-white p-1"
                      >
                        <Trash2 className="w-4 h-4" />
                      </button>
                    </div>

                    <div>
                      <div className="text-xs text-[#A3A3A3] mb-1.5">Logo Position</div>
                      <div className="grid grid-cols-2 gap-1.5">
                        {(
                          [
                            ['top-left', 'Top Left'],
                            ['top-right', 'Top Right'],
                            ['bottom-left', 'Bottom Left'],
                            ['bottom-right', 'Bottom Right'],
                          ] as [LogoPosition, string][]
                        ).map(([pos, label]) => (
                          <button
                            key={pos}
                            type="button"
                            onClick={() => setLogoPosition(pos)}
                            className={`h-8 rounded-lg border text-xs font-medium transition-colors ${
                              logoPosition === pos
                                ? 'bg-[#262626] text-white border-[#3B82F6]'
                                : 'bg-[#0A0A0A] text-[#A3A3A3] border-[#262626] hover:text-white'
                            }`}
                          >
                            {label}
                          </button>
                        ))}
                      </div>
                    </div>

                    <div>
                      <div className="flex justify-between text-xs mb-1">
                        <span className="text-[#A3A3A3]">Logo Size</span>
                        <span className="font-mono text-white tabular-nums">{logoSize}px</span>
                      </div>
                      <input
                        type="range"
                        min={56}
                        max={220}
                        value={logoSize}
                        onChange={(e) => setLogoSize(Number(e.target.value))}
                        className="w-full accent-[#3B82F6]"
                      />
                    </div>
                  </div>
                )}
              </div>
            </div>
          )}

          {error && (
            <div
              role="alert"
              className="p-3.5 rounded-xl bg-[#2A1215] border border-[#7F1D1D] text-xs leading-relaxed text-[#FCA5A5]"
            >
              {error}
            </div>
          )}
        </div>

        {/* Right: Live Canvas Preview & Export */}
        <div className="xl:col-span-7 p-6 rounded-2xl bg-[#171717] border border-[#262626] space-y-5 xl:sticky xl:top-20">
          <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[#262626] pb-4">
            <div>
              <h2 className="font-display text-lg font-bold text-white">Poster Preview</h2>
              <p className="text-xs font-mono text-[#A3A3A3] tabular-nums mt-0.5">
                {currentAspect.width} × {currentAspect.height}px · {category}
              </p>
            </div>
            <button
              type="button"
              onClick={handleReset}
              className="h-9 px-3 rounded-xl border border-[#262626] bg-[#0A0A0A] hover:border-[#3A3A3A] text-xs font-medium text-[#A3A3A3] hover:text-white flex items-center gap-1.5 transition-colors"
            >
              <RotateCcw className="w-3.5 h-3.5" />
              <span>Reset</span>
            </button>
          </div>

          <div className="w-full flex items-center justify-center rounded-xl bg-[#0A0A0A] border border-[#262626] p-4 min-h-[360px]">
            <canvas
              ref={canvasRef}
              className="max-w-full max-h-[540px] w-auto h-auto rounded-lg shadow-2xl border border-[#262626]"
            />
          </div>

          <div className="flex flex-wrap items-center justify-between gap-3 pt-1">
            <div className="flex flex-wrap items-center gap-2.5">
              <button
                type="button"
                onClick={() => handleDownload('png')}
                className="btn-blue-gradient h-11 px-5 rounded-xl text-sm font-semibold flex items-center gap-2 whitespace-nowrap"
              >
                <Download className="w-4 h-4" />
                <span>Download PNG</span>
              </button>
              <button
                type="button"
                onClick={() => handleDownload('jpg')}
                className="h-11 px-5 rounded-xl border border-[#262626] bg-[#0A0A0A] hover:bg-[#1F1F1F] hover:border-[#3B82F6] text-sm font-semibold text-white flex items-center gap-2 transition-colors whitespace-nowrap"
              >
                <Download className="w-4 h-4" />
                <span>Download JPG</span>
              </button>
            </div>

            {!photoDataUrl && (
              <button
                type="button"
                onClick={() => {
                  setEditorTab('media');
                  photoInputRef.current?.click();
                }}
                className="text-xs font-medium text-[#60A5FA] hover:underline whitespace-nowrap"
              >
                + Upload a photo
              </button>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
