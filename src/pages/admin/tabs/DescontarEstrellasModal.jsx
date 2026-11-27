import { useState } from "react";
import { createPortal } from "react-dom";
import { useAuth } from "../../../context/AuthContext";
import { descontarEstrellas, ErrorPremios } from "../../../services/premiosService";
import { mostrarToast, mensajeDeError } from "../../../services/toast";

const inputCls = "w-full rounded-2xl border border-slate-200 bg-slate-50 px-4 py-3 text-sm outline-none focus:border-red-400 focus:ring-2 focus:ring-red-100";

export default function DescontarEstrellasModal({ usuario, onDescontado, onCerrar }) {
  const { user } = useAuth();
  const [cantidad, setCantidad]   = useState("");
  const [motivo, setMotivo]       = useState("");
  const [guardando, setGuardando] = useState(false);

  const saldo = usuario.puntos ?? 0;
  const n = Number(cantidad);
  const excede = n > saldo;
  const valido = n > 0 && !excede && motivo.trim().length > 0;

  const descontar = async () => {
    setGuardando(true);
    try {
      const queda = await descontarEstrellas({
        uid: usuario.uid || usuario.id, adminUid: user.uid, cantidad: n, motivo: motivo.trim(),
      });
      onDescontado(queda);
      mostrarToast(`Se descontaron ${n} estrellas. Le quedan ${queda}.`, "ok");
      onCerrar();
    } catch (err) {
      mostrarToast(err instanceof ErrorPremios ? err.message : mensajeDeError(err, "No se pudo descontar. Intenta de nuevo."));
      setGuardando(false);
    }
  };

  return createPortal(
    <div className="fixed inset-0 z-[60] flex items-end justify-center bg-black/40 px-4 pb-[calc(env(safe-area-inset-bottom)+1.5rem)]" onClick={onCerrar}>
      <div className="w-full max-w-md rounded-3xl bg-white p-5 shadow-xl" onClick={(e) => e.stopPropagation()}>
        <h3 className="text-lg font-bold text-slate-800">Descontar estrellas</h3>
        <p className="mb-4 text-xs text-slate-500">{usuario.name} {usuario.lastName} · tiene ⭐ {saldo}</p>

        <label className="mb-1 block text-xs font-semibold text-slate-500">Estrellas a descontar *</label>
        <input
          inputMode="numeric" maxLength={5} value={cantidad} placeholder="0" className={inputCls}
          onChange={(e) => setCantidad(e.target.value.replace(/\D/g, ""))}
        />
        <p className={`mb-3 ml-1 mt-1.5 text-xs font-semibold ${excede ? "text-red-600" : "text-slate-500"}`}>
          {excede ? `Solo tiene ${saldo} estrellas` : `Le quedarán ⭐ ${saldo - n}`}
        </p>

        <label className="mb-1 block text-xs font-semibold text-slate-500">Motivo *</label>
        <input
          value={motivo} maxLength={80} placeholder="Ej: Polo UP JAS" className={inputCls}
          onChange={(e) => setMotivo(e.target.value)}
        />
        <p className="ml-1 mt-1.5 text-xs text-slate-400">La persona lo verá en su historial.</p>

        <div className="mt-5 flex gap-3">
          <button onClick={onCerrar} disabled={guardando} className="flex-1 rounded-2xl border border-slate-200 py-3 text-sm font-semibold text-slate-500">
            Cancelar
          </button>
          <button onClick={descontar} disabled={!valido || guardando} className="flex-1 rounded-2xl bg-red-700 py-3 text-sm font-bold text-white disabled:opacity-40">
            {guardando ? "Guardando..." : n > 0 ? `Descontar ${n}` : "Descontar"}
          </button>
        </div>
      </div>
    </div>,
    document.body
  );
}
