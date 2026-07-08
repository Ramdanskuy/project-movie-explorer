/**
 * theme.js
 * Theme management logic.
 */
import { Storage } from './storage.js';

export const Theme = {
    init: () => {
        const theme = Storage.getTheme();
        document.body.className = `${theme}-theme`;
        Theme.updateToggleUI(theme);

        const themeToggle = document.getElementById('themeToggle');
        if (themeToggle) {
            themeToggle.addEventListener('click', () => {
                const current = Storage.getTheme();
                const newTheme = current === 'dark' ? 'light' : 'dark';
                Storage.setTheme(newTheme);
                document.body.className = `${newTheme}-theme`;
                Theme.updateToggleUI(newTheme);
            });
        }
    },

    updateToggleUI: (theme) => {
        const themeIcon = document.getElementById('themeIcon');
        if (themeIcon) {
            themeIcon.setAttribute('data-lucide', theme === 'dark' ? 'sun' : 'moon');
            if (window.lucide) window.lucide.createIcons();
        }
    }
};
