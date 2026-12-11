import { useState, FormEvent, ChangeEvent, useEffect, ReactNode } from "react";
import { Icon, IconName } from "./components/ui/Icon";

interface OdooOpcion {
  id: string | number;
  nombre: string;
}

interface UploadedFile {
  file: File;
  base64: string;
  name: string;
}

type ThemeMode = "light" | "dark";

interface PanelHeaderProps {
  id: string;
  icon: IconName;
  kicker: string;
  title: string;
  description: string;
}

function PanelHeader({ id, icon, kicker, title, description }: PanelHeaderProps) {
  return (
    <div className="tk-panel__header">
      <div className="tk-icon-box" aria-hidden="true">
        <Icon name={icon} size={20} />
      </div>
      <div>
        <span className="tk-panel__kicker">{kicker}</span>
        <h2 id={id} className="tk-panel__title">{title}</h2>
        <p className="tk-panel__desc">{description}</p>
      </div>
    </div>
  );
}

interface SelectFieldProps {
  id: string;
  label: string;
  value: string;
  onChange: (value: string) => void;
  options: OdooOpcion[];
  placeholder: string;
  disabled?: boolean;
  required?: boolean;
  hint?: string;
  error?: string;
}

function SelectField({
  id,
  label,
  value,
  onChange,
  options,
  placeholder,
  disabled = false,
  required = true,
  hint,
  error,
}: SelectFieldProps) {
  const hintId = hint ? `${id}-hint` : undefined;
  const errorId = error ? `${id}-error` : undefined;
  const describedBy = [hintId, errorId].filter(Boolean).join(" ") || undefined;

  return (
    <div className="tk-field">
      <label htmlFor={id} className="tk-label">
        {label} {required && <span className="tk-required" aria-hidden="true">*</span>}
      </label>
      <div className="tk-input-wrap">
        <select
          id={id}
          required={required}
          disabled={disabled}
          value={value}
          aria-invalid={error ? "true" : undefined}
          aria-describedby={describedBy}
          onChange={(e) => onChange(e.target.value)}
          className="tk-select"
        >
          <option value="">{placeholder}</option>
          {options.map((o) => (
            <option key={o.id} value={o.id}>
              {o.nombre}
            </option>
          ))}
        </select>
        <span className="tk-select-chevron" aria-hidden="true">
          <Icon name="chevron-down" size={18} />
        </span>
      </div>
      {hint && (
        <p id={hintId} className="tk-hint">
          {hint}
        </p>
      )}
      {error && (
        <p id={errorId} className="tk-field-error" role="alert">
          {error}
        </p>
      )}
    </div>
  );
}

interface TextFieldProps {
  id: string;
  label: string;
  value: string;
  onChange: (value: string) => void;
  type?: string;
  placeholder?: string;
  icon?: IconName;
  pattern?: string;
  title?: string;
  hint?: string;
  error?: string;
  required?: boolean;
}

function TextField({
  id,
  label,
  value,
  onChange,
  type = "text",
  placeholder,
  icon,
  pattern,
  title,
  hint,
  error,
  required = true,
}: TextFieldProps) {
  const hintId = hint ? `${id}-hint` : undefined;
  const errorId = error ? `${id}-error` : undefined;
  const describedBy = [hintId, errorId].filter(Boolean).join(" ") || undefined;

  return (
    <div className="tk-field">
      <label htmlFor={id} className="tk-label">
        {label} {required && <span className="tk-required" aria-hidden="true">*</span>}
      </label>
      <div className="tk-input-wrap">
        {icon && (
          <span className="tk-input-icon" aria-hidden="true">
            <Icon name={icon} size={18} />
          </span>
        )}
        <input
          id={id}
          type={type}
          required={required}
          placeholder={placeholder}
          pattern={pattern}
          title={title}
          value={value}
          aria-invalid={error ? "true" : undefined}
          aria-describedby={describedBy}
          onChange={(e) => onChange(e.target.value)}
          className={`tk-input ${icon ? "tk-input--with-icon" : ""}`}
        />
      </div>
      {hint && (
        <p id={hintId} className="tk-hint">
          {hint}
        </p>
      )}
      {error && (
        <p id={errorId} className="tk-field-error" role="alert">
          {error}
        </p>
      )}
    </div>
  );
}

