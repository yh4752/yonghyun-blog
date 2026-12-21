---
title: Preventing publication mistakes with frontmatter validation
date: 2026-05-31
type: deep-dive
project: yonghyun-blog
tags:
  - Astro
  - Documentation
  - Testing
summary: See the frontmatter of the Markdown text as a data contract, divide the
  Astro schema and separate validation script to resolve the process that
  prevented the accident before the release.
featured: false
draft: false
canonicalProjectPath: docs/blog/2026-05-31-frontmatter-validation.md
relatedPosts:
  - yonghyun-blog/2026-05-31-발행본을-직접-고치지-않는-블로그-만들기
translationLocale: en
translationSource: a788f99d86cd2c30615cd0c406019735fda67bb0b734594572f72e29b4762268
translationAnchors:
  - 문제
  - 제약
  - 선택지
  - 결정
  - 구현-구조
  - 트레이드오프
  - 검증
  - 결과
  - 내가-이해한-것
  - codex에게-맡긴-것과-내가-검토한-것
  - 코드에서-다시-볼-지점
  - 면접에서-설명할-수-있어야-할-질문
  - 다음에는-직접-해볼-것
---

> A line summary: Share the error to stop the release and the warning, the frontmatter error was caught before it broke the site.

## Problems

In the Markdown blog, the metadata of the text enters the frontmatter. title, date, tag, summary, or publication are the same values. At first this value can be seen as a simple setup of text.

But in this blog, frontmatter directly affects the structure of the site. `project` The value is to determine which project the text belongs, `tags` It is used for filtering and classification. `summary` It is exposed to the list and SEO, `draft` Decide about publicity.

When the text is one or two, a person can find the mistake with his eyes. But when he begins to gather the text of several projects into one blog, the situation changes. Tags, empty summary, unacceptable type of text, slug duplication within the same project, such errors can silently blend and mix. These values break the site at the time of building, or worse, create a strange page without being broken.

So frontmatter should not be seen as a “small note” but a blog’s data contract for reading and classification of articles.

## Medicines

When this problem was solved, there were three restrictions.

First, it is difficult to express all policies with Astro content collection schema alone. `date` It is a date, `tags` is arranged, `draft` It is suitable for verifying the data forms that are boolean. but "the summary is between 80 and 160 characters", "deep-dive text `## 검증` There must be a section" to give the same editing policy a different role.

The original is not in one place, this blog. `yonghyun-blog` Not only of its own writing, but also of other projects like Sigak. `docs/blog` There is a number of frontmatter errors that enter.

Third, the verification should not be too tight and not too slow. If you make all the problems an error, the writing becomes uncomfortable and you want to turn off the verification. On the contrary, if you make all the problems an warning, you will also pass through a problem that actually has to stop the release.

> Category: Frontmatter
>
> Frontmatter is on the top of the markdown file. `---` This is a metaphor, in this blog. `title`, `date`, `type`, `project`, `tags`, `summary`, `draft` The same value is placed on the frontmatter. the text is the text that a person reads, and the frontmatter is the data that a site reads to classify and render texts.

## Choice

Compared three ways.

| Method | time of verification. | Benefits | The limits |
| --- | --- | --- | --- |
| The Astro Content Scheme. | by Buddy. | Combined with Astro. | Lack of verification policy. |
| Verification after release. | The man | There are no stars. | Easy to miss and difficult to repeat. |
| The validation script. | Released before | Type verification and editing policies can be separated. | Manage the script on your own. |

The decision was the third way. Astro schema preserved the data form, separated `validate:posts` The script kept the release policy. If you separate the two, it becomes clear which problem is type issue and which problem is operating policy issue.

> Schema and validation script
>
> Schema defines the form of data, for example. `tags` It must be a text line, `draft` The validation script verifies the rules set by the project, for example, if the tag is on a closed list or if there is a verification section in deep-dive text.

## Decision

The test is divided into error and warning.

The script fails with exit code 1 if there is an error.

- Not required frontmatter ( `title`, `date`, `type`, `project`, `tags`, `summary`, `draft`)
- not allowed. `type`
- `project` Go to `posts.config.yml` and `src/data/projects.json` Not registered on both sides.
- not allowed. `tag` The closed list `src/data/tags.json` to manage)
- Slug Repeat within the same project

The script passes to exit code 0 if there is only a warning.

- The length of the sum is 80-160 points.
- The deep-dive `## 검증` No section.
- by dev-log `## 다음 단계` No section.

The distinction criterion was "will break the site structure or data integrity." project, tag, slug duplication is wrong and the list and link are contrary. while summary length or recommended section failure is close to the text quality problem. so the electronic error, the latter puts as warning.

## The rescue

and the `scripts/validate-posts.mjs` This script reads the review target text, after sharing the frontmatter with the original text, verifies the required fields and policy rules in turn.

The criteria required for verification come from several files.

| file | Role |
| --- | --- |
| `src/content.config.ts` | Astro Content Collection Schema |
| `posts.config.yml` | Projects for the original route and location of publication. |
| `src/data/projects.json` | Project metadata to be displayed on the site |
| `src/data/tags.json` | Closed list of permitted tags |
| `scripts/validate-posts.mjs` | error and warning policy verification |
| `scripts/validate-posts.test.mjs` | Testing whether the source mode checks the original text. |

