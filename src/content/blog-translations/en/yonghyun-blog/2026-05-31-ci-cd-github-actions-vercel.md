---
title: Learning CI/CD and catching failures before deployment
date: 2026-05-31
type: deep-dive
project: yonghyun-blog
tags:
  - Infra
  - Testing
  - Architecture
summary: It shares the role of GitHub Actions and Vercel, arranging the process
  you first understood CI/CD in a way that leaves design judgment and learning
  feedback together.
featured: false
draft: false
canonicalProjectPath: docs/blog/2026-05-31-ci-cd-github-actions-vercel.md
relatedPosts:
  - yonghyun-blog/2026-05-31-frontmatter-validation
  - yonghyun-blog/2026-05-31-발행본을-직접-고치지-않는-블로그-만들기
translationLocale: en
translationSource: c43be747051739ce7511ec00f3241bc216a7bea5218dc19052815ac91ae80a39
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

> A line summary: the distribution is left to Vercel, and the point that can be broken before the distribution has played the role of CI and CD to prevent it first in GitHub Actions.

## Problems

Link to Vercel. `main` If you push and merge to GitHub, the production site will be updated and upgraded.

But the automatic distribution alone did not complete a secure issue flow. `main` If problems like frontmatter errors, unauthorized tags, test failures, Astro build failures do not go out of the PR stage, the moment to find the problem is delayed.

This blog is like a text code. `project`, `tags`, `summary`, `draft` Even if the value is wrong, the site structure may be defective, so it should be seen as a separate problem that "distribution is automatic" and "you can judge that it is safe before merge."

## Medicines

Three of the important limits in this work were.

First, what is needed now was not a huge distribution automation. Vercel had already been well responsible for production distribution. If you re-controlled to distribution from GitHub Actions, you had to manage to the token, preview, and production quarter, so it was excessive to the current stage.

Second, CI shouldn’t rely on the file structure of the local computer. this blog’s original article is a number of projects `docs/blog` It is spread. for example, the original sigak text path `${HOME}/my-projects/sigak/docs/blog` GitHub Actions runner does not have this path.

GitHub Actions can verify the text, test, and build, but the balance of home screen, mobile width, hover feeling, and the quality of the body in the production URL should still be seen by a person.

> Concept cleaning: CI and CD
>
> CI is the abbreviation of Continuous Integration, a stream that automatically executes verification such as testing and building before changes enter the main. `validate:posts`, `test`, `build` It is to help.
>
> CD is the short term of Continuous Delivery or Continuous Deployment, a stream that displays verified changes to the real environment. In this blog, Vercel detects main changes and distributes them to the production site as a CD.

## Choice

The choice was three.

| Method | Benefits | The limits |
| --- | --- | --- |
| Believe in Vercel | There is almost no setting. | It is difficult to clearly prevent failure in the PR stage. |
| Add to GitHub Actions | Verification and distribution are separated. | Manage the workflow file. |
| Control to Distribution from GitHub Actions | All flow can be controlled by code. | To control the token, preview, production quarter, so now it’s too much. |

The decision was the second way: GitHub Actions is responsible for CI and Vercel continues to take over CDs.

GitHub Actions is responsible for judging "whether this change can enter the main" and Vercel is responsible for "sending the changes in the main to the site".

> Concept Clean: The Reasons That Was Lack With Vercel
>
> Vercel is strong in showing the distribution results quickly, but what we wanted in this project was not "know if the distribution fails" but "stop the change fails before it comes into the main", so Vercel had GitHub Actions verification on the front of the distribution.

## Decision

and PR. `main` It was performed in push.

```yaml
on:
  pull_request:
  push:
    branches:
      - main
```

The verification order matched the flow that was made in the local before the release.

```bash
npm ci
npm run validate:posts
npm test
npm run build
```

The intentions of each stage are different.

`npm ci` and `package-lock.json` In CI, it is necessary to make sure that the lockfile standard is a replicable installation not the local environment of the developer.

`npm run validate:posts` Check the frontmatter and editing policies of the publication text. Without this step, unaccepted tag or wrong project values may be hidden right before building.

`npm test` It performs the automatic test. In this project, the UI structure, the mobile QA standard, the CI workflow itself is the subject of the test. `scripts/ci-workflow.test.mjs` I let him catch.

`npm run build` Make sure Astro can create a real static site. content collection, type checking, and rout generating problems are revealed here.

## The rescue

The center of `.github/workflows/ci.yml` This file defines when GitHub Actions will run, in which version of the Node, and which commands will be executed in order.

This workflow is running in the Node 22.x environment. `npm ci` It is fixed, and then the publication verification, testing, building are performed in order, i.e. the minimum verification procedure that a person has done in the local is transferred to the automatic process of the PR stage.

I did not put orders below.

```bash
npm run validate:posts -- --source
```

This order is `posts.config.yml` It’s helpful in local but it can fail in GitHub Actions because CI runner doesn’t have any other project directory on my computer.

Instead, CI only checks the already synchronized editions within the repository.

```bash
npm run validate:posts
```

