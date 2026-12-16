# Privacy-First Offline Inventory Management App
## Product Requirements & AI Developer Handoff Specification

**Document purpose:** Build-ready product brief for an AI software developer.  
**Product type:** Offline-first retail inventory management mobile application.  
**Primary principle:** Shop/business data stays on the user's device. The developer's backend must not receive inventory, product, financial, supplier, sales, or other business records.

---

## 1. Product vision

Build a simple, reliable, privacy-first inventory management app for small and medium-sized retail shopkeepers. It should work without an internet connection for normal day-to-day operations and store business information locally on the device.

The app should be usable by non-technical shopkeepers with minimal training. It should support many kinds of retail businesses rather than being designed around only grocery shops.

### Core principles

- **Privacy first:** Business data is never transmitted to the developer's servers.
- **Offline first:** Inventory workflows work without an internet connection.
- **User ownership:** Users can export, back up, and restore their own data.
- **Lightweight:** Minimize storage, RAM, battery, and unnecessary background work.
- **Simple:** Minimize the number of steps needed for common tasks.
- **Flexible:** Support different business sectors, measurement units, and packaging systems.
- **Reliable:** Protect against accidental data loss and inconsistent stock balances.
- **Extensible:** Allow future features without rewriting the inventory foundation.
- **Accessible:** Keep the architecture ready for regional-language support.

## 2. Intended users and business sectors

The app should support, at minimum:

- Grocery and Kirana stores
- Medical stores
- Stationery shops
- Hardware stores
- Clothing stores
- Electronics shops
- Restaurants and cafes
- Bakeries
- Vegetable and fruit vendors
- Dairy shops
- Small warehouses
- Cosmetics shops
- **Others** (user-defined sector)

Do not hard-code inventory behaviour exclusively for one sector.

## 3. Registration and first-launch onboarding

### 3.1 Google registration

Provide Google Sign-In for account registration and account identification.

The online/backend component should be limited to account-related functions such as:

- Google authentication and identity verification
- User registration and account identification
- Account deletion
- Subscription management, if added in a future version
- Application update information, if required

A minimal server-side user record may contain:

| Field | Purpose |
|---|---|
| Internal user ID | Unique account identifier |
| Google Account ID | Authentication identity |
| Email | Account identification, if required |
| Registration date | Registration record |

Do not send shop name, shop location, product data, stock quantities, purchase/selling prices, revenue, suppliers, inventory history, or financial reports to the backend.

Authentication should not be required every time the app opens. After registration, allow offline app access. Require reauthentication only when appropriate, such as account changes or explicit security checks.

### 3.2 Post-registration sector survey / flash-screen survey

Immediately after successful registration, show a short onboarding survey asking the user to select their shop/business sector. This should be a simple, quick selection screen before the main dashboard.

**Question:** “Which type of business do you run?”

Provide selectable options:

1. Grocery / Kirana Store
2. Medical Store
3. Stationery Shop
4. Hardware Store
5. Clothing Store
6. Electronics Store
7. Restaurant / Cafe
8. Bakery
9. Vegetable / Fruit Shop
10. Dairy Shop
11. Small Warehouse
12. Cosmetics Shop
13. Others

**Others behaviour:**
- Selecting **Others** reveals a text input.
- The user enters their business sector name.
- Enforce a maximum length of **20 characters**.
- Trim leading/trailing whitespace.
- Do not allow an empty value when Others is selected.
- Enforce the 20-character limit in both the UI and validation/business logic.
- Hide or clear the custom text field if the user changes from Others to a predefined sector.

**Selection behaviour:**
- Use a single-select control unless a future product decision explicitly requires multiple sectors.
- Provide a clear Continue/Finish action.
- Persist the selected sector locally as part of the user's onboarding/shop profile.
- Allow the user to change the sector later in Settings.
- Do not send the selected sector to the backend by default. If sector-level server analytics are ever desired, make that a separately disclosed, explicit opt-in; it must not include business records.

The survey should not block access to the app indefinitely. If the user exits partway through, resume the survey on the next launch until completed, or provide a clearly defined skip option if product owners decide to permit skipping.

