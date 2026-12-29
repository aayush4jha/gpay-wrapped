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

The in-app menu moves around between builds. Pick whichever works for you —
Takeout is the one that always does.

### A. Google Takeout (most reliable — slim mode)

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

### B. From the Google Pay app

The option moves around. Try these in order:

- Profile picture → **Payment methods** → tap your bank → **Get bank statement**.
- Profile picture → **Transactions** / **Activity** → **Download statement**.
- Tap the **search icon** on the home screen and type `statement`.
- Open **Help → Chat with us** and ask for a statement for your date range.

Pick **Excel/CSV** (not PDF). It arrives in Gmail. If you only get PDF, open it in
Google Sheets (*File → Import*), then *File → Download → CSV*.

### C. From Gmail (fallback)

GPay emails you a receipt for every payment. Search Gmail for
`from:googlepay-noreply@google.com after:2026/01/01`, paste the matches into a
Google Sheet, download as CSV.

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