export default function App() {
  const [theme, setTheme] = useState<ThemeMode>(() => {
    if (typeof window !== "undefined") {
      const saved = window.localStorage.getItem("teklease-theme");
      if (saved === "dark" || saved === "light") return saved;
    }
    return "light";
  });

  useEffect(() => {
    document.documentElement.setAttribute("data-theme", theme);
    window.localStorage.setItem("teklease-theme", theme);
  }, [theme]);

  const toggleTheme = () => {
    setTheme((prev) => (prev === "light" ? "dark" : "light"));
  };

  const [loading, setLoading] = useState(false);
  const [status, setStatus] = useState<{ type: "" | "error" | "success"; msg: string }>({
    type: "",
    msg: "",
  });
  const [fieldErrors, setFieldErrors] = useState<Record<string, string>>({});
  const [fileError, setFileError] = useState("");
  const [catalogError, setCatalogError] = useState(false);

  const [formData, setFormData] = useState({
    clienteNombre: "",
    correoCliente: "",
    telefono: "",
    tipoCliente: "",
    fechaNacimiento: "",
    callePrincipal: "",
    calleSecundaria: "",
    formaPago: "",
    sucursal: "",
    agenteId: "",
    canalVerificacion: "Correo Electrónico",
    estadoId: "",
    distritoId: "",
    localidadId: "",
    barrioId: "",
    packLeasing: "",
    modelo: "",
    color: "",
    operador: "",
    cuentaCatastral: "",
  });

  const [isSuccess, setIsSuccess] = useState(false);

  const [options, setOptions] = useState({
    estados: [] as OdooOpcion[],
    distritos: [] as OdooOpcion[],
    localidades: [] as OdooOpcion[],
    barrios: [] as OdooOpcion[],
    tipoCliente: [] as OdooOpcion[],
    formaPago: [] as OdooOpcion[],
    sucursal: [] as OdooOpcion[],
    agentes: [] as OdooOpcion[],
    packLeasing: [] as OdooOpcion[],
    modelos: [] as OdooOpcion[],
    colores: [] as OdooOpcion[],
    operador: [] as OdooOpcion[],
  });
  const [optionsLoading, setOptionsLoading] = useState(true);

  const [files, setFiles] = useState<{ ingresos: UploadedFile[] }>({ ingresos: [] });

  const selectedTipoCliente =
    options.tipoCliente.find((o) => String(o.id) === String(formData.tipoCliente))?.nombre || "";
  const showCuentaCatastral = selectedTipoCliente.toLowerCase().includes("recolectora");

  useEffect(() => {
    if (!showCuentaCatastral && formData.cuentaCatastral) {
      setFormData((prev) => ({ ...prev, cuentaCatastral: "" }));
    }
  }, [showCuentaCatastral, formData.cuentaCatastral]);

  useEffect(() => {
    cargarOpcionesIniciales();
  }, []);

  const cargarOpcionesIniciales = async () => {
    setOptionsLoading(true);
    setCatalogError(false);
    try {
      const res = await fetch("/api/catalogos/inicio");
      if (!res.ok) throw new Error("No pudimos cargar las opciones.");
      const data = await res.json();
      setOptions((prev) => ({
        ...prev,
        tipoCliente: data.tiposCliente || [],
        formaPago: data.formasPago || [],
        sucursal: data.sucursales || [],
        agentes: data.agentes || [],
        estados: data.departamentos || [],
        packLeasing: data.packsLeasing || [],
        operador: data.operadores || [],
      }));
    } catch (e) {
      console.error("Error al cargar opciones iniciales:", e);
      setCatalogError(true);
    } finally {
      setOptionsLoading(false);
    }
  };

  useEffect(() => {
    if (!formData.estadoId) return;
    setOptions((prev) => ({ ...prev, distritos: [], localidades: [], barrios: [] }));
    setFormData((prev) => ({ ...prev, distritoId: "", localidadId: "", barrioId: "" }));
    fetch(`/api/geografia/distritos?departamentoId=${formData.estadoId}`)
      .then((r) => r.json())
      .then((data) => setOptions((prev) => ({ ...prev, distritos: data.opciones || [] })))
      .catch((err) => console.error("Error distritos:", err));
  }, [formData.estadoId]);

  useEffect(() => {
    if (!formData.distritoId) return;
    setOptions((prev) => ({ ...prev, localidades: [], barrios: [] }));
    setFormData((prev) => ({ ...prev, localidadId: "", barrioId: "" }));
    fetch(`/api/geografia/ciudades?distritoId=${formData.distritoId}`)
      .then((r) => r.json())
      .then((data) => setOptions((prev) => ({ ...prev, localidades: data.opciones || [] })))
      .catch((err) => console.error("Error ciudades:", err));
  }, [formData.distritoId]);

  useEffect(() => {
    if (!formData.localidadId) return;
    setOptions((prev) => ({ ...prev, barrios: [] }));
    setFormData((prev) => ({ ...prev, barrioId: "" }));
    fetch(`/api/geografia/barrios?ciudadId=${formData.localidadId}`)
      .then((r) => r.json())
      .then((data) => setOptions((prev) => ({ ...prev, barrios: data.opciones || [] })))
      .catch((err) => console.error("Error barrios:", err));
  }, [formData.localidadId]);

  useEffect(() => {
    setOptions((prev) => ({ ...prev, modelos: [], colores: [] }));
    setFormData((prev) => ({ ...prev, modelo: "", color: "" }));

    if (!formData.packLeasing) return;
    const packObj = options.packLeasing.find((p) => String(p.id) === String(formData.packLeasing));
    const packNombre = packObj?.nombre || "";

    fetch(
      `/api/leasing/modelos?packId=${encodeURIComponent(formData.packLeasing)}&packNombre=${encodeURIComponent(packNombre)}`
    )
      .then((r) => r.json())
      .then((data) => setOptions((prev) => ({ ...prev, modelos: data.opciones || [] })))
      .catch((err) => console.error("Error modelos:", err));
  }, [formData.packLeasing, options.packLeasing]);

  useEffect(() => {
    setOptions((prev) => ({ ...prev, colores: [] }));
    setFormData((prev) => ({ ...prev, color: "" }));

    if (!formData.modelo) return;
    const modObj = options.modelos.find((t) => String(t.id) === String(formData.modelo));
    const modNombre = modObj?.nombre || formData.modelo;

    fetch(`/api/leasing/colores?modelo=${encodeURIComponent(modNombre)}`)
      .then((r) => r.json())
      .then((data) => setOptions((prev) => ({ ...prev, colores: data.opciones || [] })))
      .catch((err) => console.error("Error colores:", err));
  }, [formData.modelo, options.modelos]);

  const clearFieldError = (field: string) => {
    if (fieldErrors[field]) {
      setFieldErrors((prev) => {
        const next = { ...prev };
        delete next[field];
        return next;
      });
    }
  };

  const toBase64 = (file: File): Promise<string> =>
    new Promise((resolve, reject) => {
      const reader = new FileReader();
      reader.readAsDataURL(file);
      reader.onload = () => resolve(reader.result as string);
      reader.onerror = reject;
    });

  const handleFileChange = async (e: ChangeEvent<HTMLInputElement>) => {
    const selectedFiles: File[] = Array.from(e.target.files || []);
    if (!selectedFiles.length) return;
    setFileError("");

    if (files.ingresos.length + selectedFiles.length > 6) {
      setFileError("Podés subir hasta 6 comprobantes en total. Quitá alguno antes de agregar otro.");
      e.target.value = "";
      return;
    }

    const processedFiles: UploadedFile[] = [];
    for (const file of selectedFiles) {
      if (file.size > 5 * 1024 * 1024) {
        setFileError(`El archivo "${file.name}" supera el máximo de 5 MB. Elegí otro más liviano.`);
        continue;
      }
      try {
        const base64 = await toBase64(file);
        processedFiles.push({ file, base64, name: file.name });
      } catch (err) {
        console.error("Error al procesar archivo:", err);
      }
    }

    if (processedFiles.length > 0) {
      setFiles((prev) => ({
        ...prev,
        ingresos: [...prev.ingresos, ...processedFiles],
      }));
      clearFieldError("ingresos");
    }
    e.target.value = "";
  };

  const handleSubmit = async (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    setStatus({ type: "", msg: "" });
    const errors: Record<string, string> = {};

    if (!formData.clienteNombre.trim()) errors.clienteNombre = "Ingresá tu nombre completo.";
    if (!formData.correoCliente.trim() || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(formData.correoCliente.trim())) {
      errors.correoCliente = "Ingresá un correo electrónico válido.";
    }
    if (!/^09[5-9]\d{7}$/.test(formData.telefono.trim())) {
      errors.telefono = "Ingresá un número válido de Paraguay (ej: 0981123456).";
    }
    if (!formData.fechaNacimiento) errors.fechaNacimiento = "Ingresá tu fecha de nacimiento.";
    if (!formData.tipoCliente) errors.tipoCliente = "Seleccioná el tipo de cliente.";

    const hasDistritos = options.distritos.length > 0;
    const hasLocalidades = options.localidades.length > 0;
    const hasBarrios = options.barrios.length > 0;

    if (!formData.estadoId) errors.estadoId = "Seleccioná un departamento.";
    if (hasDistritos && !formData.distritoId) errors.distritoId = "Seleccioná un distrito.";
    if (hasLocalidades && !formData.localidadId) errors.localidadId = "Seleccioná una ciudad.";
    if (hasBarrios && !formData.barrioId) errors.barrioId = "Seleccioná un barrio.";

    if (!formData.callePrincipal.trim()) errors.callePrincipal = "Ingresá la calle principal.";
    if (!formData.calleSecundaria.trim()) errors.calleSecundaria = "Ingresá la calle secundaria.";
    if (showCuentaCatastral && !formData.cuentaCatastral.trim()) {
      errors.cuentaCatastral = "Ingresá la cuenta catastral.";
    }

    if (!formData.packLeasing) errors.packLeasing = "Seleccioná un pack de leasing.";
    if (!formData.modelo) errors.modelo = "Seleccioná un modelo.";
    if (!formData.color) errors.color = "Seleccioná un color.";
    if (!formData.operador) errors.operador = "Seleccioná un operador de línea.";
    if (!formData.formaPago) errors.formaPago = "Seleccioná una forma de pago.";
    if (!formData.agenteId) errors.agenteId = "Seleccioná un agente de venta.";
    if (!formData.sucursal) errors.sucursal = "Seleccioná una sucursal.";

    if (files.ingresos.length === 0) errors.ingresos = "Adjuntá al menos un comprobante de ingresos.";

    if (Object.keys(errors).length > 0) {
      setFieldErrors(errors);
      setStatus({
        type: "error",
        msg: "Revisá los campos marcados antes de enviar tu solicitud.",
      });
      const firstErrorId = Object.keys(errors)[0];
      const el = document.getElementById(firstErrorId === "ingresos" ? "comprobantesInput" : firstErrorId);
      el?.focus();
      return;
    }

    setFieldErrors({});
    setLoading(true);

    try {
      const packObj = options.packLeasing.find((p) => String(p.id) === String(formData.packLeasing));
      const modelObj = options.modelos.find((m) => String(m.id) === String(formData.modelo));
      const colorObj = options.colores.find((c) => String(c.id) === String(formData.color));
      const agenteObj = options.agentes.find((a) => String(a.id) === String(formData.agenteId));

      const payload = {
        clienteNombre: formData.clienteNombre,
        correoCliente: formData.correoCliente,
        telefono: formData.telefono,
        tipoCliente: formData.tipoCliente,
        fechaNacimiento: formData.fechaNacimiento,
        callePrincipal: formData.callePrincipal,
        calleSecundaria: formData.calleSecundaria,
        formaPago: formData.formaPago,
        sucursal: formData.sucursal || false,
        agenteId: formData.agenteId || null,
        agenteNombre: agenteObj?.nombre || "",
        estadoId: formData.estadoId || null,
        distritoId: formData.distritoId || null,
        localidadId: formData.localidadId || null,
        barrioId: formData.barrioId || null,
        packLeasing: formData.packLeasing || false,
        packLeasingNombre: packObj?.nombre || "",
        modelo: formData.modelo || false,
        modeloNombre: modelObj?.nombre || "",
        color: formData.color || false,
        colorNombre: colorObj?.nombre || "",
        operador: formData.operador || false,
        cuentaCatastral: showCuentaCatastral ? formData.cuentaCatastral || false : false,
        filesIngresos: files.ingresos.map((f) => ({ base64: f.base64, name: f.name })),
        canalVerificacion: formData.canalVerificacion,
      };

      const response = await fetch("/api/solicitudes", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload),
      });

      if (!response.ok) {
        const errJson = await response.json().catch(() => ({}));
        throw new Error(errJson.error || "No pudimos registrar tu solicitud. Intentá de nuevo.");
      }

      const responseData = await response.json();

      if (responseData.diditUrl) {
        setStatus({
          type: "success",
          msg: "Solicitud registrada. Te estamos redirigiendo para verificar tu identidad…",
        });
        window.location.href = responseData.diditUrl;
      } else {
        setIsSuccess(true);
      }
    } catch (err: unknown) {
      const msg =
        err instanceof Error
          ? err.message
          : "Ocurrió un inconveniente al enviar tu solicitud. Intentá de nuevo en unos momentos.";
      setStatus({ type: "error", msg });
    } finally {
      setLoading(false);
    }
  };

  let statusBadge: ReactNode;
  if (catalogError) {
    statusBadge = (
      <span className="tk-badge tk-badge--error">
        <Icon name="alert" size={16} />
        Sin conexión
      </span>
    );
  } else if (optionsLoading) {
    statusBadge = (
      <span className="tk-badge tk-badge--pending">
        <span className="tk-spinner" aria-hidden="true" />
        Cargando opciones…
      </span>
    );
  } else {
    statusBadge = (
      <span className="tk-badge tk-badge--ok">
        <Icon name="shield" size={16} />
        Servicio en línea
      </span>
    );
  }

  return (
    <>
      <a href="#contenido-principal" className="skip-link">
        Saltar al contenido
      </a>

      <header className="tk-header">
        <div className="tk-header__inner">
          <div className="tk-header__brand">
            <div className="tk-wordmark" aria-label="Teklease, solicitud de leasing">
              teklease<span>.</span>
            </div>
            <span className="tk-header__divider" aria-hidden="true" />
            <span className="tk-header__area">Portal de solicitudes</span>
          </div>
          {statusBadge}
        </div>
      </header>

      <main id="contenido-principal" className="tk-main">
        {isSuccess ? (
          <section className="tk-success-card" aria-live="polite">
            <div className="tk-success-icon" aria-hidden="true">
              <Icon name="check-circle" size={30} />
            </div>
            <h2>¡Solicitud enviada con éxito!</h2>
            <p>
              Te enviamos un enlace seguro a tu <strong>{formData.canalVerificacion}</strong>.
              Abrilo para completar la verificación de identidad y finalizar tu trámite.
            </p>
            <button
              type="button"
              onClick={() => window.location.reload()}
              className="tk-btn-secondary"
            >
              Cargar nueva solicitud
            </button>
          </section>
        ) : (
          <>
            <section className="tk-hero">
              <p className="tk-eyebrow">Tecnología sin complicaciones</p>
              <h1 className="tk-hero__title">Completá tu solicitud de leasing.</h1>
              <p className="tk-hero__desc">
                Ingresá tus datos personales, elegí el equipo y adjuntá tus comprobantes. Validamos
                tu identidad de forma segura en pocos minutos.
              </p>

              <div className="tk-steps-strip" aria-label="Etapas del proceso">
                <span className="tk-step-chip">
                  <span className="tk-step-chip__num" aria-hidden="true">1</span>
                  Identidad y contacto
                </span>
                <span className="tk-step-chip">
                  <span className="tk-step-chip__num" aria-hidden="true">2</span>
                  Ubicación y plan
                </span>
                <span className="tk-step-chip">
                  <span className="tk-step-chip__num" aria-hidden="true">3</span>
                  Comprobantes y verificación
                </span>
              </div>
            </section>

            {catalogError && (
              <div className="tk-notice tk-notice--error tk-notice--catalog" role="alert">
                <div className="tk-notice__body">
                  <Icon name="alert" size={20} />
                  <span>
                    No pudimos cargar los catálogos del formulario. Verificá tu conexión y volvé a
                    intentar.
                  </span>
                </div>
                <button
                  type="button"
                  onClick={cargarOpcionesIniciales}
                  className="tk-btn-secondary tk-btn-retry"
                >
                  Reintentar
                </button>
              </div>
            )}

            <form onSubmit={handleSubmit} className="tk-form" noValidate>
              {/* Sección 1: Datos personales */}
              <section className="tk-panel" aria-labelledby="sec-datos-personales">
                <PanelHeader
                  id="sec-datos-personales"
                  icon="user"
                  kicker="Paso 1"
                  title="Datos del solicitante"
                  description="Ingresá los datos tal como figuran en tu cédula de identidad."
                />

                <div className="tk-grid">
                  <TextField
                    id="clienteNombre"
                    label="Nombre completo"
                    icon="user"
                    placeholder="Ej: Juan Pérez"
                    error={fieldErrors.clienteNombre}
                    value={formData.clienteNombre}
                    onChange={(v) => {
                      clearFieldError("clienteNombre");
                      setFormData({ ...formData, clienteNombre: v });
                    }}
                  />

                  <TextField
                    id="correoCliente"
                    label="Correo electrónico"
                    type="email"
                    icon="mail"
                    placeholder="ejemplo@correo.com"
                    error={fieldErrors.correoCliente}
                    value={formData.correoCliente}
                    onChange={(v) => {
                      clearFieldError("correoCliente");
                      setFormData({ ...formData, correoCliente: v });
                    }}
                  />

                  <TextField
                    id="telefono"
                    label="Teléfono móvil"
                    type="tel"
                    icon="phone"
                    placeholder="0981123456"
                    pattern="^09[0-9]{8}$"
                    title="Formato de Paraguay: debe empezar con 09 y tener 10 dígitos."
                    hint="Formato Paraguay: iniciá con 09 seguido de 8 dígitos."
                    error={fieldErrors.telefono}
                    value={formData.telefono}
                    onChange={(v) => {
                      clearFieldError("telefono");
                      setFormData({ ...formData, telefono: v.replace(/[^0-9]/g, "") });
                    }}
                  />

                  <TextField
                    id="fechaNacimiento"
                    label="Fecha de nacimiento"
                    type="date"
                    icon="calendar"
                    error={fieldErrors.fechaNacimiento}
                    value={formData.fechaNacimiento}
                    onChange={(v) => {
                      clearFieldError("fechaNacimiento");
                      setFormData({ ...formData, fechaNacimiento: v });
                    }}
                  />

                  <SelectField
                    id="tipoCliente"
                    label="Tipo de cliente"
                    value={formData.tipoCliente}
                    onChange={(v) => {
                      clearFieldError("tipoCliente");
                      setFormData({ ...formData, tipoCliente: v });
                    }}
                    options={options.tipoCliente}
                    placeholder={optionsLoading ? "Cargando opciones…" : "Seleccioná una opción…"}
                    disabled={optionsLoading}
                    error={fieldErrors.tipoCliente}
                  />

                  <div className="tk-field tk-col-full">
                    <span className="tk-label">
                      Canal de verificación de identidad{" "}
                      <span className="tk-required" aria-hidden="true">*</span>
                    </span>
                    <div className="tk-radio-group" role="radiogroup" aria-label="Canal de verificación de identidad">
                      <label
                        className={`tk-radio-card ${
                          formData.canalVerificacion === "Correo Electrónico" ? "tk-radio-card--active" : ""
                        }`}
                      >
                        <input
                          type="radio"
                          name="canalVerificacion"
                          value="Correo Electrónico"
                          className="sr-only"
                          checked={formData.canalVerificacion === "Correo Electrónico"}
                          onChange={(e) =>
                            setFormData({ ...formData, canalVerificacion: e.target.value })
                          }
                        />
                        <span className="tk-radio-dot" aria-hidden="true" />
                        <span>Correo electrónico</span>
                      </label>

                      <label
                        className={`tk-radio-card ${
                          formData.canalVerificacion === "Teléfono" ? "tk-radio-card--active" : ""
                        }`}
                      >
                        <input
                          type="radio"
                          name="canalVerificacion"
                          value="Teléfono"
                          className="sr-only"
                          checked={formData.canalVerificacion === "Teléfono"}
                          onChange={(e) =>
                            setFormData({ ...formData, canalVerificacion: e.target.value })
                          }
                        />
                        <span className="tk-radio-dot" aria-hidden="true" />
                        <span>Teléfono (WhatsApp / SMS)</span>
                      </label>
                    </div>
                  </div>
                </div>
              </section>

              {/* Sección 2: Ubicación y domicilio */}
              <section className="tk-panel" aria-labelledby="sec-ubicacion">
                <PanelHeader
                  id="sec-ubicacion"
                  icon="map-pin"
                  kicker="Paso 2"
                  title="Ubicación y domicilio"
                  description="Seleccioná tu ubicación en orden para habilitar las listas siguientes."
                />

                <div className="tk-grid">
                  <div className="tk-geo-box tk-col-full">
                    <SelectField
                      id="estadoId"
                      label="Departamento"
                      value={formData.estadoId}
                      onChange={(v) => {
                        clearFieldError("estadoId");
                        setFormData({ ...formData, estadoId: v });
                      }}
                      options={options.estados}
                      placeholder={optionsLoading ? "Cargando…" : "Seleccioná…"}
                      disabled={optionsLoading}
                      hint='Si es Asunción o área metropolitana, elegí "CENTRAL".'
                      error={fieldErrors.estadoId}
                    />

                    <SelectField
                      id="distritoId"
                      label="Distrito"
                      value={formData.distritoId}
                      onChange={(v) => {
                        clearFieldError("distritoId");
                        setFormData({ ...formData, distritoId: v });
                      }}
                      options={options.distritos}
                      placeholder={!formData.estadoId ? "Elegí primero un departamento" : "Seleccioná…"}
                      disabled={!formData.estadoId || options.distritos.length === 0}
                      error={fieldErrors.distritoId}
                    />

                    <SelectField
                      id="localidadId"
                      label="Ciudad"
                      value={formData.localidadId}
                      onChange={(v) => {
                        clearFieldError("localidadId");
                        setFormData({ ...formData, localidadId: v });
                      }}
                      options={options.localidades}
                      placeholder={!formData.distritoId ? "Elegí primero un distrito" : "Seleccioná…"}
                      disabled={!formData.distritoId || options.localidades.length === 0}
                      error={fieldErrors.localidadId}
                    />

                    <SelectField
                      id="barrioId"
                      label="Barrio"
                      value={formData.barrioId}
                      onChange={(v) => {
                        clearFieldError("barrioId");
                        setFormData({ ...formData, barrioId: v });
                      }}
                      options={options.barrios}
                      placeholder={!formData.localidadId ? "Elegí primero una ciudad" : "Seleccioná…"}
                      disabled={!formData.localidadId || options.barrios.length === 0}
                      error={fieldErrors.barrioId}
                    />
                  </div>

                  <TextField
                    id="callePrincipal"
                    label="Calle principal"
                    icon="map-pin"
                    placeholder="Ej: Avda. San Martín"
                    error={fieldErrors.callePrincipal}
                    value={formData.callePrincipal}
                    onChange={(v) => {
                      clearFieldError("callePrincipal");
                      setFormData({ ...formData, callePrincipal: v });
                    }}
                  />

                  <TextField
                    id="calleSecundaria"
                    label="Calle secundaria"
                    placeholder="Ej: Esq. Las Magnolias"
                    error={fieldErrors.calleSecundaria}
                    value={formData.calleSecundaria}
                    onChange={(v) => {
                      clearFieldError("calleSecundaria");
                      setFormData({ ...formData, calleSecundaria: v });
                    }}
                  />

                  {showCuentaCatastral && (
                    <div className="tk-col-full">
                      <TextField
                        id="cuentaCatastral"
                        label="Cuenta catastral"
                        icon="map-pin"
                        placeholder="Ingresá la cuenta catastral"
                        error={fieldErrors.cuentaCatastral}
                        value={formData.cuentaCatastral}
                        onChange={(v) => {
                          clearFieldError("cuentaCatastral");
                          setFormData({ ...formData, cuentaCatastral: v });
                        }}
                      />
                    </div>
                  )}
                </div>
              </section>

              {/* Sección 3: Equipo y plan de leasing */}
              <section className="tk-panel" aria-labelledby="sec-equipo">
                <PanelHeader
                  id="sec-equipo"
                  icon="device"
                  kicker="Paso 3"
                  title="Equipo y plan de leasing"
                  description="Elegí el pack disponible para habilitar el modelo y el color."
                />

                <div className="tk-grid">
                  <SelectField
                    id="packLeasing"
                    label="Pack de leasing"
                    value={formData.packLeasing}
                    onChange={(v) => {
                      clearFieldError("packLeasing");
                      setFormData({ ...formData, packLeasing: v });
                    }}
                    options={options.packLeasing}
                    placeholder={optionsLoading ? "Cargando…" : "Seleccioná un pack…"}
                    disabled={optionsLoading}
                    error={fieldErrors.packLeasing}
                  />

                  <SelectField
                    id="modelo"
                    label="Modelo"
                    value={formData.modelo}
                    onChange={(v) => {
                      clearFieldError("modelo");
                      setFormData({ ...formData, modelo: v });
                    }}
                    options={options.modelos}
                    placeholder={!formData.packLeasing ? "Elegí primero un pack" : "Seleccioná un modelo…"}
                    disabled={!formData.packLeasing}
                    error={fieldErrors.modelo}
                  />

                  <SelectField
                    id="color"
                    label="Color"
                    value={formData.color}
                    onChange={(v) => {
                      clearFieldError("color");
                      setFormData({ ...formData, color: v });
                    }}
                    options={options.colores}
                    placeholder={!formData.modelo ? "Elegí primero un modelo" : "Seleccioná un color…"}
                    disabled={!formData.modelo}
                    error={fieldErrors.color}
                  />

                  <SelectField
                    id="operador"
                    label="Operador de línea"
                    value={formData.operador}
                    onChange={(v) => {
                      clearFieldError("operador");
                      setFormData({ ...formData, operador: v });
                    }}
                    options={options.operador}
                    placeholder={optionsLoading ? "Cargando…" : "Seleccioná un operador…"}
                    disabled={optionsLoading}
                    error={fieldErrors.operador}
                  />
                </div>
              </section>

              {/* Sección 4: Pago y venta */}
              <section className="tk-panel" aria-labelledby="sec-venta">
                <PanelHeader
                  id="sec-venta"
                  icon="credit-card"
                  kicker="Paso 4"
                  title="Pago y sucursal"
                  description="Indicá la modalidad de pago y el agente que te atiende."
                />

                <div className="tk-grid">
                  <SelectField
                    id="formaPago"
                    label="Forma de pago"
                    value={formData.formaPago}
                    onChange={(v) => {
                      clearFieldError("formaPago");
                      setFormData({ ...formData, formaPago: v });
                    }}
                    options={options.formaPago}
                    placeholder={optionsLoading ? "Cargando…" : "Seleccioná una opción…"}
                    disabled={optionsLoading}
                    error={fieldErrors.formaPago}
                  />

                  <SelectField
                    id="agenteId"
                    label="Agente de venta"
                    value={formData.agenteId}
                    onChange={(v) => {
                      clearFieldError("agenteId");
                      setFormData({ ...formData, agenteId: v });
                    }}
                    options={options.agentes}
                    placeholder={optionsLoading ? "Cargando…" : "Seleccioná un agente…"}
                    disabled={optionsLoading}
                    error={fieldErrors.agenteId}
                  />

                  <SelectField
                    id="sucursal"
                    label="Sucursal"
                    value={formData.sucursal}
                    onChange={(v) => {
                      clearFieldError("sucursal");
                      setFormData({ ...formData, sucursal: v });
                    }}
                    options={options.sucursal}
                    placeholder={optionsLoading ? "Cargando…" : "Seleccioná una sucursal…"}
                    disabled={optionsLoading}
                    error={fieldErrors.sucursal}
                  />
                </div>
              </section>

              {/* Sección 5: Documentación */}
              <section className="tk-panel" aria-labelledby="sec-documentos">
                <PanelHeader
                  id="sec-documentos"
                  icon="file"
                  kicker="Paso 5"
                  title="Comprobantes de ingresos"
                  description="Adjuntá fotos o PDF legibles de tus comprobantes (máximo 6 archivos)."
                />

                <div className="tk-field">
                  <label htmlFor="comprobantesInput" className="tk-label">
                    Archivos adjuntos <span className="tk-required" aria-hidden="true">*</span>
                  </label>

                  <div
                    className={`tk-dropzone ${files.ingresos.length > 0 ? "tk-dropzone--has-files" : ""}`}
                  >
                    <div className="tk-icon-box" aria-hidden="true">
                      <Icon name={files.ingresos.length > 0 ? "check-circle" : "upload"} size={20} />
                    </div>
                    <strong>
                      {files.ingresos.length > 0
                        ? `Agregar más archivos (${files.ingresos.length}/6)`
                        : "Subí tus comprobantes de ingresos"}
                    </strong>
                    <p className="tk-hint">
                      Formatos aceptados: PDF, JPG o PNG (máximo 5 MB por archivo).
                    </p>
                    <input
                      id="comprobantesInput"
                      required={files.ingresos.length === 0}
                      multiple
                      type="file"
                      accept="image/*,application/pdf"
                      aria-invalid={fieldErrors.ingresos ? "true" : undefined}
                      onChange={handleFileChange}
                    />
                  </div>

                  {(fileError || fieldErrors.ingresos) && (
                    <p className="tk-field-error" role="alert">
                      {fileError || fieldErrors.ingresos}
                    </p>
                  )}

                  {files.ingresos.length > 0 && (
                    <ul className="tk-file-list" aria-label="Comprobantes cargados">
                      {files.ingresos.map((fileObj, idx) => (
                        <li key={`${fileObj.name}-${idx}`} className="tk-file-item">
                          <span className="tk-file-item__name">{fileObj.name}</span>
                          <button
                            type="button"
                            onClick={() => {
                              setFiles((prev) => ({
                                ...prev,
                                ingresos: prev.ingresos.filter((_, i) => i !== idx),
                              }));
                            }}
                            className="tk-file-remove"
                            aria-label={`Quitar archivo ${fileObj.name}`}
                          >
                            <Icon name="close" size={18} />
                          </button>
                        </li>
                      ))}
                    </ul>
                  )}
                </div>
              </section>

              {/* Estado global y acción principal */}
              <div className="tk-actions-bar">
                {status.msg && (
                  <div
                    className={`tk-notice ${
                      status.type === "success" ? "tk-notice--success" : "tk-notice--error"
                    }`}
                    role={status.type === "error" ? "alert" : "status"}
                  >
                    <div className="tk-notice__body">
                      <Icon name={status.type === "success" ? "check-circle" : "alert"} size={20} />
                      <span>{status.msg}</span>
                    </div>
                  </div>
                )}

                <button
                  type="submit"
                  disabled={loading || optionsLoading}
                  className={`tk-btn-primary ${loading ? "tk-btn-primary--busy" : ""}`}
                >
                  {loading ? (
                    <>
                      <span className="tk-spinner" aria-hidden="true" />
                      Enviando solicitud…
                    </>
                  ) : optionsLoading ? (
                    "Cargando opciones…"
                  ) : (
                    <>
                      Enviar solicitud y verificar
                      <Icon name="arrow-right" size={18} />
                    </>
                  )}
                </button>
              </div>
            </form>
          </>
        )}
      </main>

      <footer className="tk-footer">
        <span>Teklease · Mergal S.A. · Paraguay</span>
        <span>Entorno seguro · Datos protegidos</span>
      </footer>

      <button
        type="button"
        onClick={toggleTheme}
        className="tk-theme-toggle"
        aria-label={theme === "light" ? "Cambiar a tema oscuro" : "Cambiar a tema claro"}
        title={theme === "light" ? "Tema oscuro" : "Tema claro"}
      >
        <Icon name={theme === "light" ? "moon" : "sun"} size={20} />
      </button>
    </>
  );
}
