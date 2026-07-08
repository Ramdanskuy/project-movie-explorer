/**
 * config.js
 * App configuration, API keys, endpoints, and shared utilities.
 */

export const CONFIG = {
    TMDB_TOKEN: "eyJhbGciOiJIUzI1NiJ9.eyJhdWQiOiI4OWI4MWNmZTAwNjMxNTFmZmQyZTc5ZjA2N2Q4NzA3YSIsIm5iZiI6MTc4MzUwMzA0MS4zNjA5OTk4LCJzdWIiOiI2YTRlMThjMTUwMTBkMDQ3YTkyNGE3NjAiLCJzY29wZXMiOlsiYXBpX3JlYWQiXSwidmVyc2lvbiI6MX0.CtokJE1jNyoRs5V15TV7WXnazOaSpkohl_uiDRgq8Uw",
    TMDB_BASE_URL: "https://api.themoviedb.org/3",
    TMDB_IMAGE_BASE: "https://image.tmdb.org/t/p/",
    DEBOUNCE_DELAY: 400,
    KEYS: {
        THEME: 'theme_pref',
        WISHLIST: 'wishlist_pref',
        RECENT_SEARCHES: 'recent_searches_pref'
    }
};

/**
 * Get full image URL from TMDB path
 */
export function getImageUrl(path, size = 'w500') {
    return path ? `${CONFIG.TMDB_IMAGE_BASE}${size}${path}` : 'https://via.placeholder.com/500x750?text=No+Poster';
}

/**
 * Debounce a function call
 */
export function debounce(func, delay = CONFIG.DEBOUNCE_DELAY) {
    let timeoutId;
    return (...args) => {
        if (timeoutId) clearTimeout(timeoutId);
        timeoutId = setTimeout(() => func.apply(null, args), delay);
    };
}

/**
 * Format date to year
 */
export function formatYear(dateString) {
    if (!dateString) return 'N/A';
    return dateString.substring(0, 4);
}

/**
 * Format rating
 */
export function formatRating(rating) {
    return rating ? rating.toFixed(1) : 'N/A';
}
