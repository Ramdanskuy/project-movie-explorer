/**
 * app.js
 * Main bootstrap and router coordinating all page modules.
 */
import { API } from './api.js';
import { UI } from './ui.js';
import { Storage } from './storage.js';
import { Theme } from './theme.js';
import { Slider } from './slider.js';
import { Search } from './search.js';
import { Filter } from './filter.js';
import { Detail } from './detail.js';
import { getImageUrl } from './config.js';

class Router {
    constructor() {
        this.currentView = 'home';
        this.currentParam = null;
        this.searchQuery = '';
        this.appContent = document.getElementById('app-content');
        
        // Hero Rotator state
        this.heroMovies = [];
        this.heroIndex = 0;
        this.heroTimer = null;
    }

    navigate(view, param = null) {
        this.currentView = view;
        this.currentParam = (param && param.clearSearch) ? null : param;
        this.stopHeroRotation();

        if (view !== 'home' || (param && param.clearSearch)) {
            this.searchQuery = '';
            const searchInput = document.getElementById('searchInput');
            if (searchInput) searchInput.value = '';
        }
        
        this.render();
    }

    refresh() {
        this.render();
    }

    async render() {
        this.appContent.innerHTML = UI.getSpinnerHtml();
        this.appContent.classList.remove('animate-fade-in');

        // Scroll to top on navigation
        window.scrollTo({ top: 0, behavior: 'smooth' });

        if (this.currentView === 'home') {
            if (this.searchQuery) {
                await Search.render(this.appContent, this.searchQuery);
            } else {
                await this.renderHome();
            }
        } else if (this.currentView === 'detail') {
            await Detail.render(this.appContent, this.currentParam);
        }

        void this.appContent.offsetWidth;
        this.appContent.classList.add('animate-fade-in');
        
        if (window.lucide) window.lucide.createIcons();
    }

    async renderHome() {
        // Fetch rows
        const [trending, popular, topRated, upcoming] = await Promise.all([
            API.getTrendingMovies(),
            API.getPopularMovies(),
            API.getTopRatedMovies(),
            API.getUpcomingMovies()
        ]);

        if (trending.length === 0) {
            this.appContent.innerHTML = UI.getEmptyStateHtml('error');
            return;
        }

        // Setup Hero
        this.heroMovies = trending.slice(0, 5);
        this.heroIndex = 0;

        let html = `
            <div id="hero-banner-container">
                ${this.getHeroBannerHtml()}
            </div>
            
            <div id="filter-wrapper">
                <!-- Filters & Category pills will be injected here -->
            </div>

            <div id="main-catalog-sections">
                ${Slider.createSliderHtml('Trending Now', trending)}
                ${Slider.createSliderHtml('Popular', popular)}
                ${Slider.createSliderHtml('Top Rated', topRated)}
                ${Slider.createSliderHtml('Upcoming', upcoming)}
            </div>
        `;

        this.appContent.innerHTML = html;

        // Start slider behaviors
        Slider.init();

        // Render Filters
        const filterContainer = document.getElementById('filter-wrapper');
        if (filterContainer) {
            Filter.renderFilters(filterContainer);
            // Override filter result render: if user is not in "All" genre, hide main sliders
            const originalApply = Filter.applyFilters;
            Filter.applyFilters = async () => {
                const catalogSections = document.getElementById('main-catalog-sections');
                const isAllDefault = Filter.state.genre === 'All' && 
                                     Filter.state.sort_by === 'popularity.desc';

                if (isAllDefault) {
                    if (catalogSections) catalogSections.style.display = 'block';
                    const resultsContainer = document.getElementById('filterResults');
                    if (resultsContainer) resultsContainer.innerHTML = '';
                } else {
                    if (catalogSections) catalogSections.style.display = 'none';
                    await originalApply();
                }
            };
        }

        // Setup Hero listeners & rotation
        this.setupHeroEvents();
        this.startHeroRotation();
    }

