---
title: Flywayの導入：スキーマをコードと同じようにレビューして検証する
date: 2026-05-28
type: deep-dive
project: sigak
tags:
  - Backend
  - PostgreSQL
  - Flyway
  - Testing
summary: Hibernate automatic DDL の代わりに Flyway migration と JPA validate
  を選択して、スケジュールの変更が検討可能で再生可能になった理由を説明します。
featured: true
draft: false
canonicalProjectPath: docs/blog/2026-05-28-flyway-adoption.md
relatedPosts:
  - sigak/2026-05-07-dev-log
translationLocale: ja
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

# フライトウェイの導入者:スキーマをコードのようにレビューし、確認する

## 合計

Sigakは記事収集、AI enrichment、検索プロジェクション、Graph RAG実験を含むニュースインサイティングプラットフォームであり、この構造ではデータベースは単なるストレージではなく、製品の核心デザインが明らかにする限界です。

最初は in-memory mock data だけで記事 API を迅速に作成することができたが、PostgreSQL persistence に移行した瞬間から、スケジュールの変更をどのように記録し、レビューし、テストするかが重要になったので、Sigak は Hibernate automatic DDL に依存せずに Flyway を導入しました。

```txt
SQL migration
-> Flyway schema history
-> PostgreSQL
-> JPA ddl-auto validate
-> API / search projection / graph projection
```

主な目標は便利性よりも再現性です 地元の開発、テスト、その後の配布環境で同じ移住史に基づいてDBを作成することができるはずです。

## 問題正義

Sigak の persistence MVP は、以下のデータを扱います。

- ニュース源
- メタデータ記事
- 収集された原文
- AIの概要とWhy-it-matters
- 記事のテーマ
- 記事の関係

これらのデータは単なるCRUD構造ではありません。 `article_relations`Neo4j グラフプロジェクションのエッジ候補 `article_enrichments`モデルと prompt バージョンが変更されたときに再生されるAI 出力の歴史です。

したがって、スケジュールは「JPA entity で自動的に生成される結果」として置くのは難しいので、どのような制限を踏み出したのか、なぜテーブルを分離したのか、どのようなインデックスを作ったのか、コードレビューの対象となるべきだった。

## フライトがなかったらどうなるの?

フライトウェイを使わない状況を仮定すると、導入の理由がより明確になります。

たとえば、MVPの初期では、Hibernate が DB スケジュールを自動的に調整できるようになります。

```yaml
spring:
  jpa:
    hibernate:
      ddl-auto: update
```

最初は快適。 `ArticleEntity`フィールドを追加すると、ローカルDBも一定の程度に続きますが、協力や配布に近づくほど、次の問題が発生します。

```txt
개발자 A: local DB에 Hibernate update로 importance_score 컬럼이 생김
개발자 B: 기존 volume을 쓰고 있어 column 상태가 다름
테스트 DB: 새로 생성되면서 다른 순서로 schema 반영
데모 서버: 어떤 DDL이 적용되어야 하는지 별도 문서가 없음
```

この状態で火は `importance_score`読み始めると、一つの環境で正常に動作し、別の環境では次のエラーが発生する可能性があります。

```txt
column "importance_score" does not exist
```

より危険なケースは制限条件です。 `article_relations`自分を関連する記事に接続しないようにする制限が必要です。

```sql
check (source_article_id <> target_article_id)
```

このルールが明確な移行に存在しない場合、誰かがアプリケーションコードだけをブロックしていると考えることができ、誰かが手動SQLでデータを入力して間違った関係を作成することができる。

Flyway を使用すると、同じ変更が次のようになります。

```txt
V1__create_persistence_schema.sql
V2__seed_article_data.sql
V3__add_article_embedding_status.sql
```

つまり、「現在のDBがどのように見えたか」だけでなく、「どの順序でここまで来たか」はコードに残ります。

## 選択した方法

Sigak は Flyway SQL migration をスケジュールの基準とし、Hibernate はスケジュールを生成するのではなく、単に検証するように設定しました。

```yaml
spring:
  flyway:
    enabled: true
  jpa:
    hibernate:
      ddl-auto: validate
```

最初の移住計画 `V1__create_persistence_schema.sql`この移住は次のテーブルと制限を示しています。

- `news_sources`
- `articles`
- `article_raw_contents`
- `article_enrichments`
- `article_topics`
- `article_relations`
- 現在のエリキテクチャを一つに制限する部分ユニークインデックス
- 記事の発行日、重要性、テーマ、関係探検のためのインデックス

種子データ `V2__seed_article_data.sql`構造生成と初期データ入力を同じ移行に混ぜないようにする。

## なぜHibernate Automatic DDLを使用しないのか?

ハイバーナイト `ddl-auto=create`わたし `update`エンティティを修正するとDBが続くので、初期速度は速い。

しかし、Sigakでは次の理由で適切ではありませんでした。

まず、スケジュール変更の歴史はコードレビューでは良く見えない。 Entity diff だけを見て、実際の DB にどのような DDL が適用されるかを推測する必要があります。

2つ目は、オペレーティングまたはデモ環境で再現性が弱くなります「現在のエンティティ基準で作られたDB」を作成することができますが、「どの順序でスケジュールが進化したか」を残すのは難しいです。

