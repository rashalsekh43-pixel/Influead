-- Additive, safe to run again. No changes to submissions or the consent view.
CREATE TABLE IF NOT EXISTS consultations (
 id TEXT PRIMARY KEY, data TEXT NOT NULL CHECK(json_valid(data)),
 created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
 status TEXT NOT NULL DEFAULT 'New' CHECK(status IN ('New','Contacted','Scheduled','Completed','Cancelled'))
);
CREATE UNIQUE INDEX IF NOT EXISTS requested_slot ON consultations(json_extract(data,'$.email'),json_extract(data,'$.preferred')) WHERE status!='Cancelled';
CREATE TABLE IF NOT EXISTS preferences (id INTEGER PRIMARY KEY CHECK(id=1), mode TEXT NOT NULL CHECK(mode IN ('auto','hidden')));
INSERT OR IGNORE INTO preferences VALUES(1,'auto');
CREATE VIEW IF NOT EXISTS directory_gate AS SELECT mode,
 (mode='auto' AND EXISTS(SELECT 1 FROM directory LIMIT 1 OFFSET 4)) AS visible FROM preferences WHERE id=1;
CREATE TABLE IF NOT EXISTS studies (
 id TEXT PRIMARY KEY, data TEXT NOT NULL CHECK(json_valid(data)),
 published INTEGER NOT NULL DEFAULT 0 CHECK(published IN (0,1)),
 updated TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
);
CREATE TABLE IF NOT EXISTS sessions (digest TEXT PRIMARY KEY, expires INTEGER NOT NULL);
CREATE INDEX IF NOT EXISTS session_expiry ON sessions(expires);
CREATE TABLE IF NOT EXISTS attempts (bucket TEXT PRIMARY KEY, hits INTEGER NOT NULL, expires INTEGER NOT NULL);
CREATE INDEX IF NOT EXISTS attempt_expiry ON attempts(expires);
CREATE INDEX IF NOT EXISTS intake_by_date ON submissions(kind,created_at);
CREATE INDEX IF NOT EXISTS consent_review ON submissions(kind,approved,json_extract(data,'$.publish'));
