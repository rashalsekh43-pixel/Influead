CREATE TABLE IF NOT EXISTS payment_events (
 seq INTEGER PRIMARY KEY,
 order_id TEXT NOT NULL REFERENCES package_orders(id),
 at INTEGER NOT NULL,
 actor TEXT NOT NULL,
 state TEXT NOT NULL CHECK(state IN ('Pending Verification','Rejected','Verified','Expired','Refunded')),
 reason TEXT,
 claim TEXT UNIQUE,
 image BLOB
);
CREATE INDEX IF NOT EXISTS payment_history ON payment_events(order_id,seq DESC);
