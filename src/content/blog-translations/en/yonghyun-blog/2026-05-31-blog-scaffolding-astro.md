---
title: "May 31 dev log: scaffolding the blog and choosing Astro"
date: 2026-05-31
type: dev-log
project: yonghyun-blog
tags:
  - Astro
  - Architecture
  - Documentation
summary: Capture the first scapping of the portfolio blog and design the reasons
  why you chose Astro and the URLs on the project slug basis, and record the
  process that has been fixed up to the project verification flow.
featured: false
draft: false
canonicalProjectPath: docs/blog/2026-05-31-blog-scaffolding-astro.md
relatedPosts:
  - yonghyun-blog/2026-05-31-발행본을-직접-고치지-않는-블로그-만들기
translationLocale: en
translationSource: 7b94352da65425206e501ac5987dd428a5cde8ca3a76e06dd439bb42ad9bdaba
translationAnchors:
  - 2026-05-31-개발-로그-블로그-스캐폴딩과-astro-선택
  - 요약
  - 오늘-완료한-일
  - 설계-고민--결정
  - 왜-astro인가
  - 왜-url에-프로젝트-slug를-넣었나
  - 트레이드오프
  - 검증
  - 다음-단계
---

# 2026-05-31 Development Log: Blog Scapolding and Astro Choice

## Summary

I set the first bone of the portfolio and technology blog. I chose Astro as a static site generator, and wrote the URL `/blog/[project]/[slug]` The two decisions started with the goal of "publishing a dev-log of several projects on one blog."The one-way sync was dealt with in a separate post, and this post addressed the site scale that goes above.

## Work completed today.

- I scaped the Astro-based blog project. `astro.config.mjs`, `src/` The Component)
- The content collection has been defined. `src/content.config.ts`)
- The text URL is designed as a structure that includes the project slug. `src/pages/blog/[project]/[slug].astro`)
- The project metadata and text source settings are separated. ( `src/data/projects.json`, `posts.config.yml`)

## Design / Decision

### Why the Astro

The options were largely three: direct-made markdown renderers, full-stack React frameworks like Next.js, and content like Astro are primarily static generators.

The essence of this blog is "to publish the markdown text quickly and well read."There are few dynamic features.So Next.js that draws the whole React app was over.But, creating a direct renderer is inefficient because it has to re-print all things like content collection, frontmatter verification, syntax highlighting.

Astro has mixed this medium exactly. the basic is static HTML, it’s easy to write on the site, it can verify the frontmatter as a schema with content collection, and it can mix JavaScript in the component only when necessary (island). “It’s first written, the interaction is later” matched the priority of this blog.

### Why I put a project slug on the URL?

The URL. `/blog/[slug]` not go. `/blog/[project]/[slug]` I was captured.

This blog does not only contain the text of one project but also collects the text of several projects, such as sigak, yonghyun-blog. If you do not put the project slug in the URL, dev-log of the same date in different projects ( `2026-05-31-dev-log` When it occurs, the slug collides.When you put a project on the path, this collision disappears originally, and the list of projects and related links are naturally created.

## The Trade.

Choosing Astro, we gave up the rich customer status management or dynamic routing of the React ecosystem. but now the blog doesn’t need it. If you later need a dynamic function like search or comment, you can get it attached to Astro’s island or separate service.

## Verification

| Area | executed orders. | Results |
| --- | --- | --- |
| The original full verification. | `npm run validate:posts -- --source` | (Validated 11 source posts) |
| Examination of | `npm run validate:posts` | (Validated 9 posts) |
| The Astro Building. | `npm run build` | It is (18 pages) |

This verification was carried out after all three blog designs and eight Sigak original post candidates were uploaded to frontmatter verification.

## The next step.

- `new:post` Review whether the script will supplement the problem of emptying slug in the title.
- In Vercel preview, check the real rendering and mobile text width.
