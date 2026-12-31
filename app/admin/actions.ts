'use server';

import { revalidatePath } from 'next/cache';
import { createClient } from '@/utils/supabase/server';
import { Language, LiturgicalSeason, ReviewStatus, Stanza } from '@/types/database';
import { parseOptionalMediaUrl } from '@/utils/media';

const ensureStaff = async () => {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();

  if (!user) {
    throw new Error('Unauthorized');
  }

  const { data: roleRow } = await supabase
    .from('user_roles')
    .select('role')
    .eq('user_id', user.id)
    .maybeSingle();

  if (!roleRow?.role || !['admin', 'moderator'].includes(roleRow.role)) {
    throw new Error('Unauthorized');
  }

  return { supabase, role: roleRow.role as 'admin' | 'moderator' };
};

export async function updateMezmurStatus(id: string, status: ReviewStatus) {
  const { supabase } = await ensureStaff();

  // Status-only changes intentionally don't bump updated_at so the admin
  // list stays sorted by last *content* edit, not review activity.
  const { error } = await supabase.from('mezmurs').update({ status }).eq('id', id);

  if (error) {
    throw new Error(error.message);
  }

  revalidatePath('/');
  revalidatePath('/admin');
}

export async function deleteMezmur(id: string) {
  const { supabase, role } = await ensureStaff();

  if (role !== 'admin') {
    throw new Error('Only admins can delete mezmurs.');
  }

  const { error } = await supabase.from('mezmurs').delete().eq('id', id);

  if (error) {
    throw new Error(error.message);
  }

  revalidatePath('/');
  revalidatePath('/admin');
}

export interface UpdateMezmurInput {
  title: string;
  language: Language;
  liturgical_season: LiturgicalSeason;
  lyrics: Stanza[];
  audio_url?: string | null;
}

export async function updateMezmur(id: string, input: UpdateMezmurInput) {
  const { supabase } = await ensureStaff();
  const normalizedAudioUrl = parseOptionalMediaUrl(input.audio_url);

  const { data: existing, error: fetchError } = await supabase
    .from('mezmurs')
    .select('*')
    .eq('id', id)
    .maybeSingle();

  if (fetchError) {
    throw new Error(fetchError.message);
  }

  const hasAudioColumn = !existing || 'audio_url' in existing;
  const existingAudioUrl =
    existing && typeof existing.audio_url === 'string' ? existing.audio_url : null;

  const contentChanged =
    !existing ||
    existing.title !== input.title ||
    existing.language !== input.language ||
    existing.liturgical_season !== input.liturgical_season ||
    JSON.stringify(existing.lyrics) !== JSON.stringify(input.lyrics) ||
    existingAudioUrl !== normalizedAudioUrl;

  const updatePayload: Record<string, unknown> = {
    title: input.title,
    language: input.language,
    liturgical_season: input.liturgical_season,
    lyrics: input.lyrics,
  };

  if (hasAudioColumn || normalizedAudioUrl !== null) {
    updatePayload.audio_url = normalizedAudioUrl;
  }

  if (contentChanged) {
    updatePayload.updated_at = new Date().toISOString();
  }

  const { error } = await supabase.from('mezmurs').update(updatePayload).eq('id', id);

  if (error) {
    throw new Error(error.message);
  }

  revalidatePath('/');
  revalidatePath('/admin');
  revalidatePath(`/mezmur/${id}`);
}
