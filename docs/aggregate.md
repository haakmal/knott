# Aggregation engine — development reference

**Knott 1.2.0-alpha.1.** Read-only foundation for the forthcoming Aggregate Weave. This checkpoint does not register a new Loom Weave type or publish charts. Existing Counters are unchanged.

## Calculation

`knott/core/aggregate.js` exports `validateAggregate(config, schema)`, `aggregateKnots(config, knots, options)` and `runAggregate(knott, config, options)`. The latter uses an existing Knott client to read the source and resolve reference labels. No writes, persistence, subscriptions or DOM are involved. The pure evaluator accepts a supplied collection, so a future adapter can use a Thread snapshot without fetching the full String again.

```js
import {runAggregate} from './knott/core/aggregate.js';
const result = await runAggregate(knott, {
  source: 'plays', operation: 'count', groupBy: 'game_id',
  order: 'value-desc'
});
```

Use actual String IDs and Field names. `knott` above is an existing client. Operations:

- `count`: count matching records (no measure field).
- `distinct`: count distinct nonempty scalar values (`field` required).
- `sum`, `mean`, `median`, `min`, `max`: numeric Field (`field` required).

Optional `groupBy` accepts text, select, number, boolean, date, reference or list Fields. Without grouping there is one total row. Date grouping uses exact ISO dates at this stage. Optional `order` is `group-asc` (default), `group-desc`, `value-asc` or `value-desc`. Ties use the group key. Null results sort last for value ordering. Existing `filters`, `selectedIds` and page-value `context` follow Knott's condition semantics. For pure evaluation supply `{schema, context, referenceLabels}`; referenceLabels is a Map keyed by Knot ID. `runAggregate` resolves labels using the Reference Field's display property, falling back to the target schema's primary Field and finally ID. Unresolved references remain identified by ID, not discarded or merged.

## Result contract

The result includes `operation`, `field`, `groupBy`, `groupType`, `inputCount`, `matchingCount`, `excludedGroupCount`, `missingMeasureCount`, `membershipCount`, `overlappingGroups` and `rows`. Each row contains `key`, `label`, `value`, `recordCount`, `validCount`, `missingCount`.

- A zero is a valid value; false is a valid group. Missing grouping values are excluded and counted. Missing measure values do not contribute to numeric or distinct calculations. `missingMeasureCount` describes the matched population before grouping, whereas row counts describe group membership.
- Empty ungrouped counts, distinct counts and sums are zero; empty mean, median, min and max are null. Empty grouped populations produce no rows. Inspect `validCount` to distinguish a genuine zero sum from no measurements.
- Invalid nonempty group or measure values are rejected rather than silently coerced. Floating-point arithmetic has normal JavaScript precision limits. Overflow is rejected.
- List grouping counts a record once per distinct nonempty category, so membership totals can exceed record totals. `overlappingGroups` warns downstream renderers that these are not exclusive parts of a whole. Reference grouping uses stable IDs even if labels coincide.
- No implicit cross-String join, relation aggregation, date bucketing, computed Fields, chart rendering, saved Weave definitions or reactive subscriptions are introduced in this checkpoint.

## Local test

From the repository root, `node knott/tests/aggregate-demo.mjs` reads only the existing isolated Games and Play history fixtures and displays grouped counts, averages, distinct count, exact dates and category frequency. Run `node --test knott/tests/aggregate.test.js` for focused tests, or `npm run check` for the full suite and isolated publication build. Neither modifies project data.
