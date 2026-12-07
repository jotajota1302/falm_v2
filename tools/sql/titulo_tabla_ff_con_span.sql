-- El titulo de cada tabla de futbolfantasy ya no siempre es «Puntos del X</h2>».
--
-- Diciembre 2026 (LL15): la pagina de un partido estrena diseño y el titulo pasa
-- a ser «... del Getafe</span></h2>». La regex no lo reconocia y, al buscar en
-- todo el trozo anterior a la tabla (un mega de pagina), se quedaba con el
-- ultimo «del ...</h2>» que encontraba: el titular de una noticia, «...el once
-- del Valencia en el Coliseum». Resultado: los jugadores del Getafe entraron como
-- si fueran del Valencia (victoria 3-0 y porteria a cero en un 0-3) y el
-- Valencia, sin titulo, no entro.
--
-- Arreglo: admitir un </span> antes del </h2> y mirar solo los ultimos 3000
-- caracteres antes de la tabla, que es donde esta su titulo. La pagina de la
-- jornada se lee igual (comprobado: mismos clubes y mismas filas).
-- Aplicado el 2026-12-07 con respaldo antes-de-arreglar-getafe-valencia-ll15.
do $$
declare d text; nuevo text;
begin
  d := pg_get_functiondef('falm._parsear_tablas_ff'::regproc);
  nuevo := replace(d, $r$regexp_matches(prev.s, 'del\s+([^<]+?)\s*</h2>', 'g')$r$,
                      $r$regexp_matches(right(prev.s, 3000), 'del\s+([^<]+?)\s*(?:</span>\s*)?</h2>', 'g')$r$);
  if nuevo = d then raise exception 'no encuentro la regex del titulo'; end if;
  execute nuevo;
end $$;
