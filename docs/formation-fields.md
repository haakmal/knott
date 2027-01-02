# Formation Fields — 1.6.0-alpha.4.6 (definition authoring)

For recording instances of these definitions in alpha.4.7, see [Formation resolution](formation-resolution.md). This guide describes the defining mode.

A Formation is an optional top-level Field whose value is an ordered list of group **definitions**, authored in the owning Knot. It is not a list of recorded instances. Different Knots of one String may define different formations. There is no global library, implicit date, domain-specific schema or automatic record generation. Existing Structured lists remain unchanged.

## Authoring

1. Export a backup, close older authoring tabs, remove any old offline test shell (not site data), and open the existing fictional local fixture at `/knott/?context=device-test` using the same origin as previous checkpoints. The ordinary repository Workbench also supports this exercise; save records with Mark ready there. Do not use live health records or a live application database.
2. Create a String `Formation profiles` (key `formation_profiles`). Retain its Title Field. In Fields, add Capacity (Number, whole numbers, minimum 0), Choices (List), and Definition (Formation). Save the reviewed structure after each addition in the local context; reopen when prompted. The Formation inspector declares the Field only. Existing local Fields are read-only; new Fields in populated Strings must remain optional.
3. Create Knot `Profile A` with Capacity 3 and Choices A, B, C (one option per line). Open Definition, select Add grouping. Label it `Participants`; choose Repeatable. In Field bindings choose Capacity as Maximum instances source. Leave minimum unspecified. The binding path refers to a Field of the *owning* Profile A Knot, not a future recorded instance.
4. The first group contains one new Field. Label it `Participant`, key `participant`, type Text, Required on. Add Field: `Role`, key `role`, Select. In Field bindings choose Choices as Options source. Add Field: `Score`, key `score`, Number, fixed minimum 0, Whole numbers only; optionally bind Maximum source to Capacity. Save. This is a definition, so there are no player or score values to enter yet.
5. Add a second group `Notes`, Single, with a Markdown Field `note`, label Note. Move the groups and Fields with the existing up/down controls. Collapse and reopen the group. Save and reopen the Knot; order, labels, keys, types and bindings remain intact. Saved child keys are read-only in the form; rename the label instead. Group IDs are generated automatically and retained on reordering.
6. Create `Profile B` with Capacity 1, Choices X and Y. Define an entirely different single group with Boolean and Number Fields. Save. Profile A is unchanged; no change to the String schema was needed. No Date Field is introduced automatically. The record list can show Formation group labels in Columns in the repository context.
7. Reopen Profile A, edit its Capacity or Choices and save. This edits the source information only; it does not change the formation's bindings or create recorded values. In this checkpoint paths and compatible source schema types are checked, but actual bound values are not resolved into an instance. Do not interpret this as instance validation. Try adding a duplicate Field key or entering a negative fixed group limit; Save/Mark ready must refuse the invalid definition and retain the edit. Cancel or correct it.
8. Try removing a Field from the parent String which supplies a binding (repository context). The authoritative validation rejects the incompatible schema if an existing formation depends on it. In device authoring, existing Fields are read-only already. The ordinary record save/backup workflows are unchanged. Export a backup and inspect its data: both definitions are included as ordinary Knot values. Definition-only Fabric publication intentionally strips all Knots, including their formations, just as in alpha.4.3. Recreate source Knots in an empty local publication; no source records are silently copied.
9. Optional: on a separate String, add a Reference to Formation profiles. Create a Formation there, bind a group maximum to Reference → Capacity and Select options to Reference → Choices. The target schema must contain a compatible Number or List respectively. Bindings are authored using the same Field binding controls.
10. Run `node --test knott/tests/formation.test.js` for definition validation, YAML round-trip, repository staging, device persistence and structural review. Run the full suite with `npm run check`.

## Stored representation and constraints

```yaml
- id: profile-a
  title: Profile A
  capacity: 3
  choices: [A, B, C]
  definition:
    - id: group-example
      label: Participants
      repeat: true
      bindings:
        maxItems: capacity
      fields:
        - name: participant
          label: Participant
          type: text
          required: true
        - name: role
          label: Role
          type: select
          bindings:
            options: choices
        - name: score
          label: Score
          type: number
          min: 0
          integer: true
```

Supported types: text, textarea, markdown, number, boolean, date, select, reference, url and image. Each group has a stable local ID, label, explicit single/repeatable flag and one or more uniquely keyed Fields. At most 64 groups per Formation and 64 Fields per group. Bindings are literal Field paths (one owning Field or Reference.Field), not executable expressions. Repeatable groups can declare fixed/bound minItems and maxItems. Number children can bind min/max; Select children can bind options. Reference children declare a target String; no child Reference value exists yet. Single groups have no repetition limits. Fixed and bound properties are mutually exclusive. Child definitions reject arbitrary keys and stored instance values; no nested group/list, recursive formation, default, computed Relation, or Incrementing child. Child label changes preserve keys; YAML authoring can explicitly change keys, subject to validation. Full historical identity, immutable snapshots and migration semantics are deferred until actual instances exist.

The next checkpoint introduces a resolved Formation Field, which will reference these definitions and store instance values together with their structural context. It will need to preserve historical values on source changes, and explicitly review context changes. No definition reuse across Knots yet, no dynamic Input Weave, bulk assignment, Chain scalar binding, aggregate operations or Fabric recording. Ordinary empty/filled conditions and a neutral textual group summary are available; deeper querying belongs to Loom integration. Formation definitions are ordinary record content and not a new protected-authoring or remote-authority mechanism. Existing connected structural reconciliation remains an isolated fixture. Native browser visual acceptance remains necessary.
