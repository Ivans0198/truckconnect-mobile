# Research: Rediseño visual

Decisiones técnicas del plan. Cada una dice qué se eligió, por qué y qué se
descartó. Los valores de color salen de `LEEME.md` y de los HTML del boceto
(`../truckconnect-mobile-ref/rediseno-2026-12-09/`).

## R1. Los componentes leen roles, no la paleta

**Decision**: `palette` pasa a tener los colores del boceto con nombres
propios (`green900`, `green700`, `sand50`…), y solo `tokens.ts` la lee. Los
componentes usan roles: `colors.*`, `semantic.*` y los grupos con propósito
que ya existen (`cameraColors`, `loginOverlay`). Una regla de ESLint
(`no-restricted-syntax` sobre `palette.` fuera de `src/theme/`) lo impide desde
la base común, probada desde jest como `src/ui/text-lint.test.ts`.

**Rationale**: hoy 28 archivos leen `palette.blue200`, `palette.emerald700` y
otros directamente. Si los tokens solo cambian de valor, esos nombres mienten
(un `blue200` que es verde) y cada historia tendría que tocarlos. Con roles,
cambiar la paleta es un solo cambio, y las pantallas fuera del boceto cambian
de color sin que nadie las abra.

**Alternatives considered**: cambiar los valores manteniendo los nombres
(`blue600` con un verde dentro): rápido, pero engaña a quien lee el código y no
impide que vuelva un color crudo. Migrar cada archivo dentro de su historia:
las historias chocarían en los componentes que comparten (`sign-out-button`,
`confirm-dialog-card`, `notification-bell`), y los 15 archivos de pantallas
fuera del boceto no tienen historia propia.

## R2. Valores de los roles

**Decision**:

| Rol | Valor | Origen |
| --- | --- | --- |
| `colors.primary` | `#0F5C42` | acento del boceto |
| `colors.primaryPressed` | `#0B4A35` | acento oscuro |
| `colors.primaryTint` (nuevo) | `#E1F0E9` | tinte (pestaña activa, chip "Valid") |
| `colors.background` | `#F3F6F4` | fondo |
| `colors.surface` | `#FFFFFF` | tarjetas |
| `colors.surfaceMuted` (nuevo) | `#EEF2F0` | celdas dentro de una tarjeta (datos de Fatigue, chips de la orden) |
| `colors.border` | `#E1E8E4` | divisores y bordes |
| `colors.text` | `#0E1A14` | texto |
| `colors.textMuted` | `#55655C` | texto secundario (5.67:1 sobre el fondo) |
| `colors.onPrimary` | `#FFFFFF` | texto sobre el acento (7.99:1) |
| `semantic.success` | fondo `#E1F0E9`, acento `#1F9D6B`, texto `#0B4A35` | chip "Valid", anillo < 9 h |
| `semantic.warning` | fondo `#FFF1D6`, fondo suave `#FFF6E3`, acento `#E8820C`, texto `#6B4200`, botón `#8A5300` | franja, tarjeta por vencer, punto de Docs |
| `semantic.danger` | fondo `#FDE8E6`, acento `#D92D20`, texto `#B42318` | vencido, rechazado, "Sign out" |
| `semantic.info` | fondo `#E9F0FF`, acento `#1E3FA8`, texto `#1E3FA8` | "Next up", en progreso |
| `brandGradient` | `#0B4A35 → #0F5C42` | Sign in |

`semantic.warning` gana dos campos (`backgroundSoft`, `action`) porque el
boceto usa un fondo más claro para la tarjeta grande y un botón más oscuro que
el texto. Los demás tonos no los necesitan.

**Rationale**: todos los pares de texto pasan 4.5:1 (cálculo en
`data-model.md`). Los acentos `#1F9D6B` y `#E8820C` no pasan 4.5:1 sobre
blanco, así que solo se usan como relleno de gráficos y puntos, nunca para
texto; el test de contraste lo fija.

**Alternatives considered**: el verde del acento (`#0F5C42`) también para el
anillo < 9 h: se confunde con la marca y deja de leerse como semáforo.

## R3. Radios y tipografía

**Decision**: `radius` suma `card: 24`, `hero: 28` y `chip: 14` (el boceto
usa 12 a 16 en chips). Los botones usan `radius.full`. La escala de letra no
cambia: el boceto usa 11 a 13 px en etiquetas, y la regla de 16 px para lo que
se lee manda (FR-008). Las etiquetas no esenciales (nombres de los días de la
semana) siguen en `caption` (12).

**Rationale**: la spec fija 24 y 28; 14 es el punto medio de lo que usa el
boceto. Mantener la escala evita reabrir lo que E7 ajustó para el 130% de
letra del sistema.

## R4. La barra inferior queda en el flujo

**Decision**: `TabBar` se dibuja como píldora blanca con margen lateral, radio
`full` y sombra suave, sobre el fondo de la pantalla, pero sigue ocupando su
lugar debajo del contenido (no es `position: absolute`). La pestaña activa se
marca con fondo `colors.primaryTint`, ícono y texto `colors.primary`. El punto
de Docs sigue saliendo de `tabBarBadge`, con `semantic.warning.accent`.

**Rationale**: si la barra flotara sobre el contenido, cada pantalla con
scroll tendría que sumar espacio abajo (cuatro historias tocando su padding,
y el último elemento tapado si una se olvida). En el flujo se ve igual en una
captura y no cambia nada de las pantallas.

**Alternatives considered**: barra absoluta con un `contentInset` común:
interfiere con `RefreshControl` y con el teclado en los formularios.

## R5. Sombras

**Decision**: un token `shadow.card` (sombra muy suave, `rgba(14,26,20,0.12)`
como en el boceto) para la barra inferior y la tarjeta principal. Las demás
tarjetas no llevan sombra. Máximo dos niveles de elevación, como ya pide
`design-system.md`.

## R6. Qué prueba cada historia

**Decision**:

- Los tests de hoy que buscan textos y roles no se tocan: si uno falla, el
  rediseño cambió contenido (SC-002).
- Cada historia agrega tests de los estilos que decide el boceto con
  `toHaveStyle` sobre roles (`colors.primary`, `semantic.warning.background`,
  `radius.hero`), y tests de que lo marcado "Se quita" no aparece ("See all",
  "Renew", "Edit profile", "Settings", "km", "min").
- Cada historia actualiza las capturas de Playwright de su pantalla en sus
  estados ya cubiertos. Las de referencia las acepta una persona.
- `tests/ergonomics.spec.ts` sigue midiendo 60 px y 16 px en cada pantalla.

**Rationale**: un rediseño se ve, así que la captura es la prueba principal;
los tests de jest fijan las decisiones que una captura no explica (qué token
lleva cada pieza) y protegen el contenido.

## R7. Mockups y sus notas

**Decision**: los HTML y PNG del boceto se copian sobre los mockups 10, 12, 13
y 14. Junto a cada uno va `<nombre>.notes.md` con la tabla de su pantalla de
la spec (qué no se construye, qué conserva la app). `design-system.md` dice
que esas notas mandan sobre el dibujo en el contenido, y el boceto manda en
el estilo.

**Rationale**: el ui-reviewer compara contra el PNG; sin la nota marcaría
como defecto cada elemento que la spec decidió no construir.

## R8. Qué datos pide la app

**Decision**: ninguna query, mutación ni handler de msw cambia. Ningún archivo
de `src/api/` se toca.

**Rationale**: FR-003 y SC-006. Las barras de la semana ya salen de
`/fatigue/week-summary`.
