'use client';

import { useState } from 'react';
import Link from 'next/link';
import {
  Check,
  ChevronDown,
  ChevronUp,
  ListOrdered,
  Play,
  Presentation,
  Share2,
  Trash2,
  X,
} from 'lucide-react';
import { Mezmur, getGeezName } from '@/types/database';
import {
  buildQueueShareUrl,
  clearPinnedIds,
  movePinnedId,
  removePinnedId,
} from '@/utils/pinnedQueue';

interface PinnedQueuePanelProps {
  pinnedMezmurs: Mezmur[];
  showEnglishLabels: boolean;
  onPresent: (startIndex: number) => void;
}

export default function PinnedQueuePanel({
  pinnedMezmurs,
  showEnglishLabels,
  onPresent,
}: PinnedQueuePanelProps) {
  const [copied, setCopied] = useState(false);

  if (pinnedMezmurs.length === 0) {
    return null;
  }

  const handleCopyShareLink = async () => {
    const shareUrl = buildQueueShareUrl(pinnedMezmurs.map((mezmur) => mezmur.id));
    try {
      await navigator.clipboard.writeText(shareUrl);
      setCopied(true);
      window.setTimeout(() => setCopied(false), 2000);
    } catch {
      // Fallback for browsers without clipboard API access
      window.prompt('Copy this shareable service queue link:', shareUrl);
    }
  };

  return (
    <section id="service-queue" className="queue-panel" aria-label="Pinned mezmur service queue">
      <div className="queue-panel__header">
        <div className="queue-panel__title-group">
          <ListOrdered size={18} className="queue-panel__icon" aria-hidden="true" />
          <h2 className="queue-panel__title">Service Queue</h2>
          <span className="queue-panel__count">{pinnedMezmurs.length}</span>
        </div>

        <div className="queue-panel__actions">
          <button
            type="button"
            className="btn btn-primary btn--sm"
            onClick={() => onPresent(0)}
          >
            <Presentation size={15} aria-hidden="true" />
            <span>Present{pinnedMezmurs.length > 1 ? ` (${pinnedMezmurs.length})` : ''}</span>
          </button>

          <button
            type="button"
            className="btn btn--sm"
            onClick={handleCopyShareLink}
            title="Copy shareable link for this ordered queue"
          >
            {copied ? (
              <>
                <Check size={15} aria-hidden="true" />
                <span>Copied!</span>
              </>
            ) : (
              <>
                <Share2 size={15} aria-hidden="true" />
                <span>Share</span>
              </>
            )}
          </button>

          <button
            type="button"
            className="btn btn--sm btn-danger"
            onClick={() => clearPinnedIds()}
            title="Clear all pinned mezmurs"
          >
            <Trash2 size={15} aria-hidden="true" />
            <span>Clear</span>
          </button>
        </div>
      </div>

      <ol className="queue-list">
        {pinnedMezmurs.map((mezmur, index) => {
          const seasonLabel = showEnglishLabels
            ? mezmur.liturgical_season
            : getGeezName(mezmur.liturgical_season);

          return (
            <li key={mezmur.id} className="queue-item">
              <span className="queue-item__order" aria-hidden="true">
                {index + 1}
              </span>

              <Link href={`/mezmur/${mezmur.id}`} className="queue-item__info">
                <span className="queue-item__title">{mezmur.title}</span>
                <span className="queue-item__meta">
                  {seasonLabel} • {mezmur.language}
                </span>
              </Link>

              <div className="queue-item__controls">
                <button
                  type="button"
                  className="icon-btn"
                  onClick={() => movePinnedId(mezmur.id, 'up')}
                  disabled={index === 0}
                  title="Move up"
                  aria-label={`Move ${mezmur.title} up`}
                >
                  <ChevronUp size={16} aria-hidden="true" />
                </button>
                <button
                  type="button"
                  className="icon-btn"
                  onClick={() => movePinnedId(mezmur.id, 'down')}
                  disabled={index === pinnedMezmurs.length - 1}
                  title="Move down"
                  aria-label={`Move ${mezmur.title} down`}
                >
                  <ChevronDown size={16} aria-hidden="true" />
                </button>
                <button
                  type="button"
                  className="icon-btn icon-btn--accent"
                  onClick={() => onPresent(index)}
                  title="Present starting from this mezmur"
                  aria-label={`Present starting from ${mezmur.title}`}
                >
                  <Play size={15} aria-hidden="true" />
                </button>
                <button
                  type="button"
                  className="icon-btn"
                  onClick={() => removePinnedId(mezmur.id)}
                  title="Remove from queue"
                  aria-label={`Remove ${mezmur.title} from queue`}
                >
                  <X size={16} aria-hidden="true" />
                </button>
              </div>
            </li>
          );
        })}
      </ol>
    </section>
  );
}
