/* ============================================================
   365 Dias de Gratidão — app do participante
   ============================================================ */
(function () {
  "use strict";
  const G = window.G365, DIAS = window.DIAS || [], EX = window.EXEMPLO || {};
  const GR = window.GRAT || { jornadas: [], blocos: [], mapa: [] };
  const sb = G.sb, esc = G.esc, ic = G.icone;
  const raiz = document.getElementById("app");

  const S = {
    user: null, perfil: null, config: null,
    conclusoes: new Map(),          // dia -> Date (local) da conclusão
    tela: "carregando", p: {}, pilha: [],
    menu: false,
    login: { aba: "entrar", erro: "", nome: "", usuario: "" },
    timer: { min: 3, secs: 180, run: false, iv: null },
    share: { tab: "v", modelo: 0, parte: 0, chave: "", url: "" },
    dev: "g",                        // "g" = Gratidão, "c" = Casais, "j" = Jovens
    concPrev: new Map(),             // prévia do administrador antes do lançamento (não é salva)
    concCasal: new Map(),            // dia -> Date (local) da conclusão no Casais
    concJov: new Map(),              // dia -> Date (local) da conclusão no devocional jovens
    etapa2: false                    // momento a dois: etapa 1 (orar) ou 2 (agradecer)
  };
  const DC = window.DIAS_CASAL || [], ETAPAS = window.ETAPAS_CASAL || [];
  try { const dv = localStorage.getItem("g365_dev"); if (dv === "c" || dv === "j") S.dev = dv; } catch (e) {}
  const telaInicial = () => (S.dev === "c" ? "c-home" : S.dev === "j" ? "j-home" : "home");

  /* ---------- Devocional jovens: nome e logo provisórios (trocar só aqui) ---------- */
  const MJ = { pre: "devocional diário", nome: "Daily Pulse", menu: "Daily Pulse", sub: "A Palavra que dá vida" };
  let jvClaro = false;
  try { jvClaro = localStorage.getItem("g365_jv_tema") === "claro"; } catch (e) {}
  const logoJ = (t = 40, cls = "") => `<img class="logo-j ${cls}" src="img/jovens/${t <= 60 ? "logo-mini" : "logo-256"}.jpg" width="${t}" height="${t}" alt="">`;
  const JV = () => window.JOVENS || { dias: [], jornadas: [], blocos: [] };
  let jovensPromessa = null;
  function carregarJovens() {
    if (window.JOVENS) return Promise.resolve();
    if (!jovensPromessa) jovensPromessa = new Promise((ok, falha) => {
      const sc = document.createElement("script");
      sc.src = "js/dados-jovens.js"; sc.onload = () => ok(); sc.onerror = () => { jovensPromessa = null; falha(new Error("dados")); };
      document.head.appendChild(sc);
    });
    return jovensPromessa;
  }

  /* ---------- Tamanho do texto ---------- */
  const ESCALAS = [0.92, 1, 1.12, 1.26];
  let tam = 1;
  try { const t = parseInt(localStorage.getItem("g365_tam"), 10); if (t >= 0 && t <= 3) tam = t; } catch (e) {}
  const aplicarTam = () => { document.documentElement.style.setProperty("--k", ESCALAS[tam]); try { localStorage.setItem("g365_tam", String(tam)); } catch (e) {} };
  aplicarTam();

  /* ============================================================
     Regras do percurso
     ============================================================ */
  function C() {
    const hoje = G.hoje();
    const lanc = G.dataISO(S.config.data_lancamento);
    const antes = hoje < lanc;
    // antes do lançamento o administrador vê uma prévia dos dias já escritos (nada é salvo)
    const previa = antes && !!S.perfil.is_admin;
    const pre = antes && !previa;
    const conc = previa ? S.concPrev : S.conclusoes;
    const criado = G.dataLocalDeTimestamp(S.perfil.criado_em);
    const grupo = criado < lanc;
    let primeiro = null;
    conc.forEach((d) => { if (!primeiro || d < primeiro) primeiro = d; });
    const inicio = previa ? (primeiro || hoje) : grupo ? lanc : primeiro;
    const base = inicio || hoje;
    const liberado = previa ? DIAS.length : pre ? 0 : inicio ? Math.min(365, Math.max(1, G.diasEntre(inicio, hoje) + 1)) : 1;
    const feito = (n) => conc.has(n);
    const nF = conc.size;
    let card = Math.max(1, liberado);
    for (let d = 1; d <= liberado; d++) { if (!feito(d)) { card = d; break; } }
    let seq = 0, j = previa ? card - (feito(card) ? 0 : 1) : feito(liberado) ? liberado : liberado - 1;
    while (j >= 1 && feito(j)) { seq++; j--; }
    const link = (S.config.link_cadastro || "").trim() || (location.origin + location.pathname.replace(/[^/]*$/, ""));
    const temTexto = (n) => !!DIAS[n - 1];
    const aguardando = !pre && liberado >= 1 && !feito(card) && !temTexto(card);
    const jornada = (n) => GR.jornadas.find((x) => n >= x.ini && n <= x.fim) || GR.jornadas[0];
    const podeAbrir = (n) => !pre && n >= 1 && n <= liberado && temTexto(n) && (feito(n) || n === card);
    return { hoje, lanc, pre, previa, grupo, inicio, base, liberado, hojeN: liberado, feito, nF, card, seq, link,
      aguardando, temTexto, jornada, podeAbrir, dataDia: (n) => G.somarDias(base, n - 1) };
  }

  /* ---------- Regras do Casais: começa quando quiser, um dia por dia ---------- */
  function CC() {
    const hoje = G.hoje();
    const lanc = S.config.casal_lancamento ? G.dataISO(S.config.casal_lancamento) : hoje;
    // o administrador vê o Casais como já lançado (para revisar os dias antes da data)
    const pre = hoje < lanc && !S.perfil.is_admin;
    let inicio = null;
    S.concCasal.forEach((d) => { if (!inicio || d < inicio) inicio = d; });
    const lib = pre ? 0 : inicio ? Math.min(365, Math.max(1, G.diasEntre(inicio, hoje) + 1)) : 1;
    const liberado = Math.min(lib, DC.length);
    const feito = (n) => S.concCasal.has(n);
    const nF = S.concCasal.size;
    let card = Math.max(1, liberado);
    for (let d = 1; d <= liberado; d++) { if (!feito(d)) { card = d; break; } }
    const etapa = (n) => ETAPAS.find((e) => n >= e.ini && n <= e.fim) || ETAPAS[0];
    return { hoje, lanc, pre, inicio, liberado, hojeN: lib, feito, nF, card, etapa, aguardando: lib > DC.length && card > DC.length };
  }

  /* ---------- Regras do devocional jovens: começa quando quiser, um dia por dia ---------- */
  function CJ() {
    const hoje = G.hoje(), J = JV(), total = J.dias.length || 365;
    const lanc = S.config.jovens_lancamento ? G.dataISO(S.config.jovens_lancamento) : hoje;
    const pre = hoje < lanc && !S.perfil.is_admin;
    let inicio = null;
    S.concJov.forEach((d) => { if (!inicio || d < inicio) inicio = d; });
    const lib = pre ? 0 : inicio ? Math.min(365, Math.max(1, G.diasEntre(inicio, hoje) + 1)) : 1;
    const liberado = Math.min(lib, total);
    const feito = (n) => S.concJov.has(n);
    const nF = S.concJov.size;
    let card = Math.max(1, liberado);
    for (let d = 1; d <= liberado; d++) { if (!feito(d)) { card = d; break; } }
    let seq = 0, j = feito(liberado) ? liberado : liberado - 1;
    while (j >= 1 && feito(j)) { seq++; j--; }
    const jornada = (n) => J.jornadas.find((x) => n >= x.ini && n <= x.fim) || J.jornadas[0];
    return { hoje, lanc, pre, inicio, liberado, hojeN: lib, feito, nF, card, seq, jornada };
  }

  /* ============================================================
     Navegação (com suporte ao botão voltar do Android)
     ============================================================ */
  function ir(tela, p = {}, opts = {}) {
    pararTimer();
    if (opts.raiz) S.pilha = [];
    else if (S.tela && !["login", "carregando"].includes(S.tela)) S.pilha.push({ tela: S.tela, p: S.p });
    S.tela = tela; S.p = p; S.menu = false;
    try { history.pushState({ g: Date.now() }, ""); } catch (e) {}
    render(true);
  }
  function voltar() { history.back(); }
  window.addEventListener("popstate", () => {
    if (!S.user) return;
    pararTimer();
    if (S.menu) { S.menu = false; render(); return; }
    const ant = S.pilha.pop();
    if (ant) { S.tela = ant.tela; S.p = ant.p; }
    else S.tela = telaInicial(), S.p = {};
    render(true);
  });

  /* ============================================================
     Dados
     ============================================================ */
  async function carregarConfigPublica() {
    const { data } = await sb.from("config").select("*").eq("id", 1).maybeSingle();
    S.config = data || { data_lancamento: "2027-01-01", cadastro_aberto: true, mostrar_exemplo: true, link_cadastro: "", convite_titulo: "", convite_msg: "", whatsapp_suporte: "5544984373004" };
  }
  async function carregarTudo() {
    const [cfg, perfil, prog] = await Promise.all([
      sb.from("config").select("*").eq("id", 1).maybeSingle(),
      sb.from("perfis").select("*").eq("id", S.user.id).maybeSingle(),
      sb.from("progresso").select("dia, concluido_em").eq("user_id", S.user.id)
    ]);
    if (cfg.data) S.config = cfg.data;
    S.perfil = perfil.data || { id: S.user.id, nome: (S.user.user_metadata || {}).nome || "", usuario: (S.user.user_metadata || {}).usuario || "", criado_em: S.user.created_at, is_admin: false };
    S.conclusoes = new Map();
    (prog.data || []).forEach((r) => S.conclusoes.set(r.dia, G.dataLocalDeTimestamp(r.concluido_em)));
    S.concCasal = new Map();
    if (S.perfil.acesso_casal) {
      try {
        const pc = await sb.from("progresso_casal").select("dia, concluido_em").eq("user_id", S.user.id);
        (pc.data || []).forEach((r) => S.concCasal.set(r.dia, G.dataLocalDeTimestamp(r.concluido_em)));
      } catch (e) {}
    } else if (S.dev === "c") S.dev = "g";
    S.concJov = new Map();
    if (S.perfil.acesso_jovens) {
      try {
        const [pj] = await Promise.all([
          sb.from("progresso_jovens").select("dia, concluido_em").eq("user_id", S.user.id),
          carregarJovens()
        ]);
        (pj.data || []).forEach((r) => S.concJov.set(r.dia, G.dataLocalDeTimestamp(r.concluido_em)));
      } catch (e) { if (S.dev === "j" && !window.JOVENS) S.dev = "g"; }
    } else if (S.dev === "j") S.dev = "g";
    sb.rpc("registrar_acesso").then(() => {}, () => {});
  }

  /* ============================================================
     Pedaços de interface
     ============================================================ */
  const selo = (cls = "") => `<span class="selo ${cls}">${ic("folha", cls === "p" ? 15 : cls === "g" ? 28 : 18)}</span>`;
  const cab = (titulo) => `<header class="cab"><button class="btn-icone" data-acao="voltar" aria-label="Voltar">${ic("voltar", 22)}</button><strong>${esc(titulo)}</strong>${selo("p")}</header>`;
  const nav = (ativo) => { const px = S.dev === "c" ? "c-" : S.dev === "j" ? "j-" : ""; return `<nav class="nav" aria-label="Navegação principal">
      <button class="${ativo === "home" ? "ativo" : ""}" data-acao="${px}nav-home">${ic("casa", 22, 1.7)}Início</button>
      <button class="${ativo === "dev" ? "ativo" : ""}" data-acao="${px}nav-hoje">${ic("livro", 22, 1.7)}Hoje</button>
      <button class="${ativo === "prog" ? "ativo" : ""}" data-acao="${px}nav-prog">${ic("bussola", 22, 1.7)}Progresso</button>
    </nav>`; };
  const BROTO = (t = 18) => `<svg width="${t}" height="${t}" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M12 21v-9"/><path d="M12 15c0-4-3-6.5-7.5-6.5 0 4.2 3 6.5 7.5 6.5z"/><path d="M12 12c0-4.6 3.4-7.5 8-7.5 0 4.8-3.4 7.5-8 7.5z"/><path d="M8.5 21h7"/></svg>`;
  const seloC = (cls = "") => `<span class="selo ${cls}">${BROTO(cls === "p" ? 17 : 21)}</span>`;
  const cabC = (titulo) => `<header class="cab"><button class="btn-icone" data-acao="voltar" aria-label="Voltar">${ic("voltar", 22)}</button><strong>${esc(titulo)}</strong>${seloC("p")}</header>`;
  const SOL = `<svg width="21" height="21" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"><circle cx="12" cy="12" r="4.2"/><path d="M12 2.5v2.2M12 19.3v2.2M4.6 4.6l1.6 1.6M17.8 17.8l1.6 1.6M2.5 12h2.2M19.3 12h2.2M4.6 19.4l1.6-1.6M17.8 6.2l1.6-1.6"/></svg>`;
  const LUA = `<svg width="21" height="21" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M20.5 14.2A8.5 8.5 0 1 1 9.8 3.5a6.8 6.8 0 0 0 10.7 10.7z"/></svg>`;
  const cabJ = (titulo) => `<header class="cab"><button class="btn-icone" data-acao="voltar" aria-label="Voltar">${ic("voltar", 22)}</button><strong>${esc(titulo)}</strong>${logoJ(32)}</header>`;
  const regua = (nF, clara) => {
    const pct = nF / 365 * 100;
    return `<div class="regua ${clara ? "clara" : ""}">
      <span class="bolha" style="left: clamp(0px, calc(${pct.toFixed(2)}% - 26px), calc(100% - 52px))">${G.pctTxt(nF)}</span>
      <div class="trilho" role="progressbar" aria-label="Percurso concluído" aria-valuenow="${Math.round(pct)}" aria-valuemin="0" aria-valuemax="100"><i style="width: ${pct.toFixed(2)}%"></i></div>
    </div>`;
  };
  const tamCtrl = () => `<div class="tam-ctrl"><button data-acao="tam-menos" aria-label="Diminuir texto">A−</button><span>Tamanho do texto</span><button class="mais" data-acao="tam-mais" aria-label="Aumentar texto">A+</button></div>`;

  function saudacao() {
    const h = new Date().getHours();
    if (h >= 5 && h < 12) return ["Bom dia", "Um pequeno momento para reconhecer a bondade de Deus antes que o dia comece."];
    if (h >= 12 && h < 18) return ["Boa tarde", "Um pequeno momento para reconhecer a bondade de Deus neste dia."];
    return ["Boa noite", "Um pequeno momento para reconhecer a bondade de Deus neste dia."];
  }

  /* ============================================================
     Telas
     ============================================================ */
  // Se a pessoa digitar um e-mail no campo de usuário, usamos só a parte antes do @
  function usuarioDe(v) {
    let u = String(v || "").trim();
    if (u.includes("@")) u = u.split("@")[0];
    return G.normalizarUsuario(u).replace(/[^a-z0-9._]/g, "");
  }
  function avisoUsuario(v) {
    const raw = String(v || "").trim();
    if (!raw) return "";
    const u = usuarioDe(raw);
    if (raw.includes("@")) return u ? `Não precisa de e-mail. Vamos usar só: <b>${esc(u)}</b>` : "Não precisa de e-mail: crie um apelido, por exemplo jhony.";
    if (u !== raw) return `Seu usuário vai ficar assim: <b>${esc(u)}</b>`;
    return "";
  }

  function telaLogin() {
    const L = S.login, criar = L.aba === "criar", aberto = !S.config || S.config.cadastro_aberto !== false;
    return `<section class="login">
      <div class="login-topo">
        ${selo("g")}
        <span class="kicker">um tempo para</span>
        <h1 class="titulo">365 dias<br><em>de gratidão</em></h1>
        <p class="aux">Todos os dias, alguns minutos para agradecer a Deus.</p>
      </div>
      <div class="abas" role="tablist">
        <button role="tab" class="${criar ? "" : "ativo"}" data-acao="aba-entrar">Entrar</button>
        <button role="tab" class="${criar ? "ativo" : ""}" data-acao="aba-criar">Criar conta</button>
      </div>
      <form class="form" id="form-login" novalidate>
        ${criar && !aberto ? `<p class="dica">Os cadastros estão fechados no momento.</p>` : `
        ${criar ? `<div class="aviso-cad">${ic("brilho", 16)}<p>Aqui <b>não usa e-mail</b>. Você escolhe um <b>usuário</b> (um apelido) e uma <b>senha</b>. Anote os dois: é com eles que você entra depois.</p></div>` : ""}
        ${criar ? `<label class="campo">Seu nome<input id="in-nome" type="text" maxlength="40" autocomplete="name" placeholder="ex.: Jhony" value="${esc(L.nome)}"><small class="ajuda">Como você quer ser chamado no app.</small></label>` : ""}
        <label class="campo">Usuário<input id="in-usuario" type="text" maxlength="60" autocomplete="${criar ? "off" : "username"}" autocapitalize="none" autocorrect="off" spellcheck="false" placeholder="${criar ? "ex.: jhony" : "o usuário que você criou"}" value="${esc(L.usuario)}">
          <small class="ajuda">${criar ? "Um apelido para entrar, sem espaço. <b>Não é o seu e-mail.</b>" : "É o usuário que você criou no cadastro, <b>não o e-mail</b>."}</small>
          <small class="ajuda alerta" id="aviso-usuario"${avisoUsuario(L.usuario) ? "" : " hidden"}>${avisoUsuario(L.usuario)}</small></label>
        <label class="campo">Senha<input id="in-senha" type="password" minlength="6" autocomplete="${criar ? "new-password" : "current-password"}" placeholder="${criar ? "crie uma senha" : "a senha que você criou"}">
          <small class="ajuda">${criar ? "Pelo menos 6 letras ou números." : "A mesma senha que você criou no cadastro."}</small></label>
        <label class="ver-senha"><input type="checkbox" id="ver-senha"> Mostrar senha</label>
        ${L.erro ? `<p class="erro" role="alert">${esc(L.erro)}</p>` : ""}
        <button class="btn-verde" type="submit" id="btn-entrar">${criar ? "Criar conta e começar" : "Entrar"}</button>
        <p class="dica">${criar ? "Sem aprovação: a conta já fica pronta para usar." : "Seu progresso fica salvo na sua conta, em qualquer aparelho."}</p>
        ${criar ? `<div class="depois-cad"><strong>E depois?</strong><p>Ao criar a conta, você já entra direto no app. Nas próximas vezes, toque em <b>Entrar</b> e use o mesmo usuário e a mesma senha.</p>
          <p class="ex-cad">Exemplo:<br>Usuário: <b>jhony</b><br>Senha: <b>a que você criou</b></p></div>` : ""}
        ${criar ? "" : `<button type="button" class="btn-texto" data-acao="esqueci" style="margin:-4px auto 0;color:var(--verde);font-weight:700;text-decoration:underline;text-underline-offset:3px">Esqueci minha senha</button>`}`}
      </form>
      <p class="credito">Desenvolvido por Jhony Beraldo</p>
    </section>`;
  }

  function telaHome() {
    const c = C(), [sd, sdTxt] = saudacao();
    let card;
    if (c.pre) {
      const faltam = G.diasEntre(c.hoje, c.lanc);
      card = `<section class="card-verde" aria-label="Lançamento do plano">
        <span class="deco"></span>
        <span class="card-tag">${ic("brilho", 15)} O PLANO COMEÇA EM ${G.fmtNum(c.lanc)}</span>
        <div class="contagem"><strong>${faltam}</strong><span>${faltam === 1 ? "dia para começarmos" : "dias para começarmos"}</span></div>
        <p>Sua conta já está pronta. Enquanto isso, conheça como será cada dia.</p>
        ${S.config.mostrar_exemplo !== false ? `<button class="btn-prim largo" data-acao="exemplo">Fazer um dia de teste ${ic("seta", 18)}</button>` : ""}
        <button class="btn-claro-borda" data-acao="convite">${ic("enviar", 18)} Convidar amigos</button>
      </section>`;
    } else if (c.aguardando) {
      const m = GR.mapa[c.card - 1] || {};
      card = `<section class="card-verde" aria-label="Devocional">
        <span class="deco"></span>
        <div class="card-topo"><span class="card-tag">${ic("brilho", 15)} DIA ${c.card}</span></div>
        <h2 class="gd-card-tit">${esc(m.t || "")}</h2>
        <p style="margin-top:12px">Este dia está sendo preparado com carinho. Volte em breve para continuar o seu caminho.</p>
        <div class="percurso"><span>${ic("chama", 16)} ${c.nF}º dia do percurso</span><span>${c.nF} / 365</span></div>
        ${regua(c.nF)}
      </section>`;
    } else {
      const n = c.card, d = DIAS[n - 1], jr = c.jornada(n), feitoCard = c.feito(n);
      const btn = feitoCard ? "Reler o devocional" : n === c.hojeN ? "Ler o devocional de hoje" : `Ler o devocional do Dia ${n}`;
      card = `<section class="card-verde" aria-label="Devocional">
        <span class="deco"></span>
        <div class="card-topo"><span class="card-tag">${ic("brilho", 15)} DIA ${n}${n === c.hojeN && !c.previa ? " · HOJE" : ""}</span>${c.previa ? "" : `<span class="card-data">${G.fmtCurta(c.dataDia(n))}</span>`}</div>
        <div class="gd-card-jor">JORNADA ${jr.n} · ${esc(jr.nome.toUpperCase())}</div>
        <h2 class="gd-card-tit">${esc(d.t)}</h2>
        <cite class="card-ref">${esc(d.ref)}</cite>
        <button class="btn-prim" data-acao="abrir-dia" data-dia="${n}">${btn} ${ic("seta", 18)}</button>
        <div class="percurso"><span>${ic("chama", 16)} ${c.nF}º dia do percurso</span><span>${c.nF} / 365</span></div>
        ${regua(c.nF)}
      </section>`;
    }
    const faixaPrevia = c.previa ? `<p class="faixa ouro">${ic("brilho", 16)} Prévia do administrador: os dias já escritos abrem antes de ${G.fmtNum(c.lanc)}. Nada é salvo no seu percurso.</p>` : "";
    return `<header class="topo-inicio">
        <div class="marca">${selo()}<div><small>um tempo para</small><strong>365 dias de gratidão</strong></div></div>
        <button class="btn-icone" data-acao="menu" aria-label="Abrir menu">${ic("menu", 22)}</button>
      </header>
      <div class="rolagem">
        <section class="saudacao">
          <span class="kicker">${esc(G.fmtLonga(c.hoje))}</span>
          <h1 class="titulo">${sd},<br><em>vamos agradecer?</em></h1>
          <p class="aux">${sdTxt}</p>
        </section>
        ${S.boasVindas ? `<section class="boas-vindas" role="status">
          <strong>${ic("check", 18, 2.4)} Sua conta está pronta!</strong>
          <p>Nas próximas vezes, toque em <b>Entrar</b> e use o usuário <b>${esc(S.boasVindas)}</b> e a senha que você criou. Vale anotar.</p>
          <button class="btn-texto" data-acao="bv-ok">Entendi</button></section>` : ""}
        ${faixaPrevia}
        ${card}
        <section class="frase-rodape"><span class="circ">${ic("coracao", 16)}</span><p>“A gratidão muda o modo como enxergamos o dia que recebemos.”</p></section>
      </div>
      ${nav("home")}
      ${S.menu ? telaMenu() : ""}`;
  }

  function telaMenu() {
    return `<div class="veu" data-acao="menu-fechar"></div>
      <div class="folha" role="dialog" aria-label="Menu">
        <div class="quem"><span class="avatar">${ic("pessoa", 22)}</span><div><strong>${esc(S.perfil.nome || S.perfil.usuario)}</strong><span>@${esc(S.perfil.usuario)}</span></div></div>
        ${S.perfil.acesso_casal || S.perfil.acesso_jovens ? `<div class="grupo-dev"><small>Meus devocionais</small>
          <button class="dev-op og ${S.dev === "g" ? "on" : ""}" data-acao="dev-g"><span class="b g">${ic("folha", 18)}</span>365 dias de gratidão${S.dev === "g" ? `<span class="ok">aberto</span>` : ""}</button>
          ${S.perfil.acesso_casal ? `<button class="dev-op ${S.dev === "c" ? "on" : ""}" data-acao="dev-c"><span class="b c">${BROTO(18)}</span>365 dias para construir a dois${S.dev === "c" ? `<span class="ok">aberto</span>` : ""}</button>` : ""}
          ${S.perfil.acesso_jovens ? `<button class="dev-op ${S.dev === "j" ? "on" : ""}" data-acao="dev-j"><span class="b j">${logoJ(26)}</span>${esc(MJ.menu)}${S.dev === "j" ? `<span class="ok">aberto</span>` : ""}</button>` : ""}</div>` : ""}
        <button class="opcao" data-acao="${S.dev === "c" ? "c-nav-prog" : S.dev === "j" ? "j-nav-prog" : "nav-prog"}">Meu percurso</button>
        ${S.perfil.is_admin ? `<button class="opcao" data-acao="painel">Painel master</button>` : ""}
        <button class="opcao sair" data-acao="sair">Sair da conta</button>
        <button class="btn-texto" data-acao="menu-fechar">Fechar</button>
        <p class="credito">Desenvolvido por Jhony Beraldo</p>
      </div>`;
  }

  const inlG = (t) => esc(t).replace(/\*\*(.+?)\*\*/g, "<b>$1</b>").replace(/(^|[^*])\*([^*\s][^*]*?)\*(?!\*)/g, "$1<i>$2</i>");
  const parG = (lista, cls = "leitura") => (lista || []).map((t) => `<p class="${cls}">${inlG(t)}</p>`).join("");
  const SETA_D = `<svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M5 12h14"/><path d="m13 6 6 6-6 6"/></svg>`;
  const CRUZ = `<svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round"><path d="M12 3v18"/><path d="M6 8.5h12"/></svg>`;
  const MAOS = `<svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="M11 21V9.5L8.6 4.2a1.3 1.3 0 0 0-2.4 1l1.3 5.3L4.6 14a2 2 0 0 0-.4 2.2L6 21"/><path d="M13 21V9.5l2.4-5.3a1.3 1.3 0 0 1 2.4 1l-1.3 5.3 2.9 3.5a2 2 0 0 1 .4 2.2L18 21"/></svg>`;

  // As 11 seções do padrão editorial, na ordem oficial.
  function diaGratidao(d) {
    return `
      <section class="secao gd-abre"><span class="rotulo">Onde estamos na jornada?</span>${parG(d.onde)}</section>
      <section class="bloco-verso gd-verso">
        <span class="rotulo">Texto bíblico</span>
        <div class="aspas-g">“</div>
        <p>${esc(d.v)}</p>
        <div class="verso-rodape"><cite>— ${esc(d.ref)} · NVI</cite><button class="btn-pilula" data-acao="compartilhar" data-tab="v" aria-label="Compartilhar versículo">${ic("enviar", 16)} Compartilhar</button></div>
      </section>
      <div class="gd-explic">${parG(d.explic)}</div>
      <section class="secao"><span class="rotulo">Reflexão</span>${parG(d.reflexao)}</section>
      <section class="gd-verdade"><span class="rotulo">A verdade profunda</span>${parG(d.verdade, "gd-verdade-p")}<div class="bloco-share"><button class="btn-pilula" data-acao="compartilhar" data-tab="d" aria-label="Compartilhar a verdade profunda">${ic("enviar", 16)} Compartilhar</button></div></section>
      <section class="secao gd-evang"><span class="rotulo"><span class="gd-ic">${CRUZ}</span>A resposta do Evangelho</span>${parG(d.evangelho)}<div class="bloco-share"><button class="btn-pilula" data-acao="compartilhar" data-tab="g" aria-label="Compartilhar a resposta do Evangelho">${ic("enviar", 16)} Compartilhar</button></div></section>
      <section class="caixa-exemplo gd-vida"><span class="ic">${ic("coracao", 18)}</span><div><span class="rotulo">Na vida real</span>${parG(d.vida, "")}</div></section>
      <section class="gd-pergunta"><small>Uma pergunta para levar consigo</small><p>${inlG(d.pergunta)}</p></section>
      <section class="gd-pratica"><span class="rotulo"><span class="gd-ic">${ic("check", 16, 2.4)}</span>Prática do dia</span>${parG(d.pratica, "")}</section>
      <section class="secao sem-linha gd-ora"><span class="rotulo"><span class="gd-ic">${MAOS}</span>Oração</span>${parG(d.oracao, "gd-oracao")}</section>
      <section class="gd-frase"><span class="rotulo">Frase para guardar</span><p>${inlG(d.frase)}</p><div class="bloco-share"><button class="btn-pilula" data-acao="compartilhar" data-tab="t" aria-label="Compartilhar a frase para guardar">${ic("enviar", 16)} Compartilhar</button></div></section>
      <section class="gd-prox"><span class="rotulo"><span class="gd-ic">${SETA_D}</span>Para onde estamos indo?</span>${parG(d.proximo, "")}</section>`;
  }

  function telaDev() {
    const c = C(), n = S.p.dia, d = DIAS[n - 1];
    if (!d) return telaHome();
    const leitura = c.feito(n), jr = c.jornada(n), bl = GR.blocos.find((x) => n >= x.ini && n <= x.fim);
    const titulo = leitura ? `Reler · Dia ${n}` : n === c.hojeN && !c.previa ? "Devocional de hoje" : `Devocional do Dia ${n}`;
    return `${cab(titulo)}
      <div class="rolagem">
        ${c.previa ? `<p class="faixa ouro">${ic("brilho", 16)} Prévia do administrador: nada é salvo.</p>` : ""}
        <span class="gd-tag">Jornada ${jr.n} · ${esc(jr.nome)}</span>
        <div class="dia-cab"><span>Dia ${n}</span><strong>${c.previa ? "de 365" : G.fmtNum(c.dataDia(n))}</strong></div>
        ${leitura ? `<p class="faixa ok">${ic("check", 17, 2.4)} Dia concluído · modo de leitura</p>` : ""}
        <h1 class="gd-titulo">${esc(d.t)}</h1>
        ${bl ? `<span class="gd-bloco">${esc(bl.nome)}</span>` : ""}
        <article class="gd-dia">${diaGratidao(d)}</article>
        ${leitura ? "" : `<button class="btn-prim largo gd-concluir" data-acao="concluir">${ic("check", 20, 2.4)} Concluí o dia ${n}</button>`}
        <button class="btn-sec" style="margin-top:10px" data-acao="compartilhar">${ic("enviar", 18)} Compartilhar no Instagram ou WhatsApp</button>
        ${tamCtrl()}
      </div>
      ${nav("dev")}`;
  }

  function telaExemplo() {
    const c = C(), leitura = !!S.p.leitura;
    return `${cab(leitura ? "Reler · Dia de teste" : "Dia de teste")}
      <div class="rolagem">
        ${leitura ? `<p class="faixa ok">${ic("check", 17, 2.4)} Dia concluído · modo de leitura</p>` : `<p class="faixa ouro">${ic("brilho", 16)} Dia de teste, só para você conhecer. A partir de ${G.fmtNum(c.lanc)}, cada dia concluído fica salvo no seu percurso.</p>`}
        <div class="dia-cab"><span>Dia de teste</span><strong>antes do Dia 1</strong></div>
        <h1 class="gd-titulo">${esc(EX.t)}</h1>
        <article class="gd-dia">${diaGratidao(EX)}</article>
        ${leitura ? "" : `<button class="btn-prim largo gd-concluir" data-acao="concluir-teste">${ic("check", 20, 2.4)} Concluí o dia de teste</button>`}
        <button class="btn-sec" style="margin-top:10px" data-acao="compartilhar" data-tab="v">${ic("enviar", 18)} Compartilhar no Instagram ou WhatsApp</button>
        ${tamCtrl()}
      </div>
      ${nav("dev")}`;
  }

  function telaProg() {
    const real = C(), teste = !!S.p.teste;
    const c = teste ? Object.assign({}, real, { pre: false, nF: 1, seq: 1, card: 2, liberado: 1, feito: (n) => n === 1 }) : real;
    const nF = c.nF, atual = c.jornada(Math.min(c.card, 365));
    const seqTxt = c.seq > 1 ? `${c.seq} dias seguidos` : c.seq === 1 ? "1 dia seguido" : nF ? "recomece hoje, sem pressa" : "comece no seu ritmo, sem pressa";
    const linhas = GR.jornadas.map((jr) => {
      const total = jr.fim - jr.ini + 1;
      let feitos = 0; for (let n = jr.ini; n <= jr.fim; n++) if (c.feito(n)) feitos++;
      const completo = feitos === total, eAtual = jr.n === atual.n && !c.pre, futuro = jr.n > atual.n || c.pre;
      return `<button class="mes gd-jor ${eAtual ? "atual" : ""} ${futuro ? "futuro" : ""}" data-acao="jornada" data-j="${jr.n}" data-teste="${teste ? 1 : ""}" aria-label="Jornada ${jr.n}, ${esc(jr.nome)}: ${feitos} de ${total} dias">
          <span class="gd-jor-n">${jr.n}</span><span class="gd-jor-tx"><b>${esc(jr.nome)}</b><span class="barra"><i style="width:${(feitos / total * 100).toFixed(1)}%"></i></span></span>
          <span class="qtd ${completo ? "" : "n"}">${completo ? ic("folha", 17, 2) : `${feitos} de ${total}`}</span>
          <span class="chev">${ic("seta", 16, 2)}</span></button>`;
    }).join("");
    const feitoAgora = S.p.feitoDia;
    return `${cab("Meu percurso")}
      <div class="rolagem" style="padding-top:28px">
        ${teste ? `<p class="faixa ouro">${ic("brilho", 16)} Simulação do dia de teste. A partir de ${G.fmtNum(real.lanc)}, seus dias concluídos ficam salvos aqui.</p>` : ""}
        ${c.previa ? `<p class="faixa ouro">${ic("brilho", 16)} Prévia do administrador: nada é salvo.</p>` : ""}
        <section>
          <span class="kicker">um dia de cada vez</span>
          <h1 class="titulo m">Seu caminho<br><em>de gratidão.</em></h1>
          <p class="aux" style="margin-bottom:22px">Você está construindo uma memória diária da bondade de Deus.</p>
          <div class="prog-topo">
            <div><div class="prog-num"><strong>${nF}</strong><span>/ 365 dias</span></div><span class="fase">${G.faseArvore(nF)}</span></div>
            <button class="arvore-btn" data-acao="arvore" data-teste="${teste ? 1 : ""}" aria-label="Ver minha árvore da gratidão">${G.arvoreSVG(nF, "pt", 112)}</button>
          </div>
          ${regua(nF, true)}
        </section>
        <section class="constancia"><span class="ic">${ic("chama", 20)}</span><div><small>constância</small><strong>${seqTxt}</strong></div>${c.seq > 0 ? `<span class="mais">continue assim</span>` : ""}</section>
        ${feitoAgora ? `<p class="concluido-msg">${ic("check", 18, 2.4)} ${teste ? "Dia de teste marcado como concluído" : `Dia ${feitoAgora} marcado como concluído`}</p>
          <button class="btn-prim largo" style="margin-top:10px" data-acao="compartilhar" ${teste ? 'data-tab="v"' : `data-dia="${feitoAgora}"`}>${ic("enviar", 18)} Compartilhar meu dia</button>` : ""}
        <section class="meses">
          <div class="meses-cab"><div><span class="kicker claro">12 jornadas · 365 dias</span><h2>Sumário da caminhada</h2></div><span style="color:#DDB97A">${ic("folha", 22)}</span></div>
          <div style="margin-top:14px">${linhas}</div>
          <p>Toque em uma jornada para ver o tema e o texto de todos os dias. Os dias concluídos podem ser relidos.</p>
        </section>
        <section class="lembranca"><span class="kicker">uma lembrança para levar</span><p>“Bom é render graças ao Senhor.”</p><cite>Salmos 92:1</cite></section>
      </div>
      ${nav("prog")}`;
  }

  // Sumário de uma jornada: todos os dias (título e referência), separados por bloco.
  function telaJornada() {
    const real = C(), teste = !!S.p.teste;
    const c = teste ? Object.assign({}, real, { pre: false, card: 2, liberado: 1, feito: (n) => n === 1, podeAbrir: () => false }) : real;
    const jr = GR.jornadas.find((x) => x.n === S.p.j) || GR.jornadas[0];
    const cad = `<svg width="17" height="17" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><rect x="5" y="11" width="14" height="10" rx="2.5"/><path d="M8 11V8a4 4 0 0 1 8 0v3"/></svg>`;
    let feitos = 0, corpo = "", blocoAtual = 0;
    for (let n = jr.ini; n <= jr.fim; n++) {
      const m = GR.mapa[n - 1]; if (!m) continue;
      if (m.b !== blocoAtual) { blocoAtual = m.b; const bl = GR.blocos.find((x) => x.n === m.b); corpo += `<h3 class="gd-bloco-tit">${esc(bl ? bl.nome : "")}</h3>`; }
      const ok = c.feito(n), abre = c.podeAbrir(n), agora = abre && !ok;
      if (ok) feitos++;
      const est = ok ? "concluído · toque para reler" : agora ? "liberado · leia hoje" : "";
      corpo += `<button class="item-dia ${ok ? "ok" : agora ? "agora" : "bloq"}" data-acao="abrir-dia" data-dia="${n}" aria-label="Dia ${n}, ${esc(m.t)}${est ? ": " + est : ""}">
            <span class="num"><small>DIA</small><b>${n}</b></span>
            <span class="tx"><strong>${esc(m.t)}</strong><span>${esc(m.r)}${est ? " · " + est : ""}</span></span>
            <span class="gd-chev">${abre ? ic("seta", 18, 2) : cad}</span></button>`;
    }
    const total = jr.fim - jr.ini + 1;
    return `${cab(`Jornada ${jr.n}`)}
      <div class="rolagem" style="padding-top:24px">
        <span class="kicker">dias ${jr.ini} a ${jr.fim} · ${feitos} de ${total} concluídos</span>
        <h1 class="titulo m" style="margin-bottom:18px"><em>${esc(jr.nome)}</em></h1>
        <div class="lista-dias">${corpo}</div>
      </div>
      ${nav("prog")}`;
  }

  function telaArvore() {
    const c = C(), n = S.p.teste ? 1 : c.nF;
    return `${cab("Minha árvore")}
      <div class="rolagem" style="padding-top:22px">
        <span class="kicker">árvore da gratidão</span>
        <h1 class="titulo m" style="margin:10px 0 6px">${G.faseArvore(n)}</h1>
        <p class="aux" style="margin-bottom:16px">Cada dia concluído faz nascer uma folha. A cada 30 dias, uma folha dourada.</p>
        <div class="arvore-grande">${G.arvoreSVG(n, "ag")}</div>
        <div class="duas-col">
          <div class="mini-card"><strong>${n}</strong><span>${n === 1 ? "folha" : "folhas"}</span></div>
          <div class="mini-card"><strong class="ouro">${Math.floor(n / 30)}</strong><span>folhas douradas</span></div>
        </div>
        ${c.pre ? "" : `<button class="btn-prim largo" style="margin-top:16px" data-acao="compartilhar" data-tab="a">${ic("enviar", 18)} Compartilhar minha árvore</button>`}
      </div>
      ${nav("prog")}`;
  }

  /* ============================================================
     Devocional de Casais
     ============================================================ */
  const faseImg = (n) => `img/arvore-casal/fase${String(n).padStart(2, "0")}.png`;

  function cHome() {
    const c = CC(), [sd] = saudacao();
    let card;
    if (c.pre) {
      const faltam = G.diasEntre(c.hoje, c.lanc);
      card = `<section class="card-verde" aria-label="Lançamento">
        <span class="deco"></span>
        <span class="card-tag">${ic("brilho", 15)} COMEÇA EM ${G.fmtNum(c.lanc)}</span>
        <div class="contagem"><strong>${faltam}</strong><span>${faltam === 1 ? "dia para começar" : "dias para começar"}</span></div>
        <p>O 365 Dias para Construir a Dois já está liberado para vocês. Enquanto isso, conheçam como será cada dia.</p>
        <button class="btn-prim largo" data-acao="c-teste">Fazer um dia de teste ${ic("seta", 18)}</button>
      </section>`;
    } else if (c.aguardando) {
      card = `<section class="card-verde"><span class="deco"></span><span class="card-tag">${ic("brilho", 15)} DIA ${c.card}</span>
        <p style="margin-top:14px">O próximo dia está sendo preparado com carinho. Volte em breve.</p></section>`;
    } else {
      const n = c.card, d = DC[n - 1], e = c.etapa(n), feitoCard = c.feito(n);
      const btn = feitoCard ? "Rever o momento de hoje" : n === c.hojeN ? "Abrir momento de hoje" : `Abrir momento do Dia ${n}`;
      card = `<section class="card-verde" aria-label="365 Dias para Construir a Dois">
        <span class="deco"></span>
        <div class="card-topo"><span class="card-tag">${ic("brilho", 15)} DIA ${n}${n === c.hojeN ? " · HOJE" : ""}</span></div>
        <div class="card-etapa">ETAPA ${e.n} · ${esc(e.tema.toUpperCase())}</div>
        <div class="aspas">“</div>
        <blockquote class="card-verso" style="margin:0">${esc(d.v)}</blockquote>
        <cite class="card-ref">${esc(d.ref)}</cite>
        <button class="btn-prim" data-acao="c-abrir" data-dia="${n}">${btn} ${ic("seta", 18)}</button>
        <div class="percurso"><span>${ic("coracao", 16)} ${c.nF}º dia a dois</span><span>${c.nF} / 365</span></div>
        ${regua(c.nF)}
      </section>`;
    }
    return `<header class="topo-inicio">
        <div class="marca">${seloC()}<div><small>365 dias para</small><strong>construir a dois</strong></div></div>
        <button class="btn-icone" data-acao="menu" aria-label="Abrir menu">${ic("menu", 22)}</button>
      </header>
      <div class="rolagem">
        <section class="saudacao">
          <span class="kicker">${esc(G.fmtLonga(c.hoje))}</span>
          <h1 class="titulo">${sd},<br><em>vamos construir juntos?</em></h1>
          <p class="aux">Alguns minutos a dois, na presença de Deus.</p>
        </section>
        ${card}
        <section class="frase-rodape"><span class="circ">${ic("coracao", 16)}</span><p>“Dois são melhores do que um.” Eclesiastes 4.9</p></section>
      </div>
      ${nav("home")}
      ${S.menu ? telaMenu() : ""}`;
  }

  // cada pergunta em uma linha própria
  const perguntas = (t) => String(t).split(/(?<=\?)\s+(?=\S)/).map((q) => `<p>${esc(q)}</p>`).join("");

  // ---- Casais: dias no formato novo (365 Dias para Construir a Dois) ----
  const tituloDia = (t) => (t === t.toUpperCase() ? t.charAt(0) + t.slice(1).toLowerCase() : t);
  function minutosDia(d) {
    const txt = [d.onde, d.v, ...(d.conversa || []), d.verdade, d.evangelho, ...(d.perguntas || []), d.pratica, d.oracao, d.frase, d.proximo].join(" ");
    const min = Math.round(txt.split(/\s+/).length / 100 + 6);
    return Math.max(10, Math.min(20, min));
  }
  function devTopo(d) {
    return `<h1 class="dia-titulo-c">${esc(d.titulo)}</h1>
        <p class="tempo-dia">${ic("relogio", 15)} Cerca de ${minutosDia(d)} minutos a dois</p>
        <section class="secao sem-linha onde-c"><span class="rotulo">Onde estamos na jornada?</span><p class="leitura">${esc(d.onde)}</p></section>`;
  }
  function devNovo(d, at) {
    return `<section class="secao"><span class="rotulo">A conversa</span>${d.conversa.map((p) => `<p class="leitura">${esc(p)}</p>`).join("")}</section>
        <section class="secao"><span class="rotulo">A verdade profunda</span><p class="leitura">${esc(d.verdade)}</p>${cShare("d", 0, at, "a verdade profunda")}</section>
        <section class="secao sem-linha evang-c"><span class="rotulo">A resposta do Evangelho</span><p class="leitura">${esc(d.evangelho)}</p>${cShare("g", 0, at, "a resposta do Evangelho")}</section>
        <section class="conversa"><span class="rotulo">Para conversar</span><ol class="perg-c">${d.perguntas.map((q, i) => `<li>${esc(q)}<button class="perg-share" data-acao="c-compartilhar" data-tab="q" data-parte="${i}" ${at} aria-label="Compartilhar a pergunta ${i + 1}">${ic("enviar", 15)}</button></li>`).join("")}</ol></section>
        <section class="pratica-c"><span class="rotulo">Prática do dia</span><p>${esc(d.pratica)}</p></section>`;
  }
  function devFim(d, at) {
    return `<section class="frase-c"><span class="rotulo">Frase para guardar</span><p>“${esc(d.frase)}”</p>${cShare("e", 0, at, "a frase para guardar")}</section>
        <section class="prox-c"><span class="rotulo">Para onde estamos indo?</span><p>${esc(d.proximo)}</p></section>`;
  }

  const cShare = (tab, parte, at, rot) => `<div class="bloco-share"><button class="btn-pilula" data-acao="c-compartilhar" data-tab="${tab}" data-parte="${parte}" ${at} aria-label="Compartilhar ${rot}">${ic("enviar", 16)} Compartilhar</button></div>`;

  function cDev() {
    const c = CC(), teste = !!S.p.teste, n = teste ? 1 : S.p.dia, d = DC[n - 1], e = c.etapa(n);
    const leitura = teste ? !!S.p.leitura : c.feito(n);
    const titulo = teste ? (leitura ? "Reler · Dia de teste" : "Dia de teste") : leitura ? `Reler · Dia ${n}` : n === c.hojeN ? "Devocional de hoje" : `Devocional do Dia ${n}`;
    return `${cabC(titulo)}
      <div class="rolagem">
        ${teste && !leitura ? `<p class="faixa ouro">${ic("brilho", 16)} Dia de teste, só para vocês conhecerem. A partir de ${G.fmtNum(c.lanc)}, cada dia concluído fica salvo no percurso de vocês.</p>` : ""}
        <span class="tag-dev">${BROTO(14)} Etapa ${e.n} · ${esc(e.tema)}</span>
        <div class="dia-cab"><span>Dia ${n}</span>${d.subtitulo ? `<strong>${esc(d.subtitulo)}</strong>` : ""}</div>
        ${leitura ? `<p class="faixa ok">${ic("check", 17, 2.4)} Dia concluído · modo de leitura</p>` : ""}
        ${d.onde ? devTopo(d) : ""}
        <section class="bloco-verso">
          <span class="rotulo">${d.onde ? "Texto bíblico" : "Versículo"}</span>
          <div class="aspas-g">“</div>
          <p>${esc(d.v)}</p>
          <div class="verso-rodape"><cite>— ${esc(d.ref)}</cite><button class="btn-pilula" data-acao="c-compartilhar" data-tab="v" ${teste ? 'data-teste="1"' : `data-dia="${n}"`} aria-label="Compartilhar versículo">${ic("enviar", 16)} Compartilhar</button></div>
        </section>
        ${d.onde ? devNovo(d, teste ? 'data-teste="1"' : `data-dia="${n}"`) : `<section class="secao"><span class="rotulo">Ensino do dia</span><h2 class="ensino-tit">${esc(d.titulo)}</h2><p class="leitura">${esc(d.ensino)}</p></section>
        <section class="conversa"><span class="rotulo">Para conversar</span>${perguntas(d.conversar)}</section>`}
        <section class="oracao-c"><span class="rotulo">${leitura ? "Oração do casal" : "Orem juntos"}</span>${leitura ? "" : `<small class="ora-dica">De mãos dadas, leiam juntos em voz alta.</small>`}<p>${esc(d.oracao)}</p></section>
        ${d.onde ? devFim(d, teste ? 'data-teste="1"' : `data-dia="${n}"`) : ""}
        ${leitura ? "" : `<button class="btn-prim largo" style="margin-top:22px" data-acao="${teste ? "c-momento-teste" : "c-momento"}">${ic("relogio", 19)} Iniciar momento a dois</button>`}
        ${tamCtrl()}
      </div>
      ${nav("dev")}`;
  }

  function cMomento() {
    const n = S.p.teste ? 1 : S.p.dia, d = DC[n - 1], T = S.timer;
    const pontos = (e) => `<div class="pontos" aria-label="Etapa ${e} de 2"><i class="${e === 1 ? "on" : ""}"></i><i class="${e === 2 ? "on" : ""}"></i></div>`;
    const teste = !!S.p.teste, aviso = teste ? `<p class="faixa ouro" style="margin:-14px 0 18px">${ic("brilho", 16)} Dia de teste: ele não entra no percurso de vocês.</p>` : "";
    if (!S.etapa2) return `${cabC("Momento a dois")}
      <div class="grat ora-tela">
        ${aviso}
        ${pontos(1)}
        <span class="kicker">orem juntos</span>
        <p class="aux" style="margin-top:8px">De mãos dadas, leiam juntos em voz alta.</p>
        <div class="ora-aspas">“</div>
        <p class="ora-texto">${esc(d.oracao)}</p>
        <div class="ora-orn">${BROTO(18)}</div>
        <button class="btn-prim btn-vinho" style="min-width:250px;margin-top:auto" data-acao="c-etapa2">Oramos juntos · continuar ${ic("seta", 18)}</button>
      </div>`;
    return `${cabC("Momento a dois")}
      <div class="grat">
        ${aviso}
        <span class="kicker">agradeçam um pelo outro</span>
        <h1 class="titulo m">Agora, cada um<br><em>agradeça.</em></h1>
        <p class="aux">Fechem os olhos e agradeçam a Deus pelo seu cônjuge, com suas palavras.</p>
        <div class="anel" id="anel"><div><small class="r">tempo a dois</small><strong id="tempo">00:00</strong><small class="s" id="tempo-sub"></small></div></div>
        <div class="chips" role="group" aria-label="Escolher duração">${[3, 4, 5].map((m) => `<button class="chip ${T.min === m ? "ativo" : ""}" data-acao="min" data-min="${m}">${m} min</button>`).join("")}</div>
        <p class="frase-ouro">“Senhor, obrigado por quem está ao meu lado…”</p>
        <button class="btn-prim" style="min-width:230px" data-acao="timer" id="btn-timer"></button>
        <button class="btn-texto" style="margin-top:16px" data-acao="c-concluir">${ic("check", 17)} Marcar dia como concluído</button>
      </div>`;
  }

  function cProg() {
    const real = CC(), teste = !!S.p.teste;
    const c = teste ? Object.assign({}, real, { pre: false, nF: 1, feito: (n) => n === 1, card: 1 }) : real;
    const nF = c.nF;
    const atual = c.pre ? ETAPAS[0] : c.etapa(Math.min(c.card, 365));
    const linhas = ETAPAS.map((e) => {
      const total = e.fim - e.ini + 1;
      let feitos = 0; for (let n = e.ini; n <= e.fim; n++) if (c.feito(n)) feitos++;
      const tem = feitos > 0, completo = feitos === total, eAtual = e.n === atual.n && !c.pre, futuro = e.n > atual.n;
      return `<button class="mes ${eAtual ? "atual" : ""} ${futuro ? "futuro" : ""} ${tem ? "" : "sem"}" ${tem ? `data-acao="c-etapa" data-e="${e.n}" data-teste="${teste ? 1 : ""}"` : 'tabindex="-1"'} aria-label="Etapa ${e.n}, ${esc(e.tema)}: ${feitos} de ${total} dias">
          <span>Etapa ${e.n}</span><span class="barra"><i style="width:${(feitos / total * 100).toFixed(1)}%"></i></span>
          <span class="qtd ${completo ? "" : "n"}">${completo ? BROTO(17) : `${feitos} de ${total}`}</span>
          <span class="chev" style="opacity:${tem ? 1 : 0}">${ic("seta", 16, 2)}</span></button>`;
    }).join("");
    const feitoAgora = S.p.feitoDia;
    return `${cabC("Nosso percurso")}
      <div class="rolagem" style="padding-top:24px">
        ${teste ? `<p class="faixa ouro">${ic("brilho", 16)} Simulação do dia de teste. A partir de ${G.fmtNum(real.lanc)}, os dias concluídos de vocês ficam salvos aqui.</p>` : ""}
        <span class="kicker">a árvore do casal</span>
        <h1 class="titulo m">Etapa ${atual.n} · <em>${esc(atual.tema)}</em></h1>
        <div class="arv-casal"><img src="${faseImg(atual.n)}" alt="Árvore do casal, fase ${atual.n}: ${esc(atual.fase)}"></div>
        <p class="fase-nome">Fase ${atual.n} de 12 · ${esc(atual.fase)}</p>
        <div class="prog-num" style="margin-top:18px"><strong>${nF}</strong><span>/ 365 dias</span></div>
        ${regua(nF, true)}
        ${feitoAgora ? `<p class="concluido-msg">${ic("check", 18, 2.4)} ${teste ? "Dia de teste marcado como concluído" : `Dia ${feitoAgora} marcado como concluído`}</p>
          <button class="btn-prim largo" style="margin-top:10px" data-acao="c-compartilhar" data-tab="v" ${teste ? 'data-teste="1"' : `data-dia="${feitoAgora}"`}>${ic("enviar", 18)} Compartilhar nosso dia</button>` : `<p class="aux" style="margin-top:14px">A cada etapa, a árvore do casal ganha uma nova fase: do terreno preparado até os frutos.</p>`}
        ${teste || c.pre || !nF ? "" : `<button class="btn-sec largo" style="margin-top:12px" data-acao="c-compartilhar" data-tab="a">${ic("enviar", 18)} Compartilhar nossa árvore</button>`}
        <section class="meses">
          <div class="meses-cab"><div><span class="kicker claro">12 etapas · 365 dias</span><h2>Nossa caminhada a dois</h2></div><span style="color:#F3C9D0">${BROTO(22)}</span></div>
          <div style="margin-top:14px">${linhas}</div>
          <p>Toque em uma etapa para reler os dias concluídos.</p>
        </section>
        <section class="lembranca"><span class="kicker">uma lembrança para levar</span><p>“Um cordão de três dobras não se rompe com facilidade.”</p><cite>Eclesiastes 4.12</cite></section>
      </div>
      ${nav("prog")}`;
  }

  function cEtapa() {
    const teste = !!S.p.teste, c = teste ? Object.assign({}, CC(), { feito: (n) => n === 1 }) : CC(), e = ETAPAS.find((x) => x.n === S.p.e) || ETAPAS[0];
    const dias = []; for (let n = e.ini; n <= e.fim; n++) if (c.feito(n) && DC[n - 1]) dias.push(n);
    return `${cabC(`Etapa ${e.n}`)}
      <div class="rolagem" style="padding-top:24px">
        <span class="kicker">dias concluídos</span>
        <h1 class="titulo m" style="margin-bottom:18px">Reler · <em>${esc(e.tema)}</em></h1>
        ${dias.length ? "" : `<p class="aux">Os dias que vocês concluírem vão aparecer aqui.</p>`}
        <div class="lista-dias">${dias.map((n) => `<button class="item-dia" data-acao="${teste ? "c-reler-teste" : "c-abrir"}" data-dia="${n}">
            <span class="num"><small>DIA</small><b>${n}</b></span>
            <span class="tx"><strong>${esc(DC[n - 1].ref)}</strong><span>${esc(tituloDia(DC[n - 1].titulo))}</span></span>
            <span style="color:#A8505F">${ic("seta", 18, 2)}</span></button>`).join("")}</div>
      </div>
      ${nav("prog")}`;
  }


  /* ============================================================
     Devocional jovens
     ============================================================ */
  const inlJ = (t) => esc(t).replace(/\*\*(.+?)\*\*/g, "<b>$1</b>").replace(/(^|[^*])\*([^*\s][^*]*?)\*(?!\*)/g, "$1<i>$2</i>");
  // Mostra o texto do manuscrito exatamente como está, só com a formatação de tela.
  function mdJ(src) {
    const L = String(src || "").split("\n");
    let h = "", i = 0, secao = "";
    while (i < L.length) {
      const l = L[i], tr = l.trim();
      if (!tr || /^-{3,}$/.test(tr)) { i++; continue; }
      let m;
      if ((m = l.match(/^(#{2,3}) (.*)/))) { secao = m[2].trim(); h += `<h2 class="jv-sec${m[1].length === 3 ? " sub" : ""}">${inlJ(secao)}</h2>`; i++; continue; }
      if (l.startsWith(">")) {
        const q = []; while (i < L.length && L[i].startsWith(">")) { q.push(L[i].replace(/^>\s?/, "")); i++; }
        const s = q.join(" ").trim(), v = s.match(/^“([\s\S]+)” — \*\*(.+?)\*\*$/);
        if (v) h += `<div class="jv-verso"><p>“${inlJ(v[1])}”</p><cite>${esc(v[2])}</cite></div>`;
        else if (/frase para guardar/i.test(secao)) h += `<div class="jv-frase"><p>${inlJ(s)}</p></div>`;
        else if (/texto b[ií]blico/i.test(secao)) h += `<div class="jv-verso resumo"><p>${inlJ(s)}</p></div>`;
        else h += `<blockquote class="jv-cit"><p>${inlJ(s)}</p></blockquote>`;
        continue;
      }
      if (/^\d+\. /.test(l)) { h += `<ol class="jv-ol">`; while (i < L.length && /^\d+\. /.test(L[i])) { h += `<li>${inlJ(L[i].replace(/^\d+\. /, ""))}</li>`; i++; } h += `</ol>`; continue; }
      if (/^[-*] /.test(l)) { h += `<ul class="jv-ul">`; while (i < L.length && /^[-*] /.test(L[i])) { h += `<li>${inlJ(L[i].slice(2))}</li>`; i++; } h += `</ul>`; continue; }
      const p = []; while (i < L.length && L[i].trim() && !/^(#{2,3} |>|\d+\. |[-*] |-{3,}\s*$)/.test(L[i])) { p.push(L[i].trim()); i++; }
      const txt = p.join(" ");
      if (/texto b[ií]blico/i.test(secao) && txt.length < 140 && !/[.!?]$/.test(txt)) h += `<div class="jv-verso ref"><span>${ic("livro", 18, 1.8)}</span><p>${inlJ(txt)}</p></div>`;
      else if (/texto b[ií]blico/i.test(secao)) h += `<div class="jv-verso resumo"><p>${inlJ(txt)}</p></div>`;
      else if (/^ora[çc][ãa]o$/i.test(secao)) h += `<p class="jv-p jv-ora">${inlJ(txt)}</p>`;
      else h += `<p class="jv-p">${inlJ(txt)}</p>`;
    }
    return h;
  }

  function jItem(n, c) {
    const d = JV().dias[n - 1]; if (!d) return "";
    const ok = c.feito(n), lib = n <= c.liberado, atual = !ok && n === c.card && lib;
    const cls = ok ? "ok" : atual ? "now" : lib ? "" : "lock";
    return `<button class="jv-item ${cls}" data-acao="j-abrir" data-dia="${n}"><b>${ok ? ic("check", 15, 2.6) : n}</b><span><small>Dia ${n}</small>${esc(d.t)}</span>${lib ? ic("seta", 16, 2) : ""}</button>`;
  }

  function jHome() {
    const c = CJ(), J = JV(), [sd] = saudacao();
    let card;
    if (c.pre) {
      const faltam = G.diasEntre(c.hoje, c.lanc);
      card = `<section class="card-verde" aria-label="Lançamento">
        <span class="deco"></span>
        <span class="card-tag">${ic("brilho", 15)} COMEÇA EM ${G.fmtNum(c.lanc)}</span>
        <div class="contagem"><strong>${faltam}</strong><span>${faltam === 1 ? "dia para começar" : "dias para começar"}</span></div>
        <p>Seu acesso já está liberado. No dia do lançamento, a primeira jornada se abre aqui.</p>
      </section>`;
    } else {
      const n = c.card, d = J.dias[n - 1], jr = c.jornada(n), feitoCard = c.feito(n);
      const btn = feitoCard ? "Reler o devocional" : n === c.hojeN ? "Ler o devocional de hoje" : `Ler o Dia ${n}`;
      card = `<section class="card-verde jv-card" aria-label="Devocional de hoje">
        <span class="deco"></span>
        <div class="card-topo"><span class="card-tag">${ic("brilho", 15)} DIA ${n}${n === c.hojeN ? " · HOJE" : ""}</span></div>
        <div class="card-etapa">JORNADA ${jr.n} · ${esc(jr.nome.toUpperCase())}</div>
        <h2 class="jv-card-tit">${esc(d.t)}</h2>
        ${d.r ? `<cite class="card-ref">${esc(d.r)}</cite>` : ""}
        <button class="btn-prim" data-acao="j-abrir" data-dia="${n}">${btn} ${ic("seta", 18)}</button>
        <div class="percurso"><span>${ic("chama", 16)} ${c.seq > 1 ? `${c.seq} dias seguidos` : c.nF ? `${c.nF}º dia da caminhada` : "comece hoje"}</span><span>${c.nF} / 365</span></div>
        ${regua(c.nF)}
      </section>`;
    }
    let lista = "";
    if (!c.pre) { const a = c.card; for (let n = Math.max(1, a - 2); n <= Math.min(365, a + 2); n++) lista += jItem(n, c); }
    return `<header class="topo-inicio">
        <div class="marca">${logoJ(44)}<div><small>${esc(MJ.pre)}</small><strong>${esc(MJ.nome)}</strong><em class="jv-sub">${esc(MJ.sub)}</em></div></div>
        <div class="jv-acoes-topo">
          <button class="btn-icone" data-acao="j-tema" aria-label="${jvClaro ? "Usar tema escuro" : "Usar tema claro"}">${jvClaro ? LUA : SOL}</button>
          <button class="btn-icone" data-acao="menu" aria-label="Abrir menu">${ic("menu", 22)}</button>
        </div>
      </header>
      <div class="rolagem">
        <section class="saudacao">
          <span class="kicker">${esc(G.fmtLonga(c.hoje))}</span>
          <h1 class="titulo">${sd},<br><em>${esc((S.perfil.nome || S.perfil.usuario || "").split(" ")[0])}</em></h1>
        </section>
        ${card}
        ${lista ? `<span class="kicker" style="margin:26px 2px 10px">sua caminhada</span><div class="jv-lista">${lista}</div>
          <button class="btn-sec largo" style="margin-top:12px" data-acao="j-nav-prog">${ic("bussola", 18)} Ver meu percurso</button>` : ""}
        <section class="frase-rodape"><span class="circ">${ic("coracao", 16)}</span><p>“Guardei no coração a tua palavra para não pecar contra ti.” Salmos 119:11</p></section>
      </div>
      ${nav("home")}
      ${S.menu ? telaMenu() : ""}`;
  }

  function jDev() {
    const c = CJ(), n = S.p.dia, d = JV().dias[n - 1], jr = c.jornada(n), leitura = c.feito(n);
    if (!d) return jHome();
    const titulo = leitura ? `Reler · Dia ${n}` : n === c.hojeN ? "Devocional de hoje" : `Devocional do Dia ${n}`;
    return `${cabJ(titulo)}
      <div class="rolagem">
        <span class="tag-dev">Jornada ${jr.n} · ${esc(jr.nome)}</span>
        <div class="dia-cab"><span>Dia ${n}</span><strong>de 365</strong></div>
        ${leitura ? `<p class="faixa ok">${ic("check", 17, 2.4)} Dia concluído · modo de leitura</p>` : ""}
        <h1 class="jv-titulo">${esc(d.t)}</h1>
        <article class="jv-dia">${mdJ(d.md)}</article>
        ${leitura ? "" : `<button class="btn-prim largo jv-concluir" data-acao="j-concluir">${ic("check", 20, 2.4)} Concluí</button>`}
        ${tamCtrl()}
      </div>
      ${nav("dev")}`;
  }

  function jProg() {
    const c = CJ(), J = JV(), nF = c.nF;
    const atual = c.jornada(Math.min(c.card, 365));
    const seqTxt = c.seq > 1 ? `${c.seq} dias seguidos` : c.seq === 1 ? "1 dia seguido" : nF ? "recomece hoje, sem pressa" : "comece no seu ritmo, sem pressa";
    const linhas = J.jornadas.map((jr) => {
      const total = jr.fim - jr.ini + 1;
      let feitos = 0; for (let n = jr.ini; n <= jr.fim; n++) if (c.feito(n)) feitos++;
      const tem = feitos > 0, completo = feitos === total, eAtual = jr.n === atual.n && !c.pre, futuro = jr.n > atual.n;
      return `<button class="mes ${eAtual ? "atual" : ""} ${futuro ? "futuro" : ""}" data-acao="j-jornada" data-j="${jr.n}" aria-label="Jornada ${jr.n}, ${esc(jr.nome)}: ${feitos} de ${total} dias">
          <span>Jornada ${jr.n}</span><span class="barra"><i style="width:${(feitos / total * 100).toFixed(1)}%"></i></span>
          <span class="qtd ${completo ? "" : "n"}">${completo ? ic("check", 17, 2.4) : `${feitos} de ${total}`}</span>
          <span class="chev">${ic("seta", 16, 2)}</span></button>`;
    }).join("");
    const feitoAgora = S.p.feitoDia;
    return `${cabJ("Meu percurso")}
      <div class="rolagem" style="padding-top:28px">
        <section>
          <span class="kicker">um dia de cada vez</span>
          <h1 class="titulo m">Jornada ${atual.n} · <em>${esc(atual.nome)}</em></h1>
          <p class="aux" style="margin-bottom:22px">Você está guardando a Palavra no coração, um dia de cada vez.</p>
          <div class="prog-topo">
            <div><div class="prog-num"><strong>${nF}</strong><span>/ 365 dias</span></div><span class="fase">Jornada ${atual.n} de 12</span></div>
            <div class="arvore-btn jv-selo" aria-hidden="true">${logoJ(96)}</div>
          </div>
          ${regua(nF, true)}
        </section>
        <section class="constancia"><span class="ic">${ic("chama", 20)}</span><div><small>constância</small><strong>${seqTxt}</strong></div>${c.seq > 0 ? `<span class="mais">continue assim</span>` : ""}</section>
        ${feitoAgora ? `<p class="concluido-msg">${ic("check", 18, 2.4)} Dia ${feitoAgora} marcado como concluído</p>` : ""}
        <section class="meses">
          <div class="meses-cab"><div><span class="kicker claro">12 jornadas · 365 dias</span><h2>Sua caminhada</h2></div>${logoJ(30)}</div>
          <div style="margin-top:14px">${linhas}</div>
          <p>Toque em uma jornada para ver os temas de todos os dias e reler os que você já concluiu.</p>
        </section>
        <section class="lembranca"><span class="kicker">uma lembrança para levar</span><p>“Guardei no coração a tua palavra para não pecar contra ti.”</p><cite>Salmos 119:11</cite></section>
      </div>
      ${nav("prog")}`;
  }

  function jJornada() {
    const c = CJ(), J = JV(), jr = J.jornadas.find((x) => x.n === S.p.j) || J.jornadas[0];
    let feitos = 0, corpo = "", blocoAtual = -1;
    const cad = `<svg width="17" height="17" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><rect x="5" y="11" width="14" height="10" rx="2.5"/><path d="M8 11V8a4 4 0 0 1 8 0v3"/></svg>`;
    for (let n = jr.ini; n <= jr.fim; n++) {
      const d = J.dias[n - 1]; if (!d) continue;
      if (d.b !== null && d.b !== blocoAtual) { blocoAtual = d.b; corpo += `<h3 class="jv-bloco-tit">${esc(J.blocos[d.b].nome)}</h3>`; }
      const ok = c.feito(n), lib = !c.pre && n <= c.liberado, atual = lib && !ok && n === c.card;
      if (ok) feitos++;
      const est = ok ? "concluído · toque para reler" : atual ? "liberado · leia hoje" : lib ? "liberado" : "em breve";
      corpo += `<button class="item-dia ${ok ? "ok" : atual ? "agora" : lib ? "" : "bloq"}" data-acao="j-abrir" data-dia="${n}" aria-label="Dia ${n}, ${esc(d.t)}: ${est}">
            <span class="num"><small>DIA</small><b>${n}</b></span>
            <span class="tx"><strong>${esc(d.t)}</strong><span>${d.r ? esc(d.r) + " · " : ""}${est}</span></span>
            <span class="jv-chev">${lib ? ic("seta", 18, 2) : cad}</span></button>`;
    }
    const total = jr.fim - jr.ini + 1;
    return `${cabJ(`Jornada ${jr.n}`)}
      <div class="rolagem" style="padding-top:24px">
        <span class="kicker">dias ${jr.ini} a ${jr.fim} · ${feitos} de ${total} concluídos</span>
        <h1 class="titulo m" style="margin-bottom:18px"><em>${esc(jr.nome)}</em></h1>
        ${jr.pergunta ? `<div class="jv-pergunta"><small>pergunta central</small><p>${esc(jr.pergunta)}</p></div>` : ""}
        <div class="lista-dias">${corpo}</div>
      </div>
      ${nav("prog")}`;
  }

  /* ---------- Compartilhar ---------- */
  function conteudoShareCasal() {
    const cc = CC(), tab = S.share.tab, teste = !!S.p.teste || cc.pre;
    const n = teste ? 1 : (S.p.dia || cc.card), d = DC[n - 1], e = cc.etapa(n);
    const link = C().link, marca = "365 dias para construir a dois", base = { tema: "casal", marca, link };
    const arq = `casal-${teste ? "teste" : "dia-" + n}.png`;
    const frase = (t) => t.charAt(0) + t.slice(1).toLowerCase();
    if (tab === "m" && d.frase) {
      const b = blocosM(), blocos = [];
      if (b.includes("v")) blocos.push({ tipo: "verso", texto: `“${d.v}”`, ref: d.ref.toUpperCase() });
      if (b.includes("f")) blocos.push({ tipo: "frase", rotulo: "FRASE PARA GUARDAR", texto: `“${d.frase}”` });
      if (b.includes("p")) blocos.push({ tipo: "pergunta", rotulo: "PARA CONVERSAR", texto: d.perguntas[0] });
      const topo = b.includes("t") ? tituloDia(d.titulo).toUpperCase() : "";
      const partes = [];
      if (b.includes("t")) partes.push(tituloDia(d.titulo));
      if (b.includes("v")) partes.push(`“${d.v}” — ${d.ref}`);
      if (b.includes("f")) partes.push(`Frase para guardar: “${d.frase}”`);
      if (b.includes("p")) partes.push(`Para conversar: ${d.perguntas[0]}`);
      return { ...base, topo, texto: JSON.stringify(blocos), blocos, msg: `${partes.join("\n\n")}\n\n${marca}: ${link}`, arquivo: arq };
    }
    if (tab === "d" && d.verdade) return { ...base, topo: "A VERDADE PROFUNDA", texto: d.verdade, sub: tituloDia(d.titulo), rodape: d.ref.toUpperCase(),
      msg: `${d.verdade}\n\n${tituloDia(d.titulo)} (${d.ref})\n\n${marca}: ${link}`, arquivo: arq };
    if (tab === "g" && d.evangelho) return { ...base, topo: "A RESPOSTA DO EVANGELHO", texto: d.evangelho, sub: tituloDia(d.titulo), rodape: d.ref.toUpperCase(),
      msg: `${d.evangelho}\n\n${tituloDia(d.titulo)} (${d.ref})\n\n${marca}: ${link}`, arquivo: arq };
    if (tab === "q" && d.perguntas) {
      const q = d.perguntas[Math.min(S.share.parte || 0, d.perguntas.length - 1)];
      return { ...base, topo: "PARA CONVERSAR A DOIS", texto: q, sub: tituloDia(d.titulo), rodape: d.ref.toUpperCase(),
        msg: `Para conversar a dois:\n\n${q}\n\n${tituloDia(d.titulo)} (${d.ref})\n\n${marca}: ${link}`, arquivo: arq };
    }
    if (tab === "e" && d.frase) return { ...base, topo: "FRASE PARA GUARDAR", texto: `“${d.frase}”`, sub: tituloDia(d.titulo), rodape: d.ref.toUpperCase(),
      msg: `“${d.frase}”\n\n${tituloDia(d.titulo)} (${d.ref})\n\nPara conversar: ${d.perguntas[0]}\n\n${marca}: ${link}`, arquivo: arq };
    if (tab === "e") return { ...base, topo: "ENSINO DO DIA", texto: frase(d.titulo), sub: d.conversar, rodape: d.ref.toUpperCase(),
      msg: `${frase(d.titulo)} (${d.ref})\n\nPara conversar: ${d.conversar}\n\n${marca}: ${link}`, arquivo: arq };
    if (tab === "a") {
      const nF = cc.nF, ea = cc.etapa(Math.min(cc.card, 365));
      return { ...base, topo: "NOSSA ÁRVORE DO CASAL", texto: `Etapa ${ea.n} · ${ea.tema}`, sub: `${nF} ${nF === 1 ? "dia" : "dias"} a dois`,
        rodape: `FASE ${ea.n} DE 12 · ${ea.fase.toUpperCase()}`, arvoreImg: `img/arvore-casal/fase${String(ea.n).padStart(2, "0")}.png`,
        msg: `Nossa árvore do casal já está na fase "${ea.fase}": ${nF} ${nF === 1 ? "dia" : "dias"} a dois. 🌱\n\n${marca}: ${link}`, arquivo: "nossa-arvore-do-casal.png" };
    }
    return { ...base, topo: "VERSÍCULO", texto: `“${d.v}”`, rodape: d.ref.toUpperCase(),
      msg: `“${d.v}” — ${d.ref}\n\n${marca}: ${link}`, arquivo: arq };
  }

  function conteudoShare() {
    if (S.dev === "c") return conteudoShareCasal();
    const c = C(), tab = S.share.tab;
    let n = S.p.dia || c.card; if (!DIAS[n - 1]) n = Math.max(1, Math.min(n, DIAS.length));
    const d = c.pre ? EX : DIAS[n - 1];
    const prefixo = c.pre ? "DIA DE EXEMPLO" : `DIA ${n}`;
    const link = c.link;
    if (tab === "c") return {
      topo: "CONVITE PARA O PROJETO", texto: S.config.convite_titulo || "Você aceita viver 365 dias aprendendo a agradecer?",
      sub: "365 dias. Um versículo por dia. Alguns minutos na presença de Deus.",
      rodape: `COMEÇAMOS EM ${G.fmtExtenso(c.lanc).toUpperCase()}. VOCÊ VEM CONOSCO?`, link,
      msg: (S.config.convite_msg || "").trim() + "\n\n👉 " + link, arquivo: "convite-365-dias-de-gratidao.png" };
    if (tab === "d") {
      const ps = d.verdade || [], t = ps[Math.min(S.share.parte || 0, ps.length - 1)] || "";
      return { topo: `${prefixo} · A VERDADE PROFUNDA`, texto: t, sub: d.t, rodape: d.ref.toUpperCase(), link,
        msg: `${t}\n\n${d.t} (${d.ref})\n\n365 dias de gratidão: ${link}`, arquivo: `gratidao-${c.pre ? "exemplo" : "dia-" + n}-verdade.png` };
    }
    if (tab === "g") {
      const ps = d.evangelho || [], t = ps[Math.min(S.share.parte || 0, ps.length - 1)] || "";
      return { topo: `${prefixo} · A RESPOSTA DO EVANGELHO`, texto: t, sub: d.t, rodape: d.ref.toUpperCase(), link,
        msg: `${t}\n\n${d.t} (${d.ref})\n\n365 dias de gratidão: ${link}`, arquivo: `gratidao-${c.pre ? "exemplo" : "dia-" + n}-evangelho.png` };
    }
    if (tab === "t") return { topo: `${prefixo} · FRASE PARA GUARDAR`, texto: `“${d.frase}”`, sub: d.t, rodape: d.ref.toUpperCase(), link,
      msg: `“${d.frase}”\n\n${d.t} (${d.ref})\n\n365 dias de gratidão: ${link}`, arquivo: `gratidao-${c.pre ? "exemplo" : "dia-" + n}.png` };
    if (tab === "a") return { topo: "MINHA ÁRVORE DA GRATIDÃO", texto: `${c.nF} ${c.nF === 1 ? "folha" : "folhas"} · ${G.faseArvore(c.nF).toLowerCase()}`,
      rodape: `${c.nF} DE 365 DIAS DE GRATIDÃO`, arvoreN: c.nF, link,
      msg: `Minha árvore da gratidão já tem ${c.nF} ${c.nF === 1 ? "folha" : "folhas"}. 🌿\n\n365 dias de gratidão: ${link}`, arquivo: "minha-arvore-da-gratidao.png" };
    return { topo: `${prefixo} · VERSÍCULO`, texto: `“${d.v}”`, rodape: d.ref.toUpperCase(), link,
      msg: `“${d.v}” — ${d.ref}\n\n365 dias de gratidão: ${link}`, arquivo: `gratidao-${c.pre ? "exemplo" : "dia-" + n}.png` };
  }

  // ---- Compartilhar · Montar (casais): o casal escolhe o que entra na imagem ----
  const BLOCOS_M = [["v", "Versículo"], ["f", "Frase do dia"], ["p", "Pergunta para conversar"], ["t", "Título do dia"]];
  const blocosM = () => (S.share.blocos && S.share.blocos.length ? S.share.blocos : ["v", "f"]);

  function telaShare() {
    const casal = S.dev === "c", c = C(), tab = S.share.tab;
    const testeC = casal && (!!S.p.teste || CC().pre);
    const dShareC = casal ? DC[(S.p.teste || CC().pre ? 1 : (S.p.dia || CC().card)) - 1] || {} : {};
    const rotE = dShareC.frase ? "Frase do dia" : "Ensino do dia";
    const abaM = dShareC.frase ? [["m", "Montar"]] : [];
    const abaC = [...(dShareC.verdade ? [["d", "Verdade profunda"]] : []), ...(dShareC.evangelho ? [["g", "Evangelho"]] : []), ...(dShareC.perguntas ? [["q", "Pergunta"]] : [])];
    const abaG = [["v", "Versículo"], ["d", "Verdade profunda"], ["g", "Evangelho"], ["t", "Frase do dia"]];
    const abas = casal ? (testeC ? [["v", "Versículo"], ...abaC, ["e", rotE], ...abaM] : [["v", "Versículo"], ...abaC, ["e", rotE], ...abaM, ["a", "Nossa árvore"]])
      : (c.pre ? [["c", "Convite"], ...abaG] : [...abaG, ["a", "Minha árvore"]]);
    const dG = casal ? null : (c.pre ? EX : DIAS[(S.p.dia || c.card) - 1]);
    const partes = casal ? (tab === "q" ? dShareC.perguntas || [] : []) : (dG && (tab === "d" || tab === "g") ? dG[tab === "d" ? "verdade" : "evangelho"] || [] : []);
    const rotP = casal ? "Pergunta" : "Parte";
    const lista = casal ? G.MODELOS_CASAL : G.MODELOS;
    if (S.share.modelo >= lista.length) S.share.modelo = 0;
    const conv = tab === "c" ? conteudoShare() : null;
    return `${casal ? cabC("Compartilhar") : cab("Compartilhar")}
      <div class="rolagem share" style="padding-bottom:calc(30px + var(--base))">
        <div class="previa-wrap"><div class="previa" id="previa" aria-label="Prévia da imagem"></div></div>
        <div class="abas-share">${abas.map(([k, l]) => `<button class="${tab === k ? "ativo" : ""}" data-acao="share-tab" data-tab="${k}">${l}</button>`).join("")}</div>
        ${partes.length > 1 ? `<div class="partes-share"><span>${casal ? "Escolha a pergunta" : "Texto longo: escolha o trecho"}</span><div>${partes.map((_, i) => `<button class="${(S.share.parte || 0) === i ? "ativo" : ""}" data-acao="share-parte" data-i="${i}" aria-pressed="${(S.share.parte || 0) === i}">${rotP} ${i + 1}</button>`).join("")}</div></div>` : ""}
        ${casal && tab === "m" ? `<div class="montar"><span class="kicker">O que entra na imagem</span><div class="montar-op">${BLOCOS_M.map(([k, l]) => `<button class="${blocosM().includes(k) ? "ativo" : ""}" data-acao="montar-bloco" data-b="${k}" aria-pressed="${blocosM().includes(k)}">${blocosM().includes(k) ? ic("check", 15, 2.6) : ""}${l}</button>`).join("")}</div></div>` : ""}
        <span class="kicker">Escolha o modelo</span>
        <div class="modelos">${lista.map((m, i) => `<button class="${S.share.modelo === i ? "ativo" : ""}" data-acao="modelo" data-i="${i}" aria-label="Modelo ${m.nome}"><span class="amostra" style="background:${m.amostra};color:${m.destaque}">“</span>${m.nome}</button>`).join("")}</div>
        <div class="acoes">
          <button data-acao="enviar" data-para="stories"><span class="bola">${ic("enviar", 22)}</span>Stories</button>
          <button data-acao="enviar" data-para="whatsapp"><span class="bola">${ic("whats", 22)}</span>WhatsApp</button>
          <button data-acao="enviar" data-para="salvar"><span class="bola">${ic("baixar", 22)}</span>Salvar imagem</button>
        </div>
        ${conv ? `<section class="msg-card"><span class="kicker">Mensagem que vai junto no WhatsApp</span><p>${esc(conv.msg)}</p>
          <button class="btn-sec" style="margin-top:14px;min-height:48px" data-acao="copiar-msg">Copiar mensagem</button></section>` : ""}
      </div>`;
  }

  let gerando = 0;
  async function atualizarPrevia() {
    const el = document.getElementById("previa");
    if (!el) return;
    const o = conteudoShare();
    const chave = JSON.stringify([S.dev, S.share.tab, S.share.modelo, o.texto, o.topo, o.sub]);
    if (chave === S.share.chave && S.share.url) { el.innerHTML = `<img src="${S.share.url}" alt="">`; return; }
    const id = ++gerando;
    const blob = await G.gerarImagem({ modelo: S.share.modelo, ...o });
    if (id !== gerando || !blob) return;
    if (S.share.url) URL.revokeObjectURL(S.share.url);
    S.share.url = URL.createObjectURL(blob); S.share.blob = blob; S.share.chave = chave;
    const atual = document.getElementById("previa");
    if (atual) atual.innerHTML = `<img src="${S.share.url}" alt="Prévia da imagem para compartilhar">`;
  }

  async function enviar(para) {
    const o = conteudoShare();
    const chave = JSON.stringify([S.dev, S.share.tab, S.share.modelo, o.texto, o.topo, o.sub]);
    if (chave !== S.share.chave || !S.share.blob) await atualizarPrevia();
    const blob = S.share.blob;
    if (!blob) return G.toast("Aguarde a imagem ficar pronta.");
    const file = new File([blob], o.arquivo, { type: "image/png" });
    const podeArquivo = !!(navigator.canShare && navigator.canShare({ files: [file] }));
    try {
      if (para === "whatsapp") {
        if (podeArquivo) { await navigator.share({ files: [file], text: o.msg }); return; }
        window.open("https://wa.me/?text=" + encodeURIComponent(o.msg), "_blank");
        return;
      }
      if (para === "stories") {
        if (podeArquivo) { await navigator.share({ files: [file] }); return; }
        G.baixar(blob, o.arquivo);
        G.toast("Imagem salva. Abra o Instagram e adicione aos Stories.");
        return;
      }
      if (G.ehIOS() && podeArquivo) { await navigator.share({ files: [file] }); return; }
      G.baixar(blob, o.arquivo);
      G.toast("Imagem salva.");
    } catch (e) {
      if (e && e.name === "AbortError") return;
      G.baixar(blob, o.arquivo);
      G.toast("Imagem salva no aparelho.");
    }
  }

  /* ---------- Cronômetro ---------- */
  function pararTimer() { if (S.timer.iv) clearInterval(S.timer.iv); S.timer.iv = null; S.timer.run = false; }
  function desenharTimer() {
    const T = S.timer, total = T.min * 60;
    const tempo = document.getElementById("tempo"); if (!tempo) return;
    tempo.textContent = `${G.p2(Math.floor(T.secs / 60))}:${G.p2(T.secs % 60)}`;
    document.getElementById("tempo-sub").textContent = T.run ? "permaneça neste momento" : T.secs === 0 ? "amém" : "quando estiver pronto";
    document.getElementById("anel").style.setProperty("--p", ((total - T.secs) / total * 100).toFixed(2) + "%");
    document.getElementById("btn-timer").textContent = T.run ? "❚❚  Pausar momento" : "▶  Começar a agradecer";
  }
  function alternarTimer() {
    const T = S.timer;
    if (T.run) { pararTimer(); desenharTimer(); return; }
    if (T.secs <= 0) T.secs = T.min * 60;
    T.run = true;
    let fim = Date.now() + T.secs * 1000;
    T.iv = setInterval(() => {
      T.secs = Math.max(0, Math.round((fim - Date.now()) / 1000));
      if (T.secs <= 0) { pararTimer(); if (navigator.vibrate) navigator.vibrate([200, 100, 200]); }
      desenharTimer();
    }, 250);
    desenharTimer();
  }

  /* ============================================================
     Render
     ============================================================ */
  function render(topo) {
    let html;
    switch (S.tela) {
      case "login": html = telaLogin(); break;
      case "home": html = telaHome(); break;
      case "dev": html = telaDev(); break;
      case "exemplo": html = telaExemplo(); break;
      case "prog": html = telaProg(); break;
      case "jornada": html = telaJornada(); break;
      case "arvore": html = telaArvore(); break;
      case "share": html = telaShare(); break;
      case "c-home": html = cHome(); break;
      case "c-dev": html = cDev(); break;
      case "c-mom": html = cMomento(); break;
      case "c-prog": html = cProg(); break;
      case "c-etapa": html = cEtapa(); break;
      case "j-home": html = jHome(); break;
      case "j-dev": html = jDev(); break;
      case "j-prog": html = jProg(); break;
      case "j-jornada": html = jJornada(); break;
      case "config": html = `<div class="carregando" style="padding:30px;text-align:center;line-height:1.6">Preencha o arquivo <b>js/config.js</b> com os dados do Supabase para usar o app.</div>`; break;
      default: html = `<div class="carregando">Carregando…</div>`;
    }
    raiz.classList.toggle("casal", S.dev === "c" && S.tela !== "login");
    raiz.classList.toggle("jovem", S.dev === "j" && S.tela !== "login");
    raiz.classList.toggle("jv-claro", S.dev === "j" && S.tela !== "login" && jvClaro);
    try { const tc = document.querySelector('meta[name="theme-color"]'); if (tc) tc.setAttribute("content", S.dev === "j" && S.tela !== "login" ? (jvClaro ? "#FAF8F5" : "#111214") : "#FAF8F2"); } catch (e) {}
    raiz.innerHTML = `<div class="tela">${html}</div><div class="toast" id="toast" role="status" aria-live="polite"></div>`;
    if (topo) { const r = raiz.querySelector(".rolagem, .grat, .login"); if (r) r.scrollTop = 0; }
    if (S.tela === "c-mom" && S.etapa2) desenharTimer();
    if (S.tela === "share") atualizarPrevia();
  }

  /* ============================================================
     Ações
     ============================================================ */
  raiz.addEventListener("click", async (ev) => {
    const el = ev.target.closest("[data-acao]");
    if (!el) return;
    const a = el.dataset.acao;
    const c = S.user && S.config && S.perfil ? C() : null;
    switch (a) {
      case "voltar": voltar(); break;
      case "esqueci": {
        const num = String((S.config && S.config.whatsapp_suporte) || "5544984373004").replace(/\D/g, "");
        const u = G.normalizarUsuario(S.login.usuario);
        const texto = `Olá, esqueci a senha do 365 dias de gratidão. Meu usuário é ${u || "___"}`;
        window.open(`https://wa.me/${num}?text=${encodeURIComponent(texto)}`, "_blank");
        break;
      }
      case "aba-entrar": S.login.aba = "entrar"; S.login.erro = ""; render(); break;
      case "aba-criar": S.login.aba = "criar"; S.login.erro = ""; S.login.nome = ""; S.login.usuario = ""; render(); break;
      case "bv-ok": S.boasVindas = null; render(); break;
      case "menu": S.menu = true; try { history.pushState({ m: 1 }, ""); } catch (e) {} render(); break;
      case "menu-fechar": history.back(); break;
      case "painel": location.href = "admin.html"; break;
      case "sair": pararTimer(); await sb.auth.signOut(); S.user = null; S.perfil = null; S.conclusoes = new Map(); S.pilha = []; S.menu = false; S.tela = "login"; render(true); break;
      case "nav-home": ir("home", {}, { raiz: true }); break;
      case "nav-hoje":
        if (c.pre) { if (S.config.mostrar_exemplo !== false) ir("exemplo", {}, { raiz: true }); else G.toast(`O plano começa em ${G.fmtNum(c.lanc)}.`); }
        else if (c.aguardando) G.toast("Este dia está sendo preparado. Volte em breve.");
        else ir("dev", { dia: c.card }, { raiz: true });
        break;
      case "nav-prog": ir("prog", {}, { raiz: true }); break;
      case "abrir-dia": {
        const n = +el.dataset.dia;
        if (S.tela === "jornada" && S.p.teste) { G.toast(`Os dias abrem a partir de ${G.fmtNum(c.lanc)}.`); break; }
        if (c.podeAbrir(n)) { ir("dev", { dia: n }); break; }
        if (c.pre) G.toast(`O plano começa em ${G.fmtNum(c.lanc)}.`);
        else if (n <= c.liberado && !c.temTexto(n)) G.toast("Este dia está sendo preparado. Volte em breve.");
        else G.toast(`O Dia ${n} abre depois que você concluir os dias anteriores, um de cada vez.`);
        break;
      }
      case "exemplo": ir("exemplo"); break;
      case "convite": S.share.tab = "c"; ir("share", {}); break;
      case "min": pararTimer(); S.timer.min = +el.dataset.min; S.timer.secs = S.timer.min * 60; render(); break;
      case "timer": alternarTimer(); break;
      case "concluir-teste": ir("prog", { teste: true, feitoDia: "teste" }, { raiz: true }); break;
      case "concluir": {
        const n = S.p.dia;
        if (c.feito(n)) { ir("prog", { feitoDia: n }, { raiz: true }); break; }
        if (c.previa) { S.concPrev.set(n, G.hoje()); ir("prog", { feitoDia: n }, { raiz: true }); break; }
        el.disabled = true;
        const { error } = await sb.from("progresso").insert({ user_id: S.user.id, dia: n });
        if (error && !String(error.message || "").toLowerCase().includes("duplicate")) { el.disabled = false; G.toast(G.traduzirErro(error)); break; }
        S.conclusoes.set(n, G.hoje());
        ir("prog", { feitoDia: n }, { raiz: true });
        break;
      }
      case "arvore": ir("arvore", { teste: !!el.dataset.teste }); break;
      case "jornada": ir("jornada", { j: +el.dataset.j, teste: !!el.dataset.teste }); break;
      case "reler-teste": ir("exemplo", { leitura: true }); break;
      case "compartilhar": {
        const dia = el.dataset.dia ? +el.dataset.dia : S.p.dia;
        S.share.tab = el.dataset.tab || (c.pre ? "c" : "v"); S.share.parte = +el.dataset.parte || 0;
        ir("share", { dia });
        break;
      }
      case "share-tab": S.share.tab = el.dataset.tab; S.share.parte = 0; render(); break;
      case "share-parte": S.share.parte = +el.dataset.i; render(); break;
      case "montar-bloco": {
        const atual = blocosM().slice(), k = el.dataset.b, i = atual.indexOf(k);
        if (i >= 0) { if (atual.length === 1) { G.toast("Deixe pelo menos um item na imagem."); break; } atual.splice(i, 1); }
        else atual.push(k);
        S.share.blocos = BLOCOS_M.map(([x]) => x).filter((x) => atual.includes(x)); render(); break;
      }
      case "modelo": S.share.modelo = +el.dataset.i; render(); break;
      case "enviar": enviar(el.dataset.para); break;
      case "copiar-msg": { const ok = await G.copiar(conteudoShare().msg); G.toast(ok ? "Mensagem copiada. É só colar no WhatsApp junto com a imagem." : "Não foi possível copiar."); break; }
      case "tam-menos": tam = Math.max(0, tam - 1); aplicarTam(); break;
      case "tam-mais": tam = Math.min(3, tam + 1); aplicarTam(); break;
      /* ---------- Casais ---------- */
      case "dev-g": S.dev = "g"; try { localStorage.setItem("g365_dev", "g"); } catch (e) {} ir("home", {}, { raiz: true }); break;
      case "dev-c": S.dev = "c"; try { localStorage.setItem("g365_dev", "c"); } catch (e) {} ir("c-home", {}, { raiz: true }); break;
      case "c-nav-home": ir("c-home", {}, { raiz: true }); break;
      /* ---------- Jovens ---------- */
      case "dev-j": {
        S.menu = false;
        try { await carregarJovens(); } catch (e) { G.toast("Não foi possível abrir agora. Verifique a internet e tente de novo."); render(); break; }
        S.dev = "j"; try { localStorage.setItem("g365_dev", "j"); } catch (e) {} ir("j-home", {}, { raiz: true }); break;
      }
      case "j-nav-home": ir("j-home", {}, { raiz: true }); break;
      case "j-tema": jvClaro = !jvClaro; try { localStorage.setItem("g365_jv_tema", jvClaro ? "claro" : "escuro"); } catch (e) {} render(); break;
      case "j-nav-prog": ir("j-prog", {}, { raiz: true }); break;
      case "j-nav-hoje": {
        const cj = CJ();
        if (cj.pre) G.toast(`Começa em ${G.fmtNum(cj.lanc)}.`);
        else ir("j-dev", { dia: cj.card }, { raiz: true });
        break;
      }
      case "j-abrir": {
        const n = +el.dataset.dia, cj = CJ();
        if (n >= 1 && n <= cj.liberado) ir("j-dev", { dia: n });
        else G.toast(cj.pre ? `Começa em ${G.fmtNum(cj.lanc)}.` : `O Dia ${n} libera depois que você concluir os dias anteriores, um por dia.`);
        break;
      }
      case "j-jornada": ir("j-jornada", { j: +el.dataset.j }); break;
      case "j-concluir": {
        const n = S.p.dia;
        if (S.concJov.has(n)) { ir("j-prog", { feitoDia: n }, { raiz: true }); break; }
        el.disabled = true;
        const { error } = await sb.from("progresso_jovens").insert({ user_id: S.user.id, dia: n });
        if (error && !String(error.message || "").toLowerCase().includes("duplicate")) { el.disabled = false; G.toast(G.traduzirErro(error)); break; }
        S.concJov.set(n, G.hoje());
        ir("j-prog", { feitoDia: n }, { raiz: true });
        break;
      }
      case "c-nav-prog": ir("c-prog", {}, { raiz: true }); break;
      case "c-nav-hoje": {
        const cc = CC();
        if (cc.pre) ir("c-dev", { teste: true }, { raiz: true });
        else if (cc.aguardando) G.toast("O próximo dia está sendo preparado. Volte em breve.");
        else ir("c-dev", { dia: cc.card }, { raiz: true });
        break;
      }
      case "c-abrir": { const n = +el.dataset.dia, cc = CC(); if (n >= 1 && n <= cc.liberado) ir("c-dev", { dia: n }); break; }
      case "c-teste": ir("c-dev", { teste: true }); break;
      case "c-reler-teste": ir("c-dev", { teste: true, leitura: true }); break;
      case "c-momento-teste": S.timer = { min: S.timer.min, secs: S.timer.min * 60, run: false, iv: null }; S.etapa2 = true; ir("c-mom", { teste: true }); break;
      case "c-momento": S.timer = { min: S.timer.min, secs: S.timer.min * 60, run: false, iv: null }; S.etapa2 = true; ir("c-mom", { dia: S.p.dia }); break;
      case "c-etapa2": S.etapa2 = true; try { history.pushState({ e2: 1 }, ""); } catch (e) {} render(true); break;
      case "c-compartilhar": {
        S.share.tab = el.dataset.tab || "v"; S.share.parte = +el.dataset.parte || 0;
        const p = {}; if (el.dataset.dia) p.dia = +el.dataset.dia; if (el.dataset.teste) p.teste = true;
        ir("share", p);
        break;
      }
      case "c-etapa": ir("c-etapa", { e: +el.dataset.e, teste: !!el.dataset.teste }); break;
      case "c-concluir": {
        if (S.p.teste) { pararTimer(); ir("c-prog", { teste: true, feitoDia: 1 }, { raiz: true }); break; }
        const n = S.p.dia;
        if (S.concCasal.has(n)) { ir("c-prog", { feitoDia: n }, { raiz: true }); break; }
        el.disabled = true;
        pararTimer();
        const { error } = await sb.from("progresso_casal").insert({ user_id: S.user.id, dia: n });
        if (error && !String(error.message || "").toLowerCase().includes("duplicate")) { el.disabled = false; G.toast(G.traduzirErro(error)); break; }
        S.concCasal.set(n, G.hoje());
        ir("c-prog", { feitoDia: n }, { raiz: true });
        break;
      }
    }
  });

  raiz.addEventListener("input", (ev) => {
    if (ev.target.id === "in-nome") S.login.nome = ev.target.value;
    if (ev.target.id === "in-usuario") {
      S.login.usuario = ev.target.value;
      const av = document.getElementById("aviso-usuario"), t = avisoUsuario(ev.target.value);
      if (av) { av.innerHTML = t; av.hidden = !t; }
    }
    if (ev.target.id === "ver-senha") { const s = document.getElementById("in-senha"); if (s) s.type = ev.target.checked ? "text" : "password"; }
  });

  raiz.addEventListener("submit", async (ev) => {
    if (ev.target.id !== "form-login") return;
    ev.preventDefault();
    const L = S.login, criar = L.aba === "criar";
    const nome = (L.nome || "").trim(), usuario = usuarioDe(L.usuario), senha = (document.getElementById("in-senha") || {}).value || "";
    const falha = (m) => { L.erro = m; render(); };
    if (criar && nome.length < 2) return falha("Informe seu nome.");
    if (!/^[a-z0-9._]{3,20}$/.test(usuario)) return falha(criar ? "Crie um usuário de 3 a 20 letras ou números, sem espaço. Exemplo: jhony" : "Digite o usuário que você criou no cadastro (não é o e-mail).");
    if (senha.length < 6) return falha("A senha precisa ter pelo menos 6 caracteres.");
    const btn = document.getElementById("btn-entrar"); if (btn) { btn.disabled = true; btn.textContent = "Aguarde…"; }
    try {
      let res;
      if (criar) {
        res = await sb.auth.signUp({ email: G.emailDe(usuario), password: senha, options: { data: { nome, usuario } } });
        if (res.error) throw res.error;
        if (!res.data.session) throw new Error("email not confirmed");
      } else {
        res = await sb.auth.signInWithPassword({ email: G.emailDe(usuario), password: senha });
        if (res.error) throw res.error;
      }
      S.user = res.data.user;
      if (criar) S.boasVindas = usuario;
      L.erro = ""; L.nome = ""; L.usuario = "";
      await carregarTudo();
      S.pilha = []; S.tela = telaInicial(); S.p = {};
      render(true);
    } catch (e) {
      falha(G.traduzirErro(e));
    }
  });

  document.addEventListener("visibilitychange", () => {
    if (document.visibilityState === "visible" && S.user && (S.tela === "home" || S.tela === "c-home" || S.tela === "j-home")) render();
  });

  /* ============================================================
     Início
     ============================================================ */
  (async () => {
    if (!G.configurado) { S.tela = "config"; render(); return; }
    try {
      const { data } = await sb.auth.getSession();
      if (data.session) {
        S.user = data.session.user;
        await carregarTudo();
        S.tela = telaInicial();
      } else {
        await carregarConfigPublica();
        S.tela = "login";
      }
    } catch (e) {
      try { await carregarConfigPublica(); } catch (_) {}
      S.tela = "login";
    }
    try { history.replaceState({ g: 0 }, ""); } catch (e) {}
    render(true);
  })();
})();
