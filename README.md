# My Library

A simple, warm, and responsive personal library web app (PWA) for organizing collections of **Books**, **CD/DVD**, **Games**, **Comics**, and more.

## Features

- **Collections**: Create, edit, and delete collections with categories, descriptions, and shelf colors.
- **Rich Item Catalog**: Track Title, Author/Creator, Language, Genre, Description/Summary, Resource Links, Pages/Count, Year, Publisher, MRP, Thumbnail Picture, and ISBN.
- **Smart Add Flow**:
  - Scan ISBN barcodes using your phone/laptop camera or upload a barcode photo.
  - Search by **ISBN** or **Title** across Open Library, Google Books, Internet Archive (`archive.org`), Project Gutenberg (Gutendex), and Wikipedia.
  - **Language-aware lookup**: Select a language (including Kannada `ಕನ್ನಡ`, Hindi, Tamil, Telugu, Malayalam, Marathi, Sanskrit, Bengali, Gujarati, and more) to pull matching language titles and summaries when available. Missing fields stay blank and everything is editable.
- **Free Online Resource Links**: Automatically discovers freely available copies on `archive.org`, Project Gutenberg, Google Books, and Wikipedia.
- **Local Storage, Backup & Restore**: Stores everything in device `localStorage` with a storage meter and JSON backup export/restore (**Merge** or **Replace**).
- **Light & Dark Mode**: Warm parchment light theme with a walnut dark mode toggle.

## Deploy on Vercel

This is a zero-build-step static site. Import this repository into Vercel with default settings (`Framework Preset: Other`, no build command, Output Directory: `.`).

`vercel.json` is pre-configured with:
- `Permissions-Policy: camera=(self)` for mobile HTTPS barcode scanning.
- Fresh caching headers for `sw.js` and `manifest.json`.

## Run Locally

```bash
python3 -m http.server 8080
```

Then open `http://localhost:8080`.
