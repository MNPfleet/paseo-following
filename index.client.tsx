import type { PluginClientContext } from "@getpaseo/plugin/client";
import { RouteReceipt } from "./client/route-receipt";
import { registerToCommand } from "./client/command";
import { RECEIPT_KIND, RECEIPT_VERSION, ReceiptDataSchema } from "./shared/receipt";

export default function contribute(client: PluginClientContext) {
  registerToCommand(client);
  client.addTimelineRenderer({
    kind: RECEIPT_KIND,
    version: RECEIPT_VERSION,
    schema: ReceiptDataSchema,
    Component: RouteReceipt,
  });
  return () => {};
}
