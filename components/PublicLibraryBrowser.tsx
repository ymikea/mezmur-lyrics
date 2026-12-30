'use client';

import { Fragment, useEffect, useMemo, useRef, useState } from 'react';
import Link from 'next/link';
import { Pin } from 'lucide-react';
import SeasonSidebar from '@/components/SeasonSidebar';
import PinnedQueuePanel from '@/components/PinnedQueuePanel';
import PresentationMode, { requestBrowserFullscreen } from '@/components/PresentationMode';
import {
  LANGUAGES,
  Language,
  LiturgicalSeason,
  Mezmur,
  getGeezName,
} from '@/types/database';
import {
  SearchMatch,
  getHighlightSegments,
  indexMezmur,
  searchIndexedMezmurs,
  tokenizeSearchQuery,
} from '@/utils/search';
import { togglePinnedId, usePinnedQueue, writePinnedIds } from '@/utils/pinnedQueue';
import { resolveOrderedMezmurs } from '@/utils/presentation';

interface PublicLibraryBrowserProps {
  mezmurs: Mezmur[];
  defaultSeason: LiturgicalSeason | 'all';
  sharedQueueIds?: string[];
}

function renderHighlightedText(text: string, tokens: string[]) {
  return getHighlightSegments(text, tokens).map((segment, index) =>
    segment.highlighted ? (
      <mark key={index} className="search-highlight">
        {segment.text}
      </mark>
    ) : (
      <Fragment key={index}>{segment.text}</Fragment>
    ),
  );
}

