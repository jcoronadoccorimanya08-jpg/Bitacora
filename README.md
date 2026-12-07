# Bitácora

Registro diario **privado** para dejar hábitos, en ciclos de 90 días: racha, metas de racha y disparadores. Tus premios viven en **Val Q**: cada día limpio suma ⭐ allá.
Funciona sin internet, se instala en el celular y guarda todo **cifrado** en el teléfono, protegido con **patrón y huella**.

**Abrir la app:** https://jcoronadoccorimanya08-jpg.github.io/Bitacora/

## Instalarla en Android

1. Abre el link en **Chrome** (no dentro de otra app).
2. Toca **Instalar** en la tarjeta verde, o abre el menú **⋮ → Instalar aplicación**.
3. Ábrela desde el ícono **Bitácora**. Si no está en la pantalla de inicio, búscala en tus aplicaciones.

## Cómo funciona

- Cada día marcas cada hábito como cumplido o como caída. Si caes, anotas **qué lo disparó** (estrés, cansancio, noche con el celular…).
- **Día limpio:** todos los hábitos cumplidos.
- **Racha que perdona:** una caída suelta no rompe la racha, solo no suma. Dos días seguidos sin día limpio la reinician.
- **Hasta 10 hábitos:** uno nuevo cuenta desde el día que lo agregas, así no te quita la racha ni cambia tus días pasados.
- **Sin dinero:** no se muestran Bs ni lo «recuperado».
- **Metas de racha:** a los 3 días y después cada 7 (7, 14, 21…). Cada día limpio suma 1 ⭐ y cada meta 3 ⭐ en Val Q, donde eliges y reclamas tus premios y tu gran premio. Solo viaja el número.
- **Comodín:** los que ganaste en versiones anteriores siguen en Hoy y salvan un día malo para la racha.
- **Semana victoriosa con Val Q:** si el promedio de las dos apps en la semana llega a 80 %, la semana es victoriosa. Las dos apps se pasan solo esos porcentajes y tus ⭐, nunca tus hábitos.
- **Insignias cada 2 semanas:** Bronce, Plata, Oro, Platino, Diamante y Leyenda. Cada bloque de 2 semanas con 80 % limpio de promedio sube un nivel.
- **Historial de ciclos:** al empezar un ciclo nuevo, el resumen del anterior queda en Análisis.
- **SOS:** cuando llega el antojo, eliges qué lo disparó, ves tu plan, tu racha y tu próxima meta, y te acompaña 10 minutos respirando.
- **Análisis:** tu montaña (promedio de 7 días), semanas, insignias, historial, disparadores y caídas por día.
- **Apariencia:** tema automático, oscuro, **negro puro** o claro; cuatro colores y letra grande (Ajustes → Apariencia).
- **Cómo funciona:** todas las reglas, con tus números, en Ajustes → App.
- **Reporte:** una **imagen** para compartir (no muestra tus hábitos ni tus disparadores) y un texto para pedirle a Claude un análisis sin juicios.

## Privacidad

- **Patrón** al abrir la app y al volver a ella; con **huella** si tu teléfono lo permite (passkey con PRF).
- Los datos se cifran con **AES-GCM de 256 bits** usando una llave al azar. Esa llave se abre con tu patrón (**PBKDF2-SHA256**, 250 000 iteraciones) o con tu huella. El patrón no se guarda en ninguna parte.
- No hay cuentas, servidores ni analítica, y el código no contiene datos de nadie. Tus hábitos se configuran en el teléfono.
- **Si olvidas el patrón, los datos no se pueden recuperar.** Haz respaldos: Ajustes → Respaldo → *Guardar en Drive o compartir*, *Guardar en el celular* o *Copiar respaldo*. El respaldo es un `.txt` cifrado que se abre con tu patrón.

## Archivo de configuración (opcional)

Para no escribir todo a mano, la primera pantalla acepta un archivo `.txt` (o su texto pegado) como este:

```json
{
  "app": "bitacora",
  "kind": "config",
  "habits": [
    {
      "name": "Ejemplo",
      "q": "¿Día limpio?",
      "ok": "Limpio",
      "fail": "Caí",
      "phrase": "Una frase para el momento difícil"
    }
  ],
  "triggers": ["Estrés", "Cansancio"]
}
```

Hasta 10 hábitos. Los campos de versiones anteriores (`value`, `milestones`, `grand`, `partyBonus`) se aceptan y se guardan, pero ya no se muestran.
Ese archivo es personal: **no lo subas a este repositorio**.

## Desarrollo

Requiere Node 22.

```bash
npm ci
npm run dev       # servidor de desarrollo
npm test          # reglas, racha, ⭐, cifrado y respaldos (Vitest)
npm run e2e       # pruebas en un teléfono simulado (Playwright), incluida la huella simulada
npm run check     # todo lo anterior + build
npm run icons     # regenerar los íconos
```

Cada `push` a `main` corre las pruebas y, si pasan, publica en GitHub Pages. La app instalada muestra el aviso **«Hay una versión nueva → Actualizar»**.

### Estructura

| Ruta | Qué contiene |
| --- | --- |
| `src/lib/engine.ts` | Reglas: racha, día limpio, hábitos desde su día, ⭐, montaña y semanas |
| `src/lib/rewards.ts` | Comodines (los que quedan de versiones anteriores) |
| `src/lib/crypto.ts`, `biometric.ts`, `vault.ts` | Cifrado, huella (passkeys) y bóveda local |
| `src/lib/store.ts` | Estado, bloqueo y acciones |
| `src/screens/` | Hoy, Análisis, Ajustes, configuración inicial y bloqueo |
| `tests/`, `e2e/` | Pruebas unitarias y en un Galaxy simulado |

## Créditos

Tipografías [Inter](https://rsms.me/inter/) y [Barlow Condensed](https://tribby.com/fonts/barlow/) (OFL). Íconos basados en [Lucide](https://lucide.dev) (ISC).
