const menuToggle = document.querySelector('.menu-toggle');
const mainNav = document.querySelector('.main-nav');
const toast = document.querySelector('#toast');
const cartCount = document.querySelector('#cart-count');
const dishGrid = document.querySelector('#dish-grid');
const visibleCount = document.querySelector('#visible-count');
const dockCount = document.querySelector('#dock-count');
const dockTotal = document.querySelector('#dock-total');
const money = new Intl.NumberFormat('en-IN', { style: 'currency', currency: 'INR', maximumFractionDigits: 0 });
const buttonTimers = new WeakMap();
let toastTimer;

function loadCart() {
  try {
    const saved = JSON.parse(localStorage.getItem('velora-order'));
    if (!saved || typeof saved !== 'object' || Array.isArray(saved)) return {};
    const sanitized = {};
    Object.values(saved).forEach(item => {
      if (!item || typeof item !== 'object' || typeof item.name !== 'string') return;
      const quantity = Math.floor(Number(item.quantity));
      if (!Number.isFinite(quantity) || quantity <= 0) return;
      const currentDish = window.VELORA_MENU?.find(dish => dish.name === item.name);
      const price = currentDish ? currentDish.price : Number(item.price);
      if (!Number.isFinite(price) || price < 0) return;
      sanitized[item.name] = {
        name: item.name,
        price,
        image: currentDish ? currentDish.image : (typeof item.image === 'string' ? item.image : ''),
        quantity
      };
    });
    return sanitized;
  } catch {
    return {};
  }
}

let cart = loadCart();

function saveCart() {
  try {
    localStorage.setItem('velora-order', JSON.stringify(cart));
  } catch {
    // Ignore storage quota or private-mode errors
  }
}

function cartQuantity() {
  return Object.values(cart).reduce((total, item) => total + Number(item.quantity || 0), 0);
}

function updateCartCount() {
  const quantity = cartQuantity();
  const subtotal = Object.values(cart).reduce((total, item) => total + Number(item.price || 0) * Number(item.quantity || 0), 0);
  if (cartCount) {
    cartCount.textContent = quantity;
    cartCount.closest('.mini-cart')?.setAttribute('aria-label', `View order, currently ${quantity} item${quantity === 1 ? '' : 's'}`);
  }
  if (dockCount) dockCount.textContent = `${quantity} item${quantity === 1 ? '' : 's'} added`;
  if (dockTotal) dockTotal.textContent = money.format(subtotal);
}

function showToast(message) {
  if (!toast) return;
  toast.textContent = message;
  toast.classList.add('show');
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => toast.classList.remove('show'), 2300);
}

function setMenuOpen(open) {
  if (!menuToggle || !mainNav) return;
  menuToggle.setAttribute('aria-expanded', String(open));
  menuToggle.setAttribute('aria-label', open ? 'Close navigation' : 'Open navigation');
  mainNav.classList.toggle('open', open);
  document.body.classList.toggle('menu-open', open);
}

function closeMenu() {
  setMenuOpen(false);
}

function dishCard(dish) {
  const article = document.createElement('article');
  article.className = 'dish-card';
  article.dataset.category = dish.category;
  article.dataset.reveal = '';

  const art = document.createElement('div');
  art.className = 'dish-art';
  const img = document.createElement('img');
  img.src = dish.image;
  img.alt = dish.alt;
  img.width = 900;
  img.height = 600;
  img.loading = 'lazy';
  img.decoding = 'async';
  art.append(img);

  const content = document.createElement('div');
  content.className = 'dish-content';
  const label = document.createElement('p');
  label.className = 'dish-label';
  label.textContent = dish.label;
  const heading = document.createElement('h3');
  heading.textContent = dish.name;
  const desc = document.createElement('p');
  desc.textContent = dish.description;
  const meta = document.createElement('div');
  meta.className = 'dish-meta';
  const price = document.createElement('strong');
  price.textContent = money.format(dish.price);
  const rating = document.createElement('span');
  rating.textContent = `${dish.rating.toFixed(1)} rating`;
  meta.append(price, rating);
  const button = document.createElement('button');
  button.className = 'add-button';
  button.type = 'button';
  button.dataset.item = dish.name;
  button.textContent = 'Add to order';
  content.append(label, heading, desc, meta, button);

  article.append(art, content);
  return article;
}

