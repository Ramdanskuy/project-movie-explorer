/**
 * filter.js
 * Handles category pills, advanced filtering, and sorting.
 */
import { API } from './api.js';
import { UI } from './ui.js';

// TMDB Genre ID mapping
export const GENRE_IDS = {
    "All": "All",
    "Action": "28",
    "Sci-Fi": "878",
    "Drama": "18",
    "Thriller": "53",
    "Crime": "80",
    "Horror": "27",
    "Romance": "10749",
    "Comedy": "35",
    "Adventure": "12",
    "History": "36",
    "Music": "10402",
    "Mystery": "9648"
};

export const Filter = {
    state: {
        genre: 'All',
        sort_by: 'popularity.desc'
    },

    renderFilters: (container) => {
        // Render category pills
        const pillsHtml = Object.keys(GENRE_IDS).map(g => `
            <button class="pill-chip ${Filter.state.genre === g ? 'active' : ''}" 
                    onclick="window.filterManager.selectCategory('${g}')">
                ${g}
            </button>
        `).join('');

        const filterPanelHtml = `
            <div class="category-pills-container">
                <div class="category-pills-track">
                    ${pillsHtml}
                </div>
                <div class="filter-controls-group">
                    <select id="sortSelector" onchange="window.filterManager.updateFilter('sort_by', this.value)" aria-label="Sort Movies">
                        <option value="popularity.desc" ${Filter.state.sort_by === 'popularity.desc' ? 'selected' : ''}>Most Popular</option>
                        <option value="vote_average.desc" ${Filter.state.sort_by === 'vote_average.desc' ? 'selected' : ''}>Highest Rated</option>
                        <option value="primary_release_date.desc" ${Filter.state.sort_by === 'primary_release_date.desc' ? 'selected' : ''}>Newest First</option>
                    </select>
                </div>
            </div>
            
            <div id="filterResults" class="movie-grid animate-fade-in"></div>
        `;
        container.innerHTML = filterPanelHtml;
        Filter.applyFilters();
    },

    selectCategory: (genre) => {
        Filter.state.genre = genre;
        // Re-render filters component inside its wrapper to preserve Hero banner
        const filterWrapper = document.getElementById('filter-wrapper');
        Filter.renderFilters(filterWrapper || document.getElementById('app-content'));
    },

    updateFilter: (key, value) => {
        Filter.state[key] = value;
        Filter.applyFilters();
    },

    applyFilters: async () => {
        const resultsContainer = document.getElementById('filterResults');
        if (!resultsContainer) return;

        resultsContainer.innerHTML = UI.getSkeletonCardsHtml(6);

        const apiFilters = {
            genre: GENRE_IDS[Filter.state.genre],
            sort_by: Filter.state.sort_by
        };

        const movies = await API.discoverMovies(apiFilters);
        
        if (movies.length === 0) {
            resultsContainer.innerHTML = UI.getEmptyStateHtml('empty');
        } else {
            resultsContainer.innerHTML = movies.map(m => UI.createMovieCard(m)).join('');
        }
        if (window.lucide) window.lucide.createIcons();
    }
};
