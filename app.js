/* Flauntables storefront + admin interface. Public catalogue browsing does not require authentication. */
(() => {
  'use strict';
  const $ = (id) => document.getElementById(id);
  const cfg = window.FLAUNTABLES_CONFIG || {};
  let supabase = null, products = [], currentFilter = 'All', currentSearch = '', activeProduct = null;
  let adminSession = null, pendingImage = null, editorOriginalImage = '';
  let basket = [];
  let heroSlideInterval = null;
  const categories = ['Paper & journals','Pens & highlighters','Washi & stickers','Pouches & bags','Cute accessories','Keychains & charms','Desk accessories','More to adore'];
  const hasSupabaseConfig = Boolean(cfg.SUPABASE_URL && cfg.SUPABASE_ANON_KEY && !String(cfg.SUPABASE_URL).includes('YOUR_') && !String(cfg.SUPABASE_ANON_KEY).includes('YOUR_'));

  function esc(value='') { return String(value).replace(/[&<>"']/g, c => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c])); }
  function money(value) { return value === null || value === undefined || value === '' ? 'Price to be added' : new Intl.NumberFormat('en-IN',{style:'currency',currency:'INR',maximumFractionDigits:2}).format(Number(value)); }
  function statusLabel(status) { return status === 'available' ? 'Available' : status === 'sold_out' ? 'Sold out' : 'Check availability'; }
  function showOverlay(id) { const el=$(id); if(!el)return; el.classList.add('open'); el.setAttribute('aria-hidden','false'); document.body.style.overflow='hidden'; }
  function hideOverlay(id) { const el=$(id); if(!el)return; el.classList.remove('open'); el.setAttribute('aria-hidden','true'); if(!document.querySelector('.overlay.open'))document.body.style.overflow=''; }
  function toast(message) { const el=$('toast'); el.textContent=message; el.classList.add('show'); clearTimeout(toast.timer); toast.timer=setTimeout(()=>el.classList.remove('show'),2600); }
  function setNotice(message) { $('adminNotice').textContent=message || ''; }
  function instagramButton() {
    if(!cfg.INSTAGRAM_URL) return '';
    return '<a class="button social-button instagram-button" target="_blank" rel="noopener" href="' + esc(cfg.INSTAGRAM_URL) + '" aria-label="Open Flauntables on Instagram">' +
      '<svg viewBox="0 0 24 24" aria-hidden="true"><rect x="3" y="3" width="18" height="18" rx="5"/><circle cx="12" cy="12" r="4"/><circle cx="18" cy="6.5" r="1" class="icon-fill"/></svg>Instagram <span>↗</span></a>';
  }
  function whatsappButton(message) {
    const number=String(cfg.WHATSAPP_NUMBER||'').replace(/\D/g,'');
    if(!number) return '';
    const text=message||'Hello Flauntables! I would love to know more about your catalogue.';
    const url='https://wa.me/'+number+'?text='+encodeURIComponent(text);
    return '<a class="button social-button whatsapp-button" target="_blank" rel="noopener" href="'+url+'" aria-label="Chat with Flauntables on WhatsApp">' +
      '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 2.35a9.55 9.55 0 0 0-8.2 14.45l-1.3 4.85 4.95-1.3A9.55 9.55 0 1 0 12 2.35Z"/><path d="M8.05 6.95c-.35 0-.72.25-.88.62l-.38.91c-.32.77.13 2.08 1.23 3.43 1.18 1.46 2.67 2.6 4.31 3.3 1.45.62 2.67.59 3.37-.05l.72-.67c.3-.28.28-.77-.05-1.02l-1.75-1.27c-.31-.22-.74-.18-1 .1l-.58.64a8.6 8.6 0 0 1-2.65-2.15l.46-.72c.2-.32.17-.73-.08-1.02L9.1 7.25c-.25-.24-.65-.3-1.05-.3Z"/></svg>WhatsApp <span>↗</span></a>';
  }
  function setContactLinks() {
    const holder=$('contactActions');
    if(!holder) return;
    const links=[instagramButton(),whatsappButton()].filter(Boolean);
    holder.innerHTML=links.length?links.join(''):'<span class="contact-placeholder">Add your Instagram and WhatsApp details in config.js to activate enquiries.</span>';
  }
  function setGiftStripLinks() {
    const holder=$('giftStripActions');
    const phone=$('giftPhone');
    if(!holder||!phone) return;
    const rawNumber=String(cfg.WHATSAPP_NUMBER||'').replace(/\D/g,'');
    if(rawNumber) {
      const localDigits=rawNumber.startsWith('91')?rawNumber.slice(2):rawNumber;
      const formatted=localDigits.length===10?localDigits.replace(/(\d{5})(\d{5})/,'$1 $2'):localDigits;
      phone.textContent='WhatsApp: +91 '+formatted;
    } else phone.textContent='Message us to plan your custom gift.';
    const links=[instagramButton(),whatsappButton('Hello Flauntables! I would love to enquire about custom gifting.')].filter(Boolean);
    holder.innerHTML=links.length?links.join(''):'<span class="contact-placeholder">Add contact details in config.js to activate enquiries.</span>';
  }
  function initHeroSlideshow() {
    const main=$('heroImageMain');
    const small=$('heroImageSmall');
    if(!main||!small||heroSlideInterval) return;
    const available=[...new Map(products.filter(p=>p.image_url).map(p=>[p.image_url,p])).values()];
    if(available.length<2) return;
    let previous=[main.getAttribute('src'),small.getAttribute('src')];
    function pickPair() {
      let pool=available.filter(p=>!previous.includes(p.image_url));
      if(pool.length<2) pool=available.slice();
      const picked=[];
      while(picked.length<2&&pool.length){
        const index=Math.floor(Math.random()*pool.length);
        picked.push(pool.splice(index,1)[0]);
      }
      if(picked.length<2) return;
      const swap=(image,product)=>{
        if(image.getAttribute('src')===product.image_url) return;
        image.classList.add('hero-image-fade');
        const preload=new Image();
        preload.onload=()=>{
          image.src=product.image_url;
          image.alt=product.name||'Flauntables stationery';
          requestAnimationFrame(()=>image.classList.remove('hero-image-fade'));
        };
        preload.onerror=()=>image.classList.remove('hero-image-fade');
        preload.src=product.image_url;
      };
      swap(main,picked[0]);
      swap(small,picked[1]);
      previous=picked.map(p=>p.image_url);
    }
    heroSlideInterval=window.setInterval(pickPair,60000);
  }
  async function loadProducts() {
    try {
      const response=await fetch('products.json',{cache:'no-store'});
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
    initHeroSlideshow();
  }
  function filteredProducts() {
    return products.filter(p=>{
      const matchCat=currentFilter==='All'||p.category===currentFilter;
      const hay=`${p.name||''} ${p.category||''} ${p.description||''}`.toLowerCase();
      return matchCat && hay.includes(currentSearch);
    });
  }
  function renderProducts() {
    const grid=$('productGrid');
    if(!grid) return;
    const list=filteredProducts();
    const count=$('catalogueCount');
    if(count) count.textContent=list.length+' '+(list.length===1?'lovely find':'lovely finds');
    if(!list.length){grid.innerHTML='<div class="empty-state">No little finds match that search just yet.</div>';return;}
    grid.innerHTML=list.map(p=>{
      const img=p.image_url || ''; const name=p.name || 'A lovely little find'; const status=p.stock_status||'check';
      return '<article class="product-card" tabindex="0" role="button" data-product="'+esc(p.slug)+'" aria-label="View '+esc(name)+'">' +
        '<div class="product-image"><img loading="lazy" src="'+esc(img)+'" alt="'+esc(name)+'"><button class="card-basket-button" type="button" data-quick-add="'+esc(p.slug)+'" aria-label="Add '+esc(name)+' to basket" title="Add to basket" '+(status==='sold_out'?'disabled':'')+'><svg viewBox="0 0 28 28" aria-hidden="true"><path d="M5 10h18l-1.7 14H6.7L5 10Z"/><path d="M10 10l4-6 4 6"/></svg></button><span class="card-view">VIEW THE DETAILS&nbsp; ↗</span></div>' +
        '<div class="product-meta"><div class="product-category">'+esc(p.category||'Flauntables find')+'</div><div class="product-name">'+esc(name)+'</div><div class="product-bottom"><span class="product-price">'+esc(money(p.price))+'</span><span class="stock-mini '+(status==='sold_out'?'sold':'')+'">'+esc(status==='sold_out'?'Sold out':status==='available'?'Available':'Details soon')+'</span></div></div></article>';
    }).join('');
    grid.querySelectorAll('[data-product]').forEach(card=>{
      const open=()=>openProduct(card.dataset.product);
      card.addEventListener('click',event=>{if(event.target.closest('[data-quick-add]'))return;open();});
      card.addEventListener('keydown',e=>{if(e.key==='Enter'||e.key===' '){if(e.target.closest('[data-quick-add]'))return;e.preventDefault();open();}});
    });
    grid.querySelectorAll('[data-quick-add]').forEach(button=>button.addEventListener('click',event=>{
      event.preventDefault();event.stopPropagation();
      const product=products.find(p=>p.slug===button.dataset.quickAdd);
      if(product&&product.stock_status!=='sold_out') { addToBasket(product); toast((product.name||'Item')+' added to your basket.'); }
    }));
    updateCatalogueBackToTop(list.length);
  }
  function openProduct(slug) {
    const p=products.find(x=>x.slug===slug); if(!p)return; activeProduct=p;
    $('detailImage').src=p.image_url||''; $('detailImage').alt=p.name||'Flauntables product'; $('detailCategory').textContent=p.category||'FLAUNTABLES FIND'; $('detailName').textContent=p.name||'A lovely little find'; $('detailPrice').textContent=money(p.price); $('detailDescription').textContent=p.description||'Product details will be added soon.';
    const status=$('detailStatus');status.textContent=statusLabel(p.stock_status);status.className='detail-status'+(p.stock_status==='sold_out'?' sold':'');
    const addButton=$('addToBasketBtn');
    if(addButton) addButton.disabled=p.stock_status==='sold_out';
    showOverlay('productOverlay');
  }
  const basketStorageKey='flauntables-basket-v1';
  function loadBasket() {
    try {
      const saved=JSON.parse(localStorage.getItem(basketStorageKey)||'[]');
      basket=Array.isArray(saved)?saved.filter(x=>x&&typeof x.slug==='string'&&Number(x.quantity)>0):[];
    } catch(error) { basket=[]; }
    renderBasket();
  }
  function persistBasket() {
    try { localStorage.setItem(basketStorageKey,JSON.stringify(basket)); }
    catch(error) { console.warn('Could not save basket:',error); }
    renderBasket();
  }
  function updateBasketCount() {
    const count=$('basketCount');
    if(count) count.textContent=String(basket.reduce((sum,item)=>sum+Number(item.quantity||0),0));
  }
  function renderBasket() {
    updateBasketCount();
    const items=$('basketItems'),summary=$('basketSummary'),empty=$('basketEmpty'),enquiry=$('basketWhatsapp'),clear=$('clearBasket');
    if(!items||!summary||!empty||!enquiry||!clear) return;
    empty.hidden=basket.length>0;
    items.innerHTML=basket.map(item=>
      '<article class="basket-row"><img src="'+esc(item.image_url||'')+'" alt="'+esc(item.name||'Flauntables find')+'">' +
      '<div class="basket-row-info"><strong>'+esc(item.name||'A lovely little find')+'</strong><span>'+esc(money(item.price))+'</span>' +
      '<div class="basket-quantity"><button type="button" data-basket-action="decrease" data-basket-slug="'+esc(item.slug)+'" aria-label="Decrease quantity">−</button><span>'+Number(item.quantity)+'</span><button type="button" data-basket-action="increase" data-basket-slug="'+esc(item.slug)+'" aria-label="Increase quantity">+</button></div></div>' +
      '<button class="basket-remove" type="button" data-basket-action="remove" data-basket-slug="'+esc(item.slug)+'">Remove</button></article>'
    ).join('');
    const unitCount=basket.reduce((sum,item)=>sum+Number(item.quantity||0),0);
    const pricedItems=basket.filter(item=>item.price!==null&&item.price!==undefined&&item.price!==''&&Number.isFinite(Number(item.price)));
    const unknownQuantity=basket.filter(item=>!(item.price!==null&&item.price!==undefined&&item.price!==''&&Number.isFinite(Number(item.price)))).reduce((sum,item)=>sum+Number(item.quantity||0),0);
    const knownSubtotal=pricedItems.reduce((sum,item)=>sum+Number(item.price)*Number(item.quantity||0),0);
    const allPricesKnown=basket.length>0&&pricedItems.length===basket.length;
    summary.hidden=basket.length===0;
    if(basket.length) {
      const totalText=allPricesKnown?money(knownSubtotal):pricedItems.length?money(knownSubtotal)+'*':'Awaiting prices';
      const noteText=allPricesKnown
        ? 'Estimate only — final prices are confirmed by the Flauntables team.'
        : pricedItems.length
          ? '*Priced items only. '+unknownQuantity+' '+(unknownQuantity===1?'item has':'items have')+' a price pending confirmation.'
          : 'Pricing and availability will be confirmed by the Flauntables team.';
      summary.innerHTML='<div class="basket-summary-main"><span class="basket-summary-count">'+unitCount+' '+(unitCount===1?'item':'items')+' · '+basket.length+' '+(basket.length===1?'product':'products')+'</span><span class="basket-summary-label">Estimated subtotal</span></div><strong class="basket-summary-total">'+esc(totalText)+'</strong><p class="basket-summary-note">'+esc(noteText)+'</p>';
    } else summary.innerHTML='';
    const number=String(cfg.WHATSAPP_NUMBER||'').replace(/\D/g,'');
    const message=['Hello Flauntables! I would like to enquire about these items:']
      .concat(basket.map(item=>'• '+item.name+' × '+item.quantity+' — '+money(item.price)+' each'))
      .concat(['','','My details:','Name: ','Delivery area: ','Special notes: ','','Please confirm availability, final prices and delivery details. Thank you!']).join('\n');
    if(number&&basket.length) {
      enquiry.href='https://wa.me/'+number+'?text='+encodeURIComponent(message);
      enquiry.classList.remove('is-disabled');enquiry.removeAttribute('aria-disabled');
    } else {
      enquiry.href='#';enquiry.classList.add('is-disabled');enquiry.setAttribute('aria-disabled','true');
    }
    clear.disabled=basket.length===0;
  }
  function addToBasket(product) {
    if(!product) return;
    const existing=basket.find(item=>item.slug===product.slug);
    if(existing) existing.quantity=Number(existing.quantity||1)+1;
    else basket.push({slug:product.slug,name:product.name,price:product.price,image_url:product.image_url,quantity:1});
    hideOverlay('productOverlay');
    persistBasket();
    showOverlay('basketOverlay');
  }
  function initBasket() {
    const open=$('openBasket');
    if(open) open.addEventListener('click',()=>{renderBasket();showOverlay('basketOverlay');});
    const add=$('addToBasketBtn');
    if(add) add.addEventListener('click',()=>addToBasket(activeProduct));
    const items=$('basketItems');
    if(items) items.addEventListener('click',event=>{
      const button=event.target.closest('[data-basket-action]');
      if(!button) return;
      const item=basket.find(entry=>entry.slug===button.dataset.basketSlug);
      if(!item) return;
      if(button.dataset.basketAction==='increase') item.quantity=Number(item.quantity)+1;
      if(button.dataset.basketAction==='decrease') item.quantity=Number(item.quantity)-1;
      if(button.dataset.basketAction==='remove'||item.quantity<=0) basket=basket.filter(entry=>entry.slug!==item.slug);
      persistBasket();
    });
    const clear=$('clearBasket');
    if(clear) clear.addEventListener('click',()=>{basket=[];persistBasket();});
  }
  function updateCatalogueBackToTop(filteredCount) {
    const button=$('catalogueBackToTop');
    if(!button) return;
    const count=Number.isFinite(filteredCount)?filteredCount:filteredProducts().length;
    button.dataset.hasLongList=count>=10?'1':'0';
    button.hidden=count<10||window.scrollY<420;
  }
  function initCatalogueBackToTop() {
    const button=$('catalogueBackToTop');
    if(!button) return;
    button.addEventListener('click',()=>document.getElementById('catalogue')?.scrollIntoView({behavior:'smooth',block:'start'}));
    let ticking=false;
    window.addEventListener('scroll',()=>{
      if(ticking)return;ticking=true;
      window.requestAnimationFrame(()=>{updateCatalogueBackToTop();ticking=false;});
    },{passive:true});
    updateCatalogueBackToTop();
  }
  function initFilters() {
    const filters=$('categoryFilters'),search=$('searchInput');
    if(!filters||!search) return;
    filters.addEventListener('click',e=>{const btn=e.target.closest('[data-filter]');if(!btn)return;currentFilter=btn.dataset.filter;filters.querySelectorAll('.filter-chip').forEach(b=>b.classList.toggle('active',b===btn));renderProducts();});
    search.addEventListener('input',e=>{currentSearch=e.target.value.trim().toLowerCase();renderProducts();});
  }
  function initNavigation() {
    $('menuToggle').addEventListener('click',()=>{const nav=$('mainNav');const open=nav.classList.toggle('open');$('menuToggle').setAttribute('aria-expanded',String(open));});
    $('mainNav').querySelectorAll('a').forEach(a=>a.addEventListener('click',()=>{$('mainNav').classList.remove('open');$('menuToggle').setAttribute('aria-expanded','false');}));
    $('year').textContent=new Date().getFullYear();
  }
  function initOverlayClose() {
    const overlayMap={product:'productOverlay',basket:'basketOverlay',login:'adminLoginOverlay',admin:'adminOverlay',editor:'editorOverlay','order-guide':'orderGuideOverlay'};
    document.querySelectorAll('[data-close]').forEach(el=>el.addEventListener('click',()=>hideOverlay(overlayMap[el.dataset.close]||'editorOverlay')));
    document.addEventListener('keydown',e=>{if(e.key==='Escape'){Object.values(overlayMap).forEach(hideOverlay);}});
  }
  function initOrderGuide() {
    const overlay=$('orderGuideOverlay');
    if(!overlay) return;
    const start=$('orderGuideStart');
    if(start) start.addEventListener('click',()=>hideOverlay('orderGuideOverlay'));
    try {
      if(window.sessionStorage.getItem('flauntables-order-guide-seen')==='1') return;
      window.sessionStorage.setItem('flauntables-order-guide-seen','1');
    } catch(error) { /* The guide remains usable when browser storage is unavailable. */ }
    window.setTimeout(()=>showOverlay('orderGuideOverlay'),220);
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
      const response=await fetch('products.json');const seed=await response.json();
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
    // Canonicalise the homepage so shared links never expose index.html.
    if (/\/index\.html$/i.test(window.location.pathname)) {
      const cleanPath = window.location.pathname.replace(/index\.html$/i, '');
      window.history.replaceState(null, '', cleanPath + window.location.search + window.location.hash);
    }
    if(hasSupabaseConfig && window.supabase?.createClient){supabase=window.supabase.createClient(cfg.SUPABASE_URL,cfg.SUPABASE_ANON_KEY);const {data}=await supabase.auth.getSession();adminSession=data.session;}
    loadBasket();setContactLinks();setGiftStripLinks();initNavigation();initFilters();initCatalogueBackToTop();initOverlayClose();initBasket();initAdmin();await loadProducts();
    initOrderGuide();
  }
  document.addEventListener('DOMContentLoaded',()=>boot().catch(err=>console.error('Flauntables initialisation error',err)));
})();
