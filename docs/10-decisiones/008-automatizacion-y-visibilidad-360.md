# 008 · Automatización de procesos y visibilidad 360° (M1–M5, M8–M10)
- Fecha: 2026-11-25
- Estado: aceptada

## Contexto
Si bien la especificación base cubre la captura operativa y contable (`RF01–RF71`), el objetivo de adopción requiere que tanto choferes como Empleador (Papá) y Contaduría (Mamá) **ingresen la menor cantidad posible de datos manuales** mientras disponen de **visibilidad total** de la operación y las finanzas.

## Decisión
Incorporar al núcleo (`core/`), esquema (`database/`) y aplicación (`app/`) las 8 mejoras aprobadas:
- **M1 · Lectura asistida de tickets (OCR ligero) + Dictado por voz:** Parser tolerante de texto de tickets y reconocimiento de voz en cabina para pre-llenar litros, temperatura, N.º de remito y odómetro antes de confirmar.
- **M2 · Modo Cero Tipeo + Odómetro único encadenado:** Valores por defecto inteligentes por parada (próximo tambo, remito correlativo, `Acidez = OK`, `Caudalímetro`, temperatura habitual, descarga pre-llenada) y encadenamiento automático del odómetro (`Km Salida` = último `Km Llegada` del camión) que actualiza las 22+2 cubiertas y el contador de próximo service.
- **M3 · Bandeja de Aprobación por Excepción:** Clasificación automática de partes (`limpio` / `observado` / `critico`) y aprobación masiva en 1 toque para los limpios.
- **M4 · Despacho inteligente por Lluvia, Francos y WhatsApp de Fábrica:** Sugerencia en 1 toque para asignar el camión de barro ante pronóstico de lluvia en Porteña, pre-asignación del relevo ante francos/vacaciones e importador de rutas pegando el mensaje de WhatsApp de planta.
- **M5 · Auto-cálculo de variables de sueldo desde partes (resuelve D6, D13, D14):** Deducción automática y auditable de horas extras al 50 % y 100 %, comidas, viáticos, domingos, francos no gozados (`6 - gozados`) y km de larga distancia, con edición manual puntual habilitada.
- **M8 · Clonar escala FEDCAM y tarifas + % paritaria:** Actualización mensual en 10 segundos y detector de cambios de tarifa al conciliar liquidaciones de fábrica.
- **M9 · Visibilidad 360°:** Flujo de caja proyectado a 30 días (Empresa / Personal / Consolidado), tabla con códigos oficiales lista para copiar a Holistor, fichas 360° de Camión/Tambo/Chofer y drill-down hasta la foto del comprobante.
- **M10 · Panel "Mi Mes Completo" para Chofer:** Calendario mensual de días, domingos, francos (de 6), horas/km, partes, adelantos y cuotas de mutual, con interruptor configurable `nivel_visibilidad_chofer` (`B`, `C` o `D`).

> **Alcance negativo:** Las propuestas M6 y M7 quedan explícitamente fuera de esta etapa por decisión del usuario.

## Consecuencias
- Se reducen drásticamente los toques en cabina y el re-trabajo manual al cierre de mes sin perder trazabilidad ni capacidad de corrección humana.
