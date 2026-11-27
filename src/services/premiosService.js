// Catálogo de premios (vitrina) y descuento de estrellas.
//
//   premios/{id}              → { nombre, costo, stock, imagen, activo, creadoEn }
//   resumenGastos/{aaaa-mm}   → estrellas descontadas en el mes (un documento = una lectura)
//
// Las personas solo MIRAN el catálogo. Las estrellas las descuenta el admin desde el perfil
// de cada persona. Para cuidar las lecturas, las listas se traen por páginas.
import {
  collection, doc, addDoc, updateDoc, getDoc, getDocs, query, where, orderBy,
  limit, startAfter, runTransaction, serverTimestamp, increment,
} from "firebase/firestore";
import { db } from "../firebase/firebaseConfig";

export const PREMIOS_POR_PAGINA = 6;

// Errores cuyo mensaje se puede mostrar tal cual
export class ErrorPremios extends Error {}

const resumenDelMes = (fecha) =>
  doc(db, "resumenGastos", `${fecha.getFullYear()}-${String(fecha.getMonth() + 1).padStart(2, "0")}`);

// Se pide uno de más para saber si hay otra página sin hacer una consulta vacía
const traerPagina = async (filtros, cursor) => {
  const snap = await getDocs(query(
    collection(db, "premios"),
    ...filtros,
    ...(cursor ? [startAfter(cursor)] : []),
    limit(PREMIOS_POR_PAGINA + 1)
  ));
  const docs = snap.docs.slice(0, PREMIOS_POR_PAGINA);
  return {
    premios: docs.map((d) => ({ id: d.id, ...d.data() })),
    cursor: docs[docs.length - 1] ?? cursor,
    hayMas: snap.docs.length > PREMIOS_POR_PAGINA,
  };
};

// Vitrina: solo los visibles, del más barato al más caro (índice en firestore.indexes.json)
export const getPremiosVisibles = (cursor = null) =>
  traerPagina([where("activo", "==", true), orderBy("costo")], cursor);

// El premio visible más barato que todavía no alcanza (para la barra de "tu próximo premio")
export const getSiguientePremio = async (puntos) => {
  const snap = await getDocs(query(
    collection(db, "premios"),
    where("activo", "==", true), where("costo", ">", puntos), orderBy("costo"), limit(1)
  ));
  return snap.empty ? null : { id: snap.docs[0].id, ...snap.docs[0].data() };
};

// Admin: todos, los más nuevos primero
export const getPremiosAdmin = (cursor = null) =>
  traerPagina([orderBy("creadoEn", "desc")], cursor);

export const crearPremio = async (datos) => {
  const ref = await addDoc(collection(db, "premios"), { ...datos, creadoEn: serverTimestamp() });
  return ref.id;
};

export const actualizarPremio = (id, datos) => updateDoc(doc(db, "premios", id), datos);

export const getEstrellasGastadasDelMes = async () => {
  const snap = await getDoc(resumenDelMes(new Date()));
  return snap.data()?.gastadas ?? 0;
};

// Descuenta estrellas a una persona y deja el movimiento en su historial.
// Devuelve el saldo que le queda.
export const descontarEstrellas = ({ uid, adminUid, cantidad, motivo }) =>
  runTransaction(db, async (tx) => {
    const userRef = doc(db, "users", uid);
    const snap = await tx.get(userRef);
    if (!snap.exists()) throw new ErrorPremios("Usuario no encontrado.");
    const puntos = snap.data().puntos ?? 0;
    if (cantidad > puntos) throw new ErrorPremios(`Solo tiene ${puntos} estrellas.`);

    tx.update(userRef, { puntos: puntos - cantidad });
    tx.set(doc(collection(db, "users", uid, "historialPuntos")), {
      tipo: "gasto",
      valor: -cantidad,
      descripcion: motivo,
      otorgadoPor: adminUid,
      rolOtorgante: "admin",
      fecha: serverTimestamp(),
    });
    tx.set(resumenDelMes(new Date()), { gastadas: increment(cantidad) }, { merge: true });
    return puntos - cantidad;
  });

// Al borrar un descuento del historial, también se resta del resumen de su mes
export const restarDelResumen = (lote, entrada) => {
  const fecha = entrada.fecha?.toDate?.();
  if (entrada.tipo !== "gasto" || !fecha) return;
  lote.set(resumenDelMes(fecha), { gastadas: increment(entrada.valor) }, { merge: true });
};
