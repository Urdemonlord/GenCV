ALTER TABLE "subscribers" ADD COLUMN IF NOT EXISTS "confirm_token_expires_at" timestamp with time zone;
