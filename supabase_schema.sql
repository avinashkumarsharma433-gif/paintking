-- PaintKing Operations OS (PK-OS) Supabase PostgreSQL Schema & Strict Auth RLS

-- =====================================================================
-- 0. PORTAL USERS & ROLE / MODULE / PLANT ACCESS CONTROL
-- =====================================================================
CREATE TABLE IF NOT EXISTS public.pk_portal_users (
  id UUID PRIMARY KEY REFERENCES auth.users(id) ON DELETE CASCADE,
  email TEXT UNIQUE NOT NULL,
  full_name TEXT NOT NULL,
  role TEXT NOT NULL DEFAULT 'OPERATOR',
  role_title TEXT NOT NULL DEFAULT 'Plant Staff',
  plant TEXT NOT NULL DEFAULT 'Haridwar', -- 'Haridwar' | 'Vasai' | 'Vapi' | 'Mumbai' | 'ALL'
  allowed_modules JSONB NOT NULL DEFAULT '[]'::jsonb,
  is_active BOOLEAN NOT NULL DEFAULT TRUE,
  avatar_url TEXT,
  created_by TEXT,
  created_at TIMESTAMP WITH TIME ZONE DEFAULT NOW(),
  updated_at TIMESTAMP WITH TIME ZONE DEFAULT NOW()
);

ALTER TABLE public.pk_portal_users ENABLE ROW LEVEL SECURITY;

-- Explicit PostgreSQL Grants (Ensures API roles have access under RLS)
GRANT USAGE ON SCHEMA public TO anon, authenticated, service_role;
GRANT ALL ON ALL TABLES IN SCHEMA public TO anon, authenticated, service_role;
GRANT ALL ON ALL SEQUENCES IN SCHEMA public TO anon, authenticated, service_role;
GRANT ALL ON ALL ROUTINES IN SCHEMA public TO anon, authenticated, service_role;

ALTER DEFAULT PRIVILEGES IN SCHEMA public GRANT ALL ON TABLES TO anon, authenticated, service_role;
ALTER DEFAULT PRIVILEGES IN SCHEMA public GRANT ALL ON SEQUENCES TO anon, authenticated, service_role;
ALTER DEFAULT PRIVILEGES IN SCHEMA public GRANT ALL ON ROUTINES TO anon, authenticated, service_role;

-- Security helper functions (SECURITY DEFINER avoids recursive RLS evaluation)
CREATE OR REPLACE FUNCTION public.is_active_portal_user()
RETURNS BOOLEAN
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT EXISTS (
    SELECT 1
    FROM public.pk_portal_users
    WHERE id = auth.uid()
      AND is_active = TRUE
  );
$$;

CREATE OR REPLACE FUNCTION public.is_super_admin()
RETURNS BOOLEAN
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT EXISTS (
    SELECT 1
    FROM public.pk_portal_users
    WHERE id = auth.uid()
      AND role = 'SUPER_ADMIN'
      AND is_active = TRUE
  );
$$;

CREATE OR REPLACE FUNCTION public.is_hr_or_plant_admin()
RETURNS BOOLEAN
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT EXISTS (
    SELECT 1
    FROM public.pk_portal_users
    WHERE id = auth.uid()
      AND role IN ('SUPER_ADMIN', 'DIRECTOR', 'PLANT_HEAD', 'HR')
      AND is_active = TRUE
  );
$$;

CREATE OR REPLACE FUNCTION public.is_hr_or_super_admin()
RETURNS BOOLEAN
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT EXISTS (
    SELECT 1
    FROM public.pk_portal_users
    WHERE id = auth.uid()
      AND role IN ('SUPER_ADMIN', 'HR')
      AND is_active = TRUE
  );
$$;

-- RLS Policies for pk_portal_users
DROP POLICY IF EXISTS "Users can read own profile or super admin reads all" ON public.pk_portal_users;
CREATE POLICY "Users can read own profile or super admin reads all" ON public.pk_portal_users
  FOR SELECT
  TO authenticated
  USING (auth.uid() = id OR public.is_hr_or_plant_admin());

DROP POLICY IF EXISTS "Only super admin can insert portal users" ON public.pk_portal_users;
CREATE POLICY "Only super admin can insert portal users" ON public.pk_portal_users
  FOR INSERT
  TO authenticated
  WITH CHECK (public.is_super_admin());

DROP POLICY IF EXISTS "Only super admin can update portal users" ON public.pk_portal_users;
CREATE POLICY "Only super admin can update portal users" ON public.pk_portal_users
  FOR UPDATE
  TO authenticated
  USING (public.is_super_admin())
  WITH CHECK (public.is_super_admin());

