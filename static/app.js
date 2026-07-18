/**
 * UMA Flowers & Decoration - App Script
 * Handles gallery loading, lightbox, navigation, and animations.
 */

// ===== NAVBAR SCROLL =====
const navbar = document.getElementById('navbar');
window.addEventListener('scroll', () => {
  navbar.classList.toggle('scrolled', window.scrollY > 60);
});

// ===== HAMBURGER MENU =====
const hamburger = document.getElementById('hamburger');
const navLinks = document.getElementById('navLinks');
hamburger.addEventListener('click', () => {
  navLinks.classList.toggle('open');
  const spans = hamburger.querySelectorAll('span');
  if (navLinks.classList.contains('open')) {
    spans[0].style.transform = 'rotate(45deg) translate(5px, 5px)';
    spans[1].style.opacity = '0';
    spans[2].style.transform = 'rotate(-45deg) translate(5px, -5px)';
  } else {
    spans[0].style.transform = '';
    spans[1].style.opacity = '';
    spans[2].style.transform = '';
  }
});

// Close menu on link click
navLinks.querySelectorAll('a').forEach(link => {
  link.addEventListener('click', () => {
    navLinks.classList.remove('open');
    const spans = hamburger.querySelectorAll('span');
    spans[0].style.transform = '';
    spans[1].style.opacity = '';
    spans[2].style.transform = '';
  });
});

// ===== ACTIVE NAV LINK =====
const sections = document.querySelectorAll('section[id]');
window.addEventListener('scroll', () => {
  const scrollY = window.scrollY + 100;
  sections.forEach(section => {
    const top = section.offsetTop;
    const height = section.offsetHeight;
    const id = section.getAttribute('id');
    const link = navLinks.querySelector(`a[href="#${id}"]`);
    if (link) {
      link.classList.toggle('active', scrollY >= top && scrollY < top + height);
    }
  });
});

// ===== SCROLL ANIMATIONS =====
const observer = new IntersectionObserver((entries) => {
  entries.forEach(entry => {
    if (entry.isIntersecting) {
      entry.target.classList.add('visible');
    }
  });
}, { threshold: 0.1, rootMargin: '0px 0px -50px 0px' });

document.querySelectorAll('.animate-on-scroll').forEach(el => observer.observe(el));

// ===== GALLERY =====
let galleryData = {};
let currentCategory = 'bouquet';
let currentSubcategory = 'all';
let allCurrentImages = [];
let lightboxIndex = 0;

async function loadGalleryCategories() {
  try {
    const res = await fetch('api/gallery.json');
    const categories = await res.json();

    const tabsContainer = document.getElementById('galleryTabs');
    tabsContainer.innerHTML = '';

    categories.forEach((cat, i) => {
      const btn = document.createElement('button');
      btn.className = `gallery-tab${i === 0 ? ' active' : ''}`;
      btn.textContent = cat.name;
      btn.dataset.category = cat.id;
      btn.addEventListener('click', () => selectCategory(cat.id));
      tabsContainer.appendChild(btn);
    });

    // Load first category
    if (categories.length > 0) {
      await loadCategoryImages(categories[0].id);
    }
  } catch (err) {
    console.error('Failed to load gallery:', err);
    document.getElementById('galleryGrid').innerHTML =
      '<p style="text-align:center;color:#999;">Unable to load gallery. Please refresh.</p>';
  }
}

async function selectCategory(categoryId) {
  currentCategory = categoryId;
  currentSubcategory = 'all';

  // Update active tab
  document.querySelectorAll('.gallery-tab').forEach(tab => {
    tab.classList.toggle('active', tab.dataset.category === categoryId);
  });

  await loadCategoryImages(categoryId);
}

async function loadCategoryImages(categoryId) {
  const grid = document.getElementById('galleryGrid');
  grid.innerHTML = '<div class="gallery-loading"><div class="spinner"></div><p>Loading beautiful flowers...</p></div>';

  try {
    const res = await fetch(`api/gallery/${categoryId}.json`);
    const data = await res.json();
    galleryData[categoryId] = data;

    // Build subcategory tabs
    const subContainer = document.getElementById('gallerySubcategories');
    subContainer.innerHTML = '';

    if (data.subcategories && data.subcategories.length > 0) {
      // "All" tab
      const allBtn = document.createElement('button');
      allBtn.className = 'gallery-subtab active';
      allBtn.textContent = 'All';
      allBtn.addEventListener('click', () => filterSubcategory('all', data));
      subContainer.appendChild(allBtn);

      data.subcategories.forEach(sub => {
        const btn = document.createElement('button');
        btn.className = 'gallery-subtab';
        btn.textContent = sub.name;
        btn.dataset.folder = sub.folder;
        btn.addEventListener('click', () => filterSubcategory(sub.folder, data));
        subContainer.appendChild(btn);
      });

      // Show all images
      renderAllSubcategoryImages(data);
    } else {
      renderImages(data.images || []);
    }
  } catch (err) {
    console.error('Failed to load category:', err);
    grid.innerHTML = '<p style="text-align:center;color:#999;">Failed to load images.</p>';
  }
}

