const mongoose = require('mongoose');
require('dotenv').config();

async function checkConnection() {
    try {
        console.log('🔍 Checking MongoDB connection...');

        await mongoose.connect(process.env.MONGODB_URI || 'mongodb://localhost:27017/hospital_optimizer', {
            useNewUrlParser: true,
            useUnifiedTopology: true,
        });

        console.log('✅ MongoDB connected successfully!');
        console.log('📊 Database:', mongoose.connection.name);
        console.log('🌐 Host:', mongoose.connection.host);
        console.log('🔌 Port:', mongoose.connection.port);

        // Check if we have any data
        const User = require('../models/User');
        const userCount = await User.countDocuments();

        if (userCount === 0) {
            console.log('\n⚠️  No users found in database.');
            console.log('💡 Run "npm run seed" to create sample data.');
        } else {
            console.log(`\n👥 Found ${userCount} users in database.`);
        }

        mongoose.connection.close();

    } catch (error) {
        console.error('❌ MongoDB connection failed:', error.message);
        console.log('\n🔧 Troubleshooting steps:');
        console.log('1. Make sure MongoDB is installed and running');
        console.log('2. Check if MongoDB service is started:');
        console.log('   - Windows: net start MongoDB');
        console.log('   - macOS: brew services start mongodb-community');
        console.log('   - Linux: sudo systemctl start mongod');
        console.log('3. Verify connection string in .env file');
        process.exit(1);
    }
}

checkConnection();