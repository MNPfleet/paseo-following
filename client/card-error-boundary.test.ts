import assert from "node:assert/strict";
import { test } from "node:test";
import React from "react";
import TestRenderer, { act } from "react-test-renderer";
import { CardErrorBoundary } from "./card-error-boundary";

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

function ThrowingCard(): React.ReactNode {
  throw new Error("card exploded");
}

test("the boundary renders its fallback for a throwing card", async () => {
  const original = console.error;
  console.error = () => {};
  try {
    let renderer!: TestRenderer.ReactTestRenderer;
    await act(async () => {
      renderer = TestRenderer.create(
        React.createElement(CardErrorBoundary, {
          agentId: "a1",
          fallback: React.createElement("fallback", null, "Could not render card"),
          children: React.createElement(ThrowingCard),
        }),
      );
    });
    assert.equal(JSON.stringify(renderer.toJSON()).includes("Could not render card"), true);
  } finally {
    console.error = original;
  }
});
