const mongoose = require('mongoose');
const User = require('../models/User');
require('dotenv').config();

async function fixAdmin() {
    try {
        await mongoose.connect(process.env.MONGODB_URI || 'mongodb://localhost:27017/hospital_optimizer', {
            useNewUrlParser: true,
            useUnifiedTopology: true,
        });

        console.log('🔧 Fixing admin password...');

        const admin = await User.findOne({ email: 'admin@hospital.com' });

        if (admin) {
            // Update password - the pre-save hook will hash it
            admin.password = 'admin123';
            await admin.save();

            console.log('✅ Admin password updated successfully!');
            console.log('📧 Email: admin@hospital.com');
            console.log('🔑 Password: admin123');

        } else {
            console.log('❌ Admin user not found');
        }

        mongoose.connection.close();

    } catch (error) {
        console.error('❌ Error:', error);
        mongoose.connection.close();
    }
}

fixAdmin();