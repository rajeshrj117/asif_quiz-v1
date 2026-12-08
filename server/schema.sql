CREATE TABLE IF NOT EXISTS users (
  id            uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  role          text NOT NULL CHECK (role IN ('admin','student')),
  name          text NOT NULL,
  username      text NOT NULL,
  email         text,
  password_hash text NOT NULL,
  source        text NOT NULL DEFAULT 'self',
  created_at    timestamptz NOT NULL DEFAULT now()
);
CREATE UNIQUE INDEX IF NOT EXISTS users_username_ci ON users (lower(username));
CREATE UNIQUE INDEX IF NOT EXISTS users_email_ci ON users (lower(email)) WHERE email IS NOT NULL AND email <> '';

CREATE TABLE IF NOT EXISTS categories (
  id          uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  name        text NOT NULL UNIQUE,
  description text NOT NULL DEFAULT '',
  enabled     boolean NOT NULL DEFAULT true,
  created_at  timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS questions (
  id             uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  category_id    uuid NOT NULL REFERENCES categories(id) ON DELETE CASCADE,
  source_id      text,
  question_fr    text NOT NULL,
  question_en    text NOT NULL DEFAULT '',
  options_fr     jsonb NOT NULL DEFAULT '[]',
  options_en     jsonb NOT NULL DEFAULT '[]',
  answer         smallint CHECK (answer BETWEEN 0 AND 3),
  explanation_fr text NOT NULL DEFAULT '',
  explanation_en text NOT NULL DEFAULT '',
  audio_url      text NOT NULL DEFAULT '',
  difficulty     text NOT NULL DEFAULT 'Beginner',
  time_seconds   int  NOT NULL DEFAULT 30 CHECK (time_seconds BETWEEN 5 AND 3600),
  marks          int  NOT NULL DEFAULT 1 CHECK (marks BETWEEN 1 AND 100),
  status         text NOT NULL DEFAULT 'draft' CHECK (status IN ('pending_ai','draft','published','failed')),
  ai_generated   boolean NOT NULL DEFAULT false,
  ai_error       text,
  ai_attempts    int NOT NULL DEFAULT 0,
  created_at     timestamptz NOT NULL DEFAULT now(),
  updated_at     timestamptz NOT NULL DEFAULT now()
);
CREATE UNIQUE INDEX IF NOT EXISTS questions_source_uniq ON questions (category_id, source_id) WHERE source_id IS NOT NULL;
CREATE INDEX IF NOT EXISTS questions_cat_status ON questions (category_id, status);
CREATE INDEX IF NOT EXISTS questions_status ON questions (status);

CREATE TABLE IF NOT EXISTS settings (
  id                      int PRIMARY KEY DEFAULT 1 CHECK (id = 1),
  exam_minutes            int NOT NULL DEFAULT 15 CHECK (exam_minutes BETWEEN 1 AND 600),
  default_question_seconds int NOT NULL DEFAULT 30 CHECK (default_question_seconds BETWEEN 5 AND 3600),
  pass_mark               int NOT NULL DEFAULT 50 CHECK (pass_mark BETWEEN 1 AND 100),
  auto_advance            boolean NOT NULL DEFAULT true
);

CREATE TABLE IF NOT EXISTS results (
  id           uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id      uuid REFERENCES users(id) ON DELETE SET NULL,
  student_name text NOT NULL,
  category_id  uuid REFERENCES categories(id) ON DELETE SET NULL,
  category     text NOT NULL,
  language     text NOT NULL DEFAULT 'en',
  status       text NOT NULL DEFAULT 'in_progress' CHECK (status IN ('in_progress','submitted')),
  question_ids jsonb NOT NULL,
  started_at   timestamptz NOT NULL DEFAULT now(),
  deadline     timestamptz NOT NULL,
  submitted_at timestamptz,
  correct      int, wrong int, unanswered int, total int, earned int, percent int,
  passed       boolean,
  pass_mark    int,
  questions    jsonb,
  answers      jsonb,
  ai_feedback  text
);
CREATE INDEX IF NOT EXISTS results_user ON results (user_id, submitted_at DESC);
CREATE INDEX IF NOT EXISTS results_submitted ON results (submitted_at DESC) WHERE status = 'submitted';

ALTER TABLE questions ADD COLUMN IF NOT EXISTS ai_claimed_at timestamptz;

ALTER TABLE users ADD COLUMN IF NOT EXISTS password_enc text;
