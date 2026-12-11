import express, { Request, Response } from 'express';
import { createServer as createViteServer } from 'vite';
import xmlrpc from 'xmlrpc';
import path from 'path';
import dotenv from 'dotenv';
import helmet from 'helmet';
import rateLimit from 'express-rate-limit';

dotenv.config({ override: true });

const createClient = (urlString: string, rpcPath: string) => {
  try {
    const url = new URL(urlString);
    const isHttps = url.protocol === 'https:';
    const clientFactory = isHttps ? xmlrpc.createSecureClient : xmlrpc.createClient;
    const port = url.port ? parseInt(url.port, 10) : (isHttps ? 443 : 80);

    // Mantener subrutas si la URL de Odoo las tiene (ej: odoo.empresa.com/instancia1)
    const basePath = url.pathname.endsWith('/') ? url.pathname.slice(0, -1) : url.pathname;
    const fullPath = basePath + rpcPath;

    const options: any = { host: url.hostname, port, path: fullPath };
    if (isHttps) {
      options.rejectUnauthorized = false;
    }

    return clientFactory(options);
  } catch (err) {
    console.error("Error parseando ODOO_URL:", err);
    throw err;
  }
};

async function startServer() {
  const app = express();
  const PORT = process.env.PORT ? parseInt(process.env.PORT, 10) : 3000;

  // 1. Confianza en proxy (Nginx / Traefik en el VPS)
  app.set('trust proxy', 1);

  // 2. Cabeceras de seguridad HTTP con Helmet
  app.use(helmet({
    contentSecurityPolicy: false, // Evita conflictos con el SPA y redirección externa a Didit
    crossOriginEmbedderPolicy: false
  }));

  // Ocultar firma de Express
  app.disable('x-powered-by');

  // 3. Limitadores de Tasa (Rate Limiting)
  const apiLimiter = rateLimit({
    windowMs: 1 * 60 * 1000, // 1 minuto
    max: 180, // hasta 180 peticiones/minuto por IP
    standardHeaders: true,
    legacyHeaders: false,
    message: { error: 'Demasiadas solicitudes. Por favor espere un momento.' }
  });

  const submitLimiter = rateLimit({
    windowMs: 15 * 60 * 1000, // 15 minutos
    max: 10, // máximo 10 envíos cada 15 minutos por IP
    standardHeaders: true,
    legacyHeaders: false,
    message: { error: 'Ha superado el límite de envíos de solicitud. Por favor intente más tarde.' }
  });

  app.use('/api/', apiLimiter);
  app.use(express.json({ limit: '50mb' }));

  const getOdooConfig = () => {
    return {
      url: process.env.ODOO_URL || '',
      db: process.env.ODOO_DB || '',
      username: process.env.ODOO_USERNAME || '',
      password: process.env.ODOO_PASSWORD || ''
    };
  };

  // --- Capa de Caché de Autenticación Odoo (Persistencia de Sesión) ---
  let cachedUid: number | null = null;
  let cachedUidTimestamp = 0;
  const UID_TTL_MS = 60 * 60 * 1000; // 1 hora de validez

  const authenticate = async (forceRefresh = false): Promise<number | null> => {
    const now = Date.now();
    if (!forceRefresh && cachedUid && (now - cachedUidTimestamp < UID_TTL_MS)) {
      return cachedUid;
    }

    const { url, db, username, password } = getOdooConfig();
    if (!url || !db || !username || !password) return null;
    const common = createClient(url, '/xmlrpc/2/common');

    return new Promise((resolve) => {
      common.methodCall('authenticate', [db, username, password, {}], (err, value) => {
        if (err || !value) {
          console.error('❌ Error de autenticación en Odoo:', err);
          cachedUid = null;
          resolve(null);
        } else {
          cachedUid = value as number;
          cachedUidTimestamp = Date.now();
          resolve(cachedUid);
        }
      });
    });
  };

  // Ejecución segura de RPC con auto-reintento si expira la sesión
  const execute = async (model: string, method: string, args: any[], kwargs: object = {}): Promise<any> => {
    let uid = await authenticate();
    if (!uid) throw new Error('Odoo Authentication Failed');
    const { url, db, password } = getOdooConfig();
    const object = createClient(url, '/xmlrpc/2/object');

    try {
      return await new Promise((resolve, reject) => {
        object.methodCall('execute_kw', [db, uid, password, model, method, args, kwargs], (err, value) => {
          if (err) reject(err); else resolve(value);
        });
      });
    } catch (err: any) {
      if (err?.message?.includes('Session expired') || err?.faultCode === 1) {
        console.warn('⚠️ Sesión de Odoo expirada, re-autenticando...');
        uid = await authenticate(true);
        if (!uid) throw new Error('Odoo Authentication Failed on retry');
        return new Promise((resolve, reject) => {
          object.methodCall('execute_kw', [db, uid, password, model, method, args, kwargs], (retryErr, retryValue) => {
            if (retryErr) reject(retryErr); else resolve(retryValue);
          });
        });
      }
      throw err;
    }
  };

  // --- Capa de Caché en Memoria (Catálogos y Geografía) ---
  const cacheStore = new Map<string, { data: any; expiry: number }>();
  const getFromCache = (key: string) => {
    const item = cacheStore.get(key);
    if (item && item.expiry > Date.now()) return item.data;
    if (item) cacheStore.delete(key);
    return null;
  };
  const setInCache = (key: string, data: any, ttlSeconds = 1800) => { // 30 min por defecto
    cacheStore.set(key, { data, expiry: Date.now() + ttlSeconds * 1000 });
  };

  // Helper para leer opciones de campos de Odoo
  const getFieldOptions = async (modelo: string, campo: string) => {
    const fieldsInfo = await execute(modelo, 'fields_get', [[campo], ['selection', 'type', 'relation']]);
    const fieldData = fieldsInfo[campo];
    if (!fieldData) return [];
    if (fieldData.type === 'selection') {
      return (fieldData.selection || []).map((opt: any) => ({ id: opt[0], nombre: opt[1] }));
    }
    if (fieldData.type === 'many2one') {
      const records = await execute(fieldData.relation, 'search_read', [[]], { fields: ['id', 'name', 'display_name'] });
      return records.map((r: any) => ({ id: r.id, nombre: r.name || r.display_name || 'Sin nombre' }));
    }
    return [];
  };

  // Helper para mapeo seguro de Pack -> Campo técnico de Modelo
  const getPackModelField = (packNombre: string): { field?: string; staticOptions?: any[] } => {
    const p = (packNombre || '').toLowerCase();
    if (p.includes('2 pro')) {
      return { staticOptions: [{ id: 'p1_pro', nombre: 'P1 Pro' }] };
    }
    if (p.includes('tablet')) {
      return { staticOptions: [{ id: 'ot6_kids', nombre: 'OT6 Kids' }] };
    }
    if (p.includes('1')) {
      return { field: 'x_studio_telefonos_pack_1' };
    }
    if (p.includes('2')) {
      return { field: 'x_studio_telefonos_pack_2' };
    }
    if (p.includes('3')) {
      return { field: 'x_studio_telefonos_pack_3' };
    }
    return {};
  };

  // Helper para mapeo seguro de Modelo -> Campo técnico de Color
  const getModelColorField = (modeloNombre: string): string | null => {
    const mod = (modeloNombre || '').toUpperCase();
    if (mod.includes('C3')) return 'x_studio_color_del_telefono';
    if (mod.includes('C61')) return 'x_studio_selection_field_97d_1jeshelms';
    if (mod.includes('C60')) return 'x_studio_color_c60';
    if (mod.includes('C65')) return 'x_studio_color_c65';
    if (mod.includes('C26')) return 'x_studio_color_c26';
    if (mod.includes('G5')) return 'x_studio_color_g5';
    if (mod.includes('P1 PRO') || mod.includes('P1_PRO')) return 'x_studio_color_p1_pro';
    if (mod.includes('WP100')) return 'x_studio_color_wp100_titan';
    if (mod.includes('WP300')) return 'x_studio_color_wp300';
    if (mod.includes('WP55')) return 'x_studio_color_wp55_ultra';
    if (mod.includes('P1')) return 'x_studio_color_p1';
    if (mod.includes('OT6') || mod.includes('KIDS')) return 'x_studio_color_de_g5_1';
    return null;
  };

  // ==========================================
  //  ENDPOINTS DE NEGOCIO SEGUROS (OFUSCADOS)
  // ==========================================

  // 1. Catálogos Iniciales (Una sola llamada atómica y en caché)
  app.get('/api/catalogos/inicio', async (req: Request, res: Response) => {
    try {
      const cacheKey = 'catalogo_inicio';
      const cached = getFromCache(cacheKey);
      if (cached) return res.json(cached);

      const [tipoC, formaP, suc, agentesRaw, estadosRaw, pack, oper] = await Promise.all([
        getFieldOptions('approval.request', 'x_studio_tipo_de_cliente'),
        getFieldOptions('approval.request', 'x_studio_forma_de_pago'),
        getFieldOptions('approval.request', 'x_studio_sucursale_de_venta_1'),
        (async () => {
          const categories = await execute('res.partner.category', 'search_read', [
            ['|', '|', '|', '|',
              ['id', '=', 117],
              ['name', 'ilike', 'Agente'],
              ['name', 'ilike', 'Vendedor'],
              ['name', 'ilike', 'Call Center'],
              ['name', 'ilike', 'Ventas']
            ]
          ], { fields: ['id', 'name'] });
          let categoryIds = (categories || []).map((c: any) => c.id);
          if (!categoryIds.includes(117)) categoryIds.push(117);
          const domain = [['category_id', 'in', categoryIds]];
          const records = await execute('res.partner', 'search_read', [domain], { fields: ['id', 'name', 'display_name'], order: 'name asc' });
          return records.map((r: any) => ({ id: r.id, nombre: r.name || r.display_name || 'Sin nombre' }));
        })(),
        (async () => {
          const domain = [['country_id', '=', 185]];
          const records = await execute('res.country.state', 'search_read', [domain], { fields: ['id', 'name', 'display_name'], order: 'name asc' });
          // Filtro de seguridad y duplicados: excluye "Central" duplicado
          return records
            .filter((r: any) => (r.name || '').trim() !== 'Central')
            .map((r: any) => ({ id: r.id, nombre: r.name || r.display_name || 'Sin nombre' }));
        })(),
        getFieldOptions('approval.request', 'x_studio_pack_de_leasing'),
        getFieldOptions('approval.request', 'x_studio_operador_de_lina')
      ]);

      const data = {
        tiposCliente: tipoC,
        formasPago: formaP,
        sucursales: suc,
        agentes: agentesRaw,
        departamentos: estadosRaw,
        packsLeasing: pack,
        operadores: oper
      };

      setInCache(cacheKey, data, 1800); // 30 minutos de caché
      res.json(data);
    } catch (error: any) {
      console.error('❌ Error en /api/catalogos/inicio:', error.message || error);
      res.status(500).json({ error: 'Error al consultar catálogos del sistema' });
    }
  });

  // 2. Geografía: Distritos por Departamento
  app.get('/api/geografia/distritos', async (req: Request, res: Response) => {
    try {
      const departamentoId = parseInt(req.query.departamentoId as string, 10);
      if (isNaN(departamentoId) || departamentoId <= 0) {
        return res.status(400).json({ error: 'Parámetro departamentoId inválido' });
      }

      const cacheKey = `geo_distritos_${departamentoId}`;
      const cached = getFromCache(cacheKey);
      if (cached) return res.json({ opciones: cached });

      const records = await execute('res.district', 'search_read', [[['state_id', '=', departamentoId]]], {
        fields: ['id', 'name', 'display_name'],
        order: 'name asc'
      });
      const opciones = records.map((r: any) => ({ id: r.id, nombre: r.name || r.display_name || 'Sin nombre' }));
      setInCache(cacheKey, opciones, 1800);
      res.json({ opciones });
    } catch (error: any) {
      console.error('❌ Error en distritos:', error.message || error);
      res.status(500).json({ error: 'Error al consultar distritos' });
    }
  });

  // 3. Geografía: Ciudades / Localidades por Distrito
  app.get('/api/geografia/ciudades', async (req: Request, res: Response) => {
    try {
      const distritoId = parseInt(req.query.distritoId as string, 10);
      if (isNaN(distritoId) || distritoId <= 0) {
        return res.status(400).json({ error: 'Parámetro distritoId inválido' });
      }

      const cacheKey = `geo_ciudades_${distritoId}`;
      const cached = getFromCache(cacheKey);
      if (cached) return res.json({ opciones: cached });

      const records = await execute('res.location', 'search_read', [[['district_id', '=', distritoId]]], {
        fields: ['id', 'name', 'display_name'],
        order: 'name asc'
      });
      const opciones = records.map((r: any) => ({ id: r.id, nombre: r.name || r.display_name || 'Sin nombre' }));
      setInCache(cacheKey, opciones, 1800);
      res.json({ opciones });
    } catch (error: any) {
      console.error('❌ Error en ciudades:', error.message || error);
      res.status(500).json({ error: 'Error al consultar ciudades' });
    }
  });

  // 4. Geografía: Barrios por Localidad
  app.get('/api/geografia/barrios', async (req: Request, res: Response) => {
    try {
      const ciudadId = parseInt(req.query.ciudadId as string, 10);
      if (isNaN(ciudadId) || ciudadId <= 0) {
        return res.status(400).json({ error: 'Parámetro ciudadId inválido' });
      }

      const cacheKey = `geo_barrios_${ciudadId}`;
      const cached = getFromCache(cacheKey);
      if (cached) return res.json({ opciones: cached });

      const records = await execute('res.neighborhood', 'search_read', [[['location_id', '=', ciudadId]]], {
        fields: ['id', 'name', 'display_name'],
        order: 'name asc'
      });
      const opciones = records.map((r: any) => ({ id: r.id, nombre: r.name || r.display_name || 'Sin nombre' }));
      setInCache(cacheKey, opciones, 1800);
      res.json({ opciones });
    } catch (error: any) {
      console.error('❌ Error en barrios:', error.message || error);
      res.status(500).json({ error: 'Error al consultar barrios' });
    }
  });

  // 5. Leasing: Modelos según Pack (Sin revelar campos Studio)
  app.get('/api/leasing/modelos', async (req: Request, res: Response) => {
    try {
      const packId = req.query.packId as string;
      const packNombre = (req.query.packNombre as string) || '';
      if (!packId && !packNombre) return res.json({ opciones: [] });

      const cacheKey = `leasing_mod_${packId}_${packNombre}`;
      const cached = getFromCache(cacheKey);
      if (cached) return res.json({ opciones: cached });

      const mapping = getPackModelField(packNombre || packId);
      if (mapping.staticOptions) {
        return res.json({ opciones: mapping.staticOptions });
      }
      if (mapping.field) {
        const opciones = await getFieldOptions('approval.request', mapping.field);
        setInCache(cacheKey, opciones, 1800);
        return res.json({ opciones });
      }
      res.json({ opciones: [] });
    } catch (error: any) {
      console.error('❌ Error en modelos de leasing:', error.message || error);
      res.status(500).json({ error: 'Error al consultar modelos' });
    }
  });

  // 6. Leasing: Colores según Modelo (Sin revelar campos Studio)
  app.get('/api/leasing/colores', async (req: Request, res: Response) => {
    try {
      const modelo = (req.query.modelo as string) || '';
      if (!modelo) return res.json({ opciones: [] });

      const cacheKey = `leasing_col_${modelo}`;
      const cached = getFromCache(cacheKey);
      if (cached) return res.json({ opciones: cached });

      const colorField = getModelColorField(modelo);
      if (colorField) {
        const opciones = await getFieldOptions('approval.request', colorField);
        setInCache(cacheKey, opciones, 1800);
        return res.json({ opciones });
      }
      res.json({ opciones: [] });
    } catch (error: any) {
      console.error('❌ Error en colores de leasing:', error.message || error);
      res.status(500).json({ error: 'Error al consultar colores' });
    }
  });

  // =======================================================
  //  ENDPOINTS LEGACY DE COMPATIBILIDAD CON LISTA BLANCA
  //  (Para evitar caídas si hay pestañas con caché antigua)
  // =======================================================
  const ALLOWED_GEOGRAPHY_MODELS = ['res.country.state', 'res.district', 'res.location', 'res.neighborhood'];
  app.get('/api/odoo/geografia/:modelo', async (req: Request, res: Response) => {
    try {
      const { modelo } = req.params;
      if (!ALLOWED_GEOGRAPHY_MODELS.includes(modelo)) {
        return res.status(403).json({ error: 'Acceso no permitido al modelo solicitado' });
      }

      const { filtro_campo, filtro_valor } = req.query;
      const domain: any[] = [];
      if (modelo === 'res.country.state') domain.push(['country_id', '=', 185]);
      if (filtro_campo && filtro_valor) domain.push([filtro_campo as string, '=', parseInt(filtro_valor as string, 10)]);

      const records = await execute(modelo, 'search_read', [domain], { fields: ['id', 'name', 'display_name'], order: 'name asc' });
      res.json({
        opciones: records
          .filter((r: any) => modelo !== 'res.country.state' || (r.name || '').trim() !== 'Central')
          .map((r: any) => ({ id: r.id, nombre: r.name || r.display_name || 'Sin nombre' }))
      });
    } catch (error: any) {
      res.status(500).json({ error: 'Error geografía' });
    }
  });

  const ALLOWED_OPCIONES_FIELDS = [
    'x_studio_tipo_de_cliente', 'x_studio_forma_de_pago', 'x_studio_sucursale_de_venta_1',
    'x_studio_pack_de_leasing', 'x_studio_operador_de_lina', 'x_studio_telefonos_pack_1',
    'x_studio_telefonos_pack_2', 'x_studio_telefonos_pack_3', 'x_studio_color_c26',
    'x_studio_selection_field_97d_1jeshelms', 'x_studio_color_wp55_ultra', 'x_studio_color_p1_pro',
    'x_studio_color_wp100_titan', 'x_studio_color_g5', 'x_studio_color_de_g5_1',
    'x_studio_color_del_telefono', 'x_studio_color_wp300', 'x_studio_color_p1',
    'x_studio_color_c65', 'x_studio_color_c60'
  ];
  app.get('/api/odoo/opciones', async (req: Request, res: Response) => {
    try {
      const campo = req.query.campo as string;
      if (!campo || !ALLOWED_OPCIONES_FIELDS.includes(campo)) {
        return res.status(403).json({ error: 'Campo no autorizado' });
      }
      const opciones = await getFieldOptions('approval.request', campo);
      res.json({ opciones });
    } catch (error: any) {
      res.status(500).json({ error: 'Error opciones' });
    }
  });

  app.get('/api/odoo/agentes', async (req: Request, res: Response) => {
    try {
      const categories = await execute('res.partner.category', 'search_read', [
        ['|', '|', '|', '|',
          ['id', '=', 117],
          ['name', 'ilike', 'Agente'],
          ['name', 'ilike', 'Vendedor'],
          ['name', 'ilike', 'Call Center'],
          ['name', 'ilike', 'Ventas']
        ]
      ], { fields: ['id', 'name'] });
      let categoryIds = (categories || []).map((c: any) => c.id);
      if (!categoryIds.includes(117)) categoryIds.push(117);
      const domain = [['category_id', 'in', categoryIds]];
      const records = await execute('res.partner', 'search_read', [domain], { fields: ['id', 'name', 'display_name'], order: 'name asc' });
      res.json({ opciones: records.map((r: any) => ({ id: r.id, nombre: r.name || r.display_name || 'Sin nombre' })) });
    } catch (error: any) {
      res.status(500).json({ error: 'Error agentes' });
    }
  });

  // =======================================================
  //  PROCESADOR PRINCIPAL DE SOLICITUDES (POST ROBUSTO)
  // =======================================================
  const procesarSolicitud = async (req: Request, res: Response): Promise<void> => {
    try {
      const body = req.body;

      // 1. Validaciones estrictas de entrada
      if (!body.clienteNombre || !body.telefono || !body.estadoId) {
        res.status(400).json({ error: "Faltan datos obligatorios para procesar la solicitud." });
        return;
      }

      // Validación de formato de teléfono Paraguay (09XXXXXXXX)
      const phoneClean = String(body.telefono).trim();
      const phoneRegex = /^09[5-9]\d{7}$/;
      if (!phoneRegex.test(phoneClean)) {
        res.status(400).json({ error: "El formato de teléfono debe ser válido para Paraguay (Ej: 0981123456)." });
        return;
      }

      // Validación de archivos adjuntos (máx. 6 archivos, máx. 5MB cada uno)
      if (body.filesIngresos && Array.isArray(body.filesIngresos)) {
        if (body.filesIngresos.length > 6) {
          res.status(400).json({ error: "No se permiten más de 6 comprobantes adjuntos." });
          return;
        }
        for (const f of body.filesIngresos) {
          if (!f.base64 || typeof f.base64 !== 'string') continue;
          if (f.base64.length > 7.5 * 1024 * 1024) {
            res.status(400).json({ error: `El archivo ${f.name || ''} excede el límite permitido de 5MB.` });
            return;
          }
        }
      }

      const uid = await authenticate();
      if (!uid) {
        res.status(401).json({ error: "Error de autenticación con el servicio central." });
        return;
      }

      // Obtener categoría de aprobación
      const categoryIds = await execute('approval.category', 'search', [[['name', '=', 'Solicitud Leasing']]]);
      const categoryId = categoryIds?.[0] ?? false;

      const cleanBase64 = (b64: string | undefined) => b64?.split(',')[1] || false;
      const now = new Date();
      const formattedDate = now.toISOString().replace('T', ' ').substring(0, 19);

      // Construcción del payload validado internamente
      const payload: Record<string, any> = {
        name: `${body.clienteNombre}`,
        date: formattedDate,
        category_id: categoryId,
        request_owner_id: uid,
        x_studio_correo_cliente: body.correoCliente || false,
        x_studio_telefono: phoneClean,
        x_studio_pack_de_leasing: body.packLeasing || false,
        x_studio_operador_de_lina: body.operador || false,
        x_studio_tipo_de_cliente: body.tipoCliente || false,
        x_studio_fecha_de_nacimiento: body.fechaNacimiento || false,
        x_studio_calle_principal: body.callePrincipal || false,
        x_studio_calle_secundaria: body.calleSecundaria || false,
        x_studio_cuenta_catastral_1: body.cuentaCatastral || false,
        x_studio_forma_de_pago: body.formaPago || false,
        x_studio_sucursale_de_venta_1: body.sucursal || false,
        x_studio_pas: 185,
        x_studio_estado_1: body.estadoId ? parseInt(body.estadoId, 10) : false,
        x_studio_ciudad_1: body.distritoId ? parseInt(body.distritoId, 10) : false,
        x_studio_localidad: body.localidadId ? parseInt(body.localidadId, 10) : false,
        x_studio_barrio_real: body.barrioId ? parseInt(body.barrioId, 10) : false,
        x_studio_agente_de_venta: body.agenteId ? parseInt(body.agenteId, 10) : false,
        x_studio_vendedor: body.agenteNombre || false,
        x_studio_justificativo_de_ingreso: body.filesIngresos && body.filesIngresos.length > 0 ? cleanBase64(body.filesIngresos[0].base64) : false,
        x_studio_justificativo_de_ingreso_filename: body.filesIngresos && body.filesIngresos.length > 0 ? body.filesIngresos[0].name : false,
      };

      // Reset de campos dinámicos
      const allDynamicFields = [
        'x_studio_telefonos_pack_1',
        'x_studio_telefonos_pack_2',
        'x_studio_telefonos_pack_3',
        'x_studio_color_c26',
        'x_studio_selection_field_97d_1jeshelms',
        'x_studio_color_wp55_ultra',
        'x_studio_color_p1_pro',
        'x_studio_color_wp100_titan',
        'x_studio_color_g5',
        'x_studio_color_de_g5_1',
        'x_studio_color_del_telefono',
        'x_studio_color_wp300',
        'x_studio_color_p1',
        'x_studio_color_c65',
        'x_studio_color_c60'
      ];
      for (const f of allDynamicFields) {
        payload[f] = false;
      }

      // Mapeo seguro del Modelo y Color sin confiar en nombres de campos enviados por el cliente
      const packNombre = body.packLeasingNombre || body.packLeasing || '';
      const packMapping = getPackModelField(packNombre);
      const valModelo = body.modelo || body.modeloValue || body.telefonoValue;

      if (packMapping.field && valModelo) {
        payload[packMapping.field] = valModelo;
      } else if (body.modeloField && ALLOWED_OPCIONES_FIELDS.includes(body.modeloField) && valModelo) {
        payload[body.modeloField] = valModelo;
      }

      const modNombre = body.modeloNombre || valModelo || '';
      const colorField = getModelColorField(modNombre);
      const valColor = body.color || body.colorValue;

      if (colorField && valColor) {
        payload[colorField] = valColor;
      } else if (body.colorField && ALLOWED_OPCIONES_FIELDS.includes(body.colorField) && valColor) {
        payload[body.colorField] = valColor;
      }

      // Log seguro enmascarado (evita fugar PII y Base64 en los logs del servidor)
      const maskedPhone = phoneClean.substring(0, 4) + '****' + phoneClean.substring(8);
      console.log(`📥 Procesando solicitud para cliente: ${body.clienteNombre?.substring(0, 2)}*** | Teléfono: ${maskedPhone}`);

      const requestId = await execute('approval.request', 'create', [payload]);
      console.log('✅ Solicitud creada con éxito en Odoo. ID:', requestId);

      // 📎 Subir imágenes como Adjuntos (ir.attachment) para el Chatter de Odoo
      const attachFile = async (fileObj: any) => {
        if (!fileObj || !fileObj.base64) return;
        try {
          await execute('ir.attachment', 'create', [{
            name: fileObj.name,
            type: 'binary',
            datas: cleanBase64(fileObj.base64),
            res_model: 'approval.request',
            res_id: requestId
          }]);
          console.log(`📎 Adjunto ${fileObj.name} guardado en el Chatter.`);
        } catch (err) {
          console.error(`⚠️ Error adjuntando ${fileObj.name}:`, err);
        }
      };

      if (body.filesIngresos && Array.isArray(body.filesIngresos)) {
        for (const fileObj of body.filesIngresos) {
          await attachFile(fileObj);
        }
      }

      // --- INTEGRACIÓN CON WEBHOOK N8N (DIDIT IDENTITY) ---
      let diditUrl = null;
      try {
        console.log(`🚀 Disparando webhook n8n para verificación Didit (ID: ${requestId})...`);
        const { filesIngresos, ...n8nPayload } = body;

        const webhookPayload = {
          ...n8nPayload,
          id: requestId,
          referencia: requestId,
          odooRequestId: requestId
        };

        const n8nResponse = await fetch("https://n8n-aimz.srv1588639.hstgr.cloud/webhook/37c67d13-6814-49a7-aae3-161191cb10f2", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify(webhookPayload)
        });

        if (n8nResponse.ok) {
          console.log(`✅ Webhook n8n disparado con éxito (Status: ${n8nResponse.status}).`);
          try {
            const n8nData = await n8nResponse.json();
            diditUrl = n8nData.url || n8nData.diditUrl || n8nData.redirectUrl || n8nData.link || n8nData.redirect_url || null;
            if (diditUrl) console.log(`🔗 URL Didit obtenida.`);
          } catch {
            console.log("n8n no devolvió JSON o no contiene URL.");
          }
        } else {
          console.error(`⚠️ Webhook n8n respondió con código: ${n8nResponse.status}`);
        }
      } catch (webhookErr) {
        console.error(`⚠️ Error al contactar webhook de n8n:`, webhookErr);
      }

      res.json({ success: true, id: requestId, diditUrl });
    } catch (error: any) {
      console.error("❌ Error al procesar solicitud:", error.message || error);
      res.status(500).json({ error: "Error al procesar la solicitud. Por favor intente más tarde." });
    }
  };

  // Endpoint principal seguro con rate limit estricto
  app.post('/api/solicitudes', submitLimiter, procesarSolicitud);

  // Endpoint legacy con rate limit estricto
  app.post('/api/leasing', submitLimiter, procesarSolicitud);

  if (process.env.NODE_ENV !== "production") {
    const vite = await createViteServer({ server: { middlewareMode: true }, appType: "spa" });
    app.use(vite.middlewares);
  } else {
    const distPath = path.join(process.cwd(), 'dist');
    app.use(express.static(distPath));
    app.get('*', (req, res) => res.sendFile(path.join(distPath, 'index.html')));
  }

  app.listen(PORT, "0.0.0.0", () => console.log(`🛡️ Servidor seguro iniciado en http://0.0.0.0:${PORT}`));
}

startServer();