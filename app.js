const $ = selector => document.querySelector(selector);
const make = (tag, className = '', value) => {
  const node = document.createElement(tag);
  if (className) node.className = className;
  if (value !== undefined) node.textContent = value;
  return node;
};

let products = [];
let selectedCategory = 'Todos';
let activeGallery = null;
let focusBeforeGallery = null;

/**
 * The studio JPEG export discarded the source EXIF orientation.
 * Restore it in the browser to the PIXELS (not a CSS transform), so previews,
 * thumbnails and the full-size modal have the correct natural dimensions.
 * All images live on this GitHub Pages origin: no Drive login or CORS dependency.
 */
const orientedPhotoCache = new Map();
function orientedPhotoUrl(source, degrees = 0) {
  const angle = ((Number(degrees) % 360) + 360) % 360;
  if (!angle) return Promise.resolve(source);
  const key = source + '#' + angle;
  if (orientedPhotoCache.has(key)) return orientedPhotoCache.get(key);
  const task = new Promise(resolve => {
    const original = new Image();
    original.onload = () => {
      try {
        const w = original.naturalWidth;
        const h = original.naturalHeight;
        const swap = angle === 90 || angle === 270;
        const canvas = document.createElement('canvas');
        canvas.width = swap ? h : w;
        canvas.height = swap ? w : h;
        const ctx = canvas.getContext('2d');
        if (!ctx) { resolve(source); return; }
        ctx.translate(canvas.width / 2, canvas.height / 2);
        ctx.rotate(angle * Math.PI / 180);
        ctx.drawImage(original, -w / 2, -h / 2);
        resolve(canvas.toDataURL('image/jpeg', 0.94));
      } catch (error) {
        console.warn('No se pudo corregir la orientación:', source, error);
        resolve(source);
      }
    };
    original.onerror = () => resolve(source);
    original.src = source;
  });
  orientedPhotoCache.set(key, task);
  return task;
}
function setOrientedImage(element, source, degrees = 0) {
  const token = (Number(element.dataset.orientationRequest || 0) + 1);
  element.dataset.orientationRequest = String(token);
  element.removeAttribute('src');
  orientedPhotoUrl(source, degrees).then(url => {
    if (element.isConnected && element.dataset.orientationRequest === String(token)) {
      element.src = url;
    }
  });
}

const lightbox = make('div', 'lightbox');
lightbox.setAttribute('role', 'dialog');
lightbox.setAttribute('aria-modal', 'true');
lightbox.setAttribute('aria-label', 'Galería de fotografías');
lightbox.hidden = true;
lightbox.innerHTML = `
  <div class="lightbox-top">
    <div><strong id="lightbox-title"></strong><span id="lightbox-count" aria-live="polite"></span></div>
    <button class="lightbox-close" type="button" aria-label="Cerrar galería">✕</button>
  </div>
  <div class="lightbox-stage">
    <button class="lightbox-arrow prev" type="button" aria-label="Foto anterior">❮</button>
    <img id="lightbox-image" alt="">
    <button class="lightbox-arrow next" type="button" aria-label="Foto siguiente">❯</button>
  </div>
  <div id="lightbox-thumbnails" class="lightbox-thumbnails" aria-label="Seleccionar fotografía"></div>`;
document.body.appendChild(lightbox);

const heroCoverImage = document.querySelector('#hero-cover-image');
if (heroCoverImage) setOrientedImage(heroCoverImage, 'assets/studio/HRF-MWS_01.jpg', 90);

function displayLightbox() {
  if (!activeGallery) return;
  const { product, index } = activeGallery;
  const image = $('#lightbox-image');
  setOrientedImage(image, product.images[index], product.rotations?.[index] ?? 0);
  image.alt = product.name + ' — fotografía ' + (index + 1);
  $('#lightbox-title').textContent = product.name;
  $('#lightbox-count').textContent = (index + 1) + ' / ' + product.images.length;
  const thumbnails = $('#lightbox-thumbnails');
  thumbnails.replaceChildren();
  product.images.forEach((source, i) => {
    const button = make('button', 'lightbox-thumbnail' + (i === index ? ' active' : ''));
    button.type = 'button';
    button.setAttribute('aria-label', 'Mostrar fotografía ' + (i + 1));
    button.setAttribute('aria-pressed', String(i === index));
    const thumbnail = make('img');
    setOrientedImage(thumbnail, source, product.rotations?.[i] ?? 0);
    thumbnail.alt = '';
    button.append(thumbnail);
    button.addEventListener('click', () => { activeGallery.index = i; displayLightbox(); });
    thumbnails.append(button);
  });
  const hasMultiple = product.images.length > 1;
  lightbox.querySelector('.prev').hidden = !hasMultiple;
  lightbox.querySelector('.next').hidden = !hasMultiple;
}
function openLightbox(product, index = 0) {
  focusBeforeGallery = document.activeElement;
  activeGallery = { product, index };
  lightbox.hidden = false;
  document.body.classList.add('lightbox-open');
  displayLightbox();
  lightbox.querySelector('.lightbox-close').focus();
}
function closeLightbox() {
  if (lightbox.hidden) return;
  lightbox.hidden = true;
  document.body.classList.remove('lightbox-open');
  activeGallery = null;
  if (focusBeforeGallery?.isConnected) focusBeforeGallery.focus();
}
function moveLightbox(direction) {
  if (!activeGallery) return;
  const count = activeGallery.product.images.length;
  activeGallery.index = (activeGallery.index + direction + count) % count;
  displayLightbox();
}
lightbox.querySelector('.lightbox-close').addEventListener('click', closeLightbox);
lightbox.querySelector('.prev').addEventListener('click', () => moveLightbox(-1));
lightbox.querySelector('.next').addEventListener('click', () => moveLightbox(1));
lightbox.addEventListener('click', e => { if (e.target === lightbox) closeLightbox(); });
document.addEventListener('keydown', e => {
  if (lightbox.hidden) return;
  if (e.key === 'Escape') closeLightbox();
  else if (e.key === 'ArrowLeft') moveLightbox(-1);
  else if (e.key === 'ArrowRight') moveLightbox(1);
  else if (e.key === 'Tab') {
    const focusable = [...lightbox.querySelectorAll('button:not([hidden])')];
    const first = focusable[0], last = focusable[focusable.length - 1];
    if (e.shiftKey && document.activeElement === first) { e.preventDefault(); last.focus(); }
    else if (!e.shiftKey && document.activeElement === last) { e.preventDefault(); first.focus(); }
  }
});

