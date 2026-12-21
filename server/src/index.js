import http from 'node:http';
import mongoose from 'mongoose';
import { config } from './config.js';
import { createApp } from './app.js';
import { seedUsers } from './seed.js';
import { startSimulator } from './services/simulator.js';

await mongoose.connect(config.mongoUri);
await seedUsers();
await startSimulator('demo');


const server = http.createServer(createApp());
server.listen(config.port, () => console.log(`API on :${config.port}`));