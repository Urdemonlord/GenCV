ALTER TABLE "subscribers" ADD COLUMN IF NOT EXISTS "frequency" text DEFAULT 'weekly' NOT NULL;--> statement-breakpoint
ALTER TABLE "subscribers" ADD COLUMN IF NOT EXISTS "pending_frequency" text;--> statement-breakpoint
ALTER TABLE "subscribers" ADD COLUMN IF NOT EXISTS "city" text;--> statement-breakpoint
ALTER TABLE "subscribers" ADD COLUMN IF NOT EXISTS "pending_city" text;--> statement-breakpoint
DO $$ BEGIN
	ALTER TABLE "subscribers" ADD CONSTRAINT "subscribers_frequency" CHECK ("frequency" in ('weekly', 'daily'));
EXCEPTION WHEN duplicate_object THEN NULL;
END $$;--> statement-breakpoint
DO $$ BEGIN
	ALTER TABLE "subscribers" ADD CONSTRAINT "subscribers_pending_frequency" CHECK ("pending_frequency" is null or "pending_frequency" in ('weekly', 'daily'));
EXCEPTION WHEN duplicate_object THEN NULL;
END $$;
