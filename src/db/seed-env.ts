import { config } from "dotenv";
import { resolve } from "node:path";

// Preload .env.local before importing any application modules
config({
  path: [
    resolve(process.cwd(), ".env.local"),
    resolve(process.cwd(), ".env"),
    resolve(process.cwd(), "..", ".env.local"),
    resolve(process.cwd(), "..", "..", ".env.local"),
  ],
  quiet: true,
});
