'use strict';
/* The credential lives only in this page's memory. Never save tokens to storage. */
const REPO = 'DMarugan/nani-airsoft-catalog';
const API = 'https://api.github.com';
let token = '';
let data = [];
let sha = '';
let dirty = false;
let busy = false;

const el = id => document.getElementById(id);
const status = (message, type = '') => {
  const box = el('admin-status');
  box.textContent = message;
  box.className = type;
};
async function request(path, options = {}) {
  const response = await fetch(API + path, {
    ...options,
    headers: {
      'Accept': 'application/vnd.github+json',
      'Authorization': 'Bearer ' + token,
      'X-GitHub-Api-Version': '2022-11-28',
      ...options.headers
    },
    cache: 'no-store',
    referrerPolicy: 'no-referrer'
  });
  let body = null;
  try { body = await response.json(); } catch (_) {}
  if (!response.ok) {
    const err = new Error(
      response.status === 401 ? 'Credencial no válida o caducada.' :
      response.status === 403 ? 'No tienes permiso para modificar el repositorio. Revisa Contents: Read and write.' :
      response.status === 404 ? 'No se encuentra el repositorio o el token no tiene acceso.' :
      response.status === 409 ? 'El catálogo cambió en GitHub. Recarga antes de guardar para evitar sobrescribir cambios.' :
      (body?.message || 'Error HTTP ' + response.status)
    );
    err.status = response.status;
    throw err;
  }
  return body;
}
function decodeGitHub(content) {
  const binary = atob((content || '').replace(/\s/g, ''));
  const bytes = Uint8Array.from(binary, c => c.charCodeAt(0));
  return new TextDecoder().decode(bytes);
}
function encodeGitHub(text) {
  const bytes = new TextEncoder().encode(text);
  let str = '';
  for (let i = 0; i < bytes.length; i += 8192) {
    str += String.fromCharCode(...bytes.subarray(i, i + 8192));
  }
  return btoa(str);
}
async function loadData() {
  const result = await request('/repos/' + REPO + '/contents/products.json?ref=main');
  if (!result.sha || !result.content) throw Error('No se pudo leer products.json.');
  const parsed = JSON.parse(decodeGitHub(result.content));
  if (!Array.isArray(parsed)) throw Error('El catálogo no tiene el formato esperado.');
  sha = result.sha;
  data = parsed;
  dirty = false;
  renderProducts();
}
function markDirty() {
  dirty = true;
  el('editor-info').textContent = 'Tienes cambios pendientes de guardar.';
  el('save-button').disabled = false;
}
function renderProducts() {
  const target = el('product-fields');
  target.replaceChildren();
  for (const product of data) {
    const card = document.createElement('article');
    card.className = 'admin-product';
    card.dataset.search = (product.name + ' ' + product.category + ' ' + product.id).toLocaleLowerCase('es');
    const heading = document.createElement('div');
    heading.className = 'admin-product-heading';
    const title = document.createElement('span');
    title.textContent = product.id + ' / ' + product.category;
    heading.append(title);
    card.append(heading);
    const nameLabel = document.createElement('label');
    nameLabel.textContent = 'Nombre del producto';
    const name = document.createElement('input');
    name.type = 'text';
    name.maxLength = 100;
    name.required = true;
    name.value = product.name || '';
    name.addEventListener('input', () => { product.name = name.value; markDirty(); });
    nameLabel.append(name);
    const descLabel = document.createElement('label');
    descLabel.textContent = 'Descripción pública';
    const description = document.createElement('textarea');
    description.rows = 4;
    description.maxLength = 2000;
    description.value = product.description || '';
    description.addEventListener('input', () => { product.description = description.value; markDirty(); });
    descLabel.append(description);
    card.append(nameLabel, descLabel);
    target.append(card);
  }
  el('editor-info').textContent = data.length + ' productos cargados. Ningún cambio pendiente.';
  el('save-button').disabled = true;
  filterProducts();
}
function filterProducts() {
  const q = el('admin-search').value.toLocaleLowerCase('es');
  el('product-fields').querySelectorAll('.admin-product').forEach(card => {
    card.hidden = !card.dataset.search.includes(q);
  });
}
function setBusy(next) {
  busy = next;
  el('login-button').disabled = next;
  el('reload-button').disabled = next;
  el('logout-button').disabled = next;
  el('save-button').disabled = next || !dirty;
}
async function login(event) {
  event.preventDefault();
  if (busy) return;
  const supplied = el('github-token').value.trim();
  if (!supplied) return;
  token = supplied;
  el('github-token').value = '';
  setBusy(true);
  status('Verificando permisos y cargando productos…');
  try {
    const profile = await request('/user');
    const repo = await request('/repos/' + REPO);
    if (!repo.permissions?.push) {
      throw Error('Esta cuenta de GitHub no tiene permisos de escritura en el repositorio.');
    }
    await loadData();
    el('auth-panel').hidden = true;
    el('editor-panel').hidden = false;
    status('Acceso autorizado: ' + (profile.login || 'GitHub') + '. Puedes editar las fichas.', 'success');
  } catch (error) {
    token = '';
    status(error.message || 'No se pudo iniciar sesión.', 'error');
  } finally { setBusy(false); }
}
async function save() {
  if (busy || !dirty) return;
  for (const p of data) {
    if (!p.name?.trim()) { status('Todos los productos necesitan un nombre.', 'error'); return; }
    p.name = p.name.trim();
  }
  setBusy(true);
  status('Guardando cambios en GitHub…');
  try {
    const payload = {
      message: 'Actualización de nombres y descripciones desde el panel de administración',
      content: encodeGitHub(JSON.stringify(data, null, 2) + '\n'),
      sha,
      branch: 'main'
    };
    await request('/repos/' + REPO + '/contents/products.json', {
      method: 'PUT',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload)
    });
    await loadData();
    status('Cambios guardados en GitHub. La página principal consulta la versión más reciente al abrirse: recárgala para ver las nuevas descripciones.', 'success');
  } catch (error) {
    status(error.message || 'No se pudieron guardar los cambios.', 'error');
  } finally { setBusy(false); }
}
async function reload() {
  if (busy) return;
  if (dirty && !confirm('¿Descartar los cambios sin guardar?')) return;
  setBusy(true);
  status('Recargando productos…');
  try { await loadData(); status('Catálogo recargado desde GitHub.', 'success'); }
  catch (error) { status(error.message, 'error'); }
  finally { setBusy(false); }
}
function logout() {
  if (dirty && !confirm('Hay cambios sin guardar. ¿Salir y descartarlos?')) return;
  token = '';
  sha = '';
  data = [];
  dirty = false;
  el('product-fields').replaceChildren();
  el('editor-panel').hidden = true;
  el('auth-panel').hidden = false;
  el('github-token').value = '';
  status('Sesión cerrada. La credencial no se ha guardado.');
}
el('login-form').addEventListener('submit', login);
el('save-button').addEventListener('click', save);
el('reload-button').addEventListener('click', reload);
el('logout-button').addEventListener('click', logout);
el('admin-search').addEventListener('input', filterProducts);
window.addEventListener('beforeunload', e => {
  if (dirty) { e.preventDefault(); e.returnValue = ''; }
});
