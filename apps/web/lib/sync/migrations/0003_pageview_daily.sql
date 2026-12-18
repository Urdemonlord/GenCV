CREATE TABLE IF NOT EXISTS "pageview_daily" (
	"day" date NOT NULL,
	"path_group" text NOT NULL,
	"views" integer DEFAULT 0 NOT NULL,
	CONSTRAINT "pageview_daily_day_path_group_pk" PRIMARY KEY("day","path_group")
);
