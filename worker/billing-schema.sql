CREATE TABLE IF NOT EXISTS nova_accounts(email TEXT PRIMARY KEY,plan TEXT NOT NULL DEFAULT 'free' CHECK(plan IN ('free','plus','pro')),expires INTEGER NOT NULL DEFAULT 0,week INTEGER NOT NULL,used INTEGER NOT NULL DEFAULT 0 CHECK(used>=0),free_reset INTEGER NOT NULL DEFAULT 0 CHECK(free_reset IN (0,1)),rev INTEGER NOT NULL DEFAULT 0);
CREATE TABLE IF NOT EXISTS nova_orders(id TEXT PRIMARY KEY,email TEXT NOT NULL REFERENCES nova_accounts(email),kind TEXT NOT NULL CHECK(kind IN ('plus','pro','reset')),amount INTEGER NOT NULL,status TEXT NOT NULL DEFAULT 'pending' CHECK(status IN ('pending','approved','rejected')),created INTEGER NOT NULL,paid_ref TEXT UNIQUE,approved_at INTEGER,grant_expires INTEGER);
CREATE UNIQUE INDEX IF NOT EXISTS nova_one_pending ON nova_orders(email) WHERE status='pending';
CREATE INDEX IF NOT EXISTS nova_order_status ON nova_orders(status,created);
CREATE TABLE IF NOT EXISTS nova_uploads(email TEXT NOT NULL,id TEXT NOT NULL,week INTEGER NOT NULL,bytes INTEGER NOT NULL CHECK(bytes>0 AND bytes<=5000000),created INTEGER NOT NULL,digest TEXT NOT NULL DEFAULT '',PRIMARY KEY(email,id));
CREATE INDEX IF NOT EXISTS nova_upload_week ON nova_uploads(week);
CREATE TRIGGER IF NOT EXISTS nova_charge_upload AFTER INSERT ON nova_uploads BEGIN UPDATE nova_accounts SET used=used+NEW.bytes,rev=rev+1 WHERE email=NEW.email; END;
CREATE TRIGGER IF NOT EXISTS nova_apply_order AFTER UPDATE OF status ON nova_orders WHEN OLD.status='pending' AND NEW.status='approved' BEGIN UPDATE nova_accounts SET plan=CASE WHEN NEW.kind='reset' THEN plan ELSE NEW.kind END,expires=CASE WHEN NEW.kind='reset' THEN expires ELSE NEW.grant_expires END,used=CASE WHEN NEW.kind='reset' THEN 0 ELSE used END,rev=rev+1 WHERE email=NEW.email; END;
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