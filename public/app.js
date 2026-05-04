// Global variables
let currentUser = null;
let socket = null;
let selectedDoctor = null;
let selectedDate = null;
let selectedTimeSlot = null;
let currentStep = 1;

// API Base URL
const API_BASE = '/api';

// Initialize the application
document.addEventListener('DOMContentLoaded', function () {
    initializeApp();
    setupEventListeners();
    checkAuthStatus();
});

// Initialize application
function initializeApp() {
    // Set minimum date for appointment booking
    const today = new Date();
    const todayString = today.toISOString().split('T')[0];

    const appointmentDateInput = document.getElementById('appointmentDate');
    if (appointmentDateInput) {
        appointmentDateInput.min = todayString;
        appointmentDateInput.value = todayString; // Set default to today
    }

    // Load doctors
    loadDoctors();

    // Initialize Socket.IO if user is authenticated
    if (getAuthToken()) {
        initializeSocket();
    }
}

// Setup event listeners
function setupEventListeners() {
    // Navigation
    document.querySelectorAll('.nav-link').forEach(link => {
        link.addEventListener('click', function (e) {
            e.preventDefault();
            const target = this.getAttribute('href');
            if (target.startsWith('#')) {
                scrollToSection(target);
                setActiveNavLink(this);
            }
        });
    });

    // Forms
    const loginForm = document.getElementById('loginForm');
    if (loginForm) {
        loginForm.addEventListener('submit', handleLogin);
    }

    const registerForm = document.getElementById('registerForm');
    if (registerForm) {
        registerForm.addEventListener('submit', handleRegister);
    }

    // Doctor search and filters
    const doctorSearch = document.getElementById('doctorSearch');
    if (doctorSearch) {
        doctorSearch.addEventListener('input', filterDoctors);
    }

    const departmentFilter = document.getElementById('departmentFilter');
    if (departmentFilter) {
        departmentFilter.addEventListener('change', filterDoctors);
    }

    const specializationFilter = document.getElementById('specializationFilter');
    if (specializationFilter) {
        specializationFilter.addEventListener('change', filterDoctors);
    }

    // Appointment date change
    const appointmentDate = document.getElementById('appointmentDate');
    if (appointmentDate) {
        appointmentDate.addEventListener('change', handleDateChange);
    }

    // Close modals when clicking outside
    window.addEventListener('click', function (e) {
        if (e.target.classList.contains('modal')) {
            closeModal(e.target.id);
        }
    });
}

// Authentication functions
function getAuthToken() {
    return localStorage.getItem('authToken');
}

function setAuthToken(token) {
    localStorage.setItem('authToken', token);
}

function removeAuthToken() {
    localStorage.removeItem('authToken');
}

function checkAuthStatus() {
    const token = getAuthToken();
    if (token) {
        // Verify token with server
        fetchWithAuth('/auth/me')
            .then(response => response.json())
            .then(data => {
                if (data.success) {
                    currentUser = data.user;
                    updateUIForAuthenticatedUser();
                    initializeSocket();
                } else {
                    removeAuthToken();
                }
            })
            .catch(() => {
                removeAuthToken();
            });
    }
}

function updateUIForAuthenticatedUser() {
    const navAuth = document.querySelector('.nav-auth');
    if (navAuth && currentUser) {
        navAuth.innerHTML = `
            <div class="user-menu">
                <span>Welcome, ${currentUser.name}</span>
                <button class="btn btn-outline" onclick="logout()">Logout</button>
            </div>
        `;
    }
}

