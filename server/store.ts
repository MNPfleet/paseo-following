import { appendFile, mkdir, readFile } from "node:fs/promises";
import os from "node:os";
import path from "node:path";
import type { DeliveryState } from "../shared/receipt";

export interface RoutingRecord {
  id: string;
  createdAt: string;
  currentAgentId: string;
  workspaceId: string;
  hostId: string | null;
  alias: string;
  targetAgentId: string | null;
  targetName: string | null;
  targetWorkspaceId: string | null;
  targetWorkspaceName: string | null;
  message: string;
  messageLength: number;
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
  return path.join(resolvePaseoHome(env, homeDir), "plugin-data", "paseo-following", "routing-records.jsonl");
}

export async function appendRoutingRecord(filePath: string, record: RoutingRecord): Promise<void> {
  await mkdir(path.dirname(filePath), { recursive: true });
  await appendFile(filePath, `${JSON.stringify(record)}\n`, "utf8");
}

/**
 * Reads the routing log, keeping only the latest record per id: an attempt is
 * written as `pending` before the send and then superseded by its outcome.
 */
export async function readRoutingRecords(filePath: string): Promise<RoutingRecord[]> {
  let content: string;
  try {
    content = await readFile(filePath, "utf8");
  } catch (error) {
    if ((error as NodeJS.ErrnoException).code === "ENOENT") return [];
    throw error;
  }
  const latestById = new Map<string, RoutingRecord>();
  for (const line of content.split("\n")) {
    const trimmed = line.trim();
    if (!trimmed) continue;
    try {
      const record = JSON.parse(trimmed) as RoutingRecord;
      latestById.set(record.id, record);
    } catch {
      // Skip a corrupt line rather than losing the rest of the log.
    }
  }
  return [...latestById.values()];
}
