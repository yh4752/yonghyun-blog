---
title: Removing the GitHub Actions runtime warning from CI logs
date: 2026-06-03
type: debugging
project: yonghyun-blog
tags:
  - Infra
  - Testing
  - Debugging
  - Documentation
summary: It is a record that verifies the Node.js 20 action warnings in GitHub
  Actions by cause and then upload the checkout/setup-node version to v6 and
  then verifies whether the warning has disappeared from the PR and main CI
  logs.
featured: false
draft: false
canonicalProjectPath: docs/blog/2026-06-03-github-actions-runtime-warning.md
relatedPosts:
  - yonghyun-blog/2026-05-31-ci-cd-github-actions-vercel
translationLocale: en
translationSource: 866557e191dc4d3eeb3c296722457403a5afed985917f90dd7c05dcd9fbe599e
translationAnchors:
  - 문제
  - 원인-확인
  - 첫-번째-시도-v5
  - 결정-v6로-올리기
  - 트레이드오프
  - 검증
  - 내가-이해한-것
  - codex에게-맡긴-것과-내가-검토한-것
  - 코드에서-다시-볼-지점
  - 면접에서-설명할-수-있어야-할-질문
  - 다음-단계
---

> A line summary: even if CI passed, the runtime warning remaining in the log was not just left, and after checking what action is running in which Node runtime, the official version of the action was uploaded and verified with the log search whether the warning has disappeared.

## Problems

After upgrading the blog structure refactoring to PR and mergeing to main, GitHub Actions succeeded. Vercel distribution also succeeded.

However, this warning remains in the main CI.

```txt
Node.js 20 actions are deprecated.
The following actions are running on Node.js 20 and may not work as expected:
actions/checkout@v4, actions/setup-node@v4.
```

The test did not fail, but I didn’t want to keep the warning remaining in the CI log. In particular this blog is a project that learns the CI/CD and leaves it as an operating record. Verification automation is “green” but it’s not seen, but it’s green that it’s better to record and remove signals that can be broken in the future.

## Confirm the cause.

First check the current workflow.

```yaml
- name: Checkout
  uses: actions/checkout@v4

- name: Setup Node
  uses: actions/setup-node@v4
  with:
    node-version: ${{ matrix.node }}
    cache: npm
```

The problem was not that the project was using Node 20. CI job was still Node `22.x` It was running in matrix. the core of warning `actions/checkout@v4`, `actions/setup-node@v4` GitHub Action itself used Node 20 for internal runtime.

That is what you need to solve. `node-version: 22.x` It was the official workflow version.

Check the official location. `actions/checkout` and `actions/setup-node` They all had the latest major version, and the latest version was up to Node 24 based action runtime.

- `actions/checkout`: <https://github.com/actions/checkout>
- `actions/setup-node`: <https://github.com/actions/setup-node>

## The first attempt: V5

At first, I took the warning. `@v4` The `@v5` He raised up.

```yaml
- name: Checkout
  uses: actions/checkout@v5

- name: Setup Node
  uses: actions/setup-node@v5
```

PR `#12` In CI, it passed. Vercel preview was also successful. but the job log was downloaded and searched. `Node.js 20 actions are deprecated` The warning disappeared, but another warning was seen.

```txt
(node:2204) [DEP0040] DeprecationWarning: The `punycode` module is deprecated.
```

The important thing at this time was not to judge that "v4 warning is gone, so it ends."The original problem was Node 20 action warning, but the goal was to make CI logs cleaner. `setup-node@v5` If you leave a new deprecation warning even if it is passing, it’s right to check one step further than just put it in the main.

## Decision: Up to v6

Check the official documents and releases again. `actions/setup-node` is now `v6` I was up. `actions/checkout` also `v6` There was. so both actions within the same PR `v6` to be adjusted.

The final workflow changes are two lines.

```yaml
- name: Checkout
  uses: actions/checkout@v6

- name: Setup Node
  uses: actions/setup-node@v6
```

This change does not change the meaning of the CI command. it is still running in the same order.

```bash
npm ci
npm run validate:posts
npm test
npm run build
```

The change is the major version of GitHub official action that is responsible for repository checkout and Node installation before running these commands.

## The Trade.

If you upload the official action major version, you can remove the warnings and match the future GitHub Actions runtime changes. instead, it is major update, so there is a possibility that the internal behavior will be slightly different. So just fixed the workflow file and checked PR CI, Vercel preview, main CI logs.

