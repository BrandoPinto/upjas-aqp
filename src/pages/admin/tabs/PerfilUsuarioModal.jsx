import { useEffect, useState } from "react";
import {
  collection, query, where, getDocs, limit, startAfter, documentId,
} from "firebase/firestore";
import { db } from "../../../firebase/firebaseConfig";
import { useEstacas } from "../../../hooks/useEstacas";
import { formatearFechaIso, calcularEdad } from "../../../utils/fechas";
import DescontarEstrellasModal from "./DescontarEstrellasModal";

const ROL_ESTILO = {
  admin:   { label: "Admin",   clase: "bg-red-100 text-red-700" },
  maestro: { label: "Maestro", clase: "bg-emerald-100 text-emerald-700" },
  lider:   { label: "Líder",   clase: "bg-violet-100 text-violet-700" },
};

// Eventos que se muestran por tanda en la pestaña "Eventos"
const PAGINA = 8;

// Timestamp de Firestore → "21/11/2026"
function fechaDe(ts) {
  const d = ts?.toDate?.();
  return d ? d.toLocaleDateString("es-PE", { day: "2-digit", month: "2-digit", year: "numeric" }) : "—";
}

// Eventos ya consultados (id → evento, o null si ya no existe): al abrir otros perfiles
// o pedir más tandas solo se leen los eventos que todavía no se conocen.
const _eventosConocidos = {};
async function traerEventos(ids) {
  const faltan = [...new Set(ids.filter(Boolean))].filter((id) => !(id in _eventosConocidos));
  for (let i = 0; i < faltan.length; i += 30) { // Firestore admite hasta 30 valores en un "in"
    const lote = faltan.slice(i, i + 30);
    const snap = await getDocs(query(collection(db, "eventos"), where(documentId(), "in", lote)));
    snap.docs.forEach((d) => { _eventosConocidos[d.id] = { id: d.id, ...d.data() }; });
    lote.forEach((id) => { if (!(id in _eventosConocidos)) _eventosConocidos[id] = null; });
  }
}

function Dato({ etiqueta, children }) {
  return (
    <div className="flex items-start justify-between gap-4 py-2">
      <span className="shrink-0 text-xs font-medium text-slate-400">{etiqueta}</span>
      <span className="min-w-0 break-words text-right text-sm font-semibold text-slate-700">{children}</span>
    </div>
  );
}

function Seccion({ titulo, children }) {
  return (
    <section className="rounded-2xl border border-slate-100 bg-white px-4 pb-2 pt-3">
      <p className="mb-1 text-[10px] font-bold uppercase tracking-widest text-slate-400">{titulo}</p>
      <div className="divide-y divide-slate-100">{children}</div>
    </section>
  );
}

function Estado({ children, aviso = false }) {
  return (
    <p className={`py-6 text-center text-xs ${aviso ? "text-amber-600" : "text-slate-400"}`}>{children}</p>
  );
}

const SIN_CARGAR = { estado: "idle", lista: [] };

