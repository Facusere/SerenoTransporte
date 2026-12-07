# AGENTS.md — Contrato del Proyecto Transporte Sereno

Reglas de negocio e invariantes técnicos obligatorios en `core/`, `database/` y `app/`:

1. **Dinero en centavos enteros:** Toda cantidad monetaria se representa en `number` entero en `core/`/`app/` y `BIGINT` en PostgreSQL (`123456` = `$ 1.234,56`). Prohibido usar coma flotante para importes. Cada concepto de sueldo se redondea al centavo entero antes de sumar.
2. **Alcance fiscal y legal:** El sistema **no emite recibos legales de sueldo** (eso sigue en Holistor) ni **liquida impuestos** (ARCA/estudio contable). Calcula `recibo teórico` y `pago real`, y entrega tablas listas para copiar/exportar.
3. **Cobro y margen del 0,2 %:** Se factura por **litros cargados** en tambo. El margen permitido del **0,2 %** entre cargado y descargado se evalúa **por mes y por empresa** a valor leche actual (`modo` configurable `'total'` o `'exceso'`). El aviso por viaje es solo preventivo.
4. **Revisión posterior sin frenar al chofer:** El chofer carga su parte con el camión detenido y lo envía sin esperar aprobación previa. El Empleador (Papá) revisa, aprueba o devuelve con motivo obligatorio después; Contaduría (Mamá) no puede cerrar el mes si queda algún parte en `borrador`, `enviado` o `devuelto`.
5. **Aislamiento de roles y auditoría:** Un chofer ve únicamente sus propios partes, adelantos, préstamos y francos (con visibilidad de haberes gobernada por `nivel_visibilidad_chofer`: `'B' | 'C' | 'D'`). Ningún usuario puede modificar ni borrar entradas de `audit_log`. La desactivación de perfil (`activo = false`) revoca el acceso de inmediato en RLS.
6. **Automatización aprobada (`M1–M5, M8–M10`):** Mantener cero doble carga entre operaciones y finanzas (sin forzar asientos automáticos ocultos M6 ni reglas ARCA automáticas M7 no solicitadas).
