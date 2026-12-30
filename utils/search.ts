import type { Mezmur, Stanza } from '@/types/database';

// Matches inline "***word***^N" repeat markup used in stanza text.
const REPEAT_MARKUP = /\*\*\*(.+?)\*\*\*\^(\d+)/g;

/**
 * 1-to-1 character normalization map for interchangeable Ethiopic/Ge'ez letters
 * and common punctuation variants. Keeping every mapping strictly 1 UTF-16 code
 * unit to 1 UTF-16 code unit guarantees indices in normalized text align exactly
 * with indices in the original text for safe keyword highlighting.
 */
const CHAR_NORMALIZATION_MAP: Record<string, string> = {
  // ሠ series -> ሰ series
  ሠ: 'ሰ',
  ሡ: 'ሱ',
  ሢ: 'ሲ',
  ሣ: 'ሳ',
  ሤ: 'ሴ',
  ሥ: 'ስ',
  ሦ: 'ሶ',
  ሧ: 'ሷ',

  // ፀ series -> ጸ series
  ፀ: 'ጸ',
  ፁ: 'ጹ',
  ፂ: 'ጺ',
  ፃ: 'ጻ',
  ፄ: 'ጼ',
  ፅ: 'ጽ',
  ፆ: 'ጾ',

  // ኀ series -> ሀ series (1st and 4th order ha variants also unified)
  ኀ: 'ሀ',
  ኁ: 'ሁ',
  ኂ: 'ሂ',
  ኃ: 'ሀ',
  ኄ: 'ሄ',
  ኅ: 'ህ',
  ኆ: 'ሆ',

  // ሐ series -> ሀ series
  ሐ: 'ሀ',
  ሑ: 'ሁ',
  ሒ: 'ሂ',
  ሓ: 'ሀ',
  ሔ: 'ሄ',
  ሕ: 'ህ',
  ሖ: 'ሆ',
  ሗ: 'ኋ',

  // 4th-order ሃ -> ሀ
  ሃ: 'ሀ',

  // ዐ series -> አ series (1st and 4th order a variants also unified)
  ዐ: 'አ',
  ዑ: 'ኡ',
  ዒ: 'ኢ',
  ዓ: 'አ',
  ዔ: 'ኤ',
  ዕ: 'እ',
  ዖ: 'ኦ',

  // 4th-order ኣ -> አ
  ኣ: 'አ',

  // Common labialized Ethiopic variants -> base vowel forms
  ኰ: 'ኮ',
  ኲ: 'ኪ',
  ኴ: 'ኬ',
  ኵ: 'ኩ',
  ዀ: 'ኾ',
  ዂ: 'ኺ',
  ዄ: 'ኼ',
  ዅ: 'ኹ',
  ጐ: 'ጎ',
  ጒ: 'ጊ',
  ጔ: 'ጌ',
  ጕ: 'ጉ',
  ቈ: 'ቆ',
  ቊ: 'ቂ',
  ቌ: 'ቄ',
  ቍ: 'ቁ',

  // Curly apostrophes/quotes -> straight variants
  '’': "'",
  '‘': "'",
  '“': '"',
  '”': '"',
};

export interface IndexedMezmur {
  mezmur: Mezmur;
  normalizedTitle: string;
  lyricLines: string[];
  normalizedLyricLines: string[];
  combinedNormalizedText: string;
}

export interface SearchMatch {
  mezmur: Mezmur;
  score: number;
  titleMatched: boolean;
  snippets: string[];
}

export interface HighlightSegment {
  text: string;
  highlighted: boolean;
}

export function stripRepeatMarkup(text: string): string {
  return text.replace(REPEAT_MARKUP, '$1');
}

/**
 * Normalizes text for case-insensitive and Ethiopic homophone-insensitive search.
 * Preserves exact UTF-16 string length so match offsets map 1:1 back to the input.
 */
export function normalizeForSearch(text: string): string {
  let result = '';
  for (let i = 0; i < text.length; i += 1) {
    const ch = text[i];
    const mapped = CHAR_NORMALIZATION_MAP[ch];
    if (mapped !== undefined) {
      result += mapped;
    } else {
      const lower = ch.toLowerCase();
      result += lower.length === 1 ? lower : ch;
    }
  }
  return result;
}

export function tokenizeSearchQuery(query: string): string[] {
  const normalized = normalizeForSearch(query.trim());
  if (!normalized) {
    return [];
  }

  const seen = new Set<string>();
  const tokens: string[] = [];
  for (const part of normalized.split(/\s+/)) {
    if (part && !seen.has(part)) {
      seen.add(part);
      tokens.push(part);
    }
  }
  return tokens;
}

