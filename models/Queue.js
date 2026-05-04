const mongoose = require('mongoose');

const queueSchema = new mongoose.Schema({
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
    date: {
        type: Date,
        required: true
    },
    appointments: [{
        appointment: {
            type: mongoose.Schema.Types.ObjectId,
            ref: 'Appointment',
            required: true
        },
        position: {
            type: Number,
            required: true
        },
        estimatedWaitTime: {
            type: Number, // in minutes
            default: 0
        },
        checkedIn: {
            type: Boolean,
            default: false
        },
        checkedInAt: Date,
        calledAt: Date,
        status: {
            type: String,
            enum: ['waiting', 'called', 'in-consultation', 'completed', 'no-show'],
            default: 'waiting'
        }
    }],
    currentPosition: {
        type: Number,
        default: 1
    },
    averageConsultationTime: {
        type: Number,
        default: 30
    },
    totalWaitingPatients: {
        type: Number,
        default: 0
    },
    isActive: {
        type: Boolean,
        default: true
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

// Indexes
queueSchema.index({ doctor: 1, date: 1 }, { unique: true });
queueSchema.index({ department: 1, date: 1 });

queueSchema.pre('save', function (next) {
    this.updatedAt = Date.now();
    this.totalWaitingPatients = this.appointments.filter(apt => apt.status === 'waiting').length;
    next();
});

module.exports = mongoose.model('Queue', queueSchema);