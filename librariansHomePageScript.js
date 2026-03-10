document.addEventListener("DOMContentLoaded", () => {

    // ===== DOM ELEMENTS =====
    const bookList = document.getElementById("bookList");
    const profileForm = document.getElementById("profileForm");
    const passwordForm = document.getElementById("passwordForm");
    const searchInput = document.getElementById("searchInput");
    const paginationControls = document.getElementById("paginationControls");

    // ===== INITIALIZATION =====
    const userId = getCurrentUserId();
    if (!userId) window.location.href = 'login.html';
    
    initializeHeader();
    loadInitialData(userId);

    document.querySelectorAll('.toggle-password').forEach(icon => {
        icon.addEventListener('click', function(e) {
            const passwordContainer = this.closest('.password-container');
            const input = passwordContainer.querySelector('input');
            const type = input.getAttribute('type') === 'password' ? 'text' : 'password';
            input.setAttribute('type', type);
            this.classList.toggle('fa-eye');
            this.classList.toggle('fa-eye-slash');
        });
    });

    // ===== MAIN FUNCTIONS =====
    function initializeHeader() {
        const header = document.querySelector("header");
        let lastScrollTop = 0;

        window.addEventListener("scroll", () => {
            const scrollTop = window.pageYOffset || document.documentElement.scrollTop;
            header.classList.toggle("header-hidden", 
                scrollTop > lastScrollTop && scrollTop > 100
            );
            lastScrollTop = scrollTop;
        });
    }

    async function loadInitialData(userId) {
        try {
            await Promise.all([
                loadProfile(userId),
            ]);
        } catch (error) {
            console.error("Initialization failed:", error);
            alert("Failed to load initial data");
        }
    }

    // ===== USER MANAGEMENT =====
    async function loadProfile(userId) {
        try {
            const response = await fetch(`http://localhost:3000/users/${userId}`);
            if (!response.ok) throw new Error('Profile load failed');
            
            const user = await response.json();
            document.getElementById('firstName').value = user.firstName || '';
            document.getElementById('middleName').value = user.middleName || '';
            document.getElementById('lastName').value = user.lastName || '';
            document.getElementById('email').value = user.email || '';
        } catch (error) {
            console.error('Profile error:', error);
            alert('Failed to load profile');
        }
    }

    async function handleProfileSubmit(e) {
        e.preventDefault();
        if (!validateProfileForm()) return;

        const userId = getCurrentUserId();
        const formData = {
            firstName: document.getElementById('firstName').value,
            middleName: document.getElementById('middleName').value,
            lastName: document.getElementById('lastName').value,
            email: document.getElementById('email').value
        };

        try {
            const response = await fetch(`http://localhost:3000/users/${userId}`, {
                method: 'PUT',
                headers: {
                    'Content-Type': 'application/json',
                    'Authorization': `Bearer ${localStorage.getItem('authToken')}`
                },
                body: JSON.stringify(formData)
            });

            if (!response.ok) throw new Error('Profile update failed');
            alert('Profile updated!');
            hideModal('profile');
        } catch (error) {
            console.error('Profile update error:', error);
            alert(`Error: ${error.message}`);
        }
    }

    async function handlePasswordSubmit(e) {
        e.preventDefault();
        if (!validatePasswordForm()) return;

        const userId = getCurrentUserId();
        const formData = {
            currentPassword: document.getElementById('currentPassword').value,
            newPassword: document.getElementById('newPassword').value
        };

        try {
            const response = await fetch(`http://localhost:3000/users/${userId}/password`, {
                method: 'PUT',
                headers: {
                    'Content-Type': 'application/json',
                    'Authorization': `Bearer ${localStorage.getItem('authToken')}`
                },
                body: JSON.stringify(formData)
            });

            if (!response.ok) throw new Error('Password change failed');
            alert('Password updated!');
            hideModal('password');
        } catch (error) {
            console.error('Password change error:', error);
            alert(`Error: ${error.message}`);
        }
    }

    // ===== EVENT LISTENERS =====
    profileForm.addEventListener("submit", handleProfileSubmit);
    passwordForm.addEventListener("submit", handlePasswordSubmit);
});

// ===== UTILITY FUNCTIONS =====
function getCurrentUserId() {
    const token = localStorage.getItem('authToken');
    if (!token) return null;
    try {
        const decoded = jwt_decode(token);
        return decoded.userId;
    } catch (error) {
        console.error('Invalid token:', error);
        return null;
    }
}

function showModal(type) {
    document.getElementById(`${type}Modal`).classList.add('show');
    document.body.style.overflow = 'hidden';
}

function hideModal(type) {
    document.getElementById(`${type}Modal`).classList.remove('show');
    document.body.style.overflow = 'auto';
}

function logout() {
    localStorage.removeItem('authToken');
    window.location.href = 'login.html';
}

// ===== FORM VALIDATIONS =====
function validatePasswordForm() {
    const newPassword = document.getElementById('newPassword').value;
    const confirmPassword = document.getElementById('confirmPassword').value;
    
    if (newPassword !== confirmPassword) {
        alert('Passwords do not match!');
        return false;
    }
    
    if (newPassword.length < 8) {
        alert('Password must be at least 8 characters');
        return false;
    }
    
    return true;
}

function validateProfileForm() {
    const required = ['firstName', 'lastName', 'email'];
    let isValid = true;
    
    required.forEach(field => {
        if (!document.getElementById(field).value.trim()) {
            alert('Please fill all required fields');
            isValid = false;
        }
    });
    
    return isValid;
}