function extractCleanLyricLines(lyrics: Stanza[] | null | undefined): string[] {
  if (!Array.isArray(lyrics) || lyrics.length === 0) {
    return [];
  }

  const sorted = [...lyrics].sort((a, b) => a.stanza_order - b.stanza_order);
  const lines: string[] = [];

  for (const stanza of sorted) {
    if (!stanza?.text) continue;
    const cleaned = stripRepeatMarkup(stanza.text);
    for (const rawLine of cleaned.split(/\r?\n/)) {
      const line = rawLine.trim();
      if (line) {
        lines.push(line);
      }
    }
  }

  return lines;
}

export function indexMezmur(mezmur: Mezmur): IndexedMezmur {
  const normalizedTitle = normalizeForSearch(mezmur.title);
  const lyricLines = extractCleanLyricLines(mezmur.lyrics);
  const normalizedLyricLines = lyricLines.map((line) => normalizeForSearch(line));
  const combinedNormalizedText =
    normalizedLyricLines.length > 0
      ? `${normalizedTitle}\n${normalizedLyricLines.join('\n')}`
      : normalizedTitle;

  return {
    mezmur,
    normalizedTitle,
    lyricLines,
    normalizedLyricLines,
    combinedNormalizedText,
  };
}

function trimSnippetAroundMatch(line: string, tokens: string[], maxLength = 120): string {
  if (line.length <= maxLength) {
    return line;
  }

  const normalized = normalizeForSearch(line);
  let firstMatchIndex = -1;
  for (const token of tokens) {
    const idx = normalized.indexOf(token);
    if (idx !== -1 && (firstMatchIndex === -1 || idx < firstMatchIndex)) {
      firstMatchIndex = idx;
    }
  }

  if (firstMatchIndex === -1) {
    return `${line.slice(0, maxLength - 1).trimEnd()}…`;
  }

  const halfWindow = Math.floor(maxLength / 2);
  let start = Math.max(0, firstMatchIndex - halfWindow);
  let end = Math.min(line.length, start + maxLength);

  if (end - start < maxLength) {
    start = Math.max(0, end - maxLength);
  }

  // Snap to word boundaries when trimming
  if (start > 0) {
    const spaceAfterStart = line.indexOf(' ', start);
    if (spaceAfterStart !== -1 && spaceAfterStart < firstMatchIndex) {
      start = spaceAfterStart + 1;
    }
  }

  if (end < line.length) {
    const spaceBeforeEnd = line.lastIndexOf(' ', end);
    if (spaceBeforeEnd > firstMatchIndex) {
      end = spaceBeforeEnd;
    }
  }

  const prefix = start > 0 ? '…' : '';
  const suffix = end < line.length ? '…' : '';
  return `${prefix}${line.slice(start, end).trim()}${suffix}`;
}

function selectBestSnippets(
  indexed: IndexedMezmur,
  tokens: string[],
  normalizedPhrase: string,
  titleMatchedTokens: Set<string>,
): string[] {
  const { lyricLines, normalizedLyricLines } = indexed;
  if (lyricLines.length === 0) {
    return [];
  }

  const unmatchedByTitle = tokens.filter((token) => !titleMatchedTokens.has(token));

  // Score each lyric line to pick the best primary snippet
  let bestLineIndex = -1;
  let bestLineScore = 0;
  let bestLineMatchedTokens = new Set<string>();

  for (let i = 0; i < normalizedLyricLines.length; i += 1) {
    const normLine = normalizedLyricLines[i];
    const matchedInLine = new Set<string>();
    let unmatchedCovered = 0;

    for (const token of tokens) {
      if (normLine.includes(token)) {
        matchedInLine.add(token);
        if (!titleMatchedTokens.has(token)) {
          unmatchedCovered += 1;
        }
      }
    }

    if (matchedInLine.size === 0) {
      continue;
    }

    let lineScore = matchedInLine.size * 10 + unmatchedCovered * 15;
    if (normalizedPhrase && normLine.includes(normalizedPhrase)) {
      lineScore += 50;
    }
    if (matchedInLine.size === tokens.length) {
      lineScore += 25;
    }

    if (lineScore > bestLineScore) {
      bestLineScore = lineScore;
      bestLineIndex = i;
      bestLineMatchedTokens = matchedInLine;
    }
  }

  if (bestLineIndex === -1) {
    return [];
  }

  const snippets = [trimSnippetAroundMatch(lyricLines[bestLineIndex], tokens)];

  // If multiple keywords were searched and some weren't covered by the primary snippet
  // (nor by the title), include one additional line that covers the most remaining tokens.
  const remainingTokens = (unmatchedByTitle.length > 0 ? unmatchedByTitle : tokens).filter(
    (token) => !bestLineMatchedTokens.has(token),
  );

  if (remainingTokens.length > 0) {
    let secondIndex = -1;
    let secondCount = 0;

    for (let i = 0; i < normalizedLyricLines.length; i += 1) {
      if (i === bestLineIndex) continue;
      const normLine = normalizedLyricLines[i];
      let count = 0;
      for (const token of remainingTokens) {
        if (normLine.includes(token)) {
          count += 1;
        }
      }
      if (count > secondCount) {
        secondCount = count;
        secondIndex = i;
      }
    }

    if (secondIndex !== -1) {
      const orderedIndices = [bestLineIndex, secondIndex].sort((a, b) => a - b);
      return orderedIndices.map((idx) => trimSnippetAroundMatch(lyricLines[idx], tokens));
    }
  }

  return snippets;
}

