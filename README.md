# TechStatus V0.1.2
Standalone repair order status tracker for technicians, part of TechLog Suite. No integration with TechLog, network service, or shared data.

## Run
Serve the root directory on any static web server, or open index.html in a browser for a local trial (browser local-file storage behavior varies). For mobile use, publish via GitHub Pages: create a separate repository named TechStatus, upload index.html, app.js and README.md to main, then Settings > Pages > Deploy from a branch > main / (root).

## Workflow
Add an RO number, optional tag, year, make, model, optional advisor, notes and repair lines. Track Diagnosing, Waiting (with reason), Ready for repair and Completed. Change status and next action / notes together directly from cards. Completed orders remain in the RO Log. Search and filter there; edit to correct or delete an order. Status is RO-level only in this release. Completed count is cumulative, not daily.

## Storage
Data stays in browser localStorage under techstatus-v1. No syncing or data transfer to TechLog. Export JSON backup from Settings; restoration UI is not implemented yet. Clearing browser data, switching devices or moving to a different origin may make prior records unavailable. Avoid customer personal information and follow employer data policies. Not a replacement for dealership records.

## Field test
Start empty. Enter an assigned RO, add lines of different payment types, record a waiting reason, update to ready, complete, locate it in history. Refresh and confirm persistence. Note entry time, missing states, awkward interactions, and whether the app actually helps prioritize work.

## V0.1.1
The Update status dialog now loads existing notes and saves edits alongside status and waiting reason, including notes-only changes. Existing storage key and schema are unchanged.

## V0.1.2
Versioned script URL prevents reuse of old cached JavaScript. Quick status saves explicitly read the form and persist notes, status and waiting reason before refreshing the dashboard. Storage key unchanged.
