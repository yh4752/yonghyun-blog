# Blog draft handoff

When the user asks Codex to write a new blog post or draft in this repository, author the Korean original and complete English and Japanese versions together. Give the Korean file the usual blog frontmatter. Give each translation its own title, summary, and body, preserving Markdown heading levels, links, image paths, and code examples. Save all three versions in one private draft.

    npm run admin:draft -- <ko.md> --en <en.md> --ja <ja.md>

Use local relative paths for images. Pass `--assets-root` when the images belong to a folder outside the Markdown file's directory. Return the `/admin/?draft=…` link printed by the command. A critique, outline, or request to keep a file local does not require a remote draft.

For an existing saved draft, use the latest Korean title, summary, and Markdown body, including its stored image paths. Attach matching translations with the same command and `--draft-id <id>`.

Saving a draft uses the private GitHub repository and leaves publication to the user's separate action in Blog Admin. See [Blog Admin](docs/blog-admin.md).
