---
title: How a clean npm ci exposed a lockfile mismatch
date: 2026-11-03
type: debugging
project: sigak
tags:
  - Frontend
  - Tooling
  - Testing
summary: The frontend running in the existing node_modules failed in the new
  worktree's npm ci. it divides the meaning of lockfile recovery and
  installation·test·build·dependence audit, and fixes up to the follow-up
  boundaries revealed in Linux distribution.
featured: false
draft: false
canonicalProjectPath: docs/blog/2026-11-03-clean-install-lockfile-reproducibility.md
sourceRepository: https://github.com/yh4752/sigak
relatedPosts:
  - sigak/2026-11-03-strict-hybrid-public-search-evaluation
translationLocale: en
translationSource: 8b4f4a5bc0f0110f45c9d81de75b478bae7a95c02cf962cea3f02e4998a8739c
translationAnchors:
  - 새-환경의-npm-ci가-드러낸-lockfile-불일치
  - 앱-코드를-고치기-전에-설치가-막혔다
  - packagejson-lockfile-node_modules는-다른-증거다
  - 설치-우회보다-저장된-계약을-고쳤다
  - 검증
  - 한-번의-새-설치가-모든-플랫폼을-대표하지는-않았다
  - 다시-설명할-질문과-근거
---

# New environment npm ci revealed lockfile disagreement

> It is verified separately that it is running on the current computer and that it is installed in a new environment only with the storage file.

## Installation is blocked before repair the app code.

2026-07-26 Sigak's integrated verification of new worktree in frontend `npm ci` It failed, in the development environment. `node_modules` I was working using it, but the new environment had to install dependency only with lockfile.

The topic-queue `@emnapi/wasi-threads` The version and translated. `@emnapi/core`·`@emnapi/runtime` Lacked `EUSAGE` It is recorded that it has occurred. in this stage, we did not reach the question whether the React screen was working properly. the contract to install the tools needed to run was first broken.

This article is not an analysis that confirms the cause of a particular npm bug. The total error output of the then broken lockfile and Node/npm combination have not been repeated in this article.

## package.json, lockfile, and node\_modules are different evidence

| file status. | Answering Questions |
| --- | --- |
| `package.json` | What reliability and permissible versions have you declared? |
| `package-lock.json` | Which dependency tree and the exact version are recorded? |
| Currently `node_modules` | What is installed in this work environment? |

The test using the existing installation state is to verify if the app works in that state. I can't see if a new person has succeeded in receiving the storage and installing it. Even the fact that the lockfile has been committed, is different from the result that the file is running enough for the actual installation.

