ALTER TABLE "subscribers" ADD COLUMN IF NOT EXISTS "last_confirm_sent_at" timestamp with time zone;
