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

Three options, pick whichever is easier:

### A. From the Google Pay app

1. Open **Google Pay** on your phone.
2. Tap your **profile picture** (top-right).
3. **Settings → Bank account & UPI settings → Get bank statement**, or **Transactions → Download statement**.
4. Pick a date range (e.g. Jan 1 → today). Choose **Excel/CSV** format.
5. It arrives in your Gmail. Save and drop into the app.

### B. From Google Takeout

1. Visit [takeout.google.com](https://takeout.google.com).
2. **Deselect all**, then pick **Google Pay**.
3. **Next step → Create export** (format: `.zip`).
4. Email arrives in a few minutes. Download and unzip.
5. The CSV sits at `Google Pay / My Activity / My Activity.csv`.

### C. CSV we accept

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
