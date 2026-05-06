-- ORDER SUPERVISOR POC — Database Schema
-- Run this in Supabase SQL Editor or against your PostgreSQL instance

CREATE EXTENSION IF NOT EXISTS "pgcrypto";

-- SUPERVISORS: template configs for the agent
CREATE TABLE IF NOT EXISTS supervisors (
  id                            UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  name                          TEXT NOT NULL,
  base_instruction              TEXT NOT NULL,
  available_actions             TEXT[] NOT NULL DEFAULT '{}',
  default_wake_interval_minutes INTEGER DEFAULT 60,
  max_age_hours                 INTEGER DEFAULT 168,
  model_config                  JSONB DEFAULT '{}'::jsonb,
  aggression_level              TEXT DEFAULT 'medium', -- low | medium | high
  created_at                    TIMESTAMPTZ DEFAULT NOW(),
  updated_at                    TIMESTAMPTZ DEFAULT NOW()
);

-- RUNS: one row per order being supervised
CREATE TABLE IF NOT EXISTS runs (
  id                UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  supervisor_id     UUID NOT NULL REFERENCES supervisors(id),
  order_id          TEXT NOT NULL,
  order_context     JSONB DEFAULT '{}'::jsonb,
  status            TEXT NOT NULL DEFAULT 'pending',
  -- status: pending | running | sleeping | paused | completed | terminated
  wake_at           TIMESTAMPTZ,
  current_state     JSONB DEFAULT '{}'::jsonb,
  extra_instructions TEXT[] DEFAULT '{}',
  final_summary     TEXT,
  started_at        TIMESTAMPTZ,
  completed_at      TIMESTAMPTZ,
  created_at        TIMESTAMPTZ DEFAULT NOW(),
  updated_at        TIMESTAMPTZ DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_runs_status ON runs(status);
CREATE INDEX IF NOT EXISTS idx_runs_wake_at ON runs(wake_at) WHERE status = 'sleeping';

-- ACTIVITY_LOG: single table for ALL activity
CREATE TABLE IF NOT EXISTS activity_log (
  id          UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  run_id      UUID NOT NULL REFERENCES runs(id) ON DELETE CASCADE,
  type        TEXT NOT NULL,
  event_type  TEXT,
  action_type TEXT,
  content     TEXT,
  payload     JSONB DEFAULT '{}'::jsonb,
  trigger_type TEXT, -- start | event | scheduled
  created_at  TIMESTAMPTZ DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_activity_run_id ON activity_log(run_id, created_at DESC);

-- SEED: default supervisor templates
INSERT INTO supervisors (name, base_instruction, available_actions, default_wake_interval_minutes, aggression_level)
VALUES
(
  'Standard Order Supervisor',
  'You are an order supervisor responsible for monitoring order lifecycle events. Decide when to take action, communicate with teams, and maintain order health. Be proactive about delays and payment issues.',
  ARRAY['message_fulfillment_team','message_payments_team','message_logistics_team','message_customer','create_internal_note'],
  60, 'medium'
),
(
  'High-Priority Supervisor',
  'You are a high-priority order supervisor. Treat every delay or issue as urgent. Escalate immediately. Contact the customer proactively for any issue.',
  ARRAY['message_fulfillment_team','message_payments_team','message_logistics_team','message_customer','create_internal_note'],
  30, 'high'
);
