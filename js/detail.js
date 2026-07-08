/**
 * detail.js
 * Handles rendering of the detailed movie view.
 */
import { API } from './api.js';
import { UI } from './ui.js';
import { getImageUrl } from './config.js';
import { Storage } from './storage.js';
import { Slider } from './slider.js';

export const Detail = {
    render: async (container, id) => {
        container.innerHTML = UI.getSkeletonHeroHtml() + UI.getSkeletonCardsHtml(4);

        const movie = await API.getMovieDetails(id);
        
        if (!movie) {
            window.router.navigate('home');
            UI.showToast('Failed to load movie details', 'error');
            return;
        }

        const isWishlisted = Storage.getWishlist().has(movie.id);
        const movieJson = encodeURIComponent(JSON.stringify(movie));
        
        // Trailer Embed
        let trailerEmbed = '';
        if (movie.trailer_id) {
            trailerEmbed = `
                <div class="detail-trailer-container">
                    <h3>Official Trailer</h3>
                    <div class="video-wrapper">
                        <iframe src="https://www.youtube.com/embed/${movie.trailer_id}" frameborder="0" allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture" allowfullscreen></iframe>
                    </div>
                </div>
            `;
        }

        // Recommendations
        const recommendations = await API.getRecommendations(id);
        let recommendationsHtml = '';
        if (recommendations.length > 0) {
            recommendationsHtml = Slider.createSliderHtml('Recommended For You', recommendations);
        }

        container.innerHTML = `
            <button class="btn-primary back-btn" onclick="window.router.navigate('home')" style="margin-bottom: 2rem; background: var(--bg-secondary); color: var(--text-primary);">
                <i data-lucide="chevron-left"></i> Back to Catalog
            </button>
            
            <div class="detail-view animate-fade-in">
                <div class="detail-backdrop-wrapper">
                    <img src="${getImageUrl(movie.backdrop_path, 'original')}" class="detail-backdrop" alt="${movie.title}" onerror="this.style.display='none'">
                    <div class="backdrop-gradient"></div>
                </div>

                <div class="detail-content-grid">
                    <div class="detail-poster-column">
                        <div class="detail-poster-wrapper" style="position: relative; overflow: hidden; border-radius: var(--radius);">
                            <img src="${getImageUrl(movie.poster_path)}" class="detail-poster" alt="${movie.title}" onerror="this.src='https://via.placeholder.com/500x750?text=No+Poster'">
                        </div>
                    </div>
                    <div class="detail-info-column">
                        <h1 class="detail-title">${movie.title}</h1>
                        
                        <div class="detail-meta">
                            <span class="rating">
                                <i data-lucide="star" style="width:16px;height:16px;fill:currentColor"></i>
                                ${movie.rating}
                            </span>
                            <span>${movie.release_date}</span>
                            <span>${movie.runtime ? movie.runtime + ' min' : 'N/A'}</span>
                            <span>Pop: ${movie.popularity ? movie.popularity.toFixed(0) : 'N/A'}</span>
                        </div>
                        
                        <div class="genres">
                            ${movie.genres.map(g => `<span class="genre-tag">${g}</span>`).join('')}
                        </div>
                        
                        <p class="detail-overview">${movie.overview}</p>
                        
                        <div class="detail-metadata-list">
                            <div><strong>Director:</strong> <span>${movie.director}</span></div>
                            <div><strong>Cast:</strong> <span>${movie.cast.length > 0 ? movie.cast.join(', ') : 'Unknown'}</span></div>
                            <div><strong>Production:</strong> <span>${movie.production}</span></div>
                        </div>

                        <div class="detail-actions">
                            <!-- Wishlist button removed -->
                        </div>
                    </div>
                </div>

                ${trailerEmbed}
                
                <div class="detail-recommendations-wrapper">
                    ${recommendationsHtml}
                </div>
            </div>
        `;
        
        if (window.lucide) window.lucide.createIcons();
        Slider.init();
    }
};
export default Detail;
