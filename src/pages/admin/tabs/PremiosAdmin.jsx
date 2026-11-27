import { useEffect, useState } from "react";
import { createPortal } from "react-dom";
import {
  getPremiosAdmin, crearPremio, actualizarPremio, getEstrellasGastadasDelMes,
} from "../../../services/premiosService";
import SelectorImagen from "../../../components/shared/SelectorImagen";
import { mostrarToast, mensajeDeError } from "../../../services/toast";
import { optimizarImagen } from "../../../utils/imagenes";

const GRADIENTE = "linear-gradient(135deg,#7f1d1d,#991b1b)";
const VACIO = { nombre: "", costo: "", stock: "", imagen: "" };
const inputCls = "w-full rounded-2xl border border-slate-200 bg-slate-50 px-4 py-3 text-sm outline-none focus:border-red-400 focus:ring-2 focus:ring-red-100";

const esEntero = (v, minimo) => /^\d+$/.test(String(v)) && Number(v) >= minimo;

export default function PremiosAdmin() {
  const [premios, setPremios]     = useState(null);
  const [pagina, setPagina]       = useState({ cursor: null, hayMas: false, cargando: false });
  const [gastadas, setGastadas]   = useState(null);
  const [form, setForm]           = useState(null); // null = modal cerrado
  const [subiendo, setSubiendo]   = useState(false);
  const [guardando, setGuardando] = useState(false);

  useEffect(() => {
    getPremiosAdmin()
      .then((r) => { setPremios(r.premios); setPagina({ cursor: r.cursor, hayMas: r.hayMas, cargando: false }); })
      .catch((err) => { setPremios([]); mostrarToast(mensajeDeError(err, "No se pudieron cargar los premios.")); });
    getEstrellasGastadasDelMes()
      .then(setGastadas)
      .catch((err) => mostrarToast(mensajeDeError(err, "No se pudo cargar el resumen del mes.")));
  }, []);

  const cargarMas = async () => {
    setPagina((p) => ({ ...p, cargando: true }));
    try {
      const r = await getPremiosAdmin(pagina.cursor);
      setPremios((prev) => [...prev, ...r.premios]);
      setPagina({ cursor: r.cursor, hayMas: r.hayMas, cargando: false });
    } catch (err) {
      setPagina((p) => ({ ...p, cargando: false }));
      mostrarToast(mensajeDeError(err, "No se pudieron cargar más premios."));
    }
  };

  const guardar = async () => {
    const nombre = form.nombre.trim();
    if (!nombre || !form.imagen) {
      mostrarToast("Completa el nombre y la foto del premio.");
      return;
    }
    if (!esEntero(form.costo, 1) || !esEntero(form.stock, 0)) {
      mostrarToast("El costo debe ser 1 o más, y el stock 0 o más (sin decimales).");
      return;
    }
    const datos = { nombre, costo: Number(form.costo), stock: Number(form.stock), imagen: form.imagen };
    setGuardando(true);
    try {
      if (form.id) {
        await actualizarPremio(form.id, datos);
        setPremios((prev) => prev.map((p) => (p.id === form.id ? { ...p, ...datos } : p)));
      } else {
        const id = await crearPremio({ ...datos, activo: true });
        setPremios((prev) => [{ id, ...datos, activo: true }, ...prev]);
      }
      setForm(null);
    } catch (err) {
      mostrarToast(mensajeDeError(err, "No se pudo guardar el premio."));
    } finally {
      setGuardando(false);
    }
  };

  const cambiarVisible = async (premio) => {
    const activo = !premio.activo;
    try {
      await actualizarPremio(premio.id, { activo });
      setPremios((prev) => prev.map((p) => (p.id === premio.id ? { ...p, activo } : p)));
    } catch (err) {
      mostrarToast(mensajeDeError(err, "No se pudo cambiar la visibilidad."));
    }
  };

  return (
    <div className="flex flex-col gap-3">
      <div className="rounded-2xl bg-white px-4 py-3 shadow-sm">
        <p className="text-2xl font-extrabold text-slate-800">{gastadas?.toLocaleString("es-PE") ?? "…"}</p>
        <p className="text-xs text-slate-500">Estrellas descontadas este mes · se descuentan desde el perfil en Usuarios</p>
      </div>

      <button
        onClick={() => setForm(VACIO)}
        className="rounded-2xl py-3.5 text-sm font-bold text-white transition active:scale-95"
        style={{ background: GRADIENTE }}
      >
        + Nuevo premio
      </button>

      {premios === null ? (
        <div className="flex justify-center py-10">
          <div className="h-7 w-7 animate-spin rounded-full border-4 border-red-100 border-t-red-700" />
        </div>
      ) : premios.length === 0 ? (
        <p className="py-8 text-center text-sm text-slate-400">Todavía no hay premios</p>
      ) : (
        premios.map((p) => (
          <div key={p.id} className="flex items-center gap-3 rounded-2xl bg-white p-3 shadow-sm">
            {/* Toca la tarjeta para editar */}
            <button
              onClick={() => setForm({ ...p, costo: String(p.costo), stock: String(p.stock) })}
              className="flex min-w-0 flex-1 items-center gap-3 text-left"
            >
              <img
                src={optimizarImagen(p.imagen, 160)} alt="" loading="lazy" decoding="async"
                className={`h-14 w-14 shrink-0 rounded-xl bg-slate-100 object-cover ${p.stock === 0 || !p.activo ? "opacity-45" : ""}`}
              />
              <span className="min-w-0">
                <span className="block truncate text-[15px] font-bold text-slate-800">{p.nombre}</span>
                <span className="mt-1 flex flex-wrap items-center gap-2">
                  <span className="text-[13px] font-bold text-slate-700"><span className="text-amber-500">★</span> {p.costo}</span>
                  <span className={`rounded-full px-2 py-0.5 text-[11px] font-bold ${p.stock === 0 ? "bg-red-100 text-red-800" : "bg-emerald-100 text-emerald-800"}`}>
                    {p.stock === 0 ? "Agotado" : `Stock: ${p.stock}`}
                  </span>
                </span>
              </span>
            </button>
            <button
              role="switch"
              aria-checked={p.activo}
              aria-label={`Mostrar ${p.nombre} a los usuarios`}
              onClick={() => cambiarVisible(p)}
              className={`relative h-[30px] w-[50px] shrink-0 rounded-full transition ${p.activo ? "bg-emerald-600" : "bg-slate-300"}`}
            >
              <span className={`absolute top-[3px] h-6 w-6 rounded-full bg-white shadow transition-all ${p.activo ? "left-[23px]" : "left-[3px]"}`} />
            </button>
          </div>
        ))
      )}

      {pagina.hayMas && (
        <button
          onClick={cargarMas}
          disabled={pagina.cargando}
          className="rounded-2xl border border-slate-200 bg-white py-3 text-sm font-semibold text-slate-500 disabled:opacity-50"
        >
          {pagina.cargando ? "Cargando..." : "Cargar más"}
        </button>
      )}

      {form && createPortal(
        <div className="fixed inset-0 z-50 flex items-end justify-center bg-black/40 px-4 pb-6" onClick={() => setForm(null)}>
          <div className="max-h-[90vh] w-full max-w-md overflow-y-auto rounded-3xl bg-white p-5 shadow-xl" onClick={(e) => e.stopPropagation()}>
            <h3 className="mb-4 text-lg font-bold text-slate-800">{form.id ? "Editar premio" : "Nuevo premio"}</h3>
            <div className="flex flex-col gap-4">
              <SelectorImagen
                label="Foto del premio *"
                valor={form.imagen}
                onChange={(imagen) => setForm((p) => p && { ...p, imagen })}
                onSubiendo={setSubiendo}
              />
              <div>
                <label className="mb-1 block text-xs font-semibold text-slate-500">Nombre *</label>
                <input
                  value={form.nombre} maxLength={60}
                  onChange={(e) => setForm((p) => ({ ...p, nombre: e.target.value }))}
                  placeholder="Ej: Polo UP JAS" className={inputCls}
                />
              </div>
              <div className="grid grid-cols-2 gap-3">
                {[["costo", "Costo en estrellas *"], ["stock", "Stock *"]].map(([campo, texto]) => (
                  <div key={campo}>
                    <label className="mb-1 block text-xs font-semibold text-slate-500">{texto}</label>
                    <input
                      inputMode="numeric" maxLength={5} value={form[campo]}
                      onChange={(e) => setForm((p) => ({ ...p, [campo]: e.target.value.replace(/\D/g, "") }))}
                      placeholder="0" className={inputCls}
                    />
                  </div>
                ))}
              </div>
            </div>
            <div className="mt-5 flex gap-3">
              <button onClick={() => setForm(null)} className="flex-1 rounded-2xl border border-slate-200 py-3 text-sm font-semibold text-slate-500">
                Cancelar
              </button>
              <button
                onClick={guardar} disabled={guardando || subiendo}
                className="flex-1 rounded-2xl py-3 text-sm font-bold text-white disabled:opacity-60"
                style={{ background: GRADIENTE }}
              >
                {guardando ? "Guardando..." : "Guardar"}
              </button>
            </div>
          </div>
        </div>,
        document.body
      )}
    </div>
  );
}