function render() {
  const query = $('#search').value.toLocaleLowerCase('es');
  const visible = products.filter(p =>
    (selectedCategory === 'Todos' || p.category === selectedCategory) &&
    (p.name + ' ' + p.category + ' ' + p.id).toLocaleLowerCase('es').includes(query)
  );
  $('#count').textContent = visible.length + ' productos · ' +
    visible.reduce((count, p) => count + p.images.length, 0) + ' fotografías';
  const root = $('#products');
  root.replaceChildren();
  if (!visible.length) {
    root.append(make('p', '', 'No se encontraron productos.'));
    return;
  }

  for (const product of visible) {
    const article = make('article', 'item');
    const photo = make('button', 'photo');
    photo.type = 'button';
    photo.title = 'Ampliar fotos de ' + product.name;
    photo.setAttribute('aria-label', 'Abrir galería de ' + product.name);
    const main = make('img');
    setOrientedImage(main, product.images[0], product.rotations?.[0] ?? 0);
    main.alt = 'Foto de ' + product.name;
    main.loading = 'lazy';
    main.decoding = 'async';
    photo.append(main);
    article.append(photo);

    const body = make('div', 'details');
    body.append(
      make('div', 'ref', product.id + ' / ' + product.category),
      make('h3', '', product.name),
      make('p', 'desc', product.description)
    );

    const thumbs = make('div', 'gallery');
    let activeIndex = 0;
    photo.addEventListener('click', () => openLightbox(product, activeIndex));
    product.images.forEach((src, index) => {
      const button = make('button', 'gallery-thumb' + (index === 0 ? ' active' : ''));
      button.type = 'button';
      button.title = 'Vista ' + (index + 1) + ' de ' + product.name;
      button.setAttribute('aria-label', button.title);
      const thumb = make('img');
      setOrientedImage(thumb, src, product.rotations?.[index] ?? 0);
      thumb.alt = '';
      thumb.loading = 'lazy';
      button.append(thumb);
      button.addEventListener('click', () => {
        activeIndex = index;
        setOrientedImage(main, src, product.rotations?.[index] ?? 0);
        thumbs.querySelectorAll('button').forEach(b =>
          b.classList.toggle('active', b === button)
        );
        // Clicking the thumbnail changes the preview; clicking the large photo opens the popup.
      });
      thumbs.append(button);
    });
    body.append(thumbs);

    const footer = make('div', 'availability');
    const enlarge = make('button', 'view-gallery', 'AMPLIAR FOTOGRAFÍAS ⤢');
    enlarge.type = 'button';
    enlarge.addEventListener('click', () => openLightbox(product, activeIndex));
    footer.append(enlarge);
    if (product.vinted_url && /^https:\/\/(www\.)?vinted\./i.test(product.vinted_url)) {
      const link = make('a', 'vinted-link', 'VER EN VINTED ↗');
      link.href = product.vinted_url;
      link.target = '_blank';
      link.rel = 'noopener noreferrer';
      footer.append(link);
    }
    body.append(footer);
    article.append(body);
    root.append(article);
  }
}

// Read the latest committed products from GitHub, avoiding GitHub Pages CDN cache.
async function fetchLatestProducts() {
  const nonce = Date.now();
  try {
    const response = await fetch(
      'https://api.github.com/repos/DMarugan/nani-airsoft-catalog/contents/products.json?ref=main&_=' + nonce,
      { cache: 'no-store', headers: { 'Accept': 'application/vnd.github+json' } }
    );
    if (!response.ok) throw new Error('GitHub API ' + response.status);
    const file = await response.json();
    if (!file.content || file.encoding !== 'base64') throw new Error('No JSON payload');
    const binary = atob(file.content.replace(/\\s/g, ''));
    const bytes = Uint8Array.from(binary, char => char.charCodeAt(0));
    const data = JSON.parse(new TextDecoder().decode(bytes));
    if (!Array.isArray(data)) throw new Error('Invalid product catalog');
    return data;
  } catch (error) {
    // When the API is unavailable (e.g. rate limit), retain the public static fallback.
    console.warn('Using public catalogue fallback:', error);
    const response = await fetch('products.json?_=' + nonce, { cache: 'no-store' });
    if (!response.ok) throw new Error('No se pudo cargar products.json');
    return response.json();
  }
}
fetchLatestProducts()
  .then(data => {
    products = data;
    for (const category of ['Todos', ...new Set(products.map(p => p.category))]) {
      const button = make('button', 'filter' + (category === 'Todos' ? ' active' : ''), category);
      button.type = 'button';
      button.addEventListener('click', () => {
        selectedCategory = category;
        document.querySelectorAll('.filter').forEach(b =>
          b.classList.toggle('active', b === button)
        );
        render();
      });
      $('#filters').append(button);
    }
    render();
  })
  .catch(() => { $('#count').textContent = 'No se pudo cargar el catálogo.'; });
$('#search').addEventListener('input', render);
