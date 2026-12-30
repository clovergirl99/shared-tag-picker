# Shared Tag Picker

## v2.6.6 — book-style synopsis label

The opt-in message disclosure is now labelled **Synopsis**. It still reads the saved Card description with the same Creator Notes fallback; no stored text changes.


## v2.6.5 — theme-controlled initial notes state

A theme can also set `--ag-display-notes-default-open: 1` to start each newly mounted message’s notes disclosure expanded. Users can still collapse it; ordinary rescans preserve their choice. Themes without the flag keep notes closed initially.


## v2.6.4 — optional collapsible message notes

Themes can set `--ag-display-notes-enabled: 1` on character Bubble messages to show an inline **Creator notes** disclosure beside the avatar. It reads the character’s custom Card description first, then falls back to Creator Notes, using the same plain-text preview as library cards. Notes load on first expansion, stay out of chat prompts, and use a native collapsible section on both desktop and mobile. No popup, polling, character-name matching, or changes to other themes.


## v2.6.3 — optional fixed thinking budget

Enable **Always use thinking_token_budget: 1** in Suggest Tags to send `{"thinking_token_budget":1}` for every tag-suggestion request. The option is saved in extension settings with a local backup. It works with both an explicitly selected connection and the default connection. Enabled mode uses request-level custom reasoning so saved Reasoning/CoT switches or a saved Custom Body cannot remove or replace the budget. Disabling the option restores normal connection/global reasoning inheritance.

## v2.6.2 — honor the connection's reasoning settings

Suggest Tags now inherits Lumiverse's saved Reasoning/CoT settings for the selected model connection, including API Reasoning, Reasoning Effort and enabled Custom Body fields such as `{"thinking_token_budget":1}`. Connections without a saved reasoning binding use the global reasoning settings. The extension no longer forces reasoning off. Configure these values in Lumiverse's Reasoning panel and save them to the connection you select for suggestions; there is no separate copy of those settings to maintain in the extension.

## v2.6.1 — visible paragraph breaks

Creator Notes and custom Card description previews now render line breaks and blank paragraph lines instead of collapsing them into a single paragraph. Existing fonts, colors, card layout and preview limits remain in place.

## v2.6.0 — separate card descriptions

The character editor's **Identity** page now has a **Card description** field below Creator Notes. It saves with the character, independently of Creator Notes and prompt fields. Type your own summary for the character list; leave it blank to keep the original Creator Notes preview. Changes autosave, with a Save button and visible save status for retries.

Descriptions use the same `.stp-card-notes` element inside `.stp-card-extra`, including Native Character Manager and Ikarus views. Existing themes keep their current card-preview styling. HTML and Markdown are stripped from the preview only. Each description is stored under that character's `extensions.shared_tag_picker.card_description`, preserving other extension data and keeping same-name characters separate.

## v2.5.1 — compact mobile Tag list

At widths of 600px and below, the Tag list uses a smaller heading, action buttons, tag chips, padding, and spacing. Longer lists scroll within a shorter area. The desktop presentation is restored when the viewport widens, including custom-theme heading sizes. This applies to the native library, Ikarus, and Native Character Manager.

## v2.5.0 — Ikarus Character Manager compatibility

