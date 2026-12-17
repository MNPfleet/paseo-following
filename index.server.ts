import type { PluginServerContext } from "@getpaseo/plugin/server";
import { contribute } from "./server/entry";

export default function contributeServer(server: PluginServerContext) {
  return contribute(server);
}
