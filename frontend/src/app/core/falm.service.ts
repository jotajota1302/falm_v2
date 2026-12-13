import { Injectable } from '@angular/core';
import { environment } from '../../environments/environment';
import { SupabaseService } from './supabase.service';
import { SeasonService } from './season.service';

/** Fila de la vista falm.v_clasificacion. */
export interface FilaClasificacion {
  competicion_id: string;
  equipo_falm_id: string;
  partidos_jugados: number;
  puntos_clasificacion: number;
  puntos_favor: number;
  puntos_contra: number;
  victorias: number;
  victorias_minimas: number;
  empates: number;
  derrotas_minimas: number;
  derrotas: number;
  posicion: number;
  // nombre del equipo (via join en la query)
  equipo_nombre?: string;
}

export interface Competicion {
  id: string;
  tipo: 'LIGA' | 'CHAMPIONS' | 'CLAUSURA';
  nombre: string;
}

export interface Equipo {
  id: string;
  nombre: string;
  presupuesto: number;
  beneficio?: number;
  /** Correo de contacto que ha dejado el propio equipo; todavía no es el de auth. */
  emailContacto?: string | null;
}

export interface AgendaItem {
  enfrentamiento_id: string; jornada_id: string; numero: number; fecha: string;
  comp: 'LIGA' | 'CHAMPIONS' | 'CLAUSURA';
  rival_id: string; rival: string; es_local: boolean;
  mis_puntos: number | null; rival_puntos: number | null;
  /** Todos los partidos de esa jornada: dos si es doble, uno el resto de las veces. */
  rivales?: AgendaItem[];
}
export interface Agenda { proximo: AgendaItem | null; en_juego: AgendaItem | null; ultimo: AgendaItem | null; }

export interface PorteroClub { id: number | null; nombre: string; foto: string | null; }

export interface ItemPlantilla {
  activo_id: string;
  tipo: 'JUGADOR' | 'DEFENSA';
  posicion: 'PORTERO' | 'DEFENSA' | 'MEDIO' | 'DELANTERO';
  nombre: string;       // jugador real o "Portería <Club>" para porteros virtuales
  club: string;         // equipo LFP
  precio: number;
  club_id?: string;
  foto?: string | null;
  escudo?: string | null;
  ext_id?: number | null;
}

export interface PremioItem {
  tipo: string;
  posicion: number;
  importe: number;
  pagado: boolean;
  concepto: string;     // "Jornada N" o nombre de competición
}

/** Un premio cobrado, con lo necesario para explicarlo. */
export interface PremioDetalle {
  equipo: string;
  tipo: string;
  jornada: number | null;      // premio de jornada
  competicion: string | null;  // premio de competicion
  posicion: number;
  importe: number;
  puntos: number | null;
  pagado: boolean;
}

export interface JornadaFalm {
  id: string;
  numero: number;
  fecha?: string | null;   // fecha_cierre (para emparejar Liga↔Champions por fin de semana)
  /** Si esta jornada tiene mercado. Lo decide la base; la pantalla solo avisa. */
  admiteFichajes?: boolean;
}

export interface EnfrentamientoFila {
  enfrentamiento_id: string;
  equipo_local: string;
  equipo_visitante: string;
  /** Si cada equipo ya ha mandado su alineación en esa jornada. */
  alineado_local: boolean;
  alineado_visitante: boolean;
  puntos_local: number;
  puntos_visitante: number;
  puntos_clasif_local: number;
  puntos_clasif_visitante: number;
  jornada_jugada: boolean;
  /** La jornada se está jugando: el marcador es de lo que va puntuado. */
  en_juego: boolean;
  /** Cuántos de los once ya tienen desenlace, para saber cuánto queda. */
  resueltos_local: number;
  resueltos_visitante: number;
  plazas: number;
  /** De los que faltan, cuántos ya jugaron y esperan su nota. */
  sin_nota_local: number;
  sin_nota_visitante: number;
  /** Partidos de LaLiga de esa jornada: cuántos van jugados de cuántos. */
  partidos_jugados: number;
  partidos_total: number;
}

export interface LlaveLeg { local: string; visitante: string; pl: number; pv: number; }
export interface Llave {
  a: string; b: string;
  legs: LlaveLeg[];
  aggA: number; aggB: number;
  ganador: string | null;
  subtitulo?: string;   // "Final" / "3er y 4º puesto" cuando aplica
}
export interface RondaEliminatoria { ronda: string; llaves: Llave[]; }

export interface ActivoLibre {
  activo_id: string;
  tipo: 'JUGADOR' | 'DEFENSA';
  posicion: string;
  nombre: string;
  club: string;
  /** Club de LaLiga y cuántos suyos caben en una plantilla (2 en los grandes, 3 en el resto). */
  club_id?: string | null;
  limite_club?: number | null;
  precio_mercado: number;
  foto?: string | null;
  escudo?: string | null;
  ext_id?: number | null;
}

/** Lo mismo, pero de alguien: el que ya está en una plantilla, con su dueño. */
export interface ActivoFichado extends ActivoLibre {
  equipo_falm_id: string;
  equipo_falm: string;
}

/** Con quién se juega esa jornada y en qué estado se llega. */
export interface ContextoActivo {
  /** Uno normalmente; dos en las jornadas dobles. */
  partidos?: { rival: string; escudo?: string | null; casa: boolean; fecha: string }[];
  /** Solo si hay algo que contar: LESIONADO, DUDA, SANCIONADO o DISPONIBLE. */
  estado?: string;
  detalle?: string;
  vuelve?: string;
}

export interface ActivoMini { nombre: string; posicion: string; foto?: string | null; escudo?: string | null; }
export interface OfertaIntercambio {
  id: string;
  estado: 'PENDIENTE' | 'ACEPTADA' | 'RECHAZADA' | 'CANCELADA' | 'EXPIRADA';
  comentario: string | null;
  fecha: string;
  /**
   * Cuándo deja de poder aceptarse. Va aparte del estado a propósito: el cron
   * que repinta PENDIENTE como EXPIRADA pasa una vez al día, así que durante
   * unas horas el estado guardado miente y la fecha no.
   */
  expira: string;
  soyOferente: boolean;
  oferente: string;
  receptor: string;
  ofrecidos: ActivoMini[];
  solicitados: ActivoMini[];
}

export type RolAlineacion = 'TITULAR' | 'SUPLENTE';

/** Un activo en la alineación: titular, o suplente que cubre un conjunto de líneas. */
/** Lo que un equipo tiene pedido ahora mismo en una jornada. */
export interface PeticionViva {
  id: string;
  fecha: string;
  opciones: { activo_id: string; prioridad: number }[];
  /** A quién se da de baja si el fichaje sale adelante. */
  baja_id: string | null;
}

/**
 * La semana de fichajes: se pide cualquier día y se reparte el martes a las
 * 23:59. La jornada a la que aplica es la primera que se cierra después de ese
 * martes, así que una jornada entre semana no recibe fichajes.
 */
export interface VentanaFichajes {
  ventana: string;
  cierre: string;
  jornada_id: string | null;
  jornada_numero: number | null;
  jornada_cierra: string | null;
  admite_fichajes: boolean;
}

export interface Alineado {
  activo_id: string;
  rol: RolAlineacion;
  lineas: string[];   // para SUPLENTE: DEFENSA/MEDIO/DELANTERO que cubre; vacío en titular
  orden: number;      // posición en la lista del banquillo
  /** Suplente: su puesto en cada zona que cubre. Nulo en las de antes del cambio: manda `orden`. */
  orden_linea?: Record<string, number> | null;
}

/**
 * Como queda el once una vez sabido quien jugo: lo resuelve falm.once_resuelto,
 * el mismo calculo del que sale el marcador. No se repite aqui a proposito.
 */
export interface ActivoResuelto {
  activo_id: string;
  rol: RolAlineacion;
  pos: string;
  orden: number;
  lineas: string[] | null;
  /** Tiene puntuacion en esa jornada; si no, no jugo y deja hueco. */
  jugo: boolean;
  puntos: number;
  /** Sus puntos entran en el total del equipo. */
  cuenta: boolean;
  /** Suplente que entra: el titular al que sustituye. */
  entra_por: string | null;
  /** La linea del hueco que tapa. */
  hueco: string | null;
  /** Su club aun tiene sin acabar algun partido de la jornada: no ha jugado
      TODAVIA, que no es lo mismo que no haber jugado. */
  pendiente: boolean;
}

/**
 * Marcador de un equipo en una jornada, calculado con lo que haya puntuado ya.
 * 'resueltos' de 'plazas' es cuantas de las once tienen desenlace; el resto
 * todavia tienen el partido por delante.
 */
export interface MarcadorJornada {
  alineada: boolean;
  puntos?: number;
  resueltos?: number;
  plazas?: number;
}

