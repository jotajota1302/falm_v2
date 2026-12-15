-- Si la columna de Marca es una copia de la de Mundo Deportivo, ese partido no entra.
--
-- Diciembre 2026 (LL16): futbolfantasy sirvio en su columna «marca» las estrellas
-- de MD. El parser lee `td.marca` y no tenia forma de notarlo: entraron notas que
-- no eran de Marca y hubo que rehacer la jornada a mano con las fichas del
-- articulo de Marca. Lo arreglaron por la noche y a la manana siguiente volvia a
-- estar mal.
--
-- Medido antes de elegir el umbral, por partido y contando solo jugadores con
-- estrellas: en la LL5-LL15 Marca y MD coinciden como mucho en un 91% (29 de 32);
-- con la copia, el 100%. El corte: 10 o mas jugadores con estrellas y un 95% o mas
-- iguales a MD. Esas filas salen con estrellas NULL, y las guardas que ya habia
-- (club con mas de la mitad sin nota = sin 1x1) hacen el resto: el club no se
-- guarda, la app lo ensena como «falta su nota de prensa», se reintenta cada
-- cuarto de hora y, si no se arregla, se carga a mano con la ficha de Marca.
--
-- Solo cambia `_parsear_tablas_ff` (misma firma). Aplicado el 2026-12-15 con
-- respaldo antes-de-control-marca-copia-md.
do $$
declare d text; nuevo text;
begin
  d := pg_get_functiondef('falm._parsear_tablas_ff(text,integer)'::regprocedure);
  if d like '%md_raw%' then raise exception 'ya estaba aplicado'; end if;

  nuevo := replace(d,
$a$      nullif(trim((regexp_match(fila,'<td class="marca">\s*([^<]*?)\s*</td>'))[1]),'') marca_raw,$a$,
$b$      nullif(trim((regexp_match(fila,'<td class="marca">\s*([^<]*?)\s*</td>'))[1]),'') marca_raw,
      nullif(trim((regexp_match(fila,'<td class="md">\s*([^<]*?)\s*</td>'))[1]),'') md_raw,$b$);
  if nuevo = d then raise exception 'no encuentro marca_raw'; end if;
  d := nuevo;

  nuevo := replace(d,
$a$    from base)
  select mi, eq, nom, slg,
    case marca_raw$a$,
$b$    from base),
  -- Partidos en los que «Marca» es la copia de MD (ver cabecera del fichero).
  copia_md as (
    select mi from parsed where marca_raw like '%★%'
     group by mi
    having count(*) >= 10 and count(*) filter (where marca_raw = md_raw) >= 0.95 * count(*))
  select mi, eq, nom, slg,
    case when mi in (select mi from copia_md) then null else case marca_raw$b$);
  if nuevo = d then raise exception 'no encuentro el select final'; end if;
  d := nuevo;

  nuevo := replace(d,
$a$when 'S.C.' then 0 else null end,$a$,
$b$when 'S.C.' then 0 else null end end,$b$);
  if nuevo = d then raise exception 'no encuentro el final del case'; end if;

  execute nuevo;
end $$;
