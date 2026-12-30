'use client';

import { Fragment, useMemo, useState } from 'react';
import Link from 'next/link';
import SeasonSidebar from '@/components/SeasonSidebar';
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

interface PublicLibraryBrowserProps {
  mezmurs: Mezmur[];
  defaultSeason: LiturgicalSeason | 'all';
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

export default function PublicLibraryBrowser({ mezmurs, defaultSeason }: PublicLibraryBrowserProps) {
  const [searchQuery, setSearchQuery] = useState('');
  const [selectedSeason, setSelectedSeason] = useState<LiturgicalSeason | 'all'>(defaultSeason);
  const [selectedLanguage, setSelectedLanguage] = useState<Language | 'all'>('all');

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

  return (
    <div className="library-layout">
      <SeasonSidebar
        activeSeason={selectedSeason}
        onSeasonChange={handleSeasonChange}
        showEnglishLabels={showEnglishLabels}
      />
      <div className="library-content">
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

              return (
                <Link key={mezmur.id} href={`/mezmur/${mezmur.id}`} className="card">
                  <h2 className="card__title">
                    {isSearching ? renderHighlightedText(mezmur.title, queryTokens) : mezmur.title}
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
              );
            })
          )}
        </section>
      </div>
    </div>
  );
}
