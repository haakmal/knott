# Contextual Loom (1.6.0-alpha.4.8)

This development checkpoint extends the existing create Form Input and Counter. It does not introduce a journal-specific Weave, a new workspace, or a global definition library. Use fictional data and the same loopback browser origin as previous acceptance tests.

## Install and prepare

Apply the checked overlay to alpha.4.7. Before starting, export a complete device backup, remove the old test offline shell via its removal action, and close older tabs. Run `npm run check` and `npm run dev`. Open `/knott/?context=device-test` (on your existing local port). Preserve the existing device project; do not clear site data. Confirm the status bar version.

## 1. Create contextual data if not already present

Reuse **Formation profiles** and **Formation entries** from `docs/formation-resolution.md` (alpha.4.7). On a fresh project, create the following Strings in Workbench, review the additive changes and reopen.

Formation profiles:
- Title (Text), Capacity (Number, minimum 0, whole numbers), Choices (List), Definition (Formation, Define within each Knot).
- Profile A: Capacity 3, Choices A/B/C (one per line). Definition contains repeatable Participants, maximum instances bound to Capacity; Participant (Text, required), Role (Select, options bound to Choices), Score (Number, minimum 0, whole numbers); single Notes group with Note (Markdown).
- Profile B: Capacity 1, Choices X/Y. Definition contains a single Observation group with Description (Text), Quantity (Number), Completed (Boolean).

Formation entries:
- Title (Text, required), Profile (Reference to Formation profiles, required), Session (Incrementing, required, scope Profile, start 1, step 1, allow reuse), State (Formation, required, source Profile -> Definition).

The actual Field keys depend on what you authored. No hardcoded domain keys are required. If you already modified Profile A during the alpha.4.7 tests, restore its source Capacity and Choices for this exercise or create a new source Knot; historical entries remain unchanged. If prior sequence entries exist, substitute the actual next sequence number and select the intended previous entry, not necessarily sequence 1.

## 2. Author a contextual Input

Loom > New weave; Type Input; Name Record state; String Formation entries; Control Form; Action Add knot (create). Include Title, Profile, Session and State. Keep the default values panel empty. A controlling Reference may instead be supplied with the existing Page value binding. Save using the usual saved-Weave lifecycle. Preview is read-only: select Profile A, choose New value, Load formation, add an instance, fill required Fields, Check input. Check that no Knot or sequence was allocated by preview. To test an actual save, use the local application below, not Loom preview.

For a second test, make an Input for Binding entries from `docs/field-bindings.md`. Include its Profile, Amount, Choice, Participants and required Fields. Bound Structured lists are offered in a contextual create Form; ordinary unrelated Input configurations retain their previous behaviour.

## 3. Count sequences independently of entries

Create a Counter using Formation entries. Set Count to Knots, save as Entry count. Create another Counter, set Count to Session — distinct groups, save as Session count. Existing conditions and Thread selection still restrict the collection first. Distinct counting uses stable grouping identities, not displayed numbers. A new Profile may start at 1 independently. No changes to an existing Plays String are needed.

## 4. Place and use the actual Weaves

In Fabric, compose a neutral Page called Recording, with Record state and both Counters in Main. Save via the reviewed local composition operation. Add a Navigation link if desired. Settings > Storage > Open application Fabric, or open `/knott/tests/device-fabric/` at the same origin. Existing application writes require Web Locks. Reopen after saved definition changes. Use the local application to perform the following, with actual names and sequence numbers adjusted to your current fixture.

1. Start Profile A, New value, Load formation. Enter Title 'A — First', add a participant Alex, Role A, Score 0. Enter a note. Save. Verify both Counters increase by one; Workbench contains the recorded Knot with its historical constraints.
2. Select New entry. Select Profile A, Use existing value (the group just created), Load formation. Select the previous entry by title and choose Copy previous values; confirm. Verify its values appear. Change the score and title, then Save. Entry count increases; Session count does not. The original record is unchanged.
3. Start a fresh sequence for Profile A. Load formation. Verify previous values are not copied. Save an independent entry. Both counts increase.
4. Select Profile B. Start its new sequence and Load formation. Verify it shows Observation, not Participants. Set Completed false and Quantity 0. Save. Both counts increase, even when Profile B's displayed number matches Profile A's.
5. Open the source Knot in Workbench; reduce Capacity and remove a Choice. Reopen the app (or Refresh choices). Continue the original Profile A sequence; Load formation retains the old snapshot and Copy previous values offers compatible entries from that sequence only. A fresh sequence uses the current source. Existing historical values remain unchanged.
6. In an unsaved form, select a different controlling Reference or sequence. Existing entered values are kept; saving requires explicit Load formation and confirmation of replacement. Cancel keeps the old draft. A stale source revision refuses a new write rather than rewriting values.
7. For the Binding entries form, try a source with capacity zero. Add instance is disabled. Switch from a source with entered participants or a selected option to an incompatible source; values are kept for correction. A stale source limit is checked again at commit. Refresh choices explicitly updates eligible values and nested Reference choices.
8. Export a backup and verify that the source definitions, sequence values and historical instances are included. Prepare the offline shell and test a fictional local recording without the server (browser support permitting). Restart, reopen Workbench, verify the record, remove the offline shell before the next upgrade.

## 5. Limits and next checkpoint

Only contextual create Forms are supported here; compact controls, updates to complex values, contextual Chain Actions, defining Formations in Input, mixed related-selection rules, arbitrary copy-from-Knot, automatic latest selection, Formation operand filtering/aggregation and grouping presentation remain deferred. Copy is explicit and limited to resolved Formation values of a compatible member of the same sequence. No top-level Fields or source identities are copied. New allocation occurs at commit; previews do not allocate durable values. Existing core record validation and adapter CAS remain authoritative. Definition-only publication still excludes source Knots and their formations. Local authoring and recording are not remote access control. No real or live Vitals data.
