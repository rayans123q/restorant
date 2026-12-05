# Table Rewards

QR loyalty, ordering, card payments and reviews for restaurants.

## Files

| File | What it does |
|---|---|
| `index.html` | Customer site: offer, signup, code with QR and copy, menu with chat, order, card payment, review |
| `staff.html` | Staff site: PIN login, camera scanner for customer codes, today's orders, mark cash paid |
| `netlify/functions/` | Server code. Every database write goes through here, using the service role key |
| `supabase/schema.sql` | Database tables, Row Level Security, menu seed |
| `netlify.toml` | Publishes the site and routes `/api/*` to the functions |

## API routes

| Route | Method | Purpose |
|---|---|---|
| `/api/menu` | GET | Active dishes |
| `/api/signup` | POST | Create customer and 14-day code, or return the active code |
| `/api/order` | POST | Create order. Prices come from the database. Applies the appetizer reward |
| `/api/order?id=` | GET | Order status, used after payment |
| `/api/pay` | POST | Start a Flutterwave card payment |
| `/api/flw-webhook` | POST | Flutterwave confirms payment, order is marked paid, review SMS queued |
| `/api/review` | POST | Save star rating for a paid order |
| `/api/staff` | POST | Staff actions (PIN required): `check`, `orders`, `mark_paid` |

## Setup

1. **Supabase:** create a project. In SQL Editor, run `supabase/schema.sql`.
2. **GitHub:** push this folder to a new repository.
3. **Netlify:** New site from Git, pick the repository. Build command: none. Publish directory: `.`
4. **Netlify environment variables:** add every variable from `.env.example`.
5. **Flutterwave:** in the dashboard, set the webhook URL to `https://your-site.netlify.app/api/flw-webhook` and the secret hash to the same value as `FLW_WEBHOOK_HASH`.
6. Test: open `https://your-site.netlify.app/?table=4` on a phone.

## Test checklist

- Sign up as a new customer. A code appears with a QR.
- Sign up again with the same number. "Welcome back" and the same code.
- Order a dish with the code. The appetizer discount is applied.
- Pay by card using Flutterwave test cards. The status screen changes to "Payment received".
- Order with cash. Staff see the order and tap "Mark cash paid". The code is used and 1 point is added.
- Staff scan a customer QR at `/staff.html`.

## Not built yet

- Sending SMS and WhatsApp (Twilio). Messages are saved in the `messages` table with status `queued`.
- Birthday and day-7 reminder jobs. The reminder time is saved on each code.
- Email: none is collected. Flutterwave requires an email field, so the site sends a placeholder. Confirm this with the client.
