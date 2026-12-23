// ===== فهرست محصولات =====
// هر محصول یک شیء است: شناسه، نام، دسته، قیمت (تومان)، رنگ زمینه و شکلک
const products = [
  { id: 1, name: 'شال نخی تابستانی', cat: 'تابستانی', price: 480000, color: '#4a2b33', emoji: '🧣' },
  { id: 2, name: 'روسری ابریشمی مجلسی', cat: 'مجلسی', price: 890000, color: '#352e4a', emoji: '🎀' },
  { id: 3, name: 'شال پشمی زمستانی', cat: 'زمستانی', price: 1250000, color: '#24394a', emoji: '❄️' },
  { id: 4, name: 'روسری حریر طرح‌دار', cat: 'طرح‌دار', price: 560000, color: '#4a3f24', emoji: '🌸' },
  { id: 5, name: 'شال ترمه سنتی', cat: 'سنتی', price: 1650000, color: '#25422f', emoji: '🪷' },
  { id: 6, name: 'روسری نخی روزمره', cat: 'روزمره', price: 320000, color: '#44382e', emoji: '🌼' },
];

// ===== گرفتن عناصر صفحه =====
const productList = document.getElementById('product-list');
const searchInput = document.getElementById('search');
const searchToggle = document.getElementById('search-toggle');
const chips = document.querySelectorAll('.chip');

// ===== قیمت با جداکننده هزارگان فارسی =====
function formatPrice(price) {
  return price.toLocaleString('fa-IR') + ' تومان';
}

// ===== ساختن کارت‌های محصول =====
function renderProducts(list) {
  if (list.length === 0) {
    productList.innerHTML = '<p class="empty">محصولی پیدا نشد.</p>';
    return;
  }

  productList.innerHTML = list
    .map(
      (product) => `
      <div class="product-card">
        <div class="product-info">
          <div class="product-cat">${product.cat}</div>
          <div class="product-name">${product.name}</div>
          <div class="product-price">${formatPrice(product.price)}</div>
        </div>
        <div class="product-media" style="background-color: ${product.color}">
          <span>${product.emoji}</span>
          <button class="add-btn" data-id="${product.id}" title="افزودن به سبد">+</button>
        </div>
      </div>
    `
    )
    .join('');
}

// ===== جست‌وجو و دسته‌بندی =====
// دسته فعال و متن جست‌وجو با هم روی محصولات اعمال می‌شوند
let activeFilter = 'همه';

function applyFilters() {
  const text = searchInput.value.trim();
  const filtered = products.filter((product) => {
    const matchCategory = activeFilter === 'همه' || product.name.includes(activeFilter);
    const matchText = product.name.includes(text);
    return matchCategory && matchText;
  });
  renderProducts(filtered);
}

searchInput.addEventListener('input', applyFilters);

// دکمه گرد جست‌وجو در هدر: کادر جست‌وجو را نشان می‌دهد و مخفی می‌کند
searchToggle.addEventListener('click', () => {
  searchInput.classList.toggle('hidden');
  if (!searchInput.classList.contains('hidden')) {
    searchInput.focus();
  } else {
    searchInput.value = '';
    applyFilters();
  }
});

// کلیک روی هر کپسول دسته‌بندی
chips.forEach((chip) => {
  chip.addEventListener('click', () => {
    chips.forEach((item) => item.classList.remove('active'));
    chip.classList.add('active');
    activeFilter = chip.dataset.filter;
    applyFilters();
  });
});

// ===== جابه‌جایی بین صفحه‌ها با نوار منوی پایین =====
const navItems = document.querySelectorAll('.nav-item');
const pages = document.querySelectorAll('.page');

navItems.forEach((button) => {
  button.addEventListener('click', () => {
    // ۱. از همه دکمه‌ها حالت فعال را بردار
    navItems.forEach((item) => item.classList.remove('active'));
    // ۲. این دکمه را فعال کن
    button.classList.add('active');

    // ۳. همه صفحه‌ها را پنهان کن و فقط صفحه این دکمه را نشان بده
    pages.forEach((page) => page.classList.remove('active'));
    const targetPage = document.getElementById('page-' + button.dataset.page);
    targetPage.classList.add('active');
  });
});

// ===== شروع =====
renderProducts(products);