export interface AlineacionGuardada {
  id?: string;
  formacion: string;
  jugadores: Alineado[];
  /** El partido al que pertenece este once. */
  enfrentamiento_id?: string;
  /** Solo en ultimaAlineacion: de qué jornada se copió, para poder decirlo. */
  desdeJornada?: number;
}

/** Un partido de un equipo en una jornada: en una doble hay dos, y cada uno
 *  lleva su propia alineación. */
export interface PartidoDeJornada {
  id: string;
  rival_id: string;
  rival: string;
  es_local: boolean;
}

export const FORMACIONES = ['5-4-1', '5-3-2', '4-5-1', '4-4-2', '4-3-3', '3-4-3', '3-5-2'];

/** `numero` es el de LaLiga, que es como se guardan las puntuaciones; `falm`, el de la
 *  liga, y va a null en las jornadas que se jugaron antes de que empezara. */
export interface JornadaLfp { numero: number; falm: number | null; descripcion: string; }

export interface PuntosJugador {
  jugador: { id: number; nombre: string; equipo: string; escudo: string; foto: string; posicion: string };
  puntosTotales: number;
  goles: number; golesPenalti: number; asistencias: number; estrellas: number;
  minutosJugados: number; imbatido: number;
  tarjetasAmarillas: number; tarjetasRojas: number;
}

/** Acceso de lectura al schema falm. Las mutaciones críticas van por RPC/Edge (no aquí). */
@Injectable({ providedIn: 'root' })
export class FalmService {
  constructor(private sb: SupabaseService, private season: SeasonService) {}

  /** Competiciones de la temporada seleccionada. */
  async competiciones(): Promise<Competicion[]> {
    const id = await this.season.ensure();
    const { data, error } = await this.sb.client
      .from('competicion')
      .select('id, tipo, nombre')
      .eq('temporada_id', id);
    if (error) throw error;
    return (data ?? []).map((c: any) => ({ id: c.id, tipo: c.tipo, nombre: c.nombre }));
  }

  /**
   * Recalcula resultados + clasificación de la temporada seleccionada (motor V2).
   * NO toca la temporada ACTIVA (sus resultados son snapshots reales importados);
   * solo aplica a temporadas de pruebas/simulación.
   */
  async recalcular(): Promise<void> {
    const id = await this.season.ensure();
    if (this.season.actual()?.activa) return;
    const { error } = await this.sb.client.rpc('recalcular_clasificacion', { p_temp: id });
    if (error) throw error;
  }

  /**
   * Clasificación: stats reales importados de producción (snapshot en equipo_falm),
   * ordenados por puntos. (En producción V2 con pipeline jugado se usaría v_clasificacion.)
   */
  async clasificacion(competicionId: string): Promise<FilaClasificacion[]> {
    const id = await this.season.ensure();
    const { data, error } = await this.sb.client
      .from('equipo_falm')
      .select('id, nombre, puntos_clasif, puntos_totales, puntos_contra, victorias, victorias_min, empates, derrotas_min, derrotas')
      .eq('temporada_id', id)
      // A igualdad de puntos manda quien más puntos ha hecho: sin el segundo
      // criterio el empate salía en el orden que devolviera la base.
      .order('puntos_clasif', { ascending: false })
      .order('puntos_totales', { ascending: false });
    if (error) throw error;
    return (data ?? []).map((e: any, i: number) => ({
      competicion_id: competicionId,
      equipo_falm_id: e.id,
      equipo_nombre: e.nombre,
      posicion: i + 1,
      puntos_clasificacion: e.puntos_clasif,
      puntos_favor: e.puntos_totales,
      puntos_contra: e.puntos_contra,
      victorias: e.victorias,
      victorias_minimas: e.victorias_min,
      empates: e.empates,
      derrotas_minimas: e.derrotas_min,
      derrotas: e.derrotas,
      partidos_jugados: e.victorias + e.victorias_min + e.empates + e.derrotas_min + e.derrotas,
    }));
  }

  /**
   * Clasificación calculada desde los enfrentamientos de una competición
   * (Champions / Clausura, que no tienen snapshot en equipo_falm).
   * Aplica el reparto 3 / 2-1 / 1.5-1.5 y agrega V/E/D y puntos a favor/contra.
   */
  async clasificacionCalculada(competicionId: string): Promise<FilaClasificacion[]> {
    const js = await this.jornadas(competicionId);
    const jids = js.map((j) => j.id);
    if (jids.length === 0) return [];

    const { data, error } = await this.sb.client
      .from('enfrentamiento')
      .select('equipo_local_id, equipo_visitante_id, puntos_local, puntos_visitante')
      .in('jornada_falm_id', jids);
    if (error) throw error;
    const filas: any[] = data ?? [];

    const ids = [...new Set(filas.flatMap((f) => [f.equipo_local_id, f.equipo_visitante_id]))];
    const { data: eqs, error: e2 } = await this.sb.client
      .from('equipo_falm').select('id, nombre').in('id', ids);
    if (e2) throw e2;

    type Acc = { id: string; nombre: string; pj: number; pf: number; pc: number;
      v: number; vmin: number; e: number; dmin: number; d: number; pts: number };
    const acc = new Map<string, Acc>();
    for (const q of eqs ?? [])
      acc.set(q.id, { id: q.id, nombre: q.nombre, pj: 0, pf: 0, pc: 0, v: 0, vmin: 0, e: 0, dmin: 0, d: 0, pts: 0 });

    const reparto = (a: number, b: number): [number, number] => {
      const dd = a - b;
      if (dd >= 3) return [3, 0];
      if (dd >= 0.5) return [2, 1];
      if (dd > -0.5) return [1.5, 1.5];
      if (dd > -3) return [1, 2];
      return [0, 3];
    };

    for (const f of filas) {
      if (f.puntos_local == null || f.puntos_visitante == null) continue;
      const L = acc.get(f.equipo_local_id), V = acc.get(f.equipo_visitante_id);
      if (!L || !V) continue;
      const pl = Number(f.puntos_local), pv = Number(f.puntos_visitante);
      const [cl, cv] = reparto(pl, pv);
      L.pj++; V.pj++; L.pf += pl; L.pc += pv; V.pf += pv; V.pc += pl; L.pts += cl; V.pts += cv;
      if (cl === 3) { L.v++; V.d++; }
      else if (cl === 2) { L.vmin++; V.dmin++; }
      else if (cl === 1.5) { L.e++; V.e++; }
      else if (cl === 1) { L.dmin++; V.vmin++; }
      else { L.d++; V.v++; }
    }

    return [...acc.values()]
      .sort((a, b) => b.pts - a.pts || b.pf - a.pf)
      .map((a, i) => ({
        competicion_id: competicionId,
        equipo_falm_id: a.id,
        equipo_nombre: a.nombre,
        posicion: i + 1,
        puntos_clasificacion: +a.pts.toFixed(1),
        puntos_favor: +a.pf.toFixed(1),
        puntos_contra: +a.pc.toFixed(1),
        victorias: a.v,
        victorias_minimas: a.vmin,
        empates: a.e,
        derrotas_minimas: a.dmin,
        derrotas: a.d,
        partidos_jugados: a.pj,
      }));
  }

  /**
   * El equipo del usuario en la temporada activa.
   * En modo dev (environment.devEquipoNombre) se fija un equipo por nombre, para
   * poder ver Mi plantilla / Mis premios sin asociar usuarios reales.
   */
  async miEquipo(): Promise<Equipo | null> {
    const tid = await this.season.ensure();
    let q = this.sb.client
      .from('equipo_falm')
      .select('id, nombre, presupuesto, beneficio, email_contacto')
      .eq('temporada_id', tid);

    const sel = environment.devEquipoNombre || (typeof localStorage !== 'undefined' ? localStorage.getItem('falm_equipo') : null);
    if (sel) {
      q = q.eq('nombre', sel);
    } else {
      const { data: u } = await this.sb.client.auth.getUser();
      if (!u.user) return null;
      q = q.eq('usuario_id', u.user.id);
    }

    const { data, error } = await q.maybeSingle();
    if (error) throw error;
    return data
      ? { id: data.id, nombre: data.nombre, presupuesto: data.presupuesto,
          beneficio: data.beneficio, emailContacto: data.email_contacto ?? null }
      : null;
  }

  /**
   * Deja (o borra, con cadena vacía) el correo de contacto del equipo de quien
   * llama. No recibe el equipo a propósito: lo saca la base de la sesión, así
   * que nadie puede escribir el de otro.
   */
  async guardarEmailContacto(email: string): Promise<string> {
    const { data, error } = await this.sb.client.rpc('guardar_email_contacto', { p_email: email });
    if (error) throw error;
    return (data as string) ?? '';
  }