### 3.3 Shop setup

After the sector survey, collect only the basic shop configuration needed for the app:

- Shop/business name (optional)
- Opening time
- Closing time
- Working days
- Weekly holidays
- Multiple shifts, if applicable
- Notification preferences

Keep the setup short. Additional details should be optional and editable later.

## 4. Application architecture and privacy boundary

Split the application into two independent environments.

### 4.1 Online environment

The backend handles authentication/account functions only. It must not receive business data.

### 4.2 Offline environment

Store the following locally on the device:

- Shop profile and sector selection
- Product information and product images
- Product categories and units
- Current inventory balances
- Stock-in and stock-out records
- Inventory transaction history
- Purchase and selling prices, if entered
- Sales records, if enabled
- Supplier details
- Shop timings and shifts
- Notification settings
- Financial information and reports
- Backup/export preferences

**Critical privacy requirement:** There must be no application data flow that uploads local business records to the developer's backend. Do not include analytics, crash-reporting, advertising, logging, automatic cloud backup, or diagnostic SDKs that expose business data. Review platform backup behaviour and explicitly configure it so the privacy promise is not undermined.

### 4.3 Conceptual architecture

```text
                  MOBILE APPLICATION
                          |
              +-----------+-----------+
              |                       |
        Authentication           Business App
              |                       |
         Google Sign-In          Local Services
              |                       |
        Backend Server        +--------+---------+
              |               |        |         |
        User Registry       SQLite   Images   Settings
                                      |
                              Inventory Engine
                                      |
                             Notification Engine
```

The backend is not connected to the local business-data store.

## 5. Main application modules

Initial primary navigation/modules:

1. **Dashboard** — inventory overview and actionable alerts.
2. **Inventory** — create, view, edit, search, filter, and archive products.
3. **Stock In** — record incoming inventory.
4. **Stock Out** — record sold, consumed, damaged, expired, or otherwise removed stock.
5. **History** — view inventory transactions and corrections.
6. **Settings** — shop profile, sector, shifts, units, notifications, security, backup, and preferences.

## 6. Dashboard requirements

The dashboard should prioritize actionable information, not decorative graphs.

Show:

- Total products
- Products in stock
- Low-stock products
- Out-of-stock products
- Quick actions: Stock In, Stock Out, Add Product
- Restocking list with product name, available quantity, and stock percentage/status
- Recent inventory activity

Illustrative layout:

```text
+--------------------------------------+
| Good Morning!                        |
| [Shop Name]                          |
+--------------------------------------+
| Total Products       In Stock        |
|      248                212          |
|                                      |
| Low Stock            Out of Stock    |
|      28                   8          |
+--------------------------------------+
|   [+ Stock In]      [- Stock Out]    |
|                                      |
|          [+ Add Product]             |
+--------------------------------------+
| NEEDS RESTOCKING                     |
| Rice              4 Kg       8%      |
| Sugar             2 Kg      10%      |
| Milk              3 Ltr     12%      |
| Tea               0 Kg       0%      |
|                         View All     |
+--------------------------------------+
| RECENT ACTIVITY                      |
| Rice       - 2 Kg          10:30 AM  |
| Milk       + 20 Ltr         9:15 AM |
+--------------------------------------+
| Home | Inventory | History | Settings|
+--------------------------------------+
```

The figures above are illustrative only.

## 7. Product management

### 7.1 Required product fields

- Product name
- Measurement unit
- Current quantity
- Initial stock reference quantity

### 7.2 Optional product fields

- Product image
- Category and subcategory
- Brand
- Description
- Barcode
- SKU/product code
- Purchase price
- Selling price
- Supplier
- Manufacturing date
- Expiry date
- Storage location
- Minimum stock threshold
- Notes

Keep the basic add-product flow short. Put less frequently used fields under an expandable **Advanced Details** section.

Example of a minimal product:

```text
Product: Basmati Rice
Quantity: 50
Unit: Kg
```

