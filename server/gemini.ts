import { GoogleGenAI } from '@google/genai';
import type {
  CaptionCategory,
  CaptionLanguage,
  CaptionLength,
  CaptionTone,
} from '../src/types.ts';

export interface GenerateCaptionInput {
  topic: string;
  details: string;
  category: CaptionCategory;
  tone: CaptionTone;
  language: CaptionLanguage;
  length: CaptionLength;
  imageBase64?: string;
  imageMimeType?: string;
}

export interface GeneratedCaptionOutput {
  caption: string;
  hashtags: string[];
  hookAlternatives: string[];
}

const LENGTH_GUIDANCE: Record<CaptionLength, string> = {
  Short: 'Write a crisp, punchy LinkedIn caption of approximately 60 to 100 words.',
  Medium: 'Write a well-paced, engaging LinkedIn caption of approximately 120 to 190 words with clean paragraph breaks.',
  Long: 'Write a detailed storytelling LinkedIn caption of approximately 220 to 320 words with structured spacing and clear takeaway.',
};

const LANGUAGE_GUIDANCE: Record<CaptionLanguage, string> = {
  English: 'Write the entire caption and hook alternatives in natural, idiomatic English.',
  Marathi:
    'Write the entire caption and hook alternatives in natural, fluent Marathi (Devanagari script). Keep technical terms or proper nouns clear if appropriate.',
  Hindi:
    'Write the entire caption and hook alternatives in natural, fluent Hindi (Devanagari script). Keep technical terms or proper nouns clear if appropriate.',
};

function getClient(): GoogleGenAI {
  const apiKey = process.env.GEMINI_API_KEY;
  if (!apiKey || apiKey === 'MY_GEMINI_API_KEY') {
    throw new Error(
      'GEMINI_API_KEY is not configured on the server. Please add a valid Gemini API key in Settings > Secrets.',
    );
  }
  return new GoogleGenAI({
    apiKey,
    httpOptions: { headers: { 'User-Agent': 'aistudio-build' } },
  });
}

export async function generateLinkedInCaption(
  params: GenerateCaptionInput,
): Promise<GeneratedCaptionOutput> {
  const ai = getClient();

  const systemInstruction = [
    'You are an executive LinkedIn ghostwriter for Aspireya Consulting.',
    'Craft authentic, high-engagement LinkedIn posts tailored to the user’s activity, category, tone, and language.',
    'Avoid cliché corporate buzzwords, excessive emojis, or robotic phrasing. Use clean line breaks for LinkedIn readability.',
    'When an image is provided, reference authentic visual cues naturally without inventing unverified facts.',
    'Include 6 to 10 highly relevant hashtags without leading # duplicated inside each item (prefix each with exactly one #).',
    'Provide 2 alternative opening hook lines matching the exact same language and tone.',
    'Return strictly valid JSON matching the requested schema.',
  ].join(' ');

  const promptText = [
    `Category: ${params.category}`,
    `Tone: ${params.tone}`,
    `Language: ${params.language}. ${LANGUAGE_GUIDANCE[params.language]}`,
    `Target Length: ${params.length}. ${LENGTH_GUIDANCE[params.length]}`,
    `Topic / Headline: ${params.topic}`,
    `Activity Details: ${params.details}`,
    params.imageBase64
      ? 'An image is attached for this post. Incorporate relevant visual details naturally.'
      : 'No image was attached.',
  ].join('\n');

  const inputPayload = params.imageBase64 && params.imageMimeType
    ? [
        {
          type: 'image' as const,
          mime_type: params.imageMimeType,
          data: params.imageBase64,
        },
        {
          type: 'text' as const,
          text: promptText,
        },
      ]
    : promptText;

  const interaction = await ai.interactions.create({
    model: 'gemini-helium',
    system_instruction: systemInstruction,
    input: inputPayload,
    store: false,
    response_format: {
      type: 'text',
      mime_type: 'application/json',
      schema: {
        type: 'object',
        properties: {
          caption: {
            type: 'string',
            description: 'The complete formatted LinkedIn caption ready to paste.',
          },
          hashtags: {
            type: 'array',
            items: { type: 'string' },
            description: '6 to 10 relevant hashtags starting with #.',
          },
          hookAlternatives: {
            type: 'array',
            items: { type: 'string' },
            description: '2 alternative opening hook lines in the same language and tone.',
          },
        },
        required: ['caption', 'hashtags', 'hookAlternatives'],
      },
    },
  });

  const rawText = interaction.output_text?.trim();
  if (!rawText) {
    throw new Error('Gemini returned an empty response. Please try generating again.');
  }

  let parsed: { caption?: unknown; hashtags?: unknown; hookAlternatives?: unknown };
  try {
    parsed = JSON.parse(rawText);
  } catch {
    throw new Error('Could not parse the generated caption format. Please try regenerating.');
  }

  const caption = typeof parsed.caption === 'string' ? parsed.caption.trim() : '';
  if (!caption) {
    throw new Error('Generated caption text was empty. Please try again.');
  }

  const hashtags = Array.isArray(parsed.hashtags)
    ? parsed.hashtags
        .filter((h): h is string => typeof h === 'string')
        .map((h) => h.trim())
        .filter(Boolean)
        .map((h) => (h.startsWith('#') ? h : `#${h.replace(/^#+/, '')}`))
        .slice(0, 12)
    : [];

  const hookAlternatives = Array.isArray(parsed.hookAlternatives)
    ? parsed.hookAlternatives
        .filter((h): h is string => typeof h === 'string')
        .map((h) => h.trim())
        .filter(Boolean)
        .slice(0, 3)
    : [];

  return { caption, hashtags, hookAlternatives };
}

