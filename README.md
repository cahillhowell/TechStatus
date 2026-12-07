# TechStatus V0.1.2
Standalone repair order status tracker for technicians, part of TechLog Suite. No integration with TechLog, network service, or shared data.

## Run
Test here on Github Pages! https://cahillhowell.github.io/TechStatus/


## Storage
Data stays in browser localStorage under techstatus-v1. No syncing or data transfer to TechLog. Export JSON backup from Settings; restoration UI is not implemented yet. Clearing browser data, switching devices or moving to a different origin may make prior records unavailable. Avoid customer personal information and follow employer data policies. Not a replacement for dealership records.


## V0.1.1
The Update status dialog now loads existing notes and saves edits alongside status and waiting reason, including notes-only changes. Existing storage key and schema are unchanged.

## V0.1.2
Versioned script URL prevents reuse of old cached JavaScript. Quick status saves explicitly read the form and persist notes, status and waiting reason before refreshing the dashboard. Storage key unchanged.