Support product editing, archiving, and safe deletion rules. Where a product has transaction history, prefer archiving over destructive deletion so historical records remain consistent.

## 8. Measurement units and conversions

Create a configurable unit-management system. Do not hard-code only a small fixed list.

### 8.1 Initial unit categories

| Category | Example units |
|---|---|
| Weight | mg, g, kg, quintal, tonne |
| Volume | ml, litre, gallon |
| Count | piece, unit, item, dozen |
| Length | mm, cm, metre, inch, feet, yard |
| Area | sq. ft., sq. metre |
| Packaging | packet, box, carton, bag |
| Containers | bottle, can, jar, drum |
| Collections | pair, set, bundle, bunch |
| Custom | User-defined units |

### 8.2 Base-unit conversion

Where meaningful, maintain quantities internally in a consistent base unit.

Examples:

| Display unit | Internal base unit |
|---|---|
| Kilogram | Gram |
| Litre | Millilitre |
| Dozen | Piece |
| Metre | Millimetre |

Examples:
- 50 kg minus 250 g = 49.750 kg.
- 10 dozen minus 5 pieces = 115 pieces.

Use exact decimal or scaled-integer arithmetic. Avoid floating-point rounding errors in stock calculations.

### 8.3 Product-specific packaging conversions

Support configurable packaging relationships per product because package sizes vary.

Example:

```text
Product: Biscuits
1 Carton = 24 Boxes
1 Box    = 12 Packets
1 Packet = 1 Selling Unit

2 Cartons received = 576 Packets
15 Packets sold    = 561 Packets remaining
```

The user should be able to purchase in a larger package unit and issue/sell in a smaller unit.

## 9. Inventory engine and transaction ledger

Do not simply overwrite a product's quantity whenever stock changes. Maintain a transaction ledger.

Every stock change must create a transaction record.

### 9.1 Transaction types

| Transaction | Effect on stock |
|---|---|
| Opening stock | Increase |
| New stock received | Increase |
| Item sold | Decrease |
| Item consumed | Decrease |
| Customer return | Increase |
| Supplier return | Decrease |
| Damaged stock | Decrease |
| Expired stock | Decrease |
| Lost stock | Decrease |
| Manual correction | Increase or decrease |

### 9.2 Example ledger

| Activity | Change | Balance |
|---|---:|---:|
| Opening stock | +100 kg | 100 kg |
| Morning sale | -10 kg | 90 kg |
| Afternoon sale | -25 kg | 65 kg |
| Damaged stock | -5 kg | 60 kg |
| New inventory | +40 kg | 100 kg |

### 9.3 Ledger rules

- Store transaction ID, product ID, transaction type, quantity, unit/base quantity, timestamp, and optional note/reference.
- Maintain current stock separately for fast reads if needed.
- The transaction ledger is the audit/source-of-truth history.
- Update the transaction and current balance atomically in one database transaction.
- Prevent negative stock unless the user explicitly enables an appropriate override.
- Corrections should create adjustment transactions rather than silently rewriting old transactions.
- Support complete history, daily/weekly/monthly consumption reports, wastage identification, and future forecasting.

## 10. Low-stock detection

The initial suggested default is a 15% low-stock threshold, but support configurable modes.

### 10.1 Threshold modes

| Mode | Behaviour |
|---|---|
| Last-refill based | Compare current stock with the reference quantity after the latest refill |
| Fixed-capacity based | Compare with a user-defined normal stock capacity |
| Fixed-quantity based | Alert below a specific quantity |

**Recommended default:** Fixed-capacity based, because partial refills should not unexpectedly reset the product's normal stock reference.

Example:

```text
Product: Rice
Normal Stock Level: 100 kg
Low Stock Threshold: 15%
Low Stock At: 15 kg
```

If the user adds only 5 kg to a product with a 100 kg normal stock level, the reference capacity should remain 100 kg unless the user deliberately changes it.

### 10.2 Stock health labels

Suggested configurable defaults:

| Stock level | Status |
|---|---|
| 50% and above | Healthy |
| 15% to below 50% | Moderate |
| 5% to below 15% | Low |
| Above 0% to below 5% | Critical |
| 0% | Out of stock |

