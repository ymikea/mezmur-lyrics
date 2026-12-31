-- Add optional audio/video reference link to mezmurs
ALTER TABLE public.mezmurs
ADD COLUMN IF NOT EXISTS audio_url TEXT;