DROP POLICY IF EXISTS "Only super admin can delete portal users" ON public.pk_portal_users;
CREATE POLICY "Only super admin can delete portal users" ON public.pk_portal_users
  FOR DELETE
  TO authenticated
  USING (public.is_super_admin());

-- =====================================================================
-- 1. Key-Value Document Store (For offline-first state sync & fast recovery)
-- =====================================================================
CREATE TABLE IF NOT EXISTS public.pk_portal_state (
  key TEXT PRIMARY KEY,
  data JSONB NOT NULL,
  updated_at TIMESTAMP WITH TIME ZONE DEFAULT NOW(),
  updated_by TEXT
);

ALTER TABLE public.pk_portal_state ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "Allow all access to pk_portal_state" ON public.pk_portal_state;
DROP POLICY IF EXISTS "Authenticated active users access pk_portal_state" ON public.pk_portal_state;
CREATE POLICY "Authenticated active users access pk_portal_state" ON public.pk_portal_state
  FOR ALL
  TO authenticated
  USING (public.is_active_portal_user())
  WITH CHECK (public.is_active_portal_user());

-- =====================================================================
-- 2. Job Cards Table (Relational index for production tracking)
-- =====================================================================
CREATE TABLE IF NOT EXISTS public.pk_job_cards (
  id TEXT PRIMARY KEY,
  work_order_no TEXT NOT NULL,
  customer TEXT NOT NULL,
  part_code TEXT NOT NULL,
  part_name TEXT,
  target_qty INTEGER NOT NULL DEFAULT 0,
  stage_1_pass INTEGER DEFAULT 0,
  stage_1_rework INTEGER DEFAULT 0,
  stage_1_scrap INTEGER DEFAULT 0,
  stage_2_pass INTEGER DEFAULT 0,
  stage_2_rework INTEGER DEFAULT 0,
  stage_2_scrap INTEGER DEFAULT 0,
  stage_3_pass INTEGER DEFAULT 0,
  stage_3_rework INTEGER DEFAULT 0,
  stage_3_scrap INTEGER DEFAULT 0,
  final_good_qty INTEGER DEFAULT 0,
  status TEXT NOT NULL DEFAULT 'In Production',
  oqc_status TEXT DEFAULT 'Pending OQC',
  plant TEXT NOT NULL DEFAULT 'Vapi Unit #1',
  raw_payload JSONB,
  created_at TIMESTAMP WITH TIME ZONE DEFAULT NOW(),
  updated_at TIMESTAMP WITH TIME ZONE DEFAULT NOW()
);

ALTER TABLE public.pk_job_cards ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS "Allow all access to pk_job_cards" ON public.pk_job_cards;
DROP POLICY IF EXISTS "Authenticated active users access pk_job_cards" ON public.pk_job_cards;
CREATE POLICY "Authenticated active users access pk_job_cards" ON public.pk_job_cards
  FOR ALL
  TO authenticated
  USING (public.is_active_portal_user())
  WITH CHECK (public.is_active_portal_user());

-- =====================================================================
-- 3. Quality Inspections (IQC, PIR, FPA, IPQC, OQC, PDI)
-- =====================================================================
CREATE TABLE IF NOT EXISTS public.pk_quality_records (
  id TEXT PRIMARY KEY,
  gate_type TEXT NOT NULL,
  ref_number TEXT,
  lot_number TEXT,
  part_code TEXT,
  customer TEXT,
  result TEXT NOT NULL DEFAULT 'Pass',
  inspected_by TEXT,
  delta_e NUMERIC(5,2),
  plant TEXT NOT NULL DEFAULT 'Vapi Unit #1',
  details JSONB,
  created_at TIMESTAMP WITH TIME ZONE DEFAULT NOW()
);

ALTER TABLE public.pk_quality_records ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS "Allow all access to pk_quality_records" ON public.pk_quality_records;
DROP POLICY IF EXISTS "Authenticated active users access pk_quality_records" ON public.pk_quality_records;
CREATE POLICY "Authenticated active users access pk_quality_records" ON public.pk_quality_records
  FOR ALL
  TO authenticated
  USING (public.is_active_portal_user())
  WITH CHECK (public.is_active_portal_user());

-- =====================================================================
-- 4. Stores Inventory & GRN
-- =====================================================================
CREATE TABLE IF NOT EXISTS public.pk_stores_records (
  id TEXT PRIMARY KEY,
  grn_no TEXT,
  supplier TEXT,
  item_code TEXT,
  item_name TEXT,
  quantity NUMERIC(10,2) DEFAULT 0,
  unit TEXT DEFAULT 'Nos',
  batch_no TEXT,
  status TEXT DEFAULT 'Verified',
  plant TEXT NOT NULL DEFAULT 'Vapi Unit #1',
  details JSONB,
  created_at TIMESTAMP WITH TIME ZONE DEFAULT NOW()
);

