/* =========================================================
   ABA ROTEIRO (formato da Aula 7 da Lara)
   Cada link é um pacote com vários roteiros. Você monta aqui:
   ganchos para a marca escolher, as partes do roteiro (fala,
   cena, ângulo, texto na tela), referências e o que pode e não
   pode falar. A marca abre aprovacao.html, escolhe o gancho com
   um toque, comenta em qualquer trecho e aprova no fim de cada
   roteiro. Tudo o que ela faz aparece aqui do lado e chega no
   seu e-mail.
   ========================================================= */
(function () {
  "use strict";
  const P = window.Painel;

  const TABELA = "aprovacoes";
  const RESPOSTAS = "aprovacao_respostas";
  const STATUS = [["Rascunho", "cinza"], ["Enviado", "ciano"], ["Ajustes", "pessego"], ["Aprovado", "verde"], ["Gravado", "lilas"], ["Postado", "escuro"]];
  const corStatus = (s) => (STATUS.find((x) => x[0] === s) || [s, "cinza"])[1];
  const ETAPAS = ["Identificação", "Solução", "Prova", "Fechamento"];
  const FORMATOS = ["Vídeo UGC", "Reels", "TikTok", "Anúncio", "Stories", "Collab", "Carrossel"];
  const ONDE = ["Perfil da marca", "Anúncio (tráfego pago)", "Collab no meu perfil", "TikTok da marca", "Site da marca"];
  const LINGUAS = [["pt", "Português"], ["en", "Inglês"], ["es", "Espanhol"]];
  const INSTRUCAO = {
    pt: "Escolha uma opção pra cada vídeo. Toque em qualquer texto pra sugerir uma mudança ou comentar. Quando estiver tudo certo, aprove no fim de cada roteiro.",
    en: "Pick one option for each video. Tap any text to suggest a change or leave a comment. When everything looks good, approve at the end of each script.",
    es: "Elige una opción para cada video. Toca cualquier texto para sugerir un cambio o comentar. Cuando todo esté bien, aprueba al final de cada guion."
  };
  // O que dá para gravar no banco. Token, contadores e datas ficam de fora.
  const CAMPOS = ["marca", "produto", "titulo", "status", "campanha_id", "logo_url", "cor", "cor_ativa", "textos", "referencias",
    "roteiros", "ritmo", "gancho_extra", "gancho_preco", "notas"];

  let secao = null;
  let pacotes = [];
  let respostas = [];
  let campanhas = [];
  let marcasBase = [];
  let busca = "";
  let filtro = "todos";
  let atual = null;          // o pacote aberto no editor (cópia)
  let sujo = false;
  let lingua = "pt";         // em que língua você está escrevendo os textos que mudam de língua
  const abertos = new Set(); // roteiros abertos no editor

  /* ---------- Ajudantes ---------- */
  const erroDaTabela = (e) => P.explicarErro(e, TABELA).replace(/banco\.sql/g, "aprovacao.sql");
  const novoId = () => "r" + [...crypto.getRandomValues(new Uint8Array(5))].map((b) => b.toString(16).padStart(2, "0")).join("");
  const endereco = (o) => location.origin + location.pathname.replace(/admin\/?(index\.html)?$/, "") + "aprovacao.html?t=" + o.token;
  const paginaDaMarca = (o) => "../aprovacao.html?t=" + encodeURIComponent(o.token);
  const lista = (v) => (Array.isArray(v) ? v : []);
  const traduzivel = (v) => (v && typeof v === "object" ? { pt: v.pt || "", en: v.en || "", es: v.es || "" } : { pt: String(v || ""), en: "", es: "" });
  const palavras = (t) => String(t || "").trim().split(/\s+/).filter(Boolean).length;
  const segundos = (t, ritmo) => (palavras(t) ? Math.max(1, Math.round(palavras(t) / (P.num(ritmo) || 2.75))) : 0);

  function quandoFoi(iso) {
    const d = iso ? new Date(iso) : null;
    if (!d || isNaN(d)) return "";
    const seg = Math.round((Date.now() - d.getTime()) / 1000);
    if (seg < 3600) return seg < 120 ? "agora mesmo" : `há ${Math.round(seg / 60)} min`;
    if (seg < 86400) return `há ${P.plural(Math.round(seg / 3600), "hora", "horas")}`;
    const dias = Math.round(seg / 86400);
    if (dias === 1) return "ontem";
    return dias < 30 ? `há ${dias} dias` : d.toLocaleDateString("pt-BR");
  }
  const dataHora = (iso) => new Date(iso).toLocaleString("pt-BR", { day: "2-digit", month: "2-digit", hour: "2-digit", minute: "2-digit" });

  const roteiroVazio = () => ({
    id: novoId(), titulo: "", formato: "Vídeo UGC", duracao: "", onde: "",
    observacao: traduzivel(""), observacoes: traduzivel(""),
    ganchos: [{ fala: "", tela: "" }, { fala: "", tela: "" }],
    partes: ETAPAS.map((etapa) => ({ etapa, fala: "", cena: "", angulo: "", tela: "", obrigatoria: false }))
  });

  // Tudo que vem do banco passa por aqui, para o editor nunca quebrar com campo faltando
  function arrumar(o) {
    const x = { marca: "", produto: "", titulo: "", status: "Rascunho", campanha_id: null, logo_url: "", cor: "#a7ebf2", cor_ativa: false,
      ritmo: 2.75, gancho_extra: true, gancho_preco: 50, notas: "", ...o };
    const tx = x.textos && typeof x.textos === "object" ? x.textos : {};
    x.textos = { instrucao: traduzivel(tx.instrucao), pode: traduzivel(tx.pode), nao_pode: traduzivel(tx.nao_pode) };
    x.referencias = lista(o.referencias).map((r) => ({ tipo: "link", url: "", caminho: "", ...r, titulo: traduzivel(r.titulo) }));
    x.roteiros = lista(o.roteiros).map((r) => ({
      ...roteiroVazio(), ...r, id: r.id || novoId(),
      observacao: traduzivel(r.observacao), observacoes: traduzivel(r.observacoes),
      ganchos: lista(r.ganchos).map((g) => ({ fala: "", tela: "", ...g })),
      partes: lista(r.partes).map((p) => ({ etapa: "", fala: "", cena: "", angulo: "", tela: "", obrigatoria: false, ...p }))
    }));
    return x;
  }

  /* ---------- O que a marca fez, a partir das respostas ---------- */
  const respostasDe = (pid) => respostas.filter((r) => r.aprovacao_id === pid);
  const aprovadoDe = (pid, rid) => respostasDe(pid).find((r) => r.roteiro_id === rid && r.tipo === "aprovou") || null;
  const ganchoDe = (pid, rid) => respostasDe(pid).filter((r) => r.roteiro_id === rid && r.tipo === "gancho").sort((a, b) => (a.criado_em > b.criado_em ? 1 : -1)).pop() || null;
  const naoLidas = (pid) => respostasDe(pid).filter((r) => !r.lido && r.tipo !== "resposta" && r.tipo !== "abriu").length;

  function atualizarSino() {
    const item = document.querySelector('.menu-item[data-aba="roteiro"]');
    if (!item) return;
    const total = pacotes.reduce((s, p) => s + naoLidas(p.id), 0);
    let selo = item.querySelector(".menu-aviso");
    if (!total) { if (selo) selo.remove(); return; }
    if (!selo) { selo = document.createElement("span"); selo.className = "menu-aviso"; item.appendChild(selo); }
    selo.textContent = total > 9 ? "9+" : String(total);
    selo.title = `${P.plural(total, "novidade", "novidades")} nos links de roteiro`;
  }

  /* =========================================================
     INÍCIO
     ========================================================= */
  P.abas.roteiro = {
    async iniciar(s) {
      secao = s;
      s.innerHTML = `<div class="avisos"></div><div id="ap-conteudo"><p class="carregando">Carregando...</p></div>`;
      s.addEventListener("click", aoClicar);
      s.addEventListener("input", aoDigitar);
      s.addEventListener("change", aoMudar);
      s.addEventListener("toggle", (e) => {
        const d = e.target.closest && e.target.closest("details[data-rot]");
        if (!d || !atual) return;
        const id = atual.roteiros[Number(d.dataset.rot)]?.id;
        if (id) { if (d.open) abertos.add(id); else abertos.delete(id); }
      }, true);
      window.addEventListener("beforeunload", (e) => { if (sujo) { e.preventDefault(); e.returnValue = ""; } });
      await carregar();
    },
    async aoMostrar() { if (!atual) await carregar(); }
  };

  async function carregar() {
    const avisos = P.$(".avisos", secao);
    P.limparAvisos(avisos);
    const [rp, rr, rc, rm] = await Promise.all([
      P.lerSeguro(TABELA, (q) => q.order("atualizado_em", { ascending: false })),
      P.lerSeguro(RESPOSTAS, (q) => q.order("criado_em", { ascending: true }).limit(5000)),
      P.ler("campanhas"),
      P.ler("marcas")
    ]);
    if (rp.erro) P.avisar(avisos, rp.erro.replace(/banco\.sql/g, "aprovacao.sql"));
    pacotes = rp.dados.map(arrumar);
    respostas = rr.erro ? [] : rr.dados;
    campanhas = rc.dados;
    marcasBase = rm.dados.filter((m) => m.nome && !m.exemplo);
    atualizarSino();
    desenharLista();
  }

  /* =========================================================
     LISTA DOS PACOTES
     ========================================================= */
  function desenharLista() {
    atual = null;
    sujo = false;
    const alvo = P.$("#ap-conteudo", secao);
    const termo = busca.toLowerCase();
    const conta = (s) => pacotes.filter((p) => p.status === s).length;
    const visiveis = pacotes.filter((p) => (filtro === "todos" || p.status === filtro) &&
      (!termo || [p.marca, p.produto, p.titulo].some((c) => String(c || "").toLowerCase().includes(termo))));
    const totalRot = pacotes.reduce((s, p) => s + p.roteiros.length, 0);
    const totalAprov = pacotes.reduce((s, p) => s + p.roteiros.filter((r) => aprovadoDe(p.id, r.id)).length, 0);
    const numero = (rotulo, valor, sub) => `<div class="numero"><p class="numero-rotulo">${rotulo}</p><p class="numero-valor">${P.esc(valor)}</p>${sub ? `<p class="numero-sub">${P.esc(sub)}</p>` : ""}</div>`;

    alvo.innerHTML = `
      <div class="numeros" style="--colunas:4">
        ${numero("Links de roteiro", P.inteiro(pacotes.length))}
        ${numero("Roteiros", P.inteiro(totalRot))}
        ${numero("Aprovados", P.inteiro(totalAprov), totalRot ? `${Math.round(P.divide(totalAprov, totalRot) * 100)}% do total` : "")}
        ${numero("Novidades", P.inteiro(pacotes.reduce((s, p) => s + naoLidas(p.id), 0)), "comentários, escolhas e aprovações")}
      </div>
      <div class="ferramentas">
        <label class="busca"><span class="sr">Buscar</span>${P.icone("busca", "ico-p")}<input type="search" id="ap-busca" placeholder="Buscar por marca ou produto" value="${P.esc(busca)}"></label>
        <div class="filtros" role="group" aria-label="Filtrar por situação">
          ${[["todos", "Todos"], ...STATUS.map(([s]) => [s, s])].map(([v, n]) =>
            `<button class="filtro" type="button" data-ap-filtro="${P.esc(v)}" aria-pressed="${filtro === v}">${P.esc(n)}<span class="qtd">${v === "todos" ? pacotes.length : conta(v)}</span></button>`).join("")}
        </div>
        <button class="botao botao-principal empurra" type="button" data-ap="novo">${P.icone("mais", "ico-p")}Novo link de roteiros</button>
      </div>
      ${!pacotes.length
        ? `<div class="cartao"><p class="vazio">Nenhum link de roteiros ainda. Clique em <b>Novo link de roteiros</b>, coloque um ou vários roteiros com as opções de gancho, as referências e o que pode e não pode falar, e mande o link para a marca.<br>Ela escolhe o gancho com um toque, comenta em qualquer trecho e aprova no fim de cada roteiro. Tudo aparece aqui e chega no seu e-mail.</p></div>`
        : !visiveis.length ? `<div class="cartao"><p class="vazio">Nenhum link com essa busca ou filtro.</p></div>`
        : `<div class="ap-grade">${visiveis.map(cartaoDaLista).join("")}</div>`}`;
  }

  function cartaoDaLista(p) {
    const aprov = p.roteiros.filter((r) => aprovadoDe(p.id, r.id)).length;
    const novas = naoLidas(p.id);
    return `<article class="ap-cartao" data-ap-abrir="${P.esc(p.id)}" tabindex="0" role="button" style="${p.cor_ativa ? `--cor-marca:${P.esc(p.cor)}` : ""}">
      <div class="ap-cartao-topo">
        ${p.logo_url ? `<img src="${P.esc(p.logo_url)}" alt="" class="ap-logo-mini">` : ""}
        <b>${P.esc(p.marca || "Sem marca")}</b>
        ${P.pilula(p.status, corStatus(p.status))}
      </div>
      <p class="mudo pequeno">${P.esc([p.produto, p.titulo].filter(Boolean).join(" · ") || "Sem produto")}</p>
      <div class="ap-barra" aria-label="${aprov} de ${p.roteiros.length} aprovados"><span style="width:${p.roteiros.length ? Math.round(aprov / p.roteiros.length * 100) : 0}%"></span></div>
      <div class="ap-cartao-pes">
        <span class="pequeno"><b>${aprov}</b> de ${P.plural(p.roteiros.length, "roteiro aprovado", "roteiros aprovados")}</span>
        ${novas ? `<span class="pilula p-pessego">${P.plural(novas, "novidade", "novidades")}</span>` : ""}
        <span class="mudo pequeno empurra">${p.visto_em ? `Visto ${P.esc(quandoFoi(p.visto_em))}` : "Ainda não visto"}${p.link_ligado ? "" : " · link desligado"}</span>
      </div>
      <div class="ap-cartao-acoes">
        <button class="botao botao-icone" type="button" data-ap="copiar-lista" data-id="${P.esc(p.id)}" title="Copiar o link" aria-label="Copiar o link de ${P.esc(p.marca)}">${P.icone("copiar")}</button>
        <a class="botao botao-icone" href="${P.esc(paginaDaMarca(p))}" target="_blank" rel="noopener" title="Ver como a marca vê" aria-label="Ver como a marca vê">${P.icone("olho")}</a>
        <button class="botao botao-icone" type="button" data-ap="duplicar-lista" data-id="${P.esc(p.id)}" title="Duplicar" aria-label="Duplicar ${P.esc(p.marca)}">${P.icone("mais")}</button>
        <button class="botao botao-icone" type="button" data-ap="apagar-lista" data-id="${P.esc(p.id)}" title="Apagar" aria-label="Apagar ${P.esc(p.marca)}">${P.icone("lixo")}</button>
      </div>
    </article>`;
  }

  /* =========================================================
     EDITOR
     ========================================================= */
  function novo() {
    const ultimo = pacotes[0];
    const base = { textos: { instrucao: ultimo ? ultimo.textos.instrucao : { ...INSTRUCAO } }, ritmo: ultimo ? ultimo.ritmo : 2.75,
      gancho_extra: ultimo ? ultimo.gancho_extra : true, gancho_preco: ultimo ? ultimo.gancho_preco : 50, roteiros: [roteiroVazio()] };
    abrirEditor(base);
  }

  async function abrirEditor(o) {
    atual = JSON.parse(JSON.stringify(arrumar(o)));
    sujo = false;
    lingua = "pt";
    abertos.clear();
    if (atual.roteiros[0]) abertos.add(atual.roteiros[0].id);
    desenharEditor();
    window.scrollTo(0, 0);
    // Abriu o pacote: o que a marca fez deixa de ser novidade
    if (atual.id && naoLidas(atual.id)) {
      try { await banco.from(RESPOSTAS).update({ lido: true }).eq("aprovacao_id", atual.id).eq("lido", false); } catch (e) { /* segue */ }
      respostasDe(atual.id).forEach((r) => { r.lido = true; });
      atualizarSino();
    }
  }

  const campo = (rotulo, entrada, opc) => `<div class="campo${opc && opc.largo ? " largo" : ""}"><label${opc && opc.para ? ` for="${opc.para}"` : ""}>${rotulo}</label>${entrada}${opc && opc.ajuda ? `<span class="campo-ajuda">${opc.ajuda}</span>` : ""}</div>`;
  // Campo que muda de língua: mostra o texto da língua escolhida, com o português de dica
  const textoLingua = (obj) => (lingua === "pt" ? obj.pt : obj[lingua]);
  const dicaLingua = (obj) => (lingua === "pt" ? "" : obj.pt);
  const marcaLingua = () => (lingua === "pt" ? "" : ` <span class="pilula p-ciano">${lingua.toUpperCase()}</span>`);

  function desenharEditor() {
    const o = atual;
    const alvo = P.$("#ap-conteudo", secao);
    alvo.innerHTML = `
      <div class="oc-barra">
        <button class="botao" type="button" data-ap="voltar">${P.icone("esq", "ico-p")}Todos os links</button>
        <div class="oc-barra-titulo">
          <b id="ap-nome">${P.esc(o.marca || "Novo link de roteiros")}</b>
          <span class="oc-sujo pequeno" id="ap-sujo"${sujo ? "" : " hidden"}>alterações não salvas</span>
        </div>
        <div class="grupo-botoes empurra">
          <div class="filtros" role="group" aria-label="Língua dos textos">
            ${LINGUAS.map(([v, n]) => `<button class="filtro" type="button" data-ap-lingua="${v}" aria-pressed="${lingua === v}" title="Escrever os textos em ${n.toLowerCase()}">${v.toUpperCase()}</button>`).join("")}
          </div>
          ${o.id ? `<button class="botao" type="button" data-ap="duplicar">${P.icone("mais", "ico-p")}Duplicar</button>` : ""}
          <button class="botao" type="button" data-ap="ver">${P.icone("olho", "ico-p")}Ver como a marca vê</button>
          <button class="botao botao-principal" type="button" data-ap="salvar">${P.icone("check", "ico-p")}Salvar</button>
        </div>
      </div>
      ${lingua !== "pt" ? `<div class="ap-aviso-lingua">${P.icone("alerta", "ico-p")}<span>Você está escrevendo a versão em <b>${lingua === "en" ? "inglês" : "espanhol"}</b>. Só mudam a instrução, as observações, as referências e o que pode e não pode falar (os campos com a etiqueta ${lingua.toUpperCase()}). As falas continuam em português. Campo vazio mostra o português.</span></div>` : ""}

      <div class="oc-editor">
        <div class="oc-form">
          <section class="cartao">
            <div class="cartao-topo"><h2>A marca</h2></div>
            <div class="cartao-corpo grade-campos">
              ${campo("Marca *", `<input id="ap-marca" data-c="marca" type="text" value="${P.esc(o.marca)}" list="ap-marcas" autocomplete="off" required>
                <datalist id="ap-marcas">${marcasBase.map((m) => `<option value="${P.esc(m.nome)}">`).join("")}</datalist>`, { para: "ap-marca" })}
              ${campo("Produto", `<input id="ap-produto" data-c="produto" type="text" value="${P.esc(o.produto)}">`, { para: "ap-produto" })}
              ${campo("Título da página", `<input id="ap-titulo" data-c="titulo" type="text" value="${P.esc(o.titulo)}" placeholder="Roteiros para aprovação">`,
                { para: "ap-titulo", ajuda: "Ex.: Conteúdos de dezembro, 2 roteiros extras. Vazio, aparece \"Roteiros para aprovação\"." })}
              ${campo("Situação", `<select id="ap-status" data-c="status">${STATUS.map(([s]) => `<option${s === o.status ? " selected" : ""}>${s}</option>`).join("")}</select>`, { para: "ap-status", ajuda: "Só você vê." })}
              ${campo("Trabalho vinculado", `<select id="ap-campanha" data-c="campanha_id"><option value="">Nenhum</option>${campanhas.map((c) =>
                `<option value="${P.esc(c.id)}"${c.id === o.campanha_id ? " selected" : ""}>${P.esc([c.campanha, c.cliente].filter(Boolean).join(" · "))}</option>`).join("")}</select>`, { para: "ap-campanha", ajuda: "Opcional. Liga com a aba Campanhas." })}
              <div class="campo largo">
                <span class="campo-rotulo">Logo da marca</span>
                <div class="ap-logo">
                  ${o.logo_url ? `<img src="${P.esc(o.logo_url)}" alt="Logo atual">` : `<span class="mudo pequeno">Sem logo: aparece o nome da marca.</span>`}
                  <label class="botao">${P.icone("subir", "ico-p")}Subir logo<input type="file" accept="image/*" data-ap-subir="logo" hidden></label>
                  ${o.logo_url ? `<button class="botao botao-icone" type="button" data-ap="tirar-logo" title="Tirar o logo" aria-label="Tirar o logo">${P.icone("lixo")}</button>` : ""}
                </div>
                <input type="hidden" data-c="logo_url" value="${P.esc(o.logo_url)}">
              </div>
              <div class="campo largo">
                <span class="campo-rotulo">Cor da marca</span>
                <div class="oc-cor">
                  <label class="au-ligar"><input type="checkbox" data-c="cor_ativa"${o.cor_ativa ? " checked" : ""}>Usar a cor da marca</label>
                  <input type="color" data-c="cor" value="${P.esc(/^#[0-9a-f]{6}$/i.test(o.cor) ? o.cor : "#a7ebf2")}" aria-label="Cor da marca">
                  <span class="campo-ajuda">Desligado, a página usa o azul do seu site.</span>
                </div>
              </div>
            </div>
          </section>

          <section class="cartao">
            <div class="cartao-topo"><h2>Instrução no topo${marcaLingua()}</h2></div>
            <div class="cartao-corpo grade-campos">
              ${campo("O que a marca lê primeiro", `<textarea id="ap-instrucao" data-t="instrucao" placeholder="${P.esc(dicaLingua(o.textos.instrucao) || INSTRUCAO[lingua])}">${P.esc(textoLingua(o.textos.instrucao))}</textarea>`, { para: "ap-instrucao", largo: true })}
            </div>
          </section>

          <section class="cartao">
            <div class="cartao-topo"><h2>Roteiros</h2>
              <button class="botao" type="button" data-ap="add-roteiro">${P.icone("mais", "ico-p")}Novo roteiro</button>
            </div>
            <div class="cartao-corpo">
              <div class="oc-lista" id="ap-roteiros">${htmlRoteiros()}</div>
              <p class="mudo pequeno" style="margin-top:10px">Cada roteiro vira um quadrado na página da marca. Dentro: a observação do briefing, os ganchos para ela escolher um, e as partes do roteiro com fala, cena, ângulo e texto na tela. O tempo de cada fala é calculado pelo seu ritmo (lá embaixo).</p>
            </div>
          </section>

          <section class="cartao">
            <div class="cartao-topo"><h2>Referências${marcaLingua()}</h2>
              <div class="grupo-botoes">
                <label class="botao">${P.icone("foto", "ico-p")}Subir imagem<input type="file" accept="image/*" multiple data-ap-subir="referencia" hidden></label>
                <button class="botao" type="button" data-ap="add-ref">${P.icone("mais", "ico-p")}Novo link</button>
              </div>
            </div>
            <div class="cartao-corpo">
              <div class="oc-lista" id="ap-refs">${htmlRefs()}</div>
              <p class="mudo pequeno" style="margin-top:10px">Vídeos de referência, fotos, moodboard, o perfil da marca. Aparecem para a marca ver antes de aprovar.</p>
            </div>
          </section>

          <section class="cartao">
            <div class="cartao-topo"><h2>O que pode e o que não pode falar${marcaLingua()}</h2></div>
            <div class="cartao-corpo grade-campos">
              ${campo("Pode e precisa falar", `<textarea id="ap-pode" data-t="pode" placeholder="${P.esc(dicaLingua(o.textos.pode) || "Um item por linha. Ex.: Falar que é vegano")}">${P.esc(textoLingua(o.textos.pode))}</textarea>`, { para: "ap-pode", ajuda: "Um item por linha. Vira um tique verde." })}
              ${campo("Não pode falar", `<textarea id="ap-nao" data-t="nao_pode" placeholder="${P.esc(dicaLingua(o.textos.nao_pode) || "Um item por linha. Ex.: Falar \"mais barato\"")}">${P.esc(textoLingua(o.textos.nao_pode))}</textarea>`, { para: "ap-nao", ajuda: "Um item por linha. Vira um X." })}
            </div>
          </section>

          <section class="cartao">
            <div class="cartao-topo"><h2>Gancho extra e tempo de fala</h2></div>
            <div class="cartao-corpo grade-campos">
              <label class="campo campo-marcar" for="ap-extra"><input id="ap-extra" type="checkbox" data-c="gancho_extra"${o.gancho_extra ? " checked" : ""}>Oferecer gancho extra para teste A/B</label>
              ${campo("Preço de cada gancho extra (R$)", `<input id="ap-preco" data-c="gancho_preco" type="number" min="0" step="1" inputmode="decimal" value="${P.num(o.gancho_preco)}">`,
                { para: "ap-preco", ajuda: "Depois de escolher o gancho, a marca pode pedir para testar outro também. Aparece aqui do lado quando ela pedir." })}
              ${campo("Seu ritmo de fala (palavras por segundo)", `<input id="ap-ritmo" data-c="ritmo" type="number" min="1" max="6" step="0.05" inputmode="decimal" value="${P.num(o.ritmo) || 2.75}">`,
                { para: "ap-ritmo", ajuda: "A média é 2,75. Para achar o seu: conte as palavras de um vídeo seu e divida pelos segundos que ele tem." })}
            </div>
          </section>

          <section class="cartao">
            <div class="cartao-topo"><h2>Só para você</h2></div>
            <div class="cartao-corpo grade-campos">
              ${campo("Anotações", `<textarea id="ap-notas" data-c="notas">${P.esc(o.notas)}</textarea>`, { para: "ap-notas", largo: true, ajuda: "Nunca aparece para a marca." })}
            </div>
          </section>
        </div>

        <aside class="oc-lado" id="ap-lado">${htmlLado()}</aside>
      </div>`;
  }

  function htmlRoteiros() {
    const rs = atual.roteiros;
    if (!rs.length) return `<p class="vazio">Nenhum roteiro. Clique em "Novo roteiro".</p>`;
    return rs.map((r, i) => {
      const aprov = atual.id ? aprovadoDe(atual.id, r.id) : null;
      const total = segundos(r.ganchos[0] && r.ganchos[0].fala, atual.ritmo) + r.partes.reduce((s, p) => s + segundos(p.fala, atual.ritmo), 0);
      const id = (k) => `ap-r${i}-${k}`;
      return `<details class="oc-item ap-roteiro${aprov ? " ap-aprovado" : ""}" data-rot="${i}"${abertos.has(r.id) ? " open" : ""}>
        <summary class="oc-item-topo">
          <span class="oc-num">${String(i + 1).padStart(2, "0")}</span>
          <b class="oc-item-nome" data-nome-rot>${P.esc(r.titulo || "Roteiro sem nome")}</b>
          ${aprov ? P.pilula("aprovado", "verde") : ""}
          <span class="mudo pequeno" data-total-rot>${total ? `≈ ${total} s` : ""}</span>
          <span class="grupo-botoes empurra">
            <button class="botao botao-icone" type="button" data-ap="sobe-roteiro" data-i="${i}" title="Subir" aria-label="Subir"${i === 0 ? " disabled" : ""}>${P.icone("subir")}</button>
            <button class="botao botao-icone" type="button" data-ap="desce-roteiro" data-i="${i}" title="Descer" aria-label="Descer"${i === rs.length - 1 ? " disabled" : ""}>${P.icone("baixar")}</button>
            <button class="botao botao-icone" type="button" data-ap="dup-roteiro" data-i="${i}" title="Duplicar" aria-label="Duplicar">${P.icone("copiar")}</button>
            <button class="botao botao-icone" type="button" data-ap="del-roteiro" data-i="${i}" title="Apagar" aria-label="Apagar">${P.icone("lixo")}</button>
          </span>
        </summary>
        ${aprov ? `<p class="ap-aprovado-aviso">${P.icone("check", "ico-p")}Aprovado por <b>${P.esc(aprov.nome || "a marca")}</b> em ${P.esc(dataHora(aprov.criado_em))}${aprov.gancho != null ? `, com o gancho ${aprov.gancho + 1}` : ""}. Se mudar alguma coisa, avise a marca.</p>` : ""}
        <div class="grade-campos">
          ${campo("Nome da ideia", `<input id="${id("titulo")}" data-rc="titulo" type="text" value="${P.esc(r.titulo)}" placeholder="Ex.: Personagem, O dólar subiu">`, { para: id("titulo") })}
          ${campo("Formato", `<input id="${id("formato")}" data-rc="formato" type="text" value="${P.esc(r.formato)}" list="ap-formatos">`, { para: id("formato") })}
          ${campo("Duração", `<input id="${id("duracao")}" data-rc="duracao" type="text" value="${P.esc(r.duracao)}" placeholder="Ex.: 30 a 45 s">`, { para: id("duracao") })}
          ${campo("Onde vai rodar", `<input id="${id("onde")}" data-rc="onde" type="text" value="${P.esc(r.onde)}" list="ap-onde">`, { para: id("onde") })}
          ${campo(`Observação do briefing${marcaLingua()}`, `<textarea id="${id("observacao")}" data-rt="observacao" placeholder="${P.esc(dicaLingua(r.observacao) || "O principal que a marca pediu. Ex.: Produto aparece antes dos 5 segundos.")}">${P.esc(textoLingua(r.observacao))}</textarea>`, { para: id("observacao"), largo: true })}
        </div>

        <div class="ap-sub">
          <div class="ap-sub-topo"><b>Ganchos para a marca escolher</b><button class="botao botao-pequeno" type="button" data-ap="add-gancho" data-r="${i}">${P.icone("mais", "ico-p")}Gancho</button></div>
          ${r.ganchos.map((g, j) => `<div class="ap-linha" data-g="${j}">
            <span class="ap-linha-n">${j + 1}</span>
            <div class="ap-linha-campos">
              <textarea data-gc="fala" rows="2" placeholder="O que eu falo. Ex.: Para de usar amaciante na sua roupa de treino." aria-label="Fala do gancho ${j + 1}">${P.esc(g.fala)}</textarea>
              <input data-gc="tela" type="text" value="${P.esc(g.tela)}" placeholder="Cena: o que aparece. Ex.: Chego do treino e separo a roupa." aria-label="Cena do gancho ${j + 1}">
            </div>
            <span class="ap-tempo" data-tempo>${segundos(g.fala, atual.ritmo) ? `≈ ${segundos(g.fala, atual.ritmo)} s` : ""}</span>
            <span class="ap-linha-acoes">
              <button class="botao botao-icone" type="button" data-ap="sobe-gancho" data-r="${i}" data-i="${j}" title="Subir" aria-label="Subir"${j === 0 ? " disabled" : ""}>${P.icone("subir")}</button>
              <button class="botao botao-icone" type="button" data-ap="del-gancho" data-r="${i}" data-i="${j}" title="Apagar" aria-label="Apagar">${P.icone("lixo")}</button>
            </span>
          </div>`).join("") || `<p class="mudo pequeno">Sem ganchos: a marca aprova direto.</p>`}
        </div>

        <div class="ap-sub">
          <div class="ap-sub-topo"><b>Roteiro, depois do gancho</b><button class="botao botao-pequeno" type="button" data-ap="add-parte" data-r="${i}">${P.icone("mais", "ico-p")}Parte</button></div>
          ${r.partes.map((p, k) => `<div class="ap-parte" data-p="${k}">
            <div class="ap-parte-topo">
              <input data-pc="etapa" type="text" value="${P.esc(p.etapa)}" list="ap-etapas" class="ap-etapa" aria-label="Nome da parte ${k + 1}" placeholder="Parte ${k + 1}">
              <label class="au-ligar"><input type="checkbox" data-pc="obrigatoria"${p.obrigatoria ? " checked" : ""}>Fala obrigatória da marca</label>
              <span class="ap-tempo" data-tempo>${segundos(p.fala, atual.ritmo) ? `≈ ${segundos(p.fala, atual.ritmo)} s` : ""}</span>
              <span class="ap-linha-acoes">
                <button class="botao botao-icone" type="button" data-ap="sobe-parte" data-r="${i}" data-i="${k}" title="Subir" aria-label="Subir"${k === 0 ? " disabled" : ""}>${P.icone("subir")}</button>
                <button class="botao botao-icone" type="button" data-ap="del-parte" data-r="${i}" data-i="${k}" title="Apagar" aria-label="Apagar">${P.icone("lixo")}</button>
              </span>
            </div>
            <textarea data-pc="fala" rows="2" placeholder="Fala" aria-label="Fala da parte ${k + 1}">${P.esc(p.fala)}</textarea>
            <div class="ap-direcoes">
              <input data-pc="cena" type="text" value="${P.esc(p.cena)}" placeholder="Cena" aria-label="Cena da parte ${k + 1}">
              <input data-pc="angulo" type="text" value="${P.esc(p.angulo)}" placeholder="Ângulo" aria-label="Ângulo da parte ${k + 1}">
              <input data-pc="tela" type="text" value="${P.esc(p.tela)}" placeholder="Texto na tela" aria-label="Texto na tela da parte ${k + 1}">
            </div>
          </div>`).join("")}
        </div>

        <div class="grade-campos">
          ${campo(`Observações${marcaLingua()}`, `<textarea id="${id("obs")}" data-rt="observacoes" placeholder="${P.esc(dicaLingua(r.observacoes) || "Ex.: Composição no lettering, não na fala.")}">${P.esc(textoLingua(r.observacoes))}</textarea>`, { para: id("obs"), largo: true })}
        </div>
      </details>`;
    }).join("") + `<datalist id="ap-formatos">${FORMATOS.map((f) => `<option value="${P.esc(f)}">`).join("")}</datalist>
      <datalist id="ap-onde">${ONDE.map((f) => `<option value="${P.esc(f)}">`).join("")}</datalist>
      <datalist id="ap-etapas">${ETAPAS.map((f) => `<option value="${P.esc(f)}">`).join("")}</datalist>`;
  }

  function htmlRefs() {
    const xs = atual.referencias;
    if (!xs.length) return `<p class="vazio">Nenhuma referência. Elas são opcionais.</p>`;
    return xs.map((x, i) => `<div class="ap-linha ap-ref" data-ref="${i}">
      ${x.tipo === "imagem" ? `<img src="${P.esc(x.url)}" alt="" class="ap-ref-img">` : `<span class="ap-linha-n">${P.icone("link", "ico-p")}</span>`}
      <div class="ap-linha-campos">
        ${x.tipo === "imagem" ? `<input type="hidden" data-fc="url" value="${P.esc(x.url)}">` : `<input data-fc="url" type="url" value="${P.esc(x.url)}" placeholder="https://..." aria-label="Endereço da referência ${i + 1}">`}
        <input data-ft="titulo" type="text" value="${P.esc(textoLingua(x.titulo))}" placeholder="${P.esc(dicaLingua(x.titulo) || (x.tipo === "imagem" ? "Legenda (opcional)" : "Nome do link. Ex.: Vídeo de referência da marca"))}" aria-label="Nome da referência ${i + 1}">
      </div>
      <input type="hidden" data-fc="tipo" value="${P.esc(x.tipo)}"><input type="hidden" data-fc="caminho" value="${P.esc(x.caminho || "")}">
      <span class="ap-linha-acoes">
        <button class="botao botao-icone" type="button" data-ap="sobe-ref" data-i="${i}" title="Subir" aria-label="Subir"${i === 0 ? " disabled" : ""}>${P.icone("subir")}</button>
        <button class="botao botao-icone" type="button" data-ap="del-ref" data-i="${i}" title="Apagar" aria-label="Apagar">${P.icone("lixo")}</button>
      </span>
    </div>`).join("");
  }

  /* ---------- O lado: link e o que a marca fez ---------- */
  function htmlLado() {
    const o = atual;
    if (!o.id) {
      return `<div class="rt-link-caixa"><b>O link para a marca</b>
        <p class="mudo pequeno">Salve para gerar o link. Depois é só copiar e mandar.</p>
        <button class="botao botao-principal" type="button" data-ap="salvar">${P.icone("check", "ico-p")}Salvar e gerar o link</button></div>`;
    }
    const rs = respostasDe(o.id).filter((r) => r.tipo !== "resposta");
    const aprovados = o.roteiros.filter((r) => aprovadoDe(o.id, r.id)).length;
    return `
      <div class="rt-link-caixa">
        <b>O link para a marca</b>
        <p class="rt-link-texto">${P.esc(endereco(o))}</p>
        <div class="grupo-botoes">
          <button class="botao botao-principal" type="button" data-ap="copiar">${P.icone("copiar", "ico-p")}Copiar o link</button>
          <button class="botao" type="button" data-ap="ligar">${P.icone(o.link_ligado ? "olho-fechado" : "olho", "ico-p")}${o.link_ligado ? "Desligar" : "Ligar"}</button>
          <button class="botao botao-perigo" type="button" data-ap="token" title="O link antigo para de funcionar">${P.icone("recarregar", "ico-p")}Link novo</button>
        </div>
        <p class="mudo pequeno">${o.link_ligado ? "A página mostra a última versão salva, no mesmo link." : "Link desligado: ninguém consegue abrir agora."}</p>
      </div>
      <div class="cartao">
        <div class="cartao-topo"><h2>O que a marca fez</h2><span class="mudo pequeno">${aprovados} de ${o.roteiros.length} aprovados</span></div>
        <div class="cartao-corpo">
          <div class="oc-dado"><span>Abriu o link</span><b>${o.visualizacoes ? P.plural(o.visualizacoes, "vez", "vezes") : "ainda não"}</b></div>
          ${o.visto_em ? `<div class="oc-dado"><span>Última vez</span><b>${P.esc(quandoFoi(o.visto_em))}</b></div>` : ""}
          <div class="ap-eventos">${rs.filter((r) => r.tipo !== "abriu").slice().reverse().map(htmlEvento).join("") || `<p class="mudo pequeno">Quando a marca escolher um gancho, comentar ou aprovar, aparece aqui e chega no seu e-mail.</p>`}</div>
        </div>
      </div>`;
  }

  function htmlEvento(r) {
    const indice = atual.roteiros.findIndex((x) => x.id === r.roteiro_id);
    const rot = indice >= 0 ? `Roteiro ${indice + 1}${atual.roteiros[indice].titulo ? ` · ${atual.roteiros[indice].titulo}` : ""}` : "Roteiro que saiu";
    const quem = P.esc(r.nome || "A marca");
    let texto = "";
    if (r.tipo === "gancho") texto = `<b>${quem}</b> escolheu o gancho ${r.gancho + 1}`;
    if (r.tipo === "gancho_extra") texto = r.texto === "nao" ? `<b>${quem}</b> desistiu do gancho extra ${r.gancho + 1}` : `<b>${quem}</b> pediu o gancho ${r.gancho + 1} como extra (+${P.esc(P.moeda(atual.gancho_preco))})`;
    if (r.tipo === "aprovou") texto = `<b>${quem}</b> aprovou${r.gancho != null ? ` com o gancho ${r.gancho + 1}` : ""}`;
    if (r.tipo === "comentario") texto = `<b>${quem}</b> comentou${r.citacao ? ` em <i>"${P.esc(r.citacao.slice(0, 80))}${r.citacao.length > 80 ? "…" : ""}"</i>` : ""}: ${P.esc(r.texto)}`;
    const respostasDela = respostas.filter((x) => x.tipo === "resposta" && x.responde_a === r.id);
    return `<div class="ap-evento ap-ev-${r.tipo}" data-evento="${P.esc(r.id)}">
      <p class="pequeno mudo">${P.esc(rot)} · ${P.esc(dataHora(r.criado_em))}</p>
      <p>${texto}</p>
      ${respostasDela.map((x) => `<p class="ap-resposta pequeno"><b>Você:</b> ${P.esc(x.texto)}</p>`).join("")}
      <div class="grupo-botoes">
        ${r.tipo === "comentario" ? `<button class="botao botao-pequeno" type="button" data-ap="responder" data-id="${P.esc(r.id)}">Responder</button>` : ""}
        <button class="botao botao-icone" type="button" data-ap="apagar-evento" data-id="${P.esc(r.id)}" title="${r.tipo === "aprovou" ? "Desfazer a aprovação" : "Apagar"}" aria-label="Apagar">${P.icone("lixo")}</button>
      </div>
    </div>`;
  }

  /* ---------- Ler a tela para dentro do "atual" ---------- */
  function valorDe(el) {
    if (el.type === "checkbox") return el.checked;
    if (el.type === "number") return el.value === "" ? 0 : P.num(el.value);
    return el.value.trim();
  }
  const guardarLingua = (obj, valor) => { obj[lingua] = valor; };

  function lerEditor() {
    const ed = P.$(".oc-editor", secao);
    if (!ed || !atual) return;
    P.$$("[data-c]", ed).forEach((el) => {
      const v = valorDe(el);
      atual[el.dataset.c] = el.dataset.c === "campanha_id" ? (v || null) : v;
    });
    P.$$("[data-t]", ed).forEach((el) => guardarLingua(atual.textos[el.dataset.t], el.value.trim()));
    P.$$("details[data-rot]", ed).forEach((card) => {
      const r = atual.roteiros[Number(card.dataset.rot)];
      if (!r) return;
      P.$$("[data-rc]", card).forEach((el) => { r[el.dataset.rc] = el.value.trim(); });
      P.$$("[data-rt]", card).forEach((el) => guardarLingua(r[el.dataset.rt], el.value.trim()));
      r.ganchos = P.$$("[data-g]", card).map((linha) => ({ fala: P.$("[data-gc=fala]", linha).value.trim(), tela: P.$("[data-gc=tela]", linha).value.trim() }));
      r.partes = P.$$("[data-p]", card).map((linha) => {
        const p = {};
        P.$$("[data-pc]", linha).forEach((el) => { p[el.dataset.pc] = valorDe(el); });
        return p;
      });
    });
    atual.referencias = P.$$("[data-ref]", ed).map((linha) => {
      const i = Number(linha.dataset.ref);
      const x = { ...atual.referencias[i] };
      P.$$("[data-fc]", linha).forEach((el) => { x[el.dataset.fc] = el.value.trim(); });
      x.titulo = traduzivel(atual.referencias[i] && atual.referencias[i].titulo);
      guardarLingua(x.titulo, P.$("[data-ft=titulo]", linha).value.trim());
      return x;
    });
  }

  function marcarSujo() {
    sujo = true;
    const aviso = P.$("#ap-sujo", secao);
    if (aviso) aviso.hidden = false;
  }

  function redesenharMantendo(sel, html) {
    const rolagem = window.scrollY;
    P.$(sel, secao).innerHTML = html;
    window.scrollTo(0, rolagem);
  }

  /* ---------- Gravar ---------- */
  function paraGravar() {
    const v = {};
    CAMPOS.forEach((c) => { v[c] = atual[c]; });
    v.roteiros = atual.roteiros.map((r) => ({
      ...r,
      ganchos: r.ganchos.filter((g) => g.fala || g.tela),
      partes: r.partes.filter((p) => p.fala || p.cena || p.angulo || p.tela)
    }));
    v.referencias = atual.referencias.filter((x) => x.url);
    v.atualizado_em = new Date().toISOString();
    return v;
  }

  async function salvar() {
    lerEditor();
    if (!atual.marca) { P.toast("Escreva o nome da marca antes de salvar.", "erro"); P.$("#ap-marca", secao)?.focus(); return false; }
    try {
      const v = paraGravar();
      const consulta = atual.id
        ? banco.from(TABELA).update(v).eq("id", atual.id).select().single()
        : banco.from(TABELA).insert(v).select().single();
      const { data, error } = await consulta;
      if (error) { P.toast(erroDaTabela(error), "erro"); return false; }
      const primeiraVez = !atual.id;
      atual = arrumar(data);
      const pos = pacotes.findIndex((x) => x.id === atual.id);
      if (pos >= 0) pacotes.splice(pos, 1);
      pacotes.unshift(arrumar(data));
      sujo = false;
      const rolagem = window.scrollY;
      desenharEditor();
      window.scrollTo(0, rolagem);
      P.toast(primeiraVez ? "Salvo. O link já está pronto aqui do lado." : "Salvo. A página da marca já mostra a mudança, no mesmo link.");
      return true;
    } catch (e) {
      P.toast(erroDaTabela(e), "erro");
      return false;
    }
  }

  async function atualizarSoIsto(valores, msg) {
    const erro = await P.gravar(TABELA, "atualizar", valores, atual.id);
    if (erro) { P.toast(erro.replace(/banco\.sql/g, "aprovacao.sql"), "erro"); return false; }
    Object.assign(atual, valores);
    const naLista = pacotes.find((x) => x.id === atual.id);
    if (naLista) Object.assign(naLista, valores);
    P.$("#ap-lado", secao).innerHTML = htmlLado();
    if (msg) P.toast(msg);
    return true;
  }

  async function copiar(o) {
    const link = endereco(o);
    try { await navigator.clipboard.writeText(link); } catch (e) { prompt("Copie o link:", link); return; }
    if (o.status === "Rascunho") {
      const erro = await P.gravar(TABELA, "atualizar", { status: "Enviado" }, o.id);
      if (!erro) {
        o.status = "Enviado";
        if (atual && atual.id === o.id) { atual.status = "Enviado"; const sel = P.$("#ap-status", secao); if (sel) sel.value = "Enviado"; }
        P.toast("Link copiado. Marquei como Enviado.");
        if (!atual) desenharLista();
        return;
      }
    }
    P.toast("Link copiado.");
  }

  async function duplicar(o) {
    const copia = {};
    CAMPOS.forEach((c) => { copia[c] = JSON.parse(JSON.stringify(o[c] ?? null)); });
    copia.status = "Rascunho";
    copia.roteiros = lista(copia.roteiros).map((r) => ({ ...r, id: novoId() }));
    copia.atualizado_em = new Date().toISOString();
    try {
      const { data, error } = await banco.from(TABELA).insert(copia).select().single();
      if (error) { P.toast(erroDaTabela(error), "erro"); return; }
      pacotes.unshift(arrumar(data));
      abrirEditor(data);
      P.toast("Cópia criada, com link novo e sem as respostas da outra marca.");
    } catch (e) { P.toast(erroDaTabela(e), "erro"); }
  }

  async function apagar(o) {
    if (!confirm(`Apagar o link de roteiros de "${o.marca || "sem marca"}"? O link para de funcionar e as respostas da marca somem. Isso não tem volta.`)) return;
    const erro = await P.gravar(TABELA, "apagar", null, o.id);
    if (erro) { P.toast(erro, "erro"); return; }
    pacotes = pacotes.filter((x) => x.id !== o.id);
    respostas = respostas.filter((r) => r.aprovacao_id !== o.id);
    atualizarSino();
    P.toast("Apagado.");
    desenharLista();
  }

  /* ---------- Fotos: logo e referências ---------- */
  async function subirImagem(arquivo) {
    if (!/^image\//.test(arquivo.type)) { P.toast("Escolha uma imagem.", "erro"); return null; }
    if (arquivo.size > 8 * 1024 * 1024) { P.toast("Imagem muito grande. O limite é 8 MB.", "erro"); return null; }
    const ext = (arquivo.name.split(".").pop() || "jpg").toLowerCase().replace(/[^a-z0-9]/g, "").slice(0, 5) || "jpg";
    const caminho = `aprovacao/${atual.id || "novo"}/${Date.now()}-${Math.random().toString(36).slice(2, 7)}.${ext}`;
    const { error } = await banco.storage.from("moodboard").upload(caminho, arquivo, { cacheControl: "31536000", upsert: false });
    if (error) { P.toast("Não consegui subir a imagem agora. Tente de novo.", "erro"); return null; }
    const { data } = banco.storage.from("moodboard").getPublicUrl(caminho);
    return { url: data.publicUrl, caminho };
  }

  async function aoMudar(e) {
    const el = e.target;
    if (el.dataset.apSubir) {
      lerEditor();
      const arquivos = [...el.files];
      el.value = "";
      if (!arquivos.length) return;
      P.toast(arquivos.length > 1 ? `Subindo ${arquivos.length} imagens...` : "Subindo a imagem...");
      if (el.dataset.apSubir === "logo") {
        const r = await subirImagem(arquivos[0]);
        if (!r) return;
        atual.logo_url = r.url;
        marcarSujo();
        desenharEditor();
        P.toast("Logo pronto. Clique em Salvar.");
      } else {
        for (const arquivo of arquivos) {
          const r = await subirImagem(arquivo);
          if (r) atual.referencias.push({ tipo: "imagem", url: r.url, caminho: r.caminho, titulo: traduzivel("") });
        }
        marcarSujo();
        redesenharMantendo("#ap-refs", htmlRefs());
        P.toast("Imagens prontas. Clique em Salvar.");
      }
      return;
    }
    if (!atual || !el.closest(".oc-editor")) return;
    marcarSujo();
    // Escolheu uma marca da base: sugere o nome certinho
    if (el.dataset.c === "marca") P.$("#ap-nome", secao).textContent = el.value.trim() || "Novo link de roteiros";
    if (el.dataset.c === "ritmo") { lerEditor(); redesenharMantendo("#ap-roteiros", htmlRoteiros()); }
  }

  /* ---------- Digitação: marca alteração e atualiza o tempo de fala ---------- */
  function aoDigitar(e) {
    const el = e.target;
    if (el.id === "ap-busca") {
      busca = el.value.trim();
      const pos = el.selectionStart;
      desenharLista();
      const nova = P.$("#ap-busca", secao);
      nova.focus();
      nova.setSelectionRange(pos, pos);
      return;
    }
    if (!atual || !el.closest(".oc-editor")) return;
    marcarSujo();
    if (el.dataset.c === "marca") P.$("#ap-nome", secao).textContent = el.value.trim() || "Novo link de roteiros";
    if (el.dataset.rc === "titulo") P.$("[data-nome-rot]", el.closest("details")).textContent = el.value.trim() || "Roteiro sem nome";
    if (el.dataset.gc === "fala" || el.dataset.pc === "fala") {
      const linha = el.closest("[data-g], [data-p]");
      const s = segundos(el.value, atual.ritmo);
      P.$("[data-tempo]", linha).textContent = s ? `≈ ${s} s` : "";
      const card = el.closest("details[data-rot]");
      const primeiro = P.$("[data-g] [data-gc=fala]", card);
      const total = segundos(primeiro && primeiro.value, atual.ritmo) + P.$$("[data-pc=fala]", card).reduce((soma, x) => soma + segundos(x.value, atual.ritmo), 0);
      P.$("[data-total-rot]", card).textContent = total ? `≈ ${total} s` : "";
    }
  }

  /* ---------- Cliques ---------- */
  async function aoClicar(e) {
    const f = e.target.closest("[data-ap-filtro]");
    if (f) { filtro = f.dataset.apFiltro; desenharLista(); return; }

    const ling = e.target.closest("[data-ap-lingua]");
    if (ling) { lerEditor(); lingua = ling.dataset.apLingua; desenharEditor(); return; }

    const botao = e.target.closest("[data-ap]");
    if (!botao) {
      const cartao = e.target.closest("[data-ap-abrir]");
      if (cartao && !e.target.closest("a, button")) {
        const o = pacotes.find((x) => x.id === cartao.dataset.apAbrir);
        if (o) abrirEditor(o);
      }
      return;
    }
    // Botões dentro do <summary> não podem abrir e fechar o roteiro
    if (botao.closest("summary")) e.preventDefault();
    const acao = botao.dataset.ap;
    const doId = () => pacotes.find((x) => x.id === botao.dataset.id);
    const i = Number(botao.dataset.i);
    const ri = Number(botao.dataset.r);

    if (acao === "novo") return novo();
    if (acao === "copiar-lista") return doId() && copiar(doId());
    if (acao === "duplicar-lista") return doId() && duplicar(doId());
    if (acao === "apagar-lista") return doId() && apagar(doId());

    if (!atual) return;
    if (acao === "voltar") {
      if (sujo && !confirm("Você tem alterações que não foram salvas. Sair mesmo assim?")) return;
      return carregar();
    }
    if (acao === "salvar") return salvar();
    if (acao === "duplicar") { if (sujo && !(await salvar())) return; return duplicar(atual); }
    if (acao === "ver") {
      const janela = window.open("about:blank", "_blank");
      if (sujo || !atual.id) { if (!(await salvar())) { if (janela) janela.close(); return; } }
      if (janela) janela.location = paginaDaMarca(atual);
      return;
    }
    if (acao === "copiar") return copiar(atual);
    if (acao === "ligar") return atualizarSoIsto({ link_ligado: !atual.link_ligado }, atual.link_ligado ? "Link desligado." : "Link no ar.");
    if (acao === "token") {
      if (!confirm("Gerar um link novo? O link antigo para de funcionar na hora, inclusive para quem já recebeu.")) return;
      const bytes = crypto.getRandomValues(new Uint8Array(16));
      return atualizarSoIsto({ token: [...bytes].map((b) => b.toString(16).padStart(2, "0")).join("") }, "Link novo gerado. O antigo parou de funcionar.");
    }
    if (acao === "tirar-logo") { lerEditor(); atual.logo_url = ""; marcarSujo(); return desenharEditor(); }

    if (acao === "responder") {
      const original = respostas.find((r) => r.id === botao.dataset.id);
      const texto = prompt(`Sua resposta para ${original.nome || "a marca"} (aparece na página dela):`);
      if (!texto || !texto.trim()) return;
      try {
        const { data, error } = await banco.from(RESPOSTAS).insert({
          aprovacao_id: atual.id, roteiro_id: original.roteiro_id, tipo: "resposta", trecho: original.trecho,
          responde_a: original.id, nome: "Alanna", texto: texto.trim().slice(0, 2000), lido: true
        }).select().single();
        if (error) { P.toast(erroDaTabela(error), "erro"); return; }
        respostas.push(data);
        P.$("#ap-lado", secao).innerHTML = htmlLado();
        P.toast("Resposta enviada. Ela aparece embaixo do comentário, na página da marca.");
      } catch (erro) { P.toast(erroDaTabela(erro), "erro"); }
      return;
    }
    if (acao === "apagar-evento") {
      const r = respostas.find((x) => x.id === botao.dataset.id);
      const pergunta = r.tipo === "aprovou" ? "Desfazer esta aprovação? O roteiro volta a ficar aberto para a marca escolher e aprovar." : "Apagar isto? A marca também deixa de ver.";
      if (!confirm(pergunta)) return;
      const erro = await P.gravar(RESPOSTAS, "apagar", null, r.id);
      if (erro) { P.toast(erro, "erro"); return; }
      respostas = respostas.filter((x) => x.id !== r.id && x.responde_a !== r.id);
      lerEditor();
      desenharEditor();
      P.toast(r.tipo === "aprovou" ? "Aprovação desfeita." : "Apagado.");
      return;
    }

    // Itens que se repetem
    const m = acao.match(/^(add|del|sobe|desce|dup)-(roteiro|gancho|parte|ref)$/);
    if (!m) return;
    const [, verbo, tipo] = m;
    if (verbo === "del" && !confirm(tipo === "roteiro" ? "Apagar este roteiro inteiro?" : "Apagar este item?")) return;
    lerEditor();
    let xs;
    if (tipo === "roteiro") xs = atual.roteiros;
    if (tipo === "gancho") xs = atual.roteiros[ri].ganchos;
    if (tipo === "parte") xs = atual.roteiros[ri].partes;
    if (tipo === "ref") xs = atual.referencias;
    if (verbo === "add") {
      const novoItem = { roteiro: roteiroVazio, gancho: () => ({ fala: "", tela: "" }), parte: () => ({ etapa: "", fala: "", cena: "", angulo: "", tela: "", obrigatoria: false }),
        ref: () => ({ tipo: "link", url: "", caminho: "", titulo: traduzivel("") }) }[tipo]();
      xs.push(novoItem);
      if (tipo === "roteiro") abertos.add(novoItem.id);
    }
    if (verbo === "del") xs.splice(i, 1);
    if (verbo === "dup") { const copia = JSON.parse(JSON.stringify(xs[i])); if (tipo === "roteiro") { copia.id = novoId(); abertos.add(copia.id); } xs.splice(i + 1, 0, copia); }
    if (verbo === "sobe" && i > 0) [xs[i - 1], xs[i]] = [xs[i], xs[i - 1]];
    if (verbo === "desce" && i < xs.length - 1) [xs[i + 1], xs[i]] = [xs[i], xs[i + 1]];
    if (tipo === "ref") redesenharMantendo("#ap-refs", htmlRefs()); else redesenharMantendo("#ap-roteiros", htmlRoteiros());
    marcarSujo();
  }
})();
