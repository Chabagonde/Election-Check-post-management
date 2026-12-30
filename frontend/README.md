# GIS-Enabled Election Check Post Management System — Frontend

Professional, responsive **React + Vite** frontend for the **GIS-Enabled Election Check Post Management System**, integrated via REST APIs with the existing Node.js + Express + Prisma + SQLite backend in `../backend`.

> **Frontend-only deliverable.** No backend files were modified.

---

## 1. Technology Stack

- **React 18** + **Vite 6** (JavaScript)
- **Tailwind CSS 3** (government command-centre theme: Navy `#142B4A`, Accent `#2563EB`, Background `#F4F6FA`)
- **React Router DOM v6** (protected + role-based routing)
- **Axios** (centralized client with JWT Bearer interceptor & 401 session-expiry handling)
- **Recharts** (area & bar charts)
- **React Leaflet** + **Leaflet** + **OpenStreetMap** (interactive GIS check post map)
- **Lucide React** icons & **React Hot Toast** notifications

---

## 2. Quick Start

```bash
# 1. Make sure the backend is running on http://localhost:5000
cd ../backend
npm run dev

# 2. In a separate terminal, start the frontend
cd ../frontend
npm install
cp .env.example .env
npm run dev
```

Open `http://localhost:5173`.

*(On Windows PowerShell where `npm.ps1` is blocked, use `npm.cmd`.)*

### Environment Variables (`.env.example`)

| Variable | Default | Description |
|----------|---------|-------------|
| `VITE_API_BASE_URL` | `http://localhost:5000/api/v1` | Existing backend versioned REST API base URL |
| `VITE_APP_TITLE` | `GIS-Enabled Election Check Post Management System` | Display title |
| `VITE_POLL_INTERVAL_MS` | `15000` | Real-Time Monitoring polling interval (ms) |

---

## 3. Implemented Screens (All 17)

1. `Login.jsx` — JWT login with validation, show/hide password, role-based redirect
2. `Dashboard.jsx` — KPI cards, 12-month inspection trend, district & check post charts, recent activity & notifications
3. `GISMap.jsx` — Interactive React Leaflet + OpenStreetMap check post map with status-coded markers, legend, district filter & popups
4. `CheckPostManagement.jsx` — CRUD, status toggling, officer assignment/removal, filters & pagination
5. `VehicleInspection.jsx` — Create/edit inspections, search by vehicle plate/reference, auto-generated `INSP-*` references
6. `DriverPassenger.jsx` — Tabbed driver & passenger entry linked to inspections
7. `DocumentVerification.jsx` — Document upload, officer review statuses, disclaimer banner, authorized file download
8. `CashGoodsInspection.jsx` — Separate tabs for Cash (server-computed discrepancy) & Goods inspections
9. `EvidenceCapture.jsx` — Browser camera capture (`getUserMedia`) + file upload + geolocation API with `CLIENT_SUBMITTED_UNVERIFIED` notice
10. `ViolationReporting.jsx` — Tabbed Violation & Incident reporting and tracking tables
11. `EvidenceManagement.jsx` — JWT-authenticated blob preview gallery, download, and `SENIOR_ADMIN` retention deletion
12. `RealTimeMonitoring.jsx` — Periodic HTTP polling with Pause/Resume, refresh timestamp, and demo data indicator
13. `SeniorOfficerDashboard.jsx` — Centralized executive dashboard (`DISTRICT_OFFICER` / `SENIOR_ADMIN`)
14. `ReportsAnalytics.jsx` — All 8 backend report categories with filters, charts & CSV export
15. `VehicleHistory.jsx` — Searchable history with navbar global search support & inspection detail modal
16. `AuditTrail.jsx` — Strictly read-only, filterable, paginated audit trail (`SENIOR_ADMIN`)
17. `Notifications.jsx` — In-app notification centre with filters, unread badge sync, and mark read / mark all read

---

## 4. Security & Data Handling

- Private evidence and document files are fetched through `Axios` with Bearer JWT headers and rendered via temporary object URLs (`AuthorizedImage`). No unrestricted public file URLs are exposed.
- Frontend role checks only control navigation/UI affordances; all authorization is enforced by the backend API.
- Expired or revoked tokens trigger automatic session cleanup and redirect to `/login`.
- Build for production: `npm run build` (outputs to `dist/`).
