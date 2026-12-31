# AVIO Website Studio — PRD-002 Manual Acceptance Checklist

Use this checklist only against the latest approved preview deployment. Do not use production pages or real client content for destructive tests. Prefer a disposable test website.

## 1. Access and workspace context
- [ ] Sign in through the AVIO client portal and open Website Studio.
- [ ] Dismiss the quick-start guide, reload the editor, and confirm it stays dismissed.
- [ ] Dismiss quick start on one website, switch to a second website, and confirm the second website still shows its own first-run guide.
- [ ] Confirm the selected website name and current page are visible in the editor.
- [ ] Open the More menu, dismiss it with Escape, then reopen it and switch editing mode; confirm the menu closes cleanly.
- [ ] Navigate the More menu with Arrow Up/Down, Home and End; confirm focus returns to the More button after Escape.
- [ ] Confirm save-state changes are announced through a polite live status region without repeatedly announcing unchanged values.
- [ ] Open a tool drawer, click the dimmed canvas outside it, and confirm the drawer closes; then open the Inspector and confirm its controls remain interactive above the backdrop.
- [ ] Switch between two websites and confirm each website opens its own pages, media and saved libraries.
- [ ] Edit and save a page on the second website, switch back to the first website, and confirm its content is unchanged; return to the second website and confirm its edit persisted.
- [ ] Make an unsaved edit, attempt to switch website/page, and confirm the editor protects the dirty draft.

## 2. Build and arrange content
- [ ] Add a section and at least two child elements.
- [ ] Duplicate a selected canvas element and confirm the copy has independent node IDs and editable content; undo and redo the duplication.
- [ ] Delete an element directly from its canvas toolbar and confirm undo restores it.
- [ ] Select a nested element, open Add, and confirm the panel shows its full hierarchy and explains the actual insertion behaviour.
- [ ] Edit heading and rich text directly on the canvas.
- [ ] Select an element on the canvas, move the pointer outside the canvas, and confirm its contextual toolbar remains available for the selected element.
- [ ] Select a different element from Layers and confirm the contextual toolbar follows the new selection rather than the previous hover target.
- [ ] Scroll the canvas away from an element, select it from Layers, and confirm the canvas brings that element back into view.
- [ ] After selecting an element, change one of its Inspector settings and confirm the canvas does not unexpectedly jump back to it.
- [ ] Keep an element selected while switching Desktop, Tablet and Mobile previews; confirm its contextual toolbar stays aligned and inside the canvas.
- [ ] Scroll the editor and its nested preview containers while an element is selected; confirm the toolbar stays anchored to that element.
- [ ] Select an element that becomes hidden at the active responsive breakpoint; confirm its toolbar is hidden until the element becomes visible again.
- [ ] Open Layers while still in Simple mode.
- [ ] Confirm Layers is also available from the More menu while Simple mode is active.
- [ ] Reorder sibling layers with the up/down controls and with the keyboard shortcuts.
- [ ] Use the Inspector's Move into selector to move an element into a compatible container; confirm incompatible containers are not offered and undo restores the original structure.
- [ ] When multiple containers share the same type/name, confirm Move into options show their hierarchy and sibling position so each destination can be identified.
- [ ] At a narrow/mobile viewport, use touch to tap the layer move controls and confirm the targets are easy to hit.
- [ ] On a touch device at tablet width, confirm column, grid and section-spacing resize handles are large enough to drag accurately.
- [ ] Confirm first/last sibling controls are disabled at their boundaries.
- [ ] Lock a layer and confirm it cannot be moved or edited until unlocked.
- [ ] Lock a container and confirm its descendants cannot be reordered or moved into/out of it until the container is unlocked.
- [ ] Undo and redo each move; confirm the exact order is restored.
- [ ] Select a Column or Grid element and confirm its resize handles appear without needing to hover over the layout.
- [ ] Resize columns and grid tracks with pointer/touch and keyboard arrow keys; confirm undo restores the exact previous proportions.
- [ ] Use the existing drag-and-drop path and confirm before/after/inside drop feedback matches the final placement.
- [ ] Drag a content block toward an incompatible edge of a column; confirm no valid drop marker appears and the document does not change.
- [ ] Drag a content block into the centre of a compatible column and confirm it is inserted.
- [ ] Drag a section to the top and bottom edges of the page canvas; confirm both insert inside the page root.