// Login handler
async function handleLogin(e) {
    e.preventDefault();
    showLoading();

    const formData = new FormData(e.target);
    const loginData = {
        email: formData.get('email'),
        password: formData.get('password')
    };

    try {
        const response = await fetch(`${API_BASE}/auth/login`, {
            method: 'POST',
            headers: {
                'Content-Type': 'application/json'
            },
            body: JSON.stringify(loginData)
        });

        const data = await response.json();

        if (data.success) {
            setAuthToken(data.token);
            currentUser = data.user;
            updateUIForAuthenticatedUser();
            initializeSocket();
            closeModal('loginModal');
            showToast('Login successful!', 'success');
        } else {
            showToast(data.message || 'Login failed', 'error');
        }
    } catch (error) {
        console.error('Login error:', error);
        showToast('Login failed. Please try again.', 'error');
    } finally {
        hideLoading();
    }
}

// Register handler
async function handleRegister(e) {
    e.preventDefault();
    showLoading();

    const formData = new FormData(e.target);
    const registerData = {};

    // Only include non-empty fields
    for (let [key, value] of formData.entries()) {
        if (value && value.trim() !== '') {
            registerData[key] = value.trim();
        }
    }

    // Convert symptoms to array if present
    if (registerData.symptoms) {
        registerData.symptoms = registerData.symptoms.split(',').map(s => s.trim()).filter(s => s);
    }

    // Ensure required fields are present
    if (!registerData.name || !registerData.email || !registerData.password || !registerData.role || !registerData.phone) {
        showToast('Please fill in all required fields', 'error');
        hideLoading();
        return;
    }

    try {
        const response = await fetch(`${API_BASE}/auth/register`, {
            method: 'POST',
            headers: {
                'Content-Type': 'application/json'
            },
            body: JSON.stringify(registerData)
        });

        const data = await response.json();

        if (data.success) {
            setAuthToken(data.token);
            currentUser = data.user;
            updateUIForAuthenticatedUser();
            initializeSocket();
            closeModal('registerModal');
            showToast('Registration successful!', 'success');
        } else {
            if (data.errors && Array.isArray(data.errors)) {
                showToast(data.errors.join(', '), 'error');
            } else {
                showToast(data.message || 'Registration failed', 'error');
            }
        }
    } catch (error) {
        console.error('Registration error:', error);
        showToast('Registration failed. Please try again.', 'error');
    } finally {
        hideLoading();
    }
}

// Logout function
function logout() {
    removeAuthToken();
    currentUser = null;
    if (socket) {
        socket.disconnect();
        socket = null;
    }

    // Reset UI
    const navAuth = document.querySelector('.nav-auth');
    if (navAuth) {
        navAuth.innerHTML = `
            <button class="btn btn-outline" onclick="showLoginModal()">Login</button>
            <button class="btn btn-primary" onclick="showRegisterModal()">Register</button>
        `;
    }

    showToast('Logged out successfully', 'success');
}

// Socket.IO initialization
function initializeSocket() {
    if (!socket && currentUser) {
        socket = io();

        socket.on('connect', () => {
            console.log('Connected to server');

            // Join relevant rooms based on user role
            if (currentUser.role === 'patient') {
                // Patients might want to join queues they're in
            } else if (currentUser.role === 'doctor') {
                socket.emit('join-queue', { doctorId: currentUser.id });
            }
        });

        socket.on('appointment-booked', (data) => {
            if (currentUser.role === 'doctor' && data.doctor === currentUser.id) {
                showToast('New appointment booked!', 'success');
                // Refresh queue or appointments list
            }
        });

        socket.on('appointment-cancelled', (data) => {
            showToast('Appointment cancelled', 'warning');
            // Update UI accordingly
        });

        socket.on('schedule-optimized', (data) => {
            if (currentUser.role === 'doctor' && data.doctor === currentUser.id) {
                showToast('Schedule optimized by AI!', 'success');
            }
        });
    }
}

// Doctor management functions
async function loadDoctors() {
    try {
        const response = await fetch(`${API_BASE}/doctors`);
        const data = await response.json();

        if (data.success) {
            displayDoctors(data.doctors);
            populateFilters(data.doctors);
        }
    } catch (error) {
        console.error('Error loading doctors:', error);
    }
}

