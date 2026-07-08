/**
 * search.js
 * Handles live search, search history, suggestions, and rendering results.
 */
import { API } from './api.js';
import { UI } from './ui.js';
import { Storage } from './storage.js';

export const Search = {
    init: () => {
        const searchInput = document.getElementById('searchInput');
        const searchSuggestions = document.getElementById('searchSuggestions');
        
        if (!searchInput || !searchSuggestions) return;

        // Show suggestions on focus
        searchInput.addEventListener('focus', () => {
            Search.showSuggestions(searchInput.value.trim());
        });

        // Hide suggestions when clicking outside
        document.addEventListener('click', (e) => {
            if (!searchInput.contains(e.target) && !searchSuggestions.contains(e.target)) {
                searchSuggestions.style.display = 'none';
            }
        });
    },

    showSuggestions: async (query) => {
        const searchSuggestions = document.getElementById('searchSuggestions');
        if (!searchSuggestions) return;

        if (!query) {
            // Show recent searches
            const recents = Storage.getRecentSearches();
            if (recents.length === 0) {
                searchSuggestions.style.display = 'none';
                return;
            }

            searchSuggestions.innerHTML = `
                <div class="suggestions-header">
                    <span>Recent Searches</span>
                    <button class="clear-history-btn" onclick="window.searchManager.clearHistory(event)">Clear All</button>
                </div>
                <div class="suggestions-list">
                    ${recents.map(r => `
                        <div class="suggestion-item" onclick="window.searchManager.selectQuery('${r}')">
                            <i data-lucide="clock" style="width:14px;height:14px;"></i>
                            <span>${r}</span>
                        </div>
                    `).join('')}
                </div>
            `;
            searchSuggestions.style.display = 'block';
            if (window.lucide) window.lucide.createIcons();
            return;
        }

        // Live suggestions
        try {
            const results = await API.searchMovies(query);
            const slice = results.slice(0, 5);

            if (slice.length === 0) {
                searchSuggestions.innerHTML = `
                    <div class="suggestion-no-results">No suggestions found</div>
                `;
            } else {
                searchSuggestions.innerHTML = `
                    <div class="suggestions-list">
                        ${slice.map(m => `
                            <div class="suggestion-item" onclick="window.router.navigate('detail', ${m.id})">
                                <i data-lucide="film" style="width:14px;height:14px;"></i>
                                <span>${Search.highlightMatch(m.title, query)}</span>
                            </div>
                        `).join('')}
                    </div>
                `;
            }
            searchSuggestions.style.display = 'block';
            if (window.lucide) window.lucide.createIcons();
        } catch (error) {
            searchSuggestions.style.display = 'none';
        }
    },

    selectQuery: (query) => {
        const searchInput = document.getElementById('searchInput');
        if (searchInput) {
            searchInput.value = query;
            window.router.searchQuery = query;
            window.router.navigate('home');
        }
    },

    clearHistory: (e) => {
        if (e) e.stopPropagation();
        Storage.saveRecentSearches([]);
        const searchSuggestions = document.getElementById('searchSuggestions');
        if (searchSuggestions) searchSuggestions.style.display = 'none';
        UI.showToast('Recent searches cleared', 'info');
    },

    saveToHistory: (query) => {
        if (!query) return;
        let recents = Storage.getRecentSearches();
        recents = recents.filter(r => r.toLowerCase() !== query.toLowerCase());
        recents.unshift(query);
        recents = recents.slice(0, 5); // Keep top 5
        Storage.saveRecentSearches(recents);
    },

    highlightMatch: (text, query) => {
        if (!query) return text;
        const regex = new RegExp(`(${query.replace(/[-\/\\^$*+?.()|[\]{}]/g, '\\$&')})`, 'gi');
        return text.replace(regex, '<span class="highlight">$1</span>');
    },

    render: async (container, query) => {
        container.innerHTML = UI.getSkeletonCardsHtml(6);
        
        // Add to history
        Search.saveToHistory(query);

        const movies = await API.searchMovies(query);
        
        let html = `<h2>Search Results for "${query}"</h2>`;
        
        if (movies.length === 0) {
            html += UI.getEmptyStateHtml('search');
        } else {
            html += `<div class="movie-grid animate-fade-in">`;
            movies.forEach(movie => {
                html += UI.createMovieCard(movie);
            });
            html += `</div>`;
        }
        
        container.innerHTML = html;
        if(window.lucide) window.lucide.createIcons();
    }
};
export default Search;
