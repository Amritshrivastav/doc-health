const mongoose = require('mongoose');

const departmentSchema = new mongoose.Schema({
    name: {
        type: String,
        required: true,
        unique: true,
        trim: true
    },
    description: {
        type: String,
        required: true
    },
    head: {
        type: mongoose.Schema.Types.ObjectId,
        ref: 'User'
    },
    doctors: [{
        type: mongoose.Schema.Types.ObjectId,
        ref: 'User'
    }],
    location: {
        floor: Number,
        wing: String,
        roomNumbers: [String]
    },
    operatingHours: {
        monday: { start: String, end: String, isOpen: Boolean },
        tuesday: { start: String, end: String, isOpen: Boolean },
        wednesday: { start: String, end: String, isOpen: Boolean },
        thursday: { start: String, end: String, isOpen: Boolean },
        friday: { start: String, end: String, isOpen: Boolean },
        saturday: { start: String, end: String, isOpen: Boolean },
        sunday: { start: String, end: String, isOpen: Boolean }
    },
    emergencyServices: {
        type: Boolean,
        default: false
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

departmentSchema.pre('save', function (next) {
    this.updatedAt = Date.now();
    next();
});

module.exports = mongoose.model('Department', departmentSchema);