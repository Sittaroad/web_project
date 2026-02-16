/**
 * Components Loader
 * ==================
 * โหลด header และ footer แบบ async
 */

document.addEventListener('DOMContentLoaded', async () => {
    await loadComponents();
    highlightCurrentPage();
    renderAuthActions();
});

/**
 * โหลด Header และ Footer components
 */
async function loadComponents() {
    try {
        // Load Header
        const headerPlaceholder = document.getElementById('header-placeholder');
        if (headerPlaceholder) {
            const headerResponse = await fetch('components/header.html');
            headerPlaceholder.innerHTML = await headerResponse.text();
        }

        // Load Footer
        const footerPlaceholder = document.getElementById('footer-placeholder');
        if (footerPlaceholder) {
            const footerResponse = await fetch('components/footer.html');
            footerPlaceholder.innerHTML = await footerResponse.text();
        }
    } catch (error) {
        console.error('Error loading components:', error);
    }
}

/**
 * Highlight current page in navigation
 */
function highlightCurrentPage() {
    const currentPage = window.location.pathname.split('/').pop() || 'index.html';
    const pageName = currentPage.replace('.html', '') || 'index';
    
    setTimeout(() => {
        const navLinks = document.querySelectorAll('.nav-link');
        navLinks.forEach(link => {
            if (link.dataset.page === pageName) {
                link.classList.add('active');
            }
        });
    }, 100);
}

/**
 * Toggle mobile menu
 */
function toggleMenu() {
    const nav = document.getElementById('nav-menu');
    nav.classList.toggle('active');
}

const AUTH_STORAGE_KEY = 'ergonomics_user';

function getCurrentUser() {
    try {
        return JSON.parse(localStorage.getItem(AUTH_STORAGE_KEY));
    } catch (error) {
        console.warn('Failed to parse user from localStorage:', error);
        return null;
    }
}

function setCurrentUser(user) {
    if (!user) {
        localStorage.removeItem(AUTH_STORAGE_KEY);
        return;
    }
    localStorage.setItem(AUTH_STORAGE_KEY, JSON.stringify(user));
}

function logoutUser() {
    setCurrentUser(null);
    renderAuthActions();
    window.dispatchEvent(new CustomEvent('auth-changed', { detail: { user: null } }));
}

function renderAuthActions() {
    const authContainer = document.getElementById('auth-actions');
    if (!authContainer) return;

    const user = getCurrentUser();

    if (user) {
        authContainer.innerHTML = `
            <div class="auth-user-chip">
                <i class="fas fa-user-check"></i>
                <span>${user.name || user.email}</span>
                <button class="auth-logout-btn" onclick="logoutUser()">ออกจากระบบ</button>
            </div>
        `;
        return;
    }

    authContainer.innerHTML = `
        <a href="auth.html" class="btn btn-secondary btn-sm auth-link-btn">
            <i class="fas fa-right-to-bracket"></i> Login / Register
        </a>
    `;
}

window.getCurrentUser = getCurrentUser;
window.setCurrentUser = setCurrentUser;
window.logoutUser = logoutUser;
window.renderAuthActions = renderAuthActions;
