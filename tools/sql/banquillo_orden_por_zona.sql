-- Un orden del banquillo POR ZONA, y no uno solo para todo el banquillo.
--
-- La pantalla pregunta "si falla un defensa, quien entra?" zona por zona y numera
-- cada una, pero se guardaba una unica lista: `orden`. Con un suplente en dos
-- zonas no se podia ser primero en defensa y segundo en medios, y mover a uno en
-- una zona movia a otros en la otra sin avisar (KALIKENOS, J12, 2026-12-12).
--
-- `orden_linea` guarda el puesto en cada zona: {"DEFENSA":1,"MEDIO":2}.
--
-- LO YA ENVIADO NO CAMBIA: sin `orden_linea` el once se resuelve como siempre,
-- por `orden`. Las jornadas jugadas se calculan al vuelo con once_resuelto, asi
-- que tocarles la regla moveria resultados cerrados.
--
-- Reparto cuando hay `orden_linea`:
--   1. se tapan todos los huecos que se pueda;
--   2. a igualdad, entran los mejor colocados en cada zona;
--   3. si sigue empatado, cada uno en su posicion de verdad.
-- Con un hueco solo, es sencillamente el primero de esa zona que juega.
--
-- OJO: el reparto, once_resuelto y guardar_alineacion de aqui los sustituye
-- banquillo_criterio.sql, del mismo dia.
--
-- Respaldo antes: select falm.respaldo_crear('antes-de-banquillo-por-zona');

begin;

alter table falm.alineacion_activo add column if not exists orden_linea jsonb;
comment on column falm.alineacion_activo.orden_linea is
  'Suplentes: puesto en cada zona que cubren, {"DEFENSA":1,"MEDIO":2}. Nulo = enviada antes del cambio, manda orden.';

-- Reparte suplentes entre huecos. Solo hace cuentas: no lee ninguna tabla.
--   p_huecos: {"DEFENSA":1,"MEDIO":2}, cuantos huecos hay en cada zona
--   p_supl:   [{"k":1,"pos":"MEDIO","ord":{"DEFENSA":1,"MEDIO":2}}, ...], los
--             disponibles, en el orden general del banquillo
-- Devuelve quien entra y por que zona. Cada suplente se apunta a UNA de sus
-- zonas y en cada zona pasan los mejor colocados; se prueban todos los repartos.
-- Son pocos: con dos por zona, como mucho nueve.
create or replace function falm._reparto_banquillo(p_huecos jsonb, p_supl jsonb)
returns table (k int, linea text)
language sql immutable
set search_path to 'public', 'falm'
as $function$
  with recursive s as (
    select row_number() over (order by t.n) as i, (t.e->>'k')::int as k, t.e->>'pos' as pos, t.e->'ord' as ord
      from jsonb_array_elements(p_supl) with ordinality t(e, n)
     where exists (select 1 from jsonb_object_keys(t.e->'ord') z
                    where coalesce((p_huecos->>z)::int, 0) > 0)
  ),
  op as (
    select s.i, s.k, s.pos, z.key as linea, z.value::int as puesto,
           array_position(array['DEFENSA','MEDIO','DELANTERO'], z.key) as nl
      from s cross join lateral jsonb_each_text(s.ord) z
     where coalesce((p_huecos->>z.key)::int, 0) > 0
  ),
  rep as (
    select 0::bigint as i, array[]::int[] as nls
    union all
    select op.i, rep.nls || op.nl from rep join op on op.i = rep.i + 1
  ),
  todos as (select nls from rep where i = (select count(*) from s)),
  entra as (
    select t.nls, op.k, op.linea, op.puesto, (op.linea = op.pos) as suya,
           row_number() over (partition by t.nls, op.linea order by op.puesto, op.i) as turno
      from todos t join op on op.nl = t.nls[op.i]
  ),
  dentro as (
    select * from entra where turno <= (p_huecos->>entra.linea)::int
  ),
  mejor as (
    select nls from dentro group by nls
     order by count(*) desc, sum(puesto), count(*) filter (where suya) desc, nls
     limit 1
  )
  select d.k, d.linea from dentro d join mejor m on m.nls = d.nls;
