# Bitácora — guía para Claude

PWA privada para dejar hábitos (ciclo de 90 días, racha, disparadores y premios cada 7 días; sin dinero). Se usa en un Android, instalada desde Chrome.
Es independiente de cualquier otra app: no compartas código en tiempo de ejecución ni datos. Única excepción acordada: los porcentajes semanales de la semana victoriosa con Val Q (ver abajo).

## Privacidad: reglas que no se rompen

- **El repositorio y el sitio publicado son públicos.** Nunca pongas en el código, en los commits ni en los issues datos de la persona: sus hábitos, frases, disparadores propios, montos, premios, nombre, horarios ni respaldos.
- Lo personal entra a la app **solo desde el teléfono**: configuración a mano o un archivo `config` que nunca se sube al repositorio (`.gitignore` bloquea los nombres habituales).
- Los datos se guardan **solo cifrados** (`src/lib/vault.ts`): una llave de datos al azar (AES-GCM), envuelta por el patrón (PBKDF2) y opcionalmente por la huella (passkey con PRF). Nunca guardes el patrón ni datos en texto plano. Las únicas preferencias sin cifrar son el tema y la apariencia (`bitacora.theme`, `bitacora.look`: color y tamaño de letra), el aviso de instalación (`bitacora.install-hint`) el aviso de huella (`bitacora.bio-promo`) y la última versión vista (`bitacora.seen-version`, para «Novedades»); ninguna dice nada de la persona. Para la semana victoriosa, cada app publica **solo números** (el porcentaje de cada semana, por fecha) en `bitacora.semanas` y lee `val-quirurgico.semanas`: nunca nombres de hábitos, disparadores ni montos. Para la tienda de ⭐ de Val Q (2.11, Val Q 3.13), publica en `bitacora.estrellas` **solo números por fecha** (`starDays`: 1 ⭐ por día limpio, con comodín no, y +3 el día que la mejor racha llega a un escalón; últimos 60 días, `writeStars`).
- La imagen del reporte no muestra nombres de hábitos ni disparadores.
- Sin analítica ni librerías externas: la única conexión a internet es la sincronización cifrada (abajo).
- **Sincronización celular ↔ tablet** (`src/lib/sync.ts`, `src/lib/syncSetup.ts`, pedido de la persona): con un código de sincronización (5 palabras + número, guardado solo dentro de los datos cifrados), el estado se cifra en el dispositivo (PBKDF2 + AES-GCM, llave derivada del código) y se guarda en Supabase (`atusufrroqtbbuffzjrw`) por funciones `put_blob`/`get_blob` que no permiten listar. El servidor solo ve texto ilegible. Un dispositivo recién vinculado nunca pisa la nube: si ya tiene datos propios, pregunta cuáles se quedan y guarda una copia cifrada para «Deshacer» (14 días). Antes de subir siempre mira la nube; si los dos cambiaron, se juntan (`src/lib/merge.ts`, con la última versión en común guardada cifrada en `<app>.sync-base`). Única llamada a internet permitida; la llave pública (publishable) puede estar en el código, la secreta nunca.
- **Widget (app «Rachas»)** (`src/lib/widget.ts`): por postMessage, solo dentro del teléfono, se mandan **solo números** (racha, % por día, ahorro, días para el escalón y, por hábito en el orden de la app, racha, % y cómo va hoy) para hoy, mañana y pasado mañana. Nunca nombres de hábitos, disparadores ni premios. El canal llega sin ventana de origen (`source` null) y con origen `android-app://<sitio>`: Chrome actual guarda solo el sitio, sin el paquete (`isRachasChannel`).
- **Rojo, el asistente de voz de la laptop** (pedido de la persona, 30/11/2026; `src/lib/rojo.ts`): solo en la laptop (nunca en el celular ni en la tablet), el mismo resumen del widget se manda también a `http://127.0.0.1:8765/apps`, el asistente que corre en esa misma computadora. No sale a internet y no agrega datos: es exactamente lo que ya recibe Rachas. Mientras la app está abierta se repite cada minuto (por si Rojo se prendió después); si Rojo está apagado, no pasa nada. Chrome pide un permiso una vez para el sitio; `/rojo.html` del sitio raíz ayuda a darlo.

## Reglas del producto

