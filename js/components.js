/**
 * Components Loader
 * ==================
 * โหลด header และ footer แบบ async
 */

document.addEventListener('DOMContentLoaded', async () => {
    await loadComponents();
    highlightCurrentPage();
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
