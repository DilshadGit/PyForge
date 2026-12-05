import {
  copyLineDown,
  deleteLine,
  moveLineDown,
  moveLineUp,
  toggleComment,
} from "@codemirror/commands";
import { selectNextOccurrence } from "@codemirror/search";
import { type Extension } from "@codemirror/state";
import { keymap } from "@codemirror/view";
import { vim } from "@replit/codemirror-vim";
import type { KeymapPreset } from "../lib/types";

export function keymapForPreset(preset: KeymapPreset): Extension {
  if (preset === "vim") {
    return vim();
  }
  if (preset === "vscode") {
    return keymap.of([
      { key: "Mod-/", run: toggleComment },
      { key: "Mod-Shift-k", run: deleteLine },
      { key: "Alt-ArrowUp", run: moveLineUp },
      { key: "Alt-ArrowDown", run: moveLineDown },
      { key: "Mod-d", run: selectNextOccurrence, preventDefault: true },
    ]);
  }
  if (preset === "pycharm") {
    return keymap.of([
      { key: "Mod-/", run: toggleComment },
      { key: "Mod-d", run: copyLineDown, preventDefault: true },
      { key: "Mod-y", run: deleteLine, preventDefault: true },
      { key: "Shift-Alt-ArrowUp", run: moveLineUp },
      { key: "Shift-Alt-ArrowDown", run: moveLineDown },
    ]);
  }
  return [];
}
