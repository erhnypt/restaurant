-- Vardiya, saat ücretini kendi üzerinde taşır: sonraki zam geçmiş işçilik maliyetini değiştirmez.
ALTER TABLE shifts ADD COLUMN hourly_wage bigint NOT NULL DEFAULT 0 CHECK (hourly_wage >= 0);

-- Mevcut vardiyalar için geçmiş ücret bilinmiyor; bugünkü ücret yazılır.
UPDATE shifts s SET hourly_wage = m.hourly_wage
  FROM staff_members m WHERE m.tenant_id = s.tenant_id AND m.id = s.staff_id;

CREATE FUNCTION set_shift_wage() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
  SELECT hourly_wage INTO NEW.hourly_wage FROM staff_members WHERE tenant_id = NEW.tenant_id AND id = NEW.staff_id;
  NEW.hourly_wage := COALESCE(NEW.hourly_wage, 0);
  RETURN NEW;
END $$;
CREATE TRIGGER shifts_wage BEFORE INSERT OR UPDATE OF staff_id ON shifts
  FOR EACH ROW EXECUTE FUNCTION set_shift_wage();

-- Ücret değişikliği henüz başlamamış vardiyalara da yansır.
CREATE FUNCTION apply_wage_to_future_shifts() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
  UPDATE shifts SET hourly_wage = NEW.hourly_wage
    WHERE tenant_id = NEW.tenant_id AND staff_id = NEW.id AND starts_at > now();
  RETURN NEW;
END $$;
CREATE TRIGGER staff_members_wage AFTER UPDATE OF hourly_wage ON staff_members
  FOR EACH ROW WHEN (NEW.hourly_wage IS DISTINCT FROM OLD.hourly_wage) EXECUTE FUNCTION apply_wage_to_future_shifts();
