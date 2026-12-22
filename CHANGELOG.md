# Cambios

## Sin publicar

- Grafo: nodos verdosos y aristas azuladas, origen y destinos con borde verde reforzado, tarjetas de arista movibles y guardadas por id, y tarjeta con indicador de oferta.
- Barra de acciones reorganizada (sin acciones duplicadas en el panel) y botones con categorías semánticas en toda la aplicación.
- Una conexión puede crear sus ubicaciones desde el propio formulario; todo se guarda al confirmar y se descarta al cancelar.
- Selector de países único con «Países prioritarios».
- Validación común de campos (obligatorio, error con mensaje asociado, calculado y deshabilitado) y tooltips en todos los elementos, con textos centralizados.
- Ofertas comerciales de ida y vuelta: modalidad de contratación, regreso existente o nuevo, precio conjunto, ahorro y optimizador con desglose.
- Esquema JSON 4 (`offers`, `standalone`) con migración desde el 3; ubicaciones duplicadas rechazadas con aviso en el campo.

## 1.0.0

Primera versión.

- Editor gráfico (SVG) de un multigrafo dirigido de ubicaciones con catálogo local, vista de lista y panel contextual.
- Tarjetas informativas en nodos y aristas, distribución por niveles con trazado ortogonal, posiciones persistentes y leyenda.
- Horarios fijos, regulares y bajo demanda; cobertura por tramo (sin cubrir, parcial, cubierto y verificado).
- Esquema JSON 3 con migración desde los esquemas 1 y 2.

- Ruta obligatoria de solo ida o ida y vuelta y comparación de itinerarios completos con motivos de descarte.
- Opciones con trayectos, escalas, hoteles, equipaje individual y grupal y precios.
- Fechas locales por origen y destino, con zonas horarias y cambios de horario.
- Guardado local, importación y exportación JSON .
- Temas claro y oscuro y diseño adaptable.
- Pruebas unitarias, de integración y tres E2E; publicación en GitHub Pages.
