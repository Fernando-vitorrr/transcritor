// Conversão de taxa de amostragem em fluxo (sinc janelado, com filtro passa-baixa),
// para não precisar manter o áudio inteiro na memória.

const mdc = (a, b) => (b ? mdc(b, a % b) : a);

export class Reamostrador {
  constructor(taxaEntrada, taxaSaida) {
    this.identidade = taxaEntrada === taxaSaida;
    if (this.identidade) return;
    const g = mdc(taxaEntrada, taxaSaida);
    this.fases = taxaSaida / g;
    this.passo = taxaEntrada / g;
    const corte = Math.min(1, taxaSaida / taxaEntrada) * 0.94;
    this.meia = Math.ceil(16 / corte);
    this.tabela = this.#montarFiltros(corte);
    this.sobra = new Float32Array(this.meia); // zeros antes do início
    this.fase = 0; // posição fracionária, em 1/fases de amostra
    this.base = this.meia; // índice inteiro da próxima saída dentro de `sobra`
    this.entradas = 0;
    this.saidas = 0;
  }

  #montarFiltros(corte) {
    const { meia, fases } = this;
    const n = 2 * meia;
    const tabela = new Float32Array(fases * n);
    for (let f = 0; f < fases; f++) {
      let soma = 0;
      for (let i = 0; i < n; i++) {
        const x = i - meia + 1 - f / fases;
        const sinc = x === 0 ? 1 : Math.sin(Math.PI * corte * x) / (Math.PI * corte * x);
        const janela = 0.5 + 0.5 * Math.cos((Math.PI * x) / meia);
        soma += tabela[f * n + i] = Math.abs(x) >= meia ? 0 : sinc * janela;
      }
      for (let i = 0; i < n; i++) tabela[f * n + i] /= soma; // ganho 1
    }
    return tabela;
  }

  processar(entrada) {
    if (this.identidade) return entrada;
    this.entradas += entrada.length;
    return this.#calcular(entrada, Infinity);
  }

  /** Últimas amostras retidas pelo filtro. */
  finalizar() {
    if (this.identidade) return new Float32Array(0);
    const total = Math.round((this.entradas * this.fases) / this.passo);
    return this.#calcular(new Float32Array(this.meia + 1), total - this.saidas);
  }

  #calcular(entrada, limite) {
    const { meia, fases, passo, tabela } = this;
    const n = 2 * meia;
    const dados = new Float32Array(this.sobra.length + entrada.length);
    dados.set(this.sobra);
    dados.set(entrada, this.sobra.length);

    const saida = new Float32Array(Math.ceil((dados.length * fases) / passo) + 1);
    let { base, fase } = this;
    let k = 0;
    while (base + meia < dados.length && k < limite) {
      const ini = base - meia + 1;
      const t = fase * n;
      let v = 0;
      for (let i = 0; i < n; i++) v += dados[ini + i] * tabela[t + i];
      saida[k++] = v;
      fase += passo;
      base += Math.floor(fase / fases);
      fase %= fases;
    }
    const manter = Math.min(dados.length, Math.max(0, base - meia + 1));
    this.sobra = dados.slice(manter);
    this.base = base - manter;
    this.fase = fase;
    this.saidas += k;
    return saida.slice(0, k);
  }
}
