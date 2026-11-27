import { useEffect, useState } from "react";
import { useAuth } from "../../../context/AuthContext";
import { getPremiosVisibles, getSiguientePremio } from "../../../services/premiosService";
import { mostrarToast, mensajeDeError } from "../../../services/toast";
import { optimizarImagen } from "../../../utils/imagenes";

// Las páginas ya vistas se guardan 5 minutos: cambiar de pestaña no vuelve a leer Firestore
let _cache = null; // { premios, cursor, hayMas, en }
const VIGENCIA_MS = 5 * 60 * 1000;
const cacheVigente = () => (_cache && Date.now() - _cache.en < VIGENCIA_MS ? _cache : null);

// Barra de avance hacia el premio más barato que todavía no alcanza
function SiguientePremio({ premio, puntos }) {
  return (
    <div className="rounded-2xl border border-white/10 bg-white/5 p-3.5">
      <div className="flex items-start justify-between gap-3 text-xs">
        <p className="min-w-0 break-words text-white/80">
          Tu próximo premio: <strong className="text-white">{premio.nombre}</strong>
        </p>
        <p className="shrink-0 font-bold text-amber-400">{puntos} / {premio.costo}</p>
      </div>
      <div
        role="progressbar" aria-valuemin={0} aria-valuemax={premio.costo} aria-valuenow={puntos}
        className="mt-2.5 h-1.5 overflow-hidden rounded-full bg-white/10"
      >
        <div
          className="h-full rounded-full bg-gradient-to-r from-[#54aeb6] to-amber-400"
          style={{ width: `${Math.min(100, (puntos / premio.costo) * 100)}%` }}
        />
      </div>
      <p className="mt-2 text-[11px] text-white/60">Te faltan {premio.costo - puntos} estrellas</p>
    </div>
  );
}

export default function Premios() {
  const { profile } = useAuth();
  const puntos = profile?.puntos ?? 0;
  const [datos, setDatos]             = useState(cacheVigente);
  const [cargandoMas, setCargandoMas] = useState(false);
  const [lejano, setLejano]           = useState(null); // { puntos, premio } fuera de lo ya cargado

  useEffect(() => {
    if (cacheVigente()) return;
    getPremiosVisibles()
      .then((pagina) => { _cache = { ...pagina, en: Date.now() }; setDatos(_cache); })
      .catch((err) => {
        setDatos({ premios: [], hayMas: false });
        mostrarToast(mensajeDeError(err, "No se pudieron cargar los premios."));
      });
  }, []);

  const cargarMas = async () => {
    setCargandoMas(true);
    try {
      const pagina = await getPremiosVisibles(datos.cursor);
      _cache = { ...pagina, premios: [...datos.premios, ...pagina.premios], en: datos.en };
      setDatos(_cache);
    } catch (err) {
      mostrarToast(mensajeDeError(err, "No se pudieron cargar más premios."));
    } finally {
      setCargandoMas(false);
    }
  };

  // La lista va del más barato al más caro: normalmente el próximo premio ya está cargado.
  // Solo si no está y quedan páginas se hace una consulta (de un documento).
  const enLista = datos?.premios.find((p) => p.costo > puntos);
  const buscarLejano = !!datos?.hayMas && !enLista;
  useEffect(() => {
    if (!buscarLejano) return;
    getSiguientePremio(puntos)
      .then((premio) => setLejano({ puntos, premio }))
      .catch(() => {}); // la barra es un extra: si falla, simplemente no se muestra
  }, [buscarLejano, puntos]);

  const siguiente = enLista ?? (lejano?.puntos === puntos ? lejano.premio : null);

  return (
    <div className="flex flex-col gap-4 px-4 pt-5 pb-8">
      <div>
        <h2 className="text-lg font-bold text-white">Premios</h2>
        <p className="mt-0.5 text-xs text-white/60">Tienes ⭐ {puntos} · Para canjear, acércate a un organizador</p>
      </div>

      {datos === null ? (
        <div className="flex justify-center py-16">
          <div className="h-6 w-6 animate-spin rounded-full border-4 border-slate-100 border-t-blue-500" />
        </div>
      ) : datos.premios.length === 0 ? (
        <p className="py-16 text-center text-sm text-white/60">Por ahora no hay premios disponibles</p>
      ) : (
        <>
          {siguiente && <SiguientePremio premio={siguiente} puntos={puntos} />}

          <div className="grid grid-cols-2 gap-3">
            {datos.premios.map((p) => {
              const agotado = p.stock < 1;
              const faltan = p.costo - puntos;
              return (
                <div key={p.id} className="flex flex-col overflow-hidden rounded-2xl bg-white">
                  <img
                    src={optimizarImagen(p.imagen, 400)} alt={p.nombre} loading="lazy" decoding="async"
                    className={`aspect-square w-full bg-slate-100 object-cover ${agotado ? "opacity-50" : ""}`}
                  />
                  <div className="flex flex-1 flex-col gap-2 p-3">
                    <p className="break-words text-sm font-bold leading-snug text-slate-800">{p.nombre}</p>
                    <p className="mt-auto text-sm font-extrabold text-slate-800"><span className="text-amber-500">★</span> {p.costo}</p>
                    {/* Solo informa: no es un botón */}
                    <p className={`rounded-xl py-2 text-center text-xs font-bold ${
                      agotado || faltan > 0 ? "bg-slate-100 text-slate-500" : "bg-emerald-100 text-emerald-800"
                    }`}>
                      {agotado ? "Agotado" : faltan > 0 ? `Te faltan ${faltan}` : "Te alcanza"}
                    </p>
                  </div>
                </div>
              );
            })}
          </div>

          {datos.hayMas && (
            <button
              onClick={cargarMas}
              disabled={cargandoMas}
              className="w-full rounded-2xl border border-white/15 bg-white/10 py-3 text-sm font-semibold text-white transition hover:bg-white/15 disabled:opacity-50"
            >
              {cargandoMas ? "Cargando..." : "Ver más premios"}
            </button>
          )}
        </>
      )}
    </div>
  );
}
