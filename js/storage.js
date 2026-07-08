/**
 * storage.js
 * Handles all LocalStorage interactions for the app.
 */
import { CONFIG } from './config.js';

export const Storage = {
    // Generic
    get: (key, defaultValue = null) => {
        try {
            const item = localStorage.getItem(key);
            return item ? JSON.parse(item) : defaultValue;
        } catch (error) {
            console.error(`Error reading ${key} from localStorage`, error);
            return defaultValue;
        }
    },
    set: (key, value) => {
        try {
            localStorage.setItem(key, JSON.stringify(value));
        } catch (error) {
            console.error(`Error saving ${key} to localStorage`, error);
        }
    },
    remove: (key) => {
        localStorage.removeItem(key);
    },

    // Wishlist Logic
    getWishlist: () => {
        const wishlistArr = Storage.get(CONFIG.KEYS.WISHLIST, []);
        const map = new Map();
        wishlistArr.forEach(m => map.set(m.id, m));
        return map;
    },
    saveWishlist: (wishlistMap) => {
        Storage.set(CONFIG.KEYS.WISHLIST, Array.from(wishlistMap.values()));
    },
    
    // Theme
    getTheme: () => localStorage.getItem(CONFIG.KEYS.THEME) || 'dark',
    setTheme: (theme) => localStorage.setItem(CONFIG.KEYS.THEME, theme),

    // Recent Searches
    getRecentSearches: () => Storage.get(CONFIG.KEYS.RECENT_SEARCHES, []),
    saveRecentSearches: (searches) => Storage.set(CONFIG.KEYS.RECENT_SEARCHES, searches)
};
