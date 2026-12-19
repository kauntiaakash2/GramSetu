# UX design
Mobile-first coordinator; responsive buyer/admin desktop. Primary #205C3B, background #F4F5ED, text #1C2922, success #28834C, warning #C58A24, error #C2413B. Verify contrast rather than assuming palette passes. Inter and Noto Sans Devanagari, 16px body, 48px touch targets, 8px spacing grid. No color-only states. Keyboard navigation, focus indicators, labels and screen reader announcements. Avoid decorative dashboard clutter.
## Routes
/login, /coordinator, /buyer, /orders/new, /orders/:id (terms, allocation, economics, collection, dispatch, acceptance, ledger tabs gated by role/state), /farmers, /farmers/:id/statement, /analytics, /admin/disputes. Mobile bottom nav Home/Orders/Members/Ledger for coordinator; desktop sidebar. Dashboard prioritizes next action, outstanding payments, sync status. Show skeleton/loading, empty, error, offline, conflict and success states. Confirm irreversible actions with explicit quantity/amount. Hindi/English via i18next; no hardcoded UI copy. INR and kg display; underlying integer units. WhatsApp share uses explicit user action and minimal non-sensitive summary. No automatic messages.

## Implemented foundation

The Phase 02 route and component inventory is in UI_INVENTORY.md. Transaction routes and workflow statuses above are reserved for later phases.

| Token group | Implementation |
|---|---|
| Brand | Primary #205C3B, secondary #84A96D, forest #173F30 and pale accent #DCE9AF |
| Surfaces | Background #F4F5ED, paper #FFFEFA, pale #EAF0DF, border #D2D9CC |
| Text and interaction | Ink #1C2922, muted #4E6054, focus #24669F, hover #E7EDDF, disabled #E3E7DF |
| Feedback | Success #28834C, warning #C58A24, error #C2413B, info #346A9B. Alerts pair dark error text with a pale surface and an icon. |

frontend/src/style.css defines CSS properties and Tailwind semantic color mappings. Use the shared Button, Field and feedback components for new work. Local variable fonts support both scripts. The body uses 16 px text, Hindi uses additional line height, IDs wrap, and tabular numerals keep numeric values aligned. Primary controls have a 48 px minimum height. Responsive layout uses 8 px spacing increments and visible focus outlines. Modal surfaces use native focus management. Status text conveys meaning independently of color.
