import path from "node:path";
import { fileURLToPath } from "node:url";
import { env } from "./env.js";
import { createApp } from "./http.js";
import { catalogStats } from "./catalog.js";
import { KNOWLEDGE } from "./knowledge.js";

const self = fileURLToPath(import.meta.url);
const invoked = process.argv.some((arg) => {
  try {
    return path.resolve(arg) === self;
  } catch {
    return false;
  }
});

if (invoked) {
  const app = await createApp();
  await app.listen({ port: env.port, host: "0.0.0.0" });
  const stats = catalogStats();
  console.log(`c02 fitness-helper http://127.0.0.1:${env.port}`);
  console.log(`data ${env.dataDir} foods ${stats.foods} portions ${stats.portions} mappings ${stats.mappings} knowledge ${KNOWLEDGE.length}`);
}