- Interfaz en **español de Bolivia**, con tono directo y respetuoso. **Sin culpa**: una caída es información (se anota el disparador), no un fracaso.
- Día limpio = todos los hábitos en "ok" (o un comodín). Una caída suelta no rompe la racha; dos días seguidos sin día limpio la reinician; hoy incompleto y sin caídas todavía no cuenta.
- **Racha por hábito** (`habitRuns` en `src/lib/engine.ts`): días seguidos en «ok» de cada hábito (una caída reinicia solo ese; un comodín cuenta como «ok»; hoy sin marcar no corta) y % de días limpios del ciclo. Se ve en Hoy con el color del hábito (`--h1` … `--h6`) y, sin nombres, en el widget (por color y orden).
- Escalones: el primero a los 3 días (`FIRST_STEP`, 2.10: con rachas cortas, un logro cerca engancha más) y después cada 7 días de racha (`STEP`), ganados con la **mejor** racha. Con premio en `settings.milestones` (se reclama al llegar, sin pagar nada); si no, cofre (el último, doble): un comodín o una noche de series. Ciclo de 90 días.
- **Sin dinero** (pedido de la persona): en ningún lado se muestran Bs ni precios. Los montos viejos (`value` de tipo `bs`, `price`, `partyBonus`) quedan guardados y ocultos por si algún día vuelven. Desde la 2.10 tampoco se muestra lo «recuperado» (horas o días por día limpio, «Dije no a una fiesta»): los datos quedan guardados y ocultos; el widget recibe `horas: 0`. Una caída no resta.
- **SOS** (2.10, `UrgeOverlay`): 1) qué lo disparó; 2) el plan «si pasa X, hago Y» de ese disparador (`settings.plans`, se escribe en el teléfono); 3) 10 minutos con la ola, respiración, tu gran premio y 3 ideas para moverte; 4) «Lo pasé» o «Caí», sin culpa. Cada uso queda en `urgeLog` (solo hora, disparador y cómo terminó) y suma al **mapa de disparadores** (Análisis). Al caer también se puede escribir qué pasó (`DayRecord.notes`).
- **Versiones viejas en el otro dispositivo** (`src/lib/compat.ts`): al recibir datos, `keepNewFields` recupera de lo local `notes`, `plans` y `urgeLog` si llegaron borrados por una versión que no los conoce; por eso esos campos nunca se borran (`plans` se guarda aunque quede vacío).
- En Ajustes → Hábitos hay sugerencias genéricas de un toque (`HABIT_SUGGESTIONS`, por ejemplo «Comer mucha sal»). Lo personal sigue entrando solo desde el teléfono.
- Gran premio (`settings.grand`): se reclama desde su fecha o desde el último día del ciclo y, si tiene `weeks`, con esas semanas victoriosas (`src/lib/team.ts`: promedio de Bitácora y Val Q de 80 % o más).
- **Insignias** (`src/lib/badges.ts`): cada bloque de 2 semanas con 80 % limpio de promedio sube un nivel (Bronce, Plata, Oro, Platino, Diamante, Leyenda). Un bloque perdido no quita nada.
- **Ánimo del día** (`DayRecord.mood`, 1 a 5): un toque en Hoy; en Análisis se ve tu porcentaje limpio según tu ánimo.
- **Historial** (`history`, `src/lib/history.ts`): al empezar un ciclo nuevo se guarda un resumen del que termina; se ve en Análisis → Ciclos anteriores.
- Sin botones de borrar datos (pedido de la persona); la única salida es «¿Olvidaste tu patrón?».
- Fechas siempre en `America/La_Paz` (`src/lib/dates.ts`).
- Marcar un día completo debe tomar menos de 30 segundos; los botones miden 48 px o más.

## Reglas técnicas

- La lógica vive en `src/lib/engine.ts` y `src/lib/rewards.ts` como funciones puras, con pruebas en `tests/`. Si cambias una regla, actualiza la prueba.
- El estado tiene `schema: 2`, validado en `src/lib/sanitize.ts`. Si cambias el formato, sube `schema` y migra. Un campo nuevo opcional con valor por defecto en `sanitize.ts` (como `grand.weeks`) no lo cambia. Nunca pierdas datos.
- Respaldo: archivo `.txt` (Chrome Android no comparte `.json`), con opciones de compartir, guardar y copiar.
- Estilos: usa los tokens de `src/styles/app.css`.
- Antes de entregar: `npm run check`.
