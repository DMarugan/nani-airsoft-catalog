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

function displayLightbox() {
  if (!activeGallery) return;
  const { product, index } = activeGallery;
  const image = $('#lightbox-image');
  image.src = product.images[index];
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
    thumbnail.src = source;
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
    main.src = product.images[0];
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
      thumb.src = src;
      thumb.alt = '';
      thumb.loading = 'lazy';
      button.append(thumb);
      button.addEventListener('click', () => {
        activeIndex = index;
        main.src = src;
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
    } else {
      footer.append(make('span', 'availability-text', 'DISPONIBILIDAD: CONSULTAR'));
    }
    body.append(footer);
    article.append(body);
    root.append(article);
  }
}

fetch('products.json')
  .then(response => { if (!response.ok) throw new Error('HTTP ' + response.status); return response.json(); })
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
