-- Sadakat puanı. Kazanılan ve kullanılan puan adisyonda tutulur; bakiye iptal edilmemiş adisyonların toplamıdır.
ALTER TABLE tenant_settings
  ADD COLUMN loyalty_points_per_100 int NOT NULL DEFAULT 5 CHECK (loyalty_points_per_100 BETWEEN 0 AND 1000),
  ADD COLUMN loyalty_point_value bigint NOT NULL DEFAULT 100 CHECK (loyalty_point_value > 0);
ALTER TABLE checks
  ADD COLUMN points_earned int NOT NULL DEFAULT 0 CHECK (points_earned >= 0),
  ADD COLUMN points_redeemed int NOT NULL DEFAULT 0 CHECK (points_redeemed >= 0),
  ADD COLUMN point_value bigint NOT NULL DEFAULT 0 CHECK (point_value >= 0);
CREATE INDEX IF NOT EXISTS checks_guest_idx ON checks (tenant_id, guest_id) WHERE guest_id IS NOT NULL;
