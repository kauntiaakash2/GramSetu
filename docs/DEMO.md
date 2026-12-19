# Target five-minute prototype demo
Seed two buyers, two FPOs (one for isolation tests), five contributing farmers and synthetic orders. Show buyer requesting 500 kg tomato at ₹20/kg, coordinator confirming and allocating 150/120/100/80/50 kg. Compare ₹17/kg net vs ₹16 trader. Disconnect browser, capture collection, reload, reconnect and show one synchronized record. Dispatch online, accept all, report ₹4,000 and ₹6,000 external payments, acknowledge each, record five payouts and close. Separate scenario rejects 50 kg and recalculates ₹15/kg; show dispute and no misleading profit claim. Display actual versus estimated metrics. Explain payment is simulated record only, no funds moved. Keep local fallback and pre-seeded scenario; never present pre-seeded data as field results.

Also show the separate 450 kg rejection fixture from TESTING.md with a payout hold.

## Runnable Phase 03 segment

Migrate and seed the local PostgreSQL database. The seed creates catalogue and relationship fixtures, never confirmed orders. In the buyer workspace select New procurement request, the allowlisted synthetic FPO, Tomato and grade A. Enter 500 kg, ₹20/kg, a future delivery date, the synthetic receiving dock and a payment deadline at or after delivery. Submit. Note the generated GS reference. Sign out, sign in as coordinator, open the incoming request and confirm the displayed commercial terms. Return as buyer and reload the same reference. Both accounts see CONFIRMED, ₹10,000 and the ordered audit events.

The browser fixture performs these actions through the live API, selecting dates ten and seventeen days after execution. It also submits and cancels a second request. Run it against a dedicated synthetic database to retain a clean demonstration scenario. Phase 04 allocation is the next step.
