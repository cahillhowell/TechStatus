# TechStatus V0.1
Standalone repair order status tracker for technicians, part of TechLog Suite. No integration with TechLog, network service, or shared data.

## Run
Test the site here (https://cahillhowell.github.io/TechStatus/)  pending public URL

## Workflow
Add an RO number, optional tag, year, make, model, service writer, notes and repair lines. Track Diagnosing, Waiting (with reason), Ready for repair and Completed. Change status directly from cards. Completed orders remain in the RO Log. Search and filter there; edit to correct or delete an order. Status is RO-level only in this release. Completed count is cumulative, not daily.

## Storage
Data stays in browser localStorage under techstatus-v1. No syncing or data transfer to TechLog. Export JSON backup from Settings; restoration UI is not implemented yet. Clearing browser data, switching devices or moving to a different origin may make prior records unavailable. DO NOT USE CUSTOMER INFORMATION and follow employer data policies.
