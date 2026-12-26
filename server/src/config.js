import 'dotenv/config';

export const config = {
  port: Number(process.env.PORT) || 4000,
  mongoUri: process.env.MONGODB_URI,
  jwtSecret: process.env.JWT_SECRET,
  adminEmail: process.env.ADMIN_EMAIL?.toLowerCase(),
  adminPassword: process.env.ADMIN_PASSWORD,
  fanEmail: process.env.FAN_EMAIL?.toLowerCase(),
  fanPassword: process.env.FAN_PASSWORD,
  ballIntervalMs: Number(process.env.BALL_INTERVAL_MS) || 2500,
  demoOvers: Number(process.env.DEMO_OVERS) || 5,
  commentaryPerMin: Number(process.env.COMMENTARY_LLM_PER_MIN) || 20,
  llm: {
    baseUrl: process.env.LLM_BASE_URL ?? 'https://api.groq.com/openai/v1',
    apiKey: process.env.LLM_API_KEY,
    model: process.env.LLM_MODEL ?? 'llama-3.1-8b-instant',
  },
};

if (!config.mongoUri || !config.jwtSecret) {
  throw new Error('MONGODB_URI and JWT_SECRET must be set');
}