`npm ci` If the lockfile and the declaration do not fit, the lockfile will fail without being corrected. `node_modules` If there is, remove it before installation and do not modify the package file. so it can be used to check the stored installation agreement. [npm ci official documentation](https://docs.npmjs.com/cli/v11/commands/npm-ci/) can be checked.

In contrast, `npm install` If necessary, interpret dependence and update the lockfile. `--package-lock-only` and `node_modules` Instead of installing as a standard, it is the option to renew only the lockfile. If you divide the steps to modify and follow the modified results, CI will avoid success by changing the installation definition during running. [npm install official document](https://docs.npmjs.com/cli/v11/commands/npm-install/)

## Repaired the contract more than installed.

| Reacted | Benefits | The remaining problem. |
| --- | --- | --- |
| Verification of the state of installation. | Easy to work right now. | Not to explain the failure of a new environment. |
| Replace the verification route with a normal install. | Restarted dependence, possible. | The wrong lockfile may change during running. |
| Remove the lockfile and re-confirm it. | Check the changes and check the new installations. | You need to check the dependency diff. |

Treated in the third way. recorded recovery order `npm install --package-lock-only --ignore-scripts` to reinterpret the lockfile, `npm ci` Install and then run the test lint. `--ignore-scripts` It is the option used in the front lockfile cleaning step. `npm ci` Not to mention that all the install scripts have been checked.

In the process, Axios was elevated to 1.18.1 The installation reproductivity and security review are separate, so we should share the changes that uploaded the version directly declared and the changes that filled the previous dependency missed. This article is not recommending the current latest version or the current secure version.

If a similar problem occurs in practice, it is better to delete lockfile unconditionally or rather than add from the reverse option, whether the declaration and lock are incompatible, whether the specific platform is dependent, whether the installation environment differs. If you need the option to change the dependency tree, you should apply the same conditions to the environment created the lock and the verification environment. Adding all options does not increase reproductivity.

## Verification

In the 2026-11-03 settings, 70 frontend tests and lint·build were passed in the existing installation state. The new npm ci and audit did not run, so this result is not interpreted as a new installation reproductivity or the latest vulnerability test.

below [2026-07-26 Development Logs](https://github.com/yh4752/sigak/blob/2b80dd22af9afef0c9fcc167a1e65044cb10f392/docs/blog/2026-07-26-dev-log.md) And then the result is opposed to the candidate record. the current state of the new installation·audit and this existing installation environment examination have been distinguished.

| The stage of execution. | recorded results. | Confirmed scope |
| --- | --- | --- |
| The New Worktree `npm ci` | Lock Unconformity | Failure to set justice. |
| After the lockfile. `npm ci` | Installation Success | Possibility of new installation in the environment. |
| `npm test` | 8 files, 41 tests passed. | Frontend fixture. |
| lint·build | Successful | Statistical Rules·Type Test·Generation of Bands |
| `npm audit --omit=dev` | High severity dependency entry 2 | The safety check is not completed. |

At that time in the audit Axios related items were dissolved but React Router RSC advisory remained. Sigak also recorded the context that it did not implement RSC·SSR runtime with client-rendered Vite app. **This figure is observed in July and the current vulnerability status is untested.** Dependency entry does not mean two independent vulnerabilities.

The re-confirmation is ongoing after preparing the reviewed source in a separate directory and recording the Node/npm version of the environment. below is the re-confirmation procedure, including up to the new installation, and in this setting the whole procedure has not been executed. `npm ci` It replaces the existing installation folder, so it doesn’t run in a position to keep the existing development installation.

```bash
# 별도로 준비한 frontend/에서 실행
node --version
npm --version
npm ci
npm test
npm run lint
npm run build
npm audit --omit=dev
```

This path does not include the lockfile modification command. If a failure has occurred in the recovery verification step, the error and version must be first preserved, and the lockfile changes must be reviewed as separate modifications. Audit results vary depending on external advisory information, so the execution date is also left together.

## One new installation did not represent all platforms.

After 2026-10-30 distribution, Linux clean install revealed the lack of optional peer lock items. `@emnapi/core` Come `@emnapi/runtime` It is recorded that the item has been supplemented and the version of direct dependence has not changed. after modification, the source-based image building has succeeded.

Currently [frontend Dockerfile](https://github.com/yh4752/sigak/blob/2b80dd22af9afef0c9fcc167a1e65044cb10f392/frontend/Dockerfile) and `node:24-alpine` Copy the package file first. `npm ci` Then go to the source and build stage. [lockfile](https://github.com/yh4752/sigak/blob/2b80dd22af9afef0c9fcc167a1e65044cb10f392/frontend/package-lock.json) in the `@emnapi` The item is marked as optional·peer. it distinguishes the fact that you have read this code from the fact that you have built the container this time.

This does not mean that the success of July was a wrong result. This means that the results verified in that environment cannot be extended to other OS/tools versions. There is optional dependence on each OS, so it does not guarantee that the disc installation results in all environments are the same as byte units. Here's why you should check install and build again in the distribution environment.

In this case, it is necessary to share what each success sign has confirmed. installation success is not test success, build success is not audit pass. If you write what you have confirmed and what you haven’t seen, the place to investigate again when you fail becomes narrow.

## Question to explain again.

- The test has passed. `node_modules` Why do you need to check the new installation?
- Why do you share the command to modify lockfile and the command to verify its results in CI?
- What is the difference between the success of one setting and the reproductivity of multiple platforms?
- The number of audit warnings, the route to the real app, and how do you distinguish the current risk assessment?

in the code. [Declaration of self-dependence.](https://github.com/yh4752/sigak/blob/2b80dd22af9afef0c9fcc167a1e65044cb10f392/frontend/package.json) Look at the lockfile, and go through. [July registration.](https://github.com/yh4752/sigak/blob/2b80dd22af9afef0c9fcc167a1e65044cb10f392/docs/blog/topic-queue.md) and [The October ROG.](https://github.com/yh4752/sigak/blob/2b80dd22af9afef0c9fcc167a1e65044cb10f392/docs/blog/2026-10-30-dev-log.md) The complete recovery of the damaged state at that time and the current audit are left as subsequent verification.

Codex was used for code, record contrast and documentation and text review. Installation success range has not expanded to the current security status or guarantees of all environments.
