-- Una valoracion por comprador y paquete: se conserva la mas reciente (por fecha y luego por id).
DELETE FROM valoracion v
WHERE EXISTS (
    SELECT 1 FROM valoracion o
    WHERE o.comprador_id = v.comprador_id
      AND o.paquete_id = v.paquete_id
      AND (o.fecha > v.fecha OR (o.fecha = v.fecha AND o.id > v.id))
);
-- La valoracion deja de depender de la compra. Borrar la columna tambien quita su FK y su unicidad.
ALTER TABLE valoracion DROP COLUMN compra_id;
ALTER TABLE valoracion ADD CONSTRAINT uk_valoracion_comprador_paquete UNIQUE (comprador_id, paquete_id);
