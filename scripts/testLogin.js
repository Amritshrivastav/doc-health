const fetch = (...args) => import('node-fetch').then(({ default: fetch }) => fetch(...args));

async function testLogin() {
    try {
        console.log('🧪 Testing admin login...');

        const response = await fetch('http://localhost:3002/api/auth/login', {
            method: 'POST',
            headers: {
                'Content-Type': 'application/json'
            },
            body: JSON.stringify({
                email: 'admin@hospital.com',
                password: 'admin123'
            })
        });

        const data = await response.json();

        if (response.ok && data.success) {
            console.log('✅ Admin login successful!');
            console.log('👤 User:', data.user.name);
            console.log('🔑 Role:', data.user.role);
            console.log('📧 Email:', data.user.email);
        } else {
            console.log('❌ Login failed:', data.message);
        }

    } catch (error) {
        console.error('❌ Error testing login:', error.message);
    }
}

testLogin();