export default function PublicLibraryBrowser({
  mezmurs,
  defaultSeason,
  sharedQueueIds = [],
}: PublicLibraryBrowserProps) {
  const [searchQuery, setSearchQuery] = useState('');
  const [selectedSeason, setSelectedSeason] = useState<LiturgicalSeason | 'all'>(defaultSeason);
  const [selectedLanguage, setSelectedLanguage] = useState<Language | 'all'>('all');
  const [presentationStartIndex, setPresentationStartIndex] = useState<number | null>(null);

  const pinnedIds = usePinnedQueue();
  const appliedSharedKeyRef = useRef<string>('');
  const sharedQueueKey = sharedQueueIds.join(',');

  // Hydrate pinned queue when opened via a shareable ?queue=id1,id2 link
  useEffect(() => {
    if (sharedQueueKey && appliedSharedKeyRef.current !== sharedQueueKey) {
      appliedSharedKeyRef.current = sharedQueueKey;
      writePinnedIds(sharedQueueKey.split(','));
    }
  }, [sharedQueueKey]);

  const pinnedMezmurs = useMemo(
    () => resolveOrderedMezmurs(mezmurs, pinnedIds),
    [mezmurs, pinnedIds],
  );

  const pinnedOrderById = useMemo(() => {
    const map = new Map<string, number>();
    pinnedMezmurs.forEach((mezmur, index) => {
      map.set(mezmur.id, index + 1);
    });
    return map;
  }, [pinnedMezmurs]);

  const indexedMezmurs = useMemo(() => mezmurs.map(indexMezmur), [mezmurs]);
  const queryTokens = useMemo(() => tokenizeSearchQuery(searchQuery), [searchQuery]);
  const isSearching = queryTokens.length > 0;

  const displayedResults: SearchMatch[] = useMemo(() => {
    const languageFiltered = indexedMezmurs.filter(
      (item) => selectedLanguage === 'all' || item.mezmur.language === selectedLanguage,
    );

    if (isSearching) {
      return searchIndexedMezmurs(languageFiltered, searchQuery);
    }

    return languageFiltered
      .filter(
        (item) => selectedSeason === 'all' || item.mezmur.liturgical_season === selectedSeason,
      )
      .map((item) => ({
        mezmur: item.mezmur,
        score: 0,
        titleMatched: false,
        snippets: [],
      }));
  }, [indexedMezmurs, isSearching, searchQuery, selectedSeason, selectedLanguage]);

  const showEnglishLabels = selectedLanguage === 'English';

  const handleSeasonChange = (season: LiturgicalSeason | 'all') => {
    setSelectedSeason(season);
    if (searchQuery) {
      setSearchQuery('');
    }
  };

  const handleStartPresentation = (startIndex: number) => {
    requestBrowserFullscreen();
    setPresentationStartIndex(startIndex);
  };

  return (
    <>
      <div className="library-layout">
        <SeasonSidebar
          activeSeason={selectedSeason}
          onSeasonChange={handleSeasonChange}
          showEnglishLabels={showEnglishLabels}
        />
        <div className="library-content">
          <PinnedQueuePanel
            pinnedMezmurs={pinnedMezmurs}
            showEnglishLabels={showEnglishLabels}
            onPresent={handleStartPresentation}
          />

          <div className="language-tabs" role="tablist" aria-label="Filter mezmurs by language">
            <button
              type="button"
              role="tab"
              className={`language-tab${selectedLanguage === 'all' ? ' language-tab--active' : ''}`}
              aria-selected={selectedLanguage === 'all'}
              onClick={() => setSelectedLanguage('all')}
            >
              All Languages
            </button>
            {LANGUAGES.map((language) => (
              <button
                key={language}
                type="button"
                role="tab"
                className={`language-tab${selectedLanguage === language ? ' language-tab--active' : ''}`}
                aria-selected={selectedLanguage === language}
                onClick={() => setSelectedLanguage(language)}
              >
                {language}
              </button>
            ))}
          </div>

          <label className="field library-search">
            Search title or lyrics
            <input
              type="search"
              className="input"
              placeholder="Search by title or keywords in lyrics..."
              value={searchQuery}
              onChange={(event) => setSearchQuery(event.target.value)}
            />
          </label>

          {isSearching && (
            <div className="search-status">
              <p className="card__meta">
                {displayedResults.length === 1
                  ? '1 match'
                  : `${displayedResults.length} matches`}{' '}
                across all seasons
                {selectedLanguage !== 'all' ? ` in ${selectedLanguage}` : ''}.
              </p>
              <button
                type="button"
                className="search-status__clear"
                onClick={() => setSearchQuery('')}
              >
                Clear search
              </button>
            </div>
          )}

          <section className="card-list">
            {displayedResults.length === 0 ? (
              <p>
                {isSearching
                  ? 'No approved mezmurs matched those keywords.'
                  : 'No approved mezmurs matched your filters.'}
              </p>
            ) : (
              displayedResults.map(({ mezmur, snippets }) => {
                const seasonLabel = showEnglishLabels
                  ? mezmur.liturgical_season
                  : getGeezName(mezmur.liturgical_season);
                const pinnedOrder = pinnedOrderById.get(mezmur.id);

                return (
                  <div key={mezmur.id} className="card card--row">
                    <Link href={`/mezmur/${mezmur.id}`} className="card__link">
                      <h2 className="card__title">
                        {isSearching
                          ? renderHighlightedText(mezmur.title, queryTokens)
                          : mezmur.title}
                      </h2>
                      {isSearching && (
                        <p className="card__meta">
                          {seasonLabel}
                          {selectedLanguage === 'all' ? ` • ${mezmur.language}` : ''}
                        </p>
                      )}
                      {isSearching && snippets.length > 0 && (
                        <div className="card__snippets">
                          {snippets.map((snippet, index) => (
                            <p key={index} className="card__snippet">
                              {renderHighlightedText(snippet, queryTokens)}
                            </p>
                          ))}
                        </div>
                      )}
                    </Link>

                    <button
                      type="button"
                      className={`pin-btn${pinnedOrder ? ' pin-btn--active' : ''}`}
                      onClick={() => togglePinnedId(mezmur.id)}
                      aria-pressed={Boolean(pinnedOrder)}
                      title={
                        pinnedOrder
                          ? `Pinned #${pinnedOrder} in Service Queue (click to remove)`
                          : 'Pin to Service Queue'
                      }
                    >
                      <Pin size={15} aria-hidden="true" />
                      <span>{pinnedOrder ? `#${pinnedOrder}` : 'Pin'}</span>
                    </button>
                  </div>
                );
              })
            )}
          </section>
        </div>
      </div>

      {presentationStartIndex !== null && pinnedMezmurs.length > 0 && (
        <PresentationMode
          mezmurs={pinnedMezmurs}
          initialMezmurIndex={presentationStartIndex}
          onClose={() => setPresentationStartIndex(null)}
        />
      )}
    </>
  );
}
