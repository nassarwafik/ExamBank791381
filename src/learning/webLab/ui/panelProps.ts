/** WL — what an editor panel is given, whoever hosts it (a lesson's activity block, or a tool of the tool bar). */
export type PanelProps<Config, Text> = {
  config: Config;
  /** Names the editor to a screen reader. */
  title: string;
  fullscreen: boolean;
  /** A status only (done / hint / solution) — never what was typed. */
  onEvent: (name: string, detail?: Record<string, unknown>) => void;
  /** The text as it changes: the tool bar of a BOOK keeps it as a draft on this device. A lesson's block passes none. */
  onText?: (text: Text) => void;
};
