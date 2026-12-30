# Authoring UI contract

Knott has one authoring interface, not separate Basic and Advanced applications. Experience is a browser preference; it never changes project data, runtime behaviour, publication, storage, or access control.

## Shared conventions

| Element | Rule |
| --- | --- |
| Workspace structure | Use the same pane heading, section heading and field label hierarchy. Use shared relative typography and spacing tokens. |
| Workspace actions | Group creation, primary save, discard and removal in the established top toolbar. Keep subordinate add/remove actions next to their own list. |
| Buttons | Primary actions use the accent; secondary actions use the shared faint border. Use compact natural-width controls. |
| Labels and icons | Labels are plain text. Use existing icons for actions and meaningful type identifiers; do not add decorative icons to field labels. Icon-only controls require accessible names and tooltips. |
| Toggles | Reuse the shared inset selected state, not a second button style. Expose selected state semantically. |
| Checkboxes | Use the shared checkbox and checkbox-label rules; preserve 16px dimensions and prevent flex shrink. |
| Ordered lists | Use the Chain row pattern: separated entries, consistent type icon/secondary italic type, compact ordering controls and owned connection controls. |
| Pickers | Use grouped native select controls and existing option groups. Preserve stable IDs; category headings are not selectable. Native popup appearance varies by platform. |
| Mobile | One active editing pane; native selectors, aligned controls and at most two toolbar rows where practical. Avoid fixed-height list overlap. |
| Feedback | Short, actionable language. Keep loading icons aligned when progress appears. Do not use colour as the only status indicator. |
| Appearance | Use existing accent, light/dark, contrast, type scale, density and motion preferences. No new visual theme or one-off CSS unless necessary. |
| Accessibility | Preserve focus, accessible names, keyboard operation, unsaved-edit guards and reduced-motion behaviour. |

## Progressive disclosure

`knott/workbench/experience.js` is the central capability registry. Use its named capabilities to decide whether to offer new authoring actions and specialised configuration. Do not duplicate the Basic/Advanced classification in individual controllers. Unknown capability names are programming errors, not a reason to remove existing data.

The preference is stored locally per project URL. A missing or invalid preference defaults to Advanced. Do not infer that a browser without storage is a new project. A future starter/onboarding flow may deliberately choose Basic.

When implementing disclosure:

- Existing advanced objects remain identifiable wherever referenced. Preserve their IDs, values, links and component order. Offer a clear route to Advanced for specialised editing.
- Preserve unexposed properties when saving an otherwise editable record or configuration. Do not build a reduced replacement object that drops hidden keys.
- Keep mounted unfinished forms and drafts intact. Do not reload the document to switch level or discard an edit silently.
- Keep existing page rendering, Weave execution, Chains, relationships, conditions, Threads and publication independent of experience.
- Keep settings needed to operate or recover a project available at both levels, including accessibility, repository/publishing, drafts and updates. Future storage and backup controls remain essential.
- Treat the preference as presentation, never authorization.

## Cumulative UI review ledger

Update this table during each checkpoint. Record concrete findings rather than marking visual checks passed from source inspection alone. Resolve functional/data-loss defects immediately; group non-blocking visual refinements for the final consolidation.

| Checkpoint | Scope | Verified | Remaining visual review |
| --- | --- | --- | --- |
| 1.3.0-alpha.1 | Registry, Experience preference, Settings | Shared formField, existing navigation icon, native select, same local-settings scope and reset convention. Tests cover persistence, isolation, pending website edits and unchanged publication queue. | Browser inspection of desktop/mobile Settings, large text, keyboard focus, dark/high contrast. |
| 1.3.0-alpha.2 | Workbench | Pending | Selection and bulk controls, Field creation, existing Relations, inspector hierarchy, narrow layouts. |
| 1.3.0-alpha.3 | Loom | Pending | Creation types, existing advanced Weaves, Chain/Preview pane switching, grouped picker, shared labels. |
| 1.3.0-alpha.4 | Fabric and Settings | Pending | Page/Thread selection, context preservation, component rows, sticky navigation preview, advanced settings. |
| 1.3.0 | Consolidated review | Pending | Compare all workspaces in both levels at 320, 375, 768 and desktop widths; long names, keyboard navigation, light/dark, large text, high contrast and motion off. |

## Release acceptance

Before consolidation, verify Advanced -> Basic -> Advanced with a project containing advanced components, pending website settings, approved changes and unfinished editorial drafts. Check that switching does not stage a project change. Save permitted edits in Basic and compare hidden properties with their original values. Publish an isolated fixture in both levels and compare the generated output. Test mobile and desktop in a real browser; automated DOM and CSS tests do not establish visual correctness.