  /** Plantilla actual (sin baja) de un equipo, con datos del activo embebidos. */
  async miPlantilla(equipoId: string): Promise<ItemPlantilla[]> {
    const { data, error } = await this.sb.client
      .from('plantilla')
      .select(
        'precio, activo:activo_id (id, tipo, ' +
          'jugador_lfp:jugador_lfp_id (nombre, apellido, posicion, foto, ext_id, equipo_lfp:equipo_lfp_id (id, nombre, tla, escudo)), ' +
          'equipo_lfp:equipo_lfp_id (id, nombre, tla, escudo))'
      )
      .eq('equipo_falm_id', equipoId)
      .is('fecha_baja', null);
    if (error) throw error;
    return (data ?? []).map((p: any) => this.aItemPlantilla(p.activo, p.precio));
  }

  /**
   * Activos sueltos con la misma forma que la plantilla. Es para el once de una
   * jornada con partido adelantado: quien quedó congelado en él sigue contando
   * aunque ya no sea tuyo, y la pantalla tiene que poder enseñarlo y reenviarlo.
   */
  async activosComoPlantilla(ids: string[]): Promise<ItemPlantilla[]> {
    if (!ids.length) return [];
    const { data, error } = await this.sb.client
      .from('activo')
      .select('id, tipo, precio_mercado, ' +
        'jugador_lfp:jugador_lfp_id (nombre, apellido, posicion, foto, ext_id, equipo_lfp:equipo_lfp_id (id, nombre, tla, escudo)), ' +
        'equipo_lfp:equipo_lfp_id (id, nombre, tla, escudo)')
      .in('id', ids);
    if (error) throw error;
    return (data ?? []).map((a: any) => this.aItemPlantilla(a, a.precio_mercado));
  }

  private aItemPlantilla(a: any, precio: number): ItemPlantilla {
    const esDefensa = a.tipo === 'DEFENSA';
    return {
      activo_id: a.id,
      tipo: a.tipo,
      posicion: esDefensa ? 'PORTERO' : a.jugador_lfp?.posicion,
      nombre: esDefensa
        ? `Portería ${a.equipo_lfp?.nombre ?? ''}`.trim()
        : `${a.jugador_lfp?.nombre ?? ''} ${a.jugador_lfp?.apellido ?? ''}`.trim(),
      club: esDefensa ? a.equipo_lfp?.nombre ?? '' : a.jugador_lfp?.equipo_lfp?.nombre ?? '',
      precio,
      foto: esDefensa ? null : a.jugador_lfp?.foto,
      escudo: esDefensa ? a.equipo_lfp?.escudo : a.jugador_lfp?.equipo_lfp?.escudo,
      ext_id: esDefensa ? null : a.jugador_lfp?.ext_id,
      club_id: esDefensa ? a.equipo_lfp?.id : a.jugador_lfp?.equipo_lfp?.id,
    } as ItemPlantilla;
  }

  /**
   * Porteros de unos clubes, para poner cara a las porterías: al fichar una
   * portería fichas a quien pare ese día, no a un jugador concreto.
   */
  async porterosDeClubes(clubIds: string[]): Promise<Record<string, PorteroClub[]>> {
    const ids = [...new Set(clubIds.filter(Boolean))];
    if (!ids.length) return {};
    const { data, error } = await this.sb.client
      .from('jugador_lfp')
      .select('ext_id, nombre, apellido, foto, dorsal, equipo_lfp_id')
      .in('equipo_lfp_id', ids)
      .eq('posicion', 'PORTERO')
      .eq('primer_equipo', true)
      .order('dorsal', { ascending: true });
    if (error) throw error;
    const out: Record<string, PorteroClub[]> = {};
    for (const p of (data ?? []) as any[]) {
      (out[p.equipo_lfp_id] ??= []).push({
        id: p.ext_id ?? null,
        nombre: `${p.nombre ?? ''} ${p.apellido ?? ''}`.trim(),
        foto: p.foto ?? null,
      });
    }
    return out;
  }

  /** Jornadas de una competición. */
  async jornadas(competicionId: string): Promise<JornadaFalm[]> {
    const { data, error } = await this.sb.client
      .from('jornada_falm')
      .select('id, numero, fecha_cierre, admite_fichajes')
      .eq('competicion_id', competicionId)
      .order('numero', { ascending: true });
    if (error) throw error;
    return (data ?? []).map((j: any) => ({
      id: j.id, numero: j.numero, fecha: j.fecha_cierre, admiteFichajes: j.admite_fichajes !== false }));
  }

  /** Enfrentamientos de una jornada (puntos reales importados) + reparto 3/2/1.5. */
  /**
   * Cuáles de esas jornadas son dobles. Doble = algún equipo juega dos veces en
   * ella, y cada uno de esos partidos lleva su propia alineación.
   */
  async jornadasDobles(jornadaIds: string[]): Promise<Set<string>> {
    const ids = [...new Set(jornadaIds.filter(Boolean))];
    if (!ids.length) return new Set();
    const { data, error } = await this.sb.client
      .from('enfrentamiento')
      .select('jornada_falm_id, equipo_local_id, equipo_visitante_id')
      .in('jornada_falm_id', ids);
    if (error) throw error;
    const veces = new Map<string, number>();
    const dobles = new Set<string>();
    for (const e of (data ?? []) as any[]) {
      for (const eq of [e.equipo_local_id, e.equipo_visitante_id]) {
        const k = `${e.jornada_falm_id}|${eq}`;
        const n = (veces.get(k) ?? 0) + 1;
        veces.set(k, n);
        if (n > 1) dobles.add(e.jornada_falm_id);
      }
    }
    return dobles;
  }

  /**
   * Clubes de esa jornada cuyas notas son provisionales: futbolfantasy no las
   * tenía en la página de la jornada y se cogieron de la del partido. Las
   * buenas las sustituyen solas en cuanto salen.
   */
  async clubesProvisionales(jornadaFalmId: string): Promise<string[]> {
    const { data, error } = await this.sb.client.rpc('clubes_provisionales', { p_jornada_falm: jornadaFalmId });
    if (error) throw error;
    return (data ?? []) as string[];
  }

  /**
   * Partidos de LaLiga de esa jornada que todavía no se han jugado. Una jornada
   * espera a los suyos para cerrarse, y con un aplazado esa espera puede durar
   * semanas: el Levante - Athletic de la J2 se fue al 21 de octubre. Sin decirlo
   * en pantalla, la jornada parece rota.
   */
  /**
   * Partidos adelantados por jugar: los de una jornada que se juegan antes de que
   * cierre la anterior (Supercopa y compañía). Sus jugadores solo cuentan si ya
   * estaban en el once de esa jornada al empezar, así que hay que avisar antes.
   * Mira las dos próximas semanas, que es cuando sirve de algo el aviso.
   */
  async partidosAdelantados(jornadas: JornadaFalm[]): Promise<
    { jornadaId: string; numero: number; local: string; visitante: string; fecha: string }[]> {
    const hasta = new Date(Date.now() + 14 * 86400000).toISOString();
    const { data, error } = await this.sb.client
      .from('partido_lfp')
      .select('fecha, jornada_lfp_id, local:local_id (nombre), visitante:visitante_id (nombre)')
      .neq('estado', 'FINISHED')
      .gte('fecha', new Date().toISOString())
      .lte('fecha', hasta)
      .order('fecha');
    if (error) throw error;
    const filas: any[] = data ?? [];
    if (!filas.length) return [];
    const { data: mapeo, error: e2 } = await this.sb.client
      .from('mapeo_jornada').select('jornada_falm_id, jornada_lfp_id')
      .in('jornada_lfp_id', [...new Set(filas.map((p) => p.jornada_lfp_id))]);
    if (e2) throw e2;
    const orden = [...jornadas].sort((a, b) => a.numero - b.numero);
    const out: { jornadaId: string; numero: number; local: string; visitante: string; fecha: string }[] = [];
    for (const p of filas) {
      for (const m of (mapeo ?? []) as any[]) {
        if (m.jornada_lfp_id !== p.jornada_lfp_id) continue;
        const i = orden.findIndex((j) => j.id === m.jornada_falm_id);
        const abre = i > 0 ? orden[i - 1].fecha : null;
        if (i < 0 || !abre || new Date(p.fecha) >= new Date(abre)) continue;
        out.push({ jornadaId: orden[i].id, numero: orden[i].numero,
                   local: p.local?.nombre ?? '?', visitante: p.visitante?.nombre ?? '?', fecha: p.fecha });
      }
    }
    return out;
  }

  async partidosPorJugar(jornadaFalmId: string): Promise<{ local: string; visitante: string; fecha: string | null }[]> {
    const { data: mapeo, error: e1 } = await this.sb.client
      .from('mapeo_jornada').select('jornada_lfp_id').eq('jornada_falm_id', jornadaFalmId);
    if (e1) throw e1;
    const lfp = (mapeo ?? []).map((m: any) => m.jornada_lfp_id);
    if (!lfp.length) return [];
    const { data, error } = await this.sb.client
      .from('partido_lfp')
      .select('fecha, estado, local_id, visitante_id')
      .in('jornada_lfp_id', lfp)
      .neq('estado', 'FINISHED')
      .order('fecha');
    if (error) throw error;
    const filas: any[] = data ?? [];
    if (!filas.length) return [];
    const ids = [...new Set(filas.flatMap((p) => [p.local_id, p.visitante_id]))];
    const { data: clubes, error: e2 } = await this.sb.client
      .from('equipo_lfp').select('id, nombre').in('id', ids);
    if (e2) throw e2;
    const n = new Map((clubes ?? []).map((c: any) => [c.id, c.nombre]));
    return filas.map((p) => ({
      local: n.get(p.local_id) ?? '?',
      visitante: n.get(p.visitante_id) ?? '?',
      fecha: p.fecha ?? null,
    }));
  }