第三に、データモデリングの意図が曖昧になる。 `article_raw_contents.article_id`独特の制限は、単一の記事にオリジナルを置く製品規則です。 `article_relations`の `source_article_id <> target_article_id` check constraint は、自分自身を関連する記事に接続しないというドメインルールであり、これらのルールは SQL migration に直接表示される方が良い。

したがって、SigakではHibernateはスケジュール生成者ではなく検証剤として使用されます。

## 実現ポイント

### 1.スケジュールと種子移住の分離

`V1__create_persistence_schema.sql`テーブル、 foreign key、check constraint、unique constraint、index を作成します。

`V2__seed_article_data.sql`現地開発およびテストに使用される curated seed article を挿入します。

この分離により、スケジュールの変更とデータの変更の責任が明らかになり、後で種子データを変更するにもかかわらず、最初のスケジュールの移行の意味は揺れない。

### 2. PostgreSQL 基準統合テスト

Sigak は Persistence Smoke テストで Testcontainers ベースの PostgreSQL を使用しています。

```kotlin
private val postgres = PostgreSQLContainer("postgres:16-alpine").apply {
    withDatabaseName("sigak_test")
    withUsername("sigak")
    withPassword("sigak")
    start()
}
```

テストでは、Flywayがスケジュールと種子データを作成し、予想の順番数が入っているかどうかを確認します。

```kotlin
assertEquals(5, articleCount)
assertEquals(5, sourceCount)
assertEquals(5, currentEnrichmentCount)
```

このテストの目的は、ビジネス論理を詳細に検証するのではなく、アプリケーションが実際のPostgreSQL上の移行を適用できるかどうか、少なくとも種子データがAPI開発に必要な状態に入るかどうかを確認するための煙テストです。

### 3. JPA 認証で entity drift 検出

フライトウェイ移行がスケジュールの基準となると、JPAエンティとDBスケジュールが矛盾する可能性があります。 `ddl-auto`は、 `validate`放置する。

この設定は、アプリケーションのスタート時点でエンティティマッピングと実際のスケジュールが合っているかどうかを確認します. スケジュールを自動的に修正するのではなく、ミスマッチを迅速に明らかにします. これは重要です. 自動修正は便利ですが、ポートフォリオグレードプロジェクトでは、意図せぬスケジュール変更を隠すことができます。

## 検証

導入は単純な設定の変更に止まらないように2つの視点から確認されました。

まず、Testcontainers ベースの PostgreSQL では、Flyway migration が最初から適用されるかどうかを確認しました. この検証は、現地開発者の DB の状態ではなく、レポジトリに残っている migration history だけでスケジュールと種子データを再生できるかどうかを確認するプロセスです。

二つ目は、アプリケーションの開始時にHibernate `ddl-auto=validate`この組み合わせのおかげで、スケジュールの変更は SQL ミグレーションとしてレビューされ、エンティティとスケジュールが矛盾する問題は実行初期に検出される。

## トレードオフ

Flyway を使用すると、最初の開発速度が少し遅くなります. Entity にフィールドを追加する際には、Migration を一緒に作成する必要があります. 得ることは明らかです。

- スケジュールの変更は Git diff に残ります。
- DB制限とインデックスが評価される可能性があります。
- 地元、テスト、配布環境の初期化コースは同じです。
- PostgreSQL-specific behavior は H2 のような代替 DB に隠されません。

このプロジェクトの目的は単なるスクリーン実装ではなく、検索/RAGで拡張可能なデータベースを示すためです。

## 使用後の比較

Flyway を使用しない方法は早速始めることができますが、時間の経過とともに DB の状態は人の記憶に依存します。

```txt
Flyway 없이 진행
1. Entity 수정
2. 로컬 DB는 Hibernate update나 수동 SQL로 변경
3. 다른 환경에도 같은 변경이 적용됐는지 직접 확인
4. 문제가 나면 DB 상태를 먼저 의심
```

Flyway を使用すると、変更の基点が migration file に移動します。

```txt
Flyway 사용
1. Entity 수정
2. migration SQL 작성
3. 테스트 PostgreSQL에 migration 적용
4. JPA validate로 entity-schema mismatch 확인
5. 같은 migration history를 로컬/테스트/배포 환경에서 사용
```

両方の方法の違いは、コードが多くなったかどうかではなく、失敗した場合の原因を追跡できるかどうかが異なります. Flyway を使用すると、「私の DB にはコラムがなく、4 DB にはコラムがありません」のような問題を migration history 基準で解決することができます。

## 運営の観点から得たもの

Flywayの導入で「DBをどのように作ったか」を説明できるようになった。

Elasticsearch index rebuild、Qdrant vector projection、Neo4j graph projection はすべて PostgreSQL source of truth から引き出されます。

つまり、Flyway は単なる移行ツールではなく、検索/RAG システムのデータベースを安定的に管理するデバイスです。

## 将来の改善

現在の移民はMVPに必要な初期構造と種子データを提供し、次の段階では次の改善を検討する。

- 記事数増加による追加インデックスレビュー
- enrichment versioning ポリシーの強化
- 移住戦略の拡大
- オペレーティング配布前 migration rollback または repair プロセス文書化
- Seed DataとDemo Dataの区別

Flyway を最初に導入したことで、これらの変更は ad hoc SQL ではなく migration history で管理できます。
