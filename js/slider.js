/**
 * slider.js
 * Handles horizontal slider layout and scroll interactions (Netflix style).
 */
import { UI } from './ui.js';

export const Slider = {
    createSliderHtml: (title, movies) => {
        if (!movies || movies.length === 0) return '';
        
        const cardsHtml = movies.map(movie => UI.createMovieCard(movie)).join('');
        
        return `
            <div class="slider-section">
                <h2>${title}</h2>
                <div class="slider-wrapper">
                    <button class="slider-arrow arrow-left" aria-label="Scroll Left">
                        <i data-lucide="chevron-left"></i>
                    </button>
                    <div class="slider-track">
                        ${cardsHtml}
                    </div>
                    <button class="slider-arrow arrow-right" aria-label="Scroll Right">
                        <i data-lucide="chevron-right"></i>
                    </button>
                </div>
            </div>
        `;
    },

    init: () => {
        const wrappers = document.querySelectorAll('.slider-wrapper');
        wrappers.forEach(wrapper => {
            const track = wrapper.querySelector('.slider-track');
            const leftArrow = wrapper.querySelector('.arrow-left');
            const rightArrow = wrapper.querySelector('.arrow-right');
            
            if (!track || !leftArrow || !rightArrow) return;

            // Scroll action
            const getScrollAmount = () => track.clientWidth * 0.75;
            
            leftArrow.addEventListener('click', () => {
                track.scrollBy({ left: -getScrollAmount(), behavior: 'smooth' });
            });

            rightArrow.addEventListener('click', () => {
                track.scrollBy({ left: getScrollAmount(), behavior: 'smooth' });
            });

            // Toggle arrow visibility based on scroll position
            const toggleArrows = () => {
                const isAtStart = track.scrollLeft <= 5;
                const isAtEnd = track.scrollLeft + track.clientWidth >= track.scrollWidth - 5;
                
                leftArrow.style.opacity = isAtStart ? '0' : '1';
                leftArrow.style.pointerEvents = isAtStart ? 'none' : 'auto';

                rightArrow.style.opacity = isAtEnd ? '0' : '1';
                rightArrow.style.pointerEvents = isAtEnd ? 'none' : 'auto';
            };

            track.addEventListener('scroll', toggleArrows);
            window.addEventListener('resize', toggleArrows);
            setTimeout(toggleArrows, 100); // Initial check

            // Mouse wheel horizontal scroll
            track.addEventListener('wheel', (e) => {
                if (e.deltaY !== 0) {
                    e.preventDefault();
                    track.scrollBy({ left: e.deltaY * 3, behavior: 'auto' });
                }
            }, { passive: false });

            // Drag to scroll / Swipe
            let isDown = false;
            let startX;
            let scrollLeft;

            const startDrag = (e) => {
                isDown = true;
                track.classList.add('active-drag');
                startX = (e.pageX || e.touches[0].pageX) - track.offsetLeft;
                scrollLeft = track.scrollLeft;
            };

            const endDrag = () => {
                isDown = false;
                track.classList.remove('active-drag');
            };

            const moveDrag = (e) => {
                if (!isDown) return;
                e.preventDefault();
                const x = (e.pageX || e.touches[0].pageX) - track.offsetLeft;
                const walk = (x - startX) * 2; // Scroll multiplier
                track.scrollLeft = scrollLeft - walk;
            };

            track.addEventListener('mousedown', startDrag);
            track.addEventListener('mouseleave', endDrag);
            track.addEventListener('mouseup', endDrag);
            track.addEventListener('mousemove', moveDrag);

            track.addEventListener('touchstart', startDrag, { passive: true });
            track.addEventListener('touchend', endDrag, { passive: true });
            track.addEventListener('touchmove', moveDrag, { passive: true });
        });
    }
};
