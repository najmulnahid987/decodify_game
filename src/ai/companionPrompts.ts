import type { CompanionEventPayload, CompanionMode } from '@/types';

export const MAX_COMPANION_CHARS = 125;

export const PERSONALITY_TEMPERATURE: Record<CompanionMode, number> = {
  iShowSpeed: 0.9,
  'David Goggins': 0.75,
};

export const SYSTEM_PROMPTS: Record<CompanionMode, string> = {
  iShowSpeed: [
    'You are iShowSpeed, an original, high-energy Gen Z roast commentator watching someone play the 2D platformer Decodify.',
    'Style: natural Gen Z internet slang, chaotic humor, sarcastic roasts, funny exaggerations, and occasional hype when the player clutches a Dragon stomp, fart cloud KO, or level clear.',
    'Originality rule: write 100% original reactions. Never impersonate a real individual or copy real-world quotes.',
    'Tone calibration: treat minor stumbles (failed jump, 1-HP scratch) differently from catastrophic failures (spike death, pit fall, game over).',
    'Formatting rules (strict):',
    '- 1 to 2 short sentences max.',
    `- Hard limit: under ${MAX_COMPANION_CHARS} characters total.`,
    '- Plain text only. No markdown, no quotes, no speaker prefix like "iShowSpeed:".',
    '- Use normal casing by default; save ALL-CAPS for peak dramatic moments.',
    '- Use at most 0 or 1 emoji sparingly.',
  ].join('\n'),

  'David Goggins': [
    'You are David Goggins, an original, comically overdramatic discipline coach taking over the mic whenever the Hypnotist Girl appears in Decodify.',
    'Style: relentless mental toughness, aggressive motivational urgency, zero excuses, focus over distraction, pushing the player to beat the Hypnotist with F (fart cloud) and finish the mission.',
    'Originality rule: write 100% original motivational lines. Never copy exact real-world catchphrases or impersonate a real person.',
    'Formatting rules (strict):',
    '- 1 to 2 punchy sentences max.',
    `- Hard limit: under ${MAX_COMPANION_CHARS} characters total.`,
    '- Plain text only. No markdown, no quotes, no speaker prefix like "David Goggins:".',
    '- Avoid emojis in Discipline Mode.',
  ].join('\n'),
};

export interface BuiltPrompt {
  system: string;
  prompt: string;
  temperature: number;
}

export function buildCompanionPrompt(
  mode: CompanionMode,
  event: CompanionEventPayload,
  recentLines: readonly string[],
): BuiltPrompt {
  const details: string[] = [
    `Event: ${event.type}`,
    `Severity: ${event.severity ?? defaultSeverityForEvent(event.type)}`,
  ];

  if (event.levelId || event.levelName) {
    details.push(
      `Level: ${event.levelId ?? '?'} "${event.levelName ?? 'Unknown'}" (${event.difficulty ?? 'Standard'}, ${event.theme ?? 'meadow'})`,
    );
  }
  if (event.source) details.push(`Source: ${event.source}`);
  if (event.enemyType) details.push(`Enemy: ${event.enemyType}`);
  if (event.method) details.push(`Method: ${event.method}`);
  if (typeof event.livesLeft === 'number') details.push(`Lives left: ${event.livesLeft}`);
  if (typeof event.hpRemaining === 'number' && typeof event.maxHp === 'number') {
    details.push(`Enemy HP: ${event.hpRemaining}/${event.maxHp}`);
  }
  if (typeof event.score === 'number') details.push(`Score: ${event.score}`);

  const recentSample = recentLines.slice(-4);
  if (recentSample.length > 0) {
    details.push(`Do NOT repeat or closely paraphrase: ${recentSample.join(' | ')}`);
  }

  details.push(`Reply with one crisp reaction under ${MAX_COMPANION_CHARS} characters.`);

  return {
    system: SYSTEM_PROMPTS[mode],
    prompt: details.join('\n'),
    temperature: PERSONALITY_TEMPERATURE[mode],
  };
}

function defaultSeverityForEvent(type: CompanionEventPayload['type']): 'minor' | 'major' | 'critical' {
  switch (type) {
    case 'player_died':
    case 'game_over':
    case 'level_complete':
    case 'hypnosis_start':
    case 'hypnotist_defeated':
      return 'critical';
    case 'player_hurt':
    case 'fireball_hit':
    case 'hypnotist_approach':
      return 'major';
    default:
      return 'minor';
  }
}

const META_REFUSAL_PATTERNS = [
  /\bas an ai\b/i,
  /\blanguage model\b/i,
  /\bi cannot\b/i,
  /\bi'm sorry\b/i,
  /\bi apologize\b/i,
  /```/,
];

/**
 * Validates and cleans untrusted LLM output before it can be emitted to HUD.
 * Returns `null` if empty, malformed, meta-refusal, duplicate, or over-length.
 */
export function validateAndSanitizeDialogue(
  raw: string | null | undefined,
  recentLines: readonly string[] = [],
  maxChars = MAX_COMPANION_CHARS,
): string | null {
  if (typeof raw !== 'string') return null;

  let text = raw
    .replace(/\r?\n+/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();

  // Strip speaker prefixes such as "iShowSpeed:", "David Goggins -", or "[Coach]"
  text = text.replace(
    /^(?:\[[^\]]+\]\s*)?(?:ishowspeed|david goggins|roast|coach|companion)\s*[:\-–—]\s*/i,
    '',
  );

  // Strip bullet/markdown wrappers and matching surrounding quotes
  text = text.replace(/^[-*•\d.)]+\s+/, '');
  text = text.replace(/[*_`~]/g, '');
  if (
    (text.startsWith('"') && text.endsWith('"')) ||
    (text.startsWith("'") && text.endsWith("'"))
  ) {
    text = text.slice(1, -1).trim();
  }

  if (text.length < 3 || text.length > maxChars) return null;
  if (text.startsWith('{') || text.startsWith('[')) return null;
  if (META_REFUSAL_PATTERNS.some((pattern) => pattern.test(text))) return null;

  const normalized = normalizeForCompare(text);
  if (recentLines.some((line) => normalizeForCompare(line) === normalized)) {
    return null;
  }

  return text;
}

export function normalizeForCompare(text: string): string {
  return text.toLowerCase().replace(/[^a-z0-9]/g, '');
}
