'use client';

import { useCallback, useEffect, useMemo, useRef, useState, useSyncExternalStore } from 'react';
import {
  AlignJustify,
  ChevronLeft,
  ChevronRight,
  Layers,
  Maximize2,
  Minimize2,
  Minus,
  Moon,
  Plus,
  Sun,
  X,
} from 'lucide-react';
import { Mezmur, getGeezName } from '@/types/database';
import { renderStanzaText } from '@/utils/lyrics';
import {
  buildPresentationDeck,
  findFirstSlideIndexForMezmur,
  getSortedStanzas,
} from '@/utils/presentation';

type PresentationTheme = 'dark' | 'light';
type PresentationViewMode = 'slides' | 'full';

interface PresentationPrefs {
  theme: PresentationTheme;
  viewMode: PresentationViewMode;
  fontStep: number; // index into FONT_SCALES
}

const PREFS_STORAGE_KEY = 'mezmur-lyrics:present-prefs:v1';
const PREFS_CHANGE_EVENT = 'mezmur-lyrics:present-prefs-change';
const FONT_SCALES = [0.8, 1, 1.2, 1.45, 1.75] as const;

const DEFAULT_PREFS: PresentationPrefs = {
  theme: 'dark',
  viewMode: 'slides',
  fontStep: 1,
};

let cachedPrefsRaw: string | null | undefined = undefined;
let cachedPrefs: PresentationPrefs = DEFAULT_PREFS;

function readPresentationPrefs(): PresentationPrefs {
  if (typeof window === 'undefined') {
    return DEFAULT_PREFS;
  }
  try {
    const raw = window.localStorage.getItem(PREFS_STORAGE_KEY);
    if (raw === cachedPrefsRaw) {
      return cachedPrefs;
    }
    cachedPrefsRaw = raw;
    if (!raw) {
      cachedPrefs = DEFAULT_PREFS;
      return cachedPrefs;
    }
    const parsed = JSON.parse(raw) as Partial<PresentationPrefs>;
    const theme: PresentationTheme = parsed.theme === 'light' ? 'light' : 'dark';
    const viewMode: PresentationViewMode = parsed.viewMode === 'full' ? 'full' : 'slides';
    const fontStep =
      typeof parsed.fontStep === 'number' &&
      parsed.fontStep >= 0 &&
      parsed.fontStep < FONT_SCALES.length
        ? Math.floor(parsed.fontStep)
        : DEFAULT_PREFS.fontStep;
    cachedPrefs = { theme, viewMode, fontStep };
    return cachedPrefs;
  } catch {
    cachedPrefsRaw = null;
    cachedPrefs = DEFAULT_PREFS;
    return DEFAULT_PREFS;
  }
}

function writePresentationPrefs(next: PresentationPrefs): void {
  if (typeof window === 'undefined') {
    return;
  }
  const serialized = JSON.stringify(next);
  try {
    window.localStorage.setItem(PREFS_STORAGE_KEY, serialized);
  } catch {
    // Ignore storage errors in restricted environments
  }
  cachedPrefsRaw = serialized;
  cachedPrefs = next;
  window.dispatchEvent(new Event(PREFS_CHANGE_EVENT));
}

function subscribePrefs(callback: () => void): () => void {
  if (typeof window === 'undefined') {
    return () => {};
  }
  window.addEventListener(PREFS_CHANGE_EVENT, callback);
  return () => {
    window.removeEventListener(PREFS_CHANGE_EVENT, callback);
  };
}

function getServerPrefs(): PresentationPrefs {
  return DEFAULT_PREFS;
}

export function requestBrowserFullscreen(): void {
  if (typeof document === 'undefined') return;
  if (!document.fullscreenElement && document.documentElement.requestFullscreen) {
    document.documentElement.requestFullscreen().catch(() => {
      // Gracefully fall back to full-viewport overlay if fullscreen is blocked
    });
  }
}

interface PresentationModeProps {
  mezmurs: Mezmur[];
  initialMezmurIndex?: number;
  onClose: () => void;
}