function filterSubcategory(folder, data) {
  currentSubcategory = folder;

  document.querySelectorAll('.gallery-subtab').forEach(tab => {
    if (folder === 'all') {
      tab.classList.toggle('active', tab.textContent === 'All');
    } else {
      tab.classList.toggle('active', tab.dataset.folder === folder);
    }
  });

  if (folder === 'all') {
    renderAllSubcategoryImages(data);
  } else {
    const sub = data.subcategories.find(s => s.folder === folder);
    renderImages(sub ? sub.images : []);
  }
}

function renderAllSubcategoryImages(data) {
  let allImages = [];
  if (data.subcategories) {
    data.subcategories.forEach(sub => {
      allImages = allImages.concat(sub.images);
    });
  }
  renderImages(allImages);
}

function renderImages(images) {
  const grid = document.getElementById('galleryGrid');
  const countEl = document.getElementById('galleryCount');
  allCurrentImages = images;

  if (images.length === 0) {
    grid.innerHTML = '<p style="text-align:center;color:#999;padding:40px;">No images found in this category.</p>';
    countEl.textContent = '';
    return;
  }

  grid.innerHTML = '';

  images.forEach((img, index) => {
    const item = document.createElement('div');
    item.className = 'gallery-item';
    item.innerHTML = `
      <img src="${encodeURIComponent(img.path).replace(/%2F/g, '/')}" 
           alt="${img.filename}" loading="lazy"
           onerror="this.parentElement.style.display='none'">
      <div class="overlay">
        <svg viewBox="0 0 24 24" fill="none" stroke-width="2" stroke-linecap="round">
          <circle cx="11" cy="11" r="8"/><line x1="21" y1="21" x2="16.65" y2="16.65"/>
          <line x1="11" y1="8" x2="11" y2="14"/><line x1="8" y1="11" x2="14" y2="11"/>
        </svg>
      </div>
    `;
    item.addEventListener('click', () => openLightbox(index));
    grid.appendChild(item);
  });

  countEl.textContent = `Showing ${images.length} photo${images.length !== 1 ? 's' : ''}`;
}

// ===== LIGHTBOX =====
const lightbox = document.getElementById('lightbox');
const lightboxImg = document.getElementById('lightboxImg');

function openLightbox(index) {
  lightboxIndex = index;
  const img = allCurrentImages[index];
  if (!img) return;
  lightboxImg.src = `${encodeURIComponent(img.path).replace(/%2F/g, '/')}`;
  lightboxImg.alt = img.filename;
  lightbox.classList.add('active');
  document.body.style.overflow = 'hidden';
}

function closeLightbox() {
  lightbox.classList.remove('active');
  document.body.style.overflow = '';
  lightboxImg.src = '';
}

function navigateLightbox(dir) {
  lightboxIndex = (lightboxIndex + dir + allCurrentImages.length) % allCurrentImages.length;
  const img = allCurrentImages[lightboxIndex];
  if (!img) return;
  lightboxImg.style.animation = 'none';
  lightboxImg.offsetHeight; // trigger reflow
  lightboxImg.style.animation = 'zoomIn 0.3s ease-out';
  lightboxImg.src = `${encodeURIComponent(img.path).replace(/%2F/g, '/')}`;
  lightboxImg.alt = img.filename;
}

document.getElementById('lightboxClose').addEventListener('click', closeLightbox);
document.getElementById('lightboxPrev').addEventListener('click', () => navigateLightbox(-1));
document.getElementById('lightboxNext').addEventListener('click', () => navigateLightbox(1));

lightbox.addEventListener('click', (e) => {
  if (e.target === lightbox) closeLightbox();
});

document.addEventListener('keydown', (e) => {
  if (!lightbox.classList.contains('active')) return;
  if (e.key === 'Escape') closeLightbox();
  if (e.key === 'ArrowLeft') navigateLightbox(-1);
  if (e.key === 'ArrowRight') navigateLightbox(1);
});

// ===== INIT =====
document.addEventListener('DOMContentLoaded', () => {
  loadGalleryCategories();
});
