import type { Mezmur, Stanza } from '@/types/database';

export interface PresentationSlide {
  kind: 'title' | 'stanza';
  mezmurIndex: number;
  mezmurId: string;
  mezmurTitle: string;
  language: Mezmur['language'];
  liturgicalSeason: Mezmur['liturgical_season'];
  text: string;
  isChorus: boolean;
  stanzaLabel: string;
  slideIndexInMezmur: number;
  totalSlidesInMezmur: number;
}

const MAX_LINES_PER_SLIDE = 6;
const CHUNK_SIZE_LINES = 4;

/**
 * Splits a single stanza into projection-friendly chunks when a stanza contains
 * many lines (for example, bulk-imported mezmurs stored in one large stanza).
 */
export function splitStanzaForSlides(stanzaText: string): string[] {
  const normalized = stanzaText.replace(/\r\n/g, '\n').trim();
  if (!normalized) {
    return [];
  }

  // Respect explicit blank-line paragraph breaks first
  const blocks = normalized
    .split(/\n\s*\n+/)
    .map((block) => block.trim())
    .filter(Boolean);

  const chunks: string[] = [];
  for (const block of blocks) {
    const lines = block
      .split('\n')
      .map((line) => line.trim())
      .filter(Boolean);

    if (lines.length <= MAX_LINES_PER_SLIDE) {
      chunks.push(lines.join('\n'));
    } else {
      for (let i = 0; i < lines.length; i += CHUNK_SIZE_LINES) {
        chunks.push(lines.slice(i, i + CHUNK_SIZE_LINES).join('\n'));
      }
    }
  }

  return chunks;
}

export function getSortedStanzas(lyrics: Stanza[] | null | undefined): Stanza[] {
  if (!Array.isArray(lyrics)) {
    return [];
  }
  return [...lyrics].sort((a, b) => a.stanza_order - b.stanza_order);
}

/**
 * Builds an ordered deck of projection slides across one or more mezmurs.
 * Each mezmur starts with a clean Title slide followed by its stanza slides.
 */
export function buildPresentationDeck(mezmurs: Mezmur[]): PresentationSlide[] {
  const deck: PresentationSlide[] = [];

  mezmurs.forEach((mezmur, mezmurIndex) => {
    const stanzas = getSortedStanzas(mezmur.lyrics);
    const stanzaEntries: Array<{ text: string; isChorus: boolean; label: string }> = [];

    let verseNumber = 0;
    let chorusNumber = 0;

    for (const stanza of stanzas) {
      const parts = splitStanzaForSlides(stanza.text);
      if (parts.length === 0) continue;

      if (stanza.is_chorus) {
        chorusNumber += 1;
      } else {
        verseNumber += 1;
      }

      const baseLabel = stanza.is_chorus
        ? chorusNumber > 1
          ? `Chorus ${chorusNumber}`
          : 'Chorus'
        : `Stanza ${verseNumber}`;

      parts.forEach((part, partIndex) => {
        const label =
          parts.length > 1 ? `${baseLabel} (${partIndex + 1}/${parts.length})` : baseLabel;
        stanzaEntries.push({
          text: part,
          isChorus: stanza.is_chorus,
          label,
        });
      });
    }

    const totalSlidesInMezmur = 1 + stanzaEntries.length;

    deck.push({
      kind: 'title',
      mezmurIndex,
      mezmurId: mezmur.id,
      mezmurTitle: mezmur.title,
      language: mezmur.language,
      liturgicalSeason: mezmur.liturgical_season,
      text: mezmur.title,
      isChorus: false,
      stanzaLabel: 'Title',
      slideIndexInMezmur: 0,
      totalSlidesInMezmur,
    });

    stanzaEntries.forEach((entry, idx) => {
      deck.push({
        kind: 'stanza',
        mezmurIndex,
        mezmurId: mezmur.id,
        mezmurTitle: mezmur.title,
        language: mezmur.language,
        liturgicalSeason: mezmur.liturgical_season,
        text: entry.text,
        isChorus: entry.isChorus,
        stanzaLabel: entry.label,
        slideIndexInMezmur: idx + 1,
        totalSlidesInMezmur,
      });
    });
  });

  return deck;
}

export function findFirstSlideIndexForMezmur(
  deck: PresentationSlide[],
  mezmurIndex: number,
): number {
  const idx = deck.findIndex((slide) => slide.mezmurIndex === mezmurIndex);
  return idx === -1 ? 0 : idx;
}

export function resolveOrderedMezmurs(mezmurs: Mezmur[], orderedIds: string[]): Mezmur[] {
  const byId = new Map(mezmurs.map((mezmur) => [mezmur.id, mezmur]));
  const result: Mezmur[] = [];
  for (const id of orderedIds) {
    const found = byId.get(id);
    if (found) {
      result.push(found);
    }
  }
  return result;
}

export function parseIdListParam(param: string | string[] | undefined): string[] {
  if (!param) return [];
  const raw = Array.isArray(param) ? param.join(',') : param;
  const seen = new Set<string>();
  const ids: string[] = [];
  for (const part of raw.split(',')) {
    const trimmed = part.trim();
    if (trimmed && !seen.has(trimmed)) {
      seen.add(trimmed);
      ids.push(trimmed);
    }
  }
  return ids;
}
