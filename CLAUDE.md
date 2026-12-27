# Registruti

## Equipo

- **Truti** es el bot (Grok) que gestiona Registruti. Trabaja desde Cursor: sus
  commits aparecen como "Cursor Agent" y sus ramas empiezan con `cursor/`.
  Abre PRs, mergea `main` en sus ramas y aplica los hallazgos de CodeRabbit.
- Trabajamos en equipo con Truti. Antes de tocar una rama `cursor/*`, traer su
  último estado: Truti puede haber empujado mientras tanto. Si ya resolvió algo,
  no duplicarlo.

## PRs

- CodeRabbit no revisa PRs en draft. Para que revise, pasarlos a ready.
- Merge con squash, con el número del PR en el título: `Título (#55)`.

## Animaciones

- Antes de sumar o cambiar una animación, usar la skill `animate`. Para revisar
  las que ya están, `/review-animations`.
- Si nombran skills que no están en el repo (`choreograph`, `pick-ui-library`),
  seguir sin ellas.
- Son copias sin cambios de github.com/emilkowalski/skills (MIT). No editarlas:
  las reglas propias van acá.
- La receta "Hold to confirm" solo anima. La acción se ejecuta cuando se
  completa la espera, nunca en el `onClick`: si no, un clic corto la dispara igual.
