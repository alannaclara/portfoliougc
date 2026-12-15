/* =========================================================
   ABA PORTFÓLIO
   Números das visitas, gráfico de 14 dias, de onde vêm
   e a tabela dos vídeos que aparecem no site.
   ========================================================= */
(function () {
  "use strict";
  const P = window.Painel;

  // Mesmos nichos do site. A chave (à esquerda) é o que fica gravado no banco.
  // "comida" continua sendo a chave de Gastronomia & Bebidas, para os vídeos antigos não perderem o nicho.
  const NICHOS = { beleza: "Beleza", comida: "Gastronomia & Bebidas", tech: "Tech", casa: "Casa & Decoração" };
  // Tipo de vídeo (ângulo): aparece no site embaixo do nome de cada vídeo, ex.: "Beleza · Review"
  const FORMATOS = ["Review", "Problema × solução", "Tutorial", "Unboxing", "Antes e depois", "Rotina", "Depoimento", "Trend", "Storytelling", "Anúncio", "Publicação no perfil", "Personagem", "Dupla criativa", "Vlog", "Contraste", "Falando com a câmera", "TikTok Shop", "Sensorial", "POV",
    "Câmera + b-roll", "Falado + b-roll gravado na rua", "Lo-fi na rotina de quem assiste", "O produto na rua", "Entrevista de rua",
    "Entrevista de rua com o produto", "Review com vários ângulos", "Tutorial com tela", "Clipe de podcast", "Esquete", "Quebra de padrão",
    "Vale o preço?", "Lista", "Comparativo", "Um dia com o produto", "Tela verde",
    "Falado com a tela animada", "Narração com b-roll", "Unboxing com narração", "Review com narração"];

  let secao = null;
  let videos = [];
  let leads = [];          // quem preencheu o formulário do site e ainda não foi para o funil
  let temNoFunil = true;   // a coluna no_funil existe no banco?
  let cliques = [];        // cada vez que alguém abriu um vídeo no site
  let temCliques = true;   // a tabela video_cliques existe no banco?
  let periodoCliques = 30; // dias; 0 = desde o começo
  let visitasSi = [];      // visitas da página da Seu Influencer (/si), desde o começo
  let periodoSi = 30;
  const VISTOS = "pf-leads-vistos";

  const nomeNicho = (n) => NICHOS[n] || (n ? n.charAt(0).toUpperCase() + n.slice(1) : "Sem nicho");
  const noAr = (v) => v.visivel !== false && !v.exemplo;

  // Um recado só sai da caixa de entrada quando você manda ele para Marcas ou apaga
  const ehRecado = (m) => m.origem === "site" && !m.no_funil;

  const vistoAte = () => { try { return localStorage.getItem(VISTOS) || ""; } catch (e) { return ""; } };
  const marcarVistos = () => {
    try {
      const maior = leads.reduce((m, l) => (String(l.criado_em || "") > m ? String(l.criado_em) : m), "");
      if (maior) localStorage.setItem(VISTOS, maior);
    } catch (e) { /* sem espaço, tudo bem */ }
  };
  const ehNovo = (l) => String(l.criado_em || "") > vistoAte();

  // "há 3 minutos", "há 2 horas", "ontem"
  function quandoFoi(iso) {
    const d = iso ? new Date(iso) : null;
    if (!d || isNaN(d)) return "";
    const seg = Math.round((Date.now() - d.getTime()) / 1000);
    if (seg < 60) return "agora mesmo";
    if (seg < 3600) return `há ${P.plural(Math.round(seg / 60), "minuto", "minutos")}`;
    if (seg < 86400) return `há ${P.plural(Math.round(seg / 3600), "hora", "horas")}`;
    const dias = Math.round(seg / 86400);
    if (dias === 1) return "ontem";
    if (dias < 30) return `há ${P.plural(dias, "dia", "dias")}`;
    return d.toLocaleDateString("pt-BR");
  }

  P.abas.portfolio = {
    async iniciar(s) {
      secao = s;
      s.innerHTML = `
        <div class="avisos"></div>
        <div class="ferramentas" style="margin-bottom:8px">
          <p class="mudo pequeno" id="pf-atualizado">Carregando...</p>
          <button class="botao empurra" type="button" id="pf-atualizar">Atualizar agora</button>
        </div>
        <div class="cartao bloco" id="pf-caixa">
          <div class="cartao-topo">
            <h2>Quem preencheu o formulário</h2>
            <div class="grupo-botoes">
              <span class="mudo pequeno" id="pf-caixa-resumo"></span>
              <button class="botao" type="button" id="pf-vistos" hidden>${P.icone("check", "ico-p")}Marcar como vistos</button>
            </div>
          </div>
          <div class="cartao-corpo" id="pf-recados"><p class="carregando">Carregando...</p></div>
        </div>
        <div class="numeros" id="pf-numeros" style="--colunas:5"></div>
        <div class="duas-colunas">
          <div class="cartao">
            <div class="cartao-topo"><h2>Visitas dos últimos 14 dias</h2><span class="mudo pequeno" id="pf-total14"></span></div>
            <div class="cartao-corpo" id="pf-grafico"><p class="carregando">Carregando...</p></div>
          </div>
          <div class="cartao">
            <div class="cartao-topo"><h2>Por onde chegaram</h2><span class="mudo pequeno">14 dias</span></div>
            <div class="cartao-corpo" id="pf-origens"><p class="carregando">Carregando...</p></div>
          </div>
        </div>
        <div class="cartao">
          <div class="cartao-topo">
            <h2>Vídeos mais assistidos no site</h2>
            <div class="filtros" id="pf-periodo" role="group" aria-label="Período">
              <button class="filtro" type="button" data-dias="7">7 dias</button>
              <button class="filtro" type="button" data-dias="30">30 dias</button>
              <button class="filtro" type="button" data-dias="0">Desde o começo</button>
            </div>
          </div>
          <div class="cartao-corpo" id="pf-assistidos"><p class="carregando">Carregando...</p></div>
        </div>
        <div class="cartao">
          <div class="cartao-topo">
            <h2>Página da Seu Influencer</h2>
            <div class="grupo-botoes">
              <a class="link-tabela pequeno" href="../si" target="_blank" rel="noopener">abrir a página</a>
              <div class="filtros" id="pf-si-periodo" role="group" aria-label="Período da página da Seu Influencer">
                <button class="filtro" type="button" data-dias="7">7 dias</button>
                <button class="filtro" type="button" data-dias="30">30 dias</button>
                <button class="filtro" type="button" data-dias="0">Desde o começo</button>
              </div>
            </div>
          </div>
          <div class="cartao-corpo" id="pf-si"><p class="carregando">Carregando...</p></div>
        </div>
        <div class="cartao">
          <div class="cartao-topo">
            <h2>Meus vídeos</h2>
            <div class="grupo-botoes">
              <span class="mudo pequeno">Arraste pela alcinha para mudar a ordem no site</span>
              <button class="botao botao-principal" type="button" id="pf-novo">${P.icone("mais", "ico-p")}Adicionar vídeo</button>
            </div>
          </div>
          <div class="tabela-rolagem">
            <table class="tabela">
              <thead><tr><th><span class="sr">Ordem</span></th><th>Vídeo</th><th>Nicho</th><th>Tipo</th><th>Destaque</th><th>Link</th><th class="acoes">Ações</th></tr></thead>
              <tbody id="pf-lista"><tr><td colspan="7" class="carregando">Carregando...</td></tr></tbody>
            </table>
          </div>
        </div>`;
      P.$("#pf-novo", s).addEventListener("click", () => abrirForm(null));
      P.$("#pf-lista", s).addEventListener("click", aoClicarNaLista);
      prepararArrasto(P.$("#pf-lista", s));
      P.$("#pf-atualizar", s).addEventListener("click", () => carregar());
      P.$("#pf-recados", s).addEventListener("click", aoClicarNoRecado);
      P.$("#pf-vistos", s).addEventListener("click", () => { marcarVistos(); desenharRecados(); });
      P.$("#pf-periodo", s).addEventListener("click", (e) => {
        const b = e.target.closest("[data-dias]");
        if (!b) return;
        periodoCliques = Number(b.dataset.dias);
        desenharMaisAssistidos();
      });
      P.$("#pf-si-periodo", s).addEventListener("click", (e) => {
        const b = e.target.closest("[data-dias]");
        if (!b) return;
        periodoSi = Number(b.dataset.dias);
        desenharSi();
      });
      prepararAtualizacaoAutomatica();
      await carregar();
    },
    async aoMostrar() { await carregar(); }
  };

  async function carregar() {
    const avisos = P.$(".avisos", secao);
    P.limparAvisos(avisos);
    const inicio = new Date();
    inicio.setHours(0, 0, 0, 0);
    inicio.setDate(inicio.getDate() - 13);
    const [rv, rs, rm, rc, rsi] = await Promise.all([
      P.lerSeguro("videos", (q) => q.order("ordem", { ascending: true }).order("criado_em", { ascending: true })),
      P.lerSeguro("visitas", (q) => q.gte("data", inicio.toISOString()).order("data", { ascending: true }).limit(20000)),
      P.lerSeguro("marcas", (q) => q.eq("origem", "site").order("criado_em", { ascending: false })),
      P.lerSeguro("video_cliques", (q) => q.order("data", { ascending: false }).limit(20000)),
      P.lerSeguro("visitas", (q) => q.ilike("pagina", "%/si%").order("data", { ascending: true }).limit(20000))
    ]);
    visitasSi = rsi.dados.filter((v) => ehSi(v.pagina));
    // Sem a tabela, a lista mostra o aviso dentro dela, sem encher o topo de erro
    temCliques = !rc.erro;
    cliques = rc.dados;
    if (rv.erro) P.avisar(avisos, rv.erro);
    if (rs.erro) P.avisar(avisos, rs.erro);
    if (rm.erro) P.avisar(avisos, rm.erro);
    P.conferirCampos(avisos, "videos", rv.dados, ["titulo", "link", "nicho", "formato", "marca", "destaque", "ordem", "visivel"]);
    P.conferirCampos(avisos, "visitas", rs.dados, ["data", "pagina", "origem"]);
    videos = rv.dados;
    temNoFunil = !rm.dados.length || "no_funil" in rm.dados[0];
    if (!temNoFunil) P.avisar(avisos, "Os recados do site ainda não têm a chavinha que separa eles das marcas. Rode o arquivo leads.sql no SQL Editor do Supabase. Até lá eles aparecem aqui e também na aba Marcas.");
    leads = rm.dados.filter(ehRecado);
    // A página de links tem os números dela na aba Cupons: aqui fica só o portfólio
    const visitas = rs.dados.filter((v) => v.data && new Date(v.data) >= inicio && !/\/links(\/|\/index\.html)?$/i.test(String(v.pagina || "")));
    desenharRecados();
    desenharNumeros(visitas);
    desenharGrafico(visitas);
    desenharOrigens(visitas);
    desenharMaisAssistidos();
    desenharSi();
    desenharVideos();
    const hora = new Date().toLocaleTimeString("pt-BR", { hour: "2-digit", minute: "2-digit" });
    P.$("#pf-atualizado", secao).textContent = `Atualizado às ${hora}. Quem preenche o formulário aparece aqui em até 12 segundos, sem você precisar recarregar nada. As suas próprias visitas, com o login do painel aberto neste navegador, não entram na conta.`;
  }

  // Busca só os recados. É uma consulta pequena, por isso roda de 12 em 12 segundos.
  async function carregarRecados() {
    const r = await P.lerSeguro("marcas", (q) => q.eq("origem", "site").order("criado_em", { ascending: false }));
    if (r.erro) return;
    if (r.dados.length && !("no_funil" in r.dados[0])) temNoFunil = false;
    const antes = leads.length;
    leads = r.dados.filter(ehRecado);
    desenharRecados();
    atualizarSino();
    if (leads.length > antes) P.toast(leads.length - antes === 1 ? "Chegou um recado novo pelo site." : `Chegaram ${leads.length - antes} recados novos pelo site.`);
  }

  /* ---------- Atualização automática dos números ----------
     Enquanto a aba Portfólio estiver na tela, busca as visitas de novo a cada 30 segundos
     e também quando você volta para esta aba do navegador. Não atualiza no meio de uma
     edição (janela aberta) nem enquanto você arrasta um vídeo. */
  function podeAtualizar() {
    return secao && !secao.hidden && !document.hidden &&
      !document.querySelector("dialog[open]") && !document.querySelector("tr.arrastando");
  }
  function prepararAtualizacaoAutomatica() {
    setInterval(() => { if (podeAtualizar()) carregar(); }, 30000);
    // Os recados do site são o que mais importa ver na hora, então busco eles com mais frequência
    setInterval(() => { if (podeAtualizar()) carregarRecados(); }, 12000);
    document.addEventListener("visibilitychange", () => { if (podeAtualizar()) carregar(); });
    // O aviso no menu funciona mesmo quando você está em outra aba do painel
    setInterval(() => { if (!document.hidden && (!secao || secao.hidden)) contarParaSino(); }, 25000);
  }

  /* ---------- Aviso redondo no menu, do lado da palavra Portfólio ---------- */
  function atualizarSino() {
    const item = document.querySelector('.menu-item[data-aba="portfolio"]');
    if (!item) return;
    let selo = item.querySelector(".menu-aviso");
    const novos = leads.filter(ehNovo).length;
    if (!novos) { if (selo) selo.remove(); return; }
    if (!selo) {
      selo = document.createElement("span");
      selo.className = "menu-aviso";
      item.appendChild(selo);
    }
    selo.textContent = novos > 9 ? "9+" : String(novos);
    selo.title = `${P.plural(novos, "recado novo", "recados novos")} pelo formulário do site`;
  }

  // Conta os recados sem redesenhar a aba, para o aviso do menu aparecer de qualquer lugar
  async function contarParaSino() {
    const r = await P.ler("marcas", (q) => q.eq("origem", "site"));
    if (r.erro) return;
    leads = r.dados.filter(ehRecado);
    atualizarSino();
  }

  /* ---------- Caixa de entrada do formulário do site ---------- */
  function desenharRecados() {
    const alvo = P.$("#pf-recados", secao);
    const resumo = P.$("#pf-caixa-resumo", secao);
    const botaoVistos = P.$("#pf-vistos", secao);
    const novos = leads.filter(ehNovo).length;
    atualizarSino();

    resumo.textContent = leads.length
      ? `${P.plural(leads.length, "recado esperando", "recados esperando")}${novos ? `, ${novos === 1 ? "1 novo" : novos + " novos"}` : ""}`
      : "";
    botaoVistos.hidden = !novos;

    if (!leads.length) {
      alvo.innerHTML = `<p class="vazio">Quando alguém preencher o formulário de contato do seu site, ou pedir o mídia kit, o recado cai aqui na hora, com o nome, o e-mail e o que a pessoa escreveu. Você não precisa ficar recarregando a página.</p>`;
      return;
    }

    alvo.innerHTML = `<div class="recados">${leads.map((l) => {
      const whats = P.linkWhats(l.telefone);
      const numero = P.primeiroTelefone(l.telefone);
      return `<article class="recado${ehNovo(l) ? " recado-novo" : ""}" data-id="${P.esc(l.id)}">
        <div class="recado-topo">
          <div class="recado-quem">
            <b>${P.esc(l.nome || "Sem nome")}</b>
            ${ehNovo(l) ? `<span class="pilula p-pessego">novo</span>` : ""}
            ${l.veio_de === "Seu Influencer"
              ? `<span class="pilula p-lilas" title="Clicou no seu link na Seu Influencer">veio da Seu Influencer</span>`
              : l.veio_de && l.veio_de !== "Direto" ? `<span class="mudo pequeno">veio do ${P.esc(l.veio_de)}</span>` : ""}
          </div>
          <span class="mudo pequeno" title="${P.esc(l.criado_em ? new Date(l.criado_em).toLocaleString("pt-BR") : "")}">${P.esc(quandoFoi(l.criado_em))}</span>
        </div>
        ${l.obs ? `<p class="recado-texto">${P.esc(l.obs)}</p>` : `<p class="recado-texto mudo">Não escreveu mensagem.</p>`}
        <div class="recado-acoes">
          ${l.email ? `<a class="botao" href="mailto:${P.esc(l.email)}">${P.icone("carta", "ico-p")}${P.esc(l.email)}</a>` : ""}
          ${whats ? `<a class="botao" href="${whats}" target="_blank" rel="noopener" title="Abrir conversa com ${P.esc(numero)}">${P.icone("whats", "ico-p")}WhatsApp</a>` : ""}
          <button class="botao botao-principal empurra" type="button" data-recado="funil">${P.icone("marcas", "ico-p")}Mandar para Marcas</button>
          <button class="botao botao-perigo" type="button" data-recado="apagar" aria-label="Apagar este recado" title="Apagar este recado">${P.icone("lixo", "ico-p")}</button>
        </div>
      </article>`;
    }).join("")}</div>`;
  }

  async function aoClicarNoRecado(e) {
    const botao = e.target.closest("[data-recado]");
    if (!botao) return;
    const artigo = botao.closest("[data-id]");
    const lead = leads.find((l) => String(l.id) === artigo.dataset.id);
    if (!lead) return;

    if (botao.dataset.recado === "apagar") {
      if (!confirm(`Apagar o recado de "${lead.nome || "sem nome"}"? Isso não tem volta.`)) return;
      const erro = await P.gravar("marcas", "apagar", null, lead.id);
      if (erro) { P.toast(erro, "erro"); return; }
      P.toast("Recado apagado.");
      marcarVistos();
      await carregar();
      return;
    }

    if (botao.dataset.recado === "funil") mandarParaMarcas(lead);
  }

  // Passa o recado para a aba Marcas, com a situação e o nicho que você escolher
  function mandarParaMarcas(lead) {
    if (!temNoFunil) {
      P.toast("Para isso funcionar, rode o arquivo leads.sql no Supabase. Este contato já aparece na aba Marcas.", "erro");
      return;
    }
    const situacoes = P.situacoesMarcas || [["lead", "Lead"]];
    P.formulario({
      titulo: "Mandar para Marcas",
      textoSalvar: "Mandar para Marcas",
      valores: { nome: lead.nome, email: lead.email, telefone: lead.telefone, obs: lead.obs, situacao: "conversando", ultimo_contato: P.hoje(), nicho: lead.nicho },
      campos: [
        { nome: "nome", rotulo: "Marca", tipo: "texto", obrigatorio: true, largo: true },
        { nome: "nicho", rotulo: "Nicho", tipo: "texto", lista: P.nichosMarcas || [], ajuda: "Escolha um da lista ou escreva o seu." },
        { nome: "situacao", rotulo: "Situação", tipo: "escolha", opcoes: situacoes },
        { nome: "email", rotulo: "E-mail", tipo: "email" },
        { nome: "telefone", rotulo: "WhatsApp", tipo: "tel" },
        { nome: "ultimo_contato", rotulo: "Último contato", tipo: "data" },
        { nome: "obs", rotulo: "Observação", tipo: "texto-longo", largo: true }
      ],
      aoSalvar: async (dados) => {
        const erro = await P.gravar("marcas", "atualizar", { ...dados, no_funil: true }, lead.id);
        if (erro) return erro;
        P.toast("Pronto, essa marca agora está na aba Marcas.");
        await carregar();
        return null;
      }
    });
  }

  /* ---------- Faixa de números ---------- */
  function maisComum(lista) {
    const conta = {};
    lista.forEach((x) => { if (x) conta[x] = (conta[x] || 0) + 1; });
    const ordenado = Object.entries(conta).sort((a, b) => b[1] - a[1]);
    return ordenado.length ? ordenado[0] : null;
  }

  function desenharNumeros(visitas) {
    const hoje = P.hoje();
    const deHoje = visitas.filter((v) => P.isoData(new Date(v.data)) === hoje).length;
    const noArLista = videos.filter(noAr);
    const nicho = maisComum(noArLista.map((v) => v.nicho));
    const origem = maisComum(visitas.map((v) => v.origem || "Direto"));
    const celula = (rotulo, valor, sub) => `<div class="numero"><p class="numero-rotulo">${rotulo}</p><p class="numero-valor" title="${P.esc(valor)}">${P.esc(valor)}</p>${sub ? `<p class="numero-sub">${P.esc(sub)}</p>` : ""}</div>`;
    P.$("#pf-numeros", secao).innerHTML =
      celula("Visitas em 14 dias", P.inteiro(visitas.length)) +
      celula("Visitas hoje", P.inteiro(deHoje)) +
      celula("Vídeos no ar", P.inteiro(noArLista.length)) +
      celula("Nicho mais forte", nicho ? nomeNicho(nicho[0]) : "Nenhum ainda", nicho ? P.plural(nicho[1], "vídeo", "vídeos") : "") +
      celula("De onde mais vêm", origem ? origem[0] : "Nenhuma visita ainda", origem ? P.plural(origem[1], "visita", "visitas") : "");
  }

  /* ---------- Gráfico de barras dos 14 dias ---------- */
  // Conta as visitas de cada um dos últimos 14 dias
  function contarDias(visitas) {
    const dias = [];
    for (let i = 13; i >= 0; i--) {
      const d = new Date();
      d.setHours(0, 0, 0, 0);
      d.setDate(d.getDate() - i);
      dias.push({ iso: P.isoData(d), data: d, total: 0 });
    }
    const porDia = {};
    visitas.forEach((v) => { const iso = P.isoData(new Date(v.data)); porDia[iso] = (porDia[iso] || 0) + 1; });
    dias.forEach((d) => { d.total = porDia[d.iso] || 0; });
    return dias;
  }

  function desenharGrafico(visitas) {
    const dias = contarDias(visitas);
    const total = dias.reduce((s, d) => s + d.total, 0);
    P.$("#pf-total14", secao).textContent = P.plural(total, "visita", "visitas");
    const alvo = P.$("#pf-grafico", secao);
    if (total === 0) {
      alvo.innerHTML = `<p class="vazio">Aqui vai aparecer um gráfico com quantas pessoas visitaram o seu portfólio em cada um dos últimos 14 dias. Assim que as primeiras visitas chegarem, as barras começam a subir.</p>`;
      return;
    }
    alvo.innerHTML = htmlBarras(dias);
  }

  function htmlBarras(dias) {
    const maior = Math.max(...dias.map((d) => d.total));
    const hoje = P.hoje();
    return `<div class="grafico" role="img" aria-label="Visitas por dia nos últimos 14 dias">${dias.map((d) => {
      const altura = maior > 0 ? Math.max(2, Math.round((d.total / maior) * 100)) : 2;
      const rotulo = d.data.toLocaleDateString("pt-BR", { day: "2-digit", month: "2-digit" });
      return `<div class="barra-col${d.iso === hoje ? " hoje" : ""}" title="${rotulo}: ${P.plural(d.total, "visita", "visitas")}">
        <span class="barra-valor">${d.total || ""}</span>
        <span class="barra" style="height:${altura}%"></span>
        <span class="barra-dia">${rotulo}</span>
      </div>`;
    }).join("")}</div>`;
  }

  /* ---------- De onde as pessoas chegaram ---------- */
  function desenharOrigens(visitas) {
    const alvo = P.$("#pf-origens", secao);
    if (!visitas.length) {
      alvo.innerHTML = `<p class="vazio">Aqui vai aparecer por onde as pessoas chegaram ao seu portfólio: Instagram, Google, link direto, WhatsApp e outros.</p>`;
      return;
    }
    const conta = {};
    visitas.forEach((v) => { const o = v.origem || "Direto"; conta[o] = (conta[o] || 0) + 1; });
    const lista = Object.entries(conta).sort((a, b) => b[1] - a[1]).slice(0, 8);
    const maior = lista[0][1];
    alvo.innerHTML = `<div class="origens">${lista.map(([nome, qtd]) => {
      const pct = Math.round(P.divide(qtd, visitas.length) * 100);
      const largura = Math.round(P.divide(qtd, maior) * 100);
      return `<div class="origem-linha"><span>${P.esc(nome)}</span><span class="mudo">${P.inteiro(qtd)} (${pct}%)</span><span class="origem-trilho"><span style="width:${largura}%"></span></span></div>`;
    }).join("")}</div>`;
  }

  /* ---------- Vídeos mais assistidos no site ----------
     O site grava o código do YouTube (ou o link, quando não é YouTube) de cada
     vídeo aberto. Aqui esse código é ligado de volta ao vídeo da tabela. */
  const idYoutube = (url) => {
    const m = String(url || "").match(/(?:shorts\/|[?&]v=|youtu\.be\/|embed\/|live\/)([\w-]{11})/);
    return m ? m[1] : "";
  };

  function desenharMaisAssistidos() {
    const alvo = P.$("#pf-assistidos", secao);
    P.$$("#pf-periodo [data-dias]", secao).forEach((b) => b.setAttribute("aria-pressed", String(Number(b.dataset.dias) === periodoCliques)));

    if (!temCliques) {
      alvo.innerHTML = `<p class="vazio">Falta criar no banco o lugar onde o site anota os vídeos abertos. Rode o arquivo video-cliques.sql no SQL Editor do Supabase.</p>`;
      return;
    }

    const desde = periodoCliques ? Date.now() - periodoCliques * 86400000 : 0;
    const abertos = cliques.filter((c) => !ehBotao(c));
    const doPeriodo = abertos.filter((c) => !desde || new Date(c.data).getTime() >= desde);
    if (!doPeriodo.length) {
      alvo.innerHTML = `<p class="vazio">${abertos.length
        ? "Ninguém abriu vídeo nesse período. Escolha um período maior aqui em cima."
        : "Aqui vai aparecer quais vídeos as pessoas mais abrem no seu portfólio. A contagem começou agora, então os números vão aparecendo conforme as visitas chegam. As suas próprias visitas, logada no painel, não entram."}</p>`;
      return;
    }
    alvo.innerHTML = htmlRanking(doPeriodo);
  }

  // Os 10 vídeos mais abertos de uma lista de cliques, com a barrinha de comparação
  function htmlRanking(doPeriodo) {
    const porChave = {};
    videos.forEach((v) => { const k = idYoutube(v.link) || v.link; if (k) porChave[k] = v; });
    const conta = {};
    doPeriodo.forEach((c) => {
      if (!conta[c.video]) conta[c.video] = { qtd: 0, titulo: c.titulo, video: porChave[c.video] };
      conta[c.video].qtd++;
    });
    const lista = Object.values(conta).sort((a, b) => b.qtd - a.qtd).slice(0, 10);
    const maior = lista[0].qtd;
    const nuncaAbertos = videos.filter(noAr).filter((v) => !conta[idYoutube(v.link) || v.link]).length;

    return `<div class="origens">${lista.map((x, i) => {
      const v = x.video;
      const nome = v ? (v.titulo || v.marca || "Sem título") : (x.titulo || "Vídeo que saiu do site");
      const detalhe = v ? nomeNicho(v.nicho) : "não está mais na lista";
      const largura = Math.round(P.divide(x.qtd, maior) * 100);
      return `<div class="origem-linha">
        <span><b>${i + 1}.</b> ${P.esc(nome)} <span class="mudo pequeno">${P.esc(detalhe)}</span></span>
        <span class="mudo">${P.plural(x.qtd, "vez", "vezes")}</span>
        <span class="origem-trilho"><span style="width:${largura}%"></span></span>
      </div>`;
    }).join("")}</div>
    <p class="mudo pequeno" style="margin-top:12px">${P.plural(doPeriodo.length, "vídeo aberto", "vídeos abertos")} no período.${nuncaAbertos ? ` ${P.plural(nuncaAbertos, "vídeo no ar ainda não foi aberto", "vídeos no ar ainda não foram abertos")} nenhuma vez.` : ""}</p>`;
  }

  /* ---------- Página da Seu Influencer (/si) ----------
     As visitas dessa página têm o endereço terminando em /si. Os vídeos abertos
     lá e os cliques nos dois botões do fim vêm de video_cliques com a mesma página;
     os botões têm o código começando por "botao:". */
  function ehSi(pagina) { return /\/si(\.html)?\/?$/i.test(String(pagina || "")); }
  function ehBotao(c) { return String(c.video || "").startsWith("botao:"); }

  function desenharSi() {
    const alvo = P.$("#pf-si", secao);
    P.$$("#pf-si-periodo [data-dias]", secao).forEach((b) => b.setAttribute("aria-pressed", String(Number(b.dataset.dias) === periodoSi)));

    if (!visitasSi.length) {
      alvo.innerHTML = `<p class="vazio">Aqui vão aparecer as visitas da sua página da Seu Influencer (alannaclara.github.io/portfoliougc/si): quantas marcas abriram, quais vídeos elas assistiram e quantas foram ver o seu portfólio completo. Ainda ninguém abriu. Assim que você colocar esse link no seu perfil de lá, os números começam a aparecer. As suas próprias visitas, logada no painel, não entram.</p>`;
      return;
    }

    const desde = periodoSi ? Date.now() - periodoSi * 86400000 : 0;
    const noPeriodo = (d) => !desde || new Date(d).getTime() >= desde;
    const visitas = visitasSi.filter((v) => noPeriodo(v.data));
    const daPagina = cliques.filter((c) => ehSi(c.pagina) && noPeriodo(c.data));
    const abertos = daPagina.filter((c) => !ehBotao(c));
    const foiPortfolio = daPagina.filter((c) => c.video === "botao:portfolio").length;
    const voltou = daPagina.filter((c) => c.video === "botao:voltar").length;
    const deHoje = visitasSi.filter((v) => P.isoData(new Date(v.data)) === P.hoje()).length;
    const dasVisitas = (n) => (visitas.length ? `${Math.round(P.divide(n, visitas.length) * 100)}% das visitas` : "");
    const celula = (rotulo, valor, sub) => `<div class="numero"><p class="numero-rotulo">${rotulo}</p><p class="numero-valor">${P.esc(valor)}</p>${sub ? `<p class="numero-sub">${P.esc(sub)}</p>` : ""}</div>`;
    // Sem o campo "pagina" no banco, não dá para separar os cliques desta página
    const semPagina = cliques.length && !("pagina" in cliques[0]);

    alvo.innerHTML = `
      <div class="numeros" style="--colunas:5;margin-bottom:16px">
        ${celula("Visitas", P.inteiro(visitas.length))}
        ${celula("Visitas hoje", P.inteiro(deHoje))}
        ${celula("Vídeos abertos", P.inteiro(abertos.length), visitas.length ? `${P.divide(abertos.length, visitas.length).toLocaleString("pt-BR", { maximumFractionDigits: 1 })} por visita` : "")}
        ${celula("Foram pro portfólio completo", P.inteiro(foiPortfolio), dasVisitas(foiPortfolio))}
        ${celula("Voltaram pra Seu Influencer", P.inteiro(voltou), dasVisitas(voltou))}
      </div>
      <div class="duas-colunas">
        <div>
          <p class="numero-rotulo" style="margin-bottom:8px">Visitas dos últimos 14 dias</p>
          ${htmlBarras(contarDias(visitasSi))}
        </div>
        <div>
          <p class="numero-rotulo" style="margin-bottom:8px">Vídeos mais assistidos nesta página</p>
          ${abertos.length ? htmlRanking(abertos) : `<p class="vazio">Ninguém abriu vídeo nesta página no período.</p>`}
        </div>
      </div>
      ${semPagina ? `<p class="mudo pequeno" style="margin-top:12px">Para separar os vídeos e os botões desta página, rode o arquivo video-cliques-pagina.sql no Supabase.</p>` : ""}`;
  }

  /* ---------- Tabela dos vídeos ---------- */
  function linkCurto(url) {
    return String(url || "").replace(/^https?:\/\/(www\.)?/, "").replace(/\?.*$/, "");
  }

  function desenharVideos() {
    const corpo = P.$("#pf-lista", secao);
    if (!videos.length) {
      corpo.innerHTML = `<tr><td colspan="7" class="vazio">Nenhum vídeo ainda. Clique em Adicionar vídeo para colocar o primeiro no site.</td></tr>`;
      return;
    }
    corpo.innerHTML = videos.map((v) => {
      const visivel = v.visivel !== false;
      const titulo = v.titulo || v.marca || "Sem título";
      return `<tr data-id="${P.esc(v.id)}" class="${visivel ? "" : "escondido"}">
        <td><button class="alca" type="button" data-alca aria-label="Mudar a ordem de ${P.esc(titulo)}. Use as setas para cima e para baixo." title="Arraste para mudar a ordem">${P.icone("alca")}</button></td>
        <td><b>${P.esc(titulo)}</b>${P.pilulaExemplo(v)}${v.titulo && v.marca ? `<div class="mudo pequeno">${P.esc(v.marca)}</div>` : ""}</td>
        <td class="curta">${P.esc(nomeNicho(v.nicho))}</td>
        <td class="curta">${P.esc(v.formato)}</td>
        <td class="curta">${v.destaque ? P.pilula(v.destaque, "escuro") : ""}</td>
        <td class="corta">${v.link ? `<a class="link-tabela" href="${P.esc(v.link)}" target="_blank" rel="noopener">${P.esc(linkCurto(v.link))}</a>` : ""}</td>
        <td class="acoes">
          <button class="botao botao-icone" type="button" data-acao="olho" aria-label="${visivel ? "Esconder do site" : "Mostrar no site"}" title="${visivel ? "No site. Clique para esconder" : "Escondido. Clique para mostrar"}">${P.icone(visivel ? "olho" : "olho-fechado")}</button>
          <button class="botao botao-icone" type="button" data-acao="editar" aria-label="Editar" title="Editar">${P.icone("editar")}</button>
          <button class="botao botao-icone" type="button" data-acao="apagar" aria-label="Apagar" title="Apagar">${P.icone("lixo")}</button>
        </td>
      </tr>`;
    }).join("");
  }

  async function aoClicarNaLista(e) {
    const botao = e.target.closest("[data-acao]");
    if (!botao) return;
    const id = botao.closest("tr").dataset.id;
    const video = videos.find((v) => String(v.id) === id);
    if (!video) return;
    const acao = botao.dataset.acao;
    if (acao === "editar") abrirForm(video);
    if (acao === "apagar") {
      if (!confirm(`Apagar o vídeo "${video.titulo || video.marca || "sem título"}"? Ele sai do site também.`)) return;
      const erro = await P.gravar("videos", "apagar", null, video.id);
      if (erro) { P.toast(erro, "erro"); return; }
      P.toast("Vídeo apagado.");
      await carregar();
    }
    if (acao === "olho") {
      const novo = video.visivel === false;
      const erro = await P.gravar("videos", "atualizar", { visivel: novo }, video.id);
      if (erro) { P.toast(erro, "erro"); return; }
      video.visivel = novo;
      P.toast(novo ? "Agora aparece no site." : "Escondido do site.");
      desenharVideos();
      await carregar();
    }
  }

  function abrirForm(video) {
    const v = video || { visivel: true, nicho: "beleza" };
    const opcoesNicho = Object.entries(NICHOS);
    if (v.nicho && !NICHOS[v.nicho]) opcoesNicho.push([v.nicho, nomeNicho(v.nicho)]);
    P.formulario({
      titulo: video ? "Editar vídeo" : "Adicionar vídeo",
      valores: v,
      campos: [
        { nome: "link", rotulo: "Link do vídeo", tipo: "url", obrigatorio: true, largo: true, ajuda: "Link do YouTube (Shorts ou normal) toca dentro do site. Outros links abrem numa aba nova." },
        { nome: "marca", rotulo: "Marca", tipo: "texto" },
        { nome: "titulo", rotulo: "Título", tipo: "texto", ajuda: "Opcional. Vazio, o site mostra o nome da marca." },
        { nome: "nicho", rotulo: "Nicho", tipo: "escolha", opcoes: opcoesNicho },
        { nome: "formato", rotulo: "Tipo de vídeo", tipo: "texto", lista: FORMATOS, ajuda: "Aparece no site embaixo do nome, ex.: Beleza · Review. Escolha da lista ou escreva outro." },
        { nome: "destaque", rotulo: "Destaque", tipo: "texto", largo: true, ajuda: "Ex.: 2,4M views. Aparece como etiqueta no vídeo do site." },
        { nome: "visivel", rotulo: "Mostrar no site", tipo: "marcar", largo: true }
      ],
      aoSalvar: async (dados) => {
        if (video) {
          const erro = await P.gravar("videos", "atualizar", dados, video.id);
          if (erro) return erro;
          P.toast("Vídeo salvo. O site já mostra a mudança.");
        } else {
          const maiorOrdem = videos.reduce((m, x) => Math.max(m, P.num(x.ordem)), 0);
          const erro = await P.gravar("videos", "inserir", { ...dados, ordem: maiorOrdem + 1 });
          if (erro) return erro;
          P.toast("Vídeo adicionado ao site.");
        }
        await carregar();
        return null;
      },
      aoApagar: video ? async () => {
        const erro = await P.gravar("videos", "apagar", null, video.id);
        if (erro) return erro;
        P.toast("Vídeo apagado.");
        await carregar();
        return null;
      } : null
    });
  }

  /* ---------- Arrastar pela alcinha para mudar a ordem ----------
     A linha que você segura acompanha o dedo, e as outras deslizam
     para abrir o espaço. Nada muda de lugar no HTML enquanto você
     arrasta: só quando solta. É isso que deixa o movimento liso.

     As posições são medidas UMA vez, no começo, e em coordenadas da
     página inteira, não da tela. Assim a conta continua certa mesmo
     se a página rolar no meio do arrasto. */
  function prepararArrasto(corpo) {
    let arrasto = null;

    function medir(alca, evento) {
      const linha = alca.closest("tr");
      const linhas = P.$$("tr[data-id]", corpo);
      const de = linhas.indexOf(linha);
      if (de < 0) return null;
      const rolagem = window.scrollY;
      const caixas = linhas.map((l) => {
        const c = l.getBoundingClientRect();
        return { meio: c.top + rolagem + c.height / 2, altura: c.height };
      });
      return {
        alca, linha, linhas, caixas, de, para: de,
        altura: caixas[de].altura,
        inicio: evento.clientY + rolagem
      };
    }

    // Empurra cada linha uma altura para cima ou para baixo, conforme
    // o lugar onde a linha arrastada vai cair.
    function abrirEspaco() {
      const { linhas, de, para, altura } = arrasto;
      linhas.forEach((l, i) => {
        if (i === de) return;
        let desloca = 0;
        if (de < para && i > de && i <= para) desloca = -altura;
        if (de > para && i >= para && i < de) desloca = altura;
        l.style.transform = desloca ? `translateY(${desloca}px)` : "";
      });
    }

    function mover(ev) {
      if (!arrasto) return;
      const agora = ev.clientY + window.scrollY;
      const desloca = agora - arrasto.inicio;
      arrasto.linha.style.transform = `translateY(${desloca}px)`;

      // Rola a página quando o dedo chega perto da borda
      const borda = 90;
      if (ev.clientY < borda) window.scrollBy(0, -14);
      else if (ev.clientY > window.innerHeight - borda) window.scrollBy(0, 14);

      // Onde está o centro da linha arrastada agora
      const centro = arrasto.caixas[arrasto.de].meio + desloca;
      let para = arrasto.de;
      arrasto.caixas.forEach((c, i) => {
        if (i === arrasto.de) return;
        if (i > arrasto.de && centro > c.meio) para = Math.max(para, i);
        if (i < arrasto.de && centro < c.meio) para = Math.min(para, i);
      });
      if (para !== arrasto.para) {
        arrasto.para = para;
        abrirEspaco();
      }
    }

    function soltar() {
      if (!arrasto) return;
      const { alca, linha, linhas, de, para } = arrasto;
      alca.removeEventListener("pointermove", mover);

      // Tira os deslocamentos e só agora mexe de verdade no HTML
      linhas.forEach((l) => { l.style.transform = ""; l.classList.remove("deslizando"); });
      linha.classList.remove("arrastando");
      if (para !== de) {
        const vizinha = linhas[para];
        corpo.insertBefore(linha, para > de ? vizinha.nextSibling : vizinha);
      }
      arrasto = null;
      salvarOrdem();
    }

    corpo.addEventListener("pointerdown", (e) => {
      const alca = e.target.closest("[data-alca]");
      if (!alca || arrasto) return;
      e.preventDefault();
      arrasto = medir(alca, e);
      if (!arrasto) return;
      arrasto.linha.classList.add("arrastando");
      arrasto.linhas.forEach((l) => { if (l !== arrasto.linha) l.classList.add("deslizando"); });
      try { alca.setPointerCapture(e.pointerId); } catch (erro) { /* segue sem captura */ }
      alca.addEventListener("pointermove", mover);
      alca.addEventListener("pointerup", soltar, { once: true });
      alca.addEventListener("pointercancel", soltar, { once: true });
    });
    // Pelo teclado: foco na alcinha e setas para cima ou para baixo
    corpo.addEventListener("keydown", (e) => {
      const alca = e.target.closest("[data-alca]");
      if (!alca || (e.key !== "ArrowUp" && e.key !== "ArrowDown")) return;
      e.preventDefault();
      const linha = alca.closest("tr");
      const vizinha = e.key === "ArrowUp" ? linha.previousElementSibling : linha.nextElementSibling;
      if (!vizinha) return;
      corpo.insertBefore(linha, e.key === "ArrowUp" ? vizinha : vizinha.nextSibling);
      alca.focus();
      salvarOrdem();
    });
  }

  async function salvarOrdem() {
    const ids = P.$$("#pf-lista tr[data-id]", secao).map((tr) => tr.dataset.id);
    const mudancas = [];
    ids.forEach((id, i) => {
      const v = videos.find((x) => String(x.id) === id);
      if (v && P.num(v.ordem) !== i + 1) { v.ordem = i + 1; mudancas.push(v); }
    });
    if (!mudancas.length) return;
    videos.sort((a, b) => P.num(a.ordem) - P.num(b.ordem));
    const erros = (await Promise.all(mudancas.map((v) => P.gravar("videos", "atualizar", { ordem: v.ordem }, v.id)))).filter(Boolean);
    if (erros.length) { P.toast(erros[0], "erro"); await carregar(); return; }
    P.toast("Ordem salva. O site já mostra nessa ordem.");
  }
})();
