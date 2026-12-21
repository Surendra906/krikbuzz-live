import bcrypt from 'bcryptjs';
import { User } from './models/User.js';
import { config } from './config.js';

async function ensureUser({ email, password, name, role }) {
  if (!email || !password) return;
  if (await User.exists({ email })) return;
  await User.create({ email, name, role, passwordHash: await bcrypt.hash(password, 10) });
}

export async function seedUsers() {
  await ensureUser({ email: config.adminEmail, password: config.adminPassword, name: 'Admin', role: 'admin' });
  await ensureUser({ email: config.fanEmail, password: config.fanPassword, name: 'Test Fan', role: 'fan' });
}