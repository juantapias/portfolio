-- NIT del RUT del emisor. Es lo único de identificación que se imprime en los
-- presupuestos (la cédula queda guardada pero no se muestra).
alter table business_profile
  add column nit text check (nit is null or nit ~ '^[0-9]{6,12}(-[0-9])?$');
