import { montarEleicao, SessaoVotacao } from "./regras.js";
import { salvarVotos, enviarReserva, quantidadeNaReserva } from "./banco.js";
import { som } from "./som.js";

const tela = document.getElementById("tela");
const status = document.getElementById("status");

let eleicao;
let sessao;
let bloqueada = false;

function el(tag, classe, texto) {
  const e = document.createElement(tag);
  if (classe) e.className = classe;
  if (texto !== undefined) e.textContent = texto;
  return e;
}

function atualizarStatus(extra = "") {
  const reserva = quantidadeNaReserva();
  status.textContent = reserva > 0
    ? `Armazenamento: Firebase (Cloud Firestore) · ${reserva} voto(s) guardado(s) neste navegador aguardando internet`
    : "Armazenamento: Firebase (Cloud Firestore)";
  if (extra) status.textContent += ` · ${extra}`;
}

function desenhar() {
  tela.replaceChildren();
  if (sessao.finalizada) {
    tela.append(el("div", "fim", "FIM"));
    return;
  }
  const cargo = sessao.cargoAtual;
  const voto = sessao.votoEmPreparacao;

  tela.append(el("p", "rotulo", "SEU VOTO PARA"));
  tela.append(el("h2", "cargo", cargo.nome.toUpperCase()));

  const linhaNumero = el("div", "linha-numero");
  linhaNumero.append(el("span", "rotulo-numero", "Número:"));
  const caixas = el("div", "caixas");
  for (let i = 0; i < cargo.digitos; i++) {
    const c = el("span", "caixa", sessao.digitos[i] ?? "");
    if (i === sessao.digitos.length && !sessao.branco) c.classList.add("piscando");
    caixas.append(c);
  }
  linhaNumero.append(caixas);
  if (!sessao.branco) tela.append(linhaNumero);

  const info = el("div", "info");
  const partido = voto?.partido ?? sessao.partidoDigitado;
  if (voto?.candidato) info.append(el("p", "", `Nome: ${voto.candidato.nome}`));
  if (partido && !sessao.branco) info.append(el("p", "", `Partido: ${partido.sigla} - ${partido.nome}`));
  if (voto?.candidato?.vice) info.append(el("p", "", `Vice-prefeito: ${voto.candidato.vice}`));
  tela.append(info);

  if (voto?.mensagem) tela.append(el("p", `mensagem ${voto.tipo.toLowerCase()}`, voto.mensagem));

  if (voto) {
    const rodape = el("div", "instrucoes");
    rodape.append(el("p", "", "Aperte a tecla:"));
    rodape.append(el("p", "", "CONFIRMA para CONFIRMAR este voto"));
    rodape.append(el("p", "", "CORRIGE para REINICIAR este voto"));
    tela.append(rodape);
  }
}

async function finalizarEleitor() {
  bloqueada = true;
  desenhar();
  som.fim();
  const destino = await salvarVotos(sessao.registros);
  atualizarStatus(destino === "nuvem" ? "votos gravados na nuvem" : "sem internet: votos guardados neste navegador");
  setTimeout(() => {
    sessao = new SessaoVotacao(eleicao);
    bloqueada = false;
    desenhar();
  }, 3000);
}

function tecla(acao) {
  if (bloqueada || !sessao) return;
  let ok = true;
  if (/^[0-9]$/.test(acao)) ok = sessao.digitar(Number(acao));
  else if (acao === "BRANCO") ok = sessao.votarEmBranco();
  else if (acao === "CORRIGE") sessao.corrigir();
  else if (acao === "CONFIRMA") {
    const voto = sessao.confirmar();
    if (!voto) { som.erro(); return; }
    if (sessao.finalizada) { finalizarEleitor(); return; }
    som.confirma();
    desenhar();
    return;
  }
  if (ok) som.tecla(); else som.erro();
  desenhar();
}

document.querySelectorAll("[data-tecla]").forEach((b) => b.addEventListener("click", () => tecla(b.dataset.tecla)));
document.addEventListener("keydown", (e) => {
  if (/^[0-9]$/.test(e.key)) tecla(e.key);
  else if (e.key === "Enter") tecla("CONFIRMA");
  else if (e.key === "Backspace" || e.key === "Delete") tecla("CORRIGE");
  else if (e.key.toLowerCase() === "b") tecla("BRANCO");
  else return;
  e.preventDefault();
});
window.addEventListener("online", async () => {
  const enviados = await enviarReserva();
  atualizarStatus(enviados ? `${enviados} voto(s) da reserva enviados` : "");
});

try {
  eleicao = montarEleicao(await (await fetch("eleicao.json")).json());
  document.getElementById("titulo-eleicao").textContent = eleicao.titulo;
  sessao = new SessaoVotacao(eleicao);
  desenhar();
  const enviados = await enviarReserva();
  atualizarStatus(enviados ? `${enviados} voto(s) da reserva enviados` : "");
} catch (erro) {
  tela.replaceChildren(el("p", "mensagem nulo", "Não foi possível carregar a eleição."));
  console.error(erro);
}