export interface SuggestPosterCopyInput {
  category: string;
  prompt: string;
  language: CaptionLanguage;
  imageBase64?: string;
  imageMimeType?: string;
}

export async function suggestPosterCopy(params: SuggestPosterCopyInput): Promise<{
  badge: string;
  heading: string;
  subtitle: string;
  footer: string;
  accentColor: string;
  backgroundColor: string;
}> {
  const ai = getClient();

  const systemInstruction = [
    'You are a senior LinkedIn visual designer and copywriter for Aspireya Consulting.',
    'Generate concise, high-impact poster text for the requested category and topic.',
    'Keep heading short (3 to 7 words), badge short (1 to 3 words), subtitle crisp (8 to 18 words), and footer brief (e.g., organization, date, or call to action).',
    'Match the requested language faithfully (English, Marathi, or Hindi).',
    'Recommend hex colors (#RRGGBB) with strong contrast: a rich dark backgroundColor and a vibrant accentColor.',
    'Return strictly valid JSON matching the requested schema.',
  ].join(' ');

  const promptText = [
    `Poster Category: ${params.category}`,
    `Language: ${params.language}`,
    `Poster Topic / Details: ${params.prompt}`,
    params.imageBase64 ? 'A photo is attached; tailor copy and colors to complement it.' : '',
  ]
    .filter(Boolean)
    .join('\n');

  const inputPayload =
    params.imageBase64 && params.imageMimeType
      ? [
          {
            type: 'image' as const,
            mime_type: params.imageMimeType,
            data: params.imageBase64,
          },
          { type: 'text' as const, text: promptText },
        ]
      : promptText;

  const interaction = await ai.interactions.create({
    model: 'gemini-helium',
    system_instruction: systemInstruction,
    input: inputPayload,
    store: false,
    response_format: {
      type: 'text',
      mime_type: 'application/json',
      schema: {
        type: 'object',
        properties: {
          badge: { type: 'string', description: 'Short kicker text (1-3 words).' },
          heading: { type: 'string', description: 'Bold poster headline (3-7 words).' },
          subtitle: { type: 'string', description: 'Supporting subtitle (8-18 words).' },
          footer: { type: 'string', description: 'Short footer line or brand tag.' },
          accentColor: { type: 'string', description: 'Accent hex color like #3B82F6.' },
          backgroundColor: { type: 'string', description: 'Dark background hex color like #0A0A0A.' },
        },
        required: ['badge', 'heading', 'subtitle', 'footer', 'accentColor', 'backgroundColor'],
      },
    },
  });

  const rawText = interaction.output_text?.trim();
  if (!rawText) {
    throw new Error('Gemini returned an empty poster suggestion. Please try again.');
  }
  const parsed = JSON.parse(rawText) as Record<string, unknown>;
  const safeHex = (v: unknown, fallback: string) =>
    typeof v === 'string' && /^#[0-9a-fA-F]{6}$/.test(v.trim()) ? v.trim() : fallback;

  return {
    badge: typeof parsed.badge === 'string' ? parsed.badge.trim().slice(0, 40) : params.category,
    heading: typeof parsed.heading === 'string' ? parsed.heading.trim().slice(0, 90) : '',
    subtitle: typeof parsed.subtitle === 'string' ? parsed.subtitle.trim().slice(0, 200) : '',
    footer: typeof parsed.footer === 'string' ? parsed.footer.trim().slice(0, 80) : 'Aspireya Consulting',
    accentColor: safeHex(parsed.accentColor, '#3B82F6'),
    backgroundColor: safeHex(parsed.backgroundColor, '#0A0A0A'),
  };
}

