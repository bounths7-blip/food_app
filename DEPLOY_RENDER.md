# Deploy To Render

This project is ready to deploy as a permanent public app on Render.

## What this gives you

- A public HTTPS URL that customers can scan directly
- The same menu/order/admin flow you already built
- Persistent `state.json` storage on a Render disk so table/order data is not lost on each deploy

## Before you deploy

1. Put this folder in a GitHub repository.
2. Keep these files in the repo root:
   - `Food.html`
   - `server.py`
   - `render.yaml`
   - `requirements.txt`
   - `assets/`
   - `data/`

## Deploy steps

1. Sign in to Render.
2. Create a new Blueprint instance from your GitHub repository.
3. Render will read `render.yaml` automatically.
4. Confirm the service and create it.
5. Wait until the deploy finishes.

## After deploy

1. Open your public URL, for example:
   - `https://your-app.onrender.com/Food.html`
2. Open the `QR Code` tab in admin.
3. The QR for tables `1-10` will now generate from that public domain automatically.
4. Print those QR codes and put them on the tables.

## Important note

This setup uses a persistent disk, so it should be deployed on a paid plan such as `starter`. That is already set in `render.yaml`.
