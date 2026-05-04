const express = require('express');
const User = require('../models/User');
const DoctorSchedule = require('../models/DoctorSchedule');
const Appointment = require('../models/Appointment');
const Department = require('../models/Department');
const AIOptimizer = require('../services/aiOptimizer');
const { auth, authorize } = require('../middleware/auth');
const moment = require('moment');

const router = express.Router();

// @route   GET /api/doctors
// @desc    Get all doctors with filters
// @access  Public
router.get('/', async (req, res) => {
    try {
        const { department, specialization, available, rating } = req.query;

        let query = { role: 'doctor', isActive: true };

        if (department) {
            query.department = department;
        }

        if (specialization) {
            query.specialization = { $regex: specialization, $options: 'i' };
        }

        if (rating) {
            query.rating = { $gte: parseFloat(rating) };
        }

        const doctors = await User.find(query)
            .select('-password')
            .populate('department', 'name location')
            .sort({ rating: -1, name: 1 });

        // If available filter is requested, check today's availability
        if (available === 'true') {
            const today = moment().startOf('day').toDate();
            const availableDoctors = [];

            for (const doctor of doctors) {
                const schedule = await DoctorSchedule.findOne({
                    doctor: doctor._id,
                    date: today,
                    isOnLeave: false
                });

                if (schedule && schedule.timeSlots.some(slot => slot.isAvailable && !slot.isBooked)) {
                    availableDoctors.push(doctor);
                }
            }

            return res.json({
                success: true,
                doctors: availableDoctors,
                count: availableDoctors.length
            });
        }

        res.json({
            success: true,
            doctors,
            count: doctors.length
        });
    } catch (error) {
        console.error('Get doctors error:', error);
        res.status(500).json({ message: 'Error retrieving doctors' });
    }
});

// @route   GET /api/doctors/:id
// @desc    Get doctor by ID with detailed info
// @access  Public
router.get('/:id', async (req, res) => {
    try {
        const doctor = await User.findById(req.params.id)
            .select('-password')
            .populate('department', 'name location operatingHours');

        if (!doctor || doctor.role !== 'doctor') {
            return res.status(404).json({ message: 'Doctor not found' });
        }

        // Get doctor's availability for next 7 days
        const startDate = moment().startOf('day').toDate();
        const endDate = moment().add(7, 'days').startOf('day').toDate();

        const schedules = await DoctorSchedule.find({
            doctor: doctor._id,
            date: { $gte: startDate, $lte: endDate }
        }).sort({ date: 1 });

        // Get recent reviews/ratings
        const recentAppointments = await Appointment.find({
            doctor: doctor._id,
            status: 'completed',
            rating: { $exists: true }
        })
            .populate('patient', 'name')
            .sort({ appointmentDate: -1 })
            .limit(5);

        const reviews = recentAppointments.map(apt => ({
            patientName: apt.patient.name,
            rating: apt.rating,
            review: apt.notes.patient,
            date: apt.appointmentDate
        }));

        res.json({
            success: true,
            doctor: {
                ...doctor.toObject(),
                availability: schedules,
                recentReviews: reviews
            }
        });
    } catch (error) {
        console.error('Get doctor error:', error);
        res.status(500).json({ message: 'Error retrieving doctor details' });
    }
});

// @route   GET /api/doctors/:id/availability
// @desc    Get doctor's availability for specific date range
// @access  Public
router.get('/:id/availability', async (req, res) => {
    try {
        const { startDate, endDate } = req.query;

        if (!startDate || !endDate) {
            return res.status(400).json({ message: 'Start date and end date are required' });
        }

        const schedules = await DoctorSchedule.find({
            doctor: req.params.id,
            date: {
                $gte: new Date(startDate),
                $lte: new Date(endDate)
            }
        }).sort({ date: 1 });

        const availability = schedules.map(schedule => ({
            date: schedule.date,
            isOnLeave: schedule.isOnLeave,
            leaveReason: schedule.leaveReason,
            availableSlots: schedule.timeSlots.filter(slot =>
                slot.isAvailable && !slot.isBooked
            ),
            workloadScore: schedule.workloadScore
        }));

        res.json({
            success: true,
            availability
        });
    } catch (error) {
        console.error('Get availability error:', error);
        res.status(500).json({ message: 'Error retrieving availability' });
    }
});

