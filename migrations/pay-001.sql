-- Existing influead-pay database only. bills is owned by Influead Pay.
CREATE TABLE IF NOT EXISTS package_orders (
 id TEXT PRIMARY KEY,
 plan TEXT NOT NULL CHECK(plan IN ('Launch','Growth')),
 amount INTEGER NOT NULL CHECK((plan='Launch' AND amount=299900) OR (plan='Growth' AND amount=799900)),
 created INTEGER NOT NULL,
 owner TEXT NOT NULL,
 request TEXT NOT NULL UNIQUE,
 email_key TEXT NOT NULL,
 phone_key TEXT NOT NULL,
 customer TEXT NOT NULL CHECK(json_valid(customer))
);
CREATE INDEX IF NOT EXISTS order_email ON package_orders(plan,email_key,created);
CREATE INDEX IF NOT EXISTS order_phone ON package_orders(plan,phone_key,created);
CREATE INDEX IF NOT EXISTS order_owner ON package_orders(owner,plan,created);
CREATE INDEX IF NOT EXISTS order_created ON package_orders(created);
CREATE TABLE IF NOT EXISTS package_credits (
 order_id TEXT PRIMARY KEY REFERENCES package_orders(id),
 credited INTEGER NOT NULL,
 checked INTEGER NOT NULL,
 ref TEXT UNIQUE NOT NULL
);
