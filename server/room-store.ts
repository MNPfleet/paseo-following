import { mkdir, readFile, rename, writeFile } from "node:fs/promises";
import os from "node:os";
import path from "node:path";
import { EMPTY_ROOM_STORE, RoomStoreSchema, type RoomStore } from "../shared/room";
import { resolvePaseoHome } from "./store";

export function resolveRoomStorePath(
  env: NodeJS.ProcessEnv = process.env,
  homeDir: string = os.homedir(),
): string {
  return path.join(resolvePaseoHome(env, homeDir), "plugin-data", "to-router", "rooms.json");
}

export async function readRoomStore(filePath: string): Promise<RoomStore> {
  try {
    const content = await readFile(filePath, "utf8");
    return RoomStoreSchema.parse(JSON.parse(content));
  } catch (error) {
    if ((error as NodeJS.ErrnoException).code === "ENOENT") return EMPTY_ROOM_STORE;
    throw error;
  }
}

export async function writeRoomStore(filePath: string, store: RoomStore): Promise<void> {
  await mkdir(path.dirname(filePath), { recursive: true });
  const temporary = `${filePath}.${process.pid}.tmp`;
  await writeFile(temporary, `${JSON.stringify(store, null, 2)}\n`, "utf8");
  await rename(temporary, filePath);
}