  async enfrentamientos(jornadaFalmId: string): Promise<EnfrentamientoFila[]> {
    const { data, error } = await this.sb.client
      .from('enfrentamiento')
      .select('id, equipo_local_id, equipo_visitante_id, puntos_local, puntos_visitante')
      .eq('jornada_falm_id', jornadaFalmId);
    if (error) throw error;
    const filas: any[] = data ?? [];
    if (filas.length === 0) return [];

    const ids = [...new Set(filas.flatMap((f) => [f.equipo_local_id, f.equipo_visitante_id]))];
    const { data: eqs, error: e2 } = await this.sb.client
      .from('equipo_falm')
      .select('id, nombre')
      .in('id', ids);
    if (e2) throw e2;
    const n = new Map((eqs ?? []).map((e: any) => [e.id, e.nombre]));
    const alineados = await this.quienHaAlineado(jornadaFalmId, ids);
    const { data: jor } = await this.sb.client
      .from('jornada_falm').select('fecha_cierre').eq('id', jornadaFalmId).maybeSingle();
    const cierre = (jor as any)?.fecha_cierre;
    const empezada = !!cierre && new Date(cierre).getTime() <= Date.now();

    // falm.enfrentamiento solo se escribe al cerrar la jornada. Mientras se
    // juega, el marcador sale de lo que lleva puntuado cada once; al cerrarse,
    // los dos números coinciden y manda el guardado.
    const { data: viva, error: e3 } = await this.sb.client
      .rpc('marcadores_jornada_detalle', { p_jornada: jornadaFalmId });
    if (e3) throw e3;
    // Por partido, no por equipo: en una jornada doble el mismo equipo sale en
    // dos cruces y puede llevar un once distinto (y por tanto otros puntos) en
    // cada uno.
    const enVivo = new Map<string, { pts: number; res: number; plazas: number; sinNota: number }>();
    let cerrada = true, pJugados = 0, pTotal = 0;
    for (const m of (viva ?? []) as any[]) {
      cerrada = m.cerrada;
      enVivo.set(`${m.enfrentamiento_id}|${m.equipo_falm_id}`, {
        pts: Number(m.puntos ?? 0), res: Number(m.resueltos ?? 0), plazas: Number(m.plazas ?? 0),
        sinNota: Number(m.sin_nota ?? 0),
      });
      pJugados = Number(m.partidos_jugados ?? 0); pTotal = Number(m.partidos_total ?? 0);
    }

    const reparto = (a: number, b: number): [number, number] => {
      const d = a - b;
      if (d >= 3) return [3, 0];
      if (d >= 0.5) return [2, 1];
      if (d > -0.5) return [1.5, 1.5];
      if (d > -3) return [1, 2];
      return [0, 3];
    };

    return filas.map((f) => {
      const vl = enVivo.get(`${f.id}|${f.equipo_local_id}`), vv = enVivo.get(`${f.id}|${f.equipo_visitante_id}`);
      // En juego es que la jornada ya ha cerrado el plazo del once y no se ha
      // procesado. Antes se deducia de que hubiera onces mandados, y como se
      // mandan con dias de antelacion la jornada salia "en juego" sin empezar
      // (y el cruce sin onces, "sin jugar"). Tampoco vale el primer partido de
      // LaLiga: en la 2 hubo uno adelantado que no es nuestro.
      const enJuego = empezada && !cerrada;
      const pl = enJuego ? (vl?.pts ?? 0) : Number(f.puntos_local ?? 0);
      const pv = enJuego ? (vv?.pts ?? 0) : Number(f.puntos_visitante ?? 0);
      const [cl, cv] = reparto(pl, pv);
      return {
        enfrentamiento_id: f.id,
        equipo_local: n.get(f.equipo_local_id) ?? '?',
        equipo_visitante: n.get(f.equipo_visitante_id) ?? '?',
        alineado_local: alineados.has(`${f.id}|${f.equipo_local_id}`),
        alineado_visitante: alineados.has(`${f.id}|${f.equipo_visitante_id}`),
        puntos_local: pl,
        puntos_visitante: pv,
        puntos_clasif_local: cl,
        puntos_clasif_visitante: cv,
        jornada_jugada: f.puntos_local != null,
        en_juego: enJuego,
        resueltos_local: vl?.res ?? 0,
        resueltos_visitante: vv?.res ?? 0,
        plazas: vl?.plazas ?? vv?.plazas ?? 11,
        sin_nota_local: vl?.sinNota ?? 0,
        sin_nota_visitante: vv?.sinNota ?? 0,
        partidos_jugados: pJugados,
        partidos_total: pTotal,
      };
    });
  }

  /**
   * Cuadro eliminatorio de una competición a doble partido (Champions).
   * Empareja las llaves (ida/vuelta entre el mismo par), agrega los puntos,
   * agrupa por ronda (pares de jornadas) y etiqueta desde el final
   * (Final / Semifinales / Cuartos…), detectando ronda previa y 3er/4º puesto.
   */
  async eliminatorias(competicionId: string): Promise<RondaEliminatoria[]> {
    const js = await this.jornadas(competicionId);
    const jids = js.map((j) => j.id);
    const numById = new Map(js.map((j) => [j.id, j.numero]));
    if (jids.length === 0) return [];

    const { data, error } = await this.sb.client
      .from('enfrentamiento')
      .select('jornada_falm_id, equipo_local_id, equipo_visitante_id, puntos_local, puntos_visitante')
      .in('jornada_falm_id', jids);
    if (error) throw error;
    const filas: any[] = data ?? [];
    if (filas.length === 0) return [];

    const ids = [...new Set(filas.flatMap((f) => [f.equipo_local_id, f.equipo_visitante_id]))];
    const { data: eqs, error: e2 } = await this.sb.client.from('equipo_falm').select('id, nombre').in('id', ids);
    if (e2) throw e2;
    const nombre = new Map((eqs ?? []).map((e: any) => [e.id, e.nombre]));

    // Agrupar en llaves por par de equipos (no ordenado), guardando la jornada mínima.
    type Acc = { a: string; b: string; legs: LlaveLeg[]; aggA: number; aggB: number; minJor: number };
    const llaves = new Map<string, Acc>();
    for (const f of filas) {
      const ln = nombre.get(f.equipo_local_id) ?? '?', vn = nombre.get(f.equipo_visitante_id) ?? '?';
      const [a, b] = [ln, vn].sort();
      const key = a + '||' + b;
      const jor = numById.get(f.jornada_falm_id) ?? 0;
      const pl = Number(f.puntos_local ?? 0), pv = Number(f.puntos_visitante ?? 0);
      let acc = llaves.get(key);
      if (!acc) { acc = { a, b, legs: [], aggA: 0, aggB: 0, minJor: jor }; llaves.set(key, acc); }
      acc.legs.push({ local: ln, visitante: vn, pl, pv });
      acc.aggA += ln === a ? pl : pv;
      acc.aggB += ln === a ? pv : pl;
      acc.minJor = Math.min(acc.minJor, jor);
    }

    // Agrupar llaves por ronda (bucket = pares de jornadas) y ordenar.
    const buckets = new Map<number, Acc[]>();
    for (const acc of llaves.values()) {
      const r = Math.floor((acc.minJor - 1) / 2);
      (buckets.get(r) ?? buckets.set(r, []).get(r)!).push(acc);
    }
    const rondas = [...buckets.entries()].sort((x, y) => x[0] - y[0]).map(([, v]) => v);

    // Etiquetas desde el final entre rondas "principales" (las previas alimentan a una mayor).
    const escalera = ['Final', 'Semifinales', 'Cuartos de final', 'Octavos de final', 'Dieciseisavos de final'];
    const esPrevia = rondas.map((r, i) => i + 1 < rondas.length && r.length < rondas[i + 1].length);
    const principales = rondas.map((_, i) => !esPrevia[i]);
    const idxPrinc = rondas.map((_, i) => i).filter((i) => principales[i]);
    const etiqueta = new Map<number, string>();
    idxPrinc.forEach((rIdx, k) => {
      const desdeFinal = idxPrinc.length - 1 - k;
      etiqueta.set(rIdx, escalera[desdeFinal] ?? `Ronda ${rIdx + 1}`);
    });
    rondas.forEach((_, i) => { if (esPrevia[i]) etiqueta.set(i, 'Ronda previa'); });

    const ganador = (a: Acc): string | null => a.aggA > a.aggB ? a.a : a.aggB > a.aggA ? a.b : null;

    // Para la última ronda: distinguir Final (entre ganadores de la ronda previa) y 3er/4º (perdedores).
    const ultIdx = rondas.length - 1;
    const idxPrevAlFinal = idxPrinc.length >= 2 ? idxPrinc[idxPrinc.length - 2] : -1;
    const ganadoresPrev = new Set<string>();
    if (idxPrevAlFinal >= 0) for (const t of rondas[idxPrevAlFinal]) { const g = ganador(t); if (g) ganadoresPrev.add(g); }

    return rondas.map((r, i) => {
      const llavesR: Llave[] = r.map((t) => ({ a: t.a, b: t.b, legs: t.legs, aggA: t.aggA, aggB: t.aggB, ganador: ganador(t) }));
      const titulo = etiqueta.get(i) ?? `Ronda ${i + 1}`;
      // En la última ronda: la llave entre los ganadores de la semifinal es la Final; la otra, 3er/4º puesto.
      if (i === ultIdx && llavesR.length === 2 && ganadoresPrev.size === 2) {
        for (const l of llavesR) {
          l.subtitulo = ganadoresPrev.has(l.a) && ganadoresPrev.has(l.b) ? 'Final' : '3er y 4º puesto';
        }
        llavesR.sort((x, y) => (x.subtitulo === 'Final' ? -1 : 1) - (y.subtitulo === 'Final' ? -1 : 1));
      }
      return { ronda: titulo, llaves: llavesR };
    });
  }

