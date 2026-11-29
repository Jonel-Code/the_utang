CREATE TYPE "public"."peer_connection_status" AS ENUM('pending', 'accepted', 'declined', 'blocked');--> statement-breakpoint
CREATE TYPE "public"."peer_invite_status" AS ENUM('pending', 'accepted', 'revoked', 'expired');--> statement-breakpoint
CREATE TABLE "peer_connections" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"user_low_id" uuid NOT NULL,
	"user_high_id" uuid NOT NULL,
	"requested_by_id" uuid NOT NULL,
	"status" "peer_connection_status" DEFAULT 'pending' NOT NULL,
	"blocked_by_id" uuid,
	"nickname_by_low" varchar(80),
	"nickname_by_high" varchar(80),
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "peer_connections_canonical_order_check" CHECK ("peer_connections"."user_low_id" < "peer_connections"."user_high_id")
);
--> statement-breakpoint
CREATE TABLE "peer_invites" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"inviter_id" uuid NOT NULL,
	"token_hash" varchar(64) NOT NULL,
	"invitee_email" varchar(255),
	"invitee_label" varchar(120),
	"status" "peer_invite_status" DEFAULT 'pending' NOT NULL,
	"accepted_by_user_id" uuid,
	"expires_at" timestamp with time zone NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "peer_invites_token_hash_unique" UNIQUE("token_hash")
);
--> statement-breakpoint
ALTER TABLE "peer_connections" ADD CONSTRAINT "peer_connections_user_low_id_users_id_fk" FOREIGN KEY ("user_low_id") REFERENCES "public"."users"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "peer_connections" ADD CONSTRAINT "peer_connections_user_high_id_users_id_fk" FOREIGN KEY ("user_high_id") REFERENCES "public"."users"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "peer_connections" ADD CONSTRAINT "peer_connections_requested_by_id_users_id_fk" FOREIGN KEY ("requested_by_id") REFERENCES "public"."users"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "peer_connections" ADD CONSTRAINT "peer_connections_blocked_by_id_users_id_fk" FOREIGN KEY ("blocked_by_id") REFERENCES "public"."users"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "peer_invites" ADD CONSTRAINT "peer_invites_inviter_id_users_id_fk" FOREIGN KEY ("inviter_id") REFERENCES "public"."users"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "peer_invites" ADD CONSTRAINT "peer_invites_accepted_by_user_id_users_id_fk" FOREIGN KEY ("accepted_by_user_id") REFERENCES "public"."users"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
CREATE UNIQUE INDEX "peer_connections_pair_unique_idx" ON "peer_connections" USING btree ("user_low_id","user_high_id");--> statement-breakpoint
CREATE INDEX "peer_connections_user_low_idx" ON "peer_connections" USING btree ("user_low_id");--> statement-breakpoint
CREATE INDEX "peer_connections_user_high_idx" ON "peer_connections" USING btree ("user_high_id");--> statement-breakpoint
CREATE INDEX "peer_connections_status_idx" ON "peer_connections" USING btree ("status");--> statement-breakpoint
CREATE INDEX "peer_invites_inviter_idx" ON "peer_invites" USING btree ("inviter_id");--> statement-breakpoint
CREATE INDEX "peer_invites_status_idx" ON "peer_invites" USING btree ("status");--> statement-breakpoint
CREATE INDEX "peer_invites_expires_idx" ON "peer_invites" USING btree ("expires_at");