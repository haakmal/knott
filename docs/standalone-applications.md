# Standalone applications

Knott 1.5.0-alpha.5 adds an explicit local starter generator. A standalone device application is not a repository-backed website with a different setting: its static definitions and presentation are deployed separately from the device's records. The generator is a developer-facing command, not a Workbench storage migration, and does not copy the project dataset.

## Create Vitals

From the accepted Knott development checkout, choose a nonexistent sibling directory:

```sh
node knott/create-device-app.mjs vitals ../Vitals
cd ../Vitals
nvm use 24
npm run dev -- --port 8130
```

Open `http://localhost:8130/` (trailing slash). The local server binds to localhost. A prebuilt copy is available in the Vitals release kit. Do not overlay a starter over an existing application. The generator copies an explicit static template and follows literal ES-module and CSS URL dependencies, emits the exact offline shell allowlist and a SHA-256 starter manifest, and includes the local server and notices. No npm dependencies, repository contents, credentials or user records are copied. Only the Vitals template is available in this checkpoint; additional starters require a reviewed entry in the generator.

## Vitals

Vitals has separate Blood pressure, Heart rate, Weight and Observation Strings. Measurements retain their units and local date/time; chronological comparison uses the entered wall-clock values, not absolute timezone-normalised timestamps. The controller uses the device client with explicit provenance and expected-field checks on corrections. The stored count cards are saved Aggregate Weaves; the date-filtered summaries reuse Knott's Aggregate calculations. The application provides its own date/time inputs, navigation, history, scatter charts and print composition. No clinical thresholds or medical advice; fictional sample values only until protected deployment and recovery have been validated. No Watchers are needed for the default workflow. No automatic data deletion, schema migration, accounts or background sync. Alpha.6 adds explicit same-origin snapshot synchronisation for the Empty dataset.

Use Empty or Sample to choose independent test datasets. Sample is seeded only on first opening. History corrections retain the Knot ID; date filters are inclusive and shared by History, Trends and Report. Report prints selected observations and descriptive summaries, not automated interpretations. Each measurement type is plotted independently and each point represents a recorded reading. Use Print / save PDF from Report. Browser print options determine pagination. Local reports and backups can contain sensitive information; do not put them in a public repository.

## Storage and recovery

Storage exports a complete unencrypted Knott backup. Inspect the file and restore into a new named recovery copy; mismatched definitions and existing destinations are rejected. The recovery URL hash names the local dataset, not its contents. Keep it for reopening. Do not use a different origin or port as if it were the same database. Storage refresh reads the latest local snapshot and refreshes native counts; concurrent tabs do not auto-refresh. Avoid simultaneous editing.

Prepare offline access from Storage. Wait until the shell reports ready, test a network-disabled reload and use Install / Add to Home Screen where available. The worker caches static files only. Persistent storage permission is optional; it is not a backup. No automatic server connection or personal data publication is enabled. Alpha.6 generates a standalone loopback server with an exact static shell allowlist and an authenticated snapshot endpoint. Follow the generated DEPLOYMENT.md for private HTTPS hosting, explicit pairing, phone installation, conflict handling and verified recovery. These are live acceptance tasks, not a claim of production readiness.

See [Persistence architecture](persistence.md) and [Record events](record-events.md).

## Alpha.7 synchronisation refinement

The Vitals alpha.3 template preserves the existing Empty, Sample and recovery keys. On the same protected origin, synchronise existing paired devices manually first; independent records reconcile if their common history is verified. In Storage, enter the installation token and select Authorise this device; then choose Synchronise automatically while open, if desired. Subsequent requests use the expiring browser credential. Revoke this device clears its authorisation without removing observations. Automatic sync is foreground-only, never adopted into an unpaired dataset automatically, and stops on real conflicts. See the updated deployment guide before updating a live installation.
