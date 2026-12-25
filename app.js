/* =====================================================================
   Finanças Pro — app.js (arquivo único do aplicativo)

   Índice
     1. Estado e utilitários
     2. Avisos na tela e janelas (modais)
     3. Autenticação e perfil
     4. Navegação e topo
     5. Lançamentos (extrato) e categorias
     6. Contas fixas
     7. Cartões, faturas e compras
     8. Dívidas
     9. Metas
    10. Notas
    11. Clientes
    12. Revenda
    13. Início, gráficos e análises
    14. Calculadora
    15. Tema, PIN, avisos, backup e calendário
    16. Inicialização
   ===================================================================== */

/* ===================================================================
   1. ESTADO E UTILITÁRIOS
   =================================================================== */
const CHAVE_DADOS = 'financas_pro_max', CHAVE_NOTAS = 'financas_notas', CHAVE_AUTH = 'financas_auth';
const MESES_C = ['Jan', 'Fev', 'Mar', 'Abr', 'Mai', 'Jun', 'Jul', 'Ago', 'Set', 'Out', 'Nov', 'Dez'];
const LISTAS = ['movs', 'cartoes', 'dividas', 'metas', 'lixeira', 'historicoQuitados', 'revenda', 'fixosIgnorados', 'clientes', 'movDividas'];

function novoDados() {
    const d = { config: { dark: false, oculto: false, modoVisual: 'auto' } };
    LISTAS.forEach(k => { d[k] = []; });
    return d;
}
function normalizarDados(d) { // garante a estrutura mesmo com backups/versões antigas
    if (!d || typeof d !== 'object' || Array.isArray(d)) d = novoDados();
    LISTAS.forEach(k => { if (!Array.isArray(d[k])) d[k] = []; });
    if (!d.config || typeof d.config !== 'object') d.config = { dark: false, oculto: false };
    try { migrarFimFixo(d); } catch (e) { console.error('migração de fixas', e); }
    try { migrarPagamentosCartao(d); } catch (e) { console.error('migração de parcelas', e); }
    try { migrarMovsDividas(d); } catch (e) { console.error('migração de dívidas', e); }
    carimbarPagamentos(d, ''); // o que já existia não tem hora registrada
    return d;
}
function migrarFimFixo(d) { // preserva as repetições que já estavam canceladas
    if (d.config.migFimFixo) return; d.config.migFimFixo = 1;
    const g = {}, fixas = new Set();
    d.movs.forEach(m => { if (!m.data || !m.desc) return; const k = m.tipo + '|' + m.desc; if (m.fixo) fixas.add(k); if (!g[k] || m.data > g[k].data) g[k] = m; });
    Object.keys(g).forEach(k => { if (fixas.has(k) && !g[k].fixo) g[k].fimFixo = true; });
}
// Guarda o momento em que cada pagamento foi registrado ('' = anterior a este recurso)
function carimbarPagamentos(d, agora) {
    const c = o => { if (o && typeof o === 'object' && !('ts' in o)) o.ts = agora; };
    (d.movs || []).forEach(m => { if (m.fixo && m.pago) { if (!('pagoTs' in m)) m.pagoTs = agora; } else delete m.pagoTs; });
    (d.movDividas || []).forEach(c);
    (d.cartoes || []).forEach(k => { (k.compras || []).forEach(x => (x.pagamentos || []).forEach(c)); Object.values(k.fixasPagas || {}).forEach(c); });
}
function historicoPagamentos() { // tudo que foi pago por você, do mais recente ao mais antigo
    const out = [], iso = x => { const m = String(x || '').match(/^(\d{2})\/(\d{2})\/(\d{4})$/); return m ? m[3] + '-' + m[2] + '-' + m[1] : String(x || '').substring(0, 10); };
    const add = (data, ts, desc, origem, valor) => { if (data && Number(valor) > 0) out.push({ data: iso(data), ts: ts || '', desc, origem, valor: Number(valor) }); };
    dados.movs.filter(m => m.fixo && !m.cartaoId && m.tipo === 'saida' && m.pago).forEach(m => add(m.pagoEm || m.data, m.pagoTs, m.desc, 'Conta fixa', m.valor));
    (dados.movDividas || []).filter(m => m.tipo === 'eu-devo').forEach(m => add(m.data, m.ts, m.desc || m.nome || 'Dívida', 'Dívida', m.valor));
    (dados.cartoes || []).forEach(card => {
        (card.compras || []).filter(c => !c.emprestado).forEach(c => (c.pagamentos || []).filter(p => !p.anterior).forEach(p => add(p.data, p.ts, c.desc, card.nome, p.valor)));
        Object.entries(card.fixasPagas || {}).forEach(([k, pg]) => {
            if (!pg || pg.anterior) return;
            const corte = k.indexOf('|'), it = itensFatura(card, k.slice(0, corte)).find(i => !i.c.emprestado && (i.c.fixa || i.c.mov) && _fixaKey(i.c) === k.slice(corte + 1));
            if (it) add(pg.data, pg.ts, it.c.desc, card.nome, it.valor);
        });
    });
    return out.sort((a, b) => (b.data + b.ts).localeCompare(a.data + a.ts));
}
function abrirHistorico() {
    if (!verificarAcesso()) return;
    const meses = {};
    historicoPagamentos().forEach(p => (meses[p.data.substring(0, 7)] = meses[p.data.substring(0, 7)] || []).push(p));
    const dia = d => d.substring(8, 10) + '/' + d.substring(5, 7) + '/' + d.substring(0, 4);
    const hora = t => t ? 'às ' + new Date(t).toLocaleTimeString('pt-BR', { hour: '2-digit', minute: '2-digit' }) : 'hora não registrada';
    const corpo = Object.keys(meses).sort().reverse().map(ym => '<div class="d-flex justify-content-between fw-bold border-bottom py-2 mt-2"><span>' + MESES_L[Number(ym.substring(5)) - 1] + ' ' + ym.substring(0, 4) + '</span><span class="money-value">' + brl(meses[ym].reduce((t, p) => t + p.valor, 0)) + '</span></div>'
        + meses[ym].map(p => '<div class="d-flex justify-content-between gap-2 py-2 border-bottom"><div><div>' + escaparHTML(p.desc) + '</div><small class="text-muted">' + escaparHTML(p.origem) + ' • ' + dia(p.data) + ' • ' + hora(p.ts) + '</small></div><b class="money-value text-nowrap">' + brl(p.valor) + '</b></div>').join('')).join('');
    modalDin('modalHistorico', '<div class="frm-head"><span class="frm-ic"><i class="fas fa-clock-rotate-left"></i></span><div class="frm-ht"><h5>Histórico de pagamentos</h5><small>Tudo o que você já pagou</small></div><button type="button" class="btn-close" data-bs-dismiss="modal" aria-label="Fechar"></button></div><div class="frm-body" style="max-height:65vh;overflow-y:auto">' + (corpo || '<div class="text-center text-muted py-3">Nenhum pagamento registrado.</div>') + '</div>', true).show();
}
// Pagamentos/recebimentos de dívidas saem do extrato geral e vão para o extrato próprio das Dívidas
function migrarMovsDividas(d) {
    if (d.config.migMovDiv) return; d.config.migMovDiv = 1;
    const ant = [], resto = [];
    d.movs.forEach(m => { if (m.cat === 'Dívidas' && /^(Pagamento|Recebimento): /.test(m.desc || '')) ant.push(m); else resto.push(m); });
    if (!ant.length) return;
    ant.forEach(m => d.movDividas.push({ id: m.id, dividaId: 0, nome: m.desc.replace(/^(Pagamento|Recebimento): /, '').replace(/ \(dia \d+\)$/, ''), tipo: m.tipo === 'entrada' ? 'me-devem' : 'eu-devo', desc: '', valor: m.valor, data: m.data, hora: m.hora || '', modo: 'migrado', ref: '', parcelas: 0, forma: '', obs: '', antes: null }));
    d.movs = resto;
}
// Pagamentos antigos eram um "saldo acumulado" da compra. Agora cada pagamento pertence a UMA parcela (p.ym = mês da fatura).
function migrarPagamentosCartao(d) {
    (d.cartoes || []).forEach(card => (card.compras || []).forEach(c => {
        if (c.pagV2) return; c.pagV2 = true; if (c.fixa) return;
        const pags = c.pagamentos || [], parc = c.valorTotal / (c.parcelas || 1), base = mesFatura(card, c), novos = [], ocup = {};
        let pool = 0, dt = '', hr = '';
        pags.forEach(p => {
            if (p.ym) { novos.push(p); ocup[p.ym] = (ocup[p.ym] || 0) + p.valor; return; }
            if (p.antecipada) { const ym = ymAdd(base, Number(p.numParcela) || 0); novos.push({ ...p, ym }); ocup[ym] = (ocup[ym] || 0) + p.valor; return; }
            pool += p.valor; dt = p.data; hr = p.hora;
        });
        for (let i = 0; i < (c.parcelas || 1) && pool > 0.004; i++) { // mesma regra antiga: o saldo pago cobre as parcelas em ordem
            const ym = ymAdd(base, i), falta = Math.max(0, parc - (ocup[ym] || 0)); if (falta <= 0.004) continue;
            const v = Math.min(falta, pool); novos.push({ valor: Math.round(v * 100) / 100, data: dt, hora: hr, ym, migrada: true }); pool -= v;
        }
        c.pagamentos = novos;
    }));
}
let dados = (() => {
    try { const s = localStorage.getItem(CHAVE_DADOS); return normalizarDados(s && s !== 'undefined' ? JSON.parse(s) : null); }
    catch (e) { console.error('Falha ao ler localStorage, usando dados vazios:', e); return novoDados(); }
})();
let notas = (() => { try { const n = JSON.parse(localStorage.getItem(CHAVE_NOTAS)); return Array.isArray(n) ? n : []; } catch (e) { return []; } })();

let usuarioAtivo = sessionStorage.getItem('user_ativo') || localStorage.getItem('user_lembrado') || null;
let mesAtual = '';                 // mês selecionado (AAAA-MM), definido na inicialização
let filtroAtual = 'tudo';          // extrato: todos | fatura | tudo | entrada | saida
let _buscaRotulo = '';
let buscaAtual = '';               // extrato: texto da busca
let cartaoContexto = null;         // cartão aberto na tela de compras
let diaAtual = '';                 // extrato: '' = mês inteiro, ou um dia (AAAA-MM-DD)
let abaCartao = 'fatura';          // tela do cartão: fatura | todas
let buscaDividaAtual = '', ordemDividaAtual = 'data-recente', statusDividaAtual = 'todas';
let meuGrafico = null, _secAtual = 'inicio';

// ---------- datas e formatação ----------
function hojeISO() { // data LOCAL (toISOString usa UTC e virava o dia às 21h)
    const d = new Date();
    return d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0') + '-' + String(d.getDate()).padStart(2, '0');
}
const isoDe = d => d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0') + '-' + String(d.getDate()).padStart(2, '0');
const horaAgora = () => { const d = new Date(); return String(d.getHours()).padStart(2, '0') + ':' + String(d.getMinutes()).padStart(2, '0'); };
const dataBR = s => s ? s.split('-').reverse().join('/') : '';
const dataCompletaBR = s => s.substring(8, 10) + '/' + s.substring(5, 7) + '/' + s.substring(0, 4);
const diaMes = s => s.substring(8, 10) + '/' + s.substring(5, 7);
const rotuloMes = ym => ym.split('-').reverse().join('/');
const _mesSel = () => mesAtual;
function ymAdd(ym, n) { let [a, m] = ym.split('-').map(Number); m += n; a += Math.floor((m - 1) / 12); m = ((m - 1) % 12 + 12) % 12 + 1; return a + '-' + String(m).padStart(2, '0'); }
function addMesData(s) { const [a, m, d] = s.split('-').map(Number), ym = ymAdd(a + '-' + String(m).padStart(2, '0'), 1), [a2, m2] = ym.split('-').map(Number); return ym + '-' + String(Math.min(d, new Date(a2, m2, 0).getDate())).padStart(2, '0'); }
function ordemMov(a, b) { return (b.data || '').localeCompare(a.data || '') || (b.hora || '').localeCompare(a.hora || '') || (b.id - a.id); }
function escaparHTML(s) { return (s === undefined || s === null) ? '' : String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;').replace(/'/g, '&#039;'); }
function brl(v) { return 'R$ ' + (Number(v) || 0).toLocaleString('pt-BR', { minimumFractionDigits: 2, maximumFractionDigits: 2 }); }
const arred = v => Math.round(v * 100) / 100;
const fmtMoeda = v => (Number(v) || 0).toLocaleString('pt-BR', { minimumFractionDigits: 2, maximumFractionDigits: 2 }); // valor para dentro de campos com máscara
const soDigitos = s => String(s || '').replace(/\D/g, '');

// ---------- campos de formulário ----------
const campo = id => { const e = document.getElementById(id); return e ? e.value : ''; };
const setCampo = (id, v) => { const e = document.getElementById(id); if (e) e.value = (v === undefined || v === null) ? '' : v; };
const marcado = id => { const e = document.getElementById(id); return !!(e && e.checked); };
function lerMoeda(id) { return parseFloat((campo(id) || '').replace(/\./g, '').replace(',', '.')) || 0; }
function lerMoedaTexto(t) { return parseFloat(String(t || '').replace(/\./g, '').replace(',', '.')) || 0; }
function mascaraMoeda(ev) { // máscara 1.234,56 enquanto digita
    const n = ev.target.value.replace(/\D/g, '');
    ev.target.value = n ? new Intl.NumberFormat('pt-BR', { minimumFractionDigits: 2 }).format(parseFloat(n) / 100) : '';
}

// ---------- gravação ----------
function ehVisitante() { return sessionStorage.getItem('user_ativo') === 'visitante' || usuarioAtivo === 'visitante'; }
// O modo visitante NUNCA grava: senão apagaria os dados reais do aparelho.
let _avisoQuota = 0;
function gravarLocal(chave, valor) { // grava e avisa se o armazenamento estiver cheio/bloqueado (antes dava erro silencioso)
    try { localStorage.setItem(chave, JSON.stringify(valor)); return true; }
    catch (e) {
        if (Date.now() - _avisoQuota > 5000) { _avisoQuota = Date.now(); avisar('NÃO FOI POSSÍVEL SALVAR: o armazenamento do aparelho está cheio ou bloqueado. Exporte um backup agora e libere espaço (apague itens da Lixeira ou antigos).', 'erro'); }
        console.error('gravação falhou', e); return false;
    }
}
function persistir() { if (ehVisitante()) return true; carimbarPagamentos(dados, new Date().toISOString()); return gravarLocal(CHAVE_DADOS, dados); }
function persistirNotas() { return ehVisitante() ? true : gravarLocal(CHAVE_NOTAS, notas); }
function salvarERender() {
    if (ehVisitante()) { renderTudo(); return; }
    const mb = (JSON.stringify(dados).length * 2) / (1024 * 1024);
    if (mb > 4.5) avisar('ATENÇÃO: seu armazenamento local está quase cheio (' + mb.toFixed(2) + 'MB). Exporte um backup agora para não perder dados!', 'erro');
    persistir();
    renderTudo();
}

/* ===================================================================
   2. AVISOS NA TELA E JANELAS (MODAIS)
   =================================================================== */
function avisar(msg, tipo) { // aviso na tela (no lugar do alert bloqueante)
    let c = document.getElementById('toast-box');
    if (!c) { c = document.createElement('div'); c.id = 'toast-box'; document.body.appendChild(c); }
    const erro = tipo ? tipo === 'erro' : /incorret|inválid|Informe|insuficiente|maior que|Erro|não pode|Preencha|Cadastre|Selecione/i.test(msg);
    const t = document.createElement('div');
    t.className = 'toast-fp ' + (erro ? 'erro' : 'ok');
    t.innerHTML = '<i class="fas ' + (erro ? 'fa-circle-exclamation' : 'fa-circle-check') + ' me-2"></i>' + escaparHTML(msg);
    c.appendChild(t);
    requestAnimationFrame(() => t.classList.add('on'));
    t.onclick = () => t.remove();
    setTimeout(() => { t.classList.remove('on'); setTimeout(() => t.remove(), 300); }, Math.min(12000, 2500 + String(msg).length * 45));
}
const erro = msg => avisar(msg, 'erro');

// Uma única instância por janela (criar várias deixava fundos escuros "presos" na tela)
function mostrarModal(id) { const el = document.getElementById(id); if (el) bootstrap.Modal.getOrCreateInstance(el).show(); }
function ocultarModal(id) { const el = document.getElementById(id), i = el && bootstrap.Modal.getInstance(el); if (i) i.hide(); }
const _ocultar = ocultarModal;
function modalDin(id, html, form) { // janela criada por código (clientes, avisos...). form=true usa o layout de formulário
    let m = document.getElementById(id);
    if (!m) { m = document.createElement('div'); m.className = 'modal fade'; m.id = id; m.tabIndex = -1; document.body.appendChild(m); }
    m.classList.toggle('frm-modal', !!form);
    m.innerHTML = form ? '<div class="modal-dialog modal-dialog-centered"><div class="modal-content frm">' + html + '</div></div>'
        : '<div class="modal-dialog modal-dialog-centered modal-dialog-scrollable"><div class="modal-content"><button type="button" class="btn-close fp-x" data-bs-dismiss="modal" aria-label="Fechar"></button>' + html + '</div></div>';
    if (form) iniciarFormularios(m);
    return bootstrap.Modal.getOrCreateInstance(m);
}
// ---------- controles dos formulários: segmentado, atalhos, prévias ----------
function iniciarFormularios(raiz) {
    (raiz || document).querySelectorAll('.frm-seg[data-for]').forEach(seg => {
        if (seg.dataset.pronto) return; const sel = document.getElementById(seg.dataset.for); if (!sel) return; seg.dataset.pronto = 1;
        seg.innerHTML = [...sel.options].map(o => '<button type="button" data-v="' + o.value + '">' + o.text + '</button>').join('');
        seg.addEventListener('click', e => { const b = e.target.closest('button[data-v]'); if (!b) return; sel.value = b.dataset.v; sel.dispatchEvent(new Event('change', { bubbles: true })); sincronizarFormularios(); });
    });
    (raiz || document).querySelectorAll('.frm-chips[data-for]').forEach(box => {
        if (box.dataset.pronto) return; const inp = document.getElementById(box.dataset.for); if (!inp) return; box.dataset.pronto = 1;
        box.innerHTML = box.dataset.vals.split(',').map(v => '<button type="button" data-v="' + v + '">' + v + (box.dataset.suf || '') + '</button>').join('');
        box.addEventListener('click', e => { const b = e.target.closest('button[data-v]'); if (!b || inp.disabled) return; inp.value = b.dataset.v; inp.dispatchEvent(new Event('input', { bubbles: true })); inp.dispatchEvent(new Event('change', { bubbles: true })); sincronizarFormularios(); });
    });
    sincronizarFormularios();
}
function sincronizarFormularios() {
    if (document.getElementById('jur-res')) { calcJuros(); calcInvest(); }
    if (document.getElementById('div-resumo')) atualizarResumoDivida();
    document.querySelectorAll('.frm-seg[data-for]').forEach(seg => {
        const sel = document.getElementById(seg.dataset.for); if (!sel) return;
        seg.querySelectorAll('button').forEach(b => b.classList.toggle('on', b.dataset.v === sel.value));
        if (seg.dataset.tones) { const m = seg.closest('.frm-modal'); if (m) m.dataset.tone = sel.value; }
    });
    document.querySelectorAll('.frm-chips[data-for]').forEach(box => { const i = document.getElementById(box.dataset.for); if (i) box.querySelectorAll('button').forEach(b => { b.classList.toggle('on', String(i.value) === b.dataset.v); b.disabled = i.disabled; }); });
    const cp = document.getElementById('card-preview');
    if (cp) { // cartão: prévia ao vivo e ciclo só para crédito
        const cor = campo('card-cor-custom') || '#57005F', final = soDigitos(campo('card-final')).slice(-4), deb = campo('card-tipo') === 'Débito';
        cp.style.background = 'linear-gradient(135deg,' + cor + ',' + shade(cor, .35) + ')'; cp.style.color = campo('card-cor-fonte') || '#fff';
        document.getElementById('cp-nome').innerText = campo('card-nome').trim() || 'Nome do cartão';
        document.getElementById('cp-num').innerText = '•••• •••• •••• ' + (final || '••••');
        document.getElementById('cp-info').innerText = [campo('card-banco'), campo('card-bandeira')].filter(Boolean).join(' • ');
        document.getElementById('cp-tipo').innerText = campo('card-tipo') || 'Crédito';
        const w = document.getElementById('card-ciclo-wrap'); if (w) w.classList.toggle('d-none', deb);
    }
    const rm = document.getElementById('revenda-margem');
    if (rm) { // revenda: lucro e margem
        const c = lerMoeda('revenda-vlr-compra'), v = lerMoeda('revenda-vlr-venda'), q = Math.max(1, parseInt(campo('revenda-qtd')) || 1);
        rm.innerHTML = (c > 0 && v > 0) ? 'Lucro por unidade: <b class="' + (v >= c ? 'text-success' : 'text-danger') + '">' + brl(v - c) + '</b> • Margem <b>' + (((v - c) / v) * 100).toFixed(0) + '%</b> • Lucro no estoque (' + q + '): <b>' + brl((v - c) * q) + '</b>' : 'Informe custo e venda para ver o lucro.';
    }
}
function ajustarQtdRevenda(n) { const i = document.getElementById('revenda-qtd'); i.value = Math.max(1, (parseInt(i.value) || 1) + n); sincronizarFormularios(); }
document.addEventListener('input', e => { if (e.target.closest && e.target.closest('.frm')) sincronizarFormularios(); });
document.addEventListener('change', e => { if (e.target.closest && e.target.closest('.frm')) sincronizarFormularios(); });
document.addEventListener('show.bs.modal', () => setTimeout(sincronizarFormularios, 0));
// Se sobrar algum fundo escuro sem janela aberta (toque duplo, por exemplo), limpa a tela.
function limparFundosPresos() {
    if (document.querySelector('.modal.show, .modal[style*="display: block"], .offcanvas.show')) return;
    document.querySelectorAll('.modal-backdrop').forEach(b => b.remove());
    document.body.classList.remove('modal-open'); document.body.style.removeProperty('overflow'); document.body.style.removeProperty('padding-right');
}

/* ===================================================================
   3. AUTENTICAÇÃO E PERFIL
      (senha e resposta secreta são guardadas com hash SHA-256 + salt;
       é proteção local do aparelho — o app não tem servidor)
   =================================================================== */
function sha256(ascii) {
    function rr(v, a) { return (v >>> a) | (v << (32 - a)); }
    const mp = Math.pow, mw = mp(2, 32);
    let i, j, result = '', words = [], bitLen = ascii.length * 8;
    const hash = [], k = [], isC = {}; let pc = 0;
    for (let c = 2; pc < 64; c++) {
        if (!isC[c]) { for (i = 0; i < 313; i += c) isC[i] = c; hash[pc] = (mp(c, .5) * mw) | 0; k[pc++] = (mp(c, 1 / 3) * mw) | 0; }
    }
    ascii += '\x80';
    while (ascii.length % 64 - 56) ascii += '\x00';
    for (i = 0; i < ascii.length; i++) { j = ascii.charCodeAt(i); words[i >> 2] |= j << ((3 - i) % 4) * 8; }
    words[words.length] = ((bitLen / mw) | 0); words[words.length] = bitLen;
    let H = hash.slice(0, 8);
    for (j = 0; j < words.length;) {
        const w = words.slice(j, j += 16), old = H; let h = H.slice(0, 8);
        for (i = 0; i < 64; i++) {
            const w15 = w[i - 15], w2 = w[i - 2], a = h[0], e = h[4];
            const t1 = h[7] + (rr(e, 6) ^ rr(e, 11) ^ rr(e, 25)) + ((e & h[5]) ^ ((~e) & h[6])) + k[i]
                + (w[i] = (i < 16) ? w[i] : (w[i - 16] + (rr(w15, 7) ^ rr(w15, 18) ^ (w15 >>> 3)) + w[i - 7] + (rr(w2, 17) ^ rr(w2, 19) ^ (w2 >>> 10))) | 0);
            const t2 = (rr(a, 2) ^ rr(a, 13) ^ rr(a, 22)) + ((a & h[1]) ^ (a & h[2]) ^ (h[1] & h[2]));
            h = [(t1 + t2) | 0].concat(h); h[4] = (h[4] + t1) | 0; h.length = 8;
        }
        for (i = 0; i < 8; i++) h[i] = (h[i] + old[i]) | 0;
        H = h;
    }
    for (i = 0; i < 8; i++) for (j = 3; j + 1; j--) { const b = (H[i] >> (j * 8)) & 255; result += (b < 16 ? '0' : '') + b.toString(16); }
    return result;
}
function hashSenha(s, salt) { return sha256(unescape(encodeURIComponent(salt + '|' + s))); }
function normResp(r) { return String(r).trim().toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, ''); }
function getAuth() { try { return JSON.parse(localStorage.getItem(CHAVE_AUTH)); } catch (e) { return null; } }
function salvarAuth(a) { localStorage.setItem(CHAVE_AUTH, JSON.stringify(a)); }
function novoSalt() { return Date.now().toString(36) + Math.random().toString(36).slice(2); }
function conferirSenha(a, p) { return a.passHash ? hashSenha(p, a.salt) === a.passHash : a.pass === p; }
function conferirResposta(a, r) { return a.respHash ? hashSenha(normResp(r), a.salt) === a.respHash : String(a.resposta) === r.trim().toLowerCase(); }
function migrarAuth(a) { // contas antigas (texto puro) viram hash no primeiro login
    if (a.passHash) return a;
    a.salt = novoSalt();
    a.passHash = hashSenha(a.pass || '', a.salt);
    a.respHash = hashSenha(normResp(a.resposta || ''), a.salt);
    delete a.pass; delete a.resposta;
    return a;
}
function toggleSenha(inputId, icon) {
    const input = document.getElementById(inputId), ver = input.type === 'password';
    input.type = ver ? 'text' : 'password';
    icon.classList.replace(ver ? 'fa-eye' : 'fa-eye-slash', ver ? 'fa-eye-slash' : 'fa-eye');
}
function toggleAuth(mode) {
    document.getElementById('login-form').style.display = mode === 'login' ? 'block' : 'none';
    document.getElementById('register-form').style.display = mode === 'register' ? 'block' : 'none';
    document.getElementById('recovery-form').style.display = mode === 'recovery' ? 'block' : 'none';
    if (mode === 'recovery') {
        document.getElementById('step-1-recovery').style.display = 'block';
        document.getElementById('step-2-recovery').style.display = 'none';
        document.getElementById('step-3-recovery').style.display = 'none';
    }
}
function cadastrarUsuario() {
    const u = campo('user-reg').trim(), p = campo('pass-reg').trim(), q = campo('pergunta-reg'), r = campo('resposta-reg').trim();
    if (!u || !p || !r) return erro('Preencha todos os campos!');
    if (p.length < 4) return erro('A senha precisa ter pelo menos 4 caracteres.');
    if (getAuth()) return erro('Já existe uma conta neste aparelho. Use "Esqueci a senha" para redefinir o acesso.');
    const salt = novoSalt();
    salvarAuth({ user: u, salt, passHash: hashSenha(p, salt), pergunta: q, respHash: hashSenha(normResp(r), salt) });
    avisar('Conta criada com sucesso!'); toggleAuth('login');
}
function fazerLogin() {
    const u = campo('user-login').trim(), p = campo('pass-login').trim(), a = getAuth();
    if (!a) return erro('Nenhuma conta encontrada! Por favor, cadastre-se.');
    if (u !== a.user || !conferirSenha(a, p)) return erro('Usuário ou senha incorretos!');
    salvarAuth(migrarAuth(a));
    if (marcado('lembrar-login')) localStorage.setItem('user_lembrado', u); else localStorage.removeItem('user_lembrado');
    sessionStorage.setItem('user_ativo', u); usuarioAtivo = u;
    atualizarNomeUsuarioTela(u);
    document.getElementById('tela-login').style.display = 'none';
    processarLancamentosFixos(); renderTudo();
}
function verificarUsuarioRecuperacao() {
    const a = getAuth();
    if (a && campo('user-rec').trim() === a.user) {
        document.getElementById('txt-pergunta-exibida').innerText = a.pergunta;
        document.getElementById('step-1-recovery').style.display = 'none';
        document.getElementById('step-2-recovery').style.display = 'block';
    } else erro('Usuário não encontrado!');
}
function validarRespostaSeguranca() {
    const a = getAuth();
    if (a && conferirResposta(a, campo('resposta-rec'))) {
        document.getElementById('step-2-recovery').style.display = 'none';
        document.getElementById('step-3-recovery').style.display = 'block';
    } else erro('Resposta incorreta!');
}
function redefinirSenha() {
    const np = campo('nova-pass-rec').trim();
    if (np.length < 4) return erro('A nova senha precisa ter pelo menos 4 caracteres.');
    const a = migrarAuth(getAuth());
    a.passHash = hashSenha(np, a.salt); salvarAuth(a);
    avisar('Senha alterada! Faça login novamente.'); toggleAuth('login');
}
function entrarVisitante() {
    sessionStorage.setItem('user_ativo', 'visitante'); usuarioAtivo = 'visitante';
    dados = novoDados(); notas = []; // estrutura isolada em memória: o visitante nunca grava
    atualizarNomeUsuarioTela('Visitante');
    document.getElementById('tela-login').style.display = 'none';
    renderTudo();
}
function verificarAcesso() {
    if (ehVisitante()) { erro('Crie uma conta para salvar seus dados!'); return false; }
    return true;
}
function carregarDadosPerfil() {
    if (ehVisitante()) return;
    const a = getAuth(), i = document.getElementById('novo-user-perfil');
    if (a && i) i.value = a.user;
}
function atualizarPerfilUsuario() {
    if (!verificarAcesso()) return;
    let a = getAuth(); if (!a) return erro('Conta não encontrada!');
    const nu = campo('novo-user-perfil').trim(), np = campo('nova-pass-perfil').trim();
    if (!nu) return erro('O campo de usuário não pode ficar vazio!');
    if (!conferirSenha(a, campo('senha-atual-perfil').trim())) return erro('Senha atual incorreta!');
    if (np && np.length < 4) return erro('A nova senha precisa ter pelo menos 4 caracteres.');
    a = migrarAuth(a); a.user = nu;
    if (np) a.passHash = hashSenha(np, a.salt);
    salvarAuth(a);
    if (localStorage.getItem('user_lembrado')) localStorage.setItem('user_lembrado', nu);
    sessionStorage.setItem('user_ativo', nu); usuarioAtivo = nu; atualizarNomeUsuarioTela(nu);
    setCampo('nova-pass-perfil', ''); setCampo('senha-atual-perfil', '');
    avisar('Perfil atualizado com sucesso!');
}
function atualizarNomeUsuarioTela(nome) {
    nome = nome || 'Visitante';
    ['txt-nome-usuario-sidebar', 'txt-perfil-nome-exibicao'].forEach(id => { const e = document.getElementById(id); if (e) e.innerText = nome; });
}
function sairApp() { sessionStorage.clear(); localStorage.removeItem('user_lembrado'); location.reload(); }
function resetarApp() {
    if (!verificarAcesso()) return;
    if (!confirm('Isso apaga TODOS os dados e a conta deste aparelho. Exporte um backup antes. Continuar?')) return;
    if (!confirm('Última confirmação: apagar tudo de forma definitiva?')) return;
    [CHAVE_DADOS, CHAVE_NOTAS, CHAVE_AUTH, 'user_lembrado'].forEach(k => localStorage.removeItem(k));
    sessionStorage.clear(); location.reload();
}

/* ===================================================================
   4. NAVEGAÇÃO E TOPO
   =================================================================== */
const TITULOS = { 'extrato': 'Extrato', 'cartoes': 'Cartões', 'compras-cartao': 'Cartão', 'dividas': 'Dívidas', 'metas': 'Metas', 'lixeira': 'Lixeira', 'aba-perfil': 'Perfil', 'aba-sobre': 'Sobre', 'aba-notas': 'Notas', 'aba-revenda': 'Revenda', 'aba-graficos': 'Análise de Gastos', 'aba-anual': 'Visão Anual', 'aba-orcamento': 'Orçamento', 'aba-fixos': 'Contas Fixas', 'aba-previsao': 'Previsão', 'aba-simulador': 'Simulador', 'aba-comparar': 'Comparar meses', 'aba-quitar': 'Quitar dívidas', 'aba-clientes': 'Clientes' };
const COM_MES = ['extrato', 'cartoes', 'compras-cartao', 'dividas', 'aba-graficos', 'aba-orcamento', 'aba-comparar'];
// O que cada tela desenha quando é aberta (e de novo a cada alteração de dados)
const RENDER_DA_TELA = {
    'extrato': () => renderExtrato(), 'compras-cartao': () => renderComprasCartao(), 'lixeira': () => renderLixeira(),
    'aba-graficos': () => renderGraficoRank(), 'aba-anual': () => renderAnual(), 'aba-orcamento': () => renderOrcamento(),
    'aba-fixos': () => renderFixos(), 'aba-previsao': () => renderPrevisao(), 'aba-comparar': () => renderComparar(),
    'aba-quitar': () => renderQuitar(), 'aba-simulador': () => { calcJuros(); calcInvest(); }, 'aba-clientes': () => renderClientes(), 'aba-perfil': () => carregarDadosPerfil(),
    'aba-revenda': () => renderRevenda(), 'dividas': () => { renderDividas(); }, 'metas': () => renderMetas(), 'aba-notas': () => renderizarNotas()
};
function showSection(id, btn, opts) {
    const alvo = document.getElementById(id); if (!alvo) return;
    _secAtual = id;
    document.querySelectorAll('.section').forEach(s => s.classList.remove('active'));
    alvo.classList.add('active');
    document.querySelectorAll('.nav-btn').forEach(b => b.classList.remove('active'));
    const alvoBtn = btn || document.querySelector('.nav-btn[onclick*="showSection(\'' + id + '\'"]'); // destaca a aba mesmo quando aberta por atalho/ao iniciar
    if (alvoBtn) alvoBtn.classList.add('active');
    document.body.classList.toggle('na-home', id === 'inicio');
    if (RENDER_DA_TELA[id] && !(opts && opts.semRender)) RENDER_DA_TELA[id]();
    atualizarTopo(); atualizarFab(); posicionarBolhaNav();
    window.scrollTo(0, 0);
}
function irPara(id) { // atalhos rápidos da Início
    if (id.startsWith('ajuste-')) return abrirAjusteSaldo(id.slice(7));
    if (id === 'novo') { abrirModalMov(); mostrarModal('modalMov'); return; }
    showSection(id);
}
function atualizarTopo() {
    const h = document.getElementById('fp-header'); if (!h) return;
    const [a, m] = mesAtual.split('-').map(Number), set = (id, t) => { const e = document.getElementById(id); if (e) e.innerText = t; };
    let t = TITULOS[_secAtual] || '';
    if (_secAtual === 'compras-cartao') { const e = document.getElementById('titulo-compras-cartao'); if (e && e.textContent.trim()) t = e.textContent.trim().replace(/^Compras:\s*/, ''); }
    set('fp-titulo', t);
    const rotulos = (pref) => { set(pref + '-mes-ant', MESES_C[(m + 10) % 12]); set(pref + '-mes-prox', MESES_C[m % 12]); set(pref + '-mes-atual', MESES_C[m - 1] + (a !== new Date().getFullYear() ? ' ' + a : '')); };
    rotulos('fp'); rotulos('hero');
    if (diaAtual) { const [, dm, dd] = diaAtual.split('-').map(Number); ['fp', 'hero'].forEach(p => set(p + '-mes-atual', dd + ' ' + MESES_C[dm - 1])); }
    document.querySelectorAll('.hero-meses, .fp-meses-row').forEach(e => e.classList.toggle('com-dia', !!diaAtual)); // com dia escolhido, só o rótulo do dia (sobra espaço pros ícones)
    const chip = document.getElementById('hero-dia-chip');
    if (chip) chip.innerHTML = diaAtual ? '<button type="button" class="chip-dia" onclick="setDia(\'\')"><i class="far fa-calendar"></i> Vendo o dia ' + dataBR(diaAtual).slice(0, 5) + ' • ver mês todo <i class="fas fa-xmark"></i></button>' : '';
    const comMes = COM_MES.includes(_secAtual);
    document.getElementById('fp-meses-row').style.display = comMes ? 'flex' : 'none';
    h.style.paddingBottom = comMes ? '44px' : '40px';
    const hero = document.querySelector('#inicio .main-balance-card'); if (hero) h.style.backgroundImage = getComputedStyle(hero).backgroundImage; // mesma cor da Início (roxo/verde)
    atualizarBadges();
}
function setMes(ym) { if (!/^\d{4}-\d{2}$/.test(ym)) return; mesAtual = ym; if (diaAtual && !diaAtual.startsWith(ym)) diaAtual = ''; renderTudo(); }
function alterarMesNav(direcao) { setMes(ymAdd(mesAtual, direcao)); }
function irParaMes(ym) { setMes(ym); showSection('extrato'); }

// Calendário completo: escolhe mês, ano e dia (o dia filtra Início e Extrato)
const MESES_L = ['Janeiro', 'Fevereiro', 'Março', 'Abril', 'Maio', 'Junho', 'Julho', 'Agosto', 'Setembro', 'Outubro', 'Novembro', 'Dezembro'];
const SEMANA_C = ['D', 'S', 'T', 'Q', 'Q', 'S', 'S'];
let _calYm = '', _calVista = 'dias', _anoSeletor = new Date().getFullYear();
const _p2 = n => String(n).padStart(2, '0');
function rotuloDia(iso) { const [a, m, d] = iso.split('-').map(Number); return d + ' de ' + MESES_L[m - 1] + (a !== new Date().getFullYear() ? ' de ' + a : ''); }
function abrirSeletorMes() { _calYm = diaAtual ? diaAtual.slice(0, 7) : mesAtual; _calVista = 'dias'; desenharCalendario(); mostrarModal('modalMes'); }
function calMudar(n) { if (_calVista === 'dias') _calYm = ymAdd(_calYm, n); else _anoSeletor += n; desenharCalendario(); }
function calAlternarVista() { _calVista = _calVista === 'dias' ? 'meses' : 'dias'; _anoSeletor = +_calYm.slice(0, 4); desenharCalendario(); }
function calEscolherMes(ym) { _calYm = ym; _calVista = 'dias'; desenharCalendario(); }
function calEscolherDia(iso) { ocultarModal('modalMes'); setDia(iso); }
function calMesTodo() { ocultarModal('modalMes'); diaAtual = ''; setMes(_calYm); }
function calHoje() { ocultarModal('modalMes'); setDia(hojeISO()); }
function escolherMes(ym) { ocultarModal('modalMes'); diaAtual = ''; setMes(ym); }
function irParaHoje() { escolherMes(hojeISO().substring(0, 7)); }
function desenharCalendario() {
    const el = document.getElementById('cal-corpo'); if (!el) return;
    const hoje = hojeISO(), [a, m] = _calYm.split('-').map(Number); let corpo, titulo;
    if (_calVista === 'meses') {
        titulo = String(_anoSeletor);
        corpo = '<div class="mes-grade">' + MESES_C.map((nome, i) => { const ym = _anoSeletor + '-' + _p2(i + 1); return '<button type="button" class="mes-op' + (ym === _calYm ? ' ativo' : '') + (ym === hoje.slice(0, 7) ? ' hoje' : '') + '" onclick="calEscolherMes(\'' + ym + '\')">' + nome + '</button>'; }).join('') + '</div>';
    } else {
        titulo = MESES_L[m - 1] + ' ' + a;
        const marc = {};
        efetivosDe(_calYm).filter(x => x.data && x.data.startsWith(_calYm) && !x.virtual && !x.cartaoId && !x.idRelacionado).forEach(x => { (marc[x.data] = marc[x.data] || {})[x.tipo === 'entrada' ? 'e' : 's'] = 1; });
        const prim = new Date(a, m - 1, 1).getDay(), dias = new Date(a, m, 0).getDate();
        let cels = SEMANA_C.map(d => '<span class="cal-sem">' + d + '</span>').join('');
        for (let i = 0; i < prim; i++) cels += '<span></span>';
        for (let d = 1; d <= dias; d++) {
            const iso = _calYm + '-' + _p2(d), mk = marc[iso] || {};
            cels += '<button type="button" class="cal-dia' + (iso === diaAtual ? ' ativo' : '') + (iso === hoje ? ' hoje' : '') + '" onclick="calEscolherDia(\'' + iso + '\')">' + d + '<i class="cal-pts">' + (mk.e ? '<b class="e"></b>' : '') + (mk.s ? '<b class="s"></b>' : '') + '</i></button>';
        }
        corpo = '<div class="cal-grade">' + cels + '</div><div class="cal-leg"><span><b class="e"></b> Entrada</span><span><b class="s"></b> Saída</span></div>';
    }
    el.innerHTML = '<div class="d-flex justify-content-between align-items-center mb-2"><button type="button" class="btn btn-light btn-sm rounded-circle" onclick="calMudar(-1)" aria-label="Anterior"><i class="fas fa-chevron-left"></i></button>'
        + '<button type="button" class="cal-titulo" onclick="calAlternarVista()">' + titulo + ' <i class="fas fa-caret-down"></i></button>'
        + '<button type="button" class="btn btn-light btn-sm rounded-circle" onclick="calMudar(1)" aria-label="Próximo"><i class="fas fa-chevron-right"></i></button></div>' + corpo
        + '<div class="d-flex gap-2 mt-3"><button type="button" class="btn btn-outline-primary btn-sm flex-fill" onclick="calMesTodo()">Mês todo</button><button type="button" class="btn btn-sm flex-fill text-white" style="background:var(--purple)" onclick="calHoje()">Hoje</button></div>';
}

// Botão flutuante (+) de cada tela
const FAB_ACOES = { 'extrato': () => { abrirModalMov(); mostrarModal('modalMov'); }, 'cartoes': () => abrirModalCartao(), 'compras-cartao': () => abrirModalCompraCartao(), 'aba-clientes': () => abrirModalCliente(), 'dividas': () => modoDividas === 'clientes' ? abrirModalCliente() : abrirModalDivida(), 'metas': () => mostrarModal('modalMeta'), 'aba-notas': () => abrirModalNota(), 'aba-revenda': () => abrirModalRevenda(), 'aba-fixos': () => novaContaFixa() };
const FAB_ROTULO = { 'extrato': 'Novo lançamento', 'cartoes': 'Novo cartão', 'compras-cartao': 'Nova compra', 'aba-clientes': 'Novo cliente', 'dividas': 'Novo registro', 'metas': 'Nova meta', 'aba-notas': 'Nova nota', 'aba-revenda': 'Novo produto', 'aba-fixos': 'Nova conta fixa' };
function atualizarFab() {
    const f = document.getElementById('fab-add'); if (!f) return;
    f.style.display = FAB_ACOES[_secAtual] ? 'flex' : 'none'; f.setAttribute('aria-label', FAB_ROTULO[_secAtual] || '');
}

/* ===================================================================
   5. LANÇAMENTOS (EXTRATO) E CATEGORIAS
   =================================================================== */
const FORMAS = ['Pix', 'Dinheiro', 'Débito', 'Crédito', 'Boleto', 'Transferência', 'Cheque', 'Outro'];
const CAT_IC = { 'Mercado': ['fa-cart-shopping', '#f59e0b'], 'Alimentação': ['fa-utensils', '#f97316'], 'Transporte': ['fa-car', '#3b82f6'], 'Moradia': ['fa-house', '#14b8a6'], 'Contas': ['fa-file-invoice-dollar', '#64748b'], 'Saúde': ['fa-heart-pulse', '#D62839'], 'Educação': ['fa-graduation-cap', '#57005F'], 'Lazer': ['fa-gamepad', '#7a1a85'], 'Assinaturas': ['fa-repeat', '#ec4899'], 'Salário': ['fa-money-bill-wave', '#10b981'], 'Freelance': ['fa-laptop-code', '#0ea5e9'], 'Investimentos': ['fa-chart-line', '#22c55e'], 'Vendas': ['fa-tag', '#84cc16'], 'Dívidas': ['fa-handshake', '#57005F'], 'Cartão': ['fa-credit-card', '#57005F'], 'Outros': ['fa-ellipsis', '#94a3b8'] };
const iconeCat = c => CAT_IC[c] || ['fa-receipt', '#57005F'];

function cats() { // categorias separadas por tipo (receita/despesa), com as personalizadas
    if (!dados.categorias) dados.categorias = { entrada: ['Salário', 'Freelance', 'Investimentos', 'Vendas', 'Dívidas', 'Outros'], saida: ['Mercado', 'Alimentação', 'Transporte', 'Moradia', 'Contas', 'Saúde', 'Educação', 'Lazer', 'Assinaturas', 'Dívidas', 'Cartão', 'Outros'] };
    dados.movs.forEach(m => { const l = dados.categorias[m.tipo === 'entrada' ? 'entrada' : 'saida']; if (m.cat && !l.includes(m.cat)) l.push(m.cat); });
    return dados.categorias;
}
function popularCategorias(tipo, sel) {
    const s = document.getElementById('mov-cat'), l = cats()[tipo === 'entrada' ? 'entrada' : 'saida'];
    if (sel && !l.includes(sel)) l.push(sel);
    s.innerHTML = l.filter(c => c !== 'Cartão' || sel === 'Cartão').map(c => '<option>' + escaparHTML(c) + '</option>').join('') + '<option value="__nova__">+ Nova categoria…</option>';
    if (sel) s.value = sel;
}
function popularClientes(selId, sel) {
    const s = document.getElementById(selId); if (!s) return;
    s.innerHTML = '<option value="">Sem cliente</option>' + clientes().slice().sort((a, b) => a.nome.localeCompare(b.nome)).map(c => '<option value="' + c.id + '">' + escaparHTML(c.nome) + '</option>').join('');
    s.value = sel || '';
}
function toggleCartaoMov() { // "cartão da fatura" só aparece para despesa no crédito
    const w = document.getElementById('mov-cartao-wrap'); if (!w) return;
    w.classList.toggle('d-none', !(campo('mov-forma') === 'Crédito' && campo('mov-tipo') === 'saida')); togglePagoMov();
}
function togglePagoMov() { // "Conta paga" vale para conta fixa que não é debitada no cartão (no cartão, o pagamento é da fatura)
    const w = document.getElementById('mov-pago-wrap'); if (!w) return;
    w.classList.toggle('d-none', !(marcado('mov-fixo') && !(campo('mov-forma') === 'Crédito' && campo('mov-tipo') === 'saida')));
}
function abrirModalMov(id = null) {
    const m = id ? dados.movs.find(x => x.id == id) : null;
    setCampo('mov-id-edit', m ? m.id : '');
    setCampo('mov-desc', m ? m.desc : '');
    setCampo('mov-valor', m ? fmtMoeda(m.valor) : '');
    setCampo('mov-tipo', m ? m.tipo : 'saida');
    popularCategorias(campo('mov-tipo'), m ? m.cat : null);
    if (!m) setCampo('mov-cat', 'Outros');
    setCampo('mov-data', m ? m.data : hojeISO());
    document.getElementById('mov-fixo').checked = !!(m && m.fixo);
    document.getElementById('mov-pago').checked = !!(m && m.pago); togglePagoMov();
    document.getElementById('modalMovTitulo').innerText = m ? 'Editar Lançamento' : 'Novo Lançamento';
    document.getElementById('btn-excluir-mov').classList.toggle('d-none', !m);
    // detalhes extras
    popularClientes('mov-cliente', m && m.clienteId);
    setCampo('mov-forma', m && m.forma); setCampo('mov-local', m && m.local); setCampo('mov-tags', m && m.tags); setCampo('mov-obs', m && m.obs);
    const det = document.getElementById('mov-mais'); if (det) det.open = !!(m && (m.local || m.tags || m.obs));
    // cartão da fatura
    const sel = document.getElementById('mov-cartao');
    if (sel) { sel.innerHTML = dados.cartoes.filter(c => c.tipo !== 'Débito').map(c => '<option value="' + c.id + '">' + escaparHTML(c.nome) + '</option>').join(''); if (m && m.cartaoId) sel.value = m.cartaoId; }
    if (m && m.cartaoId) setCampo('mov-forma', 'Crédito');
    toggleCartaoMov();
}
function abrirAjusteSaldo(tipo) { // atalhos "Entrada" / "Saída" da Início
    if (!verificarAcesso()) return;
    abrirModalMov();
    setCampo('mov-tipo', tipo); popularCategorias(tipo, null); toggleCartaoMov();
    setCampo('mov-desc', 'Ajuste de Saldo');
    document.getElementById('modalMovTitulo').innerText = tipo === 'entrada' ? 'Nova Entrada' : 'Nova Saída';
    mostrarModal('modalMov');
}
function abrirTransacao(id) {
    if (id < 0) return verCompras(-id); // linha "Fatura" do extrato → abre o cartão
    abrirModalMov(id); mostrarModal('modalMov');
}
function salvarMov() {
    if (!verificarAcesso()) return;
    const idEdit = Number(campo('mov-id-edit')) || 0, desc = campo('mov-desc').trim(), valor = lerMoeda('mov-valor');
    if (!desc || valor <= 0) return erro('Informe a descrição e um valor maior que zero.');
    const tipo = campo('mov-tipo'), usaCartao = campo('mov-forma') === 'Crédito' && tipo === 'saida', cid = Number(campo('mov-cartao')) || null;
    if (usaCartao && !cid) return erro('Cadastre um cartão de crédito para lançar na fatura.');
    const antigo = idEdit ? dados.movs.find(m => m.id === idEdit) : null;
    const mov = {
        ...(antigo || {}), id: idEdit || Date.now(), desc, valor, tipo, cat: campo('mov-cat'),
        data: campo('mov-data') || hojeISO(), hora: antigo ? (antigo.hora || horaAgora()) : horaAgora(), fixo: marcado('mov-fixo'),
        forma: campo('mov-forma'), clienteId: Number(campo('mov-cliente')) || null, local: campo('mov-local').trim(), tags: campo('mov-tags').trim(), obs: campo('mov-obs').trim(),
        cartaoId: usaCartao ? cid : null
    };
    mov.pago = !!(mov.fixo && !usaCartao && marcado('mov-pago')); mov.pagoEm = mov.pago ? ((antigo && antigo.pago && antigo.pagoEm) || hojeISO()) : '';
    if (mov.fixo) delete mov.fimFixo; else if (antigo && antigo.fixo) mov.fimFixo = true;
    if (mov.cat === '__nova__') mov.cat = 'Outros';
    // renomear uma conta fixa: acompanha todo o histórico dela (senão a conta antiga continuaria se repetindo)
    if (antigo && antigo.fixo && (antigo.desc !== desc || antigo.tipo !== tipo)) {
        dados.movs.forEach(m => { if (m.fixo && m.tipo === antigo.tipo && m.desc === antigo.desc) { m.desc = desc; m.tipo = tipo; } });
    }
    const idx = dados.movs.findIndex(m => m.id === mov.id);
    if (idx > -1) dados.movs[idx] = mov; else dados.movs.push(mov);
    salvarERender();
    ocultarModal('modalMov'); avisar('Lançamento salvo');
}
function enviarMovParaLixeira(id) { // usado pelo botão do formulário e pelo deslizar
    const idx = dados.movs.findIndex(m => m.id === Number(id)); if (idx < 0) return null;
    const item = dados.movs.splice(idx, 1)[0];
    if (item.fixo && item.data) { // evita que o lançamento fixo "ressuscite" no mesmo mês
        dados.fixosIgnorados.push(item.tipo + '|' + item.desc + '|' + item.data.substring(0, 7));
    }
    item.origem = 'movs'; item.deletadoEm = new Date().toLocaleDateString('pt-BR');
    dados.lixeira.push(item);
    return item;
}
function moverMovParaLixeira() {
    const id = Number(campo('mov-id-edit'));
    if (!dados.movs.some(m => m.id === id) || !confirm('Deseja enviar para a lixeira?')) return;
    const item = enviarMovParaLixeira(id);
    salvarERender(); ocultarModal('modalMov'); avisarDesfazer('Lançamento enviado para a lixeira', item.id);
}
function excluirMovRapido(id) { // botão Excluir do deslizar: sem pergunta, com Desfazer
    if (!verificarAcesso()) return;
    const item = enviarMovParaLixeira(id); if (!item) return;
    _swAberto = null; salvarERender(); avisarDesfazer('Lançamento excluído', item.id);
}
function setFiltro(f) { filtroAtual = f; renderExtrato(); }
function filtrarBusca(valor) { buscaAtual = valor.toLowerCase(); _buscaRotulo = valor; renderExtrato(); }
function limparFiltrosExtrato() { // volta a mostrar todas as movimentações do mês
    buscaAtual = ''; _buscaRotulo = ''; filtroAtual = 'tudo'; const i = document.getElementById('busca-extrato'); if (i) i.value = ''; renderExtrato();
}
function _barraFiltroAtivo() {
    const partes = []; if (buscaAtual) partes.push('busca <b>“' + escaparHTML(_buscaRotulo || buscaAtual) + '”</b>'); if (filtroAtual === 'entrada' || filtroAtual === 'saida') partes.push('somente <b>' + (filtroAtual === 'entrada' ? 'entradas' : 'saídas') + '</b>');
    if (!partes.length) return '';
    return '<div class="ext-filtro"><span><i class="fas fa-filter"></i> Filtrando por ' + partes.join(' e ') + '</span><button type="button" onclick="limparFiltrosExtrato()"><i class="fas fa-xmark"></i> Mostrar todas as movimentações</button></div>';
}
const _addDia = (iso, n) => { const d = new Date(iso + 'T12:00:00'); d.setDate(d.getDate() + n); return isoDe(d); };
function _notaCartaoDia(d) { // compras no cartão feitas neste dia (não entram na lista, só um aviso)
    let t = 0, n = 0;
    dados.cartoes.forEach(c => (c.compras || []).forEach(x => { if (x.data === d && !x.emprestado) { t += x.valorTotal; n++; } }));
    dados.movs.forEach(m => { if (m.data === d && m.cartaoId && m.tipo === 'saida' && !m.idRelacionado) { t += m.valor; n++; } });
    return n ? '<div class="dia-nota"><i class="fas fa-credit-card"></i> No cartão neste dia: ' + n + ' compra' + (n > 1 ? 's' : '') + ' • <b class="money-value">' + brl(t) + '</b></div>' : '';
}
function setDia(iso) { // '' volta para o mês inteiro
    diaAtual = /^\d{4}-\d{2}-\d{2}$/.test(iso) ? iso : '';
    if (diaAtual && !diaAtual.startsWith(mesAtual)) setMes(diaAtual.slice(0, 7)); else renderTudo();
}
function mudarDia(n) { setDia(_addDia(diaAtual || hojeISO(), n)); }
function escolherDiaModo() { if (!diaAtual) { const h = hojeISO(); diaAtual = h.startsWith(mesAtual) ? h : mesAtual + '-01'; renderTudo(); } abrirSeletorMes(); }
function _barraDia() {
    return '<div class="dia-seg"><button type="button" class="dia-op' + (!diaAtual ? ' ativo' : '') + '" onclick="setDia(\'\')"><i class="far fa-calendar"></i> Mês todo</button><button type="button" class="dia-op' + (diaAtual ? ' ativo' : '') + '" onclick="escolherDiaModo()"><i class="far fa-calendar-check"></i> Escolher dia</button></div>'
        + (diaAtual ? '<div class="dia-nav"><button type="button" class="dia-seta" onclick="mudarDia(-1)" aria-label="Dia anterior"><i class="fas fa-chevron-left"></i></button><div class="dia-label">' + rotuloDia(diaAtual) + '</div><button type="button" class="dia-seta" onclick="mudarDia(1)" aria-label="Próximo dia"><i class="fas fa-chevron-right"></i></button></div>' : '');
}
function movimentosDiaADia(ym) {
    return (dados.movs || []).filter(m => m.data && m.data.startsWith(ym) && !m.virtual && !m.cartaoId && !m.idRelacionado);
}
function renderExtrato() { // agrupado por dia, com resumo antes das contas fixas
    const barra = document.getElementById('dia-bar'); if (barra) barra.innerHTML = _barraDia();
    const FA = document.getElementById('filtro-ativo'); if (FA) FA.innerHTML = _barraFiltroAtivo();
    const L = document.getElementById('lista-extrato'); if (!L) return;
    const ym = mesAtual, f = filtroAtual;
    let e = movimentosDiaADia(ym).filter(m => diaAtual ? m.data === diaAtual : true); // mesma base do resumo financeiro
    if (f === 'entrada' || f === 'saida') e = e.filter(m => m.tipo === f);
    if (buscaAtual) e = e.filter(m => (m.desc || '').toLowerCase().includes(buscaAtual) || (m.cat || '').toLowerCase().includes(buscaAtual));
    e.sort(ordemMov);
    const ent = e.filter(m => m.tipo === 'entrada').reduce((s, m) => s + m.valor, 0), sai = e.filter(m => m.tipo !== 'entrada').reduce((s, m) => s + m.valor, 0);
    const FX = document.getElementById('extrato-fixos');
    if (FX) FX.innerHTML = '<div class="home-tiles"><div class="home-tile ' + (ent > 0 ? 'is-positive' : 'is-neutral') + '"><i class="fas fa-arrow-trend-up"></i><div><small>Ganhos</small><b class="money-value">' + brl(ent) + '</b></div></div><div class="home-tile ' + (sai > 0 ? 'is-negative' : 'is-neutral') + '"><i class="fas fa-arrow-trend-down"></i><div><small>Gastos</small><b class="money-value">' + brl(sai) + '</b></div></div></div>';
    const hoje = hojeISO(), o = new Date(); o.setDate(o.getDate() - 1), ontem = isoDe(o);
    const rotulo = d => d === hoje ? 'Hoje' : d === ontem ? 'Ontem' : new Date(d + 'T00:00:00').toLocaleDateString('pt-BR', { weekday: 'long', day: 'numeric', month: 'long' });
    let html = '', dia = '';
    e.forEach(x => {
        if (x.data !== dia) { dia = x.data; html += '<div class="dia-titulo">' + rotulo(dia) + '</div>'; }
        html += linhaTransacao(x, true);
    });
    L.innerHTML = html + (e.length ? '' : '<div class="text-center text-muted py-4 small">Nenhuma movimentação encontrada.</div>');
}
function linhasCartaoDia(d) { // movimentos de cartão de um dia: faturas que vencem nele + compras feitas nele
    const itens = [];
    dados.cartoes.forEach(card => (card.compras || []).forEach(c => { if (c.data === d) itens.push({ card, desc: c.desc, valor: c.valorTotal, parc: c.parcelas > 1 ? c.parcelas + 'x' : '' }); }));
    dados.movs.forEach(m => { const card = m.cartaoId && dados.cartoes.find(c => c.id === m.cartaoId); if (card && m.data === d && m.tipo === 'saida' && !m.idRelacionado) itens.push({ card, desc: m.desc, valor: m.valor, parc: '' }); });
    const fat = efetivos().filter(x => x.virtual && x.data === d).map(x => linhaTransacao(x, true)).join('');
    const lin = itens.map(i => '<div class="trans" onclick="verCompras(' + i.card.id + ')"><span class="ic-box round trans-cat-icon"><i class="fas fa-credit-card"></i></span><div class="trans-mid"><b>' + escaparHTML(i.desc) + '</b><small>' + escaparHTML(i.card.nome) + ' | Compra' + (i.parc ? ' • ' + i.parc : '') + '</small></div><div class="trans-end"><b class="money-value text-danger">-' + brl(i.valor) + '</b><small>' + diaMes(d) + '</small></div><i class="fas fa-chevron-right trans-go"></i></div>').join('');
    return fat + lin || '<div class="text-center text-muted py-3 small">Nenhum movimento de cartão neste dia.</div>';
}
function linhasFaturas(n) { // "Últimas transações" do Extrato: só as faturas dos cartões
    const tr = efetivos().filter(x => x.virtual && x.data && x.data.startsWith(mesAtual)).sort(ordemMov).slice(0, n);
    const falta = x => { const c = dados.cartoes.find(k => k.id === -x.id), F = ymFat(c, mesAtual); return arred(itensFatura(c, F).filter(i => !i.c.emprestado).reduce((t, i) => t + saldoItemFatura(c, i, F, false), 0)); };
    return tr.map(x => linhaTransacao({ ...x, desc: x.desc + ' · falta pagar', valor: falta(x) }, true)).join('') || '<div class="text-center text-muted py-3 small">Nenhuma fatura de cartão neste mês.</div>';
}
function _estadoFixo(x) { // '' (não é conta fixa) | 'ok' | 'atr' | 'pend'
    if (!(x.fixo && !x.cartaoId && !x.virtual && x.id > 0)) return '';
    return x.pago ? 'ok' : (x.tipo !== 'entrada' && x.data < hojeISO()) ? 'atr' : 'pend';
}
function _chipFixo(x, en) { // etiqueta tocável das contas fixas no extrato: A pagar / Atrasada / Paga (fica em linha própria, sem encostar no texto)
    const cls = _estadoFixo(x); if (!cls) return '';
    const ic = cls === 'ok' ? 'fa-circle-check' : cls === 'atr' ? 'fa-triangle-exclamation' : 'fa-clock', tx = cls === 'ok' ? (en ? 'Recebida' : 'Paga') : cls === 'atr' ? 'Atrasada' : (en ? 'A receber' : 'A pagar');
    const pop = _fxUlt.id === 'm' + x.id && Date.now() - _fxUlt.t < 1600 ? ' pop' : '';
    return '<button type="button" class="fx-chip ' + cls + pop + '" onclick="event.stopPropagation();alternarPagaMov(' + x.id + ')" aria-label="' + tx + ' — toque para ' + (cls === 'ok' ? 'desfazer' : (en ? 'marcar como recebida' : 'marcar como paga')) + '"><i class="fas ' + ic + '"></i>' + tx + '</button>';
}
function podeDeslizar(x) { return !x.virtual && x.id > 0 && !x.cartaoId && !x.idRelacionado; }
function envolverDeslizar(h, id) {
    return '<div class="sw-wrap"><div class="sw-acoes"><button type="button" class="sw-ed" onclick="swEditar(' + id + ')"><i class="fas fa-pen"></i>Editar</button><button type="button" class="sw-ex" onclick="excluirMovRapido(' + id + ')"><i class="fas fa-trash"></i>Excluir</button></div>' + h + '</div>';
}
function linhaTransacao(x, comSetaIr) { const h = _linhaTransacaoHTML(x, comSetaIr); return podeDeslizar(x) ? envolverDeslizar(h, x.id) : h; }
function _linhaTransacaoHTML(x, comSetaIr) { // linha usada no extrato e nas "últimas transações"
    const [ic, cor] = iconeCat(x.cat), en = x.tipo === 'entrada';
    const ef = _estadoFixo(x);
    return '<div class="trans' + (ef ? ' trans-fixo fx-' + ef : '') + '" onclick="abrirTransacao(' + x.id + ')"><span class="ic-box round trans-cat-icon"><i class="fas ' + ic + '"></i></span>'
        + '<div class="trans-mid"><b>' + escaparHTML(x.desc) + (x.fixo ? ' <i class="fas fa-rotate text-info" title="Fixo" style="font-size:.7rem"></i>' : '') + '</b><small>' + escaparHTML(x.cat) + ' | ' + (x.virtual ? 'Fatura' : en ? 'Receita' : 'Despesa') + (!comSetaIr && x.forma ? ' • ' + escaparHTML(x.forma) : '') + '</small>' + _chipFixo(x, en) + '</div>'
        + '<div class="trans-end"><b class="money-value ' + (en ? 'text-success' : 'text-danger') + '">' + (en ? '' : '-') + brl(x.valor) + '</b><small>' + diaMes(x.data) + '</small></div><i class="fas fa-chevron-right trans-go"></i></div>';
}

// ---------- Lixeira ----------
function renderLixeira() {
    const lista = document.getElementById('lista-lixeira'); if (!lista) return;
    lista.innerHTML = dados.lixeira.length ? dados.lixeira.map(m => `
        <div class="card-mov opacity-75">
            <div class="icon-box bg-secondary text-white"><i class="fas fa-trash-restore"></i></div>
            <div class="flex-grow-1">
                <div class="fw-bold text-decoration-line-through">${escaparHTML(m.lixeiraTitulo || m.nome || m.desc)}</div>
                <small class="text-muted">Deletado em: ${escaparHTML(m.deletadoEm || '')}</small>
            </div>
            <div class="text-end"><button class="btn btn-sm btn-outline-success border-0" onclick="restaurarDaLixeira(${m.id})"><i class="fas fa-undo"></i></button></div>
        </div>`).join('') : '<p class="text-center text-muted py-4">A lixeira está vazia.</p>';
}
function restaurarDaLixeira(id) {
    const i = dados.lixeira.findIndex(m => m.id === Number(id)); if (i < 0) return;
    const it = dados.lixeira.splice(i, 1)[0], dest = it.origem || 'movs';
    delete it.origem; delete it.deletadoEm; delete it.lixeiraTitulo;
    if (dest === 'movs' && it.fixo && it.data) { // o fixo volta a valer: tira a marca de "ignorar este mês"
        const k = it.tipo + '|' + it.desc + '|' + it.data.substring(0, 7), j = (dados.fixosIgnorados || []).indexOf(k); if (j >= 0) dados.fixosIgnorados.splice(j, 1);
    }
    (dados[dest] = dados[dest] || []).push(it);
    salvarERender(); avisar('Item restaurado');
}
function esvaziarLixeira() {
    if (!confirm('Tem certeza que deseja apagar permanentemente todos os itens da lixeira?')) return;
    dados.lixeira = []; salvarERender();
}

/* ===================================================================
   6. CONTAS FIXAS (lançamentos que se repetem todo mês)
   =================================================================== */
function ultimosPorGrupo() { // o lançamento mais recente de cada "tipo + descrição"
    const g = {};
    dados.movs.forEach(m => { if (!m.data || !m.desc || !(m.fixo || m.fimFixo)) return; const k = m.tipo + '|' + m.desc; if (!g[k] || m.data > g[k].data) g[k] = m; });
    return Object.values(g);
}
const fixosAtivos = () => ultimosPorGrupo().filter(m => m.fixo);

// Preenche TODOS os meses que faltam (não só o atual), sem duplicar e respeitando exclusões
function processarLancamentosFixos() {
    const ym = hojeISO().substring(0, 7), ign = dados.fixosIgnorados; let mudou = false;
    fixosAtivos().forEach(t => { // desmarcar "Fixo" no lançamento mais recente cancela a repetição
        const prim = dados.movs.filter(x => x.fixo && x.tipo === t.tipo && x.desc === t.desc).sort((x, y) => x.data.localeCompare(y.data))[0];
        const dia = parseInt((prim || t).data.substring(8, 10)) || 1;
        let [a, mm] = t.data.substring(0, 7).split('-').map(Number);
        for (;;) {
            mm++; if (mm > 12) { mm = 1; a++; }
            const alvo = a + '-' + String(mm).padStart(2, '0');
            if (alvo > ym) break;
            const existe = dados.movs.some(x => (x.fixo || x.fimFixo) && x.tipo === t.tipo && x.desc === t.desc && x.data && x.data.startsWith(alvo));
            if (existe || ign.includes(t.tipo + '|' + t.desc + '|' + alvo)) continue;
            const ultimo = new Date(a, mm, 0).getDate();
            dados.movs.push({ ...t, id: Date.now() + Math.floor(Math.random() * 1e6), data: alvo + '-' + String(Math.min(dia, ultimo)).padStart(2, '0'), pago: false, pagoEm: '' }); // cada mês começa pendente
            mudou = true;
        }
    });
    if (mudou) salvarERender();
}

// Tudo que se repete: lançamentos fixos + compras fixas dos cartões
function listaContasFixas() {
    const lista = fixosAtivos().map(m => ({ origem: 'mov', id: m.id, desc: m.desc, valor: m.valor, tipo: m.tipo, dia: m.data.substring(8, 10), cat: m.cat, cartaoId: m.cartaoId || null }));
    dados.cartoes.forEach(c => (c.compras || []).filter(x => x.fixa).forEach(x => lista.push({ origem: 'compra', id: x.id, desc: x.desc, valor: x.valorTotal, tipo: 'saida', dia: String(c.vence).padStart(2, '0'), cat: x.cat || 'Cartão', cartaoId: c.id })));
    return lista;
}
// ---------- Contas fixas: separadas por cartão / movimentações, com "marcar como paga" ----------
let _fxFiltro = 'todas';
function setFxFiltro(f) { _fxFiltro = f; renderFixos(); }
function fxMes(d) { setMes(ymAdd(mesAtual, d)); }
function _vencFixo(ym, dia) { const ult = new Date(+ym.slice(0, 4), +ym.slice(5, 7), 0).getDate(); return ym + '-' + String(Math.min(+dia || 1, ult)).padStart(2, '0'); }
function fixosDoMes(ym) { // uma linha por conta fixa, com o estado dela NESTE mês
    const ymHoje = hojeISO().substring(0, 7), linhas = [];
    fixosAtivos().filter(t => !t.cartaoId).forEach(t => { // pagas por Pix, boleto, débito…: ficam nas movimentações
        const serie = dados.movs.filter(m => m.fixo && m.tipo === t.tipo && m.desc === t.desc && m.data), ini = serie.map(m => m.data.substring(0, 7)).sort()[0];
        if (!ini || ym < ini) return;
        const rec = serie.find(m => m.data.startsWith(ym) && !m.cartaoId); if (!rec && ym <= ymHoje) return; // mês sem lançamento (foi apagado/ignorado)
        const b = rec || t, dia = b.data.substring(8, 10);
        linhas.push({ origem: 'mov', id: rec ? rec.id : null, idEd: rec ? rec.id : t.id, edOrigem: 'mov', cartaoId: 0, desc: t.desc, valor: b.valor, tipo: t.tipo, cat: b.cat || '', forma: b.forma || '', dia, venc: _vencFixo(ym, dia), pago: !!(rec && rec.pago), pagoEm: rec ? (rec.pagoEm || '') : '', previsto: !rec, grupo: t.tipo === 'entrada' ? 'receitas' : 'diretas' });
    });
    dados.cartoes.forEach(card => { // debitadas no cartão: uma seção por cartão
        const F = ymFat(card, ym);
        itensFatura(card, F).filter(i => i.c.fixa && !i.c.emprestado).forEach(i => {
            const key = _fixaKey(i.c), fx = card.fixasPagas && card.fixasPagas[F + '|' + key];
            linhas.push({ origem: 'cartao', cartaoId: card.id, F, key, idEd: i.c.mov ? i.c.movId : i.c.id, edOrigem: i.c.mov ? 'mov' : 'compra', desc: i.c.desc, valor: i.valor, tipo: 'saida', cat: i.c.cat || 'Cartão', forma: 'Crédito', dia: String(card.vence || '').padStart(2, '0'), venc: _vencFixo(ym, card.vence), pago: !!fx, pagoEm: fx ? (fx.data || '') : '', previsto: false, grupo: 'c' + card.id });
        });
    });
    return linhas;
}
function avisarDesfazerFn(msg, fn, rotulo) { // aviso inferior com botão para desfazer a última ação
    let b = document.getElementById('undo-box');
    if (!b) { b = document.createElement('div'); b.id = 'undo-box'; document.body.appendChild(b); }
    clearTimeout(_undoTimer);
    b.innerHTML = '<div class="undo-t"><span>' + escaparHTML(msg) + '</span><button type="button" class="undo-b">' + (rotulo || 'Desfazer') + '</button></div>';
    const t = b.firstChild; requestAnimationFrame(() => t.classList.add('on'));
    const fechar = () => { t.classList.remove('on'); setTimeout(() => { if (b.firstChild === t) b.innerHTML = ''; }, 250); };
    t.querySelector('button').onclick = () => { clearTimeout(_undoTimer); fechar(); fn(); };
    _undoTimer = setTimeout(fechar, 6500);
}
let _fxUlt = { id: '', t: 0 };
function _fxId(x) { return x.origem === 'mov' ? 'm' + x.id : 'c' + x.cartaoId + x.F + x.key; }
function alternarPagaMov(id, mudo) {
    if (!verificarAcesso()) return; const m = dados.movs.find(x => x.id === Number(id)); if (!m) return;
    m.pago = !m.pago; m.pagoEm = m.pago ? hojeISO() : ''; _fxUlt = { id: 'm' + m.id, t: Date.now() }; salvarERender(); _vibrar();
    if (!mudo) avisarDesfazerFn((m.pago ? (m.tipo === 'entrada' ? 'Marcada como recebida: ' : 'Marcada como paga: ') : 'Voltou para pendente: ') + m.desc, () => alternarPagaMov(id, true));
}
function alternarPagaFixaCartao(cartaoId, F, keyEnc, mudo) {
    if (!verificarAcesso()) return; const card = dados.cartoes.find(c => c.id === Number(cartaoId)); if (!card) return; const k = F + '|' + decodeURIComponent(keyEnc); card.fixasPagas = card.fixasPagas || {};
    const marcou = !card.fixasPagas[k]; if (marcou) card.fixasPagas[k] = { data: hojeISO() }; else delete card.fixasPagas[k];
    _fxUlt = { id: 'c' + cartaoId + F + decodeURIComponent(keyEnc), t: Date.now() }; salvarERender(); _vibrar();
    if (!mudo) avisarDesfazerFn((marcou ? 'Marcada como paga na fatura: ' : 'Voltou para pendente: ') + (decodeURIComponent(keyEnc).replace(/^[a-z]:/, '').replace(/^\d+$/, '') || 'conta'), () => alternarPagaFixaCartao(cartaoId, F, keyEnc, true));
}
function _fxPill(x, mini) { // botão com texto: "Pagar" / "Paga" (antes era só um círculo sem explicação)
    const ent = x.tipo === 'entrada', atr = !x.pago && !x.previsto && !ent && x.venc < hojeISO(), pop = _fxUlt.id === _fxId(x) && Date.now() - _fxUlt.t < 1600 ? ' pop' : '', mn = mini ? ' mini' : '';
    if (x.previsto) return '<button type="button" class="fx-pay prev' + mn + '" disabled><i class="far fa-calendar"></i> Previsto</button>';
    const tog = x.origem === 'mov' ? 'alternarPagaMov(' + x.id + ')' : 'alternarPagaFixaCartao(' + x.cartaoId + ",'" + x.F + "','" + encodeURIComponent(x.key).replace(/'/g, '%27') + "')";
    return '<button type="button" class="fx-pay' + (x.pago ? ' ok' : atr ? ' atr' : '') + mn + pop + '" onclick="' + tog + '" aria-label="' + (x.pago ? 'Desfazer: ' : (ent ? 'Marcar como recebida: ' : 'Marcar como paga: ')) + escaparHTML(x.desc) + '"><i class="' + (x.pago ? 'fas fa-circle-check' : 'far fa-circle') + '"></i> ' + (x.pago ? (ent ? 'Recebida' : 'Paga') : (ent ? 'Receber' : 'Pagar')) + '</button>';
}
function _fxLinha(x) {
    const ent = x.tipo === 'entrada', hoje = hojeISO(), atr = !x.pago && !x.previsto && !ent && x.venc < hoje, dm = s => dataBR(s).slice(0, 5), flash = _fxUlt.id === _fxId(x) && Date.now() - _fxUlt.t < 1600;
    const st = x.previsto ? '<span class="fx-st prev">Previsto para este mês</span>' : x.pago ? '<span class="fx-st ok">' + (ent ? 'Recebida' : 'Paga') + (x.pagoEm ? ' em ' + dm(x.pagoEm) : '') + '</span>'
        : atr ? '<span class="fx-st atr">Atrasada desde ' + dm(x.venc) + '</span>' : '<span class="fx-st pend">' + (ent ? 'A receber' : 'A pagar') + ' · vence ' + dm(x.venc) + '</span>';
    const ic = x.previsto ? 'fa-calendar' : x.pago ? 'fa-check' : atr ? 'fa-exclamation' : 'fa-clock', cls = x.previsto ? 'prev' : x.pago ? 'ok' : atr ? 'atr' : 'pend', args = "'" + x.edOrigem + "'," + x.idEd + ',' + (x.cartaoId || 0);
    return '<div class="fx-row' + (x.pago ? ' pago' : '') + (atr ? ' atrasada' : '') + (flash ? ' flash' : '') + '"><span class="fx-sti ' + cls + '" aria-hidden="true"><i class="fas ' + ic + '"></i></span>'
        + '<div class="fx-mid"><b>' + escaparHTML(x.desc) + '</b><small>Dia ' + (x.dia || '--') + (x.cat ? ' · ' + escaparHTML(x.cat) : '') + '</small>' + st + '</div>'
        + '<div class="fx-dir"><b class="fx-val money-value ' + (ent ? 'text-success' : 'text-danger') + '">' + (ent ? '' : '-') + brl(x.valor) + '</b>' + _fxPill(x) + '</div>'
        + '<div class="dropdown"><button class="btn btn-link text-muted p-2" data-bs-toggle="dropdown" aria-label="Opções"><i class="fas fa-ellipsis-v"></i></button><ul class="dropdown-menu dropdown-menu-end shadow border-0">'
        + '<li><button class="dropdown-item py-2" onclick="editarContaFixa(' + args + ')"><i class="fas fa-pen me-2"></i>Editar</button></li>'
        + '<li><button class="dropdown-item py-2 text-danger" onclick="excluirContaFixa(' + args + ')"><i class="fas fa-trash me-2"></i>Excluir</button></li></ul></div></div>';
}
function _dicaFixos(linhas) { return (!dados.config.dicaFixos && linhas.some(x => !x.previsto)) ? '<div class="fx-dica" role="note"><i class="fas fa-hand-pointer"></i><span>Para marcar uma conta como paga, toque em <b>Pagar</b>. Para desfazer, toque em <b>Paga</b>.</span><button type="button" onclick="fecharDicaFixos()">Entendi</button></div>' : ''; }
function fecharDicaFixos() { dados.config.dicaFixos = true; persistir(); renderFixos(); }
function renderFixos() {
    const top = document.getElementById('fixos-topo'), lista = document.getElementById('fixos-lista'); if (!top || !lista) return;
    const ym = mesAtual, linhas = fixosDoMes(ym), desp = linhas.filter(x => x.tipo !== 'entrada' && !x.previsto), rec = linhas.filter(x => x.tipo === 'entrada' && !x.previsto);
    const soma = l => arred(l.reduce((s, x) => s + x.valor, 0)), pagas = desp.filter(x => x.pago), atrasadas = desp.filter(x => !x.pago && x.venc < hojeISO());
    const tot = soma(desp), pg = soma(pagas), pct = tot > 0 ? Math.round(pg / tot * 100) : 0;
    const cartoes = dados.cartoes.filter(c => linhas.some(x => x.grupo === 'c' + c.id));
    const chips = [['todas', 'Todas', linhas.length], ['diretas', 'Pix · boleto · débito', linhas.filter(x => x.grupo === 'diretas').length]].concat(cartoes.map(c => ['c' + c.id, c.nome, linhas.filter(x => x.grupo === 'c' + c.id).length]), [['receitas', 'Receitas', linhas.filter(x => x.grupo === 'receitas').length]]).filter(c => c[0] === 'todas' || c[2] > 0);
    if (!chips.some(c => c[0] === _fxFiltro)) _fxFiltro = 'todas';
    top.innerHTML = _dicaFixos(linhas) + '<div class="fx-nav"><button type="button" onclick="fxMes(-1)" aria-label="Mês anterior"><i class="fas fa-chevron-left"></i></button><div><b>' + MESES_L[+ym.slice(5) - 1] + ' ' + ym.slice(0, 4) + '</b><small>Contas fixas do mês</small></div><button type="button" onclick="fxMes(1)" aria-label="Próximo mês"><i class="fas fa-chevron-right"></i></button></div>'
        + '<div class="fx-sum"><div class="fx-sum-g"><div><small>Despesas fixas</small><b class="money-value">' + brl(tot) + '</b></div><div><small>Pagas</small><b class="money-value text-success">' + brl(pg) + '</b></div><div><small>Pendentes</small><b class="money-value ' + (atrasadas.length ? 'text-danger' : '') + '">' + brl(arred(tot - pg)) + '</b></div></div>'
        + '<div class="fx-bar"><span style="width:' + pct + '%"></span></div><div class="fx-sum-f"><span>' + pagas.length + ' de ' + desp.length + ' pagas</span>' + (atrasadas.length ? '<span class="text-danger fw-bold">' + atrasadas.length + (atrasadas.length === 1 ? ' atrasada' : ' atrasadas') + '</span>' : '') + (rec.length ? '<span>Receitas: <b class="money-value">' + brl(soma(rec)) + '</b></span>' : '') + '</div></div>'
        + '<div class="fx-chips">' + chips.map(c => '<button type="button" class="fx-chip-f' + (_fxFiltro === c[0] ? ' on' : '') + '" onclick="setFxFiltro(\'' + c[0] + '\')">' + escaparHTML(c[1]) + ' <small>' + c[2] + '</small></button>').join('') + '</div>'
        + '<button type="button" class="btn btn-light border w-100 mb-3" onclick="novaContaFixa()"><i class="fas fa-plus me-1"></i> Nova conta fixa</button>';
    const ordena = l => l.slice().sort((a, b) => (a.pago - b.pago) || a.venc.localeCompare(b.venc) || a.desc.localeCompare(b.desc));
    const secao = (titulo, sub, icone, itens, interno) => itens.length ? '<div class="fx-grupo"><div class="fx-gh"><i class="fas ' + icone + '"></i><div><b>' + titulo + '</b>' + (sub ? '<small>' + sub + '</small>' : '') + '</div><span class="money-value">' + brl(soma(itens.filter(x => x.tipo !== 'entrada'))) + '</span></div>' + (interno || ordena(itens).map(_fxLinha).join('')) + '</div>' : '';
    const mostra = g => _fxFiltro === 'todas' || _fxFiltro === g;
    let html = '';
    if (mostra('diretas')) {
        const d = linhas.filter(x => x.grupo === 'diretas'), formas = ['Pix', 'Boleto', 'Débito', 'Dinheiro', 'Transferência', 'Outro'], usadas = formas.filter(f => d.some(x => x.forma === f)).concat(d.some(x => !formas.includes(x.forma)) ? [''] : []);
        const interno = usadas.map(f => { const itens = d.filter(x => f === '' ? !formas.includes(x.forma) : x.forma === f); return '<div class="fx-sub">' + (f || 'Forma não informada') + '</div>' + ordena(itens).map(_fxLinha).join(''); }).join('');
        html += secao('Movimentações', 'Pix, boleto, débito e outras formas', 'fa-money-bill-transfer', d, interno);
    }
    cartoes.forEach(c => { if (mostra('c' + c.id)) html += secao('Cartão ' + escaparHTML(c.nome), 'Debitadas na fatura', 'fa-credit-card', linhas.filter(x => x.grupo === 'c' + c.id)); });
    if (mostra('receitas')) html += secao('Receitas fixas', 'Salário e outras entradas que se repetem', 'fa-arrow-trend-up', linhas.filter(x => x.grupo === 'receitas'));
    lista.innerHTML = html || '<p class="text-muted text-center py-4">Nenhuma conta fixa neste mês. Toque em <b>Nova conta fixa</b> ou marque "Repetir todo mês" ao lançar uma receita/despesa.</p>';
}
function novaContaFixa() {
    abrirModalMov(); document.getElementById('mov-fixo').checked = true;
    document.getElementById('modalMovTitulo').innerText = 'Nova Conta Fixa'; mostrarModal('modalMov');
}
function editarContaFixa(origem, id, cartaoId) {
    if (origem === 'compra') { cartaoContexto = cartaoId; abrirModalCompraCartao(id); }
    else abrirTransacao(id);
}
function excluirContaFixa(origem, id, cartaoId) {
    if (origem === 'compra') { // mesmo caminho da exclusão dentro do cartão
        const card = dados.cartoes.find(c => c.id === cartaoId), c = card && card.compras.find(x => x.id === id);
        if (!c || !confirm('Excluir a compra fixa "' + c.desc + '" do cartão ' + card.nome + '?')) return;
        card.compras = card.compras.filter(x => x.id !== id);
        dados.movs = dados.movs.filter(m => Number(m.idRelacionado) !== id);
        salvarERender(); avisar('Conta fixa excluída'); return;
    }
    const m = dados.movs.find(x => x.id === id); if (!m) return;
    modalDin('modalExcluirFixo', '<div class="modal-body p-4"><h5 class="fw-bold mb-2">Excluir conta fixa</h5>'
        + '<p class="mb-3"><b>' + escaparHTML(m.desc) + '</b> (' + brl(m.valor) + ') deixa de se repetir todo mês. O que fazer com os lançamentos que já existem?</p>'
        + '<button class="btn btn-outline-primary w-100 mb-2 py-2" onclick="confirmarExcluirFixo(' + id + ',false)">Só parar de repetir <small class="d-block text-muted">mantém todo o histórico no extrato</small></button>'
        + '<button class="btn btn-danger w-100 py-2" onclick="confirmarExcluirFixo(' + id + ',true)">Parar e apagar este mês em diante <small class="d-block">envia para a lixeira</small></button></div>').show();
}
function confirmarExcluirFixo(id, apagar) {
    const m = dados.movs.find(x => x.id === id); if (!m) return ocultarModal('modalExcluirFixo');
    const grupo = dados.movs.filter(x => x.fixo && x.tipo === m.tipo && x.desc === m.desc), ym = hojeISO().substring(0, 7);
    grupo.forEach(x => { x.fixo = false; }); // sem a marca "Fixo" nada mais é gerado (nem aparece em todas as faturas do cartão)
    if (apagar) grupo.filter(x => x.data.substring(0, 7) >= ym).forEach(x => {
        dados.movs.splice(dados.movs.indexOf(x), 1);
        dados.fixosIgnorados.push(x.tipo + '|' + x.desc + '|' + x.data.substring(0, 7));
        x.origem = 'movs'; x.deletadoEm = new Date().toLocaleDateString('pt-BR'); dados.lixeira.push(x);
    });
    salvarERender(); ocultarModal('modalExcluirFixo'); avisar('Conta fixa excluída');
}

/* ===================================================================
   7. CARTÕES, FATURAS E COMPRAS
   =================================================================== */
const BANCOS = { 'Nubank': ['#8A05BE', '#ffffff'], 'Inter': ['#FF7A00', '#ffffff'], 'Itaú': ['#EC7000', '#ffffff'], 'Bradesco': ['#CC092F', '#ffffff'], 'Santander': ['#EC0000', '#ffffff'], 'Banco do Brasil': ['#FFEF38', '#000000'], 'Caixa': ['#0070AF', '#ffffff'], 'C6 Bank': ['#242424', '#ffffff'], 'PicPay': ['#11C76F', '#ffffff'], 'Mercado Pago': ['#009EE3', '#ffffff'], 'BTG Pactual': ['#001E62', '#ffffff'], 'Neon': ['#00E5E5', '#000000'], 'Next': ['#00FF5F', '#000000'], 'Original': ['#00A859', '#ffffff'], 'Sicredi': ['#3FA110', '#ffffff'], 'XP': ['#000000', '#ffffff'], 'Will Bank': ['#FFD100', '#000000'] };
function shade(hex, p) { // escurece uma cor #rrggbb em p (0–1)
    if (!/^#[0-9a-f]{6}$/i.test(hex || '')) return '#3d0044';
    const n = parseInt(hex.slice(1), 16), f = v => Math.round(v * (1 - p));
    return '#' + [(n >> 16) & 255, (n >> 8) & 255, n & 255].map(v => f(v).toString(16).padStart(2, '0')).join('');
}
function aplicarBanco() {
    const b = BANCOS[campo('card-banco')]; if (!b) return;
    setCampo('card-cor-custom', b[0]); setCampo('card-cor-fonte', b[1]);
}
function detectarBanco() {
    const norm = s => s.toLowerCase().replace(/[ãáâ]/g, 'a').replace(/[íî]/g, 'i'), n = norm(campo('card-nome'));
    const k = Object.keys(BANCOS).find(b => n.includes(norm(b).split(' ')[0]));
    if (k && campo('card-banco') !== k) { setCampo('card-banco', k); aplicarBanco(); }
}
const cartaoAtual = () => dados.cartoes.find(x => x.id == cartaoContexto);

// ---------- regras de fatura ----------
function mesFatura(card, c) { // mês de fechamento da fatura em que a compra cai (ou o definido à mão em "1ª parcela aparece em")
    if (c.mesIni) return ymFat(card, c.mesIni);
    const d = parseInt(c.data.substring(8, 10)), f = parseInt(card.fecha) || 31;
    return ymAdd(c.data.substring(0, 7), (card.tipo !== 'Débito' && d > f) ? 1 : 0);
}
function _temCiclo(card) { return card.tipo !== 'Débito' && parseInt(card.fecha) > 0 && parseInt(card.vence) > 0; }
function ymFat(card, ym) { return (!_temCiclo(card) || parseInt(card.vence) > parseInt(card.fecha)) ? ym : ymAdd(ym, -1); } // fatura que é paga no mês "ym"
function mesPagamento(card, invYm) { return (!_temCiclo(card) || parseInt(card.vence) > parseInt(card.fecha)) ? invYm : ymAdd(invYm, 1); } // inverso: em que mês a fatura "invYm" é paga
function parcelasCompra(card, c) { // cronograma fixo: uma parcela por mês de fatura (pagar/antecipar só marca a parcela, não remove)
    const tot = Math.max(1, Number(c.parcelas) || 1), base = mesFatura(card, c);
    return Array.from({ length: tot }, (_, i) => ({ n: i + 1, total: tot, ym: ymAdd(base, i) }));
}
const _valParcela = c => c.valorTotal / (c.parcelas || 1);
const _pagoNaParcela = (c, ym) => (c.pagamentos || []).filter(p => p.ym === ym).reduce((a, p) => a + p.valor, 0);
const _pagoTotal = c => (c.pagamentos || []).reduce((a, p) => a + p.valor, 0);
function parcelaAlvo(card, c, ymF) { // parcela que o pagamento atinge: a da fatura aberta, ou a próxima em aberto
    const ps = parcelasCompra(card, c); if (ps.some(p => p.ym === ymF)) return ymF;
    const nao = ps.find(p => _pagoNaParcela(c, p.ym) < _valParcela(c) - 0.005); return (nao || ps[ps.length - 1]).ym;
}
function pseudoMov(m, fixo) { // lançamento feito "no crédito" vira um item da fatura
    return { id: 'm' + m.id, movId: m.id, mov: true, desc: m.desc, valorTotal: m.valor, parcelas: 1, data: m.data, local: m.local, cat: m.cat, fixa: fixo, emprestado: false, pagamentos: [] };
}
function itensFatura(card, ymF) { // tudo que compõe a fatura do mês de fechamento ymF
    const out = [];
    (card.compras || []).forEach(c => {
        if (c.fixa) { if (ymF >= mesFatura(card, c)) out.push({ c, info: 'Fixo', valor: c.valorTotal }); return; }
        const p = parcelasCompra(card, c).find(x => x.ym === ymF);
        if (p) out.push({ c, info: '(' + p.n + '/' + p.total + ')', valor: c.valorTotal / c.parcelas });
    });
    const fixos = {};
    dados.movs.forEach(m => { // conta fixa no cartão: aparece em TODAS as faturas a partir da primeira (vale o valor do último reajuste)
        if (m.cartaoId !== card.id || m.tipo !== 'saida' || !m.data) return;
        const inv = mesFatura(card, { data: m.data });
        if (!m.fixo) { if (inv === ymF) out.push({ c: pseudoMov(m, false), info: '', valor: m.valor }); return; }
        if (inv <= ymF) { const k = m.desc; if (!fixos[k] || inv > fixos[k].inv || (inv === fixos[k].inv && m.data > fixos[k].m.data)) fixos[k] = { inv, m }; }
    });
    Object.values(fixos).filter(f => !dados.movs.some(x => x.fimFixo && x.cartaoId === card.id && x.desc === f.m.desc && x.data > f.m.data && mesFatura(card, { data: x.data }) <= ymF)).forEach(f => out.push({ c: pseudoMov(f.m, true), info: 'Fixo', valor: f.m.valor }));
    return out;
}
function limiteUsado(card) { // saldo real em aberto (parcelas futuras), não só o mês atual
    const hoje = hojeISO().substring(0, 7);
    const compras = (card.compras || []).reduce((s, c) => {
        const v = c.valorTotal / c.parcelas; if (c.fixa) return fixaPaga(card, c, ymFat(card, hoje)) ? s : s + v;
        const aberto = parcelasCompra(card, c).filter(p => mesPagamento(card, p.ym) >= hoje).reduce((a, p) => a + Math.max(0, v - _pagoNaParcela(c, p.ym)), 0);
        return s + Math.max(0, Math.min(c.valorTotal - _pagoTotal(c), aberto));
    }, 0);
    return compras + dados.movs.filter(m => m.cartaoId === card.id && m.tipo === 'saida' && m.data && mesPagamento(card, mesFatura(card, { data: m.data })) >= hoje && !fixaPaga(card, { mov: true, fixa: m.fixo, desc: m.desc, movId: m.id }, mesFatura(card, { data: m.data }))).reduce((s, m) => s + m.valor, 0);
}
// Movimentações efetivas de um mês = lançamentos (sem compras de crédito) + 1 linha "Fatura" por cartão
function movsEfetivos(ym, comId) {
    const ids = new Set(), cred = new Set();
    dados.cartoes.forEach(c => { if (c.tipo !== 'Débito') { cred.add(c.id); (c.compras || []).forEach(x => ids.add(x.id)); } });
    const out = dados.movs.filter(m => !(m.idRelacionado && ids.has(m.idRelacionado)) && !(m.cartaoId && cred.has(m.cartaoId)));
    dados.cartoes.forEach(c => {
        if (c.tipo === 'Débito') return;
        const ymF = ymFat(c, ym), t = itensFatura(c, ymF).filter(i => !i.c.emprestado).reduce((s, i) => s + i.valor, 0); if (t <= 0) return;
        out.push(comId ? { id: -c.id, desc: 'Fatura ' + c.nome, valor: arred(t), tipo: 'saida', cat: 'Cartão', data: ym + '-' + String(Math.min(parseInt(c.vence) || 1, 28)).padStart(2, '0'), hora: '', virtual: true }
            : { desc: 'Fatura ' + c.nome, valor: t, tipo: 'saida', cat: 'Cartão', data: ym + '-01' });
    });
    return out;
}
const efetivos = () => movsEfetivos(mesAtual, true);
const efetivosDe = ym => movsEfetivos(ym, false);

// ---------- cartão: formulário ----------
function abrirModalCartao(id = null) {
    if (!verificarAcesso()) return;
    const c = id ? dados.cartoes.find(x => x.id == id) : null;
    setCampo('card-id-edit', c ? c.id : ''); setCampo('card-nome', c ? c.nome : '');
    setCampo('card-limite', c ? fmtMoeda(c.limite) : '');
    setCampo('card-bandeira', c ? c.bandeira : 'Visa'); setCampo('card-banco', '');
    setCampo('card-cor-custom', c ? c.cor : '#57005F'); setCampo('card-cor-fonte', c ? (c.corFonte || '#ffffff') : '#ffffff');
    setCampo('card-tipo', c ? c.tipo : 'Crédito'); setCampo('card-fecha', c ? c.fecha : '10'); setCampo('card-vence', c ? c.vence : '15');
    setCampo('card-final', c && c.final); setCampo('card-titular', c && c.titular); setCampo('card-anuidade', c && c.anuidade ? fmtMoeda(c.anuidade) : ''); setCampo('card-obs', c && c.obs);
    const det = document.getElementById('card-mais'); if (det) det.open = !!(c && (c.final || c.titular || c.anuidade || c.obs));
    document.getElementById('btn-excluir-cartao').classList.toggle('d-none', !c);
    document.getElementById('modalCartaoTitulo').innerText = c ? 'Editar Cartão' : 'Novo Cartão';
    mostrarModal('modalCartao');
}
function addCartao() {
    if (!verificarAcesso()) return;
    const idEdit = Number(campo('card-id-edit')) || 0, antigo = idEdit ? dados.cartoes.find(x => x.id === idEdit) : null;
    const card = {
        ...(antigo || {}), id: idEdit || Date.now(), nome: campo('card-nome').trim(), limite: lerMoeda('card-limite'), bandeira: campo('card-bandeira'),
        cor: campo('card-cor-custom'), corFonte: campo('card-cor-fonte'), tipo: campo('card-tipo'), fecha: campo('card-fecha'), vence: campo('card-vence'),
        compras: antigo ? antigo.compras : [],
        final: soDigitos(campo('card-final')).slice(-4), titular: campo('card-titular').trim(), anuidade: lerMoeda('card-anuidade'), obs: campo('card-obs').trim()
    };
    if (!card.nome) return erro('Preencha o nome e limite!');
    const idx = dados.cartoes.findIndex(c => c.id === card.id);
    if (idx > -1) dados.cartoes[idx] = card; else dados.cartoes.push(card);
    salvarERender(); ocultarModal('modalCartao'); avisar('Cartão salvo');
}
function excluirCartaoNoModal() {
    const id = Number(campo('card-id-edit'));
    if (!confirm('Deseja mover este cartão para a lixeira?')) return;
    const idx = dados.cartoes.findIndex(c => c.id === id); if (idx < 0) return;
    const item = dados.cartoes.splice(idx, 1)[0];
    item.origem = 'cartoes'; item.deletadoEm = new Date().toLocaleDateString('pt-BR'); item.lixeiraTitulo = 'Cartão: ' + item.nome;
    dados.lixeira.push(item);
    salvarERender(); ocultarModal('modalCartao'); avisarDesfazer('Cartão excluído', item.id);
    if (_secAtual === 'compras-cartao') showSection('cartoes');
}

// ---------- cartão: lista de cartões ----------
function bandeiraIcone(b) {
    b = (b || '').toLowerCase();
    return b.includes('visa') ? '<i class="fab fa-cc-visa"></i>' : b.includes('master') ? '<i class="fab fa-cc-mastercard"></i>' : (b.includes('amex') || b.includes('american')) ? '<i class="fab fa-cc-amex"></i>' : b.includes('diners') ? '<i class="fab fa-cc-diners-club"></i>' : '<span class="fp-band">' + escaparHTML(b.toUpperCase().slice(0, 8)) + '</span>';
}
function moverCartao(id, dir) { // reordena a lista de cartões (cima/baixo)
    const i = dados.cartoes.findIndex(c => c.id === id), j = i + dir; if (i < 0 || j < 0 || j >= dados.cartoes.length) return;
    const [c] = dados.cartoes.splice(i, 1); dados.cartoes.splice(j, 0, c); salvarERender();
}
function renderCartoes() {
    renderAvisosFaturas();
    const L = document.getElementById('lista-cartoes'); if (!L) return;
    const ym = mesAtual, mesNome = MESES_C[parseInt(ym.slice(5)) - 1];
    const cardHtml = (c, idx, wallet, frente) => {
        const deb = c.tipo === 'Débito', cor = /^#[0-9a-f]{6}$/i.test(c.cor || '') ? c.cor : '#57005F', fg = c.corFonte || '#fff';
        const ymF = ymFat(c, ym), itF = deb ? [] : itensFatura(c, ymF), fat = itF.filter(i => !i.c.emprestado).reduce((s, i) => s + saldoItemFatura(c, i, ymF, false), 0), fatTerc = itF.filter(i => i.c.emprestado).reduce((s, i) => s + saldoItemFatura(c, i, ymF, false), 0), usado = limiteUsado(c), perc = c.limite > 0 ? Math.min(100, usado / c.limite * 100) : 0;
        const temF = itF.length > 0, quit = temF && faturaQuitada(c, ymFat(c, ym), itF), stCls = !temF ? '' : quit ? ' fat-paga' : ' fat-pend';
        const stPill = !temF ? '' : quit ? '<span class="fp-pill fp-st ok"><i class="fas fa-circle-check"></i> Paga</span>' : '<span class="fp-pill fp-st pend"><i class="fas fa-clock"></i> Pendente</span>';
        const clique = wallet && !frente ? 'focarCartao(' + c.id + ')' : 'verCompras(' + c.id + ')';
        return '<div class="fp-cartao' + stCls + (wallet ? ' wallet-card' + (frente ? ' wallet-front' : '') : '') + '" style="background:linear-gradient(135deg,' + cor + ' 0%,' + shade(cor, .45) + ' 100%);color:' + fg + '" onclick="if(!event.target.closest(\'.dropdown\'))' + clique + '"><div class="fp-deco"></div>'
            + '<div class="fp-c-top"><div><b class="fp-c-nome">' + escaparHTML(c.nome) + '</b><small class="d-block fp-sub">' + (deb ? 'Débito' : 'Crédito') + (c.final ? ' •••• ' + escaparHTML(c.final) : '') + '</small></div>'
            + '<div class="d-flex align-items-center gap-2"><span class="fp-bandeira">' + bandeiraIcone(c.bandeira) + '</span><div class="dropdown"><button type="button" class="fp-menu-btn" data-bs-toggle="dropdown" aria-label="Opções do cartão"><i class="fas fa-ellipsis-v"></i></button><ul class="dropdown-menu dropdown-menu-end shadow border-0">' + (deb ? '' : '<li><button class="dropdown-item" onclick="abrirPagarCartao(' + c.id + ')"><i class="fas fa-coins me-2"></i>Pagar cartão</button></li>') + '<li><button class="dropdown-item" onclick="abrirModalCartao(' + c.id + ')"><i class="fas fa-pen me-2"></i>Editar cartão</button></li>' + (dados.cartoes.length > 1 ? (idx > 0 ? '<li><button class="dropdown-item" onclick="moverCartao(' + c.id + ',-1)"><i class="fas fa-arrow-up me-2"></i>Mover para cima</button></li>' : '') + (idx < dados.cartoes.length - 1 ? '<li><button class="dropdown-item" onclick="moverCartao(' + c.id + ',1)"><i class="fas fa-arrow-down me-2"></i>Mover para baixo</button></li>' : '') : '') + '</ul></div></div></div>'
            + '<div class="fp-mid"><small class="fp-sub">' + (deb ? 'Cartão de débito' : 'Fatura de ' + mesNome) + '</small><div class="fp-valor money-value">' + (deb ? 'Sem fatura' : brl(fat)) + '</div>' + (fatTerc > 0 ? '<small class="fp-sub d-block">+ ' + brl(fatTerc) + ' de terceiros</small>' : '') + (deb ? '' : '<span class="fp-pill">Vence dia ' + String(c.vence).padStart(2, '0') + ' • Fecha dia ' + String(c.fecha).padStart(2, '0') + '</span> ' + stPill) + '</div>'
            + '<div class="fp-bot"><div class="fp-bar"><div style="width:' + perc + '%"></div></div><div class="d-flex justify-content-between fp-sub"><span>Disponível <b class="money-value">' + brl(c.limite - usado) + '</b></span><span>Limite ' + brl(c.limite) + '</span></div></div></div>';
    };
    const lista = dados.cartoes.map((c, idx) => cardHtml(c, idx, false, false)).join('');
    const carteira = dados.config.cartoesVisual === 'carteira' && dados.cartoes.length > 0, grafico = dados.config.cartoesVisual === 'grafico' && dados.cartoes.length > 0;
    if (_cgChart && !grafico) { _cgChart.destroy(); _cgChart = null; }
    if (grafico) { L.innerHTML = htmlGraficoCartoes(); desenharGraficoCartoes(); }
    else if (carteira) {
        const foco = dados.cartoes.some(c => c.id === _walletFoco) ? _walletFoco : dados.cartoes[dados.cartoes.length - 1].id;
        const ordem = dados.cartoes.map((c, idx) => ({ c, idx })).filter(x => x.c.id !== foco).concat(dados.cartoes.map((c, idx) => ({ c, idx })).filter(x => x.c.id === foco));
        L.innerHTML = '<div class="wallet">' + ordem.map(x => cardHtml(x.c, x.idx, true, x.c.id === foco)).join('') + '</div>'
            + (dados.cartoes.length > 1 ? '<div class="wallet-dica"><i class="fas fa-hand-pointer"></i> Toque em um cartão para trazê-lo para a frente. Toque de novo para abrir a fatura.</div>' : '')
           ;
    } else L.innerHTML = lista;
    document.querySelectorAll('#vis-cartoes button').forEach(b => b.classList.toggle('on', b.dataset.v === (grafico ? 'grafico' : carteira ? 'carteira' : 'lista')));
}
// ---------- Cartões: visão em gráfico (faturas passadas e futuras) ----------
let _cgCard = 'todos', _cgRange = 'curto', _cgChart = null;
function setCgCard(v) { _cgCard = v; renderCartoes(); }
function setCgRange(v) { _cgRange = v; renderCartoes(); }
function dadosGraficoCartoes(cardId, passados, futuros) { // por mês de pagamento: minhas / compartilhadas / emprestadas
    const hojeYm = hojeISO().substring(0, 7), cs = dados.cartoes.filter(c => c.tipo !== 'Débito' && (cardId === 'todos' || String(c.id) === String(cardId))), meses = [];
    for (let k = -passados; k <= futuros; k++) meses.push(ymAdd(hojeYm, k));
    const linhas = meses.map(ym => {
        const r = { ym, min: 0, pago: 0, emp: 0 };
        cs.forEach(c => { const F = ymFat(c, ym); itensFatura(c, F).forEach(i => { const falta = saldoItemFatura(c, i, F, false); if (i.c.emprestado) r.emp += falta; else { r.min += falta; r.pago += i.valor - falta; } }); });
        r.min = arred(r.min); r.pago = arred(r.pago); r.emp = arred(r.emp); r.total = arred(r.min + r.emp); return r;
    });
    return { meses, linhas, hojeYm };
}
const _cgCores = () => dados.config.dark ? { min: '#FFD400', pago: '#10b981', emp: '#F97316' } : { min: '#57005F', pago: '#059669', emp: '#F59E0B' };
function _cgIntervalo() { return _cgRange === 'longo' ? [6, 12] : [3, 6]; }
function htmlGraficoCartoes() {
    const cs = dados.cartoes.filter(c => c.tipo !== 'Débito');
    if (!cs.length) return '<div class="text-center text-muted py-4">Cadastre um cartão de crédito para ver o gráfico das faturas.</div>';
    if (_cgCard !== 'todos' && !cs.some(c => String(c.id) === String(_cgCard))) _cgCard = 'todos';
    const [p, f] = _cgIntervalo(), d = dadosGraficoCartoes(_cgCard, p, f), cor = _cgCores(), doMes = dadosGraficoCartoes(_cgCard, 240, 240).linhas.find(r => r.ym === mesAtual), tot = k => doMes ? doMes[k] : 0, mes = ym => MESES_C[+ym.slice(5) - 1] + '/' + ym.slice(2, 4);
    const chipC = (v, t) => '<button type="button" class="fx-chip-f' + (String(_cgCard) === String(v) ? ' on' : '') + '" onclick="setCgCard(\'' + v + '\')">' + escaparHTML(t) + '</button>';
    const chipR = (v, t) => '<button type="button" class="fx-chip-f' + (_cgRange === v ? ' on' : '') + '" onclick="setCgRange(\'' + v + '\')">' + t + '</button>';
    const tile = (k, t, ic) => '<div class="cg-tile"><i style="background:' + cor[k] + '"></i><small>' + t + '</small><b class="money-value">' + brl(tot(k)) + '</b></div>';
    return '<div class="cg-box"><div class="fx-chips">' + chipC('todos', 'Todos os cartões') + cs.map(c => chipC(c.id, c.nome)).join('') + '</div>'
        + '<div class="cg-range">' + chipR('curto', 'Próximos meses') + chipR('longo', 'Visão ampla') + '<small class="text-muted ms-auto">' + mes(d.meses[0]) + ' a ' + mes(d.meses[d.meses.length - 1]) + '</small></div>'
        + '<div class="cg-tiles">' + tile('min', 'Falta pagar') + tile('pago', 'Já pago') + tile('emp', 'Emprestado') + '</div>'
        + '<div class="cg-scroll"><div class="cg-wrap" style="width:' + Math.max(d.meses.length * 58, 300) + 'px"><canvas id="cg-canvas" aria-label="Gráfico de faturas por mês"></canvas></div></div>'
        + '<div class="cg-nota"><i class="fas fa-circle-info"></i> Meses passados em tom mais claro. Contas fixas entram em todos os meses. Toque numa barra para abrir o mês.</div>'
        + '<div class="cg-ult"><div class="home-sec-head"><h6>' + (diaAtual ? 'Cartões em ' + dataBR(diaAtual).slice(0, 5) : 'Últimas transações (Cartões)') + '</h6></div>' + (diaAtual ? linhasCartaoDia(diaAtual) : linhasFaturas(6)) + '</div>'
        + '<div class="cg-tab"><table><thead><tr><th>Mês</th><th>Falta</th><th>Pago</th><th>Empr.</th></tr></thead><tbody>'
        + d.linhas.map(r => '<tr class="' + (r.ym === mesAtual ? 'sel' : '') + (r.ym === d.hojeYm ? ' hoje' : '') + '" onclick="setMes(\'' + r.ym + '\')"><td>' + mes(r.ym) + (r.ym === d.hojeYm ? ' <small>(atual)</small>' : '') + '</td><td class="money-value">' + brl(r.min) + '</td><td class="money-value">' + brl(r.pago) + '</td><td class="money-value">' + brl(r.emp) + '</td></tr>').join('')
        + '</tbody></table></div></div>';
}
function desenharGraficoCartoes() {
    if (_cgChart) { _cgChart.destroy(); _cgChart = null; }
    const cv = document.getElementById('cg-canvas'); if (!cv || typeof Chart === 'undefined') return;
    const [p, f] = _cgIntervalo(), d = dadosGraficoCartoes(_cgCard, p, f), cor = _cgCores(), dk = !!dados.config.dark, tick = dk ? '#b5b5b5' : '#6b6373', grade = dk ? '#2b2b2b' : '#ece6f0';
    const ds = (k, rot) => ({ label: rot, data: d.linhas.map(r => r[k]), stack: 'f', borderRadius: 4, backgroundColor: d.linhas.map(r => r.ym < d.hojeYm ? cor[k] + '88' : cor[k]) });
    _cgChart = new Chart(cv, {
        type: 'bar', data: { labels: d.meses.map(ym => MESES_C[+ym.slice(5) - 1] + '/' + ym.slice(2, 4)), datasets: [ds('min', 'Falta pagar'), ds('pago', 'Já pago'), ds('emp', 'Emprestado')] },
        options: { responsive: true, maintainAspectRatio: false, onClick: (e, els) => { if (els && els.length) { const ym = d.meses[els[0].index]; setMes(ym); if (_cgCard !== 'todos') verCompras(Number(_cgCard)); } },
            scales: { x: { stacked: true, grid: { display: false }, ticks: { color: tick } }, y: { stacked: true, grid: { color: grade }, ticks: { color: tick, callback: v => brlCurto(v) } } },
            plugins: { legend: { position: 'bottom', labels: { color: tick, boxWidth: 12 } }, tooltip: { callbacks: { label: c => c.dataset.label + ': ' + brl(c.parsed.y), footer: its => 'Total: ' + brl(its.reduce((s, i) => s + i.parsed.y, 0)) } } } }
    });
}

let _walletFoco = null;
function focarCartao(id) { _walletFoco = id; renderCartoes(); }
function setVisualCartoes(v) { dados.config.cartoesVisual = v; persistir(); renderCartoes(); }

// ---------- cartão: tela de compras (fatura do mês / todas as compras) ----------
function verCompras(id) {
    cartaoContexto = id; abaCartao = 'fatura'; buscaCompra = ''; statusCompra = 'todos';
    ['busca-compra'].forEach(i => { const e = document.getElementById(i); if (e) e.value = ''; });
    const c = cartaoAtual(); if (!c) return;
    document.getElementById('titulo-compras-cartao').innerText = 'Compras: ' + c.nome;
    showSection('compras-cartao');
}
function setAbaCartao(a) { abaCartao = a; statusCompra = a === 'paga' ? 'paga' : a === 'pendente' ? 'pendente' : 'todos'; renderComprasCartao(); }
// ---- status de pagamento: fatura inteira (card.faturasPagas) e compra a compra (pagamentos) ----
let buscaCompra = '', statusCompra = 'todos';
const _norm = s => String(s || '').normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase();
const _soma = l => l.reduce((s, i) => s + i.valor, 0);
const _faltaItens = (card, l, ymF) => l.reduce((s, i) => s + saldoItemFatura(card, i, ymF, false), 0); // o que ainda falta pagar (desconta pagamentos parciais)
const _totFalta = (total, falta) => (falta === null || falta === undefined || falta >= total - 0.005) ? brl(total) : '<span class="tot-resta">' + brl(Math.max(0, falta)) + '</span><small class="tot-de">de ' + brl(total) + '</small>'; // mostra o que falta e, menor, o valor original
const _fixaKey = c => c.mov ? (c.fixa ? 'm:' + c.desc : 'x:' + c.movId) : 'c:' + c.id;
function fixaPaga(card, c, ymF) { return !!(card.fixasPagas && card.fixasPagas[ymF + '|' + _fixaKey(c)]); }
function alternarPagaFixa(keyEnc) { // marca/desfaz o pagamento da conta fixa na fatura que está aberta
    if (!verificarAcesso()) return; const card = cartaoAtual(), ymF = ymFat(card, mesAtual), k = ymF + '|' + decodeURIComponent(keyEnc);
    card.fixasPagas = card.fixasPagas || {};
    if (card.fixasPagas[k]) { delete card.fixasPagas[k]; avisar('Conta fixa voltou para pendente'); }
    else { card.fixasPagas[k] = { data: hojeISO() }; avisar('Conta fixa paga nesta fatura. Ela volta como pendente na próxima.'); }
    salvarERender();
}
function fatPaga(card, ymF) { return !!(card.faturasPagas && card.faturasPagas[ymF]); }
function _numParcela(card, c, ymF, todas) { // posição real da parcela no cronograma da compra
    const ps = parcelasCompra(card, c); if (todas) return ps.length;
    return Math.max(1, ps.findIndex(x => x.ym === ymF) + 1);
}
function saldoItemFatura(card, it, ymF, todas=false) {
    const c = it.c;
    if (c.fixa || c.mov) return fixaPaga(card, c, ymF) ? 0 : it.valor;
    return Math.max(0, (todas ? c.valorTotal : it.valor) - (todas ? _pagoTotal(c) : _pagoNaParcela(c, ymF)));
}
function itemPago(card, it, ymF, todas) { return saldoItemFatura(card, it, ymF, todas) < 0.005; }
function faturaQuitada(card, ymF, itens) { return itens.length > 0 && itens.every(i => saldoItemFatura(card, i, ymF, false) < 0.005); }
function _quitarFatura(card, ymF, anterior) { // liquida a parte do titular de uma fatura (sem criar lançamento no extrato)
    const data = new Date().toLocaleDateString('pt-BR'), hora = horaAgora();
    // Compras emprestadas continuam em aberto até serem pagas individualmente.
    itensFatura(card, ymF).filter(i => !i.c.emprestado).forEach(i => {
        const c = i.c;
        if (c.fixa || c.mov) { card.fixasPagas = card.fixasPagas || {}; card.fixasPagas[ymF + '|' + _fixaKey(c)] = anterior ? { data: hojeISO(), anterior: true } : { data: hojeISO() }; return; }
        const falta = saldoItemFatura(card, i, ymF, false);
        if (falta > 0.004) (c.pagamentos = c.pagamentos || []).push(anterior ? { valor: arred(falta), data, hora, ym: ymF, viaFatura: true, anterior: true } : { valor: arred(falta), data, hora, ym: ymF, viaFatura: true });
    });
    if (card.faturasPagas) delete card.faturasPagas[ymF];
}
function pagarFaturaCartao() {
    if (!verificarAcesso()) return; const card = cartaoAtual(), ymF = ymFat(card, mesAtual);
    _quitarFatura(card, ymF, false);
    salvarERender(); avisar('Pagamento da sua parte registrado. Valores emprestados continuam separados.');
}
// Compra com data antiga (quem começa a usar o app hoje): as parcelas de meses que já passaram entram como pagas.
function baixarParcelasPassadas(card, c) {
    if (c.emprestado) return 0; // o que é de terceiros só é baixado quando a pessoa pagar de fato
    const ymHoje = hojeISO().substring(0, 7), data = new Date().toLocaleDateString('pt-BR'), hora = horaAgora(); let n = 0;
    if (c.fixa) {
        for (let k = 0, F = mesFatura(card, c); k < 120 && mesPagamento(card, F) < ymHoje; k++, F = ymAdd(F, 1)) {
            card.fixasPagas = card.fixasPagas || {}; const key = F + '|' + _fixaKey(c); if (!card.fixasPagas[key]) { card.fixasPagas[key] = { data: hojeISO(), anterior: true }; n++; }
        }
        return n;
    }
    parcelasCompra(card, c).forEach(p => {
        if (mesPagamento(card, p.ym) >= ymHoje) return;
        const falta = _valParcela(c) - _pagoNaParcela(c, p.ym);
        if (falta > 0.004) { (c.pagamentos = c.pagamentos || []).push({ valor: arred(falta), data, hora, ym: p.ym, viaFatura: true, anterior: true }); n++; }
    });
    return n;
}
function desfazerPagamentoFatura() {
    if (!verificarAcesso()) return; const card = cartaoAtual(), ymF = ymFat(card, mesAtual);
    if (card.faturasPagas) delete card.faturasPagas[ymF];
    (card.compras || []).forEach(c => { c.pagamentos = (c.pagamentos || []).filter(p => !(p.viaFatura && p.ym === ymF)); }); // desfaz só o que a fatura registrou
    salvarERender(); avisar('Fatura voltou para pendente');
}
function filtrarCompras() {
    buscaCompra = _norm((document.getElementById('busca-compra') || {}).value);
    renderComprasCartao();
}
function _passaFiltro(card, it, ymF, todas) {
    const c = it.c;
    if (buscaCompra && !_norm([c.desc, c.pessoa, c.local, c.cat, c.obs].join(' ')).includes(buscaCompra)) return false;
    if (statusCompra === 'todos') return true;
    return (statusCompra === 'paga') === itemPago(card, it, ymF, todas);
}
const _PALETA_PESSOA = ['#57005F', '#f59e0b', '#14b8a6', '#ec4899', '#3b82f6', '#84cc16', '#f97316', '#7a1a85'];
function _corPessoa() { return '#57005F'; } // cor única para todas as pessoas (interface menos poluída)

function badgeCompra(card, it, ymF, todas) {
    const { c } = it;
    if (c.fixa || c.mov) return c.mov ? 'Conta fixa' : 'Fixo';
    const ps = parcelasCompra(card, c);
    return todas ? (ps.length > 1 ? ps.length + 'x' : 'À vista') : _numParcela(card, c, ymF, false) + '/' + ps.length;
}
function _cardItem(card, it, ymF, todas) {
    const { c, valor } = it, dia = parseInt(c.data.substring(8, 10)) || 1, fixo = c.fixa || c.mov;
    const paga = itemPago(card, it, ymF, todas), st = paga ? 'paga' : 'pend';
    const faltaHdr = fixo ? valor : saldoItemFatura(card, it, ymF, false), parcHdr = !todas && !fixo && faltaHdr > 0.005 && faltaHdr < valor - 0.005; // pagamento parcial: o topo mostra o que falta
    let meio, datas, pct = 100;
    if (fixo) {
        meio = '<div><small>Valor mensal</small><b class="money-value">' + brl(valor) + '</b></div><div><small>Duração</small><b>Todo mês</b></div>';
        datas = '<span><i class="far fa-calendar"></i> Início ' + dataCompletaBR(c.data) + '</span><span><i class="fas fa-infinity"></i> Sem data final</span>'; pct = 0;
    } else {
        const ps = parcelasCompra(card, c), tot = ps.length, n = todas ? 1 : _numParcela(card, c, ymF, false), last = ps[tot - 1].ym, [ay, am] = last.split('-').map(Number);
        const pgParc = _pagoNaParcela(c, ymF), falta = todas ? Math.max(0, c.valorTotal - _pagoTotal(c)) : Math.max(0, valor - pgParc);
        pct = todas ? Math.min(100, _pagoTotal(c) / c.valorTotal * 100) : n / tot * 100;
        meio = '<div><small>Total da compra</small><b class="money-value">' + brl(c.valorTotal) + '</b></div><div><small>' + (todas ? 'Falta pagar' : 'Falta nesta parcela') + '</small><b class="money-value ' + (falta > 0 ? 'text-danger' : 'text-success') + '">' + brl(falta) + '</b></div>';
        if (!todas && tot > 1 && _pagoTotal(c) > 0.004) meio += '<div><small>Falta na compra toda</small><b class="money-value">' + brl(Math.max(0, c.valorTotal - _pagoTotal(c))) + '</b></div>';
        const pagUlt = mesPagamento(card, last); // mês (da fatura) da última parcela
        datas = '<span><i class="far fa-calendar"></i> Início ' + dataCompletaBR(c.data) + '</span><span><i class="far fa-flag"></i> ' + (tot > 1 ? 'Última parcela: ' : 'Vence: ') + MESES_C[+pagUlt.slice(5) - 1] + '/' + pagUlt.slice(0, 4) + '</span>'
            + (!todas && tot > 1 ? '<span><i class="fas fa-hourglass-half"></i> Depois desta, restam ' + (tot - n) + '</span>' : '');
    }
    const itemFixa = (fixo && !fixaPaga(card, c, ymF)) ? '<li><button class="dropdown-item py-2" onclick="alternarPagaFixa(\'' + _enc(_fixaKey(c)) + '\')"><i class="fas ' + (paga ? 'fa-rotate-left' : 'fa-circle-check') + ' me-2"></i>' + (paga ? 'Desfazer pagamento' : 'Marcar como paga') + '</button></li>' : '';
    const alvo = fixo ? ymF : parcelaAlvo(card, c, ymF), pgAlvo = fixo ? 0 : _pagoNaParcela(c, alvo), alvoPago = !fixo && (pgAlvo >= _valParcela(c) - 0.005 || fatPaga(card, alvo)), BT = (fn, ic, t) => '<li><button class="dropdown-item py-2" onclick="' + fn + '"><i class="fas ' + ic + ' me-2"></i>' + t + '</button></li>';
    const rot = fixo ? '' : _rotParcela(card, c, alvo), itemPag = fixo ? '' : (alvoPago ? '' : BT('prepararPagamentoCompra(' + c.id + ',\'total\')', 'fa-circle-check', 'Pagar parcela ' + rot) + BT('prepararPagamentoCompra(' + c.id + ',\'parcial\')', 'fa-coins', 'Pagamento parcial da parcela'))
        + (fixo ? '' : (pgAlvo > 0.004 ? BT('desfazerPagamentoParcela(' + c.id + ')', 'fa-rotate-left', 'Desfazer pagamento da parcela') : '') + BT('anteciparParcelaModal(' + c.id + ')', 'fa-forward', 'Antecipar parcelas') + BT('quitarCompraInteira(' + c.id + ')', 'fa-flag-checkered', 'Quitar compra inteira') + ((c.pagamentos || []).length ? BT('zerarPagamentosCompra(' + c.id + ')', 'fa-eraser', 'Apagar todos os pagamentos') : ''));
    const menu = (c.mov ? '<li><button class="dropdown-item py-2" onclick="abrirTransacao(' + c.movId + ')"><i class="fas fa-pen me-2"></i>Editar lançamento</button></li>'
        : '<li><button class="dropdown-item py-2" onclick="abrirModalCompraCartao(' + c.id + ')"><i class="fas fa-pen me-2"></i>Editar compra</button></li>'
        + (c.fixa ? '' : itemPag)) + itemFixa;
    const fxp = fixo && card.fixasPagas && card.fixasPagas[ymF + '|' + _fixaKey(c)];
    const pags = (c.pagamentos || []).filter(p => todas || p.ym === ymF).map(p => '<div>' + brl(p.valor) + ' em ' + escaparHTML(p.data) + (todas && p.ym ? ' • parc. ' + MESES_C[+p.ym.slice(5) - 1] + '/' + p.ym.slice(2, 4) : '') + (p.antecipada ? ' (antecipada)' : '') + '</div>').join('') + (fxp ? '<div>' + brl(valor) + ' em ' + dataBR(fxp.data) + ' (esta fatura)</div>' : '');
    const inv = mesPagamento(card, mesFatura(card, c)), entra = todas ? '<div class="cc-l3"><span><i class="fas fa-file-invoice"></i> ' + (fixo ? 'Entra na fatura de ' : '1ª fatura: ') + MESES_C[+inv.slice(5) - 1] + '/' + inv.slice(0, 4) + '</span></div>' : '';
    return '<div class="cc-item cc-compacto ' + st + '" onclick="if(!event.target.closest(\'.dropdown\'))this.classList.toggle(\'aberto\')"><div class="cc-l1"><i class="fas fa-chevron-down cc-seta"></i><b class="cc-desc">' + escaparHTML(c.desc) + '</b>' + (c.obs ? '<i class="fas fa-note-sticky cc-ind" title="Tem observação"></i>' : '') + (c.grupoId ? '<i class="fas fa-people-group cc-ind" title="Compra compartilhada"></i>' : '') + '<span class="cc-parc money-value' + (parcHdr ? ' parcial' : '') + '">' + (parcHdr ? '<span class="cc-resta">' + brl(faltaHdr) + '</span><small class="cc-de">de ' + brl(valor) + '</small>' : brl(valor)) + '</span><span class="cc-badge">' + badgeCompra(card, it, ymF, todas) + '</span>'
        + '<div class="dropdown"><button class="cc-menu" data-bs-toggle="dropdown" aria-label="Opções"><i class="fas fa-ellipsis-vertical"></i></button><ul class="dropdown-menu dropdown-menu-end shadow border-0">' + menu + '</ul></div></div>'
        + (c.emprestado && c.pessoa ? '<div class="cc-quem"><i class="fas fa-user-group"></i> ' + escaparHTML(c.pessoa) + '</div>' : '') + '<div class="cc-det">'
        + '<div class="cc-l3"><span class="cc-st ' + st + '"><i class="fas ' + (paga ? 'fa-circle-check' : 'fa-clock') + '"></i> ' + (paga ? 'Paga' : 'Pendente') + '</span>' + (c.pessoa ? '<span><i class="fas fa-user-group"></i> ' + escaparHTML(c.pessoa) + '</span>' : '') + '</div>'
        + '<div class="cc-l2">' + meio + '</div>' + (fixo ? '' : '<div class="cc-bar"><div style="width:' + pct + '%"></div></div>')
        + '<div class="cc-l3">' + datas + '</div>' + entra
        + _infoCompart(card, c) + ((c.local || c.cat) ? '<div class="cc-l3">' + (c.local ? '<span><i class="fas fa-store"></i> ' + escaparHTML(c.local) + '</span>' : '') + (c.cat ? '<span><i class="fas fa-tag"></i> ' + escaparHTML(c.cat) + '</span>' : '') + '</div>' : '')
        + (c.obs ? '<div class="cc-obs"><i class="fas fa-note-sticky"></i><span><b>Observações</b>' + escaparHTML(c.obs) + '</span></div>' : '')
        + _infoBaixaAuto(card, c) + (pags ? '<div class="cc-pags"><b>Pagamentos</b>' + pags + '</div>' : '') + '</div></div>';
}
function _infoCompart(card, c) {
    if (!c.grupoId) return ''; const g = (card.compras || []).filter(x => x.grupoId === c.grupoId); if (!g.length) return '';
    const tot = c.compartTotal || g.reduce((s, x) => s + x.valorTotal, 0);
    return '<div class="cc-compart"><div><i class="fas fa-people-group"></i> Compra compartilhada · total <b class="money-value">' + brl(tot) + '</b></div><div class="cc-cps">'
        + g.slice().sort((a, b) => (a.emprestado ? 1 : 0) - (b.emprestado ? 1 : 0)).map(x => '<span class="cc-cp' + (x.id === c.id ? ' eu' : '') + '"><b>' + (x.emprestado ? escaparHTML(x.pessoa || 'Pessoa') : 'Você') + '</b> <span class="money-value">' + brl(x.valorTotal) + '</span></span>').join('') + '</div></div>';
}
function _infoBaixaAuto(card, c) {
    if (c.mov) return ''; const n = (c.pagamentos || []).filter(p => p.anterior).length + (c.fixa && card.fixasPagas ? Object.keys(card.fixasPagas).filter(k => card.fixasPagas[k] && card.fixasPagas[k].anterior && k.endsWith('|' + _fixaKey(c))).length : 0); if (!n) return '';
    return '<div class="cc-auto"><i class="fas fa-wand-magic-sparkles"></i><span>' + n + (n === 1 ? ' parcela de mês anterior entrou' : ' parcelas de meses anteriores entraram') + ' como paga' + (n === 1 ? '' : 's') + ' automaticamente.</span><button type="button" onclick="desfazerBaixaAutomatica(' + c.id + ')">Desfazer</button></div>';
}
function desfazerBaixaAutomatica(id) {
    if (!verificarAcesso()) return; const card = cartaoAtual(), c = card && card.compras.find(x => x.id == id); if (!c) return;
    c.pagamentos = (c.pagamentos || []).filter(p => !p.anterior);
    if (card.fixasPagas) Object.keys(card.fixasPagas).forEach(k => { if (card.fixasPagas[k] && card.fixasPagas[k].anterior && k.endsWith('|' + _fixaKey(c))) delete card.fixasPagas[k]; });
    salvarERender(); avisar('Baixa automática desfeita: as parcelas voltaram para pendente');
}

// ---------- Fatura do cartão: como visualizar as compras (data, valor, categoria, nome) ----------
const _grpFechados = new Set();
const ORDEM_INFO = {
    data: { rot: 'Data', ic: 'fa-calendar-day', desc: 'Mais recentes primeiro', asc: 'Mais antigas primeiro' },
    valor: { rot: 'Valor', ic: 'fa-sack-dollar', desc: 'Mais caras primeiro', asc: 'Mais baratas primeiro' },
    categoria: { rot: 'Categoria', ic: 'fa-shapes', desc: 'Categoria de maior total primeiro', asc: 'Categoria de menor total primeiro' },
    nome: { rot: 'Nome', ic: 'fa-arrow-down-a-z', desc: 'De Z a A', asc: 'De A a Z' }
};
function _ordemFatura() { const o = dados.config.ordemFatura; return (o && ORDEM_INFO[o.modo]) ? { modo: o.modo, dir: o.dir === 'asc' ? 'asc' : 'desc' } : { modo: 'data', dir: 'desc' }; }
function setOrdemFatura(modo) { // tocar de novo no mesmo modo inverte a direção
    const o = _ordemFatura(); dados.config.ordemFatura = o.modo === modo ? { modo, dir: o.dir === 'desc' ? 'asc' : 'desc' } : { modo, dir: modo === 'nome' ? 'asc' : 'desc' };
    persistir(); renderComprasCartao();
}
function toggleGrupoFatura(catEnc) { const k = decodeURIComponent(catEnc); if (_grpFechados.has(k)) _grpFechados.delete(k); else _grpFechados.add(k); renderComprasCartao(); }
function _ordenarItens(itens, o) {
    const f = o.dir === 'asc' ? 1 : -1, c = itens.slice(), dt = (a, b) => (a.c.data || '').localeCompare(b.c.data || '') || (a.c.hora || '').localeCompare(b.c.hora || '');
    if (o.modo === 'valor') c.sort((a, b) => f * (a.valor - b.valor) || dt(b, a));
    else if (o.modo === 'nome') c.sort((a, b) => f * (a.c.desc || '').localeCompare(b.c.desc || '', 'pt', { sensitivity: 'base' }) || dt(b, a));
    else c.sort((a, b) => (o.modo === 'data' ? f : -1) * dt(a, b)); // dentro de cada categoria: mais recentes primeiro
    return c;
}
function _totaisCategoria(itens) { // [{cat, itens, total}] da maior para a menor
    const g = {}; itens.forEach(i => { const k = (i.c.cat || '').trim() || 'Sem categoria'; (g[k] = g[k] || { cat: k, itens: [], total: 0 }); g[k].itens.push(i); g[k].total += i.valor; });
    return Object.values(g).map(x => ({ ...x, total: arred(x.total) })).sort((a, b) => b.total - a.total);
}
function _listaOrdenada(card, itens, ymF, todas, pequena, escopo) { // lista de compras na ordem escolhida; em "categoria", agrupa com o total de cada uma
    const o = _ordemFatura();
    if (o.modo !== 'categoria' || itens.length < (pequena ? 4 : 3)) return _ordenarItens(itens, o.modo === 'categoria' ? { modo: 'valor', dir: 'desc' } : o).map(i => _cardItem(card, i, ymF, todas)).join('');
    const grupos = _totaisCategoria(itens); if (o.dir === 'asc') grupos.reverse(); const soma = grupos.reduce((s, g) => s + g.total, 0) || 1;
    return grupos.map((g, idx) => {
        const chave = (escopo || 'minhas') + '|' + g.cat, aberto = !_grpFechados.has(chave), falta = todas ? null : _faltaItens(card, g.itens, ymF), p = g.total / soma * 100, ic = iconeCat(g.cat)[0];
        return '<div class="cg-grp' + (aberto ? '' : ' fechado') + '"><button type="button" class="cg-gh" onclick="toggleGrupoFatura(\'' + encodeURIComponent(chave).replace(/'/g, '%27') + '\')" aria-expanded="' + aberto + '"><span class="cg-ic"><i class="fas ' + ic + '"></i></span>'
            + '<span class="cg-nm"><b>' + escaparHTML(g.cat) + '</b><small>' + g.itens.length + (g.itens.length === 1 ? ' compra' : ' compras') + ' · ' + Math.round(p) + '% da lista</small><span class="cg-bar"><i style="width:' + Math.max(3, p).toFixed(1) + '%"></i></span></span>'
            + '<span class="cg-tot money-value">' + _totFalta(g.total, falta) + '</span><i class="fas fa-chevron-down cg-seta"></i></button>'
            + (aberto ? '<div class="cg-itens">' + _ordenarItens(g.itens, o).map(i => _cardItem(card, i, ymF, todas)).join('') + '</div>' : '') + '</div>';
    }).join('');
}
function _resumoCategorias(itens) { // barra empilhada + legenda com o total de cada categoria da fatura inteira
    if (!itens.length) return ''; const gr = _totaisCategoria(itens), tot = gr.reduce((s, g) => s + g.total, 0); if (tot <= 0) return '';
    const topo = gr.slice(0, 5), resto = gr.slice(5).reduce((s, g) => s + g.total, 0), linhas = topo.map((g, i) => ({ nome: g.cat, v: g.total, cor: CAT_CORES[i] })); if (resto > 0) linhas.push({ nome: 'Outras', v: resto, cor: CAT_CORES[7] });
    return '<div class="cr-box"><div class="cr-top"><b>Por categoria</b><small>Total das compras <span class="money-value">' + brl(tot) + '</span></small></div>'
        + '<div class="cr-bar" role="img" aria-label="Divisão da fatura por categoria">' + linhas.map(l => '<i style="width:' + (l.v / tot * 100).toFixed(2) + '%;background:#d62839' + '"></i>').join('') + '</div>'
        + '<div class="cr-leg">' + linhas.map(l => '<span><i style="background:' + l.cor + '"></i>' + escaparHTML(l.nome) + '<b class="money-value">' + brl(l.v) + '</b><small>' + Math.round(l.v / tot * 100) + '%</small></span>').join('') + '</div></div>';
}
function _controleOrdem() {
    const o = _ordemFatura(), i = ORDEM_INFO[o.modo];
    return '<div class="ord-box"><div class="ord-tit"><i class="fas fa-sliders"></i> Ver compras por</div><div class="ord-chips">'
        + Object.keys(ORDEM_INFO).map(k => { const on = k === o.modo; return '<button type="button" class="ord-chip' + (on ? ' on' : '') + '" onclick="setOrdemFatura(\'' + k + '\')" aria-pressed="' + on + '"><i class="fas ' + ORDEM_INFO[k].ic + '"></i>' + ORDEM_INFO[k].rot + (on ? '<i class="fas ' + (o.dir === 'asc' ? 'fa-arrow-up' : 'fa-arrow-down') + ' ord-seta"></i>' : '') + '</button>'; }).join('')
        + '</div><div class="ord-nota">' + i[o.dir] + ' · toque de novo para inverter</div></div>';
}

function todasComprasCartao(card) { // todas as compras do cartão, em qualquer fatura
    const itens = (card.compras || []).map(c => ({ c, valor: c.fixa ? c.valorTotal : c.valorTotal / c.parcelas })), fixos = {};
    dados.movs.forEach(m => {
        if (m.cartaoId !== card.id || m.tipo !== 'saida' || !m.data) return;
        if (!m.fixo) { itens.push({ c: pseudoMov(m, false), valor: m.valor }); return; }
        if (!fixos[m.desc] || m.data > fixos[m.desc].data) fixos[m.desc] = m;
    });
    Object.values(fixos).forEach(m => itens.push({ c: pseudoMov(m, true), valor: m.valor }));
    return itens.sort((a, b) => (b.c.data || '').localeCompare(a.c.data || ''));
}
function renderComprasCartao() {
    const card = cartaoAtual(); if (!card) return;
    const ym = mesAtual, ymF = ymFat(card, ym), itens = itensFatura(card, ymF), usado = limiteUsado(card), corCard = /^#[0-9a-f]{6}$/i.test(card.cor || '') ? card.cor : '#57005F', fg = card.corFonte || '#fff';
    const minhas = itens.filter(i => !i.c.emprestado), emp = itens.filter(i => i.c.emprestado), perc = card.limite > 0 ? Math.min(100, usado / card.limite * 100) : 0;
    const totalMinhas = _soma(minhas), totalEmp = _soma(emp), pagoMinhas = minhas.reduce((a,i)=>a + (i.valor - saldoItemFatura(card,i,ymF,false)),0), pagoEmp = emp.reduce((a,i)=>a + (i.valor - saldoItemFatura(card,i,ymF,false)),0);
    const faltaMinhas = minhas.reduce((a,i)=>a + saldoItemFatura(card,i,ymF,false),0), faltaEmp = emp.reduce((a,i)=>a + saldoItemFatura(card,i,ymF,false),0), faltaTotal = faltaMinhas + faltaEmp;
    const quitada = itens.length > 0 && faltaTotal < 0.005, estado = !itens.length ? 'vazia' : quitada ? 'paga' : 'pendente';
    const fundo = estado === 'paga' ? 'linear-gradient(135deg,#059669,#10b981)' : estado === 'pendente' ? 'linear-gradient(135deg,#a31d2a,#D62839)' : 'linear-gradient(135deg,' + corCard + ',' + shade(corCard, .45) + ')';
    const selo = estado === 'paga' ? '<span class="fat-selo ok"><i class="fas fa-circle-check"></i> Fatura paga</span>' : estado === 'pendente' ? '<span class="fat-selo pend"><i class="fas fa-clock"></i> Pendente</span>' : '';
    const botao = (faltaMinhas > 0.005 ? '<button type="button" class="fat-btn" onclick="pagarFaturaCartao()"><i class="fas fa-circle-check me-1"></i>Registrar pagamento da minha parte (' + brl(faltaMinhas) + ')</button>' : '') + (card.tipo !== 'Débito' ? '<button type="button" class="fat-btn sec" onclick="abrirPagarCartao(' + card.id + ')"><i class="fas fa-coins me-1"></i>Pagar outro valor</button>' : '');
    document.getElementById('info-cartao-detalhe').innerHTML = '<div class="cc-resumo ' + estado + '" style="background:' + fundo + ';color:' + (estado === 'vazia' ? fg : '#fff') + '"><div class="d-flex justify-content-between align-items-end"><div><small class="fp-sub">Fatura de ' + MESES_C[parseInt(ym.slice(5)) - 1] + '</small><div class="fp-valor money-value">' + brl(faltaMinhas) + '</div><small class="fp-sub">Falta pagar (sua parte)</small></div><div class="text-end">' + selo + '<small class="fp-sub d-block mt-1">Disponível <b class="money-value">' + brl(card.limite - usado) + '</b></small></div></div>'
        + '<div class="fp-sub mt-2">Minha parte: ' + brl(faltaMinhas) + ' restante de ' + brl(totalMinhas) + ' • Pago: ' + brl(pagoMinhas) + '</div>'
        + (emp.length ? '<div class="fp-sub mt-1">Emprestado: ' + brl(faltaEmp) + ' restante de ' + brl(totalEmp) + ' • Pago: ' + brl(pagoEmp) + '</div>' : '')
        + '<div class="fp-bar mt-2"><div style="width:' + perc + '%"></div></div><div class="d-flex justify-content-between fp-sub"><span>Fecha dia ' + String(card.fecha).padStart(2, '0') + '</span><span>Vence ' + String(card.vence).padStart(2, '0') + '/' + ym.slice(5) + '/' + ym.slice(0, 4) + '</span></div>' + botao + '</div>';
    document.querySelectorAll('#cartao-abas button').forEach(b => b.classList.toggle('ativo', b.dataset.aba === abaCartao));
    const sec = (ic, t, v, cls = '', falta = null) => '<div class="cc-sec ' + cls + '"><span><i class="fas ' + ic + '"></i> ' + t + '</span><b class="money-value">' + _totFalta(v, falta) + '</b></div>';
    const todasAba = abaCartao === 'todas' || abaCartao === 'fixas', fixasAba = abaCartao === 'fixas', filtrando = !!buscaCompra || statusCompra !== 'todos';
    let html = '', listados = new Set();
    if (todasAba) {
        const todas = todasComprasCartao(card).filter(i => !!i.c.fixa === fixasAba).filter(i => _passaFiltro(card, i, ymF, true));
        html = todas.length ? (fixasAba ? sec('fa-rotate', 'Contas fixas (' + todas.length + ')', _soma(todas), 'cc-sec-fixas') : sec('fa-list', 'Todas as compras (' + todas.length + ')', _soma(todas.filter(i => !i.c.mov).map(i => ({ valor: i.c.valorTotal }))), '', todas.filter(i => !i.c.mov).reduce((s, i) => s + Math.max(0, i.c.valorTotal - _pagoTotal(i.c)), 0))) + _listaOrdenada(card, todas, ymF, true, false, 'todas') : '';
    } else {
        const mf = minhas.filter(i => _passaFiltro(card, i, ymF, false)), ef = emp.filter(i => _passaFiltro(card, i, ymF, false));
        html = _ordemFatura().modo === 'categoria' ? _resumoCategorias([...mf, ...ef]) : '';
        html += mf.length ? sec('fa-user', 'Minhas compras', _soma(mf), '', _faltaItens(card, mf, ymF)) + _listaOrdenada(card, mf, ymF, false) : '';
        listados = new Set([...mf, ...ef].map(i => i.c.id));
        if (ef.length) {
            const g = {}; ef.forEach(i => { const k = (i.c.pessoa || '').trim() || 'Sem nome'; (g[k] = g[k] || []).push(i); });
            html += '<div class="cc-titulo-emp"><span><i class="fas fa-people-arrows"></i> Cartão emprestado</span>' + (ef.length >= 2 ? '<b class="money-value">' + _totFalta(_soma(ef), _faltaItens(card, ef, ymF)) + '</b>' : '') + '</div>' + Object.entries(g).map(([n, l]) => {
                const quit = l.every(i => itemPago(card, i, ymF, false)), cp = quit ? '#10b981' : '#D62839'; // linha: vermelho = pendente, verde = paga
                return '<div class="emp-pessoa" style="--pc:' + cp + '"><div class="emp-head"><span class="emp-av">' + escaparHTML(n.charAt(0).toUpperCase()) + '</span><span class="emp-who"><b class="emp-nome">' + escaparHTML(n) + '</b>' + (l.length >= 2 ? '<small class="emp-tot">Total <span class="money-value">' + _totFalta(_soma(l), _faltaItens(card, l, ymF)) + '</span></small>' : '') + '</span><span class="cc-st ' + (quit ? 'paga' : 'pend') + '">' + (quit ? 'Pago' : 'Pendente') + '</span>' + _btnsEmp(card.id, n) + '</div>'
                    + _listaOrdenada(card, l, ymF, false, true, 'pessoa:' + n) + '</div>';
            }).join('');
        }
    }
    if (!todasAba && !buscaCompra) {
        if (statusCompra === 'todos') { // compras feitas neste mês que caem em outra fatura (ex.: depois do fechamento)
            const fora = todasComprasCartao(card).filter(i => !i.c.fixa && i.c.data && i.c.data.startsWith(ym) && !itens.some(x => x.c.id === i.c.id));
            if (fora.length) html += '<div class="cc-sec cc-sec-fora"><span><i class="fas fa-forward"></i> Compras do mês em outras faturas (' + fora.length + ')</span></div><div class="cc-aviso">Feitas depois do fechamento: entram na próxima fatura e não somam na fatura acima.</div>' + fora.map(i => _cardItem(card, i, ymF, true)).join('');
        } else if (statusCompra === 'paga') { // todas as compras já quitadas (inclui emprestadas), mesmo que a parcela seja de outra fatura
            const q = todasComprasCartao(card).filter(i => !i.c.fixa && !i.c.mov && !listados.has(i.c.id) && itemPago(card, i, ymF, true));
            if (q.length) html += '<div class="cc-sec cc-sec-paga"><span><i class="fas fa-circle-check"></i> Compras totalmente quitadas (' + q.length + ')</span></div>' + q.map(i => _cardItem(card, i, ymF, true)).join('');
        }
    }
    const vazio = abaCartao === 'fixas' && !filtrando ? 'Nenhuma conta fixa neste cartão.' : abaCartao === 'paga' && !filtrando ? 'Nenhuma compra paga nesta fatura.' : abaCartao === 'pendente' && !filtrando ? 'Nenhuma compra pendente nesta fatura.' : filtrando ? 'Nenhuma compra encontrada com esse filtro.' : todasAba ? 'Nenhuma compra neste cartão ainda.' : 'Nenhuma compra nesta fatura. Se você acabou de lançar, veja a aba <b>Todas as compras</b>.';
    const ctl = document.getElementById('cartao-ordem'); if (ctl) ctl.innerHTML = _controleOrdem();
    document.getElementById('lista-compras-cartao').innerHTML = html || '<p class="text-center text-muted small py-4">' + vazio + '</p>';
}

// ---------- compra compartilhada ----------
let _cpSeq = 0;
function toggleCompart() {
    const on = marcado('compra-compart'), w = document.getElementById('compra-compart-wrap'), emp = document.getElementById('compra-emprestado');
    if (w) w.classList.toggle('d-none', !on);
    if (on) { if (emp) emp.checked = false; togglePessoa(); if (!document.querySelector('#compart-lista .cp-lin')) addPessoaCompart(); }
    resumoCompart();
}
function addPessoaCompart(nome, valor) {
    const L = document.getElementById('compart-lista'); if (!L) return; const d = document.createElement('div'); d.className = 'cp-lin';
    d.innerHTML = '<input class="form-control cp-nome" placeholder="Nome (ex.: Mãe)" maxlength="40" value="' + escaparHTML(nome || '') + '" aria-label="Nome da pessoa" oninput="resumoCompart()">'
        + '<div class="frm-money cp-val"><span>R$</span><input type="text" class="form-control cp-valor" inputmode="numeric" placeholder="0,00" value="' + (valor > 0 ? fmtMoeda(valor) : '') + '" aria-label="Quanto ela paga" oninput="mascaraMoeda(event);resumoCompart()"></div>'
        + '<button type="button" class="cp-x" aria-label="Remover pessoa" onclick="this.parentNode.remove();resumoCompart()"><i class="fas fa-xmark"></i></button>';
    L.appendChild(d); resumoCompart();
}
function _lerPartesCompart() { // [{nome, valor}] das outras pessoas
    return [...document.querySelectorAll('#compart-lista .cp-lin')].map(l => ({ nome: (l.querySelector('.cp-nome').value || '').trim(), valor: lerMoedaTexto(l.querySelector('.cp-valor').value) })).filter(p => p.nome || p.valor > 0);
}
function resumoCompart() {
    const el = document.getElementById('compart-resumo'); if (!el) return; const total = lerMoeda('compra-valor'), ps = _lerPartesCompart(), soma = ps.reduce((s, p) => s + p.valor, 0), minha = total - soma;
    el.innerHTML = total <= 0 ? '<i class="fas fa-circle-info me-1"></i>Informe o valor total acima para dividir.'
        : '<b>Você paga:</b> <span class="' + (minha < -0.004 ? 'text-danger' : '') + '">' + brl(Math.max(0, minha)) + '</span>' + ps.filter(p => p.valor > 0).map(p => ' • <b>' + escaparHTML(p.nome || 'Pessoa') + ':</b> ' + brl(p.valor)).join('') + ' • Total ' + brl(total) + (minha < -0.004 ? '<div class="text-danger mt-1">A soma das pessoas passa do total.</div>' : '');
}
// ---------- compra: formulário ----------
function togglePessoa() { const w = document.getElementById('compra-pessoa-wrap'); if (w) w.classList.toggle('d-none', !marcado('compra-emprestado')); }
function toggleCompraFixa() { // compra fixa = um valor que se repete todo mês (1 parcela)
    const fixa = marcado('compra-fixa'), p = document.getElementById('compra-parcelas');
    if (fixa) { if (!p.disabled) p.dataset.prev = p.value; p.value = 1; } else if (p.disabled && p.dataset.prev) p.value = p.dataset.prev; // volta às parcelas de antes
    p.disabled = fixa; previewCompra();
}
let _mesIniPend = null;
function previewCompra() {
    const card = cartaoAtual(), el = document.getElementById('compra-preview'); if (!card || !el) return;
    const v = lerMoeda('compra-valor'), n = Math.max(1, parseInt(campo('compra-parcelas')) || 1), data = campo('compra-data') || hojeISO(), fixa = marcado('compra-fixa');
    const L = ym => MESES_C[+ym.slice(5) - 1] + '/' + ym.slice(0, 4), sel = document.getElementById('compra-mesini');
    const dm = data.slice(0, 7), auto = mesPagamento(card, mesFatura(card, { data })), veioDaEdicao = _mesIniPend !== null, cur = veioDaEdicao ? _mesIniPend : (sel ? sel.value : ''); _mesIniPend = null;
    const ops = [['', 'Automático (' + L(auto) + ')']]; [dm, ymAdd(dm, 1)].forEach((y, i) => { if (y !== auto) ops.push([y, (i ? 'Mês seguinte ' : 'Mês da compra ') + '(' + L(y) + ')']); });
    if (veioDaEdicao && cur && !ops.some(o => o[0] === cur)) ops.push([cur, L(cur)]); // só mantém um mês fora da lista quando ele vem de uma compra salva
    if (sel) { sel.innerHTML = ops.map(o => '<option value="' + o[0] + '">' + o[1] + '</option>').join(''); sel.value = ops.some(o => o[0] === cur) ? cur : ''; }
    if (v <= 0) { el.innerHTML = '<i class="fas fa-circle-info me-1"></i>Informe o valor para ver em qual fatura a compra cai.'; return; }
    const ini = (sel && sel.value) || auto;
    el.innerHTML = '<i class="fas fa-circle-info me-1"></i>' + (fixa ? 'Todo mês, a partir de ' : n + 'x de ') + '<b>' + (fixa ? brl(v) + '</b> • ' : brl(v / n) + '</b> • 1ª parcela em <b>') + (fixa ? '<b>' : '') + L(ini) + '</b>' + (!fixa && n > 1 ? ' • termina em <b>' + L(ymAdd(ini, n - 1)) + '</b>' : '') + ' <span class="text-muted">(fecha dia ' + card.fecha + ')</span>';
}
function abrirModalCompraCartao(id = null) {
    const card = cartaoAtual(); if (!card) return erro('Abra um cartão para lançar compras.');
    const c = id ? card.compras.find(x => x.id == id) : null, grupo = c && c.grupoId ? card.compras.filter(x => x.grupoId === c.grupoId) : null;
    setCampo('compra-id-edit', c ? c.id : ''); setCampo('compra-desc', c ? c.desc : '');
    setCampo('compra-valor', c ? fmtMoeda(grupo ? grupo.reduce((s, x) => s + x.valorTotal, 0) : c.valorTotal) : ''); setCampo('compra-parcelas', c ? c.parcelas : 1);
    setCampo('compra-data', c ? c.data : hojeISO());
    document.getElementById('compra-emprestado').checked = !!(c && c.emprestado && !grupo);
    document.getElementById('compra-fixa').checked = !!(c && c.fixa); document.getElementById('compra-parcelas').disabled = !!(c && c.fixa);
    setCampo('compra-pessoa', c && !grupo && c.pessoa); togglePessoa();
    document.getElementById('compra-compart').checked = !!grupo; document.getElementById('compart-lista').innerHTML = '';
    if (grupo) grupo.filter(x => x.emprestado).forEach(x => addPessoaCompart(x.pessoa, x.valorTotal)); toggleCompart();
    const s = document.getElementById('compra-cat'), l = cats().saida.filter(x => x !== 'Cartão'); if (c && c.cat && !l.includes(c.cat)) l.push(c.cat);
    s.innerHTML = '<option value="">Sem categoria</option>' + l.map(x => '<option>' + escaparHTML(x) + '</option>').join(''); s.value = (c && c.cat) || '';
    setCampo('compra-local', c && c.local); setCampo('compra-obs', c && c.obs);
    document.getElementById('compra-mais').open = !!(c && (c.obs || c.local || c.mesIni)); // abre "Mais detalhes" quando há algo salvo lá
    document.getElementById('btn-excluir-compra').classList.toggle('d-none', !c);
    document.getElementById('modalCompraTitulo').innerText = c ? 'Editar Compra' : 'Nova Compra';
    _mesIniPend = c ? (c.mesIni || '') : ''; previewCompra(); mostrarModal('modalCompraCartao');
}
function compraVisivelNaFatura(card, c, ymF) { return c.fixa ? ymF >= mesFatura(card, c) : parcelasCompra(card, c).some(p => p.ym === ymF); }
function _gravarUmaCompra(card, compra, antiga, escolhido) { // grava/atualiza uma compra e o espelho no extrato; devolve quantas parcelas antigas entraram como pagas
    const autoPag = mesPagamento(card, mesFatura(card, { data: compra.data }));
    compra.mesIni = (escolhido && escolhido !== autoPag) ? escolhido : ''; // só guarda se o usuário mudou o automático
    const mudou = antiga && (antiga.data !== compra.data || antiga.parcelas !== compra.parcelas || !!antiga.fixa !== !!compra.fixa || (antiga.mesIni || '') !== (compra.mesIni || ''));
    if (mudou) { // o calendário mudou: a baixa automática antiga deixa de valer e é refeita
        compra.pagamentos = (compra.pagamentos || []).filter(p => !p.anterior);
        if (card.fixasPagas) Object.keys(card.fixasPagas).forEach(k => { if (card.fixasPagas[k] && card.fixasPagas[k].anterior && k.endsWith('|' + _fixaKey(compra))) delete card.fixasPagas[k]; });
    }
    const idx = card.compras.findIndex(c => c.id === compra.id);
    if (idx > -1) card.compras[idx] = compra; else card.compras.push(compra);
    const baixadas = (!antiga || mudou) ? baixarParcelasPassadas(card, compra) : 0;
    const movIdx = dados.movs.findIndex(m => m.idRelacionado === compra.id); // espelho no extrato (compra de outra pessoa não entra no seu extrato)
    if (compra.emprestado) { if (movIdx > -1) dados.movs.splice(movIdx, 1); }
    else {
        const movData = { id: movIdx > -1 ? dados.movs[movIdx].id : Date.now() + 1, idRelacionado: compra.id, desc: compra.parcelas > 1 ? compra.desc + ' (1/' + compra.parcelas + ')' : compra.desc, valor: arred(compra.valorTotal / compra.parcelas), tipo: 'saida', cat: 'Cartão', data: compra.data, hora: compra.hora };
        if (movIdx > -1) dados.movs[movIdx] = movData; else dados.movs.push(movData);
    }
    return baixadas;
}
function salvarCompraCartao() {
    const card = cartaoAtual(); if (!card) return erro('Erro: Cartão não encontrado.');
    const idEdit = Number(campo('compra-id-edit')) || 0, desc = campo('compra-desc').trim(), valorTotal = lerMoeda('compra-valor');
    if (!desc || valorTotal <= 0) return erro('Preencha a descrição e o valor da compra corretamente!');
    const fixa = marcado('compra-fixa'), compart = marcado('compra-compart'), emprestado = !compart && marcado('compra-emprestado');
    const parcelas = fixa ? 1 : Math.max(1, Math.floor(Number(campo('compra-parcelas'))) || 1); // sem limite máximo de parcelas
    const partes = compart ? _lerPartesCompart() : [];
    if (compart) {
        if (!partes.length) return erro('Adicione pelo menos uma pessoa e o valor que ela vai pagar.');
        if (partes.some(p => !p.nome || !(p.valor > 0))) return erro('Preencha o nome e o valor de cada pessoa.');
        if (partes.reduce((s, p) => s + p.valor, 0) > valorTotal + 0.004) return erro('A soma das outras pessoas passa do valor total da compra.');
    }
    const antiga = idEdit ? card.compras.find(c => c.id === idEdit) : null, hora = horaAgora(), escolhido = campo('compra-mesini');
    const comum = { desc, parcelas, fixa, data: campo('compra-data') || hojeISO(), cat: campo('compra-cat'), local: campo('compra-local').trim(), obs: campo('compra-obs').trim(), pagV2: true };
    let compra, baixadas = 0;
    if (!compart) {
        if (antiga && antiga.grupoId) { // era compartilhada e agora não é mais: saem as partes das outras pessoas
            const gid = antiga.grupoId, outros = card.compras.filter(c => c.grupoId === gid && c.id !== antiga.id).map(c => c.id);
            card.compras = card.compras.filter(c => !outros.includes(c.id)); dados.movs = dados.movs.filter(m => !outros.includes(m.idRelacionado));
        }
        compra = { ...(antiga || {}), id: idEdit || Date.now(), ...comum, valorTotal, emprestado, hora: antiga ? (antiga.hora || hora) : hora, pagamentos: antiga ? (antiga.pagamentos || []) : [], pessoa: emprestado ? campo('compra-pessoa').trim() : '' };
        delete compra.grupoId; delete compra.compartTotal;
        baixadas = _gravarUmaCompra(card, compra, antiga, escolhido);
    } else {
        const gid = (antiga && antiga.grupoId) || Date.now(), antigos = antiga ? (antiga.grupoId ? card.compras.filter(c => c.grupoId === gid) : [antiga]) : [];
        const somaOutros = arred(partes.reduce((s, p) => s + p.valor, 0)), minha = arred(valorTotal - somaOutros), nrm = s => (s || '').trim().toLowerCase(), usados = new Set(), novos = []; let seq = 0;
        const base = (velho, extra) => ({ ...(velho || {}), ...comum, grupoId: gid, compartTotal: valorTotal, hora: velho ? (velho.hora || hora) : hora, pagamentos: velho ? (velho.pagamentos || []) : [], ...extra });
        if (minha > 0.004) { const velho = antigos.find(c => !c.emprestado); if (velho) usados.add(velho.id); novos.push([base(velho, { id: velho ? velho.id : Date.now(), valorTotal: minha, emprestado: false, pessoa: '' }), velho]); }
        partes.forEach(p => { const velho = antigos.find(c => c.emprestado && !usados.has(c.id) && nrm(c.pessoa) === nrm(p.nome)); if (velho) usados.add(velho.id); novos.push([base(velho, { id: velho ? velho.id : Date.now() + 10 + (++seq), valorTotal: p.valor, emprestado: true, pessoa: p.nome }), velho]); });
        const ids = new Set(novos.map(n => n[0].id));
        antigos.filter(c => !ids.has(c.id)).forEach(c => { card.compras = card.compras.filter(x => x.id !== c.id); dados.movs = dados.movs.filter(m => m.idRelacionado !== c.id); });
        novos.forEach(([c, velho]) => { baixadas += _gravarUmaCompra(card, c, velho, escolhido); });
        compra = novos[0][0];
    }
    // se a compra cai em outra fatura (ex.: depois do fechamento), mostra a fatura onde ela entrou
    let msg = 'Compra salva';
    const ymF = ymFat(card, mesAtual);
    if (_secAtual === 'compras-cartao' && !compraVisivelNaFatura(card, compra, ymF)) {
        const inv = mesFatura(card, compra), alvo = mesPagamento(card, inv);
        mesAtual = alvo; msg = 'Compra salva — entra na fatura de ' + MESES_C[+inv.slice(5) - 1] + '/' + inv.slice(0, 4) + ' (mostrando essa fatura)';
    }
    if (baixadas > 0) msg += ' · ' + baixadas + (baixadas === 1 ? ' parcela de mês anterior entrou' : ' parcelas de meses anteriores entraram') + ' como paga' + (baixadas === 1 ? '' : 's');
    salvarERender(); ocultarModal('modalCompraCartao'); avisar(msg);
}
function excluirCompraNoModal() {
    const id = Number(campo('compra-id-edit')), card = cartaoAtual(); if (!id || !card) return;
    const c = card.compras.find(x => x.id === id), ids = c && c.grupoId ? card.compras.filter(x => x.grupoId === c.grupoId).map(x => x.id) : [id];
    if (!confirm(ids.length > 1 ? 'Excluir esta compra compartilhada (a sua parte e a das outras pessoas)?' : 'Excluir esta compra?')) return;
    card.compras = card.compras.filter(x => !ids.includes(Number(x.id)));
    dados.movs = dados.movs.filter(m => !ids.includes(Number(m.idRelacionado)));
    salvarERender(); ocultarModal('modalCompraCartao'); avisar('Compra excluída');
}

// ---------- compra: pagamentos e antecipação ----------
function _rotParcela(card, c, ym) { return _numParcela(card, c, ym, false) + '/' + parcelasCompra(card, c).length + ' (' + MESES_C[+ym.slice(5) - 1] + ')'; }
function prepararPagamentoCompra(id, modo) { // "total" = quitar ESTA parcela; "parcial" = pagar parte dela
    const card = cartaoAtual(), c = card.compras.find(x => x.id == id), ym = parcelaAlvo(card, c, ymFat(card, mesAtual));
    const falta = Math.max(0, _valParcela(c) - _pagoNaParcela(c, ym));
    if (falta <= 0.004) return avisar('Esta parcela já está paga.');
    setCampo('pag-id', id); setCampo('pag-modo', modo + '-cartao'); setCampo('pag-ym', ym); setCampo('pag-data', hojeISO());
    document.getElementById('tituloPagamento').innerText = (modo === 'total' ? 'Pagar parcela ' : 'Pagamento parcial da parcela ') + _rotParcela(card, c, ym);
    setCampo('pag-valor', modo === 'total' ? fmtMoeda(falta) : '');
    document.getElementById('area-valor-pag').classList.toggle('d-none', modo === 'total');
    document.getElementById('pag-extrato-wrap').classList.add('d-none'); // lançar no extrato só vale para dívidas
    mostrarModal('modalPagamento');
}
function desfazerPagamentoParcela(id) {
    const card = cartaoAtual(), c = card.compras.find(x => x.id == id); if (!c) return;
    const ym = parcelaAlvo(card, c, ymFat(card, mesAtual));
    if (!confirm('Desfazer o pagamento da parcela ' + _rotParcela(card, c, ym) + '?')) return;
    c.pagamentos = (c.pagamentos || []).filter(p => p.ym !== ym); salvarERender(); avisar('Pagamento da parcela desfeito');
}
function quitarCompraInteira(id) {
    const card = cartaoAtual(), c = card.compras.find(x => x.id == id); if (!c) return;
    const aberto = parcelasCompra(card, c).map(p => ({ ym: p.ym, v: _valParcela(c) - _pagoNaParcela(c, p.ym) })).filter(x => x.v > 0.004);
    if (!aberto.length) return avisar('Todas as parcelas já estão pagas.');
    if (!confirm('Quitar a compra inteira? Serão pagas ' + aberto.length + ' parcela(s): ' + brl(aberto.reduce((a, x) => a + x.v, 0)))) return;
    const data = new Date().toLocaleDateString('pt-BR'), hora = horaAgora();
    aberto.forEach(x => c.pagamentos.push({ valor: arred(x.v), data, hora, ym: x.ym })); salvarERender(); avisar('Compra quitada');
}
function zerarPagamentosCompra(id) {
    const card = cartaoAtual(), c = card.compras.find(x => x.id == id); if (!c) return;
    if (!confirm('Apagar TODOS os pagamentos de "' + c.desc + '"? Todas as parcelas voltam a ficar pendentes.')) return;
    c.pagamentos = []; salvarERender(); avisar('Pagamentos apagados');
}
function anteciparParcelaModal(idCompra) {
    const card = cartaoAtual(), compra = card.compras.find(c => c.id == idCompra); if (!compra) return;
    const valorParcela = _valParcela(compra), ymF = ymFat(card, mesAtual); compra.pagamentos = compra.pagamentos || [];
    const disponiveis = parcelasCompra(card, compra).filter(p => p.ym > ymF && _pagoNaParcela(compra, p.ym) < valorParcela - 0.005);
    if (!disponiveis.length) return avisar('Não há parcelas futuras em aberto nesta compra.');
    const txt = prompt('Esta compra possui ' + disponiveis.length + ' parcela(s) futura(s) em aberto.\nQuantas parcelas você deseja antecipar?'); if (!txt) return;
    const qtd = parseInt(txt);
    if (isNaN(qtd) || qtd <= 0 || qtd > disponiveis.length) return erro('Quantidade inválida ou maior do que as parcelas restantes!');
    const sel = disponiveis.slice(-qtd), total = sel.reduce((a, p) => a + valorParcela - _pagoNaParcela(compra, p.ym), 0), nums = sel.map(p => _numParcela(card, compra, p.ym, false)).join(', ');
    if (!confirm('Confirmar a antecipação de ' + qtd + ' parcela(s) (Nº: ' + nums + ') no valor total de ' + brl(total) + '?')) return;
    const hora = horaAgora(), data = new Date().toLocaleDateString('pt-BR');
    sel.forEach(p => compra.pagamentos.push({ valor: arred(valorParcela - _pagoNaParcela(compra, p.ym)), data, hora, ym: p.ym, antecipada: true }));
    dados.movs.push({ id: Date.now(), desc: 'Antecipou ' + qtd + 'x: ' + compra.desc + ' (Parc. ' + nums + ')', valor: total, tipo: 'saida', cat: 'Cartão', data: hojeISO(), hora });
    salvarERender(); avisar(qtd + ' parcela(s) antecipada(s) com sucesso!');
}

/* ===================================================================
   8. DÍVIDAS
   =================================================================== */
// ---------- dívidas recorrentes (várias datas fixas no mês, ex.: dias 15, 20, 25 e 30) ----------
function diasRec(d) { return ((d.rec && d.rec.dias) || []).slice().sort((a, b) => a - b); }
const ehDiaria = d => !!(d && d.rec && d.rec.diaria);
const ehSemanal = d => !!(d && d.rec && d.rec.semanal);
const ehAgenda = d => ehDiaria(d) || ehSemanal(d);
const SEM_ROT = ['Dom', 'Seg', 'Ter', 'Qua', 'Qui', 'Sex', 'Sáb'], SEM_INI = ['D', 'S', 'T', 'Q', 'Q', 'S', 'S'];
function agendaDiaria(d) { // agenda para cobranças diárias ou semanais
    const r = d.rec, out = []; if (!r || (!r.diaria && !r.semanal) || !r.inicio) return out;
    const sem = new Set(r.semana || []), dt = new Date(r.inicio + 'T12:00:00');
    if (r.semanal) { const dia = Number(r.diaSemana); if (!Number.isInteger(dia) || dia < 0 || dia > 6) return out; while (dt.getDay() !== dia) dt.setDate(dt.getDate() + 1); for (let i=0; i<Math.min(730, r.qtd||0); i++) { const iso=isoDe(dt); if (!(r.pulados && r.pulados[iso])) out.push(iso); dt.setDate(dt.getDate()+7); } return out; }
    if (!sem.size) return out;
    for (let i = 0; i < 4000 && out.length < (r.qtd || 0); i++) { const iso = isoDe(dt); if (sem.has(dt.getDay()) && !(r.pulados && r.pulados[iso])) out.push(iso); dt.setDate(dt.getDate() + 1); }
    return out;
}
function _ocorrencia(d, dt, dia, parc) { const pago = !!(d.rec.pagos && d.rec.pagos[dt]), p = pago ? 0 : (parc[dt] || 0); return { data: dt, dia, valor: d.valor, pago, parcial: p, restante: pago ? 0 : Math.max(0, Math.round((d.valor - p) * 100) / 100) }; }
function ocorrenciasRec(d, ym) { // datas deste mês em que a dívida se repete (dia 31 vira o último dia do mês)
    const parc = (d.rec && d.rec.parc) || {};
    if (ehAgenda(d)) return agendaDiaria(d).filter(x => x.startsWith(ym)).map(dt => _ocorrencia(d, dt, +dt.slice(8), parc));
    const [a, m] = ym.split('-').map(Number), ult = new Date(a, m, 0).getDate();
    return diasRec(d).map(dia => _ocorrencia(d, ym + '-' + String(Math.min(dia, ult)).padStart(2, '0'), dia, parc));
}
function resumoDiaria(d) { // números gerais da cobrança diária
    const ag = agendaDiaria(d), oc = ag.map(dt => _ocorrencia(d, dt, +dt.slice(8), d.rec.parc || {})), hoje = hojeISO();
    const abertas = oc.filter(o => !o.pago), atrasadas = abertas.filter(o => o.data < hoje);
    return { ag, oc, fim: ag[ag.length - 1] || '', pagas: oc.length - abertas.length, abertas, atrasadas, restante: abertas.reduce((a, o) => a + o.restante, 0), atrasado: atrasadas.reduce((a, o) => a + o.restante, 0) };
}
function prazoFinalDivida(d) { // último vencimento
    if (ehAgenda(d)) return resumoDiaria(d).fim;
    if (d.rec) return '';
    const rest = (d.parcelas || 1) - (d.pagas || 0); let pz = d.prazo; if (!pz) return '';
    for (let k = 1; k < rest; k++) pz = addMesData(pz); return pz;
}
function prazoEfetivo(d) { // próxima data em aberto (recorrente) ou o prazo normal
    if (!d.rec) return d.prazo;
    if (ehAgenda(d)) { const o = resumoDiaria(d).abertas[0]; return o ? o.data : ''; }
    const ym = hojeISO().substring(0, 7), o = ocorrenciasRec(d, ym).find(x => !x.pago) || ocorrenciasRec(d, ymAdd(ym, 1))[0];
    return o ? o.data : '';
}
const _dividasAbertas = new Set(); // dívidas expandidas (continuam abertas ao atualizar a lista)
function progressoDivida(d, pagar) { // barra de quanto já foi pago/recebido
    if (d.rec) return ''; const tot = d.valorTotal || d.valor, pago = Math.max(0, tot - d.valor); if (pago < 0.005) return '';
    return '<div class="dv-prog"><div class="dv-prog-t"><span>' + (pagar ? 'Já pago ' : 'Já recebido ') + '<b>' + brl(pago) + '</b></span><span>de ' + brl(tot) + '</span></div><div class="cp-prog"><div style="width:' + Math.min(100, pago / tot * 100) + '%"></div></div></div>';
}
function historicoDaDivida(d, pagar) { // últimos pagamentos desta dívida
    const l = dados.movDividas.filter(m => m.dividaId === d.id).sort((a, b) => b.data.localeCompare(a.data) || b.id - a.id); if (!l.length) return '';
    return '<div class="dv-sub">' + (pagar ? 'Pagamentos feitos' : 'Recebimentos') + '</div>' + l.slice(0, 4).map(m => '<div class="dv-linha"><span>' + dataBR(m.data).slice(0, 5) + ' • ' + _rotMovDiv(m).replace(/^(Pagamento|Recebimento)( de | • )?/, '') + (m.modo === 'parcial' ? ' (parcial)' : '') + '</span><b>' + brl(m.valor) + '</b></div>').join('') + (l.length > 4 ? '<div class="dv-sub">+ ' + (l.length - 4) + ' no extrato das Dívidas</div>' : '');
}
let fixaFiltro = 'todas';
function filtrarFixas(f) { fixaFiltro = f; document.querySelectorAll('#filtros-fixas button').forEach(b => b.classList.toggle('active', b.dataset.f === f)); renderDividas(); }
function renderFixasDividas(item, ehFixa) { // área "Fixas": todas as contas fixas, com o status do mês
    const el = document.getElementById('lista-fixas-dividas'); if (!el) return; const ym = mesAtual;
    const todas = dados.dividas.filter(ehFixa), info = d => { const oc = ocorrenciasRec(d, ym); return { d, oc, pagas: oc.length > 0 && oc.every(o => o.pago) }; }, L = todas.map(info);
    const soma = t => L.filter(x => x.d.tipo === t).reduce((a, x) => a + x.oc.reduce((s, o) => s + o.restante, 0), 0);
    document.getElementById('fx-pagar').innerText = brl(soma('eu-devo')); document.getElementById('fx-receber').innerText = brl(soma('me-devem'));
    document.getElementById('fx-periodo').innerText = MESES_L[+ym.slice(5) - 1] + ' de ' + ym.slice(0, 4); document.getElementById('fx-resumo').innerText = L.filter(x => x.pagas).length + ' de ' + L.length + ' concluídas';
    { const pr = document.getElementById('fx-prog'); if (pr) pr.style.width = (L.length ? L.filter(x => x.pagas).length / L.length * 100 : 0) + '%'; }
    let l = L.filter(x => fixaFiltro === 'todas' || (fixaFiltro === 'pagar' && x.d.tipo === 'eu-devo') || (fixaFiltro === 'receber' && x.d.tipo === 'me-devem') || (fixaFiltro === 'pend' && !x.pagas) || (fixaFiltro === 'ok' && x.pagas));
    l.sort((a, b) => (a.pagas - b.pagas) || ((a.d.nome || '').localeCompare(b.d.nome || '')));
    el.innerHTML = l.length ? l.map(x => item(x.d)).join('') : '<div class="text-center text-muted py-4 small"><i class="fas fa-rotate fs-3 d-block mb-2 opacity-50"></i>' + (todas.length ? 'Nenhuma conta fixa neste filtro.' : 'Nenhuma conta fixa cadastrada.<br>Ao criar uma dívida, escolha o tipo <b>Mensal fixa</b>.') + '</div>';
}
function toggleSistema() { // grupo "Sistema" do menu: só abre ao tocar
    const m = document.getElementById('menu-sistema'), b = document.getElementById('btn-sistema'), abrir = m.classList.contains('d-none');
    m.classList.toggle('d-none', !abrir); b.classList.toggle('aberto', abrir); b.setAttribute('aria-expanded', abrir);
    if (abrir) setTimeout(() => m.scrollIntoView({ behavior: 'smooth', block: 'nearest' }), 60);
}
document.addEventListener('hidden.bs.offcanvas', () => { const m = document.getElementById('menu-sistema'); if (m) { m.classList.add('d-none'); document.getElementById('btn-sistema').classList.remove('aberto'); } });
function toggleDivida(ev, id) {
    if (ev.target.closest('.dropdown, button, a, summary, details')) return;
    const el = ev.currentTarget; el.classList.toggle('aberto');
    if (el.classList.contains('aberto')) _dividasAbertas.add(id); else _dividasAbertas.delete(id);
}
function valorAbertoDivida(d) { return ehAgenda(d) ? resumoDiaria(d).restante : d.rec ? ocorrenciasRec(d, mesAtual).reduce((s, o) => s + o.restante, 0) : d.valor; }
// ======================= DÍVIDAS: pagamentos, confirmação e extrato próprio =======================
let _movsRecentes = null;
function registrarMovDivida(d, o) { // histórico de pagamentos/recebimentos (não entra no extrato geral)
    const m = { id: Date.now() + Math.floor(Math.random() * 1000), dividaId: d.id, nome: d.nome, tipo: d.tipo, desc: d.desc || '', valor: arred(o.valor), data: o.data || hojeISO(), hora: horaAgora(), modo: o.modo, ref: o.ref || '', parcelas: o.parcelas || 0, forma: o.forma || '', obs: o.obs || '', antes: o.antes || null };
    dados.movDividas.push(m); if (_movsRecentes) _movsRecentes.push(m); return m;
}
function pendentesDivida(d) { // itens que ainda podem ser confirmados: datas (fixa), parcelas (parcelada) ou nenhum (valor único)
    if (d.rec) return ocorrenciasRec(d, mesAtual).filter(o => !o.pago).map(o => ({ ref: o.data, rot: ehAgenda(d) ? SEM_ROT[new Date(o.data + 'T12:00:00').getDay()] + ' ' + o.data.slice(8, 10) : 'Dia ' + o.data.slice(8, 10), data: o.data, falta: o.restante, valor: o.valor, parcial: o.parcial }));
    if (d.parcelas > 1) {
        const r = d.parcelas - (d.pagas || 0), out = []; let pz = d.prazo, rest = d.valor;
        for (let k = 0; k < r; k++) { const base = d.valorParcela || d.valor, vp = k === 0 ? Math.min(Math.max(0, base - (d.parcelaParcial || 0)), rest) : (k === r - 1 ? rest : Math.min(base, rest)); out.push({ ref: String(k + 1), rot: 'Parcela ' + ((d.pagas || 0) + k + 1) + '/' + d.parcelas, data: pz || '', falta: vp, valor: vp, parcial: k===0?(d.parcelaParcial||0):0 }); rest = arred(rest - vp); pz = pz ? addMesData(pz) : ''; }
        return out;
    }
    return [];
}
function aplicarPagamentoDivida(d, cfg) { _movsRecentes = []; _aplicarPagDiv(d, cfg); const r = _movsRecentes; _movsRecentes = null; return r; }
function _aplicarPagDiv(d, cfg) { // cfg: {modo:'total'|'parcial', refs:[], qtd, valor, data, forma, obs}
    const data = cfg.data || hojeISO(), base = { data, forma: cfg.forma || '', obs: cfg.obs || '' };
    if (d.rec) {
        d.rec.pagos = d.rec.pagos || {}; d.rec.parc = d.rec.parc || {};
        if (cfg.modo === 'total') {
            cfg.refs.forEach(ref => {
                const oc = ocorrenciasRec(d, ref.slice(0, 7)).find(x => x.data === ref); if (!oc || oc.pago) return;
                d.rec.pagos[ref] = { feitoEm: data, valor: d.valor }; delete d.rec.parc[ref];
                registrarMovDivida(d, { ...base, valor: oc.restante, modo: 'dia', ref, antes: { parc: oc.parcial } });
            });
        } else {
            const ref = cfg.refs[0], oc = ocorrenciasRec(d, ref.slice(0, 7)).find(x => x.data === ref); if (!oc || oc.pago) return;
            const v = Math.min(cfg.valor, oc.restante);
            if (v >= oc.restante - 0.005) { d.rec.pagos[ref] = { feitoEm: data, valor: d.valor }; delete d.rec.parc[ref]; } else d.rec.parc[ref] = arred((d.rec.parc[ref] || 0) + v);
            registrarMovDivida(d, { ...base, valor: v, modo: 'parcial', ref, antes: { parc: oc.parcial } });
        }
        return;
    }
    const parc = d.parcelas > 1, restantes = d.parcelas - (d.pagas || 0), antes = { valor: d.valor, pagas: d.pagas || 0, prazo: d.prazo || '', parcelaParcial:d.parcelaParcial||0, valorParcela:d.valorParcela };
    if (cfg.modo === 'total' && parc && cfg.qtd < restantes) { // só algumas parcelas
        let soma = 0;
        for (let k = 0; k < cfg.qtd; k++) { const vp = Math.min(Math.max(0,(d.valorParcela || d.valor)-(d.parcelaParcial||0)), d.valor); soma += vp; d.pagas = (d.pagas || 0) + 1; d.parcelaParcial=0; d.valor = arred(d.valor - vp); if (d.prazo) d.prazo = addMesData(d.prazo); }
        registrarMovDivida(d, { ...base, valor: soma, modo: 'parcela', parcelas: cfg.qtd, antes });
        return;
    }
    const total = cfg.modo === 'total' || cfg.valor >= d.valor - 0.005, v = total ? d.valor : cfg.valor;
    registrarMovDivida(d, { ...base, valor: v, modo: total ? 'total' : 'parcial', parcelas: total && parc ? restantes : 0, antes });
    if (total) { dados.dividas = dados.dividas.filter(x => x !== d); d.valor = d.valorTotal || v; d.pagas = d.parcelas; d.origem = 'dividas'; d.dataQuitacaoMs = Date.now(); dados.historicoQuitados.push(d); }
    else { d.valor = arred(d.valor - v); if (parc) { d.parcelaParcial=arred((d.parcelaParcial||0)+v); if(d.parcelaParcial >= (d.valorParcela||d.valor)-0.005){d.pagas=(d.pagas||0)+1;d.parcelaParcial=0;if(d.prazo)d.prazo=addMesData(d.prazo);} } }
}
function estornarMovDivida(id) { // desfaz um pagamento/recebimento do extrato das Dívidas
    const m = dados.movDividas.find(x => x.id === Number(id)); if (!m) return;
    if (!confirm('Estornar ' + (m.tipo === 'eu-devo' ? 'o pagamento' : 'o recebimento') + ' de ' + brl(m.valor) + ' (' + m.nome + ')? A dívida volta ao estado anterior.')) return;
    let d = dados.dividas.find(x => x.id === m.dividaId), daHist = false;
    if (!d) { const i = dados.historicoQuitados.findIndex(x => x.id === m.dividaId); if (i > -1) { d = dados.historicoQuitados.splice(i, 1)[0]; delete d.dataQuitacaoMs; delete d.origem; dados.dividas.push(d); daHist = true; } }
    if (d && d.rec && m.ref) {
        d.rec.pagos = d.rec.pagos || {}; d.rec.parc = d.rec.parc || {};
        if (m.modo === 'parcial') { const atual = d.rec.pagos[m.ref] ? d.valor : (d.rec.parc[m.ref] || 0); delete d.rec.pagos[m.ref]; const novo = arred(atual - m.valor); if (novo > 0.004) d.rec.parc[m.ref] = novo; else delete d.rec.parc[m.ref]; }
        else { delete d.rec.pagos[m.ref]; if (m.antes && m.antes.parc) d.rec.parc[m.ref] = m.antes.parc; }
    } else if (d) {
        if (daHist && m.antes) { d.valor = m.antes.valor; d.pagas = m.antes.pagas; d.prazo = m.antes.prazo; d.parcelaParcial=m.antes.parcelaParcial||0; if(m.antes.valorParcela)d.valorParcela=m.antes.valorParcela; }
        else { d.valor = arred(d.valor + m.valor); if (m.antes) { d.parcelaParcial=m.antes.parcelaParcial||0; d.pagas=m.antes.pagas||0; d.prazo=m.antes.prazo||''; } }
        if (d.parcelas > 1 && m.antes && m.antes.valorParcela) d.valorParcela=m.antes.valorParcela;
    }
    dados.movDividas = dados.movDividas.filter(x => x.id !== m.id); salvarERender(); avisar('Estornado');
}
function alternarPagamentoRec(id, data) { // toque na data (mantido): marca como paga ou desfaz
    if (!verificarAcesso()) return;
    const d = dados.dividas.find(x => x.id === Number(id)); if (!d || !d.rec) return;
    d.rec.pagos = d.rec.pagos || {}; d.rec.parc = d.rec.parc || {};
    const verbo = d.tipo === 'eu-devo' ? 'pagamento' : 'recebimento';
    if (d.rec.pagos[data]) {
        if (!confirm('Desfazer o ' + verbo + ' do dia ' + dataBR(data) + '?')) return;
        delete d.rec.pagos[data]; delete d.rec.parc[data];
        dados.movDividas = dados.movDividas.filter(m => !(m.dividaId === d.id && m.ref === data));
        salvarERender(); return avisar('Voltou para pendente');
    }
    const oc = ocorrenciasRec(d, data.slice(0, 7)).find(x => x.data === data);
    if (!confirm('Registrar ' + verbo + ' de ' + brl(oc ? oc.restante : d.valor) + ' (' + dataBR(data) + ')?')) return;
    const criados = aplicarPagamentoDivida(d, { modo: 'total', refs: [data] }); salvarERender(); posPagamentoDivida(criados);
}

// ---- janela "Confirmar pagamento" ----
let _cp = null;
function abrirConfirmarPagamento(id) {
    if (!verificarAcesso()) return;
    const d = dados.dividas.find(x => x.id === Number(id)); if (!d) return;
    const pend = pendentesDivida(d), rec = d.tipo === 'me-devem';
    if (d.rec && !pend.length) return avisar('Todas as datas deste mês já estão ' + (rec ? 'recebidas' : 'pagas') + '. Troque o mês no topo para ver outras.');
    _cp = { id: d.id, modo: 'total', sel: new Set(pend.length ? [pend[0].ref] : []), pend };
    const formas = ['', 'Pix', 'Dinheiro', 'Transferência', 'Débito', 'Crédito', 'Boleto', 'Outro'].map(f => '<option value="' + f + '">' + (f || 'Não informar') + '</option>').join('');
    modalDin('modalConfirmarPag',
        '<div class="frm-head"><span class="frm-ic"><i class="fas fa-circle-check"></i></span><div class="frm-ht"><h5>' + (rec ? 'Confirmar recebimento' : 'Confirmar pagamento') + '</h5><small>' + escaparHTML(d.nome) + (d.desc ? ' • ' + escaparHTML(d.desc) : '') + '</small></div><button type="button" class="frm-x" data-bs-dismiss="modal" aria-label="Fechar"><i class="fas fa-xmark"></i></button></div>'
        + '<div class="frm-body"><div id="cp-resumo"></div>'
        + '<div class="frm-seg mt-3" id="cp-seg"><button type="button" data-v="total" onclick="cpModo(\'total\')">' + (rec ? 'Recebi tudo' : 'Pagamento total') + '</button><button type="button" data-v="parcial" onclick="cpModo(\'parcial\')">' + (rec ? 'Recebi parte' : 'Pagamento parcial') + '</button></div>'
        + '<div id="cp-lista-wrap"><div class="frm-sec" id="cp-tit-lista">Quais datas?</div><div id="cp-lista"></div></div>'
        + '<label class="frm-l" for="cp-valor">Valor</label><div class="frm-money"><span>R$</span><input type="text" id="cp-valor" class="form-control" inputmode="numeric" placeholder="0,00" oninput="mascaraMoeda(event);cpValida()"></div><small class="frm-hint" id="cp-hint"></small>'
        + '<div class="row g-2"><div class="col-6"><label class="frm-l" for="cp-data">Data ' + (rec ? 'do recebimento' : 'do pagamento') + '</label><input type="date" id="cp-data" class="form-control" value="' + hojeISO() + '"></div><div class="col-6"><label class="frm-l" for="cp-forma">Forma</label><select id="cp-forma" class="form-select">' + formas + '</select></div></div>'
        + '<label class="frm-l" for="cp-obs">Observação</label><input id="cp-obs" class="form-control" placeholder="Opcional"></div>'
        + '<div class="frm-foot"><button type="button" class="frm-cancel" data-bs-dismiss="modal">Cancelar</button><button type="button" class="frm-save" id="cp-ok" onclick="cpConfirmar()"><i class="fas fa-check"></i> Confirmar</button></div>', true).show();
    cpRender();
}
function cpDivida() { return dados.dividas.find(x => x.id === _cp.id); }
function cpTotalSel() { return _cp.pend.filter(p => _cp.sel.has(p.ref)).reduce((a, p) => a + p.falta, 0); }
function cpRender() {
    const d = cpDivida(); if (!d || !_cp) return; const rec = d.tipo === 'me-devem', parcelada = d.parcelas > 1 && !d.rec, tot = d.valorTotal || d.valor;
    const aberto = d.rec ? _cp.pend.reduce((a, p) => a + p.falta, 0) : d.valor, jaPago = d.rec ? 0 : Math.max(0, tot - d.valor);
    document.getElementById('cp-resumo').innerHTML = '<div class="cp-resumo"><div><small>' + (d.rec ? 'Em aberto neste mês' : 'Em aberto') + '</small><b class="' + (rec ? 'text-success' : 'text-danger') + '">' + brl(aberto) + '</b></div>'
        + (jaPago > 0.004 ? '<div class="text-end"><small>Já ' + (rec ? 'recebido' : 'pago') + '</small><b>' + brl(jaPago) + '</b></div>' : '') + '</div>'
        + (jaPago > 0.004 ? '<div class="cp-prog"><div style="width:' + Math.min(100, jaPago / tot * 100) + '%"></div></div>' : '');
    document.querySelectorAll('#cp-seg button').forEach(b => b.classList.toggle('on', b.dataset.v === _cp.modo));
    const mostraLista = _cp.pend.length > 0 && !(parcelada && _cp.modo === 'parcial'), multi = _cp.modo === 'total';
    document.getElementById('cp-lista-wrap').classList.toggle('d-none', !mostraLista);
    document.getElementById('cp-tit-lista').innerText = d.rec ? (multi ? 'Quais datas ' + (rec ? 'você recebeu' : 'você pagou') + '?' : 'Em qual data?') : (multi ? 'Quais parcelas?' : '');
    const hoje = hojeISO(), todas = multi && _cp.pend.length > 1;
    document.getElementById('cp-lista').innerHTML = (todas ? '<div class="cp-row cp-todas' + (_cp.sel.size === _cp.pend.length ? ' on' : '') + '" onclick="cpTodos()"><span class="cp-chk"><i class="fas fa-check"></i></span><span class="cp-info"><b>Todas as pendentes</b><small>' + _cp.pend.length + ' itens • ' + brl(_cp.pend.reduce((a, p) => a + p.falta, 0)) + '</small></span></div>' : '')
        + (todas && d.rec && _cp.pend.some(p => p.data <= hoje) && _cp.pend.some(p => p.data > hoje) ? '<div class="cp-row cp-todas" onclick="cpAteHoje()"><span class="cp-chk"><i class="fas fa-calendar-check"></i></span><span class="cp-info"><b>Até hoje</b><small>' + _cp.pend.filter(p => p.data <= hoje).length + ' itens • ' + brl(_cp.pend.filter(p => p.data <= hoje).reduce((a, p) => a + p.falta, 0)) + '</small></span></div>' : '')
        + _cp.pend.map(p => '<div class="cp-row' + (_cp.sel.has(p.ref) ? ' on' : '') + (multi ? '' : ' radio') + '" onclick="cpToggle(\'' + p.ref + '\')"><span class="cp-chk"><i class="fas fa-check"></i></span><span class="cp-info"><b>' + p.rot + '</b><small>' + (p.data ? 'vence ' + dataBR(p.data).slice(0, 5) + (p.data < hoje ? ' • <i class="text-danger-i">atrasada</i>' : '') : '') + (p.parcial > 0 ? ' • já ' + (rec ? 'recebido ' : 'pago ') + brl(p.parcial) : '') + '</small></span><b class="cp-val">' + brl(p.falta) + '</b>' + (ehDiaria(d) ? '<button type="button" class="cp-skip" title="Sem cobrança neste dia" onclick="event.stopPropagation();pularDiaDivida(' + d.id + ',\'' + p.ref + '\')">Pular</button>' : '') + '</div>').join('');
    const inp = document.getElementById('cp-valor');
    if (_cp.modo === 'total') { inp.readOnly = true; inp.value = fmtMoeda(d.rec || parcelada ? cpTotalSel() : d.valor); }
    else { inp.readOnly = false; }
    cpValida();
}
function cpValida() {
    const d = cpDivida(); if (!d || !_cp) return; const ok = document.getElementById('cp-ok'), hint = document.getElementById('cp-hint'), v = lerMoeda('cp-valor');
    let falta = d.valor; if (d.rec) { const p = _cp.pend.find(x => _cp.sel.has(x.ref)); falta = p ? p.falta : 0; }
    let valido;
    if (_cp.modo === 'total') { valido = (d.rec || d.parcelas > 1) ? _cp.sel.size > 0 : true; hint.innerText = valido ? '' : 'Escolha ao menos um item acima.'; }
    else { valido = v > 0.004 && v <= falta + 0.005 && (!d.rec || _cp.sel.size === 1); hint.innerText = d.rec && !_cp.sel.size ? 'Escolha a data.' : 'Falta ' + brl(falta) + (v > falta + 0.005 ? ' • o valor passou do que falta' : (v > 0.004 ? ' • depois: ' + brl(Math.max(0, falta - v)) : '')); }
    ok.disabled = !valido;
}
function cpModo(m) {
    _cp.modo = m; const d = cpDivida();
    if (m === 'parcial') { if (d.rec && _cp.sel.size !== 1) _cp.sel = new Set(_cp.pend.length ? [[..._cp.sel][0] || _cp.pend[0].ref] : []); document.getElementById('cp-valor').value = ''; }
    else if (!_cp.sel.size && _cp.pend.length) _cp.sel = new Set([_cp.pend[0].ref]);
    cpRender();
}
function cpToggle(ref) {
    const d = cpDivida(), idx = _cp.pend.findIndex(p => p.ref === ref), parcelada = d.parcelas > 1 && !d.rec;
    if (_cp.modo === 'parcial') _cp.sel = new Set([ref]);
    else if (parcelada) { const q = (_cp.sel.has(ref) && _cp.sel.size === idx + 1) ? idx : idx + 1; _cp.sel = new Set(_cp.pend.slice(0, q).map(p => p.ref)); } // parcelas pagas em ordem
    else { if (_cp.sel.has(ref)) _cp.sel.delete(ref); else _cp.sel.add(ref); }
    cpRender();
}
function cpAteHoje() { const h = hojeISO(); _cp.sel = new Set(_cp.pend.filter(p => p.data <= h).map(p => p.ref)); cpRender(); }
function pularDiaDivida(id, data) { // dia sem cobrança: não conta e o prazo final avança
    const d = dados.dividas.find(x => x.id === Number(id)); if (!ehDiaria(d)) return;
    if (d.rec.pagos && d.rec.pagos[data]) return avisar('Este dia já está pago.');
    if (!confirm('Sem cobrança em ' + dataBR(data) + '? Esse dia deixa de contar e o prazo final avança.')) return;
    d.rec.pulados = d.rec.pulados || {}; d.rec.pulados[data] = true; if (d.rec.parc) delete d.rec.parc[data];
    d.valorTotal = arred(d.valor * d.rec.qtd); salvarERender(); avisar('Dia sem cobrança');
    if (_cp && _cp.id === d.id) { _cp.pend = pendentesDivida(d); _cp.sel.delete(data); if (!_cp.pend.length) ocultarModal('modalConfirmarPag'); else cpRender(); }
}
function restaurarDiaDivida(id, data) { const d = dados.dividas.find(x => x.id === Number(id)); if (!ehDiaria(d) || !d.rec.pulados) return; delete d.rec.pulados[data]; salvarERender(); avisar('Dia voltou a ser cobrado'); }
function cpTodos() { _cp.sel = _cp.sel.size === _cp.pend.length ? new Set() : new Set(_cp.pend.map(p => p.ref)); cpRender(); }
function cpConfirmar() {
    const d = cpDivida(); if (!d) return; const data = campo('cp-data') || hojeISO(), forma = campo('cp-forma'), obs = campo('cp-obs').trim(), rec = d.tipo === 'me-devem', parcelada = d.parcelas > 1 && !d.rec;
    const criados = _cp.modo === 'total' ? aplicarPagamentoDivida(d, { modo: 'total', refs: [..._cp.sel], qtd: _cp.sel.size, data, forma, obs }) : aplicarPagamentoDivida(d, { modo: 'parcial', refs: [..._cp.sel], valor: lerMoeda('cp-valor'), data, forma, obs });
    salvarERender(); ocultarModal('modalConfirmarPag'); _cp = null; setTimeout(() => posPagamentoDivida(criados), 350);
}

// ---- imagens: cobrança e recibo/comprovante ----
const _FONTE = 'system-ui,-apple-system,"Segoe UI",Roboto,Arial,sans-serif';
function _quebrar(ctx, txt, larg) { const ps = String(txt).split(' '), ls = []; let l = ''; ps.forEach(p => { const t = l ? l + ' ' + p : p; if (ctx.measureText(t).width > larg && l) { ls.push(l); l = p; } else l = t; }); if (l) ls.push(l); return ls; }
function _itensCobranca(d, soVenc) { // o que entra na cobrança
    const h = hojeISO(); let it = [];
    if (ehAgenda(d)) it = resumoDiaria(d).abertas.map(o => ({ rot: (ehSemanal(d) ? 'Semana • ' : '') + SEM_ROT[new Date(o.data + 'T12:00:00').getDay()] + ' ' + dataBR(o.data).slice(0, 5), data: o.data, valor: o.restante }));
    else if (d.rec) { const ym = hojeISO().substring(0, 7); [ymAdd(ym, -2), ymAdd(ym, -1), ym].forEach(m => ocorrenciasRec(d, m).filter(o => !o.pago).forEach(o => it.push({ rot: 'Dia ' + o.data.slice(8, 10) + ' • ' + MESES_C[+o.data.slice(5, 7) - 1], data: o.data, valor: o.restante }))); }
    else if (d.parcelas > 1) it = pendentesDivida(d).map(p => ({ rot: p.rot, data: p.data, valor: p.falta }));
    else it = [{ rot: d.desc || 'Valor em aberto', data: d.prazo || '', valor: d.valor }];
    const todos = it, venc = it.filter(x => !x.data || x.data <= h);
    return { itens: soVenc && venc.length ? venc : todos, restante: soVenc && venc.length ? todos.filter(x => x.data > h) : [], todos };
}
function _novoCanvas(w, h) { const cv = document.createElement('canvas'); cv.width = w; cv.height = h; return [cv, cv.getContext('2d')]; }
function _cabecalhoImg(x, W, h, rotulo, nome, sub) {
    const g = x.createLinearGradient(0, 0, W, h); g.addColorStop(0, '#6b0a76'); g.addColorStop(1, '#3d0044'); x.fillStyle = g; x.fillRect(0, 0, W, h);
    x.fillStyle = '#FFD400'; x.fillRect(0, h - 8, W, 8);
    x.fillStyle = '#fff'; x.textAlign = 'left'; x.font = '700 30px ' + _FONTE; x.globalAlpha = .85; x.fillText(rotulo, 60, 86); x.globalAlpha = 1;
    x.font = '800 66px ' + _FONTE; x.fillText(_ajustaTexto(x, nome, W - 120), 60, 170);
    if (sub) { x.font = '500 34px ' + _FONTE; x.globalAlpha = .9; x.fillText(_ajustaTexto(x, sub, W - 120), 60, 226); x.globalAlpha = 1; }
}
function _rodapeImg(x, W, H) { x.textAlign = 'center'; x.fillStyle = '#8b90a0'; x.font = '500 26px ' + _FONTE; x.fillText('Gerado em ' + dataBR(hojeISO()) + ' • Finanças Pro', W / 2, H - 30); }
function _saldoAbertoDivida(d) { return ehAgenda(d) ? resumoDiaria(d).restante : d.rec ? ocorrenciasRec(d, mesAtual).reduce((s, o) => s + o.restante, 0) : d.valor; }
function desenharCobranca(d, o) {
    const W = 1080, pad = 60, rowH = 88, receber = d.tipo === 'me-devem', c = _itensCobranca(d, o.soVenc), MAX = 9, itens = c.itens.slice(0, MAX), extra = c.itens.slice(MAX);
    const total = c.itens.reduce((a, x) => a + x.valor, 0), pix = (o.pix || '').trim(), [cv0, x0] = _novoCanvas(W, 10); x0.font = '600 34px ' + _FONTE;
    const pixLinhas = pix ? _quebrar(x0, pix, W - pad * 2 - 80) : [], linhasN = itens.length + (extra.length ? 1 : 0) + (c.restante.length ? 1 : 0);
    const H = 310 + 40 + linhasN * rowH + 230 + (pix ? 110 + pixLinhas.length * 44 : 0) + 90, [cv, x] = _novoCanvas(W, H);
    x.fillStyle = '#f6f2f8'; x.fillRect(0, 0, W, H);
    _cabecalhoImg(x, W, 270, receber ? 'COBRANÇA' : 'RESUMO DA DÍVIDA', d.nome, [d.desc, ehSemanal(d) ? 'Cobrança semanal • toda ' + SEM_ROT[d.rec.diaSemana] : ehDiaria(d) ? 'Cobrança diária • ' + rotSemana(d.rec.semana) : ''].filter(Boolean).join(' • '));
    let y = 310; x.textAlign = 'left'; x.fillStyle = '#6b6f80'; x.font = '800 26px ' + _FONTE; x.fillText(c.itens.length + (c.itens.length > 1 ? ' ITENS EM ABERTO' : ' ITEM EM ABERTO'), pad, y + 8); y += 30;
    const hoje = hojeISO(), linha = (rot, sub, val, cor, atrasada) => {
        x.fillStyle = '#fff'; _rrect(x, pad / 2, y, W - pad, rowH - 12, 20); x.fill();
        x.fillStyle = cor; x.beginPath(); x.arc(pad + 14, y + (rowH - 12) / 2, 9, 0, 7); x.fill();
        x.textAlign = 'left'; x.fillStyle = '#1f2433'; x.font = '700 33px ' + _FONTE; x.fillText(_ajustaTexto(x, rot, 560), pad + 42, y + 36);
        if (sub) { x.font = '500 24px ' + _FONTE; x.fillStyle = atrasada ? '#D62839' : '#8b90a0'; x.fillText(sub, pad + 42, y + 64); }
        x.textAlign = 'right'; x.font = '800 34px ' + _FONTE; x.fillStyle = '#1f2433'; x.fillText(brl(val), W - pad - 8, y + 48); y += rowH;
    };
    itens.forEach(it => { const atr = it.data && it.data < hoje; linha(it.rot, it.data ? (atr ? 'atrasado desde ' : 'vence ') + dataBR(it.data).slice(0, 5) : '', it.valor, atr ? '#D62839' : '#c9c2cd', atr); });
    if (extra.length) linha('+ ' + extra.length + ' itens em aberto', '', extra.reduce((a, x2) => a + x2.valor, 0), '#c9c2cd');
    if (c.restante.length) linha(c.restante.length + ' a vencer (não incluídos)', 'próximos vencimentos', c.restante.reduce((a, x2) => a + x2.valor, 0), '#e5e0e8');
    y += 24; x.fillStyle = '#3d0044'; _rrect(x, pad / 2, y, W - pad, 170, 30); x.fill();
    x.textAlign = 'left'; x.fillStyle = '#fff'; x.globalAlpha = .8; x.font = '600 30px ' + _FONTE; x.fillText(receber ? 'TOTAL A RECEBER' : 'TOTAL A PAGAR', pad + 14, y + 62); x.globalAlpha = 1;
    x.font = '800 78px ' + _FONTE; x.fillStyle = '#FFD400'; x.fillText(brl(total), pad + 14, y + 142); y += 170;
    if (pix) { y += 24; x.fillStyle = '#fff'; _rrect(x, pad / 2, y, W - pad, 86 + pixLinhas.length * 44, 24); x.fill(); x.fillStyle = '#6b6f80'; x.font = '800 24px ' + _FONTE; x.textAlign = 'left'; x.fillText('PAGUE VIA PIX', pad + 14, y + 40); x.fillStyle = '#1f2433'; x.font = '700 34px ' + _FONTE; pixLinhas.forEach((l, i) => x.fillText(l, pad + 14, y + 86 + i * 44 - 8)); y += 86 + pixLinhas.length * 44; }
    _rodapeImg(x, W, H); return cv;
}
function desenharRecibo(movs) {
    const m0 = movs[0], rec = m0.tipo === 'me-devem', W = 1080, pad = 60, total = movs.reduce((a, m) => a + m.valor, 0), d = dados.dividas.find(x => x.id === m0.dividaId), quit = !d && dados.historicoQuitados.some(x => x.id === m0.dividaId);
    const saldo = d ? _saldoAbertoDivida(d) : null, MAX = 8, lista = movs.slice(0, MAX), forma = movs.map(m => m.forma).find(Boolean), obs = movs.map(m => m.obs).find(Boolean);
    const info = [['Data', dataBR(m0.data)], m0.doc ? ['Documento', m0.doc] : null, m0.whats ? ['Contato', m0.whats] : null, m0.estabelecimento ? ['Estabelecimento', m0.estabelecimento] : null, m0.valorDivida ? ['Valor da dívida', brl(m0.valorDivida)] : null, m0.saldoAtual !== undefined ? ['Saldo atual', brl(m0.saldoAtual)] : null, forma ? ['Forma', forma] : null, m0.desc ? ['Referente a', m0.desc] : null, obs ? ['Observação', obs] : null].filter(Boolean);
    const H = 300 + 330 + lista.length * 78 + (movs.length > MAX ? 64 : 0) + info.length * 74 + 200 + 90, [cv, x] = _novoCanvas(W, H);
    x.fillStyle = '#f6f2f8'; x.fillRect(0, 0, W, H);
    _cabecalhoImg(x, W, 250, rec ? 'RECIBO DE RECEBIMENTO' : 'COMPROVANTE DE PAGAMENTO', m0.nome, '');
    let y = 250; x.fillStyle = '#10b981'; x.beginPath(); x.arc(W / 2, y + 30, 70, 0, 7); x.fill(); x.strokeStyle = '#fff'; x.lineWidth = 14; x.lineCap = 'round'; x.lineJoin = 'round'; x.beginPath(); x.moveTo(W / 2 - 30, y + 32); x.lineTo(W / 2 - 8, y + 56); x.lineTo(W / 2 + 34, y + 8); x.stroke();
    y += 150; x.textAlign = 'center'; x.fillStyle = '#10b981'; x.font = '800 34px ' + _FONTE; x.fillText(rec ? 'Recebimento confirmado' : 'Pagamento confirmado', W / 2, y); y += 84;
    x.fillStyle = '#1f2433'; x.font = '800 88px ' + _FONTE; x.fillText(brl(total), W / 2, y); y += 52;
    const linha = (rot, val, forte) => { x.fillStyle = '#fff'; _rrect(x, pad / 2, y, W - pad, 66, 18); x.fill(); x.textAlign = 'left'; x.fillStyle = '#6b6f80'; x.font = (forte ? '700' : '600') + ' 28px ' + _FONTE; x.fillText(_ajustaTexto(x, rot, 600), pad + 10, y + 43); x.textAlign = 'right'; x.fillStyle = '#1f2433'; x.font = '800 30px ' + _FONTE; x.fillText(val, W - pad - 8, y + 43); y += 78; };
    lista.forEach(m => linha(_rotMovDiv(m), brl(m.valor), true)); if (movs.length > MAX) linha('+ ' + (movs.length - MAX) + ' itens', brl(movs.slice(MAX).reduce((a, m) => a + m.valor, 0)), true);
    y += 6; info.forEach(([r, v]) => { x.fillStyle = '#fff'; _rrect(x, pad / 2, y, W - pad, 62, 18); x.fill(); x.textAlign = 'left'; x.fillStyle = '#8b90a0'; x.font = '600 25px ' + _FONTE; x.fillText(r, pad + 10, y + 40); x.textAlign = 'right'; x.fillStyle = '#1f2433'; x.font = '700 27px ' + _FONTE; x.fillText(_ajustaTexto(x, v, 640), W - pad - 8, y + 40); y += 74; });
    y += 14; const quitado = quit || (saldo !== null && saldo < 0.005);
    if (quitado || saldo !== null) { x.fillStyle = quitado ? '#10b981' : '#3d0044'; _rrect(x, pad / 2, y, W - pad, 120, 26); x.fill(); x.textAlign = 'center'; x.fillStyle = '#fff'; x.font = '800 40px ' + _FONTE; x.fillText(quitado ? '✓ Dívida quitada' : 'Ainda em aberto: ' + brl(saldo), W / 2, y + 74); }
    _rodapeImg(x, W, H); return cv;
}
function _nomeArq(t) { return _norm(t).replace(/\W+/g, '_').slice(0, 30); }
function _blobDe(cv) { return new Promise(r => cv.toBlob(r, 'image/png')); }
async function compartilharReciboMovs(ids) {
    const movs = ids.map(i => dados.movDividas.find(m => m.id === Number(i))).filter(Boolean); if (!movs.length) return avisar('Registro não encontrado.');
    const b = await _blobDe(desenharRecibo(movs)); compartilharOuBaixar(b, (movs[0].tipo === 'me-devem' ? 'recibo_' : 'comprovante_') + _nomeArq(movs[0].nome) + '_' + movs[0].data + '.png', (movs[0].tipo === 'me-devem' ? 'Recibo - ' : 'Comprovante - ') + movs[0].nome);
}
function compartilharReciboMov(id) { compartilharReciboMovs([id]); }
function posPagamentoDivida(movs) { // depois de confirmar: oferece enviar o comprovante
    if (!movs || !movs.length) return; const m0 = movs[0], rec = m0.tipo === 'me-devem', total = movs.reduce((a, m) => a + m.valor, 0);
    _posPagIds = movs.map(m => m.id);
    modalDin('modalPosPag', '<div class="frm-head"><span class="frm-ic" style="background:linear-gradient(145deg,#10b981,#0a7a56)"><i class="fas fa-check"></i></span><div class="frm-ht"><h5>' + (rec ? 'Recebimento registrado' : 'Pagamento registrado') + '</h5><small>' + escaparHTML(m0.nome) + '</small></div><button type="button" class="frm-x" data-bs-dismiss="modal" aria-label="Fechar"><i class="fas fa-xmark"></i></button></div>'
        + '<div class="frm-body text-center"><div class="pos-valor">' + brl(total) + '</div><div class="text-muted small mb-1">' + (movs.length > 1 ? movs.length + ' itens confirmados' : _rotMovDiv(m0)) + '</div><div class="frm-info">' + (rec ? 'Quer mandar o <b>recibo em imagem</b> para a pessoa confirmar que o pagamento foi feito?' : 'Quer guardar ou enviar o <b>comprovante em imagem</b>?') + '</div></div>'
        + '<div class="frm-foot"><button type="button" class="frm-cancel" data-bs-dismiss="modal">Agora não</button><button type="button" class="frm-save" onclick="compartilharReciboMovs(_posPagIds);ocultarModal(\'modalPosPag\')"><i class="fas fa-share-nodes"></i> ' + (rec ? 'Enviar recibo' : 'Compartilhar') + '</button></div>', true).show();
}
let _posPagIds = [], _cc = null;
function abrirCompartilharCobranca(id) {
    const d = dados.dividas.find(x => x.id === Number(id)); if (!d) return; const receber = d.tipo === 'me-devem';
    _cc = { id: d.id, soVenc: ehAgenda(d) || !!d.rec };
    modalDin('modalCobrancaImg', '<div class="frm-head"><span class="frm-ic"><i class="fas fa-image"></i></span><div class="frm-ht"><h5>' + (receber ? 'Compartilhar cobrança' : 'Compartilhar resumo') + '</h5><small>' + escaparHTML(d.nome) + '</small></div><button type="button" class="frm-x" data-bs-dismiss="modal" aria-label="Fechar"><i class="fas fa-xmark"></i></button></div>'
        + '<div class="frm-body"><label class="frm-l" style="margin-top:4px">O que incluir na imagem</label><div class="frm-seg" id="cc-seg"><button type="button" data-v="venc" onclick="ccModo(true)">Só o que já venceu</button><button type="button" data-v="tudo" onclick="ccModo(false)">Tudo em aberto</button></div>'
        + '<div class="frm-info" id="cc-resumo"></div>'
        + (receber ? '<label class="frm-l" for="cc-pix">Chave Pix (opcional)</label><input id="cc-pix" class="form-control" placeholder="CPF, e-mail, telefone ou chave aleatória" value="' + escaparHTML(dados.config.pixChave || '') + '"><small class="frm-hint">Fica salva e aparece na imagem para a pessoa pagar.</small>' : '') + '</div>'
        + '<div class="frm-foot">' + (receber ? '<button type="button" class="frm-cancel" onclick="ocultarModal(\'modalCobrancaImg\');cobrarDividaWA(' + d.id + ')"><i class="fab fa-whatsapp"></i> Texto</button>' : '') + '<button type="button" class="frm-save" onclick="gerarCobrancaImagem()"><i class="fas fa-share-nodes"></i> Gerar imagem</button></div>', true).show();
    ccModo(_cc.soVenc);
}
function ccModo(v) {
    _cc.soVenc = v; const d = dados.dividas.find(x => x.id === _cc.id), c = _itensCobranca(d, v), tot = c.itens.reduce((a, x) => a + x.valor, 0);
    document.querySelectorAll('#cc-seg button').forEach(b => b.classList.toggle('on', (b.dataset.v === 'venc') === v));
    document.getElementById('cc-resumo').innerHTML = '<b>' + c.itens.length + ' ' + (c.itens.length === 1 ? 'item' : 'itens') + '</b> • total <b>' + brl(tot) + '</b>' + (c.restante.length ? '<br><span class="text-muted">+ ' + c.restante.length + ' a vencer (' + brl(c.restante.reduce((a, x) => a + x.valor, 0)) + ') ficam de fora</span>' : '');
}
async function gerarCobrancaImagem() {
    const d = dados.dividas.find(x => x.id === _cc.id); if (!d) return; const pixEl = document.getElementById('cc-pix'), pix = pixEl ? pixEl.value.trim() : '';
    if (pixEl) { dados.config.pixChave = pix; persistir(); }
    const b = await _blobDe(desenharCobranca(d, { soVenc: _cc.soVenc, pix })); ocultarModal('modalCobrancaImg');
    compartilharOuBaixar(b, 'cobranca_' + _nomeArq(d.nome) + '_' + hojeISO() + '.png', (d.tipo === 'me-devem' ? 'Cobrança - ' : 'Resumo - ') + d.nome);
}

// ---- extrato próprio das Dívidas ----
let modoDividas = 'contas', extDivFiltro = 'todos';
function selecionarComprovanteDivida(id) { ocultarModal('modalCentralComprovantes'); setTimeout(() => abrirComprovanteDivida(id), 250); }
function abrirCentralComprovantesDividas() { // comprovante completo (com histórico) de uma dívida já cadastrada
    const lista=[...dados.dividas,...dados.historicoQuitados].sort((a,b)=>(a.nome||'').localeCompare(b.nome||''));
    const html='<div class="frm-head"><span class="frm-ic"><i class="fas fa-file-invoice"></i></span><div class="frm-ht"><h5>Gerar comprovante</h5><small>Escolha uma dívida para personalizar o documento</small></div><button type="button" class="frm-x" data-bs-dismiss="modal"><i class="fas fa-xmark"></i></button></div>'
      +'<div class="frm-body">'+(lista.length?lista.map(d=>'<button type="button" class="w-100 text-start p-3 mb-2 border rounded-3 bg-transparent" onclick="selecionarComprovanteDivida('+d.id+')"><b>'+escaparHTML(d.nome)+'</b><small class="d-block text-muted">'+(d.tipo==='me-devem'?'A receber':'A pagar')+' • '+brl(dados.historicoQuitados.some(x=>x.id===d.id)?0:_saldoAbertoDivida(d))+' em aberto</small></button>').join(''):'<p class="text-muted text-center py-3">Nenhuma dívida cadastrada para gerar comprovante.</p>')+'</div>';
    modalDin('modalCentralComprovantes',html,true).show();
}
// ---------- Recibo livre: não depende de dívida cadastrada ----------
function valorPorExtenso(v) {
    const U = ['zero', 'um', 'dois', 'três', 'quatro', 'cinco', 'seis', 'sete', 'oito', 'nove', 'dez', 'onze', 'doze', 'treze', 'quatorze', 'quinze', 'dezesseis', 'dezessete', 'dezoito', 'dezenove'];
    const D = ['', '', 'vinte', 'trinta', 'quarenta', 'cinquenta', 'sessenta', 'setenta', 'oitenta', 'noventa'], Cn = ['', 'cento', 'duzentos', 'trezentos', 'quatrocentos', 'quinhentos', 'seiscentos', 'setecentos', 'oitocentos', 'novecentos'];
    const ate999 = x => { if (x === 100) return 'cem'; const c = Math.floor(x / 100), r = x % 100, p = []; if (c) p.push(Cn[c]); if (r) { if (r < 20) p.push(U[r]); else p.push(D[Math.floor(r / 10)] + (r % 10 ? ' e ' + U[r % 10] : '')); } return p.join(' e '); };
    const inteiro = n => {
        if (n === 0) return 'zero'; const partes = []; let resto = n, ultimo = 0;
        [[1e9, 'bilhão', 'bilhões'], [1e6, 'milhão', 'milhões'], [1e3, 'mil', 'mil']].forEach(([m, s, pl]) => { const q = Math.floor(resto / m); if (q) { resto %= m; ultimo = q; partes.push(m === 1e3 ? (q === 1 ? 'mil' : ate999(q) + ' mil') : ate999(q) + ' ' + (q === 1 ? s : pl)); } });
        if (resto) { ultimo = resto; partes.push(ate999(resto)); }
        if (partes.length === 1) return partes[0];
        const fim = partes.pop(); return partes.join(' ') + ((ultimo < 100 || ultimo % 100 === 0) ? ' e ' : ' ') + fim;
    };
    const cents = Math.round(Math.abs(Number(v) || 0) * 100), reais = Math.floor(cents / 100), cent = cents % 100, out = [];
    if (reais > 0) out.push(inteiro(reais) + (reais >= 1e6 && reais % 1e6 === 0 ? ' de' : '') + (reais === 1 ? ' real' : ' reais'));
    if (cent > 0) out.push(inteiro(cent) + (cent === 1 ? ' centavo' : ' centavos'));
    const t = out.length ? out.join(' e ') : 'zero reais'; return t.charAt(0).toUpperCase() + t.slice(1);
}
function dataExtensa(iso) { return +iso.slice(8) + ' de ' + MESES_L[+iso.slice(5, 7) - 1].toLowerCase() + ' de ' + iso.slice(0, 4); }
const _TIT_RECIBO = { recebi: 'Recibo de pagamento', paguei: 'Comprovante de pagamento' };
function reciboTipoMudou() { const t = campo('rl-tipo'), at = campo('rl-titulo'); if (!at || at === _TIT_RECIBO.recebi || at === _TIT_RECIBO.paguei) setCampo('rl-titulo', _TIT_RECIBO[t]); }
function abrirReciboLivre(pre) {
    const pad = dados.config.reciboPadrao || {}, seq = String((dados.config.reciboSeq || 0) + 1).padStart(4, '0');
    const pessoas = [...dados.dividas, ...dados.historicoQuitados].sort((a, b) => (a.nome || '').localeCompare(b.nome || ''));
    const op = pessoas.map(d => '<option value="d:' + d.id + '">' + escaparHTML(d.nome) + ' — ' + (d.tipo === 'me-devem' ? 'a receber' : 'a pagar') + (dados.historicoQuitados.some(x => x.id === d.id) ? ' (quitada)' : '') + '</option>').join('');
    const opc = clientes().slice().sort((a, b) => (a.nome || '').localeCompare(b.nome || '')).map(c => '<option value="c:' + c.id + '">' + escaparHTML(c.nome) + '</option>').join('');
    const inp = (id, lab, ph, extra) => '<label class="frm-l" for="' + id + '">' + lab + '</label><input id="' + id + '" class="form-control" maxlength="120" placeholder="' + (ph || '') + '" ' + (extra || '') + '>';
    modalDin('modalReciboLivre', '<div class="frm-head"><span class="frm-ic"><i class="fas fa-file-invoice"></i></span><div class="frm-ht"><h5>Gerar recibo</h5><small>Preencha do seu jeito ou puxe os dados de alguém</small></div><button type="button" class="frm-x" data-bs-dismiss="modal" aria-label="Fechar"><i class="fas fa-xmark"></i></button></div>'
        + '<div class="frm-body">'
        + '<label class="frm-l" for="rl-sel">Preencher com uma pessoa (opcional)</label><select id="rl-sel" class="form-select" onchange="reciboPreencher(this.value)"><option value="">— Preencher manualmente —</option>' + (op ? '<optgroup label="Dívidas">' + op + '</optgroup>' : '') + (opc ? '<optgroup label="Clientes">' + opc + '</optgroup>' : '') + '</select>'
        + '<small class="text-muted d-block mt-1">Os campos são preenchidos automaticamente e você pode alterar qualquer um.</small>'
        + '<label class="frm-l" for="rl-tipo">Tipo de documento</label><select id="rl-tipo" class="form-select" onchange="reciboTipoMudou()"><option value="recebi">Recibo — eu recebi</option><option value="paguei">Comprovante — eu paguei</option></select>'
        + inp('rl-titulo', 'Título do documento', '', 'value="' + _TIT_RECIBO.recebi + '"')
        + inp('rl-nome', 'Nome da pessoa (quem pagou / quem recebeu)', 'Ex.: Maria da Silva')
        + '<div class="row g-2"><div class="col-6">' + inp('rl-doc', 'CPF / CNPJ', 'Opcional') + '</div><div class="col-6">' + inp('rl-tel', 'Telefone', 'Opcional') + '</div></div>'
        + inp('rl-end', 'Endereço', 'Opcional')
        + '<label class="frm-l" for="rl-valor">Valor</label><div class="frm-money"><span>R$</span><input type="text" id="rl-valor" class="form-control" inputmode="numeric" placeholder="0,00" autocomplete="off" oninput="mascaraMoeda(event)"></div>'
        + '<label class="d-flex align-items-center gap-2 mt-1" style="min-height:44px"><input type="checkbox" id="rl-extenso" class="form-check-input m-0" checked> <span>Mostrar o valor por extenso</span></label>'
        + inp('rl-ref', 'Referente a', 'Ex.: parcela 3 do empréstimo, aluguel de dezembro…')
        + '<div class="row g-2"><div class="col-6">' + inp('rl-forma', 'Forma de pagamento', 'Pix, dinheiro…', 'list="rl-formas"') + '<datalist id="rl-formas"><option value="Pix"><option value="Dinheiro"><option value="Transferência"><option value="Cartão de débito"><option value="Cartão de crédito"><option value="Boleto"></datalist></div>'
        + '<div class="col-6"><label class="frm-l" for="rl-data">Data</label><input id="rl-data" type="date" class="form-control" value="' + hojeISO() + '"></div></div>'
        + '<div class="row g-2"><div class="col-6">' + inp('rl-cidade', 'Cidade / local', 'Opcional', 'value="' + escaparHTML(pad.cidade || '') + '"') + '</div><div class="col-6">' + inp('rl-num', 'Nº do recibo', '', 'value="' + seq + '" data-auto="' + seq + '"') + '</div></div>'
        + '<label class="frm-l" for="rl-obs">Observações</label><textarea id="rl-obs" class="form-control" rows="2" maxlength="240" placeholder="Ex.: Pagamento recebido integralmente."></textarea>'
        + '<div class="frm-info mt-3"><b>Quem emite</b>' + inp('rl-estab', 'Seu nome ou empresa', 'Aparece no cabeçalho e na assinatura', 'value="' + escaparHTML(pad.estab !== undefined ? pad.estab : (dados.config.nomeEstabelecimento || dados.config.nomeEmpresa || '')) + '"') + inp('rl-estab-doc', 'Seu CPF / CNPJ', 'Opcional', 'value="' + escaparHTML(pad.estabDoc || '') + '"')
        + '<label class="d-flex align-items-center gap-2 mt-2" style="min-height:44px"><input type="checkbox" id="rl-assin" class="form-check-input m-0" checked> <span>Incluir linha de assinatura</span></label></div>'
        + '<div class="row g-2 mt-1"><div class="col-4"><label class="frm-l" for="rl-cor">Cor</label><input id="rl-cor" type="color" class="form-control form-control-color w-100" value="' + (pad.cor || '#57005f') + '"></div><div class="col-8">' + inp('rl-rodape', 'Texto do rodapé', '', 'value="' + escaparHTML(pad.rodape || 'Documento gerado em ' + dataBR(hojeISO())) + '"') + '</div></div>'
        + '<button type="button" class="btn btn-link px-0 mt-2" onclick="ocultarModal(\'modalReciboLivre\');setTimeout(abrirCentralComprovantesDividas,250)"><i class="fas fa-clock-rotate-left"></i> Comprovante completo de uma dívida (com histórico)</button></div>'
        + '<div class="frm-foot"><button type="button" class="frm-cancel" onclick="baixarReciboLivre(\'pdf\')"><i class="fas fa-file-pdf"></i> PDF</button><button type="button" class="frm-save" onclick="baixarReciboLivre(\'png\')"><i class="fas fa-image"></i> Imagem</button></div>', true).show();
    if (pre) { setCampo('rl-sel', pre); reciboPreencher(pre); }
}
function reciboPreencher(v) {
    if (!v) return; const [k, id] = v.split(':'); let nome = '', doc = '', tel = '', end = '', valor = 0, ref = '', forma = '', tipo = 'recebi';
    if (k === 'd') {
        const d = [...dados.dividas, ...dados.historicoQuitados].find(x => x.id === Number(id)); if (!d) return; const cli = d.clienteId ? clientes().find(x => x.id === d.clienteId) : null;
        nome = d.nome; doc = d.doc || (cli && cli.doc) || ''; tel = d.whats || (cli && cli.tel) || ''; end = (cli && cli.endereco) || ''; ref = d.desc || ''; forma = d.forma || ''; tipo = d.tipo === 'me-devem' ? 'recebi' : 'paguei';
        const ult = dados.movDividas.filter(m => m.dividaId === d.id).sort((a, b) => a.data.localeCompare(b.data)).pop(), quit = dados.historicoQuitados.some(x => x.id === d.id);
        valor = ult ? ult.valor : (quit ? Number(d.valorTotal || d.valor) : (_saldoAbertoDivida(d) || d.valor));
    } else {
        const c = clientes().find(x => x.id === Number(id)); if (!c) return; nome = c.nome; doc = c.doc || ''; tel = c.tel || ''; end = c.endereco || '';
    }
    setCampo('rl-tipo', tipo); reciboTipoMudou(); setCampo('rl-nome', nome); setCampo('rl-doc', doc); setCampo('rl-tel', tel); setCampo('rl-end', end); setCampo('rl-ref', ref); setCampo('rl-forma', forma); setCampo('rl-valor', valor > 0 ? fmtMoeda(valor) : '');
}
function _lerReciboLivre() {
    const g = id => (campo(id) || '').trim(), c = id => { const e = document.getElementById(id); return !!(e && e.checked); };
    return { tipo: campo('rl-tipo') === 'paguei' ? 'paguei' : 'recebi', titulo: g('rl-titulo') || _TIT_RECIBO.recebi, nome: g('rl-nome'), doc: g('rl-doc'), tel: g('rl-tel'), end: g('rl-end'), valor: lerMoeda('rl-valor'), extenso: c('rl-extenso'), ref: g('rl-ref'), forma: g('rl-forma'),
        data: campo('rl-data') || hojeISO(), cidade: g('rl-cidade'), num: g('rl-num'), obs: g('rl-obs'), estab: g('rl-estab'), estabDoc: g('rl-estab-doc'), assin: c('rl-assin'), cor: campo('rl-cor') || '#57005f', rodape: g('rl-rodape') };
}
function desenharReciboLivre(o) {
    const W = 1080, pad = 60, cw = W - pad * 2, [, t] = _novoCanvas(10, 10), recebi = o.tipo === 'recebi';
    const texto = (recebi ? 'Recebi de ' : 'Paguei a ') + o.nome + (o.doc ? ', documento ' + o.doc : '') + ', a importância de ' + brl(o.valor) + (o.extenso ? ' (' + valorPorExtenso(o.valor) + ')' : '') + (o.ref ? ', referente a ' + o.ref : '') + '.';
    t.font = '500 32px ' + _FONTE; const lt = _quebrar(t, texto, cw - 60); t.font = '500 26px ' + _FONTE; const lo = o.obs ? _quebrar(t, o.obs, cw - 60).slice(0, 4) : [];
    const rows = [['Valor', brl(o.valor)]]; if (o.forma) rows.push(['Forma de pagamento', o.forma]); rows.push(['Data', dataBR(o.data)]); if (o.tel) rows.push(['Telefone', o.tel]); if (o.end) rows.push(['Endereço', o.end]);
    const H = 330 + 46 + lt.length * 46 + 50 + 30 + rows.length * 76 + (lo.length ? 40 + lo.length * 34 + 40 : 0) + 90 + (o.assin ? 230 : 40) + 70, [cv, x] = _novoCanvas(W, H);
    x.fillStyle = '#f6f2f8'; x.fillRect(0, 0, W, H);
    const g = x.createLinearGradient(0, 0, W, 300); g.addColorStop(0, o.cor); g.addColorStop(1, '#24152b'); x.fillStyle = g; x.fillRect(0, 0, W, 300); x.fillStyle = '#FFD400'; x.fillRect(0, 292, W, 8);
    x.fillStyle = '#fff'; x.textAlign = 'left'; x.font = '700 30px ' + _FONTE; x.fillText(_ajustaTexto(x, o.titulo.toUpperCase(), o.num ? 640 : 960), pad, 80);
    if (o.num) { x.textAlign = 'right'; x.font = '600 28px ' + _FONTE; x.fillText('Nº ' + o.num, W - pad, 80); x.textAlign = 'left'; }
    x.font = '800 92px ' + _FONTE; x.fillText(_ajustaTexto(x, brl(o.valor), cw), pad, 188); x.font = '500 32px ' + _FONTE; x.fillStyle = 'rgba(255,255,255,.92)'; x.fillText(_ajustaTexto(x, o.estab || (recebi ? 'Recibo' : 'Comprovante'), cw), pad, 250);
    let y = 340; const hTxt = 46 + lt.length * 46 + 4; x.fillStyle = '#fff'; _rrect(x, pad / 2, y, W - pad, hTxt, 20); x.fill(); x.fillStyle = '#1f2433'; x.font = '500 32px ' + _FONTE; x.textAlign = 'left'; lt.forEach((l, i) => x.fillText(l, pad + 10, y + 62 + i * 46)); y += hTxt + 30;
    const linha = (k, v) => { x.fillStyle = '#fff'; _rrect(x, pad / 2, y, W - pad, 64, 16); x.fill(); x.textAlign = 'left'; x.fillStyle = '#737080'; x.font = '600 25px ' + _FONTE; x.fillText(_ajustaTexto(x, k, 330), pad + 10, y + 41); x.textAlign = 'right'; x.fillStyle = '#1f2433'; x.font = '800 27px ' + _FONTE; x.fillText(_ajustaTexto(x, String(v), 600), W - pad - 10, y + 41); y += 76; };
    rows.forEach(r => linha(r[0], r[1]));
    if (lo.length) { y += 10; const h = lo.length * 34 + 40; x.fillStyle = '#fff'; _rrect(x, pad / 2, y, W - pad, h, 16); x.fill(); x.textAlign = 'left'; x.fillStyle = '#383044'; x.font = '500 26px ' + _FONTE; lo.forEach((l, i) => x.fillText(l, pad + 10, y + 38 + i * 34)); y += h + 30; }
    x.textAlign = 'center'; x.fillStyle = '#383044'; x.font = '600 28px ' + _FONTE; x.fillText((o.cidade ? o.cidade + ', ' : '') + dataExtensa(o.data), W / 2, y + 60); y += 90;
    if (o.assin) { y += 80; x.strokeStyle = '#383044'; x.lineWidth = 2; x.beginPath(); x.moveTo(W / 2 - 260, y); x.lineTo(W / 2 + 260, y); x.stroke(); x.fillStyle = '#1f2433'; x.font = '700 28px ' + _FONTE; x.fillText(_ajustaTexto(x, o.estab || (recebi ? 'Assinatura de quem recebeu' : 'Assinatura'), 700), W / 2, y + 40); if (o.estabDoc) { x.fillStyle = '#737080'; x.font = '500 24px ' + _FONTE; x.fillText(o.estabDoc, W / 2, y + 74); } }
    x.fillStyle = '#8b90a0'; x.font = '500 22px ' + _FONTE; x.fillText(_ajustaTexto(x, o.rodape || ('Gerado em ' + dataBR(hojeISO())), cw), W / 2, H - 30); return cv;
}
async function baixarReciboLivre(tipo) {
    const o = _lerReciboLivre(); if (!o.nome) return erro('Informe o nome da pessoa.'); if (!(o.valor > 0)) return erro('Informe o valor do recibo.');
    const cv = desenharReciboLivre(o), nome = (o.tipo === 'recebi' ? 'recibo_' : 'comprovante_') + _nomeArq(o.nome) + '_' + o.data;
    const numAuto = (document.getElementById('rl-num') || {}).dataset ? document.getElementById('rl-num').dataset.auto : '';
    if (o.num && o.num === numAuto) dados.config.reciboSeq = (dados.config.reciboSeq || 0) + 1; // só avança a numeração quando se usa o número automático
    dados.config.reciboPadrao = { estab: o.estab, estabDoc: o.estabDoc, cidade: o.cidade, cor: o.cor, rodape: /^Documento gerado em /.test(o.rodape) ? '' : o.rodape }; persistir();
    if (tipo === 'png') { const b = await _blobDe(cv); compartilharOuBaixar(b, nome + '.png', o.titulo + ' - ' + o.nome); }
    else { const w = window.open('', '_blank'); if (!w) return erro('Permita pop-ups para gerar o PDF.'); const url = cv.toDataURL('image/png'); w.document.write('<html><head><title>' + escaparHTML(o.titulo) + '</title><style>body{margin:0;text-align:center}img{width:100%;max-width:800px}@page{size:A4;margin:10mm}</style></head><body><img src="' + url + '"><script>window.onload=()=>window.print()<\/script></body></html>'); w.document.close(); }
}
function abrirCentralComprovantes() { abrirReciboLivre(); }

function setModoDividas(m) {
    modoDividas = m; ['contas', 'fixas', 'clientes', 'extrato'].forEach(k => document.getElementById('dv-' + k).classList.toggle('d-none', k !== m));
    document.querySelectorAll('#dv-modo button').forEach(b => b.classList.toggle('on', b.dataset.v === m));
    if (m === 'extrato') renderExtratoDividas(); else if (m === 'clientes') renderClientes(); else renderDividas();
}
function filtrarExtratoDividas(f) { extDivFiltro = f; document.querySelectorAll('#filtros-ext-div button').forEach(b => b.classList.toggle('active', b.dataset.f === f)); renderExtratoDividas(); }
function _rotMovDiv(m) {
    const rec = m.tipo === 'me-devem', v = rec ? 'Recebimento' : 'Pagamento';
    return m.modo === 'dia' ? v + ' • dia ' + m.ref.slice(8, 10) : m.modo === 'parcial' ? v + ' parcial' : m.modo === 'parcela' ? v + ' de ' + m.parcelas + ' parcela' + (m.parcelas > 1 ? 's' : '') : m.modo === 'total' ? v + ' total' : v;
}
function renderExtratoDividas() {
    const el = document.getElementById('lista-extrato-dividas'); if (!el) return;
    const ym = mesAtual, q = _norm((document.getElementById('busca-ext-div') || {}).value || '');
    const per = dados.movDividas.filter(m => m.data && (diaAtual ? m.data === diaAtual : m.data.startsWith(ym)));
    const rec = per.filter(m => m.tipo === 'me-devem').reduce((a, m) => a + m.valor, 0), pag = per.filter(m => m.tipo === 'eu-devo').reduce((a, m) => a + m.valor, 0);
    document.getElementById('ext-div-rec').innerText = brl(rec); document.getElementById('ext-div-pag').innerText = brl(pag);
    document.getElementById('ext-div-periodo').innerText = diaAtual ? rotuloDia(diaAtual) : MESES_L[+ym.slice(5) - 1] + ' de ' + ym.slice(0, 4);
    let l = per.filter(m => (extDivFiltro === 'todos' || (extDivFiltro === 'rec' ? m.tipo === 'me-devem' : m.tipo === 'eu-devo')) && (!q || _norm(m.nome).includes(q)));
    l.sort((a, b) => b.data.localeCompare(a.data) || (b.hora || '').localeCompare(a.hora || '') || b.id - a.id);
    if (!l.length) { el.innerHTML = '<div class="text-center text-muted py-4 small"><i class="fas fa-receipt fs-3 d-block mb-2 opacity-50"></i>Nenhum pagamento ou recebimento neste período.</div>'; return; }
    let dia = '';
    el.innerHTML = l.map(m => {
        const r = m.tipo === 'me-devem', cab = m.data !== dia ? '<div class="extrato-dia">' + new Date(m.data + 'T12:00:00').toLocaleDateString('pt-BR', { weekday: 'long', day: 'numeric', month: 'long' }).replace(/^./, c => c.toUpperCase()) + '</div>' : ''; dia = m.data;
        return cab + '<div class="trans dv-mov"><span class="ic-box round" style="background:' + (r ? 'rgba(16,185,129,.14);color:#10b981' : 'rgba(214,40,57,.12);color:#D62839') + '"><i class="fas fa-arrow-' + (r ? 'down' : 'up') + '-long"></i></span>'
            + '<div class="trans-mid"><b>' + escaparHTML(m.nome) + '</b><small>' + _rotMovDiv(m) + (m.forma ? ' • ' + escaparHTML(m.forma) : '') + (m.obs ? ' • ' + escaparHTML(m.obs) : '') + '</small></div>'
            + '<div class="trans-end"><b class="money-value ' + (r ? 'text-success' : 'text-danger') + '">' + (r ? '+' : '-') + brl(m.valor) + '</b><small>' + (m.hora || '') + '</small></div>'
            + '<div class="dv-mov-btns"><button type="button" class="av-btn" title="Compartilhar ' + (r ? 'recibo' : 'comprovante') + '" aria-label="Compartilhar" onclick="compartilharReciboMov(' + m.id + ')"><i class="fas fa-share-nodes"></i></button><button type="button" class="av-btn" title="Estornar" aria-label="Estornar" onclick="estornarMovDivida(' + m.id + ')"><i class="fas fa-rotate-left"></i></button></div></div>';
    }).join('');
}

let _divPulados = {};
function semanaSel() { return [...document.querySelectorAll('#div-semana button.on')].map(b => +b.dataset.d); }
function setSemana(arr) { const w = document.getElementById('div-semana'); if (!w.children.length) w.innerHTML = [1, 2, 3, 4, 5, 6, 0].map(i => '<button type="button" data-d="' + i + '" onclick="toggleDiaSemana(' + i + ')" title="' + SEM_ROT[i] + '"><b>' + SEM_INI[i] + '</b><small>' + SEM_ROT[i] + '</small></button>').join(''); w.querySelectorAll('button').forEach(b => b.classList.toggle('on', arr.includes(+b.dataset.d))); atualizarResumoDivida(); }
function toggleDiaSemana(i) { const a = semanaSel(); setSemana(a.includes(i) ? a.filter(x => x !== i) : a.concat(i)); }
function presetSemana(p) { setSemana(p === 'util' ? [1, 2, 3, 4, 5] : p === 'sab' ? [1, 2, 3, 4, 5, 6] : [0, 1, 2, 3, 4, 5, 6]); }
function rotSemana(sem) { const k = [...sem].sort().join(''); return k === '12345' ? 'seg a sex' : k === '123456' ? 'seg a sáb' : k === '0123456' ? 'todos os dias' : [1, 2, 3, 4, 5, 6, 0].filter(i => sem.includes(i)).map(i => SEM_ROT[i].toLowerCase()).join(', '); }
function setModoDivida(m) {
    setCampo('div-modo', m); document.getElementById('div-rec').checked = (m === 'mensal');
    document.getElementById('div-rec-wrap').classList.toggle('d-none', m !== 'mensal');
    document.getElementById('div-dia-wrap').classList.toggle('d-none', m !== 'diaria');
    document.getElementById('div-semana-wrap').classList.toggle('d-none', m !== 'semanal');
    document.getElementById('div-parc-wrap').classList.toggle('d-none', m !== 'normal');
    document.getElementById('div-datas-wrap').classList.toggle('d-none', m === 'mensal');
    document.getElementById('div-prazo-col').classList.toggle('d-none', m !== 'normal');
    document.getElementById('div-valor-rot').innerText = m === 'diaria' ? 'Valor por dia' : m === 'semanal' ? 'Valor por semana' : m === 'mensal' ? 'Valor em cada data' : 'Valor total';
    document.querySelectorAll('#div-modo-seg button').forEach(b => b.classList.toggle('on', b.dataset.v === m));
    if (m === 'diaria' && !semanaSel().length) setSemana([1, 2, 3, 4, 5]);
    atualizarResumoDivida();
}
function toggleDividaRec() { setModoDivida(marcado('div-rec') ? 'mensal' : (campo('div-modo') === 'mensal' ? 'normal' : (campo('div-modo') || 'normal'))); }
function atualizarResumoDivida() { // resumo ao vivo + prazo final automático
    const el = document.getElementById('div-resumo'); if (!el) return;
    const m = campo('div-modo') || 'normal', v = lerMoeda('div-valor'), pf = document.getElementById('div-prazo-final'), pfw = document.getElementById('div-prazofinal-wrap'), vTxt = v > 0 ? brl(v) : 'R$ 0,00';
    pfw.classList.add('d-none'); pf.value = '';
    if (m === 'diaria' || m === 'semanal') {
        const qtd = Math.max(0, parseInt(campo(m === 'semanal' ? 'div-qtd-semanal' : 'div-qtd')) || 0), sem = semanaSel(), ini = campo('div-inicio');
        if (m === 'diaria' && !sem.length) { el.innerHTML = 'Marque ao menos um dia da semana.'; return; }
        const semanal = m === 'semanal', diaSem = Number(campo('div-dia-semanal')); const ag = agendaDiaria({ valor: v, rec: semanal ? { semanal: true, diaSemana: diaSem, qtd, inicio: ini, pulados: {} } : { diaria: true, semana: sem, qtd, inicio: ini, pulados: _divPulados } }), fim = ag[ag.length - 1] || '';
        pf.value = fim ? dataBR(fim) : ''; pfw.classList.toggle('d-none', !fim);
        el.innerHTML = qtd && ini ? '<b>' + qtd + (semanal ? ' semanas' : ' cobranças') + '</b> de ' + vTxt + (semanal ? ' toda ' + SEM_ROT[diaSem] : ' (' + rotSemana(sem) + ')') + ' = <b>' + brl(v * qtd) + '</b><br>De ' + dataBR(ag[0]) + ' até <b>' + dataBR(fim) + '</b>' : 'Informe o início e a quantidade de cobranças.';
    } else if (m === 'mensal') {
        const dias = [...new Set(campo('div-dias').split(/[^0-9]+/).map(Number).filter(n => n >= 1 && n <= 31))].sort((a, b) => a - b);
        el.innerHTML = dias.length ? vTxt + ' em cada data • todo mês nos dias <b>' + dias.join(', ') + '</b> • ' + brl(v * dias.length) + ' por mês' : 'Informe os dias do mês em que a cobrança se repete.';
    } else {
        const n = Math.max(1, parseInt(campo('div-parcelas')) || 1), ini = campo('div-inicio'), pe = document.getElementById('div-prazo'); let pz = campo('div-prazo');
        if (n > 1 && ini && (!pz || pe.dataset.auto)) { pz = addMesData(ini); pe.value = pz; pe.dataset.auto = 1; } // 1º vencimento sugerido: 1 mês após o início
        let fim = pz; if (pz) for (let k = 1; k < n; k++) fim = addMesData(fim);
        if (n > 1 && fim) { pf.value = dataBR(fim); pfw.classList.remove('d-none'); }
        el.innerHTML = n > 1 ? '<b>' + n + 'x</b> de ' + (v > 0 ? brl(v / n) : 'R$ 0,00') + (fim ? ' • último vencimento em <b>' + dataBR(fim) + '</b>' : '') : (pz ? 'Vence em <b>' + dataBR(pz) + '</b>' : 'Defina o prazo, ou deixe em branco se não houver.');
    }
}
function abrirModalDivida(id = null) {
    if (!verificarAcesso()) return;
    const d = id ? dados.dividas.find(x => x.id == id) : null;
    setCampo('div-id-edit', d ? d.id : ''); setCampo('div-tipo', d ? d.tipo : 'eu-devo'); setCampo('div-nome', d ? d.nome : '');
    setCampo('div-valor', d ? fmtMoeda(d.valor) : ''); setCampo('div-parcelas', d ? (d.parcelas || 1) : 1);
    setCampo('div-desc', d && d.desc); setCampo('div-whats', d && d.whats); setCampo('div-inicio', d ? d.inicio : hojeISO()); setCampo('div-prazo', d && d.prazo); setCampo('div-obs', d && d.obs);
    const modoD = d && d.rec ? (d.rec.semanal ? 'semanal' : d.rec.diaria ? 'diaria' : 'mensal') : 'normal';
    setCampo('div-dias', d && d.rec && !d.rec.diaria ? diasRec(d).join(', ') : ''); _divPulados = d && d.rec && d.rec.pulados ? { ...d.rec.pulados } : {};
    setCampo('div-qtd', d && ehDiaria(d) ? d.rec.qtd : 30); setCampo('div-qtd-semanal', d && ehSemanal(d) ? d.rec.qtd : 12); setSemana(d && ehDiaria(d) ? d.rec.semana : [1, 2, 3, 4, 5]); setCampo('div-dia-semanal', d && ehSemanal(d) ? d.rec.diaSemana : 1);
    if (d && ehAgenda(d)) setCampo('div-inicio', d.rec.inicio);
    document.getElementById('div-prazo').dataset.auto = '';
    setModoDivida(modoD); document.getElementById('div-ehcliente').checked = !!(d && d.clienteId);
    popularClientes('div-cliente', d && d.clienteId);
    setCampo('div-doc', d && d.doc); setCampo('div-email', d && d.email); setCampo('div-juros', d && d.juros); setCampo('div-forma', d && d.forma);
    setCampo('div-prio', (d && d.prio) || 'normal'); setCampo('div-lembrete', (d && d.lembrete) || 3);
    const x = document.getElementById('div-mais'); if (x) x.open = !!(d && (d.clienteId || d.doc || d.email || d.juros || d.forma || d.prio === 'alta'));
    document.getElementById('modalDividaTitulo').innerText = d ? 'Editar Registro' : 'Novo Registro de Dívida';
    document.getElementById('btn-excluir-divida').classList.toggle('d-none', !d);
    mostrarModal('modalDivida');
}
function preencherDeCliente() { document.getElementById('div-ehcliente').checked = !!Number(campo('div-cliente'));
    const c = clientes().find(x => x.id === Number(campo('div-cliente'))); if (!c) return;
    setCampo('div-nome', c.nome); setCampo('div-whats', c.tel); setCampo('div-doc', c.doc); setCampo('div-email', c.email); setCampo('div-tipo', 'me-devem');
}
function addDivida() {
    if (!verificarAcesso()) return;
    const idEdit = Number(campo('div-id-edit')) || 0, antiga = idEdit ? dados.dividas.find(x => x.id === idEdit) : null;
    const valor = lerMoeda('div-valor'), nome = campo('div-nome');
    if (!nome || valor <= 0) return erro('Por favor, preencha o nome e um valor válido para a dívida.');
    const modo = campo('div-modo') || 'normal', rec = modo !== 'normal', diaria = modo === 'diaria', semanal = modo === 'semanal', dias = [...new Set(campo('div-dias').split(/[^0-9]+/).map(Number).filter(n => n >= 1 && n <= 31))].sort((a, b) => a - b);
    if (modo === 'mensal' && !dias.length) return erro('Informe os dias do mês (ex.: 15, 20, 25, 30).');
    const sem = diaria ? semanaSel() : [], qtd = (diaria || semanal) ? Math.max(1, Math.min(730, parseInt(campo(semanal ? 'div-qtd-semanal' : 'div-qtd')) || 0)) : 0;
    if (diaria && !sem.length) return erro('Marque ao menos um dia da semana.');
    if ((diaria || semanal) && (!qtd || !campo('div-inicio'))) return erro('Informe o início e a quantidade de cobranças.');
    const n = rec ? 1 : Math.max(1, Math.min(120, parseInt(campo('div-parcelas')) || 1)), pagas = antiga && !rec ? (antiga.pagas || 0) : 0;
    let clienteId = Number(campo('div-cliente')) || null;
    if (marcado('div-ehcliente')) { // marcou "É cliente": usa o cadastro que já existe (pelo nome) ou cria um novo
        if (!clienteId) { const ex = clientes().find(c => _norm(c.nome) === _norm(nome)); if (ex) clienteId = ex.id; else { const c = { id: Date.now() + 7, nome, tipo: 'PF', status: 'ativo', doc: '', tel: campo('div-whats'), email: '', cep: '', cidade: '', endereco: '', nasc: '', canal: '', segmento: '', tags: '', obs: '' }; dados.clientes.push(c); clienteId = c.id; } }
    } else clienteId = null;
    const d = {
        ...(antiga || {}), id: idEdit || Date.now(), tipo: campo('div-tipo'), nome, valor, desc: campo('div-desc'), whats: campo('div-whats'),
        inicio: campo('div-inicio'), prazo: rec ? '' : campo('div-prazo'), obs: campo('div-obs'), pago: false,
        parcelas: n, pagas, valorTotal: (diaria || semanal) ? arred(valor * qtd) : (antiga ? (antiga.valorTotal || valor) : valor), valorParcela: arred(valor / Math.max(1, n - pagas)),
        clienteId, doc: campo('div-doc').trim(), email: campo('div-email').trim(),
        juros: parseFloat(campo('div-juros').replace(',', '.')) || 0, forma: campo('div-forma'), prio: campo('div-prio'), lembrete: parseInt(campo('div-lembrete')) || 3
    };
    const ar = antiga && antiga.rec, mesmoTipo = ar && (!!ar.diaria === diaria) && (!!ar.semanal === semanal);
    if (rec) d.rec = diaria ? { diaria: true, semana: sem, qtd, inicio: campo('div-inicio'), pulados: _divPulados, pagos: mesmoTipo ? (ar.pagos || {}) : {}, parc: mesmoTipo ? (ar.parc || {}) : {} } : semanal ? { semanal: true, diaSemana: Number(campo('div-dia-semanal')), qtd, inicio: campo('div-inicio'), pulados: {}, pagos: mesmoTipo ? (ar.pagos || {}) : {}, parc: mesmoTipo ? (ar.parc || {}) : {} } : { dias, pagos: mesmoTipo ? (ar.pagos || {}) : {}, parc: mesmoTipo ? (ar.parc || {}) : {} }; else delete d.rec;
    const idx = dados.dividas.findIndex(x => x.id === d.id);
    if (idx > -1) dados.dividas[idx] = d; else dados.dividas.push(d);
    salvarERender(); ocultarModal('modalDivida'); avisar('Registro salvo');
}
function excluirDivida() {
    const id = Number(campo('div-id-edit')), i = dados.dividas.findIndex(d => d.id === id);
    if (i < 0 || !confirm('Mover este registro para a lixeira?')) return;
    const it = dados.dividas.splice(i, 1)[0];
    it.origem = 'dividas'; it.deletadoEm = new Date().toLocaleDateString('pt-BR');
    dados.lixeira.push(it);
    salvarERender(); ocultarModal('modalDivida'); avisarDesfazer('Registro enviado para a lixeira', it.id);
}

// ---------- filtros ----------
function tratarFiltroEOrdenacao(v) {
    const status = v.startsWith('status-');
    if (status) statusDividaAtual = v.replace('status-', ''); else ordemDividaAtual = v;
    if (status) {
        const sel = document.getElementById('ordenar-divida'); if (sel) sel.value = v;
        document.querySelectorAll('#filtros-rapidos-status .btn-status-filter').forEach(b => { const m = (b.getAttribute('onclick') || '').match(/'([^']+)'/); b.classList.toggle('active', !!m && m[1] === v); });
    }
    renderDividas();
}
function limparFiltrosDivida() {
    buscaDividaAtual = ''; ordemDividaAtual = 'data-recente';
    const b = document.getElementById('busca-divida'); if (b) b.value = '';
    tratarFiltroEOrdenacao('status-todas');
}

// ---------- lista ----------
function renderDividas() {
    renderAvisosDividas();
    const hojeStr = hojeISO(), q = buscaDividaAtual;
    const ehFixa = d => !!(d.rec && !ehAgenda(d));
    let euDevo = dados.dividas.filter(d => d.tipo === 'eu-devo' && !ehFixa(d)), meDevem = dados.dividas.filter(d => d.tipo === 'me-devem' && !ehFixa(d));
    if (q) { const casa = d => (d.nome && d.nome.toLowerCase().includes(q)) || (d.desc && d.desc.toLowerCase().includes(q)); euDevo = euDevo.filter(casa); meDevem = meDevem.filter(casa); }
    if (statusDividaAtual === 'pendentes') { const f = d => { const p = prazoEfetivo(d); return !p || p >= hojeStr; }; euDevo = euDevo.filter(f); meDevem = meDevem.filter(f); }
    else if (statusDividaAtual === 'vencidas') { const f = d => { const p = prazoEfetivo(d); return p && p < hojeStr; }; euDevo = euDevo.filter(f); meDevem = meDevem.filter(f); }
    const ordenar = lista => lista.sort((a, b) => {
        if (ordemDividaAtual === 'data-recente') return new Date(prazoEfetivo(b) || b.inicio) - new Date(prazoEfetivo(a) || a.inicio);
        if (ordemDividaAtual === 'data-antiga') return new Date(prazoEfetivo(a) || a.inicio) - new Date(prazoEfetivo(b) || b.inicio);
        if (ordemDividaAtual === 'alfa-crescente') return (a.nome || '').localeCompare(b.nome || '');
        if (ordemDividaAtual === 'alfa-decrescente') return (b.nome || '').localeCompare(a.nome || '');
        return 0;
    });
    euDevo = ordenar(euDevo); meDevem = ordenar(meDevem);
    document.getElementById('total-eu-devo').innerText = brl(euDevo.reduce((a, b) => a + valorAbertoDivida(b), 0));
    document.getElementById('total-me-devem').innerText = brl(meDevem.reduce((a, b) => a + valorAbertoDivida(b), 0));
    const recChips = d => '<div class="rec-chips">' + ocorrenciasRec(d, mesAtual).map(o => {
        const atras = !o.pago && o.data < hojeStr, cls = o.pago ? 'ok' : o.parcial > 0 ? 'parc' : atras ? 'atr' : '';
        return '<button type="button" class="rec-chip ' + cls + '" onclick="alternarPagamentoRec(' + d.id + ',\'' + o.data + '\')">' + (o.pago ? '<i class="fas fa-check"></i> ' : '') + (ehAgenda(d) ? SEM_ROT[new Date(o.data + 'T12:00:00').getDay()] + ' ' + o.data.substring(8, 10) : 'Dia ' + o.data.substring(8, 10)) + (o.parcial > 0 ? ' • parcial' : '') + '</button>';
    }).join('') + '</div>';
    const linhaDet = (ic, t, v) => '<div class="dv-linha"><span><i class="' + ic + '"></i> ' + t + '</span><b>' + v + '</b></div>';
    const item = d => {
        const pz = prazoEfetivo(d), venc = pz && pz < hojeStr, hoje = pz === hojeStr, parc = d.parcelas > 1 && !d.rec, pagar = d.tipo === 'eu-devo';
        const fx = ehFixa(d), ocs = fx ? ocorrenciasRec(d, mesAtual) : [], fxPagas = fx && ocs.length > 0 && ocs.every(o => o.pago), fxParc = fx && !fxPagas && ocs.some(o => o.pago || o.parcial > 0), fxProx = fx ? ocs.find(o => !o.pago) : null;
        const fxUlt = fxPagas ? ocs.map(o => (d.rec.pagos[o.data] || {}).feitoEm || o.data).sort().pop() : '', mProx = MESES_L[(+mesAtual.slice(5)) % 12];
        const dd = s => dataBR(s).slice(0, 5), mCurto = MESES_C[(+mesAtual.slice(5)) % 12].toLowerCase();
        const fxLinha = !fx ? '' : fxPagas ? '<span class="dv-st feito"><i class="fas fa-circle-check"></i> ' + (pagar ? 'Paga' : 'Recebida') + ' em ' + dd(fxUlt) + ' · renova em ' + mCurto + '</span>'
            : fxParc ? '<span class="dv-st parc"><i class="fas fa-hourglass-half"></i> Falta ' + brl(ocs.reduce((a, o) => a + o.restante, 0)) + (fxProx ? ' · próx. ' + dd(fxProx.data) : '') + '</span>'
            : ocs.length ? '<span class="dv-st ' + (fxProx && fxProx.data < hojeStr ? 'atr' : 'pend') + '"><i class="far fa-clock"></i> ' + (fxProx && fxProx.data < hojeStr ? 'Atrasada desde ' : 'Vence ') + dd(fxProx.data) + '</span>' : '<span class="dv-st pend">Sem datas neste mês</span>';
        const st = !pz ? '' : venc ? '<span class="chip-st st-venc">Vencida</span>' : hoje ? '<span class="chip-st st-hoje">Vence hoje</span>' : '';
        const aberto = _dividasAbertas.has(d.id) ? ' aberto' : '';
        const dia = ehAgenda(d), rs = dia ? resumoDiaria(d) : null, vAberto = dia ? rs.restante : fx ? (fxParc ? ocs.reduce((a, o) => a + o.restante, 0) : d.valor * ocs.length) : d.valor, vOrigFx = fx && fxParc ? d.valor * ocs.length : 0;
        const badge = dia ? (ehSemanal(d) ? 'Semanal' : 'Diária') : d.rec ? 'Fixa' : parc ? ((d.pagas || 0) + 1) + '/' + d.parcelas : '';
        const pf = prazoFinalDivida(d);
        const pulados = dia ? Object.keys(d.rec.pulados || {}).sort() : [];
        const detDia = dia ? linhaDet('fas fa-calendar-week', ehSemanal(d) ? 'Cobrança semanal' : 'Cobrança diária', (ehSemanal(d) ? SEM_ROT[d.rec.diaSemana] : rotSemana(d.rec.semana)) + ' • ' + brl(d.valor) + (ehSemanal(d) ? '/semana' : '/dia')) + linhaDet('far fa-calendar', 'Período', dataBR(d.rec.inicio) + ' até ' + dataBR(rs.fim)) + linhaDet('fas fa-list-check', 'Cobranças', rs.pagas + ' de ' + rs.oc.length + (pagar ? ' pagas' : ' recebidas'))
            + (rs.atrasadas.length ? linhaDet('fas fa-triangle-exclamation', 'Em atraso', rs.atrasadas.length + ' dia(s) • ' + brl(rs.atrasado)) : '') + linhaDet('fas fa-sack-dollar', 'Falta ' + (pagar ? 'pagar' : 'receber'), brl(rs.restante))
            + '<div class="dv-sub">Cobranças de ' + MESES_L[+mesAtual.slice(5) - 1] + ' (toque para marcar)</div>' + recChips(d)
            + (pulados.length && ehDiaria(d) ? '<div class="dv-sub">Dias sem cobrança (toque para voltar)</div><div class="rec-chips">' + pulados.map(x => '<button type="button" class="rec-chip skip" onclick="restaurarDiaDivida(' + d.id + ',\'' + x + '\')">' + dataBR(x).slice(0, 5) + ' <i class="fas fa-rotate-left"></i></button>').join('') + '</div>' : '') : '';
        const det = (dia ? detDia : d.rec ? linhaDet('fas fa-rotate', 'Repete', 'Todo mês, dias ' + diasRec(d).join(', ')) + '<div class="dv-sub">' + (pagar ? 'Datas a pagar' : 'Datas a receber') + ' (toque para marcar)</div>' + recChips(d) : (d.inicio ? linhaDet('far fa-calendar', 'Data de início', dataBR(d.inicio)) : '') + linhaDet('far fa-flag', 'Prazo', pz ? dataBR(pz) : 'Sem prazo') + (pf && parc ? linhaDet('fas fa-flag-checkered', 'Prazo final', dataBR(pf)) : ''))
            + (parc ? linhaDet('fas fa-layer-group', 'Parcela', ((d.pagas || 0) + 1) + ' de ' + d.parcelas + ' • ' + brl(d.valorParcela || 0) + '/parcela') : '')
            + (d.juros ? linhaDet('fas fa-percent', 'Juros', d.juros + '%/mês') : '') + (d.forma ? linhaDet('fas fa-wallet', 'Forma', escaparHTML(d.forma)) : '')
            + (d.prio === 'alta' ? '<span class="chip-st st-venc">Prioridade alta</span> ' : '') + st
            + progressoDivida(d, pagar) + historicoDaDivida(d, pagar)
            + '<div class="dv-acoes"><button type="button" class="btn-confirmar" onclick="abrirConfirmarPagamento(' + d.id + ')"><i class="fas fa-circle-check me-1"></i>' + (pagar ? 'Pagar' : 'Receber') + '</button>' + '<button type="button" class="btn-acao-ant" onclick="abrirAntecipacaoDivida(' + d.id + ')"><i class="fas fa-forward me-1"></i>Antecipar</button>' + (d.tipo === 'me-devem' ? '<button type="button" class="btn-acao-wa" onclick="cobrarDividaWA(' + d.id + ')"><i class="fab fa-whatsapp me-1"></i>Cobrar</button>' : '') + '<button type="button" class="btn-img" title="Gerar comprovante" onclick="abrirComprovanteDivida(' + d.id + ')"><i class="fas fa-file-invoice"></i></button></div>'
            + '<div class="dv-desc"><b>Descrição</b><div>' + (d.desc ? escaparHTML(d.desc) : '<span class="text-muted">Sem descrição</span>') + '</div></div>'
            + (d.obs ? '<details class="div-hist"><summary>Histórico</summary><div>' + escaparHTML(d.obs) + '</div></details>' : '');
        const rsD = dia ? rs : null;
        const stLinha = fx ? fxLinha : dia ? '<span class="dv-st ' + (rsD.atrasadas.length ? 'atr' : 'pend') + '"><i class="far fa-clock"></i> ' + (rsD.atrasadas.length ? rsD.atrasadas.length + ' em atraso' : rsD.pagas + ' de ' + rsD.oc.length + (pagar ? ' pagas' : ' recebidas')) + '</span>'
            : pz ? '<span class="dv-st ' + (venc ? 'atr' : 'pend') + '"><i class="far fa-clock"></i> ' + (venc ? 'Venceu em ' + dd(pz) : hoje ? 'Vence hoje' : 'Vence ' + dd(pz)) + '</span>' : '<span class="dv-st pend">Sem prazo</span>';
        const segs = fx && ocs.length ? '<span class="fx-segs" aria-hidden="true">' + ocs.map(o => '<i class="' + (o.pago ? 'on' : o.parcial > 0 ? 'part' : '') + '"' + (!o.pago && o.parcial > 0 && o.valor > 0 ? ' style="--p:' + Math.min(100, Math.round(o.parcial / o.valor * 100)) + '%"' : '') + '></i>').join('') + '</span>' : '';
        const sub1 = dia ? (ehSemanal(d) ? 'Semanal' : 'Diária') : d.rec ? 'Fixa · ' + (diasRec(d).length > 1 ? 'dias ' : 'dia ') + diasRec(d).join(', ') : parc ? 'Parcela ' + ((d.pagas || 0) + 1) + ' de ' + d.parcelas : (pagar ? 'A pagar' : 'A receber');
        return `<div class="div-item dv-compacto${aberto}${fxPagas ? ' dv-feito' : ''}" data-id="${d.id}" onclick="toggleDivida(event, ${d.id})">
            <div class="dv-l1">
                <span class="div-av ${pagar ? 'pagar' : 'receber'}">${escaparHTML((d.nome || '?').trim().charAt(0).toUpperCase())}${fxPagas ? '<i class="fas fa-check dv-ck"></i>' : ''}</span>
                <div class="dv-mid"><b class="dv-nome">${escaparHTML(d.nome)}</b><small class="dv-sub1">${escaparHTML(sub1)}</small></div>
                <span class="div-val ${pagar ? 'text-danger' : 'text-success'} money-value${vOrigFx ? ' parcial' : ''}">${vOrigFx ? '<span class="div-resta">' + brl(vAberto) + '</span><small class="cc-de">de ' + brl(vOrigFx) + '</small>' : brl(vAberto)}</span>
                <div class="dropdown">
                    <button class="btn btn-link" data-bs-toggle="dropdown" aria-label="Opções"><i class="fas fa-ellipsis-vertical"></i></button>
                    <ul class="dropdown-menu dropdown-menu-end shadow border-0">
                        <li><button class="dropdown-item py-2" onclick="abrirConfirmarPagamento(${d.id})"><i class="fas fa-circle-check me-2"></i>${pagar ? 'Pagar' : 'Receber'}</button></li>
                        ${d.tipo === 'me-devem' ? `<li><button class="dropdown-item py-2" onclick="cobrarDividaWA(${d.id})"><i class="fab fa-whatsapp me-2"></i>Cobrar no WhatsApp</button></li>` : ''}
                        <li><button class="dropdown-item py-2" onclick="abrirAntecipacaoDivida(${d.id})"><i class="fas fa-forward me-2"></i>Antecipar pagamento</button></li><li><button class="dropdown-item py-2" onclick="abrirComprovanteDivida(${d.id})"><i class="fas fa-file-invoice me-2"></i>Gerar comprovante</button></li>
                        <li><button class="dropdown-item py-2" onclick="abrirModalDivida(${d.id})"><i class="fas fa-pen me-2"></i>Editar</button></li>
                        ${pz ? `<li><button class="dropdown-item py-2" onclick="eventoCalendarioDivida(${d.id})"><i class="far fa-calendar-plus me-2"></i>Adicionar ao calendário</button></li>` : ''}
                    </ul>
                </div>
            </div>
            <div class="dv-strow">${stLinha}${segs}<i class="fas fa-chevron-down cc-seta"></i></div>
            <div class="dv-det">${det}</div>
        </div>`;
    };
    renderFixasDividas(item, ehFixa);
    document.getElementById('lista-eu-devo').innerHTML = euDevo.map(item).join('') || '<p class="text-center small py-3">Sem dívidas registradas.</p>';
    document.getElementById('lista-me-devem').innerHTML = meDevem.map(item).join('') || '<p class="text-center small py-3">Sem valores a receber.</p>';
    renderizarHistoricoDividas(); renderExtratoDividas(); if (document.getElementById('lista-clientes')) renderClientes();
}

// ---------- antecipação de parcelas / diárias ----------
let _antDividaId = null;
function abrirAntecipacaoDivida(id) {
    const d = dados.dividas.find(x => x.id === Number(id)); if (!d) return;
    _antDividaId = d.id;
    const pend = d.rec ? (ehAgenda(d) ? resumoDiaria(d).abertas : ocorrenciasRec(d, mesAtual).filter(o=>!o.pago)) : pendentesDivida(d);
    const valorUn = d.rec ? d.valor : (d.valorParcela || d.valor);
    const total = pend.reduce((a,x)=>a+x.restante,0);
    modalDin('modalAntecipacaoDivida', '<div class="frm-head"><span class="frm-ic"><i class="fas fa-forward"></i></span><div class="frm-ht"><h5>Antecipar pagamentos</h5><small>'+escaparHTML(d.nome)+' • '+(d.tipo==='me-devem'?'A receber':'A pagar')+'</small></div><button type="button" class="frm-x" data-bs-dismiss="modal"><i class="fas fa-xmark"></i></button></div>'
      +'<div class="frm-body"><div class="frm-info mb-3">Saldo em aberto: <b>'+brl(total)+'</b><br>Valor de cada '+(ehSemanal(d)?'semanal':ehDiaria(d)?'diária':'parcela')+': <b>'+brl(valorUn)+'</b></div>'
      +'<label class="frm-l">Como deseja informar?</label><div class="frm-seg" id="ant-tipo"><button type="button" class="on" data-v="qtd" onclick="antModo(\'qtd\')">Quantidade</button><button type="button" data-v="valor" onclick="antModo(\'valor\')">Valor recebido/pago</button></div>'
      +'<div id="ant-qtd-wrap"><label class="frm-l">Quantas '+(ehSemanal(d)?'semanas':ehDiaria(d)?'diárias':'parcelas')+' deseja antecipar?</label><input id="ant-qtd" class="form-control" type="number" min="1" max="'+Math.max(1,pend.length)+'" value="1" oninput="previewAntecipacao()"></div>'
      +'<div id="ant-valor-wrap" class="d-none"><label class="frm-l">Valor recebido/pago (R$)</label><input id="ant-valor" class="form-control" inputmode="decimal" placeholder="Ex.: 230,00" oninput="previewAntecipacao()"></div>'
      +'<div id="ant-preview" class="frm-info mt-3"></div><label class="frm-l mt-3">Data</label><input id="ant-data" class="form-control" type="date" value="'+hojeISO()+'"></div>'
      +'<div class="frm-foot"><button type="button" class="frm-cancel" data-bs-dismiss="modal">Cancelar</button><button type="button" class="frm-save" onclick="confirmarAntecipacaoDivida()">Confirmar antecipação</button></div>',true).show();
    previewAntecipacao();
}
let _antModo = 'qtd';
function antModo(m) { _antModo=m; document.querySelectorAll('#ant-tipo button').forEach(b=>b.classList.toggle('on',b.dataset.v===m)); document.getElementById('ant-qtd-wrap').classList.toggle('d-none',m!=='qtd'); document.getElementById('ant-valor-wrap').classList.toggle('d-none',m!=='valor'); previewAntecipacao(); }
function previewAntecipacao() {
    const d=dados.dividas.find(x=>x.id===_antDividaId); if(!d)return;
    const pend=d.rec?(ehAgenda(d)?resumoDiaria(d).abertas:ocorrenciasRec(d,mesAtual).filter(o=>!o.pago)):pendentesDivida(d), un=d.rec?d.valor:(d.valorParcela||d.valor), total=pend.reduce((a,x)=>a+x.restante,0);
    let v=_antModo==='qtd'?Math.min(total,Math.max(0,parseInt((document.getElementById('ant-qtd')||{}).value)||0)*un):lerMoeda('ant-valor'); v=Math.min(total,v);
    const completas=Math.floor((v+0.00001)/un), resto=Math.max(0,Math.round((v-completas*un)*100)/100);
    const el=document.getElementById('ant-preview'); if(el)el.innerHTML='Valor aplicado: <b>'+brl(v)+'</b><br><b>'+completas+'</b> '+(ehSemanal(d)?'semana(s)':ehDiaria(d)?'diária(s)':'parcela(s)')+' concluída(s)'+(resto>0.005?' • '+brl(resto)+' abatidos na próxima parcela':'')+'<br>Restará: <b>'+brl(total-v)+'</b>';
}
function confirmarAntecipacaoDivida() {
    const d=dados.dividas.find(x=>x.id===_antDividaId); if(!d)return;
    const pend=d.rec?(ehAgenda(d)?resumoDiaria(d).abertas:ocorrenciasRec(d,mesAtual).filter(o=>!o.pago)):pendentesDivida(d), un=d.rec?d.valor:(d.valorParcela||d.valor), total=pend.reduce((a,x)=>a+x.restante,0);
    let valor=_antModo==='qtd'?Math.max(0,parseInt(campo('ant-qtd'))||0)*un:lerMoeda('ant-valor'); valor=Math.min(total,Math.round(valor*100)/100);
    if(valor<=0)return erro('Informe uma quantidade ou valor válido.');
    let restante=valor, data=campo('ant-data')||hojeISO(), criados=[];
    if(d.rec) {
      d.rec.pagos=d.rec.pagos||{}; d.rec.parc=d.rec.parc||{};
      for(const oc of pend) { if(restante<=0.004)break; const v=Math.min(restante,oc.restante), novo=oc.parcial+v;
        if(novo>=oc.valor-0.005){d.rec.pagos[oc.data]={feitoEm:data,valor:oc.valor};delete d.rec.parc[oc.data];}else d.rec.parc[oc.data]=arred(novo);
        criados.push(registrarMovDivida(d,{valor:v,data,modo:v>=oc.restante-0.005?'parcela':'parcial',ref:oc.data,obs:'Antecipação de pagamento'})); restante=arred(restante-v);
      }
    } else {
      const antes={valor:d.valor,pagas:d.pagas||0,prazo:d.prazo||'',parcelaParcial:d.parcelaParcial||0,valorParcela:d.valorParcela}; let saldoAplicar=valor, qtd=0;
      const base=Number(d.valorParcela)||d.valor;
      while(saldoAplicar>0.004 && d.valor>0.004) { const faltaParcela=Math.max(0,base-(d.parcelaParcial||0)), v=Math.min(faltaParcela,d.valor,saldoAplicar); d.valor=arred(d.valor-v); saldoAplicar=arred(saldoAplicar-v); d.parcelaParcial=arred((d.parcelaParcial||0)+v); if(d.parcelaParcial>=base-0.005 || d.valor<0.005) { d.pagas=(d.pagas||0)+1; qtd++; d.parcelaParcial=0; if(d.prazo)d.prazo=addMesData(d.prazo); } else break; }
      d.valor=Math.max(0,d.valor);
      criados.push(registrarMovDivida(d,{valor,data,modo:'antecipacao',parcelas:qtd,antes,obs:'Antecipação de parcelas'}));
      if(d.valor<=0.005){dados.dividas=dados.dividas.filter(x=>x.id!==d.id);d.origem='dividas';d.dataQuitacaoMs=Date.now();dados.historicoQuitados.push(d);}
    }
    salvarERender(); ocultarModal('modalAntecipacaoDivida'); avisar('Antecipação registrada. '+criados.length+' registro(s) adicionado(s).'); if(criados.length)posPagamentoDivida(criados);
}

// ---------- comprovante completo em imagem e PDF ----------
let _comprovanteDividaId=null;
function abrirComprovanteDivida(id) {
    const d=dados.dividas.find(x=>x.id===Number(id))||dados.historicoQuitados.find(x=>x.id===Number(id)); if(!d)return;
    _comprovanteDividaId=d.id;
    modalDin('modalComprovanteDivida','<div class="frm-head"><span class="frm-ic"><i class="fas fa-file-invoice"></i></span><div class="frm-ht"><h5>Personalizar comprovante</h5><small>'+escaparHTML(d.nome)+'</small></div><button type="button" class="frm-x" data-bs-dismiss="modal"><i class="fas fa-xmark"></i></button></div>'
      +'<div class="frm-body"><label class="frm-l">Título do comprovante</label><input id="cmp-titulo" class="form-control" maxlength="70" value="Comprovante de dívida">'
      +'<label class="frm-l">Nome do estabelecimento / empresa</label><input id="cmp-estab" class="form-control" maxlength="90" value="'+escaparHTML(dados.config.nomeEstabelecimento||dados.config.nomeEmpresa||'')+'">'
      +'<label class="frm-l">Cor principal</label><input id="cmp-cor" type="color" class="form-control form-control-color" value="#57005f">'
      +'<label class="frm-l">Mensagem personalizada</label><textarea id="cmp-msg" class="form-control" rows="2" maxlength="240" placeholder="Ex.: Obrigado pela preferência!"></textarea>'
      +'<label class="frm-l">Texto do rodapé</label><input id="cmp-rodape" class="form-control" maxlength="120" value="Documento gerado em '+dataBR(hojeISO())+'">'
      +'<div class="frm-info mt-3"><b>Informações que aparecerão</b><div class="row g-2 mt-1">'
      +[['cmp-doc','CPF / CNPJ'],['cmp-contato','Telefone / WhatsApp'],['cmp-email','E-mail'],['cmp-endereco','Endereço'],['cmp-desc','Descrição da dívida'],['cmp-historico','Histórico de pagamentos']].map(([id,lab])=>'<div class="col-6"><label class="frm-switch"><span>'+lab+'</span><input type="checkbox" class="form-check-input" id="'+id+'" checked></label></div>').join('')
      +'</div></div><p class="frm-hint mt-2">Você pode alterar o título, cores, textos e escolher quais dados serão exibidos antes de gerar o arquivo.</p></div>'
      +'<div class="frm-foot"><button type="button" class="frm-cancel" onclick="baixarComprovanteDivida(\'pdf\')"><i class="fas fa-file-pdf"></i> PDF</button><button type="button" class="frm-save" onclick="baixarComprovanteDivida(\'png\')"><i class="fas fa-image"></i> Imagem</button></div>',true).show();
}
function _opcoesComprovante() {
    const v=id=>document.getElementById(id), chk=id=>!!(v(id)&&v(id).checked);
    return {titulo:v('cmp-titulo')?.value.trim()||'Comprovante de dívida',estab:v('cmp-estab')?.value.trim()||'',cor:v('cmp-cor')?.value||'#57005f',msg:v('cmp-msg')?.value.trim()||'',rodape:v('cmp-rodape')?.value.trim()||'',doc:chk('cmp-doc'),contato:chk('cmp-contato'),email:chk('cmp-email'),endereco:chk('cmp-endereco'),desc:chk('cmp-desc'),historico:chk('cmp-historico')};
}
function desenharComprovanteDivida(d) {
    const o=_opcoesComprovante(), W=1080,pad=60, cli=d.clienteId?clientes().find(x=>x.id===d.clienteId):null, hist=dados.movDividas.filter(m=>m.dividaId===d.id).sort((a,b)=>a.data.localeCompare(b.data));
    const quitada=dados.historicoQuitados.some(x=>x.id===d.id), saldo=quitada?0:_saldoAbertoDivida(d), total=Number(d.valorTotal||d.valor), pago=Math.max(0,total-saldo), rows=[['Cliente / responsável',d.nome]];
    if(o.doc)rows.push(['Documento',d.doc||(cli&&cli.doc)||'Não informado']); if(o.contato)rows.push(['Telefone / WhatsApp',d.whats||(cli&&cli.tel)||'Não informado']); if(o.email)rows.push(['E-mail',d.email||(cli&&cli.email)||'Não informado']); if(o.endereco)rows.push(['Endereço',cli&&cli.endereco||'Não informado']); if(o.desc)rows.push(['Descrição',d.desc||'Não informada']);
    rows.push(['Tipo',d.tipo==='me-devem'?'Valor a receber':'Valor a pagar'],['Valor original',brl(total)],['Total pago / recebido',brl(pago)],['Saldo restante',brl(saldo)],['Cobrança',ehDiaria(d)?'Diária':ehSemanal(d)?'Semanal':d.rec?'Mensal':(d.parcelas||1)+' parcela(s)'],['Prazo',d.prazo?dataBR(d.prazo):'Conforme cronograma']);
    const histRows=o.historico?hist.slice(-12):[], H=330+rows.length*76+(o.msg?100:0)+60+histRows.length*76+120,[cv,x]=_novoCanvas(W,H); x.fillStyle='#f6f2f8';x.fillRect(0,0,W,H);
    const g=x.createLinearGradient(0,0,W,270);g.addColorStop(0,o.cor);g.addColorStop(1,'#24152b');x.fillStyle=g;x.fillRect(0,0,W,270);x.fillStyle='#FFD400';x.fillRect(0,262,W,8);x.fillStyle='#fff';x.textAlign='left';x.font='700 30px '+_FONTE;x.fillText(_ajustaTexto(x,o.titulo,960),60,86);x.font='800 58px '+_FONTE;x.fillText(_ajustaTexto(x,d.nome,960),60,170);x.font='500 32px '+_FONTE;x.fillText(_ajustaTexto(x,o.estab,960),60,226);
    let y=320; const linha=(k,v,cor)=>{x.fillStyle='#fff';_rrect(x,pad/2,y,W-pad,64,16);x.fill();x.textAlign='left';x.fillStyle='#737080';x.font='600 25px '+_FONTE;x.fillText(_ajustaTexto(x,k,390),pad+10,y+41);x.textAlign='right';x.fillStyle=cor||'#1f2433';x.font='800 27px '+_FONTE;x.fillText(_ajustaTexto(x,String(v),560),W-pad-10,y+41);y+=76;};
    rows.forEach((r,i)=>linha(r[0],r[1],r[0]==='Saldo restante'&&saldo>0?'#D62839':undefined));
    if(o.msg){y+=10;x.fillStyle='#fff';_rrect(x,pad/2,y,W-pad,82,16);x.fill();x.textAlign='left';x.fillStyle='#383044';x.font='600 25px '+_FONTE;_quebrar(x,o.msg,W-pad-40).slice(0,2).forEach((t,i)=>x.fillText(t,pad+20,y+34+i*30));y+=100;}
    if(o.historico){y+=12;x.textAlign='left';x.fillStyle=o.cor;x.font='800 28px '+_FONTE;x.fillText('HISTÓRICO DE PAGAMENTOS',pad,y);y+=24;if(!histRows.length)linha('Histórico','Nenhum pagamento registrado');histRows.forEach(m=>linha(dataBR(m.data)+' • '+_rotMovDiv(m),brl(m.valor)));}
    x.textAlign='center';x.fillStyle='#8b90a0';x.font='500 22px '+_FONTE;x.fillText(o.rodape||('Gerado em '+dataBR(hojeISO())),W/2,H-34);return cv;
}
async function baixarComprovanteDivida(tipo) {
    const d=dados.dividas.find(x=>x.id===_comprovanteDividaId)||dados.historicoQuitados.find(x=>x.id===_comprovanteDividaId); if(!d)return;
    const cv=desenharComprovanteDivida(d), nome='comprovante_'+_nomeArq(d.nome)+'_'+hojeISO();
    if(tipo==='png'){const b=await _blobDe(cv);compartilharOuBaixar(b,nome+'.png','Comprovante - '+d.nome);}
    else {const w=window.open('','_blank'); if(!w)return erro('Permita pop-ups para gerar o PDF.'); const url=cv.toDataURL('image/png'); w.document.write('<html><head><title>Comprovante</title><style>body{margin:0;text-align:center}img{width:100%;max-width:800px}@page{size:A4;margin:10mm}</style></head><body><img src="'+url+'"><script>window.onload=()=>window.print()<\/script></body></html>');w.document.close();}
}

// ---------- pagamentos de dívidas ----------
function prepararPagamento(id, modo) {
    const div = dados.dividas.find(d => d.id == id); if (!div) return;
    setCampo('pag-id', id); setCampo('pag-modo', modo); setCampo('pag-data', hojeISO());
    document.getElementById('tituloPagamento').innerText = modo === 'total' ? 'Pagamento Total' : 'Pagamento Parcial';
    setCampo('pag-valor', modo === 'total' ? fmtMoeda(div.valor) : '');
    document.getElementById('area-valor-pag').classList.toggle('d-none', modo === 'total');
    document.getElementById('pag-extrato-wrap').classList.remove('d-none');
    mostrarModal('modalPagamento');
}
function confirmarPagamento() {
    const id = Number(campo('pag-id')), modo = campo('pag-modo'), dataRaw = campo('pag-data'), valor = lerMoeda('pag-valor');
    if (!dataRaw) return erro('Selecione a data!');
    const dataBr = dataBR(dataRaw), hora = horaAgora();
    // --- compra de cartão ---
    if (modo.includes('-cartao')) {
        const card = cartaoAtual(), c = card && card.compras.find(x => x.id === id); if (!c) return;
        const ym = campo('pag-ym') || parcelaAlvo(card, c, ymFat(card, mesAtual)), falta = Math.max(0, _valParcela(c) - _pagoNaParcela(c, ym));
        const v = modo === 'total-cartao' ? falta : valor; // total = o que falta DESTA parcela
        if (v <= 0.004) return erro(modo === 'total-cartao' ? 'Esta parcela já está paga.' : 'Informe um valor maior que zero.');
        if (v > falta + 0.005) return erro('O valor é maior que o que falta desta parcela (' + brl(falta) + ').');
        (c.pagamentos = c.pagamentos || []).push({ valor: arred(v), data: dataBr, hora, ym });
        salvarERender(); ocultarModal('modalPagamento'); avisar(v >= falta - 0.005 ? 'Parcela paga' : 'Pagamento parcial registrado'); return;
    }
    // --- dívida ---
    const idx = dados.dividas.findIndex(d => d.id === id); if (idx < 0) return;
    const div = dados.dividas[idx], quer = marcado('pag-extrato');
    let total = modo === 'total';
    if (modo === 'parcial') {
        if (valor <= 0) return erro('Informe um valor maior que zero.');
        if (valor > div.valor + 0.005) return erro('Valor inválido!');
        if (valor >= div.valor - 0.005) total = true; // pagou tudo = quitada (antes ficava com saldo 0 para sempre)
    }
    const pago = total ? div.valor : valor;
    if (total) {
        dados.dividas.splice(idx, 1);
        div.origem = 'dividas'; div.dataQuitacaoMs = Date.now();
        div.obs = (div.obs || '') + '\n- QUITADO TOTAL (' + brl(div.valor) + ') em ' + dataBr + ' às ' + hora;
        dados.historicoQuitados.push(div);
    } else {
        div.valor = arred(div.valor - valor);
        div.obs = (div.obs || '') + '\n→ Pago: ' + brl(valor) + ' (' + dataBr + ' às ' + hora + ')';
    }
    if (pago > 0) lancarDividaNoExtrato(div, pago, false);
    salvarERender(); ocultarModal('modalPagamento'); avisar(total ? 'Dívida quitada e adicionada ao histórico!' : 'Pagamento parcial registrado!');
}
function lancarDividaNoExtrato(d, v, renderizar = true) { // agora registra no extrato próprio das Dívidas (não no extrato geral)
    registrarMovDivida(d, { valor: v, modo: 'pagamento', data: hojeISO() });
    if (renderizar) salvarERender();
}
function pagarParcelaDivida(id) {
    const d = dados.dividas.find(x => x.id === Number(id)); if (!d) return;
    const n = (d.pagas || 0) + 1, vp = Math.min(d.valorParcela || d.valor, d.valor), ultima = n >= d.parcelas || vp >= d.valor - 0.005;
    if (!confirm('Registrar o pagamento da parcela ' + n + '/' + d.parcelas + ' (' + brl(vp) + ')?')) return;
    const noExtrato = confirm('Lançar esta parcela no extrato?'), copia = { ...d };
    d.obs = (d.obs || '') + '\n→ Parcela ' + n + '/' + d.parcelas + ' paga: ' + brl(vp) + ' (' + new Date().toLocaleDateString('pt-BR') + ')';
    d.pagas = n;
    if (ultima) {
        dados.dividas = dados.dividas.filter(x => x !== d);
        d.valor = d.valorTotal || vp; d.origem = 'dividas'; d.dataQuitacaoMs = Date.now(); dados.historicoQuitados.push(d);
    } else { d.valor = arred(d.valor - vp); if (d.prazo) d.prazo = addMesData(d.prazo); }
    if (noExtrato) lancarDividaNoExtrato(copia, vp, false);
    salvarERender(); avisar('Parcela paga');
}

// ---------- histórico de quitadas (30 dias) ----------
function limparHistoricoAntigo() { // remove do histórico o que foi quitado há mais de 30 dias
    const lim = 30 * 24 * 60 * 60 * 1000, agora = Date.now(), antes = dados.historicoQuitados.length;
    dados.historicoQuitados = dados.historicoQuitados.filter(i => !i.dataQuitacaoMs || (agora - i.dataQuitacaoMs) < lim);
    if (dados.historicoQuitados.length !== antes) salvarERender();
}
function renderizarHistoricoDividas() {
    const lista = document.getElementById('lista-historico-dividas'); if (!lista) return;
    if (!dados.historicoQuitados.length) { lista.innerHTML = '<div class="text-center text-muted py-3">Nenhuma dívida quitada nos últimos 30 dias.</div>'; return; }
    lista.innerHTML = [...dados.historicoQuitados].reverse().map(item => {
        const eu = item.tipo === 'eu-devo', data = item.dataQuitacaoMs ? new Date(item.dataQuitacaoMs).toLocaleDateString('pt-BR') : '---';
        return `<div class="card-mov p-3 mb-2"><div class="d-flex justify-content-between align-items-center w-100">
            <div><span class="badge ${eu ? 'bg-danger' : 'bg-success'} mb-1">${eu ? 'Eu devia' : 'Me deviam'}</span>
                <h6 class="mb-0 fw-bold text-main">${escaparHTML(item.nome || item.desc || 'Sem nome')}</h6>
                <small class="text-muted d-block" style="font-size:.75rem">Quitado em: ${data}</small></div>
            <div class="text-end d-flex align-items-center gap-3"><span class="fw-bold money-value text-muted">${brl(item.valor)}</span>
                <button class="btn btn-sm btn-outline-danger border-0" onclick="excluirItemHistoricoManual(${item.id})" title="Mover para a lixeira"><i class="fas fa-trash-alt"></i></button></div>
        </div></div>`;
    }).join('');
}
function excluirItemHistoricoManual(id) {
    if (!confirm('Deseja mover este registro do histórico para a lixeira?')) return;
    const idx = dados.historicoQuitados.findIndex(i => i.id === Number(id)); if (idx < 0) return;
    const item = dados.historicoQuitados.splice(idx, 1)[0];
    item.origem = 'historicoQuitados'; item.deletadoEm = new Date().toLocaleDateString('pt-BR'); item.lixeiraTitulo = 'Quitada: ' + (item.nome || 'Dívida');
    dados.lixeira.push(item); salvarERender();
}

/* ===================================================================
   9. METAS DE POUPANÇA
   =================================================================== */
function salvarMeta() {
    if (!verificarAcesso()) return;
    const nome = campo('meta-nome').trim(), objetivo = lerMoeda('meta-objetivo'), inicio = campo('meta-data-inicio'), fim = campo('meta-data-fim');
    if (!nome || objetivo <= 0 || !inicio || !fim) return erro('Preencha todos os campos da meta corretamente!');
    if (fim < inicio) return erro('A data alvo não pode ser anterior à data de início.');
    dados.metas.push({ id: Date.now(), nome, objetivo, guardado: 0, inicio, fim, historico: [] });
    ['meta-nome', 'meta-objetivo', 'meta-data-inicio', 'meta-data-fim'].forEach(i => setCampo(i, ''));
    salvarERender(); ocultarModal('modalMeta'); avisar('Meta salva');
}
function renderMetas() {
    const lista = document.getElementById('lista-metas'); if (!lista) return;
    lista.innerHTML = dados.metas.length ? dados.metas.map(m => {
        const perc = m.objetivo > 0 ? Math.min((m.guardado / m.objetivo) * 100, 100).toFixed(0) : 0;
        return `<div class="col-12 col-md-6 mb-3"><div class="card p-3 border-0 shadow-sm rounded-4 bg-white">
            <div class="d-flex justify-content-between align-items-start mb-2"><div><h6 class="fw-bold text-dark mb-0">${escaparHTML(m.nome)}</h6>
                <small class="text-muted" style="font-size:.75rem">${dataBR(m.inicio)} até ${dataBR(m.fim)}</small></div><span class="badge bg-purple text-white">${perc}%</span></div>
            <div class="d-flex justify-content-between my-2" style="font-size:.85rem"><span class="text-muted">Acumulado: <b class="text-success">${brl(m.guardado)}</b></span><span class="text-muted">Alvo: <b>${brl(m.objetivo)}</b></span></div>
            <div class="progress mb-2" style="height:10px;border-radius:10px"><div class="progress-bar bg-success" role="progressbar" style="width:${perc}%;border-radius:10px"></div></div>
            ${m.historico && m.historico.length ? `<div class="mt-2 mb-3 p-2 bg-light rounded-3 border-start border-purple border-3 shadow-sm" style="font-size:.75rem;max-height:100px;overflow-y:auto">
                <div class="text-uppercase fw-bold text-muted mb-1" style="font-size:.65rem">Histórico da Meta:</div>
                ${m.historico.map((h, i) => `<div class="text-dark d-flex justify-content-between align-items-center py-1 border-bottom-dashed">
                    <span>${h.tipo === 'poupar' ? '<i class="fas fa-arrow-down text-success me-1"></i>Guardou' : '<i class="fas fa-arrow-up text-danger me-1"></i>Retirou'}: ${brl(h.valor)}</span>
                    <div class="d-flex align-items-center gap-2"><span class="text-muted" style="font-size:.7rem">${escaparHTML(h.data)} às ${escaparHTML(h.hora)}</span>
                    <button class="btn btn-sm text-danger p-0 border-0" onclick="excluirHistoricoMeta(${m.id}, ${i})" style="font-size:.85rem;line-height:1">&times;</button></div></div>`).reverse().join('')}
            </div>` : '<div class="text-muted text-center my-2" style="font-size:.75rem">Nenhum depósito realizado.</div>'}
            <div class="d-flex gap-2">
                <button class="btn btn-sm btn-outline-success flex-grow-1" onclick="movimentarMeta(${m.id}, 'poupar')"><i class="fas fa-piggy-bank me-1"></i> Poupar</button>
                <button class="btn btn-sm btn-outline-warning flex-grow-1" onclick="movimentarMeta(${m.id}, 'resgatar')"><i class="fas fa-hand-holding-usd me-1"></i> Resgatar</button>
                <button class="btn btn-sm btn-outline-danger" onclick="excluirMeta(${m.id})"><i class="fas fa-trash"></i></button>
            </div></div></div>`;
    }).join('') : '<p class="text-center text-muted py-4 w-100">Nenhuma meta cadastrada ainda.</p>';
}
function movimentarMeta(id, acao) { // o valor guardado NÃO sai do extrato (fica só no histórico da meta)
    if (!verificarAcesso()) return;
    const meta = dados.metas.find(m => m.id == id); if (!meta) return;
    const txt = prompt(acao === 'poupar' ? 'Quanto deseja guardar para esta meta?' : 'Quanto deseja resgatar desta meta?'); if (!txt) return;
    const valor = parseFloat(txt.replace(/\./g, '').replace(',', '.')) || 0;
    if (valor <= 0) return erro('Valor inválido!');
    if (acao !== 'poupar' && valor > meta.guardado) return erro('Saldo insuficiente na meta para resgate!');
    meta.guardado = arred(meta.guardado + (acao === 'poupar' ? valor : -valor));
    (meta.historico = meta.historico || []).push({ tipo: acao, valor, data: new Date().toLocaleDateString('pt-BR'), hora: horaAgora() });
    salvarERender(); avisar('Movimentação da meta registrada');
}
function excluirHistoricoMeta(metaId, index) {
    if (!confirm('Tem certeza que deseja apagar este registro do histórico? O saldo da meta será corrigido automaticamente.')) return;
    const meta = dados.metas.find(m => m.id === metaId); if (!meta || !meta.historico || !meta.historico[index]) return;
    const h = meta.historico[index];
    meta.guardado = arred(meta.guardado + (h.tipo === 'poupar' ? -h.valor : h.valor));
    meta.historico.splice(index, 1);
    if (h.idMovimento) dados.movs = dados.movs.filter(m => m.id !== h.idMovimento); // registros antigos geravam lançamento no extrato
    salvarERender();
}
function excluirMeta(id) {
    if (!confirm('Deseja realmente excluir esta meta? O valor guardado não será devolvido automaticamente ao saldo geral.')) return;
    dados.metas = dados.metas.filter(m => m.id !== Number(id)); salvarERender();
}

/* ===================================================================
   10. NOTAS
   =================================================================== */
function abrirModalNota(id = null) {
    if (!verificarAcesso()) return;
    const nota = id ? notas.find(n => n.id === id) : null;
    setCampo('nota-id-edit', id || ''); setCampo('nota-titulo', nota ? nota.titulo : ''); setCampo('nota-texto', nota ? nota.texto : '');
    setCampo('nota-fixada', nota ? String(nota.fixada) : 'false');
    selecionarCorNota(nota ? nota.cor : '#ffffff'); setCampo('nota-cor-custom', nota ? nota.cor : '#ffffff');
    document.getElementById('btn-fixar-nota').classList.toggle('active', !!(nota && nota.fixada));
    document.getElementById('modalNotaTitulo').innerText = id ? 'Editar Nota' : 'Nova Nota';
    document.getElementById('btn-excluir-nota').classList.toggle('d-none', !id);
    document.getElementById('btn-copiar-nota').classList.toggle('d-none', !id);
    mostrarModal('modalNota');
}
function selecionarCorNota(cor) { setCampo('nota-cor-fundo', cor); document.getElementById('cor-fundo-modal-nota').style.backgroundColor = cor; }
function toggleFixarNota() {
    const fixa = campo('nota-fixada') === 'true';
    setCampo('nota-fixada', fixa ? 'false' : 'true'); document.getElementById('btn-fixar-nota').classList.toggle('active');
}
function salvarNota() {
    if (!verificarAcesso()) return;
    const id = campo('nota-id-edit'), titulo = campo('nota-titulo').trim(), texto = campo('nota-texto').trim(), cor = campo('nota-cor-fundo'), fixada = campo('nota-fixada') === 'true';
    if (!titulo && !texto) return; // não salva nota vazia
    const i = id ? notas.findIndex(n => n.id == id) : -1;
    if (i > -1) notas[i] = { ...notas[i], titulo, texto, cor, fixada };
    else notas.push({ id: Date.now(), titulo, texto, cor, fixada, data: new Date().toISOString() });
    persistirNotas(); ocultarModal('modalNota'); renderizarNotas(); avisar('Nota salva');
}
function renderizarNotas() {
    const listaGeral = document.getElementById('lista-notas'), listaFixadas = document.getElementById('lista-notas-fixadas'), contFix = document.getElementById('container-notas-fixadas'), tituloOutras = document.getElementById('titulo-outras-notas'), vazio = document.getElementById('notas-vazio');
    if (!listaGeral || !listaFixadas || !vazio || !contFix) return;
    listaGeral.innerHTML = ''; listaFixadas.innerHTML = '';
    if (!notas.length) { vazio.classList.remove('d-none'); contFix.classList.add('d-none'); return; }
    vazio.classList.add('d-none');
    const fixadas = notas.filter(n => n.fixada), normais = notas.filter(n => !n.fixada);
    contFix.classList.toggle('d-none', !fixadas.length);
    tituloOutras.classList.toggle('d-none', !fixadas.length || !normais.length);
    const card = nota => `
        <div class="col-6 col-md-4 mb-3"><div class="nota-card shadow-sm position-relative text-start" style="background-color:${escaparHTML(nota.cor)};min-height:120px;border-radius:15px;overflow:hidden">
            <div class="dropdown position-absolute top-0 end-0 m-2" style="z-index:10">
                <button class="btn btn-link text-muted p-1 lh-1 border-0 shadow-none" data-bs-toggle="dropdown" aria-expanded="false"><i class="fas fa-ellipsis-v" style="font-size:.9rem"></i></button>
                <ul class="dropdown-menu dropdown-menu-end shadow border-0" style="font-size:.85rem">
                    <li><button class="dropdown-item py-2" onclick="copiarNotaRapida(${nota.id})"><i class="fas fa-copy text-secondary me-2"></i> Copiar Texto</button></li>
                    <li><button class="dropdown-item py-2 text-danger" onclick="event.stopPropagation(); excluirNotaDireta(${nota.id})"><i class="fas fa-trash-alt me-2"></i> Excluir Nota</button></li>
                </ul></div>
            <div onclick="abrirModalNota(${nota.id})" class="w-100 p-3 pt-4" style="cursor:pointer;min-height:120px">
                ${nota.fixada ? '<i class="fas fa-thumbtack pin-icon mb-1 d-block text-muted" style="font-size:.8rem"></i>' : ''}
                <div class="nota-titulo-card fw-bold text-dark text-truncate pe-3" style="font-size:.95rem;line-height:1.2">${escaparHTML(nota.titulo || 'Sem título')}</div>
                <div class="nota-resumo-card text-muted mt-1 small text-wrap text-break pe-2" style="display:-webkit-box;-webkit-line-clamp:3;-webkit-box-orient:vertical;overflow:hidden">${escaparHTML(nota.texto || '')}</div>
            </div></div></div>`;
    listaFixadas.innerHTML = fixadas.map(card).join(''); listaGeral.innerHTML = normais.map(card).join('');
}
function excluirNota() {
    if (!confirm('Deseja excluir esta nota permanentemente?')) return;
    const id = campo('nota-id-edit');
    notas = notas.filter(n => n.id != id); persistirNotas(); ocultarModal('modalNota'); renderizarNotas(); avisar('Nota excluída');
}
function excluirNotaDireta(id) {
    if (!confirm('Deseja excluir esta nota permanentemente?')) return;
    notas = notas.filter(n => n.id != id); persistirNotas(); renderizarNotas(); avisar('Nota excluída');
}
function copiarTexto(t) { return navigator.clipboard.writeText(t).then(() => avisar('Texto copiado para a área de transferência!')).catch(() => erro('Não foi possível copiar.')); }
function copiarNota() { copiarTexto(campo('nota-texto')); }
function copiarNotaRapida(id) {
    const nota = notas.find(n => n.id == id);
    if (!nota || !nota.texto) return erro('Esta nota não possui texto para copiar.');
    copiarTexto(nota.texto);
}

/* ===================================================================
   11. CLIENTES
   =================================================================== */
function clientes() { return dados.clientes || (dados.clientes = []); }
let _cliFiltro = 'todos';
function resumoCliente(c) {
    const movs = dados.movs.filter(m => m.clienteId === c.id), ent = movs.filter(m => m.tipo === 'entrada'), hoje = hojeISO();
    const abertas = dados.dividas.filter(d => d.clienteId === c.id && d.tipo === 'me-devem'), rec = ent.reduce((s, m) => s + m.valor, 0);
    return { movs, abertas, recebido: rec, aberto: abertas.reduce((s, d) => s + d.valor, 0), vencido: abertas.filter(d => d.prazo && d.prazo < hoje).reduce((s, d) => s + d.valor, 0), ticket: ent.length ? rec / ent.length : 0, ultimo: ent.map(m => m.data).sort().pop() || '' };
}
function niverMes(c) { return c.nasc && c.nasc.substring(5, 7) === hojeISO().substring(5, 7); }
function setCliFiltro(f) { _cliFiltro = f; renderClientes(); }
function renderClientes() {
    const L = document.getElementById('lista-clientes'); if (!L) return; const q = (campo('busca-cliente') || '').toLowerCase(), C = clientes();
    document.querySelectorAll('#cli-chips .btn-status-filter').forEach(b => b.classList.toggle('active', b.dataset.f === _cliFiltro));
    const info = C.map(c => ({ c, r: resumoCliente(c) }));
    const set = (id, t) => { const e = document.getElementById(id); if (e) e.innerText = t; };
    set('cli-total', C.filter(c => c.status !== 'inativo').length); set('cli-aberto', brl(info.reduce((s, x) => s + x.r.aberto, 0)));
    const lista = info.filter(({ c, r }) => (!q || [c.nome, c.tel, c.email, c.doc, c.segmento, c.tags].join(' ').toLowerCase().includes(q)) && (_cliFiltro === 'todos' || (_cliFiltro === 'devendo' ? r.aberto > 0 : _cliFiltro === 'niver' ? niverMes(c) : (c.status || 'ativo') === _cliFiltro))).sort((a, b) => a.c.nome.localeCompare(b.c.nome));
    L.innerHTML = lista.map(({ c, r }) => '<div class="div-item" onclick="verCliente(' + c.id + ')" style="cursor:pointer"><span class="div-av ' + (r.vencido > 0 ? 'pagar' : 'receber') + '">' + escaparHTML(c.nome.trim().charAt(0).toUpperCase()) + '</span>'
        + '<div class="div-mid"><b>' + escaparHTML(c.nome) + '</b><small>' + escaparHTML(c.tel || c.email || 'Sem contato') + (c.segmento ? ' • ' + escaparHTML(c.segmento) : '') + '</small>'
        + '<span class="chip-st st-' + (c.status || 'ativo') + '">' + ({ ativo: 'Ativo', lead: 'Lead', inativo: 'Inativo' }[c.status || 'ativo']) + '</span>' + (niverMes(c) ? ' <span class="chip-st st-lead"><i class="fas fa-cake-candles"></i> Aniversário no mês</span>' : '') + '</div>'
        + '<div class="div-val">' + (r.aberto > 0 ? '<span class="text-danger money-value">' + brl(r.aberto) + '</span><small>em aberto</small>' : '<span class="money-value">' + (r.recebido > 0 ? brl(r.recebido) : '—') + '</span><small>' + (r.recebido > 0 ? 'recebido' : 'sem movimento') + '</small>') + '</div></div>').join('')
        || '<div class="text-center text-muted py-4 small">' + (C.length ? 'Nenhum cliente neste filtro.' : 'Nenhum cliente cadastrado ainda.<br>Toque em <b>Novo cliente</b> para começar.') + '</div>';
}
function abrirModalCliente(id) {
    if (!verificarAcesso()) return; const c = id ? clientes().find(x => x.id === Number(id)) : {}, val = k => escaparHTML(c[k] || '');
    const o = (arr, v) => arr.map(([k, t]) => '<option value="' + k + '"' + (k === v ? ' selected' : '') + '>' + t + '</option>').join('');
    const f = (rot, idc, k, ph = '', tp = 'text') => '<label class="frm-l" for="cli-' + idc + '">' + rot + '</label><input type="' + tp + '" id="cli-' + idc + '" class="form-control" placeholder="' + ph + '" value="' + val(k) + '">';
    modalDin('modalCliente',
        '<div class="frm-head"><span class="frm-ic"><i class="fas fa-user"></i></span><div class="frm-ht"><h5>' + (id ? 'Editar cliente' : 'Novo cliente') + '</h5><small>Cadastro para vendas e cobranças</small></div><button type="button" class="frm-x" data-bs-dismiss="modal" aria-label="Fechar"><i class="fas fa-xmark"></i></button></div>'
        + '<div class="frm-body">'
        + '<div class="frm-seg" data-for="cli-tipo"></div><select id="cli-tipo" class="d-none">' + o([['PF', 'Pessoa física'], ['PJ', 'Pessoa jurídica']], c.tipo || 'PF') + '</select>'
        + f('Nome / Razão social *', 'nome', 'nome', 'Nome completo') + f('WhatsApp / Telefone', 'tel', 'tel', 'DDD + número', 'tel') + f('E-mail', 'email', 'email', 'nome@email.com', 'email')
        + '<div class="row g-2"><div class="col-7"><label class="frm-l" for="cli-doc">CPF / CNPJ</label><input id="cli-doc" class="form-control" placeholder="000.000.000-00" value="' + val('doc') + '"></div><div class="col-5"><label class="frm-l" for="cli-status">Status</label><select id="cli-status" class="form-select">' + o([['ativo', 'Ativo'], ['lead', 'Lead'], ['inativo', 'Inativo']], c.status || 'ativo') + '</select></div></div>'
        + '<details class="mais-det"><summary>Endereço</summary><div class="mais-in"><div class="row g-2"><div class="col-5"><label class="frm-l" for="cli-cep">CEP</label><input id="cli-cep" class="form-control" inputmode="numeric" value="' + val('cep') + '"></div><div class="col-7"><label class="frm-l" for="cli-cidade">Cidade / UF</label><input id="cli-cidade" class="form-control" value="' + val('cidade') + '"></div></div>' + f('Endereço', 'end', 'endereco', 'Rua, número, bairro') + '</div></details>'
        + '<details class="mais-det"><summary>Mais informações</summary><div class="mais-in"><div class="row g-2"><div class="col-6"><label class="frm-l" for="cli-nasc">Aniversário</label><input type="date" id="cli-nasc" class="form-control" value="' + val('nasc') + '"></div><div class="col-6"><label class="frm-l" for="cli-origem">Como chegou</label><select id="cli-origem" class="form-select">' + o([['', 'Não informar'], ['Indicação', 'Indicação'], ['Instagram', 'Instagram'], ['WhatsApp', 'WhatsApp'], ['Site', 'Site'], ['Presencial', 'Presencial'], ['Outro', 'Outro']], c.canal || '') + '</select></div></div>'
        + f('Segmento', 'seg', 'segmento', 'Ex: Revenda, Serviço, Atacado') + f('Tags', 'tags', 'tags', 'vip, parcelado') + '<label class="frm-l" for="cli-obs">Observações</label><textarea id="cli-obs" class="form-control" rows="2">' + val('obs') + '</textarea></div></details>'
        + '</div><div class="frm-foot">' + (id ? '<button class="frm-del" onclick="excluirCliente(' + Number(id) + ')" aria-label="Excluir"><i class="fas fa-trash"></i></button>' : '') + '<button class="frm-save" onclick="salvarCliente(' + (id ? Number(id) : 0) + ')"><i class="fas fa-check"></i> Salvar cliente</button></div>', true).show();
}
function salvarCliente(id) {
    const nome = campo('cli-nome').trim(); if (!nome) return erro('Informe o nome do cliente.');
    const ant = id ? clientes().find(x => x.id === id) : null, c = { id: id || Date.now(), nome, tipo: campo('cli-tipo'), status: campo('cli-status'), doc: campo('cli-doc').trim(), tel: campo('cli-tel').trim(), email: campo('cli-email').trim(), cep: campo('cli-cep').trim(), cidade: campo('cli-cidade').trim(), endereco: campo('cli-end').trim(), nasc: campo('cli-nasc'), canal: campo('cli-origem'), segmento: campo('cli-seg').trim(), tags: campo('cli-tags').trim(), obs: campo('cli-obs').trim(), criado: ant ? ant.criado : hojeISO(), interacoes: ant ? ant.interacoes || [] : [] };
    const i = clientes().findIndex(x => x.id === c.id); if (i > -1) clientes()[i] = c; else clientes().push(c);
    salvarERender(); ocultarModal('modalCliente'); avisar('Cliente salvo');
}
function excluirCliente(id) {
    const i = clientes().findIndex(x => x.id === id); if (i < 0 || !confirm('Mover este cliente para a lixeira? Os lançamentos e dívidas continuam, mas deixam de estar ligados a ele.')) return;
    const c = clientes().splice(i, 1)[0]; c.origem = 'clientes'; c.deletadoEm = new Date().toLocaleDateString('pt-BR'); c.lixeiraTitulo = 'Cliente: ' + c.nome; dados.lixeira.push(c); salvarERender(); ocultarModal('modalCliente'); ocultarModal('modalClienteDet'); avisar('Cliente enviado para a lixeira');
}
function verCliente(id) {
    const c = clientes().find(x => x.id === Number(id)); if (!c) return; const r = resumoCliente(c), wa = soDigitos(c.tel), waN = wa.length <= 11 ? '55' + wa : wa, hoje = hojeISO();
    const tile = (t, v, cls = '') => '<div class="home-tile"><div><small>' + t + '</small><b class="money-value ' + cls + '">' + v + '</b></div></div>', lin = (ic, t) => t ? '<div class="cli-lin"><i class="fas ' + ic + '"></i><span>' + escaparHTML(t) + '</span></div>' : '';
    const tags = (c.tags || '').split(',').map(t => t.trim()).filter(Boolean).map(t => '<span class="chip-st st-inativo">' + escaparHTML(t) + '</span>').join(' ');
    modalDin('modalClienteDet', '<div class="modal-body p-4"><div class="d-flex align-items-center gap-3 mb-3"><span class="div-av receber" style="width:52px;height:52px;flex:0 0 52px;font-size:1.3rem">' + escaparHTML(c.nome.trim().charAt(0).toUpperCase()) + '</span><div class="flex-grow-1 min-w-0"><h5 class="fw-bold mb-0">' + escaparHTML(c.nome) + '</h5><small class="text-muted">' + (c.tipo === 'PJ' ? 'Pessoa jurídica' : 'Pessoa física') + ' • cliente desde ' + dataBR(c.criado) + '</small></div><button class="div-icon-btn" onclick="ocultarModal(\'modalClienteDet\');abrirModalCliente(' + c.id + ')" title="Editar"><i class="fas fa-pen"></i></button></div>'
        + '<div class="d-flex gap-2 mb-3">' + (wa ? '<a class="btn btn-sm btn-outline-primary flex-fill" target="_blank" href="https://wa.me/' + waN + '"><i class="fab fa-whatsapp me-1"></i>WhatsApp</a><a class="btn btn-sm btn-outline-primary flex-fill" href="tel:' + wa + '"><i class="fas fa-phone me-1"></i>Ligar</a>' : '') + (c.email ? '<a class="btn btn-sm btn-outline-primary flex-fill" href="mailto:' + escaparHTML(c.email) + '"><i class="fas fa-envelope me-1"></i>E-mail</a>' : '') + '</div>'
        + '<div class="home-tiles" style="margin-bottom:12px">' + tile('Total recebido', brl(r.recebido), 'text-success') + tile('Em aberto', brl(r.aberto), r.aberto > 0 ? 'text-danger' : '') + tile('Vencido', brl(r.vencido), r.vencido > 0 ? 'text-danger' : '') + tile('Ticket médio', brl(r.ticket)) + '</div>'
        + '<div class="d-flex gap-2 mb-3"><button class="btn btn-primary btn-sm flex-fill" onclick="novoLancCliente(' + c.id + ')"><i class="fas fa-plus me-1"></i>Novo lançamento</button><button class="btn btn-outline-primary btn-sm flex-fill" onclick="novaCobranca(' + c.id + ')"><i class="fas fa-file-invoice-dollar me-1"></i>Nova cobrança</button></div>'
        + '<div class="mb-3">' + lin('fa-id-card', c.doc) + lin('fa-phone', c.tel) + lin('fa-envelope', c.email) + lin('fa-location-dot', [c.endereco, c.cidade, c.cep].filter(Boolean).join(' • ')) + lin('fa-cake-candles', c.nasc ? 'Aniversário: ' + dataBR(c.nasc).substring(0, 5) : '') + lin('fa-bullseye', c.canal ? 'Origem: ' + c.canal : '') + lin('fa-briefcase', c.segmento) + (tags ? '<div class="mt-2">' + tags + '</div>' : '') + (c.obs ? '<div class="cli-obs">' + escaparHTML(c.obs) + '</div>' : '') + '</div>'
        + '<h6 class="fw-bold small text-uppercase text-muted">Cobranças em aberto</h6>' + (r.abertas.map(d => '<div class="div-item mb-2"><div class="div-mid"><b>' + escaparHTML(d.desc || d.nome) + '</b><small>' + (d.prazo ? 'Vence ' + dataBR(d.prazo) : 'Sem prazo') + ((d.parcelas || 1) > 1 ? ' • Parcela ' + ((d.pagas || 0) + 1) + '/' + d.parcelas : '') + '</small>' + (d.prazo && d.prazo < hoje ? '<span class="chip-st st-venc">Vencida</span>' : '') + '</div><div class="div-val money-value">' + brl(d.valor) + '</div><button class="btn btn-sm btn-outline-success" onclick="ocultarModal(\'modalClienteDet\');prepararPagamento(' + d.id + ',\'total\')">Receber</button></div>').join('') || '<p class="small text-muted">Nada em aberto.</p>')
        + '<h6 class="fw-bold small text-uppercase text-muted mt-3">Últimos lançamentos</h6>' + (r.movs.slice().sort(ordemMov).slice(0, 5).map(m => '<div class="d-flex justify-content-between small py-1 border-bottom"><span>' + dataBR(m.data).substring(0, 5) + ' • ' + escaparHTML(m.desc) + '</span><b class="money-value ' + (m.tipo === 'entrada' ? 'text-success' : 'text-danger') + '">' + brl(m.valor) + '</b></div>').join('') || '<p class="small text-muted">Sem lançamentos ligados a este cliente.</p>')
        + '<h6 class="fw-bold small text-uppercase text-muted mt-3">Histórico de contatos</h6><div id="cli-hist">' + (c.interacoes || []).slice().reverse().map(i => '<div class="cli-int"><small class="text-muted">' + dataBR(i.data) + '</small><div>' + escaparHTML(i.texto) + '</div></div>').join('') + '</div>'
        + '<div class="d-flex gap-2 mt-2"><input id="cli-int-txt" class="form-control form-control-sm" placeholder="Registrar contato (ligou, enviou orçamento...)"><button class="btn btn-sm btn-primary" onclick="addInteracao(' + c.id + ')"><i class="fas fa-plus"></i></button></div></div>').show();
}
function addInteracao(id) { const t = campo('cli-int-txt').trim(); if (!t) return; const c = clientes().find(x => x.id === id); (c.interacoes = c.interacoes || []).push({ data: hojeISO(), texto: t.slice(0, 300) }); salvarERender(); verCliente(id); }
function novoLancCliente(id) {
    ocultarModal('modalClienteDet');
    setTimeout(() => { abrirModalMov(); setCampo('mov-tipo', 'entrada'); popularCategorias('entrada', null); toggleCartaoMov(); popularClientes('mov-cliente', id); mostrarModal('modalMov'); }, 250);
}
function novaCobranca(id) {
    ocultarModal('modalClienteDet'); setTimeout(() => { abrirModalDivida(); setCampo('div-tipo', 'me-devem'); popularClientes('div-cliente', id); preencherDeCliente(); }, 250);
}
function exportarClientesCSV() {
    const q = v => '"' + String(v == null ? '' : v).replace(/"/g, '""') + '"';
    if (!clientes().length) return erro('Nenhum cliente para exportar.');
    const csv = '\uFEFFNome;Tipo;Status;Documento;Telefone;E-mail;Cidade;Segmento;Origem;Tags;Recebido;Em aberto\r\n' + clientes().map(c => { const r = resumoCliente(c); return [q(c.nome), c.tipo, c.status, q(c.doc), q(c.tel), q(c.email), q(c.cidade), q(c.segmento), q(c.canal), q(c.tags), r.recebido.toFixed(2).replace('.', ','), r.aberto.toFixed(2).replace('.', ',')].join(';'); }).join('\r\n');
    const url = URL.createObjectURL(new Blob([csv], { type: 'text/csv;charset=utf-8' })), a = document.createElement('a'); a.href = url; a.download = 'clientes.csv'; a.click(); setTimeout(() => URL.revokeObjectURL(url), 2000);
}

/* ===================================================================
   12. REVENDA
   =================================================================== */
function abrirModalRevenda(id) {
    if (!verificarAcesso()) return;
    const p = id ? dados.revenda.find(x => x.id === Number(id)) : null;
    setCampo('revenda-id-edit', p ? p.id : ''); setCampo('revenda-nome', p ? p.nome : ''); setCampo('revenda-cat', p ? p.cat : 'Outros');
    setCampo('revenda-vlr-compra', p ? fmtMoeda(p.compra) : ''); setCampo('revenda-vlr-venda', p ? fmtMoeda(p.venda) : ''); setCampo('revenda-qtd', p ? p.qtd : 1);
    document.getElementById('btn-excluir-revenda').classList.toggle('d-none', !p);
    mostrarModal('modalProdutoRevenda');
}
function salvarProdutoRevenda() {
    if (!verificarAcesso()) return;
    const nome = campo('revenda-nome').trim(), compra = lerMoeda('revenda-vlr-compra'), venda = lerMoeda('revenda-vlr-venda'), qtd = parseInt(campo('revenda-qtd')) || 0;
    if (!nome || venda <= 0 || qtd < 1) return erro('Informe o nome, o valor de venda e a quantidade (mínimo 1).');
    const id = Number(campo('revenda-id-edit')) || 0, antigo = id ? dados.revenda.find(x => x.id === id) : null;
    const p = { id: id || Date.now(), nome, cat: campo('revenda-cat'), compra, venda, qtd, vendidos: antigo ? (antigo.vendidos || 0) : 0 };
    const idx = dados.revenda.findIndex(x => x.id === p.id);
    if (idx > -1) dados.revenda[idx] = p; else dados.revenda.push(p);
    salvarERender(); ocultarModal('modalProdutoRevenda'); avisar('Produto salvo');
}
function excluirProdutoRevenda() {
    const id = Number(campo('revenda-id-edit')), i = dados.revenda.findIndex(x => x.id === id);
    if (i < 0 || !confirm('Mover este produto para a lixeira?')) return;
    const it = dados.revenda.splice(i, 1)[0];
    it.origem = 'revenda'; it.deletadoEm = new Date().toLocaleDateString('pt-BR'); dados.lixeira.push(it);
    salvarERender(); ocultarModal('modalProdutoRevenda'); avisarDesfazer('Produto enviado para a lixeira', it.id);
}
function venderProdutoRevenda(id) {
    if (!verificarAcesso()) return;
    const p = dados.revenda.find(x => x.id === Number(id)); if (!p || p.qtd < 1) return;
    if (!confirm('Registrar a venda de 1 unidade de "' + p.nome + '" por ' + brl(p.venda) + '?\nSerá lançada como Receita no extrato.')) return;
    p.qtd--; p.vendidos = (p.vendidos || 0) + 1;
    dados.movs.push({ id: Date.now(), desc: 'Venda: ' + p.nome, valor: p.venda, tipo: 'entrada', cat: 'Outros', data: hojeISO(), hora: horaAgora(), fixo: false });
    salvarERender(); avisar('Venda registrada');
}
function renderRevenda() {
    const l = document.getElementById('lista-produtos-revenda'); if (!l) return;
    const R = dados.revenda; let prev = 0, luc = 0;
    R.forEach(p => { prev += p.venda * p.qtd; luc += (p.venda - p.compra) * p.qtd; });
    const t1 = document.getElementById('total-venda-revenda'), t2 = document.getElementById('lucro-total-revenda');
    t1.innerText = brl(prev); t2.innerText = brl(luc); t1.classList.add('money-value'); t2.classList.add('money-value');
    document.getElementById('revenda-vazio').classList.toggle('d-none', R.length > 0);
    l.innerHTML = R.map(p => {
        const lu = p.venda - p.compra, mg = p.venda > 0 ? Math.round(lu / p.venda * 100) : 0;
        return '<div class="col-12"><div class="card-mov align-items-start py-3"><div class="flex-grow-1">'
            + '<div class="fw-bold">' + escaparHTML(p.nome) + '</div>'
            + '<small class="text-muted d-block">' + escaparHTML(p.cat) + ' • Estoque: ' + p.qtd + ' • Vendidos: ' + (p.vendidos || 0) + '</small>'
            + '<small class="d-block money-value">Compra ' + brl(p.compra) + ' → Venda ' + brl(p.venda) + '</small>'
            + '<small class="fw-bold money-value ' + (lu >= 0 ? 'text-success' : 'text-danger') + '">Lucro/un.: ' + brl(lu) + ' (' + mg + '%)</small></div>'
            + '<div class="d-flex flex-column gap-1"><button class="btn btn-sm btn-outline-success" onclick="venderProdutoRevenda(' + p.id + ')"' + (p.qtd < 1 ? ' disabled' : '') + '>Vender 1</button>'
            + '<button class="btn btn-sm btn-outline-secondary" onclick="abrirModalRevenda(' + p.id + ')">Editar</button></div></div></div>';
    }).join('');
}

// ---------- Saldo geral informado pela pessoa ----------
function abrirSaldoGeral() {
    if (!verificarAcesso()) return;
    const sg = dados.config.saldoGeral, manual = !!(sg && typeof sg.valor === 'number');
    setCampo('saldo-valor', manual ? fmtMoeda(Math.abs(sg.valor)) : ''); document.getElementById('saldo-neg').checked = manual && sg.valor < 0;
    document.getElementById('btn-saldo-auto').classList.toggle('d-none', !manual);
    mostrarModal('modalSaldoGeral');
}
function salvarSaldoGeral() {
    if (!verificarAcesso()) return;
    if (!campo('saldo-valor').trim()) return erro('Informe o valor do saldo geral.');
    const v = lerMoeda('saldo-valor') * (document.getElementById('saldo-neg').checked ? -1 : 1);
    dados.config.saldoGeral = { valor: arred(v), em: hojeISO(), base: arred(acumuladoAte(hojeISO().substring(0, 7))) };
    salvarERender(); ocultarModal('modalSaldoGeral'); avisar('Saldo geral atualizado');
}
function saldoGeralAutomatico() { delete dados.config.saldoGeral; salvarERender(); ocultarModal('modalSaldoGeral'); avisar('Saldo geral voltou ao cálculo automático'); }

// ---------- Pagar cartão: pagamento personalizado (sem abrir fatura por fatura) ----------
let _pagCartaoId = null;
function _faturasParaPagar(card) { // faturas com valor da SUA parte em aberto, da mais antiga para a mais nova
    const hojeYm = hojeISO().substring(0, 7), meus = todasComprasCartao(card).filter(i => !i.c.emprestado), out = []; if (!meus.length) return out;
    const ini = meus.map(i => mesFatura(card, i.c)).sort()[0], fim = ymAdd(hojeYm, 24);
    for (let F = ini, k = 0; F <= fim && k < 240; F = ymAdd(F, 1), k++) {
        const itens = itensFatura(card, F).filter(i => !i.c.emprestado).map(i => ({ i, falta: arred(saldoItemFatura(card, i, F, false)) })).filter(x => x.falta > 0.004);
        if (itens.length) out.push({ F, pag: mesPagamento(card, F), itens, total: arred(itens.reduce((s, x) => s + x.falta, 0)) });
    }
    return out;
}
function _planoPagCartao(card, valor) { // distribui o valor: faturas mais antigas primeiro; depois parcelas futuras (antecipação)
    const hojeYm = hojeISO().substring(0, 7), fats = _faturasParaPagar(card), aplic = []; let rem = arred(valor);
    const passar = (lista, soCompra) => lista.forEach(f => f.itens.forEach(it => {
        if (rem <= 0.004) return; const fixo = it.i.c.fixa || it.i.c.mov;
        if (fixo) { if (soCompra || rem + 0.004 < it.falta) return; aplic.push({ F: f.F, i: it.i, valor: it.falta, fixo: true }); rem = arred(rem - it.falta); return; }
        const v = Math.min(rem, it.falta); aplic.push({ F: f.F, i: it.i, valor: arred(v), fixo: false }); rem = arred(rem - v);
    }));
    passar(fats.filter(f => f.pag <= hojeYm), false); passar(fats.filter(f => f.pag > hojeYm), true);
    return { aplic, resto: rem, fats };
}
function _totaisPagCartao(card) {
    const hojeYm = hojeISO().substring(0, 7), fats = _faturasParaPagar(card), soma = l => arred(l.reduce((s, f) => s + f.total, 0));
    const futuras = fats.filter(f => f.pag > hojeYm).map(f => ({ total: arred(f.itens.filter(x => !(x.i.c.fixa || x.i.c.mov)).reduce((s, x) => s + x.falta, 0)) }));
    const atual = soma(fats.filter(f => f.pag === hojeYm)), vencidas = soma(fats.filter(f => f.pag < hojeYm));
    return { vencidas, atual, ate: arred(vencidas + atual), tudo: arred(vencidas + atual + soma(futuras)) };
}
function _historicoPagCartao(card) { // pagamentos personalizados (agrupados) para poder desfazer
    const g = {}, add = (pid, v, dt) => { const x = g[pid] || (g[pid] = { pid, total: 0, data: dt }); x.total = arred(x.total + v); };
    (card.compras || []).forEach(c => (c.pagamentos || []).forEach(p => { if (p.custom) add(p.custom, p.valor, p.data); }));
    Object.keys(card.fixasPagas || {}).forEach(k => { const f = card.fixasPagas[k]; if (f && f.custom) add(f.custom, 0, dataBR(f.data)); });
    return Object.values(g).sort((a, b) => b.pid - a.pid).slice(0, 5);
}
function abrirPagarCartao(id) {
    if (!verificarAcesso()) return; const card = dados.cartoes.find(c => c.id === id); if (!card) return; _pagCartaoId = id;
    const t = _totaisPagCartao(card), chip = (rot, v) => v > 0.004 ? '<button type="button" class="pc-chip" onclick="pcUsar(' + v + ')">' + rot + ' <b>' + brl(v) + '</b></button>' : '';
    modalDin('modalPagarCartao', '<div class="frm-head"><span class="frm-ic"><i class="fas fa-coins"></i></span><div class="frm-ht"><h5>Pagar cartão</h5><small>' + escaparHTML(card.nome) + ' • pague o valor que quiser</small></div><button type="button" class="frm-x" data-bs-dismiss="modal" aria-label="Fechar"><i class="fas fa-xmark"></i></button></div>'
        + '<div class="frm-body"><div class="frm-info pc-resumo"><div>Vencido: <b class="money-value ' + (t.vencidas > 0 ? 'text-danger' : '') + '">' + brl(t.vencidas) + '</b></div><div>Fatura deste mês: <b class="money-value">' + brl(t.atual) + '</b></div><div>Total em aberto (com parcelas futuras): <b class="money-value">' + brl(t.tudo) + '</b></div><small class="text-muted">Só a sua parte. O que é de outras pessoas fica separado.</small></div>'
        + '<div class="pc-chips">' + chip('Até a fatura atual', t.ate) + chip('Só a atual', t.atual) + chip('Tudo', t.tudo) + '</div>'
        + '<label class="frm-l" for="pc-valor">Valor do pagamento</label><div class="frm-money"><span>R$</span><input type="text" id="pc-valor" class="form-control" inputmode="numeric" placeholder="0,00" autocomplete="off" oninput="mascaraMoeda(event);pcPreview()"></div>'
        + '<label class="frm-l" for="pc-data">Data do pagamento</label><input type="date" id="pc-data" class="form-control" value="' + hojeISO() + '">'
        + '<div class="frm-info mt-2" id="pc-preview"></div><div id="pc-hist"></div></div>'
        + '<div class="frm-foot"><button type="button" class="frm-save" onclick="confirmarPagarCartao()"><i class="fas fa-check"></i> Registrar pagamento</button></div>', true).show();
    pcPreview(); pcHistorico();
}
function pcUsar(v) { setCampo('pc-valor', fmtMoeda(v)); pcPreview(); }
function pcPreview() {
    const el = document.getElementById('pc-preview'), card = dados.cartoes.find(c => c.id === _pagCartaoId); if (!el || !card) return; const v = lerMoeda('pc-valor');
    if (!(v > 0)) { el.innerHTML = '<span class="text-muted">Digite o valor para ver em quais faturas ele será aplicado (das mais antigas para as mais novas).</span>'; return; }
    const p = _planoPagCartao(card, v), porF = {}; p.aplic.forEach(a => { porF[a.F] = arred((porF[a.F] || 0) + a.valor); });
    const lin = Object.keys(porF).sort().map(F => { const f = p.fats.find(x => x.F === F), quita = f && porF[F] >= f.total - 0.005; return '<div class="pc-lin"><span>' + MESES_C[+F.slice(5) - 1] + '/' + F.slice(2, 4) + '</span><b class="money-value">' + brl(porF[F]) + '</b><small class="' + (quita ? 'text-success' : 'text-warning') + '">' + (quita ? 'quita a fatura' : 'pagamento parcial') + '</small></div>'; }).join('');
    el.innerHTML = p.resto > 0.009 ? '<span class="text-danger">O valor passa do total em aberto (' + brl(arred(v - p.resto)) + ').</span>' + lin : (lin || '<span class="text-muted">Nada em aberto para receber este pagamento.</span>') ;
}
function pcHistorico() {
    const el = document.getElementById('pc-hist'), card = dados.cartoes.find(c => c.id === _pagCartaoId); if (!el || !card) return; const h = _historicoPagCartao(card);
    el.innerHTML = h.length ? '<div class="pc-h"><b>Últimos pagamentos personalizados</b>' + h.map(x => '<div class="pc-hl"><span>' + (x.total > 0 ? brl(x.total) : 'Conta fixa') + ' <small class="text-muted">em ' + escaparHTML(x.data || '') + '</small></span><button type="button" onclick="desfazerPagamentoCartao(' + x.pid + ')">Desfazer</button></div>').join('') + '</div>' : '';
}
function confirmarPagarCartao() {
    if (!verificarAcesso()) return; const card = dados.cartoes.find(c => c.id === _pagCartaoId); if (!card) return;
    const valor = lerMoeda('pc-valor'), dataIso = campo('pc-data') || hojeISO();
    if (!(valor > 0)) return erro('Informe o valor do pagamento.');
    const plano = _planoPagCartao(card, valor); if (!plano.aplic.length) return erro('Não há nada em aberto neste cartão para receber esse pagamento.');
    if (plano.resto > 0.009) return erro('O valor passa do total em aberto (' + brl(arred(valor - plano.resto)) + ').');
    const pid = Date.now(), data = dataBR(dataIso), hora = horaAgora();
    plano.aplic.forEach(a => {
        const c = a.i.c;
        if (a.fixo) { card.fixasPagas = card.fixasPagas || {}; card.fixasPagas[a.F + '|' + _fixaKey(c)] = { data: dataIso, custom: pid }; }
        else (c.pagamentos = c.pagamentos || []).push({ valor: a.valor, data, hora, ym: a.F, viaFatura: true, custom: pid });
    });
    const n = new Set(plano.aplic.map(a => a.F)).size;
    salvarERender(); ocultarModal('modalPagarCartao'); avisar('Pagamento de ' + brl(valor) + ' registrado em ' + n + (n === 1 ? ' fatura' : ' faturas') + ' (mais antigas primeiro)');
}
function desfazerPagamentoCartao(pid) {
    const card = dados.cartoes.find(c => c.id === _pagCartaoId); if (!card) return;
    (card.compras || []).forEach(c => { c.pagamentos = (c.pagamentos || []).filter(p => p.custom !== pid); });
    Object.keys(card.fixasPagas || {}).forEach(k => { if (card.fixasPagas[k] && card.fixasPagas[k].custom === pid) delete card.fixasPagas[k]; });
    salvarERender(); avisar('Pagamento desfeito: as faturas voltaram ao que eram'); pcHistorico(); pcPreview();
}

// ---------- Avisos: faturas e dívidas de meses anteriores ainda em aberto ----------
function _avisosOk() { return dados.config.avisosOk || (dados.config.avisosOk = []); }
function dispensarAviso(chave) { if (!_avisosOk().includes(chave)) _avisosOk().push(chave); persistir(); renderAvisosFaturas(); renderAvisosDividas(); }
function _avisosOcultos() { return dados.config.avisosOcultos || (dados.config.avisosOcultos = {}); }
function ocultarAvisos(tipo) { // recolhe os avisos em uma barra fina; voltam sozinhos se surgir uma pendência nova
    _avisosOcultos()[tipo] = (tipo === 'fat' ? faturasEmAberto() : dividasEmAberto()).filter(x => !_avisosOk().includes(x.chave)).map(x => x.chave).sort().join(','); persistir(); renderAvisosFaturas(); renderAvisosDividas();
}
function mostrarAvisos(tipo) { delete _avisosOcultos()[tipo]; persistir(); renderAvisosFaturas(); renderAvisosDividas(); }
function _avisoMin(n, texto, tipo) { return '<button type="button" class="aviso-min" onclick="mostrarAvisos(\'' + tipo + '\')"><span>⚠️ ' + n + ' ' + texto + '</span><b>Mostrar <i class="fas fa-chevron-down"></i></b></button>'; }
function _caixaAviso(corpo, acoes, chave) {
    const tipo = chave.startsWith('fat') ? 'fat' : 'div';
    return '<div class="aviso-aberto" role="alert"><div class="aa-ic">⚠️</div><div class="aa-tx">' + corpo + '<div class="aa-bt">' + acoes + '<button type="button" class="sec ocultar" onclick="ocultarAvisos(\'' + tipo + '\')"><i class="fas fa-eye-slash"></i> Ocultar</button></div></div><button type="button" class="aa-x" onclick="dispensarAviso(\'' + chave + '\')" aria-label="Dispensar este aviso"><i class="fas fa-xmark"></i></button></div>';
}
function faturasEmAberto() { // faturas cujo mês de pagamento já passou e que ainda têm saldo
    const hoje = hojeISO().substring(0, 7), out = [];
    dados.cartoes.filter(c => c.tipo !== 'Débito').forEach(card => {
        for (let k = 13; k >= 1; k--) {
            const F = ymAdd(hoje, -k), pag = mesPagamento(card, F); if (pag >= hoje) continue;
            const itens = itensFatura(card, F).filter(i => !i.c.emprestado); if (!itens.length) continue;
            const falta = itens.reduce((s, i) => s + saldoItemFatura(card, i, F, false), 0);
            if (falta > 0.005) out.push({ card, F, pag, falta: arred(falta), chave: 'fat|' + card.id + '|' + F });
        }
    });
    return out.sort((a, b) => b.F.localeCompare(a.F));
}
function irFaturaEmAberto(cartaoId, ymPag) { setMes(ymPag); verCompras(cartaoId); }
function quitarFaturaAnterior(cartaoId, F) {
    if (!verificarAcesso()) return; const card = dados.cartoes.find(c => c.id === cartaoId); if (!card) return;
    _quitarFatura(card, F, true); salvarERender(); avisar('Fatura marcada como paga');
}
function quitarFaturasAnteriores() {
    if (!verificarAcesso()) return; const l = faturasEmAberto().filter(x => !_avisosOk().includes(x.chave)); if (!l.length) return;
    if (!confirm('Marcar ' + l.length + ' fatura(s) de meses anteriores como pagas? Nada é lançado no extrato.')) return;
    l.forEach(x => _quitarFatura(x.card, x.F, true)); salvarERender(); avisar(l.length + ' fatura(s) marcada(s) como paga(s)');
}
function renderAvisosFaturas() {
    const el = document.getElementById('aviso-faturas'); if (!el) return;
    const lista = faturasEmAberto().filter(x => !_avisosOk().includes(x.chave)), mostrar = lista.slice(0, 3);
    if (lista.length && _avisosOcultos().fat === lista.map(x => x.chave).sort().join(',')) { el.innerHTML = _avisoMin(lista.length, lista.length === 1 ? 'fatura de mês anterior em aberto' : 'faturas de meses anteriores em aberto', 'fat'); return; }
    el.innerHTML = mostrar.map(x => _caixaAviso('<b>Fatura de ' + MESES_L[+x.F.slice(5) - 1].toLowerCase() + ' do cartão ' + escaparHTML(x.card.nome) + ' ainda em aberto</b> (<span class="money-value">' + brl(x.falta) + '</span>).<br>Realize o pagamento para quitar sua dívida. Volte ao mês anterior para identificar sua dívida.',
        '<button type="button" onclick="irFaturaEmAberto(' + x.card.id + ',\'' + x.pag + '\')">Ver fatura</button><button type="button" class="sec" onclick="quitarFaturaAnterior(' + x.card.id + ',\'' + x.F + '\')">Já paguei</button>', x.chave)).join('')
        + (lista.length > 3 ? '<div class="aviso-mais">+ ' + (lista.length - 3) + ' fatura(s) anteriores em aberto</div>' : '')
        + (lista.length > 1 ? '<div class="aviso-mais"><button type="button" class="aa-todas" onclick="quitarFaturasAnteriores()">Marcar todas as ' + lista.length + ' como pagas</button></div>' : '');
}
function dividasEmAberto() { // por mês: contas/dívidas de meses já encerrados que não foram quitadas
    const hoje = hojeISO(), ymHoje = hoje.substring(0, 7), meses = {};
    const add = (M, d, v) => { if (!(v > 0.004)) return; const m = meses[M] || (meses[M] = { M, pagar: 0, receber: 0, nomes: new Set() }); m[d.tipo === 'me-devem' ? 'receber' : 'pagar'] += v; m.nomes.add(d.nome); };
    dados.dividas.forEach(d => {
        if (d.rec) {
            // só vale a partir do mês em que a dívida entrou no app (o que veio antes já foi tratado fora dele)
            const criada = d.id > 1e12 ? new Date(d.id).toISOString().substring(0, 7) : null, ini = [d.inicio ? d.inicio.substring(0, 7) : null, criada].filter(Boolean).sort().pop(); if (!ini) return;
            for (let k = 12; k >= 1; k--) { const M = ymAdd(ymHoje, -k); if (M < ini) continue; add(M, d, ocorrenciasRec(d, M).filter(o => !o.pago && o.data < hoje).reduce((s, o) => s + o.restante, 0)); }
        } else if (d.prazo && d.prazo.substring(0, 7) < ymHoje && !dados.historicoQuitados.some(x => x.id === d.id)) add(d.prazo.substring(0, 7), d, _saldoAbertoDivida(d));
    });
    return Object.values(meses).map(m => ({ ...m, nomes: [...m.nomes], chave: 'div|' + m.M })).sort((a, b) => b.M.localeCompare(a.M));
}
function irDividasEmAberto(ym) { setMes(ym); renderDividas(); }
function renderAvisosDividas() {
    const el = document.getElementById('aviso-dividas'); if (!el) return;
    const todas = dividasEmAberto().filter(x => !_avisosOk().includes(x.chave)), lista = todas.filter(x => x.M !== mesAtual), mostrar = lista.slice(0, 3);
    if (lista.length && _avisosOcultos().div === todas.map(x => x.chave).sort().join(',')) { el.innerHTML = _avisoMin(lista.length, lista.length === 1 ? 'mês anterior com dívidas em aberto' : 'meses anteriores com dívidas em aberto', 'div'); return; }
    el.innerHTML = mostrar.map(x => {
        const partes = [x.pagar > 0 ? 'a pagar <span class="money-value">' + brl(x.pagar) + '</span>' : '', x.receber > 0 ? 'a receber <span class="money-value">' + brl(x.receber) + '</span>' : ''].filter(Boolean).join(' · ');
        const nomes = x.nomes.slice(0, 3).map(escaparHTML).join(', ') + (x.nomes.length > 3 ? ' e +' + (x.nomes.length - 3) : '');
        return _caixaAviso('<b>Dívidas de ' + MESES_L[+x.M.slice(5) - 1].toLowerCase() + ' ainda em aberto</b> (' + partes + ').<br>' + nomes + '. Realize o pagamento para quitar sua dívida. Volte ao mês anterior para identificar cada dívida.',
            '<button type="button" onclick="irDividasEmAberto(\'' + x.M + '\')">Ver ' + MESES_L[+x.M.slice(5) - 1].toLowerCase() + '</button>', x.chave);
    }).join('') + (lista.length > 3 ? '<div class="aviso-mais">+ ' + (lista.length - 3) + ' mês(es) anteriores com dívidas em aberto</div>' : '');
}

/* ============================================================
   12b. MENU DO BOTÃO (+), DESFAZER, DESLIZAR E WIDGETS DA INÍCIO
   ============================================================ */
// ---------- Menu do botão + ----------
const ADD_OPCOES = [
    ['saida', 'Despesa', 'fa-arrow-trend-down', '#D62839'], ['entrada', 'Receita', 'fa-arrow-trend-up', '#10b981'],
    ['cartao', 'Compra no cartão', 'fa-credit-card', '#7a1a85'], ['divida', 'Dívida', 'fa-handshake', '#57005F'],
    ['fixa', 'Conta fixa', 'fa-rotate', '#0ea5e9'], ['meta', 'Meta', 'fa-bullseye', '#f59e0b']];
function addGridPadrao() {
    return ADD_OPCOES.map(o => '<button type="button" class="add-op" onclick="addEscolher(\'' + o[0] + '\')"><span class="add-ic" style="background:' + o[3] + '22;color:' + o[3] + '"><i class="fas ' + o[2] + '"></i></span>' + o[1] + '</button>').join('');
}
function abrirMenuAdd() {
    if (!verificarAcesso()) return;
    const m = document.getElementById('menu-add'); if (!m) return;
    document.getElementById('add-titulo').innerText = 'O que você quer lançar?';
    document.getElementById('add-grid').innerHTML = addGridPadrao();
    m.hidden = false; requestAnimationFrame(() => m.classList.add('on'));
    const p = m.querySelector('.add-op'); if (p) p.focus();
}
function fecharMenuAdd() {
    const m = document.getElementById('menu-add'); if (!m || m.hidden) return;
    m.classList.remove('on'); setTimeout(() => { if (!m.classList.contains('on')) m.hidden = true; }, 220);
}
document.addEventListener('keydown', e => { if (e.key === 'Escape') fecharMenuAdd(); });
function addEscolher(tipo) {
    if (tipo === 'cartao') return addEscolherCartao();
    fecharMenuAdd();
    if (tipo === 'saida' || tipo === 'entrada') {
        abrirModalMov(); setCampo('mov-tipo', tipo); popularCategorias(tipo, null); toggleCartaoMov();
        document.getElementById('modalMovTitulo').innerText = tipo === 'entrada' ? 'Nova Receita' : 'Nova Despesa'; mostrarModal('modalMov');
    } else if (tipo === 'divida') abrirModalDivida();
    else if (tipo === 'fixa') novaContaFixa();
    else if (tipo === 'meta') mostrarModal('modalMeta');
}
function addEscolherCartao() {
    const cs = dados.cartoes;
    if (!cs.length) { fecharMenuAdd(); erro('Cadastre um cartão para lançar compras.'); showSection('cartoes'); return; }
    if (cs.length === 1) return addCompraNoCartao(cs[0].id);
    document.getElementById('add-titulo').innerText = 'Em qual cartão?';
    document.getElementById('add-grid').innerHTML = cs.map(c => '<button type="button" class="add-op larga" onclick="addCompraNoCartao(' + c.id + ')"><span class="add-ic" style="background:' + (c.cor || '#57005F') + '22;color:' + (c.cor || '#57005F') + '"><i class="fas fa-credit-card"></i></span>' + escaparHTML(c.nome) + '</button>').join('')
        + '<button type="button" class="add-op larga" onclick="abrirMenuAdd()"><span class="add-ic"><i class="fas fa-arrow-left"></i></span>Voltar</button>';
}
function addCompraNoCartao(id) { fecharMenuAdd(); cartaoContexto = id; abrirModalCompraCartao(); }

// ---------- Aviso com "Desfazer" ----------
let _undoTimer = null;
function avisarDesfazer(msg, idLixeira) { avisarDesfazerFn(msg, () => restaurarDaLixeira(idLixeira)); }

// ---------- Deslizar o lançamento: Editar / Excluir ----------
const SW_MAX = 148; let _sw = null, _swAberto = null, _swSuprimir = false;
function swFechar(w) {
    if (!w) return; const t = w.querySelector('.trans');
    if (t) { t.style.transition = 'transform .2s'; t.style.transform = ''; }
    w.classList.remove('aberto'); if (_swAberto === w) _swAberto = null;
    setTimeout(() => { if (!w.classList.contains('aberto')) w.classList.remove('mexendo'); }, 230);
}
function swEditar(id) { swFechar(_swAberto); abrirTransacao(id); }
document.addEventListener('pointerdown', e => {
    const t = e.target.closest && e.target.closest('.sw-wrap .trans');
    if (_swAberto && (!t || t.parentNode !== _swAberto)) swFechar(_swAberto);
    if (!t || (e.pointerType === 'mouse' && e.button !== 0)) return;
    _sw = { w: t.parentNode, t, x: e.clientX, y: e.clientY, id: e.pointerId, mov: false, pos: 0, base: t.parentNode.classList.contains('aberto') ? -SW_MAX : 0 };
});
document.addEventListener('pointermove', e => {
    if (!_sw || e.pointerId !== _sw.id) return;
    const dx = e.clientX - _sw.x, dy = e.clientY - _sw.y;
    if (!_sw.mov) {
        if (Math.abs(dy) > 10 && Math.abs(dy) > Math.abs(dx)) { _sw = null; return; } // é rolagem vertical
        if (Math.abs(dx) < 8) return;
        _sw.mov = true; _sw.w.classList.add('mexendo'); _sw.t.style.transition = 'none'; try { _sw.t.setPointerCapture(e.pointerId); } catch (_) { }
    }
    _sw.pos = Math.max(-SW_MAX - 24, Math.min(0, _sw.base + dx)); _sw.t.style.transform = 'translateX(' + _sw.pos + 'px)';
});
function swSoltar(e) {
    if (!_sw || e.pointerId !== _sw.id) return; const s = _sw; _sw = null; if (!s.mov) return;
    _swSuprimir = true; setTimeout(() => { _swSuprimir = false; }, 350); // o "clique" que vem depois do arrasto não abre o lançamento
    s.t.style.transition = 'transform .2s';
    if (s.pos < -SW_MAX / 2) { if (_swAberto && _swAberto !== s.w) swFechar(_swAberto); s.t.style.transform = 'translateX(' + (-SW_MAX) + 'px)'; s.w.classList.add('aberto'); _swAberto = s.w; }
    else swFechar(s.w);
}
document.addEventListener('pointerup', swSoltar); document.addEventListener('pointercancel', swSoltar);
document.addEventListener('click', e => {
    const t = e.target.closest && e.target.closest('.sw-wrap .trans');
    if (_swSuprimir || (t && t.parentNode.classList.contains('aberto'))) { e.stopPropagation(); e.preventDefault(); if (t && !_swSuprimir) swFechar(t.parentNode); }
}, true);

// ---------- Gestos: deslizar para o lado troca de tela (abas de baixo) e de mês (topo) ----------
const ABAS_GESTO = ['inicio', 'extrato', 'cartoes', 'dividas'];
let _gx = null;
function _rolaLado(el) { // dentro de uma lista que já rola de lado (chips, tabela, gráfico), o arrasto é dela
    for (let e = el; e && e !== document.body && e !== document.documentElement; e = e.parentElement) {
        if (e.scrollWidth > e.clientWidth + 4) { const o = getComputedStyle(e).overflowX; if (o === 'auto' || o === 'scroll') return true; }
    }
    return false;
}
function _gestoBloqueado(t) {
    if (document.getElementById('splash') || document.body.classList.contains('modal-open')) return true;
    if (document.querySelector('.offcanvas.show, .modal.show')) return true;
    const ma = document.getElementById('menu-add'); if (ma && !ma.hidden) return true;
    for (const id of ['tela-login', 'tela-pin']) { const e = document.getElementById(id); if (e && getComputedStyle(e).display !== 'none' && e.offsetParent !== null) return true; }
    return !!(t.closest && t.closest('input, textarea, select, canvas, .sw-wrap, [contenteditable="true"], .dropdown-menu, .add-sheet')) || _rolaLado(t);
}
function _vibrar() { try { if (navigator.vibrate) navigator.vibrate(8); } catch (_) { } }
function _animar(sel, dir, base) {
    document.querySelectorAll(sel).forEach(e => { e.classList.remove(base + '-prox', base + '-ant'); void e.offsetWidth; e.classList.add(base + (dir > 0 ? '-prox' : '-ant')); setTimeout(() => e.classList.remove(base + '-prox', base + '-ant'), 340); });
}
function gestoAba(dir) { // dir: +1 = próxima aba (à direita), -1 = anterior
    const i = ABAS_GESTO.indexOf(_secAtual), j = i + dir; if (i < 0 || j < 0 || j >= ABAS_GESTO.length) return false;
    showSection(ABAS_GESTO[j], null, { semRender: true }); _animar('.section.active', dir, 'gst'); _vibrar(); return true;
}
function gestoMes(dir) { alterarMesNav(dir); _animar('.hero-meses, .fp-meses-row, .fx-nav > div', dir, 'gst-mes'); _vibrar(); return true; }
const _reduzMov = () => !!(window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches);
const _aparelhoFraco = () => (navigator.hardwareConcurrency && navigator.hardwareConcurrency <= 4) || (navigator.deviceMemory && navigator.deviceMemory <= 4);
const _opac = (el, v) => el.style.setProperty('opacity', String(v), 'important'); // as telas têm opacity !important no CSS
function posicionarBolhaNav() { // a "bolha" de vidro acompanha a aba ativa
    const nav = document.querySelector('.bottom-nav'), b = nav && nav.querySelector('.nav-bolha'); if (!b) return;
    const ativo = nav.querySelector('.nav-btn.active'); if (!ativo) { b.style.opacity = '0'; return; }
    const nr = nav.getBoundingClientRect(), ar = ativo.getBoundingClientRect();
    b.style.opacity = '1'; b.style.width = ar.width + 'px'; b.style.transform = 'translateX(' + (ar.left - nr.left) + 'px)';
}
function _medirNav() { // medidas da barra, feitas uma vez no começo do arrasto (evita recalcular layout a cada movimento)
    const nav = document.querySelector('.bottom-nav'); if (!nav) return null; const nr = nav.getBoundingClientRect(), btns = [...nav.querySelectorAll('.nav-btn')], i = btns.findIndex(b => b.classList.contains('active'));
    if (i < 0) return null; const pos = b => { const r = b.getBoundingClientRect(); return { x: r.left - nr.left, w: r.width }; };
    return { b: nav.querySelector('.nav-bolha'), a: pos(btns[i]), prox: btns[i + 1] ? pos(btns[i + 1]) : null, ant: btns[i - 1] ? pos(btns[i - 1]) : null };
}
function _bolhaArrasto(m, frac, dir) { // só transform: a bolha segue o dedo sem recalcular layout
    if (!m || !m.b) return; const v = dir > 0 ? m.prox : m.ant, x = m.a.x + (v ? (v.x - m.a.x) * frac : 0), w = m.a.w + (v ? (v.w - m.a.w) * frac : 0);
    m.b.style.transform = 'translateX(' + x + 'px) scaleX(' + (w / m.a.w) + ')';
}
window.addEventListener('resize', () => posicionarBolhaNav());
window.addEventListener('load', () => { posicionarBolhaNav(); setTimeout(posicionarBolhaNav, 400); });
const _ZONA_MES = '.fp-meses-row, .hero-meses, #fp-header, #inicio .main-balance-card, .fx-nav';
function _limparArrasto(g) { // devolve tudo ao normal
    if (g.main) g.main.classList.remove('gst-anim'); const nv = document.querySelector('.bottom-nav'); if (nv) nv.classList.remove('lite'); if (g.sec) { g.sec.classList.remove('gst-arrastando', 'gst-sai'); g.sec.style.cssText = ''; } const b = document.querySelector('.nav-bolha'); if (b) b.classList.remove('arrastando');
}
document.addEventListener('touchstart', e => { if (e.touches.length !== 1) { _gx = null; return; } const t = e.touches[0]; _gx = { x: t.clientX, y: t.clientY, t0: Date.now(), alvo: e.target, modo: null, dx: 0, raf: 0 }; }, { passive: true });
function _aplicarArrasto(g) { // roda no máximo uma vez por quadro (requestAnimationFrame)
    g.raf = 0; if (g.modo !== 'aba' || !g.sec) return;
    if (!_reduzMov()) g.sec.style.transform = 'translate3d(' + g.tx + 'px,0,0)'; // só transform durante o arrasto (mais leve)
    _bolhaArrasto(g.nav, g.pode ? Math.min(1, Math.abs(g.dx) / (innerWidth * 0.55)) : 0, g.dir);
}
document.addEventListener('touchmove', e => {
    const g = _gx; if (!g || g.modo === 'cancel' || e.touches.length !== 1) return;
    const t = e.touches[0], dx = t.clientX - g.x, dy = t.clientY - g.y;
    if (g.modo === null) { // ainda decidindo: é um arrasto horizontal de verdade?
        if (Math.abs(dx) < 12 && Math.abs(dy) < 12) return;
        if (Math.abs(dx) < Math.abs(dy) * 1.6 || g.x < 24 || g.x > innerWidth - 24 || !g.alvo.closest || _gestoBloqueado(g.alvo) || (window.getSelection && String(window.getSelection()))) { g.modo = 'cancel'; return; }
        if (g.alvo.closest(_ZONA_MES)) g.modo = 'mes';
        else if (ABAS_GESTO.includes(_secAtual)) {
            g.modo = 'aba'; g.sec = document.querySelector('.section.active'); g.main = g.sec && g.sec.parentElement; g.nav = _medirNav();
            if (g.main) g.main.classList.add('gst-anim'); if (_aparelhoFraco()) { const nv = document.querySelector('.bottom-nav'); if (nv) nv.classList.add('lite'); } // sem blur da barra enquanto arrasta, em aparelhos mais simples
            if (g.sec && !_reduzMov()) g.sec.classList.add('gst-arrastando'); if (g.nav && g.nav.b) g.nav.b.classList.add('arrastando');
        } else g.modo = 'cancel';
    }
    if (g.modo === 'aba') { // a tela acompanha o dedo; nas pontas ela "estica" com resistência
        const i = ABAS_GESTO.indexOf(_secAtual), dir = dx < 0 ? 1 : -1, pode = i + dir >= 0 && i + dir < ABAS_GESTO.length;
        g.dx = dx; g.dir = dir; g.pode = pode; g.tx = pode ? dx : dx * 0.22; if (!g.raf) g.raf = requestAnimationFrame(() => _aplicarArrasto(g));
    }
}, { passive: true });
document.addEventListener('touchcancel', () => { const g = _gx; _gx = null; if (g && g.modo === 'aba') _voltarSecao(g); }, { passive: true });
function _preLayout(id) { // calcula o layout da próxima tela fora do fluxo e invisível, enquanto a atual sai (o thread principal está livre nesse momento)
    const el = document.getElementById(id), main = el && el.parentElement; if (!el || innerWidth > 576) return;
    const cs = getComputedStyle(main), pl = parseFloat(cs.paddingLeft) || 0, pr = parseFloat(cs.paddingRight) || 0, r = main.getBoundingClientRect();
    el.style.cssText = 'display:block;visibility:hidden;position:absolute;top:0;left:' + (r.left + pl + window.scrollX) + 'px;width:' + (main.clientWidth - pl - pr) + 'px';
    void el.offsetHeight;
}
function _concluirTroca(g) { // a tela atual termina de sair (só transform/opacity, sem layout) e, em seguida, a próxima entra
    if (g.raf) { cancelAnimationFrame(g.raf); g.raf = 0; }
    const dir = g.dir, alvoId = ABAS_GESTO[ABAS_GESTO.indexOf(_secAtual) + dir], sec = g.sec, largura = innerWidth;
    if (g.nav && g.nav.b) g.nav.b.classList.remove('arrastando');
    if (!sec || _reduzMov()) { _limparArrasto(g); showSection(alvoId, null, { semRender: true }); _vibrar(); return; }
    sec.style.transition = 'transform .21s cubic-bezier(.4,0,.9,.6), opacity .21s linear'; sec.style.transform = 'translate3d(' + (-dir * largura * 0.5) + 'px,0,0)'; _opac(sec, 0);
    setTimeout(() => _preLayout(alvoId), 30);
    setTimeout(() => {
        const prev = document.getElementById(alvoId); if (prev) prev.style.cssText = '';
        showSection(alvoId, null, { semRender: true }); const nova = document.getElementById(alvoId); _limparArrasto(g); if (g.main) g.main.classList.add('gst-anim');
        nova.style.transition = 'none'; nova.style.transform = 'translate3d(' + (dir * largura * 0.35) + 'px,0,0)'; _opac(nova, 0); void nova.offsetWidth;
        requestAnimationFrame(() => { nova.style.transition = 'transform .42s cubic-bezier(.22,1,.36,1), opacity .30s ease-out'; nova.style.transform = 'translate3d(0,0,0)'; _opac(nova, 1); });
        _vibrar(); _animar('#fp-titulo', dir, 'gst-mes'); setTimeout(() => { nova.style.cssText = ''; if (g.main) g.main.classList.remove('gst-anim'); }, 480);
    }, 210);
}
function _voltarSecao(g) { // não passou do limite: a tela volta suavemente
    if (g.raf) { cancelAnimationFrame(g.raf); g.raf = 0; } const sec = g.sec, b = document.querySelector('.nav-bolha'); if (b) b.classList.remove('arrastando'); posicionarBolhaNav();
    if (!sec) { _limparArrasto(g); return; } sec.style.transition = 'transform .34s cubic-bezier(.22,1,.36,1), opacity .24s ease-out'; sec.style.transform = 'translate3d(0,0,0)'; _opac(sec, 1);
    setTimeout(() => _limparArrasto(g), 360);
}
document.addEventListener('touchend', e => {
    const g = _gx; _gx = null; if (!g || !e.changedTouches.length) return;
    const t = e.changedTouches[0], dx = t.clientX - g.x, dy = t.clientY - g.y, dt = Math.max(1, Date.now() - g.t0);
    if (g.modo === 'aba') { // soltou: vira de tela se arrastou o bastante ou se foi um "tapa" rápido
        const vel = Math.abs(dx) / dt; if (g.pode && (Math.abs(dx) > innerWidth * 0.26 || (Math.abs(dx) > 40 && vel > 0.45))) _concluirTroca(g); else _voltarSecao(g); return;
    }
    if (g.modo === 'cancel' || !g.alvo || !g.alvo.closest) return;
    if (Math.abs(dx) < 55 || Math.abs(dx) < Math.abs(dy) * 1.6 || dt > 900) return; // meses (e arrastos sem movimento intermediário): regras discretas
    if (g.x < 24 || g.x > innerWidth - 24 || _gestoBloqueado(g.alvo) || (window.getSelection && String(window.getSelection()))) return;
    const dir = dx < 0 ? 1 : -1;
    if (g.alvo.closest(_ZONA_MES)) { if (COM_MES.includes(_secAtual) || _secAtual === 'inicio' || _secAtual === 'aba-fixos') gestoMes(dir); return; }
    if (ABAS_GESTO.includes(_secAtual)) gestoAba(dir);
}, { passive: true });
function aquecerAbas() { // "esquenta" o layout das outras abas em momento ocioso, para a primeira troca por gesto não engasgar
    if (innerWidth > 576) return; const ids = ABAS_GESTO.filter(id => id !== _secAtual);
    const passo = () => { const id = ids.shift(); if (!id) return; _preLayout(id); const el = document.getElementById(id); if (el) el.style.cssText = ''; setTimeout(() => (window.requestIdleCallback || setTimeout)(passo), 120); };
    (window.requestIdleCallback || setTimeout)(passo);
}
function dicaGestosUmaVez() {
    if (dados.config.dicaGestos) return; dados.config.dicaGestos = true; persistir();
    avisar('Dica: deslize para o lado para trocar de tela e, no topo, para trocar de mês.');
}

// ---------- Widgets da tela Início ----------
const HOME_WIDGETS = [
    ['acoes', 'Atalhos rápidos', 'acoes-rapidas'], ['diario', 'Quanto posso gastar por dia', 'card-diario'],
    ['categorias', 'Gastos por categoria', 'wid-categorias'], ['prox', 'Próximos lançamentos', 'home-prox-wrap'], ['metas', 'Metas', 'wid-metas']];
function widgetsHome() { // ordem e visibilidade salvas; blocos novos entram no fim, ligados
    const salvo = Array.isArray(dados.config.homeWidgets) ? dados.config.homeWidgets : [], ids = HOME_WIDGETS.map(w => w[0]), out = [];
    salvo.forEach(s => { if (s && ids.includes(s.id) && !out.some(o => o.id === s.id)) out.push({ id: s.id, on: s.on !== false }); });
    ids.forEach(id => { if (!out.some(o => o.id === id)) out.push({ id, on: true }); });
    return out;
}
function aplicarWidgetsHome() {
    const sheet = document.getElementById('home-sheet'); if (!sheet) return;
    const resumo = sheet.querySelector('.finance-summary');
    widgetsHome().forEach(w => {
        const def = HOME_WIDGETS.find(x => x[0] === w.id), el = def && document.getElementById(def[2]);
        if (!el) return;
        // Atalhos ficam sempre acima do resumo financeiro.
        if (w.id === 'acoes' && resumo) sheet.insertBefore(el, resumo);
        else sheet.appendChild(el);
        el.classList.toggle('d-none', !w.on);
    });
    const p = document.getElementById('home-pers'); if (p) sheet.appendChild(p);
}
function abrirPersonalizarHome() { renderListaWidgets(); mostrarModal('modalWidgets'); }
function renderListaWidgets() {
    const L = document.getElementById('lista-widgets'); if (!L) return; const ws = widgetsHome();
    L.innerHTML = ws.map((w, i) => { const n = HOME_WIDGETS.find(x => x[0] === w.id)[1];
        return '<div class="wg-lin"><label class="wg-nome"><input type="checkbox" class="form-check-input" ' + (w.on ? 'checked' : '') + ' onchange="widgetLigar(\'' + w.id + '\',this.checked)"><span>' + n + '</span></label>'
            + '<button type="button" class="wg-b" aria-label="Subir ' + n + '" ' + (i === 0 ? 'disabled' : '') + ' onclick="widgetMover(\'' + w.id + '\',-1)"><i class="fas fa-chevron-up"></i></button>'
            + '<button type="button" class="wg-b" aria-label="Descer ' + n + '" ' + (i === ws.length - 1 ? 'disabled' : '') + ' onclick="widgetMover(\'' + w.id + '\',1)"><i class="fas fa-chevron-down"></i></button></div>'; }).join('');
}
function _salvarWidgets(ws, lista) { dados.config.homeWidgets = ws; persistir(); aplicarWidgetsHome(); if (lista) renderListaWidgets(); }
function widgetLigar(id, on) { const ws = widgetsHome(); ws.find(w => w.id === id).on = on; _salvarWidgets(ws, false); }
function widgetMover(id, d) { const ws = widgetsHome(), i = ws.findIndex(w => w.id === id), j = i + d; if (j < 0 || j >= ws.length) return; [ws[i], ws[j]] = [ws[j], ws[i]]; _salvarWidgets(ws, true); }
function resetarWidgets() { delete dados.config.homeWidgets; persistir(); aplicarWidgetsHome(); renderListaWidgets(); }
let _catModo = 'saida';
const CAT_CORES = ['#E5383B', '#16A34A', '#F5B700', '#2563EB', '#F97316', '#8B5CF6', '#14B8A6', '#9CA3AF'];
function setCatModo(m) { _catModo = m; renderWidgetCategorias(); }
function abrirCategoria(c) { filtrarBusca(c); const i = document.getElementById('busca-extrato'); if (i) i.value = c; showSection('extrato'); }
function _totaisCat(periodo, tipo) { // periodo: 'AAAA-MM' (mês) ou 'AAAA-MM-DD' (dia)
    const o = {}; let t = 0;
    movimentosDiaADia(periodo.slice(0, 7)).filter(m => m.data.startsWith(periodo) && (tipo === 'entrada' ? m.tipo === 'entrada' : m.tipo === 'saida')).forEach(m => { const c = m.cat || 'Outros'; const v = Number(m.valor) || 0; o[c] = (o[c] || 0) + v; t += v; });
    return { o, t };
}
function brlCurto(v) { return v >= 1e6 ? 'R$ ' + (v / 1e6).toFixed(1).replace('.', ',') + ' mi' : v >= 1e4 ? 'R$ ' + Math.round(v / 1000) + ' mil' : 'R$ ' + Math.round(v).toLocaleString('pt-BR'); }
let _chartHomeCategorias = null;
function renderWidgetCategorias() {
    const el = document.getElementById('wid-categorias'); if (!el) return;
    const ym = _mesSel(), dia = diaAtual && diaAtual.startsWith(ym) ? diaAtual : '', per = dia || ym, gasto = _catModo !== 'entrada';
    const cur = _totaisCat(per, _catModo);
    const prev = dia ? null : _totaisCat(ymAdd(ym, -1), _catModo), mPrev = MESES_C[(+ym.slice(5) + 10) % 12].toLowerCase();
    const varHtml = (a, b) => {
        if (!prev || !(prev.t > 0)) return ''; if (!(b > 0)) return a > 0 ? '<span class="cat-var novo">novo</span>' : '';
        const p = Math.round((a - b) / b * 100); if (p === 0) return '<span class="cat-var igual">= igual</span>';
        const bom = gasto ? p < 0 : p > 0; return '<span class="cat-var ' + (bom ? 'bom' : 'ruim') + '">' + (p > 0 ? '▲' : '▼') + ' ' + Math.abs(p) + '%</span>';
    };
    const seg = '';
    const cab = '<div class="home-sec-head"><h6>Gastos do dia a dia</h6><small onclick="showSection(\'aba-graficos\')">Ver gráficos</small></div>';
    const ks = Object.keys(cur.o).sort((a, b) => cur.o[b] - cur.o[a]);
    if (!ks.length) { el.innerHTML = cab + '<div class="cat-box">' + seg + '<div class="cat-vazio">' + (gasto ? 'Nenhum gasto' : 'Nenhuma receita') + (dia ? ' neste dia.' : ' neste mês.') + '</div></div>'; return; }
    const todas = ks.map(k => ({ nome: k, v: cur.o[k], cor: '#57005F' }));
    const topo = todas[0], pTopo = Math.round(topo.v / cur.t * 100), vt = varHtml(cur.t, prev ? prev.t : 0);
    const stats = '<div class="cat-trend-head"><div><span class="cat-lbl">Total ' + (gasto ? 'gasto' : 'recebido') + '</span><b class="cat-tot money-value">' + brl(cur.t) + '</b></div>'
        + (vt ? '<span class="cat-cmp">' + vt + ' <small>vs ' + mPrev + '</small></span>' : '')
        + '<span class="cat-maior">Maior categoria: <b>' + escaparHTML(topo.nome) + '</b> · ' + pTopo + '%</span></div>';
    const chartId = 'chart-home-categorias';
    const grafico = '<div class="cat-trend-chart"><canvas id="' + chartId + '" aria-label="Evolução diária de ' + (gasto ? 'gastos' : 'recebimentos') + ' no mês"></canvas></div>';
    const linhasHtml = todas.map(l => {
        const p = l.v / cur.t * 100, pt = p < 1 ? '<1%' : Math.round(p) + '%', v = varHtml(l.v, prev ? prev.o[l.nome] || 0 : 0);
        return '<button type="button" class="cat-row" onclick="abrirCategoria(' + JSON.stringify(l.nome).replace(/"/g, '&quot;') + ')" aria-label="Ver lançamentos de ' + escaparHTML(l.nome) + '"><span class="cat-ic" style="background:' + l.cor + '24;color:' + l.cor + '"><i class="fas ' + iconeCat(l.nome)[0] + '"></i></span><span class="cat-mid"><span class="cat-nm">' + escaparHTML(l.nome) + '</span><span class="cat-bar"><i style="width:' + Math.max(2, p).toFixed(1) + '%;background:#d62839' + '"></i></span></span>'
            + '<span class="cat-vl"><b class="money-value">' + brl(l.v) + '</b><small>' + pt + (v ? ' · ' + v : '') + '</small></span></button>';
    }).join('');
    const mais = todas.length - 4;
    el.innerHTML = cab + '<div class="cat-box">' + seg + stats + grafico + '<div class="cat-lista' + (mais > 0 ? ' cat-scroll' : '') + '"' + (mais > 0 ? ' onscroll="this.nextElementSibling.classList.toggle(\'fim\', this.scrollTop + this.clientHeight >= this.scrollHeight - 6)"' : '') + '>' + linhasHtml + '</div>'
        + (mais > 0 ? '<div class="cat-mais"><i class="fas fa-angles-down"></i> Role para ver mais ' + mais + (mais === 1 ? ' categoria' : ' categorias') + '</div>' : '') + '</div>';
    const canvas = document.getElementById(chartId);
    if (_chartHomeCategorias && _chartHomeCategorias.destroy) _chartHomeCategorias.destroy();
    if (canvas && typeof Chart !== 'undefined') {
        const [ano, mes] = ym.split('-').map(Number), dias = new Date(ano, mes, 0).getDate();
        const valores = Array(dias).fill(0);
        movimentosDiaADia(ym).filter(m => m.tipo === 'saida').forEach(m => {
            const d = Number(m.data.slice(8, 10)); if (d >= 1 && d <= dias) valores[d - 1] += Number(m.valor) || 0;
        });
        _chartHomeCategorias = new Chart(canvas, { type: 'line', data: { labels: valores.map((_, i) => String(i + 1)), datasets: [{ label: 'Gastos do dia a dia', data: valores, borderColor: '#d62839', backgroundColor: 'rgba(214,40,57,.12)', fill: true, tension: .35, borderWidth: 2.5, pointRadius: 2, pointHoverRadius: 5 }] }, options: { responsive: true, maintainAspectRatio: false, interaction: { intersect: false, mode: 'index' }, plugins: { legend: { display: false } }, scales: { x: { grid: { display: false }, ticks: { maxTicksLimit: 8 } }, y: { beginAtZero: true, ticks: { callback: v => 'R$ ' + Number(v).toLocaleString('pt-BR') } } } } });
    }
}
function _fxMini(x) {
    const ent = x.tipo === 'entrada', hoje = hojeISO(), atr = !x.pago && !ent && x.venc < hoje, dm = s => dataBR(s).slice(0, 5), card = x.cartaoId ? dados.cartoes.find(c => c.id === x.cartaoId) : null;
    const sub = x.pago ? (ent ? 'Recebida' : 'Paga') + (x.pagoEm ? ' em ' + dm(x.pagoEm) : '') : atr ? '<span class="text-danger fw-bold">Atrasada desde ' + dm(x.venc) + '</span>' : 'Vence ' + dm(x.venc);
    return '<div class="fxm-row' + (x.pago ? ' pago' : '') + (atr ? ' atrasada' : '') + '"><span class="fxm-icon"><i class="fas fa-repeat"></i></span><div class="fxm-mid"><b>' + escaparHTML(x.desc) + '</b><small>' + sub + ' · ' + (card ? 'Cartão ' + escaparHTML(card.nome) : (x.forma ? escaparHTML(x.forma) : (ent ? 'Receita' : 'Conta fixa'))) + '</small></div>'
        + '<div class="fxm-dir"><b class="money-value ' + (ent ? 'text-success' : 'text-danger') + '">' + (ent ? '' : '-') + brl(x.valor) + '</b>' + _fxPill(x, true) + '</div></div>';
}
function htmlFixosPrevia(ym) { // prévia das contas fixas do mês: 4 visíveis, o resto rola
    const linhas = fixosDoMes(ym).filter(x => !x.previsto); if (!linhas.length) return '';
    const desp = linhas.filter(x => x.tipo !== 'entrada'), pagas = desp.filter(x => x.pago), atras = desp.filter(x => !x.pago && x.venc < hojeISO()), pend = arred(desp.filter(x => !x.pago).reduce((s, x) => s + x.valor, 0));
    const ordem = linhas.slice().sort((a, b) => (a.pago - b.pago) || a.venc.localeCompare(b.venc) || a.desc.localeCompare(b.desc)), mais = ordem.length - 4;
    return '<div class="home-sec-head"><h6>Contas fixas</h6><small onclick="showSection(\'aba-fixos\')">Ver tudo</small></div><div class="fxm-box"><div class="fxm-res"><span>' + pagas.length + ' de ' + desp.length + ' pagas' + (atras.length ? ' · <b class="text-danger">' + atras.length + (atras.length === 1 ? ' atrasada' : ' atrasadas') + '</b>' : '') + '</span><span>Pendente <b class="money-value">' + brl(pend) + '</b></span></div>'
        + '<div class="fxm-lista' + (mais > 0 ? ' fxm-scroll' : '') + '"' + (mais > 0 ? ' onscroll="this.nextElementSibling.classList.toggle(\'fim\', this.scrollTop + this.clientHeight >= this.scrollHeight - 6)"' : '') + '>' + ordem.map(_fxMini).join('') + '</div>'
        + (mais > 0 ? '<div class="fxm-mais"><i class="fas fa-angles-down"></i> Role para ver mais ' + mais + (mais === 1 ? ' conta' : ' contas') + '</div>' : '') + '</div>';
}
function renderWidgetMetas() {
    const el = document.getElementById('wid-metas'); if (!el) return;
    if (!dados.metas.length) { el.innerHTML = ''; return; }
    el.innerHTML = '<div class="home-sec-head"><h6>Metas</h6><small onclick="showSection(\'metas\')">Ver todas</small></div>' + dados.metas.slice(0, 3).map(m => {
        const p = m.objetivo > 0 ? Math.min(100, Math.round(m.guardado / m.objetivo * 100)) : 0;
        return '<button type="button" class="meta-mini" onclick="showSection(\'metas\')"><span class="mm-top"><b>' + escaparHTML(m.nome) + '</b><span>' + p + '%</span></span><span class="mm-barra"><span style="width:' + p + '%"></span></span></button>'; }).join('');
}

/* ============================================================
   13. INÍCIO, RESUMO, GRÁFICOS E ANÁLISES
   ============================================================ */
const TELAS_EXTRAS = ['compras-cartao', 'lixeira', 'aba-graficos', 'aba-anual', 'aba-orcamento', 'aba-fixos', 'aba-previsao', 'aba-comparar', 'aba-quitar', 'aba-clientes'];
function renderTudo() {
    renderResumo(); renderExtrato(); renderCartoes(); renderDividas(); renderMetas(); renderizarNotas(); renderRevenda(); renderClientes();
    if (TELAS_EXTRAS.includes(_secAtual) && RENDER_DA_TELA[_secAtual]) RENDER_DA_TELA[_secAtual]();
    atualizarTopo();
}

// ---------- Saldos ----------
function saldoMesDe(ym) {
    let e = 0, s = 0;
    efetivosDe(ym).filter(m => m.data && m.data.startsWith(ym)).forEach(m => { if (m.tipo === 'entrada') e += m.valor; else s += m.valor; });
    return { e, s };
}
function saldoDiaDe(dia) {
    let e = 0, s = 0;
    efetivosDe(dia.slice(0, 7)).filter(m => m.data === dia).forEach(m => { if (m.tipo === 'entrada') e += m.valor; else s += m.valor; });
    return { e, s };
}
function acumuladoAte(ym) {
    const datas = dados.movs.map(m => m.data && m.data.substring(0, 7)).filter(Boolean).sort(); let a = 0;
    if (datas.length) for (let c = datas[0]; c <= ym; c = ymAdd(c, 1)) { const r = saldoMesDe(c); a += r.e - r.s; }
    return a;
}

function renderResumo() {
    const elSaldo = document.getElementById('txt-saldo-geral'); if (!elSaldo) return;
    const ym = _mesSel(), dia = diaAtual && diaAtual.startsWith(ym) ? diaAtual : '', hoje = hojeISO(), ymHoje = hoje.substring(0, 7);
    const rm = saldoMesDe(ym), rd = dia ? saldoDiaDe(dia) : rm;
    const saldo = rm.e - rm.s;          // (usado só pelo "quanto posso gastar por dia")
    const sg = dados.config.saldoGeral, manual = !!(sg && typeof sg.valor === 'number');
    if (manual && typeof sg.base !== 'number') { sg.base = arred(acumuladoAte(ymHoje)); persistir(); }
    const geral = manual ? arred(sg.valor + acumuladoAte(ymHoje) - sg.base) : acumuladoAte(ym); // saldo geral: o valor que a pessoa informou; sem isso, soma dos lançamentos
    elSaldo.innerText = brl(geral); elSaldo.classList.toggle('neg', geral < 0); elSaldo.classList.toggle('saldo-negativo', geral < 0);
    const [aa, mm] = ym.split('-').map(Number), rot = MESES_C[mm - 1] + '/' + String(aa).slice(2);
    const lb = document.querySelector('.saldo-label'); if (lb && lb.lastChild) lb.lastChild.nodeValue = manual || ym === ymHoje ? 'Saldo geral' : ym < ymHoje ? 'Saldo geral até ' + rot : 'Saldo geral previsto até ' + rot;
    const ent = document.getElementById('txt-entradas'), sai = document.getElementById('txt-saidas');
    if (ent) ent.innerText = brl(rd.e);
    if (sai) sai.innerText = '- ' + brl(rd.s);
    const le = document.getElementById('lbl-entradas'), ls = document.getElementById('lbl-saidas');
    if (le) le.innerText = dia ? 'Recebido no dia' : 'Recebido no mês'; if (ls) ls.innerText = dia ? 'Gasto no dia' : 'Gasto no mês';
    const ac = document.getElementById('txt-saldo-acum'); // saldo do mês: o que entrou no mês escolhido
    if (ac) ac.innerHTML = (dia ? '<span>Entrou no dia ' + dataBR(dia).slice(0, 5) + ': <b class="money-value">' + brl(rd.e) + '</b></span>' : '') + '<span>Saldo do mês: <b class="money-value">' + brl(rm.e) + '</b></span>';
    // quanto posso gastar por dia (só no mês corrente)
    const d = document.getElementById('card-diario'), info = document.getElementById('diario-info');
    if (d && info) {
        const hoje = new Date();
        if (hojeISO().substring(0, 7) !== ym || dia) d.style.display = 'none';
        else {
            const restam = new Date(hoje.getFullYear(), hoje.getMonth() + 1, 0).getDate() - hoje.getDate() + 1;
            d.style.display = '';
            info.innerHTML = saldo > 0
                ? '<div class="diario-resumo"><span class="diario-pill money-value">' + brl(saldo / restam) + '</span><span>por dia</span></div><small class="text-muted">Restam ' + restam + ' dia(s) e ' + brl(saldo) + ' livres no mês (já descontadas faturas e fixos lançados).</small>'
                : '<div class="fw-bold text-danger">Sem saldo livre no mês</div><small class="text-muted">As despesas já superam as receitas lançadas.</small>';
        }
    }
    renderHome();
}

// ---------- Início ----------
function sequenciaDias() { // dias seguidos com pelo menos 1 lançamento
    const s = new Set(dados.movs.map(m => m.data)), d = new Date(); let n = 0;
    if (!s.has(hojeISO())) d.setDate(d.getDate() - 1);
    for (;;) { if (!s.has(isoDe(d))) break; n++; d.setDate(d.getDate() - 1); }
    return n;
}
function mudarAbaDivida(a) { const b = document.querySelector('#pills-tab button[data-bs-target="#aba-' + a + '"]'); if (b) b.click(); }
document.addEventListener('shown.bs.tab', e => { // os cartões A pagar / A receber acompanham a aba aberta
    const t = e.target.getAttribute('data-bs-target'); if (!t || !t.startsWith('#aba-')) return;
    document.querySelectorAll('.dv-tab').forEach(x => x.classList.toggle('active', '#aba-' + x.dataset.aba === t));
});
function toggleDiario() { const d = document.getElementById('card-diario'); if (d) d.classList.toggle('aberto'); }
const _dm = s => s.substring(8, 10) + '/' + s.substring(5, 7);

function proximos() { // fixos, parcelas/dívidas e faturas dos próximos 35 dias
    const hoje = hojeISO(), lim = new Date(); lim.setDate(lim.getDate() + 35); const limS = isoDe(lim), out = [];
    fixosAtivos().forEach(t => {
        const dia = parseInt(t.data.substring(8, 10));
        for (let i = 0; i <= 1; i++) {
            const ym = ymAdd(hoje.substring(0, 7), i), [a, mm] = ym.split('-').map(Number), dt = ym + '-' + String(Math.min(dia, new Date(a, mm, 0).getDate())).padStart(2, '0');
            if (dt >= hoje && dt <= limS) out.push({ data: dt, titulo: t.desc, sub: t.cat + ' | Recorrência', valor: t.valor, tipo: t.tipo, ic: iconeCat(t.cat) });
        }
    });
    dados.dividas.filter(d => ehAgenda(d)).forEach(d => { // cobrança diária: um cartão só, com o que está em atraso
        const rs = resumoDiaria(d), prox = rs.abertas[0]; if (!prox || prox.data > limS) return;
        out.push({ data: prox.data, titulo: d.nome, sub: (d.tipo === 'eu-devo' ? 'A pagar' : 'A receber') + (ehSemanal(d) ? ' | Semanal' : ' | Diária') + (rs.atrasadas.length ? ' • ' + rs.atrasadas.length + ' em atraso' : ''), valor: rs.atrasadas.length ? rs.atrasado : d.valor, tipo: d.tipo === 'eu-devo' ? 'saida' : 'entrada', ic: ['fa-handshake', '#57005F'], atrasada: prox.data < hoje, dividas: 1 });
    });
    dados.dividas.filter(d => d.rec && !ehAgenda(d)).forEach(d => {
        for (let i = 0; i <= 1; i++) ocorrenciasRec(d, ymAdd(hoje.substring(0, 7), i)).forEach(o => {
            if (o.pago || o.data > limS || (o.data < hoje && i > 0)) return;
            out.push({ data: o.data, titulo: d.nome, sub: (d.tipo === 'eu-devo' ? 'A pagar' : 'A receber') + ' | Recorrente', valor: d.valor, tipo: d.tipo === 'eu-devo' ? 'saida' : 'entrada', ic: ['fa-handshake', '#57005F'], atrasada: o.data < hoje, dividas: 1 });
        });
    });
    dados.dividas.filter(d => !d.rec).forEach(d => {
        if (!d.prazo || d.prazo > limS) return; const parc = (d.parcelas || 1) > 1;
        out.push({ data: d.prazo, titulo: d.nome, sub: (d.tipo === 'eu-devo' ? 'A pagar' : 'A receber') + (parc ? ' | Parcela ' + ((d.pagas || 0) + 1) + '/' + d.parcelas : ' | Dívida'), valor: parc ? (d.valorParcela || d.valor) : d.valor, tipo: d.tipo === 'eu-devo' ? 'saida' : 'entrada', ic: ['fa-handshake', '#57005F'], atrasada: d.prazo < hoje, dividas: 1 });
    });
    dados.cartoes.forEach(c => {
        if (c.tipo === 'Débito' || !parseInt(c.vence)) return;
        const v = String(parseInt(c.vence)).padStart(2, '0'); let ym = hoje.substring(0, 7); if (ym + '-' + v < hoje) ym = ymAdd(ym, 1);
        const dt = ym + '-' + v; if (dt > limS) return;
        const F = ymFat(c, ym), t = itensFatura(c, F).filter(i => !i.c.emprestado).reduce((s, i) => s + saldoItemFatura(c, i, F, false), 0);
        if (t > 0.004) out.push({ data: dt, titulo: 'Fatura ' + c.nome, sub: 'Cartão | Fatura', valor: t, tipo: 'saida', ic: ['fa-credit-card', c.cor || '#57005F'], cartao: c.id });
    });
    return out.sort((a, b) => a.data.localeCompare(b.data)).slice(0, 10);
}
function linhasRecentes(n) { // "Últimas transações" do mês (Início e Extrato)
    const ym = mesAtual, tr = efetivos().filter(x => x.data && (diaAtual ? x.data === diaAtual : x.data.startsWith(ym)) && !x.virtual && !x.cartaoId && !x.idRelacionado).sort(ordemMov).slice(0, n); // sem cartão/fatura: isso fica no Extrato
    return tr.map(x => linhaTransacao(x, false)).join('') || '<div class="text-center text-muted py-4 small">Nenhuma transação neste mês.<br>Toque em <b>＋</b> para lançar a primeira.</div>';
}
function pendentesDoMes(ym) { // fonte única dos totais e das listas do resumo
    const p = { cartoes: [], emprestados: [], fixas: [], dividas: [] };
    const add = (l, desc, info, valor) => { if (Number(valor) > 0.004) l.push({ desc, info, valor: Number(valor) }); };
    (dados.cartoes || []).filter(c => c.tipo !== 'Débito').forEach(c => {
        const F = ymFat(c, ym);
        itensFatura(c, F).forEach(i => {
            const x = i.c || {}, info = [c.nome, i.info, x.fixa ? 'Fixa' : '', x.emprestado ? x.pessoa : ''].filter(Boolean).join(' • ');
            if (x.emprestado) add(p.emprestados, x.desc, info, (Number(i.valor) || 0) - (x.mov ? 0 : _pagoNaParcela(x, F)));
            else add(p.cartoes, x.desc, info, saldoItemFatura(c, i, F));
        });
    });
    fixosDoMes(ym).filter(x => x.tipo !== 'entrada' && !x.pago && !dados.cartoes.some(c => c.id === x.cartaoId && c.tipo !== 'Débito'))
        .forEach(x => add(p.fixas, x.desc, 'Conta fixa • dia ' + x.dia, x.valor));
    (dados.dividas || []).filter(d => d.tipo === 'eu-devo').forEach(d => add(d.rec && !ehAgenda(d) ? p.fixas : p.dividas, d.nome, 'Dívida', devidoNoMes(d, ym)));
    return p;
}
function abrirLista(tipo) {
    if (!verificarAcesso()) return;
    const ym = _mesSel(), p = pendentesDoMes(ym), mes = m => MESES_L[Number(m.substring(5, 7)) - 1] + ' ' + m.substring(0, 4);
    const linha = x => '<div class="d-flex justify-content-between gap-2 py-2 border-bottom"><div><div>' + escaparHTML(x.desc || '') + '</div><small class="text-muted">' + escaparHTML(x.info || '') + '</small></div><b class="money-value text-nowrap">' + brl(x.valor) + '</b></div>';
    const secao = (t, l) => l.length ? '<div class="d-flex justify-content-between fw-bold border-bottom py-2 mt-2"><span>' + t + '</span><span class="money-value">' + brl(l.reduce((s, x) => s + x.valor, 0)) + '</span></div>' + l.map(linha).join('') : '';
    let titulo, corpo;
    if (tipo === 'falta') {
        titulo = 'Falta pagar';
        corpo = secao('Seus cartões', p.cartoes) + secao('Cartões emprestados', p.emprestados) + secao('Contas fixas', p.fixas) + secao('Dívidas', p.dividas);
    } else {
        const emp = tipo === 'emprestados', todas = [];
        titulo = emp ? 'Compras emprestadas' : 'Minhas compras';
        dados.cartoes.forEach(card => {
            (card.compras || []).filter(c => !!c.emprestado === emp).forEach(c => {
                const pago = (c.pagamentos || []).reduce((s, g) => s + (Number(g.valor) || 0), 0);
                todas.push({ data: c.data || '', desc: c.desc, valor: c.valorTotal, info: [card.nome, emp ? c.pessoa : '', c.fixa ? 'Fixa mensal' : c.parcelas > 1 ? c.parcelas + 'x' : 'À vista', !c.fixa && pago >= c.valorTotal - 0.01 ? 'Quitada' : ''].filter(Boolean).join(' • ') });
            });
            if (!emp && card.tipo !== 'Débito') dados.movs.filter(m => m.cartaoId === card.id && m.tipo === 'saida' && !m.idRelacionado).forEach(m => todas.push({ data: m.data || '', desc: m.desc, valor: m.valor, info: card.nome + (m.fixo ? ' • Fixa' : '') }));
        });
        todas.sort((a, b) => b.data.localeCompare(a.data));
        const meses = {};
        todas.forEach(x => { x.info = x.data.split('-').reverse().join('/') + ' • ' + x.info; (meses[x.data.substring(0, 7)] = meses[x.data.substring(0, 7)] || []).push(x); });
        corpo = secao('Falta pagar em ' + mes(ym), emp ? p.emprestados : p.cartoes)
            + '<h6 class="mt-4 mb-0">Histórico de todas as compras</h6>' + Object.keys(meses).map(m => secao(m ? mes(m) : 'Sem data', meses[m])).join('');
    }
    modalDin('modalHistorico', '<div class="frm-head"><span class="frm-ic"><i class="fas fa-list"></i></span><div class="frm-ht"><h5>' + titulo + '</h5><small>' + mes(ym) + '</small></div><button type="button" class="btn-close" data-bs-dismiss="modal" aria-label="Fechar"></button></div><div class="frm-body" style="max-height:65vh;overflow-y:auto">' + (corpo || '<div class="text-center text-muted py-3">Nada pendente neste mês.</div>') + '</div>', true).show();
}
function renderResumoFinanceiro() {
    const ym = _mesSel();
    const setMoney = (id, value, sentido) => {
        const el = document.getElementById(id), card = el ? el.closest('.finance-card') : null;
        const n = Math.max(0, arred(Number(value) || 0));
        if (el) el.innerText = brl(n);
        if (card) {
            card.classList.remove('is-positive', 'is-negative', 'is-neutral');
            card.classList.add(n <= 0 ? 'is-neutral' : (sentido === 'positive' ? 'is-positive' : 'is-negative'));
        }
    };
    const movimentosMes = movimentosDiaADia(ym);
    const recebimentos = movimentosMes.filter(m => m.tipo === 'entrada').reduce((s, m) => s + (Number(m.valor) || 0), 0);
    const gastosDiaADia = movimentosMes.filter(m => m.tipo === 'saida' && !(m.fixo && !m.pago)).reduce((s, m) => s + (Number(m.valor) || 0), 0);
    const debts = dados.dividas || [];
    const receber = debts.filter(d => d.tipo === 'me-devem').reduce((s, d) => s + devidoNoMes(d, ym), 0);

    const fixasDividas = debts.filter(d => d.tipo === 'eu-devo' && d.rec && !ehAgenda(d))
        .reduce((s, d) => s + ocorrenciasRec(d, ym).reduce((a, o) => a + (Number(o.restante) || 0), 0), 0);
    const linhasFixas = typeof fixosDoMes === 'function' ? fixosDoMes(ym) : [];
    const fixasExtratoPendentes = linhasFixas.filter(x => x.tipo !== 'entrada' && !x.pago && !dados.cartoes.some(c => c.id === x.cartaoId && c.tipo !== 'Débito'))
        .reduce((s, x) => s + (Number(x.valor) || 0), 0);
    const fixas = fixasDividas + fixasExtratoPendentes;

    const pagamentoNoMes = data => {
        if (!data) return false;
        if (/^\d{4}-\d{2}-\d{2}$/.test(data)) return data.startsWith(ym);
        const m = String(data).match(/^(\d{2})\/(\d{2})\/(\d{4})$/);
        return !!m && (m[3] + '-' + m[2]) === ym;
    };
    const realizado = historicoPagamentos().filter(p => p.data.startsWith(ym)).reduce((t, p) => t + p.valor, 0);

    const pend = pendentesDoMes(ym), total = l => l.reduce((t, x) => t + x.valor, 0);
    const cartoesMes = total(pend.cartoes), emprestadosMes = total(pend.emprestados);
    const outrasDividas = debts.filter(d => d.tipo === 'eu-devo' && !(d.rec && !ehAgenda(d))).reduce((s, d) => s + devidoNoMes(d, ym), 0);
    const faltaPagar = cartoesMes + emprestadosMes + fixas + outrasDividas;
    setMoney('sum-gastos', gastosDiaADia, 'negative');
    setMoney('sum-recebimentos', recebimentos, 'positive');
    setMoney('sum-a-receber', receber, 'positive');
    setMoney('sum-realizado', realizado, 'positive');
    setMoney('sum-falta-pagar', faltaPagar, 'negative');
    setMoney('sum-contas-fixas', fixas, 'negative');
    setMoney('sum-dividas-cartoes', cartoesMes, 'negative');
    setMoney('sum-cartoes-emprestados', emprestadosMes, 'negative');
    const FH = document.getElementById('home-fixas');
    if (FH) FH.innerHTML = htmlFixosPrevia(ym);
    const periodo = document.getElementById('finance-summary-period');
    if (periodo) periodo.innerText = MESES_C[Number(ym.slice(5)) - 1] + '/' + ym.slice(2, 4);
}
function definirModoVisual(modo) {
    if (!['auto', 'mobile', 'desktop'].includes(modo)) modo = 'auto';
    dados.config.modoVisual = modo;
    aplicarModoVisual();
    persistir();
}
function aplicarModoVisual() {
    const modo = (dados.config && dados.config.modoVisual) || 'auto';
    const desktop = modo === 'desktop' || (modo === 'auto' && window.matchMedia && window.matchMedia('(min-width: 900px)').matches);
    document.body.classList.toggle('fp-desktop-mode', desktop);
    document.body.classList.toggle('fp-mobile-mode', !desktop);
    document.querySelectorAll('[data-view-mode]').forEach(b => {
        const ativo = b.dataset.viewMode === modo;
        b.classList.toggle('active', ativo);
        b.setAttribute('aria-pressed', ativo ? 'true' : 'false');
    });
}
function renderHome() {
    renderResumoFinanceiro();
    const set = (id, t) => { const e = document.getElementById(id); if (e) e.innerText = t; };
    const h = new Date(); { const sg = dados.config.saldoGeral; set('hero-atualizado', sg && typeof sg.valor === 'number' ? 'Informado em ' + dataBR(sg.em).slice(0, 5) : 'Calculado dos lançamentos'); }
    const seq = sequenciaDias(), sq = document.getElementById('hero-seq');
    if (sq) sq.innerHTML = seq > 0 ? '<span class="chip-seq"><i class="fas fa-fire me-1"></i>' + seq + (seq === 1 ? ' dia' : ' dias') + '</span>' : '';
    const P = document.getElementById('home-proximos');
    if (P) P.innerHTML = proximos().map(x => {
        const [ic, cor] = x.ic, ent = x.tipo === 'entrada', acao = x.cartao ? 'verCompras(' + x.cartao + ')' : x.dividas ? "showSection('dividas')" : "showSection('aba-fixos')";
        return '<div class="prox-card" onclick="' + acao + '"><div class="prox-top"><span class="ic-box" style="background:' + cor + '22;color:' + cor + '"><i class="fas ' + ic + '"></i></span><b>' + escaparHTML(x.titulo) + '</b></div>'
            + '<small class="text-muted d-block mt-1">' + escaparHTML(x.sub) + '</small><div class="prox-bot"><small class="' + (x.atrasada ? 'text-danger fw-bold' : 'text-muted') + '">' + _dm(x.data) + (x.atrasada ? ' • vencida' : '') + '</small><b class="money-value ' + (ent ? 'text-success' : 'text-danger') + '">' + brl(x.valor) + '</b></div></div>';
    }).join('') || '<div class="prox-card text-muted small">Nada previsto para os próximos 35 dias</div>';
    renderWidgetCategorias(); renderWidgetMetas(); aplicarWidgetsHome();
}

// ---------- Gráfico do mês (rosca: entradas por fora, saídas por dentro) ----------
const CORES_GRAFICO = { 'Mercado': '#FFD400', 'Transporte': '#57005F', 'Saúde': '#D62839', 'Saude': '#D62839', 'Lazer': '#ffc107', 'Salário': '#0dcaf0', 'Salario': '#0dcaf0', 'Aluguel': '#ff8c00', 'Cartão': '#e83e8c', 'Outros': '#adb5bd' };
function renderGraficoRank() {
    renderFormasPagamento();
    const ctx = document.getElementById('chartGastos'), bal = document.getElementById('txt-balanco-grafico'), leg = document.getElementById('legenda-grafico-html');
    if (!ctx || !bal || !leg) return;
    if (meuGrafico && meuGrafico.destroy) { meuGrafico.destroy(); meuGrafico = null; }
    const ym = _mesSel(), cat = {}; let tE = 0, tS = 0;
    efetivos().filter(m => m.data && (diaAtual ? m.data === diaAtual : m.data.startsWith(ym))).forEach(m => {
        const c = m.cat || 'Outros'; cat[c] = cat[c] || { entrada: 0, saida: 0 };
        if (m.tipo === 'entrada') { cat[c].entrada += m.valor; tE += m.valor; } else { cat[c].saida += m.valor; tS += m.valor; }
    });
    const b = tE - tS; bal.innerText = brl(b);
    bal.classList.remove('text-success', 'text-danger', 'text-dark'); bal.classList.add(b < 0 ? 'text-danger' : b > 0 ? 'text-success' : 'text-dark');
    const ks = Object.keys(cat).sort((x, y) => (cat[y].entrada + cat[y].saida) - (cat[x].entrada + cat[x].saida));
    if (!ks.length) { leg.innerHTML = '<p class="text-center text-muted py-4 small">Sem movimentações este mês.</p>'; return; }
    const corDe = c => CORES_GRAFICO[c.trim()] || CORES_GRAFICO.Outros, cores = ks.map(corDe);
    meuGrafico = new Chart(ctx, { type: 'doughnut', data: { labels: ks, datasets: [{ label: 'Entradas', data: ks.map(c => cat[c].entrada), backgroundColor: cores, borderWidth: 0, hoverOffset: 10, cutout: '70%' }, { label: 'Saídas', data: ks.map(c => cat[c].saida), backgroundColor: cores, borderWidth: 0, hoverOffset: 10, cutout: '65%' }] }, options: { responsive: true, maintainAspectRatio: false, plugins: { legend: { display: false } }, layout: { padding: 20 } } });
    const vol = tE + tS;
    leg.innerHTML = ks.map(c => {
        const d = cat[c], bc = d.entrada - d.saida, perc = vol > 0 ? Math.round((d.entrada + d.saida) / vol * 100) + '%' : '0%';
        return '<div class="list-group-item d-flex justify-content-between align-items-start border-0 rounded-3 p-3 mb-2 shadow-sm"><div class="icon-box bg-light border" style="color:' + corDe(c) + ';min-width:45px"><i class="fas fa-tags"></i></div>'
            + '<div class="flex-grow-1 ms-3"><div class="fw-bold text-dark d-flex justify-content-between">' + escaparHTML(c) + '<span class="' + (bc >= 0 ? 'text-success' : 'text-danger') + '" style="font-size:.8rem">' + brl(bc) + '</span></div>'
            + '<div class="d-flex justify-content-between mt-1" style="font-size:.7rem"><span class="text-success">↑ ' + brl(d.entrada) + '</span><span class="text-danger">↓ ' + brl(d.saida) + '</span></div></div><div class="ms-2 fw-bold small text-muted">' + perc + '</div></div>';
    }).join('');
}

// ---------- Visão anual ----------
let _anoAnual = new Date().getFullYear(), _chAnual = null;
function mudarAnoAnual(n) { _anoAnual += n; renderAnual(); }
function renderAnual() {
    const meses = [], cats = {};
    for (let i = 1; i <= 12; i++) {
        const ym = _anoAnual + '-' + String(i).padStart(2, '0'); let e = 0, s = 0;
        efetivosDe(ym).filter(m => m.data && m.data.startsWith(ym)).forEach(m => { if (m.tipo === 'entrada') e += m.valor; else { s += m.valor; cats[m.cat || 'Outros'] = (cats[m.cat || 'Outros'] || 0) + m.valor; } });
        meses.push({ ym, e, s, saldo: e - s });
    }
    const T = meses.reduce((a, m) => ({ e: a.e + m.e, s: a.s + m.s }), { e: 0, s: 0 }), ativos = meses.filter(m => m.e || m.s);
    const melhor = ativos.length ? ativos.reduce((a, b) => b.saldo > a.saldo ? b : a) : null, maior = ativos.length ? ativos.reduce((a, b) => b.s > a.s ? b : a) : null;
    document.getElementById('anual-ano').innerText = _anoAnual;
    const card = (t, v, cor) => '<div class="col-6"><div class="card border-0 shadow-sm rounded-4 p-3 h-100"><small class="text-muted">' + t + '</small><div class="fw-bold money-value ' + cor + '">' + v + '</div></div></div>';
    document.getElementById('anual-cards').innerHTML = card('Receitas no ano', brl(T.e), 'text-success') + card('Despesas no ano', brl(T.s), 'text-danger')
        + card('Saldo do ano', brl(T.e - T.s), T.e - T.s >= 0 ? 'text-success' : 'text-danger') + card('Gasto médio/mês', brl(ativos.length ? T.s / ativos.length : 0), '')
        + card('Melhor mês', melhor ? MESES_C[+melhor.ym.slice(5) - 1] + ' · ' + brl(melhor.saldo) : '—', 'text-success') + card('Mês mais caro', maior ? MESES_C[+maior.ym.slice(5) - 1] + ' · ' + brl(maior.s) : '—', 'text-danger');
    if (_chAnual) _chAnual.destroy();
    _chAnual = new Chart(document.getElementById('grafico-anual'), { type: 'bar', data: { labels: MESES_C, datasets: [{ label: 'Receitas', data: meses.map(m => m.e), backgroundColor: '#10b981', borderRadius: 6 }, { label: 'Despesas', data: meses.map(m => m.s), backgroundColor: '#D62839', borderRadius: 6 }] }, options: { responsive: true, plugins: { legend: { position: 'bottom' } }, scales: { y: { beginAtZero: true } } } });
    document.getElementById('anual-meses').innerHTML = meses.map((m, i) => '<div class="card-mov py-2 mb-2" style="cursor:pointer" onclick="irParaMes(\'' + m.ym + '\')"><div class="flex-grow-1 fw-bold">' + MESES_C[i] + '</div><small class="text-success me-3 money-value">+' + brl(m.e) + '</small><small class="text-danger me-3 money-value">-' + brl(m.s) + '</small><b class="money-value ' + (m.saldo >= 0 ? 'text-success' : 'text-danger') + '">' + brl(m.saldo) + '</b></div>').join('');
    const top = Object.entries(cats).sort((a, b) => b[1] - a[1]).slice(0, 8), mx = top.length ? top[0][1] : 1;
    document.getElementById('anual-cats').innerHTML = top.map(([c, v]) => '<div class="mb-2"><div class="d-flex justify-content-between small"><span>' + escaparHTML(c) + '</span><b class="money-value">' + brl(v) + '</b></div><div class="progress" style="height:8px"><div class="progress-bar" style="width:' + (v / mx * 100) + '%;background:var(--purple)"></div></div></div>').join('') || '<p class="text-muted small">Sem despesas neste ano.</p>';
}

// ---------- Orçamento por categoria ----------
let _orcCats = [];
function gastoPorCategoria(ym) { const g = {}; efetivosDe(ym).filter(m => m.tipo === 'saida' && m.data && m.data.startsWith(ym)).forEach(m => { g[m.cat] = (g[m.cat] || 0) + m.valor; }); return g; }
function renderOrcamento() {
    dados.orcamentos = dados.orcamentos || {};
    const gasto = gastoPorCategoria(_mesSel());
    _orcCats = [...new Set([...cats().saida, ...Object.keys(dados.orcamentos)])];
    document.getElementById('orc-lista').innerHTML = _orcCats.map((c, i) => {
        const lim = dados.orcamentos[c] || 0, g = gasto[c] || 0, p = lim > 0 ? g / lim * 100 : 0, cor = p >= 100 ? '#D62839' : p >= 80 ? '#f59e0b' : '#10b981';
        return '<div class="card border-0 shadow-sm rounded-4 p-3 mb-2"><div class="d-flex justify-content-between align-items-center"><b>' + escaparHTML(c) + '</b>'
            + '<input type="number" inputmode="decimal" min="0" class="form-control form-control-sm text-end" style="width:110px" placeholder="Limite" value="' + (lim || '') + '" onchange="salvarOrcamento(' + i + ',this.value)"></div>'
            + '<div class="progress my-2" style="height:8px"><div class="progress-bar" style="width:' + Math.min(100, p) + '%;background:' + cor + '"></div></div>'
            + '<small class="text-muted money-value">Gasto ' + brl(g) + (lim > 0 ? ' de ' + brl(lim) + ' (' + Math.round(p) + '%)' : ' — sem limite definido') + '</small></div>';
    }).join('');
}
function salvarOrcamento(i, v) { const n = parseFloat(v) || 0, c = _orcCats[i]; if (n > 0) dados.orcamentos[c] = n; else delete dados.orcamentos[c]; salvarERender(); }

// ---------- Previsão, reserva de emergência e simulador ----------
const _lbl = ym => ym.split('-').reverse().join('/');
function listaFixos(comCartao) {
    const l = fixosAtivos().map(m => ({ tipo: m.tipo, valor: m.valor }));
    if (comCartao) dados.cartoes.forEach(c => (c.compras || []).filter(x => x.fixa).forEach(x => l.push({ tipo: 'saida', valor: x.valorTotal })));
    return l;
}
function devidoNoMes(d, ym) { // quanto desta dívida ainda vence no mês
    if (d.rec) return ocorrenciasRec(d, ym).reduce((t, o) => t + o.restante, 0);
    if (!d.prazo) return 0;
    const q = Math.max(1, (d.parcelas || 1) - (d.pagas || 0));
    let dt = d.prazo, resta = d.valor, total = 0;
    for (let i = 0; i < q; i++) {
        const v = i === q - 1 ? resta : Math.min(resta, Math.max(0, (d.valorParcela || d.valor) - (i ? 0 : (d.parcelaParcial || 0))));
        if (dt.substring(0, 7) === ym) total += v;
        resta = arred(resta - v); dt = addMesData(dt);
    }
    return total;
}
function dividasMes(ym) {
    let e = 0, s = 0;
    dados.dividas.forEach(d => { if (d.tipo === 'eu-devo') s += devidoNoMes(d, ym); else e += devidoNoMes(d, ym); });
    return { e, s };
}
function previsao(n) { // fixos + lançamentos futuros já feitos + faturas/parcelas + dívidas a pagar/receber
    const hoje = hojeISO().substring(0, 7), fx = fixosAtivos().filter(m => !dados.cartoes.some(c => c.id === m.cartaoId && c.tipo !== 'Débito')); // fixas no crédito já vêm na fatura
    const fe = fx.filter(x => x.tipo === 'entrada').reduce((s, x) => s + x.valor, 0), fs = fx.filter(x => x.tipo !== 'entrada').reduce((s, x) => s + x.valor, 0);
    let acum = acumuladoAte(hoje); const out = [];
    for (let i = 1; i <= n; i++) {
        const ym = ymAdd(hoje, i); let ve = 0, vs = 0;
        efetivosDe(ym).filter(m => m.data && m.data.startsWith(ym) && !m.fixo).forEach(m => { if (m.tipo === 'entrada') ve += m.valor; else vs += m.valor; });
        const dv = dividasMes(ym), ent = fe + ve + dv.e, sai = fs + vs + dv.s; acum += ent - sai; out.push({ ym, ent, sai, acum });
    }
    return out;
}
function renderPrevisao() {
    const reservas = dados.metas.filter(m => /reserva|emerg/i.test(m.nome)), guard = (reservas.length ? reservas : dados.metas).reduce((s, m) => s + (m.guardado || 0), 0);
    const custo = listaFixos(true).filter(x => x.tipo !== 'entrada').reduce((s, x) => s + x.valor, 0), meses = custo > 0 ? guard / custo : 0;
    document.getElementById('prev-reserva').innerHTML = '<small class="text-muted">Reserva de emergência (meta: 6 meses de gastos fixos)</small><div class="fw-bold fs-5 money-value">' + brl(guard) + ' <small class="text-muted fw-normal">≈ ' + meses.toFixed(1).replace('.', ',') + ' mês(es)</small></div>'
        + '<div class="progress my-2" style="height:8px"><div class="progress-bar" style="width:' + Math.min(100, meses / 6 * 100) + '%;background:' + (meses >= 6 ? '#10b981' : meses >= 3 ? '#f59e0b' : '#D62839') + '"></div></div>'
        + '<small class="text-muted">' + (custo > 0 ? 'Custo fixo mensal: ' + brl(custo) + '. Crie uma meta chamada "Reserva de emergência" para acompanhar aqui.' : 'Cadastre despesas fixas para calcular a reserva ideal.') + '</small>';
    document.getElementById('prev-lista').innerHTML = previsao(6).map(p => '<div class="card-mov py-2 mb-2"><div class="flex-grow-1"><b>' + _lbl(p.ym) + '</b><small class="d-block text-muted money-value">+' + brl(p.ent) + ' / -' + brl(p.sai) + '</small></div><div class="text-end"><small class="text-muted d-block">saldo projetado</small><b class="money-value ' + (p.acum >= 0 ? 'text-success' : 'text-danger') + '">' + brl(p.acum) + '</b></div></div>').join('');
}
let _jurPer = 'unica', _jurTipo = 'simples', _invTipo = 'cdb', _invModo = 'cdi';
const _numPct = id => parseFloat((campo(id) || '').replace(',', '.')) || 0;
function setSimTab(t) {
    ['parcelas', 'juros', 'invest'].forEach(k => document.getElementById('sim-p-' + k).classList.toggle('d-none', k !== t));
    document.querySelectorAll('#sim-tabs button').forEach(b => b.classList.toggle('on', b.dataset.v === t));
    if (t === 'invest') restaurarInvest(); calcJuros(); calcInvest();
}
function _seg(id, v) { document.querySelectorAll('#' + id + ' button').forEach(b => b.classList.toggle('on', b.dataset.v === v)); }
function setJurPer(v) { _jurPer = v; _seg('jur-per', v); document.getElementById('jur-tempo-wrap').classList.toggle('d-none', v === 'unica'); calcJuros(); }
function setJurTipo(v) { _jurTipo = v; _seg('jur-tipo', v); calcJuros(); }
function _linhaSim(t, v, cls) { return '<div class="sim-linha"><span>' + t + '</span><b class="' + (cls || '') + '">' + v + '</b></div>'; }
function calcJuros() { // valor + porcentagem -> total automático
    const el = document.getElementById('jur-res'); if (!el) return; const V = lerMoeda('jur-valor'), tx = _numPct('jur-taxa');
    if (V <= 0 || tx <= 0) { el.innerHTML = '<div class="sim-vazio"><i class="fas fa-percent"></i>Digite o valor e a porcentagem. O total aparece aqui automaticamente.</div>'; return; }
    let juros, n = 1, extra = '';
    if (_jurPer === 'unica') juros = V * tx / 100;
    else {
        n = Math.max(1, Math.min(600, parseInt(campo('jur-tempo')) || 1)); const im = _jurPer === 'mes' ? tx / 100 : Math.pow(1 + tx / 100, 1 / 12) - 1;
        juros = _jurTipo === 'simples' ? (_jurPer === 'mes' ? V * im * n : V * (tx / 100) * (n / 12)) : V * (Math.pow(1 + im, n) - 1);
        if (n > 1) { const pmt = im > 0 ? V * im / (1 - Math.pow(1 + im, -n)) : V / n; extra = _linhaSim('Dividindo o total em ' + n + 'x', brl((V + juros) / n)) + (_jurTipo === 'composto' ? _linhaSim('Parcela fixa (tabela Price)', brl(pmt)) + _linhaSim('Total pagando em parcelas (Price)', brl(pmt * n)) : ''); }
    }
    const total = V + juros;
    el.innerHTML = '<div class="sim-total"><small>Total</small><b>' + brl(total) + '</b></div><div class="card sim-frm p-3 mb-3">' + _linhaSim('Valor', brl(V)) + _linhaSim('Juros', '+ ' + brl(juros), 'text-danger') + _linhaSim('Juros sobre o valor', (juros / V * 100).toFixed(2).replace('.', ',') + '%') + extra + '</div>';
}
function setInvTipo(v) { _invTipo = v; _seg('inv-tipo', v); document.getElementById('inv-rent-wrap').classList.toggle('d-none', v === 'poup'); calcInvest(); }
function setInvModo(v) { _invModo = v; _seg('inv-modo', v); document.getElementById('inv-cdi-wrap').classList.toggle('d-none', v === 'pre'); document.getElementById('inv-pct-rot').innerText = v === 'cdi' ? 'Quanto o banco está pagando (% do CDI)' : 'Taxa pré-fixada (% ao ano)'; if (v === 'cdi' && !campo('inv-pct')) setCampo('inv-pct', '100'); calcInvest(); }
const IOF_TAB = [96, 93, 90, 86, 83, 80, 76, 73, 70, 66, 63, 60, 56, 53, 50, 46, 43, 40, 36, 33, 30, 26, 23, 20, 16, 13, 10, 6, 3];
function restaurarInvest() { const c = dados.config.simInv; if (!c || document.getElementById('inv-cdi').dataset.ok) return; document.getElementById('inv-cdi').dataset.ok = 1; if (c.cdi) setCampo('inv-cdi', c.cdi); if (c.banco) setCampo('inv-banco', c.banco); if (c.pct) setCampo('inv-pct', c.pct); }
function calcInvest() {
    const el = document.getElementById('inv-res'); if (!el) return; const V = lerMoeda('inv-valor'), dias = Math.max(0, parseInt(campo('inv-dias')) || 0), banco = campo('inv-banco').trim();
    if (V <= 0 || dias <= 0) { el.innerHTML = '<div class="sim-vazio"><i class="fas fa-chart-line"></i>Informe quanto quer investir e por quantos dias. O retorno aparece aqui.</div>'; return; }
    const poupRend = V * (Math.pow(1.005, dias / 30) - 1); let rend, desc, avisos = [];
    if (_invTipo === 'poup') { rend = poupRend; desc = 'Poupança • 0,5% ao mês + TR'; }
    else {
        const cdi = _numPct('inv-cdi'), pct = _numPct('inv-pct'), aa = _invModo === 'cdi' ? cdi * pct / 100 : pct, du = Math.max(1, Math.round(dias * 252 / 365));
        if (aa <= 0) { el.innerHTML = '<div class="sim-vazio">Informe a porcentagem que o banco paga.</div>'; return; }
        rend = V * (Math.pow(1 + aa / 100, du / 252) - 1); desc = (_invModo === 'cdi' ? pct.toString().replace('.', ',') + '% do CDI' : pct.toString().replace('.', ',') + '% a.a.') + ' • ' + aa.toFixed(2).replace('.', ',') + '% ao ano';
        if (_invTipo === 'lci' && dias < 90) avisos.push('LCI/LCA costuma exigir prazo mínimo de 90 dias.');
        dados.config.simInv = { cdi: campo('inv-cdi'), banco, pct: campo('inv-pct') };
    }
    const aliq = _invTipo === 'cdb' ? (dias <= 180 ? 0.225 : dias <= 360 ? 0.20 : dias <= 720 ? 0.175 : 0.15) : 0, iof = (_invTipo === 'cdb' && dias < 30) ? rend * IOF_TAB[Math.max(0, dias - 1)] / 100 : 0, ir = (rend - iof) * aliq, liq = rend - iof - ir, fim = V + liq;
    const pctPer = liq / V * 100, mes = (Math.pow(1 + liq / V, 30 / dias) - 1) * 100, ano = (Math.pow(1 + liq / V, 365 / dias) - 1) * 100, f = n => n.toFixed(2).replace('.', ',') + '%';
    const poupLiq = poupRend, dif = liq - poupLiq;
    el.innerHTML = '<div class="sim-total ok"><small>Lucro líquido' + (banco ? ' • ' + escaparHTML(banco) : '') + '</small><b>' + brl(liq) + '</b><span>' + desc + ' • ' + dias + ' dias</span></div>'
        + '<div class="card sim-frm p-3 mb-3">' + _linhaSim('Valor investido', brl(V)) + _linhaSim('Rendimento bruto', '+ ' + brl(rend), 'text-success')
        + (aliq ? _linhaSim('Imposto de renda (' + (aliq * 100).toString().replace('.', ',') + '%)', '− ' + brl(ir), 'text-danger') : _linhaSim('Imposto de renda', _invTipo === 'lci' ? 'Isento' : 'Isento (poupança)'))
        + (iof > 0 ? _linhaSim('IOF (resgate em menos de 30 dias)', '− ' + brl(iof), 'text-danger') : '')
        + _linhaSim('Valor final', brl(fim), 'fw-bold') + '</div>'
        + '<div class="card sim-frm p-3 mb-3">' + _linhaSim('Rentabilidade no período', f(pctPer)) + _linhaSim('Equivale a (ao mês)', f(mes)) + _linhaSim('Equivale a (ao ano)', f(ano))
        + (_invTipo !== 'poup' ? _linhaSim('Se fosse na poupança', brl(poupLiq), 'text-muted') + _linhaSim('Diferença para a poupança', (dif >= 0 ? '+ ' : '− ') + brl(Math.abs(dif)), dif >= 0 ? 'text-success' : 'text-danger') : '') + '</div>'
        + (avisos.length ? '<div class="frm-info">' + avisos.join('<br>') + '</div>' : '') + '<small class="frm-hint">Estimativa: dias úteis calculados em 252/365. O CDI e os impostos podem variar; confirme com o banco.</small>';
}
function simular() {
    const V = parseFloat(document.getElementById('sim-valor').value) || 0, n = Math.max(1, Math.min(48, parseInt(document.getElementById('sim-parc').value) || 1)), i = (parseFloat(document.getElementById('sim-juros').value) || 0) / 100;
    if (V <= 0) return erro('Informe o valor da compra.');
    const pmt = i > 0 ? V * i / (1 - Math.pow(1 + i, -n)) : V / n, total = pmt * n, base = previsao(Math.max(6, n));
    const renda = listaFixos(false).filter(x => x.tipo === 'entrada').reduce((s, x) => s + x.valor, 0);
    let neg = 0, html = '<div class="card border-0 shadow-sm rounded-4 p-3 mb-3"><div>Parcela: <b class="money-value">' + brl(pmt) + '</b> × ' + n + '</div><div>Total: <b class="money-value">' + brl(total) + '</b> <small class="text-muted">(juros: ' + brl(total - V) + ')</small></div>'
        + (renda > 0 ? '<small class="text-muted">A parcela pesa ' + Math.round(pmt / renda * 100) + '% da sua renda fixa.</small>' : '') + '</div>';
    html += base.map((p, k) => { const dep = p.acum - pmt * Math.min(k + 1, n), ruim = dep < 0; if (ruim && p.acum >= 0) neg++; return '<div class="card-mov py-2 mb-2"><div class="flex-grow-1"><b>' + _lbl(p.ym) + '</b>' + (k < n ? '<small class="d-block text-muted">parcela ' + (k + 1) + '/' + n + '</small>' : '') + '</div><div class="text-end"><small class="text-muted d-block">antes: <span class="money-value">' + brl(p.acum) + '</span></small><b class="money-value ' + (dep >= 0 ? 'text-success' : 'text-danger') + '">' + brl(dep) + '</b></div></div>'; }).join('');
    document.getElementById('sim-resultado').innerHTML = (neg ? '<div class="alert alert-danger rounded-4"><i class="fas fa-triangle-exclamation me-1"></i>Esta compra deixa o saldo projetado negativo em ' + neg + ' mês(es) em que ele estaria positivo.</div>' : '<div class="alert alert-success rounded-4"><i class="fas fa-circle-check me-1"></i>Cabe no orçamento projetado.</div>') + html;
}

// ---------- Comparar meses e ordem para quitar dívidas ----------
function renderComparar() {
    const ym = _mesSel(), ant = ymAdd(ym, -1), a = gastoPorCategoria(ym), b = gastoPorCategoria(ant);
    const ta = Object.values(a).reduce((s, v) => s + v, 0), tb = Object.values(b).reduce((s, v) => s + v, 0);
    const ks = [...new Set([...Object.keys(a), ...Object.keys(b)])].sort((x, y) => (a[y] || 0) - (a[x] || 0));
    const seta = (n, o) => { const d = n - o; return d === 0 ? '<span class="text-muted">=</span>' : '<b class="money-value ' + (d > 0 ? 'text-danger' : 'text-success') + '">' + (d > 0 ? '▲ +' : '▼ ') + brl(d) + '</b>'; };
    document.getElementById('comp-lista').innerHTML = '<div class="card border-0 shadow-sm rounded-4 p-3 mb-3"><small class="text-muted">Despesas ' + _lbl(ant) + ' → ' + _lbl(ym) + '</small><div class="fw-bold money-value">' + brl(tb) + ' → ' + brl(ta) + '</div><div>' + seta(ta, tb) + (tb > 0 ? ' <small class="text-muted">(' + Math.round((ta - tb) / tb * 100) + '%)</small>' : '') + '</div></div>'
        + (ks.map(c => '<div class="card-mov py-2 mb-2"><div class="flex-grow-1"><b>' + escaparHTML(c) + '</b><small class="d-block text-muted money-value">' + brl(b[c] || 0) + ' → ' + brl(a[c] || 0) + '</small></div>' + seta(a[c] || 0, b[c] || 0) + '</div>').join('') || '<p class="text-muted text-center">Sem despesas nos dois meses.</p>');
}
let _estQuitar = 'menor';
function setEstQuitar(e) { _estQuitar = e; renderQuitar(); }
function renderQuitar() {
    const l = dados.dividas.filter(d => d.tipo === 'eu-devo').sort(_estQuitar === 'menor' ? (x, y) => x.valor - y.valor : _estQuitar === 'juros' ? (x, y) => (y.juros || 0) - (x.juros || 0) : (x, y) => (x.prazo || '9999').localeCompare(y.prazo || '9999')); let ac = 0;
    ['menor', 'prazo', 'juros'].forEach(k => { const b = document.getElementById('quit-' + k); if (b) { b.classList.toggle('btn-primary', _estQuitar === k); b.classList.toggle('btn-outline-primary', _estQuitar !== k); } });
    document.getElementById('quit-lista').innerHTML = l.map((d, i) => { ac += d.valor; return '<div class="card-mov py-2 mb-2"><div class="me-3 fw-bold fs-5 text-primary">' + (i + 1) + 'º</div><div class="flex-grow-1"><b>' + escaparHTML(d.nome) + '</b><small class="d-block text-muted">' + (d.prazo ? 'Vence ' + d.prazo.split('-').reverse().join('/') : 'Sem prazo') + ' • acumulado ' + brl(ac) + '</small></div><b class="money-value text-danger">' + brl(d.valor) + '</b></div>'; }).join('') || '<p class="text-muted text-center">Você não tem dívidas a pagar.</p>';
}

// ---------- Exportar o extrato do mês em CSV ----------
function exportarCSV() {
    const ym = _mesSel(), q = v => '"' + String(v == null ? '' : v).replace(/"/g, '""') + '"';
    const linhas = efetivosDe(ym).filter(m => m.data && m.data.startsWith(ym)).sort((a, b) => a.data.localeCompare(b.data));
    if (!linhas.length) return erro('Nenhum lançamento neste mês.');
    const csv = '﻿Data;Descrição;Categoria;Tipo;Valor;Fixo\r\n' + linhas.map(m => [m.data.split('-').reverse().join('/'), q(m.desc), q(m.cat), m.tipo === 'entrada' ? 'Receita' : 'Despesa', m.valor.toFixed(2).replace('.', ','), m.fixo ? 'Sim' : 'Não'].join(';')).join('\r\n');
    baixarArquivo(csv, 'extrato_' + ym + '.csv', 'text/csv;charset=utf-8');
}
function baixarArquivo(conteudo, nome, tipo) {
    const url = URL.createObjectURL(new Blob([conteudo], { type: tipo })), a = document.createElement('a');
    a.href = url; a.download = nome; a.click(); setTimeout(() => URL.revokeObjectURL(url), 2000);
}

// ---------- Utilitários de arquivo / compartilhamento ----------
function baixarBlob(blob, nome) {
    const url = URL.createObjectURL(blob), a = document.createElement('a');
    a.href = url; a.download = nome; document.body.appendChild(a); a.click(); a.remove(); setTimeout(() => URL.revokeObjectURL(url), 4000);
}
async function compartilharOuBaixar(blob, nome, titulo) { // no celular abre o compartilhar (WhatsApp etc.); senão baixa
    try {
        const f = new File([blob], nome, { type: blob.type });
        if (navigator.canShare && navigator.canShare({ files: [f] })) { await navigator.share({ files: [f], title: titulo }); return; }
    } catch (e) { if (e && e.name === 'AbortError') return; }
    baixarBlob(blob, nome);
}
const _enc = n => encodeURIComponent(n).replace(/'/g, '%27');
function linkWhats(tel, msg) {
    let d = soDigitos(tel || ''); if (d && d.length <= 11) d = '55' + d;
    return 'https://wa.me/' + d + '?text=' + encodeURIComponent(msg);
}

// ---------- Cartão emprestado: resumo por pessoa, WhatsApp e imagem ----------
function _dadosPessoa(cardId, nome) {
    const card = dados.cartoes.find(c => c.id === cardId); if (!card) return null;
    const ymF = ymFat(card, mesAtual);
    const itens = itensFatura(card, ymF).filter(i => i.c.emprestado && (((i.c.pessoa || '').trim()) || 'Sem nome') === nome);
    const linhas = itens.map(i => { const tot = parcelasCompra(card, i.c).length, falta=saldoItemFatura(card,i,ymF,false); return { desc: i.c.desc, parc: tot > 1 ? _numParcela(card, i.c, ymF, false) + '/' + tot : '', valor: falta, total:i.valor, pago: falta<0.005 }; });
    const total = linhas.reduce((a, l) => a + l.valor, 0), pendente = linhas.filter(l => !l.pago).reduce((a, l) => a + l.valor, 0);
    const venc = mesPagamento(card, ymF) + '-' + String(card.vence || 1).padStart(2, '0');
    return { card, nome, linhas, total, pendente, venc, mes: MESES_C[parseInt(ymF.slice(5)) - 1] + '/' + ymF.slice(0, 4) };
}
function _btnsEmp(cardId, nome) {
    const n = _enc(nome);
    return '<span class="emp-acoes"><button type="button" class="emp-btn wa" title="Cobrar no WhatsApp" onclick="cobrarPessoaWA(' + cardId + ',\'' + n + '\')"><i class="fab fa-whatsapp"></i></button><button type="button" class="emp-btn" title="Gerar imagem do débito" onclick="gerarImagemPessoa(' + cardId + ',\'' + n + '\')"><i class="fas fa-image"></i></button></span>';
}
function cobrarPessoaWA(cardId, nomeEnc) {
    const nome = decodeURIComponent(nomeEnc), p = _dadosPessoa(cardId, nome); if (!p) return;
    if (p.pendente <= 0) return avisar('Nada pendente para ' + nome + ' nesta fatura.');
    const pend = p.linhas.filter(l => !l.pago);
    const msg = 'Olá, ' + nome.split(' ')[0] + '! Tudo bem? 😊\nSegue o resumo do cartão ' + p.card.nome + ' (fatura de ' + p.mes + '):\n\n'
        + pend.map(l => '• ' + l.desc + (l.parc ? ' (' + l.parc + ')' : '') + ' — ' + brl(l.valor)).join('\n')
        + '\n\n*Total: ' + brl(p.pendente) + '*\nVencimento: ' + dataBR(p.venc) + '\n\nQualquer dúvida é só me chamar. Obrigado(a)!';
    const cli = clientes().find(c => _norm(c.nome) === _norm(nome));
    window.open(linkWhats(cli && cli.tel, msg), '_blank');
}
function _ajustaTexto(ctx, t, larg) { if (ctx.measureText(t).width <= larg) return t; while (t.length > 1 && ctx.measureText(t + '…').width > larg) t = t.slice(0, -1); return t + '…'; }
function _rrect(ctx, x, y, w, h, r) { ctx.beginPath(); ctx.moveTo(x + r, y); ctx.arcTo(x + w, y, x + w, y + h, r); ctx.arcTo(x + w, y + h, x, y + h, r); ctx.arcTo(x, y + h, x, y, r); ctx.arcTo(x, y, x + w, y, r); ctx.closePath(); }
async function gerarImagemPessoa(cardId, nomeEnc) {
    const nome = decodeURIComponent(nomeEnc), p = _dadosPessoa(cardId, nome); if (!p) return;
    if (!p.linhas.length) return avisar('Sem compras desta pessoa nesta fatura.');
    const cv = desenharResumoPessoa(p); if (!cv) return;
    cv.toBlob(b => compartilharOuBaixar(b, 'debito_' + _norm(nome).replace(/\W+/g, '_') + '_' + hojeISO() + '.png', 'Débito - ' + nome), 'image/png');
}
function desenharResumoPessoa(p) { // imagem nítida (2x) do resumo de uma pessoa na fatura do cartão
    const F = _FONTE, W = 1080, pad = 56, topH = 360, rowH = 88, passo = 104, nLin = p.linhas.length;
    const totalFatura = arred(p.linhas.reduce((a, l) => a + l.total, 0)), pendente = arred(p.pendente), pago = arred(Math.max(0, totalFatura - pendente)), tudoPago = pendente <= 0.004;
    const boxH = (!tudoPago && pago > 0.004) ? 250 : 210, y0 = topH + 96, fixo = y0 + 28 + boxH + 120;
    const maxLin = Math.max(5, Math.floor((14500 - fixo) / passo)), lin = nLin > maxLin ? p.linhas.slice(0, maxLin - 1) : p.linhas, extra = nLin - lin.length; // faturas gigantes: limita o tamanho da imagem (o total continua certo)
    const H = fixo + (lin.length + (extra ? 1 : 0)) * passo;
    const SC = Math.max(1, Math.min(2, Math.sqrt(15500000 / (W * H)))), /* respeita o limite de área do canvas do celular */ cv = document.createElement('canvas'); cv.width = Math.round(W * SC); cv.height = Math.round(H * SC);
    const x = cv.getContext('2d'); x.scale(SC, SC); x.imageSmoothingEnabled = true; x.imageSmoothingQuality = 'high'; x.textBaseline = 'alphabetic';
    const cor = /^#[0-9a-f]{6}$/i.test(p.card.cor || '') ? p.card.cor : '#57005F', sombra = (b, dy, a) => { x.shadowColor = 'rgba(20,24,48,' + a + ')'; x.shadowBlur = b; x.shadowOffsetY = dy; }, semSombra = () => { x.shadowColor = 'transparent'; x.shadowBlur = 0; x.shadowOffsetY = 0; };
    x.fillStyle = '#f3f4f9'; x.fillRect(0, 0, W, H);
    // --- cabeçalho com a cor do cartão
    const g = x.createLinearGradient(0, 0, W, topH); g.addColorStop(0, cor); g.addColorStop(1, shade(cor, .5)); x.fillStyle = g; x.fillRect(0, 0, W, topH);
    x.fillStyle = 'rgba(255,255,255,.08)'; x.beginPath(); x.arc(W - 90, 40, 230, 0, 7); x.fill(); x.beginPath(); x.arc(W - 320, topH + 30, 150, 0, 7); x.fill();
    x.fillStyle = 'rgba(255,255,255,.35)'; x.fillRect(0, topH - 6, W, 6);
    x.textAlign = 'left'; x.fillStyle = '#fff'; x.globalAlpha = .88; x.font = '700 28px ' + F; x.fillText('RESUMO DO CARTÃO', pad, 84); x.globalAlpha = 1;
    const pill = tudoPago ? 'PAGO' : 'PENDENTE'; x.font = '800 26px ' + F; const pw = x.measureText(pill).width + 52;
    x.fillStyle = tudoPago ? '#10b981' : '#FFD400'; _rrect(x, W - pad - pw, 48, pw, 56, 28); x.fill(); x.fillStyle = tudoPago ? '#fff' : '#3a2a00'; x.textAlign = 'center'; x.fillText(pill, W - pad - pw / 2, 85); x.textAlign = 'left';
    x.fillStyle = '#fff'; x.font = '800 74px ' + F; x.fillText(_ajustaTexto(x, p.nome, W - pad * 2), pad, 178);
    x.font = '500 33px ' + F; x.globalAlpha = .92; x.fillText(_ajustaTexto(x, p.card.nome + (p.card.final ? '  ••••  ' + p.card.final : '') + '   |   Fatura de ' + p.mes, W - pad * 2), pad, 244);
    x.fillText('Vencimento: ' + dataBR(p.venc), pad, 296); x.globalAlpha = 1;
    // --- lista de compras
    x.fillStyle = '#5b6177'; x.font = '700 26px ' + F; x.fillText('COMPRAS DESTA FATURA', pad, topH + 62); x.textAlign = 'right'; x.fillText(nLin + (nLin === 1 ? ' item' : ' itens'), W - pad, topH + 62); x.textAlign = 'left';
    let y = y0;
    lin.forEach(l => {
        const parcial = !l.pago && l.valor < l.total - 0.005, valor = brl(l.pago ? l.total : l.valor), cy = y + rowH / 2;
        sombra(18, 5, .08); x.fillStyle = '#fff'; _rrect(x, pad / 2, y, W - pad, rowH, 24); x.fill(); semSombra();
        x.fillStyle = l.pago ? '#10b981' : parcial ? '#f59e0b' : '#E5383B'; x.beginPath(); x.arc(pad + 14, cy, 11, 0, 7); x.fill();
        x.font = '700 38px ' + F; const vw = x.measureText(valor).width, sub = l.pago ? 'Pago' : parcial ? 'Parcial' : 'Pendente';
        const livre = (W - pad * 2) - 54 - vw - 30; let chip = 0;
        if (l.parc) { x.font = '700 25px ' + F; chip = x.measureText(l.parc).width + 30; }
        x.font = '600 35px ' + F; x.fillStyle = '#1f2433'; const dt = _ajustaTexto(x, l.desc, Math.max(120, livre - (chip ? chip + 14 : 0))); x.fillText(dt, pad + 44, cy + 12);
        if (chip) { const cx = pad + 44 + x.measureText(dt).width + 14; x.fillStyle = '#eceff7'; _rrect(x, cx, cy - 20, chip, 40, 20); x.fill(); x.fillStyle = '#4b5368'; x.font = '700 25px ' + F; x.textAlign = 'center'; x.fillText(l.parc, cx + chip / 2, cy + 9); x.textAlign = 'left'; }
        x.textAlign = 'right'; x.font = '800 38px ' + F; x.fillStyle = l.pago ? '#0f9f6e' : '#1f2433'; x.fillText(valor, W - pad - 8, cy + 4);
        x.font = '600 22px ' + F; x.fillStyle = l.pago ? '#0f9f6e' : parcial ? '#b45309' : '#b42334'; x.fillText(sub, W - pad - 8, cy + 30); x.textAlign = 'left';
        y += passo;
    });
    if (extra) { x.textAlign = 'center'; x.fillStyle = '#5b6177'; x.font = '700 28px ' + F; x.fillText('+ ' + extra + ' compras (incluídas no total abaixo)', W / 2, y + 54); x.textAlign = 'left'; y += passo; }
    // --- total
    y += 28; const bg = x.createLinearGradient(0, y, W, y + boxH); bg.addColorStop(0, '#1f2433'); bg.addColorStop(1, '#0f1220');
    sombra(26, 8, .22); x.fillStyle = bg; _rrect(x, pad / 2, y, W - pad, boxH, 32); x.fill(); semSombra();
    x.fillStyle = '#fff'; x.globalAlpha = .75; x.font = '600 29px ' + F; x.fillText(tudoPago ? 'FATURA QUITADA' : 'TOTAL A PAGAR', pad + 16, y + 62); x.globalAlpha = 1;
    x.font = '800 84px ' + F; x.fillStyle = tudoPago ? '#34d399' : '#fff'; x.fillText(brl(tudoPago ? totalFatura : pendente), pad + 16, y + 150);
    if (!tudoPago && pago > 0.004) { x.font = '500 27px ' + F; x.fillStyle = 'rgba(255,255,255,.7)'; x.fillText('Já pago: ' + brl(pago) + '   •   Valor da fatura: ' + brl(totalFatura), pad + 16, y + 206); }
    // --- rodapé em área própria, abaixo do quadro (antes encostava na borda dele)
    x.textAlign = 'center'; x.fillStyle = '#8b90a0'; x.font = '500 25px ' + F; x.fillText('Gerado em ' + dataBR(hojeISO()) + '  •  Finanças Pro', W / 2, H - 46);
    return cv;
}

// ---------- Dívidas: cobrança por WhatsApp em um toque ----------
function cobrarDividaWA(id) {
    const d = dados.dividas.find(x => x.id === Number(id)); if (!d) return;
    const pz = prazoEfetivo(d), parc = d.parcelas > 1 && !d.rec;
    const valor = parc ? (d.valorParcela || d.valor) : d.valor;
    const msg = 'Olá, ' + (d.nome || '').trim().split(' ')[0] + '! Tudo bem? 😊\nPassando para lembrar do valor de *' + brl(valor) + '*'
        + (parc ? ' (parcela ' + ((d.pagas || 0) + 1) + '/' + d.parcelas + ')' : '') + (d.desc ? ' referente a ' + d.desc : '')
        + (pz ? ', com vencimento em *' + dataBR(pz) + '*' : '') + '.\nQualquer dúvida é só me chamar. Obrigado(a)!';
    window.open(linkWhats(d.whats, msg), '_blank');
}

// ---------- Gastos por forma de pagamento ----------
const FORMAS_IC = { 'Pix': 'fa-bolt', 'Dinheiro': 'fa-money-bill-wave', 'Débito': 'fa-credit-card', 'Crédito': 'fa-credit-card', 'Boleto': 'fa-barcode', 'Transferência': 'fa-right-left', 'Outro': 'fa-ellipsis', 'Não informado': 'fa-circle-question' };
const FORMAS_COR = { 'Pix': '#10b981', 'Dinheiro': '#84cc16', 'Débito': '#3b82f6', 'Crédito': '#7a1a85', 'Boleto': '#f59e0b', 'Transferência': '#14b8a6', 'Outro': '#94a3b8', 'Não informado': '#cbd5e1' };
function gastosPorForma(ym, dia) {
    const g = {}; let t = 0;
    efetivosDe(ym).filter(m => m.tipo === 'saida' && m.data && (dia ? m.data === dia : m.data.startsWith(ym))).forEach(m => {
        const f = m.forma || ((m.cartaoId || m.idRelacionado || m.virtual || m.cat === 'Cartão') ? 'Crédito' : 'Não informado');
        g[f] = (g[f] || 0) + m.valor; t += m.valor;
    });
    return { g, t };
}
function renderFormasPagamento() {
    const el = document.getElementById('gastos-forma'); if (!el) return;
    const { g, t } = gastosPorForma(_mesSel(), diaAtual), ks = Object.keys(g).sort((a, b) => g[b] - g[a]);
    el.innerHTML = !ks.length ? '<p class="text-center text-muted small py-3 mb-0">Sem gastos neste mês.</p>' : ks.map(k => {
        const p = t ? g[k] / t * 100 : 0, c = FORMAS_COR[k] || '#94a3b8';
        return '<div class="fg-linha"><div class="d-flex justify-content-between align-items-center"><span class="fw-semibold"><i class="fas ' + (FORMAS_IC[k] || 'fa-ellipsis') + ' me-2" style="color:' + c + '"></i>' + escaparHTML(k) + '</span><span><b class="money-value">' + brl(g[k]) + '</b> <small class="text-muted">' + p.toFixed(0) + '%</small></span></div><div class="fg-bar"><div style="width:' + p + '%;background:' + c + '"></div></div></div>';
    }).join('');
}

// ---------- Exportar o mês: planilha (.xlsx) e PDF ----------
function _crc32(b) { let c = 0xFFFFFFFF; for (let i = 0; i < b.length; i++) { c ^= b[i]; for (let k = 0; k < 8; k++) c = (c >>> 1) ^ (0xEDB88320 & -(c & 1)); } return (c ^ 0xFFFFFFFF) >>> 0; }
function _zip(files) { // zip sem compressão (suficiente para .xlsx)
    const enc = new TextEncoder(), u16 = n => [n & 255, (n >> 8) & 255], u32 = n => [n & 255, (n >> 8) & 255, (n >> 16) & 255, (n >>> 24) & 255];
    const parts = [], cen = []; let off = 0;
    files.forEach(f => {
        const nm = enc.encode(f.name), d = enc.encode(f.data), crc = _crc32(d);
        const lh = Uint8Array.from([0x50, 0x4b, 3, 4, 20, 0, 0, 8, 0, 0, 0, 0, 33, 0, ...u32(crc), ...u32(d.length), ...u32(d.length), ...u16(nm.length), 0, 0]);
        parts.push(lh, nm, d);
        cen.push(Uint8Array.from([0x50, 0x4b, 1, 2, 20, 0, 20, 0, 0, 8, 0, 0, 0, 0, 33, 0, ...u32(crc), ...u32(d.length), ...u32(d.length), ...u16(nm.length), 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, ...u32(off)]), nm);
        off += lh.length + nm.length + d.length;
    });
    const csz = cen.reduce((a, c) => a + c.length, 0);
    parts.push(...cen, Uint8Array.from([0x50, 0x4b, 5, 6, 0, 0, 0, 0, ...u16(files.length), ...u16(files.length), ...u32(csz), ...u32(off), 0, 0]));
    return new Blob(parts, { type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet' });
}
function _xlsx(abas) { // abas: [{nome, linhas:[[valor|{v,b}...]]}]  números viram células numéricas
    const X = t => String(t).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;'), col = i => { let s = ''; for (i++; i > 0; i = Math.floor((i - 1) / 26)) s = String.fromCharCode(65 + (i - 1) % 26) + s; return s; };
    const sheets = abas.map(a => '<?xml version="1.0" encoding="UTF-8" standalone="yes"?><worksheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main"><cols><col min="1" max="8" width="22" customWidth="1"/></cols><sheetData>'
        + a.linhas.map((l, r) => '<row r="' + (r + 1) + '">' + l.map((c, i) => {
            const bold = c && typeof c === 'object' ? c.b : false, v = c && typeof c === 'object' ? c.v : c, ref = col(i) + (r + 1);
            if (typeof v === 'number') return '<c r="' + ref + '" s="' + (bold ? 3 : 2) + '"><v>' + v + '</v></c>';
            return '<c r="' + ref + '" t="inlineStr"' + (bold ? ' s="1"' : '') + '><is><t>' + X(v == null ? '' : v) + '</t></is></c>';
        }).join('') + '</row>').join('') + '</sheetData></worksheet>');
    const H = '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>';
    const files = [
        { name: '[Content_Types].xml', data: H + '<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="xml" ContentType="application/xml"/><Override PartName="/xl/workbook.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.sheet.main+xml"/><Override PartName="/xl/styles.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.styles+xml"/>' + abas.map((_, i) => '<Override PartName="/xl/worksheets/sheet' + (i + 1) + '.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.worksheet+xml"/>').join('') + '</Types>' },
        { name: '_rels/.rels', data: H + '<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument" Target="xl/workbook.xml"/></Relationships>' },
        { name: 'xl/workbook.xml', data: H + '<workbook xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships"><sheets>' + abas.map((a, i) => '<sheet name="' + X(a.nome) + '" sheetId="' + (i + 1) + '" r:id="rId' + (i + 1) + '"/>').join('') + '</sheets></workbook>' },
        { name: 'xl/_rels/workbook.xml.rels', data: H + '<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">' + abas.map((_, i) => '<Relationship Id="rId' + (i + 1) + '" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/worksheet" Target="worksheets/sheet' + (i + 1) + '.xml"/>').join('') + '<Relationship Id="rId' + (abas.length + 1) + '" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/styles" Target="styles.xml"/></Relationships>' },
        { name: 'xl/styles.xml', data: H + '<styleSheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main"><fonts count="2"><font><sz val="11"/><name val="Calibri"/></font><font><b/><sz val="11"/><name val="Calibri"/></font></fonts><fills count="2"><fill><patternFill patternType="none"/></fill><fill><patternFill patternType="gray125"/></fill></fills><borders count="1"><border><left/><right/><top/><bottom/><diagonal/></border></borders><cellStyleXfs count="1"><xf numFmtId="0" fontId="0" fillId="0" borderId="0"/></cellStyleXfs><cellXfs count="4"><xf numFmtId="0" fontId="0" fillId="0" borderId="0" xfId="0"/><xf numFmtId="0" fontId="1" fillId="0" borderId="0" xfId="0" applyFont="1"/><xf numFmtId="4" fontId="0" fillId="0" borderId="0" xfId="0" applyNumberFormat="1"/><xf numFmtId="4" fontId="1" fillId="0" borderId="0" xfId="0" applyFont="1" applyNumberFormat="1"/></cellXfs><cellStyles count="1"><cellStyle name="Normal" xfId="0" builtinId="0"/></cellStyles></styleSheet>' },
        ...sheets.map((d, i) => ({ name: 'xl/worksheets/sheet' + (i + 1) + '.xml', data: d }))
    ];
    return _zip(files);
}
function _dadosMes(ym) {
    const linhas = efetivosDe(ym).filter(m => m.data && m.data.startsWith(ym)).sort((a, b) => a.data.localeCompare(b.data) || (a.hora || '').localeCompare(b.hora || ''));
    const rec = linhas.filter(m => m.tipo === 'entrada').reduce((a, m) => a + m.valor, 0), desp = linhas.filter(m => m.tipo !== 'entrada').reduce((a, m) => a + m.valor, 0);
    return { linhas, rec, desp, saldo: rec - desp, cat: gastoPorCategoria(ym), forma: gastosPorForma(ym).g };
}
function exportarPlanilhaMes() {
    const ym = _mesSel(), d = _dadosMes(ym); if (!d.linhas.length) return erro('Nenhum lançamento neste mês.');
    const B = v => ({ v, b: true }), ord = o => Object.entries(o).sort((a, b) => b[1] - a[1]);
    const abas = [
        { nome: 'Resumo', linhas: [[B('Relatório financeiro'), _lbl(ym)], [], [B('Receitas'), d.rec], [B('Despesas'), d.desp], [B('Saldo'), { v: d.saldo, b: true }]] },
        { nome: 'Extrato', linhas: [[B('Data'), B('Descrição'), B('Categoria'), B('Tipo'), B('Forma'), B('Valor'), B('Fixo')]].concat(d.linhas.map(m => [dataBR(m.data), m.desc || '', m.cat || '', m.tipo === 'entrada' ? 'Receita' : 'Despesa', m.forma || '', m.tipo === 'entrada' ? m.valor : -m.valor, m.fixo ? 'Sim' : 'Não'])) },
        { nome: 'Por categoria', linhas: [[B('Categoria'), B('Total gasto')]].concat(ord(d.cat).map(([k, v]) => [k, v])) },
        { nome: 'Por forma de pagamento', linhas: [[B('Forma'), B('Total gasto')]].concat(ord(d.forma).map(([k, v]) => [k, v])) }
    ];
    baixarBlob(_xlsx(abas), 'financas_' + ym + '.xlsx'); avisar('Planilha gerada');
}
function imprimirHTML(html) {
    const f = document.createElement('iframe'); f.style.cssText = 'position:fixed;right:0;bottom:0;width:0;height:0;border:0'; document.body.appendChild(f);
    const doc = f.contentWindow.document; doc.open(); doc.write(html); doc.close();
    setTimeout(() => { f.contentWindow.focus(); f.contentWindow.print(); setTimeout(() => f.remove(), 60000); }, 400);
}
function exportarPDFMes() {
    const ym = _mesSel(), d = _dadosMes(ym); if (!d.linhas.length) return erro('Nenhum lançamento neste mês.');
    const E = escaparHTML, ord = o => Object.entries(o).sort((a, b) => b[1] - a[1]), tab = (cab, l) => '<table><thead><tr>' + cab.map(c => '<th>' + c + '</th>').join('') + '</tr></thead><tbody>' + l.map(r => '<tr>' + r.map((c, i) => '<td' + (i === r.length - 1 && /^R\$|^-R\$/.test(c) ? ' class="r"' : '') + '>' + E(c) + '</td>').join('') + '</tr>').join('') + '</tbody></table>';
    const html = '<!DOCTYPE html><html lang="pt-br"><head><meta charset="utf-8"><title>Relatório ' + _lbl(ym) + '</title><style>body{font-family:Arial,sans-serif;color:#1f2433;padding:24px;font-size:12px}h1{font-size:20px;margin:0 0 4px}h2{font-size:14px;margin:22px 0 8px;color:#3d0044}.sub{color:#777;margin-bottom:14px}.res{display:flex;gap:10px}.res div{flex:1;border:1px solid #ddd;border-radius:8px;padding:10px}.res b{display:block;font-size:16px;margin-top:4px}table{width:100%;border-collapse:collapse}th,td{padding:5px 6px;border-bottom:1px solid #e5e7eb;text-align:left}th{background:#f3f4f6}.r{text-align:right;white-space:nowrap}.g{color:#059669}.p{color:#dc2626}@media print{@page{margin:12mm}}</style></head><body>'
        + '<h1>Relatório financeiro — ' + _lbl(ym) + '</h1><div class="sub">Gerado em ' + dataBR(hojeISO()) + ' • Finanças Pro</div>'
        + '<div class="res"><div>Receitas<b class="g">' + brl(d.rec) + '</b></div><div>Despesas<b class="p">' + brl(d.desp) + '</b></div><div>Saldo<b>' + brl(d.saldo) + '</b></div></div>'
        + '<h2>Gastos por categoria</h2>' + tab(['Categoria', 'Total'], ord(d.cat).map(([k, v]) => [k, brl(v)]))
        + '<h2>Gastos por forma de pagamento</h2>' + tab(['Forma', 'Total'], ord(d.forma).map(([k, v]) => [k, brl(v)]))
        + '<h2>Extrato do mês</h2>' + tab(['Data', 'Descrição', 'Categoria', 'Tipo', 'Valor'], d.linhas.map(m => [dataBR(m.data), m.desc || '', m.cat || '', m.tipo === 'entrada' ? 'Receita' : 'Despesa', (m.tipo === 'entrada' ? '' : '-') + brl(m.valor)])) + '</body></html>';
    imprimirHTML(html); avisar('Na janela que abrir, escolha "Salvar como PDF"');
}

// ---------- Backup semanal ----------
const DIAS_BACKUP = 7;
function backupAtrasado() { const ub = dados.config.ultimoBackup; return dados.movs.length > 5 && (!ub || Date.now() - ub > DIAS_BACKUP * 864e5); }
function lembrarBackupSemanal() {
    if (ehVisitante() || !backupAtrasado() || document.getElementById('tela-pin') || (document.getElementById('tela-login') || {}).style && document.getElementById('tela-login').style.display !== 'none') return;
    const hoje = hojeISO(); if (dados.config.backupLembradoEm === hoje) return;
    dados.config.backupLembradoEm = hoje; persistir();
    const ub = dados.config.ultimoBackup, dias = ub ? Math.floor((Date.now() - ub) / 864e5) : null;
    modalDin('modalBackupSemanal', '<div class="modal-body p-4 text-center"><i class="fas fa-floppy-disk fs-1 mb-2" style="color:var(--purple)"></i><h5 class="fw-bold">Hora do backup semanal</h5><p class="text-muted small">' + (dias === null ? 'Você ainda não exportou nenhum backup.' : 'Seu último backup foi há ' + dias + ' dias.') + ' Guarde o arquivo no Drive, iCloud ou WhatsApp para não perder seus dados.</p><button class="btn btn-purple w-100 py-2 text-white fw-bold rounded-4 mb-2" style="background:var(--purple)" onclick="exportarBackup();bootstrap.Modal.getInstance(document.getElementById(\'modalBackupSemanal\')).hide()">Exportar agora</button><button class="btn btn-link text-muted" data-bs-dismiss="modal">Lembrar depois</button></div>').show();
}

// ---------- Instalar no celular ----------
function abrirInstalarApp() {
    const ios = /iphone|ipad|ipod/i.test(navigator.userAgent);
    modalDin('modalInstalar', '<div class="modal-body p-4"><h5 class="fw-bold mb-3"><i class="fas fa-mobile-screen me-2"></i>Instalar no celular</h5>'
        + '<div class="mb-3' + (ios ? ' fw-semibold' : '') + '"><b><i class="fab fa-apple me-1"></i> iPhone / iPad</b><ol class="small mb-0 ps-3"><li>Abra este endereço no <b>Safari</b>.</li><li>Toque em <b>Compartilhar</b> <i class="fas fa-arrow-up-from-bracket"></i>.</li><li>Escolha <b>Adicionar à Tela de Início</b> e confirme.</li></ol></div>'
        + '<div><b><i class="fab fa-android me-1"></i> Android</b><ol class="small mb-0 ps-3"><li>Abra no <b>Chrome</b>.</li><li>Toque em <b>⋮</b> e depois em <b>Instalar app</b> (ou Adicionar à tela inicial).</li></ol></div>'
        + '<p class="small text-muted mt-3 mb-0">Depois de instalado, abre em tela cheia, como um app, e funciona sem internet.</p></div>').show();
}

// ---------- Avisos / notificações ----------
const AV_IC = { erro: 'fa-circle-exclamation text-danger', aviso: 'fa-triangle-exclamation text-warning', cartao: 'fa-credit-card', grafico: 'fa-chart-pie', backup: 'fa-floppy-disk' };
function _quando(p, hoje) { const d = Math.round((p - hoje) / 864e5); return d === 0 ? 'HOJE' : d === 1 ? 'AMANHÃ' : ''; }
function coletarAvisos() {
    const hoje = new Date(); hoje.setHours(0, 0, 0, 0); const av = [];
    const lim = d => new Date(hoje.getTime() + (parseInt(d.lembrete) || 3) * 864e5);
    const venceTxt = (d, p, dt) => { const q = _quando(p, hoje); return '[aviso] ' + (d.tipo === 'eu-devo' ? 'A PAGAR' : 'A RECEBER') + (q ? ' ' + q : '') + ': ' + d.nome + (q === 'HOJE' ? ' vence hoje (' + dt + ')' : q === 'AMANHÃ' ? ' vence amanhã (' + dt + ')' : ' vence ' + dt); };
    dados.dividas.filter(d => ehAgenda(d)).forEach(d => { // diária: um aviso resumido
        const rs = resumoDiaria(d), h = hojeISO();
        if (rs.atrasadas.length) av.push('[erro] ' + (d.tipo === 'eu-devo' ? 'VENCIDA' : 'ATRASADO') + ': ' + d.nome + ' — ' + rs.atrasadas.length + (ehSemanal(d) ? ' semana(s) em aberto (' : ' dia(s) em aberto (') + brl(rs.atrasado) + ')');
        const hojeO = rs.abertas.find(o => o.data === h); if (hojeO) av.push(venceTxt(d, hoje, h.split('-').reverse().join('/')));
    });
    dados.dividas.filter(d => d.rec && !ehAgenda(d)).forEach(d => ocorrenciasRec(d, hojeISO().substring(0, 7)).filter(o => !o.pago).forEach(o => {
        const p = new Date(o.data + 'T00:00:00'), dt = o.data.split('-').reverse().join('/');
        if (p < hoje) av.push('[erro] ' + (d.tipo === 'eu-devo' ? 'VENCIDA' : 'ATRASADO') + ': ' + d.nome + ' (' + dt + ')');
        else if (p <= lim(d)) av.push(venceTxt(d, p, dt));
    }));
    dados.dividas.filter(d => !d.rec).forEach(d => {
        if (!d.prazo) return;
        const p = new Date(d.prazo + 'T00:00:00'), dt = d.prazo.split('-').reverse().join('/');
        if (p < hoje) av.push('[erro] VENCIDA: ' + d.nome + ' (' + dt + ')');
        else if (p <= lim(d)) av.push(venceTxt(d, p, dt));
    });
    dados.cartoes.forEach(c => {
        const v = parseInt(c.vence); if (!v || c.tipo === 'Débito') return;
        for (let i = 0; i <= 3; i++) { const x = new Date(hoje); x.setDate(x.getDate() + i); if (x.getDate() === v) { av.push('[cartao] Fatura do ' + c.nome + (i === 0 ? ' vence HOJE (dia ' + v + ')' : i === 1 ? ' vence AMANHÃ (dia ' + v + ')' : ' vence dia ' + v)); break; } }
    });
    const ym = _mesSel(), r = saldoMesDe(ym);
    if (r.e > 0 && r.s > r.e * 0.8) av.push('[grafico] Você já gastou ' + Math.round(r.s / r.e * 100) + '% das receitas de ' + _lbl(ym) + '.');
    const gasto = gastoPorCategoria(ym);
    Object.entries(dados.orcamentos || {}).forEach(([c, l]) => { const p = (gasto[c] || 0) / l * 100; if (p >= 100) av.push('[erro] Orçamento estourado em ' + c + ' (' + Math.round(p) + '%)'); else if (p >= 80) av.push('[aviso] ' + c + ': ' + Math.round(p) + '% do orçamento'); });
    if (backupAtrasado()) av.push('[backup] Faça seu backup semanal: Menu → Exportar Dados.');
    return av;
}
function _hashAv(t) { let h = 0; for (const c of t) h = (h * 31 + c.charCodeAt(0)) >>> 0; return 'a' + h.toString(36); }
function avisosLista() { // avisos atuais, sem os excluídos, com a marca de lida
    const cfg = dados.config; cfg.avisosLidos = cfg.avisosLidos || {}; cfg.avisosExcluidos = cfg.avisosExcluidos || {};
    const todos = coletarAvisos().map(s => ({ id: _hashAv(s), tipo: (s.match(/^\[(\w+)\]/) || [])[1] || 'aviso', texto: s.replace(/^\[\w+\]\s*/, '') }));
    const ids = new Set(todos.map(x => x.id));
    [cfg.avisosLidos, cfg.avisosExcluidos].forEach(o => Object.keys(o).forEach(k => { if (!ids.has(k)) delete o[k]; }));
    return todos.filter(x => !cfg.avisosExcluidos[x.id]).map(x => ({ ...x, lida: !!cfg.avisosLidos[x.id] }));
}
function atualizarBadges() {
    const n = avisosLista().filter(x => !x.lida).length;
    ['hero-badge', 'fp-badge'].forEach(id => { const b = document.getElementById(id); if (b) { b.innerText = n; b.classList.toggle('d-none', n === 0); if (b.parentNode) b.parentNode.classList.toggle('tem-aviso', n > 0); } });
}
let _ntFiltro = 'todas';
const NT_GRUPOS = { urg: ['Urgente', 'fa-triangle-exclamation'], prox: ['Próximos dias', 'fa-calendar-day'], info: ['Resumo e dicas', 'fa-lightbulb'] };
function _avFormatar(x) { // transforma o texto do aviso em título, descrição, etiqueta e ícone
    const t = x.texto; let m;
    const dias = d => { const [dd, mm, aa] = d.split('/').map(Number), h = new Date(); h.setHours(0, 0, 0, 0); return Math.round((new Date(aa, mm - 1, dd) - h) / 864e5); };
    if ((m = t.match(/^(A PAGAR|A RECEBER)(?: (HOJE|AMANHÃ))?: (.+?) vence (?:hoje |amanhã )?\(?(\d{2}\/\d{2}\/\d{4})\)?$/))) {
        const pagar = m[1] === 'A PAGAR', n = dias(m[4]);
        return { grupo: 'prox', cor: pagar ? 'ambar' : 'verde', ic: pagar ? 'fa-hand-holding-dollar' : 'fa-sack-dollar', titulo: m[3], desc: (pagar ? 'Conta a pagar' : 'Valor a receber') + ' · vence ' + m[4].slice(0, 5), chip: m[2] || (n > 1 ? 'em ' + n + ' dias' : 'em breve'), chipCls: m[2] === 'HOJE' ? 'hoje' : 'prox', destino: 'dividas' };
    }
    if ((m = t.match(/^(VENCIDA|ATRASADO): (.+)$/))) {
        let nome = m[2], desc = m[1] === 'VENCIDA' ? 'Vencida' : 'Em atraso'; const a = m[2].match(/^(.+?) \((\d{2}\/\d{2}\/\d{4})\)$/), b = m[2].match(/^(.+?) — (.+)$/);
        if (a) { nome = a[1]; desc = 'Venceu em ' + a[2].slice(0, 5); } else if (b) { nome = b[1]; desc = b[2]; }
        return { grupo: 'urg', cor: 'verm', ic: 'fa-triangle-exclamation', titulo: nome, desc, chip: m[1] === 'VENCIDA' ? 'VENCIDA' : 'ATRASADO', chipCls: 'urg', destino: 'dividas' };
    }
    if ((m = t.match(/^Fatura do (.+?) vence (?:(HOJE|AMANHÃ) \()?dia (\d+)\)?$/))) return { grupo: 'prox', cor: 'azul', ic: 'fa-credit-card', titulo: 'Fatura do ' + m[1], desc: 'Vencimento no dia ' + m[3], chip: m[2] || 'dia ' + m[3], chipCls: m[2] === 'HOJE' ? 'hoje' : 'prox', destino: 'cartoes' };
    if ((m = t.match(/^Orçamento estourado em (.+?) \((\d+)%\)$/))) return { grupo: 'urg', cor: 'verm', ic: 'fa-chart-pie', titulo: 'Orçamento estourado', desc: m[1] + ' passou do limite do mês', chip: m[2] + '%', chipCls: 'urg', destino: 'aba-orcamento' };
    if ((m = t.match(/^(.+?): (\d+)% do orçamento$/))) return { grupo: 'prox', cor: 'ambar', ic: 'fa-chart-pie', titulo: 'Orçamento de ' + m[1], desc: 'Você já usou ' + m[2] + '% do limite', chip: m[2] + '%', chipCls: 'hoje', destino: 'aba-orcamento' };
    if ((m = t.match(/^Você já gastou (\d+)% das receitas de (.+)\.$/))) return { grupo: 'info', cor: 'ambar', ic: 'fa-chart-pie', titulo: 'Gastos altos neste mês', desc: 'Você já gastou ' + m[1] + '% das receitas de ' + m[2], chip: m[1] + '%', chipCls: 'hoje', destino: 'aba-graficos' };
    if (x.tipo === 'backup') return { grupo: 'info', cor: 'cinza', ic: 'fa-floppy-disk', titulo: 'Hora do backup', desc: 'Exporte seus dados para não perder nada', chip: 'semanal', chipCls: 'prox', destino: 'backup' };
    return { grupo: x.tipo === 'erro' ? 'urg' : 'prox', cor: x.tipo === 'erro' ? 'verm' : 'ambar', ic: 'fa-bell', titulo: t, desc: '', chip: '', chipCls: '', destino: '' };
}
function _avMudou() { persistir(); atualizarBadges(); desenharNotificacoes(); }
function avisoAlternarLida(id) { const o = dados.config.avisosLidos; if (o[id]) delete o[id]; else o[id] = 1; _avMudou(); }
function avisoExcluir(id) {
    const el = document.querySelector('.nt-card[data-aid="' + id + '"]'); dados.config.avisosExcluidos[id] = 1; persistir(); atualizarBadges();
    if (el && !_reduzMov()) { el.classList.add('saindo'); setTimeout(desenharNotificacoes, 260); } else desenharNotificacoes();
}
function avisosLerTodos() { avisosLista().forEach(x => { dados.config.avisosLidos[x.id] = 1; }); _avMudou(); }
function avisosLimparTodos() { if (!confirm('Excluir todas as notificações?')) return; avisosLista().forEach(x => { dados.config.avisosExcluidos[x.id] = 1; }); _avMudou(); }
function setNtFiltro(f) { _ntFiltro = f; desenharNotificacoes(); }
function avisoAbrir(id, destino) { // tocar na notificação marca como lida e leva para a tela do assunto
    dados.config.avisosLidos[id] = 1; persistir(); atualizarBadges(); ocultarModal('modalAvisos');
    setTimeout(() => { if (destino === 'backup') exportarBackup(); else if (destino) showSection(destino); }, 250);
}
function desenharNotificacoes() {
    const raiz = document.getElementById('nt-raiz'); if (!raiz) return;
    const todas = avisosLista().map(x => ({ ...x, f: _avFormatar(x) })), nao = todas.filter(x => !x.lida).length, urg = todas.filter(x => x.f.grupo === 'urg' && !x.lida).length, hoje = todas.filter(x => x.f.chipCls === 'hoje' && x.f.grupo === 'prox' && !x.lida).length;
    const lista = _ntFiltro === 'nao' ? todas.filter(x => !x.lida) : todas; let i = 0;
    const resumo = !todas.length ? 'Tudo em dia' : (nao ? [urg ? urg + (urg === 1 ? ' urgente' : ' urgentes') : '', hoje ? hoje + ' para hoje' : '', (nao - urg - hoje) > 0 && (urg || hoje) ? (nao - urg - hoje) + ((nao - urg - hoje) === 1 ? ' outra' : ' outras') : (!urg && !hoje ? nao + (nao === 1 ? ' não lida' : ' não lidas') : '')].filter(Boolean).join(' · ') : 'Tudo lido');
    const card = x => { const f = x.f; return '<div class="nt-card ' + f.cor + (x.lida ? ' lida' : '') + '" data-aid="' + x.id + '" style="--i:' + (i++) + '"><button type="button" class="nt-corpo" onclick="avisoAbrir(\'' + x.id + '\',\'' + f.destino + '\')">'
        + '<span class="nt-ic"><i class="fas ' + f.ic + '"></i>' + (x.lida ? '' : '<i class="nt-dot"></i>') + '</span><span class="nt-tx"><b>' + escaparHTML(f.titulo) + '</b>' + (f.desc ? '<small>' + escaparHTML(f.desc) + '</small>' : '') + '</span>' + (f.chip ? '<span class="nt-chip ' + f.chipCls + '">' + escaparHTML(f.chip) + '</span>' : '') + '</button>'
        + '<div class="nt-acoes"><button type="button" class="nt-a" onclick="avisoAlternarLida(\'' + x.id + '\')" aria-label="' + (x.lida ? 'Marcar como não lida' : 'Marcar como lida') + '"><i class="fas ' + (x.lida ? 'fa-envelope' : 'fa-envelope-open') + '"></i></button><button type="button" class="nt-a del" onclick="avisoExcluir(\'' + x.id + '\')" aria-label="Excluir"><i class="fas fa-xmark"></i></button></div></div>'; };
    const grupos = ['urg', 'prox', 'info'].map(g => { const it = lista.filter(x => x.f.grupo === g); return it.length ? '<div class="nt-grupo"><div class="nt-gh"><i class="fas ' + NT_GRUPOS[g][1] + '"></i>' + NT_GRUPOS[g][0] + '<span>' + it.length + '</span></div>' + it.map(card).join('') + '</div>' : ''; }).join('');
    const vazio = '<div class="nt-vazio"><img src="img/mascote.png" alt="" width="120" height="120"><b>' + (todas.length ? 'Nada não lido' : 'Tudo em dia!') + '</b><small>' + (todas.length ? 'Você já viu todas as notificações.' : 'Nenhuma conta vencendo nem alerta no momento.') + '</small></div>';
    raiz.innerHTML = '<div class="nt-head"><div><h5>Notificações</h5><small>' + resumo + '</small></div></div>'
        + (todas.length ? '<div class="nt-filtros"><button type="button" class="' + (_ntFiltro === 'todas' ? 'on' : '') + '" onclick="setNtFiltro(\'todas\')">Todas <b>' + todas.length + '</b></button><button type="button" class="' + (_ntFiltro === 'nao' ? 'on' : '') + '" onclick="setNtFiltro(\'nao\')">Não lidas <b>' + nao + '</b></button></div>' : '')
        + '<div class="nt-lista">' + (grupos || vazio) + '</div>'
        + (todas.length ? '<div class="nt-rodape"><button type="button" onclick="avisosLerTodos()"' + (nao ? '' : ' disabled') + '><i class="fas fa-check-double"></i> Marcar todas como lidas</button><button type="button" class="perigo" onclick="avisosLimparTodos()"><i class="fas fa-broom"></i> Limpar</button></div>' : '');
}
function abrirNotificacoes() {
    _ntFiltro = 'todas'; modalDin('modalAvisos', '<div class="modal-body p-0"><div id="nt-raiz"></div></div>').show(); desenharNotificacoes();
}

/* ===================================================================
   14. CALCULADORA
   Ícone no topo → painel flutuante → bolha. Arrastar até o X guarda no topo.
   =================================================================== */
let _calcEst = 'docked', calcExpr = '', calcRes = null, calcHist = [];
try { calcHist = JSON.parse(localStorage.getItem('fp_calc_hist') || '[]'); } catch (e) { calcHist = []; }
// ---- calculadora: expressão, % (como nos celulares), parênteses e histórico ----
function calcAvaliar(expr) { // devolve número ou NaN. "200+10%" = 220 ; "200×10%" = 20 ; "50%" = 0,5
    const t = []; let i = 0; const e = expr.replace(/\s+/g, '');
    while (i < e.length) { const c = e[i]; if (/[0-9,]/.test(c)) { let n = ''; while (i < e.length && /[0-9,]/.test(e[i])) n += e[i++]; t.push({ n: parseFloat(n.replace(',', '.')) }); } else { t.push({ o: c }); i++; } }
    let p = 0; const pk = () => t[p], nx = () => t[p++];
    function fator() {
        const k = nx(); if (!k) return null; let r;
        if (k.n !== undefined) r = { v: k.n }; else if (k.o === '−') { const f = fator(); if (!f) return null; r = { v: -f.v }; }
        else if (k.o === '(') { const v = soma(); if (v === null) return null; if (pk() && pk().o === ')') nx(); r = { v }; } else return null;
        while (pk() && pk().o === '%') { nx(); r = { v: r.v / 100, pct: true }; }
        return r;
    }
    function termo() { let a = fator(); if (!a) return null; let pct = a.pct, v = a.v; while (pk() && (pk().o === '×' || pk().o === '÷')) { const o = nx().o, b = fator(); if (!b) return null; v = o === '×' ? v * b.v : v / b.v; pct = false; } return { v, pct }; }
    function soma() {
        let a = termo(); if (!a) return null; let v = a.v;
        while (pk() && (pk().o === '+' || pk().o === '−')) { const o = nx().o, b = termo(); if (!b) return null; const val = b.pct ? v * b.v : b.v; v = o === '+' ? v + val : v - val; }
        return v;
    }
    const r = soma(); return r === null || p < t.length ? NaN : r;
}
function calcFmt(n) { if (!isFinite(n)) return 'Erro'; return Number(n.toFixed(10)).toLocaleString('pt-BR', { maximumFractionDigits: 10 }); }
function calcPreview() { // resultado ao vivo (fecha parênteses abertos)
    if (!calcExpr) return NaN; const ab = (calcExpr.match(/\(/g) || []).length - (calcExpr.match(/\)/g) || []).length;
    return calcAvaliar(calcExpr.replace(/[+−×÷(]+$/, '') + ')'.repeat(Math.max(0, ab)));
}
function calcRender() {
    const d = document.getElementById('calc-display'), ex = document.getElementById('calc-expr'); if (!d) return;
    if (calcRes !== null) { ex.innerText = calcRes.expr + ' ='; d.value = calcFmt(calcRes.v); }
    else { ex.innerText = calcExpr; const pv = calcPreview(); d.value = !calcExpr ? '0' : (isNaN(pv) || /^[−]?[0-9,]+$/.test(calcExpr) ? (calcExpr.match(/[0-9,]+$/) || [calcExpr])[0] || '0' : calcFmt(pv)); }
    const h = document.getElementById('calc-hist'); if (!h) return;
    h.innerHTML = calcHist.length ? calcHist.map((x, i) => '<div class="calc-h" onclick="calcUsarHist(' + i + ')"><span>' + escaparHTML(x.expr) + '</span><b>= ' + calcFmt(x.v) + '</b></div>').join('') : '<div class="calc-hist-vazio">O histórico dos cálculos aparece aqui</div>';
    h.scrollTop = h.scrollHeight;
}
function calcTecla(t) {
    const ops = ['+', '−', '×', '÷'];
    if (calcRes !== null) { if (/^[0-9,(]$/.test(t)) { calcExpr = ''; } else if (ops.includes(t) || t === '%') calcExpr = calcFmt(calcRes.v).replace(/\./g, ''); else if (t === '⌫' || t === 'C') { calcExpr = ''; } calcRes = null; }
    if (/^[0-9]$/.test(t)) { if (/\)$|%$/.test(calcExpr)) calcExpr += '×'; calcExpr += t; }
    else if (t === ',') { const ult = (calcExpr.match(/[0-9,]*$/) || [''])[0]; if (ult.includes(',')) return; calcExpr += ult ? ',' : '0,'; }
    else if (ops.includes(t)) { if (!calcExpr) { if (t === '−') calcExpr = '−'; } else if (/[+−×÷]$/.test(calcExpr)) calcExpr = calcExpr.slice(0, -1) + t; else if (!/\($/.test(calcExpr) || t === '−') calcExpr += t; }
    else if (t === '%') { if (/[0-9)%]$/.test(calcExpr)) calcExpr += '%'; }
    else if (t === '(') { if (/[0-9,)%]$/.test(calcExpr)) calcExpr += '×'; calcExpr += '('; }
    else if (t === ')') { const ab = (calcExpr.match(/\(/g) || []).length - (calcExpr.match(/\)/g) || []).length; if (ab > 0 && /[0-9,)%]$/.test(calcExpr)) calcExpr += ')'; }
    else if (t === '±') { const m = calcExpr.match(/(.*?)(−?)([0-9,]+)$/); if (m) calcExpr = m[2] ? m[1] + m[3] : m[1] + '−' + m[3]; else if (!calcExpr) calcExpr = '−'; }
    else if (t === '⌫') calcExpr = calcExpr.slice(0, -1);
    else if (t === 'C') calcExpr = '';
    else if (t === '=') {
        if (!calcExpr) return; const ab = (calcExpr.match(/\(/g) || []).length - (calcExpr.match(/\)/g) || []).length, ex = calcExpr.replace(/[+−×÷(]+$/, '') + ')'.repeat(Math.max(0, ab)), v = calcAvaliar(ex);
        if (isNaN(v) || !isFinite(v)) { calcRes = { expr: ex, v: NaN }; document.getElementById('calc-display').value = 'Erro'; document.getElementById('calc-expr').innerText = ex; calcRes = null; calcExpr = ''; return; }
        calcHist.push({ expr: ex, v: Number(v.toFixed(10)) }); calcHist = calcHist.slice(-40); try { localStorage.setItem('fp_calc_hist', JSON.stringify(calcHist)); } catch (e) { }
        calcRes = { expr: ex, v: Number(v.toFixed(10)) }; calcExpr = '';
    }
    calcRender();
}
function calcUsarHist(i) { const x = calcHist[i]; if (!x) return; calcRes = null; calcExpr = calcFmt(x.v).replace(/\./g, '').replace('-', '−'); calcRender(); }
function calcLimparHist() { calcHist = []; try { localStorage.removeItem('fp_calc_hist'); } catch (e) { } calcRender(); }
function calcAdd(v) { calcTecla(v === '*' ? '×' : v === '/' ? '÷' : v === '-' ? '−' : v === '.' ? ',' : v); } // compatibilidade
function calcLimpar() { calcTecla('C'); } function calcApagar() { calcTecla('⌫'); } function calcResultado() { calcTecla('='); }
document.addEventListener('keydown', e => { // teclado físico quando a calculadora está aberta
    const c = document.getElementById('calc-container'); if (!c || c.style.display === 'none' || _calcEst !== 'aberta') return;
    if (e.target.closest && e.target.closest('input:not(#calc-display),textarea,select')) return;
    const k = e.key, mapa = { '*': '×', '/': '÷', '-': '−', '.': ',', 'Enter': '=', '=': '=', 'Backspace': '⌫', 'Escape': 'C', 'Delete': 'C' };
    const t = mapa[k] || (/^[0-9+,%()]$/.test(k) ? k : null); if (t) { e.preventDefault(); calcTecla(t); }
});
function _calcEls() { return { c: document.getElementById('calc-container'), b: document.getElementById('calc-bolha'), x: document.getElementById('calc-alvo') }; }
function setCalc(est) {
    _calcEst = est; const { c, b } = _calcEls();
    c.style.display = est === 'aberta' ? 'flex' : 'none'; b.style.display = est === 'bolha' ? 'flex' : 'none';
    document.querySelectorAll('.calc-dock-btn').forEach(e => e.classList.toggle('d-none', est !== 'docked'));
}
const _cl = (v, mx) => Math.max(4, Math.min(v, mx));
function abrirCalcFlutuante() {
    const { c } = _calcEls(); c.style.display = 'flex';
    if (!c.dataset.posicionada) { c.style.left = _cl(innerWidth - c.offsetWidth - 16, innerWidth - c.offsetWidth - 4) + 'px'; c.style.top = '84px'; c.style.right = 'auto'; c.dataset.posicionada = 1; }
    setCalc('aberta');
}
function minimizarCalc() { const { c, b } = _calcEls(), r = c.getBoundingClientRect(); b.style.left = _cl(r.right - 52, innerWidth - 56) + 'px'; b.style.top = _cl(r.top, innerHeight - 56) + 'px'; setCalc('bolha'); }
function restaurarCalc() { const { c, b } = _calcEls(), r = b.getBoundingClientRect(); c.style.left = _cl(r.right - c.offsetWidth, innerWidth - c.offsetWidth - 4) + 'px'; c.style.top = _cl(r.top, innerHeight - c.offsetHeight - 4) + 'px'; setCalc('aberta'); }
function acoplarCalc() { setCalc('docked'); }
function toggleCalculadora() { if (_calcEst === 'aberta') minimizarCalc(); else abrirCalcFlutuante(); }
function arrastavel(el, handle, aoClicar) { // funciona com mouse e toque
    let ativo = false, mov = false, sx, sy, ox, oy; const alvo = () => document.getElementById('calc-alvo');
    const noX = (px, py) => { const r = alvo().getBoundingClientRect(); return px >= r.left - 20 && px <= r.right + 20 && py >= r.top - 20 && py <= r.bottom + 20; };
    handle.addEventListener('pointerdown', e => { if (handle !== el && e.target.closest('button')) return; ativo = true; mov = false; sx = e.clientX; sy = e.clientY; const r = el.getBoundingClientRect(); ox = r.left; oy = r.top; handle.setPointerCapture(e.pointerId); });
    handle.addEventListener('pointermove', e => {
        if (!ativo) return; const dx = e.clientX - sx, dy = e.clientY - sy; if (!mov && Math.hypot(dx, dy) < 6) return;
        if (!mov) { mov = true; alvo().style.display = 'flex'; }
        el.style.left = _cl(ox + dx, innerWidth - el.offsetWidth - 4) + 'px'; el.style.top = _cl(oy + dy, innerHeight - 60) + 'px'; el.style.right = 'auto'; el.style.bottom = 'auto';
        alvo().classList.toggle('ativo', noX(e.clientX, e.clientY));
    });
    const fim = e => { if (!ativo) return; ativo = false; const sobre = mov && noX(e.clientX, e.clientY); alvo().style.display = 'none'; alvo().classList.remove('ativo'); if (sobre) acoplarCalc(); else if (!mov && aoClicar) aoClicar(); };
    handle.addEventListener('pointerup', fim); handle.addEventListener('pointercancel', fim);
}
function iniciarCalculadora() {
    const { c } = _calcEls(); if (!c) return; calcRender();
    if (!document.getElementById('calc-bolha')) { const b = document.createElement('button'); b.id = 'calc-bolha'; b.setAttribute('aria-label', 'Calculadora'); b.innerHTML = '<i class="fas fa-calculator"></i>'; document.body.appendChild(b); }
    if (!document.getElementById('calc-alvo')) { const x = document.createElement('div'); x.id = 'calc-alvo'; x.innerHTML = '<i class="fas fa-xmark"></i><small>Guardar no topo</small>'; document.body.appendChild(x); }
    const b = document.getElementById('calc-bolha'), hd = document.getElementById('calc-header'), ctl = hd.querySelector('.calc-controls');
    if (ctl && !ctl.querySelector('[data-guardar]')) { const k = document.createElement('button'); k.type = 'button'; k.dataset.guardar = 1; k.title = 'Guardar no topo'; k.innerHTML = '<i class="fas fa-xmark"></i>'; k.onclick = acoplarCalc; ctl.appendChild(k); }
    hd.style.touchAction = 'none'; b.style.touchAction = 'none';
    arrastavel(c, hd); arrastavel(b, b, restaurarCalc);
    setCalc('docked');
}

/* ===================================================================
   15. TEMA, PIN, BACKUP E CALENDÁRIO
   =================================================================== */
function aplicarTema() {
    const dark = !!dados.config.dark;
    document.body.setAttribute('data-bs-theme', dark ? 'dark' : 'light');
    document.querySelectorAll('.tema-ic').forEach(i => { i.classList.toggle('fa-moon', !dark); i.classList.toggle('fa-sun', dark); });
}
function toggleTema() { dados.config.dark = !dados.config.dark; aplicarTema(); persistir(); }
function aplicarVisibilidade() {
    const o = !!dados.config.oculto;
    document.body.classList.toggle('values-hidden', o);
    document.querySelectorAll('.olho-ic').forEach(i => { i.classList.toggle('fa-eye', !o); i.classList.toggle('fa-eye-slash', o); });
}
function toggleVisibilidade() { dados.config.oculto = !dados.config.oculto; aplicarVisibilidade(); persistir(); }
function aplicarCorApp() { // o app usa só o roxo (açaí)
    try { localStorage.removeItem('fp_cor'); } catch (e) { }
    delete document.documentElement.dataset.cor;
    document.querySelectorAll('meta[name="theme-color"]').forEach(m => { m.content = '#57005F'; });
    atualizarTopo();
}
// abrir o menu (⋮) não pode mexer na rolagem da tela
let _yDrop = null;
document.addEventListener('pointerdown', e => { if (e.target.closest('[data-bs-toggle="dropdown"]')) _yDrop = window.scrollY; }, true);
document.addEventListener('shown.bs.dropdown', () => {
    const y = _yDrop; if (y === null) return;
    const volta = () => { if (Math.abs(window.scrollY - y) > 4) window.scrollTo(0, y); };
    volta(); requestAnimationFrame(volta); setTimeout(volta, 80); setTimeout(volta, 250);
});
document.addEventListener('hidden.bs.dropdown', () => { _yDrop = null; });

// ---------- PIN de bloqueio ----------
const _pinH = p => hashSenha(p, 'pin-fp');
function bloquearApp() {
    if (!dados.config || !dados.config.pin || ehVisitante() || document.getElementById('tela-pin')) return;
    const d = document.createElement('div'); d.id = 'tela-pin';
    d.style.cssText = 'position:fixed;inset:0;z-index:30000;background:linear-gradient(135deg,#3d0044,#57005F);display:flex;flex-direction:column;align-items:center;justify-content:center;gap:14px;color:#fff;padding:24px';
    d.innerHTML = '<i class="fas fa-lock fa-2x"></i><h5 class="fw-bold">Finanças Pro bloqueado</h5><input id="pin-in" type="password" inputmode="numeric" maxlength="8" class="form-control text-center fs-4" style="max-width:220px;letter-spacing:.4em" placeholder="PIN"><button class="btn btn-light fw-bold px-5" id="pin-ok">Desbloquear</button>';
    document.body.appendChild(d);
    const inp = document.getElementById('pin-in');
    const tentar = async () => { if (await _pinH(inp.value) === dados.config.pin) d.remove(); else { erro('PIN incorreto!'); inp.value = ''; } };
    document.getElementById('pin-ok').onclick = tentar; inp.addEventListener('keydown', e => { if (e.key === 'Enter') tentar(); }); inp.focus();
}
async function configurarPin() {
    if (!verificarAcesso()) return;
    if (dados.config.pin && await _pinH(prompt('Digite o PIN atual:') || '') !== dados.config.pin) return erro('PIN incorreto!');
    const n = (prompt('Novo PIN (4 a 8 números). Deixe vazio para remover o bloqueio:') || '').trim();
    if (!n) { delete dados.config.pin; salvarERender(); return avisar('Bloqueio por PIN removido.'); }
    if (!/^\d{4,8}$/.test(n)) return erro('Informe de 4 a 8 números.');
    dados.config.pin = await _pinH(n); salvarERender(); avisar('PIN definido! O app bloqueia ao abrir e após 30 s em segundo plano.');
}
let _ocultoEm = 0;
document.addEventListener('visibilitychange', () => { if (document.hidden) _ocultoEm = Date.now(); else if (_ocultoEm && Date.now() - _ocultoEm > 30000) bloquearApp(); });

// ---------- Backup e importação ----------
function exportarBackup() {
    dados.config.ultimoBackup = Date.now(); persistir();
    baixarArquivo(JSON.stringify({ ...dados, notas, _exportadoEm: new Date().toISOString() }), 'backup_financas_' + hojeISO() + '.json', 'application/json');
    atualizarBadges();
}
function abrirImportar() {
    if (!verificarAcesso()) return;
    const inp = document.createElement('input'); inp.type = 'file'; inp.accept = '.json,application/json';
    inp.onchange = e => {
        const f = e.target.files[0]; if (!f) return;
        const rd = new FileReader();
        rd.onload = ev => {
            try {
                const n = JSON.parse(ev.target.result);
                if (!n || typeof n !== 'object' || Array.isArray(n) || !Array.isArray(n.movs)) throw new Error('formato');
                const nn = Array.isArray(n.notas) ? n.notas : null; delete n.notas; delete n._exportadoEm;
                const ok = normalizarDados(n);
                if (!confirm('Importar ' + ok.movs.length + ' lançamentos? Isso SUBSTITUI todos os dados atuais deste aparelho.')) return;
                if (!gravarLocal(CHAVE_DADOS, ok)) return;
                if (nn && !gravarLocal(CHAVE_NOTAS, nn)) return;
                location.reload();
            } catch (err) { erro('Arquivo inválido! Use um backup exportado pelo próprio app.'); }
        };
        rd.readAsText(f);
    };
    inp.click();
}

// ---------- Calendário (.ics: importa no Google/Apple/Outlook; UIDs fixos evitam duplicar ao reimportar) ----------
function _icsEsc(s) { return String(s || '').replace(/\\/g, '\\\\').replace(/[,;]/g, m => '\\' + m).replace(/\r?\n/g, '\\n'); }
function _icsDia(s, n) { const [a, m, d] = s.split('-').map(Number); return new Date(Date.UTC(a, m - 1, d + n)).toISOString().substring(0, 10).replace(/-/g, ''); }
function baixarCalendario(somenteId) {
    const stamp = new Date().toISOString().replace(/[-:]/g, '').substring(0, 15) + 'Z', L = ['BEGIN:VCALENDAR', 'VERSION:2.0', 'PRODID:-//Financas Pro//PT', 'CALSCALE:GREGORIAN'];
    const ev = (uid, data, titulo, desc, rr) => L.push('BEGIN:VEVENT', 'UID:' + uid + '@financaspro', 'DTSTAMP:' + stamp, 'DTSTART;VALUE=DATE:' + _icsDia(data, 0), 'DTEND;VALUE=DATE:' + _icsDia(data, 1), 'SUMMARY:' + _icsEsc(titulo), 'DESCRIPTION:' + _icsEsc(desc), ...(rr ? ['RRULE:' + rr] : []), 'BEGIN:VALARM', 'TRIGGER:-P1D', 'ACTION:DISPLAY', 'DESCRIPTION:' + _icsEsc(titulo), 'END:VALARM', 'END:VEVENT');
    let n = 0;
    dados.dividas.filter(d => ehAgenda(d) && (!somenteId || d.id === somenteId)).forEach(d => { // série semanal nos dias escolhidos, até o prazo final
        const rs = resumoDiaria(d); if (!rs.ag.length) return; const B = ['SU', 'MO', 'TU', 'WE', 'TH', 'FR', 'SA'];
        ev('divida-dia-' + d.id, rs.ag[0], (d.tipo === 'eu-devo' ? 'Pagar: ' : 'Receber: ') + d.nome + ' — ' + brl(d.valor) + (ehSemanal(d) ? '/semana' : '/dia'), d.desc || '', 'FREQ=WEEKLY;BYDAY=' + (ehSemanal(d) ? B[d.rec.diaSemana] : d.rec.semana.map(i => B[i]).join(',')) + ';UNTIL=' + rs.fim.replace(/-/g, '')); n++;
    });
    dados.dividas.filter(d => d.rec && !ehAgenda(d) && (!somenteId || d.id === somenteId)).forEach(d => diasRec(d).forEach(dia => {
        const h = hojeISO(), ym = h.substring(0, 7), ult = new Date(+ym.slice(0, 4), +ym.slice(5), 0).getDate(), dt = ym + '-' + String(Math.min(dia, ult)).padStart(2, '0');
        ev('divida-rec-' + d.id + '-' + dia, dt, (d.tipo === 'eu-devo' ? 'Pagar: ' : 'Receber: ') + d.nome + ' — ' + brl(d.valor), d.desc || '', 'FREQ=MONTHLY;BYMONTHDAY=' + dia); n++;
    }));
    dados.dividas.filter(d => !d.rec && d.prazo && (!somenteId || d.id === somenteId)).forEach(d => {
        const q = Math.max(1, (d.parcelas || 1) - (d.pagas || 0)), verbo = d.tipo === 'eu-devo' ? 'Pagar' : 'Receber'; let dt = d.prazo;
        for (let i = 0; i < q; i++) {
            const num = (d.pagas || 0) + 1 + i, val = (d.parcelas || 1) > 1 ? (d.valorParcela || d.valor) : d.valor;
            ev('divida-' + d.id + '-' + num, dt, verbo + ': ' + d.nome + ((d.parcelas || 1) > 1 ? ' (parcela ' + num + '/' + d.parcelas + ')' : '') + ' — ' + brl(val), d.desc || '', null); n++;
            dt = addMesData(dt);
        }
    });
    if (!somenteId) dados.cartoes.filter(c => c.tipo !== 'Débito' && parseInt(c.vence)).forEach(c => {
        const h = hojeISO(), ym = h.substring(0, 7), v = String(parseInt(c.vence)).padStart(2, '0'), dt = (ym + '-' + v) >= h ? ym + '-' + v : ymAdd(ym, 1) + '-' + v;
        ev('cartao-' + c.id, dt, 'Fatura ' + c.nome + ' vence', 'Vencimento mensal do cartão', 'FREQ=MONTHLY'); n++;
    });
    if (!n) return erro('Nenhuma dívida com prazo para sincronizar.');
    L.push('END:VCALENDAR');
    baixarArquivo(L.join('\r\n'), 'financas_calendario.ics', 'text/calendar');
}
function eventoCalendarioDivida(id) { baixarCalendario(Number(id)); }

/* ===================================================================
   16. INICIALIZAÇÃO
   =================================================================== */
function iniciarApp() {
    setTimeout(dicaGestosUmaVez, 3500); setTimeout(aquecerAbas, 2500);
    // migração: remove do extrato os lançamentos antigos gerados por metas (continuam no histórico da meta)
    if (!dados.migr2 && !ehVisitante()) {
        dados.movs = dados.movs.filter(m => !dados.metas.some(x => m.desc === 'Poupança: ' + x.nome || m.desc === 'Resgate: ' + x.nome));
        dados.migr2 = true; persistir();
    }
    // máscaras de moeda
    ['mov-valor', 'card-limite', 'card-anuidade', 'compra-valor', 'div-valor', 'pag-valor', 'meta-objetivo', 'revenda-vlr-compra', 'revenda-vlr-venda'].forEach(id => {
        const el = document.getElementById(id); if (el) el.addEventListener('input', mascaraMoeda);
    });
    // categorias do lançamento
    const t = document.getElementById('mov-tipo'), c = document.getElementById('mov-cat');
    t.addEventListener('change', () => { popularCategorias(t.value, null); toggleCartaoMov(); }); // entrada não usa cartão
    c.addEventListener('change', () => {
        if (c.value !== '__nova__') return;
        const n = (prompt('Nome da nova categoria:') || '').trim().slice(0, 30), l = cats()[t.value === 'entrada' ? 'entrada' : 'saida'];
        if (n && !l.some(x => x.toLowerCase() === n.toLowerCase())) { l.push(n); salvarERender(); }
        popularCategorias(t.value, n || null);
    });
    popularCategorias(t.value, null);
    const forma = document.getElementById('mov-forma'); if (forma) forma.addEventListener('change', toggleCartaoMov);
    const nomeCard = document.getElementById('card-nome'); if (nomeCard) nomeCard.addEventListener('input', detectarBanco);
    const emp = document.getElementById('compra-emprestado'); if (emp) emp.addEventListener('change', togglePessoa);
    ['compra-valor', 'compra-parcelas', 'compra-data', 'compra-fixa'].forEach(i => { const e = document.getElementById(i); if (e) { e.addEventListener('input', previewCompra); e.addEventListener('change', previewCompra); } });
    { const ev = document.getElementById('compra-valor'); if (ev) ev.addEventListener('input', resumoCompart); }
    const mm = document.getElementById('modalMeta');
    if (mm) mm.addEventListener('show.bs.modal', () => { const i = document.getElementById('meta-data-inicio'); if (i && !i.value) i.value = hojeISO(); });
    // dívidas: busca e filtro
    const bd = document.getElementById('busca-divida'); if (bd) bd.addEventListener('input', e => { buscaDividaAtual = e.target.value.toLowerCase(); renderDividas(); });
    // login: Enter envia
    ['user-login', 'pass-login'].forEach(id => { const el = document.getElementById(id); if (el) el.addEventListener('keydown', e => { if (e.key === 'Enter') fazerLogin(); }); });
    // botão X em todas as janelas
    document.querySelectorAll('.modal-content').forEach(m => {
        if (m.classList.contains('frm') || m.querySelector('.btn-close')) return; // formulários já têm o próprio X
        const x = document.createElement('button'); x.type = 'button'; x.className = 'btn-close fp-x'; x.setAttribute('data-bs-dismiss', 'modal'); x.setAttribute('aria-label', 'Fechar'); m.prepend(x);
    });
    document.addEventListener('hidden.bs.modal', () => setTimeout(limparFundosPresos, 80));
    document.addEventListener('click', e => { if (navigator.vibrate && e.target.closest('.nav-btn,.acao-rapida,.btn-add-main,.btn')) navigator.vibrate(8); });
    document.getElementById('fab-add').onclick = () => { const f = FAB_ACOES[_secAtual]; if (f) f(); };

    // sessão, tema e preferências
    if (!usuarioAtivo && localStorage.getItem('user_lembrado')) { usuarioAtivo = localStorage.getItem('user_lembrado'); sessionStorage.setItem('user_ativo', usuarioAtivo); }
    if (usuarioAtivo === 'visitante') { dados = novoDados(); notas = []; }
    if (usuarioAtivo) { document.getElementById('tela-login').style.display = 'none'; atualizarNomeUsuarioTela(usuarioAtivo); }
    else atualizarNomeUsuarioTela('Visitante');
    aplicarTema(); aplicarVisibilidade(); aplicarCorApp(); aplicarModoVisual();
    if (window.matchMedia) { const mqVisual = window.matchMedia('(min-width: 900px)'); if (mqVisual.addEventListener) mqVisual.addEventListener('change', () => { if ((dados.config.modoVisual || 'auto') === 'auto') aplicarModoVisual(); }); }
    mesAtual = hojeISO().substring(0, 7);
    if (usuarioAtivo) { limparHistoricoAntigo(); processarLancamentosFixos(); }

    iniciarCalculadora(); iniciarFormularios();
    document.body.classList.add('na-home');
    showSection('inicio');
    renderTudo();
    bloquearApp();
    setTimeout(lembrarBackupSemanal, 2500);
    if ('serviceWorker' in navigator && /^https?:$/.test(location.protocol)) navigator.serviceWorker.register('sw.js').catch(() => { });
}
document.addEventListener('DOMContentLoaded', iniciarApp);
