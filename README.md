# Flauntables — Website Repository

A responsive storefront for Flauntables, the Bangalore-based stationery and thoughtful-gifting brand. Built as a static GitHub Pages website with optional Supabase-powered catalogue and admin management.

## What's included

- White, minimal storefront with the supplied Flauntables logo used as provided.
- Welcome introduction, custom gifting section, contact area and responsive mobile navigation.
- All **59 product photographs** from `Stationery Catalogue -1-001.zip`, copied into `assets/catalogue/`.
- Search and category filters for the catalogue.
- Click any product to open a large detail overlay with image, category, editable price, 2–3 line description and availability status.
- Discreet Admin access in the footer. Customers do **not** need an account or login to browse.
- Admin login, add/edit products, price/description editing, Available / Sold out / Check availability status, product photo upload and ability to grant access to another admin.
- Supabase SQL setup with Row Level Security (RLS) policies.
- Bundled JSON catalogue so the site can still display its initial catalogue before Supabase is configured.

## 1. Preview locally

You can open `index.html` directly for a quick visual preview, but a local web server is recommended because the catalogue JSON is loaded with `fetch`.

For example, from this folder run:

```bash
python -m http.server 8000
```

Then visit `http://localhost:8000`.

## 2. Publish on GitHub Pages

1. Create a new GitHub repository, for example `flauntables`.
2. Upload the **contents** of this folder to the repository root (not the outer ZIP folder).
3. Open **Settings → Pages**.
4. Under Build and deployment, choose **Deploy from a branch**, select `main` and `/ (root)`, then Save.
5. GitHub Pages will publish the static site. Allow the Pages deployment to complete.

No build command or package installation is required.

## 3. Connect Supabase

1. Open your Supabase project.
2. Go to **SQL Editor** and run `supabase/setup.sql`.
3. Open `config.js` and set:
   - `SUPABASE_URL` to the Project URL.
   - `SUPABASE_ANON_KEY` to the project's anon/publishable key.
   - `INSTAGRAM_URL` to the real Instagram profile URL.
   - `WHATSAPP_NUMBER` to the business number with country code and digits only, e.g. `919876543210`.
4. Commit and push the edited `config.js`.

**Important:** Use only the Supabase anon/publishable key in `config.js`. Never place the `service_role` key in browser code, GitHub, or this repository. The Flauntables database tables are namespaced (`flauntables_products` and `flauntables_admin_users`) to avoid colliding with other tables in your Supabase project. The database and storage are protected by the RLS policies in `supabase/setup.sql`.

## 4. Set up the owner Admin account

1. In Supabase Dashboard, open **Authentication → Users** and create the owner's account with the intended admin email and password.
2. Copy that user's UUID.
3. In Supabase SQL Editor, run the bootstrap statement at the bottom of `supabase/setup.sql`, replacing the placeholder with the real UUID:

```sql
insert into public.admin_users (user_id)
values ('PASTE-OWNER-AUTH-USER-UUID-HERE');
```

4. Open the published Flauntables website and click **Admin access** in the footer. Sign in using the account created above.
5. In the Admin workspace, click **Import catalogue photos** once. It seeds the original 59 catalogue entries. The import is configured to leave existing entries unchanged, so it will not overwrite admin edits.

Customers can browse all public products without an account or authentication page. Only the separate Admin access route asks for sign-in.

## 5. Add another Admin

1. Create that person as a user under Supabase **Authentication → Users**.
2. Copy their Auth User UID.
3. Sign in as an existing Flauntables admin, open Admin access, and use **Give another admin access** to grant the UID.

Only an already-authorised admin can grant additional admin access. Do not share the owner's password.

## 6. Product management

In Admin access, each product can be edited with:

- Product name and category
- Price in INR (leave blank until confirmed)
- 2–3 lines of product description
- Availability: **Available**, **Sold out**, or **Check availability**
- Replacement product photo (stored in the public-read `flauntables-product-images` Supabase Storage bucket)

Visitors see these fields in the product detail overlay. Sold-out products remain visible with a clear Sold out label; they are not silently removed from the catalogue.

## Catalogue naming note

The supplied archive contains product photographs but does not include verified individual product names, prices or descriptions. Initial items are therefore labelled `Catalogue find 01`, `Catalogue find 02`, etc., with broad visual categories and neutral draft descriptions. Replace these from Admin when final product details are ready. No prices have been invented.

## Repository structure

```text
.
├── index.html
├── styles.css
├── app.js
├── config.js
├── data/
│   └── products.json
├── assets/
│   ├── brand/
│   │   └── flauntables-logo.webp
│   └── catalogue/        # all 59 supplied catalogue photos
└── supabase/
    └── setup.sql
```

## Notes

- This website does not process payments or orders online. It directs customers to the contact channels configured in `config.js`.
- The visual design uses a white background. Pastel shades are limited to subtle hover/selection highlights and delicate borders.
- Public Supabase product reads are allowed by RLS. Product writes, admin roster access and product photo uploads are restricted to approved admin users.
