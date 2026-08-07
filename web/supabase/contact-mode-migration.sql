-- Record how the rep reached the persona on a training call.
--
-- NULL means the session predates this feature; read it as 'phone', which is
-- what every historical call was.
ALTER TABLE training_sessions
  ADD COLUMN IF NOT EXISTS contact_mode TEXT;

ALTER TABLE training_sessions
  DROP CONSTRAINT IF EXISTS training_sessions_contact_mode_check;

ALTER TABLE training_sessions
  ADD CONSTRAINT training_sessions_contact_mode_check
  CHECK (contact_mode IS NULL OR contact_mode IN ('phone', 'cold_visit', 'scheduled_visit'));
