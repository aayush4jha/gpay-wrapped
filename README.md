# Google Pay Wrapped

A Spotify-Wrapped-style year in review for your Google Pay / UPI transactions.
Drop your statement CSV, get a story-mode recap of the year — total spent, top
recipient, biggest payment, peak month, peak hour, day-of-week heatmap, longest
streak, and more.

Everything runs in the browser. No uploads, no server, no account.

## What you'll see

- **Transactions** — how many taps you did this year
- **Total sent / received** — in ₹
- **Biggest single payment** — amount, party, date
- **Most paid to** — top recipient (and your top 5)
- **Most expensive month** — by total ₹ out
- **Peak month** — by number of payments
- **Peak hour / time of day** — morning · afternoon · evening · night
- **Day of the week** — spending breakdown
- **Longest streak** — most consecutive days with a payment

## Run locally

Any static server will do. From the repo root:

```bash
python3 -m http.server 8000
# then open http://localhost:8000
```

Or just `open index.html` — the sample-data button needs a server (fetch), but
dropping your own CSV works from a plain `file://` open too.

## How to export your Google Pay data

For the **complete year** — every UPI tap, every QR scan — you need a **bank
statement**. Google Takeout only has the slice on Google's own servers
(Play/YouTube buys, P2P Request flow); the UPI payments in the GPay app are
live-fetched from your bank, so only the bank has the full history.

### A. Bank statement (every UPI transaction — the complete source)

Any of these routes:

- **From the Google Pay app** — profile picture → *Bank account* / *Payment
  methods* → tap your bank → **Get bank statement**. The app forwards the
  request to your bank, which emails back an XLS/CSV. Pick the full-year range.
- **From your bank directly** — HDFC, ICICI, SBI, Axis, Kotak, YES, PNB and
  others all offer "Download e-statement" in CSV/XLS from netbanking or the
  bank's app. Request a `Jan 1 → today` range.
- Drop the CSV above. Indian bank formats (separate Debit/Credit columns, UPI
  narration strings like `UPI/P2M/412…/ZEPTO MARKETPLACE…`) are auto-detected
  and the merchant name is pulled out of the narration.

### B. Google Takeout (supplemental — slim mode)

Google Pay ships 8 data slices in Takeout and ticks them all by default. One is
HTML, another is receipt images — that's where the GBs come from. Pick only the
two small CSVs:

1. Visit [takeout.google.com](https://takeout.google.com/settings/takeout/custom/google_pay) (sign in with the Google account linked to GPay).
2. **Deselect all**, then tick **Google Pay**.
3. Click **"All Google Pay data included"** on the Google Pay row. In the dialog
   **uncheck everything**, then tick:
   - **My Activity** *(HTML, main one)* — every merchant payment (QR scans at
     shops, Zomato, Zepto, Uber). We parse the HTML in the browser.
   - **Money sends and requests** *(CSV, a few KB)* — person-to-person sends and
     requests. Often empty if you only scan merchants.
   - **Google transactions** *(CSV, a few KB)* — optional. Play / YouTube /
     GPay-balance purchases.

   Skip the rest (*Group expenses, Rewards earned, Social Campaign, Chat
   messages, Spots activity*) — attachments and extras you don't need.

4. **Next step → Create export** (`.zip`, `2 GB`). Zip will be under 1 MB.
5. Email arrives in a few minutes. Download the `takeout-*.zip` and **drop the
   whole zip** into the app — it's unpacked in your browser and the right files
   are found automatically. No manual unzip needed.

### C. From Gmail (last resort)

If you can't get a bank statement and Takeout isn't enough, build a CSV from
your UPI alert emails. In Gmail search:

```
from:googlepay-noreply@google.com after:2026/01/01
subject:("UPI" OR "transaction alert") after:2026/01/01
from:(alerts@hdfcbank OR alerts@axisbank OR noreply@sbi) after:2026/01/01
```

Paste matches into a Google Sheet, download as CSV. ~95% coverage — some banks
skip emails for sub-₹500 amounts.

### CSV we accept

```
date,type,party,amount,note
2026-02-14,sent,Rohan Mehta,250,Dinner
2026-03-04,received,Mom,5000,Birthday
```

- `date` — any common format
- `type` — `sent` / `received` (also accepts `debit` / `credit`)
- `party` — person or merchant
- `amount` — in ₹, no commas

## Privacy

This is a static site. Your CSV is parsed by JavaScript in the browser — nothing
is uploaded. Close the tab and your data is gone.

## Stack

- Plain HTML, CSS, JavaScript. No build step, no framework.
- Fonts: Google Sans + Roboto.
- UPI colour palette modelled on Google Pay India.

## Disclaimer

Not affiliated with Google. "Google Pay" and the G Pay logo are trademarks of
Google LLC. This is a personal, non-commercial recap tool.