$function$;
revoke all on function falm._reparto_banquillo(jsonb, jsonb) from public, anon;
grant execute on function falm._reparto_banquillo(jsonb, jsonb) to authenticated, service_role;

-- === funciones

CREATE OR REPLACE FUNCTION falm.once_resuelto(p_ali uuid)
 RETURNS TABLE(activo_id uuid, rol text, pos text, orden integer, lineas text[], jugo boolean, puntos numeric, cuenta boolean, entra_por uuid, hueco text, pendiente boolean)
 LANGUAGE plpgsql
 STABLE
 SET search_path TO 'public', 'falm'
AS $function$
declare
  v_jor uuid;
  vac_pos text[] := array[]::text[];
  vac_act uuid[] := array[]::uuid[];
  vac_used boolean[] := array[]::boolean[];
  r record; i int; v_cuenta boolean; v_entra uuid; v_hueco text;
  v_por_zona boolean; v_supl jsonb := '[]'::jsonb; v_huecos jsonb;
begin
  select jornada_falm_id into v_jor from falm.alineacion where id = p_ali;
  -- Enviada con un orden por zona, o de antes, con uno para todo el banquillo.
  select exists (select 1 from falm.alineacion_activo aa
                  where aa.alineacion_id = p_ali and aa.orden_linea is not null) into v_por_zona;
  for r in
    with clubq as (
      select aa.activo_id, aa.rol::text rol, aa.lineas, aa.orden, aa.orden_linea,
        case when a.tipo='DEFENSA' then 'PORTERO' else jl.posicion::text end as pos,
        coalesce(jl.equipo_lfp_id, a.equipo_lfp_id) as club_id
      from falm.alineacion_activo aa
      join falm.activo a on a.id=aa.activo_id
      left join falm.jugador_lfp jl on jl.id=a.jugador_lfp_id
      where aa.alineacion_id=p_ali
    )
    select q.activo_id, q.rol, q.lineas, q.orden, q.pos, q.orden_linea,
      coalesce(ap.puntos,0) as puntos, (ap.activo_id is not null) as jugo,
      (
        -- su partido se jugo antes de que abriera la jornada: no juega en ella
        not exists (
          select 1 from falm.mapeo_jornada mj
          join falm.jornada_lfp_bloqueo b on b.jornada_lfp_id = mj.jornada_lfp_id
          where mj.jornada_falm_id = v_jor and b.equipo_lfp_id = q.club_id
        )
        and (
          -- su partido aun no ha acabado
          exists (
            select 1 from falm.mapeo_jornada mj
            join falm.partido_lfp pa on pa.jornada_lfp_id = mj.jornada_lfp_id
            where mj.jornada_falm_id = v_jor
              and q.club_id in (pa.local_id, pa.visitante_id)
              and pa.goles_local is null
          )
          -- o acabo pero todavia no hay ni una nota de su club
          or not exists (
            select 1 from falm.mapeo_jornada mj
            join falm.puntuacion pu on pu.jornada_lfp_id = mj.jornada_lfp_id
            join falm.activo a2 on a2.id = pu.activo_id and a2.tipo = 'JUGADOR'
            join falm.jugador_lfp j2 on j2.id = a2.jugador_lfp_id
            where mj.jornada_falm_id = v_jor and j2.equipo_lfp_id = q.club_id
          )
        )
      ) as pendiente
    from clubq q
    left join lateral (
      select p.activo_id, sum(p.puntos) puntos
      from falm.mapeo_jornada mj join falm.puntuacion p on p.jornada_lfp_id=mj.jornada_lfp_id
      where mj.jornada_falm_id=v_jor and p.activo_id = q.activo_id
        -- las notas de un partido jugado antes de que abriera no cuentan
        and not exists (select 1 from falm.jornada_lfp_bloqueo b
                         where b.jornada_lfp_id = p.jornada_lfp_id and b.equipo_lfp_id = q.club_id)
      group by p.activo_id
    ) ap on true
    order by (q.rol='TITULAR') desc, q.orden
  loop
    v_cuenta := false; v_entra := null; v_hueco := null;
    if r.rol='TITULAR' then
      if r.jugo then
        v_cuenta := true;
      -- El hueco solo se abre cuando ya se sabe que no jugo: mientras este pendiente,
      -- su sitio sigue siendo suyo.
      elsif r.pos in ('DEFENSA','MEDIO','DELANTERO') and not r.pendiente then
        vac_pos := vac_pos || r.pos;
        vac_act := vac_act || r.activo_id;
        vac_used := vac_used || false;
      end if;
    elsif v_por_zona then
      -- Con un orden por zona hay que verlos a todos antes de repartir: se
      -- apuntan aqui y se resuelven al acabar.
      v_supl := v_supl || jsonb_build_array(jsonb_build_object(
        'k', jsonb_array_length(v_supl) + 1, 'id', r.activo_id, 'pos', r.pos, 'orden', r.orden,
        'lineas', to_jsonb(r.lineas), 'jugo', r.jugo, 'puntos', r.puntos, 'pendiente', r.pendiente,
        'ord', coalesce(r.orden_linea, (select jsonb_object_agg(l, r.orden) from unnest(r.lineas) l), '{}'::jsonb)));
      continue;
    else -- SUPLENTE de antes del cambio: un solo orden para todo el banquillo
      -- El que jugo tapa el primer hueco libre de sus lineas. El que aun esta
      -- pendiente lo guarda: no cuenta, pero el siguiente del banquillo no puede
      -- quitarselo hasta que se sepa si juega.
      if (r.jugo or r.pendiente) and coalesce(array_length(vac_pos,1),0) > 0 then
        for i in 1 .. array_length(vac_pos,1) loop
          if not vac_used[i] and vac_pos[i] = any(coalesce(r.lineas, array[]::text[])) then
            vac_used[i] := true;
            -- El que lo guarda dice que hueco es (para encenderlo en pantalla),
            -- pero ni cuenta ni entra por nadie hasta que juegue.
            v_hueco := vac_pos[i];
            if r.jugo then
              v_cuenta := true; v_entra := vac_act[i];
            end if;
            exit;
          end if;
        end loop;
      end if;
    end if;
    activo_id := r.activo_id; rol := r.rol; pos := r.pos; orden := r.orden;
    lineas := r.lineas; jugo := r.jugo; puntos := r.puntos;
    cuenta := v_cuenta; entra_por := v_entra; hueco := v_hueco;
    pendiente := r.pendiente;
    return next;
  end loop;

  if not v_por_zona then return; end if;

  select coalesce(jsonb_object_agg(h.p, h.n), '{}'::jsonb) into v_huecos
    from (select v.p, count(*) n from unnest(vac_pos) v(p) group by v.p) h;

  for r in
    with s as (select e from jsonb_array_elements(v_supl) e)
    select (s.e->>'id')::uuid as activo_id, s.e->>'pos' as pos, (s.e->>'orden')::int as orden,
           case when jsonb_typeof(s.e->'lineas') = 'array'
                then array(select jsonb_array_elements_text(s.e->'lineas')) end as lineas,
           (s.e->>'jugo')::boolean as jugo, (s.e->>'puntos')::numeric as puntos,
           (s.e->>'pendiente')::boolean as pendiente, t.linea
      from s
      -- El que aun esta pendiente tambien entra en el reparto: guarda el hueco
      -- sin sumar, y el siguiente no se lo quita hasta que se sepa si juega.
      left join falm._reparto_banquillo(v_huecos, coalesce(
             (select jsonb_agg(x.e order by (x.e->>'k')::int) from s x
               where (x.e->>'jugo')::boolean or (x.e->>'pendiente')::boolean), '[]'::jsonb)) t
        on t.k = (s.e->>'k')::int
     order by (s.e->>'k')::int
  loop
    v_cuenta := false; v_entra := null; v_hueco := null;
    if r.linea is not null then
      for i in 1 .. array_length(vac_pos, 1) loop
        if not vac_used[i] and vac_pos[i] = r.linea then
          vac_used[i] := true;
          v_hueco := r.linea;
          if r.jugo then v_cuenta := true; v_entra := vac_act[i]; end if;
          exit;
        end if;
      end loop;
    end if;
    activo_id := r.activo_id; rol := 'SUPLENTE'; pos := r.pos; orden := r.orden;
    lineas := r.lineas; jugo := r.jugo; puntos := r.puntos;
    cuenta := v_cuenta; entra_por := v_entra; hueco := v_hueco;
    pendiente := r.pendiente;
    return next;
  end loop;