    getHeroBannerHtml() {
        if (this.heroMovies.length === 0) return '';
        const movie = this.heroMovies[this.heroIndex];

        // Dot indicators
        const dotsHtml = this.heroMovies.map((m, idx) => `
            <span class="hero-dot ${idx === this.heroIndex ? 'active' : ''}" 
                  onclick="window.router.selectHeroIndex(${idx})"
                  aria-label="Go to slide ${idx + 1}"></span>
        `).join('');

        return `
            <div class="hero">
                <img src="${getImageUrl(movie.backdrop_path, 'original')}" class="hero-bg" alt="${movie.title}">
                <div class="hero-gradient"></div>
                <div class="hero-content animate-fade-in">
                    <div class="hero-badges">
                        <span class="hero-badge badge-trending"><i data-lucide="trending-up" style="width:12px;height:12px;"></i> Trending</span>
                        <span class="hero-badge badge-rating"><i data-lucide="star" style="width:12px;height:12px;fill:currentColor"></i> ${movie.rating}</span>
                        <span class="hero-badge badge-year">${movie.year}</span>
                    </div>
                    <h1 class="hero-title">${movie.title}</h1>
                    <p class="hero-desc">${movie.overview}</p>
                    <div class="hero-actions">
                        <button class="btn-primary" onclick="window.router.navigate('detail', ${movie.id})">
                            <i data-lucide="play"></i> Watch Info
                        </button>
                    </div>
                </div>

                <!-- Carousel Controls -->
                <button class="hero-arrow arrow-left" onclick="window.router.prevHero()" aria-label="Previous Slide">
                    <i data-lucide="chevron-left"></i>
                </button>
                <button class="hero-arrow arrow-right" onclick="window.router.nextHero()" aria-label="Next Slide">
                    <i data-lucide="chevron-right"></i>
                </button>

                <!-- Dot Indicators -->
                <div class="hero-dots">
                    ${dotsHtml}
                </div>
            </div>
        `;
    }

    setupHeroEvents() {
        const heroEl = document.querySelector('.hero');
        if (heroEl) {
            heroEl.addEventListener('mouseenter', () => this.stopHeroRotation());
            heroEl.addEventListener('mouseleave', () => this.startHeroRotation());
        }
    }

    startHeroRotation() {
        this.stopHeroRotation();
        this.heroTimer = setInterval(() => {
            this.heroIndex = (this.heroIndex + 1) % this.heroMovies.length;
            this.updateHeroUI();
        }, 6000);
    }

    stopHeroRotation() {
        if (this.heroTimer) {
            clearInterval(this.heroTimer);
            this.heroTimer = null;
        }
    }

    selectHeroIndex(index) {
        this.stopHeroRotation();
        this.heroIndex = index;
        this.updateHeroUI();
        this.startHeroRotation();
    }

    prevHero() {
        this.stopHeroRotation();
        this.heroIndex = (this.heroIndex - 1 + this.heroMovies.length) % this.heroMovies.length;
        this.updateHeroUI();
        this.startHeroRotation();
    }

    nextHero() {
        this.stopHeroRotation();
        this.heroIndex = (this.heroIndex + 1) % this.heroMovies.length;
        this.updateHeroUI();
        this.startHeroRotation();
    }

    updateHeroUI() {
        const container = document.getElementById('hero-banner-container');
        if (container) {
            container.innerHTML = this.getHeroBannerHtml();
            if (window.lucide) window.lucide.createIcons();
            this.setupHeroEvents();
        }
    }
}

