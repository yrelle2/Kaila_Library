document.addEventListener("DOMContentLoaded", () => {
    // ===== GLOBAL CONFIG =====
    const BOOKS_PER_PAGE = 12;
    let currentPage = 1;
    let allBooks = [];
    let currentBaseBooks = [];
    let filteredBooks = [];
    let currentFilter = 'all';
    let recommendedBooks = [];
    let currentWaitlist = [];
    let currentBorrows = [];
    let currentReservations = [];
    let reservationCheckInterval;
    const RESERVATION_CHECK_INTERVAL = 300000; 

    // ===== DOM ELEMENTS =====
    const bookList = document.getElementById("bookList");
    const profileForm = document.getElementById("profileForm");
    const passwordForm = document.getElementById("passwordForm");
    const paginationControls = document.getElementById("paginationControls");
    const userData = JSON.parse(localStorage.getItem("userData"));
    const allowedRoles = {
        'borrowershomepage.html': ['member'],
        'librarianshomepage.html': ['librarian'],
        'adminshomepage.html': ['admin']
      };

    // ===== INITIALIZATION =====
    const userId = getCurrentUserId();
    if (!userId) window.location.href = 'login.html';
    
    initializeHeader();
    loadInitialData(userId);

    // ===== ADD EVENT LISTENERS HERE =====
    document.getElementById('bookFilter').addEventListener('change', (e) => {
        currentFilter = e.target.value;
        console.log('Filter changed to:', currentFilter);
        applyFilters();
    });

    document.querySelectorAll('#passwordModal .toggle-password').forEach(icon => {
  icon.addEventListener('click', function() {
    const input = this.parentElement.querySelector('input');
    const isPassword = input.type === 'password';
     input.style.padding = '0.8rem 2.5rem';
    
    input.type = isPassword ? 'text' : 'password';
    this.classList.toggle('fa-eye');
    this.classList.toggle('fa-eye-slash');
  });
});
    // Advanced Search Form Submission
    // Add inside your DOMContentLoaded event
const genreSelect = document.getElementById('searchGenre');
const customGenreInput = document.getElementById('customGenre');

// Change from inline style to class toggle
genreSelect.addEventListener('change', function() {
    customGenreInput.classList.toggle('show', this.value === 'Other');
    if (this.value !== 'Other') customGenreInput.value = '';
});

// Update form submission handler
document.getElementById('advancedSearchForm').addEventListener('submit', function(e) {
    e.preventDefault();
    
    const getValue = id => document.getElementById(id)?.value.trim() || '';
    const selectedGenre = genreSelect.value;

    const searchCriteria = {
        title: getValue('searchTitle'),
        author: getValue('searchAuthor'),
        genre: selectedGenre === 'Other' ? getValue('customGenre') : selectedGenre,
        copiesAvailable: getValue('copiesAvailable'),
        minBorrows: getValue('minBorrows'),
        dateAdded: getValue('dateAdded')
    };

    // Validate custom genre input
    if (selectedGenre === 'Other' && !searchCriteria.genre) {
        alert('Please specify a genre when selecting "Other"');
        customGenreInput.focus();
        return;
    }

    // Convert numerical values
    searchCriteria.copiesAvailable = parseInt(searchCriteria.copiesAvailable) || 0;
    searchCriteria.minBorrows = parseInt(searchCriteria.minBorrows) || 0;


    performAdvancedSearch(searchCriteria);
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

    // In loadInitialData()
    async function loadInitialData(userId) {
    try {
        await loadBooks();
        await loadProfile(userId);
        applyFilters();
        startReservationChecker();
    } catch (error) {
        console.error("Initialization failed:", error);
        alert("Failed to load initial data");
    }
    }

    function startReservationChecker() {
    // Clear existing interval
    if (reservationCheckInterval) clearInterval(reservationCheckInterval);
    
    // Check immediately and then every 5 minutes
    checkReservationAvailability();
    reservationCheckInterval = setInterval(checkReservationAvailability, RESERVATION_CHECK_INTERVAL);
    }


    async function loadBooks() {
        try {
            // Load all books first
            const booksResponse = await fetch('http://localhost:3000/books');
            if (!booksResponse.ok) throw new Error('Failed to load books');
            allBooks = await booksResponse.json();
            currentBaseBooks = [...allBooks];
    
            // Add field validation
            allBooks = allBooks.map(book => ({
                ...book,
                borrowedCount: book.borrowedCount || 0,
                addedDate: book.createdAt // Map createdAt to addedDate
            }));
    
            // Load recommendations
            recommendedBooks = await loadRecommendations();
            
            console.log('Recommendations loaded:', recommendedBooks);
            applyFilters();
    
        } catch (error) {
            console.error('Book load error:', error);
            allBooks = [];
            recommendedBooks = [];
            applyFilters();
        }
    }
    function applyFilters() {
    let filtered = [...allBooks];
    
    switch(currentFilter) {
        case 'recommended':
            filtered = [...recommendedBooks];
            break;
        case 'popular':
                // Changed from borrowCount to borrowedCount
                filtered.sort((a, b) => b.borrowedCount - a.borrowedCount);
            break;
        case 'new':
            filtered.sort((a, b) => new Date(b.addedDate) - new Date(a.addedDate));
            break;
        default:
            filtered.sort((a, b) => a.title.localeCompare(b.title));
    }

    // Apply search filter
    const searchTerm = searchInput.value.toLowerCase();
    if (searchTerm) {
        filtered = filtered.filter(book => 
            book.title.toLowerCase().includes(searchTerm) ||
            book.author.toLowerCase().includes(searchTerm)
        );
    }

    filteredBooks = filtered;
    currentPage = 1;
    buildTable(currentPage);
    }

    // If you have a recommendations endpoint
    async function loadRecommendations() {
        const userId = getCurrentUserId(); // Get from your auth system
        const DEFAULT_RECOMMENDATIONS = 12;
    
        try {
            // 1. Try to get personalized recommendations
            const response = await fetch(`http://localhost:3000/users/${userId}/recommendations`);
            
            if (response.ok) {
                let recommendations = await response.json();
                
                // Validate and map fields
                recommendations = recommendations.map(book => ({
                    ...book,
                    borrowedCount: book.borrowedCount || 0,
                    addedDate: book.createdAt, // Map to frontend's expected field
                    genre: book.genre || 'General',
                    copies: book.copies || 0
                }));
                
                console.log('Personalized recommendations:', recommendations);
                return recommendations;
            }
    
            // 2. Fallback to popular books if recommendations fail
            console.warn('Recommendations endpoint failed, using popular fallback');
            return [...allBooks]
                .sort((a, b) => b.borrowedCount - a.borrowedCount)
                .slice(0, DEFAULT_RECOMMENDATIONS);
    
        } catch (error) {
            console.error('Recommendation load error:', error);
            // 3. Final fallback - newest books
            return [...allBooks]
                .sort((a, b) => new Date(b.createdAt) - new Date(a.createdAt))
                .slice(0, DEFAULT_RECOMMENDATIONS);
        }
    }

    async function performAdvancedSearch(criteria) {
    try {
        // Convert criteria to query parameters
        const queryParams = new URLSearchParams();

        // Use absolute URL for clarity
        const apiUrl = new URL('http://localhost:3000/books/advanced/search');
        
        // Add parameters
        for (const [key, value] of Object.entries(criteria)) {
            if (value) apiUrl.searchParams.append(key, value);
        }

        // Add headers to ensure JSON response
        const response = await fetch(apiUrl, {
            headers: {
                'Accept': 'application/json'
            }
        });

        if (!response.ok) {
            const errorText = await response.text();
            throw new Error(`Server responded with ${response.status}: ${errorText}`);
        }

        const data = await response.json();
        
        // Update books array and reset filters
        filteredBooks = data.results.map(book => ({
            ...book,
            addedDate: book.createdAt
        }));

        currentBaseBooks = data.results.map(book => ({
            ...book,
            addedDate: book.createdAt
        }));
        
        filteredBooks = [...currentBaseBooks];
        currentPage = 1;
        document.getElementById('bookFilter').value = 'all';
        searchInput.value = '';
        
        buildTable(currentPage);
        hideModal('advancedSearch');

    } catch (error) {
        console.error('Advanced search error:', error);
        alert('Advanced search failed: ' + error.message);
    }
    }

    function buildTable(page) {
    const startIndex = (page - 1) * BOOKS_PER_PAGE;
    const endIndex = startIndex + BOOKS_PER_PAGE;
    const paginatedBooks = filteredBooks.slice(startIndex, endIndex);

    bookList.innerHTML = '';

    paginatedBooks.forEach(book => {
        const bookCard = document.createElement('div');
        bookCard.className = 'book-card';

        // Check user's current status with this book
        const hasBorrowed = currentBorrows.some(b => 
            b.book && b.book._id === book._id && !b.returned
        );
        const hasReserved = currentReservations.some(r => 
            r.book && r.book._id === book._id && !r.fulfilled
        );
        const canReserve = !hasBorrowed && !hasReserved;

        // Create availability section with enhanced tooltips
        const availabilitySection = book.copies > 0 ?
            `<div class="availability-section">
                <button class="borrow-btn">Borrow Now</button>
                <a href="#" class="view-waitlist">
                    View Reserve List 
                </a>
            </div>` :
            `<div class="reservation-section">
                <button class="reserve-btn" ${!canReserve ? 'disabled title="You already have this book/reservation"' : ''}>
                    Reserve Book
                </button>
                <a href="#" class="view-waitlist">
                    View Reserve list 
                </a>
            </div>`;

        // Book card template
        bookCard.innerHTML = `
            <img src="data:${book.bookCover?.contentType || 'image/jpeg'};base64,${book.bookCover?.data || ''}" 
                alt="${book.title}" 
                class="book-cover"
                onerror="this.onerror=null;this.src='fallback-image.jpg';">
            <div class="book-info">
                <h3 class="book-title">${book.title}</h3>
                <p class="book-author">By ${book.author}</p>
                <div class="book-meta">
                    <span class="book-genre">${book.genre}</span>
                    <span class="availability ${getAvailabilityClass(book.copies)}">
                        ${getAvailabilityText(book.copies)} (${book.copies} left)
                    </span>
                </div>
                ${availabilitySection}
            </div>
        `;

        // Always add waitlist click handler
        const viewWaitlist = bookCard.querySelector('.view-waitlist');
        viewWaitlist.addEventListener('click', (e) => {
            e.preventDefault();
            showWaitlist(book);
        });

        // Event listeners with enhanced debugging
        if (book.copies <= 0) {
            const reserveBtn = bookCard.querySelector('.reserve-btn');
            const viewWaitlist = bookCard.querySelector('.view-waitlist');

            if (reserveBtn) {
                reserveBtn.addEventListener('click', async (e) => {
                    console.log('Reserve initiated for:', book._id);
                    try {
                        e.target.disabled = true;
                        await handleReservation(book._id);
                        // Refresh data after successful reservation
                        await Promise.all([refreshBooks(), loadUserReserves()]);
                    } catch (error) {
                        console.error('Reservation failed:', error);
                        e.target.disabled = false;
                    }
                });
            }

            if (viewWaitlist) {
                viewWaitlist.addEventListener('click', (e) => {
                    e.preventDefault();
                    console.log('Viewing waitlist for:', book._id);
                    showWaitlist(book);
                });
            }
        } else {
            const borrowBtn = bookCard.querySelector('.borrow-btn');
            if (borrowBtn) {
                borrowBtn.addEventListener('click', async () => {
                    console.log('Borrow initiated for:', book._id);
                    try {
                        borrowBtn.disabled = true;
                        await handleBorrow(book._id);
                        await refreshBooks();
                    } catch (error) {
                        console.error('Borrow failed:', error);
                        borrowBtn.disabled = false;
                    }
                });
            }
        }

        bookList.appendChild(bookCard);
    });

    updatePaginationControls();
}

    // ===== NEW RESERVATION FUNCTIONS =====
    async function handleReservation(bookId) {
    const token = localStorage.getItem('authToken');
    if (!token) return logout();

    try {
        const response = await fetch(`http://localhost:3000/reservations`, {
            method: 'POST',
            headers: {
                'Content-Type': 'application/json',
                'Authorization': `Bearer ${token}`
            },
            body: JSON.stringify({ book: bookId })
        });

        // Check if response is JSON first
        const contentType = response.headers.get('content-type');
        let result;
        
        if (contentType?.includes('application/json')) {
            result = await response.json();
        } else {
            const text = await response.text();
            throw new Error(`Unexpected response: ${text.slice(0, 100)}`);
        }

        if (!response.ok) {
            throw new Error(result.message || `Reservation failed (${response.status})`);
        }

        // Update local state safely
        if (result.reservation) {
            // Initialize array if undefined
            if (!Array.isArray(currentReservations)) {
                currentReservations = [];
            }
            currentReservations.push(result.reservation);
        }

        await refreshBooks();
        showToast('Reservation successful!', 'success');

    } catch (error) {
        console.error('Reservation Error:', error);
        showToast(error.message.includes('Unexpected') 
            ? 'Server error - please try again later' 
            : error.message, 
        'error');
    }
}
    async function showWaitlist(book) {
    try {
        const response = await fetch(`http://localhost:3000/books/${book._id}/waitlist`);
        
        if (!response.ok) {
            const errorData = await response.json();
            throw new Error(errorData.message || `Server error: ${response.status}`);
        }

        const waitlist = await response.json();
        const waitlistModal = document.getElementById('waitlistModal');
        const waitlistContent = document.getElementById('waitlistContent');
        
        // Clear previous content
        waitlistContent.innerHTML = '';
        
        if (waitlist.length === 0) {
            waitlistContent.innerHTML = `
                <div class="waitlist-empty">
                    <i class="fas fa-users-slash"></i>
                    <p>No current reservations for this book</p>
                </div>
            `;
        } else {
            waitlistContent.innerHTML = `
                <h3>Waitlist for ${book.title}</h3>
                <div class="waitlist-container">
                    ${waitlist.map((entry, index) => `
                        <div class="waitlist-entry">
                            <span class="waitlist-position">#${index + 1}</span>
                            <div class="waitlist-details">
                                <span class="user-name">${entry.user?.name || 'Anonymous User'}</span>
                                <span class="reservation-date">
                                    ${new Date(entry.date).toLocaleDateString()}
                                </span>
                            </div>
                        </div>
                    `).join('')}
                </div>
            `;
        }

        showModal('waitlist');

    } catch (error) {
        console.error('Waitlist Error:', error);
        showErrorToast(`Failed to load waitlist: ${error.message}`);
    }
}

// Add error toast notification
function showErrorToast(message) {
    const toast = document.createElement('div');
    toast.className = 'error-toast';
    toast.innerHTML = `
        <i class="fas fa-exclamation-circle"></i>
        <span>${message}</span>
    `;
    document.body.appendChild(toast);
    
    setTimeout(() => {
        toast.remove();
    }, 5000);
}

    // ===== NEW NOTIFICATION FUNCTIONS =====
async function checkReservationAvailability() {
    try {
        const userId = getCurrentUserId();
        if (!userId) return;

        const response = await fetch(`http://localhost:3000/users/${userId}/reservations/notifications`, {
            headers: {
                'Authorization': `Bearer ${localStorage.getItem('authToken')}`
            }
        });

        if (!response.ok) throw new Error('Failed to check reservations');
        
        const availableBooks = await response.json();
        
        if (availableBooks.length > 0) {
            showBooksAvailableNotification(availableBooks);
            // Refresh data after notification
            await Promise.all([refreshBooks(), loadUserReserves()]);
        }
    } catch (error) {
        console.error('Notification check failed:', error);
    }
}

function showBooksAvailableNotification(books) {
    const notification = document.createElement('div');
    notification.className = 'global-notification';
    notification.innerHTML = `
        <div class="notification-content">
            <h3>Books Available!</h3>
            <p>The following reserved books are now available:</p>
            <ul>
                ${books.map(book => `
                    <li>
                        <strong>${book.title}</strong> by ${book.author}
                        (${book.copies} copies available)
                    </li>
                `).join('')}
            </ul>
            <button onclick="this.parentElement.parentElement.remove()">Dismiss</button>
        </div>
    `;
    
    document.body.appendChild(notification);
}

    // ===== PAGINATION FUNCTIONS =====
    function changePage(newPage) {
        currentPage = newPage;
        buildTable(currentPage);
        window.scrollTo({ top: document.getElementById("browse").offsetTop - 70, behavior: 'smooth' });
    }

    function updatePaginationControls() {
        const totalPages = Math.ceil(filteredBooks.length / BOOKS_PER_PAGE);
        paginationControls.innerHTML = `
            <button class="page-btn" ${currentPage === 1 ? 'disabled' : ''}>
                Previous
            </button>
            <span>Page ${currentPage} of ${totalPages}</span>
            <button class="page-btn" ${currentPage >= totalPages ? 'disabled' : ''}>
                Next
            </button>
        `;
        paginationControls.querySelectorAll('.page-btn').forEach(button => {
            button.addEventListener('click', (e) => {
                const isNext = e.target.textContent.trim() === 'Next';
                changePage(isNext ? currentPage + 1 : currentPage - 1);
            });
        });
    }

    // ===== SEARCH FUNCTIONALITY =====
    const searchInput = document.getElementById('searchInput');
    let searchTimeout = null;

    function handleSearch() {
        // Clear previous timeout
        if (searchTimeout) clearTimeout(searchTimeout);
        
        // Debounce search input
        searchTimeout = setTimeout(() => {
            applyFilters();
        }, 300);
    }

    function applyFilters() {
        console.log('Applying filters...');
        
        // Get current filter state
        const filterType = document.getElementById('bookFilter').value;
        const searchTerm = searchInput.value.toLowerCase();

        // Start with all books
        let filtered = [...currentBaseBooks];

        // Apply primary filter
        switch(filterType) {
            case 'recommended':
                filtered = recommendedBooks.filter(book => 
                currentBaseBooks.some(b => b._id === book._id)
            );
                break;
            case 'popular':
                filtered.sort((a, b) => b.borrowedCount - a.borrowedCount);
                break;
            case 'new':
                filtered.sort((a, b) => new Date(b.createdAt) - new Date(a.createdAt));
                break;
            default: // 'all'
                filtered.sort((a, b) => a.title.localeCompare(b.title));
        }

        // Apply search filter
        if (searchTerm) {
            filtered = filtered.filter(book => {
                const searchFields = [
                    book.title?.toLowerCase(),
                    book.author?.toLowerCase(),
                    book.genre?.toLowerCase()
                ];
                return searchFields.some(field => field?.includes(searchTerm));
            });
        }

        console.log('Final filtered books:', filtered);
        filteredBooks = filtered;
        currentPage = 1;
        buildTable(currentPage);
    }

    // Event Listeners
    document.querySelector('.search-btn').addEventListener('click', applyFilters);
    searchInput.addEventListener('input', handleSearch);

    // ===== BORROW HANDLING =====
    async function handleBorrow(bookId) {
        const token = localStorage.getItem('authToken');
        if (!token) {
            alert('Please login first');
            return logout();
        }
    
        try {
            // Verify token validity
            const decoded = jwt_decode(token);
            if (Date.now() >= decoded.exp * 1000) {
                alert('Session expired. Please login again.');
                return logout();
            }
    
            const response = await fetch(`http://localhost:3000/borrows`, {
                method: 'POST',
                headers: {
                    'Content-Type': 'application/json',
                    'Authorization': `Bearer ${token}`
                },
                body: JSON.stringify({ book: bookId })
            });
    
            // Handle non-OK responses
            if (!response.ok) {
                const errorData = await response.json();
                throw new Error(errorData.message || 'Failed to borrow book');
            }
    
            // Update both borrower interface and management system
            await Promise.all([
                loadBooks(),       // Refresh borrower view
                refreshBooks()     // Refresh management system data
            ]);
    
            alert('Book borrowed successfully!');
        } catch (error) {
            console.error('Borrow error:', error);
            alert(error.message || 'Failed to borrow book. Please try again.');
            refresh(); // Force full refresh on error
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

    document.getElementById("profileForm")?.addEventListener("submit", handleProfileSubmit);
    document.getElementById("passwordForm")?.addEventListener("submit", handlePasswordSubmit);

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
    clearFormErrors();
    if (!validatePasswordForm()) return;

    const userId = getCurrentUserId();
    const form = e.target;
    const submitBtn = form.querySelector('button[type="submit"]');
    const errorContainers = form.querySelectorAll('.error-container');
    errorContainers.forEach(container => container.innerHTML = '');

    // Disable button during processing
    submitBtn.disabled = true;
    submitBtn.innerHTML = '<div class="spinner"></div> Changing...';

    try {
        const response = await fetch(`http://localhost:3000/users/${userId}/password`, {
            method: 'PUT',
            headers: {
                'Content-Type': 'application/json',
                'Authorization': `Bearer ${localStorage.getItem('authToken')}`
            },
            body: JSON.stringify({
                currentPassword: document.getElementById('currentPassword').value,
                newPassword: document.getElementById('newPassword').value
            })
        });

        const data = await response.json();
        
        if (!response.ok) {
            if (response.status === 429) {
            const resetTimeString = data.resetTime || new Date(Date.now() + 24 * 60 * 60 * 1000).toISOString();
            const resetTime = new Date(resetTimeString);
            
            if (isNaN(resetTime.getTime())) {
                // Fallback to 24 hours if invalid date
                resetTime = new Date(Date.now() + 24 * 60 * 60 * 1000);
            }
            
            startCountdown(resetTime);
            showFormError(`Password change limit exceeded. Try again in ${formatCountdown(resetTime)}`);
            throw new Error(data.message);
            } else {
                // Handle field-specific errors
                data.errors?.forEach(error => {
                    const field = document.getElementById(error.field);
                    if (field) {
                        field.nextElementSibling.innerHTML = `
                            <div class="error-message">
                                <i class="fas fa-exclamation-circle"></i>
                                ${error.msg}
                            </div>`;
                    }
                });
            }
            throw new Error(data.message || 'Password change failed');
        }

        // Success handling
        showToast('Password updated successfully!', 'success');
        hideModal('password');
        form.reset();

        } catch (error) {
            if (!error.message.includes('limit exceeded')) {
                showToast(error.message, 'error');
            }
        } finally {
            submitBtn.disabled = false;
            submitBtn.textContent = 'Change Password';
        }
    }

        // Countdown functions
    let countdownInterval = null;

    function startCountdown(resetTime) {
    const countdownElement = document.createElement('div');
    countdownElement.className = 'countdown';
    const modalContent = document.getElementById('passwordModal').querySelector('.modal-content');
    modalContent.appendChild(countdownElement);

    function update() {
        const now = new Date();
        const diff = resetTime - now;
        
        // Handle expired or invalid times
        if (diff < 0 || isNaN(diff)) {
            countdownElement.innerHTML = 'You can try again now!';
            clearInterval(countdownInterval);
            setTimeout(() => countdownElement.remove(), 5000);
            return;
        }

        const hours = Math.floor(diff / 3600000);
        const minutes = Math.floor((diff % 3600000) / 60000);
        const seconds = Math.floor((diff % 60000) / 1000);
        
        countdownElement.innerHTML = `
            You can try again in:
            <span class="countdown-timer">
                ${hours.toString().padStart(2, '0')}:
                ${minutes.toString().padStart(2, '0')}:
                ${seconds.toString().padStart(2, '0')}
            </span>
        `;
    }

    // Initial validation
    if (isNaN(resetTime.getTime())) {
        countdownElement.innerHTML = 'Error calculating reset time';
        return;
    }

    clearInterval(countdownInterval);
    countdownInterval = setInterval(update, 1000);
    update();
    }

    function formatCountdown(resetTime) {
    const now = new Date();
    const diff = resetTime - now;
    
    if (diff < 0 || isNaN(diff)) return '00:00:00';

    const hours = Math.floor(diff / 3600000);
    const minutes = Math.floor((diff % 3600000) / 60000);
    return `${hours.toString().padStart(2, '0')}h ${minutes.toString().padStart(2, '0')}m`;
    }


    async function loadBorrowedHistory() {
        try {
            const userId = getCurrentUserId();
            const response = await fetch(`http://localhost:3000/users/${userId}/borrows`, {
                headers: {
                    'Authorization': `Bearer ${localStorage.getItem('authToken')}`
                }
            });
            
            if (!response.ok) throw new Error('Failed to load borrow history');
            
            const borrows = await response.json();
            renderBorrowedBooks(borrows);
        } catch (error) {
            console.error('Borrow history error:', error);
            document.getElementById('borrowedBooks').innerHTML = 
                `<p class="error">Error loading borrow history: ${error.message}</p>`;
        }
    }
    
    // Add this helper function
    function renderBorrowedBooks(borrows) {
        const container = document.getElementById('borrowedBooks');
        const now = new Date();
        
        const html = `
            <div class="borrowed-list">
                ${borrows.map(borrow => `
                    <div class="borrowed-item ${!borrow.returned && new Date(borrow.dueDate) < now ? 'overdue' : ''}">
                        <div class="book-info">
                            <h3>${borrow.book?.title || 'Unknown Book'}</h3>
                            <div class="meta">
                                <span class="borrow-date">
                                    ${new Date(borrow.borrowDate).toLocaleDateString()}
                                </span> - 
                                <span class="due-date">
                                    ${new Date(borrow.dueDate).toLocaleDateString()}
                                </span>
                            </div>
                        </div>
                        <div class="status">
                            ${borrow.returned ? 
                                `<span class="returned">Returned</span>` : 
                                `<span class="due">Due ${new Date(borrow.dueDate) < now ? 'Overdue' : 'Soon'}</span>`
                            }
                            ${borrow.fine > 0 ? 
                                `<div class="fine">Fine: $${borrow.fine}</div>` : ''
                            }
                        </div>
                    </div>
                `).join('')}
            </div>
        `;

        container.innerHTML = borrows.length > 0 ? html : 
            `<p class="empty">No borrowed books found</p>`;
    }

    //user borrows
    window.loadBorrowedHistory = async () => {
        try {
            const userId = getCurrentUserId();
            const response = await fetch(`http://localhost:3000/users/${userId}/borrows`, {
                headers: {
                    'Authorization': `Bearer ${localStorage.getItem('authToken')}`
                }
            });
            
            if (!response.ok) throw new Error('Failed to load borrow history');
            
            const borrows = await response.json();
            renderBorrowedBooks(borrows);
        } catch (error) {
            console.error('Borrow history error:', error);
            document.getElementById('borrowedBooks').innerHTML = 
                `<p class="error">Error loading borrow history: ${error.message}</p>`;
        }
    };
    

    //=======Determines Users Role=======
    if (!userData || !allowedRoles[window.location.pathname].includes(userData.role)) {
        logout();
      }

    // ===== EVENT LISTENERS =====
    profileForm.addEventListener("submit", handleProfileSubmit);
    passwordForm.addEventListener("submit", handlePasswordSubmit);
    document.querySelector(".search-btn").addEventListener("click", handleSearch);
    // Advanced Search Modal Handler
    document.querySelector('.advanced-search-btn').addEventListener('click', () => {
    showModal('advancedSearch');
    });
    searchInput.addEventListener("keypress", (e) => {
        if (e.key === "Enter") handleSearch();
    });
    document.querySelectorAll('.page-btn').forEach(button => {
        button.addEventListener('click', (e) => {
            const isNext = e.target.textContent.trim() === 'Next';
            changePage(isNext ? currentPage + 1 : currentPage - 1);
        });
    });
    document.getElementById('bookFilter').addEventListener('change', (e) => {
        currentFilter = e.target.value;
        console.log('Filter changed to:', currentFilter);
        applyFilters();
    });

    window.showModal = (type) => {
        if (type === 'borrowed') {
            loadBorrowedHistory();
        }
        document.getElementById(`${type}Modal`).classList.add('show');
        document.body.style.overflow = 'hidden';
    };



});

    // ===== UTILITY FUNCTIONS =====
    // Add to utilities
async function loadUserReserves() {
    try {
        const userId = getCurrentUserId();
        const response = await fetch(`http://localhost:3000/users/${userId}/reservations`, {
            headers: {
                'Authorization': `Bearer ${localStorage.getItem('authToken')}`
            }
        });
        
        if (!response.ok) {
            const errorData = await response.json();
            throw new Error(errorData.message || 'Failed to load reserves');
        }
        
        const reserves = await response.json();
        renderUserReserves(reserves);
        showModal('reserves');
    } catch (error) {
        console.error('Reserves Error:', error);
        showErrorToast(`Failed to load reserved books: ${error.message}`);
    }
}

async function handleCancelReservation(reservationId) {
    if (!confirm('Are you sure you want to cancel this reservation?')) return;

    try {
        const response = await fetch(`http://localhost:3000/reservations/${reservationId}`, {
            method: 'DELETE',
            headers: {
                'Authorization': `Bearer ${localStorage.getItem('authToken')}`
            }
        });

        if (!response.ok) {
            const errorData = await response.json();
            throw new Error(errorData.message || 'Failed to cancel reservation');
        }

        // Refresh both reservations and books
        await Promise.all([loadUserReserves(), refreshBooks()]);
        showToast('Reservation cancelled successfully', 'success');

    } catch (error) {
        console.error('Cancel Error:', error);
        showToast(error.message, 'error');
    }
}

function renderUserReserves(reservations) {
    const reservesList = document.getElementById('reservesList');
    
    reservesList.innerHTML = reservations.length > 0 ? 
        reservations.map((reservation, index) => `
            <div class="reserve-item" data-id="${reservation._id}">
                <div class="reserve-info">
                    <h4>${reservation.book?.title || '[Book Removed]'}</h4>
                    <small>by ${reservation.book?.author || 'Unknown Author'}</small>
                    ${reservation.book?.copies > 0 ? `
                        <div class="availability-notice">
                            ${reservation.book.copies} copies now available!
                        </div>
                    ` : ''}
                </div>
                <div class="reserve-actions">
                    <span class="reserve-position">#${index + 1}</span>
                    <button class="cancel-btn" onclick="handleCancelReservation('${reservation._id}')">
                        Cancel
                    </button>
                </div>
                <span class="reserve-date">
                    ${new Date(reservation.date).toLocaleDateString()}
                </span>
            </div>
        `).join('') : 
        `<p class="empty-reserves">No active reservations found</p>`;
}

function showToast(message, type = 'info') {
    const toast = document.createElement('div');
    toast.className = `toast ${type}`;
    toast.textContent = message;
    document.body.appendChild(toast);
    setTimeout(() => toast.remove(), 3000);
}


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



    // Update refreshBooks() to handle reservations
    async function refreshBooks() {
    try {
        const response = await fetch('http://localhost:3000/books');
        if (!response.ok) throw new Error('Failed to refresh books');
        
        allBooks = await response.json();
        currentBaseBooks = [...allBooks];
        
        // Update filtered books with new data
        filteredBooks = allBooks.map(book => ({
            ...book,
            waitlistCount: book.waitlistCount || 0
        }));
        
        buildTable(currentPage);
    } catch (error) {
        console.error('Refresh error:', error);
    }
    }

    function showModal(type) {
        if (type === 'borrowed') {
            loadBorrowedHistory();
        }
        document.getElementById(`${type}Modal`).classList.add('show');
        document.body.style.overflow = 'hidden';
    }

    function hideModal(type) {
        document.getElementById(`${type}Modal`).classList.remove('show');
        document.body.style.overflow = 'auto';
    }

    function logout() {
        localStorage.removeItem("authToken");
        localStorage.removeItem("userData");
        window.location.href = 'login.html';
    }

    function getAvailabilityClass(book) {
    const available = book.copies - book.reservedCopies;
    return available <= 0 ? 'unavailable' : available <= 2 ? 'limited' : 'available';
    }

    function getAvailabilityText(book) {
    const available = book.copies - book.reservedCopies;
    return available <= 0 ? 'Not Available' : available <= 2 ? 'Limited' : 'Available';
    }

    // ===== FORM VALIDATIONS =====
    function validatePasswordForm() {
    let isValid = true;
    const currentPassword = document.getElementById('currentPassword').value;
    const newPassword = document.getElementById('newPassword').value;
    const confirmPassword = document.getElementById('confirmPassword').value;

    // Clear all password-related errors
    clearFormErrors();

    if (newPassword !== confirmPassword) {
        showToast('Passwords do not match', 'error');
        isValid = false;
    }

    if (newPassword.length < 8) {
        showFieldError('newPassword', 'Password must be at least 8 characters');
        isValid = false;
    }

    if (!currentPassword) {
        showFieldError('currentPassword', 'Current password is required');
        isValid = false;
    }

    return isValid;
}

    function showFieldError(fieldId, message) {
    const field = document.getElementById(fieldId);
    if (field) {
        field.nextElementSibling.innerHTML = `
            <div class="error-message">
                <i class="fas fa-exclamation-circle"></i>
                ${message}
            </div>`;
    }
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

    function getAvailabilityText(copies, reservedCopies) {
  if (reservedCopies > 0) return `${reservedCopies} reserved`;
  return copies <= 0 ? 'Not Available' : copies <= 2 ? 'Limited' : 'Available';
    }

    const reservationCleanup = setInterval(async () => {
    try {
        const expiredReservations = await Reservation.find({
            reservationExpiry: { $lt: new Date() }
        });

        for (const reservation of expiredReservations) {
            const book = await Book.findById(reservation.book);
            book.reservedCopies -= 1;
            book.copies += 1;
            await book.save();
            await reservation.remove();
        }
    } catch (error) {
        console.error('Reservation cleanup error:', error);
    }
    }, 3600000); // Run every hour

    // Add these error handling functions
    function showFormError(message) {
        const errorContainer = document.getElementById('passwordModal').querySelector('.form-error-general');
        if (errorContainer) {
            errorContainer.innerHTML = `
                <div class="error-message general-error">
                    <i class="fas fa-exclamation-triangle"></i>
                    ${message}
                </div>
            `;
        }
    }

    function clearFormErrors() {
        document.querySelectorAll('.error-container, .form-error-general').forEach(container => {
            container.innerHTML = '';
        });
    }