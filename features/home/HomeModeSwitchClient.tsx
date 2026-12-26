"use client";

import type { ReactNode } from "react";
import { useUiMode } from "@/components/layout/UiModeProvider";
import {
  TerminalOverviewView,
  type TerminalOverviewProps,
} from "@/features/terminal/TerminalOverviewView";

export function HomeModeSwitchClient({
  v1Content,
  terminalProps,
}: {
  v1Content: ReactNode;
  terminalProps: TerminalOverviewProps;
}) {
  const { isTerminal } = useUiMode();

  if (isTerminal) {
    return <TerminalOverviewView {...terminalProps} />;
  }

  return <>{v1Content}</>;
}