  /** Detalle de un enfrentamiento: once de cada equipo con los puntos por jugador. */
  async detalleEnfrentamiento(enfId: string): Promise<any | null> {
    const { data, error } = await this.sb.client.rpc('detalle_enfrentamiento', { p_enf: enfId });
    if (error) throw error;
    return data;
  }

  /**
   * Alineación guardada de un equipo para un partido (con roles por activo).
   * El once cuelga del enfrentamiento: en una jornada doble hay dos, y sin
   * decir cuál se coge el del primer cruce, que es lo que hacía siempre.
   */
  async getAlineacion(equipoId: string, jornadaFalmId: string,
                      enfrentamientoId?: string | null): Promise<AlineacionGuardada | null> {
    let q = this.sb.client
      .from('alineacion')
      .select('id, formacion, enfrentamiento_id, alineacion_activo(activo_id, rol, lineas, orden, orden_linea)')
      .eq('equipo_falm_id', equipoId)
      .eq('jornada_falm_id', jornadaFalmId);
    if (enfrentamientoId) q = q.eq('enfrentamiento_id', enfrentamientoId);
    const { data, error } = await q.order('enfrentamiento_id').limit(1);
    if (error) throw error;
    const fila: any = (data ?? [])[0];
    if (!fila) return null;
    return { id: fila.id, formacion: fila.formacion, enfrentamiento_id: fila.enfrentamiento_id,
             jugadores: this.aMapa(fila.alineacion_activo) };
  }

  /**
   * Los partidos que juega un equipo en una jornada: uno de normal, dos si es
   * doble. Cada uno lleva su propio once, así que es lo que manda en la
   * pantalla de Alineación.
   */
  async misPartidos(equipoId: string, jornadaFalmId: string): Promise<PartidoDeJornada[]> {
    const { data, error } = await this.sb.client
      .from('enfrentamiento')
      .select('id, equipo_local_id, equipo_visitante_id')
      .eq('jornada_falm_id', jornadaFalmId)
      .or(`equipo_local_id.eq.${equipoId},equipo_visitante_id.eq.${equipoId}`);
    if (error) throw error;
    const filas: any[] = data ?? [];
    if (!filas.length) return [];
    const rivales = filas.map((f) => f.equipo_local_id === equipoId ? f.equipo_visitante_id : f.equipo_local_id);
    const { data: eqs, error: e2 } = await this.sb.client
      .from('equipo_falm').select('id, nombre').in('id', rivales);
    if (e2) throw e2;
    const n = new Map((eqs ?? []).map((e: any) => [e.id, e.nombre]));
    return filas
      .map((f) => {
        const esLocal = f.equipo_local_id === equipoId;
        const rivalId = esLocal ? f.equipo_visitante_id : f.equipo_local_id;
        return { id: f.id, rival_id: rivalId, rival: n.get(rivalId) ?? '?', es_local: esLocal };
      })
      .sort((a, b) => a.rival.localeCompare(b.rival));
  }

  /**
   * Quien suma y quien no de una alineacion ya jugada: titulares que no
   * jugaron, suplentes que entran y por quien. Sale de la misma funcion que
   * calcula el marcador, para que la pantalla no invente su propia version.
   */
  async onceResuelto(alineacionId: string): Promise<ActivoResuelto[]> {
    const { data, error } = await this.sb.client.rpc('once_resuelto', { p_ali: alineacionId });
    if (error) throw error;
    const d = typeof data === 'string' ? JSON.parse(data) : data;
    return (Array.isArray(d) ? d : []) as ActivoResuelto[];
  }

  /**
   * El marcador en vivo: falm.enfrentamiento solo se escribe cuando el cron
   * procesa la jornada entera, asi que durante el fin de semana estaba en
   * blanco aunque hubiera medio once puntuado.
   */
  async marcadorJornada(jornadaFalmId: string, equipoId: string): Promise<MarcadorJornada> {
    const { data, error } = await this.sb.client.rpc('marcador_jornada',
      { p_jornada: jornadaFalmId, p_equipo: equipoId });
    if (error) throw error;
    const d = typeof data === 'string' ? JSON.parse(data) : data;
    return (d ?? { alineada: false }) as MarcadorJornada;
  }

  /**
   * Lo mismo pero de UN partido. En una jornada doble los dos cruces llevan su
   * propio once, así que preguntar por la jornada devolvería la suma de los dos
   * y ningún marcador de verdad.
   */
  async marcadorEnfrentamiento(enfId: string, equipoId: string): Promise<MarcadorJornada> {
    const { data, error } = await this.sb.client.rpc('marcador_enfrentamiento',
      { p_enf: enfId, p_equipo: equipoId });
    if (error) throw error;
    const d = typeof data === 'string' ? JSON.parse(data) : data;
    return (d ?? { alineada: false }) as MarcadorJornada;
  }

  /**
   * Qué equipos de una lista ya han mandado alineación en una jornada, y en qué
   * partido: la clave es `enfrentamiento|equipo` porque en una doble se puede
   * tener mandado un once contra un rival y el otro todavía no.
   * Se lee de todos, no solo del propio: en Inicio decimos si el rival ya la
   * ha enviado, pero nunca cuál — eso sigue siendo suyo hasta que se cierre.
   */
  async quienHaAlineado(jornadaFalmId: string, equipoIds: string[]): Promise<Set<string>> {
    const ids = [...new Set(equipoIds.filter(Boolean))];
    if (!ids.length) return new Set();
    const { data, error } = await this.sb.client
      .from('alineacion')
      .select('equipo_falm_id, enfrentamiento_id')
      .eq('jornada_falm_id', jornadaFalmId)
      .in('equipo_falm_id', ids);
    if (error) throw error;
    return new Set((data ?? []).map((r: any) => `${r.enfrentamiento_id}|${r.equipo_falm_id}`));
  }

  /**
   * Lo que ha puntuado cada activo en una jornada FALM. Una jornada nuestra
   * puede abarcar más de una de LaLiga (las dobles), así que se suman todas
   * las que tenga mapeadas.
   */
  async puntosDeJornada(jornadaFalmId: string, activoIds: string[]): Promise<Record<string, number>> {
    const ids = [...new Set(activoIds.filter(Boolean))];
    if (!ids.length) return {};
    const { data: mapeo, error: e1 } = await this.sb.client
      .from('mapeo_jornada')
      .select('jornada_lfp_id')
      .eq('jornada_falm_id', jornadaFalmId);
    if (e1) throw e1;
    const lfp = (mapeo ?? []).map((m: any) => m.jornada_lfp_id);
    if (!lfp.length) return {};
    const { data, error } = await this.sb.client
      .from('puntuacion')
      .select('activo_id, puntos')
      .in('jornada_lfp_id', lfp)
      .in('activo_id', ids);
    if (error) throw error;
    const total: Record<string, number> = {};
    for (const r of data ?? []) total[(r as any).activo_id] = (total[(r as any).activo_id] ?? 0) + Number((r as any).puntos ?? 0);
    return total;
  }

  /** Convierte filas alineacion_activo en la lista Alineado ordenada. */
  private aMapa(filas: any[]): Alineado[] {
    return (filas ?? [])
      .map((aa) => ({ activo_id: aa.activo_id, rol: aa.rol as RolAlineacion, lineas: aa.lineas ?? [], orden: aa.orden ?? 0,
                      orden_linea: aa.orden_linea ?? null }))
      .sort((a, b) => a.orden - b.orden);
  }

