# Contribuir

1. Usa Node.js 24 e instala con `npm ci`.
2. Antes de proponer un cambio: `npm run lint`, `npm test` y `npm run test:e2e`.
3. Documentación, comentarios y mensajes en castellano; identificadores en inglés.

## Criterios

- La interfaz importa el dominio solo desde `js/domain/index.js`; el dominio no conoce el DOM.
- Sin dependencias de ejecución ni empaquetadores.
- Lo que entra por fichero o almacenamiento pasa por `importTrip`; el formato antiguo solo se conoce en `legacy-import.js`.
- Cada defecto corregido lleva su prueba. Las fechas de las pruebas usan un reloj fijo.
- Los E2E son tres recorridos; los casos límite van en pruebas unitarias.

## Excepción de Stylelint

`no-descending-specificity` está desactivada: cumplirla exige reordenar reglas cuyo orden fija la cascada aprobada, y sus avisos comparan selectores que no compiten por los mismos elementos.