Another option is Dependabot or Renovate. `actions/*` It was to automatize the version update. but it was still less action dependence, and it was more important time to understand directly why the warnings appeared. so this time manually checked the cause and updated, and automation left as the next improvement candidate.

## Verification

In local, we have verified that the workflow file changes do not break the site building.

| Verification | Results |
| --- | --- |
| `npm test` | 18 Tests. |
| `npm run validate:posts` | 21 Examinations. |
| `git diff --check` | There is no whitespace problem. |
| `npm run build` | Astro check 0 errors, 30 pages build |

In PR, we checked the actual GitHub Actions and Vercel preview.

| confirmed. | Results |
| --- | --- |
| PR `#12` | mergeable, checks pass |
| PR CI run `26875951567` | `Node 22.x checks` and pass. |
| Vercel Preview | Distribution Success |
| PR is searching. | `deprecated`, `Node.js 20`, `punycode` Search Results 0 |

Then the PR was squash merge and reflected in main.

| confirmed. | Results |
| --- | --- |
| main merge commit | `ef6ef6b` |
| main CI run `26876013991` | `Node 22.x checks` and pass. |
| Vercel Production | Distribution Success |
| Main CI log search | `deprecated`, `Node.js 20`, `punycode` Search Results 0 |

The log search that we actually used was this form.

```bash
gh run view 26876013991 --repo yh4752/yonghyun-blog --log > /tmp/yonghyun-ci-run-26876013991.log
rg -n "deprecated|Deprecated|Node\\.js 20|punycode" /tmp/yonghyun-ci-run-26876013991.log
```

Because the search results were empty, we could not only verify that the check has passed, but also that the problem-looking warning phrase has disappeared from the real log.

## What I Understood

What I learned from this work is that CI’s “Execute Node Version” and “Action’s Runtime Version” are different.

At first `node-version: 22.x` Node 20 warnings may seem strange, but GitHub Actions workflow contains two types of node.

- Node to execute the project command: `actions/setup-node` installed. `22.x`
- Node to run GitHub Action itself: `actions/checkout`, `actions/setup-node` Package is fixed.

This warning was a second-part problem, so it was solved not by changing the Node matrix of the project, but by upgrading the official action major version.

Another thing I have learned is that “the change to eliminate the warning one” must also clearly catch the objective of verification. `v5` When the warning was up, the warning disappeared. `punycode` The warning came out new. so without just checking whether it passed, the real log was downloaded and searched for the warning keywords. This way should be "real warning disappeared" can be said.

## What I have done to Codex and what I have reviewed.

The assignment to Codex was workflow change, local verification, PR generation, CI watch, log search, merge after main re-evidence.

The criteria I need to review is the following.

- Is this warning a project Node issue or a GitHub Action runtime problem?
- Did the official action version update not change the meaning of the CI command?
- `v5` Have you not just passed the new warning?
- Do you find real logs on both PR and main sides?

If you leave this criterion, the next GitHub Actions warning will come out again and you can first see the "not ignoring because it has succeeded" but "which warning comes from any layer."

## Viewing the code again.

| Files or records. | Question again. |
| --- | --- |
| `.github/workflows/ci.yml` | What are the responsibilities of the checkout/setup-node action version and Node matrix each? |
| PR `#12` | Which warning removal changes are combined? |
| CI run `26875951567` | Has the PR warning keyword disappeared? |
| CI run `26876013991` | Did the same result remain after main merge? |

## Questions to be explained in the interview.

- `node-version: 22.x` What is the reason for Node.js 20 action warning?
- How is the runtime of Project Run Node and Action itself in GitHub Actions different?
- Why `actions/checkout` and `actions/setup-node` He lifted up at the same time?
- `v5` Why did the original warning disappear but didn’t merge?
- How is CI check pass and CI log warning removal different verification?
- Why did you search for logs on both sides after the PR step and main merge?
- Why did Dependabot/Renovate be postponed from this change?

## The next step.

This time I focused on removing the existing warnings. next two improvements can be seen.

- Decide whether it will be automatically detected when a new deprecation warning appears in GitHub Actions
- `actions/*` Select whether a major version update is manually verified or managed by tools such as Dependabot/Renovate.

At this stage, manual verification is sufficient. but the feeling that it is operating object like the CI logcode must continue to be taken.
