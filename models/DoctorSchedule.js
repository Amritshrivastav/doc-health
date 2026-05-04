const mongoose = require('mongoose');

const doctorScheduleSchema = new mongoose.Schema({
    doctor: {
        type: mongoose.Schema.Types.ObjectId,
        ref: 'User',
        required: true
    },
    date: {
        type: Date,
        required: true
    },
    timeSlots: [{
        start: {
            type: String,
            required: true
        },
        end: {
            type: String,
            required: true
        },
        isAvailable: {
            type: Boolean,
            default: true
        },
        isBooked: {
            type: Boolean,
            default: false
        },
        appointment: {
            type: mongoose.Schema.Types.ObjectId,
            ref: 'Appointment'
        },
        maxPatients: {
            type: Number,
            default: 1
        },
        currentPatients: {
            type: Number,
            default: 0
        }
    }],
    // Leave management
    isOnLeave: {
        type: Boolean,
        default: false
    },
    leaveReason: {
        type: String,
        enum: ['sick', 'vacation', 'emergency', 'conference', 'other']
    },
    // Emergency overrides
    emergencyOverride: {
        isActive: {
            type: Boolean,
            default: false
        },
        reason: String,
        overrideBy: {
            type: mongoose.Schema.Types.ObjectId,
            ref: 'User'
        },
        timestamp: Date
    },
    // Overbooking rules
    overbookingAllowed: {
        type: Boolean,
        default: false
    },
    maxOverbooking: {
        type: Number,
        default: 0
    },
    // AI optimization data
    workloadScore: {
        type: Number,
        default: 0
    },
    averageConsultationTime: {
        type: Number,
        default: 30 // minutes
    },
    patientSatisfactionScore: {
        type: Number,
        default: 0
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

// Compound index for efficient queries
doctorScheduleSchema.index({ doctor: 1, date: 1 }, { unique: true });
doctorScheduleSchema.index({ date: 1, 'timeSlots.isAvailable': 1 });

doctorScheduleSchema.pre('save', function (next) {
    this.updatedAt = Date.now();
    next();
});

module.exports = mongoose.model('DoctorSchedule', doctorScheduleSchema);