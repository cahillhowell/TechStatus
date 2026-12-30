# TechStatus V0.4.2
Standalone repair order status tracker for technicians, part of TechLog Suite. No integration with TechLog, network service, or shared data.

SITE IS CURRENTLY NOT UPDATING TO LATEST BUILD. WILL REMOVE THIS MESSAGE WHEN THE PAGE REFLECTS CURRENT UPDATES

## Run
Test the site via Github Pages! https://cahillhowell.github.io/TechStatus/

## History
- v.0.1.0 - Published public build
- v0.1.1 - Added the status update info function to appear when changing statuses
- v0.1.2 - Fixed the status update function to apply changes site wide
- v0.1.3 - Added clear data function to settings tab
- v0.2.0 - Larger update - check boxes to assist with status, labor hours available to track per repair order per line
- v0.3.0 - Added Hours totals by payment type with links to each RO line. Simplified RO cards, renamed Video MPI completed, and introduced a geometric background while preserving dashboard status colors.
- v0.4.0 - Weekly rollover, per-line completion and payment, payroll review, sortable hours, and Video MPI tracking.
- v0.4.1 - Moved the full-width **+ Add line** button below the last repair line, just above **Save repair order**, so technicians can add lines without scrolling back up.
- v0.4.2 - Added a separate Hours by pay type card beneath the production summary. Warranty, Internal, and Customer Pay totals reflect completed labor hours for the selected week, independent of ledger filters.

## Weekly workflow
Data stays in this browser. On upgrade, existing orders enter the current Monday–Sunday week. Check completed lines on open orders before starting a new week. Completed orders initially count all lines as finished. Payment always requires separate confirmation.

Start new week moves unfinished work forward. Review pending weeks from the dashboard, confirm each payment, then finalize. Reopen to correct a finalized week. Export saves the selected week. Import creates a separate payroll report for completed work only. It does not restore work in progress.
