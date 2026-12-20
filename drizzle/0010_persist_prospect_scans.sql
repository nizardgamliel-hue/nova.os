CREATE TABLE "prospect_scans" (
  "id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
  "organization_id" uuid NOT NULL REFERENCES "organizations"("id") ON DELETE CASCADE,
  "user_id" text NOT NULL REFERENCES "user"("id") ON DELETE RESTRICT,
  "location" text DEFAULT '' NOT NULL,
  "activity_code" text DEFAULT '' NOT NULL,
  "requested_limit" integer NOT NULL,
  "total_available" integer DEFAULT 0 NOT NULL,
  "result_count" integer DEFAULT 0 NOT NULL,
  "website_checks" text DEFAULT 'not_configured' NOT NULL,
  "results" jsonb DEFAULT '[]'::jsonb NOT NULL,
  "created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE INDEX "prospect_scans_org_created_idx" ON "prospect_scans" USING btree ("organization_id","created_at");
--> statement-breakpoint
CREATE INDEX "prospect_scans_user_idx" ON "prospect_scans" USING btree ("user_id");
