import tailwindcss from "@tailwindcss/vite";
import { devtools } from "@tanstack/devtools-vite";
import { tanstackStart } from "@tanstack/react-start/plugin/vite";
import viteReact from "@vitejs/plugin-react";
import { config as loadEnv } from "dotenv";
import { nitro } from "nitro/vite";
import { defineConfig } from "vite";

loadEnv({ path: [".env.local", ".env"], quiet: true });

const config = defineConfig({
  resolve: { tsconfigPaths: true },
  server: {
    port: Number(process.env.PORT) || 3000,
  },
  plugins: [devtools(), tailwindcss(), tanstackStart(), nitro(), viteReact()],
});

export default config;
