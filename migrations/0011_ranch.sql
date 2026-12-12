-- One shared pen per species. Existing villages start with an empty ranch.
CREATE TABLE IF NOT EXISTS ranch (
  village TEXT NOT NULL REFERENCES villages(code) ON DELETE CASCADE,
  kind TEXT NOT NULL CHECK(kind IN ('hen','cow','sheep')),
  owned INTEGER NOT NULL DEFAULT 0,
  affection INTEGER NOT NULL DEFAULT 0,
  fed INTEGER NOT NULL DEFAULT 0,
  collected INTEGER NOT NULL DEFAULT 0,
  stamp TEXT NOT NULL,
  PRIMARY KEY(village,kind)
);