  /**
   * Última alineación guardada por el equipo DENTRO de una competición
   * (la más reciente por número de jornada, opcionalmente anterior a `antesDe`).
   * Sirve de "alineación por defecto" / "repetir última": se hereda si no hay
   * alineación para la jornada actual — igual que hace el sistema al cerrar la jornada.
   */
  async ultimaAlineacion(equipoId: string, competicionId?: string, antesDe?: number): Promise<AlineacionGuardada | null> {
    const { data, error } = await this.sb.client
      .from('alineacion')
      .select('formacion, jornada_falm:jornada_falm_id!inner (numero, competicion_id), alineacion_activo(activo_id, rol, lineas, orden, orden_linea)')
      .eq('equipo_falm_id', equipoId);
    if (error) throw error;
    let filas: any[] = data ?? [];
    if (competicionId) filas = filas.filter((f) => f.jornada_falm?.competicion_id === competicionId);
    if (antesDe != null) filas = filas.filter((f) => (f.jornada_falm?.numero ?? 0) < antesDe);
    if (filas.length === 0) return null;
    filas.sort((a, b) => (b.jornada_falm?.numero ?? 0) - (a.jornada_falm?.numero ?? 0));
    const top = filas[0];
    return { formacion: top.formacion, jugadores: this.aMapa(top.alineacion_activo),
             desdeJornada: top.jornada_falm?.numero };
  }

  /**
   * Copia la alineación de LIGA del MISMO fin de semana LFP a otra competición.
   * Empareja la jornada destino con la jornada de Liga cuya fecha está más cerca
   * (equivale a "misma jornada LFP" del sistema viejo, que /partidos ya no expone).
   */
  async copiarDesdeLiga(equipoId: string, fechaDestino?: string | null): Promise<AlineacionGuardada | null> {
    const comps = await this.competiciones();
    const liga = comps.find((c) => c.tipo === 'LIGA');
    if (!liga) return null;
    const js = await this.jornadas(liga.id);
    if (js.length === 0) return null;
    let ligaJornada = js[js.length - 1];
    if (fechaDestino) {
      const t = new Date(fechaDestino).getTime();
      ligaJornada = js.reduce((best, j) => {
        if (!j.fecha) return best;
        return Math.abs(new Date(j.fecha).getTime() - t) < Math.abs(new Date(best.fecha ?? 0).getTime() - t) ? j : best;
      }, js[0]);
    }
    return this.getAlineacion(equipoId, ligaJornada.id);
  }

  /** Guarda la alineación (escritura; requiere ser dueño del equipo por RLS). */
  async guardarAlineacion(
    equipoId: string,
    jornadaFalmId: string,
    formacion: string,
    jugadores: Alineado[],
    enfrentamientoId?: string | null
  ): Promise<void> {
    // Vía RPC SECURITY DEFINER: la escritura directa la bloquea RLS sin dueño/login.
    const payload = jugadores.map((j, i) => ({
      activo: j.activo_id, rol: j.rol,
      lineas: j.rol === 'SUPLENTE' ? (j.lineas ?? []) : null,
      orden: j.orden ?? i + 1,
      orden_linea: j.rol === 'SUPLENTE' ? (j.orden_linea ?? null) : null,
    }));
    // Sin partido, Postgres lo guarda en todos los de esa jornada: en una doble
    // el mismo once contra los dos rivales, que es lo que valía hasta ahora.
    const { error } = await this.sb.client.rpc('guardar_alineacion', {
      p_equipo: equipoId, p_jornada: jornadaFalmId, p_formacion: formacion, p_jugadores: payload,
      p_enfrentamiento: enfrentamientoId ?? null,
    });
    if (error) throw error;
  }

  /** Ranking de beneficios (premios) de todos los equipos. */
  async rankingBeneficios(): Promise<{ nombre: string; beneficio: number }[]> {
    const id = await this.season.ensure();
    const { data, error } = await this.sb.client
      .from('equipo_falm')
      .select('nombre, beneficio')
      .eq('temporada_id', id)
      .order('beneficio', { ascending: false });
    if (error) throw error;
    return (data ?? []) as { nombre: string; beneficio: number }[];
  }

  /**
   * Todos los premios de la temporada, uno por fila, para poder decir de dónde
   * sale el beneficio de cada equipo: de qué jornada, en qué puesto y con
   * cuántos puntos.
   */
  async premiosDeLaTemporada(): Promise<PremioDetalle[]> {
    const id = await this.season.ensure();
    const { data, error } = await this.sb.client
      .from('premio')
      .select('tipo, posicion, importe, puntos_obtenidos, pagado, ' +
              'equipo:equipo_falm_id!inner (nombre, temporada_id), ' +
              'jornada:jornada_falm_id (numero), competicion:competicion_id (nombre)')
      .eq('equipo.temporada_id', id);
    if (error) throw error;
    return (data ?? []).map((p: any) => ({
      equipo: p.equipo?.nombre ?? '',
      tipo: p.tipo,
      jornada: p.jornada?.numero ?? null,
      competicion: p.competicion?.nombre ?? null,
      posicion: p.posicion,
      importe: Number(p.importe ?? 0),
      puntos: p.puntos_obtenidos == null ? null : Number(p.puntos_obtenidos),
      pagado: !!p.pagado,
    }));
  }

  /** Jornadas LFP válidas (para el selector de estadísticas). */
  async jornadasLfp(): Promise<JornadaLfp[]> {
    const { data, error } = await this.sb.client.rpc('jornadas_lfp_validas');
    if (error) throw error;
    return ((data ?? []) as JornadaLfp[]).sort((a, b) => b.numero - a.numero);
  }

  /** Puntos + estadísticas de cada jugador en una jornada LFP (en vivo). */
  async puntuacionesJornada(lfp: number): Promise<PuntosJugador[]> {
    const { data, error } = await this.sb.client.rpc('puntuaciones_jornada', { p_lfp: lfp });
    if (error) throw error;
    return (data ?? []) as PuntosJugador[];
  }

  /** Ranking de puntos ACUMULADOS por jugador (toda la temporada). */
  async puntuacionesAcumuladas(): Promise<PuntosJugador[]> {
    const { data, error } = await this.sb.client.rpc('puntuaciones_acumuladas');
    if (error) throw error;
    return (data ?? []) as PuntosJugador[];
  }

  /** Puntos acumulados por activo de un equipo (mapa activo_id -> puntos). */
  async puntosEquipo(equipoId: string): Promise<Record<string, number>> {
    const { data, error } = await this.sb.client.rpc('puntos_equipo', { p_equipo: equipoId });
    if (error) throw error;
    return (data ?? {}) as Record<string, number>;
  }

  /** Stats por activo de un equipo (incl. porteros virtuales): activo_id -> {puntos,goles,asis,estrellas,imbatidos,goles_contra,jugadas}. */
  async statsEquipo(equipoId: string): Promise<Record<string, any>> {
    const { data, error } = await this.sb.client.rpc('stats_equipo', { p_equipo: equipoId });
    if (error) throw error;
    return (data ?? {}) as Record<string, any>;
  }

  /** Agenda del equipo: próximo partido, jornada en juego y último jugado. */
  async agenda(equipoId: string): Promise<Agenda> {
    const { data, error } = await this.sb.client.rpc('agenda_equipo', { p_equipo: equipoId });
    if (error) throw error;
    return (data ?? { proximo: null, en_juego: null, ultimo: null }) as Agenda;
  }

  /** Despierta el backend (dyno) al abrir la app, para que las RPC en vivo vayan rápidas. */
  warmup(): void { this.sb.client.rpc('warmup').then(() => {}, () => {}); }

  /** Historial por jornada de un jugador (en vivo del backend). */
  async jugadorJornadas(id: number): Promise<any[]> {
    const { data, error } = await this.sb.client.rpc('jugador_jornadas', { p_id: id });
    if (error) throw error;
    const d = typeof data === 'string' ? JSON.parse(data) : data;
    return (Array.isArray(d) ? d : []) as any[];
  }

  /** Historial por jornada de un activo (incl. porteros virtuales, por activo_id). */
  async activoJornadas(activoId: string): Promise<any[]> {
    const { data, error } = await this.sb.client.rpc('activo_jornadas', { p_activo: activoId });
    if (error) throw error;
    const d = typeof data === 'string' ? JSON.parse(data) : data;
    return (Array.isArray(d) ? d : []) as any[];
  }

  /**
   * Contra quién juega cada activo esa jornada, si es en casa, y cómo está
   * (lesionado, duda, sancionado). Viene indexado por activo_id.
   */
  async contextoJornada(jornadaId: string): Promise<Record<string, ContextoActivo>> {
    const { data, error } = await this.sb.client.rpc('contexto_jornada', { p_jornada: jornadaId });
    if (error) throw error;
    const d = typeof data === 'string' ? JSON.parse(data) : data;
    return (d ?? {}) as Record<string, ContextoActivo>;
  }

