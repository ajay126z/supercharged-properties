# Supercharged Properties

**Find notes by what they have in common.**

Expand `status → active` to see every active project. Filter that group to find out who owns each project, what’s due this week, or which notes still need a deadline. Save the view for later, or update several notes together with a preview and one-step undo.

![Desktop sidebar with three active notes and mobile search highlighting Design review under its due date and owner](docs/media/sidebar-overview.png)

[Get started](#get-started) · [User guide](docs/USER-GUIDE.md) · [Latest release](https://github.com/ajay126z/supercharged-properties/releases/latest) · [What’s new in 1.10.2](docs/releases/1.10.2.md)

## Find notes without remembering filenames

- **Browse** from property to value to note. The sidebar highlights the open note wherever it appears. Use the arrow keys to navigate and Enter to open a note.
- **Search** everything or focus on properties, values, or note names and paths. The sidebar highlights matches and remembers your search mode across restarts.
- **On mobile**, results appear as you type. Tap a match to open it. When the keyboard leaves little room, **Done** brings back the toolbar and keeps the query. Use **×** to clear the text.

[Keyboard and mobile controls](docs/USER-GUIDE.md#keyboard-and-mobile-use)

## Explore notes sharing a value

Right-click a value on desktop or long-press it on mobile and choose **Filter by value**. With `status: active` selected, the tree shows the owners, topics, and other properties found in those notes.

Want upcoming work too? Open the funnel, choose **Add filter**, select `todo` for the same property, and keep **Any (OR)**.

![Combine active and todo with Any, collapse the filters, and open Design review from the matching-note count](docs/media/07-value-filter-notes.gif)

**Open the notes behind a count.** In a footer showing **3 properties · 4 matching notes**, select **4 matching notes** to see the list. Select it again to hide it. This works even with the filter panel closed or just a folder filter applied.

**Clean up a related group.** If active projects use both `topic: UX` and `topic: user experience`, merge the two values while the status filter is active. Check the preview to see exactly which notes will change. Projects outside that group keep their original topics.

For a narrower search, combine `rating ≥ 4` and `rating < 5` with **All (AND)**. Use **contains** to find part of a title or tag, or look for empty and missing fields. **Clear** removes the active value filters and keeps your folder selection.

[Combine filters](docs/USER-GUIDE.md#combine-conditions) · [How filters affect edits](docs/USER-GUIDE.md#how-display-controls-affect-scope)

## See what’s due this week

Choose a **Date** or **Date & time** property and keep **is on**. Open **Specific date**, choose **This week**, and select **Apply**. Add `status is not done` with **All (AND)** to see only unfinished work. Desktop shows the calendar range below the rule. On mobile, tap the relative value to check the dates.

![Filter by This week, exclude completed work, and see the matches change a week later](docs/media/10-relative-dates.gif)

For a daily list, choose **Today**. To find overdue work, switch the comparison to **is before**. Relative dates update automatically.

## Build a view for the work in front of you

Select the view name to search your YAML and Inline views. For a quick change, select **Choose properties to show**, adjust the fields or folders, and choose **Done**.

Save an **Active projects** view in three steps.

1. Apply `status is active`. Open the view picker and select **New view**.
2. Name the view, select `due` and `owner`, and include the `Projects` folder and its subfolders.
3. Check **Filters** and the matching-note count, then select **Create view**.

![Create Active projects with two properties, a folder and a saved filter, then reopen the view and show its matching notes](docs/media/02-saved-views.gif)

The numbered funnel shows how many conditions are active. A bookmark marks saved filters and a clock marks temporary changes. Switch views and return to pick up where you left off in the same tab. **Reset** restores the saved rules while keeping your search and folder selection.

Use the icon beside a saved view to **Edit view** or **Duplicate** it. Arrange your views in **Manage views**, pin frequently used properties, and hide fields you rarely need. Exclude template folders globally to keep them out of counts and new bulk edits.

[Save your first view](docs/USER-GUIDE.md#save-and-manage-views) · [Exclude templates](docs/USER-GUIDE.md#exclude-template-or-other-folders)

## Clean up metadata without opening every note

Review the **Changes** and **Skipped** tabs before confirming. The preview shows the affected notes, their old and new values, and any conflicts.

| What you want to fix                          | What you can do                                      |
| --------------------------------------------- | ---------------------------------------------------- |
| `doing` and `in-progress` mean the same thing | Merge them into `active`.                            |
| An author is stored as plain text             | Convert `Ada Lovelace` into `[[Ada Lovelace]]`.      |
| A property name needs to change               | Rename `author` to `authors`, keeping its values.    |
| A text field contains several items           | Split `research, writing, editing` into a YAML list. |
| Old metadata is no longer useful              | Delete a property or selected values.                |

![Preview two changes, merge doing into active, then undo from the result notification](docs/media/03-merge-and-undo.gif)

Choose **Undo** in the result notification to reverse a merge. **View details** explains skipped notes or failures. Browsing, filtering, and organizing views never modify notes.

Use **Undo last property edit** to restore the last eligible YAML batch during the session. A later successful batch replaces it, and reloading clears it. Undo skips conflicting later edits; YAML comments and quoting may not restore exactly. Split into list is available only for Text properties. [Bulk-editing guide and safeguards](docs/BULK-EDITING.md).

Folder and Value filters narrow row-edit batches. Tree search also narrows **Delete property** and tree **Add/Remove properties** actions; other row edits keep their full Folder/Value-filtered scope. Always check the preview’s note list. **Open in Search** remains vault-wide.

## Update just the notes you choose

Move selected tasks from `todo` and `active` to `closed`, rate several books, or add a list value to a group of notes—all under the same property.

Right-click a note, or long-press on mobile, and choose **Change status…** (the action uses your property’s name). For several notes, choose **Select notes…**, make your selection, and use the selection bar. Desktop selection also supports Alt/Option-click and Shift-click, with checkboxes showing what is selected.

Text, numbers, checkboxes, dates, and date-and-time properties support typed changes. Lists support adding or removing items. You can keep a property empty or remove its key entirely. Review the preview before applying.

![Change two selected notes to closed while Illustrations stays active, then undo the edit](docs/media/06-edit-selected-values.gif)

[Selected-note editing: types, selection, and undo](docs/NOTE-VALUE-EDITING.md)

## Bring inline fields into the same workflow

Already use fields such as `author:: AJ` or `[topic:: design]` in your note bodies? Turn on **Settings → Supercharged Properties → Sidebar → Show inline properties** to browse them in a separate tree—no Dataview installation required.

Save Inline views, filter by value, and rename, replace, or delete inline fields with previews and their own session undo. When you want those fields in Obsidian’s Properties view or Bases, **Convert to YAML property…** lets you move or copy them into frontmatter, review conflicts, and confirm the changes.

[Inline properties](docs/USER-GUIDE.md#inline-properties) · [Convert inline fields to YAML](docs/BULK-EDITING.md#convert-inline-properties-to-yaml)

## More control over your workspace

- **Add or remove properties across folders.** Add up to 20 typed properties together, or remove whole keys, from an Explorer folder, multi-selection, or YAML row. Reuse existing names and values, preview each note, and choose how to handle existing values. [Batch-property guide](docs/ADD-REMOVE-PROPERTIES.md).
- **Keep properties in your own order.** Choose **Manual** to restore a view’s saved arrangement. Open **Reorder properties…** to use drag handles, menu moves, or keyboard controls. Done keeps the arrangement; Cancel restores the previous automatic sort and discards the session’s moves. [Manual ordering](docs/USER-GUIDE.md#reorder-properties-manually).
- **Find settings quickly.** Search [five settings groups](docs/USER-GUIDE.md#settings-and-commands), choose folders and hidden properties by name, and preview sidebar and File explorer counts separately.
- **See folder sizes at a glance.** Optional File explorer badges show note counts for each folder, including subfolders if you choose. Include attachments or skip excluded folders to suit your workflow. [Folder counts](docs/USER-GUIDE.md#file-explorer-folder-counts).

To add YAML tags, choose **List** and **Merge into list** to keep existing tags. **Remove properties** can remove the entire YAML `tags` field. Both actions leave tags in the note body unchanged.

## Get started

Works on **desktop and mobile**, with **Obsidian 1.7.2 or later**. Use right-click menus on desktop and long-press menus on mobile. Obsidian’s core Search plugin is needed only for **Open in Search**.

### Install

Open **Settings → Community plugins → Browse** and search for **Supercharged Properties**. If it is available there, install and enable it.

For manual installation, download `main.js`, `manifest.json`, and `styles.css` from the same [release](https://github.com/ajay126z/supercharged-properties/releases). Place them in `<YourVault>/.obsidian/plugins/supercharged-properties/`, reload Obsidian, and enable the plugin.

### Try your first view

1. Click the ribbon icon or run **Supercharged Properties: Open sidebar** from the command palette.
2. Expand a property you use often, then expand a value to see its notes.
3. Right-click or long-press a value and choose **Filter by value** to explore that group.
4. Choose **New view** in the view picker, select useful fields and optional folders, enter a name, and choose **Create view**.

Saved views keep your property and folder selection. Value filters are optional. [Save filters with a view](docs/USER-GUIDE.md#save-filters-with-a-view). To work in a full tab instead, run **Supercharged Properties: Open in tab**.

The tree updates automatically. If it looks out of date, run **Refresh property index** from the command palette or plugin settings.

[Full user guide](docs/USER-GUIDE.md) · [Settings and commands](docs/USER-GUIDE.md#settings-and-commands) · [Troubleshooting](docs/USER-GUIDE.md#troubleshooting)

## Your notes stay in your vault

The plugin lists Markdown notes in your vault to build its property index. Optional File explorer counts can also include attachment paths when you enable that setting; counting does not read file contents.

The plugin does not send vault data to external services or read your clipboard. Copy actions write only the query or note links you choose. Changes to notes require preview and confirmation; browsing and view customization change only plugin preferences. [Data access and scanner recommendations](docs/USER-GUIDE.md#data-access-and-privacy).

## Help and support

- [Documentation index](docs/README.md) — guides for browsing, editing, filtering, and organizing.
- [Changelog](CHANGELOG.md) — changes by version.
- [Report an issue](https://github.com/ajay126z/supercharged-properties/issues) — include the steps to reproduce it and your Obsidian/plugin versions.

If Supercharged Properties saves you time, you can [support its development with a coffee](https://www.buymeacoffee.com/ajayzapadiya).

<a href="https://www.buymeacoffee.com/ajayzapadiya"><img src="https://cdn.buymeacoffee.com/buttons/v2/default-yellow.png" alt="Buy Me a Coffee" width="217" height="60"></a>

Value filtering was inspired by [RedPandaLi](https://github.com/RedPandaLi)’s Scoped Properties idea.

## Contributing and license

See [Contributing](CONTRIBUTING.md) for source builds and development instructions, and the [release runbook](docs/RELEASING.md) for publishing.

Copyright (c) 2026 Ajay Zapadiya. Released under the [MIT License](LICENSE). See [NOTICE.md](NOTICE.md) for third-party notices.

Supercharged Properties is an independent community plugin and is not affiliated with or endorsed by Obsidian. Obsidian is a trademark of Dynalist Inc.
