> **Superseded.** The Make webhook was removed from the booking dialog (commit 08fbc50). The booking dialog and the booking Edge Functions were removed in the static-site simplification; bookings now open WhatsApp. Bookings, offers and newsletter signups now run on Supabase Edge Functions. This document is kept only as history and does not describe current behaviour.

# Make scenario: website booking webhook

The booking dialog sends one JSON POST to the Make webhook (`WEBHOOK_URL` in `js/reserve.js`)
after the server has created the pending reservation. Make is not connected to this workspace,
so the scenario must be updated in the Make editor.

## Payload (after Phase 2)

| Key | Example | Notes |
|---|---|---|
| reference | FCH2612-9B8C8 | Real reservation reference from the database. |
| firstName / lastName / fullName | Jane / Doe / Jane Doe | |
| email / phone | jane@example.com / 0712345678 | Phone as typed. |
| stayType | hotel or airbnb | |
| propertyLocation | Siaya Town | Airbnb only, otherwise empty. |
| roomType | Standard Room, Studio Apartment, ... | Display name. |
| checkIn / checkOut | 2027-03-10 / 2027-03-12 | |
| adults / children | 2 / 0 | |
| specialRequests | None | |
| totalKes | 2000 | **New.** Server-calculated stay total. |
| holdExpiresAt | 2026-12-08T12:00:00Z | **New.** Hold ends 24 hours after the request. |
| status | pending | **New.** Always `pending` from the website. |
| submittedAt | ISO timestamp | |
| source | website-booking-form | |

## Changes to make in Make

1. Map the new keys `totalKes`, `holdExpiresAt`, and `status` into the data store "Friends Countryside. Bookings".
2. Keep `reference` as the unique key so a retry cannot create a duplicate row.
3. Do not treat a webhook as the source of truth. The database (`reservations`) is authoritative. The webhook is a copy for the team.
4. Only the server-created requests reach Make now. Rate-limited, duplicate, or unavailable requests never fire it.

## Delivery

The browser does not retry. If Make is down, the booking still exists in the database and staff can see it there.
