// Initialize global book array
let allBooks = [];

// Global form functions
function add() {
    const form = document.getElementById('addForm');
    if (form) {
        form.classList.add('active');
        document.body.style.overflow = 'hidden';
    }
}

function closeForm() {
    const form = document.getElementById('addForm');
    if (form) form.classList.remove('active');
    document.body.style.overflow = '';
    
    const addBookForm = document.getElementById('addBookForm');
    if (addBookForm) {
        addBookForm.reset();
        const coverPreview = document.getElementById('coverPreview');
        if (coverPreview) coverPreview.innerHTML = '';
        const fileName = document.getElementById('file-name');
        if (fileName) fileName.textContent = 'Choose an image...';
    }
}

document.addEventListener('DOMContentLoaded', function() {
    // DOM Elements
    const fileInput = document.getElementById('bookCover');
    const fileNameSpan = document.getElementById('file-name');
    const addForm = document.getElementById('addForm');
    const searchInput = document.getElementById('searchInput');
    const tableBody = document.getElementById('bookList');
    const container = document.querySelector('.containerTable');
    const deleteButton = document.querySelector('.delete');
    const refreshButton = document.querySelector('.refresh');
    if (refreshButton) {
        refreshButton.addEventListener('click', refresh);
    }
    const sortButton = document.querySelector('.sort');

    // Configuration
    const BOOKS_PER_PAGE = 8;
    let currentPage = 1;
    let currentSortColumn = null;
    let sortDirection = 1;

    // File Input Handling
    // Replace the existing file input handling with th

    // Proper event listener setup with null checks
    if (deleteButton) {
        deleteButton.addEventListener('click', function() {
            const checkboxes = document.querySelectorAll('.book-checkbox:checked');
            if (checkboxes.length > 0) {
                deleteSelected();
            } else {
                alert('Please select books to delete');
            }
        });
    } else {
        console.error('Delete button not found');
    }

    if (refreshButton) {
        refreshButton.addEventListener('click', refresh);
    }

    if (sortButton) {
        sortButton.addEventListener('click', sortTable);
    }

    const addBookForm = document.getElementById('addBookForm');
    if (addBookForm) {
    addBookForm.addEventListener('submit', async function(e) {
        e.preventDefault();
        
        if (!validateForm()) return;

        try {
            showLoading(true);
            const formData = new FormData(this);

            // Convert copies to number
            const copies = parseInt(formData.get('copies')) || 1;
            formData.set('copies', copies.toString()); // Ensure server gets numeric value
            
            // Handle custom genre
            if (formData.get('genre') === 'Other') {
                formData.set('genre', document.getElementById('customGenre').value);
            }

            // Send request
            const response = await fetch('http://localhost:3000/books', {
                method: 'POST',
                body: formData // Let browser set Content-Type automatically
            });

            if (!response.ok) {
                const errorData = await response.json();
                throw new Error(errorData.message || 'Failed to add book');
            }

            showSuccessMessage('Book added successfully!');
            closeForm();
            await loadBooks();
        } catch (error) {
            showErrorMessage(`Error: ${error.message}`);
        } finally {
            showLoading(false);
        }
    });
}

    // Add Form Modal Handling
    if (addForm) {
        addForm.addEventListener('click', function(e) {
            if (e.target === this) closeForm();
        });
    }

    // Table Functions
    function updatePaginationControls(books = allBooks) {
        const existingPagination = document.querySelector('.pagination');
        if (existingPagination) existingPagination.remove();

        const totalPages = Math.ceil(books.length / BOOKS_PER_PAGE);
        if (totalPages <= 1) return;

        const paginationDiv = document.createElement('div');
        paginationDiv.className = 'pagination';

        const prevButton = document.createElement('button');
        prevButton.textContent = 'Previous';
        prevButton.disabled = currentPage === 1;
        prevButton.addEventListener('click', () => {
            if (currentPage > 1) buildTable(currentPage - 1, books);
        });

        const pageInfo = document.createElement('span');
        pageInfo.textContent = `Page ${currentPage} of ${totalPages}`;

        const nextButton = document.createElement('button');
        nextButton.textContent = 'Next';
        nextButton.disabled = currentPage === totalPages;
        nextButton.addEventListener('click', () => {
            if (currentPage < totalPages) buildTable(currentPage + 1, books);
        });

        paginationDiv.append(prevButton, pageInfo, nextButton);
        if (container) container.appendChild(paginationDiv);
    }

    function buildTable(pageNumber, books = allBooks) {
        if (!tableBody) return;

        const totalPages = Math.ceil(books.length / BOOKS_PER_PAGE);
        currentPage = Math.max(1, Math.min(pageNumber, totalPages));
        
        const startIndex = (currentPage - 1) * BOOKS_PER_PAGE;
        const booksToShow = books.slice(startIndex, startIndex + BOOKS_PER_PAGE);
        
        tableBody.innerHTML = booksToShow.length === 0
            ? '<tr><td colspan="6">No books found</td></tr>'
            : booksToShow.map(book => createTableRow(book)).join('');

        updatePaginationControls(books);
        updateSelectAllCheckbox();
        setupRowInteractions();
    }

    function createTableRow(book) {
    const availableCopies = (book.copies || 0) - (book.reservedCopies || 0);
    const addedDate = new Date(book.createdAt).toLocaleDateString();

    return `
        <tr data-id="${book._id || book.id}">
            <td><input type="checkbox" class="book-checkbox" data-id="${book._id || book.id}"></td>
            <td class="book-cover-cell">
                ${book.bookCover ? 
                    `<img src="data:${book.bookCover.contentType};base64,${book.bookCover.data}" class="book-cover">` : 
                    '<div class="no-cover">No Cover</div>'}
            </td>
            <td>${book.title || 'No title'}</td>
            <td>${book.author || 'Unknown author'}</td>
            <td>${book.genre || 'Uncategorized'}</td>
            <td>${book.copies || 0}</td>
            <td>${availableCopies}</td>
            <td>${book.reservedCopies || 0}</td>
            <td>${book.borrowedCount || 0}</td>
            <td>${addedDate}</td>
        </tr>
    `;
}
    function setupRowInteractions() {
        if (!tableBody) return;
    
        tableBody.querySelectorAll('tr').forEach(row => {
            // Keep existing click handlers for selection
            row.addEventListener('click', (e) => {
                if (e.target.tagName === 'INPUT') return;
                const checkbox = row.querySelector('.book-checkbox');
                if (checkbox) {
                    checkbox.checked = !checkbox.checked;
                    updateRowSelection(row, checkbox.checked);
                    updateSelectAllCheckbox();
                }
            });
    
            const checkbox = row.querySelector('.book-checkbox');
            if (checkbox) {
                checkbox.addEventListener('change', () => {
                    updateRowSelection(row, checkbox.checked);
                    updateSelectAllCheckbox();
                });
            }
            
            // Remove all borrow button related code
        });
    }

    function updateRowSelection(row, isSelected) {
        row.classList.toggle('selected', isSelected);
    }

    function updateSelectAllCheckbox() {
        const selectAll = document.getElementById('selectAll');
        if (!selectAll) return;

        const checkboxes = Array.from(document.querySelectorAll('.book-checkbox'));
        selectAll.checked = checkboxes.length > 0 && checkboxes.every(cb => cb.checked);
        selectAll.indeterminate = !selectAll.checked && checkboxes.some(cb => cb.checked);
    }

    // Search Functionality
    function handleSearch() {
        const searchTerm = searchInput?.value.toLowerCase() || '';
        const filteredBooks = searchTerm.trim()
            ? allBooks.filter(book => 
                (book.title?.toLowerCase().includes(searchTerm) ||
                book.author?.toLowerCase().includes(searchTerm) ||
                book.genre?.toLowerCase().includes(searchTerm))
            )
            : allBooks;
        
        buildTable(1, filteredBooks);
    }

    // Sorting Functionality
    function sortTable() {
    const existingMenu = document.querySelector('.sort-menu');
    if (existingMenu) {
        existingMenu.remove();
        return;
    }

    const sortMenu = document.createElement('div');
    sortMenu.className = 'sort-menu';
    sortMenu.innerHTML = `
        <div class="sort-option" data-column="title" data-direction="1">Title (A-Z)</div>
        <div class="sort-option" data-column="title" data-direction="-1">Title (Z-A)</div>
        <div class="sort-option" data-column="author" data-direction="1">Author (A-Z)</div>
        <div class="sort-option" data-column="author" data-direction="-1">Author (Z-A)</div>
        <div class="sort-option" data-column="genre" data-direction="1">Genre (A-Z)</div>
        <div class="sort-option" data-column="genre" data-direction="-1">Genre (Z-A)</div>
        <div class="sort-option" data-column="copies" data-direction="1">Total Copies (Low-High)</div>
        <div class="sort-option" data-column="copies" data-direction="-1">Total Copies (High-Low)</div>
        <div class="sort-option" data-column="available" data-direction="1">Available (Low-High)</div>
        <div class="sort-option" data-column="available" data-direction="-1">Available (High-Low)</div>
        <div class="sort-option" data-column="reservedCopies" data-direction="1">Reserved (Low-High)</div>
        <div class="sort-option" data-column="reservedCopies" data-direction="-1">Reserved (High-Low)</div>
        <div class="sort-option" data-column="borrowedCount" data-direction="1">Borrowed (Low-High)</div>
        <div class="sort-option" data-column="borrowedCount" data-direction="-1">Borrowed (High-Low)</div>
        <div class="sort-option" data-column="createdAt" data-direction="1">Date Added (Old-New)</div>
        <div class="sort-option" data-column="createdAt" data-direction="-1">Date Added (New-Old)</div>
    `;

    const sortButton = document.querySelector('.sort');
    if (sortButton) {
        const rect = sortButton.getBoundingClientRect();
        sortMenu.style.position = 'absolute';
        sortMenu.style.top = `${rect.bottom}px`;
        sortMenu.style.left = `${rect.left}px`;
        sortMenu.style.zIndex = '1000';
        document.body.appendChild(sortMenu);
    }

    sortMenu.querySelectorAll('.sort-option').forEach(option => {
        option.addEventListener('click', function(e) {
            e.stopPropagation();
            const column = this.dataset.column;
            const direction = parseInt(this.dataset.direction);
            performSort(column, direction);
            sortMenu.remove();
        });
    });

    const clickHandler = function(e) {
        if (!sortMenu.contains(e.target)) {
            sortMenu.remove();
            document.removeEventListener('click', clickHandler);
        }
    };
    
    setTimeout(() => document.addEventListener('click', clickHandler), 10);
    }


    function performSort(column, direction) {
    allBooks.sort((a, b) => {
        let valA = a[column] || '';
        let valB = b[column] || '';
        
        // Handle available copies calculation
        if (column === 'available') {
            valA = (a.copies || 0) - (a.reservedCopies || 0);
            valB = (b.copies || 0) - (b.reservedCopies || 0);
        }
        
        // Special handling for different data types
        switch(column) {
            case 'copies':
            case 'reservedCopies':
            case 'borrowedCount':
                valA = parseInt(valA) || 0;
                valB = parseInt(valB) || 0;
                return (valA - valB) * direction;
            
            case 'createdAt':
                valA = new Date(valA).getTime();
                valB = new Date(valB).getTime();
                return (valA - valB) * direction;
            
            default:
                return String(valA).localeCompare(String(valB)) * direction;
        }
    });

    currentSortColumn = column;
    sortDirection = direction;
    buildTable(1);
    updateSortIndicators();
    }

    function updateSortIndicators() {
    document.querySelectorAll('.sort-indicator').forEach(el => el.remove());
    
    if (currentSortColumn) {
        const headers = document.querySelectorAll('th');
        const index = getColumnIndex(currentSortColumn);
        if (index >= 0 && headers[index]) {
            const indicator = document.createElement('span');
            indicator.className = 'sort-indicator';
            indicator.textContent = sortDirection === 1 ? ' ↑' : ' ↓';
            headers[index].appendChild(indicator);
        }
    }
}

    function getColumnIndex(columnName) {
    const columnMap = {
        'title': 2,
        'author': 3,
        'genre': 4,
        'copies': 5,
        'available': 6,
        'reservedCopies': 7,
        'borrowedCount': 8,
        'createdAt': 9
    };
    return columnMap[columnName] || -1;
}

    // Right Click Editing
    function setupRightClickEditing() {
        const contextMenu = document.createElement('div');
        contextMenu.id = 'bookContextMenu';
        contextMenu.style.display = 'none';
        contextMenu.style.position = 'absolute';
        contextMenu.style.backgroundColor = 'white';
        contextMenu.style.border = '1px solid #ddd';
        contextMenu.style.borderRadius = '4px';
        contextMenu.style.boxShadow = '0 2px 10px rgba(0,0,0,0.2)';
        contextMenu.style.zIndex = '1000';
        contextMenu.style.padding = '5px 0';
        contextMenu.innerHTML = `
            <div class="context-menu-item" data-action="edit">Edit Book</div>
            <div class="context-menu-item" data-action="delete">Delete Book</div>
            <div class="context-menu-item" data-action="add-copy">Add Copy</div>
        `;
        document.body.appendChild(contextMenu);

        let selectedBookId = null;
        let selectedBookRow = null;

        document.addEventListener('contextmenu', function(e) {
            const row = e.target.closest('tr[data-id]');
            if (row) {
                e.preventDefault();
                selectedBookId = row.dataset.id;
                selectedBookRow = row;
                contextMenu.style.display = 'block';
                contextMenu.style.left = `${e.pageX}px`;
                contextMenu.style.top = `${e.pageY}px`;
            }
        });

        document.addEventListener('click', () => contextMenu.style.display = 'none');

        contextMenu.addEventListener('click', function(e) {
            const action = e.target.dataset.action;
            if (!action || !selectedBookId) return;
            contextMenu.style.display = 'none';

            switch(action) {
                case 'edit': showEditForm(selectedBookId, selectedBookRow); break;
                case 'delete': deleteSingleBook(selectedBookId, selectedBookRow); break;
                case 'add-copy': addBookCopy(selectedBookId, selectedBookRow); break;
            }
        });
    }

    // Event Listeners
    if (searchInput) searchInput.addEventListener('input', handleSearch);

    const selectAll = document.getElementById('selectAll');
    if (selectAll) {
        selectAll.addEventListener('change', function(e) {
            document.querySelectorAll('.book-checkbox').forEach(checkbox => {
                checkbox.checked = e.target.checked;
                updateRowSelection(checkbox.closest('tr'), checkbox.checked);
            });
        });
    }

    // Load Books Function
    async function loadBooks(retryCount = 0) {
        const MAX_RETRIES = 3;
        const RETRY_DELAY = 1000;
        
        try {
            if (tableBody) tableBody.innerHTML = '<tr><td colspan="6" class="loading">Loading books...</td></tr>';
            
            const response = await fetch(`http://localhost:3000/books?t=${Date.now()}`);
            if (!response.ok) throw new Error(`HTTP error! status: ${response.status}`);
            
            const data = await response.json();
            if (!Array.isArray(data)) throw new Error("Invalid data format");
            
            allBooks = data;
            buildTable(1);
            
        } catch (error) {
            console.error("Load error:", error);
            
            if (retryCount < MAX_RETRIES) {
                setTimeout(() => loadBooks(retryCount + 1), RETRY_DELAY);
            } else if (tableBody) {
                tableBody.innerHTML = `
                    <tr>
                        <td colspan="6" class="error">
                            Failed to load books. Please try again later.<br>
                            <button onclick="window.location.reload()">Retry</button>
                        </td>
                    </tr>
                `;
            }
        }
    }

    function refresh() {
        try {
            const tableBody = document.getElementById('bookList');
            if (tableBody) tableBody.innerHTML = '<tr><td colspan="6">Loading...</td></tr>';
            
            fetch(`http://localhost:3000/books?timestamp=${Date.now()}`)
                .then(response => {
                    if (!response.ok) throw new Error(`Server error: ${response.status}`);
                    return response.json();
                })
                .then(books => {
                    allBooks = books;
                    buildTable(1);
                })
                .catch(error => {
                    console.error('Refresh error:', error);
                    alert(`Refresh failed: ${error.message}`);
                });
        } catch (error) {
            console.error('Refresh initialization error:', error);
            alert('Refresh functionality failed to initialize');
        }
    }


    // Add this function implementation
async function deleteSingleBook(bookId, row) {
    if (!confirm("Are you sure you want to delete this book?")) return;
    
    try {
        const response = await fetch(`http://localhost:3000/books/${bookId}`, {
            method: 'DELETE'
        });
        
        if (!response.ok) throw new Error('Failed to delete book');
        row.remove();
        alert("Book deleted successfully");
    } catch (error) {
        console.error('Error:', error);
        alert('Error deleting book. Please try again.');
    }
}

    // Genre Select Change Handler
    const genreSelect = document.getElementById('genre');
    const customGenre = document.getElementById('customGenre');
    
    if (genreSelect && customGenre) {
        genreSelect.addEventListener('change', function() {
            if (this.value === 'Other') {
                customGenre.style.display = 'block';
                customGenre.required = true;
            } else {
                customGenre.style.display = 'none';
                customGenre.required = false;
                customGenre.value = '';
            }
        });
    }

     // Initial Load
     loadBooks();
    handleFileUpload();
    setupRightClickEditing(); // Add this line

});

