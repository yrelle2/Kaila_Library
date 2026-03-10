document.addEventListener("DOMContentLoaded", () => {

  setupPasswordToggles();
  // ================= LOGIN FORM HANDLER =================
  const loginForm = document.getElementById("loginForm");
  if (loginForm) {
    const errorElement = document.getElementById("loginError");
    const submitBtn = loginForm.querySelector('button[type="submit"]');

    loginForm.addEventListener("submit", async (e) => {
      e.preventDefault();
      
      // Get form values
      const email = document.getElementById("email").value.trim();
      const password = document.getElementById("password").value;

      // Clear previous errors and show loading state
      errorElement.textContent = "";
      submitBtn.disabled = true;
      submitBtn.innerHTML = '<div class="spinner"></div> Signing In...';

      try {
        // Send login request (Fixed quote mismatch)
        const response = await fetch('http://localhost:3000/auth/login', {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ email, password })
        });

        const data = await response.json();

        // Handle errors
        if (!response.ok) {
          let errorMessage = data.error || "Login failed";
          if (response.status === 401) errorMessage = "Invalid email or password";
          if (response.status === 429) errorMessage = "Too many attempts. Try again later.";
          throw new Error(errorMessage);
        }

        // Verify and store token
        const decodedToken = jwt_decode(data.token);
        
        if (decodedToken.exp * 1000 < Date.now()) {
          throw new Error("Session expired. Please login again.");
        }
        
        localStorage.setItem("authToken", data.token);
        localStorage.setItem("userData", JSON.stringify(decodedToken));

        // Determine redirect URL based on user role
        let redirectPath;
        switch (decodedToken.role.toLowerCase()) {
          case 'member':
            redirectPath = 'borrowersHomePage.html';
            break;
          case 'librarian':
            redirectPath = 'librariansHomePage.html';
            break;
          case 'admin':
            redirectPath = 'adminsHomePage.html';
            break;
          default:
            console.error('Invalid user role:', decodedToken.role);
            logout();
            return;
        } 
        window.location.href = redirectPath; 
      } catch (error) {
        console.error("Login error:", error);
        errorElement.textContent = error.message;
        document.getElementById("password").value = "";
      } finally {
        submitBtn.disabled = false;
        submitBtn.textContent = "Sign In";
      }
    });
  }

  // ================= REGISTRATION FORM HANDLER =================
  const registerForm = document.getElementById("registerForm");
  if (registerForm) {
    const errorElement = document.createElement("div");
    errorElement.className = "error-message";
    registerForm.prepend(errorElement);

    registerForm.addEventListener("submit", async (e) => {
      e.preventDefault();
      
      // Get form values
      const userData = {
        firstName: document.getElementById("firstName").value.trim(),
        middleName: document.getElementById("middleName").value.trim(),
        lastName: document.getElementById("lastName").value.trim(),
        email: document.getElementById("email").value.trim(),
        password: document.getElementById("password").value,
        confirmPassword: document.getElementById("confirm-password").value
      };

      // Clear errors and show loading
      errorElement.textContent = "";
      const submitBtn = registerForm.querySelector('button[type="submit"]');
      submitBtn.disabled = true;
      submitBtn.innerHTML = '<div class="spinner"></div> Registering...';

      try {
        // Validation
        if (!userData.firstName || !userData.lastName || !userData.email || !userData.password) {
          throw new Error("Please fill in all required fields");
        }

        if (userData.password !== userData.confirmPassword) {
          throw new Error("Passwords do not match!");
        }

        // Send registration request (Fixed missing closing quote)
        const response = await fetch('http://localhost:3000/users', {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            ...userData,
            role: "member"
          })
        });

        const data = await response.json();

        if (!response.ok) {
          throw new Error(data.error || "Registration failed");
        }

        // Redirect to login after successful registration
        alert("Registration successful! Please login.");
        window.location.href = "login.html";
      } catch (error) {
        console.error("Registration error:", error);
        errorElement.textContent = error.message;
      } finally {
        submitBtn.disabled = false;
        submitBtn.textContent = "Create Account";
      }
    });
  }
});

// Add this to your auth.js
function setupPasswordToggles() {
  document.querySelectorAll('.toggle-password').forEach(toggle => {
    toggle.addEventListener('click', function() {
      const input = this.parentElement.querySelector('input');
      const isPassword = input.type === 'password';
      
      // Toggle input type
      input.type = isPassword ? 'text' : 'password';
      
      // Toggle eye icon
      this.classList.toggle('fa-eye');
      this.classList.toggle('fa-eye-slash');
      
      // Update accessibility label
      const label = isPassword ? 'Hide password' : 'Show password';
      this.setAttribute('aria-label', label);
    });
  });
}