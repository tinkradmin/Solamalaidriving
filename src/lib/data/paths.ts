import os from "os";
import path from "path";

const globalForPaths = globalThis as typeof globalThis & {
  __solamalaiDataDir?: string;
};

function resolveInitialDataDir(): string {
  if (process.env.CRM_DATA_DIR?.trim()) {
    return path.resolve(process.env.CRM_DATA_DIR.trim());
  }
  const isServerless = Boolean(
    process.env.VERCEL ||
      process.env.VERCEL_ENV ||
      process.env.AWS_LAMBDA_FUNCTION_NAME ||
      process.env.NETLIFY
  );
  if (isServerless) {
    return path.join(os.tmpdir(), "solamalai-crm-data");
  }
  return path.join(process.cwd(), ".data");
}

export function getDataDir(): string {
  if (!globalForPaths.__solamalaiDataDir) {
    globalForPaths.__solamalaiDataDir = resolveInitialDataDir();
  }
  return globalForPaths.__solamalaiDataDir;
}

export function switchToTempDataDir(): string {
  const tmpDir = path.join(os.tmpdir(), "solamalai-crm-data");
  globalForPaths.__solamalaiDataDir = tmpDir;
  return tmpDir;
}

export function getDbFilePath(): string {
  return path.join(getDataDir(), "preview-db.json");
}
