// Conexão com o Cloud Firestore (o mesmo banco usado pela urna Java).
// A configuração do app Web do Firebase é pública por natureza: quem protege os dados
// são as regras do Firestore (só criar votos válidos e ler a apuração; nunca alterar ou apagar).
import { initializeApp } from "https://www.gstatic.com/firebasejs/10.12.2/firebase-app.js";
import {
  getFirestore, collection, doc, writeBatch, onSnapshot,
} from "https://www.gstatic.com/firebasejs/10.12.2/firebase-firestore.js";

const firebaseConfig = {
  apiKey: "AIzaSyCJkCn6tH5vGS3-k3sA-YiLrGVbowohGAw",
  authDomain: "urna-cidada-4bd91.firebaseapp.com",
  projectId: "urna-cidada-4bd91",
  storageBucket: "urna-cidada-4bd91.firebasestorage.app",
  messagingSenderId: "793320296732",
  appId: "1:793320296732:web:fa4506277fe3cbd1df6ad9",
};

const COLECAO = "votos";
const CHAVE_RESERVA = "urna-cidada-votos-pendentes";

const app = initializeApp(firebaseConfig);
const db = getFirestore(app);

function lerReserva() {
  try { return JSON.parse(localStorage.getItem(CHAVE_RESERVA) ?? "[]"); } catch { return []; }
}

function gravarReserva(votos) {
  try { localStorage.setItem(CHAVE_RESERVA, JSON.stringify(votos)); } catch { /* navegador sem armazenamento */ }
}

export function quantidadeNaReserva() {
  return lerReserva().length;
}

/** Grava os votos de um eleitor em lote atômico (todos ou nenhum), como o FirestoreVotoRepository. */
async function gravarLote(registros) {
  const lote = writeBatch(db);
  for (const r of registros) lote.set(doc(collection(db, COLECAO)), r);
  await lote.commit();
}

/**
 * Salva os votos do eleitor. Se a internet cair, guarda neste navegador e devolve "reserva";
 * a reserva é enviada depois por enviarReserva().
 */
export async function salvarVotos(registros) {
  try {
    await Promise.race([gravarLote(registros),
      new Promise((_, falha) => setTimeout(() => falha(new Error("tempo esgotado")), 10000))]);
    return "nuvem";
  } catch (erro) {
    console.warn("Falha ao gravar no Firestore; votos guardados na reserva local.", erro);
    gravarReserva([...lerReserva(), ...registros]);
    return "reserva";
  }
}

/** Tenta enviar os votos que ficaram guardados no navegador. Devolve quantos foram enviados. */
export async function enviarReserva() {
  const pendentes = lerReserva();
  if (pendentes.length === 0) return 0;
  try {
    for (let i = 0; i < pendentes.length; i += 400) await gravarLote(pendentes.slice(i, i + 400));
    gravarReserva([]);
    return pendentes.length;
  } catch {
    return 0;
  }
}

/** Escuta a coleção de votos em tempo real (usada na apuração). */
export function acompanharVotos(aoMudar, aoFalhar) {
  return onSnapshot(collection(db, COLECAO),
    (snap) => aoMudar(snap.docs.map((d) => d.data())),
    (erro) => aoFalhar?.(erro));
}