ALTER TABLE public.pk_stores_records ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS "Allow all access to pk_stores_records" ON public.pk_stores_records;
DROP POLICY IF EXISTS "Authenticated active users access pk_stores_records" ON public.pk_stores_records;
CREATE POLICY "Authenticated active users access pk_stores_records" ON public.pk_stores_records
  FOR ALL
  TO authenticated
  USING (public.is_active_portal_user())
  WITH CHECK (public.is_active_portal_user());

-- =====================================================================
-- 5. HR Employees & Biometric Face Descriptors (Full Profile + Payroll)
-- =====================================================================
CREATE TABLE IF NOT EXISTS public.pk_employees (
  id TEXT PRIMARY KEY,
  name TEXT NOT NULL,
  role TEXT NOT NULL DEFAULT 'Production Operator',
  designation TEXT NOT NULL DEFAULT 'Production Operator',
  department TEXT NOT NULL,
  shift TEXT NOT NULL DEFAULT 'General (09:00 - 18:00)',
  phone TEXT NOT NULL DEFAULT '',
  email TEXT NOT NULL DEFAULT '',
  join_date TEXT NOT NULL DEFAULT '',
  plant TEXT NOT NULL DEFAULT 'Haridwar',
  avatar_url TEXT,
  face_enrolled BOOLEAN NOT NULL DEFAULT FALSE,
  face_descriptors JSONB,
  embedding_dimensions INTEGER DEFAULT 128,
  wears_glasses BOOLEAN NOT NULL DEFAULT FALSE,
  status TEXT NOT NULL DEFAULT 'ACTIVE',
  daily_rate NUMERIC(10,2) DEFAULT 750,
  monthly_salary NUMERIC(12,2),
  is_ot_eligible BOOLEAN NOT NULL DEFAULT TRUE,
  ot_hourly_rate NUMERIC(10,2),
  portal_user_id UUID REFERENCES public.pk_portal_users(id) ON DELETE SET NULL,
  is_active BOOLEAN DEFAULT TRUE,
  created_at TIMESTAMP WITH TIME ZONE DEFAULT NOW(),
  updated_at TIMESTAMP WITH TIME ZONE DEFAULT NOW()
);

