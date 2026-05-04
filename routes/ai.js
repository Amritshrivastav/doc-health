const express = require('express');
const AIOptimizer = require('../services/aiOptimizer');
const Appointment = require('../models/Appointment');
const DoctorSchedule = require('../models/DoctorSchedule');
const User = require('../models/User');
const { auth, authorize } = require('../middleware/auth');
const moment = require('moment');

const router = express.Router();

// @route   POST /api/ai/optimize-schedule
// @desc    Optimize doctor's schedule using AI
// @access  Private (Doctor/Admin)
router.post('/optimize-schedule', auth, authorize('doctor', 'admin'), async (req, res) => {
    try {
        const { doctorId, date } = req.body;

        const targetDoctorId = doctorId || req.user.id;

        // Check authorization for doctors
        if (req.user.role === 'doctor' && targetDoctorId !== req.user.id) {
            return res.status(403).json({ message: 'Not authorized' });
        }

        const optimizedAppointments = await AIOptimizer.optimizeSchedule(
            targetDoctorId,
            new Date(date)
        );

        // Emit real-time update
        req.io.to(`queue-${targetDoctorId}`).emit('schedule-optimized', {
            doctor: targetDoctorId,
            date,
            optimizedOrder: optimizedAppointments.map(apt => ({
                id: apt._id,
                position: apt.queuePosition,
                score: apt.aiScore
            }))
        });

        res.json({
            success: true,
            optimizedAppointments,
            message: 'Schedule optimized successfully'
        });
    } catch (error) {
        console.error('Optimize schedule error:', error);
        res.status(500).json({ message: 'Error optimizing schedule' });
    }
});

// @route   POST /api/ai/advanced-optimization
// @desc    Advanced optimization using linear programming concepts
// @access  Private (Admin)
router.post('/advanced-optimization', auth, authorize('admin'), async (req, res) => {
    try {
        const { doctorId, startDate, endDate } = req.body;

        const dateRange = {
            start: new Date(startDate),
            end: new Date(endDate)
        };

        const optimizationResult = await AIOptimizer.advancedOptimization(doctorId, dateRange);

        res.json({
            success: true,
            optimization: optimizationResult,
            message: 'Advanced optimization completed successfully'
        });
    } catch (error) {
        console.error('Advanced optimization error:', error);
        res.status(500).json({ message: 'Error performing advanced optimization' });
    }
});

// @route   GET /api/ai/recommendations/bulk
// @desc    Get bulk AI recommendations for multiple patients
// @access  Private (Admin)
router.get('/recommendations/bulk', auth, authorize('admin'), async (req, res) => {
    try {
        const { departmentId, date, appointmentType } = req.query;

        // Get pending appointments that need optimization
        const pendingAppointments = await Appointment.find({
            department: departmentId,
            appointmentDate: new Date(date),
            status: 'scheduled',
            aiScore: { $exists: false }
        }).populate('patient doctor');

        const bulkRecommendations = [];

        for (const appointment of pendingAppointments) {
            try {
                const recommendations = await AIOptimizer.recommendTimeSlots(
                    appointment.patient._id,
                    appointment.doctor._id,
                    new Date(date),
                    appointmentType || appointment.type
                );

                bulkRecommendations.push({
                    appointmentId: appointment._id,
                    patientName: appointment.patient.name,
                    doctorName: appointment.doctor.name,
                    currentSlot: appointment.timeSlot,
                    recommendations: recommendations.slice(0, 3) // Top 3 recommendations
                });
            } catch (error) {
                console.error(`Error getting recommendations for appointment ${appointment._id}:`, error);
            }
        }

        res.json({
            success: true,
            bulkRecommendations,
            totalProcessed: pendingAppointments.length
        });
    } catch (error) {
        console.error('Bulk recommendations error:', error);
        res.status(500).json({ message: 'Error generating bulk recommendations' });
    }
});

