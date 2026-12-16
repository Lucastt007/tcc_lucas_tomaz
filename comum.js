const API = 'http://localhost:3000';
const usuario = JSON.parse(localStorage.getItem('usuario') || 'null');
const coop = usuario && usuario.tipo_usuario === 'cooperativa';
const ICO = {
  casa: '<path d="M3 11l9-8 9 8M5 10v10h14V10"/>',
  mapa: '<path d="M9 3 3 5v16l6-2 6 2 6-2V3l-6 2zM9 3v16M15 5v16"/>',
  sair: '<path d="M9 21H5V3h4M16 17l5-5-5-5M21 12H9"/>',
  editar: '<path d="M17 3a2.8 2.8 0 0 1 4 4L7.5 20.5 2 22l1.5-5.5z"/>',
  excluir: '<path d="M3 6h18M8 6V4h8v2M6 6l1 14h10l1-14"/>',
  busca: '<circle cx="11" cy="11" r="7"/><path d="m21 21-4.3-4.3"/>',
  ok: '<circle cx="12" cy="12" r="10" fill="currentColor" stroke="none"/><path d="m8 12 3 3 5-6" stroke="#fff"/>'
};
const svg = n => `<svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">${ICO[n]}</svg>`;
function esc(t) {
  return String(t ?? '').replace(/[&<>"']/g, c =>
    ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
}
(function () {
  const home = coop ? 'principal_cooperativa.html' : 'principal_cliente.html';
  const atual = location.pathname.split('/').pop();
  const link = (h, i, t) => `<a href="${h}" class="${atual === h ? 'ativo' : ''}">${svg(i)}${t}</a>`;
  document.getElementById('menu').innerHTML =
    `<div class="logo">♻️ EcoConecta</div><h6>GERAL</h6>` +
    link(home, 'casa', coop ? 'Meus pontos' : 'Início') + link('mapa.html', 'mapa', 'Mapa de pontos') +
    `<h6>CONTA</h6>` + (usuario ? `<a href="#" id="sair">${svg('sair')}Sair</a>` : `<a href="login.html">${svg('sair')}Entrar</a>`);
  const s = document.getElementById('sair');
  if (s) s.onclick = e => { e.preventDefault(); localStorage.clear(); location.href = 'login.html'; };
  document.getElementById('topo').innerHTML = usuario
    ? `<span class="avatar">${esc(usuario.nome.slice(0, 2).toUpperCase())}</span><span><b>${esc(usuario.nome)}</b><br><small class="mut">${coop ? 'Cooperativa' : 'Cidadão'}</small></span>` : '';
  const mig = document.getElementById('mig');
  if (mig) mig.innerHTML = `<a href="${home}">${svg('casa')}</a> › ${esc(document.title.split(' - ')[0])}`;
  document.querySelectorAll('.lupa').forEach(e => e.innerHTML = svg('busca'));
})();