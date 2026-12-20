import assert from "node:assert/strict";
import { test } from "node:test";
import React from "react";
import TestRenderer, { act } from "react-test-renderer";
import { useTimelineStore, type PaseoTimelineApi } from "./timeline-store";

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

const flush = () => new Promise<void>((resolve) => setTimeout(resolve, 0));

function Probe({ paseo, agentId, tick }: { paseo: PaseoTimelineApi; agentId: string; tick: number }) {
  const { snapshot } = useTimelineStore(agentId, paseo);
  return React.createElement("probe", { tick, entries: snapshot.entries.length });
}

test("the store hook keeps one upstream subscription across forced re-renders", { timeout: 5000 }, async () => {
  let subscriptions = 0;
  let releases = 0;
  let reads = 0;
  const paseo = {
    agents: {
      ref: () => ({
        timeline: {
          refetch: async () => {
            reads += 1;
            return {
              entries: [
                {
                  timestamp: "2026-01-01T00:00:00.000Z",
                  seqStart: 1,
                  item: { type: "assistant_message", text: "hello", messageId: "m1" },
                },
              ],
            };
          },
          subscribe: () => {
            subscriptions += 1;
            return {
              ready: Promise.resolve(),
              release: () => {
                releases += 1;
              },
            };
          },
        },
      }),
    },
  } as unknown as PaseoTimelineApi;

  let renderer!: TestRenderer.ReactTestRenderer;
  await act(async () => {
    renderer = TestRenderer.create(React.createElement(Probe, { paseo, agentId: "a1", tick: 0 }));
  });
  await act(flush);

  assert.equal(subscriptions, 1);
  assert.ok(reads >= 1 && reads <= 2);
  assert.equal(releases, 0);

  for (let tick = 1; tick <= 5; tick += 1) {
    await act(async () => {
      renderer.update(React.createElement(Probe, { paseo, agentId: "a1", tick }));
    });
    await act(flush);
  }
  assert.equal(subscriptions, 1);
  assert.equal(releases, 0);

  await act(async () => renderer.unmount());
  assert.equal(releases, 1);
});
