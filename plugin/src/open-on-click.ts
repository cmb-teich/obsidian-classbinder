/** What the suggestion lists need from a text field; a real input element fits. */
export interface ClickableField extends EventTarget {
  focus(): void;
}

/**
 * Makes a field with a suggestion list show every entry when it is focused or clicked; typing narrows the list again.
 * Without this a field that already holds a path (that may not exist yet) shows nothing on a click.
 * The listeners run in the capture phase, so they come before the ones of the suggestion itself.
 * Returns what the "choose" button calls where there is no system dialog: focus the field and show the list.
 */
export function openOnClick(input: ClickableField, setShowAll: (value: boolean) => void): () => void {
  const reveal = () => {
    setShowAll(true);
    // Not trusted and not bubbling: the suggestion refreshes its list, nobody else reacts as to a change.
    input.dispatchEvent(new Event("input"));
  };
  input.addEventListener("focus", reveal, true);
  input.addEventListener("click", reveal, true);
  // Typing comes before its input event: from here on the text narrows the list.
  input.addEventListener("beforeinput", () => setShowAll(false), true);
  return () => {
    input.focus();
    reveal();
  };
}
