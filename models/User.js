const mongoose = require('mongoose');
const bcrypt = require('bcryptjs');

const userSchema = new mongoose.Schema({
    name: {
        type: String,
        required: true,
        trim: true
    },
    email: {
        type: String,
        required: true,
        unique: true,
        lowercase: true,
        trim: true
    },
    password: {
        type: String,
        required: true,
        minlength: 6
    },
    role: {
        type: String,
        enum: ['admin', 'doctor', 'patient'],
        required: true
    },
    phone: {
        type: String,
        required: true
    },
    // Patient specific fields
    dateOfBirth: {
        type: Date,
        required: function () { return this.role === 'patient'; }
    },
    gender: {
        type: String,
        enum: ['male', 'female', 'other'],
        required: function () { return this.role === 'patient'; },
        validate: {
            validator: function (v) {
                // Allow empty/undefined for non-patients
                if (this.role !== 'patient') return true;
                // For patients, require a valid enum value
                return v && ['male', 'female', 'other'].includes(v);
            },
            message: 'Gender must be male, female, or other for patients'
        }
    },
    address: {
        type: String,
        required: function () { return this.role === 'patient'; }
    },
    emergencyContact: {
        name: String,
        phone: String,
        relationship: String
    },
    medicalHistory: [{
        condition: String,
        diagnosedDate: Date,
        status: {
            type: String,
            enum: ['active', 'resolved', 'chronic']
        }
    }],
    // Doctor specific fields
    specialization: {
        type: String,
        required: function () { return this.role === 'doctor'; }
    },
    department: {
        type: mongoose.Schema.Types.ObjectId,
        ref: 'Department',
        required: function () { return this.role === 'doctor'; },
        validate: {
            validator: function (v) {
                // Allow empty/undefined for non-doctors
                if (this.role !== 'doctor') return true;
                // For doctors, require a valid ObjectId or allow temporary null during registration
                return v || this.isNew;
            },
            message: 'Department is required for doctors'
        }
    },
    licenseNumber: {
        type: String,
        required: function () { return this.role === 'doctor'; }
    },
    experience: {
        type: Number,
        required: function () { return this.role === 'doctor'; },
        min: 0
    },
    consultationFee: {
        type: Number,
        required: function () { return this.role === 'doctor'; },
        min: 0
    },
    rating: {
        type: Number,
        default: 0,
        min: 0,
        max: 5
    },
    totalRatings: {
        type: Number,
        default: 0
    },
    isActive: {
        type: Boolean,
        default: true
    },
    lastLogin: {
        type: Date
    },
    createdAt: {
        type: Date,
        default: Date.now
    },
    updatedAt: {
        type: Date,
        default: Date.now
    }
});

// Hash password before saving
userSchema.pre('save', async function (next) {
    if (!this.isModified('password')) return next();

    try {
        const salt = await bcrypt.genSalt(10);
        this.password = await bcrypt.hash(this.password, salt);
        next();
    } catch (error) {
        next(error);
    }
});

// Compare password method
userSchema.methods.comparePassword = async function (candidatePassword) {
    return bcrypt.compare(candidatePassword, this.password);
};

// Update timestamp on save
userSchema.pre('save', function (next) {
    this.updatedAt = Date.now();
    next();
});

module.exports = mongoose.model('User', userSchema);