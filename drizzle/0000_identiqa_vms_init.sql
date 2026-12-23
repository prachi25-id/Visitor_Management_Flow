CREATE TABLE "appointments" (
	"id" serial PRIMARY KEY NOT NULL,
	"visitor_code" text,
	"visitor_id" integer,
	"visitor_name" text NOT NULL,
	"visitor_id_card" text NOT NULL,
	"visitor_phone" text NOT NULL,
	"visitor_email" text,
	"visitor_count" integer DEFAULT 1 NOT NULL,
	"visitor_type" text NOT NULL,
	"visitor_category" text NOT NULL,
	"company" text,
	"department" text,
	"visit_object" text NOT NULL,
	"visit_object_phone" text,
	"visit_purpose" text NOT NULL,
	"appointment_date" timestamp NOT NULL,
	"appointment_time" text NOT NULL,
	"expected_arrival_at" timestamp,
	"need_meal" boolean DEFAULT false NOT NULL,
	"status" text DEFAULT 'PENDING_APPROVAL' NOT NULL,
	"applicant_id" text NOT NULL,
	"applicant_name" text NOT NULL,
	"created_by" text DEFAULT 'visitor' NOT NULL,
	"dept_approver_id" text,
	"dept_approver_name" text,
	"dept_approval_time" timestamp,
	"dept_approval_notes" text,
	"approved_by_user_id" integer,
	"approved_by_role" text,
	"rejection_reason" text,
	"secret_office_approver_id" text,
	"secret_office_approver_name" text,
	"secret_office_approval_time" timestamp,
	"secret_office_approval_notes" text,
	"authorized_by" text,
	"authorized_time" timestamp,
	"phone_verified" boolean DEFAULT false NOT NULL,
	"phone_verified_at" timestamp,
	"visitor_photo" text,
	"id_proof_type" text,
	"status_lookup_token_hash" text,
	"vehicle_height" text,
	"vehicle_length" text,
	"loading_docs" text,
	"cargo_volume" text,
	"delivery_photo" text,
	"notes" text,
	"created_at" timestamp DEFAULT now() NOT NULL,
	"updated_at" timestamp DEFAULT now() NOT NULL,
	CONSTRAINT "appointments_visitor_code_unique" UNIQUE("visitor_code")
);
--> statement-breakpoint
CREATE TABLE "audit_logs" (
	"id" serial PRIMARY KEY NOT NULL,
	"actor_user_id" integer,
	"actor_username" text,
	"actor_role" text,
	"action" text NOT NULL,
	"entity_type" text NOT NULL,
	"entity_id" text,
	"details" json,
	"ip_address" text,
	"user_agent" text,
	"created_at" timestamp DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "blacklist" (
	"id" serial PRIMARY KEY NOT NULL,
	"name" text NOT NULL,
	"id_card" text NOT NULL,
	"phone" text,
	"reason" text NOT NULL,
	"blacklisted_by" text NOT NULL,
	"is_permanent" boolean DEFAULT false NOT NULL,
	"expiry_date" timestamp,
	"created_at" timestamp DEFAULT now() NOT NULL,
	"updated_at" timestamp DEFAULT now() NOT NULL,
	CONSTRAINT "blacklist_id_card_unique" UNIQUE("id_card")
);
--> statement-breakpoint
CREATE TABLE "host_contacts" (
	"id" serial PRIMARY KEY NOT NULL,
	"name" text NOT NULL,
	"department" text NOT NULL,
	"phone" text,
	"email" text,
	"position" text,
	"created_by" text NOT NULL,
	"created_at" timestamp DEFAULT now() NOT NULL,
	"updated_at" timestamp DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "long_term_vehicles" (
	"id" serial PRIMARY KEY NOT NULL,
	"long_term_code" text,
	"entry_type" text DEFAULT 'vehicle' NOT NULL,
	"license_plate" text,
	"vehicle_model" text,
	"driver_name" text,
	"driver_phone" text,
	"company" text,
	"valid_from" timestamp NOT NULL,
	"valid_to" timestamp NOT NULL,
	"status" text DEFAULT 'active' NOT NULL,
	"allowed_areas" text,
	"notes" text,
	"created_by" text,
	"visitor_type" text,
	"person_name" text,
	"person_id_card" text,
	"person_phone" text,
	"is_on_site" boolean DEFAULT false NOT NULL,
	"last_visit_record_id" integer,
	"created_at" timestamp DEFAULT now() NOT NULL,
	"updated_at" timestamp DEFAULT now() NOT NULL,
	CONSTRAINT "long_term_vehicles_long_term_code_unique" UNIQUE("long_term_code")
);
--> statement-breakpoint
CREATE TABLE "otp_verifications" (
	"id" serial PRIMARY KEY NOT NULL,
	"phone_e164" text NOT NULL,
	"provider" text DEFAULT 'twilio' NOT NULL,
	"verification_sid" text,
	"status" text DEFAULT 'pending' NOT NULL,
	"send_attempts" integer DEFAULT 1 NOT NULL,
	"verify_attempts" integer DEFAULT 0 NOT NULL,
	"last_sent_at" timestamp DEFAULT now() NOT NULL,
	"verified_at" timestamp,
	"consumed_at" timestamp,
	"verification_token_hash" text,
	"expires_at" timestamp NOT NULL,
	"ip_address" text,
	"created_at" timestamp DEFAULT now() NOT NULL,
	"updated_at" timestamp DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "password_history" (
	"id" serial PRIMARY KEY NOT NULL,
	"user_id" integer NOT NULL,
	"changed_at" timestamp DEFAULT now() NOT NULL,
	"changed_by" text NOT NULL,
	"change_type" text NOT NULL,
	"ip_address" text,
	"user_agent" text,
	"created_at" timestamp DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "password_policy" (
	"id" serial PRIMARY KEY NOT NULL,
	"name" text DEFAULT 'default' NOT NULL,
	"min_length" integer DEFAULT 8 NOT NULL,
	"require_uppercase" boolean DEFAULT true NOT NULL,
	"require_lowercase" boolean DEFAULT true NOT NULL,
	"require_number" boolean DEFAULT true NOT NULL,
	"require_special_char" boolean DEFAULT true NOT NULL,
	"special_chars" text DEFAULT '!@#$%^&*()_+-=[]{}|;:,.<>?',
	"max_password_age" integer DEFAULT 90,
	"password_expiry_warning_days" integer DEFAULT 7,
	"password_history_count" integer DEFAULT 5,
	"default_password" text DEFAULT '123456',
	"force_change_on_first_login" boolean DEFAULT true NOT NULL,
	"max_login_attempts" integer DEFAULT 5,
	"lockout_duration" integer DEFAULT 30,
	"is_active" boolean DEFAULT true NOT NULL,
	"created_at" timestamp DEFAULT now() NOT NULL,
	"updated_at" timestamp DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "qr_passes" (
	"id" serial PRIMARY KEY NOT NULL,
	"pass_code" text NOT NULL,
	"appointment_id" integer NOT NULL,
	"visitor_id" integer,
	"token_hash" text NOT NULL,
	"encrypted_token" text NOT NULL,
	"status" text DEFAULT 'ACTIVE' NOT NULL,
	"issued_by_user_id" integer,
	"issued_by_name" text,
	"issued_at" timestamp DEFAULT now() NOT NULL,
	"valid_from" timestamp DEFAULT now() NOT NULL,
	"expires_at" timestamp NOT NULL,
	"used_at" timestamp,
	"used_by_guard_id" integer,
	"visit_record_id" integer,
	"revoked_reason" text,
	"created_at" timestamp DEFAULT now() NOT NULL,
	"updated_at" timestamp DEFAULT now() NOT NULL,
	CONSTRAINT "qr_passes_pass_code_unique" UNIQUE("pass_code"),
	CONSTRAINT "qr_passes_token_hash_unique" UNIQUE("token_hash")
);
--> statement-breakpoint
CREATE TABLE "receipts" (
	"id" serial PRIMARY KEY NOT NULL,
	"visit_record_id" integer NOT NULL,
	"receipt_type" text NOT NULL,
	"receipt_number" text NOT NULL,
	"visitor_name" text NOT NULL,
	"visitor_id_card" text NOT NULL,
	"visit_object" text NOT NULL,
	"signatory_id" text NOT NULL,
	"signatory_name" text NOT NULL,
	"sign_time" timestamp,
	"signatory_department" text,
	"notes" text,
	"status" text DEFAULT 'pending' NOT NULL,
	"created_at" timestamp DEFAULT now() NOT NULL,
	"updated_at" timestamp DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "safety_equipment" (
	"id" serial PRIMARY KEY NOT NULL,
	"visit_record_id" integer NOT NULL,
	"equipment_type" text NOT NULL,
	"equipment_name" text NOT NULL,
	"serial_number" text,
	"issue_time" timestamp NOT NULL,
	"return_time" timestamp,
	"status" text DEFAULT 'issued' NOT NULL,
	"notes" text,
	"created_at" timestamp DEFAULT now() NOT NULL,
	"updated_at" timestamp DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "system_settings" (
	"id" serial PRIMARY KEY NOT NULL,
	"key" text NOT NULL,
	"value" text NOT NULL,
	"description" text,
	"created_at" timestamp DEFAULT now() NOT NULL,
	"updated_at" timestamp DEFAULT now() NOT NULL,
	CONSTRAINT "system_settings_key_unique" UNIQUE("key")
);
--> statement-breakpoint
CREATE TABLE "users" (
	"id" serial PRIMARY KEY NOT NULL,
	"username" text NOT NULL,
	"password" text NOT NULL,
	"name" text NOT NULL,
	"email" text,
	"role" text NOT NULL,
	"status" text DEFAULT 'active' NOT NULL,
	"employee_id" text,
	"department" text,
	"phone" text,
	"must_change_password" boolean DEFAULT true NOT NULL,
	"password_changed_at" timestamp,
	"password_expires_at" timestamp,
	"last_password_change_by" text,
	"created_at" timestamp DEFAULT now() NOT NULL,
	"updated_at" timestamp DEFAULT now() NOT NULL,
	CONSTRAINT "users_username_unique" UNIQUE("username")
);
--> statement-breakpoint
CREATE TABLE "vehicles" (
	"id" serial PRIMARY KEY NOT NULL,
	"appointment_id" integer NOT NULL,
	"license_plate" text NOT NULL,
	"vehicle_model" text,
	"vehicle_type" text NOT NULL,
	"vehicle_pass_color" text NOT NULL,
	"pass_number" text NOT NULL,
	"follower_name" text,
	"follower_phone" text,
	"status" text DEFAULT 'pending' NOT NULL,
	"entry_time" timestamp,
	"exit_time" timestamp,
	"is_checked" boolean DEFAULT false NOT NULL,
	"check_notes" text,
	"created_at" timestamp DEFAULT now() NOT NULL,
	"updated_at" timestamp DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "visit_records" (
	"id" serial PRIMARY KEY NOT NULL,
	"visitor_id" integer NOT NULL,
	"visitor_name" text NOT NULL,
	"visitor_id_card" text NOT NULL,
	"visitor_phone" text NOT NULL,
	"appointment_id" integer,
	"long_term_vehicle_id" integer,
	"qr_pass_id" integer,
	"visitor_type" text NOT NULL,
	"visitor_category" text NOT NULL,
	"visit_object" text NOT NULL,
	"visit_purpose" text NOT NULL,
	"pass_number" text NOT NULL,
	"pass_color" text NOT NULL,
	"check_in_time" timestamp NOT NULL,
	"check_out_time" timestamp,
	"checked_in_by_user_id" integer,
	"checked_in_by_name" text,
	"checked_out_by_user_id" integer,
	"checked_out_by_name" text,
	"visit_status" text DEFAULT 'visiting' NOT NULL,
	"risk_level" text DEFAULT 'green' NOT NULL,
	"notes" text,
	"created_at" timestamp DEFAULT now() NOT NULL,
	"updated_at" timestamp DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "visitor_code_sequences" (
	"date" date PRIMARY KEY NOT NULL,
	"last_seq" integer DEFAULT 0 NOT NULL
);
--> statement-breakpoint
CREATE TABLE "visitors" (
	"id" serial PRIMARY KEY NOT NULL,
	"name" text NOT NULL,
	"id_card" text,
	"phone" text NOT NULL,
	"email" text,
	"company" text,
	"department" text,
	"visit_purpose" text NOT NULL,
	"visit_object" text NOT NULL,
	"visit_object_phone" text,
	"visit_date" timestamp NOT NULL,
	"status" text DEFAULT 'PENDING_APPROVAL' NOT NULL,
	"is_blacklisted" boolean DEFAULT false NOT NULL,
	"phone_verified" boolean DEFAULT false NOT NULL,
	"photo_data" text,
	"notes" text,
	"visitor_type" text,
	"visitor_category" text,
	"total_visitors" integer DEFAULT 1 NOT NULL,
	"vehicle_info" json,
	"entourage_info" json,
	"created_at" timestamp DEFAULT now() NOT NULL,
	"updated_at" timestamp DEFAULT now() NOT NULL
);
--> statement-breakpoint
ALTER TABLE "password_history" ADD CONSTRAINT "password_history_user_id_users_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."users"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "qr_passes" ADD CONSTRAINT "qr_passes_appointment_id_appointments_id_fk" FOREIGN KEY ("appointment_id") REFERENCES "public"."appointments"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "appointments_status_idx" ON "appointments" USING btree ("status");--> statement-breakpoint
CREATE INDEX "appointments_phone_idx" ON "appointments" USING btree ("visitor_phone");--> statement-breakpoint
CREATE INDEX "appointments_date_idx" ON "appointments" USING btree ("appointment_date");--> statement-breakpoint
CREATE INDEX "audit_logs_action_idx" ON "audit_logs" USING btree ("action");--> statement-breakpoint
CREATE INDEX "audit_logs_created_idx" ON "audit_logs" USING btree ("created_at");--> statement-breakpoint
CREATE INDEX "otp_phone_idx" ON "otp_verifications" USING btree ("phone_e164");--> statement-breakpoint
CREATE INDEX "otp_status_idx" ON "otp_verifications" USING btree ("status");--> statement-breakpoint
CREATE INDEX "otp_token_hash_idx" ON "otp_verifications" USING btree ("verification_token_hash");--> statement-breakpoint
CREATE INDEX "qr_passes_appointment_idx" ON "qr_passes" USING btree ("appointment_id");--> statement-breakpoint
CREATE INDEX "qr_passes_status_idx" ON "qr_passes" USING btree ("status");--> statement-breakpoint
CREATE INDEX "users_role_idx" ON "users" USING btree ("role");--> statement-breakpoint
CREATE INDEX "users_status_idx" ON "users" USING btree ("status");--> statement-breakpoint
CREATE INDEX "visit_records_appointment_idx" ON "visit_records" USING btree ("appointment_id");--> statement-breakpoint
CREATE INDEX "visit_records_status_idx" ON "visit_records" USING btree ("visit_status");--> statement-breakpoint
CREATE INDEX "visitors_phone_idx" ON "visitors" USING btree ("phone");--> statement-breakpoint
CREATE INDEX "visitors_status_idx" ON "visitors" USING btree ("status");