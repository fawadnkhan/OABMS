# Project memory

## Product intent & audience

- Multi-tenant appointment-booking SaaS platform: customers discover and book services; businesses manage services, staff, availability, payments; admins oversee the platform.
- Three user roles: customer, business admin, service provider, plus platform admin.
- Audience includes Urdu-speaking market (Pakistan); multilingual with English + Urdu initially, RTL support for Urdu.

## Brand personality & voice

- Premium, modern SaaS feel: clean, minimal, professional, trustworthy.
- Professional typography, clear navigation, accessible forms.

## Visual design & UX direction

- Modern color palette, rounded cards, subtle shadows, smooth transitions, responsive layouts.
- Reusable UI components and consistent styling across web and mobile.
- Intuitive booking flow (customer flow: search → business → service → calendar → confirmation), calendar-centric interfaces.
- SEO-friendly public business pages; localized dates, times, currency; RTL layout for Urdu.

## Decisions, constraints & rationale

- Environment supports web apps and Expo-based cross-platform mobile (single codebase, Android/iOS), not ASP.NET Core or Flutter; Supabase (PostgreSQL) replaces a custom API backend.
- Auth: email/password + Google social login; other providers (Apple/Facebook) possible later with developer account setup.
- Payments: Stripe (checkout, deposits, refunds); cash-at-location as an option. JazzCash/Easypaisa/PayPal unsupported here.
- Notifications: email confirmations/reminders built-in; push deferred to mobile phase.
- Mobile apps share the same Supabase backend/database as web; deep links, biometric login, location-based search planned for mobile phase.
- Multi-tenant data isolation, role-based access, and double-booking prevention enforced at database level.
- Incremental delivery: Phase 1 = schema, auth/roles, business registration, booking flow, dashboards; then payments, reminders, reporting, then mobile.

## Open questions & assumptions

- Exact business verticals/categories to support first (affects service taxonomy and search filters).
- Assumed default currency PKR with localized formatting; confirm with user.
- Whether Arabic/other languages needed beyond English/Urdu later.
- Push notification provider choice for Expo phase not yet decided.
- Subscription plans for businesses (per spec) not yet scoped for MVP.