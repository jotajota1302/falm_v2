-- El criterio del banquillo, dicho por el gestor el 2026-12-13, y que se cumpla
-- en la base de datos y no solo en la pantalla.
--
--   - dos suplentes por zona como mucho, y un jugador puede estar en las tres;
--   - se tapan los huecos por zonas, en este orden: defensa, medio, delantero.
--     En cada una entra el primero de su cola que haya jugado y no este ya dentro;
--   - ninguna entrada posible puede dejar una formacion que no existe. Se mira al
--     enviar: si puede pasar, el once no se guarda.
--
-- Sustituye al reparto de banquillo_orden_por_zona.sql, que buscaba tapar el
-- maximo de huecos. Comprobado antes de aplicarlo: los 130 onces de las jornadas
-- 1 a 12 ya se habian resuelto igual que con esta regla.
--
-- De paso cierra tres huecos de guardar_alineacion: alinear a quien no es tuyo,
-- mandar una zona que no existe y mover en el banquillo a quien ya ha jugado.
--
-- Respaldo antes: select falm.respaldo_crear('antes-de-criterio-banquillo');

begin;

create or replace function falm._reparto_banquillo(p_huecos jsonb, p_supl jsonb)
returns table (k int, linea text)
language plpgsql immutable
set search_path to 'public', 'falm'
as $function$
declare v_dentro int[] := '{}'; v_n int; z text; s record;
begin
  foreach z in array array['DEFENSA','MEDIO','DELANTERO'] loop
    v_n := coalesce((p_huecos->>z)::int, 0);
    continue when v_n = 0;
    for s in
      select (e->>'k')::int as num from jsonb_array_elements(p_supl) e
       where e->'ord' ? z order by (e->'ord'->>z)::int, (e->>'k')::int
    loop
      exit when v_n = 0;
      continue when s.num = any(v_dentro);
      v_dentro := v_dentro || s.num;
      v_n := v_n - 1;
      k := s.num; linea := z;
      return next;
    end loop;
  end loop;
end $function$;

-- Prueba todas las bajas y todos los suplentes que podrian haber jugado, y dice
-- el primer caso en que el equipo queda en una formacion que no existe. Un equipo
-- incompleto vale si cabe en alguna permitida. Con mas de dos bajas en una zona
-- no entra nadie mas, asi que no hace falta mirar mas alla.
create or replace function falm._formacion_indebida(p_formacion text, p_supl jsonb)
returns text
language plpgsql stable
set search_path to 'public', 'falm'
as $function$
declare
  v_n int := jsonb_array_length(p_supl);
  v_base int[] := array[split_part(p_formacion,'-',1)::int, split_part(p_formacion,'-',2)::int, split_part(p_formacion,'-',3)::int];
  v_hay jsonb; v_q int[]; m int; hd int; hm int; hf int;
begin
  -- Si cada uno cubre solo su posicion, la formacion no puede cambiar.
  if not exists (select 1 from jsonb_array_elements(p_supl) e, jsonb_object_keys(e->'ord') z
                  where z <> e->>'pos') then return null; end if;
  for m in 1 .. (1 << v_n) - 1 loop
    select jsonb_agg(e.v order by e.n) into v_hay
      from jsonb_array_elements(p_supl) with ordinality e(v, n) where (m >> (e.n::int - 1)) & 1 = 1;
    for hd in 0 .. least(2, v_base[1]) loop for hm in 0 .. least(2, v_base[2]) loop for hf in 0 .. least(2, v_base[3]) loop
      continue when hd + hm + hf = 0;
      select array[v_base[1] - hd + count(*) filter (where e->>'pos' = 'DEFENSA'),
                   v_base[2] - hm + count(*) filter (where e->>'pos' = 'MEDIO'),
                   v_base[3] - hf + count(*) filter (where e->>'pos' = 'DELANTERO')] into v_q
        from falm._reparto_banquillo(jsonb_build_object('DEFENSA',hd,'MEDIO',hm,'DELANTERO',hf), v_hay) t
        join jsonb_array_elements(v_hay) e on (e->>'k')::int = t.k;
      if not exists (select 1 from unnest(enum_range(null::falm.formacion)) f
                      where v_q[1] <= split_part(f::text,'-',1)::int and v_q[2] <= split_part(f::text,'-',2)::int
                        and v_q[3] <= split_part(f::text,'-',3)::int) then
        return array_to_string(v_q, '-');
      end if;
    end loop; end loop; end loop;
  end loop;
  return null;
end $function$;

