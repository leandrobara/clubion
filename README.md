# Clubion ⚽

Juego anónimo de trayectorias de fútbol. El creador pega un artículo, revisa el resultado y genera un enlace permanente. Cada navegador conserva una partida por desafío. No hay cuentas ni reloj.

## Preparación local

Usá Node.js 22.21 o posterior de la rama 22 y npm. No hace falta Docker.

1. Creá un proyecto en Supabase y elegí una región cercana a la función de Vercel.
2. Abrí SQL Editor en ese proyecto y ejecutá una vez el contenido completo de [001_clubion.sql](supabase/migrations/001_clubion.sql), [002_three_lives.sql](supabase/migrations/002_three_lives.sql), [003_profiles.sql](supabase/migrations/003_profiles.sql) y [004_four_lives.sql](supabase/migrations/004_four_lives.sql). Crea las tablas, permisos, RLS y la función de límites en el esquema público predeterminado. Verificá que la Data API esté habilitada. Si usás otro proyecto para pruebas, aplicá allí también la migración.
3. En el directorio del proyecto ejecutá los comandos siguientes.

```sh
npm install
cp .env.example .env.local
openssl rand -hex 32
```

4. Completá las cinco variables en .env.local. No subas ese archivo ni uses el prefijo NEXT_PUBLIC_.

