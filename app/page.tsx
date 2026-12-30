import { LITURGICAL_SEASONS, LiturgicalSeason, Mezmur } from '@/types/database';
import { createClient } from '@/utils/supabase/server';
import { parseIdListParam } from '@/utils/presentation';
import PublicLibraryBrowser from '@/components/PublicLibraryBrowser';

export const revalidate = 60;

interface PublicLibraryPageProps {
  searchParams: Promise<{
    reason?: string;
    season?: string | string[];
    queue?: string | string[];
  }>;
}

export default async function PublicLibraryPage({ searchParams }: PublicLibraryPageProps) {
  const { reason, season, queue } = await searchParams;
  const validSeason =
    typeof season === 'string' && LITURGICAL_SEASONS.includes(season as LiturgicalSeason)
      ? (season as LiturgicalSeason)
      : null;
  const defaultSeason: LiturgicalSeason =
    validSeason ?? 'General';

  if (!process.env.NEXT_PUBLIC_SUPABASE_URL || !process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY) {
    return (
      <main className="container">
        <h1 className="page-title">Mezmur Library</h1>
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
  const availableIds = new Set(typedMezmurs.map((mezmur) => mezmur.id));
  const sharedQueueIds = parseIdListParam(queue).filter((id) => availableIds.has(id));

  return (
    <main className="container">
      <h1 className="page-title">Mezmur Library</h1>
      <p className="page-subtitle">
        Browse approved hymns, pin mezmurs for your service order, or present lyrics full-screen.
      </p>

      {reason === 'unauthorized' && (
        <p className="banner banner--error">
          You do not have permission to access that page.
        </p>
      )}

      <PublicLibraryBrowser
        mezmurs={typedMezmurs}
        defaultSeason={defaultSeason}
        sharedQueueIds={sharedQueueIds}
      />
    </main>
  );
}