// Initialization bootstrap
document.addEventListener('DOMContentLoaded', () => {
    window.router = new Router();
    window.searchManager = Search;
    window.filterManager = Filter;

    // Load Modules
    Theme.init();
    Search.init();

    // Debounced Navbar Search bar
    const searchInput = document.getElementById('searchInput');
    let searchTimeout;
    if (searchInput) {
        searchInput.addEventListener('input', (e) => {
            clearTimeout(searchTimeout);
            const query = e.target.value.trim();
            Search.showSuggestions(query);
            
            searchTimeout = setTimeout(() => {
                window.router.searchQuery = query;
                if (query && window.router.currentView !== 'home') {
                    window.router.navigate('home');
                } else {
                    window.router.render();
                }
            }, 500);
        });

        // Trigger search on Enter
        searchInput.addEventListener('keydown', (e) => {
            if (e.key === 'Enter') {
                clearTimeout(searchTimeout);
                const query = searchInput.value.trim();
                window.router.searchQuery = query;
                Search.showSuggestions(''); // hide overlay
                if (window.router.currentView !== 'home') {
                    window.router.navigate('home');
                } else {
                    window.router.render();
                }
            }
        });
    }

    // Bind Search Button and click events
    const searchIconBtn = document.getElementById('searchIconBtn');
    if (searchIconBtn && searchInput) {
        searchIconBtn.addEventListener('click', () => {
            const query = searchInput.value.trim();
            window.router.searchQuery = query;
            if (window.router.currentView !== 'home') {
                window.router.navigate('home');
            } else {
                window.router.render();
            }
        });
    }

    // Scroll Navbar Transition
    window.addEventListener('scroll', () => {
        const nav = document.querySelector('.navbar');
        if (nav) {
            if (window.scrollY > 50) {
                nav.classList.add('nav-scrolled');
            } else {
                nav.classList.remove('nav-scrolled');
            }
        }
    });

    // ── Hamburger / Mobile Drawer ──────────────────────────────────────
    const hamburgerBtn = document.getElementById('hamburgerBtn');
    const mobileDrawer = document.getElementById('mobileDrawer');
    const mobileOverlay = document.getElementById('mobileMenuOverlay');
    const closeDrawerBtn = document.getElementById('closeDrawerBtn');

    function openMobileMenu() {
        mobileDrawer?.classList.add('open');
        mobileOverlay?.classList.add('open');
        hamburgerBtn?.classList.add('open');
        hamburgerBtn?.setAttribute('aria-expanded', 'true');
        document.body.style.overflow = 'hidden';
    }

    function closeMobileMenu() {
        mobileDrawer?.classList.remove('open');
        mobileOverlay?.classList.remove('open');
        hamburgerBtn?.classList.remove('open');
        hamburgerBtn?.setAttribute('aria-expanded', 'false');
        document.body.style.overflow = '';
    }

    // Expose globally for inline onclick in drawer items
    window.closeMobileMenu = closeMobileMenu;

    hamburgerBtn?.addEventListener('click', () => {
        if (mobileDrawer?.classList.contains('open')) {
            closeMobileMenu();
        } else {
            openMobileMenu();
        }
    });

    closeDrawerBtn?.addEventListener('click', closeMobileMenu);
    mobileOverlay?.addEventListener('click', closeMobileMenu);

    // Sync mobile theme toggle with main theme toggle
    const mobileThemeToggle = document.getElementById('mobileThemeToggle');
    const mobileThemeLabel = document.getElementById('mobileThemeLabel');
    const mobileThemeIcon = document.getElementById('mobileThemeIcon');

    if (mobileThemeToggle) {
        mobileThemeToggle.addEventListener('click', () => {
            document.getElementById('themeToggle')?.click();
            // Sync label after theme switch
            setTimeout(() => {
                const isLight = document.body.classList.contains('light-theme');
                if (mobileThemeLabel) mobileThemeLabel.textContent = isLight ? 'Mode Gelap' : 'Mode Terang';
                if (mobileThemeIcon) {
                    mobileThemeIcon.setAttribute('data-lucide', isLight ? 'moon' : 'sun');
                    if (window.lucide) window.lucide.createIcons();
                }
            }, 50);
        });
    }

    // ── Mobile Search sync ─────────────────────────────────────────────
    const mobileSearchInput = document.getElementById('mobileSearchInput');
    if (mobileSearchInput && searchInput) {
        mobileSearchInput.addEventListener('input', () => {
            searchInput.value = mobileSearchInput.value;
            searchInput.dispatchEvent(new Event('input'));
        });
        mobileSearchInput.addEventListener('keydown', (e) => {
            if (e.key === 'Enter') {
                searchInput.value = mobileSearchInput.value;
                searchInput.dispatchEvent(new KeyboardEvent('keydown', { key: 'Enter', bubbles: true }));
            }
        });
    }

    // Boot router
    window.router.render();
});
