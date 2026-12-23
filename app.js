/* Flauntables storefront + admin interface. Public catalogue browsing does not require authentication. */
(() => {
  'use strict';
  const $ = (id) => document.getElementById(id);
  const cfg = window.FLAUNTABLES_CONFIG || {};
  let supabase = null, products = [], currentFilter = 'All', currentSearch = '', activeProduct = null;
  let adminSession = null, pendingImage = null, editorOriginalImage = '';
  const categories = ['Paper & journals','Pens & highlighters','Washi & stickers','Pouches & bags','Cute accessories','Keychains & charms','Desk accessories','More to adore'];
  const hasSupabaseConfig = Boolean(cfg.SUPABASE_URL && cfg.SUPABASE_ANON_KEY && !String(cfg.SUPABASE_URL).includes('YOUR_') && !String(cfg.SUPABASE_ANON_KEY).includes('YOUR_'));

  function esc(value='') { return String(value).replace(/[&<>"']/g, c => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c])); }
  function money(value) { return value === null || value === undefined || value === '' ? 'Price to be added' : new Intl.NumberFormat('en-IN',{style:'currency',currency:'INR',maximumFractionDigits:2}).format(Number(value)); }
  function statusLabel(status) { return status === 'available' ? 'Available' : status === 'sold_out' ? 'Sold out' : 'Check availability'; }
  function showOverlay(id) { const el=$(id); if(!el)return; el.classList.add('open'); el.setAttribute('aria-hidden','false'); document.body.style.overflow='hidden'; }
  function hideOverlay(id) { const el=$(id); if(!el)return; el.classList.remove('open'); el.setAttribute('aria-hidden','true'); if(!document.querySelector('.overlay.open'))document.body.style.overflow=''; }
  function toast(message) { const el=$('toast'); el.textContent=message; el.classList.add('show'); clearTimeout(toast.timer); toast.timer=setTimeout(()=>el.classList.remove('show'),2600); }
  function setNotice(message) { $('adminNotice').textContent=message || ''; }
  function setContactLinks() {
    const holder=$('contactActions'); const links=[];
    if(cfg.INSTAGRAM_URL) links.push(`<a class="button button-dark" target="_blank" rel="noopener" href="${esc(cfg.INSTAGRAM_URL)}">Instagram <span>↗</span></a>`);
    if(cfg.WHATSAPP_NUMBER) {
      const number=String(cfg.WHATSAPP_NUMBER).replace(/\D/g,'');
      if(number) links.push(`<a class="button button-dark" target="_blank" rel="noopener" href="https://wa.me/${number}?text=${encodeURIComponent('Hello Flauntables! I would love to know more about your catalogue.')}">WhatsApp <span>↗</span></a>`);
    }
    holder.innerHTML=links.length?links.join(''):'<span class="contact-placeholder">Add your Instagram and WhatsApp details in config.js to activate enquiries.</span>';
  }
  function setGiftStripLinks() {
    const holder = $('giftStripActions');
    const phone = $('giftPhone');
    const links = [];
    const rawNumber = String(cfg.WHATSAPP_NUMBER || '').replace(/\\D/g, '');
    if (rawNumber) {
      const localDigits = rawNumber.startsWith('91') ? rawNumber.slice(2) : rawNumber;
      const formatted = localDigits.length === 10 ? localDigits.replace(/(\\d{5})(\\d{5})/, '$1 $2') : localDigits;
      phone.textContent = `WhatsApp: +91 ${formatted}`;
      links.push(`<a class="button button-dark" href="https://wa.me/${rawNumber}?text=${encodeURIComponent('Hello Flauntables! I would love to enquire about custom gifting.')}" target="_blank" rel="noopener">WhatsApp <span>↗</span></a>`);
    } else {
      phone.textContent = 'Message us to plan your custom gift.';
    }
    if (cfg.INSTAGRAM_URL) {
      links.push(`<a class="button button-dark" href="${esc(cfg.INSTAGRAM_URL)}" target="_blank" rel="noopener">Instagram <span>↗</span></a>`);
    }
    holder.innerHTML = links.length ? links.join('') : '<span class="contact-placeholder">Add contact details in config.js to activate enquiries.</span>';
  }
  async function loadProducts() {
    try {
      const response=await fetch('data/products.json',{cache:'no-store'});
      if(!response.ok) throw new Error('Could not load catalogue data');
      products=await response.json();
    } catch(error) { console.error(error); products=[]; }
    if(supabase) {
      try {
        const {data,error}=await supabase.from('flauntables_products').select('*').eq('is_active',true).order('sort_order',{ascending:true});
        if(error) throw error;
        if(Array.isArray(data) && data.length) products=data;
      } catch(error) { console.warn('Using bundled catalogue until Supabase is set up:',error.message); }
    }
    renderProducts();
  }
  function filteredProducts() {
    return products.filter(p=>{
      const matchCat=currentFilter==='All'||p.category===currentFilter;
      const hay=`${p.name||''} ${p.category||''} ${p.description||''}`.toLowerCase();
      return matchCat && hay.includes(currentSearch);
    });
  }
  function renderProducts() {
    const list=filteredProducts(); $('catalogueCount').textContent=`${list.length} ${list.length===1?'lovely find':'lovely finds'}`;
    const grid=$('productGrid');
    if(!list.length){grid.innerHTML='<div class="empty-state">No little finds match that search just yet.</div>';return;}
    grid.innerHTML=list.map(p=>{
      const img=p.image_url || ''; const name=p.name || 'A lovely little find'; const status=p.stock_status||'check';
      return `<article class="product-card" tabindex="0" role="button" data-product="${esc(p.slug)}" aria-label="View ${esc(name)}">
        <div class="product-image"><img loading="lazy" src="${esc(img)}" alt="${esc(name)}"><span class="card-view">VIEW THE DETAILS&nbsp; ↗</span></div>
        <div class="product-meta"><div class="product-category">${esc(p.category||'Flauntables find')}</div><div class="product-name">${esc(name)}</div><div class="product-bottom"><span class="product-price">${esc(money(p.price))}</span><span class="stock-mini ${status==='sold_out'?'sold':''}">${esc(status==='sold_out'?'Sold out':status==='available'?'Available':'Details soon')}</span></div></div>
      </article>`;
    }).join('');
    grid.querySelectorAll('[data-product]').forEach(card=>{
      const open=()=>openProduct(card.dataset.product);
      card.addEventListener('click',open);card.addEventListener('keydown',e=>{if(e.key==='Enter'||e.key===' '){e.preventDefault();open();}});
    });
  }
  function openProduct(slug) {
    const p=products.find(x=>x.slug===slug); if(!p)return; activeProduct=p;
    $('detailImage').src=p.image_url||''; $('detailImage').alt=p.name||'Flauntables product'; $('detailCategory').textContent=p.category||'FLAUNTABLES FIND'; $('detailName').textContent=p.name||'A lovely little find'; $('detailPrice').textContent=money(p.price); $('detailDescription').textContent=p.description||'Product details will be added soon.';
    const status=$('detailStatus');status.textContent=statusLabel(p.stock_status);status.className='detail-status'+(p.stock_status==='sold_out'?' sold':'');
    const enquiry=$('productEnquiry'); enquiry.href=cfg.WHATSAPP_NUMBER?`https://wa.me/${String(cfg.WHATSAPP_NUMBER).replace(/\D/g,'')}?text=${encodeURIComponent(`Hello Flauntables! I would like to enquire about ${p.name}.`)}`:'#contact';
    if(cfg.WHATSAPP_NUMBER){enquiry.target='_blank';enquiry.rel='noopener';}else{enquiry.removeAttribute('target');}
    showOverlay('productOverlay');
  }
  function initFilters() {
    $('categoryFilters').addEventListener('click',e=>{const btn=e.target.closest('[data-filter]');if(!btn)return;currentFilter=btn.dataset.filter;$('categoryFilters').querySelectorAll('.filter-chip').forEach(b=>b.classList.toggle('active',b===btn));renderProducts();});
    $('searchInput').addEventListener('input',e=>{currentSearch=e.target.value.trim().toLowerCase();renderProducts();});
  }
  function initNavigation() {
    $('menuToggle').addEventListener('click',()=>{const nav=$('mainNav');const open=nav.classList.toggle('open');$('menuToggle').setAttribute('aria-expanded',String(open));});
    $('mainNav').querySelectorAll('a').forEach(a=>a.addEventListener('click',()=>{$('mainNav').classList.remove('open');$('menuToggle').setAttribute('aria-expanded','false');}));
    $('year').textContent=new Date().getFullYear();
  }
  function initOverlayClose() {
    document.querySelectorAll('[data-close]').forEach(el=>el.addEventListener('click',()=>{const target=el.dataset.close;hideOverlay(target==='product'?'productOverlay':target==='login'?'adminLoginOverlay':target==='admin'?'adminOverlay':'editorOverlay');}));
    document.addEventListener('keydown',e=>{if(e.key==='Escape'){['productOverlay','adminLoginOverlay','adminOverlay','editorOverlay'].forEach(hideOverlay);}});
  }
  function adminErrorText(error) { return error?.message || 'Something went wrong. Please try again.'; }
  async function isCurrentUserAdmin() {
    if(!supabase||!adminSession?.user)return false;
    const {data,error}=await supabase.from('flauntables_admin_users').select('user_id').eq('user_id',adminSession.user.id).maybeSingle();
    if(error) throw error; return Boolean(data);
  }
  async function openAdminLogin() {
    if(!supabase){toast('Add your Supabase URL and anon key in config.js first.');showOverlay('adminLoginOverlay');return;}
    showOverlay('adminLoginOverlay');$('loginMessage').textContent='';
  }
  async function loginAdmin(e) {
    e.preventDefault();$('loginMessage').textContent='Signing in…';
    if(!supabase){$('loginMessage').textContent='Supabase is not configured. See README.md.';return;}
    const email=$('adminEmail').value.trim(),password=$('adminPassword').value;
    const {data,error}=await supabase.auth.signInWithPassword({email,password});
    if(error){$('loginMessage').textContent=adminErrorText(error);return;}
    adminSession=data.session;
    try {
      if(!(await isCurrentUserAdmin())){await supabase.auth.signOut();adminSession=null;$('loginMessage').textContent='This account does not have Flauntables admin access.';return;}
      hideOverlay('adminLoginOverlay');showOverlay('adminOverlay');await refreshAdminProducts();
    } catch(err) {$('loginMessage').textContent=adminErrorText(err);}
  }
  async function refreshAdminProducts() {
    if(supabase){
      const {data,error}=await supabase.from('flauntables_products').select('*').order('sort_order',{ascending:true});
      if(error)throw error;if(data)products=data;
    }
    renderProducts();renderAdminWorkspace();
  }
  function renderAdminWorkspace() {
    const avail=products.filter(p=>p.stock_status==='available').length,sold=products.filter(p=>p.stock_status==='sold_out').length;
    $('adminSummary').innerHTML=`<div class="summary-tile"><strong>${products.length}</strong><span>Catalogue items</span></div><div class="summary-tile"><strong>${avail}</strong><span>Marked available</span></div><div class="summary-tile"><strong>${sold}</strong><span>Marked sold out</span></div>`;
    $('adminProductList').innerHTML=products.map(p=>`<div class="admin-product-row"><img src="${esc(p.image_url||'')}" alt=""><div><div class="admin-row-name">${esc(p.name||'Untitled product')}</div><div class="admin-row-sub">${esc(p.category||'Uncategorised')}</div></div><div class="admin-row-price">${esc(money(p.price))}</div><span class="admin-stock ${esc(p.stock_status||'check')}">${esc(statusLabel(p.stock_status))}</span><div class="row-actions"><button class="outline-button" data-edit="${esc(p.slug)}">Edit</button></div></div>`).join('') || '<div class="empty-state">No products yet. Add one to get started.</div>';
    $('adminProductList').querySelectorAll('[data-edit]').forEach(b=>b.addEventListener('click',()=>openEditor(b.dataset.edit)));
  }
  function openEditor(slug) {
    const p=slug?products.find(x=>x.slug===slug):null; pendingImage=null;
    $('editSlug').value=p?.slug||'';$('editName').value=p?.name||'';$('editCategory').value=p?.category||categories[0];$('editPrice').value=p?.price??'';$('editStatus').value=p?.stock_status||'check';$('editDescription').value=p?.description||'';$('editImage').value='';$('editorMessage').textContent='';editorOriginalImage=p?.image_url||'';
    $('editorPreview').innerHTML=p?.image_url?`<img src="${esc(p.image_url)}" alt="Current photo">`:'';
    $('editorTitle').innerHTML=p?'Edit a <em>little find.</em>':'Add a <em>new find.</em>';showOverlay('editorOverlay');
  }
  async function uploadProductImage(file,slug) {
    if(!file)return editorOriginalImage;
    if(!supabase)throw new Error('Configure Supabase Storage before uploading new product photos.');
    const ext=(file.name.split('.').pop()||'jpg').toLowerCase().replace(/[^a-z0-9]/g,'')||'jpg';
    const path=`${slug}/${Date.now()}.${ext}`;
    const {error}=await supabase.storage.from(cfg.STORAGE_BUCKET||'flauntables-product-images').upload(path,file,{cacheControl:'3600',upsert:true,contentType:file.type||'image/jpeg'});
    if(error)throw error;
    const {data}=supabase.storage.from(cfg.STORAGE_BUCKET||'flauntables-product-images').getPublicUrl(path);
    return data.publicUrl;
  }
  async function saveProduct(e) {
    e.preventDefault();$('editorMessage').textContent='Saving…';
    if(!supabase||!adminSession){$('editorMessage').textContent='Supabase admin access is required to save changes. Set it up using README.md.';return;}
    const slug=$('editSlug').value||`custom-${crypto.randomUUID()}`;
    try {
      const imageUrl=await uploadProductImage(pendingImage,slug);
      const record={slug,name:$('editName').value.trim(),category:$('editCategory').value,description:$('editDescription').value.trim(),price:$('editPrice').value===''?null:Number($('editPrice').value),currency:'INR',stock_status:$('editStatus').value,image_url:imageUrl||'',sort_order:products.find(p=>p.slug===slug)?.sort_order??products.length+1,is_active:true,updated_at:new Date().toISOString()};
      const {error}=await supabase.from('flauntables_products').upsert(record,{onConflict:'slug'});if(error)throw error;
      hideOverlay('editorOverlay');await refreshAdminProducts();toast('Product saved successfully.');
    } catch(err){$('editorMessage').textContent=adminErrorText(err);}
  }
  async function importCatalogue() {
    if(!supabase||!adminSession){setNotice('Supabase admin access is required.');return;}
    setNotice('Importing the 59 bundled catalogue entries…');
    try {
      const response=await fetch('data/products.json');const seed=await response.json();
      const {error}=await supabase.from('flauntables_products').upsert(seed.map(p=>({...p,is_active:true})),{onConflict:'slug',ignoreDuplicates:true});
      if(error)throw error;await refreshAdminProducts();setNotice('Catalogue import complete. Existing edited items were left unchanged.');
    } catch(err){setNotice(adminErrorText(err));}
  }
  async function grantAdmin(e) {
    e.preventDefault();const uid=$('newAdminUid').value.trim();if(!uid)return;
    try {const {error}=await supabase.from('flauntables_admin_users').insert({user_id:uid});if(error)throw error;$('newAdminUid').value='';setNotice('Admin access granted.');}
    catch(err){setNotice(adminErrorText(err));}
  }
  async function signOut() {if(supabase)await supabase.auth.signOut();adminSession=null;hideOverlay('adminOverlay');toast('Signed out.');}
  function initAdmin() {
    $('openAdmin').addEventListener('click',openAdminLogin);$('adminLoginForm').addEventListener('submit',loginAdmin);$('productEditorForm').addEventListener('submit',saveProduct);$('addProduct').addEventListener('click',()=>openEditor(null));$('importCatalogue').addEventListener('click',importCatalogue);$('grantAdminForm').addEventListener('submit',grantAdmin);$('signOutAdmin').addEventListener('click',signOut);
    $('editImage').addEventListener('change',e=>{pendingImage=e.target.files?.[0]||null;if(pendingImage){const url=URL.createObjectURL(pendingImage);$('editorPreview').innerHTML=`<img src="${url}" alt="Selected photo">`;}});
  }
  async function boot() {
    if(hasSupabaseConfig && window.supabase?.createClient){supabase=window.supabase.createClient(cfg.SUPABASE_URL,cfg.SUPABASE_ANON_KEY);const {data}=await supabase.auth.getSession();adminSession=data.session;}
    setContactLinks();setGiftStripLinks();initNavigation();initFilters();initOverlayClose();initAdmin();await loadProducts();
  }
  document.addEventListener('DOMContentLoaded',()=>boot().catch(err=>console.error('Flauntables initialisation error',err)));
})();
