import { montarEleicao, apurar } from "./regras.js";
import { acompanharVotos } from "./banco.js";

// Senha só de conveniência para a oficina (a mesma padrão da urna Java). Não é segurança:
// os votos são anônimos e a leitura da apuração é liberada nas regras do Firestore.
const SENHA_MESARIO = "1234";

const area = document.getElementById("resultado");
const formSenha = document.getElementById("form-senha");
const atualizado = document.getElementById("atualizado");

const fmt = (n) => n.toLocaleString("pt-BR");
const pct = (n, total) => (total ? (100 * n / total).toLocaleString("pt-BR", { maximumFractionDigits: 1 }) + "%" : "—");

function tabela(cabecalho, linhas) {
  const t = document.createElement("table");
  const thead = t.createTHead().insertRow();
  cabecalho.forEach((h) => { const th = document.createElement("th"); th.textContent = h; thead.append(th); });
  const tbody = t.createTBody();
  linhas.forEach((l) => { const tr = tbody.insertRow(); l.forEach((c) => { tr.insertCell().textContent = c; }); });
  return t;
}

function desenhar(eleicao, votos) {
  area.replaceChildren();
  for (const r of apurar(eleicao, votos)) {
    const secao = document.createElement("section");
    secao.className = "bloco";
    const h = document.createElement("h2");
    h.textContent = r.cargo.nome;
    secao.append(h);
    const resumo = document.createElement("p");
    resumo.className = "resumo";
    resumo.textContent = `Total: ${fmt(r.total)} · Válidos: ${fmt(r.validos)} · Brancos: ${fmt(r.brancos)} · Nulos: ${fmt(r.nulos)}`
      + (r.cargo.proporcional ? ` · Legenda: ${fmt(r.legenda)}` : "");
    secao.append(resumo);
    secao.append(tabela(["Número", "Candidato", r.cargo.proporcional ? "Partido" : "Vice", "Votos", "% válidos"],
      r.candidatos.map((c) => [c.numero, c.nome,
        r.cargo.proporcional ? (eleicao.partidos.get(c.numero.slice(0, 2))?.sigla ?? "") : (c.vice ?? ""),
        fmt(c.votos), pct(c.votos, r.validos)])));
    if (r.cargo.proporcional) {
      const sub = document.createElement("h3");
      sub.textContent = "Votos por partido (nominais + legenda)";
      secao.append(sub);
      secao.append(tabela(["Número", "Partido", "Legenda", "Total do partido", "% válidos"],
        r.partidos.map((p) => [p.numero, `${p.sigla} - ${p.nome}`, fmt(p.legenda), fmt(p.votos), pct(p.votos, r.validos)])));
    }
    area.append(secao);
  }
  atualizado.textContent = `Atualizado em tempo real · ${new Date().toLocaleTimeString("pt-BR")}`;
}

formSenha.addEventListener("submit", async (e) => {
  e.preventDefault();
  if (document.getElementById("senha").value !== SENHA_MESARIO) {
    document.getElementById("erro-senha").textContent = "Senha incorreta.";
    return;
  }
  formSenha.hidden = true;
  area.textContent = "Carregando votos...";
  const eleicao = montarEleicao(await (await fetch("eleicao.json")).json());
  acompanharVotos((votos) => desenhar(eleicao, votos),
    (erro) => { area.textContent = "Não foi possível ler os votos no Firebase: " + erro.message; });
});
