---
title: Adopting Flyway to review and validate the schema like code
date: 2026-05-28
type: deep-dive
project: sigak
tags:
  - Backend
  - PostgreSQL
  - Flyway
  - Testing
summary: Instead of Hibernate automatic DDL, select Flyway migration and JPA
  validate to determine why the scheme changes made it reviewable and
  reproductible.
featured: true
draft: false
canonicalProjectPath: docs/blog/2026-05-28-flyway-adoption.md
relatedPosts:
  - sigak/2026-05-07-dev-log
translationLocale: en
translationSource: ec11d43b7ec4aeb7dfd46b6a9c6d13674db5b621a3cc5b0ef014dd837bd4a8cd
translationAnchors:
  - flyway-도입기-스키마를-코드처럼-리뷰하고-검증하기
  - 요약
  - 문제-정의
  - flyway가-없었다면-어떤-일이-생길까
  - 선택한-방식
  - 왜-hibernate-automatic-ddl을-쓰지-않았나
  - 구현-포인트
  - 1-schema와-seed-migration-분리
  - 2-postgresql-기준-통합-테스트
  - 3-jpa-validation으로-entity-drift-감지
  - 검증
  - 트레이드오프
  - 사용-전후-비교
  - 운영-관점에서-얻은-것
  - 앞으로의-개선
---

# Flyway Introducer: review and verify the scheme as code

## Summary

Sigak is a news insight platform that must include both article collection, AI enrichment, search projection, and Graph RAG experiments. In this structure, the database is not a simple storage but the boundary of the core design of the product.

Initially, only in-memory mock data could quickly create the article API. But from the moment of passing to PostgreSQL persistence it became important how schema changes will be recorded, reviewed, and tested. So Sigak introduced Flyway without relying on Hibernate automatic DDL.

```txt
SQL migration
-> Flyway schema history
-> PostgreSQL
-> JPA ddl-auto validate
-> API / search projection / graph projection
```

The main objective is more comfortably than reproductivity. in local development, testing, and sub-distribution environments, you should be able to create DB based on the same migration history.

## The problem.

Sigak's persistence MVP deals with the following data.

- News Source
- The Metadata
- Collected originals
- AI summary and why-it-matters
- The article topic.
- Articles Relationship

This data is not a simple CRUD structure. `article_relations` The edge candidate for the future Neo4j graph projection, `article_enrichments` It is an AI output history that can be re-generated when the model and prompt version change.

Therefore, it is difficult to put the schema only as "the results generated automatically by the JPA entity" which restrictions were taken, why they separated the tables, and what index they created should be the subject of code review.

## What would happen without Flyway?

If you do not use Flyway, the reason for the introduction becomes clearer.

For example, at the beginning of the MVP, Hibernate can automatically adjust the DB scheme as follows:

```yaml
spring:
  jpa:
    hibernate:
      ddl-auto: update
```

It is comfortable at first. `ArticleEntity` If you add a field to the local DB will also follow to some extent, but the closer you are to cooperation or distribution, the next problem will come.

```txt
개발자 A: local DB에 Hibernate update로 importance_score 컬럼이 생김
개발자 B: 기존 volume을 쓰고 있어 column 상태가 다름
테스트 DB: 새로 생성되면서 다른 순서로 schema 반영
데모 서버: 어떤 DDL이 적용되어야 하는지 별도 문서가 없음
```

Fire in this state. `importance_score` When you start reading, the following errors may occur in one environment and normal behavior in another.

```txt
column "importance_score" does not exist
```

More dangerous is the condition of restriction, for example. `article_relations` You need a restriction that does not allow yourself to connect with the relevant article.

```sql
check (source_article_id <> target_article_id)
```

If this rule is not in explicit migration, someone may think that it’s only blocked in the application code, and someone can put data into manually SQL and create a wrong relationship. Search or Graph RAG projection takes this wrong relationship as well, so the problem appears later.

If you use Flyway, the same change will remain as follows.

```txt
V1__create_persistence_schema.sql
V2__seed_article_data.sql
V3__add_article_embedding_status.sql
```

That is, not only "how the current DB appeared" but "which order has come to here" remains in the code.

## The chosen way.

Sigak took Flyway SQL migration as the standard of scheme, and Hibernate set it to only verify without creating schemes.

```yaml
spring:
  flyway:
    enabled: true
  jpa:
    hibernate:
      ddl-auto: validate
```

The first migration scheme. `V1__create_persistence_schema.sql` This migration indicates the following table and limitations.

- `news_sources`
- `articles`
- `article_raw_contents`
- `article_enrichments`
- `article_topics`
- `article_relations`
- Current enrichment to a partial unique index.
- Article Release Date, Importance, Topic, Relationship Navigation Index

The Seed Data `V2__seed_article_data.sql` Structural generations and initial data inserts are not mixed in the same migration.

## Why not use Hibernate Automatic DDL?

