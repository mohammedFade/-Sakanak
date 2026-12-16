import "../css/main.css";
import { supabase, isConfigured } from "./supabase.js";
import { CITIES, PROPERTY_TYPES } from "./config.js";
import { escapeHtml, money, formatDate, toast, whatsappUrl, dateToInput, normalizeSudanPhone } from "./utils.js";
import { DEMO_ACCOUNTS, DEMO_PROPERTIES } from "./demo.js";

const app = document.querySelector("#app");
let session = null;
let profile = null;
let districts = [];
let homeRevealObserver = null;
let homeHeaderObserver = null;
const state = { search: {}, propertyPage: 1 };

function getDemoProperties() {
  let custom = [];
  try {
    custom = JSON.parse(localStorage.getItem("sakanak_demo_properties") || "[]");
  } catch {
    localStorage.removeItem("sakanak_demo_properties");
  }
  return [...custom, ...DEMO_PROPERTIES];
}

function getDemoBookings() {
  try {
    return JSON.parse(localStorage.getItem("sakanak_demo_bookings") || "[]");
  } catch {
    localStorage.removeItem("sakanak_demo_bookings");
    return [];
  }
}

function saveDemoBookings(bookings) {
  localStorage.setItem("sakanak_demo_bookings", JSON.stringify(bookings));
}

async function refreshAuth() {
  if (!isConfigured) {
    const demoUser = localStorage.getItem("sakanak_demo_user");
    if (demoUser) {
      try {
        const account = JSON.parse(demoUser);
        session = { user: { id: account.id, email: account.email } };
        profile = { id: account.id, full_name: account.name, role: account.role };
      } catch {
        localStorage.removeItem("sakanak_demo_user");
        session = null;
        profile = null;
      }
    } else {
      session = null;
      profile = null;
    }
    return;
  }
  const { data } = await supabase.auth.getSession();
  session = data.session;
  if (session) {
    const { data: profileData } = await supabase
      .from("profiles").select("*").eq("id", session.user.id).maybeSingle();
    profile = profileData;
  } else {
    profile = null;
  }
}

function shell(content, active = "") {
  const isOwner = profile?.role === "owner";
  const isAdmin = profile?.role === "admin";
  app.innerHTML = `
    <header class="header">
      <div class="container header-inner">
        <a class="brand" href="#/" aria-label="الصفحة الرئيسية">
          <span class="brand-mark">س</span>
          <span class="brand-text">SAKANAK | سكنك<small>سكنك المناسب أقرب مما تتوقع</small></span>
        </a>
        <nav class="nav" aria-label="التنقل الرئيسي">
          <a href="#/search">ابحث عن سكن</a>
          ${session ? `<a href="#/${isAdmin ? "admin" : isOwner ? "owner" : "tenant"}">حسابي</a>` : `<a href="#/auth">تسجيل الدخول</a>`}
          <a class="btn btn-primary nav-primary" href="#/add-property">أضف عقارك</a>
        </nav>
      </div>
    </header>
    ${content}
    <footer class="footer" data-reveal>
      <div class="container">
        <div class="footer-grid">
          <div><div class="brand" style="color:white"><span class="brand-mark">س</span><strong>SAKANAK | سكنك</strong></div><p class="muted" style="color:rgba(255,255,255,.65)">منصة البحث والحجز السكن المفروش في الخرطوم وأم درمان وبحري.</p></div>
          <div class="footer-links"><strong>المنصة</strong><a href="#/search">البحث</a><a href="#/add-property">أضف عقارك</a></div>
          <div class="footer-links"><strong>الدعم</strong><a href="#/privacy">سياسة الخصوصية</a><a href="#/terms">الشروط والأحكام</a></div>
        </div>
        <div class="footer-bottom">© ${new Date().getFullYear()} سكنك — SAKANAK</div>
      </div>
    </footer>`;
}

function stopHomeMotion() {
    homeRevealObserver?.disconnect();
    homeHeaderObserver?.disconnect();
    homeRevealObserver = null;
    homeHeaderObserver = null;
}

function observeHomeReveals() {
    if (!homeRevealObserver) return;
    document.querySelectorAll(".home-page [data-reveal]:not(.is-visible), .home-footer[data-reveal]:not(.is-visible)").forEach((element) => {
      homeRevealObserver.observe(element);
    });
}

