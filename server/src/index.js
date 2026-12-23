import http from 'node:http';
import mongoose from 'mongoose';
import { config } from './config.js';
import { createApp } from './app.js';
import { seedUsers } from './seed.js';
import { startSimulator } from './services/simulator.js';
import {attachHub} from './services/hub.js';

await mongoose.connect(config.mongoUri);
await seedUsers();
await startSimulator('demo');


const server = http.createServer(createApp());
const wss = attachHub(server);
server.listen(config.port, () => console.log(`API on :${config.port}`));