  /**
   * Solo quién está tocado, sin rival ni jornada: para el mercado y la
   * plantilla, donde no se alinea a nadie pero conviene saberlo.
   */
  async estadosActivos(): Promise<Record<string, ContextoActivo>> {
    const { data, error } = await this.sb.client.rpc('estados_activos');
    if (error) throw error;
    const d = typeof data === 'string' ? JSON.parse(data) : data;
    return (d ?? {}) as Record<string, ContextoActivo>;
  }

  /**
   * Los que ya tienen dueño, con el equipo que los tiene. Es la otra cara del
   * mercado: la pregunta de verdad no es solo "¿quién está libre?" sino "¿de
   * quién es este?", y hasta ahora no había forma de saberlo desde la app.
   *
   * Sale de `plantilla` y no de una vista nueva a propósito: es la misma
   * consulta que «Mi plantilla» sin filtrar por equipo, son 230 filas para diez
   * equipos, y así esto no depende de tocar la base.
   */
  async mercadoFichado(): Promise<ActivoFichado[]> {
    const { data, error } = await this.sb.client
      .from('plantilla')
      .select(
        'precio, equipo_falm:equipo_falm_id (id, nombre), ' +
          'activo:activo_id (id, tipo, precio_mercado, ' +
          'jugador_lfp:jugador_lfp_id (nombre, apellido, posicion, foto, ext_id, equipo_lfp:equipo_lfp_id (id, nombre, escudo)), ' +
          'equipo_lfp:equipo_lfp_id (id, nombre, escudo))'
      )
      .is('fecha_baja', null);
    if (error) throw error;
    return (data ?? []).map((p: any) => {
      const a = p.activo;
      const esPorteria = a.tipo === 'DEFENSA';
      const club = esPorteria ? a.equipo_lfp : a.jugador_lfp?.equipo_lfp;
      return {
        activo_id: a.id,
        tipo: a.tipo,
        posicion: esPorteria ? 'PORTERO' : a.jugador_lfp?.posicion ?? '',
        nombre: esPorteria
          ? `Portería ${a.equipo_lfp?.nombre ?? ''}`.trim()
          : `${a.jugador_lfp?.nombre ?? ''} ${a.jugador_lfp?.apellido ?? ''}`.trim(),
        club: club?.nombre ?? '',
        club_id: club?.id ?? null,
        precio_mercado: a.precio_mercado ?? p.precio ?? 0,
        foto: esPorteria ? null : a.jugador_lfp?.foto ?? null,
        escudo: club?.escudo ?? null,
        ext_id: esPorteria ? null : a.jugador_lfp?.ext_id ?? null,
        equipo_falm_id: p.equipo_falm?.id ?? '',
        equipo_falm: p.equipo_falm?.nombre ?? '',
      } as ActivoFichado;
    });
  }

  /** Mercado: activos libres en la temporada activa. */
  async mercadoLibre(): Promise<ActivoLibre[]> {
    const { data, error } = await this.sb.client
      .from('v_activo_libre')
      .select('*')
      .order('precio_mercado', { ascending: false });
    if (error) throw error;
    return (data ?? []) as ActivoLibre[];
  }

  /**
   * La peticion viva de un equipo en una jornada, si la hay. La pantalla la
   * necesita para no dejar mandar otra a ciegas: se mandaron cuatro seguidas
   * en la jornada 1 porque nada decia que ya habia una.
   */
  async miPeticion(equipoId: string, ventana: string): Promise<PeticionViva | null> {
    const { data, error } = await this.sb.client
      .from('peticion_fichaje')
      .select('id, fecha_creacion, activo_baja_id, peticion_fichaje_opcion (prioridad, activo_id)')
      .eq('equipo_falm_id', equipoId)
      .eq('ventana', ventana)
      .eq('estado', 'PENDIENTE')
      // Las de lesión van aparte: si no, la pantalla enseñaba la extra como si
      // fuera la de la semana y al «actualizar» se la llevaba por delante.
      .is('fichaje_extra_id', null)
      .order('fecha_creacion', { ascending: false })
      .limit(1);
    if (error) throw error;
    const p: any = (data ?? [])[0];
    if (!p) return null;
    return {
      id: p.id,
      fecha: p.fecha_creacion,
      baja_id: p.activo_baja_id ?? null,
      opciones: (p.peticion_fichaje_opcion ?? [])
        .map((o: any) => ({ activo_id: o.activo_id, prioridad: o.prioridad }))
        .sort((a: any, b: any) => a.prioridad - b.prioridad),
    };
  }

  /** Lo pedido esta semana por cada lesión, indexado por `fichaje_extra.id`. */
  async misPeticionesExtra(equipoId: string, ventana: string): Promise<Record<string, PeticionViva>> {
    const { data, error } = await this.sb.client
      .from('peticion_fichaje')
      .select('id, fecha_creacion, activo_baja_id, fichaje_extra_id, peticion_fichaje_opcion (prioridad, activo_id)')
      .eq('equipo_falm_id', equipoId)
      .eq('ventana', ventana)
      .eq('estado', 'PENDIENTE')
      .not('fichaje_extra_id', 'is', null)
      .order('fecha_creacion', { ascending: true });
    if (error) throw error;
    const r: Record<string, PeticionViva> = {};
    // Ascendente: si quedara más de una de la misma lesión, gana la última,
    // que es la que se lleva el reparto.
    for (const p of (data ?? []) as any[]) {
      r[p.fichaje_extra_id] = {
        id: p.id,
        fecha: p.fecha_creacion,
        baja_id: p.activo_baja_id ?? null,
        opciones: (p.peticion_fichaje_opcion ?? [])
          .map((o: any) => ({ activo_id: o.activo_id, prioridad: o.prioridad }))
          .sort((a: any, b: any) => a.prioridad - b.prioridad),
      };
    }
    return r;
  }

  /** El acta de los fichajes ya resueltos, para el teletipo de la pantalla. */
  async noticiasFichajes(limite = 20): Promise<any[]> {
    const { data, error } = await this.sb.client.rpc('noticias_fichajes', { p_limite: limite });
    if (error) throw error;
    const d = typeof data === 'string' ? JSON.parse(data) : data;
    return Array.isArray(d) ? d : [];
  }

  /**
   * Quién ya no se puede meter en el once de esa jornada porque su partido ya
   * se ha jugado: BLOQUEADO si fue antes de abrir la jornada, CONGELADO si ya
   * ha empezado. La base rebota el once igual; esto es para no ofrecerlos.
   */
  async noAlineables(jornadaId: string): Promise<Record<string, string>> {
    const { data, error } = await this.sb.client
      .rpc('activos_no_editables', { p_jornada_falm: jornadaId });
    if (error) throw error;
    const out: Record<string, string> = {};
    for (const r of (data ?? []) as any[]) out[r.activo_id] = r.motivo;
    return out;
  }

  /**
   * Lo que le falla a la plantilla —pasarse de 23 o del tope de un club— y a
   * quién se puede soltar para arreglarlo. Es lo que bloquea la alineación.
   */
  async infraccionesPlantilla(equipoId: string): Promise<any> {
    const { data, error } = await this.sb.client
      .rpc('infracciones_plantilla', { p_equipo: equipoId });
    if (error) throw error;
    return typeof data === 'string' ? JSON.parse(data) : data;
  }

  /**
   * Suelta a un jugador de la plantilla y lo devuelve al mercado. La base solo
   * lo deja cuando te pasas de 23, que es justo después de fichar.
   */
  async liberarJugador(activoId: string): Promise<number> {
    const { data, error } = await this.sb.client.rpc('liberar_jugador', { p_activo: activoId });
    if (error) throw error;
    return Number(data ?? 0);
  }

  /**
   * El acta de un reparto semanal: quién pidió qué, quién se llevó a quién y
   * cómo se resolvieron los disputados. Sin ventana, la última repartida.
   */
  async actaFichajes(ventana?: string): Promise<any> {
    const { data, error } = await this.sb.client
      .rpc('acta_fichajes', ventana ? { p_ventana: ventana } : {});
    if (error) throw error;
    return typeof data === 'string' ? JSON.parse(data) : data;
  }

  /** Las semanas ya repartidas, de la más nueva a la más vieja. */
  async ventanasFichajes(limite = 20): Promise<any[]> {
    const { data, error } = await this.sb.client.rpc('ventanas_fichajes', { p_limite: limite });
    if (error) throw error;
    const d = typeof data === 'string' ? JSON.parse(data) : data;
    return Array.isArray(d) ? d : [];
  }

  /** En qué semana estamos pidiendo y a qué jornada irá a parar. */
  async ventanaFichajes(): Promise<VentanaFichajes> {
    const { data, error } = await this.sb.client.rpc('ventana_fichajes');
    if (error) throw error;
    const d = typeof data === 'string' ? JSON.parse(data) : data;
    return d as VentanaFichajes;
  }

