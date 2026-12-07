# LogiTrack V2.0.15 — Shipment Navigation & Status Filters
COMP3500SEF · Group 1 · Logistics Management System

A local classroom web application connecting customers, Operations, Warehouse, five drivers and Admin through shared shipments and inventory. It supports simulated payments, shipment tracking, customizable packaging, driver dispatch and inventory analytics. All demo records are fictional. Do not deploy publicly or enter real customer information.

## Start here (Windows)
1. Install Node.js 20.19 or newer (22 LTS recommended): https://nodejs.org/en/download
2. Stop any older LogiTrack server with Ctrl+C. Extract the entire ZIP to a new writable folder.
3. Open the `logistics-app` folder and double-click `START_TEACHER_FULL_DEMO.bat`.
4. Keep the terminal running. When it reports LogiTrack ready, two browser tabs open. If necessary, open the URLs below manually. Do not open HTML files directly.
5. Select a built-in account and click **Sign In**. Select a driver from the driver dropdown when required. The selector fills the credentials to save demonstration time; it does not bypass authentication.
6. For a complete demonstration, sign in as Customer 1 in the customer tab and Admin in the staff tab. Admin can switch authorized staff workspaces without repeated logins.

- Customer Portal: http://localhost:3000/login.html
- Staff Console: http://localhost:3000/staff.html
- Stop the server: Ctrl+C in its terminal.
- The original V2.0.15 language behavior is unchanged: English is the initial fallback; the browser remembers the previous language selection. Choose English or Traditional Chinese at the top.

## Demo accounts
All demo passwords are `123`.

| Role | Email |
|---|---|
| Customer 1 | customer@logistics.com |
| Customer 2 | customer2@logistics.com |
| Operations | ops@logistics.com |
| Warehouse | wh@logistics.com |
| Driver 1 / VAN-01 | driver@logistics.com |
| Driver 2 / VAN-02 | driver2@logistics.com |
| Driver 3 / VAN-03 | driver3@logistics.com |
| Driver 4 / VAN-04 | driver4@logistics.com |
| Driver 5 / VAN-05 | driver5@logistics.com |
| Admin | admin@logistics.com |

## Demonstrate one complete shipment
1. Customer: open **Create shipment**, complete recipient, district, address, goods and quantity; choose Self-packed or Warehouse packaging, then submit with simulated payment.
2. Admin: switch to Operations, locate the order, click **Approve**.
3. Switch to Warehouse, click the whole-shipment inspection or packing and auto-dispatch action. New warehouse orders consume selected materials only on explicit confirmation. If insufficient, restock and retry.
4. Find the offered driver in Fleet Overview, open the corresponding driver workspace and click **Accept delivery**. Decline immediately reassigns or queues the order.
5. Driver: complete Electronic POD and click **Confirm Delivery**.
6. Customer: check Delivered status. Use the status dropdown (All by default) or enter the tracking number and click **Track parcel** to jump to the existing order card.

## Manage inventory
- Open **Inventory Management** as Operations, Warehouse or Admin.
- Warehouse/Admin can add stock, record damage and auxiliary usage; Operations can view and request replenishment.
- Admin can create materials, configure thresholds and approve or reject requests. Warehouse/Admin confirms actual receipt.
- Charts show actual available, reserved and cumulative used balances; damage is separate. New orders do not reserve stock before packing. Legacy reservations retain their original accounting.

## Files and support
- `TEACHER_QUICK_START_EN.txt`: detailed step-by-step guide and troubleshooting.
- `FUNCTIONAL_REQUIREMENTS.txt`, `NON_FUNCTIONAL_REQUIREMENTS.txt`: acceptance catalogue.
- `REQUIREMENTS_TRACEABILITY.txt`, `SOFTWARE_EVOLUTION_LOGBOOK.txt`: engineering history and specification mapping.
- `TEST_RESULTS.txt`: recorded test evidence. The updated bilingual system handbook is supplied separately, not in the ZIP.
- `START_LOGITRACK.bat` launches the customer portal; `START_TEACHER_DEMO.bat` opens the staff console on an existing server.
- If dependencies are missing, run `npm ci` from the project directory (internet required). On macOS/Linux use `npm start` and open the URLs above. Run `npm test` for regression checks.
- Data is saved in `data/local-db.json`. Stop the server before backing up or migrating the entire data folder. Move the data folder to a backup location and restart for a fresh demo. Never overwrite a live data file.

## Limitations
Local JSON, single process, loopback-only HTTP, simulated payment and ETA, district-based dispatch rather than live GPS routing. Known demo passwords are not production credentials. Direct localhost browser navigation and Windows BAT have not been verified in the test environment. No production performance or availability SLA is claimed.