export default function PresentationMode({
  mezmurs,
  initialMezmurIndex = 0,
  onClose,
}: PresentationModeProps) {
  const prefs = useSyncExternalStore(subscribePrefs, readPresentationPrefs, getServerPrefs);
  const deck = useMemo(() => buildPresentationDeck(mezmurs), [mezmurs]);

  const safeInitialMezmurIndex =
    initialMezmurIndex >= 0 && initialMezmurIndex < mezmurs.length ? initialMezmurIndex : 0;

  const [slideIndex, setSlideIndex] = useState<number>(() =>
    findFirstSlideIndexForMezmur(deck, safeInitialMezmurIndex),
  );
  const [isFullscreen, setIsFullscreen] = useState<boolean>(false);
  const fullScrollRef = useRef<HTMLDivElement | null>(null);

  const clampedSlideIndex = Math.min(Math.max(slideIndex, 0), Math.max(deck.length - 1, 0));
  const currentSlide = deck[clampedSlideIndex];
  const currentMezmurIndex = currentSlide?.mezmurIndex ?? 0;
  const currentMezmur = mezmurs[currentMezmurIndex];

  const fontScale = FONT_SCALES[prefs.fontStep] ?? 1;

  const updatePrefs = useCallback(
    (patch: Partial<PresentationPrefs>) => {
      writePresentationPrefs({ ...prefs, ...patch });
    },
    [prefs],
  );

  const goToMezmur = useCallback(
    (targetMezmurIndex: number) => {
      if (targetMezmurIndex < 0 || targetMezmurIndex >= mezmurs.length) return;
      setSlideIndex(findFirstSlideIndexForMezmur(deck, targetMezmurIndex));
      if (fullScrollRef.current) {
        fullScrollRef.current.scrollTop = 0;
      }
    },
    [deck, mezmurs.length],
  );

  const goNext = useCallback(() => {
    if (prefs.viewMode === 'full') {
      if (currentMezmurIndex < mezmurs.length - 1) {
        goToMezmur(currentMezmurIndex + 1);
      }
      return;
    }
    setSlideIndex((prev) => Math.min(prev + 1, deck.length - 1));
  }, [prefs.viewMode, currentMezmurIndex, mezmurs.length, goToMezmur, deck.length]);

  const goPrev = useCallback(() => {
    if (prefs.viewMode === 'full') {
      if (currentMezmurIndex > 0) {
        goToMezmur(currentMezmurIndex - 1);
      }
      return;
    }
    setSlideIndex((prev) => Math.max(prev - 1, 0));
  }, [prefs.viewMode, currentMezmurIndex, goToMezmur]);

  const handleToggleFullscreen = useCallback(() => {
    if (typeof document === 'undefined') return;
    if (document.fullscreenElement) {
      document.exitFullscreen().catch(() => {});
    } else if (document.documentElement.requestFullscreen) {
      document.documentElement.requestFullscreen().catch(() => {});
    }
  }, []);

  const handleExit = useCallback(() => {
    if (typeof document !== 'undefined' && document.fullscreenElement) {
      document.exitFullscreen().catch(() => {});
    }
    onClose();
  }, [onClose]);

  // Lock background page scrolling while presentation overlay is active
  useEffect(() => {
    const previousOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    return () => {
      document.body.style.overflow = previousOverflow;
    };
  }, []);

  // Track browser fullscreen state
  useEffect(() => {
    const syncFullscreen = () => {
      setIsFullscreen(Boolean(document.fullscreenElement));
    };
    syncFullscreen();
    document.addEventListener('fullscreenchange', syncFullscreen);
    return () => {
      document.removeEventListener('fullscreenchange', syncFullscreen);
    };
  }, []);

  // Keyboard navigation & shortcuts
  useEffect(() => {
    const handleKeyDown = (event: KeyboardEvent) => {
      const target = event.target as HTMLElement | null;
      if (target && (target.tagName === 'INPUT' || target.tagName === 'TEXTAREA' || target.tagName === 'SELECT')) {
        return;
      }

      if (event.key === 'Escape') {
        event.preventDefault();
        handleExit();
        return;
      }

      if (event.key === 'ArrowRight' || event.key === 'PageDown') {
        event.preventDefault();
        goNext();
        return;
      }

      if (event.key === ' ' && prefs.viewMode === 'slides') {
        event.preventDefault();
        goNext();
        return;
      }

      if (event.key === 'ArrowLeft' || event.key === 'PageUp') {
        event.preventDefault();
        goPrev();
        return;
      }

      if (event.key === '+' || event.key === '=') {
        event.preventDefault();
        updatePrefs({ fontStep: Math.min(prefs.fontStep + 1, FONT_SCALES.length - 1) });
        return;
      }

      if (event.key === '-' || event.key === '_') {
        event.preventDefault();
        updatePrefs({ fontStep: Math.max(prefs.fontStep - 1, 0) });
        return;
      }

      if (event.key === 'f' || event.key === 'F') {
        event.preventDefault();
        handleToggleFullscreen();
        return;
      }

      if (event.key === 't' || event.key === 'T') {
        event.preventDefault();
        updatePrefs({ theme: prefs.theme === 'dark' ? 'light' : 'dark' });
      }
    };

    window.addEventListener('keydown', handleKeyDown);
    return () => {
      window.removeEventListener('keydown', handleKeyDown);
    };
  }, [goNext, goPrev, handleExit, handleToggleFullscreen, prefs, updatePrefs]);

  if (!currentMezmur || !currentSlide) {
    return null;
  }

  const seasonLabel =
    currentMezmur.language === 'English'
      ? currentMezmur.liturgical_season
      : getGeezName(currentMezmur.liturgical_season);

  const canGoPrev =
    prefs.viewMode === 'slides' ? clampedSlideIndex > 0 : currentMezmurIndex > 0;
  const canGoNext =
    prefs.viewMode === 'slides'
      ? clampedSlideIndex < deck.length - 1
      : currentMezmurIndex < mezmurs.length - 1;

  const progressPercent =
    currentSlide.totalSlidesInMezmur > 1
      ? ((currentSlide.slideIndexInMezmur + 1) / currentSlide.totalSlidesInMezmur) * 100
      : 100;

  const fullStanzas = getSortedStanzas(currentMezmur.lyrics);

  return (
    <div
      className={`present-overlay present-overlay--${prefs.theme}`}
      role="dialog"
      aria-modal="true"
      aria-label={`Presenting ${currentMezmur.title}`}
      style={{ '--present-scale': String(fontScale) } as React.CSSProperties}
    >
      <header className="present-toolbar">
        <div className="present-toolbar__left">
          {mezmurs.length > 1 ? (
            <label className="present-queue-select">
              <span className="visually-hidden">Jump to mezmur in service queue</span>
              <select
                className="present-select"
                value={currentMezmurIndex}
                onChange={(event) => goToMezmur(Number(event.target.value))}
              >
                {mezmurs.map((item, idx) => (
                  <option key={item.id} value={idx}>
                    {idx + 1}. {item.title}
                  </option>
                ))}
              </select>
            </label>
          ) : (
            <span className="present-toolbar__title">{currentMezmur.title}</span>
          )}
          {prefs.viewMode === 'slides' && currentSlide.kind === 'stanza' && mezmurs.length > 1 && (
            <span className="present-toolbar__meta">
              {currentSlide.stanzaLabel}
            </span>
          )}
        </div>

        <div className="present-toolbar__controls">
          <button
            type="button"
            className="present-btn"
            onClick={() =>
              updatePrefs({ viewMode: prefs.viewMode === 'slides' ? 'full' : 'slides' })
            }
            title={
              prefs.viewMode === 'slides'
                ? 'Switch to full hymn view'
                : 'Switch to stanza-by-stanza slides'
            }
          >
            {prefs.viewMode === 'slides' ? (
              <>
                <AlignJustify size={16} aria-hidden="true" />
                <span>Full hymn</span>
              </>
            ) : (
              <>
                <Layers size={16} aria-hidden="true" />
                <span>Slides</span>
              </>
            )}
          </button>

          <div className="present-font-group" role="group" aria-label="Adjust font size">
            <button
              type="button"
              className="present-btn present-btn--icon"
              onClick={() => updatePrefs({ fontStep: Math.max(prefs.fontStep - 1, 0) })}
              disabled={prefs.fontStep <= 0}
              title="Decrease text size (-)"
              aria-label="Decrease text size"
            >
              <Minus size={16} aria-hidden="true" />
            </button>
            <span className="present-font-label" aria-hidden="true">
              Aa
            </span>
            <button
              type="button"
              className="present-btn present-btn--icon"
              onClick={() =>
                updatePrefs({ fontStep: Math.min(prefs.fontStep + 1, FONT_SCALES.length - 1) })
              }
              disabled={prefs.fontStep >= FONT_SCALES.length - 1}
              title="Increase text size (+)"
              aria-label="Increase text size"
            >
              <Plus size={16} aria-hidden="true" />
            </button>
          </div>

          <button
            type="button"
            className="present-btn present-btn--icon"
            onClick={() => updatePrefs({ theme: prefs.theme === 'dark' ? 'light' : 'dark' })}
            title={`Switch to ${prefs.theme === 'dark' ? 'light' : 'dark'} theme (T)`}
            aria-label={`Switch to ${prefs.theme === 'dark' ? 'light' : 'dark'} theme`}
          >
            {prefs.theme === 'dark' ? (
              <Sun size={16} aria-hidden="true" />
            ) : (
              <Moon size={16} aria-hidden="true" />
            )}
          </button>

          <button
            type="button"
            className="present-btn present-btn--icon"
            onClick={handleToggleFullscreen}
            title={isFullscreen ? 'Exit browser fullscreen (F)' : 'Enter browser fullscreen (F)'}
            aria-label={isFullscreen ? 'Exit browser fullscreen' : 'Enter browser fullscreen'}
          >
            {isFullscreen ? (
              <Minimize2 size={16} aria-hidden="true" />
            ) : (
              <Maximize2 size={16} aria-hidden="true" />
            )}
          </button>

          <button
            type="button"
            className="present-btn present-btn--exit"
            onClick={handleExit}
            title="Exit presentation (Esc)"
          >
            <X size={16} aria-hidden="true" />
            <span>Exit</span>
          </button>
        </div>
      </header>

      {prefs.viewMode === 'slides' ? (
        <main className="present-stage">
          {currentSlide.kind === 'title' ? (
            <div className="present-slide present-slide--title">
              <p className="present-slide__kicker">
                {mezmurs.length > 1
                  ? `Mezmur ${currentMezmurIndex + 1} of ${mezmurs.length} • `
                  : ''}
                {seasonLabel} • {currentMezmur.language}
              </p>
              <h1 className="present-slide__title">{currentMezmur.title}</h1>
              {currentSlide.totalSlidesInMezmur > 1 && (
                <p className="present-slide__hint">
                  Use arrow keys or Space to advance
                </p>
              )}
            </div>
          ) : (
            <div className="present-slide present-slide--stanza">
              <p className="present-slide__header">
                <span>{currentMezmur.title}</span>
                {currentSlide.isChorus && <span className="present-chorus-tag">Chorus</span>}
              </p>
              <div
                className={`present-slide__lyrics${
                  currentSlide.isChorus ? ' present-slide__lyrics--chorus' : ''
                }`}
              >
                {renderStanzaText(currentSlide.text)}
              </div>
            </div>
          )}
        </main>
      ) : (
        <main className="present-full" ref={fullScrollRef}>
          <article className="present-full__inner">
            <p className="present-slide__kicker">
              {mezmurs.length > 1
                ? `Mezmur ${currentMezmurIndex + 1} of ${mezmurs.length} • `
                : ''}
              {seasonLabel} • {currentMezmur.language}
            </p>
            <h1 className="present-full__title">{currentMezmur.title}</h1>

            <div className="present-full__stanzas">
              {fullStanzas.map((stanza, index) => (
                <section
                  key={`${currentMezmur.id}-${stanza.stanza_order}-${index}`}
                  className={`present-full__stanza${
                    stanza.is_chorus ? ' present-full__stanza--chorus' : ''
                  }`}
                >
                  {stanza.is_chorus && <span className="present-chorus-tag">Chorus</span>}
                  <p>{renderStanzaText(stanza.text)}</p>
                </section>
              ))}
            </div>
          </article>
        </main>
      )}

      <footer className="present-footer">
        {prefs.viewMode === 'slides' && (
          <div className="present-progress" aria-hidden="true">
            <div className="present-progress__bar" style={{ width: `${progressPercent}%` }} />
          </div>
        )}

        <div className="present-footer__inner">
          <button
            type="button"
            className="present-btn present-btn--nav"
            onClick={goPrev}
            disabled={!canGoPrev}
          >
            <ChevronLeft size={18} aria-hidden="true" />
            <span>{prefs.viewMode === 'slides' ? 'Previous' : 'Previous mezmur'}</span>
          </button>

          <div className="present-footer__status">
            {prefs.viewMode === 'slides' ? (
              <>
                <span>
                  {currentSlide.stanzaLabel} ({currentSlide.slideIndexInMezmur + 1} /{' '}
                  {currentSlide.totalSlidesInMezmur})
                </span>
                {mezmurs.length > 1 && (
                  <span className="present-footer__divider">
                    • Mezmur {currentMezmurIndex + 1} of {mezmurs.length}
                  </span>
                )}
              </>
            ) : (
              <span>
                {mezmurs.length > 1
                  ? `Mezmur ${currentMezmurIndex + 1} of ${mezmurs.length}`
                  : currentMezmur.title}
              </span>
            )}
          </div>

          <button
            type="button"
            className="present-btn present-btn--nav"
            onClick={goNext}
            disabled={!canGoNext}
          >
            <span>{prefs.viewMode === 'slides' ? 'Next' : 'Next mezmur'}</span>
            <ChevronRight size={18} aria-hidden="true" />
          </button>
        </div>
      </footer>
    </div>
  );
}