function displayDoctors(doctors) {
    const doctorsGrid = document.getElementById('doctorsGrid');
    const doctorsList = document.getElementById('doctorsList');

    if (doctorsGrid) {
        doctorsGrid.innerHTML = doctors.map(doctor => `
            <div class="doctor-card" data-department="${doctor.department?.name || ''}" data-specialization="${doctor.specialization}">
                <div class="doctor-avatar">
                    ${doctor.name.charAt(0).toUpperCase()}
                </div>
                <div class="doctor-name">Dr. ${doctor.name}</div>
                <div class="doctor-specialization">${doctor.specialization}</div>
                <div class="doctor-rating">
                    <div class="stars">
                        ${'★'.repeat(Math.floor(doctor.rating || 0))}${'☆'.repeat(5 - Math.floor(doctor.rating || 0))}
                    </div>
                    <span>(${doctor.rating || 0}/5)</span>
                </div>
                <div class="doctor-info">
                    <span>${doctor.experience || 0} years exp.</span>
                    <span>$${doctor.consultationFee || 0}</span>
                </div>
                <button class="btn btn-primary" onclick="selectDoctorForBooking('${doctor._id}')">
                    Book Appointment
                </button>
            </div>
        `).join('');
    }

    if (doctorsList) {
        doctorsList.innerHTML = doctors.map(doctor => `
            <div class="doctor-option" onclick="selectDoctor('${doctor._id}', this)">
                <div class="doctor-option-avatar">
                    ${doctor.name.charAt(0).toUpperCase()}
                </div>
                <div class="doctor-option-info">
                    <h5>Dr. ${doctor.name}</h5>
                    <p>${doctor.specialization} • $${doctor.consultationFee || 0}</p>
                </div>
            </div>
        `).join('');
    }
}

function populateFilters(doctors) {
    const departments = [...new Set(doctors.map(d => d.department?.name).filter(Boolean))];
    const specializations = [...new Set(doctors.map(d => d.specialization).filter(Boolean))];

    const departmentFilter = document.getElementById('departmentFilter');
    if (departmentFilter) {
        departmentFilter.innerHTML = '<option value="">All Departments</option>' +
            departments.map(dept => `<option value="${dept}">${dept}</option>`).join('');
    }

    const specializationFilter = document.getElementById('specializationFilter');
    if (specializationFilter) {
        specializationFilter.innerHTML = '<option value="">All Specializations</option>' +
            specializations.map(spec => `<option value="${spec}">${spec}</option>`).join('');
    }
}

function filterDoctors() {
    const searchTerm = document.getElementById('doctorSearch')?.value.toLowerCase() || '';
    const departmentFilter = document.getElementById('departmentFilter')?.value || '';
    const specializationFilter = document.getElementById('specializationFilter')?.value || '';

    const doctorCards = document.querySelectorAll('.doctor-card, .doctor-option');

    doctorCards.forEach(card => {
        const name = card.textContent.toLowerCase();
        const department = card.dataset.department || '';
        const specialization = card.dataset.specialization || '';

        const matchesSearch = name.includes(searchTerm);
        const matchesDepartment = !departmentFilter || department === departmentFilter;
        const matchesSpecialization = !specializationFilter || specialization === specializationFilter;

        if (matchesSearch && matchesDepartment && matchesSpecialization) {
            card.style.display = 'block';
        } else {
            card.style.display = 'none';
        }
    });
}

// Appointment booking functions
function selectDoctorForBooking(doctorId) {
    if (!currentUser) {
        showLoginModal();
        return;
    }

    if (currentUser.role !== 'patient') {
        showToast('Only patients can book appointments', 'error');
        return;
    }

    selectedDoctor = doctorId;
    showBookingModal();

    // Auto-advance to step 2 if doctor is pre-selected
    setTimeout(() => {
        nextStep();
    }, 500);
}

function selectDoctor(doctorId, element) {
    selectedDoctor = doctorId;

    // Update UI
    document.querySelectorAll('.doctor-option').forEach(option => {
        option.classList.remove('selected');
    });
    element.classList.add('selected');
}

