'use client';

import { useState } from 'react';
import { ChevronUp, ExternalLink, Headphones } from 'lucide-react';
import { Language } from '@/types/database';
import { buildYouTubeSearchUrl, getMediaSource } from '@/utils/media';

interface MezmurAudioSectionProps {
  title: string;
  language: Language;
  audioUrl?: string | null;
}

export default function MezmurAudioSection({
  title,
  language,
  audioUrl,
}: MezmurAudioSectionProps) {
  const [showPlayer, setShowPlayer] = useState(false);
  const mediaSource = getMediaSource(audioUrl);

  if (!mediaSource) {
    const searchUrl = buildYouTubeSearchUrl(title, language);
    return (
      <div className="audio-section audio-section--fallback">
        <div className="audio-bar">
          <span className="audio-bar__label">
            <Headphones size={16} aria-hidden="true" />
            <span>Want to hear how this mezmur sounds?</span>
          </span>
          <a
            href={searchUrl}
            target="_blank"
            rel="noopener noreferrer"
            className="btn btn--sm"
          >
            <span>Search on YouTube</span>
            <ExternalLink size={14} aria-hidden="true" />
          </a>
        </div>
      </div>
    );
  }

  const canEmbed = mediaSource.kind === 'youtube' || mediaSource.kind === 'audio';

  return (
    <div className="audio-section">
      <div className="audio-bar">
        <span className="audio-bar__label">
          <Headphones size={16} aria-hidden="true" />
          <span>Listen to this mezmur</span>
        </span>

        <div className="audio-bar__actions">
          {canEmbed && (
            <button
              type="button"
              className={`btn btn--sm${showPlayer ? ' btn--pinned' : ' btn-primary'}`}
              onClick={() => setShowPlayer((prev) => !prev)}
              aria-expanded={showPlayer}
            >
              {showPlayer ? (
                <>
                  <ChevronUp size={15} aria-hidden="true" />
                  <span>Hide player</span>
                </>
              ) : (
                <>
                  <Headphones size={15} aria-hidden="true" />
                  <span>Listen</span>
                </>
              )}
            </button>
          )}

          <a
            href={mediaSource.url}
            target="_blank"
            rel="noopener noreferrer"
            className={`btn btn--sm${!canEmbed ? ' btn-primary' : ''}`}
          >
            <span>
              {mediaSource.kind === 'youtube'
                ? 'Open on YouTube'
                : mediaSource.kind === 'audio'
                  ? 'Open audio'
                  : `Listen on ${mediaSource.label}`}
            </span>
            <ExternalLink size={14} aria-hidden="true" />
          </a>
        </div>
      </div>

      {showPlayer && mediaSource.kind === 'youtube' && (
        <div className="audio-player-wrap">
          <div className="audio-player-frame">
            <iframe
              src={mediaSource.embedUrl}
              title={`Listen to ${title}`}
              allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture"
              allowFullScreen
            />
          </div>
        </div>
      )}

      {showPlayer && mediaSource.kind === 'audio' && (
        <div className="audio-player-wrap">
          <audio
            controls
            preload="metadata"
            src={mediaSource.url}
            className="audio-player-native"
          >
            Your browser does not support embedded audio playback.
          </audio>
        </div>
      )}
    </div>
  );
}