-- Que le pasa a lo que se quiere guardar. Nulo si esta bien.
create or replace function falm._banquillo_mal(p_equipo uuid, p_jornada uuid, p_enf uuid, p_formacion text, p_jugadores jsonb)
returns text
language plpgsql stable
set search_path to 'public', 'falm'
as $function$
declare v_msg text; v_supl jsonb;
begin
  -- Repetido: contaria dos veces.
  select string_agg(x.a, ', ') into v_msg from (
    select j->>'activo' a from jsonb_array_elements(p_jugadores) j where j->>'rol' is not null
     group by 1 having count(*) > 1) x;
  if v_msg is not null then return 'Hay un jugador puesto dos veces'; end if;

  -- De tu plantilla, salvo el que ya jugo con este once y luego se fue.
  select string_agg(coalesce(jl.nombre, el.nombre, '?'), ', ') into v_msg
    from jsonb_array_elements(p_jugadores) j
    left join falm.activo a on a.id = (j->>'activo')::uuid
    left join falm.jugador_lfp jl on jl.id = a.jugador_lfp_id
    left join falm.equipo_lfp el on el.id = a.equipo_lfp_id
   where j->>'rol' is not null
     and not exists (select 1 from falm.plantilla p
                      where p.activo_id = (j->>'activo')::uuid and p.equipo_falm_id = p_equipo and p.fecha_baja is null)
     and not (exists (select 1 from falm.alineacion al join falm.alineacion_activo aa on aa.alineacion_id = al.id
                       where al.equipo_falm_id = p_equipo and al.enfrentamiento_id = p_enf and aa.activo_id = (j->>'activo')::uuid)
              and exists (select 1 from falm.activos_no_editables(p_jornada) ne
                           where ne.activo_id = (j->>'activo')::uuid and ne.motivo = 'CONGELADO'));
  if v_msg is not null then return 'No son de tu plantilla: ' || v_msg; end if;

  if exists (select 1 from jsonb_array_elements(p_jugadores) j
              where j->>'rol' = 'SUPLENTE'
                and (coalesce(jsonb_typeof(j->'lineas'), '') <> 'array' or j->'lineas' = '[]'::jsonb
                     or not (j->'lineas' <@ '["DEFENSA","MEDIO","DELANTERO"]'::jsonb))) then
    return 'Cada suplente tiene que cubrir defensa, medio o delantero';
  end if;

  -- Un portero o una porteria no tapan huecos de campo.
  if exists (select 1 from jsonb_array_elements(p_jugadores) j
               left join falm.activo a on a.id = (j->>'activo')::uuid
               left join falm.jugador_lfp jl on jl.id = a.jugador_lfp_id
              where j->>'rol' = 'SUPLENTE'
                and coalesce(jl.posicion::text, '') not in ('DEFENSA','MEDIO','DELANTERO')) then
    return 'De suplente solo pueden ir defensas, medios y delanteros';
  end if;

  -- Dos en el mismo puesto de una zona: no se sabria quien entra antes.
  if exists (select 1 from jsonb_array_elements(p_jugadores) j
              cross join lateral jsonb_array_elements_text(
                case when j->>'rol' = 'SUPLENTE' then j->'lineas' else '[]'::jsonb end) l
              group by l
             having count(*) <> count(distinct coalesce((j->'orden_linea'->>l)::int, (j->>'orden')::int))) then
    return 'Cada suplente necesita un puesto distinto en su zona';
  end if;

  select string_agg(z.l, ', ') into v_msg from (
    select l from jsonb_array_elements(p_jugadores) j
     cross join lateral jsonb_array_elements_text(
       case when j->>'rol' = 'SUPLENTE' then j->'lineas' else '[]'::jsonb end) l
     group by l having count(*) > 2) z;
  if v_msg is not null then return 'Como mucho dos suplentes por zona: sobran en ' || v_msg; end if;

  -- Contra lo que ya haya en ESTE partido: en una doble hay dos onces y pueden ser
  -- distintos. Si en este aun no hay ninguno, vale el mismo que el del otro, que es
  -- lo que heredaria.
  if exists (select 1 from falm.alineacion al where al.equipo_falm_id = p_equipo and al.enfrentamiento_id = p_enf) then

  with prev as (
    select aa.activo_id, aa.rol::text as rol from falm.alineacion al
      join falm.alineacion_activo aa on aa.alineacion_id = al.id
     where al.equipo_falm_id = p_equipo and al.enfrentamiento_id = p_enf
  ), nuevo as (
    select (j->>'activo')::uuid as activo_id, j->>'rol' as rol
      from jsonb_array_elements(p_jugadores) j where j->>'rol' is not null
  )
  select string_agg(coalesce(jl.nombre, el.nombre), ', ') into v_msg
    from prev p full join nuevo n on n.activo_id = p.activo_id
    join falm.activos_no_editables(p_jornada) ne on ne.activo_id = coalesce(p.activo_id, n.activo_id) and ne.motivo = 'CONGELADO'
    join falm.activo a on a.id = ne.activo_id
    left join falm.jugador_lfp jl on jl.id = a.jugador_lfp_id
    left join falm.equipo_lfp el on el.id = a.equipo_lfp_id
   where p.rol is distinct from n.rol;
  if v_msg is not null then return 'No se puede cambiar, ya ha jugado: ' || v_msg; end if;

  -- Quien ya ha jugado su partido adelantado no se mueve de puesto: subirlo o
  -- bajarlo sabiendo lo que ha puntuado seria jugar con ventaja.
  with nuevo as (
    select (j->>'activo')::uuid as activo, l,
           row_number() over (partition by l order by coalesce((j->'orden_linea'->>l)::int, (j->>'orden')::int)) as puesto
      from jsonb_array_elements(p_jugadores) j
     cross join lateral jsonb_array_elements_text(
       case when j->>'rol' = 'SUPLENTE' then j->'lineas' else '[]'::jsonb end) l
  ), viejo as (
    select aa.activo_id as activo, l,
           row_number() over (partition by l order by coalesce((aa.orden_linea->>l)::int, aa.orden)) as puesto
      from falm.alineacion al join falm.alineacion_activo aa on aa.alineacion_id = al.id and aa.rol = 'SUPLENTE'
     cross join lateral unnest(aa.lineas) l
     where al.equipo_falm_id = p_equipo and al.enfrentamiento_id = p_enf
  )
  select string_agg(distinct jl.nombre, ', ') into v_msg
    from nuevo n full join viejo v on v.activo = n.activo and v.l = n.l
    join falm.activos_no_editables(p_jornada) ne on ne.activo_id = coalesce(n.activo, v.activo) and ne.motivo = 'CONGELADO'
    join falm.activo a on a.id = ne.activo_id join falm.jugador_lfp jl on jl.id = a.jugador_lfp_id
   where n.puesto is distinct from v.puesto;
  if v_msg is not null then return 'No se puede mover en el banquillo, ya ha jugado: ' || v_msg; end if;

  end if;

  select jsonb_agg(jsonb_build_object('k', s.n, 'pos', s.pos, 'ord', s.ord) order by s.n) into v_supl
    from (select j.n, jl.posicion::text as pos,
                 (select jsonb_object_agg(l, coalesce((j.v->'orden_linea'->>l)::int, (j.v->>'orden')::int, 9))
                    from jsonb_array_elements_text(j.v->'lineas') l) as ord
            from jsonb_array_elements(p_jugadores) with ordinality j(v, n)
            join falm.activo a on a.id = (j.v->>'activo')::uuid
            join falm.jugador_lfp jl on jl.id = a.jugador_lfp_id
           where j.v->>'rol' = 'SUPLENTE') s;
  v_msg := falm._formacion_indebida(p_formacion, coalesce(v_supl, '[]'::jsonb));
  if v_msg is not null then
    return format('Alineacion indebida: segun quien falle, el equipo podria quedar en %s. Revisa que zonas cubre cada suplente', v_msg);
  end if;
  return null;