// @route   POST /api/ai/predict-no-show
// @desc    Predict appointment no-show probability
// @access  Private (Doctor/Admin)
router.post('/predict-no-show', auth, authorize('doctor', 'admin'), async (req, res) => {
    try {
        const { appointmentId } = req.body;

        const appointment = await Appointment.findById(appointmentId)
            .populate('patient doctor');

        if (!appointment) {
            return res.status(404).json({ message: 'Appointment not found' });
        }

        // Simple no-show prediction algorithm
        // In a real implementation, this would use machine learning models
        let noShowProbability = 0;

        // Historical no-show rate for this patient
        const patientHistory = await Appointment.find({
            patient: appointment.patient._id,
            status: { $in: ['completed', 'no-show'] }
        });

        const noShowCount = patientHistory.filter(apt => apt.status === 'no-show').length;
        const totalHistory = patientHistory.length;

        if (totalHistory > 0) {
            noShowProbability += (noShowCount / totalHistory) * 40; // 40% weight
        }

        // Time until appointment
        const hoursUntilAppointment = moment(appointment.appointmentDate).diff(moment(), 'hours');
        if (hoursUntilAppointment < 24) {
            noShowProbability += 20; // Higher risk for same-day appointments
        } else if (hoursUntilAppointment > 168) { // More than a week
            noShowProbability += 15; // Higher risk for far future appointments
        }

        // Appointment type factor
        const typeRisk = {
            'routine': 25,
            'consultation': 15,
            'follow-up': 10,
            'emergency': 5
        };
        noShowProbability += typeRisk[appointment.type] || 15;

        // Day of week factor (weekends typically have higher no-show rates)
        const dayOfWeek = moment(appointment.appointmentDate).day();
        if (dayOfWeek === 0 || dayOfWeek === 6) { // Sunday or Saturday
            noShowProbability += 10;
        }

        // Cap at 100%
        noShowProbability = Math.min(noShowProbability, 100);

        // Risk level
        let riskLevel = 'low';
        if (noShowProbability > 70) riskLevel = 'high';
        else if (noShowProbability > 40) riskLevel = 'medium';

        res.json({
            success: true,
            prediction: {
                appointmentId,
                noShowProbability: Math.round(noShowProbability),
                riskLevel,
                factors: {
                    patientHistory: totalHistory > 0 ? `${noShowCount}/${totalHistory} no-shows` : 'No history',
                    timeUntilAppointment: `${hoursUntilAppointment} hours`,
                    appointmentType: appointment.type,
                    dayOfWeek: moment(appointment.appointmentDate).format('dddd')
                }
            }
        });
    } catch (error) {
        console.error('Predict no-show error:', error);
        res.status(500).json({ message: 'Error predicting no-show probability' });
    }
});

