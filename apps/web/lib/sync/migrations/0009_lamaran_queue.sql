CREATE TABLE IF NOT EXISTS "lamaran_queue" (
	"job_url" text PRIMARY KEY NOT NULL,
	"company" text NOT NULL,
	"title" text NOT NULL,
	"location" text DEFAULT '' NOT NULL,
	"ats" text DEFAULT '' NOT NULL,
	"score" integer DEFAULT 0 NOT NULL,
	"reasons" jsonb DEFAULT '[]'::jsonb NOT NULL,
	"domicile_note" text DEFAULT '' NOT NULL,
	"status" text DEFAULT 'antre' NOT NULL,
	"created_at" bigint NOT NULL,
	"updated_at" bigint NOT NULL,
	CONSTRAINT "lamaran_queue_status" CHECK ("status" in ('antre', 'siap', 'terkirim', 'dibalas', 'interview', 'ditolak', 'dilewati'))
);
