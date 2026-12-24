import http from 'node:http';
import mongoose from 'mongoose';
import { config } from './config.js';
import { createApp } from './app.js';
import { seedUsers } from './seed.js';
import { startSimulator } from './services/simulator.js';
import {attachHub} from './services/hub.js';
import { Prediction } from './models/Prediction.js';
import { ChatMessage } from './models/ChatMessage.js';
import { initPredictionScorer } from './services/predictions.js';

await mongoose.connect(config.mongoUri);
await Promise.all([Prediction.init(), ChatMessage.init()]);
await seedUsers();
initPredictionScorer();
await startSimulator('demo');


const server = http.createServer(createApp());
const wss = attachHub(server);
server.listen(config.port, () => console.log(`API on :${config.port}`));