// @route   POST /api/doctors/schedule
// @desc    Set doctor's schedule (Doctor only)
// @access  Private (Doctor)
router.post('/schedule', auth, authorize('doctor'), async (req, res) => {
    try {
        const { date, timeSlots, isOnLeave, leaveReason } = req.body;

        // Check if schedule already exists for this date
        let schedule = await DoctorSchedule.findOne({
            doctor: req.user.id,
            date: new Date(date)
        });

        if (schedule) {
            // Update existing schedule
            schedule.timeSlots = timeSlots;
            schedule.isOnLeave = isOnLeave || false;
            schedule.leaveReason = leaveReason;
        } else {
            // Create new schedule
            schedule = new DoctorSchedule({
                doctor: req.user.id,
                date: new Date(date),
                timeSlots,
                isOnLeave: isOnLeave || false,
                leaveReason
            });
        }

        // Calculate workload score
        const totalSlots = timeSlots.length;
        const availableSlots = timeSlots.filter(slot => slot.isAvailable).length;
        schedule.workloadScore = Math.round(((totalSlots - availableSlots) / totalSlots) * 100);

        await schedule.save();

        res.json({
            success: true,
            schedule,
            message: 'Schedule updated successfully'
        });
    } catch (error) {
        console.error('Set schedule error:', error);
        res.status(500).json({ message: 'Error setting schedule' });
    }
});

// @route   PUT /api/doctors/schedule/:scheduleId/emergency-override
// @desc    Emergency override for doctor schedule (Admin only)
// @access  Private (Admin)
router.put('/schedule/:scheduleId/emergency-override', auth, authorize('admin'), async (req, res) => {
    try {
        const { reason, timeSlots } = req.body;

        const schedule = await DoctorSchedule.findById(req.params.scheduleId);

        if (!schedule) {
            return res.status(404).json({ message: 'Schedule not found' });
        }

        // Apply emergency override
        schedule.emergencyOverride = {
            isActive: true,
            reason,
            overrideBy: req.user.id,
            timestamp: new Date()
        };

        if (timeSlots) {
            schedule.timeSlots = timeSlots;
        }

        await schedule.save();

        // Notify affected patients
        const affectedAppointments = await Appointment.find({
            doctor: schedule.doctor,
            appointmentDate: schedule.date,
            status: { $in: ['scheduled', 'confirmed'] }
        }).populate('patient', 'name phone email');

        // Here you would implement notification service
        // notificationService.notifyEmergencyOverride(affectedAppointments, reason);

        res.json({
            success: true,
            schedule,
            affectedAppointments: affectedAppointments.length,
            message: 'Emergency override applied successfully'
        });
    } catch (error) {
        console.error('Emergency override error:', error);
        res.status(500).json({ message: 'Error applying emergency override' });
    }
});

// @route   GET /api/doctors/my-schedule
// @desc    Get doctor's own schedule
// @access  Private (Doctor)
router.get('/my-schedule', auth, authorize('doctor'), async (req, res) => {
    try {
        const { startDate, endDate } = req.query;

        const start = startDate ? new Date(startDate) : moment().startOf('day').toDate();
        const end = endDate ? new Date(endDate) : moment().add(30, 'days').toDate();

        const schedules = await DoctorSchedule.find({
            doctor: req.user.id,
            date: { $gte: start, $lte: end }
        }).sort({ date: 1 });

        // Get appointments for these dates
        const appointments = await Appointment.find({
            doctor: req.user.id,
            appointmentDate: { $gte: start, $lte: end },
            status: { $in: ['scheduled', 'confirmed', 'in-progress'] }
        })
            .populate('patient', 'name phone')
            .sort({ appointmentDate: 1, 'timeSlot.start': 1 });

        res.json({
            success: true,
            schedules,
            appointments
        });
    } catch (error) {
        console.error('Get my schedule error:', error);
        res.status(500).json({ message: 'Error retrieving schedule' });
    }
});

