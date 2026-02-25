const bcrypt = require('bcrypt');

const storedHash = '$2b$12$LQv3c1yqBWVHxkd0LHAkCOYz6TtxMQJqhN8/LewY5lJNgPxU0Gxam';
const testPassword = 'Admin123!';

async function checkPassword() {
  console.log('Testing password:', testPassword);
  console.log('Against hash:', storedHash);
  
  const isValid = await bcrypt.compare(testPassword, storedHash);
  console.log('Password is valid:', isValid);
  
  // Generate new hash for reference
  const newHash = await bcrypt.hash(testPassword, 12);
  console.log('\nNew hash for password "Admin123!":', newHash);
}

checkPassword().catch(console.error);