end $function$;

revoke all on function falm._reparto_banquillo(jsonb, jsonb), falm._formacion_indebida(text, jsonb),
  falm._banquillo_mal(uuid, uuid, uuid, text, jsonb) from public, anon;
grant execute on function falm._reparto_banquillo(jsonb, jsonb) to authenticated, service_role;

alter table falm.alineacion_activo drop constraint if exists lineas_validas;
alter table falm.alineacion_activo add constraint lineas_validas
  check (lineas is null or (array_position(lineas, null) is null and lineas <@ array['DEFENSA','MEDIO','DELANTERO']));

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
  v_supl jsonb := '[]'::jsonb; v_huecos jsonb;
begin
  select jornada_falm_id into v_jor from falm.alineacion where id = p_ali;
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
    else
      -- SUPLENTE. Hay que verlos a todos antes de repartir: se apuntan aqui y se
      -- resuelven al acabar. Las de antes del 2026-12-13 no traen puesto por
      -- zona: vale el orden general en todas las que cubra.
      v_supl := v_supl || jsonb_build_array(jsonb_build_object(
        'k', jsonb_array_length(v_supl) + 1, 'id', r.activo_id, 'pos', r.pos, 'orden', r.orden,
        'lineas', to_jsonb(r.lineas), 'jugo', r.jugo, 'puntos', r.puntos, 'pendiente', r.pendiente,
        'ord', coalesce(r.orden_linea,
                        (select jsonb_object_agg(l, r.orden) from unnest(r.lineas) l where l is not null),
                        '{}'::jsonb)));
      continue;
    end if;
    activo_id := r.activo_id; rol := r.rol; pos := r.pos; orden := r.orden;
    lineas := r.lineas; jugo := r.jugo; puntos := r.puntos;
    cuenta := v_cuenta; entra_por := v_entra; hueco := v_hueco;
    pendiente := r.pendiente;
    return next;
  end loop;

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

  foreach v_enf in array v_enfs loop
    v_msg := falm._banquillo_mal(p_equipo, p_jornada, v_enf, p_formacion, p_jugadores);
    if v_msg is not null then raise exception '%', v_msg; end if;
  end loop;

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

commit;