The low-stock notification threshold and the visual health bands should be configurable and consistently applied.

## 11. Local notifications and shop-shift alarms

All reminders should be generated locally.

During setup, configure:
- Opening and closing time
- Working days and weekly holidays
- Multiple shifts, if needed
- Reminder slots
- Alarm sound/vibration preferences
- Low-stock threshold

The initial requested reminder pattern is around each shift boundary at **-1 hour, 0 hour, and +1 hour**.

Example for a 9:00 AM–9:00 PM shop:

| Time | Reminder point |
|---|---|
| 8:00 AM | 1 hour before opening |
| 9:00 AM | Opening |
| 10:00 AM | 1 hour after opening |
| 8:00 PM | 1 hour before closing |
| 9:00 PM | Closing |
| 10:00 PM | 1 hour after closing |

Allow users to enable/disable individual reminder slots; six reminders per day may be too frequent for some users.

### Notification behaviour

- Send no stock reminder when all products are sufficiently stocked.
- Recalculate stock status immediately before a reminder.
- Exclude products replenished since the previous check.
- Consolidate products into one notification rather than sending one alarm per product.
- Allow snoozing and temporarily ignoring selected products.
- Respect shop holidays and non-working days.
- Support silent notifications, sound, and vibration preferences.
- Offer a privacy mode that hides product/stock details on the lock screen.

Example:

```text
Inventory Reminder
12 products need your attention.
3 products are out of stock.
5 products are critically low.
4 products are running low.
Tap to view your restocking list.
```

**Platform constraint:** Implement scheduling using the target OS's supported background-work and notification APIs. Do not promise exact alarm delivery on every Android device: operating-system restrictions, battery optimization, notification permissions, and manufacturer-specific behaviour may affect delivery. Explain and request only the permissions actually needed.

## 12. Local database and storage

### 12.1 Recommended storage

Use **SQLite** as the primary local database. Use JSON for settings where appropriate and for import/export/backup formats—not as the primary transactional inventory database.

SQLite:
- Works offline and requires no hosted database server.
- Supports indexed searches and relational data.
- Supports atomic transactions and crash recovery.
- Is better suited to frequent interconnected stock updates than manually managed JSON files.

### 12.2 Proposed local storage layout

```text
ApplicationStorage/
├── database/
│   └── inventory.db
├── images/
│   ├── products/
│   └── thumbnails/
├── preferences/
│   └── settings.json
├── backups/
│   └── inventorybackup.enc
└── cache/
    └── temporaryfiles/
```

Store image file references in the database, not large Base64 image strings.

### 12.3 Initial database tables

| Table | Purpose |
|---|---|
| shops | Shop information and selected sector |
| products | Product master data |
| categories | Product categories |
| units | Measurement units |
| unitconversions | Standard/custom conversion rules |
| inventory | Current stock balances |
| stocktransactions | Complete stock movement history |
| suppliers | Supplier information |
| shopshifts | Opening/closing times and shifts |
| notificationsettings | Reminder preferences |
| productimages | Local image references |

Refine the schema during technical design. Include IDs, timestamps, constraints, indexes, and migration/versioning support.

## 13. Product image processing and compression

Images must remain local. Do not upload product photos.

Build an image pipeline:

1. Select/capture image from camera or gallery.
2. Validate file type and size.
3. Correct orientation.
4. Resize while preserving aspect ratio.
5. Remove unnecessary metadata.
6. Encode as WebP.
7. Check output size and visual quality.
8. Generate thumbnail.
9. Save files in app-managed local storage.
10. Store image references in SQLite.

### Initial image targets (validate with real product images)

| Property | Main image | Thumbnail |
|---|---|---|
| Format | WebP | WebP |
| Maximum dimensions | 800 × 800 px | 160 × 160 px |
| Initial quality target | 80–85 | 65–75 |
| Target file size | 40–100 KB | 3–10 KB |
| Metadata | Removed | Removed |
| Aspect ratio | Preserved | Preserved or cropped |

