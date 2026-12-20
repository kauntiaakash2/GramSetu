# UI inventory

| Route | Coordinator | Buyer | Restricted admin | Contents |
|---|---|---|---|---|
| /login | Public | Public | Public | Sign-in form, credentials validation, language selector and recovery messages |
| / | Own workspace | Own workspace | Own workspace | Redirect from verified active membership |
| /coordinator | Yes | Denied | Denied | Registry shortcut, incoming order summary, organization membership and settings |
| /buyer | Denied | Yes | Denied | Procurement entry point, order summary, organization membership and settings |
| /admin | Denied | Denied | Yes | Scope of administrative access, organization membership and settings |
| /farmers | Yes | Denied | Denied | Authorized names and farmer IDs, page search, pagination and retry |
| /orders | Incoming list | Own requests | Denied | Status filter, gross value, scoped pagination |
| /orders/new | Denied | Yes | Denied | Eligible supplier and product, commercial terms, gross preview |
| /orders/:id | Designated FPO only | Own buyer org only | Denied | Terms, status, authorized decisions and activity history |
| /settings | Yes | Yes | Yes | Role, organization and user IDs, language, sign-out and membership selection when multiple memberships exist |

Unknown authenticated URLs show a recovery link. Unauthenticated visits go to sign-in. Buyers can submit procurement requests. Coordinators review incoming requests. Fulfilment, analytics, money movement and offline order mutation controls remain outside this phase.

## Shared presentation

- **Forms:** Button with busy and disabled states, icon button with accessible name, text and numeric input, select, checkbox and labeled form field. Callers associate errors using aria-describedby and aria-invalid.
- **Feedback:** Card, text-and-icon status indicator, alert, error and empty states, loading skeleton and live-region toast.
- **Overlays:** Dialog, confirmation dialog and sheet use the browser's modal dialog element. Escape closes the dialog. The account menu and mobile More drawer use the sheet.
- **Navigation and data:** Page header, breadcrumbs, language selector, organization identity, account menu, navigation item, protected route, permission-aware subtree, responsive data table and pagination.
- **Fixtures:** frontend/src/components/ui.test.tsx exercises shared controls independently of application routes. Browser tests exercise the components inside the authenticated shell. Fixtures are test-only.

The desktop sidebar stays visible. Below 768 CSS pixels the shell switches to bottom navigation, an account button and a More drawer. Farmer records switch from table rows to labeled cards. The footer reserves scroll space for navigation and the device safe area. The browser connectivity indicator appears in the desktop header or mobile More drawer.

The registry requests 21 rows to display up to 20 and detect a next page. Filtering covers the current page's authorized rows. The displayed count is the number shown on that page. Organization names are unavailable from /me, so the UI displays the server-provided organization ID. Farmer records remain in memory.

## Localization and review

The common, auth, navigation, dashboard, farmers, errors and accessibility namespaces cover English and Hindi. The language preference is stored in gramsetu.language. A change updates the document language and locale formatters. Inter and Noto Sans Devanagari are bundled locally. Database names and identifiers retain their stored values.

Representative screenshots are in docs/artifacts/phase02. The login, coordinator, buyer and registry screens each have a 390 px mobile and 1440 px desktop capture. registry-hi-360.png shows the Hindi registry at 360 px. Captures use synthetic records and an empty login form.

Chromium browser checks cover five viewport sizes, keyboard submission, dialog focus, focus return, and registry reflow at 200% CSS zoom. Axe scans the implemented screens. Native screen readers, other browser engines, OS-level magnifiers and physical touch devices remain unverified.

The procurement namespace supplies Phase 03 English/Hindi labels. Six order screenshots are under docs/artifacts/phase03. The order list uses the responsive table/card component. Reason and confirmation dialogs support keyboard input and announce failed mutations. Submitted and confirmed dashboard counts and gross amounts come from the server.

## Phase 04

The coordinator farmer registry supports registration of synthetic growers. The existing order detail route now shows participating buyers and coordinators aggregate reservation progress for confirmed and allocated orders. The designated coordinator also sees an availability and commitment editor, proposal application, release confirmation, finalization, cost-by-payer fields, optional dated quote, rejection sensitivity and provisional grower breakdown. Inputs, labels, validation and status messages use the allocation and procurement namespaces in English and Hindi. The restricted administrator has no order access. Order lists can filter ALLOCATED.

Representative synthetic captures are in docs/artifacts/phase04: allocation-economics.png, allocation-hindi.png and allocation-mobile-hi.png.
