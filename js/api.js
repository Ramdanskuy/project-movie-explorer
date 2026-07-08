/**
 * api.js
 * Centralized fetch functions for TMDB API with cache and retry handling.
 */
import { CONFIG, formatYear, formatRating } from './config.js';

const cache = new Map();

async function fetchWithRetry(url, options = {}, retries = 3, backoff = 1000) {
    try {
        const response = await fetch(url, options);
        if (!response.ok) {
            if (response.status >= 500 && retries > 0) {
                await new Promise(resolve => setTimeout(resolve, backoff));
                return fetchWithRetry(url, options, retries - 1, backoff * 2);
            }
            throw new Error(`API Error: ${response.status} ${response.statusText}`);
        }
        return await response.json();
    } catch (error) {
        if (retries > 0) {
            await new Promise(resolve => setTimeout(resolve, backoff));
            return fetchWithRetry(url, options, retries - 1, backoff * 2);
        }
        throw error;
    }
}

async function fetchFromTMDB(endpoint, useCache = true) {
    const url = `${CONFIG.TMDB_BASE_URL}${endpoint}`;

    if (useCache && cache.has(url)) {
        return cache.get(url);
    }

    const options = {
        method: 'GET',
        headers: {
            accept: 'application/json',
            Authorization: `Bearer ${CONFIG.TMDB_TOKEN}`
        }
    };

    try {
        const data = await fetchWithRetry(url, options);
        if (useCache) {
            cache.set(url, data);
        }
        return data;
    } catch (error) {
        console.error(`Fetch failed for ${endpoint}:`, error);
        throw error;
    }
}

const formatMovieResponse = (m) => ({
    id: m.id,
    title: m.title || m.original_title,
    poster_path: m.poster_path,
    backdrop_path: m.backdrop_path,
    rating: formatRating(m.vote_average),
    year: formatYear(m.release_date),
    overview: m.overview,
    popularity: m.popularity
});

export const API = {
    getTrendingMovies: async () => {
        try {
            const data = await fetchFromTMDB('/trending/movie/day?language=en-US');
            return data.results.map(formatMovieResponse);
        } catch (e) {
            return [];
        }
    },

    getPopularMovies: async () => {
        try {
            const data = await fetchFromTMDB('/movie/popular?language=en-US&page=1');
            return data.results.map(formatMovieResponse);
        } catch (e) {
            return [];
        }
    },

    getTopRatedMovies: async () => {
        try {
            const data = await fetchFromTMDB('/movie/top_rated?language=en-US&page=1');
            return data.results.map(formatMovieResponse);
        } catch (e) {
            return [];
        }
    },

    getUpcomingMovies: async () => {
        try {
            const data = await fetchFromTMDB('/movie/upcoming?language=en-US&page=1');
            return data.results.map(formatMovieResponse);
        } catch (e) {
            return [];
        }
    },

    getRecommendations: async (movieId) => {
        try {
            const data = await fetchFromTMDB(`/movie/${movieId}/recommendations?language=en-US&page=1`);
            return data.results.map(formatMovieResponse);
        } catch (e) {
            return [];
        }
    },

    searchMovies: async (query) => {
        try {
            const data = await fetchFromTMDB(`/search/movie?query=${encodeURIComponent(query)}&include_adult=false&language=en-US&page=1`);
            return data.results.map(formatMovieResponse);
        } catch (e) {
            return [];
        }
    },

    discoverMovies: async (filters = {}) => {
        // Build query params for discover
        let params = [];
        params.push('language=en-US');
        params.push('include_adult=false');
        params.push('page=1');

        if (filters.genre && filters.genre !== 'All') {
            params.push(`with_genres=${filters.genre}`);
        }
        if (filters.year) {
            params.push(`primary_release_year=${filters.year}`);
        }
        if (filters.rating) {
            params.push(`vote_average.gte=${filters.rating}`);
        }
        if (filters.language) {
            params.push(`with_original_language=${filters.language}`);
        }
        if (filters.sort_by) {
            params.push(`sort_by=${filters.sort_by}`);
        }

        const endpoint = `/discover/movie?${params.join('&')}`;
        try {
            const data = await fetchFromTMDB(endpoint);
            return data.results.map(formatMovieResponse);
        } catch (e) {
            return [];
        }
    },

    getMovieDetails: async (id) => {
        try {
            const [details, credits, videos] = await Promise.all([
                fetchFromTMDB(`/movie/${id}?language=en-US`),
                fetchFromTMDB(`/movie/${id}/credits?language=en-US`),
                fetchFromTMDB(`/movie/${id}/videos?language=en-US`)
            ]);

            const director = credits.crew.find(member => member.job === 'Director')?.name || 'Unknown';
            const cast = credits.cast.slice(0, 5).map(member => member.name);
            const production = details.production_companies?.slice(0, 2).map(c => c.name).join(', ') || 'Unknown';
            const trailer = videos.results.find(v => v.type === 'Trailer' && v.site === 'YouTube')?.key;

            return {
                ...formatMovieResponse(details),
                runtime: details.runtime,
                genres: details.genres ? details.genres.map(g => g.name) : [],
                director,
                cast,
                production,
                trailer_id: trailer,
                release_date: details.release_date || 'N/A'
            };
        } catch (e) {
            return null;
        }
    }
};
