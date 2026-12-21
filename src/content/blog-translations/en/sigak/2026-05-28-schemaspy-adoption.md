---
title: Adopting SchemaSpy to document the database automatically
date: 2026-05-28
type: deep-dive
project: sigak
tags:
  - Database
  - SchemaSpy
  - Documentation
  - Infra
summary: SchemaSpy is an unified tool in the Docker Compose tools profile, not a
  reference service, to determine why the DB structure has been documented to be
  reproductible.
featured: true
draft: false
canonicalProjectPath: docs/blog/2026-05-28-schemaspy-adoption.md
relatedPosts:
  - sigak/2026-05-28-dev-log
  - sigak/2026-05-28-flyway-adoption
translationLocale: en
translationSource: df84f0e5a4ca4e4ac8ffc82b054b2a6a7c9ea0fb83b51836bc7582f4a2e5f0ed
translationAnchors:
  - schemaspy-도입기-db-구조를-자동-문서화하는-개발-환경-만들기
  - 요약
  - 문제-정의
  - schemaspy가-없었다면-어떤-일이-생길까
  - 선택한-방식
  - 왜-compose-profile을-사용했나
  - run---rm을-사용한-이유
  - 트레이드오프
  - schemaspy가-해결하는-것
  - schemaspy가-해결하지-않는-것
  - 사용-전후-비교
  - docker-초심자를-위한-문서화
  - 검증
  - 앞으로의-개선
---

# SchemaSpy Introducer: Create a development environment that automatizes the DB structure

## Summary

Sigak puts PostgreSQL as a source of truth, and focuses on the structure to extend Elasticsearch, Qdrant, Neo4j to the projection store. In this structure, the ability to quickly understand DB schema is important. You must be able to check which table is original and what relationship can be graph edge search/RAG design is also stable.

So Sigak introduced SchemaSpy to create PostgreSQL schemes in HTML ERD.

```txt
PostgreSQL
-> SchemaSpy
-> HTML ERD
-> 개발자와 포트폴리오 독자가 함께 볼 수 있는 DB 문서
```

The important thing is that SchemaSpy has not been placed as an executive service. by Docker Compose `tools` Connected to the profile, run only in a single-sized container when needed.

## The problem.

With GUI tools like DBeaver or DataGrip you can quickly check tables and data, but personal local tools are not part of the project.

What Sigak needed was a way to meet the following conditions.

- The person receiving the storage must be able to create DB documents in the same way.
- You should not make the basic local development environment heavy.
- The document generated must be based on the actual scheme of PostgreSQL.
- ERD should also be available as a portfolio description.

Due to this condition, we have added a SchemaSpy workflow that can be reproduced within the project, not simply ending with "Work DBeaver".

## What would happen without SchemaSpy?

For example, developers can open tables in DBeaver or draw the Mermaid ERD by hand on README.

```md
articles --> article_topics
articles --> article_enrichments
articles --> article_relations
```

This method seems enough at first, but when the scheme begins to change, there is a problem.

```txt
V1: articles, article_topics, article_relations 생성
V2: article_enrichments에 is_current 추가
V3: current enrichment partial unique index 추가
문서: 예전 ERD 그대로 유지
```

Those who see the document `article_enrichments` I know that there may be a number of dogs. `is_current = true` The operating rule that is limited to one per article can be missed. when creating a search API, you only need to write the current enrichment, and there may be bugs that color the same as the old enrichment.

Another example is graph projection design. `article_relations` Source and Target. `articles` A self-related table to see.

```txt
articles.id
<- article_relations.source_article_id
<- article_relations.target_article_id
```

If you miss this relationship in the document when designing Neo4j projection `Article - RELATED_TO -> Article` Not the structure, but it can be too much modeled like a separate relation node. on the contrary, SchemaSpy shows the relationship based on the real foreign key, so you can quickly identify this structure.

## The chosen way.

`infra/docker-compose.yml` in `db-schema` Added the service.

```yaml
db-schema:
  image: schemaspy/schemaspy:6.2.4
  platform: linux/amd64
  profiles:
    - tools
  depends_on:
    postgres:
      condition: service_healthy
```

This service is not included in the basic Compose run.

```bash
docker compose -f infra/docker-compose.yml up -d
```

Explicitly run only when the DB document is needed.

```bash
docker compose -f infra/docker-compose.yml --profile tools run --rm db-schema
```

The result of production is saved on the next path.

```txt
outputs/db-schema/index.html
```

`outputs/` It’s a local output, so I don’t commit to Git. instead left the way to run in README, allowing anyone to re-create it.