| Variable | Valor |
| --- | --- |
| SUPABASE_URL | URL del proyecto de Supabase, sin /rest/v1 |
| SUPABASE_SERVICE_ROLE_KEY | Clave privada service_role de las API Keys del proyecto. Solo la usa el servidor |
| SESSION_SECRET | Salida aleatoria del comando openssl. Mantenela estable o se perderá el acceso a las partidas previas |
| APP_URL | http://localhost:3000 en desarrollo. Debe coincidir con el origen exacto desde donde abrís la app |
| WIKIMEDIA_USER_AGENT | Identificador con contacto real, por ejemplo Clubion/1.0 (https://tu-dominio.example/contacto) |

5. Ejecutá `npm run dev` y entrá a [Clubion local](http://localhost:3000). Reiniciá después de cambiar variables. El límite distribuido necesita Supabase incluso para la extracción.

## Verificación

```sh
npm run test
npm run lint
npm run build
npm start
```

Las pruebas de Node usan fixtures reducidas HTML y JSON, respuestas de red controladas y PostgreSQL embebido con PGlite. Se simulan los roles de Supabase en una base efímera. Las pruebas SQL verifican restricciones, aislamiento, unicidad y actualizaciones por versión. No ejercitan la red de Supabase ni sustituyen una prueba contra PostgREST real.

Para verificar la configuración integrada, pegá https://es.wikipedia.org/wiki/Gabriel_Batistuta y revisá las siete etapas y la cesión al Inter. Agregá Batistuta como respuesta si querés aceptar el apellido. Creá el desafío, copiá el enlace y abrilo en dos perfiles distintos. Ordená los clubes, pedí años y recargá. Comprobá que el segundo perfil tenga cuatro vidas. Terminá ambas partidas y verificá el resultado después de recargar y la vista compartida sin respuesta. En producción usá HTTPS para las cookies seguras y el portapapeles.

## Vercel

1. Subí el proyecto con package-lock.json a un repositorio Git privado, excluyendo secretos, node_modules y .next.
2. En Vercel elegí Add New Project, vinculá el proveedor Git e importá el repositorio. Seleccioná Next.js, la raíz del repositorio y Node 22. Usá npm run build.
3. Configurá las cinco variables en Environment Variables para Production. Cambiá APP_URL por el origen HTTPS definitivo, por ejemplo https://clubion.vercel.app si ese es el dominio asignado. Para Preview usá un origen coincidente y preferentemente otra base.
4. Ejecutá Deploy. Si el dominio asignado cambia, actualizá APP_URL y volvé a desplegar para regenerar también los metadatos. Verificá con dos navegadores como se indica arriba. No hay procesos persistentes que administrar.

## Implementación

- src/app contiene las vistas y un Route Handler común en api/[...path]. POST /api/players/extract recibe url. POST /api/challenges recibe el jugador revisado. GET /api/challenges/{id} solo confirma el identificador. POST /api/games recibe challengeId. GET /api/games/{id} entrega el estado de la sesión. POST /api/games/{id}/hint y /guess reciben value y version. Se requiere application/json para escrituras.
- src/lib/model.ts valida y regenera UUID de etapas al guardar. El orden manual del creador prevalece para préstamos y años coincidentes. Los años faltantes se muestran con interrogación. Para marcar una etapa vigente se usa la casilla Actual y fin vacío.
- src/lib/game.ts centraliza las reglas y proyecta el estado público. Solo cuentan el nombre, el nombre completo y los alias explícitos. Se ignoran puntuación, espacios, acentos y mayúsculas. Los apodos son pistas. Si un alias revela la respuesta en una pista, quitá uno de los dos. Las pistas se eligen en cualquier orden hasta que queda una vida. Cada pista, incluido el orden cronológico, cuesta una vida y diez puntos. Un error cuesta una vida y quince puntos. Al ganar se parte de cien y se suman veinticinco si no hubo pistas pagas.
- src/lib/session.ts y store.ts usan una cookie aleatoria HttpOnly, SameSite Lax, Secure en producción, con duración renovable de un año. Se guarda su HMAC. El mismo perfil comparte sesión entre pestañas. Borrar cookies permite otra partida. No hay recuperación entre dispositivos. El desafío es inmutable para la aplicación. Una clave única protege el inicio y una actualización condicional por versión y propietario admite una sola jugada por versión. Un reintento obsoleto recupera el estado vigente.
- El cuerpo se limita a 64 KB. PostgreSQL limita por IP y recurso a 12 solicitudes por minuto o 80 para partidas. Fuera de Vercel, sin encabezados de IP confiables, las solicitudes locales comparten cuota. No se exponen tablas a clientes anónimos ni autenticados. Los metadatos son genéricos.

## Extracción y límites

src/lib/wikipedia.ts consulta el HTML REST de Wikipedia y, si falla, el artículo HTML en el mismo dominio. Solo admite artículos HTTPS de es/en.wikipedia.org y sus variantes móviles. Reconstruye el destino, descarta parámetros y fragmentos y rechaza redirecciones HTTP. Cada consulta tiene un máximo de 6,5 segundos y 6,5 MB. Wikidata aporta alias y ciudadanía cuando falta la nacionalidad. Si falla esa fuente, se conserva lo verificable en Wikipedia.

Las estructuras de las fichas cambian. Se reconocen listas de trayectoria, filas de carrera profesional y algunas tablas de clubes. Las fichas con secciones mezcladas, filiales, cesiones sin marcar, intervalos ambiguos, tablas con celdas combinadas o artículos redirigidos pueden fallar o necesitar correcciones. No se reconstruyen temporadas desde la prosa. Si no hay carrera reconocible, probá el artículo en el otro idioma. Los títulos son una selección parcial del palmarés. El dato de color automático usa la posición cuando está disponible. Los nombres propios y competiciones pueden conservar el idioma original. Revisá los alias de Wikidata, los títulos, las fechas y las pistas antes de crear. El filtro de coincidencias textuales no puede detectar toda revelación indirecta ni verificar las correcciones manuales.

La auditoría inicial de producción de npm señaló cuatro avisos moderados en la cadena css-what de Cheerio. Los selectores son constantes del servidor. No se admite CSS enviado por usuarios. Revisá actualizaciones compatibles antes de publicar.

En producción en Vercel, si se omiten APP_URL y SESSION_SECRET, Clubion usa VERCEL_PROJECT_PRODUCTION_URL y deriva un secreto de sesión con HMAC de SUPABASE_SERVICE_ROLE_KEY. Rotar esa clave invalida las sesiones derivadas.
