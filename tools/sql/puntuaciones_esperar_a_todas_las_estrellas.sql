-- Un club con la mitad de sus jugadores a «SC» todavia no tiene notas.
--
-- Diciembre 2026 (LL16): futbolfantasy publico los tres primeros partidos con
-- casi todos a «SC» y tres o cuatro estrellas sueltas, que ademas no eran las
-- definitivas. puntuaciones_esperar_al_1x1.sql solo descartaba al club sin
-- NINGUNA estrella, asi que con una ya se daba por bueno: Ratkov, tres goles y
-- ★★★ en Marca, entro con 0 estrellas.
--
-- Medido antes de elegir el umbral: en las 15 jornadas cerradas ningun club paso
-- del 33% de jugadores a 0; a medias, el que menos tenia un 60%. El corte va en
-- la mitad: hace falta que MAS de la mitad de los que jugaron tengan nota.
--
-- Mientras tanto el club se queda sin filas, que es lo que la app ya ensena como
-- «Ya ha jugado. Falta su nota de prensa», y se vuelve a mirar cada 15 minutos.
--
-- Aplicado el 2026-12-12 con respaldo antes-de-esperar-estrellas-ll16. Comprobado solo con lecturas: deja pasar
-- los 20 clubes de la LL15 y frena los 6 de la LL16 a medias.
do $$
declare d text; nuevo text;
begin
  -- 1. Al guardar: las dos veces que se decide que club esta crudo.
  d := pg_get_functiondef('falm.ingestar_jornada_ff'::regproc);
  nuevo := replace(d,
    'having count(*) filter (where coalesce(estrellas, 0) <> 0) = 0',
    'having count(*) filter (where coalesce(estrellas, 0) <> 0) * 2 <= count(*)');
  if (length(nuevo) - length(d)) <> 2 * length(' * 2 <= count(*)') - 2 * length(' = 0') then
    raise exception 'ingestar_jornada_ff no tiene los dos filtros esperados';
  end if;
  execute nuevo;

  -- 2. Al leer: a que club le faltan las notas en la pagina de la jornada...
  d := pg_get_functiondef('falm.parsear_jornada_ff'::regproc);
  nuevo := replace(d,
$a$       and not exists (select 1 from _pj
                        where _pj.eq_id = c.id and _pj.minutos is not null
                          and coalesce(_pj.estrellas, 0) <> 0)$a$,
$b$       and not exists (select 1 from _pj
                        where _pj.eq_id = c.id and _pj.minutos is not null and _pj.jugo
                       having count(*) filter (where coalesce(_pj.estrellas, 0) <> 0) * 2 > count(*))$b$);
  if nuevo = d then raise exception 'parsear_jornada_ff: no encuentro el filtro de _pj_faltan'; end if;

  -- ...y que club las trae ya completas en la pagina de su partido.
  d := nuevo;
  nuevo := replace(d,
$a$    select array_agg(distinct x.eq_id) into v_llegan
      from _pj x
     where x.match_idx between v_k and v_k + 99
       and x.eq_id = any(v_faltan)
       and x.minutos is not null and coalesce(x.estrellas, 0) <> 0;$a$,
$b$    select array_agg(y.eq_id) into v_llegan
      from (select x.eq_id
              from _pj x
             where x.match_idx between v_k and v_k + 99
               and x.eq_id = any(v_faltan)
               and x.minutos is not null and x.jugo
             group by x.eq_id
            having count(*) filter (where coalesce(x.estrellas, 0) <> 0) * 2 > count(*)) y;$b$);
  if nuevo = d then raise exception 'parsear_jornada_ff: no encuentro el filtro de v_llegan'; end if;
  execute nuevo;
end $$;
