const mongoose = require('mongoose');
const User = require('../models/User');
const DoctorSchedule = require('../models/DoctorSchedule');
require('dotenv').config();

async function createSchedules() {
    try {
        await mongoose.connect(process.env.MONGODB_URI || 'mongodb://localhost:27017/hospital_optimizer', {
            useNewUrlParser: true,
            useUnifiedTopology: true,
        });

        console.log('🗓️ Creating doctor schedules...');

        // Get all doctors
        const doctors = await User.find({ role: 'doctor' });
        console.log(`Found ${doctors.length} doctors`);

        // Create schedules for the next 7 days
        const today = new Date();

        for (let i = 0; i < 7; i++) {
            const scheduleDate = new Date(today);
            scheduleDate.setDate(today.getDate() + i);

            for (const doctor of doctors) {
                // Check if schedule already exists
                const existingSchedule = await DoctorSchedule.findOne({
                    doctor: doctor._id,
                    date: scheduleDate
                });

                if (!existingSchedule) {
                    // Create time slots from 9 AM to 5 PM
                    const timeSlots = [];
                    for (let hour = 9; hour < 17; hour++) {
                        timeSlots.push({
                            start: `${hour.toString().padStart(2, '0')}:00`,
                            end: `${hour.toString().padStart(2, '0')}:30`,
                            isAvailable: true,
                            isBooked: false,
                            maxPatients: 1,
                            currentPatients: 0
                        });
                        timeSlots.push({
                            start: `${hour.toString().padStart(2, '0')}:30`,
                            end: `${(hour + 1).toString().padStart(2, '0')}:00`,
                            isAvailable: true,
                            isBooked: false,
                            maxPatients: 1,
                            currentPatients: 0
                        });
                    }

                    const schedule = new DoctorSchedule({
                        doctor: doctor._id,
                        date: scheduleDate,
                        timeSlots: timeSlots,
                        isOnLeave: false,
                        overbookingAllowed: false,
                        maxOverbooking: 0,
                        workloadScore: 0,
                        averageConsultationTime: 30,
                        patientSatisfactionScore: 85
                    });

                    await schedule.save();
                    console.log(`✅ Created schedule for Dr. ${doctor.name} on ${scheduleDate.toDateString()}`);
                }
            }
        }

        console.log('🎉 All schedules created successfully!');
        mongoose.connection.close();

    } catch (error) {
        console.error('❌ Error creating schedules:', error);
        mongoose.connection.close();
    }
}

createSchedules();