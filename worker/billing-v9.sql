CREATE TABLE IF NOT EXISTS nova_daily(email TEXT NOT NULL,day INTEGER NOT NULL,used INTEGER NOT NULL DEFAULT 0,bonus INTEGER NOT NULL DEFAULT 0,PRIMARY KEY(email,day));
CREATE TABLE IF NOT EXISTS nova_week_bonus(email TEXT NOT NULL,week INTEGER NOT NULL,bonus INTEGER NOT NULL DEFAULT 0,PRIMARY KEY(email,week));
CREATE TABLE IF NOT EXISTS nova_auto_orders(id TEXT PRIMARY KEY,email TEXT NOT NULL,product TEXT NOT NULL CHECK(product IN ('plus','pro','files','tokens')),months INTEGER NOT NULL,amount INTEGER NOT NULL,created INTEGER NOT NULL,status TEXT NOT NULL DEFAULT 'pending' CHECK(status IN ('pending','approved','expired','review')),url TEXT,paid_ref TEXT UNIQUE,approved_at INTEGER,grant_expires INTEGER,credit_day INTEGER,credit_week INTEGER,last_query INTEGER NOT NULL DEFAULT 0);
CREATE UNIQUE INDEX IF NOT EXISTS nova_auto_pending ON nova_auto_orders(email) WHERE status IN ('pending','review');
CREATE INDEX IF NOT EXISTS nova_auto_poll ON nova_auto_orders(status,last_query);
CREATE TRIGGER IF NOT EXISTS nova_auto_grant AFTER UPDATE OF status ON nova_auto_orders WHEN OLD.status='pending' AND NEW.status='approved' BEGIN
UPDATE nova_accounts SET plan=NEW.product,expires=NEW.grant_expires,rev=rev+1 WHERE email=NEW.email AND NEW.product IN ('plus','pro');
INSERT INTO nova_week_bonus(email,week,bonus) SELECT NEW.email,NEW.credit_week,1000000000 WHERE NEW.product='files' ON CONFLICT(email,week) DO UPDATE SET bonus=bonus+1000000000;
INSERT INTO nova_daily(email,day,bonus) SELECT NEW.email,NEW.credit_day,500000 WHERE NEW.product='tokens' ON CONFLICT(email,day) DO UPDATE SET bonus=bonus+500000;
END;