## 3. Responsive editing
- [ ] Switch between Desktop, Tablet and Mobile.
- [ ] Change a style on Tablet and a different value on Mobile.
- [ ] Change a Flex/Grid child's order on Mobile; confirm Desktop and Tablet order remain unchanged and the mobile override count updates.
- [ ] Confirm the Order control appears only when the selected element's parent uses Flex or Grid.
- [ ] Confirm the Inspector reports explicit overrides and inherited values correctly.
- [ ] Confirm the Desktop/Tablet/Mobile switcher shows the selected element's override count and removes the count when device overrides are reset.
- [ ] Reset Mobile overrides and confirm the Tablet/Desktop value is inherited.
- [ ] Undo and redo the reset; confirm both values and override counts return correctly.
- [ ] Confirm the viewport preview does not mutate saved content just by switching devices.

## 4. Design tokens
- [ ] Add a custom colour token and apply it to an element.
- [ ] Add a custom typography token and apply it to a heading or text element.
- [ ] Add a custom spacing token and apply it to padding or margin.
- [ ] Add custom corner-radius, shadow, background/gradient, glass-effect and content-width tokens; confirm each appears in its matching Inspector selector.
- [ ] Save, reload the editor and confirm the tokens and references remain.
- [ ] Try an invalid token name and a normalized duplicate (for example, `accentHover` when `accent-hover` exists); confirm they are rejected.
- [ ] Confirm the published/draft preview resolves the same token values as the editor.

## 5. Templates, reusable components and global site parts
- [ ] Rename the active global header and footer; confirm the new names persist after saving and reopening the site parts panel.
- [ ] Replace an active global header or footer with a template and dismiss the confirmation; confirm the existing site part remains unchanged.
- [ ] Remove a global header or footer and dismiss the confirmation; confirm the site part remains active.
- [ ] Confirm removal of a global header or footer; confirm it is removed from every page of the active website without deleting pages or saved library items.
- [ ] Create a blank global header and footer from scratch, then add editable layout, text, media, navigation links and actions.
- [ ] Edit a global part and confirm its changes are shared across all pages of the active website only.
- [ ] With two client websites, edit and save a global header on the second website; switch to the first and confirm the second website's header is absent; switch back and confirm the second website's header remains intact.
- [ ] Confirm global header/footer manifest writes use the active website ID and never update another website's manifest.

- [ ] Preview a full-page layout and a section before insertion; confirm previews do not change the page.
- [ ] Save an editable element/layout as a reusable component.
- [ ] Preview the saved component at Desktop, Tablet and Mobile widths.
- [ ] Insert it twice and confirm each insertion has independent editable nodes.
- [ ] Update a saved component from a selected element of the same type; confirm the overwrite prompt, then verify future insertions use the updated library version while existing copies remain unchanged.
- [ ] Edit one inserted copy and confirm the saved library item and other copy do not change.
- [ ] Remove the library item and confirm already inserted copies remain.

## 6. Persistence and recovery
- [ ] Make one small edit and wait for autosave to finish.
- [ ] Leave the editor idle and confirm the save indicator does not restart repeatedly.
- [ ] Make another edit while a save is in flight; confirm the newer edit is saved once afterward.
- [ ] Reload after a successful save and confirm the edit remains.
- [ ] Make an edit and immediately choose Exit; confirm the editor saves before navigating away.
- [ ] Simulate a save failure and confirm Exit keeps the editor open with a visible error.
- [ ] Exercise revision conflict/local draft recovery only with the test website.

## 7. Final checks
- [ ] Check the browser console for new runtime errors.
- [ ] Check network requests for repeated or duplicate save calls.
- [ ] Confirm no other website's pages, media, tokens or reusable components were modified.
- [ ] Do not publish or deploy to production during this acceptance pass.

## Result
Record each item as Pass, Fail or Blocked, with the affected website/page and any console or network evidence. Any data-isolation, autosave, undo/redo or published-output failure blocks release.
