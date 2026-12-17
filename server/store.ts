import { appendFile, mkdir, readFile } from "node:fs/promises";
import os from "node:os";
import path from "node:path";
import { MAX_STORED_BODY_CHARS, type DeliveryState } from "../shared/receipt";

export interface RoutingRecord {
  id: string;
  createdAt: string;
  currentAgentId: string;
  workspaceId: string;
  hostId: string | null;
  alias: string;
  targetAgentId: string | null;
  targetName: string | null;
  message: string;
  messageLength: number;
  bodyTruncated: boolean;
  deliveryState: DeliveryState;
  error: string | null;
}

export function resolvePaseoHome(env: NodeJS.ProcessEnv = process.env, homeDir: string = os.homedir()): string {
  const raw = env.PASEO_HOME?.trim();
  if (raw && raw.length > 0) {
    if (raw === "~") return homeDir;
    if (raw.startsWith("~/")) return path.join(homeDir, raw.slice(2));
    return path.resolve(raw);
  }
  return path.join(homeDir, ".paseo");
}

export function resolveRoutingLogPath(
  env: NodeJS.ProcessEnv = process.env,
  homeDir: string = os.homedir(),
): string {
  return path.join(resolvePaseoHome(env, homeDir), "plugin-data", "to-router", "routing-records.jsonl");
}

export function capStoredBody(
  message: string,
  maxChars: number = MAX_STORED_BODY_CHARS,
): { message: string; bodyTruncated: boolean } {
  if (message.length <= maxChars) {
    return { message, bodyTruncated: false };
  }
  return { message: message.slice(0, maxChars), bodyTruncated: true };
}

export async function appendRoutingRecord(filePath: string, record: RoutingRecord): Promise<void> {
  await mkdir(path.dirname(filePath), { recursive: true });
  await appendFile(filePath, `${JSON.stringify(record)}\n`, "utf8");
}

export async function readRoutingRecords(filePath: string): Promise<RoutingRecord[]> {
  let content: string;
  try {
    content = await readFile(filePath, "utf8");
  } catch (error) {
    if ((error as NodeJS.ErrnoException).code === "ENOENT") return [];
    throw error;
  }
  const records: RoutingRecord[] = [];
  for (const line of content.split("\n")) {
    const trimmed = line.trim();
    if (!trimmed) continue;
    try {
      records.push(JSON.parse(trimmed) as RoutingRecord);
    } catch {
      // Skip a corrupt line rather than losing the rest of the log.
    }
  }
  return records;
}
