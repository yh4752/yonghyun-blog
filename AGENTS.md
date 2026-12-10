# Blog draft handoff

When the user asks Codex to write a new blog post or draft in this repository, prepare the Markdown with the usual blog frontmatter and save it with the repository's admin draft command.

    npm run admin:draft -- <post.md>

Use local relative paths for images. Pass `--assets-root` when the images belong to a folder outside the Markdown file's directory. Return the `/admin/?draft=…` link printed by the command. A critique, outline, or request to keep a file local does not require a remote draft.

Saving a draft uses the private GitHub repository and leaves publication to the user's separate action in Blog Admin. See [Blog Admin](docs/blog-admin.md).
