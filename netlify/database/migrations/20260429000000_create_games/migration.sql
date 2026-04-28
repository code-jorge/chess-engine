CREATE TABLE games (
  id SERIAL PRIMARY KEY,
  played_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  human_color CHAR(1) NOT NULL,
  result TEXT NOT NULL,
  winner_color CHAR(1),
  total_duration_ms BIGINT NOT NULL,
  difficulty INT,
  moves JSONB NOT NULL DEFAULT '[]'::jsonb
);

CREATE INDEX games_played_at_idx ON games (played_at);
