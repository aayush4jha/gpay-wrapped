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

Takeout defaults to including every receipt, screenshot and attachment, which
blows the zip up to 1 GB+. Slim it down first:

1. Visit [takeout.google.com](https://takeout.google.com/settings/takeout/custom/google_pay) (sign in with the Google account linked to GPay).
2. **Deselect all**, then tick **Google Pay**.
3. **Click "All Google Pay data included"** on the Google Pay row, and in the dialog:
   - **Deselect** *Documents and receipts*, *Images and attachments*, and any *attachments* option.
   - **Keep only** *My Activity*.
   - Click **OK**.
4. (Optional, smaller still) Click **Multiple formats** → set *My Activity* to **JSON**.
5. **Next step → Create export** (format `.zip`, file size `2 GB` is fine — the slim zip will be well under 10 MB).
6. Email arrives in a few minutes. Download, unzip, drop `Google Pay / My Activity / My Activity.csv` (or `.json`) into the app.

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