by Hibernate `ddl-auto=create` I am `update` It is convenient for fast prototypes.When you fix entity, the DB follows, so the initial speed is fast.

But Sigak was not suitable for the following reason.

First, the schema change history is not well revealed in the code review. Only entity diff must see what DDL will be applied to real DB.

Second, the reproductivity is weakened in operating or demo environments. "DB created according to the current Entity standard" can be created, but it's hard to leave "in what order the scheme has evolved".

Third, the data modeling intention is misleading. for example `article_raw_contents.article_id` The unique limitation is the product rule that only one original in one article. `article_relations` of `source_article_id <> target_article_id` Check constraint is a domain rule that doesn’t link yourself to the relevant article. This rule is better to reveal directly to SQL migration.

So in Sigak, Hibernate is used not as a schema generator, but as a verifier.

## The point.

### Schema and Seed Migration

`V1__create_persistence_schema.sql` It creates a table, foreign key, check constraint, unique constraint, index.

`V2__seed_article_data.sql` The curated seed article is used in local development and testing.

This separation makes it clear that the responsibility for schema changes and data changes. Even if you later change seed data, the meaning of the first schema migration does not shrink.

### PostgreSQL standard integration test

Sigak uses PostgreSQL based on Testcontainers in the persistence smoke test.

```kotlin
private val postgres = PostgreSQLContainer("postgres:16-alpine").apply {
    withDatabaseName("sigak_test")
    withUsername("sigak")
    withPassword("sigak")
    start()
}
```

In the test, Flyway creates schema and seed data, and verifies whether the expected row count has entered.

```kotlin
assertEquals(5, articleCount)
assertEquals(5, sourceCount)
assertEquals(5, currentEnrichmentCount)
```

The purpose of this test is not to verify the business logic in detail. it is a smoke test to verify whether an application can apply migration over the real PostgreSQL, and if at least seed data comes into the state necessary for the development of API.

### JPA validation entity drift detection

When Flyway migration becomes the standard of the scheme, JPA entity and DB scheme may be contrary. `ddl-auto` and `validate` to leave.

This setting ensures that entity mapping and the actual schema match at the start of the application. it does not automatically fix the schema, but quickly reveals mismatch. this is important. automatic modification is convenient, but in a portfolio-grade project you can hide unintentional schema changes.

## Verification

The introduction has been verified from two perspectives so that it does not stop with a simple setting change.

First, Testcontainers-based PostgreSQL confirmed that Flyway migration was applied from the beginning. This verification is a process to see if it is possible to reproduce schema and seed data with not the DB status of the local developer, but only the migration history left in the repository.

Second, when the application begins Hibernate `ddl-auto=validate` This combination confirms that it detects the drift of the schema created by migration and JPA entity mapping. thanks to this combination, schema changes are reviewed as SQL migration, and problems that conflict between entity and schema can be found at the beginning of running.

## The Trade.

If you use Flyway, the initial development rate is slightly slow. When you add one field to Entity, you need to write the migration together.

- Schema changes remain in Git diff.
- DB limits and index are reviewable.
- The initialization path of local, test, and distribution environment is the same.
- PostgreSQL-specific behavior is not hidden as an alternative DB like H2.

In Sigak’s current phase, this cost can be charged because the project’s goal is not to simply implement a screen, but to show a database that can be expanded through search/RAG.

## Comparison after use.

The way not to use Flyway can start quickly, but with time the DB state becomes dependent on the memory of a person.

```txt
Flyway 없이 진행
1. Entity 수정
2. 로컬 DB는 Hibernate update나 수동 SQL로 변경
3. 다른 환경에도 같은 변경이 적용됐는지 직접 확인
4. 문제가 나면 DB 상태를 먼저 의심
```

When using Flyway, the criterion of the change goes to the migration file.

```txt
Flyway 사용
1. Entity 수정
2. migration SQL 작성
3. 테스트 PostgreSQL에 migration 적용
4. JPA validate로 entity-schema mismatch 확인
5. 같은 migration history를 로컬/테스트/배포 환경에서 사용
```

The difference between the two methods is not that there are many codes, it’s different if you can track the cause when fail. With Flyway, you can resolve a problem like “I have a DB and no column in four DB” based on migration history.

## Obtained from the operating point of view.

With Flyway introduction, we can explain how the DB was created.

Elasticsearch index rebuild, Qdrant vector projection, Neo4j graph projection are all derived from PostgreSQL source of truth.

That is, Flyway is not a simple migration tool but a device that reliably manages the base data of the search/RAG system.

## The future improvement.

Current migration provides the initial structure and seed data needed for MVP. In the next step, you can consider the following improvements.

- Additional index review according to article
- Enrichment versioning policy
- Relationship Type Extension of Migration Strategy
- Migration rollback or repair process documentation
- Separation of seed data and demo data

Thanks to the first introduction of Flyway, these changes can be managed not by ad hoc SQL but by migration history.