-- Idempotent upgrades if pk_employees already existed with minimal columns
ALTER TABLE public.pk_employees ADD COLUMN IF NOT EXISTS designation TEXT NOT NULL DEFAULT 'Production Operator';
ALTER TABLE public.pk_employees ADD COLUMN IF NOT EXISTS shift TEXT NOT NULL DEFAULT 'General (09:00 - 18:00)';
ALTER TABLE public.pk_employees ADD COLUMN IF NOT EXISTS phone TEXT NOT NULL DEFAULT '';
ALTER TABLE public.pk_employees ADD COLUMN IF NOT EXISTS email TEXT NOT NULL DEFAULT '';
ALTER TABLE public.pk_employees ADD COLUMN IF NOT EXISTS join_date TEXT NOT NULL DEFAULT '';
ALTER TABLE public.pk_employees ADD COLUMN IF NOT EXISTS avatar_url TEXT;
ALTER TABLE public.pk_employees ADD COLUMN IF NOT EXISTS face_enrolled BOOLEAN NOT NULL DEFAULT FALSE;
ALTER TABLE public.pk_employees ADD COLUMN IF NOT EXISTS embedding_dimensions INTEGER DEFAULT 128;
ALTER TABLE public.pk_employees ADD COLUMN IF NOT EXISTS wears_glasses BOOLEAN NOT NULL DEFAULT FALSE;
ALTER TABLE public.pk_employees ADD COLUMN IF NOT EXISTS status TEXT NOT NULL DEFAULT 'ACTIVE';
ALTER TABLE public.pk_employees ADD COLUMN IF NOT EXISTS daily_rate NUMERIC(10,2) DEFAULT 750;
ALTER TABLE public.pk_employees ADD COLUMN IF NOT EXISTS monthly_salary NUMERIC(12,2);
ALTER TABLE public.pk_employees ADD COLUMN IF NOT EXISTS is_ot_eligible BOOLEAN NOT NULL DEFAULT TRUE;
ALTER TABLE public.pk_employees ADD COLUMN IF NOT EXISTS ot_hourly_rate NUMERIC(10,2);
ALTER TABLE public.pk_employees ADD COLUMN IF NOT EXISTS portal_user_id UUID REFERENCES public.pk_portal_users(id) ON DELETE SET NULL;
ALTER TABLE public.pk_employees ADD COLUMN IF NOT EXISTS pay_type TEXT NOT NULL DEFAULT 'DAILY';
ALTER TABLE public.pk_employees ADD COLUMN IF NOT EXISTS ot_multiplier NUMERIC(4,2) NOT NULL DEFAULT 1.00;
ALTER TABLE public.pk_employees ADD COLUMN IF NOT EXISTS paid_holidays BOOLEAN NOT NULL DEFAULT FALSE;
ALTER TABLE public.pk_employees ADD COLUMN IF NOT EXISTS paid_weekly_off BOOLEAN NOT NULL DEFAULT FALSE;
ALTER TABLE public.pk_employees ADD COLUMN IF NOT EXISTS pf_enabled BOOLEAN NOT NULL DEFAULT FALSE;
ALTER TABLE public.pk_employees ADD COLUMN IF NOT EXISTS pf_mode TEXT NOT NULL DEFAULT 'EPFO_CAP_15K';
ALTER TABLE public.pk_employees ADD COLUMN IF NOT EXISTS pf_rate_pct NUMERIC(5,2) NOT NULL DEFAULT 12.00;
ALTER TABLE public.pk_employees ADD COLUMN IF NOT EXISTS pf_wage_cap NUMERIC(10,2) DEFAULT 15000;
ALTER TABLE public.pk_employees ADD COLUMN IF NOT EXISTS pf_fixed_amount NUMERIC(10,2);
ALTER TABLE public.pk_employees ADD COLUMN IF NOT EXISTS uan_number TEXT;
ALTER TABLE public.pk_employees ADD COLUMN IF NOT EXISTS esic_enabled BOOLEAN NOT NULL DEFAULT FALSE;
ALTER TABLE public.pk_employees ADD COLUMN IF NOT EXISTS esic_number TEXT;
ALTER TABLE public.pk_employees ADD COLUMN IF NOT EXISTS pt_amount NUMERIC(10,2) NOT NULL DEFAULT 0;
ALTER TABLE public.pk_employees ADD COLUMN IF NOT EXISTS bank_account_no TEXT;
ALTER TABLE public.pk_employees ADD COLUMN IF NOT EXISTS bank_ifsc TEXT;
ALTER TABLE public.pk_employees ADD COLUMN IF NOT EXISTS bank_name TEXT;
ALTER TABLE public.pk_employees ADD COLUMN IF NOT EXISTS upi_id TEXT;

ALTER TABLE public.pk_employees ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS "Allow all access to pk_employees" ON public.pk_employees;
DROP POLICY IF EXISTS "Authenticated active users access pk_employees" ON public.pk_employees;
CREATE POLICY "Authenticated active users access pk_employees" ON public.pk_employees
  FOR ALL
  TO authenticated
  USING (public.is_active_portal_user())
  WITH CHECK (public.is_active_portal_user());

-- =====================================================================
-- 6. HR Attendance Log (Full Shift, GPS, Biometric Evidence & Overrides)
-- =====================================================================
CREATE TABLE IF NOT EXISTS public.pk_attendance_logs (
  id TEXT PRIMARY KEY,
  employee_id TEXT NOT NULL,
  employee_name TEXT NOT NULL,
  department TEXT NOT NULL DEFAULT 'Operations',
  punch_time TIMESTAMP WITH TIME ZONE DEFAULT NOW(),
  punch_date DATE DEFAULT CURRENT_DATE,
  type TEXT NOT NULL DEFAULT 'IN',
  in_time TEXT,
  out_time TEXT,
  status TEXT NOT NULL DEFAULT 'PRESENT',
  shift_name TEXT NOT NULL DEFAULT 'General (09:00 - 18:00)',
  total_work_minutes INTEGER DEFAULT 0,
  in_location JSONB,
  out_location JSONB,
  in_evidence JSONB,
  out_evidence JSONB,
  is_manual_override BOOLEAN NOT NULL DEFAULT FALSE,
  override_reason TEXT,
  override_by TEXT,
  confidence NUMERIC(5,2),
  plant TEXT NOT NULL DEFAULT 'Haridwar',
  snapshot_url TEXT,
  created_at TIMESTAMP WITH TIME ZONE DEFAULT NOW()
);

