import { config } from "dotenv";

config({ path: ".env.test", quiet: true });
config({ path: ".env", quiet: true });

// Never send real SMS from automated tests.
process.env.SMS_SANDBOX = "true";
// Never call the real AI provider from automated tests unless a test opts in with a mock fetch.
process.env.AI_GATEWAY_ENABLED = process.env.AI_GATEWAY_ENABLED ?? "true";
process.env.GROQ_API_KEY = process.env.GROQ_TEST_API_KEY ?? "test-key-not-real";
process.env.GROQ_MODEL = process.env.GROQ_MODEL ?? "openai/gpt-oss-20b";
