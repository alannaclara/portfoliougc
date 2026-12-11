/* =========================================================
   ABA CUPONS
   Os seus códigos de desconto. O que você cadastra aqui aparece
   sozinho na página de links da bio, sem mexer em código.

   A página de links não lê esta tabela: ela lê a vista
   "cupons_publicos", que mostra só marca, código, link e descrição,
   e só dos cupons ligados e dentro da validade. Comissão e anotação
   ficam aqui dentro, e ninguém de fora enxerga.
   ========================================================= */
(function () {
  "use strict";
  const P = window.Painel;

  const PAGINA_DE_LINKS = "../links/";

  let secao = null;
  let cupons = [];

  P.abas.cupons = {
    async iniciar(s) {
      secao = s;
      s.innerHTML = `
        <div class="avisos"></div>
        <div class="numeros" id="cu-numeros" style="--colunas:3"></div>
        <div class="ferramentas">
          <p class="mudo pequeno" style="flex:1 1 260px;min-width:0">
            O que estiver ligado e dentro da validade aparece na sua página de links, na hora.
          </p>
          <div class="grupo-botoes empurra">
            <a class="botao" href="${PAGINA_DE_LINKS}" target="_blank" rel="noopener">${P.icone("link", "ico-p")}Ver a página</a>
            <button class="botao botao-principal" type="button" id="cu-novo">${P.icone("mais", "ico-p")}Novo cupom</button>
          </div>
        </div>
        <div class="cartao">
          <div class="tabela-rolagem">
            <table class="tabela">
              <thead><tr>
                <th class="num">Ordem</th><th>Marca</th><th>Código</th><th>Descrição</th>
                <th>Comissão</th><th>Validade</th><th>No ar</th>
              </tr></thead>
              <tbody id="cu-lista"><tr><td colspan="7" class="carregando">Carregando...</td></tr></tbody>
            </table>
          </div>
        </div>
        <p class="mudo pequeno" style="margin-top:8px">
          Clique numa linha para editar. A ordem manda: número menor aparece primeiro na página.
        </p>
        <div class="cartao" style="margin-top:20px">
          <div class="cartao-topo">
            <h2>Visitas e cliques na página de links</h2>
            <div class="filtros" id="cu-periodo" role="group" aria-label="Período das visitas e cliques">
              <button class="filtro" type="button" data-dias="7">7 dias</button>
              <button class="filtro" type="button" data-dias="30">30 dias</button>
              <button class="filtro" type="button" data-dias="0">Desde o começo</button>
            </div>
          </div>
          <div class="cartao-corpo" id="cu-metricas"><p class="carregando">Carregando...</p></div>
        </div>`;
      P.$("#cu-novo", s).addEventListener("click", () => abrir(null));
      P.$("#cu-lista", s).addEventListener("click", aoClicar);
      P.$("#cu-lista", s).addEventListener("change", ligarOuPausar);
      P.$("#cu-periodo", s).addEventListener("click", (e) => {
        const b = e.target.closest("[data-dias]");
        if (!b) return;
        periodo = Number(b.dataset.dias);
        desenharMetricas();
      });
      await carregar();
    },
    async aoMostrar() { await carregar(); }
  };

  async function carregar() {
    const avisos = P.$(".avisos", secao);
    P.limparAvisos(avisos);
    const [r, rv, rc] = await Promise.all([
      P.lerSeguro("cupons", (q) => q.order("ordem").order("marca")),
      P.lerSeguro("visitas", (q) => q.ilike("pagina", "%/links%").order("data", { ascending: true }).limit(20000)),
      P.lerSeguro("video_cliques", (q) => q.ilike("pagina", "%/links%").order("data", { ascending: false }).limit(20000))
    ]);
    if (r.erro) P.avisar(avisos, r.erro + " O arquivo é o cupons.sql.");
    cupons = r.dados;
    visitas = rv.dados.filter((v) => ehLinks(v.pagina));
    cliques = rc.dados.filter((c) => ehLinks(c.pagina) && String(c.video || "").startsWith("botao:"));
    erroMetricas = rv.erro || rc.erro || "";
    desenhar();
    desenharMetricas();
  }

  /* ---------- Visitas e cliques da página de links ----------
     A página de links grava cada visita na tabela visitas e cada clique na
     video_cliques, com o endereço dela (termina em /links/). Os cliques têm o
     código começando por "botao:": botao:whatsapp, botao:email, botao:instagram,
     botao:tiktok, botao:email-icone, e nos cupons botao:copiar e botao:loja,
     com o nome da marca. As suas visitas, logada no painel, não entram. */
  let visitas = [];
  let cliques = [];
  let erroMetricas = "";
  let periodo = 30; // dias; 0 = desde o começo

  const BOTOES = [
    { codigo: "botao:whatsapp", nome: "Receber meu portfólio no WhatsApp" },
    { codigo: "botao:email", nome: "Falar comigo por e-mail" },
    { codigo: "botao:instagram", nome: "Ícone do Instagram" },
    { codigo: "botao:tiktok", nome: "Ícone do TikTok" },
    { codigo: "botao:email-icone", nome: "Ícone do e-mail" }
  ];

  function ehLinks(pagina) { return /\/links(\/|\/index\.html)?$/i.test(String(pagina || "")); }

  function desenharMetricas() {
    const alvo = P.$("#cu-metricas", secao);
    if (!alvo) return;
    P.$$("#cu-periodo [data-dias]", secao).forEach((b) => b.setAttribute("aria-pressed", String(Number(b.dataset.dias) === periodo)));

    if (erroMetricas) {
      alvo.innerHTML = `<p class="vazio">Não consegui ler as visitas agora. ${P.esc(erroMetricas)}</p>`;
      return;
    }
    if (!visitas.length && !cliques.length) {
      alvo.innerHTML = `<p class="vazio">Aqui vão aparecer quantas pessoas abriram a sua página de links e em qual botão cada uma clicou: o WhatsApp, o e-mail, o Instagram, o TikTok e os cupons. A contagem começou agora, então os números vão aparecendo conforme as visitas chegam. As suas próprias visitas, logada no painel, não entram.</p>`;
      return;
    }

    const desde = periodo ? Date.now() - periodo * 86400000 : 0;
    const noPeriodo = (d) => !desde || new Date(d).getTime() >= desde;
    const vis = visitas.filter((v) => noPeriodo(v.data));
    const cli = cliques.filter((c) => noPeriodo(c.data));
    const deHoje = visitas.filter((v) => P.isoData(new Date(v.data)) === P.hoje()).length;
    const conta = (codigo) => cli.filter((c) => c.video === codigo).length;
    const whatsapp = conta("botao:whatsapp");
    const copiados = conta("botao:copiar");
    const origem = maisComum(vis.map((v) => v.origem || "Direto"));
    const dasVisitas = (n) => (vis.length ? `${Math.round(P.divide(n, vis.length) * 100)}% das visitas` : "");
    const celula = (rotulo, valor, sub) => `<div class="numero"><p class="numero-rotulo">${rotulo}</p><p class="numero-valor">${P.esc(valor)}</p>${sub ? `<p class="numero-sub">${P.esc(sub)}</p>` : ""}</div>`;

    // Os botões fixos aparecem sempre, mesmo com zero, para você ver qual ninguém usa
    const botoes = BOTOES.map((b) => ({ nome: b.nome, qtd: conta(b.codigo) }));

    // Os cupons: um por marca, com quantas vezes copiaram e quantas foram à loja
    const porMarca = {};
    cupons.forEach((c) => { if (c.marca) porMarca[c.marca] = { nome: c.marca, copiou: 0, loja: 0 }; });
    cli.forEach((c) => {
      if (c.video !== "botao:copiar" && c.video !== "botao:loja") return;
      const nome = c.titulo || "Cupom sem nome";
      if (!porMarca[nome]) porMarca[nome] = { nome, copiou: 0, loja: 0 };
      porMarca[nome][c.video === "botao:copiar" ? "copiou" : "loja"]++;
    });
    const marcas = Object.values(porMarca).sort((a, b) => (b.copiou + b.loja) - (a.copiou + a.loja));

    alvo.innerHTML = `
      <div class="numeros" style="--colunas:5;margin-bottom:16px">
        ${celula("Visitas", P.inteiro(vis.length))}
        ${celula("Visitas hoje", P.inteiro(deHoje))}
        ${celula("Pediram o portfólio", P.inteiro(whatsapp), dasVisitas(whatsapp))}
        ${celula("Cupons copiados", P.inteiro(copiados), dasVisitas(copiados))}
        ${celula("De onde mais vêm", origem ? origem[0] : "-", origem ? P.plural(origem[1], "visita", "visitas") : "")}
      </div>
      <p class="numero-rotulo" style="margin-bottom:8px">Visitas dos últimos 14 dias</p>
      ${htmlBarras(contarDias(visitas))}
      <div class="duas-colunas" style="grid-template-columns:repeat(2,minmax(0,1fr));margin:20px 0 0">
        <div>
          <p class="numero-rotulo" style="margin-bottom:8px">Cliques em cada botão</p>
          ${htmlLista(botoes.map((b) => ({ nome: b.nome, qtd: b.qtd, texto: P.plural(b.qtd, "clique", "cliques") })))}
        </div>
        <div>
          <p class="numero-rotulo" style="margin-bottom:8px">Cliques nos cupons</p>
          ${marcas.length
            ? htmlLista(marcas.map((m) => ({ nome: m.nome, qtd: m.copiou + m.loja, texto: `${P.plural(m.copiou, "cópia", "cópias")} · ${m.loja} na loja` })))
            : `<p class="vazio">Nenhum cupom cadastrado.</p>`}
        </div>
      </div>
      <p class="mudo pequeno" style="margin-top:12px">"Na loja" é quem clicou em Ir à loja. As suas próprias visitas, logada no painel neste navegador, não entram na conta.</p>`;
  }

  function maisComum(lista) {
    const conta = {};
    lista.forEach((x) => { if (x) conta[x] = (conta[x] || 0) + 1; });
    const ordenado = Object.entries(conta).sort((a, b) => b[1] - a[1]);
    return ordenado.length ? ordenado[0] : null;
  }

  // Lista com a barrinha de comparação, igual à dos vídeos mais assistidos
  function htmlLista(itens) {
    const maior = Math.max(1, ...itens.map((x) => x.qtd));
    return `<div class="origens">${itens.map((x) => `
      <div class="origem-linha">
        <span>${P.esc(x.nome)}</span>
        <span class="mudo">${P.esc(x.texto)}</span>
        <span class="origem-trilho"><span style="width:${Math.round(P.divide(x.qtd, maior) * 100)}%"></span></span>
      </div>`).join("")}</div>`;
  }

  // Conta as visitas de cada um dos últimos 14 dias
  function contarDias(lista) {
    const dias = [];
    for (let i = 13; i >= 0; i--) {
      const d = new Date();
      d.setHours(0, 0, 0, 0);
      d.setDate(d.getDate() - i);
      dias.push({ iso: P.isoData(d), data: d, total: 0 });
    }
    const porDia = {};
    lista.forEach((v) => { const iso = P.isoData(new Date(v.data)); porDia[iso] = (porDia[iso] || 0) + 1; });
    dias.forEach((d) => { d.total = porDia[d.iso] || 0; });
    return dias;
  }

  function htmlBarras(dias) {
    const maior = Math.max(...dias.map((d) => d.total));
    const hoje = P.hoje();
    return `<div class="grafico" role="img" aria-label="Visitas da página de links por dia nos últimos 14 dias">${dias.map((d) => {
      const altura = maior > 0 ? Math.max(2, Math.round((d.total / maior) * 100)) : 2;
      const rotulo = d.data.toLocaleDateString("pt-BR", { day: "2-digit", month: "2-digit" });
      return `<div class="barra-col${d.iso === hoje ? " hoje" : ""}" title="${rotulo}: ${P.plural(d.total, "visita", "visitas")}">
        <span class="barra-valor">${d.total || ""}</span>
        <span class="barra" style="height:${altura}%"></span>
        <span class="barra-dia">${rotulo}</span>
      </div>`;
    }).join("")}</div>`;
  }

  /* ---------- Quanto falta para vencer ----------
     Devolve null quando não tem validade, negativo quando já venceu. */
  const diasParaVencer = (c) => (c.validade ? P.diasAte(c.validade) : null);

  function situacao(c) {
    const dias = diasParaVencer(c);
    if (!c.ativo) return { texto: "Pausado", cor: "cinza" };
    if (dias !== null && dias < 0) return { texto: "Venceu", cor: "vermelho" };
    if (dias !== null && dias <= 7) return { texto: P.plural(dias, "dia", "dias"), cor: "amarelo" };
    return { texto: "No ar", cor: "verde" };
  }

  function desenhar() {
    const noAr = cupons.filter((c) => c.ativo && (diasParaVencer(c) === null || diasParaVencer(c) >= 0));
    const vencendo = cupons.filter((c) => c.ativo && diasParaVencer(c) !== null && diasParaVencer(c) >= 0 && diasParaVencer(c) <= 30);
    const venceram = cupons.filter((c) => c.ativo && diasParaVencer(c) !== null && diasParaVencer(c) < 0);

    P.$("#cu-numeros", secao).innerHTML = `
      ${numero("Na página agora", P.inteiro(noAr.length), P.plural(cupons.length, "cupom cadastrado", "cupons cadastrados"))}
      ${numero("Vencendo em 30 dias", P.inteiro(vencendo.length), vencendo.length ? vencendo.map((c) => c.marca).join(", ") : "nenhum por enquanto")}
      ${numero("Já venceram", P.inteiro(venceram.length), venceram.length ? "ainda estão ligados, vale revisar" : "nada vencido")}`;

    const lista = P.$("#cu-lista", secao);
    if (!cupons.length) {
      lista.innerHTML = `<tr><td colspan="7" class="vazio">
        <b>Nenhum cupom ainda.</b><br>Clique em "Novo cupom" para cadastrar o primeiro.</td></tr>`;
      return;
    }

    lista.innerHTML = cupons.map((c) => {
      const s = situacao(c);
      const venceu = c.ativo && diasParaVencer(c) !== null && diasParaVencer(c) < 0;
      return `<tr class="clicavel${venceu ? " escondido" : ""}" data-id="${P.esc(c.id)}" tabindex="0">
        <td class="num">${P.inteiro(c.ordem)}</td>
        <td><b>${P.esc(c.marca) || "<span class='mudo'>sem marca</span>"}</b></td>
        <td class="curta"><span class="pilula p-ciano">${P.esc(c.codigo)}</span></td>
        <td class="corta">${P.esc(c.descricao) || `<span class="mudo">-</span>`}</td>
        <td class="curta">${P.esc(c.comissao) || `<span class="mudo">-</span>`}</td>
        <td class="curta">${c.validade ? P.dataBR(c.validade) : `<span class="mudo">sem prazo</span>`} ${P.pilula(s.texto, s.cor)}</td>
        <td class="acoes"><label class="au-ligar" data-parar>
          <input type="checkbox" data-ligar="${P.esc(c.id)}"${c.ativo ? " checked" : ""}>
          <span class="sr">Ligar ou pausar ${P.esc(c.marca)}</span></label></td>
      </tr>`;
    }).join("");
  }

  function numero(rotulo, valor, sub) {
    return `<div class="numero"><div class="numero-rotulo">${P.esc(rotulo)}</div>
      <div class="numero-valor">${P.esc(valor)}</div>
      <div class="numero-sub">${P.esc(sub)}</div></div>`;
  }

  function aoClicar(e) {
    if (e.target.closest("[data-parar]")) return;
    const linha = e.target.closest("tr[data-id]");
    if (linha) abrir(cupons.find((c) => String(c.id) === linha.dataset.id));
  }

  async function ligarOuPausar(e) {
    const chave = e.target.closest("[data-ligar]");
    if (!chave) return;
    chave.disabled = true;
    const erro = await P.gravar("cupons", "atualizar", { ativo: chave.checked }, chave.dataset.ligar);
    chave.disabled = false;
    if (erro) { chave.checked = !chave.checked; return P.toast(erro, "erro"); }
    P.toast(chave.checked ? "Cupom no ar." : "Cupom fora da página.");
    await carregar();
  }

  function abrir(c) {
    const novo = !c;
    const proximaOrdem = cupons.length ? Math.max(...cupons.map((x) => P.num(x.ordem))) + 1 : 1;
    P.formulario({
      titulo: novo ? "Novo cupom" : `Cupom da ${c.marca || "marca"}`,
      valores: c || { ativo: true, ordem: proximaOrdem },
      campos: [
        { nome: "marca", rotulo: "Marca ou loja", tipo: "texto", obrigatorio: true, ajuda: "É este nome que aparece na página" },
        { nome: "codigo", rotulo: "Código do cupom", tipo: "texto", obrigatorio: true },
        { nome: "link", rotulo: "Link da loja", tipo: "url", largo: true, ajuda: "Para onde o botão Ir à loja leva" },
        { nome: "descricao", rotulo: "Desconto", tipo: "texto", ajuda: "Ex.: 30% OFF. Aparece na página, ao lado da marca" },
        { nome: "comissao", rotulo: "Sua comissão", tipo: "texto", ajuda: "Só você vê. Ex.: 10% por venda" },
        { nome: "validade", rotulo: "Vence em", tipo: "data", ajuda: "Deixe vazio se não tem prazo. Vencido some da página sozinho" },
        { nome: "ordem", rotulo: "Ordem na página", tipo: "numero" },
        { nome: "ativo", rotulo: "Mostrar na página de links", tipo: "marcar" },
        { nome: "obs", rotulo: "Anotações", tipo: "texto-longo", largo: true, ajuda: "Só você vê. Contato da marca, regras da parceria, o que for" }
      ],
      aoSalvar: async (v) => {
        const valores = {
          marca: v.marca, codigo: v.codigo, link: v.link, descricao: v.descricao,
          comissao: v.comissao, obs: v.obs, ordem: v.ordem,
          validade: v.validade || null, ativo: v.ativo
        };
        const erro = novo
          ? await P.gravar("cupons", "inserir", valores)
          : await P.gravar("cupons", "atualizar", valores, c.id);
        if (erro) return erro;
        P.toast(novo ? "Cupom criado." : "Cupom salvo.");
        await carregar();
        return null;
      },
      aoApagar: novo ? null : async () => {
        const erro = await P.gravar("cupons", "apagar", null, c.id);
        if (erro) return erro;
        P.toast("Cupom apagado.");
        await carregar();
        return null;
      }
    });
  }
})();