ALTER TABLE public.pk_attendance_logs ADD COLUMN IF NOT EXISTS department TEXT NOT NULL DEFAULT 'Operations';
ALTER TABLE public.pk_attendance_logs ADD COLUMN IF NOT EXISTS in_time TEXT;
ALTER TABLE public.pk_attendance_logs ADD COLUMN IF NOT EXISTS out_time TEXT;
ALTER TABLE public.pk_attendance_logs ADD COLUMN IF NOT EXISTS status TEXT NOT NULL DEFAULT 'PRESENT';
ALTER TABLE public.pk_attendance_logs ADD COLUMN IF NOT EXISTS shift_name TEXT NOT NULL DEFAULT 'General (09:00 - 18:00)';
ALTER TABLE public.pk_attendance_logs ADD COLUMN IF NOT EXISTS total_work_minutes INTEGER DEFAULT 0;
ALTER TABLE public.pk_attendance_logs ADD COLUMN IF NOT EXISTS in_location JSONB;
ALTER TABLE public.pk_attendance_logs ADD COLUMN IF NOT EXISTS out_location JSONB;
ALTER TABLE public.pk_attendance_logs ADD COLUMN IF NOT EXISTS in_evidence JSONB;
ALTER TABLE public.pk_attendance_logs ADD COLUMN IF NOT EXISTS out_evidence JSONB;
ALTER TABLE public.pk_attendance_logs ADD COLUMN IF NOT EXISTS is_manual_override BOOLEAN NOT NULL DEFAULT FALSE;
ALTER TABLE public.pk_attendance_logs ADD COLUMN IF NOT EXISTS override_reason TEXT;
ALTER TABLE public.pk_attendance_logs ADD COLUMN IF NOT EXISTS override_by TEXT;

ALTER TABLE public.pk_attendance_logs ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS "Allow all access to pk_attendance_logs" ON public.pk_attendance_logs;
DROP POLICY IF EXISTS "Authenticated active users access pk_attendance_logs" ON public.pk_attendance_logs;
CREATE POLICY "Authenticated active users access pk_attendance_logs" ON public.pk_attendance_logs
  FOR ALL
  TO authenticated
  USING (public.is_active_portal_user())
  WITH CHECK (public.is_active_portal_user());

-- =====================================================================
-- 6B. HR Configuration Store (Shifts, Holidays, Terminal Config, Face Audit)
-- =====================================================================
CREATE TABLE IF NOT EXISTS public.pk_hr_settings (
  key TEXT PRIMARY KEY,
  plant TEXT NOT NULL DEFAULT 'ALL',
  setting_type TEXT NOT NULL,
  data JSONB NOT NULL DEFAULT '{}'::jsonb,
  updated_at TIMESTAMP WITH TIME ZONE DEFAULT NOW(),
  updated_by TEXT
);

ALTER TABLE public.pk_hr_settings ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS "Authenticated active users access pk_hr_settings" ON public.pk_hr_settings;
CREATE POLICY "Authenticated active users access pk_hr_settings" ON public.pk_hr_settings
  FOR ALL
  TO authenticated
  USING (public.is_active_portal_user())
  WITH CHECK (public.is_active_portal_user());

