'use client';

import { useMemo } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { Mezmur } from '@/types/database';
import { usePinnedQueue } from '@/utils/pinnedQueue';
import { resolveOrderedMezmurs } from '@/utils/presentation';
import PresentationMode from '@/components/PresentationMode';

interface PresentPageClientProps {
  allMezmurs: Mezmur[];
  explicitIds: string[];
  initialIndex: number;
}

export default function PresentPageClient({
  allMezmurs,
  explicitIds,
  initialIndex,
}: PresentPageClientProps) {
  const router = useRouter();
  const pinnedIds = usePinnedQueue();

  const targetIds = explicitIds.length > 0 ? explicitIds : pinnedIds;
  const orderedMezmurs = useMemo(
    () => resolveOrderedMezmurs(allMezmurs, targetIds),
    [allMezmurs, targetIds],
  );

  if (orderedMezmurs.length === 0) {
    return (
      <main className="container">
        <h1 className="page-title">Presentation Mode</h1>
        <p className="page-subtitle">
          No mezmurs are in your service queue yet. Pin one or more mezmurs from the library to
          present them in order.
        </p>
        <div style={{ marginTop: 20 }}>
          <Link href="/" className="btn btn-primary">
            Browse Mezmur Library
          </Link>
        </div>
      </main>
    );
  }

  return (
    <PresentationMode
      mezmurs={orderedMezmurs}
      initialMezmurIndex={initialIndex}
      onClose={() => router.push('/')}
    />
  );
}
