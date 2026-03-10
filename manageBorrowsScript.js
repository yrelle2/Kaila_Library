document.addEventListener("DOMContentLoaded", () => {
    loadBorrows('active');

    // ===== DOM ELEMENTS =====
    const profileForm = document.getElementById("profileForm");
    const passwordForm = document.getElementById("passwordForm");

    // ===== INITIALIZATION =====
    const userId = getCurrentUserId();
    if (!userId) window.location.href = 'login.html';

    initializeHeader();
    loadInitialData(userId);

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
    // Handle new borrow form
    document.getElementById('newBorrowForm').addEventListener('submit', async (e) => {
        e.preventDefault();
        
        const userId = document.getElementById('userId').value;
        const bookId = document.getElementById('bookId').value;

        try {
            const response = await fetch('http://localhost:3000/borrows', {
                method: 'POST',
                headers: {
                    'Content-Type': 'application/json',
                    'Authorization': `Bearer ${localStorage.getItem('authToken')}`
                },
                body: JSON.stringify({ userId, bookId })
            });

            if (!response.ok) {
                const error = await response.json();
                throw new Error(error.error);
            }

            alert('Borrow record created successfully!');
            loadBorrows('active');
        } catch (error) {
            alert(`Error: ${error.message}`);
        }
  
});

async function loadBorrows(filter = 'all') {
    try {
        const response = await fetch(`http://localhost:3000/borrows`, {
            headers: {
                'Authorization': `Bearer ${localStorage.getItem('authToken')}`
            }
        });
        
        if (!response.ok) throw new Error('Failed to load borrows');
        
        const borrows = await response.json();
        console.log('Received borrows:', borrows); // Add this for debugging
        renderBorrows(borrows, filter);
    } catch (error) {
        console.error('Error loading borrows:', error);
        alert(error.message);
    }
}

function renderBorrows(borrows, filter) {
    const container = document.getElementById('borrowsList');
    const now = new Date();
    
    const filtered = borrows.filter(borrow => {
        if (filter === 'active') return !borrow.returned;
        if (filter === 'overdue') return !borrow.returned && new Date(borrow.dueDate) < now;
        return true;
    });

    const html = `
        <table>
            <thead>
                <tr>
                    <th>User Name</th>
                    <th>Book Title</th>
                    <th>Borrow Date</th>
                    <th>Due Date</th>
                    <th>Status</th>
                    <th>Actions</th>
                </tr>
            </thead>
            <tbody>
                ${filtered.map(borrow => `
                    <tr class="${!borrow.returned && new Date(borrow.dueDate) < now ? 'overdue' : ''}">
                        <td>${borrow.user.firstName} ${borrow.user.lastName}</td>
                        <td>${borrow.book.title}</td>
                        <td>${new Date(borrow.borrowDate).toLocaleDateString()}</td>
                        <td>${new Date(borrow.dueDate).toLocaleDateString()}</td>
                        <td>${borrow.returned ? 
                            'Returned' : 
                            `Active ${new Date(borrow.dueDate) < now ? '(Overdue)' : ''}`}
                        </td>
                        <td>
                            ${!borrow.returned ? 
                                `<button onclick="returnBook('${borrow._id}')">Mark Returned</button>` : 
                                `Fine: $${borrow.fine}`}
                        </td>
                    </tr>
                `).join('')}
            </tbody>
        </table>
    `;

    container.innerHTML = html;
}

async function returnBook(borrowId) {
    try {
        if (!confirm('Mark this book as returned?')) return;
        
        const response = await fetch(`http://localhost:3000/borrows/${borrowId}/return`, {
            method: 'PUT',
            headers: {
                'Authorization': `Bearer ${localStorage.getItem('authToken')}`
            }
        });

        const result = await response.json();
        
        if (!response.ok) {
            throw new Error(result.error || 'Unknown error');
        }

        alert(`Success: ${result.message} ${result.fine > 0 ? `(Fine: $${result.fine})` : ''}`);
        loadBorrows('active');
        
    } catch (error) {
        console.error('Return Failed:', {
            error,
            borrowId
        });
        alert(`Failed to return book: ${error.message}`);
    }
}