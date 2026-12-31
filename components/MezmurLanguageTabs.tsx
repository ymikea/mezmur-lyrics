'use client';

import { useMemo, useState } from 'react';
import { Pin, Presentation } from 'lucide-react';
import { LANGUAGES, Language, Mezmur } from '@/types/database';
import { renderStanzaText } from '@/utils/lyrics';
import { togglePinnedId, usePinnedQueue } from '@/utils/pinnedQueue';
import PresentationMode, { requestBrowserFullscreen } from '@/components/PresentationMode';
import MezmurAudioSection from '@/components/MezmurAudioSection';

interface MezmurLanguageTabsProps {
  mezmursByLanguage: Partial<Record<Language, Mezmur>>;
  defaultLanguage: Language;
}

export default function MezmurLanguageTabs({
  mezmursByLanguage,
  defaultLanguage,
}: MezmurLanguageTabsProps) {
  const availableLanguages = useMemo(
    () => LANGUAGES.filter((language) => Boolean(mezmursByLanguage[language])),
    [mezmursByLanguage],
  );
  const [activeLanguage, setActiveLanguage] = useState<Language>(
    mezmursByLanguage[defaultLanguage] ? defaultLanguage : (availableLanguages[0] ?? defaultLanguage),
  );
  const [isPresenting, setIsPresenting] = useState(false);
  const pinnedIds = usePinnedQueue();

  const activeMezmur = mezmursByLanguage[activeLanguage];

  if (!activeMezmur) {
    return <p className="banner banner--info">Lyrics are not available yet for this mezmur.</p>;
  }

  const stanzas = [...activeMezmur.lyrics].sort((a, b) => a.stanza_order - b.stanza_order);
  const pinnedIndex = pinnedIds.indexOf(activeMezmur.id);
  const pinnedOrder = pinnedIndex !== -1 ? pinnedIndex + 1 : null;

  const handlePresent = () => {
    requestBrowserFullscreen();
    setIsPresenting(true);
  };

  return (
    <>
      <div className="detail-toolbar">
        <div className="language-tabs" role="tablist" aria-label="Mezmur language options">
          {LANGUAGES.map((language) => {
            const hasLyrics = Boolean(mezmursByLanguage[language]);
            return (
              <button
                key={language}
                type="button"
                role="tab"
                className={`language-tab${activeLanguage === language ? ' language-tab--active' : ''}`}
                disabled={!hasLyrics}
                aria-selected={activeLanguage === language}
                onClick={() => setActiveLanguage(language)}
              >
                {language}
              </button>
            );
          })}
        </div>

        <div className="detail-toolbar__actions">
          <button
            type="button"
            className={`btn${pinnedOrder ? ' btn--pinned' : ''}`}
            onClick={() => togglePinnedId(activeMezmur.id)}
            aria-pressed={Boolean(pinnedOrder)}
          >
            <Pin size={16} aria-hidden="true" />
            <span>{pinnedOrder ? `Pinned #${pinnedOrder}` : 'Pin to queue'}</span>
          </button>

          <button type="button" className="btn btn-primary" onClick={handlePresent}>
            <Presentation size={16} aria-hidden="true" />
            <span>Present</span>
          </button>
        </div>
      </div>

      <p className="card__meta" style={{ marginTop: 10 }}>
        {activeMezmur.language} • {activeMezmur.liturgical_season}
      </p>

      <MezmurAudioSection
        key={activeMezmur.id}
        title={activeMezmur.title}
        language={activeMezmur.language}
        audioUrl={activeMezmur.audio_url}
      />

      <section className="card" style={{ marginTop: 12 }}>
        {stanzas.map((stanza) => (
          <div
            key={`${activeLanguage}-${stanza.stanza_order}-${stanza.text}`}
            className={`stanza${stanza.is_chorus ? ' stanza--chorus' : ''}`}
          >
            <p>{renderStanzaText(stanza.text)}</p>
          </div>
        ))}
      </section>

      {isPresenting && (
        <PresentationMode
          mezmurs={[activeMezmur]}
          onClose={() => setIsPresenting(false)}
        />
      )}
    </>
  );
}
