# Cambios

## Sin publicar

- Distribución del grafo rehecha: selector «Distribución» (Automática, Horizontal, Vertical y Circular) en la barra del grafo. La automática calcula las candidatas, las traza y elige la de menor coste según solapes, aristas que atraviesan nodos o tarjetas, cruces, zoom necesario, aprovechamiento del lienzo, longitud y coherencia con el orden del recorrido.
- Distribución circular sobre un óvalo con la proporción del lienzo: destinos obligatorios en el perímetro por orden de visita, ubicaciones intermedias dentro, y un único nodo cuando el recorrido vuelve al origen. Es solo visual: no crea conexiones. Un regreso sin conexión se indica como «Enlace pendiente» en el recorrido.
- Nodos desconectados en filas aparte bajo el recorrido principal. Enrutado ortogonal con anclajes en los cuatro lados (flujo vertical y diagonal) y separación entre aristas paralelas.
- Posiciones por ámbito: el viaje completo y cada tramo guardan las suyas (`legLayouts`), y el modo elegido (`layoutMode`) se guarda y exporta; los ficheros anteriores reciben «Automática». Reorganizar actúa solo sobre el ámbito visible, pide confirmación si hay posiciones manuales y se deshace y rehace.
- «Centrar grafo» y el redimensionado de ventana encuadran sin límite de zoom mínimo ni recorte, reservando el espacio de la leyenda.
- Se elimina la distribución antigua por niveles de un solo sentido (`autoLayout(nodes, edges, startIds)`) y el zoom mínimo de apertura.
- Rediseño: cabecera compacta con menú «Archivo» y selector de tema; pestañas Planificación, Comparador e Itinerario; resumen del recorrido; ancho completo y pie sin acciones.
- Configurador simplificado (nombre, viajeros, moneda, fechas, noches calculadas y recorrido con regreso calculado). Equipaje, tiempo mínimo de conexión, estancias mínimas y preferencias pasan al Comparador.
- Grafo con selector de ámbito (todo el viaje o cada tramo), cobertura por tramo con estado «con incompatibilidades», rutas parciales, barra de herramientas única y panel contextual que solo aparece al seleccionar (inferior en móvil; se cierra con botón, Escape o clic en vacío).
- Deshacer y rehacer centralizados por instantáneas del viaje.
- Equipaje con admisión por categoría (Permitido, No permitido, Sin confirmar): las cuatro categorías siempre visibles y detalles solo si se permite; «sin confirmar» no se interpreta como gratuito.
- Comparador con ámbito completo o por tramo, filtros (equipaje, presupuesto, duración, transbordos, conexión mínima, estancias, medios, horarios y compatibilidad de equipaje), orden, alternativas destacadas, comparación parcial con costes condicionales y motivos cuando no hay resultados.
- Itinerario elegido, guardado por identificadores, cronológico y con aviso si deja de ser compatible.
- Eliminar una ubicación conserva el destino obligatorio asociado y avisa de las conexiones afectadas.
- Tooltips con retardo de 600 ms; ejemplo ficticio completado (3 de 3 tramos cubiertos).
- Esquema JSON 5 (`filters`, `itinerary`) con migración desde el 4; se eliminan `requirements`, `groupRequirements`, `sort`, `route.minConnection` y `minNights` por parada.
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
