# yonghyun-blog
Personal tech blog and portfolio

## Development

```bash
npm run dev
npm run validate:posts -- --source --project yonghyun-blog
npm run sync:posts
npm run validate:posts
npm run translate:posts -- --check
npm run build
```

Set `PUBLIC_SITE_URL` for canonical URLs when you know the deployed domain:

```bash
PUBLIC_SITE_URL=<actual production URL> npm run build
```

## Browser admin

Open `/admin/` after setting up the GitHub App and Vercel environment. See [Blog Admin setup](docs/blog-admin.md).

The public site serves Korean at `/`, English at `/en/`, and Japanese at `/ja/`. Codex writes all three versions and saves them in one private draft with `npm run admin:draft -- <ko.md> --en <en.md> --ja <ja.md>`. Blog Admin publishes the three versions in one PR. The build checks that the stored translations match the Korean source.

## Planning

- [Portfolio Blog Strategy](docs/portfolio-blog-strategy.md)
- [Design Guidelines](docs/design-guidelines.md)
- [Content Publishing Workflow](docs/content-publishing-workflow.md)
- [Implementation Blueprint](docs/implementation-blueprint.md)
