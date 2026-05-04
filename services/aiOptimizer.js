const Appointment = require('../models/Appointment');
const DoctorSchedule = require('../models/DoctorSchedule');
const User = require('../models/User');
const moment = require('moment');

class AIOptimizer {

    /**
     * Calculate priority score for appointment scheduling
     * score = urgency + waiting_time + doctor_load_factor
     */
    static calculatePriorityScore(appointmentData, doctorWorkload, waitingTime) {
        const urgencyScores = {
            'emergency': 100,
            'high': 75,
            'medium': 50,
            'low': 25
        };

        const typeScores = {
            'emergency': 100,
            'follow-up': 75,
            'consultation': 50,
            'routine': 25
        };

        const urgencyScore = urgencyScores[appointmentData.priority] || 50;
        const typeScore = typeScores[appointmentData.type] || 50;
        const waitingScore = Math.min(waitingTime * 2, 50); // Max 50 points for waiting
        const workloadFactor = Math.max(0, 50 - doctorWorkload); // Less workload = higher score

        return urgencyScore + typeScore + waitingScore + workloadFactor;
    }

    /**
     * Recommend optimal time slots using AI-based algorithm
     */
    static async recommendTimeSlots(patientId, doctorId, preferredDate, appointmentType) {
        try {
            const doctor = await User.findById(doctorId);
            const patient = await User.findById(patientId);

            if (!doctor || !patient) {
                throw new Error('Doctor or patient not found');
            }

            // Get doctor's schedule for the preferred date and nearby dates
            const dates = this.getDateRange(preferredDate, 7); // Check 7 days
            const schedules = await DoctorSchedule.find({
                doctor: doctorId,
                date: { $in: dates }
            }).populate('doctor');

            // Get historical appointment patterns
            const historicalData = await this.getHistoricalPatterns(doctorId, patientId);

            const recommendations = [];

            for (const schedule of schedules) {
                const availableSlots = schedule.timeSlots.filter(slot =>
                    slot.isAvailable && !slot.isBooked
                );

                for (const slot of availableSlots) {
                    const score = await this.calculateSlotScore(
                        schedule,
                        slot,
                        appointmentType,
                        historicalData,
                        patient
                    );

                    recommendations.push({
                        date: schedule.date,
                        timeSlot: slot,
                        doctor: schedule.doctor,
                        score: score,
                        estimatedWaitTime: await this.estimateWaitTime(doctorId, schedule.date, slot),
                        workloadFactor: schedule.workloadScore
                    });
                }
            }

            // Sort by score (highest first) and return top 10
            return recommendations
                .sort((a, b) => b.score - a.score)
                .slice(0, 10);

        } catch (error) {
            console.error('Error in recommendTimeSlots:', error);
            throw error;
        }
    }

    /**
     * Calculate slot score based on multiple factors
     */
    static async calculateSlotScore(schedule, slot, appointmentType, historicalData, patient) {
        let score = 100; // Base score

        // Time preference scoring
        const hour = parseInt(slot.start.split(':')[0]);
        if (hour >= 9 && hour <= 11) score += 20; // Morning preference
        if (hour >= 14 && hour <= 16) score += 15; // Afternoon preference

        // Doctor workload factor
        score -= schedule.workloadScore * 0.5;

        // Patient satisfaction factor
        score += schedule.patientSatisfactionScore * 0.3;

        // Historical pattern matching
        if (historicalData.preferredTimes.includes(slot.start)) {
            score += 25;
        }

        // Appointment type optimization
        const typeFactors = {
            'emergency': 0, // Emergency doesn't care about optimization
            'follow-up': 10, // Slight preference for familiar times
            'consultation': 15, // Higher optimization for new consultations
            'routine': 20 // Maximum optimization for routine
        };
        score += typeFactors[appointmentType] || 10;

        // Age-based optimization
        const age = moment().diff(patient.dateOfBirth, 'years');
        if (age > 65 && hour >= 9 && hour <= 12) score += 15; // Senior citizens prefer morning
        if (age < 40 && hour >= 17 && hour <= 19) score += 10; // Younger patients prefer evening

        return Math.round(score);
    }

    /**
     * Estimate waiting time for a specific slot
     */
    static async estimateWaitTime(doctorId, date, slot) {
        const appointments = await Appointment.find({
            doctor: doctorId,
            appointmentDate: date,
            'timeSlot.start': { $lt: slot.start },
            status: { $in: ['scheduled', 'confirmed'] }
        });

        const avgConsultationTime = 30; // minutes
        const bufferTime = 5; // minutes between appointments

        return appointments.length * (avgConsultationTime + bufferTime);
    }

    /**
     * Get historical appointment patterns for optimization
     */
    static async getHistoricalPatterns(doctorId, patientId) {
        const pastAppointments = await Appointment.find({
            $or: [
                { doctor: doctorId },
                { patient: patientId }
            ],
            status: 'completed',
            appointmentDate: { $gte: moment().subtract(6, 'months').toDate() }
        });

        const preferredTimes = pastAppointments
            .map(apt => apt.timeSlot.start)
            .reduce((acc, time) => {
                acc[time] = (acc[time] || 0) + 1;
                return acc;
            }, {});

        // Get most frequent times
        const sortedTimes = Object.entries(preferredTimes)
            .sort(([, a], [, b]) => b - a)
            .slice(0, 3)
            .map(([time]) => time);

        return {
            preferredTimes: sortedTimes,
            totalAppointments: pastAppointments.length,
            averageRating: pastAppointments.reduce((sum, apt) => sum + (apt.rating || 0), 0) / pastAppointments.length
        };
    }