// Delete Functions
async function deleteAll() {
    if (!confirm("Are you sure you want to delete all books?")) return;
    
    try {
        const response = await fetch('http://localhost:3000/books', {
            method: 'DELETE'
        });
        
        if (!response.ok) throw new Error('Failed to delete books');
        alert("All books deleted successfully");
        window.location.reload();
    } catch (error) {
        console.error('Error:', error);
        alert('Error deleting books. Please try again.');
    }
}

async function deleteSelected() {
    const selectedCheckboxes = document.querySelectorAll('.book-checkbox:checked');
    if (selectedCheckboxes.length === 0) return alert('Please select books to delete');
    
    try {
        const ids = Array.from(selectedCheckboxes).map(cb => cb.dataset.id);
        const response = await fetch('http://localhost:3000/books/delete-multiple', {
            method: 'DELETE',
            headers: {'Content-Type': 'application/json'},
            body: JSON.stringify({ ids })
        });
        
        if (!response.ok) throw new Error('Failed to delete selected books');
        alert(`${ids.length} books deleted successfully`);
        window.location.reload();
    } catch (error) {
        console.error('Error:', error);
        alert('Error deleting selected books. Please try again.');
    }
}


// Edit Form Functions
function showEditForm(bookId, row) {
    const book = {
        id: bookId,
        title: row.cells[2].textContent,
        author: row.cells[3].textContent,
        genre: row.cells[4].textContent,
        copies: parseInt(row.cells[5].textContent) || 0
    };

    const editForm = document.createElement('div');
    editForm.className = 'edit-form-overlay';
    editForm.innerHTML = `
        <div class="edit-form">
            <h3>Edit Book</h3>
            <div class="form-group">
                <label>Title:</label>
                <input type="text" id="editTitle" value="${book.title}">
            </div>
            <div class="form-group">
                <label>Author:</label>
                <input type="text" id="editAuthor" value="${book.author}">
            </div>
            <div class="form-group">
                <label>Genre:</label>
                <input type="text" id="editGenre" value="${book.genre}">
            </div>
            <div class="form-group">
                <label>Copies:</label>
                <input type="number" id="editCopies" value="${book.copies}">
            </div>
            <div class="form-actions">
                <button id="saveEdit">Save</button>
                <button id="cancelEdit">Cancel</button>
            </div>
        </div>
    `;
    
    document.body.appendChild(editForm);
    
    document.getElementById('cancelEdit').addEventListener('click', () => editForm.remove());
    
    document.getElementById('saveEdit').addEventListener('click', async () => {
        try {
            const updatedData = {
                title: document.getElementById('editTitle').value.trim(),
                author: document.getElementById('editAuthor').value.trim(),
                genre: document.getElementById('editGenre').value.trim(),
                copies: parseInt(document.getElementById('editCopies').value)
            };

            const response = await fetch(`http://localhost:3000/books/${bookId}`, {
                method: 'PUT',
                headers: {
                    'Content-Type': 'application/json'
                },
                body: JSON.stringify(updatedData)
            });

            if (!response.ok) throw new Error('Failed to update book');
            
            // Update the table row directly
            row.cells[2].textContent = updatedData.title;
            row.cells[3].textContent = updatedData.author;
            row.cells[4].textContent = updatedData.genre;
            row.cells[5].textContent = updatedData.copies;
            
            editForm.remove();
            alert('Book updated successfully!');
        } catch (error) {
            console.error('Error:', error);
            alert('Error updating book. Please try again.');
        }
    });
}