// @route   PUT /api/doctors/schedule/:scheduleId/overbooking
// @desc    Configure overbooking rules
// @access  Private (Doctor/Admin)
router.put('/schedule/:scheduleId/overbooking', auth, authorize('doctor', 'admin'), async (req, res) => {
    try {
        const { overbookingAllowed, maxOverbooking } = req.body;

        const schedule = await DoctorSchedule.findById(req.params.scheduleId);

        if (!schedule) {
            return res.status(404).json({ message: 'Schedule not found' });
        }

        // Check authorization for doctors
        if (req.user.role === 'doctor' && schedule.doctor.toString() !== req.user.id) {
            return res.status(403).json({ message: 'Not authorized' });
        }

        schedule.overbookingAllowed = overbookingAllowed;
        schedule.maxOverbooking = maxOverbooking || 0;

        await schedule.save();

        res.json({
            success: true,
            schedule,
            message: 'Overbooking rules updated successfully'
        });
    } catch (error) {
        console.error('Update overbooking error:', error);
        res.status(500).json({ message: 'Error updating overbooking rules' });
    }
});

// @route   GET /api/doctors/analytics/workload
// @desc    Get doctor workload analytics
// @access  Private (Doctor/Admin)
router.get('/analytics/workload', auth, authorize('doctor', 'admin'), async (req, res) => {
    try {
        const { doctorId, startDate, endDate } = req.query;

        const targetDoctorId = doctorId || req.user.id;

        // Check authorization
        if (req.user.role === 'doctor' && targetDoctorId !== req.user.id) {
            return res.status(403).json({ message: 'Not authorized' });
        }

        const start = startDate ? new Date(startDate) : moment().subtract(30, 'days').toDate();
        const end = endDate ? new Date(endDate) : new Date();

        // Get appointments data
        const appointments = await Appointment.find({
            doctor: targetDoctorId,
            appointmentDate: { $gte: start, $lte: end }
        });

        // Calculate analytics
        const totalAppointments = appointments.length;
        const completedAppointments = appointments.filter(apt => apt.status === 'completed').length;
        const cancelledAppointments = appointments.filter(apt => apt.status === 'cancelled').length;
        const noShowAppointments = appointments.filter(apt => apt.status === 'no-show').length;

        const averageRating = appointments
            .filter(apt => apt.rating)
            .reduce((sum, apt) => sum + apt.rating, 0) /
            appointments.filter(apt => apt.rating).length || 0;

        // Get workload scores
        const schedules = await DoctorSchedule.find({
            doctor: targetDoctorId,
            date: { $gte: start, $lte: end }
        });

        const averageWorkload = schedules.reduce((sum, schedule) =>
            sum + schedule.workloadScore, 0) / schedules.length || 0;

        // Daily breakdown
        const dailyStats = {};
        appointments.forEach(apt => {
            const date = moment(apt.appointmentDate).format('YYYY-MM-DD');
            if (!dailyStats[date]) {
                dailyStats[date] = { total: 0, completed: 0, cancelled: 0 };
            }
            dailyStats[date].total++;
            if (apt.status === 'completed') dailyStats[date].completed++;
            if (apt.status === 'cancelled') dailyStats[date].cancelled++;
        });

        res.json({
            success: true,
            analytics: {
                totalAppointments,
                completedAppointments,
                cancelledAppointments,
                noShowAppointments,
                completionRate: (completedAppointments / totalAppointments * 100) || 0,
                cancellationRate: (cancelledAppointments / totalAppointments * 100) || 0,
                averageRating: Math.round(averageRating * 10) / 10,
                averageWorkload: Math.round(averageWorkload),
                dailyStats
            }
        });
    } catch (error) {
        console.error('Get workload analytics error:', error);
        res.status(500).json({ message: 'Error retrieving workload analytics' });
    }
});

module.exports = router;