## Why do you use the Compose Profile?

SchemaSpy is not a service required for the application runtime. It is not an infrastructure that should continue to fly like PostgreSQL or Elasticsearch, but it is only a tool needed when creating DB documents.

If you were included in the basic Compose run, there will be another unnecessary container every day when developing, which seems like a small cost, but in the local development environment it is important to be clear "what's why it's flying".

With the Compose profile, you can separate the character of the service.

```txt
기본 서비스: 애플리케이션 실행에 필요
tools profile: 개발 보조 작업에만 필요
```

SchemaSpy belongs to the latter.

## `run --rm` Reasons to use it.

The SchemaSpy execution command is as follows.

```bash
docker compose -f infra/docker-compose.yml --profile tools run --rm db-schema
```

from here `run` The service is performed as one-time work. `--rm` After the work is completed, the container will be automatically deleted.

The advantages of this method are clear.

- There is no need to pull the SchemaSpy container separately.
- PostgreSQL can only re-create documents by activating them.
- After execution. `docker compose ps` There is no unnecessary container.

The tool appears when it is needed and disappears when it ends.

## The Trade.

### SchemaSpy to solve.

SchemaSpy is strong in leaving the DB structure into HTML documents.

- Table List
- Column information.
- Foreign Key Relationship
- Index and constraint
- The ERD image.
- insertion/deletion order

This information is useful when looking at the schema before creating a new feature. It is important to look at the relationship quickly, especially in projects that want to expand the article-centered relational model to graph projection, such as Sigak.

### What SchemaSpy does not solve

SchemaSpy is not a real-time DB browsing tool. To modify data directly or run temporary SQL frequently, tools such as DBeaver, IntelliJ Database tab, and DataGrip are more convenient.

So Sigak's conclusion is not that "I just write SchemaSpy".

```txt
실시간 탐색: DBeaver / IntelliJ Database / DataGrip
공식 문서화: SchemaSpy
```

When the role is separated, the choice of tools becomes clearer.

## Comparison after use.

Without SchemaSpy, DB documentation becomes a manual task.

```txt
SchemaSpy 없이 진행
1. DBeaver나 IntelliJ에서 현재 DB 확인
2. 필요한 관계를 사람이 README에 정리
3. migration이 바뀌면 문서도 직접 수정
4. 문서가 최신 schema와 같은지 매번 의심
```

This method is good for small projects, but in projects where search projection and graph projection depend on the DB structure, such as Sigak, the design judgment is shrinking when the document is old.

With SchemaSpy, it is not the standard of a document but the real DB schema.

```txt
SchemaSpy 사용
1. PostgreSQL 실행
2. SchemaSpy가 실제 schema introspection
3. HTML ERD 자동 생성
4. migration 변경 후 같은 명령으로 재생성
```

This difference is ⁇ important in onboarding or portfolio description because when you say "DB structure of this project is so," it can show the results created with executable commands, not manually drawn images.

## Documentation for Docker Beginners

By adding SchemaSpy, the Docker command sheet was also arranged together in the infrastructure README.

The document included the following command.

- `up -d` Background operation.
- `ps` Confirm the state.
- `logs -f` Look at ROG.
- `restart` Restarting a specific service.
- `stop` Stop specific services.
- `down` Stop the entire infrastructure.
- `down -v` Total volume included.

Especially `down` and `down -v` One of the most dangerous errors when using Docker for the first time is the volume deletion. `down -v` It can delete local data from PostgreSQL, Elasticsearch, Qdrant, and Neo4j, so it should be used "only when you really start".

## Verification

With the following command, we checked Compose settings and running SchemaSpy.

```bash
docker compose -f infra/docker-compose.yml --profile tools config
docker compose -f infra/docker-compose.yml --profile tools run --rm db-schema
test -f outputs/db-schema/index.html
git diff --check
```

SchemaSpy results `outputs/db-schema/index.html` PostgreSQL 16 catalog searches and some warnings related to Graphviz label were released, but the command was exit code `0` It ended with and a HTML output was created. README left the point that this warning was not a fatal failure.

## The future improvement.

The introduction of SchemaSpy is the starting point of DB documentation, and in the next step we can consider the following:

- README generates ERD results for example image link
- The main table describes the star document.
- Neo4j graph projection design and relative scheme combined
- Create schema documentation by CI or local script
- Add ERD Reproduction Checklist When Migration Changes

Documenting the DB structure is less colorful than functional development, but it significantly increases the speed of team and portfolio readers to understand the system. In Sigak, this task is seen as a basic documentation of search/RAG extension.