// Add Book Copy Function
async function addBookCopy(bookId, row) {
    try {
        const response = await fetch(`http://localhost:3000/books/${bookId}/copies`, {
            method: 'POST'
        });
        
        if (!response.ok) throw new Error('Failed to add copy');
        const data = await response.json();
        row.cells[5].textContent = data.copies;
        alert('Copy added successfully!');
    } catch (error) {
        console.error('Error:', error);
        alert('Error adding copy. Please try again.');
    }
}

// Helper Functions
function capitalizeWords(str) {
    return str.toLowerCase().replace(/\b\w/g, char => char.toUpperCase());
}

function showSuccessMessage(message) {
    const toast = document.createElement('div');
    toast.className = 'toast success';
    toast.textContent = message;
    document.body.appendChild(toast);
    setTimeout(() => toast.remove(), 3000);
}

function showErrorMessage(message) {
    const toast = document.createElement('div');
    toast.className = 'toast error';
    toast.textContent = message;
    document.body.appendChild(toast);
    setTimeout(() => toast.remove(), 5000);
}
// Add these validation functions after the helper functions
function validateForm() {
    const isValidTitle = validateTitle();
    const isValidAuthor = validateAuthor();
    const isValidGenre = validateGenre();
    const isValidCopies = validateCopies();
    const isValidFile = validateFile();

    return isValidTitle && isValidAuthor && isValidGenre && isValidCopies && isValidFile;
}

