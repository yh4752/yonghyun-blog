---
title: Checking whether a locally running app is ready to deploy
date: 2026-11-03
updated: 2026-12-19
type: architecture
project: sigak
tags:
  - Infra
  - Backend
  - Architecture
  - Testing
summary: We have distributed Sigak on a single server and passed seven HTTP
  checks, but at home there was nothing that has been written from the
  distribution configuration to track why 293 of the article APIs disappeared
  from the screen.
featured: false
draft: false
canonicalProjectPath: docs/blog/2026-11-03-deployable-service-boundaries.md
sourceRepository: https://github.com/yh4752/sigak
relatedPosts:
  - sigak/2026-11-02-url-source-registry-and-archive-retention
  - sigak/2026-11-02-on-demand-ai-summary-budget
translationLocale: en
translationSource: ff0627e686bd6ce00ba2992c8add4dce2ee085b040b63d4ec82fc4deb270700b
translationAnchors:
  - 로컬에서-켜진-앱을-배포-가능한-서비스로-확인하기
  - 화면이-열린-뒤에-남은-질문
  - 배포-구성이-맡을-일을-좁혔다
  - spa-fallback보다-api-제한을-먼저-적용했다
  - 새-배포-db와-개발-db를-섞지-않았다
  - 소스-빌드는-개발-머신-밖의-조건을-드러냈다
  - 자동-수집은-완료한-뒤-10분을-기다린다
  - 검증-http-경계-소스-검사-상시-운영을-구분했다
  - 기사-293건이-있는데-홈은-왜-비었을까
  - 두-번의-신규-0건을-구분하는-법
  - 코드와-운영-기록에서-다시-볼-것
---

# Check the app activated locally as a distributed service.

> Instead of moving the running state of the development environment, we created images from the source and shared public requests·operating requests·save data. temporary external access and the scope of verification operations were also distinguished.