async function handleDateChange() {
    const dateInput = document.getElementById('appointmentDate');
    if (!dateInput || !selectedDoctor) return;

    selectedDate = dateInput.value;

    // Load available slots and AI recommendations
    await Promise.all([
        loadAvailableSlots(),
        loadAIRecommendations()
    ]);
}

async function loadAvailableSlots() {
    if (!selectedDoctor || !selectedDate) return;

    try {
        const response = await fetch(`${API_BASE}/doctors/${selectedDoctor}/availability?startDate=${selectedDate}&endDate=${selectedDate}`);
        const data = await response.json();

        if (data.success && data.availability.length > 0) {
            const slots = data.availability[0].availableSlots || [];
            displayAvailableSlots(slots);
        } else {
            document.getElementById('slotsGrid').innerHTML = '<p>No available slots for this date.</p>';
        }
    } catch (error) {
        console.error('Error loading available slots:', error);
    }
}

async function loadAIRecommendations() {
    if (!selectedDoctor || !selectedDate || !currentUser) return;

    const appointmentType = document.getElementById('appointmentType')?.value || 'consultation';

    try {
        const response = await fetchWithAuth(`/appointments/ai-recommendations?doctorId=${selectedDoctor}&preferredDate=${selectedDate}&appointmentType=${appointmentType}`);
        const data = await response.json();

        if (data.success) {
            displayAIRecommendations(data.recommendations);
        }
    } catch (error) {
        console.error('Error loading AI recommendations:', error);
    }
}

function displayAvailableSlots(slots) {
    const slotsGrid = document.getElementById('slotsGrid');
    if (!slotsGrid) return;

    slotsGrid.innerHTML = slots.map(slot => `
        <div class="time-slot" onclick="selectTimeSlot('${slot.start}', '${slot.end}', this)">
            ${slot.start} - ${slot.end}
        </div>
    `).join('');
}

function displayAIRecommendations(recommendations) {
    const recommendationsList = document.getElementById('recommendationsList');
    if (!recommendationsList) return;

    recommendationsList.innerHTML = recommendations.slice(0, 6).map(rec => `
        <div class="recommendation-slot" onclick="selectRecommendedSlot('${rec.timeSlot.start}', '${rec.timeSlot.end}', '${rec.date}', this)">
            <div>${rec.timeSlot.start} - ${rec.timeSlot.end}</div>
            <div class="ai-score">Score: ${rec.score}</div>
            <div style="font-size: 0.8rem; color: #64748b;">
                ${new Date(rec.date).toLocaleDateString()}
            </div>
        </div>
    `).join('');
}

function selectTimeSlot(start, end, element) {
    selectedTimeSlot = { start, end };

    // Update UI
    document.querySelectorAll('.time-slot, .recommendation-slot').forEach(slot => {
        slot.classList.remove('selected');
    });
    element.classList.add('selected');
}

function selectRecommendedSlot(start, end, date, element) {
    selectedTimeSlot = { start, end };
    selectedDate = date;

    // Update date input
    const dateInput = document.getElementById('appointmentDate');
    if (dateInput) {
        dateInput.value = new Date(date).toISOString().split('T')[0];
    }

    // Update UI
    document.querySelectorAll('.time-slot, .recommendation-slot').forEach(slot => {
        slot.classList.remove('selected');
    });
    element.classList.add('selected');
}

// Booking step navigation
function nextStep() {
    if (currentStep === 1) {
        if (!selectedDoctor) {
            showToast('Please select a doctor', 'error');
            return;
        }
    } else if (currentStep === 2) {
        if (!selectedDate || !selectedTimeSlot) {
            showToast('Please select date and time', 'error');
            return;
        }
    } else if (currentStep === 3) {
        const form = document.getElementById('appointmentForm');
        if (!form.checkValidity()) {
            form.reportValidity();
            return;
        }
    }

    if (currentStep < 4) {
        currentStep++;
        updateBookingStep();
    }
}