These are targets, not guaranteed file sizes. Image complexity and encoder behaviour affect the result. Do not compress so aggressively that labels or product details become unreadable.

### Additional image requirements

- Use thumbnails in inventory lists.
- Load the main image on the product detail screen.
- Avoid storing images as Base64 in JSON/database fields.
- Process large images without blocking the UI.
- Detect duplicates using file hashes where practical.
- Do not repeatedly recompress already optimized images.
- Delete app-owned orphaned images safely.
- Show a placeholder when no image exists.
- Consider storage-saving and higher-quality modes.

## 14. Privacy and local security

Local storage alone is not sufficient security. Implement:

- Optional app PIN lock.
- Biometric unlock where supported.
- Encrypted local database.
- Encryption keys protected by OS secure storage/keystore.
- Optional encryption of product images.
- Automatic lock after configurable inactivity.
- No third-party advertising SDKs accessing business data.
- No financial or sensitive business values in logs.
- No automatic business-data transmission.
- Explicit control over device-level cloud backup.
- Secure app-managed data deletion when the user requests it.

Potential product promise, only after implementation and verification:

> Your shop. Your data. Your control.

## 15. Backup and restore — essential for version 1

Because the developer's server will not store business data, Google login alone cannot restore data after device loss, app deletion, or storage clearing.

Provide a user-controlled encrypted backup and restore feature in the MVP.

### Backup contents

- Database
- Product images
- Settings
- Manifest/version information
- Integrity checksums

Package these into a single encrypted backup file, for example:

```text
MyShop-2026-12-16.inventorybackup
```

### Backup destinations

Allow the user to explicitly export/save the file to:
- Device storage
- Memory card, where supported
- USB drive
- Personal computer
- User-selected personal cloud storage through an explicit export/share action

The developer's server must never receive the backup.

### Backup security and reliability

- Protect the backup with a password or user-controlled recovery mechanism.
- Do not depend solely on the original device's encryption key; the backup must be restorable on a new device.
- Validate integrity before restoring.
- Check app/backup schema compatibility and provide migrations where possible.
- Never overwrite current data without a clear confirmation and a safe recovery path.
- Provide a reminder when the last backup is old.

Example reminder:

```text
Your last inventory backup was 14 days ago.
Create a backup to protect your shop data.
[Create Backup] [Remind Me Later]
```

## 16. Future feature roadmap

Design the architecture so these can be added later, but do not let them delay the core MVP.

### Phase 1 — MVP

- Google registration and offline access
- Post-registration business-sector survey
- Shop profile and shift setup
- Product creation, editing, and archiving
- Product image compression
- Product categories
- Measurement units
- Stock In and Stock Out
- Inventory transaction history
- Search, filters, and sorting
- Dashboard
- Low-stock detection
- Local notifications
- Encrypted local storage
- Backup and restore

### Phase 2 — Advanced inventory

- Barcode scanning
- Custom packaging conversions
- Supplier management
- Expiry tracking
- Batch management
- Bulk inventory updates
- Inventory reports
- CSV import/export
- Regional language support

### Phase 3 — Business management

- Sales management
- Purchase management
- Billing and invoicing
- Profit and loss reports
- Expense management
- Customer credit records
- Inventory forecasting
- Advanced business analytics

### Potential offline intelligence

- Automatic restocking suggestions
- Average daily consumption
- Estimated days of stock remaining
- Fast-moving and slow-moving products
- Dead-stock identification
- Seasonal demand analysis

Example calculation:

```text
Product: Sugar
Available Stock: 12 kg
Average Daily Usage: 3 kg
Estimated Stock Life: 4 days
Supplier Delivery Time: 2 days
Recommendation: Place an order within 2 days.
```

This can be calculated locally without an AI service.

## 17. Sales and stock-out workflow direction

The intended product direction is a **hybrid inventory app**, with the simple manual stock-consumption workflow as the initial/default experience.

Support two ways to reduce inventory over time:

- Manual stock-out entry (sold, consumed, damaged, expired, etc.).
- A future sales interface that deducts stock automatically.

