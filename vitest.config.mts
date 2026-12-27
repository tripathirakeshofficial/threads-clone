import react from "@vitejs/plugin-react";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { defineConfig } from "vitest/config";

const __dirname = path.dirname(fileURLToPath(import.meta.url));

const sharedResolve = {
  alias: {
    "@": path.resolve(__dirname, "./"),
  },
};

export default defineConfig({
  resolve: sharedResolve,
  test: {
    globals: true,
    isolate: true,
    fileParallelism: true,
    projects: [
      {
        resolve: sharedResolve,
        test: {
          name: "node",
          globals: true,
          environment: "node",
          isolate: true,
          setupFiles: ["./vitest.node.setup.ts"],
          include: [
            "app/api/**/*.{test,spec}.{ts,tsx}",
            "constants/**/*.{test,spec}.{ts,tsx}",
            "database/**/*.{test,spec}.{ts,tsx}",
            "lib/**/*.{test,spec}.{ts,tsx}",
            "proxy.{test,spec}.{ts,tsx}",
          ],
          exclude: ["node_modules", ".next", "dist"],
        },
      },
      {
        plugins: [react()],
        resolve: sharedResolve,
        test: {
          name: "jsdom",
          globals: true,
          environment: "jsdom",
          pool: "vmThreads",
          isolate: true,
          setupFiles: ["./vitest.setup.ts"],
          include: [
            "app/**/!(api)/**/*.{test,spec}.{ts,tsx}",
            "app/*.{test,spec}.{ts,tsx}",
            "components/**/*.{test,spec}.{ts,tsx}",
            "hooks/**/*.{test,spec}.{ts,tsx}",
          ],
          exclude: ["node_modules", ".next", "dist", "app/api/**"],
        },
      },
    ],
    coverage: {
      provider: "v8",
      reporter: ["text", "html", "lcov"],
      include: [
        "app/**/*.{ts,tsx}",
        "components/**/*.{ts,tsx}",
        "constants/**/*.{ts,tsx}",
        "database/index.ts",
        "database/actions/**/*.{ts,tsx}",
        "database/models/**/*.{ts,tsx}",
        "hooks/**/*.{ts,tsx}",
        "lib/**/*.{ts,tsx}",
        "proxy.ts",
      ],
      exclude: ["**/*.d.ts", "**/*.{test,spec}.{ts,tsx}", "components/ui/**"],
    },
  },
});
