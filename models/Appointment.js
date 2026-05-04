const mongoose = require('mongoose');

const appointmentSchema = new mongoose.Schema({
    patient: {
        type: mongoose.Schema.Types.ObjectId,
        ref: 'User',
        required: true
    },
    doctor: {
        type: mongoose.Schema.Types.ObjectId,
        ref: 'User',
        required: true
    },
    department: {
        type: mongoose.Schema.Types.ObjectId,
        ref: 'Department',
        required: true
    },
    appointmentDate: {
        type: Date,
        required: true
    },
    timeSlot: {
        start: {
            type: String,
            required: true
        },
        end: {
            type: String,
            required: true
        }
    },
    type: {
        type: String,
        enum: ['routine', 'follow-up', 'emergency', 'consultation'],
        required: true
    },
    priority: {
        type: String,
        enum: ['low', 'medium', 'high', 'emergency'],
        default: 'medium'
    },
    status: {
        type: String,
        enum: ['scheduled', 'confirmed', 'in-progress', 'completed', 'cancelled', 'no-show'],
        default: 'scheduled'
    },
    reason: {
        type: String,
        required: true
    },
    symptoms: [String],
    notes: {
        patient: String,
        doctor: String,
        admin: String
    },
    // AI Optimization fields
    aiScore: {
        type: Number,
        default: 0
    },
    urgencyScore: {
        type: Number,
        default: 0
    },
    waitingTime: {
        type: Number, // in minutes
        default: 0
    },
    estimatedDuration: {
        type: Number, // in minutes
        default: 30
    },
    // Queue management
    queuePosition: {
        type: Number,
        default: 0
    },
    tokenNumber: {
        type: String
    },
    // Notifications
    remindersSent: [{
        type: {
            type: String,
            enum: ['sms', 'email', 'push']
        },
        sentAt: Date,
        status: {
            type: String,
            enum: ['sent', 'delivered', 'failed']
        }
    }],
    // Rescheduling history
    rescheduleHistory: [{
        previousDate: Date,
        previousTimeSlot: {
            start: String,
            end: String
        },
        reason: String,
        rescheduledAt: Date,
        rescheduledBy: {
            type: mongoose.Schema.Types.ObjectId,
            ref: 'User'
        }
    }],
    // Payment information
    consultationFee: {
        type: Number,
        required: true
    },
    paymentStatus: {
        type: String,
        enum: ['pending', 'paid', 'refunded'],
        default: 'pending'
    },
    paymentMethod: {
        type: String,
        enum: ['cash', 'card', 'insurance', 'online']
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

// Indexes for better query performance
appointmentSchema.index({ doctor: 1, appointmentDate: 1 });
appointmentSchema.index({ patient: 1, appointmentDate: 1 });
appointmentSchema.index({ status: 1, appointmentDate: 1 });
appointmentSchema.index({ priority: 1, aiScore: -1 });

// Update timestamp on save
appointmentSchema.pre('save', function (next) {
    this.updatedAt = Date.now();
    next();
});

// Generate token number
appointmentSchema.pre('save', function (next) {
    if (!this.tokenNumber && this.isNew) {
        const date = new Date(this.appointmentDate);
        const dateStr = date.toISOString().slice(0, 10).replace(/-/g, '');
        const random = Math.floor(Math.random() * 1000).toString().padStart(3, '0');
        this.tokenNumber = `${dateStr}${random}`;
    }
    next();
});

module.exports = mongoose.model('Appointment', appointmentSchema);