Both must use the same inventory engine and ledger. Add safeguards to prevent a sale from being counted again through a manual stock-out entry. Do not require shopkeepers to use a billing/POS workflow just to manage inventory.

Financial management can be introduced progressively. Any purchase prices, selling prices, sales, revenue, expenses, and profit data must remain local.

## 18. Preliminary technology stack

These are proposed choices, not immutable requirements. Confirm platform targets before implementation.

| Component | Preliminary choice |
|---|---|
| Mobile framework | Flutter |
| Language | Dart |
| Local database | SQLite |
| Database abstraction | Drift |
| Database encryption | SQLCipher-compatible integration |
| Image format | WebP |
| State management | Riverpod |
| Authentication | Google Sign-In |
| Backend | Node.js or FastAPI |
| Server database | PostgreSQL |
| Notifications | Native OS notification integration |
| Backup | Encrypted archive |
| Architecture | Feature-first, layered architecture |

If the product is Android-only, evaluate native Kotlin as an alternative to Flutter. Do not finalize the stack until Android-only versus cross-platform requirements are confirmed.

## 19. Non-functional requirements and acceptance criteria

The developer should treat the following as release requirements:

### Offline operation
- After registration/onboarding, users can open and use core inventory features without internet.
- Adding/editing products, stock in/out, history, search, dashboard, and local reminders do not depend on a server request.
- Temporary loss of connectivity must not cause business-data loss.

### Privacy
- No inventory, product, image, transaction, supplier, or financial data is sent to developer-controlled servers.
- No such data is included in analytics, crash logs, or diagnostic events.
- Network requests are limited to clearly documented account/authentication and app-management functions.
- Sector selection is stored locally by default.

### Data correctness
- Stock updates and ledger entries are atomic.
- Unit conversions are accurate.
- Partial refills do not silently reset fixed-capacity thresholds.
- Corrections are auditable.
- Database migrations preserve existing user data.

### Image handling
- Product images are resized/compressed and stored locally.
- Thumbnails are used in list views.
- Image quality remains sufficient to identify products and read relevant labels.

### Backup and restore
- A user can create an encrypted backup.
- A backup can be restored on another compatible device using the user's recovery secret/password.
- Integrity failures are detected and explained before restore.

### Usability
- Basic product creation requires only product name, quantity, and unit (plus any truly necessary validation).
- Advanced fields are optional.
- Stock In and Stock Out are easy to reach.
- The business-sector survey's Others input enforces a strict 20-character maximum.

### Notifications
- Notification permissions and OS limitations are handled gracefully.
- Users can configure reminder slots and holidays.
- Reminder content is refreshed from current local stock before display.

## 20. Important product decisions to confirm before implementation

The following points need explicit decisions during discovery/technical design:

1. **Target platform:** Android only, or Android and iOS?
2. **Sector selection:** Single-select is assumed. Should a shop be able to select more than one business sector?
3. **Survey completion:** Should the sector survey be mandatory, or should users be able to skip it?
4. **Sector data:** This specification stores sector locally by default to preserve the privacy boundary. Confirm whether any anonymized/opt-in sector analytics are wanted.
5. **Inventory threshold:** Fixed-capacity at 15% is the proposed default; users can choose last-refill or fixed-quantity mode.
6. **Notifications:** The requested -1/0/+1 hour reminders are configurable because OS delivery restrictions and user preference vary.
7. **Sales/POS:** Manual stock-out is the MVP workflow; sales/POS is a later optional workflow using the same ledger.
8. **Financial features:** Decide which, if any, are included in the first release. All financial data remains local.

---

## Final instruction to the AI app developer

Build the application from this specification as a privacy-first, offline-first mobile inventory management product. Prioritize correctness of the local inventory engine, reliable backup/restore, and the privacy boundary over decorative features. Do not invent cloud synchronization for business data. Do not upload business data to the backend. Keep the architecture modular and maintainable, implement validation and database migrations, and document any platform limitation or unresolved product decision rather than silently making a choice that changes the product's privacy or business logic.