Project verification crosses two locations. `project` The source of writing. `posts.config.yml` Metadata of the site. `src/data/projects.json` It should be on both sides. only on one side, the text is sync and there is no project page, or, on the contrary, there are metadata and there is a contradiction that does not enter the text.

The design verification was processed in source mode.

```bash
npm run validate:posts -- --source --project yonghyun-blog
```

Basic `validate:posts` and `src/content/blog` Examination of the motivated document, while `--source` and `posts.config.yml` Because I read the original route. `draft: true` The design can also be checked. thanks to this the design is not public, but frontmatter and editing rules can be checked in advance.

> Source mode and published mode.
>
> Source mode is the original of each project. `docs/blog` You can check the quality of the draft text before publication. published mode is within blog storage `src/content/blog` In CI, it is safe to run only published mode because you can't read the other project routes of the local computer.

## The Trade.

What you get is the security network right before release.The most common frontmatter errors are made before turning the building. `project`, `tag`, `slug` The same core value is verified on the same standard.

If you need a new tag to manage the tag as a closed list `src/data/tags.json` I need to fix it first. a bit disturbing, but this tag increases unparalleledly and the same concept `Backend`/`backend`/`BE` It is an intention to prevent it from dividing.

Also, warning does not prevent publication. so if there is no habit of seeing warning and actually correcting, the text quality problem can remain. This part can be enhanced by a checklist or PR comment later published.

## Verification

I have re-covered this article and verified it according to the current code.

| Area | executed orders. | Results |
| --- | --- | --- |
| Current Project Original Testing | `npm run validate:posts -- --source --project yonghyun-blog` | and pass. |
| Examination of | `npm run validate:posts` | and pass. |
| Automatic testing. | `npm test` | and pass. |
| The Astro Building. | `npm run build` | and pass. |

The previous article had written that there was no automatic test for validation itself yet, but now `scripts/validate-posts.test.mjs` The source mode verification. re-writing this fact has been fixed according to the current state.

## Results

The flow of this rescue became clearer.

```txt
원본 docs/blog 작성
  -> source mode로 초안까지 검증
  -> sync로 draft: false 글만 발행본에 복사
  -> published mode로 공개 대상 검증
  -> build와 CI를 통과한 글만 배포
```

The key is not to leave the frontmatter as free text, but to manage the blog as a contract for writing, which allows the project to keep the text classification and publication standards in the same way.

## What I Understood

Frontmatter is not a simple text setting, but the input data of the site. Unlike the text that a person reads, frontmatter is read by the blog system. So if the value is wrong, it is not the meaning of the text, but the site structure can tremble.

Another thing I have understood is why schema and validation scripts share the roles. Initially, you can see "Why do you need a separate script?", but schema verifies the data form and validation scripts verifies the publication policy of this blog. The two are not duplicated but different layers.

Finally, the criteria for sharing error and warning is also important.The more rigorous verification is the better it is not, but what problem you need to really take as a blocking criterion.

## What I have done to Codex and what I have reviewed.

The part that I have given Codex in the process of building this blog is the following.

- `scripts/validate-posts.mjs` and the
- `src/data/tags.json` Apply the closed tag list.
- `posts.config.yml` and `projects.json` Projects of verification.
- `--source`, `--project` Option of Original Text Verification Flow
- `scripts/validate-posts.test.mjs` The source mode test.

What I reviewed was more critical than the implementation line.

- What frontmatter errors break the site structure?
- What is an error and what is a warning?
- Astro schema and separate validation script.
- Do you think it’s not right to run the source mode?
- If a new project is added, this verification rests.

The purpose of re-writing this article is not to accept the implementation created by Codex, but to make it possible to explain the design criteria in my language.

## Viewing the code again.

When we re-study this structure later, we will see the order below.

| ordered | file | Questions to check. |
| --- | --- | --- |
| 1 | `src/content.config.ts` | What fields are the Astro Schema required? |
| 2 | `src/data/tags.json` | Where is the permitted tag list managed? |
| 3 | `posts.config.yml` | Which source mode is reading the original project? |
| 4 | `scripts/validate-posts.mjs` | What is error and warning? |
| 5 | `scripts/validate-posts.test.mjs` | How is the source mode protected by testing? |

The core `validate-posts.mjs` This script read several settings files and applies the policy. therefore config, data, and script should look together to see the entire structure.

## Questions to be explained in the interview.

To make this article my own, I must be able to answer the questions below in my language.

- What is the frontmatter, and why is it not a simple note but a data contract?
- Why was the Astro Content Collection Scheme not enough?
- What is error and warning?
- `posts.config.yml` and `projects.json` Why do you check both?
- What is the difference between source mode and published mode?
- from CI `validate:posts -- --source` Why not execute it?
- What are the advantages and disadvantages of managing the tag with a closed list?

## Next time try it yourself.

- Add unaccepted tags. `validate:posts` Check out how they fail.
- `project` The `posts.config.yml` Examine what error I have when I add it.
- `draft: true` Make sure that the text disappears from sync.
- Just check if the warning is not blocked.
- Assume that you are adding one new project and describe the required settings file in order.