// @route   GET /api/ai/analytics/optimization-impact
// @desc    Get analytics on AI optimization impact
// @access  Private (Admin)
router.get('/analytics/optimization-impact', auth, authorize('admin'), async (req, res) => {
    try {
        const { startDate, endDate, doctorId } = req.query;

        const start = startDate ? new Date(startDate) : moment().subtract(30, 'days').toDate();
        const end = endDate ? new Date(endDate) : new Date();

        let query = {
            appointmentDate: { $gte: start, $lte: end },
            aiScore: { $exists: true }
        };

        if (doctorId) {
            query.doctor = doctorId;
        }

        const optimizedAppointments = await Appointment.find(query);
        const totalAppointments = await Appointment.find({
            appointmentDate: { $gte: start, $lte: end },
            ...(doctorId && { doctor: doctorId })
        });

        // Calculate metrics
        const optimizationRate = (optimizedAppointments.length / totalAppointments.length) * 100;

        const averageAIScore = optimizedAppointments.reduce((sum, apt) =>
            sum + apt.aiScore, 0) / optimizedAppointments.length || 0;

        const completionRateOptimized = optimizedAppointments.filter(apt =>
            apt.status === 'completed').length / optimizedAppointments.length * 100;

        const completionRateTotal = totalAppointments.filter(apt =>
            apt.status === 'completed').length / totalAppointments.length * 100;

        const averageWaitTimeOptimized = optimizedAppointments.reduce((sum, apt) =>
            sum + (apt.waitingTime || 0), 0) / optimizedAppointments.length || 0;

        // Patient satisfaction (based on ratings)
        const ratedOptimized = optimizedAppointments.filter(apt => apt.rating);
        const averageRatingOptimized = ratedOptimized.reduce((sum, apt) =>
            sum + apt.rating, 0) / ratedOptimized.length || 0;

        const ratedTotal = totalAppointments.filter(apt => apt.rating);
        const averageRatingTotal = ratedTotal.reduce((sum, apt) =>
            sum + apt.rating, 0) / ratedTotal.length || 0;

        res.json({
            success: true,
            analytics: {
                optimizationRate: Math.round(optimizationRate * 10) / 10,
                averageAIScore: Math.round(averageAIScore * 10) / 10,
                completionRateImprovement: Math.round((completionRateOptimized - completionRateTotal) * 10) / 10,
                averageWaitTimeOptimized: Math.round(averageWaitTimeOptimized),
                patientSatisfactionImprovement: Math.round((averageRatingOptimized - averageRatingTotal) * 10) / 10,
                totalOptimizedAppointments: optimizedAppointments.length,
                totalAppointments: totalAppointments.length
            }
        });
    } catch (error) {
        console.error('Get optimization analytics error:', error);
        res.status(500).json({ message: 'Error retrieving optimization analytics' });
    }
});

// @route   POST /api/ai/auto-reschedule
// @desc    Auto-reschedule appointments based on AI recommendations
// @access  Private (Admin)
router.post('/auto-reschedule', auth, authorize('admin'), async (req, res) => {
    try {
        const { doctorId, date, reason } = req.body;

        // Get all appointments for the doctor on the specified date
        const appointments = await Appointment.find({
            doctor: doctorId,
            appointmentDate: new Date(date),
            status: { $in: ['scheduled', 'confirmed'] }
        }).populate('patient');

        const rescheduledAppointments = [];
        const failedReschedules = [];

        for (const appointment of appointments) {
            try {
                // Get AI recommendations for next available slots
                const recommendations = await AIOptimizer.recommendTimeSlots(
                    appointment.patient._id,
                    doctorId,
                    moment(date).add(1, 'day').toDate(), // Start from next day
                    appointment.type
                );

                if (recommendations.length > 0) {
                    const bestRecommendation = recommendations[0];

                    // Update appointment
                    appointment.appointmentDate = bestRecommendation.date;
                    appointment.timeSlot = bestRecommendation.timeSlot;
                    appointment.rescheduleHistory.push({
                        previousDate: new Date(date),
                        previousTimeSlot: appointment.timeSlot,
                        reason: reason || 'Auto-rescheduled by AI optimization',
                        rescheduledAt: new Date(),
                        rescheduledBy: req.user.id
                    });

                    await appointment.save();

                    rescheduledAppointments.push({
                        appointmentId: appointment._id,
                        patientName: appointment.patient.name,
                        newDate: bestRecommendation.date,
                        newTimeSlot: bestRecommendation.timeSlot,
                        aiScore: bestRecommendation.score
                    });
                } else {
                    failedReschedules.push({
                        appointmentId: appointment._id,
                        patientName: appointment.patient.name,
                        reason: 'No available slots found'
                    });
                }
            } catch (error) {
                failedReschedules.push({
                    appointmentId: appointment._id,
                    patientName: appointment.patient?.name || 'Unknown',
                    reason: error.message
                });
            }
        }

        res.json({
            success: true,
            rescheduledAppointments,
            failedReschedules,
            totalProcessed: appointments.length,
            successRate: (rescheduledAppointments.length / appointments.length) * 100
        });
    } catch (error) {
        console.error('Auto-reschedule error:', error);
        res.status(500).json({ message: 'Error performing auto-reschedule' });
    }
});

module.exports = router;