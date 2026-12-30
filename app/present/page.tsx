import { Mezmur } from '@/types/database';
import { createClient } from '@/utils/supabase/server';
import { parseIdListParam } from '@/utils/presentation';
import PresentPageClient from './PresentPageClient';

export const revalidate = 60;

interface PresentPageProps {
  searchParams: Promise<{ ids?: string | string[]; start?: string | string[] }>;
}

export default async function PresentPage({ searchParams }: PresentPageProps) {
  const { ids, start } = await searchParams;
  const explicitIds = parseIdListParam(ids);
  const rawStart = Array.isArray(start) ? start[0] : start;
  const parsedStart = rawStart ? Number.parseInt(rawStart, 10) : 0;
  const initialIndex = Number.isFinite(parsedStart) && parsedStart >= 0 ? parsedStart : 0;

  if (!process.env.NEXT_PUBLIC_SUPABASE_URL || !process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY) {
    return (
      <main className="container">
        <h1 className="page-title">Presentation Mode</h1>
        <p className="page-subtitle">
          Configure Supabase environment variables to load approved mezmurs.
        </p>
      </main>
    );
  }

  const supabase = await createClient();
  const { data: mezmurs } = await supabase
    .from('mezmurs')
    .select('*')
    .eq('status', 'approved')
    .order('created_at', { ascending: false });

  const typedMezmurs = (mezmurs as Mezmur[]) || [];

  return (
    <PresentPageClient
      allMezmurs={typedMezmurs}
      explicitIds={explicitIds}
      initialIndex={initialIndex}
    />
  );
}
