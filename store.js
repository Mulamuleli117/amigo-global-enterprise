(() => {
  const cfg = window.AMIGO_CONFIG || {};
  const $ = id => document.getElementById(id);

  // 1. CHECK SUPABASE
  const ready = () => window.supabase && cfg.SUPABASE_URL?.startsWith("https://") && !cfg.SUPABASE_URL.includes("YOUR_") && cfg.SUPABASE_ANON_KEY && !cfg.SUPABASE_ANON_KEY.includes("YOUR_");
  const db = ready() ? window.supabase.createClient(cfg.SUPABASE_URL, cfg.SUPABASE_ANON_KEY) : null;

  const codeProducts = Array.isArray(window.AMIGO_PRODUCTS) ? window.AMIGO_PRODUCTS : [];
  const localProducts = (() => { try { return JSON.parse(localStorage.getItem("amigo_local_products") || "[]"); } catch { return []; } })();
  const getFallbackProducts = () => {
    const map = new Map();
    [...localProducts, ...codeProducts].forEach(p => { if (p && p.id && !map.has(p.id)) map.set(p.id, p); });
    return [...map.values()].filter(p => p.is_active !== false);
  };

  const CATEGORIES = ["T-Shirts & Golfers", "Hoodies & Sweaters", "Sweatpants & Shorts", "Caps & Headwear", "Socks", "Tracksuits & Sets"];
  const SUBTITLES = {
    "T-Shirts & Golfers": "Classic. Comfortable. Everyday.",
    "Hoodies & Sweaters": "Warmth. Comfort. Versatility.",
    "Sweatpants & Shorts": "Move Freely. Live Fully.",
    "Caps & Headwear": "Top it off.",
    "Socks": "Small detail. Big difference.",
    "Tracksuits & Sets": "Complete the look."
  };

  function renderNewCollections(items) {
    const section = $("new-collections"), grid = $("newCollectionGallery");
    if (!section || !grid) return;
    const entries = (Array.isArray(items) ? items : []).filter(item => item && typeof item.image === "string" && item.image);
    section.hidden = !entries.length;
    grid.innerHTML = entries.map((item, i) =>
      '<button type="button" class="collection-gallery-card" data-gallery-index="' + i + '">' +
      '<img loading="lazy" src="' + esc(item.image) + '" alt="' + esc(item.title || "New collection") + '">' +
      '<span class="collection-gallery-info"><strong>' + esc(item.title || "New collection") + '</strong>' +
      (item.caption ? '<span>' + esc(item.caption) + '</span>' : '') + '</span></button>'
    ).join("");
    grid.onclick = e => {
      const card = e.target.closest("[data-gallery-index]");
      if (!card) return;
      const item = entries[Number(card.dataset.galleryIndex)], dialog = $("collectionPhotoDialog");
      $("collectionPhotoImage").src = item.image;
      $("collectionPhotoImage").alt = item.title || "New collection";
      $("collectionPhotoTitle").textContent = item.title || "New collection";
      $("collectionPhotoCaption").textContent = item.caption || "";
      dialog.showModal();
    };
  }

  async function applyWebsiteContent(){
    let c={}; try{c=JSON.parse(localStorage.getItem("amigo_site_content")||"{}");}catch{}
    if(db){try{const {data}=await db.from("site_settings").select("content").eq("id",1).maybeSingle();if(data?.content)c={...c,...data.content};}catch(e){console.log("Site content not loaded",e);}}
    renderNewCollections(c.newCollections);
    const setText=(selector,value)=>{const el=document.querySelector(selector);if(el&&value)el.textContent=value;};
    if(c.heroTitle){const h=document.querySelector(".hero-left h2");if(h){h.textContent=String(c.heroTitle).replace(/\n/g," ");}}
    setText(".hero-faith",c.heroTagline);
    if(c.heroImage && c.heroImageVersion === "banner-v2"){const hero=document.querySelector(".hero-poster-img");if(hero)hero.src=c.heroImage;}
    const shop=document.querySelector(".hero-btns .btn-light");if(shop&&c.shopLabel)shop.childNodes[0].textContent=c.shopLabel+" ";
    setText(".statement h2",c.aboutTitle);
    setText(".statement > p:not(.eyebrow)",c.aboutText);
    setText(".contact-sub",c.contactText);
    if(c.whatsapp){const number=String(c.whatsapp).replace(/[^0-9]/g,"");["heroWhatsApp","contactLink"].forEach(id=>{const a=$(id);if(a)a.href="https://wa.me/"+number;});window.AMIGO_LIVE_WHATSAPP=number;}
  }
  // EXACT POSTER COLOURS - Black, White, Grey, Stone, Navy, Red
  const POSTER_COLOURS = [
    { name: "Black", hex: "#111111", cls: "dot-black" },
    { name: "White", hex: "#FFFFFF", cls: "dot-white" },
    { name: "Grey", hex: "#A8ADB3", cls: "dot-grey" },
    { name: "Stone", hex: "#D2C2A3", cls: "dot-stone" },
    { name: "Navy", hex: "#1E2F52", cls: "dot-navy" },
    { name: "Red", hex: "#C0272D", cls: "dot-red" }
  ];

  let products = [], category = "All", cart = [];
  const money = n => new Intl.NumberFormat("en-ZA", { style: "currency", currency: "ZAR", minimumFractionDigits: 2, maximumFractionDigits: 2 }).format(Number(n) || 0);
  const discountRate = p => Math.max(0, Math.min(100, Number(p.discount_percent) || 0));
  const salePrice = p => Math.round((Number(p.price) || 0) * (1 - discountRate(p) / 100) * 100) / 100;
  const priceHTML = p => discountRate(p) > 0 ? `<span class="old-price">${money(p.price)}</span><strong class="sale-price">${money(salePrice(p))}</strong><span class="discount-badge">${discountRate(p)}% OFF</span>` : `<strong>${money(p.price)}</strong>`;
  const esc = v => String(v ?? "").replace(/[&<>"']/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
  function toast(s) { const t = $("toast"); if(!t) return; t.textContent = s; t.classList.add("show"); setTimeout(() => t.classList.remove("show"), 3000); }
  function number() { return String(cfg.WHATSAPP_NUMBER || "").replace(/\D/g, ""); }
  function openCart() { $('cartPanel').classList.add('open'); $('cartBackdrop').classList.add('show'); $('cartPanel').setAttribute('aria-hidden', 'false'); $('cartClose').focus(); }
  function closeCart() { const wasOpen = $('cartPanel').classList.contains('open'); $('cartPanel').classList.remove('open'); $('cartBackdrop').classList.remove('show'); $('cartPanel').setAttribute('aria-hidden', 'true'); if (wasOpen) $('cartOpen').focus(); }

  function colourDotsHTML() {
    return `<div class="colour-dots" title="Available in: Black, White, Grey, Stone, Navy, Red">${POSTER_COLOURS.map(c => `<span class="${c.cls}" title="${c.name}"></span>`).join('')}</div>`;
  }

  function renderProducts() {
    if (!$('filters') || !$('productGrid')) return;
    const availableCats = ["All", ...CATEGORIES.filter(c => products.some(p => p.category === c))];
    products.forEach(p => { if (p.category && !availableCats.includes(p.category)) availableCats.push(p.category); });
    $('filters').innerHTML = availableCats.map(c => `<button class="filter ${c === category ? 'active' : ''}" data-category="${esc(c)}">${esc(c === 'All' ? 'All pieces' : c)}</button>`).join('');
    const q = $('searchInput').value.trim().toLowerCase();
    const filtered = products.filter(p => (category === 'All' || p.category === category) && (`${p.name} ${p.category} ${p.description || ''}`).toLowerCase().includes(q));
    if (!filtered.length) { $('productGrid').innerHTML = `<div class="empty-state">No products found. Please try another search.</div>`; return; }
    const grouped = {};
    filtered.forEach(p => { if (!grouped[p.category]) grouped[p.category] = []; grouped[p.category].push(p); });
    // ✅ FIX: Order categories by CATEGORIES list, not by database order
    // This makes T-Shirts always first, Tracksuits always last
    const orderedCats = [
      ...CATEGORIES.filter(c => grouped[c]),
      ...Object.keys(grouped).filter(c => !CATEGORIES.includes(c))
    ];
    $('productGrid').innerHTML = orderedCats.map(cat => `
      <div class="category-block"><h3>${esc(cat)}</h3><p>${esc(SUBTITLES[cat] || "")}</p></div>
      ${grouped[cat].map(p => {
        const sizes = String(p.sizes || 'S, M, L, XL').split(',').map(s => s.trim()).filter(Boolean);
        return `<article class="product-card">
          <div class="product-image ${p.image_url ? 'photo-loading' : 'photo-failed'}" data-photo><img ${p.image_url ? 'src="' + esc(p.image_url) + '"' : ''} alt="${esc(p.name)}" loading="lazy" decoding="async"><div class="photo-status" role="status"><span class="photo-spinner" aria-hidden="true"></span><span class="photo-label">${p.image_url ? 'Loading photo…' : 'Photo unavailable'}</span><button type="button" class="photo-retry" hidden>Retry</button></div><span class="product-tag">${esc(p.category || 'Collection')}</span></div>
          ${colourDotsHTML()}
          <div class="product-info"><div><h3>${esc(p.name)}</h3><p>${esc(p.description || '')}</p></div><div class="product-pricing">${priceHTML(p)}</div></div>
          <button class="order-btn view-product" data-id="${esc(p.id)}">View product</button>
        </article>`;
      }).join('')}
    `).join('');
  }

  function updatePhotoState(img, loaded) {
    const box = img.closest("[data-photo]");
    if (!box) return;
    box.classList.remove("photo-loading", "photo-failed", "photo-loaded");
    box.classList.add(loaded ? "photo-loaded" : "photo-failed");
    box.querySelector(".photo-label").textContent = loaded ? "" : "Photo could not load";
    box.querySelector(".photo-retry").hidden = loaded;
  }
  function retryPhoto(box) {
    const img = box.querySelector("img");
    if (!img || !img.getAttribute("src")) return;
    const src = img.getAttribute("src");
    box.classList.remove("photo-failed", "photo-loaded");
    box.classList.add("photo-loading");
    box.querySelector(".photo-label").textContent = "Loading photo…";
    box.querySelector(".photo-retry").hidden = true;
    img.removeAttribute("src");
    img.src = src;
  }
  document.addEventListener("load", e => {
    if (e.target instanceof HTMLImageElement) updatePhotoState(e.target, true);
  }, true);
  document.addEventListener("error", e => {
    if (e.target instanceof HTMLImageElement) updatePhotoState(e.target, false);
  }, true);
  document.addEventListener("click", e => {
    const button = e.target.closest(".photo-retry");
    if (button) retryPhoto(button.closest("[data-photo]"));
  });
  window.addEventListener("online", () => document.querySelectorAll("[data-photo].photo-failed").forEach(retryPhoto));

  function renderCart() {
    if (!$('cartCount')) return;
    $('cartCount').textContent = cart.reduce((n, x) => n + x.qty, 0);
    $('cartTotal').textContent = money(cart.reduce((n, x) => n + x.price * x.qty, 0));
    $('cartItems').innerHTML = cart.length ? cart.map((x, i) => `<div class="cart-row"><img src="${esc(x.image_url)}" alt=""><div class="cart-row-info"><b>${esc(x.name)}</b><small>Colour: ${esc(x.colour)} · Size: ${esc(x.size)} · ${money(x.price)} each</small><div class="cart-row-actions"><button data-dec="${i}">−</button><span>${x.qty}</span><button data-inc="${i}">＋</button><button class="remove-item" data-remove="${i}">Remove</button></div></div><strong>${money(x.price * x.qty)}</strong></div>`).join('') : '<div class="cart-empty">Your cart is empty. Add a few pieces to get started.</div>';
  }

  function add(p, size, colour, qty) {
    const existing=cart.find(x=>x.id===p.id&&x.size===size&&x.colour===colour);
    if(existing) existing.qty=Math.min(20,existing.qty+qty);
    else cart.push({id:p.id,name:p.name,price:salePrice(p),size,colour,qty,image_url:colourImage(p,colour)});
    renderCart(); toast('Added to your cart.');
  }


  // --- Events ---
  let activeProduct=null;
  function colourImage(p, colour) {
    const entry = p.color_images && p.color_images[colour];
    return (typeof entry === "string" ? entry : entry?.front) || p.image_url || "";
  }
  function productViews(p, colour) {
    const entry = p.color_images && p.color_images[colour];
    const front = (typeof entry === "string" ? entry : entry?.front) || p.image_url || "";
    return [
      { src: front, label: `${colour} Front View` },
      ...(entry && typeof entry === "object" && entry.back ? [{ src: entry.back, label: `${colour} Back View` }] : []),
      ...(!entry ? (p.back_image_url ? [{ src: p.back_image_url, label: 'Back View' }] : []) : []),
      ...(Array.isArray(p.gallery) ? p.gallery.map((src,i)=>({src,label:`Detail ${i+1}`})) : [])
    ].filter((v,i,a)=>v.src && a.findIndex(x=>x.src===v.src)===i);
  }
  function renderViewerImages(colour) {
    if (!activeProduct) return;
    const views = productViews(activeProduct, colour);
    const main = $('viewerMainImage');
    if (views[0]?.src) { main.src = views[0].src; main.hidden = false; }
    else { main.removeAttribute("src"); main.hidden = true; }
    $('viewerThumbs').innerHTML = views.map(view=>`<button type="button" class="viewer-thumb" data-image="${esc(view.src)}" aria-label="${esc(view.label)}"><img src="${esc(view.src)}" alt=""><span>${esc(view.label)}</span></button>`).join('');
  }
  function openProduct(p){
    activeProduct=p;
    $('viewerName').textContent=p.name||''; $('viewerPrice').innerHTML=priceHTML(p); $('viewerDescription').textContent=p.description||'';
    const sizes=String(p.sizes||'S, M, L, XL').split(',').map(x=>x.trim()).filter(Boolean);
    $('viewerSize').innerHTML=sizes.map(x=>`<option value="${esc(x)}">${esc(x)}</option>`).join('');
    const colours=Array.isArray(p.colors)&&p.colors.length?p.colors.map(x=>typeof x==='string'?x:x.name):['Black','White','Grey','Stone','Navy','Red'];
    $('viewerColour').innerHTML=colours.map(c=>`<option value="${esc(c)}">${esc(c)}</option>`).join('');
    renderViewerImages(colours[0]);
    $('viewerQty').value=1; $('productViewer').classList.add('open'); $('productViewBackdrop').classList.add('show'); $('productViewer').setAttribute('aria-hidden','false');
  }
  function closeProduct(){ $('productViewer').classList.remove('open'); $('productViewBackdrop').classList.remove('show'); $('productViewer').setAttribute('aria-hidden','true'); activeProduct=null; }
  $('productGrid')?.addEventListener('click',e=>{const b=e.target.closest('.view-product');if(b){const p=products.find(x=>String(x.id)===b.dataset.id);if(p)openProduct(p);}});
  $('viewerThumbs')?.addEventListener('click',e=>{const t=e.target.closest('[data-image]');if(t)$('viewerMainImage').src=t.dataset.image;});
  $('viewerColour')?.addEventListener('change', e => { if (activeProduct) renderViewerImages(e.target.value); });
  $('viewerClose')?.addEventListener('click',closeProduct); $('productViewBackdrop')?.addEventListener('click',closeProduct);
  $('viewerAdd')?.addEventListener('click',()=>{if(!activeProduct)return;const qty=Math.max(1,Math.min(20,parseInt($('viewerQty').value,10)||1));add(activeProduct,$('viewerSize').value,$('viewerColour').value,qty);closeProduct();openCart();});
  document.addEventListener('keydown',e=>{if(e.key==='Escape'){closeProduct();closeCart();$('mainNav')?.classList.remove('open');$('menuToggle')?.setAttribute('aria-expanded','false');}});

  $('filters')?.addEventListener('click', e => { const b = e.target.closest('[data-category]'); if (b) { category = b.dataset.category; renderProducts(); } });
  // Category tiles: filter the collection and keep the chosen tile highlighted red.
  document.querySelectorAll('.poster-cat[data-goto]').forEach(tile => {
    tile.addEventListener('click', () => {
      category = tile.dataset.goto;
      document.querySelectorAll('.poster-cat[data-goto]').forEach(item => {
        item.classList.toggle('is-selected', item === tile);
        item.setAttribute('aria-pressed', String(item === tile));
      });
      renderProducts();
    });
  });
  $('searchInput')?.addEventListener('input', renderProducts);
  $('cartItems')?.addEventListener('click', e => { const d = e.target.closest('[data-dec]'), i = e.target.closest('[data-inc]'), r = e.target.closest('[data-remove]'); if (d) cart[+d.dataset.dec].qty = Math.max(1, cart[+d.dataset.dec].qty - 1); if (i) cart[+i.dataset.inc].qty = Math.min(20, cart[+i.dataset.inc].qty + 1); if (r) cart.splice(+r.dataset.remove, 1); renderCart(); });
  $('cartOpen')?.addEventListener('click', openCart); $('cartClose')?.addEventListener('click', closeCart); $('cartBackdrop')?.addEventListener('click', closeCart);
  $('checkoutWhatsApp')?.addEventListener('click', () => {
    if (!cart.length) { toast('Your cart is empty.'); return; }
    const total = cart.reduce((n, x) => n + x.price * x.qty, 0);
    const lines = cart.map((x, i) => `${i + 1}. ${x.name} | Colour: ${x.colour} | Size: ${x.size} | Qty: ${x.qty} | ${money(x.price * x.qty)}`);
    const msg = `Hi Amigo Global Enterprise! I would like to place this order:\n\n${lines.join('\n')}\n\nOrder total: ${money(total)}\n\nPlease confirm availability and send me the payment instructions. I will send proof of payment here.\n\nName: `;
    const n = number(); const url = (n.length >= 10 ? `https://wa.me/${n}` : 'https://wa.me/') + `?text=${encodeURIComponent(msg)}`; window.open(url, '_blank', 'noopener');
  });
  $('menuToggle')?.addEventListener('click',()=>{const nav=$('mainNav');const opened=nav.classList.toggle('open');$('menuToggle').setAttribute('aria-expanded',String(opened));$('menuToggle').setAttribute('aria-label',opened?'Close navigation':'Open navigation');});
  $('mainNav')?.querySelectorAll('a').forEach(a=>a.addEventListener('click',()=>{$('mainNav').classList.remove('open');$('menuToggle')?.setAttribute('aria-expanded','false');$('menuToggle')?.setAttribute('aria-label','Open navigation');}));
  if ($('contactLink')) $('contactLink').href = `https://wa.me/${number()}?text=${encodeURIComponent('Hi Amigo Global Enterprise! I have an enquiry.')}`;
  if ($('year')) $('year').textContent = new Date().getFullYear();

  // --- LOAD: SHOW CODE FIRST, THEN TRY SUPABASE IN BACKGROUND ---
  async function load() {
    // STEP 1: Show code products INSTANTLY - never stuck on Loading
    products = getFallbackProducts();
    renderProducts();
    console.log("Showing code products:", products.length, codeProducts.length);

    if (!products.length) {
      $('productGrid').innerHTML = `<div class="empty-state">No products in config.js. Check that config.js is loaded and AMIGO_PRODUCTS is not empty.</div>`;
    }

    // STEP 2: Try Supabase in background (don't block)
    if (!db) {
      if (!codeProducts.length) toast('Add products in config.js');
      return;
    }
    try {
      const { data, error } = await db.from('products').select('*').eq('is_active', true).order('created_at', { ascending: false });
      if (error) {
        console.log("Supabase load error:", error.message);
        return;
      }
      // Supabase is authoritative while connected; deleted rows are not re-added from config.js.
      products = (data || []).filter(p => p.is_deleted !== true);
      renderProducts();
    } catch (e) {
      console.log("Supabase failed, keeping code products", e);
    }
  }
  renderCart(); applyWebsiteContent(); load();
})();


