# Contextual operations (1.6.0-alpha.4.8.1)

Use the fictional device project on its existing loopback origin. Export a backup, remove the old offline shell using its removal action, close old tabs, apply the checked overlay to alpha.4.8, run `npm run check` and restart `npm run dev`. Open `/knott/?context=device-test`. Do not clear site data or use live Vitals records.

## Prepare

Reuse the Formation profiles and Formation entries from `docs/contextual-loom.md`. Use a fresh pair of source Knots (A and B) for isolation, or a fresh test project. A has Capacity >= 2, Choices A/B/C, a repeatable Participants group with Participant (Text), Role (Select bound to Choices), Score (Number, minimum zero), and single Notes (Markdown). Set Participants minimum to zero. B has a single Observation group (Description, Quantity, Completed). Append an optional ordinary Number Field, Checkpoint order, to Formation entries through the reviewed additive structure editor. Include it in the existing Record state create Form. No migration or automatic date Field is required.

In Loom, switch to Advanced authoring. In Record state choose Continue sequence = Checkpoint order — latest first. Preview is non-writing. Save, place in the local application Recording Page, and reopen that application after saved-definition changes. Record these four fictional entries (use actual next session values):

| Title | Profile | Session | Checkpoint order | Values |
|---|---|---|---|---|
| A First | A | New | 1 | Participant scores 0 and 4 |
| A Continued | A | Reuse first | 2 | Load formation copies 0 and 4; remove one instance and set remaining score to 2 |
| A Second | A | New | 1 | No participants; no score |
| B First | B | New | 1 | Quantity 0, Completed false |

Fill any other required Fields. New sequence starts empty; a continuation uses its retained formation. Existing records are unchanged. On reopening the first sequence, order 2 uniquely wins. Add another compatible record with order 2 to test a tie (after checking counts below): Load formation must require manual selection rather than arbitrarily choose. Missing ordering values are excluded. Manual Copy previous values remains available; automatic copying only copies compatible Formation values, not top-level Fields.

## Author read Weaves

Create Filtered list History, source Formation entries, Group by Session. Create Counter Entries (Knots) and Sessions (Session — distinct groups). If using existing data, restrict all these Weaves to the four test Knots using existing selection controls, or isolate the new data. Create Aggregate Score total: source Formation entries, Sum, measure the numerical Formation operand State / A / Participants / Score. Use Advanced Formation condition to create a second Filtered list where the same Score is >= 3. Save all Weaves and place in a neutral composed Page. Verify the preview and local application:

- History shows three independent groups, including separate A and B session 1 groups if starting from empty scopes. Flat result remains four Knots. Entries = 4; Sessions = 3.
- Score total = 6, three numerical instances, two records without measure. Mean = 2, median = 2, minimum = 0, maximum = 4. B Quantity is not included.
- Score >= 3 matches A First only. If the same condition is applied to the Aggregate, all numerical instances in that matching Knot contribute (0 and 4), not only the matching instance. Result = 4.
- Configure an Aggregate Count, group by Session, or Count distinct Session. Verify stable group identity rather than displayed number. No implicit cross-source equivalence.
- Test B Completed equals No: B First matches. Missing values are not false. A zero value is not missing. Try a different source Formation with the same child labels; only the selected owning Knot/group/child/type contributes.
- Modify a source label or constraints. Historical snapshots retain their original Field identities and values. Use a new child key if the meaning changes. Same owner/group/key/type is intentionally treated as the same operand across historical revisions.
- Record another matching value and observe the mounted Weaves update. Export backup. Prepare and remove the test offline shell using its existing controls; exercise browser offline use if supported.

## Boundaries

One optional existential Formation condition combines with existing fixed conditions; only Number/Date ordered and Text/Select/Boolean exact comparisons are offered. Discovery requires recorded resolved snapshots. No arbitrary cross-formation aggregation, nested Formation traversal, inverse-relation Formation operations, per-instance filtering of an aggregate, contextual Chain Actions or updates, or general arbitrary copy-from-Knot. Grouping is presentation only for Filtered list; flat Chain result is preserved. Latest continuation is opt-in, based on one authored top-level Number/Date Field and compatible sequence, never inferred from storage order. Source-Knot publication, reviewed deletion and semantic conflict resolution remain alpha.4.9 work. No remote authority or live Vitals changes.
