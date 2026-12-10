# Blog Admin Implementation Plan

**Goal** — Provide a browser workspace for writing, attaching images, saving private drafts and publishing blog posts.

**Architecture** — Astro renders only the admin routes on demand. A GitHub App signs in the owner's account and issues separate repository-scoped installation tokens for drafts and publishing. The editor stores Markdown and files in a private repository. Publishing opens a PR containing the selected source post, its generated copy and its referenced images. The admin can merge the PR after the existing CI job succeeds on its current revision.

1. Add Astro's Vercel adapter and keep static pages and Pagefind in the deployed static directory. Test both output modes.
2. Add GitHub OAuth with PKCE, an expiring signed session, an owner ID check and same-origin write checks. Cover missing and invalid authorization.
3. Save versioned drafts and attachments in the private repository. Validate metadata and image references before building the PR. Cover stale revisions and missing images.
4. Build the studio UI for drafts, published posts, the Markdown-backed visual editor and the status of a publication PR. Check the editor and access control in a browser.
5. Document how to install the app, configure Vercel and verify the first deployment.