end $function$;

CREATE OR REPLACE FUNCTION falm.guardar_alineacion(p_equipo uuid, p_jornada uuid, p_formacion text, p_jugadores jsonb, p_enfrentamiento uuid DEFAULT NULL::uuid)
 RETURNS void
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public', 'falm'
AS $function$
declare v_inf jsonb; v_plantilla int; v_ali uuid; v_cierre timestamptz; v_msg text; v_enfs uuid[]; v_enf uuid;
begin
  if auth.uid() is not null then
    if not (falm.es_mi_equipo(p_equipo) or falm.es_admin()) then
      raise exception 'Solo puedes cambiar la alineacion de tu equipo';
    end if;
  elsif coalesce(auth.role(), '') in ('anon', 'authenticated') then
    raise exception 'Hay que identificarse para mandar una alineacion';
  end if;
  perform set_config('falm.guardando', '1', true);

  -- Despues de fichar se pasa de 23, y hasta liberar a uno no se alinea: la
  -- baja la decide el manager, pero tiene que decidirla.
  v_inf := falm.infracciones_plantilla(p_equipo);
  if (v_inf->>'bloquea')::boolean then
    raise exception '%', v_inf->>'aviso';
  end if;

  select fecha_cierre into v_cierre from falm.jornada_falm where id = p_jornada;
  if v_cierre is not null and v_cierre <= now() and not falm.es_admin() then
    raise exception 'La jornada ya esta cerrada (cerro el %)', to_char(v_cierre at time zone 'Europe/Madrid','DD/MM HH24:MI');
  end if;

  if p_enfrentamiento is not null then
    select array[e.id] into v_enfs from falm.enfrentamiento e
     where e.id = p_enfrentamiento and e.jornada_falm_id = p_jornada
       and p_equipo in (e.equipo_local_id, e.equipo_visitante_id);
    if v_enfs is null then
      raise exception 'Ese partido no es de tu equipo en esta jornada';
    end if;
  else
    select array_agg(e.id order by e.id) into v_enfs from falm.enfrentamiento e
     where e.jornada_falm_id = p_jornada
       and p_equipo in (e.equipo_local_id, e.equipo_visitante_id);
  end if;
  if coalesce(array_length(v_enfs, 1), 0) = 0 then
    raise exception 'Tu equipo no juega esta jornada';
  end if;

  select string_agg(coalesce(jl.nombre, el.nombre), ', ') into v_msg
  from jsonb_array_elements(p_jugadores) j
  join falm.activos_no_editables(p_jornada) ne on ne.activo_id = (j->>'activo')::uuid and ne.motivo = 'BLOQUEADO'
  join falm.activo a on a.id = ne.activo_id
  left join falm.jugador_lfp jl on jl.id = a.jugador_lfp_id
  left join falm.equipo_lfp el on el.id = a.equipo_lfp_id
  where j->>'rol' is not null;
  if v_msg is not null then
    raise exception 'Estos jugadores no se pueden alinear esta jornada, su partido se jugo fuera de plazo: %', v_msg;
  end if;

  with prev as (
    select aa.activo_id, aa.rol from falm.alineacion a
    join falm.alineacion_activo aa on aa.alineacion_id = a.id
    where a.equipo_falm_id = p_equipo and a.enfrentamiento_id = v_enfs[1]
  ), nuevo as (
    select (j->>'activo')::uuid as activo_id, (j->>'rol')::falm.rol_alineacion as rol
    from jsonb_array_elements(p_jugadores) j where j->>'rol' is not null
  ), cong as (select activo_id from falm.activos_no_editables(p_jornada) where motivo = 'CONGELADO')
  select string_agg(coalesce(jl.nombre, el.nombre) ||
           case when p.activo_id is null then ' (no se puede meter, ya ha jugado)'
                when n.activo_id is null then ' (no se puede quitar, ya ha jugado)'
                else ' (ya ha jugado)' end, ', ') into v_msg
  from prev p full outer join nuevo n on n.activo_id = p.activo_id
  join cong on cong.activo_id = coalesce(p.activo_id, n.activo_id)
  join falm.activo a on a.id = coalesce(p.activo_id, n.activo_id)
  left join falm.jugador_lfp jl on jl.id = a.jugador_lfp_id
  left join falm.equipo_lfp el on el.id = a.equipo_lfp_id
  where p.activo_id is null or n.activo_id is null or p.rol is distinct from n.rol;
  if v_msg is not null then raise exception 'No se puede cambiar a: %', v_msg; end if;

  with t as (
    select case when a.tipo = 'DEFENSA' then 'PORTERO' else jl.posicion::text end as pos
      from jsonb_array_elements(p_jugadores) j
      join falm.activo a on a.id = (j->>'activo')::uuid
      left join falm.jugador_lfp jl on jl.id = a.jugador_lfp_id
     where j->>'rol' = 'TITULAR'
  ), c as (
    select count(*) as tot, count(*) filter (where pos='PORTERO') as por,
           count(*) filter (where pos='DEFENSA') as def, count(*) filter (where pos='MEDIO') as med,
           count(*) filter (where pos='DELANTERO') as del from t
  ), f as (
    select split_part(p_formacion,'-',1)::int as fdef, split_part(p_formacion,'-',2)::int as fmed,
           split_part(p_formacion,'-',3)::int as fdel
  )
  select case
    when c.tot <> 11 then format('El once necesita 11 titulares y tiene %s', c.tot)
    when c.por <> 1 then format('Hace falta una porteria y hay %s', c.por)
    when c.def <> f.fdef then format('La formacion %s pide %s defensas y hay %s', p_formacion, f.fdef, c.def)
    when c.med <> f.fmed then format('La formacion %s pide %s medios y hay %s', p_formacion, f.fmed, c.med)
    when c.del <> f.fdel then format('La formacion %s pide %s delanteros y hay %s', p_formacion, f.fdel, c.del)
  end into v_msg from c, f;
  if v_msg is not null then raise exception '%', v_msg; end if;

  -- Dos suplentes por zona como mucho: hasta ahora solo lo miraba la pantalla.
  select string_agg(z.l, ', ') into v_msg from (
    select l from jsonb_array_elements(p_jugadores) j
     cross join lateral jsonb_array_elements_text(
       case when jsonb_typeof(j->'lineas') = 'array' then j->'lineas' else '[]'::jsonb end) l
     where j->>'rol' = 'SUPLENTE'
     group by l having count(*) > 2) z;
  if v_msg is not null then raise exception 'Como mucho dos suplentes por zona: sobran en %', v_msg; end if;

  foreach v_enf in array v_enfs loop
    insert into falm.alineacion(equipo_falm_id, jornada_falm_id, formacion, enfrentamiento_id)
      values (p_equipo, p_jornada, p_formacion::falm.formacion, v_enf)
    on conflict (equipo_falm_id, enfrentamiento_id)
      do update set formacion = excluded.formacion, origen = 'MANAGER', updated_at = now()
    returning id into v_ali;

    delete from falm.alineacion_activo where alineacion_id = v_ali;
    insert into falm.alineacion_activo(alineacion_id, activo_id, rol, lineas, orden, orden_linea)
    select v_ali, (j->>'activo')::uuid, (j->>'rol')::falm.rol_alineacion,
      case when jsonb_typeof(j->'lineas')='array' then array(select jsonb_array_elements_text(j->'lineas')) else null end,
      coalesce((j->>'orden')::int, (row_number() over ())::int),
      -- El puesto en cada zona que cubre. Una pestaña sin recargar no lo manda:
      -- queda nulo y ese once se resuelve como lo enseñaba, por `orden`.
      case when j->>'rol' = 'SUPLENTE' and jsonb_typeof(j->'orden_linea') = 'object'
                 and jsonb_typeof(j->'lineas') = 'array' then
        (select jsonb_object_agg(l, coalesce((j->'orden_linea'->>l)::int, (j->>'orden')::int, 9))
           from jsonb_array_elements_text(j->'lineas') l) end
    from jsonb_array_elements(p_jugadores) j where j->>'rol' is not null;
  end loop;