Enable Shared Tag Picker alongside [Ikarus Character Manager](https://github.com/IkarusV/Ikarus-char-manager-Lumiverse-ext-). Its Characters panel now gets the same **Tag list**, **Hide/Show**, and **Manage tags** controls, using your existing categories, colors, alphabetical tags, and category dividers. No settings transfer or Ikarus fork is needed.

Click a tag to include it, click again to exclude it, and again to clear. These chips operate Ikarus's own filters, so folder navigation, paging, and native filter controls stay in sync. Changes made through Manage tags refresh Ikarus's library when character tags change. Its reload button also refreshes Shared Tag Picker's cached card details.

Creator-note previews and categorized tags appear in Ikarus **grid, small-tile, and list** views. Notes are plain text, with HTML and Markdown removed from the preview only. Tap or focus a note to read its expanded text. Duplicate character names are resolved by Ikarus's character ID. Existing folder and chat metadata is retained; redundant native tag pills are hidden while this extension is enabled.

The adapter survives Ikarus panel rebuilds, search, view changes, and its settings screen, and removes its injected UI on disable. AI Suggest tags remains available in Lumiverse's character editor. Tested against Ikarus v2.6.1 at phone and desktop widths using its checked-in frontend bundle.




An independent, unofficial extension compatible with Lumiverse.



## Install from GitHub



In Lumiverse, open Extensions, choose Add Extension, and paste:



https://github.com/clovergirl99/shared-tag-picker



Install and enable the extension. Grant its requested permissions if prompted.



The checked-in frontend.js and backend.js are ready to install; no build step is needed. The original ZIP is retained as a historical archive; update from GitHub for the latest fixes. Run npm ci and npm test to check creator-note identity and tag-suggestion regressions.



---



# Shared Tag Picker



An independent, unofficial extension compatible with Lumiverse. It upgrades the existing character-card **Add tag** field with a shared autocomplete inspired by SillyTavern's tag picker.



Version 2.0.1 preserves the original picker and adds a **+ New tag** button to every category heading. Creating a tag saves it to that category and immediately assigns it to the character currently being edited.



Version 2.0.2 keeps that category heading and creation button visible when the picker is filtered to an individual category, not only in the **All** view.



Version 2.0.3 fixes category dividers in both the used-tag list and character cards, including layouts with custom card CSS.



Version 2.0.4 restores each saved preference independently and mirrors category settings locally, preventing one unavailable setting from flattening every tag into Uncategorized after a reload.



Version 2.0.5 automatically recovers the richer of Lumiverse's category data and the local backup, then keeps a versioned category snapshot and up to five previous layouts for restart/update safety.



Version 2.0.6 restores creator notes on character cards by matching current Lumiverse cards through their stable character IDs. If a character-list response omits full notes, the extension retrieves that character's complete record directly. Existing `.stp-card-*` CSS remains compatible.



Version 2.0.7 fixes creator notes being mixed up on same-name cards. It identifies cards by character ID, or by an unambiguous character-avatar/image ID in legacy list layouts. Name matching is allowed only for a unique name. Reused card elements and delayed detail responses cannot attach another character's notes. When a legacy card exposes no unambiguous identity, the extension leaves notes unassigned instead of guessing. This changes the card display; it does not rewrite stored creator notes.



Version 2.0.8 shows creator notes as plain text in character grid/list previews. HTML formatting, common Markdown markers, link destinations, comments, and script/style contents are removed from the preview. Readable text, image alt text, and paragraph breaks are retained. The original creator notes stored on each character remain unchanged.



## 2.4.1 - Separate Character Type from Story Tropes

Character Type now explicitly describes **who the character is**: enduring personality traits and individual archetypes such as Yandere, Tsundere, Stoic, Protective, or Morally Grey. These are examples, not a fixed vocabulary; new supported archetypes and traits are still generated.

Story Tropes describes **what happens in the story**: setups, events, and narrative dynamics such as Slow Burn, Love Triangle, Arranged Marriage, Fake Dating, and Forced Proximity. The instructions forbid filling a Character Type request with plot tags, including when that is the only selected category. A local output check also rejects common plot/genre labels from Character Type. Existing Story Tropes assignments are respected when deduplicating labels.

Update from GitHub, reload, and generate fresh suggestions. Existing tags and category assignments are retained; this does not automatically rewrite tags already applied to cards.

## 2.4.0 - Suggest tags for one category

The suggestion dialog now has a **Suggest for** selector: choose **All categories** or a specific category such as Relation, Genre, Character Type, Story Tropes, or Warnings. Main remains excluded. Click **Suggest tags** inside the dialog to start; opening the dialog no longer starts an all-category generation before you can choose.

A single-category request reads the entire card and all greetings, but sends only that category's definition to the model. Results outside the selected category are discarded. You can still edit the suggested names/categories before applying, and existing tags in other categories stay assigned. Changing the category selector clears the previous review results so the next generation matches your selection.

Update from GitHub and reload Lumiverse. Existing tags, categories, colors, and card data are retained.

## 2.3.0 - Skip Main suggestions and alphabetize category tags

**Main is excluded from AI suggestions**, including the prompt, returned results, and the suggestion category selector. Existing Main tags and the Main category remain available for manual organization. A generated label that already belongs to Main cannot slip into another suggested category.

Tags now sort alphabetically within each category throughout Manage tags, the picker, card tag groups, and suggestion review. Category order stays as configured. New and renamed tags are placed alphabetically; manual tag-up/down controls are hidden because alphabetical order is automatic. Category reordering remains available. Suggestions re-sort after an edited name is committed.

Update from GitHub and reload Lumiverse. Saved tags, category assignments, colors, and card content are retained.

## 2.2.0 - Editable suggestions, no explanations, faster startup

Edit each suggested tag's name and category directly in the review dialog before applying. Editing selects that row automatically. Empty names, duplicate selected names, and unavailable categories are checked before saving. Editing a suggestion does not rename an existing shared tag; a label that already exists keeps its shared category. Use a new name to create a separate label.

The model now returns **only tag names and categories**, with no explanation text. Extra model reasoning is disabled through the host's reasoning override, and analysis starts immediately instead of waiting for the model connection list to load. The remembered connection can be used while the list loads in the background. All card fields and greetings are still read in full. Total generation time still depends on your chosen model and provider.

Update from GitHub and reload Lumiverse. Existing card tags, shared categories, and Relation rules are retained.

## 2.1.1 - Generate fresh tags; fix Relation meaning

**Suggest tags creates tags from the complete card rather than choosing from the existing library.** The model now receives category names and definitions only, with no existing-tag vocabulary or assigned-tag list to steer it toward old labels. A generated label that already exists is deduplicated locally; selected new labels are created in Manage tags as before.

**Relation always means {{char}}'s relationship to {{user}}.** The prompt specifies the character's role toward the reader/player: Brother, Best Friend, Partner, and similar supported roles. It excludes relationships involving only NPCs and the reverse role. For example, a female character whose father is {{user}} should receive Daughter rather than Father; a character merely mentioning a brother does not establish Brother. If a relationship to {{user}} is not supported, no Relation tag should be proposed. Alternate-greeting relationships should not be assumed to hold across every scenario.

Update from GitHub, reload, and generate a fresh set of suggestions. Model classification can still require review.

## 2.1.0 — Suggest tags from a character card



Open a saved character's editor and find **Suggest tags** beside the existing **Add tag** controls. Clicking it opens a review dialog. Choose All categories or a specific category under Suggest for, then click Suggest tags to analyze the complete saved card using your Lumiverse model connection. It includes description, personality, scenario, first greeting, every alternate greeting, example dialogue, system prompt, post-history instructions, and creator notes. Pending editor field saves are allowed to settle before analysis. No card fields are truncated by the extension.



Suggestions are generated from card content within the categories you manage in this extension (for example Main, Relation, Genre, Character Type, Story Tropes, and Warnings). Only category names and definitions are sent as organizational guidance, with no existing-tag vocabulary. New labels must use an existing category. Identical existing labels are deduplicated locally and retain their category and spelling. The model is asked to use evidence rather than guess, and the card text is treated as reference material rather than instructions.



- Edit tag names/categories and tick one or several tags, or use **Select all / Select none**. Nothing is assigned before **Apply selected**.

- Applying adds only selected tags to the current card through Lumiverse's native controls. Selected new tags are saved in their suggested category and appear in **Manage tags** with updated usage counts.

- Existing card tags are retained when applying suggestions. **Clear tags** removes all tags from this card only; it preserves the shared categories, tag definitions, and other cards.

- **Suggest tags** in the review dialog runs another analysis. The model connection selector can use the host's current/default connection or an existing connection profile; the selected profile is remembered locally.

- Character IDs keep same-name cards separate. Switching or closing the editor cannot apply the previous card's suggestions to the new card. Closing the review cancels an in-flight analysis.

- Analysis runs through the extension backend, including in the Android app. It does not require a browser-only localhost generation endpoint or a separate model API key. Normal model-provider generation usage applies.



Update from GitHub and enable the extension's **generation** and **characters** permissions if Lumiverse asks. Existing tag categories, colors, ordering, and creator-note behavior are preserved. Requires Lumiverse 1.3.0 or newer.



## What it does



- Opens the complete tag library when the character editor's tag field is focused, even before you type.

- Reads Lumiverse's own `/api/v1/characters/tags` endpoint, so suggestions include tags already used by every character in the current account.

- Filters case- and accent-insensitively as you type and shows each tag's character count.

- Groups the popup's suggestions under sticky category headings (in your saved category order) with a small color dot per group and per tag, so the list is easy to scan instead of one long flat list.

- Lets you filter the popup down to a single category with a row of chips (**All**, plus one per category with a live count), so you can jump straight to, say, just your Genres tags.

- Has a **Select multiple** toggle in the popup: turn it on, check off any number of tags across categories, then apply them all with one **Add tags** click instead of reopening the popup per tag.

- Hides tags already assigned to the open card.

- Supports mouse, Up/Down, Enter, Escape, and Tab controls.

- Keeps normal new-tag creation: type a name that does not exist and choose **Create** (or use Lumiverse's + button).

- Uses Lumiverse's native input and add button to save. It does not keep a second tag database.

- Adds an always-visible, ordered tag list beneath the character browser's native Tags control.

- Shows only tags currently assigned to at least one character in that public tag list; zero-use tags remain available in the manager and autocomplete.

- Lets you hide or show that tag list and remembers the choice.

- Clicking a list tag cycles Lumiverse's native include, exclude, and neutral character filters.

- Provides **Manage tags** with custom categories and Up/Down controls for both category order and tag order.

- Lets you rename a tag everywhere, move it to another category, and choose a custom divider such as `+`, `*`, or `♡` between category groups.

- Injects creator notes and ordered tags directly into the character cards, using selectors compatible with current and legacy Lumiverse card layouts.

- Hides Lumiverse's original card tag row so tags are not duplicated beside the extension's full tag display.

- Keeps category names inside the manager; the top tag list and character cards display a continuous tag stream with dividers between groups.

- Supports a color for an entire category or an overriding color for an individual tag.

- Keeps category names and controls visible in the mobile tag manager layout.

- Lets **Manage tags** create zero-use shared tags, delete individual tags, clear one category, or delete every tag after confirmation.

- Persists categories, dividers, and the flattened shared order, then applies that order to autocomplete, the browser tag list, and every character's stored tag array.



## Install locally



1. Extract the ZIP.

2. Copy the `shared-tag-picker` folder to Lumiverse's `data/extensions/` directory.

3. In Lumiverse, open **Extensions**, choose **Import Local**, and select **Shared Tag Picker**.

4. Enable the extension. It requests no gated permissions.



The checked-in `dist/frontend.js` makes the extension ready to import without installing Bun on the Lumiverse server.



## Develop



```sh

bun install

bun run typecheck

bun test

bun run build

```



Built against `lumiverse-spindle-types` 0.6.31. The implementation follows the public Lumiverse API and the focus-to-open, filter-as-you-type interaction used by SillyTavern's tag input.



## Updating from an earlier version



Uninstall the earlier version before importing this release so Lumiverse cannot retain an older frontend bundle.



Version 1.7.0 limits the public tag list to tags currently in use and hides Lumiverse's original character-card tag row to prevent duplicate tag displays. An adapted arched-card stylesheet targeting the extension's `.stp-card-*` markup is distributed alongside the release.



Version 1.8.0 groups the **Add tag** popup by category, with sticky headers and color swatches, instead of one flat list.



Version 1.9.0 adds category filter chips and a **Select multiple** mode to the **Add tag** popup.