    /**
     * Optimize existing appointments using greedy algorithm
     */
    static async optimizeSchedule(doctorId, date) {
        try {
            const appointments = await Appointment.find({
                doctor: doctorId,
                appointmentDate: date,
                status: { $in: ['scheduled', 'confirmed'] }
            }).populate('patient');

            if (appointments.length === 0) return [];

            // Calculate priority scores for all appointments
            const scoredAppointments = appointments.map(apt => ({
                ...apt.toObject(),
                priorityScore: this.calculatePriorityScore(
                    apt,
                    apt.doctor?.workloadScore || 0,
                    moment().diff(apt.createdAt, 'minutes')
                )
            }));

            // Sort by priority score (highest first)
            const optimizedOrder = scoredAppointments.sort((a, b) => b.priorityScore - a.priorityScore);

            // Update queue positions
            for (let i = 0; i < optimizedOrder.length; i++) {
                await Appointment.findByIdAndUpdate(optimizedOrder[i]._id, {
                    queuePosition: i + 1,
                    aiScore: optimizedOrder[i].priorityScore
                });
            }

            return optimizedOrder;

        } catch (error) {
            console.error('Error in optimizeSchedule:', error);
            throw error;
        }
    }

    /**
     * Advanced optimization using linear programming concepts
     */
    static async advancedOptimization(doctorId, dateRange) {
        // This is a simplified version of linear programming optimization
        // In a real implementation, you might use libraries like 'javascript-lp-solver'

        try {
            const appointments = await Appointment.find({
                doctor: doctorId,
                appointmentDate: {
                    $gte: dateRange.start,
                    $lte: dateRange.end
                },
                status: { $in: ['scheduled', 'confirmed'] }
            });

            // Objective: Maximize patient satisfaction while minimizing waiting time
            // Constraints: Doctor availability, appointment duration, priority levels

            const optimizationResult = {
                totalSatisfactionScore: 0,
                averageWaitingTime: 0,
                optimizedAppointments: []
            };

            // Simplified optimization logic
            const priorityGroups = {
                emergency: appointments.filter(apt => apt.priority === 'emergency'),
                high: appointments.filter(apt => apt.priority === 'high'),
                medium: appointments.filter(apt => apt.priority === 'medium'),
                low: appointments.filter(apt => apt.priority === 'low')
            };

            let position = 1;
            const optimizedOrder = [];

            // Process by priority groups
            for (const [priority, group] of Object.entries(priorityGroups)) {
                // Within each priority, optimize by waiting time and patient factors
                const sortedGroup = group.sort((a, b) => {
                    const aWaitTime = moment().diff(a.createdAt, 'minutes');
                    const bWaitTime = moment().diff(b.createdAt, 'minutes');
                    return bWaitTime - aWaitTime; // Longer waiting time first
                });

                for (const apt of sortedGroup) {
                    optimizedOrder.push({
                        ...apt.toObject(),
                        optimizedPosition: position++,
                        satisfactionScore: this.calculateSatisfactionScore(apt)
                    });
                }
            }

            optimizationResult.optimizedAppointments = optimizedOrder;
            optimizationResult.totalSatisfactionScore = optimizedOrder.reduce(
                (sum, apt) => sum + apt.satisfactionScore, 0
            );
            optimizationResult.averageWaitingTime = optimizedOrder.reduce(
                (sum, apt, index) => sum + (index * 30), 0
            ) / optimizedOrder.length;

            return optimizationResult;

        } catch (error) {
            console.error('Error in advancedOptimization:', error);
            throw error;
        }
    }

    /**
     * Calculate patient satisfaction score
     */
    static calculateSatisfactionScore(appointment) {
        let score = 50; // Base score

        // Priority factor
        const priorityScores = { emergency: 100, high: 80, medium: 60, low: 40 };
        score += priorityScores[appointment.priority] || 50;

        // Waiting time penalty
        const waitingMinutes = moment().diff(appointment.createdAt, 'minutes');
        score -= Math.min(waitingMinutes * 0.1, 30);

        // Appointment type factor
        const typeScores = { emergency: 20, 'follow-up': 15, consultation: 10, routine: 5 };
        score += typeScores[appointment.type] || 10;

        return Math.max(0, Math.round(score));
    }

    /**
     * Generate date range for optimization
     */
    static getDateRange(startDate, days) {
        const dates = [];
        const start = moment(startDate);

        for (let i = 0; i < days; i++) {
            dates.push(start.clone().add(i, 'days').toDate());
        }

        return dates;
    }

    /**
     * Real-time workload calculation
     */
    static async calculateDoctorWorkload(doctorId, date) {
        const appointments = await Appointment.find({
            doctor: doctorId,
            appointmentDate: date,
            status: { $in: ['scheduled', 'confirmed', 'in-progress'] }
        });

        const totalMinutes = appointments.reduce((sum, apt) => sum + apt.estimatedDuration, 0);
        const workingHours = 8 * 60; // 8 hours in minutes

        return Math.round((totalMinutes / workingHours) * 100); // Percentage
    }
}

module.exports = AIOptimizer;