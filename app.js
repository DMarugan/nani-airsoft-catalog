const $=q=>document.querySelector(q);
const el=(tag,cls,txt)=>{const n=document.createElement(tag);if(cls)n.className=cls;if(txt!==undefined)n.textContent=txt;return n};
let all=[],selected='Todos';
function render(){
 const q=$('#search').value.toLocaleLowerCase('es');
 const items=all.filter(p=>(selected==='Todos'||p.category===selected)&&(p.name+' '+p.category+' '+p.id).toLocaleLowerCase('es').includes(q));
 $('#count').textContent=items.length+' productos · '+items.reduce((a,p)=>a+p.images.length,0)+' fotografías';
 const root=$('#products');root.replaceChildren();
 if(!items.length){root.append(el('p','', 'No se encontraron productos.'));return;}
 for(const p of items){
  const article=el('article','item'),photo=el('a','photo');
  photo.target='_blank';photo.rel='noopener noreferrer';
  const main=el('img');main.src=p.images[0];main.alt='Foto de '+p.name;main.loading='lazy';main.decoding='async';photo.append(main);
  const original=i=>p.image_files?.[i]||p.images[i];
  photo.href=original(0);
  article.append(photo);
  const body=el('div','details');
  body.append(el('div','ref',p.id+' / '+p.category),el('h3','',p.name),el('p','desc',p.description));
  const thumbs=el('div','gallery');
  p.images.forEach((url,i)=>{const b=el('button','gallery-thumb'+(i===0?' active':''));b.type='button';b.title='Ver foto '+(i+1)+' de '+p.name;const img=el('img');img.src=url;img.loading='lazy';img.alt='Vista '+(i+1);b.append(img);b.onclick=()=>{main.src=url;photo.href=original(i);foot.querySelector('a[data-photo-link]')?.setAttribute('href',original(i));thumbs.querySelectorAll('button').forEach(x=>x.classList.toggle('active',x===b))};thumbs.append(b)});
  body.append(thumbs);
  const foot=el('div','availability');
  const view=el('a','', 'VER FOTO ORIGINAL ↗');view.href=original(0);view.dataset.photoLink='1';view.target='_blank';view.rel='noopener noreferrer';foot.append(view);foot.append(document.createTextNode('  ·  '));
  if(p.vinted_url&&/^https:\/\/(www\.)?vinted\./i.test(p.vinted_url)){const a=el('a','', 'VER EN VINTED ↗');a.href=p.vinted_url;a.target='_blank';a.rel='noopener noreferrer';foot.append(a)}
  else foot.append(document.createTextNode('DISPONIBILIDAD: CONSULTAR POR INSTAGRAM'));
  body.append(foot);article.append(body);root.append(article);
 }
}
fetch('products.json').then(r=>{if(!r.ok)throw Error('HTTP '+r.status);return r.json()}).then(p=>{
 all=p;for(const c of ['Todos',...new Set(p.map(x=>x.category))]){const b=el('button','filter'+(c==='Todos'?' active':''),c);b.type='button';b.onclick=()=>{selected=c;document.querySelectorAll('.filter').forEach(x=>x.classList.toggle('active',x===b));render()};$('#filters').append(b)}
 render();
}).catch(()=>{$('#count').textContent='No se pudo cargar el catálogo.'});
$('#search').addEventListener('input',render);