function renderMenu() {
  if (!dishGrid || !Array.isArray(window.VELORA_MENU)) return;
  const dailySpecialNames = [
    'Truffle Risotto',
    'Delhi Papdi Chaat',
    'Royal Butter Chicken',
    'Velvet Tiramisu',
    'Rose & Lychee Fizz'
  ];
  const dishes = dishGrid.dataset.menuView === 'specials'
    ? dailySpecialNames.map(name => window.VELORA_MENU.find(dish => dish.name === name)).filter(Boolean)
    : window.VELORA_MENU;
  dishGrid.replaceChildren(...dishes.map(dishCard));
}

function filterMenu(filter) {
  let count = 0;
  document.querySelectorAll('.dish-card').forEach(card => {
    const hidden = filter !== 'all' && card.dataset.category !== filter;
    card.classList.toggle('is-hidden', hidden);
    if (!hidden) count += 1;
  });
  if (visibleCount) visibleCount.textContent = count;
}

if (menuToggle && mainNav) {
  menuToggle.addEventListener('click', () => {
    const isOpen = menuToggle.getAttribute('aria-expanded') === 'true';
    setMenuOpen(!isOpen);
  });
  mainNav.querySelectorAll('a').forEach(link => link.addEventListener('click', closeMenu));
  document.addEventListener('keydown', event => {
    if (event.key === 'Escape' && menuToggle.getAttribute('aria-expanded') === 'true') {
      closeMenu();
      menuToggle.focus();
    }
  });
  window.matchMedia('(min-width: 701px)').addEventListener('change', event => {
    if (event.matches) closeMenu();
  });
}

renderMenu();
updateCartCount();

if (dishGrid) {
  dishGrid.addEventListener('click', event => {
    const button = event.target.closest('.add-button');
    if (!button) return;
    const dish = window.VELORA_MENU?.find(item => item.name === button.dataset.item);
    if (!dish) return;
    const currentQuantity = Number(cart[dish.name]?.quantity || 0);
    cart[dish.name] = { name: dish.name, price: dish.price, image: dish.image, quantity: currentQuantity + 1 };
    saveCart();
    updateCartCount();
    button.textContent = 'Added ✓';
    showToast(`${dish.name} added — open Orders when ready`);
    clearTimeout(buttonTimers.get(button));
    buttonTimers.set(button, setTimeout(() => { button.textContent = 'Add to order'; }, 1200));
  });
}

const categoryButtons = [...document.querySelectorAll('.category-card')];
categoryButtons.forEach(button => {
  button.addEventListener('click', () => {
    categoryButtons.forEach(card => {
      const isSelected = card === button;
      card.classList.toggle('active', isSelected);
      card.setAttribute('aria-pressed', String(isSelected));
    });
    filterMenu(button.dataset.filter);
  });
});

const newsletterForm = document.querySelector('#newsletter-form');
if (newsletterForm) {
  newsletterForm.addEventListener('submit', event => {
    event.preventDefault();
    const email = String(new FormData(event.currentTarget).get('email') || '').trim();
    if (!email) return;
    showToast(`Welcome to Velora, ${email}`);
    event.currentTarget.reset();
  });
}

window.addEventListener('pageshow', () => {
  cart = loadCart();
  updateCartCount();
});

window.addEventListener('storage', event => {
  if (event.key !== 'velora-order') return;
  cart = loadCart();
  updateCartCount();
});

const revealElements = document.querySelectorAll('[data-reveal]');
if ('IntersectionObserver' in window) {
  const revealObserver = new IntersectionObserver(entries => {
    entries.forEach(entry => {
      if (!entry.isIntersecting) return;
      entry.target.classList.add('revealed');
      revealObserver.unobserve(entry.target);
    });
  }, { threshold: 0.08, rootMargin: '0px 0px -30px' });
  revealElements.forEach(element => revealObserver.observe(element));
} else {
  revealElements.forEach(element => element.classList.add('revealed'));
}

const navLinks = mainNav ? [...mainNav.querySelectorAll('a[href^="#"]')] : [];
if (navLinks.length && 'IntersectionObserver' in window) {
  const sections = [...document.querySelectorAll('main section[id], header[id]')];
  const navObserver = new IntersectionObserver(entries => {
    entries.forEach(entry => {
      if (!entry.isIntersecting) return;
      navLinks.forEach(link => link.classList.toggle('active', link.getAttribute('href') === `#${entry.target.id}`));
    });
  }, { rootMargin: '-35% 0px -60% 0px' });
  sections.forEach(section => navObserver.observe(section));
}

const yearEl = document.querySelector('#year');
if (yearEl) yearEl.textContent = new Date().getFullYear();
if ('serviceWorker' in navigator) window.addEventListener('load', () => navigator.serviceWorker.register('./sw.js').catch(() => {}));
