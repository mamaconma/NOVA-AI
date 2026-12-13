-- Apply ALTER statements only if the columns are absent.
ALTER TABLE nova_accounts ADD COLUMN multiplier INTEGER NOT NULL DEFAULT 1 CHECK(multiplier IN (1,5));
ALTER TABLE nova_auto_orders ADD COLUMN multiplier INTEGER NOT NULL DEFAULT 1 CHECK(multiplier IN (1,5));
CREATE TRIGGER IF NOT EXISTS nova_x5_grant AFTER UPDATE OF status ON nova_auto_orders WHEN OLD.status='pending' AND NEW.status='approved' AND NEW.product IN ('plus','pro') BEGIN UPDATE nova_accounts SET multiplier=NEW.multiplier,rev=rev+1 WHERE email=NEW.email; END;
