# Portal de Solicitudes de Leasing — Teklease

Sistema web institucional para la recepción, procesamiento y aprobación de solicitudes de leasing de **Teklease (Richford Paraguay S.A. / MERGAL S.A.)**, sincronizado directamente con el módulo de **Aprobaciones de Odoo 18** vía API Backend (XML-RPC) y con el flujo de verificación de identidad biométrica de **Didit** coordinado a través de **n8n**.

**URL de Producción:** [https://formulario.teklease.com.py](https://formulario.teklease.com.py)

---

## 📋 Proceso de Verificación SIFEN en 3 Etapas

El proceso de solicitud de leasing integra validación documental, geográfica y de identidad estructurada en tres etapas para dar cumplimiento a los requerimientos de facturación electrónica (SIFEN) y análisis crediticio:

| Etapa | Nombre | Descripción |
| :---: | :--- | :--- |
| **1** | **Identidad** | Validación de C.I., datos personales y verificación biométrica facial en Didit |
| **2** | **Ubicación** | Normalización y geolocalización de domicilio para facturación electrónica SIFEN |
| **3** | **Análisis** | Creación y procesamiento de la solicitud en Odoo Approvals (`approval.request`) |

---

## 🔄 Arquitectura y Flujo de Trabajo

El sistema implementa el patrón **Backend-for-Frontend (BFF)** con Node.js y Express, aislando por completo la base de datos y credenciales de Odoo del navegador del usuario.

```mermaid
sequenceDiagram
    autonumber
    actor Cliente as Solicitante / Agente
    participant Web as Web (React 19 / Vite)
    participant BFF as Backend BFF (Express + Cache)
    participant Odoo as Odoo 18 (XML-RPC)
    participant n8n as n8n Webhook
    participant Didit as Didit Identity API

    Note over Web,BFF: Carga inicial ultrarrápida vía /api/catalogos/inicio (Caché TTL)
    Cliente->>Web: Completa formulario y adjunta documentos (máx. 6)
    Web->>BFF: POST /api/solicitudes (Payload validado y sanitizado)
    BFF->>Odoo: Crea aprobación (approval.request) + Adjunta archivos (ir.attachment)
    BFF->>n8n: Notifica webhook con ID de aprobación y canal de verificación
    n8n->>Didit: POST /v3/session/ (Genera sesión de verificación biométrica)
    n8n-->>BFF: Retorna Didit Verification URL
    BFF-->>Web: Respuesta 200 OK con URL de redirección
    Web-->>Cliente: Redirige automáticamente a Didit
    Cliente->>Didit: Realiza captura de C.I. y selfie biométrica
    Didit->>n8n: Webhook Callback con resultado de identidad
    n8n->>Odoo: Actualiza estado de aprobación y datos validados en Odoo
```

---

## 📖 Paso a Paso — Completar el Formulario

Guía operativa para solicitantes y agentes comerciales al momento de ingresar una nueva solicitud.

### PASO 1 — Acceder al portal
1. Abrir el navegador web (Google Chrome, Mozilla Firefox, Microsoft Edge o Safari).
2. Ingresar a la URL: **[https://formulario.teklease.com.py](https://formulario.teklease.com.py)**
3. Se cargará la pantalla de **"Solicitud de Leasing"** con el formulario *"Nuevo Formulario de Registro"*.
4. ⚠️ **Verificar indicador:** Comprobar que en la barra superior derecha figure el indicador **"● Conexión Segura"** (o *"● Odoo 18 Ready"*), confirmando comunicación activa con el servidor.

---

### PASO 2 — Completar Datos Personales
Completar los siguientes campos obligatorios (marcados con `*`):

| Campo | Descripción / Formato |
| :--- | :--- |
| **NOMBRE COMPLETO \*** | Nombre y apellido del solicitante. *Ej: Juan Pérez* |
| **CORREO ELECTRÓNICO \*** | Email válido para notificaciones. *Ej: usuario@gmail.com* |
| **TELÉFONO \*** | Formato Paraguay: iniciar con `09` seguido de 8 dígitos (10 dígitos en total). *Ej: 0981123456* |
| **NÚMERO DE CÉDULA \*** | Solo números (sin puntos ni letras). *Ej: 1234567* |

---

### PASO 3 — Seleccionar Canal de Verificación de Identidad
Elegir **UNO** de los dos métodos disponibles para la validación:
- `● Correo Electrónico` *(opción recomendada por defecto)*
- `○ Teléfono (WhatsApp / SMS)`

> **Nota SIFEN:** Este canal será utilizado por la plataforma para enviar el enlace y código de verificación biométrica de identidad.

---

### PASO 4 — Seleccionar Tipo de Cliente y Fecha de Nacimiento
- **TIPO CLIENTE \*:** Hacer clic en el desplegable y seleccionar el tipo correspondiente (los tipos se obtienen directamente desde Odoo).
- **FECHA DE NACIMIENTO \*:** Ingresar en formato `dd/mm/aaaa` o utilizar el calendario interactivo.
- *(Condicional)* **CUENTA CATASTRAL:** Si el tipo de cliente seleccionado lo amerita (ej. clientes de tipo recolectora o propiedades con catastro específico), se habilitará el campo de texto libre para ingresar la cuenta catastral correspondiente.

---

### PASO 5 — Completar Información de Ubicación
Los campos geográficos se habilitan en **cascada reactiva** (cada selección desbloquea y filtra el siguiente nivel):

1. **DEPARTAMENTO \*:** Seleccionar del desplegable. *(Si el cliente reside en Asunción o Gran Asunción, seleccionar `CENTRAL`)*.
2. **DISTRITO \*:** Se habilita de inmediato al seleccionar el departamento.
3. **CIUDAD \*:** Se habilita al seleccionar el distrito.
4. **BARRIO \*:** Se habilita al seleccionar la ciudad.
5. **CALLE PRINCIPAL \*:** Ingresar manualmente el nombre de la calle o avenida. *Ej: Avda. San Martín*.
6. **CALLE SECUNDARIA \*:** Ingresar la intersección o referencia transversal. *Ej: Esq. Las Magnolias*.

---

### PASO 6 — Completar Información de Leasing
Configuración comercial del equipo solicitado:

| Campo | Descripción |
| :--- | :--- |
| **PACK DE LEASING \*** | Seleccionar el paquete de leasing disponible (obtenido desde Odoo). |
| **MODELO \*** | Se habilita al seleccionar el Pack. Elegir el modelo de terminal/equipo. |
| **COLOR \*** | Se habilita tras seleccionar el Modelo. |
| **OPERADOR DE LÍNEA \*** | Seleccionar la compañía de telefonía correspondiente. |

> ℹ️ **Regla de Cascada:** Primero se debe elegir el **Pack**, luego el **Modelo** y por último el **Color**. Si se modifica un nivel superior, los niveles inferiores se reiniciarán automáticamente.

---

### PASO 7 — Completar Información de Pago
| Campo | Descripción |
| :--- | :--- |
| **FORMA DE PAGO \*** | Seleccionar la modalidad de pago pactada (cargada dinámicamente desde Odoo). |
| **FECHA DE PAGO \*** | Seleccionar la fecha pactada para el cobro mensual de cuotas. |

---

### PASO 8 — Completar Información de Venta
| Campo | Descripción |
| :--- | :--- |
| **AGENTE DE VENTA \*** | Seleccionar el agente comercial responsable del cierre de la operación. |
| **SUCURSAL \*** | Seleccionar la sucursal de origen de la venta. |

---

### PASO 9 — Adjuntar Documentos
Hacer clic en cada una de las zonas de carga para subir los archivos requeridos:

| Documento | Requisitos y Descripción |
| :--- | :--- |
| **C.I. FRENTE \*** | Fotografía o escaneo nítido del frente de la Cédula de Identidad. |
| **C.I. REVERSO \*** | Fotografía o escaneo nítido del dorso de la Cédula de Identidad. |
| **INGRESOS \*** | Comprobantes de ingresos (recibos de salario, extractos bancarios o declaraciones de IVA). Se permite adjuntar **hasta 6 comprobantes** simultáneos con vista previa y opción de eliminación individual. |

⚠️ **Calidad requerida:** Los archivos deben ser perfectamente legibles, sin sombras ni cortes, en formatos estándar (`JPG`, `PNG` o `PDF`).

---

### PASO 10 — Enviar la Solicitud
1. Realizar una revisión general asegurando que todos los campos marcados con `*` contengan información válida.
2. Hacer clic en el botón principal **"Enviar Solicitud y Verificar"**.
3. El sistema procesará los datos mediante la API BFF y ejecutará:
   - Creación automática de la solicitud de aprobación en Odoo 18 (`approval.request`).
   - Carga de los comprobantes adjuntos en el Chatter de la solicitud (`ir.attachment`).
   - Disparo del flujo de verificación SIFEN / Didit a través de n8n.
   - Redirección automática del solicitante a la pantalla de validación biométrica.

---

### ⚠️ Notas Importantes
- **Campos Obligatorios:** Todos los campos identificados con asterisco (`*`) son indispensables; el sistema no permitirá enviar la solicitud si alguno se encuentra incompleto.
- **Selectores Dinámicos:** Cuando un menú desplegable muestre *"Cargando..."*, significa que está consultando la información más reciente desde el servidor Odoo; espere un segundo antes de desplegarlo.
- **Indicador de Conexión:** Si el servidor Odoo o la red experimenta algún inconveniente, el indicador dejará de estar en verde para advertir al usuario.
- **Carácter Confidencial:** Este portal y su información son de uso **institucional y confidencial exclusivo** para **MERGAL S.A.** y **Teklease (Richford Paraguay S.A.)**.

---

## 🛡️ Medidas de Ciberseguridad y Hardening

El sistema cuenta con una arquitectura endurecida para prevenir fugas de información y ataques automatizados:

1. **Patrón Backend-for-Frontend (BFF):**
   - El frontend React no consulta modelos ORM internos (`res.partner`, `res.country.state`, `approval.request`) ni campos de Studio (`x_studio_*`).
   - Todas las llamadas se realizan a través de endpoints de negocio protegidos:
     - `GET /api/catalogos/inicio` (carga consolidada de catálogos base).
     - `GET /api/geografia/distritos?departamento_id=:id`
     - `GET /api/geografia/ciudades?distrito_id=:id`
     - `GET /api/geografia/barrios?ciudad_id=:id`
     - `GET /api/leasing/modelos?pack_id=:id`
     - `GET /api/leasing/colores?modelo_id=:id`
     - `POST /api/solicitudes` (recepción y creación segura).
2. **Rate Limiting (`express-rate-limit`):**
   - Límite global: Máximo 180 peticiones por minuto por dirección IP.
   - Límite estricto en envíos: Máximo 10 solicitudes de aprobación cada 15 minutos por IP para evitar spam o saturación.
3. **Cabeceras de Seguridad HTTP (`helmet`):**
   - HSTS (`Strict-Transport-Security`) forzado para HTTPS.
   - Protección contra Clickjacking (`X-Frame-Options: SAMEORIGIN`).
   - Protección contra MIME Sniffing (`X-Content-Type-Options: nosniff`).
   - Supresión del banner del servidor (`X-Powered-By`).
4. **Caché en Memoria y Persistencia de Sesión Odoo:**
   - Catálogos y divisiones geográficas se mantienen en caché en memoria con TTL de 30 minutos, reduciendo la carga sobre Odoo en un 95%.
   - Persistencia de sesión y autenticación XML-RPC: El `uid` de autenticación se reutiliza durante 1 hora, eliminando handshakes redundantes.

---

## 🛠️ Stack Tecnológico

- **Frontend:** React 19, TypeScript, Vite 6, Tailwind CSS 4, Lucide Icons, Framer Motion.
- **Backend:** Node.js, Express, XML-RPC Client, Helmet, Express Rate Limit.
- **Infraestructura:** Servidor VPS Ubuntu, PM2 Process Manager, Traefik Reverse Proxy (SSL automático Let's Encrypt), Docker.
- **Integraciones:** Odoo 18 Enterprise / Community, n8n Workflow Automation, Didit Identity Platform.

---

## 💻 Entorno de Desarrollo Local

### Requisitos
- Node.js (v18 o superior)
- npm o pnpm

### Configuración
1. Clonar el repositorio:
   ```bash
   git clone https://github.com/App-Leasing/aprobaciones-formulario.git
   cd aprobaciones-formulario
   ```

2. Instalar dependencias:
   ```bash
   npm install
   ```

3. Configurar archivo `.env`:
   ```env
   ODOO_URL="https://mergal.odoo.com"
   ODOO_DB="mergal-master-24463314"
   ODOO_USERNAME="sistemas@paracan.com.py"
   ODOO_PASSWORD="tu_password_o_api_key"
   N8N_WEBHOOK_URL="https://n8n-aimz.srv1588639.hstgr.cloud/webhook/..."
   PORT=3000
   ```

4. Ejecutar en entorno local:
   ```bash
   npm run dev
   ```
   Acceder a `http://localhost:3000`.

---

## 🚀 Flujo de Despliegue en Producción (VPS)

El flujo oficial de despliegue se gestiona a través de Git y se compila directamente en el servidor.

### 1. Publicar cambios en el repositorio central
```bash
git add .
git commit -m "docs: actualizar manual paso a paso del formulario y flujo SIFEN"
git push origin main
```

### 2. Sincronizar y compilar en el VPS
Conectarse vía SSH al servidor de producción y ejecutar el script automatizado:
```bash
ssh -i formulario -o StrictHostKeyChecking=no root@2.24.200.85 "cd /var/www/aprobaciones && bash update.sh"
```

El script `update.sh` ejecuta de forma desatendida:
1. `git pull origin main`
2. `npm install`
3. `npm run build`
4. `pm2 restart odoo-backend`

---

## 📄 Licencia y Propiedad

Desarrollado exclusivamente para **Teklease / Richford Paraguay S.A.** y **MERGAL S.A.**  
Todos los derechos reservados. Uso institucional interno.
