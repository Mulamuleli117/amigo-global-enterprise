(() => {
  const cfg = window.AMIGO_CONFIG || {};
  const configured = window.supabase && cfg.SUPABASE_URL?.startsWith("https://") && !cfg.SUPABASE_URL.includes("YOUR_") && cfg.SUPABASE_ANON_KEY && !cfg.SUPABASE_ANON_KEY.includes("YOUR_");
  const db = configured ? window.supabase.createClient(cfg.SUPABASE_URL, cfg.SUPABASE_ANON_KEY) : null;
  const $ = id => document.getElementById(id);
  const loginPanel = $("loginPanel"), dashboard = $("dashboard"), toast = $("toast");
  let currentImage = null, currentBackImage = null, products = [], colorImageFiles = {};
  const DEFAULT_CATEGORIES = ["Adult Unisex Short-Sleeve Golfer (240g)", "Adult Unisex Oversized T-Shirt, Poly-Cotton (300g)", "Adult Unisex Oversized T-Shirt (300g)", "Adult Unisex Long-Sleeve T-Shirt (180g)", "Adult Unisex Pullover Hoodie (300g)", "Adult Unisex Full-Zip Hoodie (300g)", "Adult Unisex Heavy Pullover Hoodie (430g)", "Adult Unisex Long-Sleeve CGIC Sweater (300g)", "Adult Unisex Long Sweatpants (300g)", "Adult Unisex Short Pants (350g)", "Unisex Socks", "Secret Socks", "Snapback Cap", "Castro Cap", "Oilskin Cap", "Pro Sun Visor Cap", "Peaky Blinders Hat", "Promotional Bucket Hat"];
  function getSavedCategories() { try { return JSON.parse(localStorage.getItem("amigo_product_categories") || "[]"); } catch { return []; } }
  function saveCategories(list) { localStorage.setItem("amigo_product_categories", JSON.stringify([...new Set(list)].sort((a,b)=>a.localeCompare(b)))); }
  function renderCategories() {
    const fromProducts = products.map(p=>p.category).filter(Boolean);
    const categories = [...new Set([...DEFAULT_CATEGORIES, ...getSavedCategories(), ...fromProducts])].sort((a,b)=>a.localeCompare(b));
    $("categoryList").innerHTML = categories.map(c=>`<option value="${esc(c)}"></option>`).join("");
  }

  function msg(id, s, error = false) { $(id).textContent = s; $(id).className = "form-message" + (error ? " error" : ""); }
  function notify(s) { toast.textContent = s; toast.classList.add("show"); setTimeout(() => toast.classList.remove("show"), 2600); }
  function esc(v) { return String(v ?? "").replace(/[&<>"']/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c])); }
  function money(n) { return new Intl.NumberFormat("en-ZA", { style: "currency", currency: "ZAR", minimumFractionDigits: 2, maximumFractionDigits: 2 }).format(Number(n) || 0); }
  function getLocalProducts() { try { return JSON.parse(localStorage.getItem("amigo_local_products") || "[]"); } catch { return []; } }
  function saveLocalProducts(list) { localStorage.setItem("amigo_local_products", JSON.stringify(list)); }
  function getCodeProducts() { return Array.isArray(window.AMIGO_PRODUCTS) ? window.AMIGO_PRODUCTS : []; }

  function showDashboard(user) {
    loginPanel.classList.add("hidden"); dashboard.classList.remove("hidden");
    $("signedInAs").textContent = (user && user.email) || (db ? "Signed in" : "Local Mode — Supabase not connected. Products save in this browser.");
    $("connectionLabel").textContent = db ? "Supabase connected" : "Local preview mode";
    $("adminAccountStatus").textContent = (user && user.email) || "Local preview mode";
    loadProducts();
    loadWebsiteContent();
    showAdminPage("overview");
  }
  function resetForm() {
    clearColorVariants(); $("productForm").reset(); renderColorVariantRows(); $("productId").value = ""; $("productDiscount").value = 0; currentImage = null; currentBackImage = null;
    $("imagePreview").innerHTML = "<span>Front image preview</span>";
    $("backImagePreview").innerHTML = "<span>Back image preview</span>";
    $("formTitle").textContent = "Add a product / design"; $("saveProductBtn").textContent = "Save product"; $("cancelEditBtn").classList.add("hidden");
  }
  function renderList() {
    $("productCount").textContent = products.length;
    renderCategories();
    $("discountCount").textContent = products.filter(p => Number(p.discount_percent) > 0).length;
    renderCategoryCards();
    $("overviewProducts").innerHTML = products.slice(0,5).map(p => `<div class="overview-product-row"><img src="${esc(p.image_url || "assets/product-tee.svg")}" alt=""><span>${esc(p.name)}</span><strong>${money(Number(p.price) * (1-(Number(p.discount_percent)||0)/100))}</strong></div>`).join("") || "<p>No products added yet.</p>";
    if (!products.length) {
      $("inventoryList").innerHTML = '<p class="muted">No products yet. Add your first product.</p>';
      return;
    }
    const grouped = {};
    products.forEach(p => {
      const category = p.category || "Uncategorised";
      (grouped[category] ||= []).push(p);
    });
    $("inventoryList").innerHTML = Object.entries(grouped).map(([category, items]) => `
      <section class="inventory-category">
        <h3>${esc(category)} <small>${items.length} design${items.length === 1 ? "" : "s"}</small></h3>
        ${items.map(p => `<article class="inventory-item">
          <img src="${esc(p.image_url || "assets/product-tee.svg")}" alt="">
          <div class="inventory-copy"><strong>${esc(p.name)}</strong><span>${money(p.price)}</span>
          <small>${p.is_active === false ? "Hidden" : "Published"} ${p._source === 'code' ? '· From Code' : ''}</small></div>
          <div class="inventory-actions"><button data-edit="${esc(p.id)}">Edit</button><button class="danger" data-delete="${esc(p.id)}">Delete</button></div>
        </article>`).join("")}
      </section>`).join("");
  }

  async function loadProducts() {
    if (db) {
      // Supabase is the source of truth. Do not auto-seed missing config.js items:
      // a product physically deleted by the owner must stay deleted after refresh.
      const { data, error } = await db.from("products").select("*").order("created_at", { ascending: false });
      if (!error) { products = (data || []).filter(p => p.is_deleted !== true); renderList(); return; }
      notify("Supabase error, showing local/code products: " + error.message);
    }
    const deletedIds = (() => { try { return new Set(JSON.parse(localStorage.getItem("amigo_deleted_product_ids") || "[]").map(String)); } catch { return new Set(); } })();
    const local = getLocalProducts().filter(p => !deletedIds.has(String(p.id))).map(p => ({ ...p, _source: 'local' }));
    const code = getCodeProducts().filter(p => !deletedIds.has(String(p.id))).map(p => ({ ...p, _source: 'code' }));
    const map = new Map();
    [...local, ...code].forEach(p => { if (!map.has(p.id)) map.set(p.id, p); });
    products = [...map.values()];
    renderList();
  }

  const defaultSiteContent = {
    heroTitle:"TURN DREAMS INTO FASHION", heroTagline:"FAITH | FASHION | FAMILY | IMPACT",
    shopLabel:"Shop Collection", aboutTitle:"Make every day your own.",
    aboutText:"Amigo Global Enterprise is about expressing your individuality with confidence. Find a look that feels like you.",
    whatsapp:cfg.WHATSAPP_NUMBER || "", contactText:"Chat with us — we confirm size, colour & delivery on WhatsApp."
  };
  function getSiteContentLocal(){try{return {...defaultSiteContent,...JSON.parse(localStorage.getItem("amigo_site_content")||"{}")};}catch{return {...defaultSiteContent};}}
  function fillContentForm(c){
    $("siteHeroTitle").value=c.heroTitle||defaultSiteContent.heroTitle;
    $("siteHeroTagline").value=c.heroTagline||defaultSiteContent.heroTagline;
    $("heroImagePreview").innerHTML=c.heroImage && c.heroImageVersion === "banner-v2" ? `<img src="${esc(c.heroImage)}" alt="Current homepage hero">` : `<img src="assets/Amigo_Website_Banner.jpg" alt="Current homepage hero">`;
    $("siteShopLabel").value=c.shopLabel||defaultSiteContent.shopLabel;
    $("siteAboutTitle").value=c.aboutTitle||defaultSiteContent.aboutTitle;
    $("siteAboutText").value=c.aboutText||defaultSiteContent.aboutText;
    $("siteWhatsapp").value=c.whatsapp||"";
    $("siteContactText").value=c.contactText||defaultSiteContent.contactText;
  }
  async function loadWebsiteContent(){
    let content=getSiteContentLocal();
    if(db){const {data,error}=await db.from("site_settings").select("content").eq("id",1).maybeSingle();if(!error&&data?.content){content={...content,...data.content};localStorage.setItem("amigo_site_content",JSON.stringify(content));}}
    fillContentForm(content);
  }
  function showAdminPage(name){
    document.querySelectorAll(".admin-page").forEach(p=>p.classList.toggle("active",p.dataset.panel===name));
    document.querySelectorAll(".admin-nav [data-page]").forEach(b=>b.classList.toggle("active",b.dataset.page===name));
    const labels={overview:"Overview",products:"Products & designs",categories:"Categories",gallery:"New collections",website:"Website content",orders:"Orders & enquiries",settings:"Store settings"};
    $("pageTitle").textContent=labels[name]||"Overview";
  }
  function renderCategoryCards(){
    const names=[...new Set([...DEFAULT_CATEGORIES,...getSavedCategories(),...products.map(p=>p.category).filter(Boolean)])].sort((a,b)=>a.localeCompare(b));
    const node=$("categoryCards"); if(!node)return;
    node.innerHTML=names.map(name=>`<div class="category-card"><span>${esc(name)}</span><small>${products.filter(p=>p.category===name).length} products</small><button type="button" data-use-category="${esc(name)}">Use category</button></div>`).join("");
    $("categoryCount").textContent=names.length;
  }
  document.querySelectorAll(".admin-nav [data-page]").forEach(b=>b.addEventListener("click",()=>showAdminPage(b.dataset.page)));
  document.querySelectorAll("[data-go]").forEach(b=>b.addEventListener("click",()=>showAdminPage(b.dataset.go)));
  $("categoryCards").addEventListener("click",e=>{const b=e.target.closest("[data-use-category]");if(b){showAdminPage("products");$("productCategory").value=b.dataset.useCategory;}});
  $("addCategoryPage").addEventListener("click",()=>{const field=$("newCategoryNamePage"),name=field.value.trim();if(!name){$("categoryPageMessage").textContent="Enter a category name.";return;}$("newCategoryName").value=name;$("addCategoryBtn").click();$("categoryPageMessage").textContent=`"${name}" added to your categories.`;field.value="";renderCategoryCards();});
  let galleryDraft = [], galleryLoaded = false, galleryBusy = false;
  async function latestSiteContent() {
    let content = getSiteContentLocal();
    if (db) {
      const {data, error} = await db.from("site_settings").select("content").eq("id", 1).maybeSingle();
      if (error) throw error;
      if (data?.content) content = {...content, ...data.content};
    }
    return content;
  }
  function releaseGalleryPreview(item) {
    if (item.preview) URL.revokeObjectURL(item.preview);
  }
  function renderGalleryEditor() {
    const list = $("galleryItems");
    list.innerHTML = galleryDraft.length ? galleryDraft.map((item, i) =>
      '<article class="gallery-edit-item" data-index="' + i + '">' +
      '<img class="gallery-edit-preview" src="' + esc(item.preview || item.image) + '" alt="Collection preview">' +
      '<div class="gallery-edit-fields"><label>Collection title<input data-field="title" maxlength="80" value="' + esc(item.title) + '"></label>' +
      '<label>Caption<textarea data-field="caption" maxlength="240" rows="2">' + esc(item.caption) + '</textarea></label>' +
      '<label class="gallery-replace">Replace photo<input type="file" data-replace accept="image/jpeg,image/png,image/webp"></label>' +
      '<div class="gallery-actions"><button type="button" data-action="up" ' + (i === 0 ? 'disabled' : '') + '>Move up</button>' +
      '<button type="button" data-action="down" ' + (i === galleryDraft.length - 1 ? 'disabled' : '') + '>Move down</button>' +
      '<button type="button" data-action="remove">Remove</button></div></div></article>'
    ).join("") : '<p class="gallery-empty">No collection photos yet. Choose photos above to get started.</p>';
  }
  async function loadGallery() {
    if (galleryLoaded || galleryBusy) return;
    galleryBusy = true;
    msg("galleryMessage", "Loading gallery…");
    try {
      const content = await latestSiteContent();
      galleryDraft = (Array.isArray(content.newCollections) ? content.newCollections : [])
        .filter(item => item && typeof item.image === "string" && item.image)
        .map(item => ({image:item.image, title:item.title || "", caption:item.caption || ""}));
      galleryLoaded = true;
      renderGalleryEditor();
      msg("galleryMessage", "");
    } catch (err) { msg("galleryMessage", err.message || "Could not load the gallery.", true); }
    finally { galleryBusy = false; }
  }
  document.querySelectorAll('[data-page="gallery"], [data-go="gallery"]').forEach(b => b.addEventListener("click", loadGallery));
  $("galleryFiles").addEventListener("change", e => {
    if (!galleryLoaded || galleryBusy) { e.target.value = ""; return; }
    let rejected = 0;
    for (const file of e.target.files) {
      if (!["image/jpeg","image/png","image/webp"].includes(file.type) || file.size > 5*1024*1024) { rejected++; continue; }
      galleryDraft.push({file, preview:URL.createObjectURL(file), image:"", title:file.name.replace(/\.[^.]+$/, "").slice(0,80), caption:""});
    }
    e.target.value = "";
    renderGalleryEditor();
    msg("galleryMessage", rejected ? "Skipped files that were not JPG, PNG or WebP, or exceeded 5 MB." : "Photos added. Save gallery to publish.", !!rejected);
  });
  $("galleryItems").addEventListener("change", e => {
    if (!e.target.matches("[data-replace]") || galleryBusy) return;
    const row = e.target.closest("[data-index]"), file = e.target.files[0];
    if (!row || !file) return;
    if (!["image/jpeg","image/png","image/webp"].includes(file.type) || file.size > 5*1024*1024) {
      msg("galleryMessage", "Use a JPG, PNG or WebP up to 5 MB.", true);
      e.target.value = ""; return;
    }
    const item = galleryDraft[Number(row.dataset.index)];
    releaseGalleryPreview(item);
    item.file = file; item.preview = URL.createObjectURL(file);
    renderGalleryEditor();
    msg("galleryMessage", "Photo replaced. Save gallery to publish.");
  });
  $("galleryItems").addEventListener("input", e => {
    const field = e.target.dataset.field, row = e.target.closest("[data-index]");
    if (row && (field === "title" || field === "caption")) galleryDraft[Number(row.dataset.index)][field] = e.target.value;
  });
  $("galleryItems").addEventListener("click", e => {
    const button = e.target.closest("[data-action]"), row = e.target.closest("[data-index]");
    if (!button || !row || galleryBusy) return;
    const i = Number(row.dataset.index), action = button.dataset.action;
    if (action === "remove") { releaseGalleryPreview(galleryDraft[i]); galleryDraft.splice(i,1); }
    else { const j = i + (action === "up" ? -1 : 1); if (j >= 0 && j < galleryDraft.length) [galleryDraft[i],galleryDraft[j]] = [galleryDraft[j],galleryDraft[i]]; }
    renderGalleryEditor();
    msg("galleryMessage", "Changes are ready. Save gallery to publish.");
  });
  function localGalleryImage(file) {
    return new Promise((resolve, reject) => {
      const url = URL.createObjectURL(file), img = new Image();
      img.onload = () => {
        try {
          const scale = Math.min(1, 1200 / Math.max(img.width, img.height));
          const canvas = document.createElement("canvas");
          canvas.width = Math.max(1, Math.round(img.width*scale));
          canvas.height = Math.max(1, Math.round(img.height*scale));
          canvas.getContext("2d").drawImage(img,0,0,canvas.width,canvas.height);
          resolve(canvas.toDataURL("image/webp", 0.78));
        } catch (err) { reject(err); }
        finally { URL.revokeObjectURL(url); }
      };
      img.onerror = () => { URL.revokeObjectURL(url); reject(new Error("Could not read image.")); };
      img.src = url;
    });
  }
  $("saveGallery").addEventListener("click", async () => {
    if (!galleryLoaded || galleryBusy) return;
    galleryBusy = true;
    $("saveGallery").disabled = true;
    $("galleryFiles").disabled = true;
    $("galleryItems").inert = true;
    msg("galleryMessage", "Saving gallery…");
    try {
      const entries = [];
      for (const item of galleryDraft) {
        const image = item.file ? await (db ? uploadProductImage(item.file) : localGalleryImage(item.file)) : item.image;
        entries.push({image, title:item.title.trim(), caption:item.caption.trim()});
      }
      const content = {...await latestSiteContent(), newCollections:entries};
      if (db) {
        const {error} = await db.from("site_settings").upsert({id:1,content,updated_at:new Date().toISOString()},{onConflict:"id"});
        if (error) throw error;
      }
      galleryDraft.forEach(releaseGalleryPreview);
      galleryDraft = entries;
      renderGalleryEditor();
      try { localStorage.setItem("amigo_site_content", JSON.stringify(content)); }
      catch { if (!db) throw new Error("Browser storage is full. Use fewer or smaller photos."); }
      msg("galleryMessage", db ? "Gallery published. Refresh the website to see it." : "Gallery saved in this browser only.");
      notify("Gallery saved.");
    } catch (err) { msg("galleryMessage", err.message || "Could not save gallery.", true); }
    finally { galleryBusy = false; $("saveGallery").disabled = false; $("galleryFiles").disabled = false; $("galleryItems").inert = false; }
  });

  let heroImageFile=null;
  $("siteHeroImage").addEventListener("change",e=>{const f=e.target.files[0];if(!f)return;if(!validateImage(f))return;heroImageFile=f;$("heroImagePreview").innerHTML=`<img src="${URL.createObjectURL(f)}" alt="New homepage hero">`;});
  $("contentForm").addEventListener("submit",async e=>{
    e.preventDefault();
    let previous; try { previous=await latestSiteContent(); } catch(err) { msg("contentMessage",err.message||"Could not load website content.",true); return; }
    const content={...previous,heroTitle:$("siteHeroTitle").value.trim(),heroTagline:$("siteHeroTagline").value.trim(),shopLabel:$("siteShopLabel").value.trim(),aboutTitle:$("siteAboutTitle").value.trim(),aboutText:$("siteAboutText").value.trim(),whatsapp:$("siteWhatsapp").value.trim().replace(/[^0-9]/g,""),contactText:$("siteContactText").value.trim()};
    if(heroImageFile){if(!db){msg("contentMessage","Connect Supabase to publish a hero image to all visitors.",true);return;}try{content.heroImage=await uploadProductImage(heroImageFile);content.heroImageVersion="banner-v2";heroImageFile=null;}catch(err){msg("contentMessage",err.message||"Hero image upload failed.",true);return;}}
    localStorage.setItem("amigo_site_content",JSON.stringify(content));
    if(db){const {error}=await db.from("site_settings").upsert({id:1,content,updated_at:new Date().toISOString()},{onConflict:"id"});if(error){msg("contentMessage","Saved in this browser, but Supabase sync failed: "+error.message,true);return;}}
    msg("contentMessage","Website content saved. Refresh the live website to see your changes.");
    notify("Website content saved.");
  });
  $("settingsLogout").addEventListener("click",()=>$("logoutBtn").click());

  $("addCategoryBtn").addEventListener("click", async () => {
    const name = $("newCategoryName").value.trim();
    if (!name) { $("categoryMessage").textContent = "Enter a category name first."; return; }
    const categories = [...new Set([...getSavedCategories(), name])];
    saveCategories(categories);
    if (db) {
      const { error } = await db.from("product_categories").upsert({ name }, { onConflict: "name", ignoreDuplicates: true });
      if (error) { $("categoryMessage").textContent = "Saved in this browser. For shared categories, run the category SQL migration in Supabase."; }
      else $("categoryMessage").textContent = `Category "${name}" added and synced.`;
    } else $("categoryMessage").textContent = `Category "${name}" added in this browser.`;
    $("newCategoryName").value = "";
    renderCategories();
    $("productCategory").value = name;
    renderCategoryCards();
  });
  if (db) db.from("product_categories").select("name").then(({data}) => {
    if (data?.length) saveCategories([...getSavedCategories(), ...data.map(x=>x.name)]);
    renderCategories();
  });

  $("loginForm").addEventListener("submit", async e => {
    e.preventDefault();
    if (!db) { msg("loginMessage", "Local Mode: Supabase not connected. Opening dashboard with local products."); showDashboard({ email: $("email").value + " (Local Mode)" }); return; }
    msg("loginMessage", "Signing in…");
    const { data, error } = await db.auth.signInWithPassword({ email: $("email").value, password: $("password").value });
    if (error) { msg("loginMessage", error.message, true); return; }
    showDashboard(data.user);
  });
  $("logoutBtn").addEventListener("click", async () => { if (db) await db.auth.signOut(); dashboard.classList.add("hidden"); loginPanel.classList.remove("hidden"); resetForm(); });
  function getProductColorNames() {
    return [...new Set(String($("productColors").value || "").split(",").map(x => x.trim()).filter(Boolean))];
  }
  const colorPreviewUrls = new Map();
  function clearColorVariants() {
    colorPreviewUrls.forEach(url => URL.revokeObjectURL(url));
    colorPreviewUrls.clear();
    colorImageFiles = {};
    $("colorVariantRows").replaceChildren();
  }
  function renderColorVariantRows(existing = {}) {
    const container = $("colorVariantRows");
    const names = getProductColorNames();
    const rows = new Map([...container.querySelectorAll(".color-variant-row")].map(row => [row.dataset.colour, row]));
    for (const [name, row] of rows) {
      if (names.includes(name)) continue;
      row.remove();
      delete colorImageFiles[name];
      for (const view of ["front", "back"]) {
        const key = JSON.stringify([name, view]);
        if (colorPreviewUrls.has(key)) URL.revokeObjectURL(colorPreviewUrls.get(key));
        colorPreviewUrls.delete(key);
      }
    }
    for (const name of names) {
      let row = rows.get(name);
      if (!row) {
        row = document.createElement("div");
        row.className = "color-variant-row";
        row.dataset.colour = name;
        const old = existing[name];
        const images = typeof old === "string" ? { front: old } : (old || {});
        row.innerHTML = `<strong>${esc(name)}</strong><div class="color-view-fields">${["front", "back"].map(view => {
          const label = view === "front" ? "Front" : "Back";
          const url = images[view];
          return `<div class="color-view-field"><label>${label} photo for ${esc(name)}<input type="file" accept="image/png,image/jpeg,image/webp" data-color-image="${esc(name)}" data-view="${view}"></label><small class="muted color-file-label">${url ? "Current photo" : "No photo selected"}</small><img class="color-variant-preview" alt="${esc(name)} ${view} photo" ${url ? `src="${esc(url)}"` : "hidden"}></div>`;
        }).join("")}</div>`;
      }
      container.appendChild(row);
    }
    if (!names.length) {
      const hint = document.createElement("small");
      hint.className = "muted color-hint";
      hint.textContent = "Enter colour names above, separated by commas, to show front and back uploads.";
      container.replaceChildren(hint);
    } else {
      container.querySelectorAll(".color-hint").forEach(el => el.remove());
    }
  }
  $("productColors").addEventListener("input", () => renderColorVariantRows());
  renderColorVariantRows();
  $("colorVariantRows").addEventListener("change", e => {
    const input = e.target.closest("[data-color-image]");
    if (!input || !input.files?.[0]) return;
    if (!validateImage(input.files[0])) { input.value = ""; return; }
    const name = input.dataset.colorImage;
    const view = input.dataset.view;
    (colorImageFiles[name] ||= {})[view] = input.files[0];
    const key = JSON.stringify([name, view]);
    if (colorPreviewUrls.has(key)) URL.revokeObjectURL(colorPreviewUrls.get(key));
    const url = URL.createObjectURL(input.files[0]);
    colorPreviewUrls.set(key, url);
    const field = input.closest(".color-view-field");
    const preview = field.querySelector(".color-variant-preview");
    preview.src = url;
    preview.hidden = false;
    field.querySelector(".color-file-label").textContent = input.files[0].name;
  });
  $("productImage").addEventListener("change", e => {
    const f = e.target.files[0]; if (!f || !validateImage(f)) return;
    currentImage = f; $("imagePreview").innerHTML = `<img src="${URL.createObjectURL(f)}" alt="Selected front view">`;
  });
  $("productBackImage").addEventListener("change", e => {
    const f = e.target.files[0]; if (!f || !validateImage(f)) return;
    currentBackImage = f; $("backImagePreview").innerHTML = `<img src="${URL.createObjectURL(f)}" alt="Selected back view">`;
  });
  async function uploadProductImage(file) {
    if (!file) return null;
    const cloudName = String(cfg.CLOUDINARY_CLOUD_NAME || "").trim();
    const uploadPreset = String(cfg.CLOUDINARY_UPLOAD_PRESET || "").trim();
    if (!cloudName || cloudName.includes("YOUR_") || !uploadPreset || uploadPreset.includes("YOUR_")) {
      throw new Error("Cloudinary is not configured. Add your Cloud Name and unsigned Upload Preset in config.js.");
    }
    const endpoint = `https://api.cloudinary.com/v1_1/${encodeURIComponent(cloudName)}/image/upload`;
    const body = new FormData();
    body.append("file", file);
    body.append("upload_preset", uploadPreset);
    body.append("folder", "amigo/products");
    const response = await fetch(endpoint, { method: "POST", body });
    const result = await response.json().catch(() => ({}));
    if (!response.ok || !result.secure_url) {
      throw new Error(result.error?.message || `Cloudinary upload failed (${response.status}). Check the cloud name and unsigned upload preset.`);
    }
    return result.secure_url;
  }
  function validateImage(file) {
    if (!file) return true;
    if (!["image/jpeg", "image/png", "image/webp"].includes(file.type)) { msg("productMessage", "Use JPG, PNG or WebP images.", true); return false; }
    if (file.size > 5 * 1024 * 1024) { msg("productMessage", "Each image must be 5 MB or smaller.", true); return false; }
    return true;
  }
  $("productForm").addEventListener("submit", async e => {
    e.preventDefault();
    const id = $("productId").value; let imageUrl = null, backImageUrl = null; msg("productMessage", "Uploading images to Cloudinary and saving product to Supabase…");
    try {
      if (!db) throw new Error("Supabase is not connected. Connect Supabase before publishing products.");
      if (currentImage) imageUrl = await uploadProductImage(currentImage);
      if (currentBackImage) backImageUrl = await uploadProductImage(currentBackImage);
      const discount = Math.max(0, Math.min(100, Number($("productDiscount").value) || 0));
      const colorImages = { ...(products.find(p => String(p.id) === String(id))?.color_images || {}) };
      for (const [colour, files] of Object.entries(colorImageFiles)) {
        const previous = colorImages[colour];
        const images = typeof previous === "string" ? { front: previous } : { ...(previous || {}) };
        for (const [view, file] of Object.entries(files)) {
          images[view] = await uploadProductImage(file);
        }
        colorImages[colour] = images;
      }
      const payload = { name: $("productName").value.trim(), price: Number($("productPrice").value), category: $("productCategory").value.trim(), sizes: $("productSizes").value.trim(), description: $("productDescription").value.trim(), discount_percent: discount, colors: getProductColorNames(), color_images: colorImages, ...(imageUrl ? { image_url: imageUrl } : {}), ...(backImageUrl ? { back_image_url: backImageUrl } : {}) };
      if (db) {
        const result = id ? await db.from("products").update(payload).eq("id", id) : await db.from("products").insert(payload);
        if (result.error) throw result.error;
      } else {
        let list = getLocalProducts();
        if (id) { list = list.map(p => p.id === id ? { ...p, ...payload, image_url: payload.image_url || p.image_url } : p); }
        else { list.unshift({ id: "local-" + Date.now(), is_active: true, image_url: payload.image_url || "assets/product-tee.svg", ...payload }); }
        saveLocalProducts(list);
      }
      msg("productMessage", "Saved! Product details are in Supabase and uploaded images are in Cloudinary."); resetForm(); await loadProducts();
    } catch (err) { msg("productMessage", err.message || "Something went wrong.", true); }
  });
  $("inventoryList").addEventListener("click", async e => {
    const edit = e.target.closest("[data-edit]"), del = e.target.closest("[data-delete]");
    if (edit) {
      const p = products.find(x => x.id === edit.dataset.edit); if (!p) return;
      $("productId").value = p.id; $("productName").value = p.name; $("productPrice").value = p.price;
      $("productCategory").value = p.category; $("productSizes").value = p.sizes || ""; $("productDescription").value = p.description || ""; $("productDiscount").value = Number(p.discount_percent) || 0;
      $("productColors").value = Array.isArray(p.colors) ? p.colors.map(c => typeof c === "string" ? c : c.name).join(", ") : "";
      clearColorVariants(); renderColorVariantRows(p.color_images || {});
      currentImage = null; currentBackImage = null;
      $("imagePreview").innerHTML = p.image_url ? `<img src="${esc(p.image_url)}" alt="Current front view">` : "<span>Front image preview</span>";
      $("backImagePreview").innerHTML = p.back_image_url ? `<img src="${esc(p.back_image_url)}" alt="Current back view">` : "<span>Back image preview</span>";
      $("formTitle").textContent = "Edit product / design"; $("saveProductBtn").textContent = "Update product"; $("cancelEditBtn").classList.remove("hidden");
      window.scrollTo({ top: 0, behavior: "smooth" });
    }
    if (del && confirm("Delete this product from the store?")) {
      if (db) {
        // Physically remove the product row from Supabase to reclaim database space.
        const { error } = await db.from("products").delete().eq("id", del.dataset.delete);
        if (error) notify("Delete failed: " + error.message);
        else { products = products.filter(p => String(p.id) !== String(del.dataset.delete)); renderList(); notify("Product deleted from Supabase."); }
      } else {
        const deletedId = String(del.dataset.delete);
        const hidden = (() => { try { return JSON.parse(localStorage.getItem("amigo_deleted_product_ids") || "[]"); } catch { return []; } })();
        if (!hidden.includes(deletedId)) hidden.push(deletedId);
        localStorage.setItem("amigo_deleted_product_ids", JSON.stringify(hidden));
        saveLocalProducts(getLocalProducts().filter(p => String(p.id) !== deletedId));
        products = products.filter(p => String(p.id) !== deletedId);
        renderList();
        notify("Product deleted in this browser.");
      }
    }
  });
  $("cancelEditBtn").addEventListener("click", resetForm);
  if (!configured) { msg("loginMessage", "Local Mode: Supabase not connected. You can still login with any email/password to test and add products locally. For live products, add them in config.js", false); }
  else { db.auth.getSession().then(({ data }) => { if (data.session) showDashboard(data.session.user); }); db.auth.onAuthStateChange((_event, session) => { if (session) showDashboard(session.user); }); }
})();



