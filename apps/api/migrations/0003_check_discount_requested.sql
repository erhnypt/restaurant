-- Girilen indirim ayrı saklanır: kalem çıkınca küçülen indirim, kalem eklenince geri gelir.
ALTER TABLE checks ADD COLUMN discount_requested bigint NOT NULL DEFAULT 0 CHECK (discount_requested >= 0);
UPDATE checks SET discount_requested = discount;