function validateTitle() {
    const input = document.getElementById('title');
    const error = document.getElementById('titleError');
    const value = input.value.trim();
    
    if (!value) {
        showError(error, 'Title is required');
        return false;
    }
    
    if (value.length < 2 || value.length > 100) {
        showError(error, 'Title must be between 2-100 characters');
        return false;
    }
    
    clearError(error);
    return true;
}

// Author Validation
function validateAuthor() {
    const input = document.getElementById('author');
    const error = document.getElementById('authorError');
    const value = input.value.trim();
    const nameRegex = /^[A-Za-z\s\-.,']+$/;

    if (!value) {
        showError(error, 'Author name is required');
        return false;
    }
    
    if (!nameRegex.test(value)) {
        showError(error, 'Invalid author name format');
        return false;
    }
    
    clearError(error);
    return true;
}

// Genre Validation
function validateGenre() {
    const genreSelect = document.getElementById('genre');
    const customGenre = document.getElementById('customGenre');
    const error = document.getElementById('genreError');
    
    if (genreSelect.value === '') {
        showError(error, 'Please select a genre');
        return false;
    }
    
    if (genreSelect.value === 'Other') {
        const customValue = customGenre.value.trim();
        if (!customValue) {
            showError(error, 'Please specify a custom genre');
            return false;
        }
        if (customValue.length < 3 || customValue.length > 50) {
            showError(error, 'Custom genre must be 3-50 characters');
            return false;
        }
    }
    
    clearError(error);
    return true;
}

// Copies Validation
function validateCopies() {
    const input = document.getElementById('copies');
    const error = document.getElementById('copiesError');
    const value = parseInt(input.value);

    if (isNaN(value)) {
        showError(error, 'Please enter a valid number');
        return false;
    }
    
    if (value < 1 || value > 100) {
        showError(error, 'Copies must be between 1-100');
        return false;
    }
    
    clearError(error);
    return true;
}

// File Validation
function validateFile(file) {
    const error = document.getElementById('fileError');
    if (!error) return true;

    const validTypes = ['image/jpeg', 'image/png'];
    const maxSize = 5 * 1024 * 1024; // 5MB
    
    if (file) {
        if (!validTypes.includes(file.type)) {
            error.textContent = 'Only JPEG/PNG images allowed';
            return false;
        }
        
        if (file.size > maxSize) {
            error.textContent = 'File size exceeds 5MB limit';
            return false;
        }
    }
    
    error.textContent = '';
    return true;
}
// Universal error handling
function showError(element, message) {
    element.textContent = message;
    element.classList.add('visible');
}

function clearError(element) {
    if (!element) {
        console.error('Attempted to clear non-existent error element');
        return;
    }
    element.textContent = '';
    element.classList.remove('visible');
}

// Add these helper functions
function showLoading(show) {
    const submitBtn = document.getElementById('submitBtn');
    const spinner = document.getElementById('spinner');
    
    if (show) {
        submitBtn.disabled = true;
        spinner.style.display = 'inline-block';
        submitBtn.querySelector('.btn-text').textContent = 'Adding...';
    } else {
        submitBtn.disabled = false;
        spinner.style.display = 'none';
        submitBtn.querySelector('.btn-text').textContent = 'Add Book';
    }
}

function showError(element, message) {
    if (!element) {
        console.error('Attempted to show error on non-existent element:', message);
        return;
    }
    element.textContent = message;
    element.classList.add('visible');
}

function clearError(element) {
    element.textContent = '';
    element.classList.remove('visible');
}

// ======================
// FILE UPLOAD SYSTEM
// ======================

// Initialize file upload components
function handleFileUpload() {
    const fileInput = document.getElementById('coverUpload');
    const errorDisplay = document.getElementById('fileError');
    
    if (!fileInput || !errorDisplay) return;

    fileInput.addEventListener('change', function(e) {
        const file = e.target.files[0];
        if (file) validateFile(file);
    });
}


