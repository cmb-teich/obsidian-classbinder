import { describe, expect, it } from "vitest";
import { openOnClick, type ClickableField } from "../../plugin/src/open-on-click.js";

/** A field that records what happens: events are real DOM-style events, the list state is a flag. */
function setup() {
  const input = Object.assign(new EventTarget(), { focused: 0, focus() { this.focused += 1; } }) as ClickableField & { focused: number };
  const state = { showAll: false, refreshes: 0, showAllWhenRefreshed: [] as boolean[] };
  // What the suggestion does on an input event: it reads the flag and refreshes its list.
  input.addEventListener("input", () => {
    state.refreshes += 1;
    state.showAllWhenRefreshed.push(state.showAll);
  });
  const reveal = openOnClick(input, (value) => (state.showAll = value));
  return { input, state, reveal };
}

describe("a path field with a list of suggestions", () => {
  it("shows every entry when it is focused", () => {
    const { input, state } = setup();
    input.dispatchEvent(new Event("focus"));
    expect(state.showAll).toBe(true);
    expect(state.showAllWhenRefreshed).toEqual([true]);
  });
  it("shows every entry when it is clicked", () => {
    const { input, state } = setup();
    input.dispatchEvent(new Event("click"));
    expect(state.showAll).toBe(true);
    expect(state.refreshes).toBe(1);
  });
  it("narrows the list again as soon as the user types", () => {
    const { input, state } = setup();
    input.dispatchEvent(new Event("click"));
    input.dispatchEvent(new Event("beforeinput"));
    expect(state.showAll).toBe(false);
  });
  it("the choose button without a dialog focuses the field and shows the list", () => {
    const { input, state, reveal } = setup();
    reveal();
    expect(input.focused).toBe(1);
    expect(state.showAll).toBe(true);
    expect(state.refreshes).toBe(1);
  });
});