19 December 2026 [HTTP testing missed.](#기사-293건이-있는데-홈은-왜-비었을까) I added it.

## Questions left after the screen opened.

Sigak uses React, Spring Boot, FastAPI and several storage stations together. The fact that these services are activated in the development environment did not know if they could create the same state on other servers. The browser had to call what address, the port of the DB and search engine could be disclosed, and where the existing data remains.

There were no servers and domains to use yet. First, we created a configuration that can be transferred to one server, and verified the HTTP boundaries from local and temporary external addresses. This article is an explanation of the 2026-10-30 work record and current distribution files. For this article we created a new server or re-distributed the operating app.

## Reduce the work of the distribution.

| Choice | to obtain | to take. |
| --- | --- | --- |
| Discover the Compose. | Recycling of Execution. | Exposable to developing host ports and operating routes. |
| Shape and fire. | Separate each distribution. | Public address·CORS·API access settings must be managed together |
| Star Single Server Compose and Caddy | Restore an open address and internal service connection | Disadvantages and resources connected to one server. |

Keep Spring as the only open API boundary and FastAPI focuses on the role of internal AI. It was a choice to verify the source building and network and data boundary rather than increase cloud-by-management features first.

```txt
브라우저
  -> Caddy
       ├─ 정적 React 파일과 화면 경로
       └─ 허용한 공개 API -> Spring Boot
                              ├─ PostgreSQL
                              ├─ 검색·그래프 저장소
                              └─ 내부 FastAPI
```

Currently `infra/deploy/compose.yml` The host port is set only on the web. `127.0.0.1` The HTTP port is 8088.DB·Search Engine·AI does not have the host port in this distribution file.When moving the server, you must also verify firewall·manager authentication along with this network separation.

## Apply the API limit first than SPA fallback

The new path. `index.html` But if you change all the unknown routes to the screen, even if you ask for an internal API, you can get a normal HTML response.

by Caddy `route` The API restrictions were processed earlier than the screen fallback.The current settings are added to the route requested by a summary in ‘Only allow public viewing’ when first distributed.

| Requested | Current treatment. |
| --- | --- |
| Authorized Articles·Research GET/HEAD | Transmitted to Spring |
| Posts for one post. | Transmitted to Spring. |
| Ask for the fire. | 405 |
| GET/HEAD of the Unknown API | 404 |
| The path. | static files or `index.html` |

If you describe ‘block all POSTs’ you’ve read the code wrong now. Summary POSTs are necessary but operational tasks like collection·rebuild are not permitted on public routes. Spring’s Origin check and task·budget limits are also applied separately.

## No new distribution DB and development DB mixed

PostgreSQL is original and search/graph storage is a projection that can be re-created. however, the development DB is not automatically copied as it has created the distribution configuration.

In the initial record, the development DB was 41 articles but the new distribution DB began with five seeds. The result is the separation of the Compose project and named volume. The two values are limited to the initial observations at that time.

Stop and restart is different from the task of preserving data. If you only change the password of the environmental file in a state of existing DB, the DB user value will not automatically change. The actual environmental file except in Git, the example file has left only the necessary setting name.

This structure deals with a single server restart and data separation. it is not an automatic backup and recovery test, even the high availability of several servers confirmed configuration.

## Source Build revealed conditions outside the development machine

At that time, two problems were revealed in the image building: the selected JDK Alpine tag did not support this ARM host and changed to Jammy based, and in Linux's clean dependence installation, it confirmed a lack of lockfile items that had not been seen as already installed on the development machine.

Backend Dockerfile is currently in the JDK building stage. `bootJar` Create and move to the JRE step. Leaving the run user separately, the research API read the preserved experimental material also includes in the image. Simply copy the run directory of the laptop and distinguish from how you expect to work.

The past image building success is now not a proof of rebuilding in the new environment. 2026-11-02 records have clean backend Docker source builds left behind because of external Gradle downloads.

## Automatic collection is completed and wait 10 minutes.

When creating the first distribution configuration there was no collection reservation, and in the subsequent work connected to the existing Spring collection pipeline. development default is off, distribution default is on. initial waiting is 30 seconds, and after completion it is a fixed-delay method waiting for 10 minutes.

Therefore, the wall clock is different from the schedule that starts every 10 minutes. If the collection takes a long time, the next start will also be so late. In a single backend, block the repeated run, and if part storage or projection failure remains, check the state to recover in the next round.

At first we collected six sources. on November 2, the source registration department activated Toss·Uahhan Brothers·D2 million. this setting influenced the home screen the next day.

## Verification: HTTP boundaries, source inspection, distinction operations

The initial 2026-10-30 records included source image building, Caddy settings inspection, six local HTTP smoke and six same tests on the temporary HTTPS address. After the summary POST was added, the smoke increased to seven.

By November 3, 2026, the project was tested with 344 back-end tests. `check` 70 front-end tests and 70 lint/build, AI tests have been passed.

```bash
# 저장소 루트: 운영 서비스와 분리된 기존 테스트
./backend/gradlew -p backend test check

# 같은 날 별도로 실행한 로컬 배포 검사
python3 infra/deploy/smoke_test.py http://127.0.0.1:8088
```

The temporary tunnel is proof that there is a path to access from the outside. The state of computing and the tunnel processes must continue to be turned on has not been seen as the same as the TLS operations of the subsidiary hosting or user domain. Long-term collection success rate and delayed distribution, server resources are also required for additional observations.

## There are 293 articles, why the house is empty?

In the midday of November 3, 2026, all seven HTTP checks previously introduced in the local distribution environment passed.When we opened the home with the browser, “No articles available yet.”When we searched for ‘performance’ in the home, 20 articles came out.Why can you find the post by search why not see anything on the latest list?

[HTTP testing code.](https://github.com/yh4752/sigak/blob/cba988cb40c5e23c2b541c088dca7c7839d70665/infra/deploy/smoke_test.py#L25-L38) In the home, you can react to HTML. `id="root"` Check if there is. the list of articles is checked by star request.

```python
articles = json.loads(body)
self.assertGreater(len(articles), 0)
```

`GET /api/articles` The 293 were returned, and this condition was sufficiently satisfied. [by home.](https://github.com/yh4752/sigak/blob/cba988cb40c5e23c2b541c088dca7c7839d70665/frontend/src/pages/HomePage.tsx#L44-L54) Except for the Demo. `sourceEnabled === true` This is the price of the article, that is the price of the article. **0 is** In the search, except the demo, it also shows the source that stopped collecting.

Brothers and sisters D2 All of the sources `PRIVATE_ADDRESS` was blocked. [The collection code.](https://github.com/yh4752/sigak/blob/cba988cb40c5e23c2b541c088dca7c7839d70665/backend/src/main/kotlin/com/sigak/collection/service/SourceCollectionService.kt#L326) If you meet this mistake. [The source.](https://github.com/yh4752/sigak/blob/cba988cb40c5e23c2b541c088dca7c7839d70665/backend/src/main/kotlin/com/sigak/source/service/SourceStore.kt#L65-L68) Remove the collection and disable the existing verification. [The Fire.](https://github.com/yh4752/sigak/blob/cba988cb40c5e23c2b541c088dca7c7839d70665/backend/src/main/kotlin/com/sigak/article/service/ArticleService.kt#L166) The collection was transferred to the screen and the already stored text disappeared from home. I didn't know which address was returned at the time of blocking.

### How to distinguish two “new 0s”

| The collection record. | 2 November | November 3 at 11:57 |
| --- | --- | --- |
| Selected source. | 3 places | 0 place |
| Really searched source. | 3 places | 0 place |
| New Articles | 0 is | 0 is |
| Articles at home. | 50 is | 0 is |

[Record of 2 November.](https://github.com/yh4752/sigak/blob/cba988cb40c5e23c2b541c088dca7c7839d70665/docs/blog/2026-11-02-dev-log.md#L385-L388) In the feed, all of the 50 things found were duplicated; the next day there was no one that was selected by the collector. `COMPLETED` was . [Code of completion.](https://github.com/yh4752/sigak/blob/cba988cb40c5e23c2b541c088dca7c7839d70665/backend/src/main/kotlin/com/sigak/collection/service/CollectionAutomationService.kt#L66-L76) There is no choice to take place at the selected source.

If you change it to “new writing must be successful”, the first day will be judged as a failure. **Really searched for the forecast.** in the browsers. **Can you open the latest text.** Try to check each. [Source management.](/blog/sigak/2026-11-02-url-source-registry-and-archive-retention#수집을-멈추면-기존-글도-숨겨야-할까) In this, the operator decided how to distinguish the automatic blockage from the case that was stopped directly.

This record is limited to local inspection on November 3, when the temporary external address failed in the DNS search and kept the official publication. after that, the collection recovery and the external access of the site were not yet confirmed.

## See the code and operating records again.

| Based | to verify judgment. |
| --- | --- |
| [The Composite](https://github.com/yh4752/sigak/blob/2b80dd22af9afef0c9fcc167a1e65044cb10f392/infra/deploy/compose.yml) | What ports to open and where to leave the data? |
| [Caddy Route](https://github.com/yh4752/sigak/blob/2b80dd22af9afef0c9fcc167a1e65044cb10f392/infra/deploy/Caddyfile) | Apply the API limit and screen fallback in what order? |
| [Backend image](https://github.com/yh4752/sigak/blob/2b80dd22af9afef0c9fcc167a1e65044cb10f392/backend/Dockerfile) | How to Repeat the Execution Environment |
| [HTTP smoke](https://github.com/yh4752/sigak/blob/2b80dd22af9afef0c9fcc167a1e65044cb10f392/infra/deploy/smoke_test.py) | What is the HTTP result? |
| [Automatic collection.](https://github.com/yh4752/sigak/blob/2b80dd22af9afef0c9fcc167a1e65044cb10f392/backend/src/main/kotlin/com/sigak/collection/service/CollectionAutomationService.kt) | What to recover after failure in the next run |
| [The initial record.](https://github.com/yh4752/sigak/blob/2b80dd22af9afef0c9fcc167a1e65044cb10f392/docs/blog/2026-10-30-dev-log.md) | Images · Local HTTP · Temporary external access observations have been distinguished? |

There are three questions to explain again: Why did you not publish your development settings as well? How is the difference between opening an external URL and verifying the operations? What state is needed to recover a projection failure with leaving PostgreSQL source?

In distribution configuration and inspection and recording, Codex was used. This article describes the actual files and scope of observations and does not add cloud resource purchases or server operating experience.