function previousStep() {
    if (currentStep > 1) {
        currentStep--;
        updateBookingStep();
    }
}

function updateBookingStep() {
    // Update step indicators
    document.querySelectorAll('.step').forEach((step, index) => {
        if (index + 1 <= currentStep) {
            step.classList.add('active');
        } else {
            step.classList.remove('active');
        }
    });

    // Show/hide step content
    document.querySelectorAll('.booking-step').forEach((step, index) => {
        step.style.display = index + 1 === currentStep ? 'block' : 'none';
    });

    // Update buttons
    const prevBtn = document.getElementById('prevBtn');
    const nextBtn = document.getElementById('nextBtn');
    const confirmBtn = document.getElementById('confirmBtn');

    if (prevBtn) prevBtn.style.display = currentStep > 1 ? 'block' : 'none';
    if (nextBtn) nextBtn.style.display = currentStep < 4 ? 'block' : 'none';
    if (confirmBtn) confirmBtn.style.display = currentStep === 4 ? 'block' : 'none';

    // Update step 4 summary
    if (currentStep === 4) {
        updateAppointmentSummary();
    }
}

function updateAppointmentSummary() {
    const summaryContainer = document.getElementById('appointmentSummary');
    if (!summaryContainer) return;

    const form = document.getElementById('appointmentForm');
    const formData = new FormData(form);

    // Get doctor info (you'd need to store this when selecting)
    const doctorName = document.querySelector('.doctor-option.selected .doctor-option-info h5')?.textContent || 'Selected Doctor';

    summaryContainer.innerHTML = `
        <div class="appointment-summary-card">
            <h5>Appointment Summary</h5>
            <div class="summary-item">
                <strong>Doctor:</strong> ${doctorName}
            </div>
            <div class="summary-item">
                <strong>Date:</strong> ${new Date(selectedDate).toLocaleDateString()}
            </div>
            <div class="summary-item">
                <strong>Time:</strong> ${selectedTimeSlot.start} - ${selectedTimeSlot.end}
            </div>
            <div class="summary-item">
                <strong>Type:</strong> ${formData.get('type')}
            </div>
            <div class="summary-item">
                <strong>Priority:</strong> ${formData.get('priority')}
            </div>
            <div class="summary-item">
                <strong>Reason:</strong> ${formData.get('reason')}
            </div>
        </div>
    `;
}

async function confirmAppointment() {
    if (!currentUser || !selectedDoctor || !selectedDate || !selectedTimeSlot) {
        showToast('Missing required information', 'error');
        return;
    }

    showLoading();

    const form = document.getElementById('appointmentForm');
    const formData = new FormData(form);

    const appointmentData = {
        doctorId: selectedDoctor,
        departmentId: null, // You'd need to get this from doctor data
        appointmentDate: selectedDate,
        timeSlot: selectedTimeSlot,
        type: formData.get('type'),
        priority: formData.get('priority'),
        reason: formData.get('reason'),
        symptoms: formData.get('symptoms') ? formData.get('symptoms').split(',').map(s => s.trim()) : []
    };

    try {
        const response = await fetchWithAuth('/appointments', {
            method: 'POST',
            headers: {
                'Content-Type': 'application/json'
            },
            body: JSON.stringify(appointmentData)
        });

        const data = await response.json();

        if (data.success) {
            showToast('Appointment booked successfully!', 'success');
            closeModal('bookingModal');
            resetBookingForm();
        } else {
            showToast(data.message || 'Failed to book appointment', 'error');
        }
    } catch (error) {
        console.error('Error booking appointment:', error);
        showToast('Failed to book appointment. Please try again.', 'error');
    } finally {
        hideLoading();
    }
}