end $function$;

-- Quien hereda el once hereda tambien el orden de cada zona.
CREATE OR REPLACE FUNCTION falm.heredar_alineaciones(p_jornada uuid)
 RETURNS integer
 LANGUAGE plpgsql
AS $function$
declare
  v_comp uuid; v_num int; v_ant uuid; v_nueva uuid; r record;
  v_count int := 0; v_tit int;
begin
  select competicion_id, numero into v_comp, v_num from falm.jornada_falm where id = p_jornada;

  for r in
    select e.id as enf, v.eq as equipo_id
      from falm.enfrentamiento e
      cross join lateral (values (e.equipo_local_id), (e.equipo_visitante_id)) as v(eq)
     where e.jornada_falm_id = p_jornada
       and not exists (select 1 from falm.alineacion a
                        where a.equipo_falm_id = v.eq and a.enfrentamiento_id = e.id)
  loop
    select a.id into v_ant
      from falm.alineacion a
     where a.equipo_falm_id = r.equipo_id and a.jornada_falm_id = p_jornada
     order by (a.origen = 'MANAGER') desc, a.updated_at desc limit 1;

    if v_ant is null then
      select a.id into v_ant
      from falm.alineacion a
      join falm.jornada_falm jf on jf.id = a.jornada_falm_id
      where a.equipo_falm_id = r.equipo_id and jf.competicion_id = v_comp and jf.numero < v_num
      order by jf.numero desc, a.updated_at desc limit 1;
    end if;

    v_tit := 0;

    if v_ant is not null then
      insert into falm.alineacion (equipo_falm_id, jornada_falm_id, formacion, origen, enfrentamiento_id)
      select r.equipo_id, p_jornada, formacion, 'HEREDADA', r.enf from falm.alineacion where id = v_ant
      returning id into v_nueva;

      insert into falm.alineacion_activo (alineacion_id, activo_id, rol, lineas, orden, orden_linea)
      select v_nueva, aa.activo_id, aa.rol, aa.lineas, aa.orden, aa.orden_linea
      from falm.alineacion_activo aa
      where aa.alineacion_id = v_ant
        and aa.activo_id not in (
          select ne.activo_id from falm.activos_no_editables(p_jornada) ne where ne.motivo = 'BLOQUEADO'
                 union select falm.activos_adelantados(p_jornada))
        and exists (
          select 1 from falm.plantilla pl
           where pl.activo_id = aa.activo_id and pl.equipo_falm_id = r.equipo_id
             and pl.fecha_baja is null);

      v_tit := falm.completar_once(v_nueva);
    end if;

    if v_tit <> 11 then
      v_tit := falm.generar_alineacion_defecto(r.equipo_id, r.enf);
    end if;

    v_count := v_count + 1;
  end loop;

  return v_count;
end $function$;

commit;
