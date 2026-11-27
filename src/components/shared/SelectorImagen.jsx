import { useRef, useState } from "react";
import { subirImagen } from "../../services/cloudinaryService";
import { mostrarToast } from "../../services/toast";

const RED_THEME = {
  gradient:   "linear-gradient(135deg,#7f1d1d,#991b1b)",
  activeBtn:  "bg-red-800",
  inputFocus: "focus:border-red-400 focus:ring-2 focus:ring-red-100",
  dragActive: "border-red-400 bg-red-50",
  dragIdle:   "hover:border-red-300 hover:bg-red-50/50",
  uploadSpin: "border-red-200 border-t-red-700",
};

const IcX = () => (
  <svg className="h-4 w-4" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2.5}>
    <path strokeLinecap="round" strokeLinejoin="round" d="M6 18L18 6M6 6l12 12" />
  </svg>
);
const IcUpload = () => (
  <svg className="h-8 w-8" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={1.5}>
    <path strokeLinecap="round" strokeLinejoin="round" d="M3 16.5v2.25A2.25 2.25 0 005.25 21h13.5A2.25 2.25 0 0021 18.75V16.5m-13.5-9L12 3m0 0l4.5 4.5M12 3v13.5" />
  </svg>
);

// Imagen de un formulario (eventos, premios): se sube a Cloudinary o se pega un enlace.
// `onChange` recibe la URL ("" al quitarla); `onSubiendo` permite bloquear el botón Guardar.
export default function SelectorImagen({ label, valor, onChange, onSubiendo, theme = RED_THEME }) {
  const [subiendo, setSubiendo] = useState(false);
  const [dragOver, setDragOver] = useState(false);
  const [modoUrl, setModoUrl]   = useState(false);
  const [urlInput, setUrlInput] = useState(valor || "");
  const [imgError, setImgError] = useState(false);
  const inputFileRef            = useRef(null);

  const procesarArchivo = async (file) => {
    if (!file || !file.type.startsWith("image/")) return;
    setSubiendo(true); onSubiendo?.(true); setImgError(false);
    try {
      const url = await subirImagen(file);
      onChange(url);
      setUrlInput(url);
    } catch {
      mostrarToast("Error al subir imagen. Intenta de nuevo.");
    } finally {
      setSubiendo(false); onSubiendo?.(false);
    }
  };

  const handleDrop = (e) => { e.preventDefault(); setDragOver(false); procesarArchivo(e.dataTransfer.files[0]); };
  const aplicarUrl = () => { setImgError(false); onChange(urlInput.trim()); };
  const quitarImg  = () => { onChange(""); setUrlInput(""); setImgError(false); };

  return (
    <div>
      <div className="mb-2 flex items-center justify-between">
        <label className="text-xs font-semibold text-slate-500">{label}</label>
        <div className="flex overflow-hidden rounded-xl border border-slate-200 text-[11px] font-semibold">
          <button
            onClick={() => setModoUrl(false)}
            className={`px-3 py-1.5 transition ${!modoUrl ? `${theme.activeBtn} text-white` : "bg-white text-slate-400"}`}
          >
            Subir
          </button>
          <button
            onClick={() => setModoUrl(true)}
            className={`px-3 py-1.5 transition ${modoUrl ? `${theme.activeBtn} text-white` : "bg-white text-slate-400"}`}
          >
            URL
          </button>
        </div>
      </div>

      {/* Archivo oculto: sirve tanto para subir la primera vez como para cambiar */}
      <input
        ref={inputFileRef} type="file" accept="image/*" className="hidden"
        onChange={(e) => { procesarArchivo(e.target.files[0]); e.target.value = ""; }}
      />

      {valor && !imgError && (
        <div className="relative mb-3 overflow-hidden rounded-2xl">
          <img
            src={valor} alt="Vista previa"
            className="h-36 w-full object-cover"
            onError={() => setImgError(true)}
            onLoad={() => setImgError(false)}
          />
          {!modoUrl && (
            <div className="absolute top-2 left-2 flex items-center gap-1 rounded-full bg-black/50 px-2 py-1">
              <div className="h-1.5 w-1.5 rounded-full bg-green-400" />
              <span className="text-[10px] font-semibold text-white">Cloudinary</span>
            </div>
          )}
          <button
            onClick={quitarImg}
            aria-label="Quitar imagen"
            className="absolute top-2 right-2 flex h-7 w-7 items-center justify-center rounded-full bg-black/50 text-white transition hover:bg-black/70"
          >
            <IcX />
          </button>
          <button
            onClick={() => !modoUrl && inputFileRef.current?.click()}
            className="absolute bottom-2 right-2 flex items-center gap-1 rounded-full bg-black/50 px-3 py-1 text-xs font-semibold text-white transition hover:bg-black/70"
          >
            {subiendo ? "Subiendo..." : <><IcUpload />Cambiar</>}
          </button>
        </div>
      )}

      {imgError && (
        <div className="mb-3 rounded-xl bg-red-50 px-3 py-2">
          <p className="text-xs text-red-500">No se pudo cargar la imagen. Verifica el link.</p>
        </div>
      )}

      {!modoUrl && !valor && (
        <div
          onDragOver={(e) => { e.preventDefault(); setDragOver(true); }}
          onDragLeave={() => setDragOver(false)}
          onDrop={handleDrop}
          onClick={() => inputFileRef.current?.click()}
          className={`flex h-28 w-full cursor-pointer flex-col items-center justify-center gap-2 rounded-2xl border-2 border-dashed transition ${
            dragOver ? theme.dragActive : `border-slate-200 bg-slate-50 ${theme.dragIdle}`
          }`}
        >
          {subiendo ? (
            <>
              <div className={`h-6 w-6 animate-spin rounded-full border-2 ${theme.uploadSpin}`} />
              <p className="text-xs text-slate-400">Subiendo a Cloudinary...</p>
            </>
          ) : (
            <>
              <span className="text-slate-300"><IcUpload /></span>
              <p className="text-xs font-medium text-slate-400">Toca para subir o arrastra aquí</p>
              <div className="flex items-center gap-1.5">
                <div className="h-1.5 w-1.5 rounded-full bg-green-400" />
                <p className="text-[10px] text-slate-300">Se guarda en Cloudinary · JPG, PNG, WEBP</p>
              </div>
            </>
          )}
        </div>
      )}

      {modoUrl && (
        <div className="flex gap-2">
          <input
            type="url" value={urlInput}
            onChange={(e) => { setUrlInput(e.target.value); setImgError(false); }}
            onBlur={aplicarUrl}
            onKeyDown={(e) => e.key === "Enter" && aplicarUrl()}
            placeholder="https://i.imgur.com/ejemplo.jpg"
            className={`min-w-0 flex-1 rounded-2xl border border-slate-200 bg-slate-50 px-4 py-3 text-sm outline-none ${theme.inputFocus}`}
          />
          <button
            onClick={aplicarUrl} disabled={!urlInput.trim()}
            className="flex-shrink-0 rounded-2xl px-4 py-3 text-sm font-bold text-white disabled:opacity-40"
            style={{ background: theme.gradient }}
          >
            Ver
          </button>
        </div>
      )}
    </div>
  );
}
