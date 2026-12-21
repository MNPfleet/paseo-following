import { Component, type ReactNode } from "react";

interface Props {
  agentId: string;
  fallback: ReactNode | ((reset: () => void) => ReactNode);
  children: ReactNode;
}

interface State {
  failed: boolean;
}

/** Catches a card's render failure so the footer shows a named fallback instead of nothing. */
export class CardErrorBoundary extends Component<Props, State> {
  state: State = { failed: false };

  static getDerivedStateFromError(): State {
    return { failed: true };
  }

  componentDidCatch(error: unknown): void {
    // The plugin client API exposes no logger, so keep the failure visible in devtools.
    console.error("[paseo-following] card render failed", error);
  }

  componentDidUpdate(previous: Props): void {
    if (previous.agentId !== this.props.agentId && this.state.failed) {
      this.setState({ failed: false });
    }
  }

  render(): ReactNode {
    if (!this.state.failed) return this.props.children;
    return typeof this.props.fallback === "function"
      ? this.props.fallback(() => this.setState({ failed: false }))
      : this.props.fallback;
  }
}
