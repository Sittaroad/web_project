const AUTH_API_BASE_URL = window.BACKEND_API_URL || 'https://YOUR_BACKEND_URL.onrender.com';

let currentTab = 'login';

function switchAuthTab(tab) {
    currentTab = tab;

    const loginTab = document.getElementById('tab-login');
    const registerTab = document.getElementById('tab-register');
    const loginForm = document.getElementById('login-form');
    const registerForm = document.getElementById('register-form');
    const status = document.getElementById('auth-status');

    const isLogin = tab === 'login';

    loginTab.classList.toggle('active', isLogin);
    registerTab.classList.toggle('active', !isLogin);
    loginForm.classList.toggle('hidden', !isLogin);
    registerForm.classList.toggle('hidden', isLogin);

    status.textContent = '';
    status.className = 'auth-status';
}

function getErrorMessage(error, fallback = 'เกิดข้อผิดพลาดในการเชื่อมต่อ') {
    if (!error) return fallback;

    if (typeof error === 'string') return error;

    if (error.detail) {
        if (typeof error.detail === 'string') return error.detail;
        if (Array.isArray(error.detail) && error.detail.length > 0) {
            return error.detail[0].msg || fallback;
        }
    }

    return error.message || fallback;
}

function setStatus(message, type = 'info') {
    const status = document.getElementById('auth-status');
    if (!status) return;

    status.textContent = message;
    status.className = `auth-status auth-status-${type}`;
}

async function requestAuth(endpoint, payload) {
    const response = await fetch(`${AUTH_API_BASE_URL}${endpoint}`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload)
    });

    const data = await response.json();

    if (!response.ok) {
        throw new Error(getErrorMessage(data, 'คำขอล้มเหลว'));
    }

    return data;
}

function setSubmitting(formId, isSubmitting) {
    const form = document.getElementById(formId);
    if (!form) return;

    const submitBtn = form.querySelector('button[type="submit"]');
    if (!submitBtn) return;

    submitBtn.disabled = isSubmitting;
}

async function handleLogin(event) {
    event.preventDefault();
    setSubmitting('login-form', true);

    const email = document.getElementById('login-email').value.trim();
    const password = document.getElementById('login-password').value;

    try {
        const data = await requestAuth('/api/auth/login', { email, password });

        window.setCurrentUser(data.user);
        window.renderAuthActions();
        window.dispatchEvent(new CustomEvent('auth-changed', { detail: { user: data.user } }));

        setStatus('เข้าสู่ระบบสำเร็จ', 'success');
        window.showNotification('เข้าสู่ระบบสำเร็จ', 'success');

        setTimeout(() => {
            window.location.href = 'index.html';
        }, 800);
    } catch (error) {
        const message = getErrorMessage(error, 'เข้าสู่ระบบไม่สำเร็จ');
        setStatus(message, 'error');
        window.showNotification(message, 'error');
    } finally {
        setSubmitting('login-form', false);
    }
}

async function handleRegister(event) {
    event.preventDefault();
    setSubmitting('register-form', true);

    const name = document.getElementById('register-name').value.trim();
    const email = document.getElementById('register-email').value.trim();
    const password = document.getElementById('register-password').value;

    try {
        const data = await requestAuth('/api/auth/register', { name, email, password });

        window.setCurrentUser(data.user);
        window.renderAuthActions();
        window.dispatchEvent(new CustomEvent('auth-changed', { detail: { user: data.user } }));

        setStatus('สมัครสมาชิกสำเร็จ และเข้าสู่ระบบแล้ว', 'success');
        window.showNotification('สมัครสมาชิกสำเร็จ', 'success');

        setTimeout(() => {
            window.location.href = 'index.html';
        }, 800);
    } catch (error) {
        const message = getErrorMessage(error, 'สมัครสมาชิกไม่สำเร็จ');
        setStatus(message, 'error');
        window.showNotification(message, 'error');
    } finally {
        setSubmitting('register-form', false);
    }
}

function initAuthPage() {
    const loginForm = document.getElementById('login-form');
    const registerForm = document.getElementById('register-form');

    if (!loginForm || !registerForm) return;

    loginForm.addEventListener('submit', handleLogin);
    registerForm.addEventListener('submit', handleRegister);

    const user = window.getCurrentUser();
    if (user) {
        setStatus(`เข้าสู่ระบบแล้ว: ${user.name || user.email}`, 'success');
    }
}

document.addEventListener('DOMContentLoaded', initAuthPage);

window.switchAuthTab = switchAuthTab;
