import 'dotenv/config';
import bcrypt from 'bcrypt';
import { connectDatabase, disconnectDatabase } from '../config/db.js';
import { logger } from '../config/logger.js';
import { ROLES, ACCOUNT_STATUS } from '../constants/index.js';
import { User } from '../models/index.js';

const createAdmin = async () => {
  const email = (process.env.ADMIN_EMAIL || 'admin@smartcoworking.local').toLowerCase().trim();
  const password = process.env.ADMIN_PASSWORD;
  const name = process.env.ADMIN_NAME || 'Platform Admin';

  if (!password || password.length < 8) {
    logger.error('ADMIN_PASSWORD env variable (min 8 chars) is required.');
    process.exit(1);
  }

  await connectDatabase();

  const existing = await User.findOne({ email });
  if (existing) {
    logger.info('Admin account already exists.', { email, role: existing.role });
    await disconnectDatabase();
    return;
  }

  const passwordHash = await bcrypt.hash(password, 12);

  const admin = await User.create({
    name,
    email,
    passwordHash,
    role: ROLES.ADMIN,
    isEmailVerified: true,
    accountStatus: ACCOUNT_STATUS.ACTIVE,
  });

  logger.info('Admin account created successfully.', { id: admin._id, email: admin.email });
  await disconnectDatabase();
};

createAdmin().catch(async (err) => {
  logger.error('Failed to create admin account.', { message: err.message });
  await disconnectDatabase();
  process.exit(1);
});