-- =====================================================================
-- 6C. HR Expenses (HR & SUPER_ADMIN Only Write Access), Advances & Payroll Runs
-- =====================================================================
CREATE TABLE IF NOT EXISTS public.pk_hr_expenses (
  id TEXT PRIMARY KEY,
  employee_id TEXT NOT NULL,
  employee_name TEXT NOT NULL,
  plant TEXT NOT NULL DEFAULT 'Haridwar',
  expense_date DATE NOT NULL,
  payroll_month TEXT NOT NULL,
  category TEXT NOT NULL DEFAULT 'Travel',
  description TEXT NOT NULL DEFAULT '',
  amount NUMERIC(10,2) NOT NULL DEFAULT 0,
  receipt_url TEXT,
  status TEXT NOT NULL DEFAULT 'APPROVED',
  created_by TEXT,
  approved_by TEXT,
  approved_at TIMESTAMP WITH TIME ZONE,
  payroll_run_id TEXT,
  created_at TIMESTAMP WITH TIME ZONE DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_pk_hr_expenses_month_emp ON public.pk_hr_expenses(payroll_month, employee_id);

ALTER TABLE public.pk_hr_expenses ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS "Active users read pk_hr_expenses" ON public.pk_hr_expenses;
CREATE POLICY "Active users read pk_hr_expenses" ON public.pk_hr_expenses
  FOR SELECT
  TO authenticated
  USING (public.is_active_portal_user());

DROP POLICY IF EXISTS "HR or Super Admin manage pk_hr_expenses" ON public.pk_hr_expenses;
CREATE POLICY "HR or Super Admin manage pk_hr_expenses" ON public.pk_hr_expenses
  FOR ALL
  TO authenticated
  USING (public.is_hr_or_super_admin())
  WITH CHECK (public.is_hr_or_super_admin());

CREATE TABLE IF NOT EXISTS public.pk_hr_advances (
  id TEXT PRIMARY KEY,
  employee_id TEXT NOT NULL,
  employee_name TEXT NOT NULL,
  plant TEXT NOT NULL DEFAULT 'Haridwar',
  advance_date DATE NOT NULL,
  payroll_month TEXT,
  amount NUMERIC(10,2) NOT NULL DEFAULT 0,
  monthly_deduction NUMERIC(10,2) NOT NULL DEFAULT 0,
  recovered_amount NUMERIC(10,2) NOT NULL DEFAULT 0,
  reason TEXT NOT NULL DEFAULT '',
  status TEXT NOT NULL DEFAULT 'ACTIVE',
  approved_by TEXT,
  created_at TIMESTAMP WITH TIME ZONE DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_pk_hr_advances_emp ON public.pk_hr_advances(employee_id, status);

ALTER TABLE public.pk_hr_advances ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS "Active users read pk_hr_advances" ON public.pk_hr_advances;
CREATE POLICY "Active users read pk_hr_advances" ON public.pk_hr_advances
  FOR SELECT
  TO authenticated
  USING (public.is_active_portal_user());

DROP POLICY IF EXISTS "HR or Super Admin manage pk_hr_advances" ON public.pk_hr_advances;
CREATE POLICY "HR or Super Admin manage pk_hr_advances" ON public.pk_hr_advances
  FOR ALL
  TO authenticated
  USING (public.is_hr_or_super_admin())
  WITH CHECK (public.is_hr_or_super_admin());

CREATE TABLE IF NOT EXISTS public.pk_hr_payroll_runs (
  id TEXT PRIMARY KEY,
  month TEXT NOT NULL,
  plant TEXT NOT NULL DEFAULT 'ALL',
  status TEXT NOT NULL DEFAULT 'DRAFT',
  policy_snapshot JSONB NOT NULL DEFAULT '{}'::jsonb,
  line_items JSONB NOT NULL DEFAULT '[]'::jsonb,
  total_gross_payout NUMERIC(12,2) NOT NULL DEFAULT 0,
  total_deductions NUMERIC(12,2) NOT NULL DEFAULT 0,
  total_reimbursements NUMERIC(12,2) NOT NULL DEFAULT 0,
  total_net_payout NUMERIC(12,2) NOT NULL DEFAULT 0,
  finalized_by TEXT,
  finalized_at TIMESTAMP WITH TIME ZONE,
  payment_reference TEXT,
  created_at TIMESTAMP WITH TIME ZONE DEFAULT NOW()
);

ALTER TABLE public.pk_hr_payroll_runs ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS "Active users read pk_hr_payroll_runs" ON public.pk_hr_payroll_runs;
CREATE POLICY "Active users read pk_hr_payroll_runs" ON public.pk_hr_payroll_runs
  FOR SELECT
  TO authenticated
  USING (public.is_active_portal_user());

DROP POLICY IF EXISTS "HR or Super Admin manage pk_hr_payroll_runs" ON public.pk_hr_payroll_runs;
CREATE POLICY "HR or Super Admin manage pk_hr_payroll_runs" ON public.pk_hr_payroll_runs
  FOR ALL
  TO authenticated
  USING (public.is_hr_or_super_admin())
  WITH CHECK (public.is_hr_or_super_admin());

DO $$
BEGIN
  ALTER PUBLICATION supabase_realtime ADD TABLE public.pk_hr_expenses;
EXCEPTION WHEN duplicate_object THEN NULL;
END $$;
DO $$
BEGIN
  ALTER PUBLICATION supabase_realtime ADD TABLE public.pk_hr_advances;
EXCEPTION WHEN duplicate_object THEN NULL;
END $$;
DO $$
BEGIN
  ALTER PUBLICATION supabase_realtime ADD TABLE public.pk_hr_payroll_runs;
EXCEPTION WHEN duplicate_object THEN NULL;
END $$;

-- Enable Realtime replication safely for HR & Portal state tables
DO $$
BEGIN
  ALTER PUBLICATION supabase_realtime ADD TABLE public.pk_employees;
EXCEPTION WHEN duplicate_object THEN NULL;
END $$;
DO $$
BEGIN
  ALTER PUBLICATION supabase_realtime ADD TABLE public.pk_attendance_logs;
EXCEPTION WHEN duplicate_object THEN NULL;
END $$;
DO $$
BEGIN
  ALTER PUBLICATION supabase_realtime ADD TABLE public.pk_hr_settings;
EXCEPTION WHEN duplicate_object THEN NULL;
END $$;
DO $$
BEGIN
  ALTER PUBLICATION supabase_realtime ADD TABLE public.pk_portal_state;
EXCEPTION WHEN duplicate_object THEN NULL;
END $$;

-- Public Self-Enrollment RPC (Stores Supabase staff-avatars URL + face vectors safely into pk_employees)
CREATE OR REPLACE FUNCTION public.submit_employee_self_enrollment(
  p_name TEXT,
  p_designation TEXT,
  p_department TEXT,
  p_shift TEXT,
  p_phone TEXT,
  p_email TEXT,
  p_join_date TEXT,
  p_plant TEXT,
  p_avatar_url TEXT,
  p_face_descriptors JSONB,
  p_embedding_dimensions INTEGER DEFAULT 128,
  p_wears_glasses BOOLEAN DEFAULT FALSE
)
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_clean_name TEXT := TRIM(COALESCE(p_name, ''));
  v_clean_desig TEXT := TRIM(COALESCE(p_designation, ''));
  v_clean_avatar TEXT := TRIM(COALESCE(p_avatar_url, ''));
  v_max_num INTEGER := 100;
  v_num INTEGER;
  v_new_id TEXT;
BEGIN
  IF v_clean_name = '' OR v_clean_desig = '' THEN
    RAISE EXCEPTION 'Name and Designation are required.';
  END IF;

  IF v_clean_avatar NOT LIKE 'https://%/storage/v1/object/public/staff-avatars/%' THEN
    RAISE EXCEPTION 'Profile photo must be uploaded to Supabase Storage staff-avatars bucket (HTTPS URL required).';
  END IF;

  IF p_face_descriptors IS NULL OR jsonb_typeof(p_face_descriptors) <> 'array' OR jsonb_array_length(p_face_descriptors) < 1 THEN
    RAISE EXCEPTION 'Face descriptors are required.';
  END IF;

  SELECT COALESCE(
    MAX(NULLIF(REGEXP_REPLACE(id, '^PK-EMP-', '', 'i'), '')::INTEGER),
    100
  )
  INTO v_max_num
  FROM public.pk_employees
  WHERE id ~* '^PK-EMP-[0-9]+$';

  v_num := GREATEST(v_max_num, 100) + 1;
  v_new_id := 'PK-EMP-' || LPAD(v_num::TEXT, 4, '0');

  INSERT INTO public.pk_employees (
    id, name, role, designation, department, shift, phone, email, join_date, plant,
    avatar_url, face_enrolled, face_descriptors, embedding_dimensions, wears_glasses,
    status, is_active, daily_rate, is_ot_eligible, updated_at
  )
  VALUES (
    v_new_id,
    v_clean_name,
    v_clean_desig,
    v_clean_desig,
    COALESCE(NULLIF(TRIM(p_department), ''), 'Liquid Coating'),
    COALESCE(NULLIF(TRIM(p_shift), ''), 'General (09:00 - 18:00)'),
    TRIM(COALESCE(p_phone, '')),
    TRIM(COALESCE(p_email, '')),
    COALESCE(NULLIF(TRIM(p_join_date), ''), CURRENT_DATE::TEXT),
    COALESCE(NULLIF(TRIM(p_plant), ''), 'Haridwar'),
    v_clean_avatar,
    TRUE,
    p_face_descriptors,
    COALESCE(p_embedding_dimensions, 128),
    COALESCE(p_wears_glasses, FALSE),
    'ACTIVE',
    TRUE,
    750,
    TRUE,
    NOW()
  );

  RETURN jsonb_build_object(
    'id', v_new_id,
    'name', v_clean_name,
    'designation', v_clean_desig,
    'department', COALESCE(NULLIF(TRIM(p_department), ''), 'Liquid Coating'),
    'shift', COALESCE(NULLIF(TRIM(p_shift), ''), 'General (09:00 - 18:00)'),
    'plant', COALESCE(NULLIF(TRIM(p_plant), ''), 'Haridwar'),
    'avatarUrl', v_clean_avatar,
    'joinDate', COALESCE(NULLIF(TRIM(p_join_date), ''), CURRENT_DATE::TEXT)
  );
END;
$$;

GRANT EXECUTE ON FUNCTION public.submit_employee_self_enrollment(
  TEXT, TEXT, TEXT, TEXT, TEXT, TEXT, TEXT, TEXT, TEXT, JSONB, INTEGER, BOOLEAN
) TO anon, authenticated, service_role;

-- Unified Storage Bucket & RLS for HR Employee & ERP User 500x500 Avatars (staff-avatars)
INSERT INTO storage.buckets (id, name, public)
VALUES ('staff-avatars', 'staff-avatars', TRUE)
ON CONFLICT (id) DO UPDATE SET public = TRUE;

DROP POLICY IF EXISTS "Public read staff-avatars" ON storage.objects;
CREATE POLICY "Public read staff-avatars" ON storage.objects
  FOR SELECT
  TO public
  USING (bucket_id = 'staff-avatars');

DROP POLICY IF EXISTS "Authenticated users upload staff-avatars" ON storage.objects;
CREATE POLICY "Authenticated users upload staff-avatars" ON storage.objects
  FOR INSERT
  TO authenticated
  WITH CHECK (bucket_id = 'staff-avatars' AND public.is_active_portal_user());

DROP POLICY IF EXISTS "Authenticated users update staff-avatars" ON storage.objects;
CREATE POLICY "Authenticated users update staff-avatars" ON storage.objects
  FOR UPDATE
  TO authenticated
  USING (bucket_id = 'staff-avatars' AND public.is_active_portal_user())
  WITH CHECK (bucket_id = 'staff-avatars' AND public.is_active_portal_user());

-- =====================================================================
-- 7. Web Push Subscriptions (WhatsApp-style PWA Background Notifications)
-- =====================================================================
CREATE TABLE IF NOT EXISTS public.pk_push_subscriptions (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID NOT NULL REFERENCES public.pk_portal_users(id) ON DELETE CASCADE,
  endpoint TEXT UNIQUE NOT NULL,
  p256dh TEXT NOT NULL,
  auth TEXT NOT NULL,
  plant TEXT NOT NULL DEFAULT 'ALL',
  role TEXT NOT NULL DEFAULT 'OPERATOR',
  user_agent TEXT,
  updated_at TIMESTAMP WITH TIME ZONE DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_pk_push_subscriptions_user_id ON public.pk_push_subscriptions(user_id);

ALTER TABLE public.pk_push_subscriptions ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "Users manage own push subscriptions" ON public.pk_push_subscriptions;
CREATE POLICY "Users manage own push subscriptions" ON public.pk_push_subscriptions
  FOR ALL
  TO authenticated
  USING (auth.uid() = user_id AND public.is_active_portal_user())
  WITH CHECK (auth.uid() = user_id AND public.is_active_portal_user());

-- =====================================================================
-- 8. 5-Hour + Next-Day 10:00 AM IST Pending Reminder Cron (pg_cron + pg_net)
-- Replace <PUSH_CRON_SECRET> below with your configured secret and run once in SQL Editor.
-- Runs every 30 mins (04:30 UTC = 10:00 AM IST sharp); function enforces 5h + 10 AM IST rules.
-- =====================================================================
-- CREATE EXTENSION IF NOT EXISTS pg_cron;
-- CREATE EXTENSION IF NOT EXISTS pg_net;
-- SELECT cron.schedule(
--   'paintking-pending-reminders',
--   '*/30 * * * *',
--   $$
--   SELECT net.http_post(
--     url := 'https://iklgqagswphcuwhqgvwd.supabase.co/functions/v1/push-notify',
--     headers := jsonb_build_object(
--       'Content-Type', 'application/json',
--       'x-cron-secret', '<PUSH_CRON_SECRET>'
--     ),
--     body := '{"action":"run_pending_reminders"}'::jsonb
--   );
--   $$
-- );

-- =====================================================================
-- FINAL GRANTS & DEFAULT PERMISSIONS
-- =====================================================================
GRANT USAGE ON SCHEMA public TO anon, authenticated, service_role;
GRANT ALL ON ALL TABLES IN SCHEMA public TO anon, authenticated, service_role;
GRANT ALL ON ALL SEQUENCES IN SCHEMA public TO anon, authenticated, service_role;
GRANT ALL ON ALL ROUTINES IN SCHEMA public TO anon, authenticated, service_role;

-- =====================================================================
-- BOOTSTRAP FIRST SUPER ADMIN (Run AFTER creating admin@paintking.in in Supabase Auth)
-- =====================================================================
-- INSERT INTO public.pk_portal_users (id, email, full_name, role, role_title, plant, allowed_modules, is_active, created_by)
-- SELECT
--   id,
--   email,
--   'Super Admin',
--   'SUPER_ADMIN',
--   'System Super Admin & Root Controller',
--   'ALL',
--   '["dashboard","gatepass","stores","jobcards","painter_desk","handovers","qa","calibration","packing","billing","hr_leave","user_management"]'::jsonb,
--   TRUE,
--   'system-bootstrap'
-- FROM auth.users
-- WHERE email = 'admin@paintking.in'
-- ON CONFLICT (id) DO UPDATE SET role = 'SUPER_ADMIN', plant = 'ALL', is_active = TRUE;
