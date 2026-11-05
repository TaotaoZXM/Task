import fs from "node:fs";
import path from "node:path";

function loadEnvFile() {
  const file = path.join(process.cwd(), ".env");
  if (!fs.existsSync(file)) return;
  const text = fs.readFileSync(file, "utf8");
  for (const line of text.split("\n")) {
    const trimmed = line.trim();
    if (!trimmed || trimmed.startsWith("#")) continue;
    const eq = trimmed.indexOf("=");
    if (eq < 1) continue;
    const key = trimmed.slice(0, eq).trim();
    let value = trimmed.slice(eq + 1).trim();
    if ((value.startsWith('"') && value.endsWith('"')) || (value.startsWith("'") && value.endsWith("'"))) {
      value = value.slice(1, -1);
    }
    if (process.env[key] === undefined) process.env[key] = value;
  }
}

loadEnvFile();

function requiredSecret() {
  const secret = process.env.SECRET?.trim();
  if (secret) return secret;
  if (process.env.NODE_ENV === "production") {
    throw new Error("SECRET is required in production");
  }
  console.warn("[c02] SECRET 未设置，开发环境使用临时密钥。正式部署必须设置 SECRET。");
  return "dev-only-secret-change-me";
}

export const env = {
  port: Number(process.env.PORT || 3920),
  dataDir: path.resolve(process.env.DATA_DIR || path.join(process.cwd(), "data")),
  secret: requiredSecret(),
  deepseekKey: process.env.DEEPSEEK_API_KEY?.trim() || "",
  deepseekModel: process.env.DEEPSEEK_MODEL?.trim() || "deepseek-flash",
  deepseekBase: (process.env.DEEPSEEK_BASE_URL || "https://api.deepseek.com").replace(/\/$/, ""),
  cookieSecure: process.env.COOKIE_SECURE === "1",
  nodeEnv: process.env.NODE_ENV || "development",
};

export const LIMIT_YUAN = 50;
export const WARN_YUAN = 40;
export const LI_PER_YUAN = 1000;
export const CATALOG_VERSION = 1;
