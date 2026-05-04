const express = require('express');
const jwt = require('jsonwebtoken');
const User = require('../models/User');
const { auth } = require('../middleware/auth');

const router = express.Router();

// Generate JWT token
const generateToken = (id) => {
    return jwt.sign({ id }, process.env.JWT_SECRET, { expiresIn: '30d' });
};

// @route   POST /api/auth/register
// @desc    Register user
// @access  Public
router.post('/register', async (req, res) => {
    try {
        const { name, email, password, role, phone, ...otherFields } = req.body;

        // Check if user exists
        const existingUser = await User.findOne({ email });
        if (existingUser) {
            return res.status(400).json({ message: 'User already exists' });
        }

        // Clean up empty fields to avoid validation errors
        const cleanedFields = {};
        Object.keys(otherFields).forEach(key => {
            if (otherFields[key] !== '' && otherFields[key] !== null && otherFields[key] !== undefined) {
                cleanedFields[key] = otherFields[key];
            }
        });

        // Handle doctor-specific requirements
        if (role === 'doctor') {
            // Create or find a default department if none provided
            if (!cleanedFields.department) {
                const Department = require('../models/Department');
                let defaultDept = await Department.findOne({ name: 'General Medicine' });

                if (!defaultDept) {
                    defaultDept = new Department({
                        name: 'General Medicine',
                        description: 'General medical services',
                        operatingHours: {
                            monday: { start: '09:00', end: '17:00', isOpen: true },
                            tuesday: { start: '09:00', end: '17:00', isOpen: true },
                            wednesday: { start: '09:00', end: '17:00', isOpen: true },
                            thursday: { start: '09:00', end: '17:00', isOpen: true },
                            friday: { start: '09:00', end: '17:00', isOpen: true },
                            saturday: { start: '09:00', end: '13:00', isOpen: true },
                            sunday: { start: '09:00', end: '13:00', isOpen: false }
                        }
                    });
                    await defaultDept.save();
                }

                cleanedFields.department = defaultDept._id;
            }

            // Set default values for required doctor fields if not provided
            if (!cleanedFields.experience) cleanedFields.experience = 0;
            if (!cleanedFields.consultationFee) cleanedFields.consultationFee = 50;
        }

        // Create user
        const user = new User({
            name,
            email,
            password,
            role,
            phone,
            ...cleanedFields
        });

        await user.save();

        // Generate token
        const token = generateToken(user._id);

        res.status(201).json({
            success: true,
            token,
            user: {
                id: user._id,
                name: user.name,
                email: user.email,
                role: user.role,
                phone: user.phone
            }
        });
    } catch (error) {
        console.error('Registration error:', error);

        // Handle validation errors more gracefully
        if (error.name === 'ValidationError') {
            const validationErrors = Object.values(error.errors).map(err => err.message);
            return res.status(400).json({
                message: 'Validation failed',
                errors: validationErrors
            });
        }

        res.status(500).json({ message: 'Server error during registration' });
    }
});

// @route   POST /api/auth/login
// @desc    Login user
// @access  Public
router.post('/login', async (req, res) => {
    try {
        const { email, password } = req.body;

        // Check if user exists
        const user = await User.findOne({ email }).populate('department');
        if (!user) {
            return res.status(400).json({ message: 'Invalid credentials' });
        }

        // Check password
        const isMatch = await user.comparePassword(password);
        if (!isMatch) {
            return res.status(400).json({ message: 'Invalid credentials' });
        }

        // Update last login
        user.lastLogin = new Date();
        await user.save();

        // Generate token
        const token = generateToken(user._id);

        res.json({
            success: true,
            token,
            user: {
                id: user._id,
                name: user.name,
                email: user.email,
                role: user.role,
                phone: user.phone,
                department: user.department,
                specialization: user.specialization,
                rating: user.rating
            }
        });
    } catch (error) {
        console.error('Login error:', error);
        res.status(500).json({ message: 'Server error during login' });
    }
});

// @route   GET /api/auth/me
// @desc    Get current user
// @access  Private
router.get('/me', auth, async (req, res) => {
    try {
        const user = await User.findById(req.user.id)
            .select('-password')
            .populate('department');

        res.json({
            success: true,
            user
        });
    } catch (error) {
        console.error('Get user error:', error);
        res.status(500).json({ message: 'Server error' });
    }
});

// @route   PUT /api/auth/profile
// @desc    Update user profile
// @access  Private
router.put('/profile', auth, async (req, res) => {
    try {
        const updates = req.body;
        delete updates.password; // Don't allow password updates through this route
        delete updates.role; // Don't allow role changes

        const user = await User.findByIdAndUpdate(
            req.user.id,
            updates,
            { new: true, runValidators: true }
        ).select('-password').populate('department');

        res.json({
            success: true,
            user
        });
    } catch (error) {
        console.error('Profile update error:', error);
        res.status(500).json({ message: 'Server error during profile update' });
    }
});

// @route   PUT /api/auth/change-password
// @desc    Change user password
// @access  Private
router.put('/change-password', auth, async (req, res) => {
    try {
        const { currentPassword, newPassword } = req.body;

        const user = await User.findById(req.user.id);

        // Check current password
        const isMatch = await user.comparePassword(currentPassword);
        if (!isMatch) {
            return res.status(400).json({ message: 'Current password is incorrect' });
        }

        // Update password
        user.password = newPassword;
        await user.save();

        res.json({
            success: true,
            message: 'Password updated successfully'
        });
    } catch (error) {
        console.error('Password change error:', error);
        res.status(500).json({ message: 'Server error during password change' });
    }
});

module.exports = router;