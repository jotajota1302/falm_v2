-- Un partido adelantado ya no deja a sus clubes fuera de la jornada.
--
-- Diciembre 2026: el Real Sociedad - Real Madrid y el Barcelona - Atletico de
-- la jornada 23 de LaLiga (nuestra J19, febrero) se juegan el 2/12. Con la regla
-- de la J2 (partido-fuera-de-plazo) esos cuatro clubes quedaban BLOQUEADOS: 83
-- jugadores de las diez plantillas sin poder jugar la J19.
--
-- Pero Alineacion deja mandar el once de cualquier jornada futura, y el
-- congelado por jugador ya existe: cuando empieza su partido no se le puede
-- meter ni quitar. Asi que basta con que el manager mande el once de la J19
-- antes del partido; lo que haya puesto de esos clubes se queda fijo y el resto
-- lo cambia hasta febrero. Decidido por el usuario el 2026-11-30, y tambien:
-- el congelado cuenta aunque luego deje de ser suyo (vale el que estaba al
-- mandarlo).
--
-- Tres cambios:
--  1. El bloqueo queda solo para lo jugado antes de que existiera la liga
--     (antes del cierre de su primera jornada): el Real Sociedad - Celta de la J2.
--  2. falm.activos_adelantados(jornada): jugadores cuyo partido se jugo antes de
--     que abriera esa jornada. Nadie los pudo elegir despues de jugar, asi que la
--     herencia, el completado y el once de oficio no los meten: solo cuenta quien
--     los mando a tiempo.
--  3. heredar_alineaciones, completar_once y generar_alineacion_defecto los
--     excluyen igual que a los bloqueados.

create or replace function falm.activos_adelantados(p_jornada_falm uuid)
returns setof uuid
language sql stable
as $$
  with jf as (
    select id, numero, competicion_id from falm.jornada_falm where id = p_jornada_falm
  ), abre as (
    select max(j2.fecha_cierre) as f
      from falm.jornada_falm j2 join jf on j2.competicion_id = jf.competicion_id
     where j2.numero < jf.numero
  ), clubes as (
    select distinct eq.equipo
      from falm.mapeo_jornada mj
      join falm.partido_lfp p on p.jornada_lfp_id = mj.jornada_lfp_id
      cross join lateral (values (p.local_id), (p.visitante_id)) as eq(equipo)
      cross join abre
     where mj.jornada_falm_id = p_jornada_falm
       and p.fecha < abre.f
       and p.fecha <= now()
  )
  select a.id
    from falm.activo a
    left join falm.jugador_lfp jl on jl.id = a.jugador_lfp_id
   where coalesce(jl.equipo_lfp_id, a.equipo_lfp_id) in (select equipo from clubes);
$$;

grant execute on function falm.activos_adelantados(uuid) to authenticated;

create or replace function falm.recalcular_bloqueos(p_temporada uuid default null::uuid)
returns integer
language plpgsql
as $function$
declare v_temp uuid; v_n int; v_inicio timestamptz;
begin
  v_temp := coalesce(p_temporada, (select id from falm.temporada where activa order by created_at desc limit 1));

  delete from falm.jornada_lfp_bloqueo b using falm.jornada_lfp jl
   where jl.id = b.jornada_lfp_id and jl.temporada_id = v_temp;

  -- Solo queda fuera lo jugado antes de que existiera la liga (cierre de su
  -- primera jornada): entonces nadie pudo alinear a nadie. Un partido adelantado
  -- de una jornada lejana ya no: Alineacion deja mandar el once de cualquier
  -- jornada y el congelado fija lo que se mando antes del partido
  -- (partido_adelantado_se_alinea_antes.sql).
  select min(jf.fecha_cierre) into v_inicio
    from falm.jornada_falm jf
    join falm.competicion c on c.id = jf.competicion_id and c.tipo = 'LIGA'
    join falm.mapeo_jornada mj on mj.jornada_falm_id = jf.id
    join falm.jornada_lfp jl on jl.id = mj.jornada_lfp_id and jl.temporada_id = v_temp;

  insert into falm.jornada_lfp_bloqueo (jornada_lfp_id, equipo_lfp_id)
  select jl.id, eq.equipo
    from falm.jornada_lfp jl
    join falm.mapeo_jornada mj on mj.jornada_lfp_id = jl.id
    join falm.jornada_falm jf on jf.id = mj.jornada_falm_id
    join falm.competicion c on c.id = jf.competicion_id and c.tipo = 'LIGA'
    join falm.partido_lfp p on p.numero_jornada = jl.numero
    cross join lateral (values (p.local_id), (p.visitante_id)) as eq(equipo)
   where jl.temporada_id = v_temp
     and p.fecha < v_inicio
  on conflict do nothing;

  get diagnostics v_n = row_count;
  return v_n;
end $function$;

-- 3. Sobre la definicion viva: donde se excluia a los BLOQUEADOS, tambien a los
--    adelantados. Falla si el texto ya no esta, para no aplicarlo a ciegas.
do $$
declare f text; d text; nuevo text; arg text;
begin
  foreach f in array array['heredar_alineaciones', 'completar_once', 'generar_alineacion_defecto'] loop
    select pg_get_functiondef(p.oid) into d
      from pg_proc p join pg_namespace n on n.oid = p.pronamespace
     where n.nspname = 'falm' and p.proname = f;
    arg := case f when 'heredar_alineaciones' then 'p_jornada'
                  when 'completar_once' then 'v_jor'
                  else 'v_jornada' end;
    nuevo := replace(d,
      format('select ne.activo_id from falm.activos_no_editables(%s) ne where ne.motivo = ''BLOQUEADO'')', arg),
      format('select ne.activo_id from falm.activos_no_editables(%s) ne where ne.motivo = ''BLOQUEADO''
                 union select falm.activos_adelantados(%s))', arg, arg));
    if nuevo = d then
      raise exception '% no tiene el filtro de bloqueados esperado', f;
    end if;
    execute nuevo;
  end loop;
end $$;

select falm.recalcular_bloqueos();
