// Regras da urna, iguais às da versão Java (servico/SessaoVotacao.java).
// Não depende da página: recebe a eleição e devolve o voto em preparação.

export function montarEleicao(json) {
  const cargos = json.cargos.map((c) => {
    const proporcional = c.sistema.toUpperCase() === "PROPORCIONAL";
    return { nome: c.nome, proporcional, digitos: proporcional ? (c.digitos ?? 5) : 2 };
  });
  const partidos = new Map(json.partidos.map((p) => [String(p.numero), p]));
  const candidatos = new Map(json.candidatos.map((c) => [`${c.cargo}|${c.numero}`, c]));
  return { titulo: json.titulo, cargos, partidos, candidatos };
}

export class SessaoVotacao {
  constructor(eleicao) {
    this.eleicao = eleicao;
    this.indiceCargo = 0;
    this.digitos = "";
    this.branco = false;
    this.registros = []; // {cargo, tipo, numero}: o que vai para o Firestore
  }

  get finalizada() {
    return this.indiceCargo >= this.eleicao.cargos.length;
  }

  get cargoAtual() {
    return this.finalizada ? null : this.eleicao.cargos[this.indiceCargo];
  }

  digitar(d) {
    const cargo = this.cargoAtual;
    if (!cargo || this.branco || this.digitos.length >= cargo.digitos) return false;
    this.digitos += String(d);
    return true;
  }

  corrigir() {
    this.digitos = "";
    this.branco = false;
  }

  votarEmBranco() {
    if (this.finalizada || this.digitos.length > 0) return false;
    this.branco = true;
    return true;
  }

  get partidoDigitado() {
    return this.digitos.length < 2 ? null : this.eleicao.partidos.get(this.digitos.slice(0, 2)) ?? null;
  }

  /** O voto que seria registrado se o eleitor apertasse CONFIRMA agora (ou null). */
  get votoEmPreparacao() {
    const cargo = this.cargoAtual;
    if (!cargo) return null;
    if (this.branco) return { tipo: "BRANCO", numero: "", mensagem: "VOTO EM BRANCO" };
    const numero = this.digitos;
    const partido = this.partidoDigitado;
    if (numero.length === cargo.digitos) {
      const candidato = this.eleicao.candidatos.get(`${cargo.nome}|${numero}`);
      if (candidato) return { tipo: "NOMINAL", numero, candidato, partido, mensagem: "" };
      if (cargo.proporcional && partido) {
        return { tipo: "LEGENDA", numero: String(partido.numero), partido,
                 mensagem: "CANDIDATO INEXISTENTE - VOTO DE LEGENDA" };
      }
      // O número digitado não é guardado: não identifica nada e só tornaria o voto rastreável.
      return { tipo: "NULO", numero: "", mensagem: "NÚMERO ERRADO - VOTO NULO" };
    }
    // No proporcional, digitar só o número do partido e confirmar é voto de legenda.
    if (numero.length === 2 && cargo.proporcional && partido) {
      return { tipo: "LEGENDA", numero: String(partido.numero), partido, mensagem: "VOTO DE LEGENDA" };
    }
    return null;
  }

  /** Tecla CONFIRMA: registra o voto do cargo atual e avança. Devolve o voto ou null. */
  confirmar() {
    const voto = this.votoEmPreparacao;
    if (!voto) return null;
    this.registros.push({ cargo: this.cargoAtual.nome, tipo: voto.tipo, numero: voto.numero });
    this.indiceCargo += 1;
    this.corrigir();
    return voto;
  }
}

/** Soma os votos por cargo, como servico/Apuracao.java. */
export function apurar(eleicao, votos) {
  return eleicao.cargos.map((cargo) => {
    const doCargo = votos.filter((v) => v.cargo === cargo.nome);
    const contar = (tipo) => doCargo.filter((v) => v.tipo === tipo).length;
    const porCandidato = new Map();
    const porPartido = new Map();
    for (const v of doCargo) {
      if (v.tipo === "NOMINAL") porCandidato.set(v.numero, (porCandidato.get(v.numero) ?? 0) + 1);
      if (cargo.proporcional && (v.tipo === "NOMINAL" || v.tipo === "LEGENDA")) {
        const p = v.numero.slice(0, 2);
        porPartido.set(p, (porPartido.get(p) ?? 0) + 1);
      }
    }
    const candidatos = [...eleicao.candidatos.values()]
      .filter((c) => c.cargo === cargo.nome)
      .map((c) => ({ ...c, votos: porCandidato.get(c.numero) ?? 0 }))
      .sort((a, b) => b.votos - a.votos || a.numero.localeCompare(b.numero));
    const partidos = [...eleicao.partidos.values()]
      .map((p) => ({ ...p, votos: porPartido.get(String(p.numero)) ?? 0,
                     legenda: doCargo.filter((v) => v.tipo === "LEGENDA" && v.numero === String(p.numero)).length }))
      .sort((a, b) => b.votos - a.votos || a.numero - b.numero);
    const nominais = contar("NOMINAL");
    const legenda = contar("LEGENDA");
    return { cargo, total: doCargo.length, nominais, legenda, validos: nominais + legenda,
             brancos: contar("BRANCO"), nulos: contar("NULO"), candidatos, partidos };
  });
}
