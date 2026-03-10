// userManagerModule.js
const UserManager = (() => {
    // Private variables
    let allUsers = [];
    let currentPage = 1;
    const USERS_PER_PAGE = 8;
    let currentSortColumn = null;
    let sortDirection = 1;
    
    // DOM Elements
    const tableBody = document.getElementById("userList");
    const container = document.querySelector(".containerTable");
    const searchInput = document.getElementById("searchInput");
    const selectAllCheckbox = document.getElementById("selectAll");
    const addButton = document.querySelector('.add');
    const addForm = document.getElementById('addForm');
    const modalBackdrop = document.getElementById('modalBackdrop');
    const addUserForm = document.getElementById('addUserForm');
    
    // Private methods
    function buildTable(pageNumber, users = allUsers) {
        console.log(`Displaying page ${pageNumber}`);
        
        // Validate page number
        const totalPages = Math.ceil(users.length / USERS_PER_PAGE);
        currentPage = Math.max(1, Math.min(pageNumber, totalPages));
        
        // Calculate which users to show
        const startIndex = (currentPage - 1) * USERS_PER_PAGE;
        const endIndex = startIndex + USERS_PER_PAGE;
        const usersToShow = users.slice(startIndex, endIndex);
        
        // Clear the table
        tableBody.innerHTML = '';
        
        if (usersToShow.length === 0) {
            tableBody.innerHTML = '<tr><td colspan="8">No users found</td></tr>';
            return;
        }
        
        // Add users to table
        usersToShow.forEach(user => {
            const row = document.createElement('tr');
            row.dataset.id = user._id || user.id;
            
            row.innerHTML = `
                 <td><input type="checkbox" class="user-checkbox" data-id="${user._id}"></td>
                    <td>${user.firstName || 'N/A'}</td>
                    <td>${user.middleName || 'N/A'}</td>
                    <td>${user.lastName || 'N/A'}</td>
                    <td>${user.email || 'N/A'}</td>
                    <td>${user.role || 'N/A'}</td>
                    <td>${user.passwordChangeCount || 0}</td>
                    <td>${user.borrowedBooks?.length || 0}</td>
                    `;
            
            // Add event listeners
            row.addEventListener('click', (e) => {
                if (!e.target.classList.contains('user-checkbox')) {
                    const checkbox = row.querySelector('.user-checkbox');
                    checkbox.checked = !checkbox.checked;
                    updateRowSelection(row, checkbox.checked);
                    updateSelectAllCheckbox();
                }
            });
            
            row.querySelector('.user-checkbox').addEventListener('change', () => {
                updateRowSelection(row, row.querySelector('.user-checkbox').checked);
                updateSelectAllCheckbox();
            });
            
            tableBody.appendChild(row);
        });
        
        updatePaginationControls(users);
        updateSelectAllCheckbox();
        
        if (currentSortColumn) {
            updateSortIndicators(currentSortColumn, sortDirection);
        }
    }
    
    function updateRowSelection(row, isSelected) {
        row.classList.toggle('selected', isSelected);
    }
    
    function updateSelectAllCheckbox() {
        if (!selectAllCheckbox) return;
        
        const checkboxes = document.querySelectorAll('.user-checkbox');
        const allChecked = checkboxes.length > 0 && 
                         Array.from(checkboxes).every(cb => cb.checked);
        
        selectAllCheckbox.checked = allChecked;
        selectAllCheckbox.indeterminate = !allChecked && 
                                      Array.from(checkboxes).some(cb => cb.checked);
    }
    
    // Make refresh function available globally
    function refresh() {
    UserManager.refresh();
    }

    function updatePaginationControls(users = allUsers) {
        const existingPagination = document.querySelector('.pagination');
        if (existingPagination) existingPagination.remove();
        
        const totalPages = Math.ceil(users.length / USERS_PER_PAGE);
        if (totalPages <= 1) return;
        
        const paginationDiv = document.createElement('div');
        paginationDiv.className = 'pagination';
        
        paginationDiv.innerHTML = `
            <button ${currentPage === 1 ? 'disabled' : ''} id="prevPage">Previous</button>
            <span>Page ${currentPage} of ${totalPages}</span>
            <button ${currentPage === totalPages ? 'disabled' : ''} id="nextPage">Next</button>
        `;
        
        container.appendChild(paginationDiv);
        
        document.getElementById('prevPage').addEventListener('click', () => {
            if (currentPage > 1) buildTable(currentPage - 1, users);
        });
        
        document.getElementById('nextPage').addEventListener('click', () => {
            if (currentPage < totalPages) buildTable(currentPage + 1, users);
        });
    }
    
    function updateSortIndicators(column, direction) {
    document.querySelectorAll('.sort-indicator').forEach(el => el.remove());

    // Map columns to their table header indexes
    const columnIndexMap = {
        firstName: 1,
        middleName: 2,
        lastName: 3,
        email: 4,
        role: 5,
        passwordChangeCount: 6
    };

    const columnIndex = columnIndexMap[column];
    const headers = document.querySelectorAll('.user-table th');
    
    if (headers[columnIndex]) {
        const indicator = document.createElement('span');
        indicator.className = 'sort-indicator';
        indicator.textContent = direction === 1 ? ' ↑' : ' ↓';
        headers[columnIndex].appendChild(indicator);
    }
}
    
    async function loadUsers() {
  try {
    console.log('[DEBUG] Starting auto-login...');
    
    // Temporary login
    const loginResponse = await fetch('http://localhost:3000/auth/login', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        email: 'admin@gmail.com',
        password: '12345678'
      })
    });

    console.log('[DEBUG] Login status:', loginResponse.status);
    
    if (!loginResponse.ok) {
      const errorData = await loginResponse.json();
      console.error('[DEBUG] Login error:', errorData);
      throw new Error(`Auto-login failed: ${errorData.error}`);
    }

    const { token } = await loginResponse.json();
    console.log('[DEBUG] Received token:', token?.slice(0, 20) + '...');

    // Fetch users
    console.log('[DEBUG] Fetching users...');
    const usersResponse = await fetch('http://localhost:3000/users?page=1&limit=100', {
      headers: {
        'Authorization': `Bearer ${token}`,
        'Content-Type': 'application/json'
      }
    });

    console.log('[DEBUG] Users response status:', usersResponse.status);
    
    if (!usersResponse.ok) {
      const errorText = await usersResponse.text();
      console.error('[DEBUG] Users error:', errorText);
      throw new Error(`Users request failed: ${errorText}`);
    }

    const responseData = await usersResponse.json();
    console.log('[DEBUG] Received users data:', responseData);

    // Handle different response structures
    const users = responseData.data || responseData;
    
    if (!Array.isArray(users)) {
      console.error('[DEBUG] Invalid users format:', typeof users);
      throw new Error('Invalid user data format from server');
    }

    console.log('[DEBUG] Total users received:', users.length);
    allUsers = users;
    buildTable(1);

  } catch (error) {
    console.error('[DEBUG] Full error:', error);
    tableBody.innerHTML = `
      <tr>
        <td colspan="8" class="error">
          ${error.message}
          <button id="retryLoad">Retry</button>
        </td>
      </tr>`;
  }
}
    
    function handleSearch() {
        const searchTerm = searchInput.value.toLowerCase();
        
        if (!searchTerm.trim()) {
            buildTable(1, allUsers);
            return;
        }

        const filteredUsers = allUsers.filter(user => 
            (user.firstName && user.firstName.toLowerCase().includes(searchTerm)) ||
            (user.middleName && user.middleName.toLowerCase().includes(searchTerm)) ||
            (user.lastName && user.lastName.toLowerCase().includes(searchTerm)) ||
            (user.email && user.email.toLowerCase().includes(searchTerm))
        );

        buildTable(1, filteredUsers);
    }
    
    function performSort(column, direction = 1) {
    if (!allUsers || allUsers.length === 0) {
        loadUsers().then(() => performSort(column, direction));
        return;
    }

    currentSortColumn = column;
    sortDirection = direction;
    
    const sortedUsers = [...allUsers].sort((a, b) => {
        // Handle empty/missing values by treating them as empty strings
        const valA = ((a[column] || '') + '').toLowerCase().trim();
        const valB = ((b[column] || '') + '').toLowerCase().trim();
        
        // Numeric comparison for numeric fields (add any numeric fields here)
         if (column === 'borrowedBooks') {
            const countA = a.borrowedBooks?.length || 0;
            const countB = b.borrowedBooks?.length || 0;
            return (countA - countB) * direction;
        }
        
        // Natural sort for strings
        return valA.localeCompare(valB, undefined, { 
            numeric: true, 
            sensitivity: 'base' 
        }) * direction;
    });

    allUsers = sortedUsers;
    buildTable(1);
    updateSortIndicators(column, direction);
}
    
    function showSortMenu() {
        const sortButton = document.querySelector('.sort');
        const existingMenu = document.querySelector('.sort-menu');
        
        if (existingMenu) {
            existingMenu.remove();
            return;
        }

        const sortMenu = document.createElement('div');
        sortMenu.className = 'sort-menu';
        sortMenu.innerHTML = `
            <div class="sort-option" data-column="firstName">First Name (A-Z)</div>
            <div class="sort-option" data-column="firstName" data-dir="-1">First Name (Z-A)</div>
            <div class="sort-option" data-column="middleName">Middle Name (A-Z)</div>
            <div class="sort-option" data-column="middleName" data-dir="-1">Middle Name (Z-A)</div>
            <div class="sort-option" data-column="lastName">Last Name (A-Z)</div>
            <div class="sort-option" data-column="lastName" data-dir="-1">Last Name (Z-A)</div>
            <div class="sort-option" data-column="email">Email (A-Z)</div>
            <div class="sort-option" data-column="email" data-dir="-1">Email (Z-A)</div>
            <div class="sort-option" data-column="role">Role (A-Z)</div>
            <div class="sort-option" data-column="role" data-dir="-1">Role (Z-A)</div>
            <div class="sort-option" data-column="passwordChangeCount">Password Changes (Low-High)</div>
            <div class="sort-option" data-column="passwordChangeCount" data-dir="-1">Password Changes (High-Low)</div>
            <div class="sort-option" data-column="borrowedBooks">Borrowed Books (Low-High)</div>
            <div class="sort-option" data-column="borrowedBooks" data-dir="-1">Borrowed Books (High-Low)</div>
        `;

        const rect = sortButton.getBoundingClientRect();
        sortMenu.style.position = 'absolute';
        sortMenu.style.top = `${rect.bottom + window.scrollY}px`;
        sortMenu.style.left = `${rect.left + window.scrollX}px`;
        document.body.appendChild(sortMenu);

        sortMenu.querySelectorAll('.sort-option').forEach(option => {
            option.addEventListener('click', (e) => {
                e.stopPropagation();
                performSort(option.dataset.column, parseInt(option.dataset.dir || '1'));
                sortMenu.remove();
            });
        });

        const clickHandler = (e) => {
            if (!sortMenu.contains(e.target)) {
                sortMenu.remove();
                document.removeEventListener('click', clickHandler);
            }
        };
        setTimeout(() => document.addEventListener('click', clickHandler), 0);
    }

    //Add user form functionality
    function openAddUserForm() {
        addForm.classList.add('show');
        modalBackdrop.classList.add('show');
        document.body.style.overflow = 'hidden'; // Prevent scrolling when form is open
    }
    
    function closeForm() {
        addForm.classList.remove('show');
        modalBackdrop.classList.remove('show');
        document.body.style.overflow = ''; // Re-enable scrolling
        addUserForm.reset(); // Reset the form when closing
    }
    
    async function handleAddUserSubmit(e) {
        e.preventDefault();
    showLoading();

    try {
        const formData = {
            firstName: document.getElementById('firstName').value.trim(),
            middleName: document.getElementById('middleName').value.trim(),
            lastName: document.getElementById('lastName').value.trim(),
            email: document.getElementById('email').value.trim(),
            role: document.getElementById('role').value,
            password: document.getElementById('password').value
        };

        const confirmPassword = document.getElementById('confirmPassword').value;

        // Add password validation
        if (!formData.password) {
            throw new Error('Password is required');
        }

        if (formData.password !== confirmPassword) {
            throw new Error('Passwords do not match');
        }

        if (formData.password.length < 8) {
            throw new Error('Password must be at least 8 characters');
        }

            
            // Basic validation
            if (!formData.firstName || !formData.lastName || !formData.email || !formData.role) {
                throw new Error('Please fill in all required fields');
            }
            
            // Email validation
            const emailRegex = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
            if (!emailRegex.test(formData.email)) {
                throw new Error('Please enter a valid email address');
            }
            
            // Send to server
            const response = await fetch('http://localhost:3000/users', {
                method: 'POST',
                headers: {
                    'Content-Type': 'application/json'
                },
                body: JSON.stringify(formData)
            });
            
            if (!response.ok) {
                const errorData = await response.json();
                throw new Error(errorData.error || 'Failed to add user');
            }
            
            // Success - refresh the user list
            await loadUsers();
            closeForm();
            
            // Show success message (you can implement this function)
            showNotification('User added successfully', 'success');
            
        } catch (error) {
            console.error('Error adding user:', error);
            showNotification(error.message, 'error');
        } finally {
            hideLoading();
        }
    }
    
    // Utility functions (add these if you don't have them)
    function showLoading() {
        const overlay = document.getElementById('loadingOverlay');
        if (!overlay) {
            console.warn('Loading overlay element not found');
            return;
        }
        overlay.style.display = 'flex';
    }
    
    function hideLoading() {
        const overlay = document.getElementById('loadingOverlay');
        if (overlay) overlay.style.display = 'none';
    }
    
    function showNotification(message, type = 'info') {
        // Implement your notification system here
        alert(`${type}: ${message}`); // Temporary - replace with proper notifications
    }

    function showNotification(message, type = 'info') {
        const notification = document.createElement('div');
        notification.className = `notification ${type}`;
        notification.textContent = message;
        document.body.appendChild(notification);
        
        // Auto-remove after 3 seconds
        setTimeout(() => {
            notification.classList.add('fade-out');
            setTimeout(() => notification.remove(), 500);
        }, 3000);
    }

    //Right Click FUnctionality
    // Add this to your private methods section
    function setupRightClickEditing() {
        const contextMenu = document.getElementById('userContextMenu');
        if (!contextMenu) return;

        let selectedUserId = null;
        let selectedUserRow = null;

        // Show context menu on right-click
        document.addEventListener('contextmenu', function(e) {
            const row = e.target.closest('tr[data-id]');
            if (row) {
                e.preventDefault();
                selectedUserId = row.dataset.id;
                selectedUserRow = row;
                
                // Position the menu at cursor
                contextMenu.style.display = 'block';
                contextMenu.style.left = `${e.pageX}px`;
                contextMenu.style.top = `${e.pageY}px`;
            }
        });

        // Hide context menu on left-click anywhere
        document.addEventListener('click', function() {
            contextMenu.style.display = 'none';
        });

        // Handle context menu actions
        contextMenu.addEventListener('click', function(e) {
            const action = e.target.dataset.action;
            if (!action || !selectedUserId) return;

            contextMenu.style.display = 'none';

            switch(action) {
                case 'edit':
                    showUserEditForm(selectedUserId, selectedUserRow);
                    break;
                case 'delete':
                    deleteSingleUser(selectedUserId, selectedUserRow);
                    break;
            }
        });
    }

    function showUserEditForm(userId, row) {
        // Get current user data from the row
        const user = {
            firstName: row.cells[1].textContent,
            middleName: row.cells[2].textContent,
            lastName: row.cells[3].textContent,
            email: row.cells[4].textContent,
            role: row.cells[5].textContent
    };

    // Create edit form
    const editForm = document.createElement('div');
    editForm.className = 'edit-form-overlay';
    editForm.innerHTML = `
        <div class="edit-form">
            <h3>Edit User</h3>
            <div class="form-group">
                <label>First Name:</label>
                <input type="text" id="editFirstName" value="${user.firstName}">
            </div>
            <div class="form-group">
                <label>Middle Name:</label>
                <input type="text" id="editMiddleName" value="${user.middleName}">
            </div>
            <div class="form-group">
                <label>Last Name:</label>
                <input type="text" id="editLastName" value="${user.lastName}">
            </div>
            <div class="form-group">
                <label>Email:</label>
                <input type="email" id="editEmail" value="${user.email}">
            </div>
            <div class="form-group">
                <label>Role:</label>
                <select id="editRole">
                    <option value="admin" ${user.role === 'admin' ? 'selected' : ''}>Admin</option>
                    <option value="librarian" ${user.role === 'librarian' ? 'selected' : ''}>Librarian</option>
                    <option value="member" ${user.role === 'member' ? 'selected' : ''}>Member</option>
                </select>
            </div>
            <div class="form-actions">
                <button id="saveUserEdit">Save</button>
                <button id="cancelUserEdit">Cancel</button>
            </div>
        </div>
    `;
    document.body.appendChild(editForm);

    // Handle form actions
    document.getElementById('cancelUserEdit').addEventListener('click', function() {
        editForm.remove();
    });

    document.getElementById('saveUserEdit').addEventListener('click', async function() {
        const updatedUser = {
            firstName: document.getElementById('editFirstName').value.trim(),
            middleName: document.getElementById('editMiddleName').value.trim(),
            lastName: document.getElementById('editLastName').value.trim(),
            email: document.getElementById('editEmail').value.trim(),
            role: document.getElementById('editRole').value
        };

        // Basic validation
        if (!updatedUser.firstName || !updatedUser.lastName || !updatedUser.email || !updatedUser.role) {
            alert('Please fill in all required fields');
            return;
        }

        try {
            const response = await fetch(`http://localhost:3000/users/${userId}`, {
                method: 'PUT',
                headers: {
                    'Content-Type': 'application/json',
                },
                body: JSON.stringify(updatedUser)
            });

            const data = await response.json();

            if (response.ok) {
                // Update the row directly
                row.cells[1].textContent = updatedUser.firstName;
                row.cells[2].textContent = updatedUser.middleName;
                row.cells[3].textContent = updatedUser.lastName;
                row.cells[4].textContent = updatedUser.email;
                row.cells[5].textContent = updatedUser.role;
                editForm.remove();
                showNotification('User updated successfully', 'success');
            } else {
                throw new Error(data.error || 'Failed to update user');
            }
        } catch (error) {
            console.error('Error:', error);
            showNotification('Error updating user: ' + error.message, 'error');
        }
    });
    }

    async function deleteSingleUser(userId, row) {
        if (!confirm('Are you sure you want to delete this user?')) return;
    
        try {
            showLoading();
            const response = await fetch(`http://localhost:3000/users/${userId}`, {
                method: 'DELETE',
                headers: {
                    'Accept': 'application/json', // Explicitly request JSON
                    'Content-Type': 'application/json'
                }
            });
    
            // First check if response is OK
            if (!response.ok) {
                // Try to parse error response as JSON, fallback to text if fails
                let errorData;
                try {
                    errorData = await response.json();
                } catch (e) {
                    errorData = await response.text();
                }
                throw new Error(errorData.message || errorData || `Server returned ${response.status}`);
            }
    
            // If successful, parse JSON response
            const data = await response.json();
    
            row.remove();
            showNotification('User deleted successfully', 'success');
            
        } catch (error) {
            console.error('Full delete error:', error);
            showNotification(`Error deleting user: ${error.message}`, 'error');
            
            // If it's an HTML error, show more user-friendly message
            if (error.message.includes('Unexpected token') && error.message.includes('<!DOCTYPE')) {
                showNotification('Server error: Please check your backend is running properly', 'error');
            }
        } finally {
            hideLoading();
        }
    }

    function viewBorrowedBooks(userId, row) {
        // Implement this based on your application needs
        alert(`Viewing borrowed books for user ID: ${userId}`);
        // You would typically fetch and display the books this user has borrowed
    }
    
    // Public API
    return {
        init: function() {
            // Initial load
            loadUsers();
            setupRightClickEditing();
            setupPasswordToggles();
        
            // Event listeners
            if (searchInput) {
                searchInput.addEventListener('input', handleSearch);
            }
            
            if (selectAllCheckbox) {
                selectAllCheckbox.addEventListener('change', function(e) {
                    const checkboxes = document.querySelectorAll('.user-checkbox');
                    checkboxes.forEach(checkbox => {
                        checkbox.checked = e.target.checked;
                        updateRowSelection(checkbox.closest('tr'), checkbox.checked);
                    });
                });
            }

            // Add event listeners for add user functionality
            addButton.addEventListener('click', openAddUserForm);
            modalBackdrop.addEventListener('click', closeForm);
            addUserForm.addEventListener('submit', handleAddUserSubmit);

            document.querySelector('.sort')?.addEventListener('click', showSortMenu);
            document.querySelector('.refresh')?.addEventListener('click', () => this.refresh());
            document.getElementById('deleteAllBtn')?.addEventListener('click', () => this.deleteAllUsers());
            document.getElementById('closeFormButton')?.addEventListener('click', closeForm);
            document.getElementById('deleteSelectedBtn')?.addEventListener('click', () => this.deleteSelected());
        },
        
        refresh: async function() {
            try {
                // Show loading indicator
                showLoading();
                
                // Clear any existing error messages
                const errorRow = document.querySelector('.error');
                if (errorRow) errorRow.remove();
                
                // Clear the table temporarily
                tableBody.innerHTML = '<tr><td colspan="8">Refreshing users...</td></tr>';
                
                // Call loadUsers which will rebuild the table
                await loadUsers();
                
                // Show success notification
                showNotification('User list refreshed', 'success');
            } catch (error) {
                console.error('Refresh failed:', error);
                showNotification('Refresh failed: ' + error.message, 'error');
            } finally {
                hideLoading();
            }
        },

        deleteAllUsers: async function() {
            if (!confirm('WARNING: This will delete ALL users (except admins). Are you absolutely sure?')) {
                return;
            }
        
            try {
                showLoading();
                
                const response = await fetch('http://localhost:3000/users/delete-all', {
                    method: 'DELETE',
                    headers: {
                        'Content-Type': 'application/json'
                    }
                });
        
                const data = await response.json();
        
                if (!response.ok) {
                    throw new Error(data.error || 'Failed to delete all users');
                }
        
                showNotification(`${data.deletedCount} users deleted successfully`, 'success');
                await this.refresh(); // Refresh the user list
                
            } catch (error) {
                console.error('Error deleting all users:', error);
                showNotification(`Error: ${error.message}`, 'error');
            } finally {
                hideLoading();
            }
        },
        
        deleteSelected: async function() {
            const selectedCheckboxes = document.querySelectorAll('.user-checkbox:checked');
            
            if (selectedCheckboxes.length === 0) {
                showNotification('Please select at least one user to delete', 'warning');
                return;
            }
        
            // Create more descriptive confirmation message
            const userNames = [];
            selectedCheckboxes.forEach(checkbox => {
                const row = checkbox.closest('tr');
                const firstName = row.cells[1].textContent;
                const lastName = row.cells[3].textContent;
                userNames.push(`${firstName} ${lastName}`);
            });
        
            const confirmationMessage = `Are you sure you want to delete these ${selectedCheckboxes.length} user(s)?\n\n${userNames.join('\n')}`;
            
            if (!confirm(confirmationMessage)) {
                return;
            }
        
            try {
                showLoading();
                
                const idsToDelete = Array.from(selectedCheckboxes).map(checkbox => checkbox.dataset.id);
                
                const response = await fetch('http://localhost:3000/users/delete-multiple', {
                    method: 'DELETE',
                    headers: {
                        'Content-Type': 'application/json',
                    },
                    body: JSON.stringify({ ids: idsToDelete })
                });
        
                const data = await response.json();
        
                if (!response.ok) {
                    throw new Error(data.error || 'Failed to delete selected users');
                }
        
                showNotification(`${data.deletedCount} user(s) deleted successfully`, 'success');
                await this.refresh(); // Refresh the user list
                
                // Reset select all checkbox
                if (selectAllCheckbox) {
                    selectAllCheckbox.checked = false;
                    selectAllCheckbox.indeterminate = false;
                }
            } catch (error) {
                console.error('Error deleting selected users:', error);
                showNotification(`Error: ${error.message}`, 'error');
            } finally {
                hideLoading();
            }
        }
    };
})();

function setupPasswordToggles() {
    document.querySelectorAll('.toggle-password').forEach(toggle => {
        toggle.addEventListener('click', function() {
            const input = this.previousElementSibling;
            const type = input.type === 'password' ? 'text' : 'password';
            input.type = type;
            
            // Toggle eye icon
            this.classList.toggle('fa-eye');
            this.classList.toggle('fa-eye-slash');
            
            // Update accessibility label
            const label = type === 'password' ? 'Show password' : 'Hide password';
            this.setAttribute('aria-label', label);
        });
    });
}

// Initialize the module when the DOM is ready
document.addEventListener('DOMContentLoaded', () => UserManager.init());