The design and original text verification are in the local writing stage, and CI only verifies the publishing objects that exist within the repository.

> Category: Branch Protection
>
> If CI fails to merge, CI is close to the warning. main branch protection requires the required status check to be the rule "proof failed PR cannot enter the main." This blog later activated to main branch protection and linked CI to the real merge standard.

## The Trade.

The better point is clear. Now when you create PR, GitHub automatically turns the text verification, testing, building. Even if I forget the command directly, there will be a minimum security network left. `main` After pushing, the same CI turns again and remains a record separately from production distribution.

Not to solve all problems. `npm audit` The security warnings come out and now the workflow does not fail.The current project has a moderate-class vulnerability warning, but it has not been taken as a criterion to stop building.

Also, the visual QA in the preview URL is still made by person. The quality of the screen such as home, blog lists, text details, mobile width is not automatically guaranteed by CI. This can be dealt with when you add a Playwright-based smoke test later.

## Verification

The results that I have actually verified after the introduction of CI, and the results that I have re-regulated this article.

| Area | Command or confirm. | Results |
| --- | --- | --- |
| Current Project Original Testing | `npm run validate:posts -- --source --project yonghyun-blog` | and pass. |
| Examination of | `npm run validate:posts` | and pass. |
| Automatic testing. | `npm test` | and pass. |
| The Astro Building. | `npm run build` | and pass. |
| PR check | GitHub Actions `Node 22.x checks` | and pass. |
| The check. | Vercel Preview / Production | Verify Himself. |

The first time I made a merger. `dab3d0e` After about page and branch protection work passed, the change that entered main was fixed as a flow passing through CI and production QA together.

## Results

With this decision, the blog’s publication flow has been arranged in four stages.

```txt
원본 글 작성
  -> sync로 발행본 생성
  -> PR에서 GitHub Actions 검증
  -> main merge 후 Vercel production 배포
```

The important thing is that we didn’t make all of the CI/CD directly at once. Vercel’s well-made distribution kept the same, GitHub Actions focused on merge pre-verification. Now in project size this degree of separation is the easiest to understand and easy to operate.

## What I Understood

CI/CD was not a concept starting with huge distribution automation; in this project it was enough to start as small as "the command must be verified before the merge is executed by the machine instead".

Another thing I have understood is that you don’t have to try CI and CD at a time. If Vercel is already doing the distribution well, GitHub Actions should focus on its advance verification.

Finally, automation does not replace a person’s review. CI is strong in repetitive verification, and the person sees his persuasion as the context of writing, the impression of design, and portfolio. In this blog work I got a sense of separating these two.

## What I have done to Codex and what I have reviewed.

In this work, I have not typed all the files directly.The part I have assigned to Codex is as follows.

- `.github/workflows/ci.yml` Writing
- The workflow. `validate:posts`, `test`, `build` Tests to check whether they include.
- from local `validate:posts`, `npm test`, `npm run build` Execute
- PR generating, merge after re-evaluation in main
- Branch protection setting flow cleaning

What I reviewed was more than the detailed grammatics of implementation.

- What problems should be prevented in the PR stage?
- Does GitHub Actions not rely on local routes like source mode?
- Vercel and GitHub Actions are not responsible.
- If you go through, there’s something that people have to see.
- Branch protection is a true merger standard.

The most important thing is not to hide this fact.The more important point in the portfolio article is not "How many lines I've hit myself", but what risks I've seen and what verification structure I've chosen.

## Viewing the code again.

When you’re going to study CI/CD again, you’ll see the file below.

| file | Reasons to see again. |
| --- | --- |
| `.github/workflows/ci.yml` | Check what verification is running in PR and main push |
| `package.json` | Check what the npm script calls in CI actually runs |
| `scripts/ci-workflow.test.mjs` | Make sure the necessary steps in workflow are protected by testing |
| `scripts/validate-posts.mjs` | Check what frontmatter rules to check before release |
| `scripts/validate-posts.test.mjs` | Check how the source mode verification is protected by testing. |

The key is not to see the CI set file only. `ci.yml` It is a small file in the order of verification, and the meaning of actual verification is spread into the npm script and validation script. To understand CI/CD you need to follow "what workflow calls".

## Questions to be explained in the interview.

To make this article my own, I must be able to answer the questions below in my language.

- Can I explain the difference between CI and CD according to this project standard?
- Why did I add GitHub Actions even with Vercel's automatic distribution?
- from CI `validate:posts -- --source` Why did you not run?
- `npm ci`, `npm run validate:posts`, `npm test`, `npm run build` What failure does each one have?
- How does the meaning of CI weaken without branch protection?
- Where are the boundaries of visual QA and automatic testing?

## Next time try it yourself.

- View the empty GitHub Actions workflow and describe the role of each step.
- intentionally `npm run build` Create a change that fails to see how CI fails.
- In GitHub branch protection, check the required status check with what name is connected.
- `npm audit` Advertise to failure.
- With Playwright smoke test you can automatically verify home, blog, text details, mobile overflow.
