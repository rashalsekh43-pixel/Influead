CREATE TABLE IF NOT EXISTS submissions (
 id TEXT PRIMARY KEY,
 kind TEXT NOT NULL CHECK(kind IN ('creator','brand','contact')),
 data TEXT NOT NULL CHECK(json_valid(data)),
 created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
 approved INTEGER NOT NULL DEFAULT 0 CHECK(approved IN (0,1))
);
CREATE UNIQUE INDEX IF NOT EXISTS creator_email ON submissions(lower(json_extract(data,'$.email'))) WHERE kind='creator';
CREATE UNIQUE INDEX IF NOT EXISTS creator_ig ON submissions(lower(nullif(json_extract(data,'$.instagram'),''))) WHERE kind='creator';
CREATE UNIQUE INDEX IF NOT EXISTS creator_yt ON submissions(nullif(json_extract(data,'$.youtube'),'')) WHERE kind='creator';
CREATE VIEW IF NOT EXISTS directory AS SELECT
 json_extract(data,'$.name') AS name,json_extract(data,'$.niche') AS niche,
 json_extract(data,'$.instagram') AS instagram,json_extract(data,'$.youtube') AS youtube,
 json_extract(data,'$.city') AS city,json_extract(data,'$.state') AS state,
 json_extract(data,'$.language') AS language,json_extract(data,'$.followers') AS followers,
 json_extract(data,'$.collab') AS collab,created_at
 FROM submissions WHERE kind='creator' AND approved=1 AND json_extract(data,'$.publish')=1;