function setupHomeMotion() {
    stopHomeMotion();
    const homePage = document.querySelector(".home-page");
    if (!homePage || window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;
    const header = document.querySelector(".header");
    const hero = homePage.querySelector(".hero");
    document.querySelector(".header")?.classList.add("home-header");
    document.querySelector(".footer")?.classList.add("home-footer");
    if (!("IntersectionObserver" in window)) return;

    homePage.classList.add("motion-ready");
    homeRevealObserver = new IntersectionObserver((entries, observer) => {
      entries.forEach((entry) => {
        if (!entry.isIntersecting) return;
        entry.target.classList.add("is-visible");
        observer.unobserve(entry.target);
      });
    }, { threshold: 0.12, rootMargin: "0px 0px -32px 0px" });
    observeHomeReveals();

    if (header && hero) {
      homeHeaderObserver = new IntersectionObserver(([entry]) => {
        header.classList.toggle("is-scrolled", !entry.isIntersecting);
      }, { threshold: 0, rootMargin: "-76px 0px 0px 0px" });
      homeHeaderObserver.observe(hero);
    }
}

function setupBanner() {
  if (isConfigured) return "";
  return `<div class="demo-banner">
    وضع التجربة مفعل: بيانات عرض وحسابات تجريبية متاحة دون إعداد Supabase.
  </div>`;
}

async function loadDistricts() {
  if (!isConfigured) {
    districts = [
      {id:"kh-manshia",city:"الخرطوم",name:"المنشية"}, {id:"kh-riyadh",city:"الخرطوم",name:"الرياض"}, {id:"kh-amarat",city:"الخرطوم",name:"العمارات"},
      {id:"om-abbasiya",city:"أم درمان",name:"العباسية"}, {id:"om-marcha",city:"أم درمان",name:"المرحة"}, {id:"om-hashmab",city:"أم درمان",name:"الهاشماب"},
      {id:"bh-khadamat",city:"بحري",name:"الخدمات"}, {id:"bh-shamal",city:"بحري",name:"شمال البحر"}, {id:"bh-kobar",city:"بحري",name:"كوبر"}
    ];
    return;
  }
  if (!supabase) return;
  const { data } = await supabase.from("districts").select("id,city,name").eq("is_active", true).order("city").order("name");
  districts = data || [];
}

function searchPanel(compact = false) {
  const cityOptions = CITIES.map((city) => `<option value="${city}">${city}</option>`).join("");
  const typeOptions = PROPERTY_TYPES.map((type) => `<option value="${type}">${type}</option>`).join("");
  return `
    <form class="search-panel ${compact ? "compact" : ""}" id="search-form" data-reveal>
      <div class="field"><label for="search-city">المدينة</label><select id="search-city" name="city"><option value="">جميع المدن</option>${cityOptions}</select></div>
      <div class="field"><label for="search-district">الحي</label><select id="search-district" name="district"><option value="">جميع الأحياء</option></select></div>
      <div class="field"><label for="search-type">نوع السكن</label><select id="search-type" name="type"><option value="">جميع الأنواع</option>${typeOptions}</select></div>
      <button class="btn btn-gold" type="submit">ابحث عن سكن</button>
    </form>`;
}

async function home() {
  document.body.classList.add("home-active");
  shell(`${setupBanner()}<main class="home-page">
    <section class="hero">
      <div class="container"><div class="hero-content">
        <h1 data-reveal>لقى سكنك المناسب بسهولة</h1>
        <p data-reveal>اكتشف أفضل أماكن السكن المفروش في الخرطوم وأم درمان وبحري.</p>
        ${searchPanel()}
      </div></div>
    </section>
    <section class="section"><div class="container">
      <div class="section-header" data-reveal><div><h2>أحدث العقارات</h2><p>خيارات متجددة وموافق عليها للإقامة المريحة</p></div><a class="btn btn-outline" href="#/search">عرض الكل</a></div>
      <div id="home-properties" class="property-grid"><div class="loading">جارِ تحميل العقارات...</div></div>
    </div></section>
    <section class="section section-surface"><div class="container">
      <div class="section-header" data-reveal><div><h2>نوع السكن الذي يناسبك</h2><p>اختر النوع المناسب لاحتياجاتك</p></div></div>
      <div class="type-grid">${PROPERTY_TYPES.slice(0,5).map((type, index) => `<a class="type-card" data-reveal href="#/search?type=${encodeURIComponent(type)}"><div class="type-icon">${["⌂","▦","□","♜","⌂"][index]}</div><strong>${type}</strong></a>`).join("")}</div>
    </div></section>
    <section class="section"><div class="container">
      <div class="section-header" data-reveal><div><h2>كيف تعمل سكنك؟</h2><p>من البحث إلى تأكيد الحجز في خطوات واضحة</p></div></div>
      <div class="steps">
        <div class="step" data-reveal><div class="step-num">1</div><h3>ابحث واختر</h3><p class="muted">حدد المدينة والحي ومواصفات الإقامة.</p></div>
        <div class="step" data-reveal><div class="step-num">2</div><h3>أرسل طلب الحجز</h3><p class="muted">اختر التواريخ والسعر والمدة المناسبة.</p></div>
        <div class="step" data-reveal><div class="step-num">3</div><h3>انتظر موافقة المالك</h3><p class="muted">تابع حالة طلبك وأكد اكتمال الإقامة.</p></div>
      </div>
    </div></section>
    <section class="section"><div class="container"><div class="cta" data-reveal><div><h2>هل لديك عقار مفروش؟</h2><p>انشر عقارك ووصل إلى المستأجرين في محافظات العاصمة الثلاثة.</p></div><a class="btn btn-gold" href="#/add-property">أضف عقارك</a></div></div></section>
  </main>`);
  setupHomeMotion();
  bindSearchCity();
  document.querySelectorAll("#search-form select").forEach((select) => {
    const updateSelection = () => select.classList.toggle("has-value", Boolean(select.value));
    select.addEventListener("change", updateSelection);
    updateSelection();
  });
  document.querySelector("#search-form")?.addEventListener("submit", (event) => {
    event.preventDefault();
    const data = new FormData(event.currentTarget);
    location.hash = `/search?city=${encodeURIComponent(data.get("city") || "")}&district=${encodeURIComponent(data.get("district") || "")}&type=${encodeURIComponent(data.get("type") || "")}`;
  });
  await renderPropertyCards(document.querySelector("#home-properties"), 6);
  observeHomeReveals();
}

function bindSearchCity() {
  const city = document.querySelector("#search-city");
  const district = document.querySelector("#search-district");
  city?.addEventListener("change", () => {
    district.innerHTML = `<option value="">جميع الأحياء</option>` + districts.filter((d) => d.city === city.value).map((d) => `<option value="${d.id}">${d.name}</option>`).join("");
  });
}

async function fetchApprovedProperties(limit = 30) {
  if (!isConfigured) return getDemoProperties().slice(0, limit);
  let query = supabase.from("properties").select("*, district:districts(name,city), images:property_images(storage_path,sort_order,is_primary)")
    .eq("status", "approved").order("created_at", { ascending: false }).limit(limit);
  const { data, error } = await query;
  if (error) throw error;
  return data || [];
}

function card(property) {
  const image = property.images?.sort((a, b) => a.sort_order - b.sort_order)[0]?.storage_path;
  const imageUrl = image?.startsWith("http")
    ? image
    : image && isConfigured
      ? supabase.storage.from("property-images").getPublicUrl(image).data.publicUrl
      : "https://images.unsplash.com/photo-1522708323590-d24dbb6b0267?auto=format&fit=crop&w=900&q=80";
  const price = property.daily_price || property.weekly_price || property.monthly_price;
  const unit = property.daily_price ? "يومياً" : property.weekly_price ? "أسبوعياً" : "شهرياً";
  return `<article class="property-card" data-reveal>
    <a href="#/property/${property.id}" class="property-media">
      <img src="${escapeHtml(imageUrl)}" alt="${escapeHtml(property.title)}" loading="lazy" />
      <span class="badge">${escapeHtml(property.property_type)}</span>
    </a>
    <div class="property-body">
      <h3><a href="#/property/${property.id}">${escapeHtml(property.title)}</a></h3>
      <div class="property-location">📍 ${escapeHtml(property.district?.city || property.city)}، ${escapeHtml(property.district?.name || "")}</div>
      <div class="property-meta"><span>🛏 ${property.bedrooms} غرف</span><span>🚿 ${property.bathrooms} حمامات</span><span>👥 ${property.capacity} أشخاص</span></div>
      <div class="property-price"><strong>${money(price)}</strong><span class="muted">${unit}</span></div>
    </div>
  </article>`;
}

async function renderPropertyCards(container, limit) {
  if (!container) return;
  if (!isConfigured) {
    container.innerHTML = getDemoProperties().slice(0, limit).map(card).join("");
    return;
  }
  try {
    const properties = await fetchApprovedProperties(limit);
    container.innerHTML = properties.length ? properties.map(card).join("") : `<div class="empty">لا توجد عقارات معتمدة حالياً.</div>`;
  } catch (error) {
    container.innerHTML = `<div class="empty">تعذر تحميل العقارات: ${escapeHtml(error.message)}</div>`;
  }
}

async function searchPage(params) {
  const city = params.get("city") || "";
  const district = params.get("district") || "";
  const type = params.get("type") || "";
  shell(`<main class="section"><div class="container">
    <div class="section-header"><div><h2>نتائج البحث</h2><p id="results-count">جارِ البحث...</p></div></div>
    <div class="results-layout">
      <aside class="filters"><form id="filter-form">
        <div class="field"><label>المدينة</label><select name="city"><option value="">الكل</option>${CITIES.map(c=>`<option ${city===c?"selected":""}>${c}</option>`).join("")}</select></div>
        <div class="field"><label>الحي</label><select name="district"><option value="">الكل</option>${districts.filter(d=>!city||d.city===city).map(d=>`<option value="${d.id}" ${district===String(d.id)?"selected":""}>${d.name}</option>`).join("")}</select></div>
        <div class="field"><label>نوع العقار</label><select name="type"><option value="">الكل</option>${PROPERTY_TYPES.map(t=>`<option ${type===t?"selected":""}>${t}</option>`).join("")}</select></div>
        <div class="field"><label>السعر الأدنى</label><input name="min" type="number" min="0"></div>
        <div class="field"><label>السعر الأعلى</label><input name="max" type="number" min="0"></div>
        <div class="field"><label>مدة الإيجار</label><select name="unit"><option value="">الكل</option><option value="daily">يومي</option><option value="weekly">أسبوعي</option><option value="monthly">شهري</option></select></div>
        <div class="field"><label>عدد غرف النوم</label><input name="bedrooms" type="number" min="0"></div>
        <div class="field"><label>عدد الحمامات</label><input name="bathrooms" type="number" min="0"></div>
        <div class="field"><label>عدد الأشخاص</label><input name="guests" type="number" min="1"></div>
        <button class="btn btn-primary btn-block" type="submit">تطبيق الفلاتر</button>
        <button class="btn btn-outline btn-block" type="reset" style="margin-top8px">مسح الفلاتر</button>
      </form></aside>
      <div><div class="results-toolbar"><span id="result-total"></span><div class="field" style="width180px"><label>الترتيب</label><select id="sort"><option value="created_at">الأحدث</option><option value="daily_price">الأقل سعراً</option></select></div></div><div id="search-results" class="property-grid"><div class="loading">جارِ البحث...</div></div></div>
    </div>
  </div></main>`);

  async function applyFilters() {
    if (!isConfigured) {
      const form = new FormData(document.querySelector("#filter-form"));
      let results = getDemoProperties();
      if (form.get("city")) results = results.filter((p) => p.city === form.get("city"));
      if (form.get("district")) results = results.filter((p) => p.district.name === districts.find((d) => String(d.id) === form.get("district"))?.name);
      if (form.get("type")) results = results.filter((p) => p.property_type === form.get("type"));
      if (form.get("bedrooms")) results = results.filter((p) => p.bedrooms >= Number(form.get("bedrooms")));
      if (form.get("bathrooms")) results = results.filter((p) => p.bathrooms >= Number(form.get("bathrooms")));
      if (form.get("guests")) results = results.filter((p) => p.capacity >= Number(form.get("guests")));
      if (form.get("min")) results = results.filter((p) => [p.daily_price, p.weekly_price, p.monthly_price].some((price) => price >= Number(form.get("min"))));
      if (form.get("max")) results = results.filter((p) => [p.daily_price, p.weekly_price, p.monthly_price].some((price) => price <= Number(form.get("max"))));
      const sort = document.querySelector("#sort").value;
      if (sort === "daily_price") results.sort((a, b) => a.daily_price - b.daily_price);
      document.querySelector("#search-results").innerHTML = results.length ? results.map(card).join("") : `<div class="empty">لم نجد عقارات مطابقة.</div>`;
      document.querySelector("#results-count").textContent = `${results.length} نتيجة`;
      document.querySelector("#result-total").textContent = `${results.length} عقار`;
      return;
    }
    const form = new FormData(document.querySelector("#filter-form"));
    let query = supabase.from("properties").select("*, district:districts(name,city), images:property_images(storage_path,sort_order,is_primary)", { count:"exact" }).eq("status","approved");
    if (form.get("city")) query = query.eq("city", form.get("city"));
    if (form.get("district")) query = query.eq("district_id", form.get("district"));
    if (form.get("type")) query = query.eq("property_type", form.get("type"));
    if (form.get("bedrooms")) query = query.gte("bedrooms", Number(form.get("bedrooms")));
    if (form.get("bathrooms")) query = query.gte("bathrooms", Number(form.get("bathrooms")));
    if (form.get("guests")) query = query.gte("capacity", Number(form.get("guests")));
    if (form.get("min")) query = query.or(`daily_price.gte.${form.get("min")},weekly_price.gte.${form.get("min")},monthly_price.gte.${form.get("min")}`);
    if (form.get("max")) query = query.or(`daily_price.lte.${form.get("max")},weekly_price.lte.${form.get("max")},monthly_price.lte.${form.get("max")}`);
    const sort = document.querySelector("#sort").value;
    query = query.order(sort === "daily_price" ? "daily_price" : "created_at", { ascending: sort === "daily_price" });
    const { data, error } = await query;
    if (error) toast(error.message);
    const results = data || [];
    document.querySelector("#results-count").textContent = `${results.length} نتيجة`;
    document.querySelector("#result-total").textContent = `${results.length} عقار`;
    document.querySelector("#search-results").innerHTML = results.length ? results.map(card).join("") : `<div class="empty">لم نجد عقارات مطابقة. جرّب توسيع نطاق الفلاتر.</div>`;
  }
  document.querySelector("#filter-form").addEventListener("submit", (e)=>{e.preventDefault();applyFilters();});
  document.querySelector("#filter-form").addEventListener("reset", ()=>setTimeout(applyFilters));
  document.querySelector("#sort").addEventListener("change", applyFilters);
  applyFilters();
}

async function propertyPage(id) {
  let property = null;
  let error = null;
  if (!isConfigured) {
    property = getDemoProperties().find((item) => item.id === id) || null;
  } else {
    const response = await supabase
      .from("properties").select("*, district:districts(name,city), images:property_images(*)").eq("id", id).eq("status","approved").maybeSingle();
    property = response.data;
    error = response.error;
  }
  if (error || !property) {
    shell(`<main class="section"><div class="container"><div class="empty">العقار غير موجود أو لم تتم الموافقة عليه بعد.</div></div></main>`);
    return;
  }
  const images = (property.images || []).sort((a,b)=>a.sort_order-b.sort_order);
  const imageUrl = (image) => {
    if (!image) return "https://images.unsplash.com/photo-1522708323590-d24dbb6b0267?auto=format&fit=crop&w=800&q=72";
    if (image.storage_path?.startsWith("http")) return image.storage_path;
    return isConfigured
      ? supabase.storage.from("property-images").getPublicUrl(image.storage_path).data.publicUrl
      : "https://images.unsplash.com/photo-1522708323590-d24dbb6b0267?auto=format&fit=crop&w=800&q=72";
  };
  const amenities = Object.entries(property.amenities || {}).filter(([,v])=>v).map(([k])=>k);
  shell(`<main class="section"><div class="container">
    <div class="gallery">
      <img src="${escapeHtml(imageUrl(images[0]))}" alt="${escapeHtml(property.title)}" />
      <div class="gallery-side">${images.slice(1,3).map(i=>`<img src="${escapeHtml(imageUrl(i))}" alt="${escapeHtml(property.title)}" />`).join("")}</div>
    </div>
    <div class="detail-layout" style="margin-top24px">
      <article>
        <span class="badge">${escapeHtml(property.property_type)}</span>
        <h1 style="color:var(--text-strong);margin:12px 0 6px">${escapeHtml(property.title)}</h1>
        <div class="property-location">📍 ${escapeHtml(property.district?.city)}, ${escapeHtml(property.district?.name)}</div>
        <div class="property-meta"><span>🛏 ${property.bedrooms} غرف نوم</span><span>🚿 ${property.bathrooms} حمامات</span><span>👥 يتسع لـ ${property.capacity} أشخاص</span></div>
        <h3>الوصف</h3><p class="muted">${escapeHtml(property.description)}</p>
        <h3>المرافق والخدمات</h3><div class="amenities">${amenities.length ? amenities.map(a=>`<span class="amenity">${escapeHtml(a)}</span>`).join("") : "<span class='muted'>لا توجد خدمات إضافية مسجلة</span>"}</div>
      </article>
      <aside class="detail-card">
        <h3>أسعار الإقامة</h3>
        ${property.daily_price ? `<div style="display:flex;justify-content:space-between;margin10px 0"><span>يومي</span><strong>${money(property.daily_price)}</strong></div>` : ""}
        ${property.weekly_price ? `<div style="display:flex;justify-content:space-between;margin10px 0"><span>أسبوعي</span><strong>${money(property.weekly_price)}</strong></div>` : ""}
        ${property.monthly_price ? `<div style="display:flex;justify-content:space-between;margin10px 0"><span>شهري</span><strong>${money(property.monthly_price)}</strong></div>` : ""}
        <button class="btn btn-primary btn-block" id="book-property">اطلب حجزاً</button>
        ${property.phone && normalizeSudanPhone(property.phone) ? `<a class="btn btn-outline btn-block" style="margin-top8px" href="tel:${normalizeSudanPhone(property.phone)}">اتصل بالمالك</a>` : ""}
        ${property.whatsapp ? `<a class="btn btn-outline btn-block" style="margin-top8px" target="_blank" rel="noopener" href="${whatsappUrl(property.whatsapp, property)}">تواصل عبر واتساب</a>` : ""}
        <button class="btn btn-danger btn-block" style="margin-top8px" id="report-property">أبلغ عن إعلان مشبوه</button>
      </aside>
    </div>
  </div></main>`);
  document.querySelector("#book-property").addEventListener("click", ()=>openBooking(property));
  document.querySelector("#report-property").addEventListener("click", ()=>openReport(property.id));
}

function openBooking(property) {
  if (!session) { location.hash = "/auth"; toast("سجل الدخول لإرسال طلب حجز"); return; }
  const modal = document.createElement("div");
  modal.style.cssText = "position:fixed;inset:0;background:rgba(23,40,62,.55);z-index100;display:grid;place-items:center;padding20px";
  modal.innerHTML = `<form class="form-card" id="booking-form" style="width:min(680px,100%)">
    <h2 style="margin-top0;color:var(--text-strong)">تأكيد طلب الحجز</h2>
    <div class="form-grid">
      <div class="field"><label>تاريخ البداية</label><input name="start" type="date" required min="${dateToInput(new Date())}"></div>
      <div class="field"><label>المدة</label><select name="unit" required>
        ${property.daily_price ? '<option value="daily">يومي</option>' : ""}
        ${property.weekly_price ? '<option value="weekly">أسبوعي</option>' : ""}
        ${property.monthly_price ? '<option value="monthly">شهري</option>' : ""}
      </select></div>
      <div class="field"><label>عدد الوحدات الزمنية</label><input name="count" type="number" min="1" value="1" required></div>
      <div class="field"><label>عدد الأشخاص</label><input name="guests" type="number" min="1" max="${property.capacity}" value="1" required></div>
      <div class="full" id="booking-summary"></div>
      <button class="btn btn-outline" type="button" id="close-modal">إلغاء</button>
      <button class="btn btn-primary" type="submit">تأكيد إرسال الطلب</button>
    </div>
  </form>`;
  document.body.append(modal);
  const form = modal.querySelector("#booking-form");
  const summary = modal.querySelector("#booking-summary");
  function updateSummary() {
    const unit = new FormData(form).get("unit");
    const count = Number(new FormData(form).get("count") || 1);
    const price = unit==="daily"?property.daily_price:unit==="weekly"?property.weekly_price:property.monthly_price;
    const startValue = form.elements.start.value || dateToInput(new Date());
    let end = new Date(`${startValue}T12:00:00`);
    if (unit==="daily") end.setDate(end.getDate()+count);
    if (unit==="weekly") end.setDate(end.getDate()+count*7);
    if (unit==="monthly") end.setMonth(end.getMonth()+count);
    const total = Number(price||0)*count;
    summary.innerHTML = `<div class="dash-card"><strong>ملخص الحجز</strong>
      <div style="margin-top10px;display:flex;justify-content:space-between"><span>الوصول</span><strong>${formatDate(startValue)}</strong></div>
      <div style="margin-top8px;display:flex;justify-content:space-between"><span>المغادرة</span><strong>${formatDate(end.toISOString().slice(0,10))}</strong></div>
      <div style="margin-top8px;display:flex;justify-content:space-between"><span>الإجمالي</span><strong>${money(total)}</strong></div></div>`;
  }
  form.addEventListener("input", updateSummary);
  updateSummary();
  modal.querySelector("#close-modal").addEventListener("click",()=>modal.remove());
  modal.addEventListener("click",(e)=>{if(e.target===modal)modal.remove();});
  form.onsubmit = async (e) => {
    e.preventDefault();
    const data = new FormData(form);
    const submitButton = form.querySelector('[type="submit"]');
    if (submitButton.disabled) return;
    submitButton.disabled = true;
    submitButton.textContent = "جارِ إرسال الطلب...";
    try {
      const start = data.get("start");
      const count = Number(data.get("count"));
      const guests = Number(data.get("guests"));
      if (!start || count < 1 || !Number.isInteger(count) || guests < 1 || guests > property.capacity) {
        toast("تحقق من تاريخ الحجز وعدد الأشخاص وعدد الوحدات");
        return;
      }
      if (start < dateToInput(new Date())) {
        toast("لا يمكن الحجز في تاريخ سابق");
        return;
      }
    if (!isConfigured) {
      const unit = data.get("unit");
      const startDate = new Date(`${start}T12:00:00`);
      const endDate = new Date(startDate);
      if (unit === "daily") endDate.setDate(endDate.getDate() + count);
      if (unit === "weekly") endDate.setDate(endDate.getDate() + count * 7);
      if (unit === "monthly") endDate.setMonth(endDate.getMonth() + count);
      const end = endDate.toISOString().slice(0,10);
      const bookings = getDemoBookings();
      const overlap = bookings.some((booking) =>
        booking.property_id === property.id &&
        ["accepted","pending"].includes(booking.status) &&
        booking.start_date < end &&
        booking.end_date > start
      );
      if (overlap) return toast("الفترة غير متاحة لهذا العقار");
      const price = unit==="daily"?property.daily_price:unit==="weekly"?property.weekly_price:property.monthly_price;
      const booking = {
        id:`demo-booking-${Date.now()}`,
        property_id:property.id,
        property_title:property.title,
        tenant_id:session.user.id,
        tenant_name:profile?.full_name || "مستأجر تجريبي",
        owner_id:"demo-owner-1",
        start_date:start,
        end_date:end,
        rent_unit:unit,
        unit_count:count,
        guests,
        unit_price:price,
        total:Number(price)*count,
        status:"pending",
        created_at:new Date().toISOString()
      };
      saveDemoBookings([booking,...bookings]);
      modal.remove();
      toast("تم إرسال طلب الحجز بنجاح");
      location.hash="/tenant";
      return;
    }
    const { data: bookingId, error } = await supabase.rpc("create_booking",{
      p_property_id:property.id,p_start_date:data.get("start"),p_rent_unit:data.get("unit"),
      p_unit_count:Number(data.get("count")),p_guests:Number(data.get("guests"))
    });
    if (error) return toast(error.message);
    modal.remove();
    toast("تم إرسال طلب الحجز بنجاح");
    } finally {
      submitButton.disabled = false;
      submitButton.textContent = "تأكيد إرسال الطلب";
    }
  };
}

async function openReport(propertyId) {
  if (!session) { location.hash="/auth"; toast("سجل الدخول لإرسال البلاغ"); return; }
  const reason = window.prompt("اذكر سبب البلاغ:");
  if (!reason) return;
  if (!isConfigured) {
    toast("تم استلام البلاغ التجريبي");
    return;
  }
  const { error } = await supabase.from("reports").insert({property_id:propertyId,reporter_id:session.user.id,reason});
  if (error) toast(error.message); else toast("تم إرسال البلاغ للإدارة");
}

function authPage() {
  shell(`<main><div class="auth-card">
    <h1 id="auth-title">تسجيل الدخول</h1>
    ${isConfigured ? "" : `
      <div class="demo-login-box">
        <strong>دخول تجريبي سريع</strong>
        <p class="muted">لا تحتاج إدخال بيانات في وضع العرض التجريبي.</p>
        <div class="demo-login-actions">
          <button class="btn btn-primary" type="button" data-demo-role="tenant">الدخول كمستأجر</button>
          <button class="btn btn-outline" type="button" data-demo-role="owner">الدخول كمالك</button>
          <button class="btn btn-gold" type="button" data-demo-role="admin">الدخول كإدارة</button>
        </div>
      </div>`}
    <form id="auth-form">
      <div class="field" id="name-field" style="display:none"><label>الاسم الكامل</label><input name="name" autocomplete="name"></div>
      <div class="field" id="phone-field" style="display:none"><label>رقم الهاتف</label><input name="phone" autocomplete="tel"></div>
      <div class="field"><label>البريد الإلكتروني</label><input name="email" type="email" autocomplete="email" required></div>
      <div class="field" style="margin-top12px"><label>كلمة المرور</label><input name="password" type="password" minlength="6" autocomplete="current-password" required></div>
      <button class="btn btn-primary btn-block" type="submit" style="margin-top16px">متابعة</button>
    </form>
    <button class="btn btn-outline btn-block" type="button" id="auth-toggle" style="margin-top10px">إنشاء حساب جديد</button>
    <button class="btn btn-outline btn-block" type="button" id="reset-password" style="margin-top10px">نسيت كلمة المرور؟</button>
  </div></main>`);
  let signup = false;
  const toggle = document.querySelector("#auth-toggle");
  toggle.addEventListener("click",()=>{
    signup=!signup;
    document.querySelector("#auth-title").textContent=signup?"إنشاء حساب":"تسجيل الدخول";
    document.querySelector("#name-field").style.display=signup?"flex":"none";
    document.querySelector("#phone-field").style.display=signup?"flex":"none";
    toggle.textContent=signup?"لدي حساب بالفعل":"إنشاء حساب جديد";
  });
  document.querySelector("#reset-password").addEventListener("click",async()=>{
    const email=document.querySelector('[name="email"]').value;
    if(!email)return toast("أدخل البريد الإلكتروني أولاً");
    if(!isConfigured)return toast("استعادة كلمة المرور متاحة بعد إعداد Supabase");
    const {error}=await supabase.auth.resetPasswordForEmail(email,{redirectTo:`${location.origin}/#/auth`});
    if(error)toast(error.message);else toast("تم إرسال رابط استعادة كلمة المرور");
  });
  document.querySelectorAll("[data-demo-role]").forEach((button)=>{
    button.addEventListener("click",async()=>{
      const role=button.dataset.demoRole;
      const account=DEMO_ACCOUNTS.find((item)=>item.role===role);
      if(!account)return;
      localStorage.setItem("sakanak_demo_user",JSON.stringify(account));
      await refreshAuth();
      toast(`تم تسجيل الدخول بحساب ${account.name}`);
      location.hash=role==="admin"?"/admin":role==="owner"?"/owner":"/tenant";
    });
  });
  document.querySelector("#auth-form").addEventListener("submit",async(e)=>{
    e.preventDefault();
    const data=new FormData(e.currentTarget);
    if(!isConfigured){
      if(signup){
        toast("إنشاء الحساب متاح بعد إعداد Supabase");
        return;
      }
      const account=DEMO_ACCOUNTS.find((item)=>item.email===String(data.get("email")).trim().toLowerCase()&&item.password===data.get("password"));
      if(!account){toast("بيانات التجربة غير صحيحة");return;}
      localStorage.setItem("sakanak_demo_user",JSON.stringify(account));
      await refreshAuth();
      toast(`تم تسجيل الدخول بحساب ${account.name}`);
      location.hash="/";
      return;
    }
    if(signup){
      const {data:authData,error}=await supabase.auth.signUp({email:data.get("email"),password:data.get("password")});
      if(error)return toast(error.message);
      if(authData.user){
        await supabase.from("profiles").upsert({id:authData.user.id,full_name:data.get("name"),phone:data.get("phone"),role:"tenant"});
      }
      toast("تم إنشاء الحساب");
    }else{
      const {error}=await supabase.auth.signInWithPassword({email:data.get("email"),password:data.get("password")});
      if(error)return toast(error.message);
    }
    await refreshAuth();
    location.hash="/";
  });
}

function dashboardShell(title, links, content) {
  shell(`<main class="section"><div class="container dashboard-layout">
    <aside class="sidebar">${links}</aside>
    <section><div class="section-header"><div><h2>${title}</h2></div><button class="btn btn-outline" id="logout">تسجيل الخروج</button></div>${content}</section>
  </div></main>`);
  document.querySelector("#logout")?.addEventListener("click",async()=>{
    if(isConfigured) await supabase.auth.signOut();
    else localStorage.removeItem("sakanak_demo_user");
    await refreshAuth();location.hash="/";
  });
}

async function ownerPage(params) {
  if (!session) { location.hash="/auth"; return; }
  if(!isConfigured){
    const sub=params.get("view")||"overview";
    const links=`<a href="#/owner">نظرة عامة</a><a href="#/owner?view=properties">عقاراتي التجريبية</a><a href="#/owner?view=bookings">طلبات الحجز التجريبية</a><a href="#/owner?view=notifications">الإشعارات</a>`;
    if(sub==="properties"){
      const rows=getDemoProperties().filter((p)=>p.owner_id===session.user.id).map(p=>`<tr><td>${escapeHtml(p.title)}</td><td>معتمد تجريبياً</td><td>${escapeHtml(p.city)}</td><td><a class="btn btn-outline" href="#/property/${p.id}">عرض</a></td></tr>`).join("");
      dashboardShell("عقاراتي التجريبية",links,`<div class="table-wrap"><table><thead><tr><th>العقار</th><th>الحالة</th><th>المدينة</th><th></th></tr></thead><tbody>${rows}</tbody></table></div>`);return;
    }
    if(sub==="bookings"){
      const bookings=getDemoBookings();
      const rows=bookings.map(b=>`<tr><td>${b.id.slice(-8)}</td><td>${escapeHtml(b.property_title)}</td><td>${escapeHtml(b.status)}</td><td>${formatDate(b.start_date)} - ${formatDate(b.end_date)}</td><td>${money(b.total)}</td><td>
        <button class="btn btn-success demo-accept" data-id="${b.id}" ${b.status==="pending"?"":"disabled"}>قبول</button>
        <button class="btn btn-danger demo-reject" data-id="${b.id}" ${b.status==="pending"?"":"disabled"}>رفض</button></td></tr>`).join("");
      dashboardShell("طلبات الحجز التجريبية",links,`<div class="table-wrap"><table><thead><tr><th>رقم الحجز</th><th>العقار</th><th>الحالة</th><th>الفترة</th><th>الإجمالي</th><th>الإجراء</th></tr></thead><tbody>${rows||'<tr><td colspan="6">لا توجد طلبات حجز تجريبية</td></tr>'}</tbody></table></div>`);
      document.querySelectorAll(".demo-accept").forEach(button=>button.addEventListener("click",()=>{
        const bookings=getDemoBookings();
        const booking=bookings.find(b=>b.id===button.dataset.id);
        if(!booking)return;
        const conflict=bookings.some(b=>b.id!==booking.id&&b.property_id===booking.property_id&&b.status==="accepted"&&b.start_date<booking.end_date&&b.end_date>booking.start_date);
        if(conflict)return toast("الفترة محجوزة بالفعل");
        booking.status="accepted";
        bookings.filter(b=>b.id!==booking.id&&b.property_id===booking.property_id&&b.status==="pending"&&b.start_date<booking.end_date&&b.end_date>booking.start_date).forEach(b=>b.status="rejected");
        saveDemoBookings(bookings);
        toast("تم قبول الحجز");
        ownerPage(params);
      }));
      document.querySelectorAll(".demo-reject").forEach(button=>button.addEventListener("click",()=>{
        const bookings=getDemoBookings();
        const booking=bookings.find(b=>b.id===button.dataset.id);
        if(booking){booking.status="rejected";saveDemoBookings(bookings);toast("تم رفض الحجز");ownerPage(params);}
      }));
      return;
    }
    if(sub==="notifications"){
      dashboardShell("الإشعارات",links,`<div class="dash-card"><strong>مرحباً بك في وضع التجربة</strong><p class="muted">الإشعارات الفعلية تبدأ بعد ربط Supabase.</p></div>`);return;
    }
    const bookings=getDemoBookings();
    dashboardShell("لوحة المالك التجريبية",links,`<div class="stats-grid"><div class="stat"><span class="muted">عقاراتي التجريبية</span><strong>15</strong></div><div class="stat"><span class="muted">الحجوزات التجريبية</span><strong>${bookings.length}</strong></div></div>`);return;
  }
  const sub=params.get("view")||"overview";
  const links=`<a href="#/owner">نظرة عامة</a><a href="#/owner?view=properties">عقاراتي</a><a href="#/add-property">إضافة عقار</a><a href="#/owner?view=bookings">طلبات الحجز</a><a href="#/owner?view=notifications">الإشعارات</a>`;
  if(sub==="properties"){
    const {data}=await supabase.from("properties").select("*,district:districts(name,city)").eq("owner_id",session.user.id).order("created_at",{ascending:false});
    const rows=(data||[]).map(p=>`<tr><td>${escapeHtml(p.title)}</td><td>${escapeHtml(p.status)}</td><td>${escapeHtml(p.city)}</td><td><a class="btn btn-outline" href="#/property/${p.id}">عرض</a></td></tr>`).join("");
    dashboardShell("عقاراتي",links,`<div class="table-wrap"><table><thead><tr><th>العقار</th><th>الحالة</th><th>المدينة</th><th></th></tr></thead><tbody>${rows||'<tr><td colspan="4">لا توجد عقارات</td></tr>'}</tbody></table></div>`);return;
  }
  if(sub==="bookings"){
    const {data}=await supabase.from("bookings").select("*,property:properties(title)").eq("owner_id",session.user.id).order("created_at",{ascending:false});
    const rows=(data||[]).map(b=>`<tr><td>${b.id.slice(0,8)}</td><td>${escapeHtml(b.property?.title||"")}</td><td>${escapeHtml(b.status)}</td><td>${formatDate(b.start_date)} - ${formatDate(b.end_date)}</td><td><button class="btn btn-success accept-booking" data-id="${b.id}" ${b.status!=="pending"?"disabled":""}>قبول</button> <button class="btn btn-danger reject-booking" data-id="${b.id}" ${b.status!=="pending"?"disabled":""}>رفض</button></td></tr>`).join("");
    dashboardShell("طلبات الحجز",links,`<div class="table-wrap"><table><thead><tr><th>رقم الحجز</th><th>العقار</th><th>الحالة</th><th>الفترة</th><th></th></tr></thead><tbody>${rows||'<tr><td colspan="5">لا توجد طلبات</td></tr>'}</tbody></table></div>`);
    document.querySelectorAll(".accept-booking").forEach(btn=>btn.addEventListener("click",async()=>{
      const {error}=await supabase.rpc("accept_booking",{p_booking_id:btn.dataset.id});
      if(error)toast(error.message);else{toast("تم قبول الحجز");ownerPage(params);}
    }));
    document.querySelectorAll(".reject-booking").forEach(btn=>btn.addEventListener("click",async()=>{
      const reason=window.prompt("سبب رفض الطلب:");
      const {error}=await supabase.rpc("reject_booking",{p_booking_id:btn.dataset.id,p_reason:reason||null});
      if(error)toast(error.message);else{toast("تم رفض الحجز");ownerPage(params);}
    }));return;
  }
  if(sub==="notifications"){
    const {data}=await supabase.from("notifications").select("*").eq("user_id",session.user.id).order("created_at",{ascending:false}).limit(30);
    const items=(data||[]).map(n=>`<div class="dash-card" style="margin-bottom10px"><strong>${escapeHtml(n.title)}</strong><p class="muted">${escapeHtml(n.body||"")}</p></div>`).join("")||'<div class="empty">لا توجد إشعارات</div>';
    dashboardShell("الإشعارات",links,items);return;
  }
  const {count:propertyCount}=await supabase.from("properties").select("*",{count:"exact",head:true}).eq("owner_id",session.user.id);
  const {count:bookingCount}=await supabase.from("bookings").select("*",{count:"exact",head:true}).eq("owner_id",session.user.id);
  dashboardShell("لوحة المالك",links,`<div class="stats-grid"><div class="stat"><span class="muted">عقاراتي</span><strong>${propertyCount||0}</strong></div><div class="stat"><span class="muted">الحجوزات</span><strong>${bookingCount||0}</strong></div></div>`);
}

async function tenantPage(params) {
  if (!session) { location.hash="/auth"; return; }
  if(!isConfigured){
    const links=`<a href="#/tenant">حجوزاتي التجريبية</a><a href="#/tenant?view=notifications">الإشعارات</a>`;
    if(params.get("view")==="notifications"){
      dashboardShell("الإشعارات",links,`<div class="dash-card"><strong>مرحباً بك في وضع التجربة</strong><p class="muted">الإشعارات الفعلية تبدأ بعد ربط Supabase.</p></div>`);return;
    }
    let bookings=getDemoBookings().filter((b)=>b.tenant_id===session.user.id);
    if(params.get("view")==="pending") bookings=bookings.filter((b)=>b.status==="pending");
    if(params.get("view")==="accepted") bookings=bookings.filter((b)=>b.status==="accepted");
    const rows=bookings.map(b=>`<tr><td>${b.id.slice(-8)}</td><td>${escapeHtml(b.property_title)}</td><td>${escapeHtml(b.status)}</td><td>${formatDate(b.start_date)} - ${formatDate(b.end_date)}</td><td>${money(b.total)}</td><td>
      <button class="btn btn-danger demo-cancel" data-id="${b.id}" ${b.status==="pending"||b.status==="accepted"?"":"disabled"}>إلغاء</button>
      <button class="btn btn-outline demo-complete" data-id="${b.id}" ${b.status==="accepted"?"":"disabled"}>أكد الإكمال</button></td></tr>`).join("");
    dashboardShell("حجوزاتي التجريبية",links,`<div class="table-wrap"><table><thead><tr><th>رقم الحجز</th><th>العقار</th><th>الحالة</th><th>الفترة</th><th>الإجمالي</th><th>الإجراء</th></tr></thead><tbody>${rows||'<tr><td colspan="6">لا توجد حجوزات تجريبية</td></tr>'}</tbody></table></div>`);
    document.querySelectorAll(".demo-cancel").forEach(button=>button.addEventListener("click",()=>{
      const bookings=getDemoBookings();
      const booking=bookings.find(b=>b.id===button.dataset.id);
      if(booking&&["pending","accepted"].includes(booking.status)){booking.status="cancelled";saveDemoBookings(bookings);toast("تم إلغاء الحجز");tenantPage(params);}
    }));
    document.querySelectorAll(".demo-complete").forEach(button=>button.addEventListener("click",()=>{
      const bookings=getDemoBookings();
      const booking=bookings.find(b=>b.id===button.dataset.id);
      if(booking){booking.status="completed";booking.tenant_confirmed=true;saveDemoBookings(bookings);toast("تم تأكيد الإكمال تجريبياً");tenantPage(params);}
    }));
    return;
  }
  const links=`<a href="#/tenant">حجوزاتي</a><a href="#/tenant?view=pending">طلبات معلقة</a><a href="#/tenant?view=accepted">مقبولة</a><a href="#/tenant?view=notifications">الإشعارات</a>`;
  let query=supabase.from("bookings").select("*,property:properties(title)").eq("tenant_id",session.user.id).order("created_at",{ascending:false});
  const view=params.get("view");
  if(view==="pending")query=query.eq("status","pending");
  if(view==="accepted")query=query.eq("status","accepted");
  if(view==="notifications"){
    const {data}=await supabase.from("notifications").select("*").eq("user_id",session.user.id).order("created_at",{ascending:false});
    dashboardShell("الإشعارات",links,(data||[]).map(n=>`<div class="dash-card" style="margin-bottom10px"><strong>${escapeHtml(n.title)}</strong><p class="muted">${escapeHtml(n.body||"")}</p></div>`).join("")||'<div class="empty">لا توجد إشعارات</div>');return;
  }
  const {data}=await query;
  const rows=(data||[]).map(b=>`<tr><td>${b.id.slice(0,8)}</td><td>${escapeHtml(b.property?.title||"")}</td><td>${escapeHtml(b.status)}</td><td>${formatDate(b.start_date)} - ${formatDate(b.end_date)}</td><td>${money(b.total)}</td><td><button class="btn btn-outline confirm-completion" data-id="${b.id}" ${b.status==="accepted"||b.status==="completion_pending"?"":"disabled"}>أكد الإكمال</button> <button class="btn btn-danger cancel-booking" data-id="${b.id}" ${b.status==="pending"||b.status==="accepted"?"":"disabled"}>إلغاء</button></td></tr>`).join("");
  dashboardShell("حجوزاتي",links,`<div class="table-wrap"><table><thead><tr><th>رقم الحجز</th><th>العقار</th><th>الحالة</th><th>الفترة</th><th>الإجمالي</th><th></th></tr></thead><tbody>${rows||'<tr><td colspan="6">لا توجد حجوزات</td></tr>'}</tbody></table></div>`);
  document.querySelectorAll(".confirm-completion").forEach(btn=>btn.addEventListener("click",async()=>{
    const {error}=await supabase.rpc("confirm_booking_completion",{p_booking_id:btn.dataset.id});
    if(error)toast(error.message);else{toast("تم تسجيل تأكيد الإكمال");tenantPage(params);}
  }));
  document.querySelectorAll(".cancel-booking").forEach(btn=>btn.addEventListener("click",async()=>{
    const reason=window.prompt("سبب الإلغاء:");
    const {error}=await supabase.rpc("cancel_booking",{p_booking_id:btn.dataset.id,p_reason:reason||null});
    if(error)toast(error.message);else{toast("تم إلغاء الحجز");tenantPage(params);}
  }));
}

async function addPropertyPage() {
  if (!session) { location.hash="/auth"; toast("سجل الدخول لإضافة عقار"); return; }
  if(!isConfigured){
    shell(`<main class="section property-wizard-page"><div class="container">
      <div class="wizard-heading">
        <span class="wizard-kicker">نشر عقار جديد</span>
        <h1>أضف عقارك للإيجار</h1>
        <p>أدخل التفاصيل الأساسية والصور لتظهر إقامة العقار باحترافية في نتائج البحث.</p>
      </div>
      <form class="form-card property-wizard" id="property-form">
        <div class="wizard-progress"><span class="active">1. البيانات الأساسية</span><span>2. التفاصيل والأسعار</span><span>3. الصور والمراجعة</span></div>
        <div class="form-grid">
          <div class="field full"><label>اسم العقار</label><input name="title" required placeholder="مثال: شقة النخبة الهادئة"></div>
          <div class="field full"><label>الوصف التفصيلي</label><textarea name="description" rows="4" required placeholder="صف الموقع والتشطيبات والمميزات المميزة للعقار"></textarea></div>
          <div class="field"><label>نوع السكن</label><select name="type" required>${PROPERTY_TYPES.map(t=>`<option>${t}</option>`).join("")}</select></div>
          <div class="field"><label>المدينة</label><select name="city" id="property-city" required>${CITIES.map(c=>`<option>${c}</option>`).join("")}</select></div>
          <div class="field"><label>الحي</label><select name="district" id="property-district" required></select></div>
          <div class="field"><label>السعة الاستيعابية</label><input name="capacity" type="number" min="1" value="4" required></div>
          <div class="field"><label>عدد غرف النوم</label><input name="bedrooms" type="number" min="0" value="2" required></div>
          <div class="field"><label>عدد الحمامات</label><input name="bathrooms" type="number" min="0" value="2" required></div>
          <div class="field"><label>السعر اليومي</label><input name="daily" type="number" min="0" value="25000" required></div>
          <div class="field"><label>السعر الأسبوعي</label><input name="weekly" type="number" min="0" value="140000" required></div>
          <div class="field"><label>السعر الشهري</label><input name="monthly" type="number" min="0" value="450000" required></div>
          <div class="field"><label>رقم الاتصال</label><input name="phone" inputmode="tel" value="+249900000001"></div>
          <div class="field"><label>رقم واتساب</label><input name="whatsapp" inputmode="tel" value="+249900000001"></div>
          <div class="field full"><label>صور العقار</label><div class="upload-grid">
            <label class="upload-box"><input name="images" type="file" accept="image/jpeg,image/png,image/webp" multiple><span>رفع الصور</span><small>يدعم JPG وPNG وWebP</small></label>
            <div id="image-preview" class="image-preview"></div>
          </div></div>
          <label class="full terms-check"><input name="terms" type="checkbox" required> أوافق على شروط المنصة وعمولة المنصة 5% للحجوزات المكتملة</label>
          <button class="btn btn-gold full wizard-submit" type="submit">حفظ ونشر العقار تجريبياً</button>
        </div>
      </form>
    </div></main>`);
    const city=document.querySelector("#property-city"),district=document.querySelector("#property-district");
    function fillDistricts(){district.innerHTML=districts.filter(d=>d.city===city.value).map(d=>`<option value="${d.name}">${d.name}</option>`).join("");}
    city.addEventListener("change",fillDistricts);fillDistricts();
    const imageInput=document.querySelector('[name="images"]');
    const preview=document.querySelector("#image-preview");
    imageInput.addEventListener("change",()=>{
      preview.innerHTML="";
      [...imageInput.files].slice(0,6).forEach(file=>{
        if(file.size>5*1024*1024)return toast("تجاوزت إحدى الصور الحد الأقصى 5 ميجابايت");
        const reader=new FileReader();
        reader.onload=()=>preview.insertAdjacentHTML("beforeend",`<img src="${reader.result}" alt="معاينة صورة العقار">`);
        reader.readAsDataURL(file);
      });
    });
    document.querySelector("#property-form").addEventListener("submit",(event)=>{
      event.preventDefault();
      const f=new FormData(event.currentTarget);
      const files=[...imageInput.files];
      const dataUrls=[];
      let loaded=0;
      const save=()=>{
        const custom={
          id:`demo-property-custom-${Date.now()}`,owner_id:session.user.id,title:f.get("title"),description:f.get("description"),
          property_type:f.get("type"),city:f.get("city"),district:{city:f.get("city"),name:f.get("district")},
          bedrooms:Number(f.get("bedrooms")),bathrooms:Number(f.get("bathrooms")),capacity:Number(f.get("capacity")),
          amenities:{الكهرباء:true,المياه:true,الإنترنت:true,التكييف:true,المطبخ:true,المواقف:true},
          daily_price:Number(f.get("daily")),weekly_price:Number(f.get("weekly")),monthly_price:Number(f.get("monthly")),
          phone:f.get("phone"),whatsapp:f.get("whatsapp"),status:"approved",
          images:(dataUrls.length?dataUrls:["https://images.unsplash.com/photo-1600585154340-be6161a56a0c?auto=format&fit=crop&w=640&q=72"]).map((storage_path,i)=>({storage_path,sort_order:i,is_primary:i===0}))
        };
        const stored=JSON.parse(localStorage.getItem("sakanak_demo_properties")||"[]");
        stored.unshift(custom);
        localStorage.setItem("sakanak_demo_properties",JSON.stringify(stored));
        toast("تم حفظ العقار وعرضه في نتائج البحث");
        location.hash=`#/property/${custom.id}`;
      };
      if(!files.length){save();return;}
      files.slice(0,6).forEach(file=>{
        const reader=new FileReader();
        reader.onload=()=>{dataUrls.push(reader.result);loaded++;if(loaded===Math.min(files.length,6))save();};
        reader.readAsDataURL(file);
      });
    });
    return;
  }
  shell(`<main class="section"><div class="container"><form class="form-card" id="property-form">
    <h1 style="margin-top0;colorvar(--navy)">إضافة عقار جديد</h1>
    <div class="form-grid">
      <div class="field full"><label>اسم العقار</label><input name="title" required></div>
      <div class="field full"><label>الوصف التفصيلي</label><textarea name="description" rows="4" required></textarea></div>
      <div class="field"><label>نوع السكن</label><select name="type" required>${PROPERTY_TYPES.map(t=>`<option>${t}</option>`).join("")}</select></div>
      <div class="field"><label>المدينة</label><select name="city" id="property-city" required>${CITIES.map(c=>`<option>${c}</option>`).join("")}</select></div>
      <div class="field"><label>الحي</label><select name="district" id="property-district" required></select></div>
      <div class="field"><label>عدد غرف النوم</label><input name="bedrooms" type="number" min="0" value="1" required></div>
      <div class="field"><label>عدد الحمامات</label><input name="bathrooms" type="number" min="0" value="1" required></div>
      <div class="field"><label>السعة الاستيعابية</label><input name="capacity" type="number" min="1" value="2" required></div>
      <div class="field"><label>السعر اليومي</label><input name="daily" type="number" min="0"></div>
      <div class="field"><label>السعر الأسبوعي</label><input name="weekly" type="number" min="0"></div>
      <div class="field"><label>السعر الشهري</label><input name="monthly" type="number" min="0"></div>
      <div class="field"><label>رقم الاتصال</label><input name="phone" inputmode="tel"></div>
      <div class="field"><label>رقم واتساب</label><input name="whatsapp" inputmode="tel"></div>
      <div class="field full"><label>صورة رئيسية</label><input name="image" type="file" accept="image/jpeg,image/png,image/webp"></div>
      <label class="full"><input name="terms" type="checkbox" required> أوافق على شروط المنصة وعمولة المنصة 5% للحجوزات المكتملة</label>
      <button class="btn btn-primary full" type="submit">إرسال للمراجعة</button>
    </div>
  </form></div></main>`);
  const city=document.querySelector("#property-city"),district=document.querySelector("#property-district");
  function fillDistricts(){district.innerHTML=districts.filter(d=>d.city===city.value).map(d=>`<option value="${d.id}">${d.name}</option>`).join("");}
  city.addEventListener("change",fillDistricts);fillDistricts();
  document.querySelector("#property-form").addEventListener("submit",async(e)=>{
    e.preventDefault();
    const f=new FormData(e.currentTarget);
    if(!f.get("daily")&&!f.get("weekly")&&!f.get("monthly"))return toast("حدد سعرًا واحدًا على الأقل");
    const {data,error}=await supabase.from("properties").insert({
      owner_id:session.user.id,title:f.get("title"),description:f.get("description"),property_type:f.get("type"),
      city:f.get("city"),district_id:Number(f.get("district")),bedrooms:Number(f.get("bedrooms")),
      bathrooms:Number(f.get("bathrooms")),capacity:Number(f.get("capacity")),amenities:{},
      daily_price:f.get("daily")?Number(f.get("daily")):null,weekly_price:f.get("weekly")?Number(f.get("weekly")):null,
      monthly_price:f.get("monthly")?Number(f.get("monthly")):null,phone:f.get("phone"),whatsapp:f.get("whatsapp"),
      status:"pending",terms_accepted:true
    }).select("id").single();
    if(error)return toast(error.message);
    const file=f.get("image");
    if(file&&file.size){
      if(file.size>5*1024*1024)return toast("حجم الصورة يتجاوز 5 ميجابايت");
      const ext=file.name.split(".").pop();const path=`${session.user.id}/${data.id}/main.${ext}`;
      const {error:uploadError}=await supabase.storage.from("property-images").upload(path,file,{upsert:true,contentType:file.type});
      if(uploadError)return toast(uploadError.message);
      await supabase.from("property_images").insert({property_id:data.id,storage_path:path,sort_order:0,is_primary:true});
    }
    await supabase.from("profiles").update({role:"owner"}).eq("id",session.user.id);
    await refreshAuth();
    toast("تم إرسال العقار للمراجعة");
    location.hash="/owner";
  });
}

async function adminPage(params) {
  if (!session) { location.hash="/auth"; return; }
  if(profile?.role!=="admin"){shell(`<main class="section"><div class="container"><div class="empty">هذه المنطقة للمسؤولين فقط.</div></div></main>`);return;}
  if(!isConfigured){
    const links=`<a href="#/admin">نظرة عامة</a><a href="#/admin?view=properties">العقارات التجريبية</a><a href="#/admin?view=reports">البلاغات</a><a href="#/admin?view=districts">المناطق</a>`;
    dashboardShell("لوحة الإدارة التجريبية",links,`<div class="stats-grid">
      <div class="stat"><span class="muted">العقارات التجريبية</span><strong>${getDemoProperties().length}</strong></div>
      <div class="stat"><span class="muted">المستخدمون التجريبيون</span><strong>4</strong></div>
      <div class="stat"><span class="muted">الحجوزات</span><strong>0</strong></div>
      <div class="stat"><span class="muted">البلاغات</span><strong>0</strong></div>
    </div>`);return;
  }
  const view=params.get("view")||"overview";
  const links=`<a href="#/admin">نظرة عامة</a><a href="#/admin?view=properties">العقارات</a><a href="#/admin?view=commissions">العمولات</a><a href="#/admin?view=reports">البلاغات</a><a href="#/admin?view=districts">المناطق</a>`;
  if(view==="properties"){
    const {data}=await supabase.from("properties").select("*,district:districts(name,city)").order("created_at",{ascending:false});
    const rows=(data||[]).map(p=>`<tr><td>${escapeHtml(p.title)}</td><td>${escapeHtml(p.status)}</td><td>${escapeHtml(p.city)}</td><td><button class="btn btn-success admin-property" data-id="${p.id}" data-status="approved">اعتماد</button> <button class="btn btn-danger admin-property" data-id="${p.id}" data-status="rejected">رفض</button></td></tr>`).join("");
    dashboardShell("مراجعة العقارات",links,`<div class="table-wrap"><table><thead><tr><th>العقار</th><th>الحالة</th><th>المدينة</th><th>الإجراء</th></tr></thead><tbody>${rows||'<tr><td colspan="4">لا توجد عقارات</td></tr>'}</tbody></table></div>`);
    document.querySelectorAll(".admin-property").forEach(btn=>btn.addEventListener("click",async()=>{
      const {error}=await supabase.rpc("admin_set_property_status",{p_property_id:btn.dataset.id,p_status:btn.dataset.status,p_reason:null});
      if(error)toast(error.message);else{toast("تم تحديث حالة العقار");adminPage(params);}
    }));return;
  }
  if(view==="commissions"){
    const {data}=await supabase.from("commissions").select("*,booking:bookings(id,total)").order("created_at",{ascending:false});
    const rows=(data||[]).map(c=>`<tr><td>${c.booking_id.slice(0,8)}</td><td>${money(c.amount)}</td><td>${escapeHtml(c.status)}</td><td><button class="btn btn-outline collect-commission" data-id="${c.id}" ${c.status==="due"?"":"disabled"}>تسجيل تحصيل</button></td></tr>`).join("");
    dashboardShell("إدارة العمولات",links,`<div class="table-wrap"><table><thead><tr><th>الحجز</th><th>العمولة</th><th>الحالة</th><th></th></tr></thead><tbody>${rows||'<tr><td colspan="4">لا توجد عمولات</td></tr>'}</tbody></table></div>`);
    document.querySelectorAll(".collect-commission").forEach(btn=>btn.addEventListener("click",async()=>{
      const reference=window.prompt("مرجع التحصيل:");
      if(!reference)return;
      const {error}=await supabase.rpc("admin_collect_commission",{p_commission_id:btn.dataset.id,p_method:"تحصيل يدوي",p_reference:reference});
      if(error)toast(error.message);else{toast("تم تسجيل التحصيل");adminPage(params);}
    }));return;
  }
  if(view==="reports"){
    const {data}=await supabase.from("reports").select("*,property:properties(title)").order("created_at",{ascending:false});
    dashboardShell("البلاغات",links,`<div class="table-wrap"><table><thead><tr><th>العقار</th><th>السبب</th><th>الحالة</th></tr></thead><tbody>${(data||[]).map(r=>`<tr><td>${escapeHtml(r.property?.title||"")}</td><td>${escapeHtml(r.reason)}</td><td>${escapeHtml(r.status)}</td></tr>`).join("")||'<tr><td colspan="3">لا توجد بلاغات</td></tr>'}</tbody></table></div>`);return;
  }
  if(view==="districts"){
    dashboardShell("إدارة المناطق",links,`<form id="district-form" class="form-card"><div class="form-grid"><div class="field"><label>المدينة</label><select name="city">${CITIES.map(c=>`<option>${c}</option>`).join("")}</select></div><div class="field"><label>اسم الحي</label><input name="name" required></div><button class="btn btn-primary full" type="submit">إضافة الحي</button></div></form>`);
    document.querySelector("#district-form").addEventListener("submit",async(e)=>{
      e.preventDefault();const f=new FormData(e.currentTarget);
      const {error}=await supabase.rpc("admin_add_district",{p_city:f.get("city"),p_name:f.get("name")});
      if(error)toast(error.message);else toast("تمت إضافة الحي");
    });return;
  }
  const [properties, users, bookings, reports] = await Promise.all([
    supabase.from("properties").select("*",{count:"exact",head:true}),
    supabase.from("profiles").select("*",{count:"exact",head:true}),
    supabase.from("bookings").select("*",{count:"exact",head:true}),
    supabase.from("reports").select("*",{count:"exact",head:true}).eq("status","new")
  ]);
  dashboardShell("لوحة الإدارة",links,`<div class="stats-grid">
    <div class="stat"><span class="muted">إجمالي العقارات</span><strong>${properties.count||0}</strong></div>
    <div class="stat"><span class="muted">المستخدمون</span><strong>${users.count||0}</strong></div>
    <div class="stat"><span class="muted">الحجوزات</span><strong>${bookings.count||0}</strong></div>
    <div class="stat"><span class="muted">بلاغات جديدة</span><strong>${reports.count||0}</strong></div>
  </div>`);
}

function simplePage(title, body) {
  shell(`<main class="section"><div class="container"><div class="form-card"><h1 style="color:var(--text-strong)">${title}</h1><p class="muted">${body}</p></div></div></main>`);
}

async function route() {
  stopHomeMotion();
  document.body.classList.remove("home-active");
  await refreshAuth();
  await loadDistricts();
  const [path, query=""] = location.hash.replace(/^#/, "").split("?");
  const params = new URLSearchParams(query);
  if (!path || path === "/") return home();
  if (path === "/search") return searchPage(params);
  if (path.startsWith("/property/")) return propertyPage(path.split("/")[2]);
  if (path === "/auth") return authPage();
  if (path === "/add-property") return addPropertyPage();
  if (path === "/owner") return ownerPage(params);
  if (path === "/tenant") return tenantPage(params);
  if (path === "/admin") return adminPage(params);
  if (path === "/terms") return simplePage("الشروط والأحكام","تطبيق سكنك منصة لربط الملاك بالمستأجرين. اتفاق الإيجار والدفع يتم بين الطرفين خارج المنصة. العمولة الرسمية 5% تستحق عند اكتمال الإقامة وتأكيد الطرفين.");
  if (path === "/privacy") return simplePage("سياسة الخصوصية","لا يتم نشر العنوان الدقيق أو بيانات المالك الشخصية للزوار. نستخدم البيانات الضرورية للحجز والتنبيه والمراجعة الإدارية.");
  simplePage("الصفحة غير موجودة","الرجاء العودة إلى الصفحة الرئيسية.");
}

window.addEventListener("hashchange", route);
if ("serviceWorker" in navigator) {
  window.addEventListener("load", () => navigator.serviceWorker.register("/service-worker.js").catch(()=>{}));
}
route();
