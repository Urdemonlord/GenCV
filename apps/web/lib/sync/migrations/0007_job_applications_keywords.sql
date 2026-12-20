ALTER TABLE "subscribers" ADD COLUMN IF NOT EXISTS "keywords" text;
--> statement-breakpoint
ALTER TABLE "subscribers" ADD COLUMN IF NOT EXISTS "pending_keywords" text;
--> statement-breakpoint
CREATE TABLE IF NOT EXISTS "job_applications" (
	"user_id" text NOT NULL REFERENCES "user"("id") ON DELETE cascade,
	"job_url" text NOT NULL,
	"status" text,
	"status_updated_at" bigint NOT NULL,
	"saved" boolean DEFAULT false NOT NULL,
	"saved_updated_at" bigint NOT NULL,
	CONSTRAINT "job_applications_pkey" PRIMARY KEY("user_id","job_url"),
	CONSTRAINT "job_applications_status" CHECK ("job_applications"."status" is null or "job_applications"."status" in ('tersimpan', 'melamar', 'dipanggil', 'ditolak', 'diterima'))
);
