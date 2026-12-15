# Relay

A short interactive review of copied department reports.

**Start here:** open the site and click **Watch demo** (about 30 seconds). You can pause, step with Next, or take over at any time.

## What you will see

Company totals still match, but Sales and Marketing have each other’s budget links. A $10,000 event looks fine on the report until the owners are corrected — then Sales moves from $12,000 under to $18,000 over, with expenses unchanged. The demo applies both corrections on a disposable sample so your saved review stays untouched.

After the walkthrough, try the sheet yourself, or switch to December where both budgets are $125,000 and only the IDs give the swap away.

## Run locally

```sh
python3 -m http.server 8080 --directory site
```

- Manual review: http://localhost:8080/
- Start the guide immediately: http://localhost:8080/demo or http://localhost:8080/?demo=1

## Deploy

Vercel serves `site/` via `vercel.json`. Import this repo and deploy with the default root.