function resetBookingForm() {
    currentStep = 1;
    selectedDoctor = null;
    selectedDate = null;
    selectedTimeSlot = null;

    // Reset form
    const form = document.getElementById('appointmentForm');
    if (form) form.reset();

    // Reset UI
    document.querySelectorAll('.doctor-option, .time-slot, .recommendation-slot').forEach(el => {
        el.classList.remove('selected');
    });

    updateBookingStep();
}

// Utility functions
async function fetchWithAuth(url, options = {}) {
    const token = getAuthToken();
    if (!token) {
        throw new Error('No authentication token');
    }

    const headers = {
        'Authorization': `Bearer ${token}`,
        ...options.headers
    };

    return fetch(`${API_BASE}${url}`, {
        ...options,
        headers
    });
}

function showLoading() {
    const spinner = document.getElementById('loadingSpinner');
    if (spinner) spinner.style.display = 'flex';
}

function hideLoading() {
    const spinner = document.getElementById('loadingSpinner');
    if (spinner) spinner.style.display = 'none';
}

function showToast(message, type = 'success') {
    const container = document.getElementById('toastContainer');
    if (!container) return;

    const toast = document.createElement('div');
    toast.className = `toast ${type}`;
    toast.innerHTML = `
        <i class="fas fa-${type === 'success' ? 'check-circle' : type === 'error' ? 'exclamation-circle' : 'exclamation-triangle'}"></i>
        <span>${message}</span>
    `;

    container.appendChild(toast);

    // Auto remove after 5 seconds
    setTimeout(() => {
        if (toast.parentNode) {
            toast.parentNode.removeChild(toast);
        }
    }, 5000);
}

// Modal functions
function showLoginModal() {
    document.getElementById('loginModal').style.display = 'block';
}

function showRegisterModal() {
    document.getElementById('registerModal').style.display = 'block';
}

function showBookingModal() {
    if (!currentUser) {
        showLoginModal();
        return;
    }
    document.getElementById('bookingModal').style.display = 'block';
    currentStep = 1;
    updateBookingStep();
}

function closeModal(modalId) {
    document.getElementById(modalId).style.display = 'none';
}

function switchToRegister() {
    closeModal('loginModal');
    showRegisterModal();
}

function switchToLogin() {
    closeModal('registerModal');
    showLoginModal();
}

// Role field toggle
function toggleRoleFields() {
    const role = document.getElementById('registerRole').value;
    const patientFields = document.getElementById('patientFields');
    const doctorFields = document.getElementById('doctorFields');

    if (patientFields) patientFields.style.display = role === 'patient' ? 'block' : 'none';
    if (doctorFields) doctorFields.style.display = role === 'doctor' ? 'block' : 'none';
}

// Navigation functions
function scrollToSection(target) {
    const element = document.querySelector(target);
    if (element) {
        element.scrollIntoView({ behavior: 'smooth' });
    }
}

function scrollToFeatures() {
    scrollToSection('#features');
}

function setActiveNavLink(activeLink) {
    document.querySelectorAll('.nav-link').forEach(link => {
        link.classList.remove('active');
    });
    activeLink.classList.add('active');
}

function toggleMobileMenu() {
    const navMenu = document.getElementById('navMenu');
    if (navMenu) {
        navMenu.classList.toggle('active');
    }
}

// Doctor filter functions
document.addEventListener('DOMContentLoaded', function () {
    const filterBtns = document.querySelectorAll('.filter-btn');
    filterBtns.forEach(btn => {
        btn.addEventListener('click', function () {
            // Remove active class from all buttons
            filterBtns.forEach(b => b.classList.remove('active'));
            // Add active class to clicked button
            this.classList.add('active');

            // Filter doctors
            const filter = this.dataset.filter;
            const doctorCards = document.querySelectorAll('.doctor-card');

            doctorCards.forEach(card => {
                if (filter === 'all' || card.dataset.specialization.toLowerCase().includes(filter)) {
                    card.style.display = 'block';
                } else {
                    card.style.display = 'none';
                }
            });
        });
    });
});