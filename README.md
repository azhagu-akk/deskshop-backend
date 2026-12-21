# DeskShop — Co-Working Space Platform

A full-stack, production-ready MERN platform connecting **freelancers, remote workers, startups, enterprises, and verified co-working space owners** with real-time seat occupancy monitoring, transactional double-booking prevention, threaded inquiries, analytics with Excel-safe CSV exports, and transparent rule-based workspace matching.

---

## Table of Contents

1. [Core Principles & Defaults](#core-principles--defaults)
2. [Technology Stack](#technology-stack)
3. [User Roles & Permissions Matrix](#user-roles--permissions-matrix)
4. [Complete Feature Guide](#complete-feature-guide)
5. [Real-Time Monitoring (Socket.IO)](#real-time-monitoring-socketio)
6. [Messages, Emails & Notifications](#messages-emails--notifications)
7. [Rule-Based Smart Matching Engine](#rule-based-smart-matching-engine)
8. [Database Models (16 Collections)](#database-models-16-collections)
9. [REST API Reference (`/api/v1`)](#rest-api-reference-apiv1)
10. [Complete Project Structure & File-by-File Guide](#complete-project-structure--file-by-file-guide)
11. [Environment Variables](#environment-variables)
12. [Local Setup & Scripts](#local-setup--scripts)
13. [Testing](#testing)
14. [Deployment](#deployment)
15. [Security & Performance](#security--performance)

---

## Core Principles & Defaults

- **Language:** JavaScript (ES6+ / ESM) strictly across frontend and backend (no TypeScript).
- **Default Currency:** `INR` (`₹`) formatted with `en-IN` locale (`USD` supported in schema).
- **Instant Book Default:** `false` (owner approves bookings by default).
- **SMS Notifications:** Disabled by default (`SMS_NOTIFICATIONS_ENABLED=false`, Twilio hook placeholder ready).
- **Monitoring Policy:** Tracks **workspace seat availability and reservations only** — never user surveillance.
- **Matching Policy:** Transparent, deterministic **rule-based weighted matching** (not AI-generated).
- **Responsive Design:** Fully adaptive across mobile phones (`320px+`), tablets, laptops, and large desktops with dark & light mode support, hidden scrollbars, and pointer cursors on interactive elements.
- **Fixed Pagination:** Numbered pagination showing `30` records per page across listings and dashboards.

---

## Technology Stack

### Frontend (`client/`)
- **React 19** + **Vite 6** + **JavaScript ES6+**
- **Tailwind CSS 4** (`@tailwindcss/vite`) with custom `brand` / `accent` tokens and `dark` class variant
- **React Router v7** (guest, protected, and role-based routes)
- **Redux Toolkit** (`authSlice`, `uiSlice`)
- **TanStack Query v5** (caching, refetching, cache invalidation)
- **Axios** (withCredentials, bearer token injection, silent refresh rotation)
- **React Hook Form** + **Zod** validation
- **Lucide React** icons + custom global `CalendarIcon`, `DateInput`, `TimeInput`
- **Recharts** (Daily / Weekly / Monthly analytics charts)
- **Socket.IO Client** (real-time seat slots, booking updates, inquiries, notifications)

### Backend (`server/`)
- **Node.js (>=20)** + **Express 4** (ES modules)
- **MongoDB Atlas** + **Mongoose 8** ODM (replica set recommended for booking transactions)
- **Socket.IO 4** (authenticated private rooms + anonymous public workspace rooms)
- **JWT** (15-min access token + 7-day rotating HTTP-only refresh token cookie with family revocation)
- **bcrypt** password hashing (cost factor 12)
- **Multer** + **Cloudinary** (workspace photos, user avatars, private `authenticated` owner KYC docs with signed URLs)
- **Nodemailer** (SMTP emails with safe dev log preview fallback)
- **node-cron** (auto-complete elapsed bookings every 15m; purge expired/revoked refresh tokens daily at 03:00 UTC)
- **Zod** request validation, **Helmet**, **CORS**, **express-rate-limit**, **Morgan**
- **Swagger UI** OpenAPI documentation at `/api/docs`

### Testing & Deployment
- **Backend Tests:** Jest + Supertest (`server/tests/`)
- **Frontend Tests:** Vitest + React Testing Library + jsdom (`client/tests/`)
- **Frontend Hosting:** Vercel (`client/vercel.json`)
- **Backend Hosting:** Render (`render.yaml`) or AWS
- **Database:** MongoDB Atlas | **Media:** Cloudinary

---

## User Roles & Permissions Matrix

DeskShop enforces three strict roles on **both frontend route guards and backend middleware** (`requireAuth`, `authorize(...)`, `requireVerifiedOwner`):

| Capability | Guest / Public | Member (`user`) | Space Owner (`owner`) | Admin (`admin`) |
| :--- | :---: | :---: | :---: | :---: |
| View landing page, search & filter approved/published spaces | Yes | Yes | Yes | Yes |
| View full workspace photo gallery, details & live seat slots | Yes | Yes | Yes | Yes |
| Compare 2–4 workspaces side by side | Yes | Yes | Yes | Yes |
| Run rule-based smart match finder | Yes | Yes | Yes | Yes |
| Register, log in, reset password, verify email | Yes | Yes | Yes | Yes |
| Manage personal profile, avatar, password & matching preferences | — | Yes | Yes | Yes |
| Receive & manage notifications (`All`/`Unread`, mark read, delete) | — | Yes | Yes | Yes |
| Save favorite workspaces & request bookings | — | Yes | — | — |
| Cancel eligible bookings & submit reviews on completed bookings | — | Yes | — | — |
| Submit inquiries & manager meeting requests | — | Yes | — | — |
| Submit business profile & private KYC documents | — | — | Yes | — |
| Create, edit, upload images, delete, publish/unpublish own workspaces | — | — | Verified only | — |
| Manage seat availability blocks & occupancy | — | — | Verified only | — |
| Approve / reject / complete bookings & reply to inquiries/meetings | — | — | Verified only | — |
| View owner analytics & export CSV report | — | — | Verified only | — |
| Verify/reject owners & workspaces | — | — | — | Yes |
| Filter users by role & suspend/activate non-admin accounts | — | — | — | Yes |
| Manage global **Amenities**, **Workspace Types**, & **Environment Tags** | — | — | — | Yes |
| Manage categories, moderate reviews, view audit logs & platform settings | — | — | — | Yes |
| View platform-wide analytics & export enriched CSV report | — | — | — | Yes |

> Owners must first complete KYC onboarding and receive **Admin approval** (`verificationStatus: 'approved'`) before accessing verified owner features (listing management, publishing, booking approvals, analytics).

---

## Complete Feature Guide

### 1. Public Experience
- **Landing Page (`/`)**: Full-bleed editorial hero banner with 5 local high-resolution images (`client/public/images/`), embedded quick-search bar (`City`, `Seats`, `Workspace Type`), workspace category photo cards, live top-rated **Featured Workspaces** section, feature highlights, 3-step guide, and Space Owner CTA banner.
- **Discovery & Search (`/discover`, `/search`)**:
  - Reads URL query params (`q`, `city`, `persons`, `workspaceType`) directly from the landing page.
  - Multi-filter sidebar: keyword, city, dynamic workspace type, min seats, min area (sq.ft.), max ₹/hr budget, min rating, live availability date/time (`DateInput`, `TimeInput`), and multi-select amenities.
  - Sorting (`relevance`, `price_asc`, `price_desc`, `rating_desc`), numbered pagination (30/page), favorites toggle, and **Compare (2–4 spaces)** modal highlighting **Best Value**, **Most Seats**, **Most Spacious**, **Top Rated**, and an amenities matrix.
  - **Rule-Based Match Finder** tab scoring exact matches and relaxed alternatives with transparent explanations.
- **Workspace Details (`/workspaces/:idOrSlug`)**:
  - **Multi-Image Photo Gallery (`WorkspaceGallery`)**: Displays all uploaded photos (cover first), left/right chevron controls, counter badge (`1 / N`), scrollable thumbnail strip, and fullscreen keyboard-navigable lightbox.
  - Live Socket.IO **Seat Availability Grid** with color-coded clickable hourly slots (`Available`, `Limited`, `Full`, `Blocked`), manual refresh, and quote preview.
  - Tabbed sidebar for **Book**, **Inquire**, and **Meet** requests (with workspace expectation checkboxes).
  - Member reviews with ratings and owner replies.

### 2. Authentication & Profile
- Login, User/Owner Registration (with show/hide password eye toggles), Forgot Password, Reset Password, and Email Verification pages under `AuthLayout`.
- **Silent Refresh Token Rotation:** Axios automatically calls `POST /api/v1/auth/refresh` on `401` responses using HTTP-only cookies and retries the original request.
- **Brute-Force Protection:** Tracks `failedLoginAttempts` and temporarily locks accounts after repeated failures; `authLimiter` rate-limits auth endpoints.
- **Sign Out Confirmation Modal (`ConfirmModal`)** shown from the navbar before clearing session and React Query cache.
- **Profile Page (`/profile`)**: Personal details (email change triggers re-verification), Cloudinary avatar upload, password change, matching preferences (dynamic workspace types & environment tags from DB), email/SMS notification toggles, and theme selection.

### 3. Member Dashboard (`/dashboard`)
- KPI stats: Total Bookings, Pending, Completed, Saved Spaces.
- **Bookings tab:** Reference, Workspace, Schedule, **Seats** pill (`numberOfPersons`), Amount (INR), **color-coded `StatusBadge`** (`pending`=amber, `confirmed`=emerald, `completed`=sky, `rejected`=rose, `cancelled`=slate), and icon-only **Cancel** / **Write a Review** actions with tooltips (`ActionIconButton`).
- **Favorites**, **Inquiries** (threaded replies), and **Meetings** tabs with live Socket.IO updates.

### 4. Space Owner Dashboard (`/owner/dashboard` & `/owner/onboarding`)
- **Business KYC Onboarding (`/owner/onboarding`)**: Business info, GST/Tax ID, address, private Cloudinary document upload (`business_registration`, `identity_proof`, etc.) served via signed URLs, and verification status badge.
- **Workspaces tab:** Instant search + verification status filter, **New Workspace** / **Edit Workspace** popup modal (`CreateWorkspaceModal` — up to 10 images via drag-and-drop/picker, cover photo selection, image deletion, hourly/daily/monthly INR pricing, live dynamic `workspaceTypes` & `environmentTags`, amenities), **Live/Hidden** visibility pill, and uniform icon-only **Edit** / **Publish** / **Unpublish** buttons with tooltips.
- **Bookings tab:** Real-time booking requests with icon-only **Approve** and **Reject** (with reason modal).
- **Inquiries tab:** Thread view with **`InquiryReplyModal`** (in-app notification dispatched to member).
- **Meetings tab:** Approve/reject manager meeting requests.
- **Analytics tab (`AnalyticsPanel`)**: Daily / Weekly / Monthly toggle (default Daily), `From`/`To` date filters, KPI summary strip, Recharts bar/line visualization with formatted dates, breakdown table, and Excel-safe CSV download.

### 5. Admin Control Center (`/admin/dashboard`)
- KPI stats: Total Members, Total Workspaces, Pending Verifications, Platform Revenue (INR).
- **Owner Queue:** Business, owner email, **segmented Workspaces pill** (`total | X live` with hover breakdown `total · approved · live`), status badge, and icon-only **Approve** / **Reject** (with reason modal).
- **Workspace Queue:** Workspace name, **Owner / Business** column (business name + owner name with email tooltip), city, status, debounced **Business Name** & **Owner Name** filters (with `<datalist>` autocomplete), and icon-only **Approve** / **Reject**.
- **Users tab:** Role filter pills (`All`, `User`, `Owner`, `Admin`) + icon-only **Suspend** / **Activate** (suspending immediately revokes active refresh tokens).
- **Amenities & Options tab:** Manage global **Amenities** AND dynamic **Workspace Types** & **Environment Tags** (`WorkspaceOptionsManager` — admin-only mutations).
- **Analytics tab (`AnalyticsPanel`)**: Platform revenue trend, date filters, Daily/Weekly/Monthly toggle, breakdown table, and enriched Excel-safe CSV export (`Owner`, `Customer`, `CustomerEmail`, `StartTime`, `EndTime`, `Seats`, `Date`, `AmountINR`, `Status`).
- **Audit Logs tab:** Timestamped trail of administrative actions.

### 6. Global UI & UX Components
- **`ActionIconButton`**: Uniform `h-8 w-8` icon-only action buttons with tooltips and loading spinners across Admin, Owner, User, and Notification pages.
- **`BackButton`**: Top-level back navigation arrow across key views.
- **`CalendarIcon`, `DateInput`, `TimeInput`**: Custom light/dark-mode-safe date and time pickers (prevents Chrome dark-mode black icon double-inversion).
- **`NotificationBell`**: Header dropdown with outside-click/Escape/route-change dismissal, fixed mobile positioning, and user-scoped query keys.
- **`Pagination`**: Fixed 30/page numbered pagination.
- **`ConfirmModal`**, **`CreateWorkspaceModal`**, **`InquiryReplyModal`**, **`WorkspaceCompareModal`**: Accessible modals with Escape/backdrop close, body scroll lock, and short-screen scrolling.
- **Responsive Mobile Drawer** in `PublicLayout.jsx` exposing every nav link on phones/tablets.

---

## Real-Time Monitoring (Socket.IO)

Implemented in `server/src/sockets/index.js` and `client/src/hooks/useSocket.js`:

- **Rooms:**
  - `user:<userId>` — private room for authenticated users (notifications, booking/inquiry/meeting updates).
  - `owner:<userId>` — verified space owners.
  - `admin:monitor` — active administrators.
  - `workspace:<workspaceId>` — public room joined when viewing a workspace detail page for live seat slot updates.
- **Events (`SOCKET_EVENTS`):**
  - `workspace:join` / `workspace:leave`
  - `workspace:availability:update`
  - `booking:created`, `booking:approved`, `booking:rejected`, `booking:cancelled`
  - `inquiry:received`, `inquiry:responded`
  - `meeting:updated`
  - `notification:new`

---

## Messages, Emails & Notifications

- **Central Dispatch (`server/src/services/notification.service.js`):**
  - `dispatchNotification()` checks optional `dedupeKey` (and catches duplicate-key `11000` race errors), checks user `emailNotifications` / `smsNotifications` preferences, sends email/SMS if applicable, persists `Notification` with per-channel delivery statuses (`inApp`, `email`, `sms`), and emits `notification:new` via Socket.IO.
  - `notifyAllAdmins()` fans out alerts to every active admin (new owner registration, new workspace submission, new booking).
- **Emails (`server/src/config/mail.js` & `server/src/templates/emailTemplates.js`):**
  - Uses Nodemailer when `SMTP_HOST`, `SMTP_USER`, and `SMTP_PASS` are configured.
  - When SMTP is omitted in dev, safely logs `[DEV EMAIL PREVIEW]` instead of failing requests.
  - Auth emails sent directly: email verification, welcome email, password reset.
  - *Note:* Gmail App Passwords are required for Gmail SMTP. Owner notification emails are sent to the owner's login **`User.email`** (not `businessEmail`), so placeholder emails like `visa@gmail.com` will bounce with `550 5.1.1 NoSuchUser`.
- **Messages (Threaded Inquiries):**
  - Members submit inquiries on workspaces; owners reply through `InquiryReplyModal`. Each reply appends to `Inquiry.replies`, updates status, and notifies the counterparty in real time + email.
- **SMS Hook:**
  - Disabled by default (`SMS_NOTIFICATIONS_ENABLED=false`). Ready to wire with Twilio SDK when enabled.

---

## Rule-Based Smart Matching Engine

Implemented in `server/src/services/matching.service.js` (deterministic, not AI):

| Criterion | Weight |
| :--- | :---: |
| Team capacity | **25%** |
| Area suitability | **20%** |
| Budget compatibility (INR normalized) | **20%** |
| Location preference (city + Haversine distance) | **15%** |
| Amenities match | **15%** |
| Workspace type compatibility | **5%** |
| **Total** | **100%** |

Returns **Recommended Matches** (satisfying hard constraints) and **Alternative Suggestions** (noting `relaxedConstraints`) along with human-readable match reasons.

---

## Database Models (16 Collections)

Exported from `server/src/models/index.js`:

1. `User` — Accounts, roles (`user`/`owner`/`admin`), hashed password, account status, lock state, avatar, preferences (`preferredWorkspaceTypes`, `expectedEnvironment`, notification prefs, theme).
2. `SpaceOwnerProfile` — Business details, GST/Tax ID, address, private KYC `documents`, verification status (`pending`/`approved`/`rejected`/`suspended`), reviewer audit fields.
3. `Workspace` — Listing details, nested GeoJSON `location` (`2dsphere` index) + `address`, dynamic `workspaceType` & `environmentTags`, area, capacity, INR/USD pricing, images, operating hours, availability/verification status, `isPublished`, rating summary, soft delete flag.
4. `WorkspaceCategory` — Supporting listing categories.
5. `Amenity` — Reusable global facility amenities (`connectivity`, `comfort`, `facility`, `security`, `access`, `food_beverage`).
6. `WorkspaceOption` — Dynamic database-backed `workspace_type` and `environment_tag` options (`global` or `owner` scope, active toggle, unique `{ kind, value, ownerId }` index).
7. `Availability` — Per-workspace, per-date, per-slot seat counters (`totalSeats`, `reservedSeats`, `blockedSeats`, virtual `availableSeats`).
8. `Booking` — Booking reference, schedule (`bookingDate`, `startTime`, `endTime`, `endAt`), `numberOfPersons`, INR pricing snapshot with GST, status state machine & `statusHistory`.
9. `Inquiry` — Customer-to-owner inquiries with embedded threaded `replies` and status lifecycle.
10. `MeetingRequest` — Workspace tour/manager meeting requests with working environment expectation flags.
11. `Notification` — Persistent in-app alerts with `dedupeKey` and per-channel delivery statuses.
12. `Review` — Verified booking ratings, comments, images, owner reply, flagging & moderation state.
13. `Favorite` — Saved workspaces per member.
14. `RefreshToken` — Hashed rotating refresh tokens grouped by `familyId` for theft detection & logout-all revocation.
15. `AuditLog` — Immutable admin/security activity trail.
16. `PlatformSetting` — Global configuration (`INR`, `instantBook` default `false`, SMS disabled).

---

## REST API Reference (`/api/v1`)

Health check: `GET /health` | OpenAPI / Swagger UI: `GET /api/docs`

| Module | Base Path | Endpoints |
| :--- | :--- | :--- |
| **Auth** | `/auth` | `POST /register`, `POST /login`, `POST /refresh`, `POST /logout`, `POST /logout-all`, `GET /me`, `POST /verify-email`, `POST /resend-verification`, `POST /forgot-password`, `POST /reset-password` |
| **Users** | `/users` | `GET /profile`, `PATCH /profile`, `POST /profile/avatar`, `PATCH /password`, `PATCH /preferences`, `GET /dashboard`, `GET /bookings` |
| **Owners** | `/owners` | `POST /onboarding`, `GET /profile`, `PATCH /profile`, `POST /documents`, `DELETE /documents/:docId`, `GET /workspaces`, `GET /dashboard` |
| **Workspaces** | `/workspaces` | `GET /`, `POST /compare`, `GET /:idOrSlug`, `POST /`, `PATCH /:id`, `DELETE /:id`, `PATCH /:id/publish`, `POST /:id/images`, `DELETE /:id/images/:imageId`, `PATCH /:id/images/:imageId/primary` |
| **Amenities** | `/amenities` | `GET /`, `POST /` (Admin), `PATCH /:id` (Admin), `PATCH /:id/toggle` (Admin) |
| **Options** | `/options` | `GET /` (public/role-scoped), `POST /` (Admin), `PATCH /:id` (Admin), `PATCH /:id/toggle` (Admin) |
| **Search** | `/search` | `GET /workspaces`, `GET /suggestions`, `GET /categories` |
| **Recommendations** | `/recommendations` | `POST /match`, `GET /me` |
| **Availability** | `/availability` | `GET /:workspaceId`, `POST /:workspaceId/check`, `POST /:workspaceId/block`, `DELETE /:workspaceId/block/:slotId`, `GET /:workspaceId/occupancy` |
| **Bookings** | `/bookings` | `POST /`, `GET /me`, `GET /owner`, `GET /:id`, `PATCH /:id/approve`, `PATCH /:id/reject`, `PATCH /:id/cancel`, `PATCH /:id/complete` |
| **Inquiries** | `/inquiries` | `POST /`, `GET /me`, `GET /owner`, `GET /:id`, `POST /:id/reply`, `PATCH /:id/status`, `POST /:id/convert-to-booking` |
| **Meetings** | `/meetings` | `GET /slots/:workspaceId`, `POST /`, `GET /me`, `GET /owner`, `PATCH /:id/approve`, `PATCH /:id/reject`, `PATCH /:id/cancel` |
| **Notifications** | `/notifications` | `GET /`, `GET /unread-count`, `PATCH /read-all`, `PATCH /:id/read`, `DELETE /:id` |
| **Favorites** | `/favorites` | `GET /`, `GET /ids`, `POST /:workspaceId`, `DELETE /:workspaceId` |
| **Reviews** | `/reviews` | `GET /workspace/:workspaceId`, `POST /`, `PATCH /:id`, `DELETE /:id`, `POST /:id/reply`, `POST /:id/report` |
| **Admin** | `/admin` | `GET /dashboard`, `GET /users`, `PATCH /users/:id/status`, `GET /owners`, `PATCH /owners/:id/verify`, `GET /workspaces`, `PATCH /workspaces/:id/verify`, `GET /categories`, `POST /categories`, `PATCH /categories/:id`, `GET /bookings`, `GET /inquiries`, `GET /reviews`, `PATCH /reviews/:id/moderate`, `GET /audit-logs`, `GET /settings`, `PATCH /settings` |
| **Analytics** | `/analytics` | `GET /owner/overview`, `GET /owner/export`, `GET /admin/overview`, `GET /admin/export` (all accept `from`/`to` dates; CSVs include UTF-8 BOM & Excel-safe dates `="21 Dec 2026"`) |

---

## Complete Project Structure & File-by-File Guide

### Root
- `README.md` — Project documentation.
- `render.yaml` — Render backend deployment blueprint.

### Frontend (`client/`)
- **Config & Assets:** `.env.example`, `.gitignore`, `index.html` (DeskShop title + SVG favicon), `package.json`, `vercel.json`, `vite.config.js` (dev proxy for `/api`, `/health`, `/socket.io`), `public/favicon.svg`, `public/images/{hero-lounge,owner-cta-lounge,type-meeting-room,type-private-cabin,type-shared-desk}.jpg`.
- **Entry & Styles:** `src/main.jsx`, `src/App.jsx` (theme sync, auth bootstrap, socket init), `src/index.css` (Tailwind v4 theme tokens, hidden scrollbars, pointer cursor defaults, `color-scheme` light/dark).
- **Routes:** `src/routes/AppRoutes.jsx` (all public, auth, user, owner, admin routes), `src/routes/ProtectedRoute.jsx` (`GuestRoute`, `ProtectedRoute`, `RoleRoute`).
- **Layouts:** `src/layouts/PublicLayout.jsx` (sticky navbar, mobile drawer, live indicator, Sign Out `ConfirmModal`, footer), `src/layouts/AuthLayout.jsx` (split branding + form layout).
- **Pages:**
  - `public/`: `LandingPage.jsx`, `DiscoveryPage.jsx`, `WorkspaceDetailsPage.jsx`, `NotFoundPage.jsx`
  - `auth/`: `LoginPage.jsx`, `RegisterPage.jsx`, `ForgotPasswordPage.jsx`, `ResetPasswordPage.jsx`, `VerifyEmailPage.jsx`
  - `user/`: `UserDashboardPage.jsx`, `UserProfilePage.jsx`, `NotificationsPage.jsx`, `RoleHomePage.jsx`
  - `owner/`: `OwnerDashboardPage.jsx`, `OwnerOnboardingPage.jsx`
  - `admin/`: `AdminDashboardPage.jsx`
- **Components:**
  - `cards/`: `WorkspaceCard.jsx`
  - `common/`: `ActionIconButton.jsx`, `AnalyticsPanel.jsx`, `BackButton.jsx`, `CalendarIcon.jsx`, `DateInput.jsx`, `FormField.jsx` (`FormField`, `AlertBanner`, `inputClassName`), `NotificationBell.jsx`, `Pagination.jsx`, `StatCard.jsx`, `ThemeToggle.jsx`, `TimeInput.jsx`, `WorkspaceGallery.jsx`, `WorkspaceOptionsManager.jsx`
  - `modals/`: `ConfirmModal.jsx`, `CreateWorkspaceModal.jsx` (create & edit), `InquiryReplyModal.jsx`, `WorkspaceCompareModal.jsx`
- **State, Hooks & Services:** `src/store/index.js`, `src/store/slices/{authSlice,uiSlice}.js`, `src/hooks/{useAuth,useSocket,useWorkspaceOptions}.js`, `src/services/{apiClient,authService,ownerService,userService,platformServices}.js`.
- **Utils, Constants & Validations:** `src/constants/index.js`, `src/utils/format.js`, `src/validations/{authSchemas,profileSchemas}.js`.
- **Tests:** `tests/setup.js`, `tests/authSchemas.test.js`, `tests/format.test.js`.

### Backend (`server/`)
- **Config & Bootstrap:** `.env.example`, `.gitignore`, `jest.config.js`, `package.json`, `src/server.js`, `src/app.js`, `src/constants/index.js`, `src/config/{cloudinary,cors,db,env,logger,mail,swagger}.js`.
- **Models (`src/models/`):** `index.js`, `User.js`, `SpaceOwnerProfile.js`, `Workspace.js`, `WorkspaceCategory.js`, `WorkspaceOption.js`, `Amenity.js`, `Availability.js`, `Booking.js`, `Inquiry.js`, `MeetingRequest.js`, `Notification.js`, `Review.js`, `Favorite.js`, `RefreshToken.js`, `AuditLog.js`, `PlatformSetting.js`.
- **Middlewares (`src/middlewares/`):** `auth.js` (`requireAuth`, `optionalAuth`, `authorize`, `requireVerifiedOwner`), `errorHandler.js` (including MongoDB `503 DATABASE_UNAVAILABLE` mapping), `rateLimit.js`, `requestLogger.js`, `upload.js`, `validate.js`.
- **Controllers (`src/controllers/`):** `auth.controller.js`, `user.controller.js`, `owner.controller.js`, `workspace.controller.js`, `amenity.controller.js`.
- **Services (`src/services/`):** `auth.service.js`, `user.service.js`, `owner.service.js`, `workspace.service.js`, `workspaceOption.service.js`, `amenity.service.js`, `search.service.js`, `matching.service.js`, `availability.service.js`, `booking.service.js`, `notification.service.js`.
- **Routes (`src/routes/`):** `index.js`, `auth.routes.js`, `user.routes.js`, `owner.routes.js`, `workspace.routes.js`, `amenity.routes.js`, `option.routes.js`, `search.routes.js`, `recommendation.routes.js`, `availability.routes.js`, `booking.routes.js`, `inquiry.routes.js`, `meeting.routes.js`, `notification.routes.js`, `review.routes.js`, `favorite.routes.js`, `admin.routes.js`, `analytics.routes.js`.
- **Validators (`src/validators/`):** `auth.validator.js`, `user.validator.js`, `owner.validator.js`, `workspace.validator.js`.
- **Realtime, Jobs, Templates & Utils:** `src/sockets/index.js`, `src/jobs/index.js`, `src/templates/emailTemplates.js`, `src/utils/{apiResponse,AppError,asyncHandler,booking.utils,cloudinaryUpload,jwt,slug}.js`.
- **Scripts (`src/scripts/`):** `seed.js` (categories, amenities, default platform settings), `seedWorkspaces.js` (sample realistic workspaces), `createAdmin.js` (bootstrap admin user using `ADMIN_EMAIL` / `ADMIN_PASSWORD`).
- **Tests (`tests/`):** `integration/health.test.js`, `unit/{auth,matching_booking,models,profiles}.test.js`.

---

## Environment Variables

See `server/.env.example` and `client/.env.example` for full templates. Never commit real secrets.

- **Server (`server/.env`):** `NODE_ENV`, `PORT`, `APP_NAME`, `CLIENT_URL`, `CORS_ORIGINS`, `DEFAULT_CURRENCY`, `INSTANT_BOOK_DEFAULT`, `MONGODB_URI`, `JWT_ACCESS_SECRET`, `JWT_REFRESH_SECRET`, `JWT_ACCESS_EXPIRES_IN`, `JWT_REFRESH_EXPIRES_IN`, `JWT_ISSUER`, `COOKIE_SECURE`, `COOKIE_SAME_SITE`, `COOKIE_DOMAIN`, `RATE_LIMIT_*`, `CLOUDINARY_*`, `SMTP_HOST`, `SMTP_PORT`, `SMTP_SECURE`, `SMTP_USER`, `SMTP_PASS`, `EMAIL_FROM`, `SMS_NOTIFICATIONS_ENABLED`, `TWILIO_*`.
- **Client (`client/.env`):** `VITE_APP_NAME`, `VITE_API_BASE_URL` (defaults to `/api/v1` via Vite proxy in dev), `VITE_SOCKET_URL` (empty in dev to use same-origin proxy), `VITE_DEFAULT_CURRENCY`.

---

## Local Setup & Scripts

### 1. Backend
```powershell
cd server
npm install
# Configure MONGODB_URI (and optional Cloudinary / SMTP keys) in server/.env
npm run seed
npm run seed:workspaces   # optional realistic demo listings
$env:ADMIN_PASSWORD="YourStrongPassword1!"; npm run create-admin
npm run dev
```
- API Root: `http://localhost:5000/api/v1`
- Health Check: `http://localhost:5000/health`
- Swagger UI Docs: `http://localhost:5000/api/docs`

### 2. Frontend
```powershell
cd client
npm install
npm run dev
```
- App URL: `http://localhost:5173` (Vite proxies `/api`, `/health`, and `/socket.io` to port `5000`)

---

## Testing

```powershell
# Backend unit & integration tests (5 suites, 26 tests)
cd server
npm test

# Frontend tests (2 suites, 5 tests) & production build
cd client
npm test
npm run build
```

---

## Deployment

- **Frontend (Vercel):** Import `client/` (uses `client/vercel.json` for SPA rewrites and immutable asset caching). Set `VITE_API_BASE_URL` and `VITE_SOCKET_URL` to your deployed backend URL.
- **Backend (Render):** Use `render.yaml` (`rootDir: server`, health check `/health`). Set `MONGODB_URI`, `CLIENT_URL`, `CORS_ORIGINS`, Cloudinary, and SMTP secrets. Keep `COOKIE_SECURE=true` and `COOKIE_SAME_SITE=none` when frontend and backend are hosted on separate domains.
- **MongoDB Atlas:** Ensure the hosting IP (or `0.0.0.0/0` for local dev if ISP IP rotates) is allowlisted under Network Access to avoid `SSL alert number 80` selection errors.

---

## Security & Performance

- Bcrypt password hashing (cost 12) and JSON stripping of hashes/tokens/lock metadata.
- Short-lived JWT access tokens + rotating HTTP-only refresh token cookies (`familyId` theft protection & revocation on logout-all or account suspension).
- Helmet security headers (HSTS/CSP enabled in production), CORS allowlist, and rate limiting (`apiLimiter` + stricter `authLimiter`).
- Zod input validation and explicit string/enum query guards on admin filters to prevent NoSQL operator injection.
- MongoDB indexes including `2dsphere` geospatial index, compound availability/booking indexes, and unique deduplication keys.
- Private Cloudinary `authenticated` storage with signed URLs for sensitive owner KYC documents.
- Centralized error handler mapping DB connectivity errors cleanly to `503 DATABASE_UNAVAILABLE` without leaking stack traces in production.

---

## Development Checklist (20/20 Phases Complete)

- [x] Phase 1: Requirement analysis and architecture
- [x] Phase 2: Frontend and backend initialization
- [x] Phase 3: MongoDB schema design (16 models)
- [x] Phase 4: Authentication and role-based access
- [x] Phase 5: User and owner profiles (+ Cloudinary KYC uploads)
- [x] Phase 6: Workspace listing management (+ multi-image gallery & edit modal)
- [x] Phase 7: Amenities, categories, dynamic workspace types & environment tags (Admin)
- [x] Phase 8: Smart search and filtering (aggregation + `2dsphere`)
- [x] Phase 9: Rule-based smart matching algorithm (25/20/20/15/15/5)
- [x] Phase 10: Real-time availability monitoring (Socket.IO)
- [x] Phase 11: Transactional booking management
- [x] Phase 12: Inquiry modal & meeting management
- [x] Phase 13: Deduplicated notifications (in-app, email, optional SMS hook)
- [x] Phase 14: User dashboard (color-coded statuses, seats column, icon actions)
- [x] Phase 15: Space owner dashboard (search, publish/edit icon actions, analytics)
- [x] Phase 16: Admin dashboard (owner/workspace counts & filters, user role filter, audit logs)
- [x] Phase 17: Analytics & Excel-safe CSV reporting (Recharts, Daily/Weekly/Monthly)
- [x] Phase 18: Reviews and ratings
- [x] Phase 19: Security, Swagger docs, full mobile/desktop responsiveness & tests
- [x] Phase 20: Deployment configs, custom brand assets & documentation