// Perfil completo de una persona (vista del admin).
// Abrirlo no cuesta lecturas extra: los datos ya vienen de la lista. Las clases y los eventos
// solo se consultan cuando se abre su pestaña, y los eventos se traen por tandas.
export default function PerfilUsuarioModal({ usuario, esYo, onCerrar, onDarPuntos, onHistorial, onEliminar, onDescontado }) {
  const uid = usuario.uid || usuario.id;
  const { estacas, barrios, fetchBarrios } = useEstacas();

  const [pestana, setPestana] = useState("datos");
  const [descontando, setDescontando] = useState(false);
  const [clases, setClases]   = useState(SIN_CARGAR); // { estado: idle|cargando|ok|error, lista }
  const [eventos, setEventos] = useState({ ...SIN_CARGAR, cursor: null, hayMas: false, cargandoMas: false });

  useEffect(() => {
    if (usuario.stateValue) fetchBarrios(usuario.stateValue);
    // fetchBarrios cambia en cada render; solo importa recargar si cambia la estaca
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [usuario.stateValue]);

  useEffect(() => {
    const onKey = (e) => { if (e.key === "Escape") onCerrar(); };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [onCerrar]);

  const cargarClases = async () => {
    setClases({ estado: "cargando", lista: [] });
    try {
      const snap = await getDocs(query(collection(db, "inscripciones"), where("uid", "==", uid)));
      setClases({ estado: "ok", lista: snap.docs.map((d) => d.data()) });
    } catch {
      setClases({ estado: "error", lista: [] });
    }
  };

  // primera = true: primera tanda. Si no, la siguiente a partir del cursor.
  const cargarEventos = async (primera) => {
    setEventos((p) => (primera ? { ...p, estado: "cargando" } : { ...p, cargandoMas: true }));
    try {
      const base = [collection(db, "asistencias"), where("uid", "==", uid)];
      // Se pide uno de más para saber si hay otra tanda sin hacer una consulta vacía
      const q = !primera && eventos.cursor
        ? query(...base, startAfter(eventos.cursor), limit(PAGINA + 1))
        : query(...base, limit(PAGINA + 1));

      const snap = await getDocs(q);

      const hayMas = snap.docs.length > PAGINA;
      const docs = snap.docs.slice(0, PAGINA);
      await traerEventos(docs.map((d) => d.data().eventoId));

      const items = docs.map((d) => {
        const a = d.data();
        const ev = _eventosConocidos[a.eventoId];
        return {
          id: d.id,
          // Si el evento ya no existe y no quedó su nombre, se indica solo que es un evento pasado
          titulo: ev?.titulo ?? a.eventoTitulo ?? "Evento pasado",
          fecha: ev?.fecha ?? "",
          asistio: !!a.confirmadoEn,
          confirmo: a.estado === "confirmado",
        };
      }).sort((a, b) => b.fecha.localeCompare(a.fecha)); // dentro de cada tanda, lo más reciente primero

      setEventos((p) => ({
        estado: "ok",
        lista: primera ? items : [...p.lista, ...items],
        cursor: docs[docs.length - 1] ?? p.cursor,
        hayMas,
        cargandoMas: false,
      }));
    } catch {
      setEventos((p) => ({ ...p, estado: p.lista.length ? "ok" : "error", cargandoMas: false }));
    }
  };

  const elegirPestana = (p) => {
    setPestana(p);
    if (p === "clases" && clases.estado === "idle") cargarClases();
    if (p === "eventos" && eventos.estado === "idle") cargarEventos(true);
  };

  const edad = calcularEdad(usuario.birthDate);
  const esMiembro = usuario.relation === "miembro";
  const nombreEstaca = estacas.find((e) => e.id === usuario.stateValue)?.nombre ?? usuario.stateValue;
  const nombreBarrio = barrios.find((b) => b.id === usuario.parish)?.nombre ?? usuario.parish;
  const roles = Array.isArray(usuario.roles) ? usuario.roles : [];
  const consent = usuario.consentimientos;
  const telefono = usuario.phone ? String(usuario.phone) : "";

  const PESTANAS = [
    ["datos", "Datos"],
    ["clases", "Clases"],
    ["eventos", "Eventos"],
    ["cuenta", "Cuenta"],
  ];

  return (
    <>
    <div
      className="fixed inset-0 z-50 flex items-end justify-center bg-black/40 sm:items-center sm:px-4"
      onClick={onCerrar}
    >
      <div
        role="dialog"
        aria-modal="true"
        aria-label={`Perfil de ${usuario.name ?? ""} ${usuario.lastName ?? ""}`}
        className="flex max-h-[92vh] w-full flex-col rounded-t-3xl bg-slate-50 shadow-2xl sm:max-w-md sm:rounded-3xl"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Cabecera */}
        <div className="relative rounded-t-3xl bg-white px-5 pb-3 pt-5">
          <button
            onClick={onCerrar}
            aria-label="Cerrar"
            className="absolute right-4 top-4 flex h-8 w-8 items-center justify-center rounded-full bg-slate-100 text-slate-400 transition hover:bg-slate-200"
          >
            <svg className="h-4 w-4" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2.5}>
              <path strokeLinecap="round" strokeLinejoin="round" d="M6 18L18 6M6 6l12 12" />
            </svg>
          </button>

          <div className="flex items-center gap-3 pr-10">
            <div className="flex h-16 w-16 shrink-0 items-center justify-center rounded-2xl bg-red-100 text-xl font-bold text-red-700">
              {usuario.name?.[0]}{usuario.lastName?.[0]}
            </div>
            <div className="min-w-0">
              <p className="break-words text-lg font-bold leading-tight text-slate-800">
                {usuario.name} {usuario.lastName}
              </p>
              <p className="mt-0.5 text-xs font-semibold text-slate-400">{usuario.codigoJAS ?? "Sin código"}</p>
            </div>
          </div>

          <div className="mt-3 flex flex-wrap items-center gap-1.5">
            <span className="rounded-full bg-amber-100 px-2.5 py-1 text-xs font-bold text-amber-700">
              ⭐ {usuario.puntos ?? 0} puntos
            </span>
            {roles.length === 0 ? (
              <span className="rounded-full bg-slate-100 px-2.5 py-1 text-xs font-semibold text-slate-500">Usuario</span>
            ) : roles.map((r) => (
              <span key={r} className={`rounded-full px-2.5 py-1 text-xs font-bold ${ROL_ESTILO[r]?.clase ?? "bg-slate-100 text-slate-600"}`}>
                {ROL_ESTILO[r]?.label ?? r}
              </span>
            ))}
            {esYo && <span className="rounded-full bg-blue-100 px-2.5 py-1 text-xs font-bold text-blue-700">Tú</span>}
          </div>

          {/* Pestañas */}
          <div className="mt-4 flex rounded-xl bg-slate-100 p-1" role="tablist">
            {PESTANAS.map(([key, label]) => (
              <button
                key={key}
                role="tab"
                aria-selected={pestana === key}
                onClick={() => elegirPestana(key)}
                className={`min-w-0 flex-1 whitespace-nowrap rounded-lg px-1 py-2 text-xs font-bold transition ${
                  pestana === key ? "bg-white text-slate-800 shadow-sm" : "text-slate-500 hover:text-slate-700"
                }`}
              >
                {label}
              </button>
            ))}
          </div>
        </div>

        {/* Contenido */}
        <div className="flex flex-1 flex-col gap-3 overflow-y-auto px-4 py-4">

          {pestana === "datos" && (
            <>
              <Seccion titulo="Contacto">
                <Dato etiqueta="Correo"><span className="break-all">{usuario.email ?? "—"}</span></Dato>
                <Dato etiqueta="Celular">{telefono || "—"}</Dato>
                {telefono && (
                  <div className="py-2.5">
                    <a
                      href={`https://wa.me/51${telefono}`}
                      target="_blank" rel="noopener noreferrer"
                      className="flex w-full items-center justify-center gap-2 rounded-xl border border-emerald-200 bg-emerald-50 py-2.5 text-sm font-semibold text-emerald-700 transition hover:bg-emerald-100"
                    >
                      💬 Escribir por WhatsApp
                    </a>
                  </div>
                )}
              </Seccion>

              <Seccion titulo="Datos personales">
                <Dato etiqueta="Fecha de nacimiento">
                  {usuario.birthDate ? formatearFechaIso(usuario.birthDate) : "—"}
                  {edad != null && <span className="font-normal text-slate-400"> · {edad} años</span>}
                </Dato>
                <Dato etiqueta="Género"><span className="capitalize">{usuario.gender ?? "—"}</span></Dato>
                <Dato etiqueta="Vínculo con la Iglesia">{esMiembro ? "Miembro" : usuario.relation === "invitado" ? "Invitado" : "—"}</Dato>
                {esMiembro && <Dato etiqueta="Estaca">{nombreEstaca ?? "—"}</Dato>}
                {esMiembro && <Dato etiqueta="Barrio">{nombreBarrio ?? "—"}</Dato>}
              </Seccion>

            </>
          )}

          {pestana === "cuenta" && (
            <Seccion titulo="Cuenta">
              <Dato etiqueta="Registrado">{fechaDe(usuario.createdAt)}</Dato>
              <Dato etiqueta="Textos legales">
                {consent?.version
                  ? <span className="text-emerald-600">Aceptados · {fechaDe(consent.aceptadoEn)}</span>
                  : <span className="text-amber-600">Pendiente de aceptar</span>}
              </Dato>
              <Dato etiqueta="ID"><span className="break-all font-mono text-[11px] font-normal text-slate-400">{uid}</span></Dato>
            </Seccion>
          )}

          {pestana === "clases" && (
            <Seccion titulo="Clases inscritas">
              {clases.estado === "cargando" || clases.estado === "idle" ? (
                <Estado>Cargando…</Estado>
              ) : clases.estado === "error" ? (
                <Estado aviso>No se pudieron cargar las clases (sin permiso o sin conexión).</Estado>
              ) : clases.lista.length === 0 ? (
                <Estado>No está inscrito en ninguna clase</Estado>
              ) : clases.lista.map((c, i) => (
                <div key={`${c.claseId}-${i}`} className="py-2.5">
                  <p className="break-words text-sm font-semibold text-slate-700">{c.claseTitulo ?? "Clase"}</p>
                  <p className="text-xs text-slate-400">
                    {[c.dia, c.hora, c.modalidad].filter(Boolean).join(" · ")}
                    {c.maestroNombre ? ` · ${c.maestroNombre}` : ""}
                  </p>
                </div>
              ))}
            </Seccion>
          )}

          {pestana === "eventos" && (
            <Seccion titulo="Eventos">
              {eventos.estado === "cargando" || eventos.estado === "idle" ? (
                <Estado>Cargando…</Estado>
              ) : eventos.estado === "error" ? (
                <Estado aviso>No se pudieron cargar los eventos.</Estado>
              ) : eventos.lista.length === 0 ? (
                <Estado>Sin eventos registrados</Estado>
              ) : (
                <>
                  {eventos.lista.map((e) => (
                    <div key={e.id} className="flex items-start justify-between gap-3 py-2.5">
                      <div className="min-w-0">
                        <p className="break-words text-sm font-semibold text-slate-700">{e.titulo}</p>
                        {e.fecha && <p className="text-xs text-slate-400">{formatearFechaIso(e.fecha)}</p>}
                      </div>
                      <div className="flex shrink-0 flex-col items-end gap-1">
                        {e.asistio && <span className="rounded-full bg-emerald-100 px-2 py-0.5 text-[10px] font-bold text-emerald-700">Asistió</span>}
                        {e.confirmo && <span className="rounded-full bg-violet-100 px-2 py-0.5 text-[10px] font-bold text-violet-700">Confirmó</span>}
                      </div>
                    </div>
                  ))}
                  {eventos.hayMas && (
                    <div className="py-3">
                      <button
                        onClick={() => cargarEventos(false)}
                        disabled={eventos.cargandoMas}
                        className="w-full rounded-xl border border-slate-200 bg-white py-2.5 text-xs font-semibold text-slate-500 transition hover:bg-slate-50 disabled:opacity-60"
                      >
                        {eventos.cargandoMas ? "Cargando…" : "Cargar más"}
                      </button>
                    </div>
                  )}
                </>
              )}
            </Seccion>
          )}
        </div>

        {/* Acciones */}
        <div className="flex gap-2 border-t border-slate-100 bg-white px-4 pb-[calc(1rem+env(safe-area-inset-bottom))] pt-3">
          <button
            onClick={onDarPuntos}
            className="flex-1 rounded-2xl py-3 text-sm font-bold text-white transition active:scale-95"
            style={{ background: "linear-gradient(135deg,#7f1d1d,#991b1b)" }}
          >
            Dar puntos
          </button>
          <button
            onClick={() => setDescontando(true)}
            disabled={!usuario.puntos}
            className="flex-1 rounded-2xl border border-red-200 bg-white py-3 text-sm font-bold text-red-700 transition hover:bg-red-50 disabled:opacity-40"
          >
            Descontar
          </button>
          <button
            onClick={onHistorial}
            className="rounded-2xl border border-amber-200 bg-amber-50 px-3 py-3 text-sm font-semibold text-amber-700 transition hover:bg-amber-100"
          >
            Historial
          </button>
          {!esYo && (
            <button
              onClick={onEliminar}
              aria-label="Eliminar usuario"
              className="rounded-2xl border border-red-200 bg-red-50 px-3.5 py-3 text-red-500 transition hover:bg-red-100"
            >
              <svg className="h-4 w-4" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}>
                <path strokeLinecap="round" strokeLinejoin="round" d="M19 7l-.867 12.142A2 2 0 0116.138 21H7.862a2 2 0 01-1.995-1.858L5 7m5 4v6m4-6v6m1-10V4a1 1 0 00-1-1h-4a1 1 0 00-1 1v3M4 7h16" />
              </svg>
            </button>
          )}
        </div>
      </div>
    </div>
    {/* Fuera del fondo del perfil: así cerrar este modal no cierra también el perfil */}
    {descontando && (
      <DescontarEstrellasModal
        usuario={usuario}
        onDescontado={onDescontado}
        onCerrar={() => setDescontando(false)}
      />
    )}
    </>
  );
}
