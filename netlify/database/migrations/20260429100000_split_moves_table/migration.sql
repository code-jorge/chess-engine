DROP TABLE IF EXISTS games CASCADE;

CREATE TABLE games (
  id SERIAL PRIMARY KEY,
  played_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  human_color CHAR(1) NOT NULL,
  result TEXT NOT NULL,
  winner_color CHAR(1),
  total_duration_ms BIGINT NOT NULL,
  difficulty INT
);

CREATE INDEX games_played_at_idx ON games (played_at);

CREATE TABLE moves (
  id SERIAL PRIMARY KEY,
  game_id INT NOT NULL REFERENCES games(id) ON DELETE CASCADE,
  ply INT NOT NULL,
  san TEXT NOT NULL,
  color CHAR(1) NOT NULL,
  from_sq CHAR(2) NOT NULL,
  to_sq CHAR(2) NOT NULL,
  promotion CHAR(1),
  time_ms BIGINT NOT NULL,
  cp_loss INT,
  score REAL,
  rank INT,
  UNIQUE (game_id, ply)
);

CREATE INDEX moves_game_id_idx ON moves (game_id);
