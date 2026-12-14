CREATE TABLE IF NOT EXISTS nova_accounts(email TEXT PRIMARY KEY,plan TEXT NOT NULL DEFAULT 'free' CHECK(plan IN ('free','plus','pro')),expires INTEGER NOT NULL DEFAULT 0,week INTEGER NOT NULL,used INTEGER NOT NULL DEFAULT 0 CHECK(used>=0),free_reset INTEGER NOT NULL DEFAULT 0 CHECK(free_reset IN (0,1)),rev INTEGER NOT NULL DEFAULT 0,multiplier INTEGER NOT NULL DEFAULT 1 CHECK(multiplier IN (1,5)));
CREATE TABLE IF NOT EXISTS nova_orders(id TEXT PRIMARY KEY,email TEXT NOT NULL REFERENCES nova_accounts(email),kind TEXT NOT NULL CHECK(kind IN ('plus','pro','reset')),amount INTEGER NOT NULL,status TEXT NOT NULL DEFAULT 'pending' CHECK(status IN ('pending','approved','rejected')),created INTEGER NOT NULL,paid_ref TEXT UNIQUE,approved_at INTEGER,grant_expires INTEGER);
CREATE UNIQUE INDEX IF NOT EXISTS nova_one_pending ON nova_orders(email) WHERE status='pending';
CREATE INDEX IF NOT EXISTS nova_order_status ON nova_orders(status,created);
CREATE TABLE IF NOT EXISTS nova_uploads(email TEXT NOT NULL,id TEXT NOT NULL,week INTEGER NOT NULL,bytes INTEGER NOT NULL CHECK(bytes>0 AND bytes<=5000000),created INTEGER NOT NULL,digest TEXT NOT NULL DEFAULT '',PRIMARY KEY(email,id));
CREATE INDEX IF NOT EXISTS nova_upload_week ON nova_uploads(week);
CREATE TRIGGER IF NOT EXISTS nova_charge_upload AFTER INSERT ON nova_uploads BEGIN UPDATE nova_accounts SET used=used+NEW.bytes,rev=rev+1 WHERE email=NEW.email; END;
CREATE TRIGGER IF NOT EXISTS nova_apply_order AFTER UPDATE OF status ON nova_orders WHEN OLD.status='pending' AND NEW.status='approved' BEGIN UPDATE nova_accounts SET plan=CASE WHEN NEW.kind='reset' THEN plan ELSE NEW.kind END,expires=CASE WHEN NEW.kind='reset' THEN expires ELSE NEW.grant_expires END,used=CASE WHEN NEW.kind='reset' THEN 0 ELSE used END,rev=rev+1 WHERE email=NEW.email; END;
CREATE TABLE IF NOT EXISTS nova_daily(email TEXT NOT NULL,day INTEGER NOT NULL,used INTEGER NOT NULL DEFAULT 0,bonus INTEGER NOT NULL DEFAULT 0,PRIMARY KEY(email,day));
CREATE TABLE IF NOT EXISTS nova_week_bonus(email TEXT NOT NULL,week INTEGER NOT NULL,bonus INTEGER NOT NULL DEFAULT 0,PRIMARY KEY(email,week));
CREATE TABLE IF NOT EXISTS nova_auto_orders(id TEXT PRIMARY KEY,email TEXT NOT NULL,product TEXT NOT NULL CHECK(product IN ('plus','pro','files','tokens')),months INTEGER NOT NULL,amount INTEGER NOT NULL,created INTEGER NOT NULL,status TEXT NOT NULL DEFAULT 'pending' CHECK(status IN ('pending','approved','expired','review')),url TEXT,paid_ref TEXT UNIQUE,approved_at INTEGER,grant_expires INTEGER,credit_day INTEGER,credit_week INTEGER,last_query INTEGER NOT NULL DEFAULT 0,multiplier INTEGER NOT NULL DEFAULT 1 CHECK(multiplier IN (1,5)));
CREATE UNIQUE INDEX IF NOT EXISTS nova_auto_pending ON nova_auto_orders(email) WHERE status IN ('pending','review');
CREATE INDEX IF NOT EXISTS nova_auto_poll ON nova_auto_orders(status,last_query);
CREATE TRIGGER IF NOT EXISTS nova_auto_grant AFTER UPDATE OF status ON nova_auto_orders WHEN OLD.status='pending' AND NEW.status='approved' BEGIN
UPDATE nova_accounts SET plan=NEW.product,expires=NEW.grant_expires,rev=rev+1 WHERE email=NEW.email AND NEW.product IN ('plus','pro');
INSERT INTO nova_week_bonus(email,week,bonus) SELECT NEW.email,NEW.credit_week,1000000000 WHERE NEW.product='files' ON CONFLICT(email,week) DO UPDATE SET bonus=bonus+1000000000;
INSERT INTO nova_daily(email,day,bonus) SELECT NEW.email,NEW.credit_day,500000 WHERE NEW.product='tokens' ON CONFLICT(email,day) DO UPDATE SET bonus=bonus+500000;
END;
CREATE TABLE IF NOT EXISTS nova_registry(email TEXT PRIMARY KEY,iphash TEXT NOT NULL,created INTEGER NOT NULL);
CREATE INDEX IF NOT EXISTS nova_registry_ip ON nova_registry(iphash);
CREATE TABLE IF NOT EXISTS nova_resource(provider TEXT PRIMARY KEY,iv TEXT NOT NULL,cipher TEXT NOT NULL,quota INTEGER NOT NULL DEFAULT 0 CHECK(quota>=0),updated INTEGER NOT NULL);
CREATE TABLE IF NOT EXISTS nova_pool_usage(provider TEXT NOT NULL,day INTEGER NOT NULL,requests INTEGER NOT NULL DEFAULT 0,used INTEGER NOT NULL DEFAULT 0,PRIMARY KEY(provider,day));
CREATE TABLE IF NOT EXISTS nova_market(id INTEGER PRIMARY KEY CHECK(id=1),sales INTEGER NOT NULL DEFAULT 0 CHECK(sales IN (0,1)),free_on INTEGER NOT NULL DEFAULT 1 CHECK(free_on IN (0,1)),free_calls INTEGER NOT NULL DEFAULT 50,free_tokens INTEGER NOT NULL DEFAULT 100000,pass_on INTEGER NOT NULL DEFAULT 0 CHECK(pass_on IN (0,1)),stock INTEGER NOT NULL DEFAULT 0,pass_tokens INTEGER NOT NULL DEFAULT 100000,pass_price INTEGER NOT NULL DEFAULT 20000);
INSERT OR IGNORE INTO nova_market(id) VALUES(1);
CREATE TABLE IF NOT EXISTS nova_pass_orders(id TEXT PRIMARY KEY,email TEXT NOT NULL,amount INTEGER NOT NULL,credits INTEGER NOT NULL,created INTEGER NOT NULL,status TEXT NOT NULL DEFAULT 'pending' CHECK(status IN ('pending','approved','expired')),paid_ref TEXT UNIQUE,approved_at INTEGER,expires INTEGER NOT NULL DEFAULT 0,used INTEGER NOT NULL DEFAULT 0);
CREATE UNIQUE INDEX IF NOT EXISTS nova_pass_once ON nova_pass_orders(email) WHERE status IN ('pending','approved');
CREATE TABLE IF NOT EXISTS nova_payment_refs(ref TEXT PRIMARY KEY,order_id TEXT NOT NULL);
CREATE TRIGGER IF NOT EXISTS nova_manual_ref AFTER UPDATE OF status ON nova_auto_orders WHEN OLD.status='pending' AND NEW.status='approved' AND NEW.id LIKE 'NV%' BEGIN INSERT INTO nova_payment_refs(ref,order_id) VALUES(NEW.paid_ref,NEW.id);END;
CREATE TRIGGER IF NOT EXISTS nova_pass_ref AFTER UPDATE OF status ON nova_pass_orders WHEN OLD.status='pending' AND NEW.status='approved' BEGIN INSERT INTO nova_payment_refs(ref,order_id) VALUES(NEW.paid_ref,NEW.id);END;
CREATE TRIGGER IF NOT EXISTS nova_x5_grant AFTER UPDATE OF status ON nova_auto_orders WHEN OLD.status='pending' AND NEW.status='approved' AND NEW.product IN ('plus','pro') BEGIN UPDATE nova_accounts SET multiplier=NEW.multiplier,rev=rev+1 WHERE email=NEW.email; END;

CREATE TABLE IF NOT EXISTS nova_pass_networks(order_id TEXT NOT NULL,iphash TEXT NOT NULL,created INTEGER NOT NULL,PRIMARY KEY(order_id,iphash));

CREATE TABLE IF NOT EXISTS nova_trial_events(id TEXT PRIMARY KEY,day INTEGER NOT NULL,device TEXT NOT NULL,network TEXT NOT NULL,created INTEGER NOT NULL); CREATE INDEX IF NOT EXISTS nova_trial_device ON nova_trial_events(day,device); CREATE INDEX IF NOT EXISTS nova_trial_network ON nova_trial_events(day,network);

CREATE TABLE IF NOT EXISTS nova_checkout_notice(order_id TEXT PRIMARY KEY,email TEXT NOT NULL,submitted INTEGER NOT NULL); CREATE TABLE IF NOT EXISTS nova_checkout_config(id INTEGER PRIMARY KEY CHECK(id=1),qr_enabled INTEGER NOT NULL DEFAULT 0,recipient TEXT NOT NULL DEFAULT ''); INSERT OR IGNORE INTO nova_checkout_config(id) VALUES(1);