  /**
   * Crea una petición de fichaje con opciones por prioridad (escritura; RLS dueño).
   * Manda una sola: si ya habia otra viva de este equipo para esta jornada, la
   * cierra antes. La misma regla la aplica falm.procesar_fichajes al repartir,
   * pero cerrarla aqui evita que se amontonen y que el gestor tenga que mirar
   * cuatro peticiones del mismo equipo para saber que quiere.
   */
  async crearPeticion(
    equipoId: string,
    jornadaObjetivoId: string,
    opciones: { activo_id: string; prioridad: number }[],
    ventana: string,
    bajaId: string | null,
    /** La lesión por la que se pide; null es el fichaje de la semana. */
    extraId: string | null = null
  ): Promise<void> {
    // La unidad es la SEMANA, no la jornada: en un parón varias semanas caen en
    // la misma jornada y son fichajes distintos. Cada petición solo sustituye a
    // la suya: la semanal a la semanal y la de una lesión a la de esa lesión.
    let q = this.sb.client
      .from('peticion_fichaje')
      .update({ estado: 'RECHAZADA', fecha_procesamiento: new Date().toISOString(),
                observaciones: 'Sustituida por una petición posterior del mismo equipo' })
      .eq('equipo_falm_id', equipoId)
      .eq('ventana', ventana)
      .eq('estado', 'PENDIENTE');
    q = extraId ? q.eq('fichaje_extra_id', extraId) : q.is('fichaje_extra_id', null);
    const { error: e0 } = await q;
    if (e0) throw e0;

    const { data: pet, error } = await this.sb.client
      .from('peticion_fichaje')
      .insert({ equipo_falm_id: equipoId, jornada_objetivo_id: jornadaObjetivoId,
                estado: 'PENDIENTE', ventana, activo_baja_id: bajaId, fichaje_extra_id: extraId })
      .select('id')
      .single();
    if (error) throw error;
    const filas = opciones.map((o) => ({ peticion_id: (pet as any).id, activo_id: o.activo_id, prioridad: o.prioridad }));
    const { error: e2 } = await this.sb.client.from('peticion_fichaje_opcion').insert(filas);
    if (e2) throw e2;
  }

  /** Equipos FALM de la temporada activa (para elegir rival en intercambios). */
  async equiposFalm(excluirId?: string): Promise<{ id: string; nombre: string }[]> {
    const id = await this.season.ensure();
    const { data, error } = await this.sb.client
      .from('equipo_falm')
      .select('id, nombre')
      .eq('temporada_id', id)
      .order('nombre', { ascending: true });
    if (error) throw error;
    return (data ?? []).filter((e: any) => e.id !== excluirId).map((e: any) => ({ id: e.id, nombre: e.nombre }));
  }

  /** Crea una oferta de intercambio (escritura; RLS dueño del oferente). Expira a 7 días. */
  async crearOferta(
    oferenteId: string, receptorId: string,
    ofrecidos: string[], solicitados: string[], comentario: string
  ): Promise<void> {
    const { data: of, error } = await this.sb.client
      .from('oferta_intercambio')
      .insert({ equipo_oferente_id: oferenteId, equipo_receptor_id: receptorId, estado: 'PENDIENTE', comentario })
      .select('id')
      .single();
    if (error) throw error;
    const filas = [
      ...ofrecidos.map((activo_id) => ({ oferta_id: (of as any).id, activo_id, tipo: 'OFRECIDO' })),
      ...solicitados.map((activo_id) => ({ oferta_id: (of as any).id, activo_id, tipo: 'SOLICITADO' })),
    ];
    const { error: e2 } = await this.sb.client.from('oferta_activo').insert(filas);
    if (e2) throw e2;
  }

  /** Ofertas de intercambio donde el equipo es oferente o receptor, con activos y nombres. */
  async ofertas(equipoId: string): Promise<OfertaIntercambio[]> {
    const { data, error } = await this.sb.client
      .from('oferta_intercambio')
      .select(
        'id, estado, comentario, fecha_creacion, fecha_expiracion, equipo_oferente_id, equipo_receptor_id, ' +
        'oferente:equipo_oferente_id (nombre), receptor:equipo_receptor_id (nombre), ' +
        'oferta_activo (tipo, activo:activo_id (id, tipo, ' +
          'jugador_lfp:jugador_lfp_id (nombre, apellido, posicion, foto, equipo_lfp:equipo_lfp_id (escudo)), ' +
          'equipo_lfp:equipo_lfp_id (nombre, escudo)))'
      )
      .or(`equipo_oferente_id.eq.${equipoId},equipo_receptor_id.eq.${equipoId}`)
      .order('fecha_creacion', { ascending: false });
    if (error) throw error;
    const mapAct = (a: any) => {
      const def = a.tipo === 'DEFENSA';
      return {
        nombre: def ? `Portería ${a.equipo_lfp?.nombre ?? ''}`.trim()
          : `${a.jugador_lfp?.nombre ?? ''} ${a.jugador_lfp?.apellido ?? ''}`.trim(),
        posicion: def ? 'PORTERO' : a.jugador_lfp?.posicion,
        foto: def ? null : a.jugador_lfp?.foto,
        escudo: def ? a.equipo_lfp?.escudo : a.jugador_lfp?.equipo_lfp?.escudo,
      };
    };
    return (data ?? []).map((o: any) => ({
      id: o.id,
      estado: o.estado,
      comentario: o.comentario,
      fecha: o.fecha_creacion,
      expira: o.fecha_expiracion,
      soyOferente: o.equipo_oferente_id === equipoId,
      oferente: o.oferente?.nombre ?? '?',
      receptor: o.receptor?.nombre ?? '?',
      ofrecidos: (o.oferta_activo ?? []).filter((x: any) => x.tipo === 'OFRECIDO').map((x: any) => mapAct(x.activo)),
      solicitados: (o.oferta_activo ?? []).filter((x: any) => x.tipo === 'SOLICITADO').map((x: any) => mapAct(x.activo)),
    }));
  }

  /**
   * Responde a una oferta. Va por RPC y no por update directo porque aceptar
   * mueve de verdad los jugadores entre plantillas, y hay que comprobar por los
   * dos lados el tope de 23 y el cupo por club. La función valida además que
   * solo el receptor acepte o rechace, y solo el oferente cancele.
   */
  async responderOferta(id: string, estado: 'ACEPTADA' | 'RECHAZADA' | 'CANCELADA'): Promise<void> {
    const { error } = await this.sb.client.rpc('oferta_responder', {
      p_oferta: id,
      p_estado: estado,
    });
    if (error) throw new Error(error.message);
  }

  /** Fichajes extra por lesión de un equipo (con el nombre del lesionado). */
  async fichajesExtra(equipoId: string): Promise<{ id: string; lesionado: string; url: string | null; usado: boolean; anulada: string | null }[]> {
    const { data, error } = await this.sb.client
      .from('fichaje_extra')
      .select('id, url_noticia, usado, anulada, activo:activo_lesionado_id (tipo, ' +
        'jugador_lfp:jugador_lfp_id (nombre, apellido), equipo_lfp:equipo_lfp_id (nombre))')
      .eq('equipo_falm_id', equipoId)
      .order('fecha_solicitud', { ascending: false });
    if (error) throw error;
    return (data ?? []).map((f: any) => {
      const a = f.activo;
      const def = a?.tipo === 'DEFENSA';
      return {
        id: f.id,
        lesionado: def ? `Portería ${a?.equipo_lfp?.nombre ?? ''}`.trim()
          : `${a?.jugador_lfp?.nombre ?? ''} ${a?.jugador_lfp?.apellido ?? ''}`.trim(),
        url: f.url_noticia,
        usado: f.usado,
        anulada: f.anulada ?? null,
      };
    });
  }

  /** Solicita un fichaje extra por lesión (escritura; RLS dueño). */
  async crearFichajeExtra(equipoId: string, activoLesionadoId: string, url: string): Promise<void> {
    const { error } = await this.sb.client
      .from('fichaje_extra')
      .insert({ equipo_falm_id: equipoId, activo_lesionado_id: activoLesionadoId, url_noticia: url || null, usado: false });
    if (error) throw error;
  }

  /** Premios ganados por un equipo. */
  async misPremios(equipoId: string): Promise<PremioItem[]> {
    const { data, error } = await this.sb.client
      .from('premio')
      .select('tipo, posicion, importe, pagado, jornada_falm:jornada_falm_id (numero), competicion:competicion_id (nombre)')
      .eq('equipo_falm_id', equipoId)
      .order('created_at', { ascending: false });
    if (error) throw error;
    return (data ?? []).map((p: any) => ({
      tipo: p.tipo,
      posicion: p.posicion,
      importe: p.importe,
      pagado: p.pagado,
      concepto: p.jornada_falm ? `Jornada ${p.jornada_falm.numero}` : p.competicion?.nombre ?? p.tipo,
    }));
  }
}
