# Digital business card (Vercel-ready)

Plain HTML. No build step, no framework. Total size is about 40 KB.

| File | What it is |
|---|---|
| `index.html` | His personal page: the page people land on after scanning |
| `qr.html` | Full-screen QR to show people (open `/qr` on his phone) |
| `qr.js` | Built-in QR generator, so no outside library is needed |
| `contact.vcf` | The "Save my contact" file (includes his photo) |
| `photo.jpg`, `face.jpg`, `logo-*.png` | Photo and Lucy logo, already compressed |
| `vercel.json` | Clean URLs (`/qr`) and the right file type for the contact file |

## Deploy (about 2 minutes)
1. Go to vercel.com → **Add New → Project**.
2. Upload this folder, or push it to GitHub and import the repo.
   Framework preset: **Other**. No build command.
3. Open `https://YOUR-SITE.vercel.app/qr`. The QR points to your site automatically.

Best practice: connect a custom domain (e.g. `name.lucyhub.ai`) before printing anything,
then set `SITE_URL` at the bottom of `qr.html` and `index.html` to that address so the QR never changes.

## Edit
Search for `EDIT ME` in `index.html` and `qr.html`, and update `contact.vcf`.
Brand colours are at the top of the `<style>` block in each page (`--brand`).