export function searchIndexedMezmurs(
  indexedMezmurs: IndexedMezmur[],
  query: string,
): SearchMatch[] {
  const tokens = tokenizeSearchQuery(query);
  if (tokens.length === 0) {
    return indexedMezmurs.map((item) => ({
      mezmur: item.mezmur,
      score: 0,
      titleMatched: false,
      snippets: [],
    }));
  }

  const normalizedPhrase = normalizeForSearch(query.trim()).replace(/\s+/g, ' ');
  const matches: Array<SearchMatch & { originalIndex: number }> = [];

  for (let originalIndex = 0; originalIndex < indexedMezmurs.length; originalIndex += 1) {
    const item = indexedMezmurs[originalIndex];

    const allMatched = tokens.every((token) => item.combinedNormalizedText.includes(token));
    if (!allMatched) {
      continue;
    }

    const titleMatchedTokens = new Set<string>();
    for (const token of tokens) {
      if (item.normalizedTitle.includes(token)) {
        titleMatchedTokens.add(token);
      }
    }

    let score = 0;

    // Title ranking (always prioritized above lyrics-only matches)
    if (normalizedPhrase && item.normalizedTitle.startsWith(normalizedPhrase)) {
      score += 1000;
    }
    if (normalizedPhrase && item.normalizedTitle.includes(normalizedPhrase)) {
      score += 600;
    }
    if (titleMatchedTokens.size === tokens.length) {
      score += 400;
    }
    score += titleMatchedTokens.size * 100;

    // Lyrics ranking
    let phraseInLyrics = false;
    let maxTokensInSingleLine = 0;
    const lyricsMatchedTokens = new Set<string>();

    for (const normLine of item.normalizedLyricLines) {
      if (normalizedPhrase && normLine.includes(normalizedPhrase)) {
        phraseInLyrics = true;
      }
      let lineCount = 0;
      for (const token of tokens) {
        if (normLine.includes(token)) {
          lineCount += 1;
          lyricsMatchedTokens.add(token);
        }
      }
      if (lineCount > maxTokensInSingleLine) {
        maxTokensInSingleLine = lineCount;
      }
    }

    if (phraseInLyrics) {
      score += 200;
    }
    if (maxTokensInSingleLine === tokens.length) {
      score += 120;
    }
    score += maxTokensInSingleLine * 20;
    score += lyricsMatchedTokens.size * 10;

    const snippets = selectBestSnippets(item, tokens, normalizedPhrase, titleMatchedTokens);

    matches.push({
      mezmur: item.mezmur,
      score,
      titleMatched: titleMatchedTokens.size > 0,
      snippets,
      originalIndex,
    });
  }

  matches.sort((a, b) => b.score - a.score || a.originalIndex - b.originalIndex);

  return matches.map(({ mezmur, score, titleMatched, snippets }) => ({
    mezmur,
    score,
    titleMatched,
    snippets,
  }));
}

export function getHighlightSegments(text: string, tokens: string[]): HighlightSegment[] {
  if (!text || tokens.length === 0) {
    return [{ text, highlighted: false }];
  }

  const normalized = normalizeForSearch(text);
  const ranges: Array<[number, number]> = [];

  for (const token of tokens) {
    if (!token) continue;
    let searchFrom = 0;
    while (searchFrom <= normalized.length - token.length) {
      const idx = normalized.indexOf(token, searchFrom);
      if (idx === -1) break;
      ranges.push([idx, idx + token.length]);
      searchFrom = idx + 1;
    }
  }

  if (ranges.length === 0) {
    return [{ text, highlighted: false }];
  }

  ranges.sort((a, b) => a[0] - b[0] || b[1] - a[1]);

  const merged: Array<[number, number]> = [ranges[0]];
  for (let i = 1; i < ranges.length; i += 1) {
    const [start, end] = ranges[i];
    const last = merged[merged.length - 1];
    if (start <= last[1]) {
      last[1] = Math.max(last[1], end);
    } else {
      merged.push([start, end]);
    }
  }

  const segments: HighlightSegment[] = [];
  let cursor = 0;
  for (const [start, end] of merged) {
    if (start > cursor) {
      segments.push({ text: text.slice(cursor, start), highlighted: false });
    }
    segments.push({ text: text.slice(start, end), highlighted: true });
    cursor = end;
  }
  if (cursor < text.length) {
    segments.push({ text: text.slice(cursor), highlighted: false });
  }

  return segments;
}
