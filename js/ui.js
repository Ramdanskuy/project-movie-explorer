/**
 * ui.js
 * Handles UI helper rendering (movie cards, skeletons, toasts, empty states).
 */
import { getImageUrl } from './config.js';
import { Storage } from './storage.js';

export const UI = {
    getSpinnerHtml: () => `
        <div class="spinner-container">
            <div class="spinner"></div>
        </div>
    `,

    getSkeletonCardsHtml: (count = 6) => {
        let html = '<div class="movie-grid">';
        for (let i = 0; i < count; i++) {
            html += `
                <div class="skeleton-card">
                    <div class="skeleton-image skeleton-shimmer"></div>
                    <div class="skeleton-title skeleton-shimmer"></div>
                    <div class="skeleton-meta skeleton-shimmer"></div>
                </div>
            `;
        }
        html += '</div>';
        return html;
    },

    getSkeletonHeroHtml: () => `
        <div class="skeleton-hero skeleton-shimmer">
            <div class="skeleton-hero-content">
                <div class="skeleton-hero-title skeleton-shimmer"></div>
                <div class="skeleton-hero-text skeleton-shimmer"></div>
                <div class="skeleton-hero-buttons skeleton-shimmer"></div>
            </div>
        </div>
    `,

    getEmptyStateHtml: (type) => {
        const configs = {
            search: {
                icon: 'search-x',
                title: 'No Search Results Found',
                msg: 'Try checking your spelling or search for something else.'
            },
            wishlist: {
                icon: 'heart-off',
                title: 'Your Wishlist is Empty',
                msg: 'Add some movies to your wishlist from the home screen.'
            },
            internet: {
                icon: 'wifi-off',
                title: 'No Internet Connection',
                msg: 'Please check your connection and try again.'
            },
            error: {
                icon: 'alert-triangle',
                title: 'Oops! API Error occurred',
                msg: 'We could not fetch data from the server. Try again later.'
            },
            empty: {
                icon: 'clapperboard',
                title: 'No Movies Available',
                msg: 'There are no movies matching the criteria.'
            }
        };

        const config = configs[type] || configs.empty;

        return `
            <div class="empty-state animate-fade-in">
                <i data-lucide="${config.icon}"></i>
                <h3>${config.title}</h3>
                <p>${config.msg}</p>
            </div>
        `;
    },

    createMovieCard: (movie) => {
        return `
            <div class="movie-card" onclick="window.router.navigate('detail', ${movie.id})">
                <img src="${getImageUrl(movie.poster_path)}" class="movie-poster" alt="${movie.title}" loading="lazy" onerror="this.src='https://via.placeholder.com/500x750?text=No+Poster'">
                <div class="movie-info">
                    <div class="movie-title">${movie.title}</div>
                    <div class="movie-meta">
                        <span>${movie.year}</span>
                        <span class="rating">
                            <i data-lucide="star" style="width:14px;height:14px;fill:currentColor"></i>
                            ${movie.rating}
                        </span>
                    </div>
                </div>
            </div>
        `;
    },

    showToast: (message, type = 'info') => {
        let toastContainer = document.getElementById('toast-container');
        if (!toastContainer) {
            toastContainer = document.createElement('div');
            toastContainer.id = 'toast-container';
            document.body.appendChild(toastContainer);
        }

        const toast = document.createElement('div');
        toast.className = `toast toast-${type} animate-fade-in`;
        toast.innerHTML = `
            <span class="toast-message">${message}</span>
        `;
        
        toastContainer.appendChild(toast);
        
        setTimeout(() => {
            toast.style.opacity = '0';
            toast.style.transform = 'translateY(100%)';
            setTimeout(() => toast.remove(), 300);
        }, 3000);
    }
};
